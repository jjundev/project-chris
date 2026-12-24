# 히스토리 기반 뒤로가기 내비게이션 설계

앱 내 15개 하위 화면의 `TopBar` 뒤로가기(`<`) 버튼이 하드코딩된 상위 경로로 점프하는 대신 실제 직전 화면으로 히스토리를 되감아 돌아가도록 수정해, 다단계(`A → B → C`)·교차 탭 이동과 브라우저 뒤로가기 모두 일관되게 동작하게 합니다.

## 요청을 이렇게 이해했습니다

| # | 요청하신 내용 | 실제 반영 결과 |
|---|---|---|
| 1 | "현재 앱의 모든 뒤로가기 버튼이 잘 작동하는지 확인해줘. A->B->C에서 뒤로가기를 누르면 B가 나와야함" / "문제를 해결하자." | 15개 하위 화면 전체의 `TopBar` `<` 버튼이 고정 경로로 `PUSH`하는 대신 실제 직전 화면(B)으로 히스토리를 되감아(`POP`) 돌아가며, 앱 내 `<` 클릭 뒤 브라우저 뒤로가기를 눌러도 방금 나온 화면으로 되돌아가지 않습니다. [confirmed] |

## 말씀하지 않으셔서 제가 정한 것 (❓는 확인이 필요합니다)

| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 | 종목 상세(`/markets/:symbol`)에서 하위 화면(`호가창`·`체결 내역`·`자본·전략 배분`)에 들어갔다 `<`로 돌아올 때 | URL 쿼리(`?tab=orderbook\|fills\|strategy`, `replace: true`)로 탭을 유지해 방금 보던 탭이 그대로 열립니다. [confirmed] | 기존처럼 항상 기본 `차트` 탭으로 초기화되어 열립니다. |
| 3 | 새 거래소 계정 연결 위저드(`/settings/accounts/new`) 2단계(확인 및 등록)에서 상단 `<` 버튼을 누를 때 | 1단계(연결 검증)로 돌아가고, 1단계에서 `<`를 누르면 위저드 진입 직전 화면으로 복귀합니다. [confirmed] | 2단계에서도 상단 `<`를 누르면 위저드를 즉시 빠져나가 진입 직전 화면으로 복귀합니다. |
| 4 | `/settings/accounts` 외의 화면(예: 홈 스코프 시트, 전략 설정 빈 상태)에서 계정 연결 위저드에 들어가 등록을 완료했을 때 | `/settings/accounts`에서 들어왔으면 중복 없이 바로 되돌아가고(`navigate(-1)`), 다른 화면에서 들어왔으면 계정 목록(`/settings/accounts`)으로 이동하되 이후 `<`를 누르면 원래 진입했던 화면으로 돌아갑니다. [confirmed] | 어디서 들어왔든 등록 완료 즉시 원래 진입했던 화면으로 바로 복귀합니다 / 계정 목록으로 이동하고 거기서 `<`는 항상 `/settings`로 이동합니다. |
| 5 | 북마크·외부 링크·새 탭으로 하위 화면에 직접 진입해 앱 내 이전 기록이 없을 때 `<` 버튼을 누를 때 | 각 화면에 지정된 기본 상위 경로(`backTo`, 예: `/markets`, `/activity`, `/settings`)로 `replace` 이동합니다. [confirmed] | 항상 홈(`/home`)으로 이동합니다 / `<` 버튼을 숨깁니다. |
| 6 | 다단계 경로(`A → B → C`)에서 페이지를 새로고침(`F5`)한 뒤 `<` 버튼을 누를 때 | 탭 단위 `sessionStorage`에 `location.key` 기반 히스토리 스택을 보관해 새로고침 후에도 직전 화면(B)으로 복귀합니다. [confirmed] | React 메모리에만 보관해 새로고침 후에는 기본 상위 경로(`backTo`)로 복귀합니다. |
| 7 | 로그인 화면 전환(`/` ↔ `/admin`) 후 인증했거나 같은 경로가 연속으로 쌓인 상태에서 `<` 버튼을 누를 때 | 로그인 역할 전환을 `replace: true`로 정리하고, 뒤로가기 시 같은 경로 중복 항목과 인증 게이트(`/`, `/admin`)를 자동으로 건너뛰어 유효한 직전 화면으로 이동합니다(`navigate(-delta)`). [confirmed] | 단순히 `navigate(-1)` 한 칸만 이동합니다(중복 경로가 있으면 두 번 눌러야 함). |

