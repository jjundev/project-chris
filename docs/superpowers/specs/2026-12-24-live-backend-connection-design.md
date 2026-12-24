기존 Zone Recovery 백엔드(`https://35.206.249.118.sslip.io`)에 새 프론트엔드를 직접 연결해 실시간 시세·계좌·포지션·기록을 조회하고, 명시적 잠금 해제 시 안전하게 제어할 수 있는 실백엔드 연동 계층을 구축합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 구현 결과 |
|---|---|---|
| 1 | "원래 웹사이트 백엔드(`https://35.206.249.118.sslip.io`)에 바로 연결" | 로컬에서 새 UI를 실행하면 `/api/*` REST·`/api/ws/market/v2` WebSocket·`/api/accounts/{id}/positions/stream` SSE가 `https://35.206.249.118.sslip.io`로 직접 연결되고, 실제 서버 응답 형식(실측 14건 차이점 포함)이 18개 화면에 깨짐 없이 표시된다. |

## 명시하지 않으셔서 제가 고른 항목 (❓는 결정 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 [confirmed] | 새 프론트엔드를 어디서 실행해 백엔드에 연결할지 | 로컬 Vite 프록시(`vite.config.ts` `server.proxy` + `preview.proxy`)가 `/api`(HTTP·WS·SSE)를 원본 서버로 전달한다. 향후 원본 nginx에 `dist/`를 올려도 그대로 동작한다. | 모바일 원격 접속용 클라우드 리버스 프록시(Cloudflare Worker/Vercel) 포함 / 원본 서버 nginx에 `dist/` 직접 배포 구성 / 로컬 Wi-Fi·Tailscale용 독립 프록시 서버 추가 |
| 3 [confirmed] | `npm run dev`를 기본으로 실행했을 때의 연결 대상 | 기본 `npm run dev`는 로컬 목업 모드를 유지하고, `npm run dev:live` 실행 시에만 실제 백엔드에 연결된다. | `npm run dev` 기본값을 실서버 연결로 변경(`dev:mock` 분리) / 로그인 화면에 실서버·미리보기 전환 토글 추가 |
| 4 [confirmed] | 실백엔드 연결 상태에서 봇 시작·긴급청산·전략 저장·계정 변경 같은 쓰기 요청이 들어올 때 | 기본은 **안전 조회 모드**(로그인/로그아웃 외 모든 쓰기를 프록시와 `httpClient` 양쪽에서 `403` 차단). `dev:live:write`로 열면 `DEMO` 계좌 쓰기만 허용하고, `LIVE` 계좌 쓰기는 별도 플래그(`VITE_ALLOW_LIVE_TRADING_WRITES=true`) 없이는 계속 차단한다. | `DEMO` 계좌 쓰기는 기본 허용하고 `LIVE`만 차단 / 원래 사이트처럼 관리자 로그인 시 `DEMO`·`LIVE` 모든 쓰기 즉시 허용 / 영구 읽기 전용 뷰어로만 고정 |
| 5 [confirmed] | 실측 JSON이 없는 관리자 전용 응답(`/notifications`, SSE 포지션 프레임, 비어있던 원장)에서 예상 밖 필드가 내려올 때 | 화면이 깨지지 않게 안전한 기본값으로 표시하고, 상단에 "일부 항목을 원본 응답 형식으로 확인하지 못했어요" 안내 배너를 띄운다. | 해당 섹션의 저장/제어 버튼을 자동 잠그고 원본 응답 진단 요약만 표시 / 안내 없이 빈 값으로 조용히 무시 |
| 6 [confirmed] | 구현 완료 후 실제 `https://35.206.249.118.sslip.io` 연동 검증 범위 | 에이전트는 실측 API 캡처 3종(`api_batch1~3.json`) 기반 자동 계약 테스트와 미인증 `/api/auth/session`(`401`) 프록시 통과까지만 검증하고, 실제 게스트/관리자 로그인 확인은 사용자가 브라우저에서 직접 수행한다. | 사용자가 브라우저에서 로그인한 뒤 에이전트와 함께 읽기 전용 화면 QA 진행 / 테스트용 게스트 계정을 제공해 에이전트가 읽기 전용 QA 수행 |
| 7 [confirmed by default] | 실백엔드 응답·경로가 현재 프론트엔드 계약(`src/types/domain.ts`)과 다른 14건(`accounts` 배열, `/accounts/{id}/market-marks` 경로, `strategy_positions` 기준선, `zone_width` 소수↔% 변환, ISO 시각, 문자열 캔들 등) | 프론트엔드 전용 어댑터(`liveAdapter.ts`)가 실서버 입출력을 정규화하고 실측 JSON 픽스처로 계약 테스트를 통과시킨다(`/market-marks`의 `accountId` 경로 누락만 `MarksContext.tsx`에서 직접 수정). 기존 85개 테스트와 목업 모드는 그대로 유지한다. | 어댑터 없이 `domain.ts`·목업·18개 화면 전체를 원본 서버 원시 스키마로 직접 리팩터링 / 별도 BFF 서버에서 변환 |
| 8 [confirmed by default] | 실서버 연결 중 사용자가 로컬 미리보기와 혼동할 수 있는 상황 | 실서버 연결 시 로그인 화면의 "게스트/관리자로 체험" 카드가 자동 숨김(`LoginGate.tsx:128`)되고, 상단 헤더에 현재 연결 상태 배지(`실서버` 또는 `실서버 · 조회전용`)를 표시한다. | 별도 연결 배지 없이 기존 UI 그대로 표시 |

