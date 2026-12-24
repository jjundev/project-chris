# 1단계: 레이아웃·여백 통일 및 실전 UI 버그 정리 설계

`Zone Recovery` 웹 앱의 데스크톱·모바일 사용자 모두를 위해 전 화면의 레이아웃 폭·여백 규칙을 하나로 통일하고, 브라우저 점검에서 확인된 호가창 정렬·차트 기준선 겹침·CSS 충돌·중복 UI 버그를 정리하는 1단계 구조 정비 설계입니다.

## 요청을 이렇게 이해했습니다

| # | 요청하신 내용 | 실제 반영 결과 |
|---|---|---|
| 1 | 1단계 — 레이아웃 폭·여백 및 `scrollbar-gutter` 통일 | 데스크톱에서 탭을 이동할 때 화면 폭과 좌우 위치가 흔들리지 않고, 모든 페이지의 섹션 간격과 내부 패딩 규칙이 하나로 통일됩니다. |
| 2 | 1단계 — `.zr-select`·`.zr-chip` CSS 충돌 해소 | 종목 화면과 설정 화면이 서로의 칩·셀렉트 스타일을 덮어쓰지 않고 각 화면 의도대로 안정적으로 표시됩니다. |
| 3 | 1단계 — 호가창 열 정렬 버그 수정 | 호가창(모달·전체 화면 모두)에서 `가격`은 왼쪽, `수량`·`누적`은 오른쪽 정렬되어 상단 열 제목과 숫자가 정확히 맞춰집니다. |
| 4 | 1단계 — 차트 기준선 배지 겹침·X축 잘림·중복 가격/버튼 정리 | 트레이딩 차트에서 6개 기준선 라벨이 최신 캔들과 Y축 현재가를 가리지 않고, 트레이딩·변곡점 차트 오른쪽 끝 시간 눈금이 잘리지 않으며, 중복된 현재가와 `선택됨` 버튼이 정리됩니다. |
| 5 | 1단계 — 데스크톱 `BottomSheet` 핸들 제거 | 데스크톱(`768px` 이상)에서는 시트 상단의 모바일 드래그 바가 사라지고 데스크톱에 어울리는 모달 형태로 열립니다. |

## 말씀하지 않으셔서 제가 정한 것 (❓는 확인이 필요합니다)

| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 6 | 데스크톱(`768px` 이상)에서 `홈·기록·관리` 탭의 폭과 카드 배치 | 모든 인증 화면을 헤더와 동일한 `960px`로 통일하고, `홈·기록·관리`는 반응형 2컬럼 카드 그리드로 배치합니다(모바일은 기존 1컬럼 유지). | `960px` 안에서 `홈·기록·관리`만 왼쪽 정렬 `640px` 1컬럼 / 전체 화면 `720px` 1컬럼 통일 / 기존 `480px·960px` 유지하고 여백·스크롤바만 통일 | `[confirmed]` |
| 7 | 트레이딩 차트(`/markets/:symbol`) 6개 전략 기준선 라벨 표시 방식 | 차트 안쪽 왼쪽 끝에 2글자 마이크로 태그(`롱익`·`숏익`·`롱물`·`숏물`·`롱평`·`숏평`, 약 `36px` 폭)만 겹치지 않게 붙이고, 정확한 가격·괴리율(`%`)은 차트 바로 아래 2×3 요약 스트립으로 분리합니다(라벨 숨기기/보이기 토글 포함). | Y축 네이티브 가격 라벨 + 하단 2×3 스트립 / 현재가 가장 가까운 상·하 2개선만 강조 + 나머지 하단 스트립 / 차트 오른쪽 바깥 전용 레일(`~52px`)에 `라벨 ±%` 표시 | `[confirmed]` |
| 8 | 데스크톱(`768px` 이상)에서 `BottomSheet`가 열리는 위치와 크기 | 상단 드래그 핸들을 숨기고 화면 중앙에 최대 `520px` 폭의 둥근 모달 카드로 띄웁니다(모바일은 기존 하단 시트 유지). | 하단 부착은 유지하되 드래그 핸들만 숨김 / 오른쪽 사이드 드로어(서랍)로 열기 | `[confirmed]` |
| 9 | 변곡점 비교(`/inflection`) 모바일(`390px`) 상단 5줄 필터 압축 포함 여부 | 1단계에 함께 포함해 모바일에서는 현재 선택 요약 1줄 + `필터` 토글로 기본 접힘 처리해 차트가 첫 화면에 바로 보이게 합니다(데스크톱은 펼침 유지). | 1단계에서 제외하고 다음 단계에서 별도 처리 / 접지 않고 가로 스크롤 2줄 압축만 적용 | `[confirmed]` |
| 10 | 종목 상세(`/markets/:symbol`) 상단 바의 중복 현재가 표시 | 화면 맨 위에서는 본문 대표가만 보여주고, 아래로 스크롤해 대표가가 화면 위로 벗어날 때만 상단 바에 작은 현재가가 나타나게 합니다. | 상단 바 현재가를 완전히 제거 | `[confirmed]` |
| 11 | 거래소 계정 관리(`/settings/accounts`) 활성 계좌의 중복 `선택됨` 표시 | 우상단 `✓ 현재 선택됨` 배지만 유지하고 좌하단 비활성 `선택됨` 버튼은 숨깁니다(다른 계좌 카드에만 `선택` 버튼 노출). | 좌하단 `선택됨` 버튼만 유지하고 우상단 배지 제거 | `[confirmed]` |
| 12 | 트레이딩·변곡점 차트 오른쪽 끝 X축 시간 눈금 잘림(`03:3`) 방지 | 두 차트 모두 오른쪽에 약 6봉 분량의 여백(`rightOffset: 6`)을 둬 마지막 시간 눈금이 잘리지 않게 합니다. | 3봉 여백만 최소 적용 / 우측 가격축 여백만 조정 | `[confirmed]` |

