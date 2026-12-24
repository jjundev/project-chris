# 2단계: 디자인 시스템 컴포넌트 보강 설계

`Zone Recovery` 웹 앱의 데스크톱·모바일 사용자 모두를 위해 커스텀 드롭다운(`<Select />`), Shimmer 로딩 스켈레톤(`<Skeleton />`), 도메인 시그니처 브랜드 SVG 아이콘 세트, 그리고 외부 CDN 장애·404와 상태 리셋 버그를 제거한 로컬 티커 아이콘(`SymbolBadge`) 시스템을 디자인 시스템에 추가하고 전 화면에 적용하는 2단계 설계입니다.

## 요청을 이렇게 이해했습니다

| # | 요청하신 내용 | 실제 반영 결과 |
|---|---|---|
| 1 | 커스텀 `<Select />` 컴포넌트 제작 및 네이티브 `<select>` 4곳 교체 | `종목` 화면의 정렬 기준·페이지당 표시 개수(`MarketsPage.tsx:596, 803`)와 `메신저 알림` 화면의 Telegram·Slack 정기 리포트 주기(`NotificationsPage.tsx:350, 440`)에서 브라우저 기본 드롭다운이 사라지고, 라이트/다크 토큰과 44px 터치 규격이 적용된 커스텀 선택 UI로 통일됩니다. |
| 2 | Shimmer `<Skeleton />` 로딩 애니메이션 구현 및 전 화면 로딩 대체 | 멈춰 있던 회색 박스(`종목`, `호가창`)와 "불러오고 있어요" 텍스트 화면(`홈`, `변곡점`, `기록` 및 하위 8개 화면, `관리` 하위 화면, `계좌 선택 시트`, 초기 인증 화면)이 모두 각 화면의 실제 구조(1단계에서 확정한 데스크톱 2컬럼 그리드 포함)에 맞춘 부드러운 Shimmer 스켈레톤으로 바뀝니다. |
| 3 | 커스텀 브랜드 SVG 아이콘 세트 작성 | 뾰족한 기본 아이콘 대신 디자인 시스템의 둥근 모서리와 시맨틱 톤에 맞춰 새로 그린 브랜드 SVG 아이콘(별표, 관심 북마크, 전략·봇 상태 등)이 `홈·종목·차트·변곡점·관리` 전반에 일관되게 적용됩니다. |
| 4 | 티커 아이콘(`SymbolBadge`) 리셋 버그 수정 및 로컬 에셋 전략 정비 | 목록 필터·정렬로 `symbol`이 바뀌어도 이전 실패 상태(`imgFailed`)가 남아 아이콘이 깨지는 버그(`SymbolBadge.tsx:55`)가 사라지고, 주요 코인(`1000PEPE` 등 접두어 정규화 포함)이 외부 CDN 없이 즉시 선명하게 표시되며 TradFi 배지 체계도 정돈됩니다. |

## 말씀하지 않으셔서 제가 정한 것 (❓는 확인이 필요합니다)

| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 5 | 티커 아이콘(`SymbolBadge`)의 로컬 수록 범위·외부 CDN 사용 여부 및 TradFi 시각 구분 | 주요 크립토 24~30종은 로컬 벡터 SVG(브랜드 컬러 원형 배지)로 내장하고 `1000` 접두어(`1000PEPE`→`PEPE`)를 자동 정규화합니다. 로컬에 없는 신규·롱테일 코인은 **외부 CDN 요청 없이** 원형 모노그램 배지로 즉시 표시하고, TradFi는 자산군별 실루엣(주식·ETF=둥근 사각형, 원자재·지수·FX=각진 둥근 육각/배지) + 2글자 모노그램으로 구분합니다. | 로컬 주요 24~30종 내장 + 미수록 코인만 `assets.coincap.io` 외부 CDN 폴백 유지 / 모든 크립토·TradFi를 브랜드 로고 없이 자산군 실루엣+모노그램으로 통일 | `[confirmed]` |
| 6 | 커스텀 브랜드 SVG 아이콘의 제작 범위와 시각 문법 | **시그니처 도메인 8~10종**(둥근 별표, 관심 북마크, 존 리커버리·추세추종 전략 마크, 봇 실행·일시정지·긴급경고, 변곡점 파동)만 `1.75px` 둥근 스트로크 + Tier 2 서브틀 듀오톤 채움의 커스텀 SVG로 제작하고, 검색·닫기·화살표 등 범용 UI 아이콘은 기존 `lucide-react`(`strokeWidth={1.75}` 통일)를 유지합니다. | 별표·관심 북마크 2~3종만 커스텀 교체 / 앱 전체 `lucide-react` 아이콘(~35종)을 커스텀 SVG로 전면 교체 / 도메인 고유 개념 3~5종(전략·변곡점)만 커스텀하고 별표·북마크는 `lucide-react` 유지 | `[confirmed]` |
| 7 | 커스텀 `<Select />`가 데스크톱과 모바일에서 열리는 방식 | **반응형 하이브리드** — 데스크톱(`768px` 이상)에서는 버튼 아래(공간 부족 시 위)로 둥근 팝오버 목록이 열리고, 모바일(`768px` 미만)에서는 기존 `BottomSheet` 하단 선택 시트로 열립니다(선택 항목 체크 표시 및 키보드 방향키/Enter/Esc 지원). | 모바일·데스크톱 모두 트리거 아래 플로팅 팝오버로 통일 / 모바일·데스크톱 모두 `BottomSheet`·중앙 모달로 통일 | `[confirmed]` |
| 8 | 변곡점 비교(`/inflection`)의 `비교할 종목 선택` 모달 내 티커 아이콘 표시 | 로컬 티커 아이콘으로 전환되면서 네트워크 부담이 사라지므로 기존 `disableExternalIcon` 예외(`InflectionPage.tsx:1619`)를 제거해 `홈·종목`과 동일한 티커 아이콘을 그대로 표시합니다. | 수십 개 종목 목록의 시각 밀도를 낮추기 위해 모달 안에서는 텍스트 배지 유지 | `[confirmed]` |
| 9 | `<Skeleton />` 로딩 애니메이션 노출 타이밍 및 동작 줄이기 대응 | 로딩이 시작되면 지연 없이 즉시 Shimmer 스켈레톤을 표시해 레이아웃 점프를 막고, OS `prefers-reduced-motion: reduce` 환경에서는 움직임 없는 정적 회색 플레이스홀더로 자동 전환합니다. | `120~150ms` 지연 후 스켈레톤을 노출해 초고속 응답 시 깜빡임 방지 | `[confirmed]` |

- `#5`에서 외부 CDN 완전 제거를 택하면 브라우저 콘솔의 404 노이즈와 외부 장애·다크모드 배경 대비 이슈가 0건이 되지만, 내장 목록에 없는 마이너 신규 알트코인은 코인 로고 대신 3글자 컬러 모노그램으로 보입니다.
- `#6`에서 정한 둥근 스트로크 + 듀오톤 문법은 3단계의 차트 클릭 말풍선과 상태 표시기에도 그대로 이어집니다.

### Lateral

| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 5 | 개념 부채(`concept-fan`) | ① `marketCatalog` 정규화 + 로컬 인라인 SVG 벡터(외부 CDN·`<img>` 제거), ② 로고 없는 자산군 실루엣+토큰 문법(원=크립토·사각=주식·육각=원자재), ③ 섹터 글리프 + 배지 없는 고밀도 피커 | **부분 채택 (후보 ① 중심 + 후보 ② 결합)** — 외부 PNG/CDN 저장 방식 고민에서 벗어나 정규화(`1000PEPE`→`PEPE`)와 로컬 벡터 SVG로 `<img>`·`imgFailed`·`disableExternalIcon`을 일괄 해소하는 후보 ①을 채택하고, TradFi/크립토 구분이 한눈에 들어오도록 후보 ②의 자산군 실루엣 문법을 TradFi 배지에 결합했습니다(후보 ② 단독은 BTC·ETH·SOL 로고 직관성 저하로 대안에 두고, 후보 ③은 동일 섹터 종목 구분력 약화로 기각). |
| 6 | 개념 부채(`concept-fan`) | ① 도메인 고유 개념 3~5종(존 리커버리·추세·변곡점)만 커스텀 + `Star`/`Bookmark`는 Lucide 유지, ② 2레이어 듀오톤(Tier 2 서브틀 틴트 + `currentColor` 스트로크) 문법, ③ `Home`/`BotControlSheet` 상태 엠블럼만 커스텀 | **부분 채택 (후보 ① 도메인 마크 + 후보 ② 듀오톤 문법 결합)** — 별표 SVG 커스텀은 사용자 명시 요청이므로 후보 ①·③의 단독 채택은 제외하되, 후보 ①의 도메인 전용 기호(존 리커버리·추세추종·변곡점)와 후보 ②의 Tier 2 서브틀 2레이어 듀오톤 문법을 시그니처 8~10종 세트에 결합해 핀테크 톤과 다크모드 일관성을 높였습니다. |

