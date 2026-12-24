종목 상세 화면(`/markets/:symbol`)의 4개 인라인 탭(`차트` · `전략` · `호가` · `체결`) 각각에 맞춘 컨텍스트 헬퍼 모드 가이드를 추가하고, 상단 `?` 버튼과 설정 화면이 현재 탭에 정확히 대응하도록 확장합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 구현 결과 |
|---|---|---|
| 1 `[confirmed]` | "차트가 있는 화면의 경우, 탭을 통해 4개의 프래그먼트를 전환할 수 있는데, 이에 맞는 헬퍼가 각각 구현되어있나?" (+ `/grill-yourself --lateral`) | `/markets/:symbol`의 `차트`(기본)·`전략`(`?tab=strategy`)·`호가`(`?tab=orderbook`)·`체결`(`?tab=fills`) 4개 탭 모두 각 탭의 실제 화면 요소와 지표에 맞는 스포트라이트·손가락·말풍선 가이드를 제공합니다. |

## 정해지지 않아 제가 선택한 사항   (❓ 답변이 필요합니다)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 `[confirmed]` | 사용자가 `전략` · `호가` · `체결` 탭을 처음 열었을 때 | `차트` 탭과 동일하게 **4개 탭 모두 첫 방문 시 450ms 뒤 자동 실행** (`심화 화면 첫 방문 가이드` 토글 ON일 때, 탭당 1회) | `차트` 탭만 자동 실행하고 나머지 3개 탭은 미확인 시 상단 `?` 버튼에 알림 점 표시(직접 눌러 열기) / 종목 방문당 자동 팝업 최대 1회로 제한 |
| 3 `[confirmed]` | 인라인 `호가` 탭(`?tab=orderbook`)과 전체 화면 호가창(`/markets/:symbol/orderbook`)이 같은 호가 컴포넌트를 공유할 때 | **하나의 `호가창`(`orderbook`) 챕터로 공유** — 한쪽에서 완료·건너뛰기하면 다른 쪽에서는 중복 자동 팝업이 뜨지 않으며, 문구는 10호가 인라인과 20호가 전체 화면을 함께 안내 | 인라인 `호가` 탭을 별도 챕터(`symbol-orderbook`)로 분리해 두 곳 각각 최초 1회 안내 |
| 4 `[confirmed]` | `/settings`의 "화면별 심화 가이드 다시 보기" 칩 목록 구성 | `종목 · 차트` 그룹에 **`종목 차트` · `종목 전략` · `호가창` · `종목 체결` · `변곡점 비교`** 5개 칩을 모두 표시 (총 17개 심화 챕터, 완료 카운트 반영) | 설정 화면에는 대표 칩(`종목 차트` · `호가창` · `변곡점 비교`)만 유지하고, `전략` · `체결` 탭은 해당 탭의 상단 `?` 버튼에서만 다시 보기 |
| 5 `[confirmed]` | `차트` 탭(`symbol-detail`) 가이드의 설명 범위 | 기존 2스텝에 하단 타임프레임(`1m~1d`)·리셋·캔들↔라인 전환 바를 추가한 **3스텝**으로 보강 | 기존 2스텝(차트 기준선·음영 + 4개 탭 소개) 그대로 유지 |
| 6 `[confirmed]` | `전략` 탭(`symbol-strategy`) 가이드 구성 (존리커버리 vs 추세추종, Admin vs Guest) | **2스텝** 구성: ① 현재 롱/숏 보유 포지션 레그 → ② 적용 전략 파라미터·마틴게일 1~3차 미리보기 (Admin은 조건부 인라인 수정/전략 설정 이동, Guest는 읽기 전용 안내) | 마틴게일 미리보기를 별도 3스텝으로 분리(추세추종 종목에서는 폴백 카드로 표시) |
| 7 `[confirmed]` | `체결` 탭(`symbol-fills`) 가이드와 `/activity/fills`(`체결 내역`)의 관계 | **`symbol-fills` 2스텝**으로 독립 구성: ① 종목 최근 15건 진입·청산·순손익 → ② "전체 체결 내역 보기" 종목 필터 드릴다운 (기존 `fills`와 완료 상태 분리) | 기존 `fills` 챕터와 완료 상태를 공유 |
| 8 `[confirmed]` | 비-차트 탭에서 상단 `?` 버튼을 누르거나, 가이드 도중 탭/경로가 바뀔 때 | `?` 버튼이 **현재 활성 탭(`?tab=...`)의 가이드**를 실행(숨겨진 차트 영역을 가리키는 버그 수정). 심화 가이드 도중 URL 경로·탭이 해당 챕터와 달라지면 오버레이를 자동 종료 | `?` 버튼이 항상 `차트`부터 4개 탭 전체를 순서대로 안내 |

