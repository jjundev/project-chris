모바일(`< 768px`) 루트 화면의 하단 네비게이션 바를 바닥에서 떠 있는 캡슐형 플로팅 바(애플 리퀴드글래스 질감 + 탄성 활성 물방울 인디케이터)로 개편합니다.

## 요청 이해
| # | 요청하신 내용 | 구현 결과 |
|---|---|---|
| 1 | "현재 모바일 화면 크기에서 나타나는 하단 네비게이션 바의 ui를 변경하자. 최신 유행처럼, 플로팅 네비게이션 바로 구현하자." | 모바일(`< 768px`) 루트 탭(`홈`, `종목`, `기록`, `관리`)에서 화면 하단 전체에 붙어 있던 바를 좌우·하단 여백을 두고 공중에 뜬 캡슐형 플로팅 바(높이 `62px`, 최대 너비 `400px`, 완전 둥근 모서리)로 바꿉니다. |
| 2 | "애플의 리퀴드글래스 효과도 넣을 수 있으면 넣어줘." | 반투명 블러·채도 보정(`backdrop-filter`) 코어 위에 각도별 광택 테두리(Specular Rim)와 상단 내측 하이라이트, 그리고 선택된 탭 뒤를 탄성 있게 미끄러지며 감싸는 유리 물방울 인디케이터를 적용합니다. |

## 직접 정한 항목   (확정 완료)
| # | 상황 | 내 선택 | 다른 선택지 |
|---|---|---|---|
| 3 [confirmed] | 리퀴드글래스 질감을 브라우저에서 그릴 때 | **순수 CSS 다층 리퀴드글래스**(광택 테두리 + 반투명 코어 + 탄성 물방울 필)로 구현해 iOS Safari·Chrome·Firefox 모두 60fps로 균일하게 표시 | Chrome/Android 한정 SVG `<feDisplacementMap>` 실제 가장자리 굴절 필터 추가 (Safari는 CSS 블러로 폴백) / 터치 위치에 따라 반사광이 움직이는 JS 셰이더 추가 |
| 4 [confirmed] | 사용자가 홈·종목·기록 목록을 아래로 스크롤할 때 | **항상 원래 크기로 고정 표시**해 트레이딩 화면 이동 중 언제든 즉시 다른 탭으로 전환 가능 | 아래로 스크롤 시 바를 축소·숨김(iOS 26 Safari 스타일) / 스크롤 중 테두리·그림자 대비만 살짝 낮춤 |
| 5 [confirmed] | 하단 바에서 탭을 조작할 때 | **탭 클릭 시 탄성 물방울 슬라이드** + **현재 활성 탭을 다시 누르면 화면 맨 위로 부드럽게 스크롤**(당겨서 새로고침 접근 용이) | 탭 클릭 + 바 위에서 손가락을 좌우로 끌어 물방울을 밀며 탭 선택(iOS 26 드래그 스크러빙) / 클릭 전환만 (재탭 시 동작 없음) |
| 6 [confirmed by default] | 비활성 탭을 표시할 때 | **4개 탭 모두 아이콘 + 2글자 라벨(`홈`, `종목`, `기록`, `관리`) 상시 표시** | 활성 탭만 라벨 표시(비활성 탭은 아이콘만) / 모든 탭 아이콘만 표시 |
| 7 [confirmed by default] | 카드 경계선이나 손익 숫자가 플로팅 바 뒤로 지나갈 때 | 바 뒤쪽 화면 맨 아래에 **클릭을 막지 않는 은은한 하단 그라데이션 스크림**을 깔아 배경을 부드럽게 번지게 해 글래스 가독성 확보 | 스크림 없이 플로팅 바만 배치 |
| 8 [confirmed by default] | 페이지 최하단까지 스크롤하거나 하단 토스트 알림이 뜰 때 | 본문 하단 여백을 `calc(88px + safe-area + 24px)`로 늘리고, 모바일 토스트 위치를 플로팅 바 위(`calc(92px + safe-area)`)로 올려 겹침 방지 | 기존 여백(`68px`)·토스트 위치(`80px`) 유지 |
| 9 [confirmed by default] | 라이트·다크·시스템 테마 전환 또는 투명도 축소·미지원 브라우저일 때 | 다크(기본)는 딥 슬레이트 반투명 유리+백색 광택 림, 라이트는 밝은 반투명 유리+미세 음영으로 각각 튜닝하고, `prefers-reduced-transparency`·미지원 환경에서는 불투명 표면으로 자동 폴백 | 다크 테마 전용 스타일로 고정 |