- `#2`: `?tab=` 쿼리를 쓰면 뒤로가기·새로고침 후에도 보던 탭이 유지되지만 종목 상세 URL에 `?tab=orderbook` 등이 붙습니다.
- `#3`: 2단계에서 상단 `<`를 1단계 복귀로 연결하면 하단 `"이전 단계로 돌아가기"` 버튼과 동작이 일치하며, 2단계 진입 전 입력한 값은 유지됩니다.
- `#4`: 홈 스코프 시트 등에서 새 계정을 연결한 뒤 계정 목록에서 등록 결과를 한 번 확인하고 `<`로 원래 보던 화면으로 자연스럽게 돌아갈 수 있습니다.

### Lateral

| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 1, 6, 7 | 가정 반전(`inversion`) | ① `location.key` 인덱스 기반 `sessionStorage` 스택 + `navigate(-delta)`로 중복 건너뛰기, ② 호출부 스택 위생 정리(`AccountNewWizardPage`·`LoginGate`의 `replace`/`-1` 정리) + 얇은 깊이 가드, ③ 다중 진입 하위 화면(`Orderbook`·`Fills`·`Strategy`·`AccountNewWizard`)을 `backgroundLocation` 오버레이 라우트로 전환 | **① + ② 병행 채택, ③ 기각** — ①을 채택해 `BrowserRouter`·`MemoryRouter` 테스트·`F5` 새로고침 모두 동일하게 동작하고 중복 경로를 안전하게 건너뛰며, ②를 함께 적용해 `AccountNewWizardPage`·`LoginGate`가 애초에 불필요한 중복/인증 히스토리를 만들지 않도록 근본 차단했습니다. ③은 라우터 구조와 `routeTransition.ts`를 전면 개편해야 하며 딥링크 폴백 이중 관리 비용이 크고, 종목 상세 탭 유지는 `#2`의 `?tab=` 쿼리로 훨씬 단순하게 해결되므로 기각했습니다. |

**따르는 기존 규칙:** `TopBar`는 `variant="sub"`일 때만 `<` 버튼 노출 (`src/components/ui/TopBar.tsx:48-57`), 필터 쿼리 변경 시 히스토리 오염 방지를 위해 `replace: true` 사용 (`src/features/activity/PositionsHistoryPage.tsx:91`, `src/features/activity/FillsPage.tsx:192`), 4개 루트 탭(`/home`, `/markets`, `/activity`, `/settings`)에는 `TopBar` 뒤로가기 버튼 미노출 (`src/app/AppShell.tsx:27-34,89`), `appIntegration.test.tsx`가 `<App />` 없이 `<MemoryRouter>...<AppRouter /></MemoryRouter>`로 마운트 (`src/routes/__tests__/appIntegration.test.tsx:13-27`).

**포함하지 않은 항목:**
- 홈 카드의 `"상세 >"` 버튼(`/home → /activity`, `src/features/home/HomePage.tsx:589`) 및 `ScopeSheet` 계좌 전환(`/home` 이동, `src/core/scope/ScopeSheet.tsx:102`) — 목적지가 루트 탭이라 `TopBar` 뒤로가기 대상이 아니며 4탭 IA 구조 변경에 해당해 제외합니다.
- `AccountNewWizardPage`가 `ScopeSheet`에서 전달한 `?mode=` 쿼리를 초기 모드에 반영하는 기능 — 뒤로가기 동작과 무관한 별도 기능 개선으로 제외합니다.

5개의 기술 선택 사항은 이 문서 하단의 **Technical Choices** 섹션에 정리되어 있습니다.

---

## Implementation Spec

### Overview

