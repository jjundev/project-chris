관리 탭(`/settings*`)을 제외한 모든 인증 화면에서 최상단 스크롤 상태의 당겨서 새로고침(Pull-to-Refresh)으로 화면과 데이터를 갱신하는 기능을 만듭니다.

## 요청 이해 내용
| # | 요청하신 내용 | 결과 |
|---|---|---|
| 1 | "관리 탭을 제외한 화면에서" | `/settings` 및 `/settings/*` 하위 화면에서는 당겨서 새로고침이 동작하지 않고, `/home`·`/markets`·`/activity` 및 그 하위 상세 화면(`/markets/:symbol`, `/inflection`, `/activity/*` 등)에서만 동작합니다. |
| 2 | "화면을 맨 위까지 올린 상태에서 끝까지 당겼다가 놓으면 화면 및 데이터가 리프레쉬" | 페이지 최상단(`scrollY <= 0`)에서 아래로 끝까지 당겨 임계치에 도달한 뒤 손을 놓으면, 상단 인디케이터가 회전하며 현재 화면과 데이터가 새로고침됩니다. |

## 말씀하지 않으셔서 제가 정한 항목 (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 3 ❓ **[confirmed]** | 리프레쉬가 실행될 때 | 브라우저 전체 새로고침(깜빡임) 없이 **현재 화면을 소프트 리마운트**하고 계좌·시세 데이터를 즉시 재조회합니다. (현재 화면의 API·실시간 스트림이 새로 연결되며, 검색어·필터·차트 타임프레임은 기본값으로 초기화됩니다.) | 현재 필터·탭·타임프레임을 유지한 채 데이터만 재조회 / 브라우저 전체 새로고침(`F5`와 동일) |
| 4 ❓ **[confirmed: 터치 + 데스크톱 마우스 드래그]** | 데스크톱 브라우저에서 사용할 때 | **모바일 터치 제스처 + 데스크톱 좌클릭 수직 드래그**를 모두 지원합니다. (가로 드래그 시에는 취소해 텍스트 선택을 방해하지 않고, 당김 중에는 텍스트 선택과 드래그 직후 오클릭을 막습니다.) | 모바일·태블릿 터치 제스처 전용 / 데스크톱 트랙패드 상단 오버스크롤도 지원 |
| 5 **[confirmed by default]** | 아래로 당길 때의 거리와 피드백 | 최대 `96px`까지 탄성 있게 따라오며, 시각적 당김 `72px`("끝까지 당김") 도달 시 짧은 햅틱/피드백(`tap`) 1회와 함께 문구가 `"당겨서 새로고침"` → `"놓으면 새로고침"`으로 바뀝니다. 손을 놓으면 `"새로고침 중..."` 스피너가 표시됩니다. | 더 짧은 거리(`48px`)에서 바로 실행 / 문구 없이 아이콘만 표시 |
| 6 **[confirmed by default]** | 바텀시트·다이얼로그가 열려 있거나 차트 캔버스·가로 스크롤 영역 위에서 당길 때 | 당겨서 새로고침이 동작하지 않습니다. (바텀시트 닫기 스와이프, 차트 패닝, 가로 스크롤을 방해하지 않습니다.) | 차트 위에서도 상단 스크롤이면 동작 |
| 7 **[confirmed by default]** | 모바일 브라우저 기본 당겨서 새로고침과 겹칠 때 | 커스텀 당겨서 새로고침이 켜진 화면에서는 `overscroll-behavior-y: contain`을 적용해 브라우저 기본 전체 새로고침이 중복 실행되지 않게 막습니다. | 브라우저 기본 동작 허용 |
| 8 **[confirmed by default]** | 이미 새로고침 중이거나 네트워크가 느릴 때 | 진행 중 중복 당김은 무시하고, 스피너는 최소 `450ms` 표시해 깜빡임을 막되 최대 `5초`가 지나면 자동으로 인디케이터를 닫아 화면이 멈추지 않게 합니다. | 응답이 올 때까지 무제한 대기 |

- `#3`은 화면 내 입력·필터 유지 여부와 13개 개별 페이지의 구현 구조가 크게 달라져 나중에 바꾸기 번거롭습니다.
- `#4`는 맥북 등 데스크톱 환경에서도 직접 당겨서 새로고침을 쓰실지 여부에 따라 입력 이벤트 처리 방식이 달라집니다.

**따르는 기존 규칙:**
- 모든 모션은 GPU 속성(`transform`, `opacity`)만 사용하고 `prefers-reduced-motion: reduce` 설정 시 이동·회전 애니메이션을 생략합니다 (`src/styles/global.css:433-598`).
- `BottomSheet`와 `Dialog`가 열릴 때 `document.body.style.overflow = 'hidden'` 및 `role="dialog"`를 사용하므로 이를 기준으로 제스처를 비활성화합니다 (`src/components/ui/BottomSheet.tsx:104`, `src/components/ui/Dialog.tsx:96`).
- 촉각/사운드 피드백은 사용자 설정을 따르는 `triggerFeedback`을 사용합니다 (`src/core/feedback/feedback.ts:78-145`).