- **#4 참고:** 실백엔드는 실제 거래소 API(현재 Binance/Bybit DEMO, 향후 LIVE)와 연결되며 전략 비율(`zone_width` 등 소수↔% 변환)이나 미실측 관리자 쓰기 응답에서 100배 오차·오주문이 발생하면 실제 자금에 영향을 줄 수 있어 2중 잠금을 기본값으로 두었습니다.

**따르는 기존 규칙:**
- `VITE_API_MODE !== 'live'`일 때만 목업 전송 활성화 (`src/main.tsx:9-11`)
- 모든 HTTP 요청은 `credentials: 'same-origin'`, `cache: 'no-store'`, 변경 요청 시 `X-CSRF-Token` 첨부, 게스트 쓰기 선차단, 비-인증 `401` 시 `zone-session-expired` 발행 (`src/core/network/httpClient.ts:75-100`)
- 게스트 계정은 `/positions/stream` SSE 연결을 절대 열지 않음 (`src/core/realtime/sseManager.ts:34-37`)
- WebSocket 프레임 메타필드 일치 및 `+5초` 미래 드리프트 검증 (`src/core/realtime/wsManager.ts:28-59`)
- 실제 전송 모드에서는 목업 체험 로그인 카드 자동 숨김 (`src/core/auth/LoginGate.tsx:128`)

**포함하지 않음:**
- 원본 서버(`35.206.249.118.sslip.io`)의 FastAPI 백엔드·nginx 설정 변경 — 프론트엔드 저장소 범위 밖이며 서버 직접 접근이 필요 없음.
- 번들 코드 스플리팅(`750 kB` 청크 분리) 및 150% 텍스트 확대 QA — 백엔드 연동과 무관한 별도 최적화 작업.
- 계정 아이디/비밀번호 저장 또는 자동 로그인 — 보안상 인증 정보는 저장하지 않고 브라우저 세션 쿠키만 사용.

기술적 세부 결정 7건은 설계 파일에만 기록했습니다: `docs/superpowers/specs/2026-12-24-live-backend-connection-design.md`

