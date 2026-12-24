# 상황별 페이지 전환 방향 애니메이션 설계

`Zone Recovery` 웹 앱 사용자가 탭 이동, 하위 화면 진입·복귀, 계정 생성 위저드, 교차 이동을 한눈에 공간적으로 구분할 수 있도록 현재 단일 방향(아래→위) 라우트 애니메이션을 상황별 방향 문법으로 세분화합니다.

## 요청을 이렇게 이해했습니다

| # | 요청하신 내용 | 실제 반영 결과 |
|---|---|---|
| 1 | "현재는 모두 아래에서 위로 애니메이션이 작동하네. 각 경우에 대해서 각각 다른 방향을 적용하자. 어떤 방향을 적용하는것이 좋을지 정해줘." | 라우트 이동 유형을 5가지(루트 탭 좌우 이동, 하위 화면 진입, 상위 복귀/뒤로가기, 계정 추가 위저드 진입·복귀, 같은 깊이 교차 이동)로 분류해 각 상황에 맞는 GPU 진입 애니메이션 방향을 적용합니다. |

## 말씀하지 않으셔서 제가 정한 것 (❓는 확인이 필요합니다)

| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 2 | 루트 4개 탭(`홈·종목·기록·관리`) 사이를 오갈 때 | 탭 배열 순서에 맞춰 **오른쪽 탭으로 가면 오른쪽에서 왼쪽으로, 왼쪽 탭으로 가면 왼쪽에서 오른쪽으로** 미세 슬라이드(`14px`)합니다. | 방향 이동 없이 제자리 페이드만 적용(좌우 슬라이드는 하위 진입·복귀에만 전용) / 기존처럼 아래에서 위로 미세 상승 | `[confirmed]` |
| 3 | 화면이 바뀔 때 이전 화면과 새 화면의 연출 방식 | 새 화면만 지정된 방향으로 들어오는 **진입 전용(CSS)** 방식으로 가볍고 깜빡임 없이 전환합니다. | 이전 화면이 반대쪽으로 밀려나며 새 화면이 동시에 들어오는 **양방향 슬라이드**(View Transitions API, 미지원 브라우저 CSS 폴백) | `[confirmed]` |
| 4 | 데스크톱(`768px` 이상) 넓은 화면에서의 이동 폭 | 모바일과 **같은 방향 문법을 유지하되 이동 거리만 약 절반(`8~12px`)**으로 줄여 넓은 테이블·차트가 과하게 흔들리지 않게 합니다. | 모바일·데스크톱 동일한 이동 거리(`14~24px`) 유지 / 데스크톱에서는 방향 이동 없이 제자리 페이드만 적용 | `[confirmed]` |
| 5 | 하위 화면 진입(`종목 → BTCUSDT → 호가창`, `홈 → 종목 상세`)과 상위 복귀(`TopBar` `<` 버튼 및 브라우저 뒤로가기) | 깊이가 깊어지면 **오른쪽에서 왼쪽으로(`24px`)** 진입하고, 깊이가 얕아지거나 뒤로가기하면 **왼쪽에서 오른쪽으로(`24px`)** 진입합니다. | 하위 진입은 확대 페이드(`scale`), 복귀는 축소 페이드 | `[confirmed by default]` |
| 6 | 계정 추가 위저드(`/settings/accounts/new`) 진입과 복귀 | 생성 작업 흐름임을 구분해 **아래에서 위로 상승(`18px`)** 진입하고, 닫고 돌아올 때는 원래 화면(`/settings/accounts`)이 제자리에서 미세 확대 페이드인(`scale 0.985 → 1`)합니다. | 일반 하위 화면과 동일하게 오른쪽 진입 / 왼쪽 복귀 | `[confirmed by default]` |
| 7 | 같은 깊이(Depth 1) 화면 간 교차 이동(예: `종목 상세 → 변곡점 비교·체결 내역`, `분석 → 포지션 이력`) | 상하 계층 이동이 아닌 수평 점프이므로 **아래에서 위로 미세 상승(`8px`) + 페이드인**합니다. | 앞으로 가는 흐름으로 보고 오른쪽에서 진입 / 방향 이동 없이 제자리 페이드 | `[confirmed by default]` |
| 8 | 최초 페이지 로드·로그인 직후(`/ → /home`) 및 OS `동작 줄이기` 설정 시 | 첫 진입에는 방향 슬라이드 없이 **제자리 페이드인**만 적용하며, OS `prefers-reduced-motion: reduce`가 켜져 있으면 모든 전환 애니메이션을 즉시 끕니다. | 첫 진입에도 아래→위 상승 적용 / 앱 내 `실시간 숫자 모션` 토글을 끄면 페이지 전환도 함께 끔 | `[confirmed by default]` |

