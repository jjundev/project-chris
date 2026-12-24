종목 상세(`/markets/:symbol`) 및 전체 서브페이지 최상단 `TopBar` 행에서 아이콘·배지·제목·우측 버튼이 정확히 같은 수직 중심선에 정렬되고, 스크롤 고정 시에도 높이가 흔들리거나 상단 쉘 헤더에 5px 가려지지 않도록 정리합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 반영 결과 |
|---|---|---|
| 1 | "최상단 행의 높이가 안맞아." (첨부 스크린샷: `<` · `[ETH] ETH/USDT` · `변곡점`) | `<h1>` 내부 `inline-flex` 베이스라인 여백(하단 ~6px)을 제거해 `<` 뒤로가기, `[ETH] ETH/USDT`, 오른쪽 `변곡점` 버튼의 수직 중심선을 정확히 맞추고, 스크롤 시 행 높이 튐과 상단 헤더 5px 겹침을 없앱니다. |

## 명시하지 않으신 부분은 이렇게 정했습니다   (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 ❓ **[confirmed]** | `<`(44px), `[ETH]` 배지(28px), `변곡점` 버튼(36px) 간의 높이 비율 | 기존 디자인 시스템 크기(`44px` / `28px` / `36px`)는 유지하고, 위로 3~4px 떠 보이던 `[ETH] ETH/USDT`만 수직 중앙으로 정확히 정렬 | `변곡점` 버튼 높이를 44px로 통일 / `변곡점`을 32px로 축소하거나 배지를 32px로 키워 시각적 높이를 더 근접시킴 |
| 3 ❓ **[confirmed]** | 데스크톱(`>= 768px`) 서브페이지 `TopBar` 행의 전체 높이 | 다른 루트 탭 헤더(`종목`·`기록`·`관리`, `44px`)와 동일하게 `44px`로 고정하고 스크롤 시 8px 커지는 패딩(`44px → 52px`)만 제거 | 모바일 `TopBar`·상단 쉘 헤더(`56px`)와 동일하게 데스크톱 `TopBar`도 `56px`로 통일 |
| 4 **[confirmed by default]** | 데스크톱 상단 쉘 헤더(`.zr-shell-header`) 실제 높이(`61px`)와 sticky `TopBar`의 `top: 56px` 5px 겹침 | `.zr-shell-header`를 토큰 정의대로 정확히 `56px`(`--ds-component-top-bar-height`)로 맞춰 스크롤 고정 시 5px 가림 제거 | `.zr-shell-header`는 `61px`로 유지하고 종목 상세 `TopBar`의 sticky `top` 오프셋만 늘림 |
| 5 **[confirmed by default]** | `TopBar` 공통 컴포넌트 수정 범위 | `TopBar.tsx`·`ui.css`의 `.ds-topbar-title`까지 `flex` 중앙 정렬(문자열 제목은 말줄임 유지)로 고쳐 전체 14개 서브페이지에 일괄 적용 | 종목 상세(`SymbolDetailPage`)의 `.zr-symbol-topbar-title`만 단독 수정 |

**따르는 기존 규칙:** `TopBar` 액션 버튼 최소 터치 영역 `44×44px` (`design-system/dist/tokens.css:223`, `src/components/ui/ui.css:22-30`), 모바일 `TopBar` 높이 `56px` (`src/components/ui/ui.css:817`), 데스크톱 루트 페이지 헤더 높이 `44px` (`src/features/markets/markets.css:10`, `src/features/activity/activity.css:24`, `src/features/settings/settings.css:10`).
**포함하지 않는 항목:** 루트 탭 내부 카드 간격이나 차트 툴바 높이 변경 — 이번 수정은 최상단 `TopBar`·쉘 헤더 행의 수직 정렬 및 높이 일관성에 한정합니다.
3개의 기술적 선택은 설계 파일에만 기록했습니다: `docs/superpowers/specs/2026-12-24-topbar-row-alignment-design.md`

---

## Implementation Spec