**따르는 기존 규칙:** 4개 루트 탭(`홈·종목·기록·관리`) 및 1화면 1범주 구조·게스트 읽기 전용 격리 유지 (`docs/adr/0002-four-tab-single-category-ia-and-safe-supervision.md:6-10`, `src/features/markets/MarketsPage.tsx:705, 770`), `WATCHLIST_GLOBAL`과 `INFLECTION_FAVORITES_GLOBAL` 스토리지 분리 유지 (`src/core/storage/storageKeys.ts:8-9`), `Lucide Icons` 기본 UI 아이콘 체계 및 클린룸 IP 정책 준수 (`design-system/docs/DESIGN_GUIDELINES.md:91-96`), 최소 터치 타깃 `44px` 및 Tier 2/3 시맨틱 토큰 전용 사용 (`design-system/dist/tokens.css:129`, `design-system/docs/DESIGN_GUIDELINES.md:102`), 레이아웃 속성(`width`/`height`/`top`/`left`) 애니메이션 금지 (`impeccable detect` 기준), 기존 즐겨찾기 버튼 접근성 라벨(`즐겨찾기 추가/해제`) 유지 (`src/features/inflection/__tests__/inflection.test.tsx:451`, `src/features/markets/__tests__/markets.test.tsx:192`, `src/features/trading-chart/__tests__/tradingChart.test.tsx:278`).

**포함하지 않은 항목:** 3단계 항목(차트 캔들·피벗 클릭 말풍선 및 설정 토글, Hero/대표가 슬롯머신 롤링 숫자 및 리스트 플래시 틴트, 라우트·시트 전환 애니메이션, 모바일 소리·진동 피드백 레이어), 게스트 `/markets` `관심 종목` 탭의 즐겨찾기·워치리스트 IA 재분리 — 2단계 완료 후 순차 진행하도록 분리했습니다.

7개의 기술 선택 사항은 이 문서 하단의 **Technical Choices** 섹션에 정리되어 있습니다.

---

## Implementation Spec

### 1. Custom Responsive `<Select />` Component
- **Files to create/touch:**
  - Create `src/components/ui/Select.tsx`
  - Update `src/components/ui/index.ts`, `src/components/ui/ui.css`
  - Replace native `<select>` in `src/features/markets/MarketsPage.tsx` (lines 596, 803) and `src/features/settings/NotificationsPage.tsx` (lines 350, 440)
  - Clean up unused `.zr-markets-select` / `.zr-settings-select` rules in `src/features/markets/markets.css` and `src/features/settings/settings.css`
- **Component API (`Select.tsx`):**
  ```ts
  export interface SelectOption<T extends string | number = string> {
    value: T;
    label: string;
    description?: string;
    disabled?: boolean;
  }

  export interface SelectProps<T extends string | number = string> {
    id?: string;
    label?: string;
    ariaLabel?: string;
    value: T;
    options: readonly SelectOption<T>[];
    onChange: (value: T) => void;
    size?: 'sm' | 'md'; // sm: 44px inline toolbar; md: 52px full-width form field
    sheetTitle?: string; // mobile BottomSheet heading (defaults to label ?? ariaLabel ?? '항목 선택')
    disabled?: boolean;
    fullWidth?: boolean;
    className?: string;
  }
  ```
