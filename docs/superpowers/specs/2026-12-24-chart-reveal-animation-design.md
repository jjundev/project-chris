종목 차트 데이터가 로드될 때 왼쪽에서 오른쪽으로 부드럽게 펼쳐지는 좌→우 리빌 애니메이션을 추가합니다.

## 요청 이해
| # | 요청하신 내용 | 적용 결과 |
|---|---|---|
| 1 | "그래프가 로딩될 때, 왼쪽에서부터 오른쪽으로 그래프가 촤라락 펼쳐지는 효과를 추가해줘." | 캔들 데이터 로딩이 끝나 차트가 그려지는 순간, 캔버스 배경색과 같은 GPU 커튼이 왼쪽에서 오른쪽으로 `820ms` 동안 부드럽게 미끄러져 열리며 그래프(캔들/라인·거래량)가 좌→우로 펼쳐집니다. |

## 말씀하지 않아서 제가 정한 부분   (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 ❓ | 어떤 차트 화면에 적용할지 | **[confirmed]** 종목 상세 차트(`SymbolDetailPage`)에만 적용 | 변곡점 분석 차트(`InflectionPage`)에도 함께 적용 |
| 3 ❓ | 언제 리빌 애니메이션을 재생할지 | **[confirmed]** 종목 진입 · 타임프레임 변경(`1m`~`1d`) · 새로고침(당겨서 새로고침 포함) 완료 시 재생 (캔들↔라인 전환은 기존 160ms 페이드 유지, 실시간 WebSocket 틱 갱신에서는 재생 안 함) | 종목 최초 진입 시 1회만 재생 / 캔들↔라인 전환 시에도 좌→우 리빌 재생 |
| 4 | 펼침 연출 방식과 속도 | **[confirmed]** `820ms` 완만한 감속 이징(`cubic-bezier(0.22, 0.61, 0.36, 1)`)과 `48px` 소프트 페더의 좌→우 GPU 커튼 와이프 (Y축 흔들림·WebSocket 충돌 없음) | 더 빠르게(`320ms`) / 더 여유롭게(`680ms`) / 캔들 데이터를 왼쪽부터 순차 투입 |
| 5 | 차트 위 `최고`/`최저` 콜아웃·평단선 배지 노출 타이밍 | **[confirmed by default]** 커튼이 차트와 오버레이를 함께 덮어, 와이프가 지나가는 X 위치에 맞춰 차트와 함께 순차 노출 | 오버레이는 처음부터 표시하고 차트만 펼침 / 차트가 다 펼쳐진 뒤 오버레이 페이드인 |
| 6 | 펼쳐지는 도중 사용자가 차트를 터치·스크럽하거나 다른 타임프레임을 누를 때 | **[confirmed by default]** 터치/포인터 입력 시 커튼을 즉시 해제해 조작을 막지 않고, 타임프레임 연타 시 이전 리빌을 취소한 뒤 새 데이터 도착 시 처음부터 다시 재생 | 애니메이션이 끝난 뒤에만 조작 허용 |

**따르는 기존 규칙:** `prefers-reduced-motion: reduce` 설정 시 애니메이션을 비활성화합니다 (`src/features/trading-chart/tradingChart.css:841-849`). 실시간 WebSocket 캔들 업데이트는 기존대로 즉시 반영되며 리빌을 재실행하지 않습니다 (`src/features/trading-chart/SymbolDetailPage.tsx:359-435`).
**포함되지 않음:** 차트 스켈레톤 로딩 UI 자체의 변경 — 기존 스켈레톤이 사라지고 데이터가 그려지는 시점부터 리빌이 시작됩니다.
4개의 기술 선택은 설계 파일에만 기록했습니다: `docs/superpowers/specs/2026-12-24-chart-reveal-animation-design.md`

---

## Implementation Spec

### Files to Touch
- `src/features/trading-chart/SymbolDetailPage.tsx`
- `src/features/trading-chart/tradingChart.css`
- `src/features/trading-chart/__tests__/tradingChart.test.tsx`

*(If `#2` is changed to include `InflectionPage`, also touch `src/features/inflection/InflectionPage.tsx` and `src/features/inflection/inflection.css` using the same curtain pattern.)*

### State & Data Flow (`SymbolDetailPage.tsx`)
1. Add reveal state:
   - `const [revealSeq, setRevealSeq] = useState(0);`
   - `const [isRevealing, setIsRevealing] = useState(false);`
   - `const revealTimerRef = useRef<number | null>(null);`
2. Helper `prefersReducedMotion()`:
   - Checks `typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches`.
3. Helper `cancelReveal()`:
   - Clears `revealTimerRef.current` if active and sets `isRevealing(false)`.
4. Trigger inside `fetchCandles`:
   - On start of `fetchCandles`, call `cancelReveal()` so rapid timeframe switches cleanly reset any in-flight reveal.
   - When `api.get(...)` resolves with `seq === candlesReqSeqRef.current` and `list.length > 0`:
     - Call `setCandles(list)`.
     - If `!prefersReducedMotion()` and canvas is supported (`!chartFallback`):
       - Increment `setRevealSeq((prev) => prev + 1)` and set `setIsRevealing(true)`.
       - Schedule a safety fallback timer (`560ms`, slightly longer than `480ms`) to call `setIsRevealing(false)` in case `onAnimationEnd` does not fire (e.g., background tab or headless test environment).
   - Never trigger `revealSeq` from `subscribeMarketWs` `onData` handlers.
