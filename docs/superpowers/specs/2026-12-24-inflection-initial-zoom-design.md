변곡점 비교 화면(`/inflection`)에 진입했을 때 500봉이 로드됐는데도 1~2개의 거대한 캔들로 확대되어 보이는 레이스 컨디션 버그를 막고, 진입·타임프레임 전환 시 항상 적당한 배율의 최근 파동이 보이도록 고칩니다.

## 요청하신 내용 정리
| # | 요청하신 내용 | 적용 결과 |
|---|---|---|
| 1 | "변곡점 화면으로 들어왔더니 갑자기 큰 캔들이 보여서 놀랐어." | 초기 500봉 로드 전 실시간 캔들 WS가 먼저 들어와 1~2봉짜리 구간으로 자동 backfill 및 뷰포트가 고정되던 원인을 제거하고, 진입 시 최근 파동과 피벗이 한눈에 보이는 정상 배율로 차트를 표시 |

## 말씀하지 않으셔서 제가 정한 부분 (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 ❓ **[confirmed]** | 변곡점 화면 첫 진입 또는 타임프레임·계정 전환 시 차트에 한 번에 보여줄 초기 봉 개수 | 최근 80개 봉 (모바일 390px 기준 캔들 약 4px 간격, 파동과 H/L 피벗이 한눈에 보임, 오른쪽 여백 6봉 유지) | 최근 50개 봉 (캔들 크게, 직전 흐름 집중) / 최근 120개 봉 (더 긴 파동 한눈에) / 로드된 500봉 전체 맞춤 (`fitContent`) |
| 3 **[confirmed by default]** | 초기 500봉 REST 로드 완료 전에 실시간 캔들 WebSocket 메시지가 먼저 도착했을 때 | 초기 히스토리가 채워지기 전에는 WS 캔들을 차트에 선반영하지 않고 무시 (기존 실시간 티커 처리와 동일) | WS 캔들을 별도 버퍼에 모아두었다가 REST 완료 후 병합 |
| 4 **[confirmed by default]** | 차트를 왼쪽 끝으로 스크롤할 때 자동 과거 데이터 불러오기(backfill) 작동 조건 | 초기 로딩과 초기 뷰포트 적용이 끝난 뒤, 20봉 이상 로드된 상태에서 왼쪽 끝(`from < 20`)에 도달했을 때만 작동 | 자동 backfill을 끄고 '과거' 버튼 클릭 시에만 불러오기 |
| 5 **[confirmed by default]** | 사용자가 핀치·휠로 차트를 직접 확대할 때 최대 캔들 크기 제한 여부 | 수동 확대는 기존처럼 제한 없이 허용 (진입·타임프레임 전환 시에만 초기 배율로 리셋) | 수동 확대 시에도 최대 캔들 너비 상한(예: 24px)을 두어 과도한 확대 방지 |
| 6 **[confirmed by default]** | 기준 종목을 바꾸거나 비교 종목을 추가·제거할 때 현재 보고 있는 줌/스크롤 위치 처리 | 사용자가 보고 있던 현재 줌/스크롤 구간을 유지 (단, 비정상적으로 5봉 미만만 보이는 상태면 초기 배율로 복구) | 종목을 바꾸거나 추가·제거할 때마다 항상 초기 봉 개수로 리셋 |

**이미 코드에 있는 규칙:** 초기 로드 500봉 / 과거 추가 500봉 / 최대 3,000봉 제한 (`src/features/inflection/InflectionPage.tsx:86-88`), 실시간 티커 가격은 해당 종목 캔들이 1개 이상 로드된 뒤에만 반영 (`src/features/inflection/InflectionPage.tsx:550`), 차트 오른쪽 여백 6봉 (`src/features/inflection/InflectionPage.tsx:864`).
**이번에 포함하지 않은 것:** 종목 상세 차트(`SymbolDetailPage`)의 줌·여백 로직 변경 — 해당 화면은 자동 backfill 및 초기 WS 선반영 구조가 달라 이번 현상과 무관.
기술 선택 3가지는 설계 문서에만 기록했습니다: `docs/superpowers/specs/2026-12-24-inflection-initial-zoom-design.md`