- **Behavior & Accessibility:**
  - Trigger renders `<button type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listboxId} ...>` with selected option label and rotating `ChevronDown` (`transform: rotate(180deg)`).
  - Supports `<label htmlFor={id}>` when `label` prop is supplied (or standalone `id` passed from parent).
  - Responsive detection via `window.matchMedia('(min-width: 768px)')` with safe fallback (`true` in JSDOM when `matchMedia` is absent):
    - **Desktop (`>= 768px`)**: Portal or anchored floating popover (`role="listbox"`) positioned below trigger (auto-flips above when bottom viewport space `< 220px`), `max-height: 280px`, keyboard `ArrowDown` / `ArrowUp` / `Home` / `End` / `Enter` / `Space` / `Escape`, outside-click close, selected option shows `Check` icon and `--ds-color-bg-brand-subtle` / `--ds-color-fg-brand`.
    - **Mobile (`< 768px`)**: Opens inside existing `BottomSheet` with `role="listbox"` option rows (`min-height: 48px`, `44px+` touch target), check indicator on selected item, closes immediately upon selection.
  - All colors strictly Tier 2/3 semantic tokens (`--ds-color-bg-elevated`, `--ds-color-border-default`, `--ds-elevation-floating`, etc.).

### 2. GPU-Friendly Shimmer `<Skeleton />` System & Full-App Loading Coverage
- **Files to create/touch:**
  - Create `src/components/ui/Skeleton.tsx` (exports `Skeleton`, `SkeletonText`, `SkeletonCard`, `SkeletonListRows`, and screen-specific presets or reusable layout blocks)
  - Update `src/components/ui/index.ts`, `src/components/ui/ui.css`
  - Replace static boxes / plain loading text across all 16 loading sites:
    1. `src/routes/AppRouter.tsx` (`LoadingScreen`: centered subtle skeleton card + `ds-sr-only` "접속 상태를 확인하고 있어요")
    2. `src/features/home/HomePage.tsx` (lines 275, 332: full-width status banner skeleton + `.zr-home-grid` 2-col desktop / 1-col mobile with Hero PnL card skeleton on left & 3-row Positions card skeleton on right)
    3. `src/features/markets/MarketsPage.tsx` (line 651: 6 shimmer market row skeletons replacing `.zr-markets-skeleton`)
    4. `src/features/trading-chart/OrderbookView.tsx` (line 154: 5 ask + spread strip + 5 bid shimmer rows replacing `.zr-orderbook-skeleton`)
    5. `src/features/inflection/InflectionPage.tsx` (line 1407: chart canvas shimmer skeleton overlay; line 1582: 6 picker list row skeletons)
    6. `src/features/activity/ActivityHubPage.tsx` (line 311: `.act-hub-grid` 2-col desktop skeleton matching KPI + symbol strip left, hub menu right)
    7. `src/features/activity/AnalyticsPage.tsx` (line 144: 4-card KPI grid + 4 diverging bar row skeletons)
    8. `src/features/activity/FillsPage.tsx` (line 331), `PositionsHistoryPage.tsx` (line 145), `CyclesPage.tsx` (line 115), `OrdersPage.tsx` (line 147), `IncomePage.tsx` (line 128), `HealthPage.tsx` (line 238), `LogsPage.tsx` (line 197): structured card/ledger shimmer skeletons replacing `.act-loading-box`
    9. `src/features/settings/StrategySettingsPage.tsx` (line 450), `AccountsPage.tsx` (line 194), `NotificationsPage.tsx` (line 270), `src/core/scope/ScopeSheet.tsx` (line 135): structured card/row shimmer skeletons matching their desktop grids
- **CSS Shimmer Implementation (`ui.css`):**
  - `.ds-skeleton`: `position: relative; overflow: hidden; background-color: var(--ds-color-bg-muted); border-radius: var(--ds-radius-sm);`
  - `.ds-skeleton::after`: full-height linear gradient highlight (`transparent → var(--ds-color-bg-elevated) / opacity → transparent`) animated exclusively with `@keyframes ds-shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }` (0 layout property animations; passes `impeccable detect`).
  - Under `@media (prefers-reduced-motion: reduce)`: disable `::after` animation (`animation: none; display: none;`).
  - Accessibility: every loading container includes `role="status" aria-busy="true"` and `<span className="ds-sr-only">{statusText}</span>` so screen readers and tests still observe the loading announcement.

