import type { AuthRole, ExchangeId } from '@/types/domain';
import {
  assertLiveWriteAllowed,
  LiveWriteBlockedError,
} from '@/core/network/livePolicy';

export { LiveWriteBlockedError };
export const SESSION_EXPIRED_EVENT = 'zone-session-expired';

export class GuestReadOnlyError extends Error {
  readonly code = 'GUEST_READ_ONLY';

  constructor(message = '조회 전용 계정입니다.') {
    super(message);
    this.name = 'GuestReadOnlyError';
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export interface HttpAuthState {
  role: AuthRole | null;
  csrf: string;
}

let currentAuthState: HttpAuthState = {
  role: null,
  csrf: '',
};

export function setHttpAuthState(next: HttpAuthState): void {
  currentAuthState = { ...next };
}

export function getHttpAuthState(): HttpAuthState {
  return currentAuthState;
}

export type FetchTransport = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export type TransportMode = 'mock' | 'live';

let customTransport: FetchTransport | null = null;
let transportMode: TransportMode = 'live';

export function setCustomFetchTransport(
  transport: FetchTransport | null,
  mode?: TransportMode,
): void {
  customTransport = transport;
  if (transport === null) {
    transportMode = 'live';
  } else {
    transportMode = mode ?? 'mock';
  }
}

export function getTransportMode(): TransportMode {
  return transportMode;
}

export function isUsingMockTransport(): boolean {
  return transportMode === 'mock';
}

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractPath(url: string): string {
  try {
    const parsed = new URL(url, 'http://localhost');
    return parsed.pathname;
  } catch {
    return url.split('?')[0];
  }
}

/**
 * Layer 1 (`E`): low-level fetch wrapper
 * - credentials: "same-origin", cache: "no-store"
 * - Blocks Guest mutating requests outside /api/auth/* before network
 * - Attaches X-CSRF-Token on mutating requests
 * - Emits `zone-session-expired` on non-/api/auth/ 401
 */
export async function rawFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const path = extractPath(url);
  const isAuthPath = path.startsWith('/api/auth/');
  const isMutating = !READ_METHODS.has(method);

  if (currentAuthState.role === 'guest' && isMutating && !isAuthPath) {
    throw new GuestReadOnlyError('조회 전용 계정입니다.');
  }

  if (transportMode === 'live') {
    assertLiveWriteAllowed(url, method, init.body);
  }

  const headers = new Headers(init.headers);
  if (isMutating && currentAuthState.csrf) {
    headers.set('X-CSRF-Token', currentAuthState.csrf);
  }

  const transport = customTransport ?? globalThis.fetch.bind(globalThis);
  const response = await transport(url, {
    ...init,
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  if (response.status === 401 && !isAuthPath && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }

  return response;
}

export interface ApiJsonOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  raw?: boolean;
}

/**
 * Layer 2 (`b2`): JSON request/response wrapper
 * - Automatically sets Content-Type: application/json when body is present
 * - Extracts `detail` error field when !res.ok
 */
export async function apiJson<T = unknown>(
  url: string,
  options: ApiJsonOptions = {},
): Promise<T> {
  const { body, raw = false, headers: initHeaders, ...rest } = options;
  const headers = new Headers(initHeaders);

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof FormData) {
      serializedBody = body;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      serializedBody = JSON.stringify(body);
    }
  }

  const res = await rawFetch(url, {
    ...rest,
    headers,
    body: serializedBody,
  });

  if (raw) {
    if (!res.ok) {
      throw new ApiError(res.status, `요청을 처리하지 못했어요 (${res.status})`);
    }
    return res as unknown as T;
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const detail =
      typeof parsed === 'object' && parsed !== null && 'detail' in parsed
        ? String((parsed as { detail: unknown }).detail)
        : typeof parsed === 'string' && parsed.trim()
          ? parsed
          : `요청을 처리하지 못했어요 (${res.status})`;
    throw new ApiError(res.status, detail);
  }

  return parsed as T;
}

/**
 * Injects `exchange` query parameter when absent (`j` layer).
 */
export function appendExchangeQuery(url: string, exchange: ExchangeId): string {
  const [base, query = ''] = url.split('?');
  const params = new URLSearchParams(query);
  if (!params.has('exchange')) {
    params.set('exchange', exchange);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export interface ScopedApiClient {
  get: <T = unknown>(url: string, options?: Omit<ApiJsonOptions, 'method'>) => Promise<T>;
  post: <T = unknown>(url: string, body?: unknown, options?: Omit<ApiJsonOptions, 'method' | 'body'>) => Promise<T>;
  put: <T = unknown>(url: string, body?: unknown, options?: Omit<ApiJsonOptions, 'method' | 'body'>) => Promise<T>;
  patch: <T = unknown>(url: string, body?: unknown, options?: Omit<ApiJsonOptions, 'method' | 'body'>) => Promise<T>;
  delete: <T = unknown>(url: string, options?: Omit<ApiJsonOptions, 'method'>) => Promise<T>;
  raw: (url: string, init?: RequestInit) => Promise<Response>;
}

/**
 * Layer 3 (`j`): App Shell scoped API client that automatically attaches `exchange`.
 */
export function createScopedApi(exchange: ExchangeId): ScopedApiClient {
  return {
    get: <T = unknown>(url: string, options?: Omit<ApiJsonOptions, 'method'>) =>
      apiJson<T>(appendExchangeQuery(url, exchange), { ...options, method: 'GET' }),
    post: <T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<ApiJsonOptions, 'method' | 'body'>,
    ) => apiJson<T>(appendExchangeQuery(url, exchange), { ...options, method: 'POST', body }),
    put: <T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<ApiJsonOptions, 'method' | 'body'>,
    ) => apiJson<T>(appendExchangeQuery(url, exchange), { ...options, method: 'PUT', body }),
    patch: <T = unknown>(
      url: string,
      body?: unknown,
      options?: Omit<ApiJsonOptions, 'method' | 'body'>,
    ) => apiJson<T>(appendExchangeQuery(url, exchange), { ...options, method: 'PATCH', body }),
    delete: <T = unknown>(url: string, options?: Omit<ApiJsonOptions, 'method'>) =>
      apiJson<T>(appendExchangeQuery(url, exchange), { ...options, method: 'DELETE' }),
    raw: (url: string, init?: RequestInit) => rawFetch(appendExchangeQuery(url, exchange), init),
  };
}