5. Reset on symbol change / unmount:
   - Call `cancelReveal()` on `symbol` change and on unmount cleanup.
6. User interruption:
   - Attach `onPointerDown={isRevealing ? cancelReveal : undefined}` on `.zr-chart-viewport` so any touch/drag/scrub immediately dismisses the curtain without blocking interaction.
7. Render curtain inside `.zr-chart-viewport` (after `.zr-chart-overlay-layer`, before `<TossScrubTooltip />`):
   ```tsx
   {isRevealing && !chartFallback && candles.length > 0 && (
     <div
       key={revealSeq}
       className="zr-chart-reveal-curtain"
       data-testid="chart-reveal-curtain"
       aria-hidden="true"
       onAnimationEnd={cancelReveal}
     />
   )}
   ```

### Styling (`tradingChart.css`)
- `.zr-chart-reveal-curtain`:
  - `position: absolute; inset: 0; left: -24px; z-index: 6; pointer-events: none;`
  - Background: `linear-gradient(90deg, transparent 0px, var(--ds-color-bg-canvas) 24px, var(--ds-color-bg-canvas) 100%)` (gives a 24px soft leading feather as it sweeps right, matching both light & dark canvas themes using strictly Tier 2 semantic token `--ds-color-bg-canvas`).
  - `will-change: transform;`
  - `animation: zr-chart-reveal-wipe 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards;`
- `@keyframes zr-chart-reveal-wipe`:
  - `from { transform: translate3d(0%, 0, 0); }`
  - `to { transform: translate3d(100%, 0, 0); }`
  - Note: because `left: -24px`, `translate3d(100%, 0, 0)` moves the entire element (including the 24px soft feather) completely past the right edge of `.zr-chart-viewport` (`overflow: hidden` on `.zr-chart-stage` clips it cleanly).
- Under `@media (prefers-reduced-motion: reduce)`:
  - `.zr-chart-reveal-curtain { display: none; animation: none; }`

### Error Handling & Edge Cases
- Empty candles or API error: `isRevealing` stays `false`; error card / fallback is never hidden by a curtain.
- Chart tab hidden (`activeTab !== 'chart'`): if timeframe/symbol reloads while chart tab is hidden, safety timeout clears `isRevealing` so the chart is never stuck covered when returning to the tab.
- Candle ↔ Line toggle: keeps existing `zr-chart-viewport--crossfade` (160ms) unless `#3` is changed by user.

### Verification Plan
- Unit/component tests in `src/features/trading-chart/__tests__/tradingChart.test.tsx`:
  1. Initial candle load mounts `[data-testid="chart-reveal-curtain"]` and removes it on `animationEnd` (and via timeout fallback).
  2. Switching timeframe (`15m` → `1h`) replays the reveal curtain with incremented key.
  3. `pointerDown` on `.zr-chart-viewport` immediately dismisses the curtain.
  4. Live WebSocket candle update does NOT mount the curtain.
  5. `prefers-reduced-motion: reduce` does NOT mount the curtain.
- Run `npm run typecheck`, `npm test`, `npm run check:tokens`, `npm run build`, and visually verify in the live built-in browser.

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 7 | GPU 리빌 레이어 구현 방식 | `translate3d(0% → 100%)` 커튼 + 좌측 `24px` 소프트 페더(`--ds-color-bg-canvas`), `z-index: 6` | `transform` 전용으로 60fps GPU 합성을 보장하며, `lightweight-charts` 캔버스 리레이아웃·Y축 점프·WebSocket 틱 충돌을 원천 차단. `.zr-chart-overlay-layer`(`z-index: 4`, `tradingChart.css:256`) 위, `.zr-scrub-overlay`(`z-index: 7`, `tradingChart.css:300`) 아래에 배치. |
| 8 | WebSocket 실시간 틱 격리 | `revealSeq`는 `fetchCandles` 성공 시에만 증가 (`SymbolDetailPage.tsx:287-308`), `subscribeMarketWs`에서는 미호출 (`SymbolDetailPage.tsx:359-435`) | 실시간 캔들 갱신마다 차트가 다시 덮이는 깜빡임을 방지. |
| 9 | 모션 축소 및 폴백 환경 가드 | `matchMedia('(prefers-reduced-motion: reduce)')` + CSS `@media` 이중 가드, `chartFallback` 시 미렌더 (`SymbolDetailPage.tsx:1645`) | 접근성 규칙(`tradingChart.css:841-849`) 준수 및 캔버스 미지원 환경에서 폴백 문구가 가려지지 않도록 보장. |
| 10 | 애니메이션 종료 보장 | `key={revealSeq}` 리마운트 + `onAnimationEnd` + `560ms` 안전 타이머 + `pointerdown` 즉시 해제 | 백그라운드 탭·JSDOM·사용자 조기 터치 등 어떤 상황에서도 커튼이 화면에 남지 않도록 보장. |