---

## Implementation Spec

### Root Cause Summary
In `src/features/inflection/InflectionPage.tsx`:
1. On mount (or scope/interval change), `loadCandlesForSymbols(selectedSymbols, true)` starts async REST fetches (`INITIAL_LIMIT = 500`) while `subscribeMarketWs({ channel: 'candle' })` (`InflectionPage.tsx:577-598`) connects immediately.
2. Unlike `applyLivePrice` (`InflectionPage.tsx:550`, which returns early when `!bars || bars.length === 0`), the `candle` WS handler merges incoming 1–2 live bars into an empty array before REST resolves.
3. Effect #4 (`InflectionPage.tsx:1110-1169`) pushes those 1–2 bars via `series.setData(...)`. `lightweight-charts` fires `onVisibleLogicalRangeChange` (`InflectionPage.tsx:900-903`) with `range.from < 20`.
4. `onVisibleLogicalRangeChange` does not check loading state or bar count, so it immediately triggers `handleBackfill()`. `handleBackfill()` saves `pendingVisibleRangeRef.current = chart.timeScale().getVisibleRange()` (`InflectionPage.tsx:695`), capturing only the 1–2 bar timestamp span (e.g., `11:00`–`11:15`).
5. When the 500-bar REST response arrives, Effect #4 applies `chart.timeScale().setVisibleRange(saved)` (`InflectionPage.tsx:1163`), locking the entire 500-bar chart onto 2 giant candles.
6. Additionally, there is no explicit initial viewport setup on first load or interval/scope switch, and `pendingVisibleRangeRef` is not cleared when `replaceAll` loads begin.

### Files to Touch
- `src/features/inflection/InflectionPage.tsx`
- `src/features/inflection/__tests__/inflection.test.tsx`

### Constants & Refs (`InflectionPage.tsx`)
- Add constants:
  - `INITIAL_VISIBLE_BARS = 80` (or user-confirmed value from `#2`)
  - `CHART_RIGHT_OFFSET_BARS = 6` (reuse existing `rightOffset: 6`)
  - `MIN_BACKFILL_BARS = 20`
  - `MIN_HEALTHY_VISIBLE_BARS = 5`
- Add refs alongside existing chart refs (`InflectionPage.tsx:450-457`):
  - `isInitialLoadingRef = useRef(false)` (kept in sync with `isInitialLoading` and updated synchronously inside `loadCandlesForSymbols`)
  - `needsInitialViewportRef = useRef(true)` (set `true` on mount and whenever `replaceAll` fetch starts for scope/interval change)

### Data Flow & Guards
1. **WS candle guard (`InflectionPage.tsx:577-598`)**:
   - Inside `unsubCandle`'s `onData`, check `if (isInitialLoadingRef.current) return;` and inside `setCandlesBySymbol((prev) => ...)`, return `prev` if `const existing = prev[sym]; if (!existing || existing.length === 0) return prev;`.
   - This mirrors `applyLivePrice` (`InflectionPage.tsx:550`) and prevents WS from seeding 1–2 phantom bars before REST history arrives.
2. **Initial load reset (`loadCandlesForSymbols`, `InflectionPage.tsx:480-520`)**:
   - When `replaceAll` is `true`:
     - Set `isInitialLoadingRef.current = true`
     - Set `needsInitialViewportRef.current = true`
     - Clear `pendingVisibleRangeRef.current = null` (so any in-flight backfill range from a previous scope/interval can never poison the new load)
   - When `replaceAll` finishes (for the latest `seq`):
     - Set `isInitialLoadingRef.current = false`
