종목 목록(`/markets`)의 **관심 종목·전체 종목** 모두에서 화면에 보이는 종목의 가격·등락률을 미리 보여주고, 가격 변동을 **6초 주기 슬롯머신(`RollingNumber`)**으로 갱신합니다.

## 요청 정리
| # | 요청하신 내용 | 반영 결과 |
|---|---|---|
| 1 | "갱신주기 6초, 전체종목 가격 미리보기까지 구현하자" | `관심 종목`뿐 아니라 `전체 종목` 탭에서도 현재 보이는 종목들의 가격·등락률을 `/api/market/ticker`로 조회해 표시하고, 이후 가격 변동은 6초 주기로 슬롯머신(`RollingNumber`) 애니메이션으로 갱신합니다. |

## 말씀하지 않으셔서 제가 정한 사항   (모두 확정됨)
| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 2 | `전체 종목`에서 페이지당 표시를 50·100·200개로 늘렸을 때 요청량 제어 | 화면에 보이는 행(+위아래 200px 여유, 최대 25개)만 동시 6개씩 배치로 6초마다 갱신하고, 스크롤로 벗어난 행은 마지막 가격을 유지 | 현재 페이지 전체(최대 200개)를 6초마다 전부 조회 / 스크롤 진입 시 1회만 조회하고 6초 자동 갱신은 관심 종목만 유지 | [confirmed] |
| 3 | 6초마다 가격이 바뀔 때의 시각 연출 | 기존 배경 점멸(`PriceFlash`)을 빼고 **가격 숫자만 `RollingNumber`(슬롯머신)** 적용, 아래 등락률(`+3.05%`)은 정적 텍스트로 동시 갱신 | `RollingNumber` + `PriceFlash`(배경 점멸) 함께 유지 / 가격과 등락률 모두 `RollingNumber` 적용 | [confirmed] |
| 4 | `전체 종목` 진입·페이지 이동 직후 아직 가격 응답이 오기 전 | 첫 응답은 6초를 기다리지 않고 도착 즉시 표시하며, 로딩 중에는 짧은 인라인 스켈레톤 바를 보여주고 실패(404 등) 시 `-` 표시 | 로딩 중에도 기존처럼 `-` 표시 | [confirmed by default] |
| 5 | 브라우저 탭이 백그라운드로 내려갔을 때 | 백그라운드에서는 6초 폴링을 일시 정지하고, 탭으로 돌아오면 즉시 1회 갱신 | 백그라운드에서도 계속 6초마다 폴링 | [confirmed by default] |
| 6 | 홈·종목 상세·호가창의 실시간 가격 주기 | 전역 `MarksContext`(4초)는 그대로 두고 `MarketsPage` 내부 표시 스냅샷만 6초 주기로 반영 | 전역 `MarksContext` 주기까지 6초로 통일 | [confirmed by default] |

- **2번 참고**: 현재 백엔드에는 전 종목 일괄 티커 API가 없어 종목당 1회씩 `/api/market/ticker`를 호출해야 합니다. 뷰포트 상한(최대 25개)이 없으면 200개 보기에서 6초마다 200건의 요청이 발생해 거래소·서버 레이트 리밋에 걸릴 수 있습니다.

**따르는 기존 규칙:** `RollingNumber`는 사용자의 모션 설정 및 `prefers-reduced-motion`을 자동 준수합니다(`src/components/ui/RollingNumber.tsx:36,106`). 관심 종목·전체 종목 탭의 페이지네이션·검색·Guest 읽기 전용 권한 규칙은 그대로 유지합니다(`src/features/markets/MarketsPage.tsx:715-777`).
**미포함:** 백엔드 일괄 시세 API(`/api/market/tickers`) 추가 및 미방문 페이지까지 포함한 558개 전체 기준 가격순·등락률순 정렬 — 백엔드 계약 변경이 필요한 별도 작업이며, 현재 구조에서는 이미 조회된 종목 기준으로만 정렬됩니다.
4개의 기술 선택은 문서에만 기록했습니다: `docs/superpowers/specs/2026-12-24-markets-all-price-preview-rolling-design.md`

---

## Implementation Spec

### Files to Touch
1. `src/features/markets/MarketsPage.tsx`
2. `src/features/markets/markets.css`
3. `src/features/markets/__tests__/markets.test.tsx`