**포함되지 않는 항목:**
- 비인증 로그인 화면(`/`, `/admin`) — `AppShell` 외부의 로그인 게이트이므로 제외됩니다.

---

## Implementation Spec

### 1. Architecture & Data Flow
1. **Route Eligibility (`src/app/pullToRefresh.ts`)**
   - Pure helper `isPullToRefreshEnabledPath(pathname: string): boolean`
   - Returns `false` when normalized pathname is `/settings` or starts with `/settings/`.
   - Returns `true` for all other routes rendered inside `AppShell` (`/home`, `/markets`, `/markets/:symbol`, `/markets/:symbol/orderbook`, `/inflection`, `/activity`, `/activity/*`).
   - Pure rubber-band damping helper `computePullDistance(rawDeltaY: number, maxPullPx = 96): number`:
     - Returns `0` for `rawDeltaY <= 0`.
     - Computes damped pull `Math.round(maxPullPx * (1 - Math.exp(-rawDeltaY / 160)))`.
   - Constants:
     - `PTR_DEADZONE_PX = 10`
     - `PTR_THRESHOLD_PX = 72`
     - `PTR_MAX_PULL_PX = 96`
     - `PTR_MIN_REFRESH_MS = 450`
     - `PTR_MAX_REFRESH_MS = 5000`

2. **MarksContext Immediate Refresh (`src/core/realtime/MarksContext.tsx`)**
   - Expose `refreshMarks: () => Promise<void>` on `MarksContextValue`.
   - Reuse the existing `/api/accounts/${id}/market-marks?mode=${mode}` fetch logic via a stable `useCallback` so both the 4s interval poller and pull-to-refresh call the same function.

3. **Pull-to-Refresh Hook (`src/app/usePullToRefresh.ts`)**
   - Interface:
     ```ts
     export type PullToRefreshPhase = 'idle' | 'pulling' | 'ready' | 'refreshing';

     export interface UsePullToRefreshOptions {
       enabled: boolean;
       onRefresh: () => Promise<void>;
     }

     export interface UsePullToRefreshState {
       phase: PullToRefreshPhase;
       pullDistance: number;
       progress: number; // 0..1 clamped against PTR_THRESHOLD_PX
     }
     ```
   - Gesture Guard Conditions (evaluated on `touchstart`):
     - `enabled === true` and `phase !== 'refreshing'`
     - Single touch only (`e.touches.length === 1`)
     - Window at top (`window.scrollY <= 0` and `document.documentElement.scrollTop <= 0`)
     - No modal/sheet open (`document.body.style.overflow !== 'hidden'` and `!document.querySelector('[role="dialog"]')`)
     - Touch target is NOT inside interactive/ignored elements:
       - `canvas`, `input`, `textarea`, `select`, `[contenteditable="true"]`, `[data-ptr-ignore]`
     - No scrollable ancestor between `e.target` and `document.body` has `scrollTop > 0`
   - `touchmove` (registered with `{ passive: false }`):
     - Compute `dx = touch.clientX - startX`, `dy = touch.clientY - startY`.
     - If not yet locked into vertical pull:
       - If `Math.abs(dx) > Math.abs(dy)` and `Math.abs(dx) > PTR_DEADZONE_PX`: cancel gesture for this touch sequence.
       - If `dy <= PTR_DEADZONE_PX`: ignore (allow normal tap/scroll).
       - If `window.scrollY > 0`: cancel gesture.
       - Otherwise lock into vertical pull.
     - When locked:
       - Call `e.preventDefault()` to prevent native overscroll bounce while pulling.
       - Compute `pullDistance = computePullDistance(dy - PTR_DEADZONE_PX)`.
       - Transition between `'pulling'` and `'ready'` (`pullDistance >= PTR_THRESHOLD_PX`).
       - Fire `triggerFeedback('tap')` once per gesture when crossing from `'pulling'` into `'ready'`.
   - `touchend` / `touchcancel`:
     - If `phase === 'ready'`:
       - Enter `'refreshing'`, hold indicator at a compact height (`48px`), trigger `triggerFeedback('confirm')`.
       - Await `Promise.race([Promise.allSettled([onRefresh(), sleep(PTR_MIN_REFRESH_MS)]), sleep(PTR_MAX_REFRESH_MS)])`.
       - Reset to `'idle'`, `pullDistance = 0`.
     - Otherwise reset smoothly to `'idle'`, `pullDistance = 0`.

