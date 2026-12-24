종목 상세 화면(`/markets/:symbol`)의 상단 가격 헤더, 하위 탐색 탭, 차트 캔버스·조작 바·스크럽 툴팁을 토스증권 스타일의 모바일 UX로 개편하고 Zone Recovery 자동매매 봇의 전략·포지션 확인 흐름에 맞게 재구성합니다.

## 요청을 이렇게 이해했어요
| # | 요청하신 내용 | 바뀔 결과 |
|---|---|---|
| 1 | "녹화된 영상의 ui/ux를 참고해서 현재 그래프 화면을 업데이트하자" | 카드 테두리·격자선·TV 워터마크를 걷어낸 무테 캔버스에 화면 내 `최고`/`최저` 가격 표기, 하단 거래량 막대, 캔들↔라인 차트 전환, 차트 아래 타임프레임·도구 바, 드래그 시 좌우로 자동 반전되는 토스식 세로 OHLCV 스크럽 카드를 적용합니다. |
| 2 | "그래프 부분뿐만 아니라, 위쪽의 가격 부분 등등도 수정할거야" | 상단 바를 슬림하게 정리하고(뒤로가기 + 즐겨찾기/변곡점, 스크롤 시에만 종목·가격 노출), 그 아래 토스식 가격 히어로(종목 한글명·티커 뱃지·실시간 도트, 대형 `RollingNumber` 현재가, 기간 대비 변동액·등락률, 보유 시 롱/숏 포지션 요약)와 밑줄 서브 탭(`차트 \| 전략 \| 호가 \| 체결`)을 배치합니다. |