- `#2`에서 탭 순서대로 좌우 슬라이드를 쓰면 하단/상단 네비게이션 위치와 화면 이동 방향이 일치해 직관적이지만, 하위 진입·복귀와 같은 가로축을 공유하므로 이동 폭 차이(`14px` vs `24px`)로 구분하게 됩니다.
- `#3`에서 양방향 슬라이드(View Transitions API)를 택하면 네이티브 앱에 더 가까운 밀어내기 감각을 얻을 수 있지만, 실시간 캔버스 차트(`/markets/:symbol`, `/inflection`) 스냅샷 전환 시 순간 정지감이 생길 수 있고 브라우저 지원 편차가 있습니다.

### Lateral

| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 2, 3, 4 | 가정 반전(`inversion`) | ① 뷰포트 분리 문법(모바일만 방향 슬라이드, 데스크톱은 즉시/페이드), ② 의도·위험 가중 문법(조회 화면은 초고속 페이드, 상태 변경·이탈만 방향), ③ 실시간 틱 인식 하이브리드(시세/호가 화면만 수평 이동 억제, 정적 설정/기록 화면만 방향) | **부분 채택 (후보 ①의 데스크톱 시각 피로 절제 아이디어만 수용, ②·③ 기각)** — 데스크톱에서 방향 자체를 없애면 현재 데스크톱 환경에서 상황별 방향 구분이라는 핵심 요청을 체감할 수 없어 방향 문법은 유지하되 데스크톱 이동 폭만 절반(`8~12px`)으로 줄이는 방식으로 절충했습니다. 후보 ①의 "데스크톱 페이드 전용"은 `#4` 대안으로 남겼습니다. 후보 ②·③은 실시간 화면과 정적 화면의 전환 규칙이 갈려 일관성을 해치므로 기각했습니다. |

**따르는 기존 규칙:** GPU 합성 속성(`transform`, `opacity`)만 사용 (`docs/superpowers/specs/2026-12-24-phase3-interaction-and-sensory-layer-design.md:27`), OS `prefers-reduced-motion: reduce` 시 전환 애니메이션 비활성화 (`src/styles/global.css:474-478`, `design-system/dist/tokens.css:491-495`), 4개 루트 탭 고정 순서 `홈(0)·종목(1)·기록(2)·관리(3)` (`src/app/AppShell.tsx:24-29`) 및 `/inflection`의 `/markets` 하위 소속 (`src/app/AppShell.tsx:90`), 모션 토큰 `--ds-motion-ease-decelerate` 활용 (`design-system/dist/tokens.css:123`).

**포함하지 않은 항목:** 로그인 게이트(`/`, `/admin`) 내부 화면 전환 및 `BottomSheet`·`Dialog`·`Toast` 모달 애니메이션 변경 — `AppShell` 바깥의 인증 게이트와 이미 양방향 모션이 구현된 오버레이 컴포넌트는 이번 페이지 전환 범위에서 제외합니다.

4개의 기술 선택 사항은 이 문서 하단의 **Technical Choices** 섹션에 정리되어 있습니다.

---

## Implementation Spec

### Overview

Replace the single `.zr-route-stage` bottom-to-top animation with a pure, deterministic route-transition resolver + CSS modifier classes on `.zr-route-stage` inside `AppShell`.

### Files to Create / Update

