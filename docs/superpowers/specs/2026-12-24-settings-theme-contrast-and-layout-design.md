관리 탭(`/settings`)에서 관리자·게스트 모두가 화면 테마 선택 상태를 한눈에 구분하고, 자주 쓰는 운영·설정 항목부터 자연스럽게 탐색할 수 있도록 테마 대비와 카드 배치 순서를 개선합니다.

## 요청하신 내용 정리
| # | 요청하신 내용 | 적용될 결과 |
|---|---|---|
| 1 | "관리 탭에서 화면 테마를 각각 구분하는 색이 비슷해서 잘 구분이 안감." | 다크 모드에서 카드·트랙·선택 버튼이 모두 같은 `#232833`으로 겹치던 문제를 고쳐, 트랙·비선택·선택 상태의 명도·테두리·강조색 대비를 확실히 벌립니다. |
| 2 | "관리 탭 하위 항목들의 배치 순서 다시 검토" | 모바일은 사용 빈도 순(`현재 스코프 → 운영 메뉴 → 화면·반응(테마 통합) → 헬퍼 모드 → 로그인 세션·로그아웃`)으로, 데스크톱 2열은 좌·우 높이가 균형 잡히도록 재배치합니다. |

## 직접 정하지 않으신 부분 (❓ 답변 필요)
| # | 상황 | 내 선택 | 다른 선택지 |
|---|---|---|---|
| 3 ❓ `[confirmed]` | 화면 테마(`시스템`·`라이트`·`다크`) 시각적 구분 방식 | 트랙을 어두운 함몰 배경(`--ds-color-bg-subtle`) + 테두리로 바꾸고, **선택된 버튼**을 브랜드 강조색(`--ds-color-interactive-primary-default` + 흰 글씨)으로 채움 | 각 옵션에 **미니 테마 미리보기 스와치**(반반/밝음/어두움)까지 추가 / 브랜드 채움 대신 **개별 테두리 타일**(브랜드 틴트 배경 + 밝은 보더) |
| 4 ❓ `[confirmed]` | `화면 테마`와 `화면·반응 설정` 카드 구성 | `화면 테마`를 `화면·반응 설정` 카드 최상단에 통합해 하나의 카드로 묶음 | `화면 테마`를 지금처럼 별도 카드로 두고 `화면·반응 설정` 바로 위에 유지 |
| 5 ❓ `[confirmed]` | `헬퍼 모드`의 심화 가이드 칩 목록 기본 상태 | 심화 가이드 칩 목록을 **기본 접힘**(`화면별 심화 가이드 보기` 아코디언)으로 두어 관리 탭 세로 길이를 줄임 | 지금처럼 항상 펼쳐 둠 (한 번 탭으로 바로 심화 가이드 실행) |
| 6 ❓ `[confirmed]` | 데스크톱(`768px` 이상) 레이아웃 구조 | 모바일 DOM 순서를 유지한 채 2열로 균형 배치 — **좌열 `[현재 스코프 · 운영 메뉴 · 세션·로그아웃]` / 우열 `[화면·반응(테마 통합) · 헬퍼 모드]`** | 데스크톱도 가운데 정렬 **1열 피드(`max-width: 680px`)**로 통일 / 상단 풀폭 **접속·스코프 통합 배너**(스코프 + 로그아웃) 아래 2열 배치 |
| 7 `[confirmed by default]` | 공통 `.zr-segmented` 스타일 적용 범위 | `settings.css`의 `.zr-segmented` 자체를 개선해 전략 유형·거래소·운용 모드 선택기도 다크 모드 대비가 함께 좋아지게 함 | 관리 탭 `화면 테마` 선택기에만 별도 클래스로 적용하고 나머지 세그먼트는 유지 |
| 8 `[confirmed by default]` | 로컬 자동 인증(`isLocal`) 시 로그인 세션 카드 | 지금처럼 로그아웃 버튼만 숨기고 접속 계정·권한 카드는 유지 | `isLocal`이면 세션 카드 전체를 숨김 |

- **#3 참고:** "각각 구분하는 색이 비슷해서"는 선택/미선택 대비 부족뿐 아니라 `시스템·라이트·다크` 각 옵션 자체를 색으로 구분하고 싶다는 뜻으로도 읽힐 수 있어, 미니 스와치 추가안을 대안으로 두었습니다.
- **#5 참고:** 기본 접힘을 채택하면 `tourScripts.ts:615` 안내 문구와 `helperTour.test.tsx:359,483` 테스트도 아코디언을 여는 동작에 맞게 함께 조정합니다.

**따르는 기존 규칙:** `메신저 알림`은 Admin 전용으로 Guest DOM에 미렌더링(`src/features/settings/SettingsHubPage.tsx:212-223`), `화면 테마`·`화면·반응 설정`은 Guest·Admin 모두 변경 가능한 로컬 기기 설정(`src/features/settings/SettingsHubPage.tsx:227-354`), `data-tour-id` 앵커(`settings-menu-card`, `settings-prefs-card`, `settings-helper-card`)와 `44px` 터치 타겟·`aria-pressed` 시맨틱 유지(`src/features/helper-tour/tourScripts.ts:409,580,596,609`, `src/features/settings/settings.css:103`), `settings.css`는 Tier 2/3 시맨틱 토큰만 사용(`src/features/settings/settings.css:1`).