Replace `TopBar`'s hardcoded `navigate(backTo)` (`PUSH`) behavior with a React Router `location.key`-indexed navigation history stack persisted in `sessionStorage`, paired with producer-side history hygiene in `LoginGate` and `AccountNewWizardPage`, optional `?tab=` persistence in `SymbolDetailPage` (`#2`), and step-aware back in `AccountNewWizardPage` (`#3`).

### Files to Create / Update

1. **Create `src/app/navigationHistory.ts`** (pure helper module, zero React dependency):
   - Types:
     ```ts
     export interface HistoryStackEntry {
       key: string;
       pathname: string;
       search: string;
     }

     export interface HistoryStackState {
       entries: HistoryStackEntry[];
       cursor: number;
     }
     ```
   - `AUTH_GATE_PATHS = new Set(['/', '/admin'])`.
   - `updateHistoryStack(prev: HistoryStackState | null, next: HistoryStackEntry, navType: 'POP' | 'PUSH' | 'REPLACE'): HistoryStackState`:
     - If `!prev || prev.entries.length === 0`: return `{ entries: [next], cursor: 0 }`.
     - If `navType === 'PUSH'`: slice `prev.entries.slice(0, prev.cursor + 1)`, append `next`, return `{ entries, cursor: entries.length - 1 }`.
     - If `navType === 'REPLACE'`: replace `prev.entries[prev.cursor]` with `next`, keep `cursor` (truncating nothing beyond cursor).
     - If `navType === 'POP'`:
       - Find index matching `entry.key === next.key`.
       - If found: update that entry's `pathname`/`search` to `next` and set `cursor = foundIdx`.
       - If not found (e.g., cloned tab or hop from external origin): re-anchor cleanly as `{ entries: [next], cursor: 0 }`.
     - Cap stored entries to last `50` items (adjusting `cursor` accordingly) to keep `sessionStorage` bounded.
   - `resolveBackDelta(state: HistoryStackState, currentPathname: string): number | null`:
     - Walk backwards from `i = state.cursor - 1` down to `0`:
       - Skip entries where `AUTH_GATE_PATHS.has(normalizePathname(entry.pathname))`.
       - Skip consecutive duplicates where `normalizePathname(entry.pathname) === normalizePathname(currentPathname)`.
       - Return `i - state.cursor` (negative integer, e.g. `-1` or `-2`) on the first valid entry.
     - If none found, return `null` (caller falls back to `backTo` with `{ replace: true }`).
   - `peekPreviousPathname(state: HistoryStackState): string | null`:
     - Returns the pathname of `state.entries[state.cursor - 1]` (used by `AccountNewWizardPage` when checking whether it was entered from `/settings/accounts`).

2. **Create `src/app/NavigationHistoryContext.tsx`**:
   - Reads initial `HistoryStackState` lazily from `sessionStorage` under key `STORAGE_KEYS.navHistory` (guarded with `try/catch` for private browsing / quota errors; falls back to in-memory only).
   - Tracks `location` (`useLocation()`) and `navigationType` (`useNavigationType()`).
   - Updates stack synchronously in a ref/state safe under React 19 StrictMode (deduplicated by `lastAppliedKey` + `lastAppliedHref` + `lastAppliedNavType`, or `useLayoutEffect`), persists serialized state to `sessionStorage` in an effect.
   - Exposes context value:
     ```ts
     export interface NavigationHistoryContextValue {
       canGoBack: boolean;
       getBackDelta: () => number | null;
       previousPathname: string | null;
       goBack: (fallbackTo?: string) => void;
     }
     ```
   - `goBack(fallbackTo?: string)`:
     - Computes `delta = getBackDelta()`.
     - If `delta !== null`: calls `navigate(delta)`.
     - Else if `fallbackTo`: calls `navigate(fallbackTo, { replace: true })`.
     - Else: calls `navigate('/home', { replace: true })`.
   - `useOptionalNavigationHistory()`: returns `NavigationHistoryContextValue | null` so standalone `<TopBar />` renders outside `<AppRouter />` (e.g. unit tests) still work without throwing.

3. **Update `src/core/storage/storageKeys.ts`**:
   - Add session-scoped key `navHistory: 'zr:nav-history:v1'` (or dedicated `SESSION_STORAGE_KEYS.navHistory`).