- `#6`을 `960px` 2컬럼으로 확정하면 다음 2단계 스켈레톤 레이아웃도 동일한 2컬럼 구조에 맞춰 설계됩니다.
- `#7`을 좌측 마이크로 태그 + 하단 2×3 스트립으로 확정하면 3단계의 "그래프 클릭 말풍선"이 차트 오른쪽 최신 캔들 위에서 라벨과 부딪히지 않고 표시될 공간이 확보됩니다.

### Lateral

| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 6 | 가정 뒤집기(`inversion`) | ① `960px` 좌측 정렬 1컬럼(`640px`), ② 비대칭 메인+사이드 트랙(`640px`/`280px`), ③ 좌측 고정 내비 레일(`220px`)+`720px` | **부분 채택** — "탭 전환 충격의 본질은 왼쪽 읽기 기준선 이동"이라는 통찰을 반영해 전 화면의 왼쪽 기준선을 `960px` 컨테이너로 고정하되, `관리` 탭까지 빈 여백 없이 자연스럽게 채울 수 있는 반응형 2컬럼 그리드를 채택(후보 ①은 대안으로 남기고, ③은 `AppShell` 내비게이션 전면 개편이라 1단계 범위 초과로 기각). |
| 7 | 가정 뒤집기(`inversion`) | ① 차트 왼쪽 끝 마이크로 태그(`~36px`)+하단 스트립, ② 현재가 인접 상·하 2개선만 강조, ③ 차트 바깥 우측 `~52px` 레일 | **채택 (후보 ①)** — 원래 리딩안이었던 "Y축 네이티브 라벨 6개"는 가격대가 몰릴 때 Y축에서 다시 겹치고 `숏 익절`·`숏 평단` 색상이 동일해 시선 왕복이 생긴다는 약점이 드러나, 최신 캔들과 Y축을 완전히 비우면서 선별 식별이 즉시 되는 후보 ①을 채택(후보 ②·③은 대안으로 남김). |

**따르는 기존 규칙:** 4개 루트 탭(`홈·종목·기록·관리`) 및 1화면 1범주 구조 유지 (`docs/adr/0002-four-tab-single-category-ia-and-safe-supervision.md:6-10`), `홈` 최상단 예외 우선 상태 배너 위치 고정 (`docs/adr/0002-four-tab-single-category-ia-and-safe-supervision.md:7`), 게스트 읽기 전용 격리 (`src/app/AppShell.tsx:125-137`, `src/features/settings/AccountsPage.tsx:157-166`), 변곡점 즐겨찾기(`INFLECTION_FAVORITES_GLOBAL`)와 종목 관심목록(`WATCHLIST_GLOBAL`) 분리 저장 유지 (`src/core/storage/storageKeys.ts:8-9`), 최소 터치 타깃 `44px` 및 Tier 2/3 시맨틱 토큰 전용 사용 (`design-system/dist/tokens.css:116`).