- **#3 ❓ 참고**: SVG 굴절 필터를 추가하면 Chrome에서는 가장자리 왜곡이 더 리얼해지지만 iOS Safari에서는 `backdrop-filter: url(#svg)`가 미지원이라 기기 간 질감이 달라지고 스크롤 프레임 저하 위험이 있습니다.
- **#5 ❓ 참고**: 좌우 드래그 스크러빙을 넣으면 iOS 26 특유의 손맛이 살아나지만, 모바일 브라우저의 세로 스크롤 및 화면 가장자리 뒤로가기 제스처와 간섭하지 않도록 별도 포인터 상태 관리가 추가됩니다.

### Lateral
| # | 기법 | 후보 아이디어 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 3 | Forced Analogy (`analogy`) | 1) Bottom Scrim Buffer(바 아래 배경 완화 스크림), 2) Rim-vs-Core Optical Sandwich(광택 림과 가독성 코어 분리), 3) Elastic Active-Droplet Pill(탄성 활성 물방울 필) | **3건 모두 채택**. 중첩 `backdrop-filter`나 무거운 SVG 없이도 금융 숫자 위 가독성과 iOS 26 리퀴드글래스 질감을 60fps로 동시에 달성. |
| 4–5 | Assumption Inversion (`inversion`) | 1) Tap + Additive Thumb-Scrubbing(드래그 스크러빙), 2) Scroll-Aware Optical Recession(스크롤 중 대비 완화), 3) Active-Tab Scroll-to-Top(재탭 시 맨 위로) | **3번 채택**(당겨서 새로고침 동선 개선, 부작용 없음). **1번은 #5 대안으로 보류**(제스처 충돌·복잡도 트레이드오프). **2번은 #4 대안으로 기각**(손익 색상 위 깜빡임 위험). |

**기존 규칙 유지:**
- 4개 루트 탭(`홈`, `종목`, `기록`, `관리`) 구성 및 루트 경로에서만 하단 바 표시 (`src/app/AppShell.tsx:29-34, 93, 293-309`)
- 모바일(`< 768px`) 전용 표시, `>= 768px`에서는 상단 메뉴 유지 (`src/styles/global.css:391-412`)
- 탭 터치 시 기존 `triggerFeedback('tap')` 햅틱·사운드 피드백 유지 (`src/app/AppShell.tsx:300`)
- 최소 터치 영역 `44px` 이상 및 `prefers-reduced-motion` 애니메이션 비활성화 준수 (`design-system/dist/tokens.css:119, 493-498`, `src/styles/global.css:626-630`)
- `viewport-fit=cover` 기반 하단 안전 영역(`env(safe-area-inset-bottom)`) 대응 (`index.html:5`, `src/styles/global.css:281`)

**포함되지 않는 범위:**
- 데스크톱/태블릿(`>= 768px`) 상단 네비게이션 바 UI — 요청 범위가 모바일 하단 네비게이션 바로 한정됨
- 서브 페이지(종목 상세 차트, 호가, 설정 하위 화면 등)의 하단 바 표시 — 기존 규칙상 루트 탭에서만 표시됨

5개의 기술 결정은 문서에만 기록했습니다: `docs/superpowers/specs/2026-12-24-floating-liquid-glass-bottom-nav-design.md`