**포함되지 않는 항목:** `design-system/tokens/semantic.dark.tokens.json`의 `--ds-color-bg-muted` 전역 토큰 수정 — 앱 전체 20여 개 컴포넌트의 다크 모드 배경에 연쇄 영향을 주므로 범위에서 제외하고 `.zr-segmented`의 시맨틱 토큰 조합으로 해결합니다.

### Lateral
| # | 기법 | 후보안 | 채택 / 일부 / 기각 및 이유 |
|---|---|---|---|
| 3 | `concept-fan` | 1) `tokens.css`에서 다크 모드 `--ds-color-bg-muted`/`bg-elevated` 전역 분리<br>2) 글로벌 `.zr-segmented` 대비 수정 + 테마별 미니 스와치 추가<br>3) 함몰 트랙 제거 후 개별 테두리 타일화 | 1) **기각** — 앱 전역 20+ 셀렉터 파급이 과함.<br>2) **일부 채택** — 글로벌 `.zr-segmented` 대비 수정을 기본안으로, 미니 스와치 추가를 `#3` 대안으로 노출.<br>3) **일부 채택** — 개별 테두리 타일을 `#3` 대안으로 노출. |
| 4, 5, 6 | `inversion` | 1) `.zr-settings-col` 제거 + 모바일 우선 평면 DOM + 데스크톱 CSS Grid 영역 배치 + 테마/반응 통합 + 헬퍼 심화 가이드 기본 접힘<br>2) 상단 풀폭 접속·스코프 통합 배너 + 하단 2열<br>3) 데스크톱 가운데 정렬 1열 피드(`~680px`) | 1) **채택** — 모바일에서 로그아웃이 중간에 끼는 문제를 없애고 데스크톱 좌·우 높이 불균형(`370px` vs `1,100px`)도 해소.<br>2) **기각(`#6` 대안)** — 모바일 최상단에 로그아웃 노출 및 `isLocal` 시 빈약함.<br>3) **기각(`#6` 대안)** — 형제 페이지들의 2열 그리드와 밀도 차이가 생김. |

---

## Implementation spec

### 1. Components & Files to Touch
- `src/features/settings/settings.css`
  - **`.zr-segmented` contrast fix (Dark + Light)**:
    - `.zr-segmented`: `background-color: var(--ds-color-bg-subtle); border: 1px solid var(--ds-color-border-default);` (Dark: `#191d26` track inside `#232833` card with `#333b4a` border; Light: `#f7f8fa` track inside `#ffffff` card with `#dfe3eb` border).
    - `.zr-segmented-btn`: `background-color: transparent; color: var(--ds-color-fg-secondary); border: 1px solid transparent;`.
    - `.zr-segmented-btn:hover:not(:disabled):not([aria-pressed='true'])`: `background-color: var(--ds-color-interactive-ghost-hover); color: var(--ds-color-fg-primary);`.
    - `.zr-segmented-btn[aria-pressed='true']`: `background-color: var(--ds-color-interactive-primary-default); color: var(--ds-color-fg-on-brand); font-weight: var(--ds-font-weight-semibold); box-shadow: var(--ds-elevation-card);`.
    - If `#3` chooses mini swatches or bordered tiles, add `.zr-theme-swatch` or `.zr-segmented--tiles` modifier styles using Tier 2 tokens only.
  - **Settings Hub Grid Layout (`.zr-settings-desktop-grid`)**:
    - Remove `.zr-settings-col` flex-column wrappers; use flat direct children with semantic area classes:
      - `.zr-settings-card--scope`
      - `.zr-settings-card--menu`
      - `.zr-settings-card--prefs`
      - `.zr-settings-card--helper`
      - `.zr-settings-card--session`
    - Mobile (`< 768px`): `display: flex; flex-direction: column; gap: var(--ds-space-4);` following natural DOM order (`scope → menu → prefs → helper → session`).
    - Desktop (`@media (min-width: 768px)`):
      - `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto auto auto; align-items: start; gap: var(--ds-space-4);`
      - `.zr-settings-card--scope { grid-column: 1; grid-row: 1; }`
      - `.zr-settings-card--menu { grid-column: 1; grid-row: 2; }`
      - `.zr-settings-card--session { grid-column: 1; grid-row: 3; }`
      - `.zr-settings-card--prefs { grid-column: 2; grid-row: 1 / 3; }`
      - `.zr-settings-card--helper { grid-column: 2; grid-row: 3; }`
  - **Helper Mode Accordion (`.zr-helper-accordion-trigger`)** (if `#5` confirmed):
    - `min-height: var(--ds-layout-min-touch-target);` full-width row button with chevron rotation (`transition: transform var(--ds-motion-duration-fast) var(--ds-motion-ease-standard)`).