**포함하지 않은 항목:** 2단계(커스텀 `<Select />`, shimmer `<Skeleton />`, 커스텀 브랜드 SVG 아이콘, `SymbolBadge` 로컬 아이콘·리셋 버그 수정), 3단계(차트 클릭 말풍선, 슬롯머신 롤링 숫자, 전환 애니메이션, 소리·진동), 게스트 `관심 종목` vs `별표` 도메인 구분 개편 및 변곡점 모달의 관심 종목 스토리지 통합 — 1단계 완료 후 순차 진행하도록 분리했습니다.

6개의 기술 선택 사항은 이 문서 하단의 **Technical choices** 섹션에 정리되어 있습니다.

---

## Implementation Spec

### 1. Unified Desktop Shell & Spacing Rhythm
- **Files to touch:**
  - `src/styles/global.css`
  - `src/app/AppShell.tsx`
  - `src/features/home/HomePage.tsx`, `src/features/home/home.css`
  - `src/features/activity/ActivityHubPage.tsx`, `src/features/activity/activity.css`
  - `src/features/settings/SettingsHubPage.tsx`, `src/features/settings/settings.css`
  - `src/features/inflection/inflection.css`
  - `src/features/markets/markets.css`
- **Changes:**
  - Add `scrollbar-gutter: stable;` to `html` in `src/styles/global.css` so non-scrolling and scrolling pages share identical horizontal alignment.
  - Remove the `480px` vs `960px` container split for authenticated shell routes in `src/app/AppShell.tsx` (retaining `.zr-shell-main--narrow` only for standalone unauthenticated routes like `LoginGate` / `LoadingScreen` in `src/routes/AppRouter.tsx`). All authenticated routes use `.zr-shell-main--wide` (`--ds-layout-max-wide-width: 960px`) matching `.zr-shell-header-inner`.
  - Unify vertical page stack gap to `var(--ds-space-4)` (`16px`) across `.zr-home`, `.zr-markets-page`, `.act-page`, `.zr-settings-page`, `.zr-symbol-page`, and `.inf-page` (updating `.inf-page` from `--ds-space-3` to `--ds-space-4`, removing redundant extra `padding-bottom: var(--ds-space-6)` from `.zr-settings-page`).
  - Add responsive desktop (`@media (min-width: 768px)`) 2-column grid wrappers:
    - `HomePage`: keep Exception-First Status Banner full-width (`grid-column: 1 / -1`) at top per ADR-0002; below it, place Total Net PnL Hero Card (left) and Active Positions Card (right) in a balanced 2-column grid (`grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr)`).
    - `ActivityHubPage`: keep TopBar/Attribution Tabs full-width; pair KPI Summary + Symbol PnL Strip on left and Drill-down Navigation Hub on right (or 2-column drill-down grid below KPI row) while keeping mobile 1-column order untouched. Also add horizontal scroll right-fade indicator on `.act-symbol-strip` so clipped pills look intentional rather than truncated.
    - `SettingsHubPage`: pair Scope Summary + Main Settings Menu on left and Theme Switcher + Session/Logout on right in a 2-column desktop grid; constrain single-column form pages (`AccountNewWizardPage`, `NotificationsPage`) to `max-width: 640px` anchored to the left edge (or full-width 2-column sections where appropriate).

### 2. CSS Namespace Collision Cleanup & GPU-Friendly Bar Transitions
- **Files to touch:**
  - `src/features/markets/MarketsPage.tsx`, `src/features/markets/markets.css`
  - `src/features/settings/StrategySettingsPage.tsx`, `src/features/settings/NotificationsPage.tsx`, `src/features/settings/settings.css`
- **Changes:**
  - Rename `.zr-chip-row` / `.zr-chip` / `.zr-chip--active` / `.zr-select` in `markets.css` to `.zr-markets-chip-row` / `.zr-markets-chip` / `.zr-markets-chip--active` / `.zr-markets-select` (updating JSX references in `MarketsPage.tsx`).
  - Rename `.zr-chip-row` / `.zr-chip` / `.zr-select` in `settings.css` to `.zr-settings-chip-row` / `.zr-settings-chip` / `.zr-settings-select` (updating JSX references in `StrategySettingsPage.tsx` and `NotificationsPage.tsx`).
  - Replace `transition: width ...` with `transform-origin: left center; transform: scaleX(...)` + `transition: transform ...` on `.zr-alloc-bar-fill--*` in `settings.css` to eliminate layout thrashing.