## 직접 정하지 않으셔서 제가 골랐어요   (❓ 답변 필요)
| # | 상황 | 제가 고른 안 | 다른 선택지 |
|---|---|---|---|
| 3 ❓ **[confirmed]** | 상단 가격 아래의 하위 화면 탐색 구조 | 히어로 바로 아래에 `차트 \| 전략 \| 호가 \| 체결` 밑줄 탭을 두고, 기존 하단 3버튼(`호가창`/`전략 요약`/`체결 내역`)과 바텀시트를 인라인 탭 뷰로 교체한다 (`전략`을 `호가`보다 앞에 배치, `체결` 탭에 전체 체결 내역 링크 포함). | 기존 하단 3버튼 + 바텀시트 유지(히어로·차트만 개편) / 2탭(`차트 \| 호가·체결`) + 차트 아래 전략 카드 통합 / 2탭(`차트 \| 호가`) + 하단 고정 `전략 요약` CTA 버튼 |
| 4 ❓ **[confirmed]** | 차트 캔버스 기본 밀도 (토스 간편 뷰 vs 전략 6선·축) | 차트 상단에 토스식 `자세한 차트` 토글을 둔다. 기본(간편 뷰)은 무테·무격자·축 숨김 캔버스에 `최고`/`최저` + 거래량 + 보유 시 평단선(`롱 평단`/`숏 평단`)만 표시하고, `자세한 차트`를 켜면 우측 가격축·하단 시간축·옅은 수평 격자·전략 6선(익절/물타기/평단)·존 음영·`전체 기준선 뷰`/`최신 캔들 맞춤`이 펼쳐진다. | 토글 없이 항상 무테·무격자 캔버스에 전략 6선 + 우측 가격축 상시 표시 / 포지션 보유 종목만 자동으로 전략 6선·축 표시(미보유는 간편 뷰) / 기본 뷰에 평단 대신 최근접 익절·물타기 2선(코리더)만 표시 |
| 5 ❓ **[confirmed]** | 캔들·등락 색상 규칙 | 앱 전체(손익, 호가창, 마켓 목록)와 통일되게 글로벌 기준(상승 초록 `--ds-color-fg-success`, 하락 빨강 `--ds-color-fg-danger`)을 유지한다. | 토스 영상처럼 한국식(상승 빨강 / 하락 파랑)으로 변경 / 차트 설정에서 초록·빨강 ↔ 빨강·파랑 전환 토글 제공 |
| 6 ❓ **[confirmed]** | 상단 현재가 아래 변동액·등락률 기준 | 현재 선택한 타임프레임에서 로드된 구간 첫 봉 시가 대비 현재가 변동을 표시한다 (예: `15m 구간 기준 -$1.420 (-3.79%)`, 타임프레임 변경 시 연동). | 타임프레임과 무관하게 `24시간 전보다` 변동 고정 표시 / 변동률 줄 생략 |
| 7 ❓ **[confirmed]** | 캔들 상세 조회 방식 (드래그 스크럽 vs 기존 말풍선) | 차트를 누르고 좌우로 끌거나 마우스를 올리면 세로 크로스헤어·터치 점과 함께 크로스헤어 좌/우로 자동 반전되는 토스식 세로 플로팅 카드(일시, 시작/마지막/최고/최저, 거래량, 등락률 + 해당 봉 체결·최근접 전략선)가 따라다니고, 손을 떼면 닫힌다 (`chartHelperEnabled`가 꺼져 있으면 미표시). | 기존 클릭-고정 상단 말풍선(`ChartHelperBubble`) 유지하고 거래량만 추가 / 드래그 스크럽 플로팅 카드 + 클릭 고정 병행 |
| 8 **[confirmed by default]** | 영상의 `$ \| 원` 통화 전환 토글 | 넣지 않고 USDT/달러(`$`) 단일 표기를 유지한다 (백엔드에 USD/KRW 환율 API가 없고 모든 잔고·손익이 USDT 기준). | 고정·외부 환율로 추정 원화 참고 표시 추가 |
| 9 **[confirmed by default]** | 타임프레임 및 캔들/라인 전환 바 위치 | 타임프레임 버튼(`1m 5m 15m 1h 4h 1d`)을 차트 바로 아래 중앙에 한 줄로 두고, 좌측에 차트 맞춤/옵션 아이콘, 우측에 캔들↔라인 전환 아이콘을 배치한다 (라인 모드에서는 거래량 숨김, 전환 시 160ms 크로스페이드). | 타임프레임을 차트 상단에 유지하고 캔들/라인 버튼만 추가 / 타임프레임 라벨을 기간형(`1일/1주/3달`)으로 치환 |
| 10 **[confirmed by default]** | 차트 내 `최고`/`최저` 표기 및 거래량 막대 | 현재 화면에 보이는 캔들 구간(줌/패닝 연동)의 최고가 위·최저가 아래에 `최고 $xx` / `최저 $xx`를 직접 표기하고, 하단 ~18% 영역에 반투명 거래량 막대(스크럽 중인 봉만 강조)를 표시한다. | 로드된 전체 200봉 기준 고정 표기 / 거래량 막대 생략 |
| 11 **[confirmed by default]** | TradingView 워터마크 & `마크 실시간` 뱃지 | 차트 좌측 하단 `TV` 로고를 숨기고(`attributionLogo: false`), 상단의 큰 `[마크 실시간]` 박스는 티커 옆 미세 상태 도트 + 짧은 라벨(`실시간`/`스냅샷`)로 슬림화한다. | 기존 우측 `[마크 실시간]` 뱃지 유지 / `TV` 로고 유지 |
| 12 **[confirmed by default]** | 보유 종목 2x3 전략 기준선 요약 스트립 | 포지션이 있는 종목에서는 `차트` 탭의 타임프레임 바 아래에 기존 2x3 전략 기준선 요약(익절/물타기/평단 + 이격률)을 유지해 간편 뷰에서도 6개 수치를 바로 읽게 한다. | `자세한 차트`가 켜졌을 때만 2x3 스트립 표시 / `전략` 탭으로 완전 이동 |
| 13 **[confirmed by default]** | 차트 보기 상태 기억 범위 | 사용자가 선택한 `캔들/라인` 모드와 `자세한 차트` 상태를 `localStorage`에 저장해 다른 종목으로 이동해도 유지한다. | 종목 페이지 진입 시 매번 기본값(캔들 + 간편 뷰)으로 초기화 |

- `#4`는 "처음 열었을 때의 깔끔함(토스 감성)"과 "열자마자 익절·물타기 6선과 가격축을 바로 보는 실전성" 사이의 선택입니다.
- `#7`을 채택하면 `SymbolDetailPage`의 기존 클릭형 상단 말풍선(`ChartHelperBubble`)은 토스식 드래그 스크럽 플로팅 카드로 교체되며, `InflectionPage`의 기존 말풍선은 그대로 유지됩니다.