3. **Auto-backfill & `pendingVisibleRangeRef` guards (`InflectionPage.tsx:684-725`, `900-903`)**:
   - In `onVisibleLogicalRangeChange`: guard `if (range && range.from < MIN_BACKFILL_BARS && !isInitialLoadingRef.current && !needsInitialViewportRef.current) { void handleBackfillRef.current(); }`.
   - In `handleBackfill`:
     - Guard `if (backfillInFlightRef.current || isInitialLoadingRef.current) return;`.
     - Only include `eligible` symbols where `bars && bars.length >= MIN_BACKFILL_BARS && bars.length < MAX_BARS`.
     - Capture `pendingVisibleRangeRef.current` only if `range.from < range.to` (i.e. spans more than a single bar).
4. **Initial viewport application & degenerate-zoom recovery (Effect #4, `InflectionPage.tsx:1110-1169`)**:
   - After pushing `setData` for all managed series:
     - Determine `primaryBars = candlesBySymbol[primarySymbol] ?? []`.
     - If `pendingVisibleRangeRef.current` is set and `!needsInitialViewportRef.current`: restore via `chart.timeScale().setVisibleRange(saved)`.
     - Else if `needsInitialViewportRef.current && primaryBars.length >= 2`:
       - Compute `from = Math.max(0, primaryBars.length - INITIAL_VISIBLE_BARS)` and `to = primaryBars.length - 1 + CHART_RIGHT_OFFSET_BARS`.
       - Call `chart.timeScale().setVisibleLogicalRange({ from, to })`.
       - Set `needsInitialViewportRef.current = false`.
     - Else if `!needsInitialViewportRef.current && primaryBars.length >= MIN_BACKFILL_BARS`:
       - Optionally check current `chart.timeScale().getVisibleLogicalRange()`: if it exists and `logical.to - logical.from < MIN_HEALTHY_VISIBLE_BARS` while switching primary/selected symbols (tracked via a ref when `selectedSymbolsKey` or `primarySymbol` changes), reset to the recent `INITIAL_VISIBLE_BARS` window.

### Verification Plan
1. Unit/component tests in `src/features/inflection/__tests__/inflection.test.tsx`:
   - Verify WS candle arriving before REST resolves does NOT seed 1-bar data or trigger `handleBackfill` / `setVisibleRange`.
   - Verify initial 500-bar load calls `setVisibleLogicalRange({ from: 420, to: 505 })` (for `INITIAL_VISIBLE_BARS = 80`, `rightOffset = 6`).
   - Verify interval change resets initial viewport again and clears any pending backfill range.
   - Verify manual scroll (`from < 20`) after initial load still triggers backfill and preserves visible range.
2. Run `npm run typecheck`, `npm test`, `npm run build`.
3. Live check in the built-in browser at `http://localhost:5175/inflection` to visually confirm candles render at normal width on initial entry and after interval changes.

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 7 | 비동기 콜백(`onVisibleLogicalRangeChange`, `handleBackfill`, `unsubCandle`)에서 로딩 상태 참조 방식 | `isInitialLoadingRef`와 `needsInitialViewportRef`를 함께 유지 | 차트 이벤트 리스너는 마운트 시 1회 등록(`InflectionPage.tsx:841-962`)되므로 React state 클로저 대신 ref로 동기 판별해야 초기 로딩 중 오작동을 차단할 수 있음 |
| 8 | 타임프레임·스코프 전환(`replaceAll = true`) 시 이전 backfill 상태 정리 | `pendingVisibleRangeRef.current = null` 즉시 초기화 | 직전 타임프레임에서 backfill 도중 타임프레임을 바꿨을 때 이전 시간 범위가 새 타임프레임에 적용되는 회귀를 방지 (`InflectionPage.tsx:480-490`) |
| 9 | 초기 뷰포트 계산 API | `setVisibleLogicalRange({ from: Math.max(0, barCount - INITIAL_VISIBLE_BARS), to: barCount - 1 + 6 })` | `rightOffset: 6` (`InflectionPage.tsx:864`)과 동일한 우측 여백을 유지하면서 해상도에 관계없이 일정한 봉 개수를 보여줄 수 있음 (`fitContent()`는 500봉 전체를 압축해 캔들이 1px 미만으로 뭉개짐) |