### Root Cause Summary
1. **Inline-flex baseline strut inside block `<h1>` (`src/components/ui/ui.css:857`, `src/features/trading-chart/tradingChart.css:28`)**:
   - `h1.ds-topbar-title` is `display: block` (`font-size: 17px`, `line-height: 1.45`).
   - `.zr-symbol-topbar-title` is `display: inline-flex` with default `vertical-align: baseline`.
   - Its first flex child (`SymbolBadge size="sm"`, `28×28px`, `overflow: hidden`) synthesizes its baseline at its bottom margin edge, aligning the bottom of the 28px badge with `<h1>`'s text baseline and leaving ~5–6px of empty descender space underneath.
   - `.ds-topbar-left` (`align-items: center`) centers the resulting ~34px `<h1>` box inside the `44px` bar, shifting the visual `28px` `[ETH] ETH/USDT` group **~3–4px upward** relative to `<` (`ds-topbar-back`, vertical center `22px`) and `변곡점` (`Button size="sm"`, `36px`, vertical center `22px`).
2. **Desktop sticky offset & height jump (`src/styles/global.css:196-219`, `src/features/trading-chart/tradingChart.css:12-26`)**:
   - `.zr-shell-header-inner` adds `padding-block: var(--ds-space-2)` (`8px × 2`) around the `44px` `.zr-scope-pill`, making `.zr-shell-header` `61px` tall (`60px + 1px border`) instead of `--ds-component-top-bar-height` (`56px`).
   - `.zr-symbol-page .ds-topbar` sticks at `top: var(--ds-component-top-bar-height)` (`56px`), tucking its top `5px` beneath `.zr-shell-header` while scrolling.
   - `.zr-symbol-page--price-sticky .ds-topbar` adds `padding: var(--ds-space-1) 0` on scroll, expanding the bar from `44px` to `52px` (`+8px` layout shift).
3. **2-line sticky title vertical density (`src/features/trading-chart/SymbolDetailPage.tsx:1051-1061`)**:
   - `.zr-symbol-topbar-meta` inherits `line-height: 1.45` (`24.65px`), so the 1-line title has excess vertical leading and the 2-line sticky state (`ETH/USDT` + sticky price) reaches ~43px.

### Files to Touch
1. `src/components/ui/TopBar.tsx`
   - Keep `TopBarProps` unchanged (`title: React.ReactNode`).
   - Inside `<h1 className="ds-topbar-title ...">`, when `typeof title === 'string' || typeof title === 'number'`, render `<span className="ds-topbar-title-text">{title}</span>`; otherwise render `{title}` directly.
2. `src/components/ui/ui.css`
   - Update `.ds-topbar-title` to `display: flex; align-items: center; min-width: 0; flex: 1;` (removing `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` from the flex `<h1>` itself).
   - Add `.ds-topbar-title-text { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`.
   - Ensure desktop `@media (min-width: 768px) .ds-topbar` height remains fixed at `var(--ds-layout-min-touch-target)` (`44px`, or `var(--ds-component-top-bar-height)` if `#3` changes).
3. `src/features/trading-chart/SymbolDetailPage.tsx`
   - Add class `zr-symbol-topbar-name` to the symbol text `<span>` inside `.zr-symbol-topbar-meta` and `zr-symbol-topbar-price` to the sticky price `<span>`.
   - Keep `data-testid="topbar-sticky-price"` untouched.
4. `src/features/trading-chart/tradingChart.css`
   - Change `.zr-symbol-topbar-title` from `display: inline-flex` to `display: flex; align-items: center; gap: var(--ds-space-2); min-width: 0; max-width: 100%;`.
   - Update `.zr-symbol-topbar-meta` to `display: flex; flex-direction: column; justify-content: center; gap: 1px; min-width: 0;`.
   - Add `.zr-symbol-topbar-name { line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }` and `.zr-symbol-topbar-price { line-height: 1.15; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`.
   - Update `@media (min-width: 768px) .zr-symbol-page--price-sticky .ds-topbar` to remove `padding: var(--ds-space-1) 0;` so only `border-bottom-color` transitions and bar height stays constant on scroll.