### Constants & State
- `TICKER_POLL_MS = 6_000` (was `10_000`)
- `PRICE_DISPLAY_CADENCE_MS = 6_000`
- `MAX_VISIBLE_POLL_SYMBOLS = 25`
- `TICKER_CONCURRENCY = 6`
- `VIEWPORT_PREFETCH_MARGIN = '200px 0px'`
- New state/refs in `MarketsPage`:
  - `inViewportSymbols: Set<string>` — tracked via a shared `IntersectionObserver` (`rootMargin: VIEWPORT_PREFETCH_MARGIN`) attached to each rendered row shell (`data-symbol={row.symbol}`). Falls back to the first `MAX_VISIBLE_POLL_SYMBOLS` items of `visibleRows` when `IntersectionObserver` is unavailable or before the first intersection callback fires for the current row list.
  - `loadingTickerSymbols: Set<string>` — symbols currently awaiting their very first `/api/market/ticker` response (cleared on settle).
  - `committedPrices: Record<string, { price: string | null; changePct: string | null }>` — 6-second display snapshot used by rendered rows:
    - **Immediate first-paint rule**: whenever a symbol has no committed price yet (`committedPrices[sym]?.price == null`) and a live price becomes available from `marks` or `tickers`, commit it immediately so users never wait 6 seconds for initial prices.
    - **6-second cadence rule**: subsequent changes to `marks` or `tickers` are buffered in `latestSnapshotRef` and flushed into `committedPrices` on a 6-second interval (`PRICE_DISPLAY_CADENCE_MS`), aligned with `TICKER_POLL_MS`.
    - **Scope reset rule**: when `exchange` or `mode` changes, immediately clear `tickers`, `loadingTickerSymbols`, and `committedPrices`.

### Concurrency-Limited Ticker Poller
- Helper `fetchTickersWithConcurrency(symbols, concurrency, fetcher, isCancelled)`:
  - Runs at most `TICKER_CONCURRENCY` (6) parallel `/api/market/ticker?mode=${mode}&symbol=${encodeURIComponent(sym)}` requests via worker loop.
  - Skips polling when `document.visibilityState === 'hidden'`; attaches a `visibilitychange` listener that triggers an immediate refresh on return to `'visible'`.
  - Target symbol set (`pollSymbolsKey`):
    - Derived from `visibleRows` filtered by `inViewportSymbols` (preserving visual order), capped at `MAX_VISIBLE_POLL_SYMBOLS` (25). If `inViewportSymbols` has no overlap with `visibleRows` yet (initial mount or jsdom), falls back to `visibleRows.slice(0, MAX_VISIBLE_POLL_SYMBOLS)`.
  - On each settled chunk or completion, updates `tickers` state and removes settled symbols from `loadingTickerSymbols`.

### Row Rendering & Styling
- In `MarketsPage.tsx` row `right` column:
  - If `displayPrice === null && isInitialTickerLoading`: render `<span className="zr-market-price-skeleton" aria-hidden="true" />` (subtle shimmer pill using Tier 2 tokens `--ds-color-bg-subtle` / `--ds-radius-xs`, GPU-only opacity pulse, respects `prefers-reduced-motion`).
  - Else if `displayPrice !== null`: render `<RollingNumber value={formatPrice(row.symbol, displayPrice)} resetKey={`${exchange}:${mode}:${row.symbol}`} className="ds-type-body2 ds-tabular-nums zr-market-price-value" />`.
  - Else: render `<span className="ds-type-body2 ds-tabular-nums zr-market-price-value">-</span>`.
  - Below price: render `changePct` when non-null as static `<span className="ds-type-caption2 ds-tabular-nums ...">`.
- Remove unused `PriceFlash` import from `MarketsPage.tsx` (if choice #3 confirmed as `RollingNumber` only).

### Verification & Testing
- Extend `src/features/markets/__tests__/markets.test.tsx`:
  1. Switching to `전체 종목` tab triggers `/api/market/ticker` requests for the visible page's symbols (up to cap) and renders their prices + change percentages.
  2. Advancing timers by 6s (`vi.useFakeTimers` or controlled clock) re-polls visible symbols and updates the displayed `RollingNumber` value (while intermediate `marks` updates before 6s do not jitter the displayed price).
  3. Switching `pageSize` or paginating to page 2 fetches page 2's symbols cleanly without leaking stale requests.
- Run `npm run typecheck`, `npm test`, `npm run build`, and live browser verification on `http://localhost:5175/markets`.

---

## Technical Choices
| # | Choice | Answer | Why | Status |
|---|---|---|---|---|
| 7 | Concurrency limit for `/api/market/ticker` batches | 6 concurrent requests per wave via worker pool | Avoids HTTP/1.1 connection starvation and backend/exchange burst limits while loading 20 rows in ~3–4 short waves. | [confirmed by default] |
| 8 | `IntersectionObserver` fallback (jsdom / initial mount) | Fall back to `visibleRows.slice(0, 25)` until observer reports visible rows | Keeps unit tests (`jsdom`) and first-paint immediate fetch working without waiting a frame for observer callbacks. | [confirmed by default] |
| 9 | Scope change (`exchange` / `mode`) cache handling | Immediately clear `tickers`, `loadingTickerSymbols`, and `committedPrices` on scope change | Prevents prices from a previous exchange/mode from flashing or rolling into the new scope's rows (`MarketsPage.tsx:163-165`). | [confirmed by default] |
| 10 | `RollingNumber` `resetKey` | `${exchange}:${mode}:${row.symbol}` | Ensures scope switches or recycled row positions never trigger a false directional roll animation (`src/components/ui/RollingNumber.tsx:48`). | [confirmed by default] |