- `src/features/settings/SettingsHubPage.tsx`
  - Remove the two `<div className="zr-settings-col">` wrappers and place the 5 cards directly inside `.zr-settings-desktop-grid` in mobile-priority DOM order:
    1. Current Scope Summary Card (`.zr-settings-card--scope`)
    2. Main Settings Navigation Card (`.zr-settings-card--menu`, `data-tour-id="settings-menu-card"`)
    3. Unified Display & Sensory Preferences Card (`.zr-settings-card--prefs`, `data-tour-id="settings-prefs-card"`):
       - Top subsection: `화면 테마` label/caption + `.zr-segmented` (`시스템` / `라이트` / `다크`), separated from the 4 preference switches by a subtle divider (`border-bottom: 1px solid var(--ds-color-border-subtle)`).
       - Bottom subsection: existing 4 `.zr-pref-row` switches (`차트 클릭 헬퍼 말풍선`, `실시간 숫자 모션`, `효과음`, `진동 (모바일)`).
    4. Helper Mode Card (`.zr-settings-card--helper`, `data-tour-id="settings-helper-card"`):
       - Header + action buttons (`핵심 투어 다시 시작`, `세부 가이드 기록 초기화`) + `심화 화면 첫 방문 가이드` toggle remain directly visible.
       - Deep screen chapter groups (`visibleDeepGroups`) wrapped in a collapsible accordion (`const [deepGuidesOpen, setDeepGuidesOpen] = useState(false);`) toggled by a `<button type="button" aria-expanded={deepGuidesOpen}>` showing `화면별 심화 가이드 다시 보기` and `${completedDeepCount} / ${totalDeepCount} 완료`.
    5. Session & Logout Card (`.zr-settings-card--session`).

- `src/features/helper-tour/tourScripts.ts` (only if `#5` confirmed)
  - Update `settings-guide-helper` (`tourScripts.ts:615`) description slightly to reference opening the deep screen guide section if collapsed.

- `src/features/settings/__tests__/settings.test.tsx` & `src/features/helper-tour/__tests__/helperTour.test.tsx`
  - Verify theme switcher `aria-pressed` and `data-theme` behavior still passes inside `settings-prefs-card`.
  - Verify DOM card order matches mobile priority (`scope → menu → prefs → helper → session`).
  - If `#5` confirmed, update `helperTour.test.tsx:359,483` to expand the deep guides accordion before clicking individual chapter chips, and add a test asserting default collapsed + expand behavior.

### 2. Interfaces & Data Flow
- No API, Context, or `localStorage` schema changes (`useTheme`, `useUserPreferences`, `useScope`, `useAuth`, `useOptionalHelperTour` interfaces unchanged).
- Local UI state added in `SettingsHubPage`: `deepGuidesOpen: boolean` (default `false`, ephemeral per visit).

### 3. Error Handling & Edge Cases
- `isLocal === true`: Logout button remains hidden; Session card stays rendered in slot `grid-column: 1; grid-row: 3`.
- Guest role: `메신저 알림` row not rendered; `visibleDeepGroups` filters out Admin-only chapters; grid layout remains balanced.
- `prefers-reduced-motion`: Accordion chevron and segmented button transitions respect existing global reduced-motion rules.

### 4. How to Test
- Run `npm test -- src/features/settings/__tests__/settings.test.tsx src/features/helper-tour/__tests__/helperTour.test.tsx`
- Run `npm run typecheck` / `npm run build`
- Visually verify `/settings` in both Dark and Light themes at mobile (`390px`) and desktop (`1280px`) viewports, plus check `.zr-segmented` on `/settings/strategy` and `/settings/accounts/new`.

---

## Technical choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 9 `[confirmed by default]` | 데스크톱 2열 배치 구현 방식 | `.zr-settings-col` 래퍼를 제거하고 5개 카드를 평면 DOM으로 둔 뒤 `>=768px`에서 CSS Grid `grid-column`/`grid-row`로 매핑 | 모바일 DOM 순서(`로그아웃` 최하단)와 데스크톱 좌·우 균형(`세션` 좌열 하단)을 동시에 만족 (`SettingsHubPage.tsx:135`, `settings.css:35-42`). |
| 10 `[confirmed by default]` | `화면 테마` 세그먼트 접근성·상태 | 기존 `role="group"`, `aria-label="화면 테마 선택"`, `aria-pressed`, `localStorage('zr_theme_mode')` 유지 | 기존 테스트 및 테마 프로바이더 계약 보존 (`SettingsHubPage.tsx:236-248`, `settings.test.tsx:118-131`). |
| 11 `[confirmed by default]` | 심화 가이드 아코디언 상태 저장 | 로컬 `useState(false)` (영구 저장 안 함), `<button aria-expanded>` 사용 | 일회성 탐색 UI이므로 `localStorage` 키를 늘릴 필요 없음. `#5` 확정 시 `helperTour.test.tsx:359,483`과 `tourScripts.ts:615` 동시 갱신. |