- **#2 ❓ 참고:** 4개 탭을 처음 한 번에 빠르게 눌러 훑는 패턴이라면 4번(호가 이미 완료 시 3번) 연속으로 가이드가 뜰 수 있어, 팝업 피로도를 완전히 없애고 싶다면 `?` 알림 점 방식이 더 조용합니다.

**따르는 기존 규칙:**
- 4개 탭은 URL 쿼리 `?tab=`(`chart` 기본 / `strategy` / `orderbook` / `fills`)으로 전환되며 차트 패널은 `hidden` 속성으로 마운트 상태를 유지합니다 ([SymbolDetailPage.tsx:161-180](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/src/features/trading-chart/SymbolDetailPage.tsx#L161-L180), [SymbolDetailPage.tsx:1649-1653](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/src/features/trading-chart/SymbolDetailPage.tsx#L1649-L1653)).
- 인라인 `호가` 탭과 `/markets/:symbol/orderbook`은 같은 `OrderbookView` 컴포넌트와 `orderbook-root`/`orderbook-levels`/`orderbook-spread` 앵커를 공유합니다 ([OrderbookView.tsx:38-156](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/src/features/trading-chart/OrderbookView.tsx#L38-L156)).
- `localStorage` 저장 스키마(`zr_helper_tutorial_v1`, `version: 1`)와 기존 반투명 스크림·스포트라이트·손가락·말풍선 UI, Guest/Admin 역할 분기를 그대로 따릅니다 ([tourStorage.ts:4-10](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/src/features/helper-tour/tourStorage.ts#L4-L10)).

**포함하지 않는 사항:**
- `HealthPage`(원장 대조/복구 감사)와 `AccountsPage`(모의/실전)의 2탭 전환 — 이미 각 화면 챕터의 스텝 안에서 탭 전환을 직접 안내하고 있으며, 이번 범위는 종목 상세 4개 탭에 집중합니다.

### Lateral
| # | Technique | Candidates | Adopted / partly / rejected, and why |
|---|---|---|---|
| 2–4 | `inversion` (Assumption Inversion) | 1) Component-bound chapters (인라인 `호가`를 기존 `orderbook` 챕터와 공유) · 2) `차트`만 자동 실행 + 나머지 탭은 `?` 알림 점(pull-only) · 3) 2~3초 체류 + 종목 방문당 1회 예산 제한 자동 실행 | **1) 채택 (#3):** `OrderbookView`와 3개 `data-tour-id`가 이미 동일하므로 중복 팝업·중복 설정 칩을 없애는 쪽이 깔끔함. **2) 미채택·대안 제시 (#2 ❓):** 팝업 피로도를 없애지만 첫 방문 발견성이 낮아 소유자 판단 필요. **3) 기각·대안 제시 (#2 ❓):** 2~3초 지연 팝업은 사용자가 인라인 전략 필드를 입력하는 도중에 끼어들 위험이 큼. |

6개의 기술 선택은 디자인 파일에만 기록되어 있습니다: [2026-12-24-symbol-detail-tab-helpers-design.md](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/docs/superpowers/specs/2026-12-24-symbol-detail-tab-helpers-design.md)

---

## Implementation Spec

### 1. Chapter Model & Storage (`src/features/helper-tour/`)
- **`types.ts`**
  - Add `'symbol-strategy'` and `'symbol-fills'` to `DeepScreenChapterId` union (total 17 deep-screen chapters: 15 existing + 2 new; inline `orderbook` tab shares existing `'orderbook'`).
- **`tourStorage.ts`**
  - Keep `version: 1` and `STORAGE_KEYS.HELPER_TUTORIAL`.
  - Append `'symbol-strategy'` and `'symbol-fills'` to `VALID_CHAPTERS`.
  - `resetDeepScreenGuidesInState` automatically clears all non-`'core'` entries without extra logic.
- **`tourScripts.ts`**
  - Update `TUTORIAL_CHAPTERS`:
    - `'symbol-detail'`: keep `shortLabel: '종목 차트'`, refine `description` to mention chart reference lines, bottom controls, and 4-tab switching.
    - `'symbol-strategy'` (`group: 'markets'`, `audience: 'all'`):
      - `title: '종목 보유 포지션 · 전략'`
      - `shortLabel: '종목 전략'`
      - `description: '종목별 롱·숏 보유 포지션, 적용 전략 파라미터와 1~3차 마틴게일 미리보기를 안내해요.'`
      - `entryRoute: '/markets/BTCUSDT?tab=strategy'`
    - `'orderbook'` (`group: 'markets'`, `audience: 'all'`):
      - `title: '호가창'`
      - `shortLabel: '호가창'`
      - `description: '매도·매수 누적 잔량 막대(인라인 10호가 · 전체 화면 20호가)와 중앙 마크가·스프레드 읽는 법을 안내해요.'`
      - `entryRoute: '/markets/BTCUSDT/orderbook'` (unchanged full-screen replay entry).
    - `'symbol-fills'` (`group: 'markets'`, `audience: 'all'`):
      - `title: '종목 최근 체결'`
      - `shortLabel: '종목 체결'`
      - `description: '이 종목의 최근 15건 진입·청산 내역과 전체 체결 원장 이동 방법을 안내해요.'`
      - `entryRoute: '/markets/BTCUSDT?tab=fills'`
  - Update `DEEP_SCREEN_CHAPTER_GROUPS`:
    - `markets` (`'종목 · 차트'`): `['symbol-detail', 'symbol-strategy', 'orderbook', 'symbol-fills', 'inflection']`
  - Script builders:
    - `buildSymbolDetailSteps()` (3 steps):
      1. `sd-chart-area` → `targetId: 'symbol-chart-area'` (strategy reference lines, zone band, candle scrub, "자세한 차트" toggle; existing metric hints)
      2. `sd-chart-controls` → `targetId: 'symbol-chart-controls'`, `fallbackTargetId: 'symbol-chart-area'` (reset button, `1m~1d` timeframe buttons, candle↔line toggle)
      3. `sd-tabs` → `targetId: 'symbol-detail-tabs'` (switching between 차트·전략·호가·체결 tabs; `primaryCtaLabel: '가이드 완료'`)
    - `buildSymbolStrategySteps(isAdmin: boolean)` (2 steps):
      1. `ss-positions` → `targetId: 'symbol-strategy-positions'`, `fallbackTargetId: 'symbol-strategy-panel'` (current Long/Short position legs, entry price, qty, live unrealized PnL; `missingTargetDescription` when account disconnected)
      2. `ss-config` → `targetId: 'symbol-strategy-config'`, `fallbackTargetId: 'symbol-strategy-panel'` (applied strategy badge Zone vs Trend, key params, 1~3 step Martingale preview; Admin copy mentions inline editing when `!split_strategies` or jumping to `/settings/strategy`; Guest copy explains read-only inspection; metric hints: `존 갭`, `마틴게일 배수`, `1~3차 미리보기`; `primaryCtaLabel: '가이드 완료'`)
    - `buildOrderbookSteps()` (2 steps — refined neutral copy for both inline 10-level and full-screen 20-level):
      1. `ob-levels` → `targetId: 'orderbook-levels'`, `fallbackTargetId: 'orderbook-root'` (ask/bid depth bars, inline 10 levels vs full-screen 20 levels via "전체 화면" button, `실시간`/`지연됨` status badge)
      2. `ob-spread` → `targetId: 'orderbook-spread'`, `fallbackTargetId: 'orderbook-root'` (current mark price & spread; `primaryCtaLabel: '가이드 완료'`)
    - `buildSymbolFillsSteps()` (2 steps):
      1. `sf-list` → `targetId: 'symbol-fills-list'`, `fallbackTargetId: 'symbol-fills-panel'` (latest 15 fills for this symbol, Long/Short badge, entry/close action, KST time, realized net PnL on close; `missingTargetDescription` for empty/unconnected states)
      2. `sf-all-btn` → `targetId: 'symbol-fills-all-btn'`, `fallbackTargetId: 'symbol-fills-panel'` ("전체 체결 내역 보기" jumps directly to `/activity/fills?symbol=...` with symbol pre-filtered; `primaryCtaLabel: '가이드 완료'`)
  - Update `resolveSpecialistChapterForPath(pathname: string, search = ''): DeepScreenChapterId | null`:
    - Keep `search` optional (defaults to `''`) so existing 1-arg callers stay backward compatible.
    - For `/markets/:symbol` (after checking `/markets/:symbol/orderbook` first):
      - Parse `new URLSearchParams(search).get('tab')`:
        - `'strategy'` → `'symbol-strategy'`
        - `'orderbook'` → `'orderbook'`
        - `'fills'` → `'symbol-fills'`
        - anything else (`null`, `'chart'`, invalid) → `'symbol-detail'`

### 2. Navigation, Context & TopBar Integration
- **`src/features/helper-tour/HelperTourContext.tsx`**
  - `resolveChapterEntryPath`:
    - `'symbol-detail'` → `/markets/${sym}`
    - `'symbol-strategy'` → `/markets/${sym}?tab=strategy`
    - `'symbol-fills'` → `/markets/${sym}?tab=fills`
    - `'orderbook'` → `/markets/${sym}/orderbook`
  - `startChapter`: compare current location `${location.pathname}${location.search}` against `entryPath` before calling `navigate(entryPath)`.
  - First-visit auto-launch `useEffect`: call `resolveSpecialistChapterForPath(location.pathname, location.search)`.
  - Route/tab mismatch guard `useEffect`: when `isActive && activeChapter && activeChapter !== 'core'`, compute `matched = resolveSpecialistChapterForPath(location.pathname, location.search)`. If `matched !== activeChapter` (and we are not in the immediate tick of a `navigateToEntry` transition — track a pending target path ref or check only after location changes from the location where the chapter was active), call `closeOverlayOnly()` so a deep-screen overlay never lingers onto another tab/route.
- **`src/components/ui/TopBar.tsx`**
  - Change `resolveSpecialistChapterForPath(location.pathname)` to `resolveSpecialistChapterForPath(location.pathname, location.search)`.

### 3. Semantic `data-tour-id` Anchors in Trading Chart Panels
- **`src/features/trading-chart/SymbolDetailPage.tsx`**
  - Add `data-tour-id="symbol-chart-controls"` on `.zr-chart-bottom-bar`.
- **`src/features/trading-chart/SymbolStrategyPanel.tsx`**
  - Add `data-tour-id="symbol-strategy-panel"` on the root wrapper (`.zr-tab-panel`) and also wrap or tag the unconnected `EmptyState` container so fallback always anchors cleanly.
  - Add `data-tour-id="symbol-strategy-positions"` on the "현재 보유 포지션" section container.
  - Add `data-tour-id="symbol-strategy-config"` on the "적용 전략" section container (which contains both strategy params and the 1~3 step Martingale preview).
- **`src/features/trading-chart/SymbolFillsPanel.tsx`**
  - Add `data-tour-id="symbol-fills-panel"` on the root wrapper (and unconnected `EmptyState` wrapper).
  - Add `data-tour-id="symbol-fills-list"` on the fills list (`ul.zr-fills-list`) or empty-state card wrapper inside the panel.
  - Add `data-tour-id="symbol-fills-all-btn"` on a wrapper around (or directly on) the "전체 체결 내역 보기" `Button` (wrapping in `<div data-tour-id="symbol-fills-all-btn">` avoids adding custom props to `Button`).
- **`src/features/trading-chart/OrderbookView.tsx`**
  - No new anchors required; verify `orderbook-root`, `orderbook-levels`, `orderbook-spread` remain present in both `compact={true}` and `compact={false}` renders.

### 4. Tests & Verification
- **`src/features/helper-tour/__tests__/tourLayout.test.ts`**
  - Test `resolveSpecialistChapterForPath` with all `?tab=` values on `/markets/BTCUSDT`:
    - `''` / `'?tab=chart'` / `'?tab=unknown'` → `'symbol-detail'`
    - `'?tab=strategy'` → `'symbol-strategy'`
    - `'?tab=orderbook'` → `'orderbook'`
    - `'?tab=fills'` → `'symbol-fills'`
    - `'/markets/BTCUSDT/orderbook'` → `'orderbook'`
  - Test `getStepsForChapter` for `'symbol-detail'` (3 steps), `'symbol-strategy'` (2 steps, Admin vs Guest copy diff), `'symbol-fills'` (2 steps), and `'orderbook'` (2 steps).
  - Test `resetDeepScreenGuidesInState` clears `'symbol-strategy'` and `'symbol-fills'` while preserving `'core'`.
- **`src/features/helper-tour/__tests__/helperTour.test.tsx`**
  - Integration test: visiting `/markets/BTCUSDT?tab=strategy` auto-launches `'symbol-strategy'` (after core completion) and TopBar `?` replays `'symbol-strategy'` without targeting hidden chart elements.
  - Integration test: completing `'orderbook'` on `/markets/BTCUSDT?tab=orderbook` suppresses auto-launch on `/markets/BTCUSDT/orderbook` (and `?` still replays on demand).
  - Integration test: visiting `/markets/BTCUSDT?tab=fills` auto-launches `'symbol-fills'`.
  - Integration test: `/settings` displays all 5 chips under `종목 · 차트` and clicking `종목 전략` navigates to `/markets/<SYM>?tab=strategy`.
- Run `npm test`, `npm run typecheck`, `npm run build`, and `npm run check:tokens`.

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 9 `[confirmed]` | `resolveSpecialistChapterForPath` 시그니처 | `(pathname: string, search = '')` 선택적 두 번째 인자 추가 | 기존 1-인자 호출부·테스트와 100% 하위 호환 유지 (`tourScripts.ts:1013`). |
| 10 `[confirmed]` | `startChapter` 내 `navigateToEntry` 경로 비교 | `${location.pathname}${location.search} !== entryPath` 비교 | 기존 `location.pathname !== entryPath` (`HelperTourContext.tsx:131`)만 비교하면 `/markets/BTCUSDT`에서 `/markets/BTCUSDT?tab=strategy`로 이동이 생략되는 버그 방지. |
| 11 `[confirmed]` | 설정 칩에서 `종목 전략`/`종목 체결` 진입 경로 | `getPreferredSymbol()` 기반 `/markets/<SYM>?tab=strategy`, `/markets/<SYM>?tab=fills` | 기존 `symbol-detail`·`orderbook`의 관심 종목 우선 진입 로직과 일관 (`HelperTourContext.tsx:58-70`). |
| 12 `[confirmed]` | `localStorage` 저장 스키마 버전 | `version: 1` 유지, `VALID_CHAPTERS`에 `'symbol-strategy'`, `'symbol-fills'` 추가 | 기존 사용자 진행률 초기화 없이 안전하게 확장 (`tourStorage.ts:4-29`). |
| 13 `[confirmed]` | 앵커 부착 방식 (`SymbolFillsPanel` 버튼 등) | `Button` 컴포넌트 시그니처를 늘리지 않고 래퍼 `div[data-tour-id]` 사용 | 공용 UI 컴포넌트 API 표면 최소화 (`SymbolFillsPanel.tsx:112-120`). |
| 14 `[confirmed]` | 가이드 활성 중 탭/경로 이탈 처리 | `activeChapter !== 'core'`일 때 현재 `(pathname, search)`가 다른 챕터로 바뀌면 `closeOverlayOnly()` 호출 | 브라우저 뒤로가기 등으로 탭이 바뀌었을 때 이전 탭 스포트라이트가 남아 있는 상태 불일치 방지. |