---

## Implementation Spec

### 1. Components & Files to Touch
1. `src/app/AppShell.tsx`
   - Compute `activeRootTabIndex = Math.max(0, ROOT_TABS.findIndex((t) => t.to === location.pathname))`.
   - Render `.zr-bottom-nav` as a full-width fixed positioning wrapper (`pointer-events: none`) containing:
     - `.zr-bottom-nav-scrim` (`aria-hidden="true"`, non-interactive bottom gradient veil)
     - `.zr-bottom-nav-dock` (`pointer-events: auto`, the floating Liquid Glass capsule)
       - `.zr-bottom-nav-list` (4-column CSS grid, inline CSS var `--zr-nav-active-index: activeRootTabIndex` and `data-active-index={activeRootTabIndex}`)
         - `.zr-bottom-nav-indicator` (`aria-hidden="true"`, elastic glass droplet pill positioned behind the active tab)
         - 4 × `<NavLink className="zr-bottom-nav-item">` with `<Icon size={20} />` and `<span>{label}</span>`.
   - On `<NavLink>` click:
     - Call `triggerFeedback('tap')`.
     - If `location.pathname === to` (re-tapping active tab) and `window.scrollY > 0`: prevent redundant navigation side effects if needed and call `window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })`.
2. `src/styles/global.css`
   - Update `.zr-shell-main--with-bottom-nav` bottom padding to `calc(88px + env(safe-area-inset-bottom, 0px) + var(--ds-space-6))` on `< 768px` (still reset to `var(--ds-space-10)` at `@media (min-width: 768px)`).
   - Replace docked `.zr-bottom-nav` styles with floating capsule + Liquid Glass styles:
     - `.zr-bottom-nav`: `position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; pointer-events: none; padding: 0 var(--ds-space-4) calc(12px + env(safe-area-inset-bottom, 0px)); display: flex; justify-content: center;`
     - `.zr-bottom-nav-scrim`: `position: fixed; left: 0; right: 0; bottom: 0; height: calc(104px + env(safe-area-inset-bottom, 0px)); pointer-events: none; z-index: -1;` with theme-tuned `linear-gradient(to top, ...)` from canvas-alpha to transparent.
     - `.zr-bottom-nav-dock`: `position: relative; pointer-events: auto; width: 100%; max-width: 400px; border-radius: var(--ds-radius-full); padding: 5px; backdrop-filter: blur(22px) saturate(190%); -webkit-backdrop-filter: blur(22px) saturate(190%);` + dark/light translucent surface fill, outer ambient shadow, inner top specular highlight, and `::before` 1.5px optical specular rim (`mask-composite: exclude`).
     - `.zr-bottom-nav-list`: `position: relative; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: center; min-height: 52px;`
     - `.zr-bottom-nav-indicator`: `position: absolute; top: 0; bottom: 0; left: 0; width: 25%; border-radius: var(--ds-radius-full); transform: translate3d(calc(var(--zr-nav-active-index, 0) * 100%), 0, 0); transition: transform 320ms cubic-bezier(0.32, 1.25, 0.52, 1); pointer-events: none;` with translucent droplet highlight + subtle inner rim.
     - `.zr-bottom-nav-item`: `position: relative; z-index: 1; min-height: 52px; border-radius: var(--ds-radius-full);` with crisp icon + 2-char label, active color (`--ds-color-fg-brand` or high-contrast active tint), `:active` subtle scale (`transform: scale(0.95)`), and `:focus-visible` ring.
     - Theme overrides for `[data-theme="dark"]`, `[data-theme="light"]`, and `@media (prefers-color-scheme: dark)` when `:root:not([data-theme="light"])` — matching `design-system/dist/tokens.css` selector semantics.
     - Fallbacks:
       - `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` → elevated opaque surface + standard border.
       - `@media (prefers-reduced-transparency: reduce)` → elevated opaque surface, disable blur.
       - `@media (prefers-reduced-motion: reduce)` → disable indicator transition and `:active` transform.