### 3. Custom Brand SVG Icon Set (`src/components/ui/icons/`)
- **Files to create/touch:**
  - Create `src/components/ui/icons/BrandIcons.tsx` and export from `src/components/ui/index.ts`
  - Update `src/components/ui/ui.css` (optional subtle active micro-scale on favorite toggle button, `transform` only, respecting `prefers-reduced-motion`)
  - Replace target Lucide icons in:
    - `src/features/markets/MarketsPage.tsx` (`BrandStarIcon`, `BrandBookmarkIcon`)
    - `src/features/trading-chart/SymbolDetailPage.tsx` (`BrandStarIcon`)
    - `src/features/inflection/InflectionPage.tsx` (`BrandStarIcon`, `InflectionWaveIcon`)
    - `src/features/home/HomePage.tsx` & `src/features/home/BotControlSheet.tsx` (`ZoneRecoveryIcon`, `TrendFollowingIcon`, `BotRunningIcon`, `BotPausedIcon`, `EmergencyShieldIcon`)
    - `src/features/settings/SettingsHubPage.tsx` / `StrategySettingsPage.tsx` (strategy/status icons where appropriate)
- **Icon Specification (`24×24` viewBox, `strokeWidth={1.75}`, `strokeLinecap="round"`, `strokeLinejoin="round"`, `aria-hidden="true"` default):**
  1. `BrandStarIcon({ size, filled, className })` — soft-corner 5-point star; unfilled uses rounded `1.75px` stroke, filled uses smooth rounded solid fill + subtle inner duotone highlight (`fillOpacity`).
  2. `BrandBookmarkIcon({ size, active, className })` — rounded ribbon bookmark; inactive shows `+` cue or clean outline, active uses soft filled body with subtle checkmark cut-out.
  3. `ZoneRecoveryIcon({ size, className })` — two parallel zone band lines (duotone tinted band fill `opacity: 0.16`) with a recovery bounce path.
  4. `TrendFollowingIcon({ size, className })` — smooth directional momentum wave with arrow tip + subtle area tint (`opacity: 0.16`).
  5. `BotRunningIcon({ size, className })` — rounded play/pulse glyph inside soft duotone badge ring.
  6. `BotPausedIcon({ size, className })` — rounded dual bars inside soft duotone badge ring.
  7. `EmergencyShieldIcon({ size, className })` — rounded shield with exclamation mark and subtle danger duotone inner fill.
  8. `InflectionWaveIcon({ size, className })` — alternating high/low pivot peaks with marked inflection nodes (`H`/`L` visual metaphor).
- **Compatibility:** Preserve all existing button `aria-label` strings (`즐겨찾기 추가/해제`, `관심 종목 추가/제거`, etc.) verbatim so existing unit tests stay green. Keep generic utility icons (`Search`, `X`, `Chevron*`, `RefreshCw`, `Trash2`, `LogOut`, `Maximize2`, `Check`) on `lucide-react` with harmonized `strokeWidth={1.75}`.

