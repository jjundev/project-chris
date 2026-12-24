라인 차트에서 최고·최저 라벨이 엉뚱한 위치와 가격에 표시되는 버그를 고치고, 캔들·라인 각 모드에 맞는 최고·최저 기준과 표기를 정리합니다.

## 요청 이해
| # | 요청하신 내용 | 적용 결과 |
|---|---|---|
| 1 | "왜 촛불이랑 그래프랑 최고 최저값이 다르게 나와?" / "수정 방향을 구체화하자." | `findVisibleHighLow`가 차트 모드(캔들 vs 라인)에 맞춰 정확한 최고·최저 봉을 찾도록 수정해, 라인 차트에서 꼬리 봉의 종가가 선 중간에 잘못 찍히는 버그를 없앱니다. |

## 말씀하지 않아서 제가 정한 부분   (확정됨)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 | 라인 모드에서 최고·최저를 어떤 가격 기준으로 잡을지 | 라인이 실제로 그리는 **종가(`close`) 기준** 최고·최저 봉을 찾아 선의 진짜 꼭대기·바닥에 표시 (캔들 모드는 기존대로 꼬리 포함 `high`/`low` 기준) `[confirmed]` | 캔들·라인 모두 꼬리 포함 `high`/`low`로 통일하고 라인에 얇은 고스트 꼬리 핀으로 연결 / 라인 모드에서는 차트 내 콜아웃을 빼고 상단 요약 영역에 실제 `high`/`low`만 표시 |
| 3 | 라인 모드 콜아웃 라벨 문구 | **`종가 최고` / `종가 최저`**로 표기해 캔들 모드(`최고` / `최저`)와 숫자가 다른 이유를 바로 알 수 있게 함 `[confirmed]` | 캔들·라인 모두 `최고` / `최저`로 통일 (더 간결함) / 꼬리가 종가 범위를 크게 벗어날 때만 보조 태그(`꼬리 $859.88`) 함께 표시 |
| 4 | 동점(같은 최고가·최저가) 봉이 여러 개일 때 위치 | 더 최근(오른쪽) 봉에 표시 (기존 동작 유지) `[confirmed by default]` | 가장 먼저 나온(왼쪽) 봉에 표시 |
| 5 | 라벨이 차트 좌우 경계에 가까울 때 클램프 여백 | `종가 최고/최저` 문구 길이를 고려해 좌우 안전 여백을 넉넉히 잡아 화면 밖으로 잘리지 않게 보정 `[confirmed by default]` | 기존 고정 여백(`54px`) 유지 |

> **#2 참고:** 꼬리 포함 `high`/`low`를 라인 모드 Y축까지 강제 통일하면, SK하이닉스처럼 순간 긴 꼬리가 발생한 구간에서 라인 그래프 전체가 위쪽으로 납작하게 눌립니다.