1. **Create `src/app/routeTransition.ts`** (pure helper — zero React/DOM dependency, easy to unit-test):
   - Defines `RouteTransitionKind`:
     ```ts
     export type RouteTransitionKind =
       | 'fade'         // initial mount or same-path
       | 'tab-left'     // moving to a tab on the right (enters from right: +X -> 0)
       | 'tab-right'    // moving to a tab on the left (enters from left: -X -> 0)
       | 'push'         // drill-down (enters from right: +X -> 0)
       | 'pop'          // back / shallower depth (enters from left: -X -> 0)
       | 'modal-up'     // wizard/creation route enter (/settings/accounts/new)
       | 'modal-dismiss'// returning from wizard/creation route
       | 'rise';        // same-depth cross-branch / sibling jump
     ```
   - `getRouteMeta(pathname: string): RouteMeta`:
     - Returns `{ depth: 0 | 1 | 2; tabIndex: number | null; isModalFlow: boolean }`.
     - Root tabs (`depth: 0`):
       - `/home` → `tabIndex: 0`
       - `/markets` → `tabIndex: 1`
       - `/activity` → `tabIndex: 2`
       - `/settings` → `tabIndex: 3`
     - Depth 1 (`depth: 1`, `tabIndex: null`):
       - `/markets/:symbol` (2 segments), `/inflection`
       - `/activity/*` (2 segments)
       - `/settings/strategy`, `/settings/accounts`, `/settings/notifications`
     - Depth 2 (`depth: 2`, `tabIndex: null`):
       - `/markets/:symbol/orderbook` (3 segments)
       - `/settings/accounts/new` (`isModalFlow: true`)
   - `resolveRouteTransition(prevPathname: string | null, nextPathname: string, navType: NavigationType): RouteTransitionKind`:
     1. If `!prevPathname || prevPathname === nextPathname` → `'fade'`.
     2. Compute `prev = getRouteMeta(prevPathname)` and `next = getRouteMeta(nextPathname)`.
     3. If `next.isModalFlow` → `'modal-up'`.
     4. If `prev.isModalFlow` → `'modal-dismiss'`.
     5. If `prev.depth === 0 && next.depth === 0 && prev.tabIndex !== null && next.tabIndex !== null`:
        - `next.tabIndex > prev.tabIndex` → `'tab-left'` (enters from right)
        - `next.tabIndex < prev.tabIndex` → `'tab-right'` (enters from left)
     6. If `next.depth > prev.depth` → `'push'`.
     7. If `next.depth < prev.depth` → `'pop'`.
     8. If `navType === 'POP'` → `'pop'`.
     9. Otherwise (same depth ≥ 1 cross-branch / sibling jump) → `'rise'`.

2. **Update `src/app/AppShell.tsx`**:
   - Import `useNavigationType` from `react-router-dom` and `resolveRouteTransition` from `./routeTransition`.
   - Track previous pathname via a ref updated synchronously during render/commit (specifically: compute `transitionKind` by comparing `prevPathnameRef.current` with `location.pathname` when `location.pathname !== prevPathnameRef.current`, store the resulting kind in a ref so re-renders on the same pathname keep the same class without re-triggering, and update `prevPathnameRef.current = location.pathname` inside `useEffect` or a dedicated state/ref pair safe under React 19 StrictMode).
   - Render:
     ```tsx
     <div
       key={location.pathname}
       className={`zr-route-stage zr-route-stage--${transitionKind}`}
       data-route-transition={transitionKind}
     >
       <Outlet />
     </div>
     ```

3. **Update `src/styles/global.css`**:
   - Define CSS custom properties on `.zr-route-stage` for responsive travel distances:
     - Mobile (`<768px`): `--zr-route-shift-push: 24px`, `--zr-route-shift-tab: 14px`, `--zr-route-shift-modal: 18px`, `--zr-route-shift-rise: 8px`.
     - Desktop (`@media (min-width: 768px)`): `--zr-route-shift-push: 12px`, `--zr-route-shift-tab: 8px`, `--zr-route-shift-modal: 12px`, `--zr-route-shift-rise: 6px`.
   - Define GPU-only `@keyframes` (`transform: translate3d(...)` / `scale(...)` + `opacity`) for each modifier:
     - `.zr-route-stage--fade`: `160ms`, `opacity: 0 → 1`
     - `.zr-route-stage--tab-left`: `160ms`, `translate3d(var(--zr-route-shift-tab), 0, 0) → 0` + `opacity: 0 → 1`
     - `.zr-route-stage--tab-right`: `160ms`, `translate3d(calc(var(--zr-route-shift-tab) * -1), 0, 0) → 0` + `opacity: 0 → 1`
     - `.zr-route-stage--push`: `180ms`, `translate3d(var(--zr-route-shift-push), 0, 0) → 0` + `opacity: 0 → 1`
     - `.zr-route-stage--pop`: `180ms`, `translate3d(calc(var(--zr-route-shift-push) * -1), 0, 0) → 0` + `opacity: 0 → 1`
     - `.zr-route-stage--modal-up`: `200ms`, `translate3d(0, var(--zr-route-shift-modal), 0) → 0` + `opacity: 0 → 1`
     - `.zr-route-stage--modal-dismiss`: `160ms`, `scale(0.985) → scale(1)` + `opacity: 0 → 1`
     - `.zr-route-stage--rise`: `160ms`, `translate3d(0, var(--zr-route-shift-rise), 0) → 0` + `opacity: 0 → 1`
   - Keep `@media (prefers-reduced-motion: reduce) { .zr-route-stage { animation: none; } }`.
   - Ensure `.zr-shell-main` does not trigger horizontal scrollbars during `translateX` (`body` already has `overflow-x: clip` at `src/styles/global.css:32`).

### Error Handling & Edge Cases