### 4. Local Ticker Icon Registry & `SymbolBadge` Overhaul
- **Files to create/touch:**
  - Update `src/features/markets/marketCatalog.ts` — add `normalizeTickerBase(symbol: string, explicitBase?: string)` stripping `/`, trailing `USDT`/`USD`/`PERP`, and multiplier prefixes (`1000PEPE` → `PEPE`, `1000SHIB` → `SHIB`, `1000BONK` → `BONK`, `1000FLOKI` → `FLOKI`, `1000000MOG` → `MOG`, `XBT` → `BTC`), plus `getSymbolAssetShape(base: string)` returning `'crypto' | 'equity' | 'commodity'`.
  - Create `src/components/ui/tickerIcons.tsx` — cleanroom local inline SVG glyph registry for top ~28 crypto assets (`BTC`, `ETH`, `SOL`, `BNB`, `XRP`, `DOGE`, `ADA`, `AVAX`, `LINK`, `DOT`, `SUI`, `TRX`, `TON`, `LTC`, `BCH`, `NEAR`, `APT`, `ARB`, `OP`, `UNI`, `ATOM`, `FIL`, `PEPE`, `SHIB`, `WIF`, `AAVE`, `ETC`, `POL`), each with curated accessible background color + crisp centered vector glyph (`viewBox="0 0 32 32"`).
  - Refactor `src/components/ui/SymbolBadge.tsx` and `src/components/ui/ui.css`:
    - Fix `imgFailed` bug (and eliminate `<img>` / CoinCap runtime fetch completely if `#5` confirms zero-CDN local mode; if external CDN fallback is chosen in `#5`, reset `imgFailed` via `useEffect(() => setImgFailed(false), [iconUrl])` and keep `loading="lazy"`).
    - Render asset-class silhouettes via CSS modifiers:
      - `.ds-symbol-badge--crypto`: `border-radius: var(--ds-radius-full)` (circle)
      - `.ds-symbol-badge--equity`: `border-radius: var(--ds-radius-sm)` (squircle for stocks/ETFs like `NVDA`, `TSLA`, `SKHYNIX`, `SOXL`)
      - `.ds-symbol-badge--commodity`: subtle chamfered/hex-clipped or diamond-accented rounded badge (`XAU`, `XAG`, `WTI`, `SP500`, `NAS100`, `EUR`)
    - Preserve deterministic accessible monogram fallback for any unlisted long-tail crypto (hash hue constrained to readable lightness/saturation so white monogram text meets contrast).
  - Update `src/features/inflection/InflectionPage.tsx:1619` — remove `disableExternalIcon` so the comparison symbol picker displays the exact same local ticker icons as `Home` and `Markets`.

### 5. Verification & Testing Plan
- Add unit tests in `src/components/ui/__tests__/uiComponents.test.tsx`:
  - `<Select />`: renders `combobox`, opens listbox on click & keyboard `ArrowDown`/`Enter`/`Escape`, updates value, renders `BottomSheet` mode on mobile viewport mock, preserves label association.
  - `<Skeleton />`: renders `role="status"` + `aria-busy="true"` and sr-only announcement.
  - `BrandIcons`: renders custom SVGs with `aria-hidden="true"` and filled/active variants.
  - `SymbolBadge`: renders local SVG for major crypto (`BTCUSDT`, `1000PEPEUSDT` normalized to `PEPE`), renders equity squircle for `NVDAUSDT` / `SKHYNIXUSDT`, renders commodity shape for `XAUUSDT`, resets/updates cleanly when `symbol` prop changes dynamically from a failed/unlisted symbol to a known symbol.
- Update/run full existing test suite:
  - `npm test && npm run typecheck && npm run check:tokens && npm run build`
  - `/Users/hyunjun_macbook_pro/.gemini/config/skills/impeccable/scripts/impeccable detect --json src` → confirm `[]` (0 warnings).
- Live browser verification pass across Desktop (`1280×800`) and Mobile (`390×844`) in Light and Dark modes:
  - `/markets` (`전체 종목` tab custom `<Select />` for sort & page size + custom stars/bookmarks + local ticker icons)
  - `/settings/notifications` (admin preview or mock check for `<Select />` report interval)
  - `/markets/BTCUSDT` & `/inflection` (custom stars, picker modal showing real local ticker icons)
  - Visual spot check of `<Skeleton />` shimmer and dark-mode contrast.