### Lateral
| # | 기법 | 검토한 후보 | 채택 / 부분 채택 / 폐기 및 이유 |
|---|---|---|---|
| 3 | `inversion` (가정 뒤집기) | ① 상태 적응형 히어로 + 2탭(`차트\|호가·체결`) + 차트 하단 전략 통합 ② 봇 네이티브 탭(`차트\|운용(전략+체결)` + 호가 후순위) ③ 라이브 컨텍스트 고정 분할 드로어 | **부분 채택 (①+②):** 자동매매 봇에서는 `전략`이 수동 매매 잔재인 `호가`보다 우선한다는 ②의 통찰을 반영해 탭 순서를 `차트 \| 전략 \| 호가 \| 체결`로 배치하고, ①의 상태 적응형 히어로(미보유 시 초간결, 보유 시 포지션 요약 노출)를 결합. ②의 전략+체결 합병은 Admin 편집과 로그 성격이 섞여, ③은 모바일 세로 공간 압박 및 Pull-to-Refresh 충돌 위험으로 폐기. |
| 4 | `inversion` (가정 뒤집기) | ① Active Corridor 기본 뷰(평단 대신 최근접 익절·물타기 2선) ② Right-Edge Zone Tape(우측 세로 마커 레일) ③ Chrome-Decoupled X-ray(스크럽 시에만 6선 X-ray 노출) | **유보(대안 후보로 제시):** ①은 롱/숏 양방향 동시 보유 시 최근접 2선 기준이 모호해질 수 있어 `#4`의 선택지로 병기. ②는 `priceToCoordinate` 오버레이 동기화 비용이 크고 과거 캔들과 수평 비교가 약해, ③은 터치 없이 실시간 6선을 상시 관망하기 어려워 폐기하고 토스식 `자세한 차트` 토글을 선도안으로 유지. |

**따르는 기존 규칙:**
- `Guest` 계정은 즐겨찾기 토글과 전략 설정 수정/저장 버튼이 숨겨진 읽기 전용으로 동작합니다 (`src/features/trading-chart/SymbolDetailPage.tsx:1032,1300-1330`).
- `split_strategies === true`일 때는 `PUT /settings`를 직접 호출하지 않고 `/settings/strategy?symbol=...`로 이동합니다 (`src/features/trading-chart/SymbolDetailPage.tsx:1301-1312`).
- 가격 소수점 정밀도(`XRP` 4자리, `DOGE` 5자리, 가격대별 2~5자리)와 `Decimal` 계산을 유지합니다 (`src/core/math/decimal.ts:37-45`).
- 모든 색상은 디자인 시스템 Tier 2 시맨틱 토큰(`--ds-color-*`), 모션은 `transform`/`opacity`와 `prefers-reduced-motion: reduce`를 따릅니다 (`src/features/trading-chart/chartMath.ts:313-340`, `design-system/dist/tokens.css:490-496`).
- `prefs.chartHelperEnabled === false`일 때는 캔들 상세 툴팁을 표시하지 않습니다 (`src/features/trading-chart/SymbolDetailPage.tsx:130-137`).
- 차트 `<canvas>` 위에서 시작하는 드래그는 전역 Pull-to-Refresh가 무시하므로 스크럽·패닝과 충돌하지 않습니다 (`src/app/usePullToRefresh.ts:29`).

**포함되지 않는 것:**
- 영상 하단의 `판매하기 / 구매하기` 수동 주문 버튼, `종목정보 / 옵션 / 커뮤니티` 탭, 알림 벨/더보기 메뉴 — 자동매매 봇 관제 앱으로 수동 주문·커뮤니티 API가 없습니다.
- `InflectionPage`(`/inflection`) 변곡점 비교 차트 변경 — 이번 범위는 종목 상세 화면(`/markets/:symbol`)입니다.

5개의 기술적 선택은 설계 파일에만 적혀 있습니다: `docs/superpowers/specs/2026-12-24-toss-chart-screen-redesign-design.md`

---

## Implementation spec

