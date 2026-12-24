import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const DEFAULT_API_TARGET = 'https://35.206.249.118.sslip.io';
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function createLiveWriteGuardPlugin(options: {
  enabled: boolean;
  allowWrites: boolean;
  allowLiveTradingWrites: boolean;
}): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!options.enabled) {
      next();
      return;
    }

    const rawUrl = req.url ?? '';
    if (!rawUrl.startsWith('/api/')) {
      next();
      return;
    }

    const method = (req.method ?? 'GET').toUpperCase();
    if (READ_METHODS.has(method)) {
      next();
      return;
    }

    const parsed = new URL(rawUrl, 'http://localhost');
    if (parsed.pathname.startsWith('/api/auth/')) {
      next();
      return;
    }

    if (!options.allowWrites) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          code: 'LIVE_WRITE_BLOCKED',
          detail:
            '안전 조회 모드에서는 설정 변경이나 주문 제어 요청을 보낼 수 없어요. 쓰기가 필요하면 npm run dev:live:write로 실행해 주세요.',
        }),
      );
      return;
    }

    const modeParam = (parsed.searchParams.get('mode') ?? '').toLowerCase();
    if (modeParam === 'live' && !options.allowLiveTradingWrites) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          code: 'LIVE_TRADING_WRITE_BLOCKED',
          detail:
            '실거래(LIVE) 계좌의 쓰기 요청은 잠겨 있어요. 실거래 쓰기가 필요하면 VITE_ALLOW_LIVE_TRADING_WRITES=true를 명시적으로 설정해 주세요.',
        }),
      );
      return;
    }

    next();
  };

  return {
    name: 'zone-live-write-guard',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function normalizeLocalSetCookie(cookie: string): string {
  const eqIdx = cookie.indexOf('=');
  const name = eqIdx >= 0 ? cookie.slice(0, eqIdx).trim() : '';
  const requiresSecureAttr =
    /^(__Host-|__Secure-)/i.test(name) || /;\s*SameSite=None\b/i.test(cookie);

  let normalized = cookie.replace(/;\s*Domain=[^;]+/gi, '');
  if (!requiresSecureAttr) {
    normalized = normalized.replace(/;\s*Secure\b/gi, '');
  }
  return normalized;
}

function redactSetCookieForLog(cookie: string): string {
  const eqIdx = cookie.indexOf('=');
  if (eqIdx < 0) return '<invalid>';
  const semiIdx = cookie.indexOf(';', eqIdx);
  const name = cookie.slice(0, eqIdx).trim();
  const attrs = semiIdx >= 0 ? cookie.slice(semiIdx) : '';
  return `${name}=<redacted>${attrs}`;
}

function createApiProxyConfig(
  target: string,
  debugProxy = false,
): Record<string, ProxyOptions> {
  const targetOrigin = new URL(target).origin;

  return {
    '/api': {
      target,
      changeOrigin: true,
      secure: true,
      ws: true,
      timeout: 0,
      proxyTimeout: 0,
      configure(proxy) {
        proxy.on('proxyReq', (proxyReq) => {
          proxyReq.setHeader('origin', targetOrigin);
          proxyReq.setHeader('referer', `${targetOrigin}/`);
        });
        proxy.on('proxyReqWs', (proxyReq) => {
          proxyReq.setHeader('origin', targetOrigin);
          proxyReq.setHeader('referer', `${targetOrigin}/`);
        });
        proxy.on('proxyRes', (proxyRes, req) => {
          // Local Vite dev/preview runs over http://localhost; strip HSTS and normalize Set-Cookie
          delete proxyRes.headers['strict-transport-security'];
          const setCookie = proxyRes.headers['set-cookie'];
          let normalizedCookies: string[] | undefined;
          if (Array.isArray(setCookie)) {
            normalizedCookies = setCookie.map(normalizeLocalSetCookie);
            proxyRes.headers['set-cookie'] = normalizedCookies;
          } else if (typeof setCookie === 'string') {
            normalizedCookies = [normalizeLocalSetCookie(setCookie)];
            proxyRes.headers['set-cookie'] = normalizedCookies;
          }

          if (debugProxy) {
            const url = req.url ?? '';
            const status = proxyRes.statusCode ?? 0;
            if (url.startsWith('/api/auth/') || status === 401) {
              const hasCookie = Boolean(req.headers.cookie);
              const cookieSummary =
                normalizedCookies?.map(redactSetCookieForLog).join(' | ') ?? 'none';
              console.info(
                `[live-proxy] ${req.method ?? 'GET'} ${url} -> ${status} (reqCookie=${hasCookie}, setCookie=${cookieSummary})`,
              );
            }
          }
        });
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiMode = process.env.VITE_API_MODE ?? env.VITE_API_MODE ?? 'mock';
  const basePath = process.env.VITE_BASE_PATH ?? env.VITE_BASE_PATH ?? '/';
  const apiTarget = process.env.VITE_API_TARGET ?? env.VITE_API_TARGET ?? DEFAULT_API_TARGET;
  const allowWrites =
    (process.env.VITE_LIVE_WRITES ?? env.VITE_LIVE_WRITES ?? 'false').toLowerCase() === 'true';
  const allowLiveTradingWrites =
    (
      process.env.VITE_ALLOW_LIVE_TRADING_WRITES ??
      env.VITE_ALLOW_LIVE_TRADING_WRITES ??
      'false'
    ).toLowerCase() === 'true';

  const debugProxy =
    (process.env.VITE_DEBUG_PROXY ?? env.VITE_DEBUG_PROXY ?? 'false').toLowerCase() === 'true';

  const isLiveMode = apiMode === 'live';
  const proxy = createApiProxyConfig(apiTarget, debugProxy);

  return {
    base: basePath,
    plugins: [
      react(),
      createLiveWriteGuardPlugin({
        enabled: isLiveMode,
        allowWrites,
        allowLiveTradingWrites,
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@ds': path.resolve(__dirname, 'design-system/dist'),
      },
    },
    server: {
      proxy,
    },
    preview: {
      proxy,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      css: true,
    },
  };
});