5. `src/styles/global.css`
   - Update `.zr-shell-header` to `height: var(--ds-component-top-bar-height);` (with `box-sizing: border-box` already global, total height including `1px` bottom border = exact `56px`).
   - Update `.zr-shell-header-inner` to `height: 100%; min-height: 0; padding: 0 var(--ds-layout-page-gutter-mobile);` (and `padding: 0 var(--ds-layout-page-gutter-desktop);` inside `@media (min-width: 768px)`), keeping `align-items: center`.

### Error Handling & Edge Cases
- Very narrow mobile screens (`375px`) with long symbol names (e.g., `1000PEPE/USDT`) + Admin favorite star + `변곡점` button: `.ds-topbar-title`, `.zr-symbol-topbar-title`, `.zr-symbol-topbar-meta`, and `.zr-symbol-topbar-name` all carry `min-width: 0` so the ticker truncates cleanly with ellipsis without horizontal overflow.
- Plain-text titles on all 13 other subpages (`시스템 건전성·원장 대조`, `새 거래소 계정 연결`, etc.) remain wrapped in `.ds-topbar-title-text` so single-line ellipsis truncation works identically to before.
- Sticky price appearing/disappearing on scroll never changes `.ds-topbar` height, preventing scroll-position jitter near the IntersectionObserver threshold.

### How to Test
1. **Unit tests (`npm test -- --run`)**:
   - Verify all existing tests pass (`tradingChart.test.tsx`, `inflection.test.tsx`, `settings.test.tsx`, etc.).
   - Add a unit test checking `TopBar` wraps string titles in `.ds-topbar-title-text` and renders ReactNode titles directly inside `.ds-topbar-title`.
2. **Static & design-system verification**:
   - `npm run typecheck`
   - `npm run build`
   - `npm run check:tokens`
   - `impeccable detect --json src`
3. **Live built-in browser verification (`/markets/ETHUSDT` desktop & `375×812` mobile)**:
   - Measure `getBoundingClientRect()` vertical midpoints (`(top + bottom) / 2`) of `.ds-topbar-back`, `.ds-symbol-badge`, `.zr-symbol-topbar-name`, and `.ds-topbar-right .ds-btn` — verify max vertical center delta `<= 1px`.
   - Measure `.zr-shell-header` height (`56px` exact on desktop) and scroll down to trigger `--price-sticky` — verify `.ds-topbar` `top === 56px` (0px overlap) and `height` stays constant before/after sticky activation.
   - Verify 0px horizontal overflow on mobile `375×812` and check another subpage (e.g., `/inflection`) for clean plain-text `TopBar` centering & truncation.

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 6 **[confirmed by default]** | Plain-text ellipsis inside flex `h1.ds-topbar-title` | Wrap `string \| number` `title` in `<span className="ds-topbar-title-text">` in `src/components/ui/TopBar.tsx:60` | CSS `text-overflow: ellipsis` does not apply to a `display: flex` container directly; wrapping primitive titles preserves truncation across all 13 plain-text subpages while keeping JSX titles free of inline baseline struts. |
| 7 **[confirmed by default]** | Typography line-height inside `.zr-symbol-topbar-meta` | `.zr-symbol-topbar-name` `line-height: 1.2`, `.zr-symbol-topbar-price` `line-height: 1.15`, `gap: 1px` | Prevents 1-line `ETH/USDT` optical lift from `1.45` leading and keeps 2-line sticky state (`~35px`) comfortably inside a `44px` TopBar (`src/features/trading-chart/SymbolDetailPage.tsx:1051-1061`). |
| 8 **[confirmed by default]** | Verification coverage | Unit test for `TopBar` title rendering + live browser bounding-box vertical center check (`<= 1px` delta) | JSDOM does not compute real font/flex box metrics, so live browser `getBoundingClientRect()` measurement is required to prove visual alignment on desktop and mobile. |