4. **AppShell Integration (`src/app/AppShell.tsx`)**
   - Compute `ptrEnabled = isPullToRefreshEnabledPath(location.pathname)`.
   - Toggle a class or `data-ptr-enabled` on `.zr-shell` (and `overscroll-behavior-y: contain` via `useEffect` on `document.documentElement` when `ptrEnabled` is true, cleaned up on unmount/disable).
   - Maintain `refreshEpoch` state (`useState(0)`).
   - `handlePullRefresh`:
     ```ts
     const handlePullRefresh = useCallback(async () => {
       setRefreshEpoch((prev) => prev + 1);
       await Promise.allSettled([refreshAccounts(), refreshMarks()]);
     }, [refreshAccounts, refreshMarks]);
     ```
   - Route stage key & transition:
     - Pass `key={`${location.pathname}:${refreshEpoch}`}` to `.zr-route-stage` so the active page remounts cleanly.
     - When `refreshEpoch` increments without `location.pathname` changing, keep `routeTransition.kind = 'fade'` so remounting does not replay a directional slide animation.
   - Render pull indicator inside `<main>` right above the route stage:
     - Height/transform driven purely by `transform: translate3d(...)` and `opacity` (GPU-only).
     - Accessible `role="status"` / `aria-live="polite"` announcing `"새로고침 중..."` when `phase === 'refreshing'`.
     - Visual indicator: circular arrow/spinner (`RefreshCw` from `lucide-react`) + short Korean label (`당겨서 새로고침` / `놓으면 새로고침` / `새로고침 중...`).
     - Respect `@media (prefers-reduced-motion: reduce)`: disable rotation and translation animations while keeping static status feedback.

### 2. Files to Touch
- **New**: `src/app/pullToRefresh.ts` — route eligibility + rubber-band math + constants
- **New**: `src/app/usePullToRefresh.ts` — touch gesture state machine hook
- **New**: `src/app/__tests__/pullToRefresh.test.ts` — unit tests for route eligibility, damping math, and hook state transitions
- **Modify**: `src/core/realtime/MarksContext.tsx` — expose `refreshMarks()`
- **Modify**: `src/app/AppShell.tsx` — integrate `usePullToRefresh`, indicator UI, `refreshEpoch` remount, `overscroll-behavior-y` toggle
- **Modify**: `src/styles/global.css` — `.zr-ptr-indicator` and `.zr-ptr-stage` styles using Tier 2 semantic tokens + `prefers-reduced-motion: reduce`
- **Modify**: `src/routes/__tests__/appIntegration.test.tsx` — integration test verifying pull-to-refresh triggers refresh on `/home` and is disabled on `/settings`

### 3. Error Handling
- `refreshAccounts()` and `refreshMarks()` are wrapped in `Promise.allSettled` so a transient network failure never leaves the indicator stuck in `'refreshing'`.
- `PTR_MAX_REFRESH_MS` (5000ms) timeout caps indicator hang time on stalled connections.
- Unmounting `AppShell` cleans up window/document touch listeners, timers, and `overscroll-behavior-y`.

### 4. Verification Plan
- Unit tests (`src/app/__tests__/pullToRefresh.test.ts`):
  - `isPullToRefreshEnabledPath` returns `false` for `/settings`, `/settings/strategy`, `/settings/accounts/new`, `/settings/notifications`, and `true` for `/home`, `/markets`, `/markets/BTCUSDT`, `/inflection`, `/activity`, `/activity/logs`.
  - `computePullDistance` is monotonic, starts at `0`, and asymptotically approaches `maxPullPx`.
  - Touch sequence at `scrollY === 0`: small drag stays `'pulling'` and cancels on release; full drag crosses `'ready'` and triggers `onRefresh` on release; drag at `scrollY > 0` stays `'idle'`; drag starting on `<canvas>` or when `[role="dialog"]` is open stays `'idle'`; horizontal swipe cancels.
- Integration tests (`src/routes/__tests__/appIntegration.test.tsx`):
  - Pulling down on `/home` remounts route content and re-fetches data.
  - Pulling down on `/settings` does not activate pull-to-refresh.
- Typecheck & Build: `npm run typecheck`, `npm test`, `npm run build`.

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 9 | 활성화 경로 판정 및 감쇠 계산 모듈 분리 | `src/app/pullToRefresh.ts` 순수 모듈로 분리 | `src/app/routeTransition.ts`와 동일한 패턴으로 DOM 없이 단위 테스트 가능 |
| 10 | `MarksContext` 시세 즉시 갱신 API | `MarksContextValue`에 `refreshMarks(): Promise<void>` 추가 (`src/core/realtime/MarksContext.tsx:10-15`) | 4초 폴링 주기를 기다리지 않고 당김 해제 직후 최신 마크 가격을 즉시 반영 |
| 11 | 리마운트 시 라우트 전환 애니메이션 | `pathname`이 같고 `refreshEpoch`만 증가할 때 `fade` 유지 (`src/app/AppShell.tsx:46-61`) | 새로고침 직후 좌우 슬라이드 애니메이션이 재실행되는 어색함 방지 |
| 12 | `touchmove` 리스너 옵션 | `{ passive: false }` 등록 후 수직 당김 확정 시에만 `preventDefault()` 호출 | 일반 스크롤 성능은 유지하면서 최상단 당김 중 브라우저 기본 바운스 차단 |
| 13 | 당김 감쇠 곡선 | `maxPull * (1 - Math.exp(-dy / 160))` (`maxPull = 96`, `threshold = 72`) | 선형 당김보다 네이티브 앱에 가까운 저항감을 제공하고 의도치 않은 미세 당김을 걸러냄 |
| 14 | 스피너 최소/최대 유지 시간 | 최소 `450ms`, 최대 `5000ms` | 모크/빠른 캐시 응답 시 1프레임 깜빡임 방지, 느린 네트워크 시 무한 대기 방지 |