### Scope & Files to Touch
1. **`src/features/trading-chart/chartMath.ts`**
   - Extend `ChartThemeColors` with `canvasBg` (`--ds-color-bg-canvas`), `volumeDefault`, `volumeActive` (derived from `--ds-color-fg-tertiary` / `--ds-color-fg-secondary` with alpha via canvas normalization, zero raw hex in CSS).
   - Add pure helpers:
     - `computePeriodDelta(candles: readonly CandleBar[], currentPrice: NumericLike)`: returns `{ delta: Decimal, deltaPct: Decimal, basePrice: Decimal } | null` from `candles[0].open` (or fallback `candles[0].close`) to `currentPrice`.
     - `findVisibleHighLow(candles: readonly CandleBar[], visibleFromTime: number | null, visibleToTime: number | null)`: returns `{ highBar: CandleBar, lowBar: CandleBar } | null` across the currently visible time range (falling back to all loaded candles if range is unavailable).
     - `computeTooltipSide(crosshairX: number, containerWidth: number, cardWidth?: number)`: returns `{ side: 'left' | 'right', leftPx: number }` flipping cleanly around the midpoint and clamped inside `[8, containerWidth - cardWidth - 8]`.
     - `formatCompactVolume(volume: number | undefined)`: Korean/numeric compact formatter (e.g. `1.24만`, `842.5`, `-`).
2. **`src/features/trading-chart/chartHelperMath.ts`**
   - Extend `TradingCandleInspection` with `volume: number | null` and `dateLabel` (`YYYY.MM.DD HH:mm` for intraday, `YYYY.MM.DD` for `1d`).
   - Update `buildTradingCandleInspection()` to populate `volume` from `bar.volume ?? null`.
3. **`src/features/trading-chart/TossScrubTooltip.tsx`** *(new focused component)*
   - Renders the Toss-style vertical floating OHLCV card positioned beside the active crosshair (`left` or `right` via `translate3d`), vertical hairline crosshair indicator, and circular touch dot at the close coordinate.
   - Rows: Timestamp title, `시작` (open), `마지막` (close), `최고` (high), `최저` (low), `거래량` (volume, shown when present), `등락률` (signed colored `%`), plus compact sections for matched candle fills (`롱/숏`) and `nearestLevel` when available.
   - Pointer-events none so it never intercepts dragging; respects `prefers-reduced-motion`.
4. **`src/features/trading-chart/SymbolStrategyPanel.tsx`** *(new extracted component)*
   - Extracts the Strategy Summary content (current Long/Short legs with live PnL, Trend vs Zone config, inline Zone edit form when `canInlineEditZone`, 1~3 step Martingale preview, and Admin CTA button) out of `SymbolDetailPage`'s `BottomSheet` so it renders cleanly inside the `전략` inline tab (preserving exact Admin/Guest and `split_strategies` rules).
5. **`src/features/trading-chart/SymbolFillsPanel.tsx`** *(new extracted component)*
   - Renders symbol-filtered recent fills from `dashboard.all_fills ?? dashboard.recent_fills` inside the `체결` inline tab (timestamp KST, `LONG`/`SHORT` badge, `ENTRY`/`CLOSE`, price, qty, net realized PnL), empty state when none, and a bottom button `"전체 체결 내역 보기"` navigating to `/activity/fills?symbol=${encodeURIComponent(symbol)}`.