### 3. Orderbook Column Alignment Bug Fix
- **Files to touch:**
  - `src/features/trading-chart/OrderbookView.tsx`
  - `src/features/trading-chart/tradingChart.css`
- **Changes:**
  - Assign explicit column classes `.zr-orderbook-col-price`, `.zr-orderbook-col-qty`, `.zr-orderbook-col-cum` to both `.zr-orderbook-cols` header spans and `.zr-orderbook-row` data spans, replacing fragile `:nth-child(2)` / `:nth-child(3)` rules that broke due to the leading `<div className="zr-orderbook-depth" />` sibling.
  - Align `.zr-orderbook-col-price` to `text-align: left`, and `.zr-orderbook-col-qty` & `.zr-orderbook-col-cum` to `text-align: right`.
  - Replace `.zr-orderbook-depth` `width` animation with `transform-origin: right center; transform: scaleX(...)` + `transition: transform ...`.

### 4. Trading Chart 6 Strategy Levels, X-Axis Right Padding, and Sticky Header Price
- **Files to touch:**
  - `src/features/trading-chart/SymbolDetailPage.tsx`
  - `src/features/trading-chart/tradingChart.css`
  - `src/features/inflection/InflectionPage.tsx`
- **Changes:**
  - **Micro-tags at left edge (`SymbolDetailPage.tsx`, `tradingChart.css`)**:
    - Add short 2-char label (`shortLabel`: `롱익`, `숏익`, `롱물`, `숏물`, `롱평`, `숏평`) to `StrategyLineDef`.
    - Anchor `.zr-strategy-badge` to `left: var(--ds-space-1-5)` (`right: auto`) with compact styling (~36px width), reusing `layoutNonOverlappingBadges(rawItems, BADGE_MIN_GAP_PX, height)` for vertical anti-overlap.
    - Add a `showLineLabels` toggle button (default `true`) in `.zr-view-controls` to show/hide the micro-tags while keeping price lines visible.
  - **2×3 Strategy Level Summary Strip**:
    - Render a compact 2×3 (mobile 2-col, desktop 3-col) strategy level strip directly below `.zr-chart-card` whenever `strategyLines.length > 0`, displaying each line's color dot, full label (`롱 익절` etc.), formatted price (`ds-tabular-nums`), and signed divergence `%` from current price.
  - **X-Axis Right Margin**:
    - Set `timeScale: { ..., rightOffset: 6 }` in both `SymbolDetailPage.tsx` (`createChart`) and `InflectionPage.tsx` (`createChart`) so the rightmost time tick is never clipped.
  - **Scroll-Aware TopBar Price (`SymbolDetailPage.tsx`)**:
    - Attach an `IntersectionObserver` (with graceful fallback when `IntersectionObserver` is unavailable in JSDOM) to the hero `.zr-symbol-price-strip` container. Only render the compact price line inside `TopBar` when the hero price strip has scrolled out of view.

### 5. Desktop BottomSheet Modal Adaptation
- **Files to touch:**
  - `src/components/ui/ui.css`
- **Changes:**
  - Inside `@media (min-width: 768px)`:
    - Center `.ds-overlay-scrim` vertically (`align-items: center; padding: var(--ds-space-6);`).
    - Style `.ds-sheet` with `max-width: 520px; border-radius: var(--ds-component-dialog-radius); border-bottom: 1px solid var(--ds-color-border-default);`.
    - Hide `.ds-sheet-handle { display: none; }` and adjust `.ds-sheet-header` top padding to `var(--ds-space-4)`.

### 6. Accounts Active State Cleanup & Inflection Mobile Filter Collapse
- **Files to touch:**
  - `src/features/settings/AccountsPage.tsx`
  - `src/features/inflection/InflectionPage.tsx`, `src/features/inflection/inflection.css`