### Lateral
| # | Technique | Candidates | Adopted / partly / rejected, and why |
|---|---|---|---|
| 2 | `concept-fan` | 1) 계약 변환·쓰기 차단 BFF(Tailscale/Edge), 2) 네이티브 모바일 WebView 셸(Capacitor/Tauri), 3) 읽기 전용 라이브 미러/리플레이 사이드카 | **Partly adopted (1):** 프록시 단계 쓰기 차단 개념을 채택하되, 스키마 어댑터는 원본 nginx 정적 배포 호환성을 지키기 위해 프론트엔드 내부에 유지. (2) 모바일 네이티브 빌드 과부하로 기각. (3) 인증/CSRF/제어 경로를 검증할 수 없어 기각. |
| 4, 7 | `inversion` | 1) 계약 테스트 어댑터 + 번들 내 쓰기 Allowlist·DEMO 가드, 2) 래퍼는 어댑터·위험 의미 차이(`MarksContext` 경로·비율 단위)는 직접 리팩터링하는 하이브리드, 3) 엣지 BFF 프록시 심 | **Adopted (1) + partly (2):** `dist/` 직접 배포 시에도 쓰기 잠금이 유지되도록 `httpClient` 내장 쓰기 가드 + `api_batch1~3.json` 실측 픽스처 계약 테스트를 채택하고, `MarksContext`의 `accountId` 경로 누락은 직접 수정(#7). (3) 원본 nginx 호환성 상실로 기각. |

---

## Implementation Spec

### 1. Confirmed Live Backend vs Frontend Schema Discrepancies (14 Items)
Verified directly against real read-only responses captured from `https://35.206.249.118.sslip.io` (`api_batch1.json`, `api_batch2.json`, `api_batch3.json`) and live `curl -i /api/auth/session` headers (`nginx`, valid HTTPS, HSTS, `X-Frame-Options: DENY`, `CSP: connect-src 'self' wss://35.206.249.118.sslip.io`, no CORS header):

| # | Endpoint | Real Backend Shape | Canonical `domain.ts` Shape | Adapter / Fix Strategy |
|---|---|---|---|---|
| 1 | `GET /api/accounts` | Top-level array `[{ id, label, account_alias, exchange, mode }]` | `{ accounts: AccountSummary[] }` (`alias`) | Normalize array → `{ accounts }`, map `account_alias → alias` |
| 2 | `GET /api/accounts/{id}/market-marks` | Path includes `{id}`; `marks: [{ symbol, price, live, exchange_time: ISO, received_at: ISO }]` | `MarksContext` calls `/api/market-marks` expecting `Record<string, MarketMark>` with epoch ms | Fix `MarksContext.tsx` to call `/api/accounts/{accountId}/market-marks?mode={mode}` (skip when no `accountId`); update `mockServer.ts` to accept both paths; adapter maps array → `Record` & ISO → ms |
| 3 | `GET /api/accounts/{id}/dashboard` (`pnl_summary` & `symbol_pnl`) | `pnl_summary.{open_unrealized_gross_pnl, expected_close_commission, total_funding_fee, default_close_fee_rate, close_fee_rates}`; top-level `symbol_pnl: [...]` array; `total_balance_usdt`; `balance_observed_at: ISO` | `pnl_summary.{open_unrealized_pnl, expected_close_fee, funding_fee, open_position_margin, symbol_pnl: Record}`; top-level `default_close_fee_rate`, `close_fee_rates`; `balance_observed_at: number` | Normalize field names, convert `symbol_pnl[] → Record`, lift fee rates to top-level, compute `open_position_margin = max(0, total_balance_usdt - balance_usdt)`, parse ISO → ms |
| 4 | `GET /api/accounts/{id}/dashboard` (`strategy_positions` & `pair_positions`) | `pair_positions` has `long`/`short` legs only; 6 strategy levels (`take_price`, `average_price`, `center`, `recovery_round`, `stage`) are in top-level `strategy_positions[]` | `pair_positions[]` carries `take_profit_long`, `take_profit_short`, `add_long`, `add_short` | Join `strategy_positions` by `(symbol, side)` onto `pair_positions` (`take_price → take_profit_{side}`, `average_price → add_{side}`) |
| 5 | `GET /api/accounts/{id}/dashboard` (`settings.symbols`) & `GET /settings` | `symbols` is an array of `{ symbol, allocated_units: "50", zone_width: "0.045", individual_target: "0.04", multiplier: "1.1", leverage, cycle_target, exit_width }` | `Record<string, ZoneSymbolConfig>` with `%` strings (`zone_gap_pct: "4.5"`, `target_profit_pct: "4"`, `martingale_multiplier: "1.1"`, numeric `allocated_units`, `enabled: true`) | Convert array → Record & multiply `zone_width` / `individual_target` by `100` using `Decimal`; reverse (`÷ 100`) on `PUT /settings` |
| 6 | `GET /api/accounts/{id}/dashboard` (`logs`, `fills`, `stream_status`) | `logs[].time: "07:23:22"` (HH:MM:SS); `fills[].event_time: ISO`, `notional_usdt`, `exchange_trade_id`; `stream_status.synchronized`, `reason`, `last_event_at: ISO` | `logs[].timestamp: number`; `fills[].id`, `notional`, `event_time: number`; `stream_status.history_verified`, `detail`, `last_event_at: number` | Parse `HH:MM:SS` (KST today) & ISO → epoch ms; map `exchange_trade_id → id/trade_id`, `notional_usdt → notional`, `synchronized → history_verified`, `reason → detail` |
| 7 | `GET/PUT /api/accounts/{id}/strategy-allocations` | `zone[]` uses string `allocated_units`, fractional `zone_width`/`individual_target`, `multiplier`; no `zone_paused` or `enabled` field | `ZoneSymbolConfig` with numeric `allocated_units`, `%` fields, `enabled: allocated_units > 0` | Bidirectional `Decimal` conversion verified against `app.pretty.js` write payload (`PUT /strategy-allocations`) |
| 8 | `GET /api/accounts/{id}/history/fills` | `{ fills: [...], next_cursor: { event_time: ISO, id } \| null }` | `{ items: [...], has_more: boolean, next_cursor: { event_time: number, id } \| null }` | Map `fills → items`, derive `has_more = next_cursor != null`; preserve raw ISO cursor string on next request (`cursor_time`) so server cursor matching stays exact |
| 9 | `GET /api/accounts/{id}/position-history` | `{ positions: [{ id, symbol, position_side, closed_quantity, gross_realized, usdt_fees, realized_net, opened_at: ISO, closed_at: ISO, close_reason, recovery_round, complete }], truncated }` | `{ items: PositionHistoryRecord[] }` (`side`, `quantity`, `realized_pnl`, `commission`, `net_pnl`, epoch ms) | Map `positions → items` and normalize field names & timestamps |
| 10 | `GET /api/accounts/{id}/history` | `orders[].original_quantity`, `event_time: ISO`; `rest_orders[].exchange_updated_at`/`observed_at`; `income[].amount`, `exchange_transaction_id`, `event_time: ISO` | `orders[].quantity`, `updated_at: number`; `income[].income`, `id`, `event_time: number` | Normalize order/income field names and ISO timestamps; generate deterministic `id` from `exchange_order_id`/`client_order_id`/`exchange_transaction_id` |
| 11 | `GET /api/accounts/{id}/strategies/{strategy}/history` | `summary.{net, gross, fees, funding}`; `positions[]` flat array `{ symbol, position_side, entry_price, quantity, unrealized_pnl }`; `funding[].amount` | `summary.{net_realized_pnl, realized_pnl, commission, funding}`; `positions: PairPosition[]`; `funding[].income` | Normalize summary keys, group flat `positions[]` by `symbol` into `PairPosition[]`, map `funding[].amount → income` |
| 12 | `GET /api/accounts/{id}/reconciliation` & `history-recovery` | Reconciliation returns `{ reports: [{ symbol, observed_at, details: { balance_snapshot, position_snapshot, reasons, synchronized } }] }`; `history-recovery.runs[]` uses `counts.fills_added`, `started_at`/`finished_at` ISO | `ReconciliationResponse.{ balance_snapshot, items }`; `RecoveryRun.{ recovered_fills, started_at: number }` | Map `reports → items`, derive `status` (`position_mismatch`/`open_order_mismatch` → `'mismatch'`), lift first non-null `balance_snapshot`, parse ISO timestamps |
| 13 | `GET /api/market/candles` & `GET /api/market/orderbook` & `GET /api/market/instruments` | Candles OHLCV are **strings**; orderbook returns `WsEnvelope` `{ data: { asks, bids }, exchange_time }`; instruments uses `intervals` (not `supported_intervals`) and omits `quote_asset` | Candles OHLCV are **numbers**; orderbook `{ symbol, exchange_time, asks, bids }`; instruments `supported_intervals` + `quote_asset: 'USDT'` | Parse OHLCV strings with `Number(...)`, unwrap `orderbook.data`, map `intervals → supported_intervals` & default `quote_asset` |
| 14 | `GET /api/watchlist` | `{ items: [{ symbol, base_asset, category, is_favorite, created_at: ISO }] }` | `{ items: [{ symbol, favorite, added_at }] }` | Map `is_favorite → favorite`, `created_at → added_at`; verify `PATCH /watchlist/{sym}/favorite` body key (`is_favorite` vs `favorite`) against `app.pretty.js` |

### 2. Architecture & Data Flow
```
Browser (React SPA, same-origin /api/* & ws(s)://host/api/ws/market/v2)
  ├─ httpClient.ts (transportMode: 'mock' | 'live')
  │    ├─ In-bundle Write Safety Gate (active when mode === 'live'):
  │    │    ├─ Always allows GET/HEAD/OPTIONS and /api/auth/*
  │    │    ├─ If VITE_LIVE_WRITES !== 'true' → throw LiveWriteBlockedError (403)
  │    │    ├─ If URL targets mode=live and VITE_ALLOW_LIVE_TRADING_WRITES !== 'true' → throw LiveWriteBlockedError (403)
  │    │    └─ Emits schema-warning event if unseen Admin endpoint returns unexpected shape
  │    └─ liveAdapter.ts (request payload serializer + response JSON normalizer)
  ├─ wsManager.ts (normalizes WS candle string OHLCV → number; preserves validateWsEnvelope)
  └─ sseManager.ts (normalizes Admin SSE position payload; emits warning on unseen shape)
        │
        ▼ (Dev / Preview: Vite proxy in vite.config.ts | Prod: same-origin nginx)
  Vite Proxy (/api → VITE_API_TARGET, default https://35.206.249.118.sslip.io)
  ├─ changeOrigin: true, ws: true, timeout: 0, proxyTimeout: 0
  ├─ Proxy-level mutation gate when VITE_LIVE_WRITES !== 'true' (returns 403 JSON)
  ├─ Rewrites Origin & Referer headers to target origin
  └─ Strips `; Secure` & `Domain=...` from Set-Cookie on http://localhost dev/preview
```

### 3. Files to Create / Modify
- **Create**:
  - `src/core/network/liveAdapter.ts`: Pure, unit-tested response normalizers & write payload serializers for all 14 discrepancies + runtime schema guard diagnostics + `createLiveFetchTransport()`.
  - `src/core/network/livePolicy.ts`: `getLiveConnectionConfig()`, `assertLiveWriteAllowed(url, method)`, `LiveWriteBlockedError` (reads `VITE_API_MODE`, `VITE_LIVE_WRITES`, `VITE_ALLOW_LIVE_TRADING_WRITES`, `VITE_API_TARGET`).
  - `src/core/network/__tests__/fixtures/` (sanitized wire snapshots derived from `api_batch1~3.json` with redacted CSRF/aliases).
  - `src/core/network/__tests__/liveAdapter.test.ts`: Contract tests covering all 14 response adapters, bidirectional `zone_width`/`individual_target` `Decimal` conversions, cursor preservation, unseen-shape warning emission, and 2-tier write safety blocking.
  - `.env.example`: Documented environment variable template (`VITE_API_MODE`, `VITE_API_TARGET`, `VITE_LIVE_WRITES`, `VITE_ALLOW_LIVE_TRADING_WRITES`).
- **Modify**:
  - `vite.config.ts`: Add `/api` proxy for both `server.proxy` and `preview.proxy` (HTTP + WS + SSE, cookie/origin rewrite, proxy-level read-only gate).
  - `package.json`: Add scripts `dev:live`, `dev:live:write`, `preview:live`.
  - `.gitignore`: Add `.env.local`, `.env.*.local`.
  - `src/vite-env.d.ts` (create if absent): Type definitions for `ImportMetaEnv` (`VITE_API_MODE`, `VITE_API_TARGET`, `VITE_LIVE_WRITES`, `VITE_ALLOW_LIVE_TRADING_WRITES`).
  - `src/core/network/httpClient.ts`: Separate `transportMode: 'mock' | 'live'` from `customTransport` so `isUsingMockTransport()` stays accurate when `liveAdapterTransport` is installed; hook `assertLiveWriteAllowed` in `rawFetch`.
  - `src/main.tsx`: Install `createLiveFetchTransport()` when `VITE_API_MODE === 'live'`, else `mockFetchTransport`.
  - `src/core/realtime/MarksContext.tsx`: Call `/api/accounts/${activeAccount.id}/market-marks?mode=${mode}` when `activeAccount` is present (aligned with real backend path).
  - `src/core/network/mockServer.ts`: Support both `/api/accounts/:id/market-marks` and `/api/market-marks` so existing unit tests stay green.
  - `src/core/realtime/wsManager.ts`: Coerce string OHLCV values in `candle` WS messages to `number`.
  - `src/core/realtime/sseManager.ts`: Normalize Admin SSE position payloads and report unseen payload structure via schema warning callback.
  - `src/app/AppShell.tsx` & `src/core/auth/LoginGate.tsx`: Display subtle live connection status badge (`실서버` / `실서버 · 조회전용`) and dismissible schema-warning banner when triggered; ensure Guest/Admin error messaging handles `LiveWriteBlockedError` cleanly in Korean 해요체.

### 4. Error Handling & Edge Cases
- **Blocked write (`LiveWriteBlockedError` / HTTP 403 from proxy gate)**: Surface a Navigating Error message in Korean 해요체 ("안전 조회 모드에서는 설정을 변경할 수 없어요. 쓰기가 필요하면 `npm run dev:live:write`로 실행해 주세요.").
- **Cursor pagination on `/history/fills`**: Real backend expects ISO-8601 `cursor_time` string, whereas `domain.ts` stores numeric `event_time`. Preserve raw server `cursor_time` string via a WeakMap/side-channel or pass ISO string `new Date(ms).toISOString()` — better: store raw `cursor_token` or format preserving microseconds via a small `cursorMap` in `liveAdapter.ts` so exact microsecond cursors (`2026-12-19T00:34:35.660000+00:00`) never lose precision!
- **Unseen Admin responses (`/notifications`, SSE, non-empty `cycles`/`order-recovery`)**: Defensive parsing (null-safe defaults) + emit `zone-live-schema-warning` CustomEvent with endpoint path & missing keys so UI shows a non-blocking banner without crashing.
- **Session cookie & HSTS on `http://localhost`**: Strip `; Secure` and `Domain=...` in Vite `proxyRes` hook only when Vite is serving HTTP on localhost; never strip in HTTPS deployments.

### 5. Testing & Verification Plan
1. **Contract Unit Tests (`vitest run`)**:
   - Feed all 14 real-backend response shapes (sanitized from `api_batch1~3.json`) through `createLiveFetchTransport` → assert every adapted object satisfies `domain.ts` & renders accurately in existing feature tests.
   - Bidirectional `Decimal` conversion tests (`0.045` ↔ `"4.5"`, `"0.04"` ↔ `"4"`) asserting zero 100x scaling errors and zero floating-point drift.
   - Write safety gate tests: verify default live mode blocks `POST /bot/start`, `PUT /settings`, `DELETE /accounts/:id` while allowing `POST /api/auth/login`, `POST /api/auth/admin/login`, `POST /api/auth/logout`; verify `VITE_LIVE_WRITES=true` allows `mode=demo` writes but still blocks `mode=live` unless `VITE_ALLOW_LIVE_TRADING_WRITES=true`.
   - Microsecond cursor round-trip test for `/history/fills`.
2. **Full Regression Suite**:
   - `npm run check:tokens && npm run typecheck && npm test && npm run build` — all 85 existing tests + new contract tests pass with 0 errors.
3. **Live Proxy Smoke Test (Unauthenticated Read-Only)**:
   - Start `npm run dev:live`, verify `GET http://localhost:5173/api/auth/session` returns `401 {"detail":"Unauthorized"}` proxied from `https://35.206.249.118.sslip.io` (proving TLS, proxy routing, and live transport wiring), and verify `POST http://localhost:5173/api/accounts/test/bot/start` is blocked with `403` at the proxy layer before hitting upstream.

### 6. Execution Note
- **Main agent**: Coordinate implementation, verify write payload schemas against `app.pretty.js`, edit `vite.config.ts`/`package.json`/`httpClient.ts`/`MarksContext.tsx`/`AppShell.tsx`, and run final verification + unauthenticated live proxy smoke test.
- **Optional subagent**: Offload writing `src/core/network/liveAdapter.ts` + sanitized fixtures + `liveAdapter.test.ts` to a single `self` subagent (return changed files, test pass/fail count, and any schema ambiguities only — no raw logs). Never run parallel file-editing subagents without isolated workspaces. If no subagent is needed, implement inline and inspect verification via compact test output.

---

## Technical Choices (Design File Only)

| # | Choice | Answer | Why |
|---|---|---|---|
| 9 | Vite 프록시의 `Origin`/`Referer` 및 `Set-Cookie` 처리 | `proxyReq`에서 `Origin`·`Referer`를 `VITE_API_TARGET`으로 재작성하고, 로컬 HTTP(`http://localhost`) 응답의 `Set-Cookie`에서 `Secure`·`Domain` 속성을 제거한다. | 실서버 응답 헤더에 `Strict-Transport-Security`와 동일 출처 정책이 걸려 있어 Safari/일부 브라우저에서 `http://localhost` 세션 쿠키 저장 및 WS/POST Origin 검사가 실패하는 것을 방지한다. |
| 10 | SSE 및 WebSocket 프록시 타임아웃 | `/api` 프록시에 `ws: true`, `timeout: 0`, `proxyTimeout: 0`을 설정한다. | `src/core/realtime/sseManager.ts:60-115`의 장기 SSE 스트림과 `/api/ws/market/v2` WebSocket이 기본 프록시 유휴 타임아웃에 끊기지 않도록 보장한다. |
| 11 | `isUsingMockTransport()`와 어댑터 전송 계층 분리 | `src/core/network/httpClient.ts:53-55`의 `customTransport !== null` 판별을 명시적 `transportMode: 'mock' \| 'live'` 상태로 분리한다. | `liveAdapterTransport`를 `customTransport`에 연결할 때 `isUsingMockTransport()`가 `true`로 오판되어 목업 로그인 카드·가짜 WS 틱이 활성화되는 버그를 원천 차단한다. |
| 12 | 이기종 타임스탬프 정규화 | ISO-8601 문자열, 숫자 ms/sec, 로그의 `HH:MM:SS` 문자열을 처리하는 단일 `parseTimestampMs()` 헬퍼를 둔다. | 실서버는 엔드포인트마다 ISO 문자열(`event_time`, `balance_observed_at`), epoch sec(`candles.time`), epoch ms(`orderbook.exchange_time`), `HH:MM:SS`(`logs.time`)가 혼재되어 있다. |
| 13 | 전략 비율(`zone_width` / `individual_target`) 양방향 변환 연산 | `Decimal` 고정소수점(`mul(100)` / `div(100)`)으로 변환하고 범위 검증(`0 < rate < 1`)을 강제한다. | 실서버는 소수(`0.045`), UI는 퍼센트(`4.5`)를 쓰므로 JS float 오차와 100배 오기입 사고를 방지한다 (`src/core/math/decimal.ts`). |
| 14 [confirmed by default] | 쓰기 페이로드 키 확정 방법 | 원본 번들(`app.pretty.js`) 대조 완료: (1) `POST /accounts/probe` 및 `POST /accounts`는 `secret`(not `api_secret`) 사용, `probe` 응답 별칭은 `account_alias`; (2) `GET /notifications`는 배열 `[{ provider, destination, interval_minutes, token_configured, last_status, last_sent_at, next_send_at }]`, `PUT /notifications/{provider}`는 `{ destination, interval_minutes }`; (3) `PUT /watchlist/{sym}`은 `{ base_asset, category }`, `PATCH /watchlist/{sym}/favorite`은 `{ is_favorite }`; (4) `PUT /strategy-allocations`는 `zone_width`/`individual_target`/`trend[].take_profit` 소수 문자열, `PUT /settings`는 `{ mode, exchange, capital, total_units, symbols: [...] }`; (5) 일시정지 경로는 `/bot/stop`, `/strategies/trend/stop`(Zone 시작/정지도 `/bot/start`, `/bot/stop`). | `api_batch1~3.json`은 읽기 전용 캡처이므로 쓰기 바디 추측을 배제하고 원본 클라이언트와 100% 동일한 페이로드를 보장한다. |
| 15 | 환경변수 및 로컬 시크릿 관리 | `.env.example`만 Git 추적하고 `.env.local`·`.env.*.local`은 `.gitignore`에 추가한다. | 개인용 타깃 URL이나 쓰기 플래그 설정이 실수로 원격 저장소에 커밋되는 것을 방지한다. |