6. **`src/features/trading-chart/SymbolDetailPage.tsx`**
   - **TopBar**: slim sub-bar (`<` back to `/markets`, right: admin favorite star + `변곡점` button). When `showTopBarPrice` is true (hero scrolled out of view), reveal compact `SymbolBadge` + symbol name + sticky price in TopBar center/title (`data-testid="topbar-sticky-price"`).
   - **Hero Header (`ref={heroPriceRef}`)**:
     - Line 1: `SymbolBadge` + Korean display name from `getMarketSubtitle(symbol)` (or `formatSymbolDisplay(symbol)` fallback) + subtle ticker pill (`SOXS` / `BTC/USDT`) + live status indicator dot (`실시간` / `스냅샷`).
     - Line 2: Large `RollingNumber` (`ds-type-display` / `ds-type-t1` tabular-nums) current price.
     - Line 3: Period delta line (`${interval} 구간 기준 ${signedDelta} (${signedPct})`), colored by sign (neutral when zero or unavailable).
     - Line 4 (conditional when `pairPosition?.long || pairPosition?.short`): existing compact Long/Short position summary pills.
   - **Underline Sub-Tabs**: `<Tab items={[chart, strategy, orderbook, fills]} value={activeTab} onChange={setActiveTab} ariaLabel="종목 상세 섹션" />`.
   - **Chart Tab (`activeTab === 'chart'`)**:
     - Compact top utility row: left `자세한 차트` toggle button (check/circle icon like Toss, `aria-pressed={detailedChart}`), right (only when `detailedChart` is true) compact `라벨` toggle, `전체 기준선`, `최신` reset buttons.
     - Borderless full-bleed chart host (`zr-chart-stage`) blending with `--ds-color-bg-canvas`.
     - Single `lightweight-charts` instance per `symbol` managing 3 series:
       1. `candlestickSeries` (`visible: chartType === 'candle'`)
       2. `lineSeries` (`visible: chartType === 'line'`, smooth line colored by period trend or `--ds-color-fg-success`/`--ds-color-fg-danger`)
       3. `volumeSeries` (`addHistogramSeries`, `priceScaleId: ''`, `scaleMargins: { top: 0.82, bottom: 0 }`, `visible: chartType === 'candle'`)
     - `layout.attributionLogo: false`.
     - `detailedChart` dynamically calls `chart.applyOptions(...)` to toggle `rightPriceScale.visible`, `timeScale.visible`, `grid.horzLines.visible`, and swaps strategy lines between entry-average lines only (simple mode) vs all 6 lines + zone band + badges (detailed mode).
     - In-chart `최고` / `최저` coordinate overlay labels updated on `candles`, `chartType`, and `subscribeVisibleLogicalRangeChange` (RAF-throttled).
     - Scrubbing via `subscribeCrosshairMove` (+ touch press/drag handling & `pointerleave`/`touchend` clear): updates `scrubTime`, `scrubX`, `scrubY`, highlights the active volume bar color, and renders `<TossScrubTooltip />` when `prefs.chartHelperEnabled` is true.
     - **Bottom Control Bar** (directly below chart):
       - Left: fit/reset icon button (`Maximize2` / `RotateCcw` — fits all lines in detailed mode or resets to latest candle).
       - Center: interval pills (`1m 5m 15m 1h 4h 1d`) with Toss-style dark pill active background.
       - Right: Candlestick ↔ Line icon toggle button (`CandlestickChart` / `TrendingUp` from `lucide-react`) triggering 160ms opacity crossfade.
     - Below bottom control bar: 2x3 `strategy-level-strip` when `strategyLines.length > 0`.
   - **Strategy / Orderbook / Fills Tabs**:
     - `strategy`: `<SymbolStrategyPanel ... />`
     - `orderbook`: `<OrderbookView symbol={symbol} compact onOpenFullScreen={() => navigate(`/markets/${symbol}/orderbook`)} />`
     - `fills`: `<SymbolFillsPanel fills={symbolFills} symbol={symbol} ... />`
7. **`src/features/trading-chart/tradingChart.css`**
   - Add Hero Header, full-bleed borderless chart stage (negative horizontal margin on mobile to match viewport bleed cleanly without overflow), `최고`/`최저` callout pills, bottom control strip, `TossScrubTooltip` floating vertical card + crosshair hairline + dot, and crossfade transition respecting `@media (prefers-reduced-motion: reduce)`.
   - Strictly Tier 2/3 `--ds-*` tokens only.
8. **`src/core/storage/storageKeys.ts`** (or `UserPreferencesContext.tsx`)
   - Add persisted UI state for `chartType: 'candle' | 'line'` and `detailedChart: boolean` (validated on read with safe defaults `'candle'` and `false`).

### Data Flow & Error Handling
- Candle fetch (`/api/market/candles`), live mark WS, live candle WS, dashboard fetch, and watchlist fetch remain unchanged in contract.
- When `bar.volume` is missing/undefined on live or historical bars, volume histogram gracefully omits bars (or hides volume row in scrub tooltip) without throwing.
- `supportsChartCanvas()` fallback (`zr-chart-fallback`) remains intact for headless/no-canvas environments.
- Switching tabs preserves `candles`, `dashboard`, and `allocation` state in `SymbolDetailPage`; chart canvas unmounts/remounts cleanly or stays mounted via CSS hiding (`hidden` / `display: none` or clean remount on `activeTab === 'chart'`) so switching `차트 → 호가 → 차트` never refetches candles unnecessarily.