### Execution Note
- Keep shared design-system exports (`src/components/ui/index.ts`, `src/components/ui/ui.css`), final cross-feature integration, verification commands (`npm test`, `npm run typecheck`, `npm run check:tokens`, `npm run build`, `impeccable detect`), and live browser verification in the main session.
- Independent feature rollouts (e.g., Activity 8-page skeleton sweep vs Settings select/skeleton sweep vs Markets/Inflection icon rollout) can be delegated to subagents ONLY after the shared components (`Select`, `Skeleton`, `BrandIcons`, `SymbolBadge`) are finalized in main, avoiding parallel edits to shared CSS files without isolated workspaces and requiring concise summaries (changed files, pass/fail counts, key errors — no raw logs). If executed inline, batch edits per feature folder and pipe verbose test output through tail/summary checks.

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 10 | `<Select />` 크기 변형 규격 | `sm` (`min-height: 44px`, 인라인 폭 — `MarketsPage` 툴바·페이지네이션용)과 `md` (`min-height: 52px`, `fullWidth` — `NotificationsPage` 폼 필드용) 2종 제공 (`src/features/markets/markets.css:95-106`, `src/features/settings/settings.css:274-285`) | 1단계에서 분리한 두 화면의 기존 높이·시각 위계(`TextField` 52px vs 툴바 44px)를 그대로 유지하면서 단일 컴포넌트로 통합할 수 있음. |
| 11 | `<Select />` 접근성 역할 및 키보드 네비게이션 | 트리거 `role="combobox"` + `aria-haspopup="listbox"` + `aria-expanded`, 메뉴 `role="listbox"` + `role="option"` + `aria-selected`, `ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Escape` 및 바깥 클릭 닫기 지원 | WAI-ARIA Listbox Combobox 패턴을 준수하고, Testing Library의 `getByRole('combobox')`·`getByLabelText()` 쿼리와 자연스럽게 호환됨. |
| 12 | `<Skeleton />` Shimmer 애니메이션 구현 방식 | `.ds-skeleton::after` 의사 요소에 `transform: translateX(-100% → 100%)`만 사용, 색상 토큰은 Tier 2(`--ds-color-bg-muted`, `--ds-color-bg-elevated`)만 참조 (`design-system/dist/tokens.css:134-136`) | GPU 합성 전용 속성만 애니메이션해 레이아웃 리플로우와 `impeccable detect` 경고를 0건으로 유지하며 라이트/다크 자동 대응. |
| 13 | 로딩 상태 스크린리더 및 테스트 호환성 | 모든 스켈레톤 컨테이너에 `role="status"` + `aria-busy="true"` + `<span className="ds-sr-only">...</span>`로 기존 로딩 안내 문구 보존 (`src/features/home/HomePage.tsx:275, 332`, `src/features/activity/ActivityHubPage.tsx:311`) | 시각적으로는 텍스트 대신 스켈레톤을 보여주면서도 보조공학 기기와 비동기 상태 테스트의 인지성을 유지. |
| 14 | 로컬 크립토 SVG 내장 심볼 목록 및 `1000` 접두어 정규화 | `marketCatalog.ts`에 `normalizeTickerBase` 추가(`1000PEPE`→`PEPE`, `1000SHIB`→`SHIB`, `1000BONK`→`BONK`, `1000FLOKI`→`FLOKI`, `XBT`→`BTC`), 상위 28종 크립토 벡터 SVG를 `src/components/ui/tickerIcons.tsx`에 내장 (`src/features/markets/marketCatalog.ts:13-28`, `src/core/network/mockServer.ts:34-47`) | 목 서버·카탈로그 12종과 주요 선물 거래량 상위 코인을 전부 커버하며, `28px` 작은 원형 안에 읽기 힘든 `1k` 배지 대신 깔끔한 코인 심볼 + 옆 티커명(`1000PEPE/USDT`)으로 가독성 확보. |
| 15 | `SymbolBadge` 모노그램 폴백 대비 및 상태 리셋 | 미수록 심볼 모노그램은 흰 텍스트 기준 `>= 4.5:1` 대비를 확보하는 어두운 채도/명도 범위(`hsl(hue, 52%, 38%)`)로 제한; 외부 CDN 폴백을 유지하는 경우 `useEffect`로 `symbol` 변경 시 `imgFailed` 초기화 (`src/components/ui/SymbolBadge.tsx:55, 76`) | 기존 `imgFailed` 고정 버그를 근본 해소하고, 임의 해시 색상이 밝은 노랑/연두로 떨어져 흰 글자가 안 보이는 접근성 결함을 방지. |
| 16 | 기존 `lucide-react` 유틸리티 아이콘 광학 통일 | 교체 대상 외 유틸리티 아이콘(`Search`, `X`, `Chevron*`, `RefreshCw`, `Trash2`, `LogOut`, `Maximize2`, `Check`)은 `lucide-react`를 유지하되 `strokeWidth={1.75}` 기준으로 굵기 통일 (`design-system/docs/DESIGN_GUIDELINES.md:91-92`) | 커스텀 브랜드 SVG(`1.75px` 둥근 스트로크)와 시각적 무게감을 맞추면서 불필요한 35개 아이콘 유지보수 비용을 방지. |