4. **Update `src/routes/AppRouter.tsx`**:
   - Wrap `<Routes>` inside `<NavigationHistoryProvider>` so both production (`App.tsx`) and integration tests (`appIntegration.test.tsx`, which renders `<MemoryRouter>...<AppRouter /></MemoryRouter>`) automatically share history tracking.

5. **Update `src/components/ui/TopBar.tsx`**:
   - Keep `TopBarProps` backward-compatible (`onBack?: () => void`, `backTo?: string`).
   - Update `handleBack`:
     ```ts
     const handleBack = () => {
       if (onBack) {
         onBack();
         return;
       }
       if (navHistory) {
         navHistory.goBack(backTo);
         return;
       }
       if (backTo) {
         navigate(backTo, { replace: true });
         return;
       }
       navigate(-1);
     };
     ```

6. **Update `src/core/auth/LoginGate.tsx`**:
   - Line 131: change `navigate(isAdminGate ? '/' : '/admin')` to `navigate(isAdminGate ? '/' : '/admin', { replace: true })` so switching between guest/admin login never leaves an extra auth page beneath `/home`.

7. **Update `src/features/settings/AccountNewWizardPage.tsx`** (subject to `#3` and `#4`):
   - If `#3` is confirmed: pass `onBack={step === 2 ? () => { setRegisterError(null); setStep(1); } : undefined}` to `<TopBar title="새 거래소 계정 연결" backTo="/settings/accounts" ... />`.
   - If `#4` is confirmed: on successful registration (line 130), check `navHistory?.previousPathname === '/settings/accounts'`; if true, call `navigate(-1)` (no duplicate `/settings/accounts`), else call `navigate('/settings/accounts', { replace: true })` (replaces the wizard entry in-place so pressing `<` on `/settings/accounts` returns to the original caller).

8. **Update `src/features/trading-chart/SymbolDetailPage.tsx`** (subject to `#2`):
   - If `#2` is confirmed: initialize `activeTab` from `searchParams.get('tab')` (validated against `'chart' | 'strategy' | 'orderbook' | 'fills'`, defaulting to `'chart'`), and when switching tabs update `searchParams` with `{ replace: true }` (removing `tab` param when `'chart'` to keep default URL clean).

9. **Update `src/app/routeTransition.ts`**:
   - After `isModalFlow` and root-tab checks, check `if (navType === 'POP') return 'pop';` before `next.depth > prev.depth` so any `POP` navigation (including cross-depth back) always animates as `'pop'`.

### Error Handling & Edge Cases

- **`sessionStorage` unavailable or corrupted JSON**: wrap `getItem`/`setItem` in `try/catch`; ignore malformed JSON and start fresh from `[current]`.
- **Direct deep-link entry (`cursor === 0`)**: `resolveBackDelta` returns `null`, so `TopBar` navigates to `backTo` with `{ replace: true }`.
- **Reload (`F5`) on a deep page**: `BrowserRouter` preserves `location.key`; `NavigationHistoryProvider` matches `location.key` in `sessionStorage` and preserves the exact cursor so `<` still goes back to `B`.
- **Cloned browser tab or external back/forward**: `POP` with unknown `location.key` re-anchors to `[current]` (`cursor = 0`), preventing stale jumps to wrong indices.
- **React 19 StrictMode**: deduplicate identical `(key, pathname, search, navType)` transitions so double-invocation in dev never pushes duplicate stack frames.
- **Filter query changes (`PositionsHistoryPage`, `FillsPage`, `SymbolDetailPage` `?tab=`)**: all use `{ replace: true }`, updating the current stack slot in-place without adding back steps.

### Testing Plan

- **Unit tests (`src/app/__tests__/navigationHistory.test.ts`)**:
  - `PUSH` / `REPLACE` / `POP` state machine, including forward-branch truncation on `PUSH` after `POP`.
  - `resolveBackDelta`: normal `-1`, skipping consecutive same-pathname duplicates (`-2`), skipping auth gates (`/` and `/admin`), returning `null` at `cursor === 0`.
  - Unknown `location.key` on `POP` re-anchoring safely.
  - Stack size cap (`50`) preserving cursor accuracy.