### Testing Strategy
- **Unit tests (`src/features/trading-chart/__tests__/chartHelperMath.test.ts` & `tradingChart.test.tsx`)**:
  - Test `computePeriodDelta`, `findVisibleHighLow`, `computeTooltipSide` (left/right flip & viewport clamp), `formatCompactVolume`.
  - Update `lightweight-charts` mock in `tradingChart.test.tsx` to include `addLineSeries`, `addHistogramSeries`, `subscribeCrosshairMove`, `unsubscribeCrosshairMove`, `timeScale().getVisibleRange()`.
  - Verify: Hero price + period delta rendering, `차트 | 전략 | 호가 | 체결` tab switching, `자세한 차트` toggle revealing strategy controls, `캔들 ↔ 라인` toggle persistence, scrub crosshair showing/hiding `TossScrubTooltip` gated by `chartHelperEnabled`, Guest read-only & `split_strategies` navigation in `전략` tab.
- **Verification**: `npm run typecheck`, `npm test`, `npm run check:tokens`, `npm run build`, plus live visual/interaction verification in the built-in browser at mobile (`390×844`) and desktop viewports.

### Execution note
- Keep overall integration (`SymbolDetailPage.tsx`), `npm run typecheck && npm test && npm run check:tokens && npm run build`, and final browser visual verification in main.
- Pure math/helper updates (`chartMath.ts`, `chartHelperMath.ts`) and isolated subcomponents (`TossScrubTooltip.tsx`, `SymbolStrategyPanel.tsx`, `SymbolFillsPanel.tsx`) are small enough to build cleanly in main or offload as a single read/test-summary step; avoid parallel file-editing subagents without isolated workspaces, and keep any subagent reports to changed files + pass/fail + key errors only.

---

## Technical choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 14 | 차트 시리즈 전환 구현 방식 | 단일 `IChartApi` 인스턴스에 `Candlestick` + `Line` + `Histogram(volume)` 3개 시리즈를 마운트하고 `applyOptions({ visible })`로 토글 | 시리즈를 매번 `removeSeries`/`addSeries` 하지 않아 줌·패닝 상태와 WS 실시간 `update()`가 끊기지 않고, 160ms CSS `opacity` 크로스페이드 구현이 단순함 (`SymbolDetailPage.tsx:450-451` 기존 인스턴스 보존 패턴과 일치). |
| 15 | 탭 전환 시 차트 DOM 유지 전략 | `차트` 탭 패널을 언마운트하지 않고 비활성 시 `hidden`/CSS 비표시 + 재활성 시 `recomputeOverlay()` 호출 | `차트 → 호가 → 차트` 왕복 시 `lightweight-charts` 인스턴스 재생성·스크롤 위치 초기화·깜빡임을 방지. |
| 16 | 스크럽 중 거래량 막대 강조 구현 | `volumeSeries.setData()` 시 기본 반투명 색상을 쓰고, `scrubTime` 변경 시 이전/현재 1~2개 봉만 `volumeSeries.update()`로 강조색 토글 | 전체 200봉 배열을 매 프레임 재생성하지 않아 모바일 60fps 드래그 스크럽 성능 유지. |
| 17 | `최고`/`최저` 콜아웃 좌표 동기화 | `subscribeVisibleLogicalRangeChange` + `ResizeObserver`에서 RAF 1회 병합(`scheduleOverlay`)으로 `timeToCoordinate`/`priceToCoordinate` 계산 | 기존 `recomputeOverlay()` (`SymbolDetailPage.tsx:550-556`)와 동일 루프에 통합해 중복 레이아웃 측정을 방지. |
| 18 | 모바일 무테 차트 풀블리드 구현 | `.zr-chart-stage`에 음수 좌우 마진(`calc(var(--ds-layout-page-gutter-mobile) * -1)`)을 적용하되 데스크톱(`>=768px`)에서는 콘텐츠 폭에 맞춰 라운드 없는 깔끔한 구분 유지 | `AppShell`의 페이지 패딩을 건드리지 않고 다른 화면에 부작용 없이 토스식 좌우 꽉 찬 차트를 구현 (`global.css`의 `overflow-x: clip`과 안전하게 호환). |