3. `src/components/ui/ui.css`
   - Adjust `.ds-toast-region` bottom offset on mobile (`< 768px`) from `calc(80px + env(safe-area-inset-bottom, 0px))` to `calc(92px + env(safe-area-inset-bottom, 0px))` so toasts clear the floating dock cleanly.

### 2. Data Flow & State
- Purely driven by `useLocation().pathname` against `ROOT_TABS` (`AppShell.tsx`). No new global context or external dependency required.
- CSS custom property `--zr-nav-active-index` drives the indicator's GPU-composited `translate3d` offset without DOM measurement (`getBoundingClientRect` / `ResizeObserver`).

### 3. Error Handling & Edge Cases
- If `location.pathname` is not in `ROOT_TABS`, `isRootTab` is `false` and the bottom nav unmounts cleanly (existing behavior).
- `activeRootTabIndex` clamps `-1` to `0` defensively.
- `window.matchMedia` check for `prefers-reduced-motion` is guarded against `undefined` in JSDOM/SSR.
- Ultra-narrow screens (`320px`–`360px`): `width: 100%` with `16px` horizontal padding yields `288px`–`328px` dock width (`72px`–`82px` per tab), comfortably above `44px` minimum touch target and ample for 2-char Korean labels.

### 4. Verification & Tests
- Add tests in `src/routes/__tests__/appIntegration.test.tsx`:
  - Root tab navigation updates `data-active-index` (`0` → `1` → `2` → `3`) and `aria-current="page"` on the bottom nav links.
  - Re-tapping the currently active bottom nav tab when `window.scrollY > 0` calls `window.scrollTo` with `{ top: 0, ... }`.
  - Bottom nav is absent on sub-pages (e.g., `/markets/BTCUSDT`).
- Run `npm run typecheck && npm test && npm run build`.
- Visually verify in browser at mobile (`375×812`) in both dark and light themes over dense content (`/home`, `/markets`, `/activity`).

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 10 | Active indicator positioning mechanism | CSS Grid 4 equal columns + `width: 25%` indicator driven by `--zr-nav-active-index` CSS var (`translate3d(calc(var(--zr-nav-active-index) * 100%), 0, 0)`) | Pure GPU transform with zero layout reads (`ResizeObserver`/`getBoundingClientRect`) and exact alignment across all mobile widths (`src/app/AppShell.tsx:29-34` fixes 4 equal tabs). |
| 11 | Specular rim implementation | `::before` pseudo-element with `padding: 1.5px`, angled multi-stop gradient, and `mask-composite: exclude` (`-webkit-mask-composite: xor`) | Creates curved-glass edge catchlight without nested `backdrop-filter` layers that drop frames on iOS Safari. |
| 12 | Theme selector parity | Mirror `design-system/dist/tokens.css` (`:root`, `[data-theme="dark"]`, `@media (prefers-color-scheme: dark) :root:not([data-theme="light"])`) | Ensures `system` theme mode (`src/app/ThemeProvider.tsx:48-55`) renders the correct dark/light glass recipe without JS style branching. |
| 13 | CSS file ownership | Keep `.zr-bottom-nav*` in `src/styles/global.css` and mobile `.ds-toast-region` offset in `src/components/ui/ui.css` | Matches existing stylesheet ownership (`src/styles/global.css:273-306`, `src/components/ui/ui.css:582-592`) with no new CSS bundle imports. |
| 14 | Icon sizing inside compact floating dock | Reduce bottom nav icon from `22px` (`src/app/AppShell.tsx:303`) to `20px` inside `52px` inner slot (`62px` outer dock height) | Preserves visual breathing room inside the rounded active droplet pill while keeping touch targets well above `44px` (`design-system/dist/tokens.css:119`). |