- **Unit tests (`src/app/__tests__/routeTransition.test.ts`)**:
  - Verify `POP` returns `'pop'` even when returning from a shallower depth to a deeper depth, while keeping root-tab and modal-dismiss rules intact.
- **Integration tests (`src/routes/__tests__/appIntegration.test.tsx`)**:
  - `A → B → C` flows:
    1. `/activity` → `/activity/analytics` → `/activity/positions?symbol=BTCUSDT` → `<` returns to `/activity/analytics` → `<` returns to `/activity`.
    2. `/markets` → `/markets/BTCUSDT` → `/inflection?symbol=BTCUSDT` → `<` returns to `/markets/BTCUSDT` → `<` returns to `/markets`.
    3. `/home` → `/markets/BTCUSDT` → `<` returns to `/home`.
    4. `/markets` → `/markets/BTCUSDT` (`체결` 탭) → `/activity/fills?symbol=BTCUSDT` → `<` returns to `/markets/BTCUSDT` (with `체결` tab preserved if `#2` confirmed).
    5. `/markets` → `/markets/BTCUSDT` (`전략` 탭) → `/settings/strategy?symbol=BTCUSDT` → `<` returns to `/markets/BTCUSDT`.
    6. `/home` → `ScopeSheet` → `/settings/accounts/new` → `<` returns to `/home`.
    7. Direct deep-link to `/activity/positions` (no prior history) → `<` falls back to `/activity`.
    8. History-loop regression: `/markets` → `/markets/BTCUSDT` → `/markets/BTCUSDT/orderbook` → `<` (`POP` to `/markets/BTCUSDT`) → browser Back (`POP` to `/markets`, NOT back to `/orderbook`).
- **Verification commands**:
  - `npm run typecheck && npm test && npm run build`

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 8 | `NavigationHistoryProvider` 마운트 위치 | `src/routes/AppRouter.tsx` 내부에서 `<Routes>`를 감쌈 [confirmed] | `src/routes/__tests__/appIntegration.test.tsx:13-27`이 `<App />` 없이 `<MemoryRouter>...<AppRouter /></MemoryRouter>`로 마운트하므로, `AppRouter` 내부에 배치해야 실제 앱과 통합 테스트가 동일한 히스토리 추적을 공유함. |
| 9 | `TopBar`의 `backTo` prop 인터페이스 유지 | 기존 `backTo?: string` prop을 유지하되 "이전 히스토리가 없을 때의 fallback 경로"로 의미 재정의 (`src/components/ui/TopBar.tsx:9`) [confirmed] | 15개 하위 페이지의 기존 `backTo` 선언을 그대로 딥링크 fallback으로 재활용하고, 프로바이더 바깥의 단독 단위 테스트(`src/components/ui/__tests__/uiComponents.test.tsx:241`) 호환성을 유지함. |
| 10 | `sessionStorage` 키 관리 및 어긋남 복구 | `src/core/storage/storageKeys.ts`에 전용 세션 키를 추가하고, `POP` 시 `location.key`가 스택에 없으면 `[current]`로 재초기화 [confirmed] | 탭 복제·외부 사이트 왕복 시에도 잘못된 인덱스로 점프하지 않고 안전하게 fallback(`backTo`)으로 복구됨. |
| 11 | `routeTransition`의 `POP` 판정 우선순위 | `isModalFlow` 및 루트 탭 전환 판정 직후, `next.depth > prev.depth`보다 먼저 `if (navType === 'POP') return 'pop'` 적용 (`src/app/routeTransition.ts:86-103`) [confirmed] | 뒤로가기(`POP`)로 더 깊은 경로로 되돌아갈 때도 진입(`push`)이 아닌 복귀(`pop`) 방향 애니메이션이 재생됨. |
| 12 | `StrategySettingsPage`의 `?symbol=` 진입 시 히스토리 처리 | 현행 `useSearchParams()` 읽기 전용 유지 (`src/features/settings/StrategySettingsPage.tsx:95`) [confirmed] | 시트 열기/닫기 시 URL을 변경하지 않아 추가 히스토리 항목이 생기지 않으므로 `<` 한 번으로 직전 화면으로 정상 복귀함. |
