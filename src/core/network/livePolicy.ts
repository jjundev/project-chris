export const LIVE_SCHEMA_WARNING_EVENT = 'zone-live-schema-warning';

export interface LiveSchemaWarningDetail {
  endpoint: string;
  reason: string;
  missingKeys?: string[];
  timestamp: number;
}

export interface LiveConnectionConfig {
  mode: 'mock' | 'live';
  target: string;
  writesEnabled: boolean;
  liveTradingWritesEnabled: boolean;
}

export type LiveWriteBlockCode = 'LIVE_WRITE_BLOCKED' | 'LIVE_TRADING_WRITE_BLOCKED';

export class LiveWriteBlockedError extends Error {
  readonly status = 403;
  readonly code: LiveWriteBlockCode;
  readonly detail: string;

  constructor(code: LiveWriteBlockCode, detail: string) {
    super(detail);
    this.name = 'LiveWriteBlockedError';
    this.code = code;
    this.detail = detail;
  }
}

const DEFAULT_API_TARGET = 'https://35.206.249.118.sslip.io';
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

let testPolicyOverride: Partial<LiveConnectionConfig> | null = null;

export function setLivePolicyOverrideForTests(
  override: Partial<LiveConnectionConfig> | null,
): void {
  testPolicyOverride = override;
}

export function getLiveConnectionConfig(): LiveConnectionConfig {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  const base: LiveConnectionConfig = {
    mode: env.VITE_API_MODE === 'live' ? 'live' : 'mock',
    target: env.VITE_API_TARGET || DEFAULT_API_TARGET,
    writesEnabled: String(env.VITE_LIVE_WRITES ?? 'false').toLowerCase() === 'true',
    liveTradingWritesEnabled:
      String(env.VITE_ALLOW_LIVE_TRADING_WRITES ?? 'false').toLowerCase() === 'true',
  };

  if (!testPolicyOverride) {
    return base;
  }

  return {
    ...base,
    ...testPolicyOverride,
  };
}

function isLiveTradingTarget(url: string, body?: BodyInit | null): boolean {
  try {
    const parsed = new URL(url, 'http://localhost');
    if ((parsed.searchParams.get('mode') ?? '').toLowerCase() === 'live') {
      return true;
    }
  } catch {
    // ignore malformed URL
  }

  if (typeof body === 'string' && body.trim().startsWith('{')) {
    try {
      const parsedBody = JSON.parse(body) as { mode?: unknown };
      if (typeof parsedBody.mode === 'string' && parsedBody.mode.toLowerCase() === 'live') {
        return true;
      }
    } catch {
      // ignore non-JSON body
    }
  }

  return false;
}

function extractPathname(url: string): string {
  try {
    return new URL(url, 'http://localhost').pathname;
  } catch {
    return url.split('?')[0];
  }
}

/**
 * In-bundle 2-tier write safety gate active whenever running in live backend mode.
 * Protects both Vite local dev/preview AND direct static `dist/` deploys on nginx.
 */
export function assertLiveWriteAllowed(
  url: string,
  method: string,
  body?: BodyInit | null,
  config: LiveConnectionConfig = getLiveConnectionConfig(),
): void {
  if (config.mode !== 'live') {
    return;
  }

  const upperMethod = method.toUpperCase();
  if (READ_METHODS.has(upperMethod)) {
    return;
  }

  const pathname = extractPathname(url);
  if (pathname.startsWith('/api/auth/')) {
    return;
  }

  if (!config.writesEnabled) {
    throw new LiveWriteBlockedError(
      'LIVE_WRITE_BLOCKED',
      '안전 조회 모드에서는 설정을 변경하거나 봇을 제어할 수 없어요. 쓰기가 필요하면 npm run dev:live:write로 실행해 주세요.',
    );
  }

  if (isLiveTradingTarget(url, body) && !config.liveTradingWritesEnabled) {
    throw new LiveWriteBlockedError(
      'LIVE_TRADING_WRITE_BLOCKED',
      '실거래(LIVE) 계좌의 쓰기 요청은 잠겨 있어요. 실거래 쓰기가 필요하면 VITE_ALLOW_LIVE_TRADING_WRITES=true를 명시적으로 설정해 주세요.',
    );
  }
}

export function emitLiveSchemaWarning(
  detail: Omit<LiveSchemaWarningDetail, 'timestamp'>,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<LiveSchemaWarningDetail>(LIVE_SCHEMA_WARNING_EVENT, {
      detail: {
        ...detail,
        timestamp: Date.now(),
      },
    }),
  );
}