- **Changes:**
  - **`AccountsPage.tsx`**: Retain the top-right `✓ 현재 선택됨` badge on the active account card; render the `선택` button only when `!isActive` (keeping the `삭제` button for admins on the right).
  - **`InflectionPage.tsx` / `inflection.css`**: On mobile (`< 768px`), render a compact 1-row summary toggle bar (`5m · 파동 · 캔들+라인 · n=5` + `필터` expand/collapse button + `과거` backfill button) with full segmented controls collapsed by default; on desktop (`>= 768px`), keep all filter rows expanded as today.

### 7. Verification & Testing Plan
- Run existing test suite (`npm test`) and typecheck (`npm run typecheck`) and token check (`npm run check:tokens`).
- Add/update unit tests in:
  - `src/features/trading-chart/__tests__/tradingChart.test.tsx`: verify Orderbook column alignment classes, left-edge micro-tags + below 2×3 strategy level strip, toggle button, and hero price deduplication.
  - `src/features/settings/__tests__/settings.test.tsx`: verify active account card does not render a redundant disabled `선택됨` button while keeping `현재 선택됨` badge.
  - `src/features/inflection/__tests__/inflection.test.tsx`: verify mobile filter collapse toggle renders and reveals controls.
- Visual verification pass in the live browser across Desktop (`1280×800`, `813×769`) and Mobile (`390×844`) in Light and Dark modes, followed by `/impeccable detect --json src` to confirm 0 `layout-transition` warnings remain.

### Execution Note
- Keep shell/CSS coordination (`global.css`, `AppShell.tsx`, `ui.css`), final integration, `npm test` / `npm run typecheck` / `impeccable detect`, and live browser verification in the main session.
- If delegating feature-specific edits or test runs to subagents, avoid parallel edits to shared CSS/UI files without isolated workspaces, and require concise summaries (changed files, pass/fail counts, key errors — no raw logs). If running inline without subagents, batch file edits per feature and pipe verbose test output through tail/summary checks.

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 13 | 스크롤바 유무에 따른 수평 밀림 방지 적용 대상 | `html { scrollbar-gutter: stable; }` (`src/styles/global.css:9-16`) | 루트 스크롤 컨테이너에 1줄 적용하면 모든 라우트에서 스크롤바 유무와 관계없이 중앙 좌표가 고정됨. |
| 14 | 전역 CSS 클래스 충돌 방지 전략 | 기능별 접두어 네임스페이스 분리 (`.zr-markets-*`, `.zr-settings-*`) (`src/features/markets/markets.css:24-106`, `src/features/settings/settings.css:101-285`) | 프로젝트가 CSS Modules 대신 일반 CSS import를 사용 중이므로 최소 변경으로 충돌을 영구 제거할 수 있음. |
| 15 | 호가창 열 정렬 및 깊이 바 애니메이션 방식 | 명시적 열 클래스(`.zr-orderbook-col-*`) + `transform: scaleX()` (`src/features/trading-chart/OrderbookView.tsx:165-177`, `src/features/trading-chart/tradingChart.css:295-310`) | DOM 순서 의존 `:nth-child` 버그를 원천 차단하고, `impeccable detect`가 지적한 `width` 레이아웃 리플로우 경고도 동시에 해소. |
| 16 | 전략 배분 막대 애니메이션 방식 | `transition: width` → `transform: scaleX()` (`src/features/settings/settings.css:150-166`) | `impeccable detect`의 `layout-transition` 경고 3건을 제거하고 GPU 합성 애니메이션으로 전환. |
| 17 | 페이지 간 수직 간격 및 하단 여백 통일값 | 전 페이지 `gap: var(--ds-space-4)` (`16px`), `.zr-settings-page`의 중복 `padding-bottom` 제거 (`src/features/inflection/inflection.css:6`, `src/features/settings/settings.css:6-7`) | `AppShell`의 `.zr-shell-main`이 이미 반응형 하단 패딩을 일관되게 제공하므로 페이지별 중복 여백을 제거해 리듬 통일. |
| 18 | 트레이딩 차트 마이크로 태그 겹침 방지 간격 및 Y축 라벨 설정 | `axisLabelVisible: false` 유지 + 기존 `layoutNonOverlappingBadges`(`BADGE_MIN_GAP_PX = 22`) 재사용 (`src/features/trading-chart/SymbolDetailPage.tsx:413, 669`) | 우측 Y축은 현재가 배지 하나만 선명하게 남기고, 좌측 마이크로 태그는 이미 검증된 단위 테스트 기반 비겹침 알고리즘을 그대로 활용. |