### Lateral
| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 2 | 가정 뒤집기 (`inversion`) | ① 고스트 꼬리 스템+핀으로 라인에서도 실제 `high`/`low` 표시 ② 라인 모드 차트 내 콜아웃 제거 후 상단 요약 바에 실제 `high`/`low` 표시 ③ 종가 기준 콜아웃 유지 + 꼬리 이탈 시 보조 태그 표시 | ① 기각 (모바일 `390×844`에서 긴 꼬리가 라인 전체 Y축을 심하게 압축; #2 다른 선택지에 포함) / ② 기각 (토스식 차트 내 시점 직관성 상실; #2 다른 선택지에 포함) / ③ 부분 채택 (종가 기준을 지키되 #3에서 `종가 최고`/`종가 최저` 라벨 구분 및 보조 태그 선택지로 반영) |

**따르는 기존 규칙:** 현재 화면에 보이는 시간 범위(`getVisibleRange()`) 내의 캔들만 대상으로 최고·최저를 계산합니다 (`src/features/trading-chart/SymbolDetailPage.tsx:702-715`).
**포함되지 않음:** `15m 구간 기준` 등락률 계산 방식 — 첫 봉 시가 대비 현재가 비교는 캔들/라인과 무관하게 동일하게 유지됩니다.
3개의 기술 선택은 설계 파일에만 기록했습니다: `docs/superpowers/specs/2026-12-24-chart-highlow-mode-alignment-design.md`

---

## Implementation Spec

### Files to Touch
- `src/features/trading-chart/chartMath.ts`
- `src/features/trading-chart/SymbolDetailPage.tsx`
- `src/features/trading-chart/__tests__/tradingChart.test.tsx`

### Interface & Data Flow
1. `findVisibleHighLow` in `src/features/trading-chart/chartMath.ts`:
   ```ts
   export type HighLowPriceMode = 'candle' | 'line';

   export function findVisibleHighLow(
     candles: readonly CandleBar[],
     visibleFromTime: number | null,
     visibleToTime: number | null,
     priceMode: HighLowPriceMode = 'candle',
   ): VisibleHighLow | null
   ```
   - When `priceMode === 'line'`:
     - Compare `bar.close >= highBar.close` for `highBar` and `bar.close <= lowBar.close` for `lowBar`.
   - When `priceMode === 'candle'` (default, preserves backwards compatibility):
     - Compare `bar.high >= highBar.high` for `highBar` and `bar.low <= lowBar.low` for `lowBar`.
2. `recomputeOverlay` in `src/features/trading-chart/SymbolDetailPage.tsx`:
   - Pass `chartTypeRef.current` into `findVisibleHighLow(currentCandles, visibleFrom, visibleTo, chartTypeRef.current)`.
   - Compute `highPriceVal` / `lowPriceVal` consistently with `chartTypeRef.current`:
     - `'line'` → `hl.highBar.close` / `hl.lowBar.close`, prefix `종가 최고` / `종가 최저` (or `최고` / `최저` if `#3` changes).
     - `'candle'` → `hl.highBar.high` / `hl.lowBar.low`, prefix `최고` / `최저`.
   - Adjust horizontal clamp margin (`minX = isLine ? 68 : 54`, `rightPad = isLine ? 62 : 46`) so `종가 최고 $905.49` never clips at the left/right edges on 390px mobile screens.

### Edge Cases
- Single candle or < 2 candles: returns `null` / hides callouts (unchanged).
- Switching Candle ↔ Line: `useEffect` on `chartType` already calls `window.requestAnimationFrame(recomputeOverlay)`, so callouts immediately recalculate and move to the mode's true peak/trough.
- Zooming/panning: `subscribeVisibleLogicalRangeChange` calls `recomputeOverlay`, recalculating for the visible window in the active `chartTypeRef.current`.

### Verification Plan
- Unit tests in `src/features/trading-chart/__tests__/tradingChart.test.tsx`:
  - Add test for `findVisibleHighLow` with a flash-wick candle (e.g., bar A has lowest `close = 95` with `low = 94`; bar B has `close = 102` with flash-wick `low = 80`):
    - `'candle'` mode selects bar B (`low = 80`) as `lowBar`.
    - `'line'` mode selects bar A (`close = 95`) as `lowBar`.
  - Verify `SymbolDetailPage` switches callout labels cleanly between Candle and Line modes.
- Run `npm run typecheck`, `npm test`, `npm run build`, and visually verify on `/markets/SKHYNIXUSDT` (both Candle and Line views).

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 6 | `findVisibleHighLow` 시그니처 호환성 | 4번째 인자 `priceMode: 'candle' \| 'line' = 'candle'` 기본값 유지 (`chartMath.ts:317`) | 기존 호출부·유닛 테스트와 100% 하위 호환 유지. |
| 7 | `recomputeOverlay` 내 모드 참조 | `chartTypeRef.current` 사용 (`SymbolDetailPage.tsx:717`) | `subscribeVisibleLogicalRangeChange` 콜백이 stale closure 없이 항상 최신 차트 모드를 반영하도록 보장. |
| 8 | 좌우 클램프 여백 보정 | 라인 모드(`종가 최고/최저`)일 때 좌측 `68px` / 우측 `62px` 확보 (`SymbolDetailPage.tsx:722-724`) | `종가 ` 2글자 추가로 인한 라벨 폭 증가(~24px)에도 `390px` 모바일 좌우 경계 잘림 방지. |