- **Unknown / trailing-slash paths**: `getRouteMeta` normalizes trailing slashes (`pathname.replace(/\/+$/, '') || '/'`) and defaults unrecognized paths to `{ depth: 1, tabIndex: null, isModalFlow: false }`.
- **Query string / hash changes on same pathname** (e.g., `/markets?tab=favorites` or `/inflection?symbol=ETHUSDT`): `key={location.pathname}` does not remount, avoiding unwanted route re-animation when switching in-page filters or symbols.
- **React 19 StrictMode double-render**: Using `useState` paired with `location.pathname` (derived state pattern: `if (state.pathname !== location.pathname) setState(...)`) or ref updated only when `pathname` changes ensures StrictMode double invocation never overwrites `prevPathname` before classification.
- **TopBar `backTo` navigation**: Because all 14 sub-pages pass `backTo="..."` (`src/components/ui/TopBar.tsx:37-39`), `navigate(backTo)` fires `PUSH` instead of `POP`; classifying `next.depth < prev.depth` before checking `navType` guarantees `<` always animates as `'pop'` (or `'modal-dismiss'` from `/settings/accounts/new`).

### Testing Plan

- **Unit tests (`src/app/__tests__/routeTransition.test.ts`)**:
  - Initial mount (`prev = null`) → `'fade'`
  - All root tab pairs (`0 → 1` `'tab-left'`, `3 → 0` `'tab-right'`, etc.)
  - Drill-down chains (`/markets` → `/markets/BTCUSDT` → `/markets/BTCUSDT/orderbook` all `'push'`)
  - Back chains via both `PUSH` (`TopBar` `backTo`) and `POP` (browser Back) → `'pop'`
  - `/inflection` as depth 1 (`/markets` → `/inflection` `'push'`, `/inflection` → `/markets` `'pop'`, `/markets/BTCUSDT` → `/inflection` `'rise'`)
  - Wizard flow (`/settings/accounts` → `/settings/accounts/new` `'modal-up'`, `/settings/accounts/new` → `/settings/accounts` `'modal-dismiss'`)
  - Same-depth cross-jumps (`/activity/analytics` → `/activity/positions` `'rise'`, with `POP` → `'pop'`)
- **Integration check (`src/routes/__tests__/appIntegration.test.tsx`)**:
  - Verify `data-route-transition` attribute updates accurately across tab switch, drill-down, and `TopBar` back button click.
- **Verification commands**:
  - `npm run typecheck && npm test && npm run build`

---

## Technical Choices

| # | Choice | Answer | Why | 상태 |
|---|---|---|---|---|
| 9 | 뒤로가기 감지 기준 (`TopBar` `backTo` 포함) | `useNavigationType() === 'POP'`에만 의존하지 않고 **라우트 계층 깊이 감소(`next.depth < prev.depth`)를 우선 판별**한 뒤 같은 깊이일 때만 `POP`을 보조 기준으로 사용합니다. | 앱 내 모든 하위 페이지(14곳)가 `TopBar`에 `backTo`를 전달해 `navigate(backTo)`(`PUSH`)로 복귀하기 때문에(`src/components/ui/TopBar.tsx:37-41`), `POP`만 보면 `<` 버튼 클릭 시 진입 방향이 반대로 나옵니다. | `[confirmed by default]` |
| 10 | `/inflection`의 계층 깊이 분류 | URL 세그먼트는 1개(`/inflection`)지만 논리적으로 `/markets` 하위 화면(`depth: 1`)으로 분류합니다. | `AppShell`의 데스크톱 네비게이션에서 `/inflection`이 `종목(/markets)` 탭을 활성화하고(`src/app/AppShell.tsx:90`) `TopBar` 복귀 경로가 `backTo="/markets"`이기 때문입니다(`src/features/inflection/InflectionPage.tsx:1282`). | `[confirmed by default]` |
| 11 | 동일 경로 내 쿼리스트링 변경 시 애니메이션 처리 | `<div key={location.pathname}>` 키를 유지해 `?symbol=...` 등 쿼리만 바뀔 때는 페이지 전환 애니메이션을 재실행하지 않습니다. | 필터·종목 파라미터 전환마다 화면 전체가 리마운트·깜빡이는 현상을 방지하기 위함입니다(`src/app/AppShell.tsx:169`). | `[confirmed by default]` |
| 12 | React 19 StrictMode 안전한 이전 경로 추적 방식 | 렌더링 중 ref를 덮어쓰지 않고 `{ pathname, transition }` 파생 상태 패턴(또는 commit 시점 ref 갱신)으로 직전 경로를 보관합니다. | React 19 StrictMode의 이중 렌더링에서 `prevPathname`이 먼저 갱신되어 전환 방향이 `'fade'`로 소실되는 버그를 원천 차단합니다. | `[confirmed by default]` |
