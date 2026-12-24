최초 4탭 튜토리얼은 현재 구성으로 유지하고, 사용자가 앱 안의 깊은 세부 화면에 진입할 때 해당 화면의 지표·용어·조작법을 1~3단계로 짧게 안내하는 **심화 화면 컨텍스트 헬퍼 가이드**를 확장합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 결과 |
|---|---|---|
| 1 | "일단 최초 튜토리얼은 이정도면 충분하고, 만약 사용자가 깊은 화면으로 들어간다면, 그 때 추가적인 헬퍼모드를 진행하는게 어때?" | 기존 4탭 통합 투어(`/home → /markets → /activity → /settings`)는 변경하지 않고 유지합니다. 사용자가 최초 투어를 끝내거나 건너뛴 뒤 깊은 세부 화면에 처음 들어가면, 그 화면에 맞는 짧은 스포트라이트 미니 가이드(화면당 2~3단계)가 상황에 맞춰 실행됩니다. |
| 2 | "어떤 내용을 담을지도 아이디어를 내줘" | 이미 구현된 3곳(`종목 차트`·`변곡점 비교`·`자본·전략`) 외에 나머지 **12개 세부 화면**에 대해 실제 화면 지표·헷갈리기 쉬운 용어·핵심 동작을 담은 아래 콘텐츠 구성을 적용합니다. |

### 세부 화면별 가이드 콘텐츠 제안 (신규 12개 + 기존 3개 = 총 15개)

| 영역 | 화면 (경로) | 단계 수 | 담을 핵심 내용 (지표·용어·사용법) |
|---|---|---|---|
| **종목·차트** | 전체 호가창 (`/markets/:symbol/orderbook`) | 2단계 | ① **매도·매수 20호가 & 누적 잔량 막대**: 위 빨강(매도)·아래 초록(매수) 호가, 개별 `수량` vs `누적` 막대로 지지·저항 벽 읽는 법, `실시간`/`지연됨` 상태 배지 ② **중앙 마크가 & 스프레드**: 청산 기준인 `현재 마크가`와 최우선 매도·매수 차이(`스프레드` = 시장가 슬리피지 체감) 해석 |
| **기록·성과** | 성과 애널리틱스 (`/activity/analytics`) | 2단계 | ① **4대 핵심 KPI**: `총 순손익`, `익절 승률·평균 순이익`(최근 체결 100건 기준), `수수료 부담률`(총 실현손익 대비 수수료 비중), `활성 증거금`(현재 포지션에 묶인 금액) ② **종목별 손익 기여도 막대**: 최대 절대값 기준 좌(손실)·우(수익) 정규화 막대 읽는 법과 종목 탭 시 `방향별 포지션 이력`으로 바로 이동하는 드릴다운 안내 |
| **기록·진단** | 원장 대조·시스템 건전성 (`/activity/health`) | 3단계 | ① **3대 상태 카드**: `엔진`(운용/대기), `포지션 스트림`(거래소 실시간 연결·최근 이벤트 시각), `거래 이력 검증` 배지 해석 ② **원장 대조 결과**: 봇 내부 기록 vs 거래소 실제 포지션 스냅샷 비교(`일치` vs `차이 감지` 배지와 사유 코드 확인법) ③ **복구 감사 탭**: 연결 끊김 시 발생한 `미해결 갭`, 누락 체결 자동 보정(`이력 복구 실행`), `주문 복구 감사` 확인 위치 |
| **기록·전략** | 과거 사이클 (`/activity/cycles`) | 2단계 | ① **존 리커버리 사이클 개념**: 1차 진입 → 물타기·양방향 헤지(롱/숏) → 최종 익절/종료까지가 1개 사이클임을 설명 ② **카드 세부 지표**: `n단계`(마틴게일 진행 단계), `투입 증거금`, `롱/숏 수량`, `부분 집계` 경고 배지(일부 체결 누락 가능성) 의미 |
| **기록·원장** | 체결 내역 (`/activity/fills`) | 2단계 | ① **현재 페이지 합계 스트립**: 표시 건수·실현 순손익·수수료 합계 읽는 법과 `비-USDT 제외` 안내 ② **필터 & 미확정 배지**: 우측 상단 `필터`(종목·진입/청산·정렬) 사용법과 수수료 정산 대기 시 뜨는 `미확정` 배지, 수수료 전/후 손익 차이 |
| **기록·원장** | 방향별 포지션 이력 (`/activity/positions`) | 2단계 | ① **종목 필터 칩**: 원하는 종목의 완료된 롱·숏 포지션만 모아보기 ② **포지션 결과 카드**: `진입가·청산가`(또는 `청산 사유·회복 회차`)와 수수료를 제외한 최종 순손익(`net_pnl`) 확인법 |
| **기록·원장** | 주문 원장 (`/activity/orders`) | 2단계 | ① **상태 필터(`전체/체결/대기/취소`)**: 거래소로 나간 모든 주문을 상태별로 거르기 ② **출처·봇 동작 배지**: `실시간`(웹소켓 수신) vs `조회`(REST 재조회 보정) 구분, `봇 동작`(진입/익절/회복 등)과 거래소 주문번호 확인법 |
| **기록·원장** | 수수료·펀딩비 (`/activity/income`) | 2단계 | ① **수수료 vs 펀딩비 합계**: 거래 시 발생하는 `거래 수수료`와 선물 포지션 보유 중 주기적으로 주고받는 `펀딩비`(+수령 / -지급) 차이 ② **정산 내역 리스트**: 종목·자산 단위 개별 정산 기록 확인법 |
| **기록·로그** | 시스템 로그 (`/activity/logs`) | 2단계 | ① **로그 레벨 필터**: `INFO`(상태)·`TRADE`(주문/체결)·`CYCLE`(사이클 전환) 필터링 ② **실시간 제어**: 5초마다 자동 갱신되며, 긴 로그를 읽을 땐 `일시정지`, 화면만 정리할 땐 `화면 비우기`(서버 로그는 유지) 사용 |
| **관리·계정** | 거래소 계정 관리 (`/settings/accounts`) | 2단계 | ① **모의(DEMO) / 실전(LIVE) 탭**: 모드별로 연결된 Binance·Bybit 계정을 분리 조회 ② **계정 카드 & 전환**: 활성 종목 수·총 손익·`현재 선택됨` 배지 확인과 `선택` 버튼으로 즉시 전환(관리자: `계정 추가` 및 연동 해제 시 거래소 실제 포지션은 자동 청산되지 않음 안내) |
| **관리·계정** | 새 거래소 계정 연결 (`/settings/accounts/new`, 관리자 전용) | 2단계 | ① **1단계 연결 검증**: 거래소·모드 선택 후 API Key/Secret 입력, 실전(LIVE) 키는 **출금 권한 OFF** 확인 ② **2단계 점검 항목 안내**: 검증 통과 후 `헤지 모드 활성`(양방향 존 리커버리 필수)·`포트폴리오 마진`·`선물 주문 권한`을 확인하고 별칭을 붙여 등록 |
| **관리·알림** | 메신저 알림 (`/settings/notifications`, 관리자 전용) | 2단계 | ① **Telegram / Slack 연동**: 봇 토큰(미입력 시 기존 토큰 유지)·채팅/채널 ID(Slack은 비워두면 자동 탐색)와 `발송 상태` 배지 확인 ② **발송 주기 선택**: `비활성 (이벤트만)`으로 체결·경고만 받거나 5분~24시간 정기 리포트 주기 설정 |

*(기존 3개 심화 화면: `종목 상세 차트`, `변곡점 비교`, `자본·전략 배분`은 이미 구현되어 있으며 그대로 유지됩니다.)*

## 말씀하지 않으셔서 제가 정한 항목 (확정됨)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 3 [confirmed] | 12개의 미구현 세부 화면 중 어디까지 추가 헬퍼를 만들지 | **12개 세부 화면 전체 추가(기존 3개 포함 총 15개)**로 앱의 모든 하위 화면을 빠짐없이 커버합니다. 각 화면은 2~3단계로 짧게 구성해 부담을 줄입니다. | 핵심 도메인 화면 6개만 추가(`성과 애널리틱스`, `원장 대조`, `과거 사이클`, `전체 호가창`, `계정 관리·연결`, `메신저 알림` / 총 9개)하고 단순 원장·로그 5개는 제외 / 기록·관리에서 가장 많이 쓰는 3개(`성과 애널리틱스`, `원장 대조`, `계정 관리`)만 추가 |
| 4 [confirmed] | 사용자가 깊은 화면에 **처음 들어갔을 때** 가이드가 뜨는 방식 | 기존 심화 3개 화면과 동일하게 진입 0.45초 뒤 **반투명 스포트라이트 미니 가이드가 바로 자동 시작**됩니다(`건너뛰기`·`Esc`로 즉시 종료, 한 번 보거나 건너뛰면 재팝업 없음). | 처음 진입 시 화면을 가리지 않고 하단에 `"이 화면 가이드 보기 (2단계)"` 미니 플로팅 칩만 띄워 눌렀을 때만 오버레이 시작 / 핵심 6개만 자동 시작하고 원장·로그 5개는 상단 `?` 버튼으로 직접 켤 때만 실행 |
| 5 [confirmed] | 깊은 화면 안에서 해당 화면의 가이드를 **다시 보고 싶을 때** 진입점 | 모든 세부 화면의 상단 `TopBar` 오른쪽에 작은 **`?` 도움말 버튼**을 두어 그 자리에서 바로 다시 볼 수 있게 하고, `관리` 탭의 `헬퍼 모드` 카드에는 영역별(`종목·차트` / `기록·진단` / `관리`)로 정리된 재실행 칩과 `세부 가이드 기록 초기화` 버튼을 둡니다. | `TopBar`에 `?` 버튼을 추가하지 않고 `관리` 탭의 `헬퍼 모드` 카드에서만 챕터를 골라 다시 보기 / `TopBar`에 `?` 버튼만 두고 `관리` 탭에는 `핵심 투어 다시 시작` + `모든 세부 가이드 초기화`만 유지 |
| 6 [confirmed] | 기존 3개 심화 화면(`종목 차트`·`변곡점 비교`·`자본·전략`)의 분량과 신규 화면 단계 수 | 기존 3개 심화 화면은 현재 2단계 구성을 유지하고, 신규 12개 화면도 **화면당 2~3단계 핵심 지표·사용법 중심**으로 통일합니다. | 기존 3개 심화 화면도 4~5단계로 확장(예: 종목 상세 안의 전략·호가·체결 탭 내부, 자본·전략 종목 편집 시트까지 안내) / 신규 원장·로그 화면은 1단계 단일 요약 카드로만 최소화 |
| 7 [confirmed] | 최초 핵심 투어를 아직 끝내지 않은 상태에서 URL이나 버튼으로 깊은 화면에 바로 들어갔을 때 | 최초 핵심 투어를 완료하거나 건너뛴 뒤에만 깊은 화면 첫 방문 자동 가이드가 켜집니다. 다만 `#5`에서 `TopBar` `?` 버튼을 채택하면 사용자가 직접 `?`를 눌렀을 때는 언제든 해당 화면 가이드를 볼 수 있습니다. | 핵심 투어 완료 여부와 무관하게 깊은 화면에 처음 들어가면 무조건 자동 시작 |
| 8 [confirmed] | 체결 0건·사이클 0건·계좌 미연결 등 **빈 상태의 깊은 화면**에 처음 들어갔을 때 | 가짜 샘플 데이터를 채우지 않고, 스포트라이트 대상 요소가 없을 때만 화면 중앙 안내 카드로 자동 전환해 "데이터가 쌓이면 이 화면에 무엇이 표시되는지"를 자연스럽게 설명합니다. | 빈 상태 화면에서는 가이드 팝업을 아예 생략하고 데이터가 생겼을 때 다음 방문에서 띄우기 |
| 9 [confirmed] | 조회 전용 게스트(`/`)로 접속했을 때 관리자 전용 화면(`새 계정 연결`, `메신저 알림`)과 버튼 처리 | 게스트에게는 관리자 전용 2개 챕터를 `관리` 탭 목록에서 숨기고, `거래소 계정 관리` 가이드는 `계정 추가`·`삭제` 문구를 제외한 조회·전환 안내로 자동 분기합니다. | 게스트에게도 관리자 전용 챕터 이름을 보여주되 "관리자 전용" 배지로 비활성 표시 |
| 10 [confirmed] | `새 거래소 계정 연결` 2단계 마법사(`/settings/accounts/new`)에서 1단계 검증 후 2단계 화면으로 넘어갈 때 | 1단계(`연결 검증`) 첫 진입 시에만 2단계 미니 가이드로 전체 흐름(API 키·출금 권한 OFF·2단계 헤지 모드 확인)을 안내하고, 실제 키를 입력해 2단계로 넘어간 직후에는 입력 흐름을 끊지 않도록 자동 재팝업하지 않습니다(`?` 버튼으로 언제든 재확인 가능). | 1단계와 2단계 각각 별도 자동 가이드 팝업 띄우기 |

- `#3`과 `#4`는 12개 신규 화면에 대한 방해 체감도와 커버리지 균형을 결정하므로 먼저 정하는 것이 좋습니다.
- `#5`는 공통 `TopBar` 헤더 오른쪽에 `?` 아이콘이 생기는 UI 변화와 `관리` 탭의 15개 챕터 정리 방식이 함께 달라집니다.

**따르는 기존 규칙:**
- 심화 화면 첫 방문 자동 실행은 `screenGuidesEnabled && (coreCompleted || coreDismissed)` 조건과 `450ms` 안정화 지연, 외부 `[role="dialog"]` 및 당겨서 새로고침 양보 규칙을 그대로 따릅니다 (`src/features/helper-tour/HelperTourContext.tsx:261-330`).
- 기존 3개 심화 챕터(`symbol-detail`, `inflection`, `strategy`)와 4탭 핵심 투어(`core`)의 스크립트·라우트 매핑 구조를 그대로 확장합니다 (`src/features/helper-tour/tourScripts.ts:12-35, 335-344`).
- `/settings/accounts/new`와 `/settings/notifications`는 관리자 전용 라우트로 보호되어 있으므로 게스트에게는 실행·노출되지 않습니다 (`src/routes/AppRouter.tsx:142-157`).
- 모든 문구는 부드러운 해요체 조력자 톤과 Tier 2/3 디자인 토큰(`--ds-*`), `prefers-reduced-motion` 준수, `triggerFeedback()` 연동 원칙을 따릅니다 (`design-system/docs/UX_WRITING_GUIDE.md:5-31`, `src/features/helper-tour/helperTour.css`).

**포함되지 않는 항목:**
- 비인증 로그인 게이트(`/`, `/admin`) — `AppShell` 외부 영역이므로 제외합니다 (`src/routes/AppRouter.tsx:100-103`).
- 종목 상세(`/markets/:symbol`) 내부의 `전략`/`호가`/`체결` 탭 전환마다 개별 자동 팝업 띄우기 — `종목 상세 차트`와 `전체 호가창` 가이드로 충분하며, 탭 전환마다 팝업이 뜨면 조작 흐름이 끊깁니다.
- 백엔드 서버 동기화 — 기존과 동일하게 기기 `localStorage`(`zr_helper_tutorial_v1`)에 저장합니다.

---

## Implementation Spec

### 1. Chapter Taxonomy & Type Extensions
Extend `TutorialChapterId` in `src/features/helper-tour/types.ts` to cover all 15 sub-routes plus `core`:

```ts
export type DeepScreenChapterId =
  | 'symbol-detail'
  | 'inflection'
  | 'orderbook'
  | 'analytics'
  | 'health'
  | 'cycles'
  | 'fills'
  | 'positions'
  | 'orders'
  | 'income'
  | 'logs'
  | 'strategy'
  | 'accounts'
  | 'account-new'
  | 'notifications';

export type TutorialChapterId = 'core' | DeepScreenChapterId;

export type TutorialChapterGroup = 'markets' | 'activity' | 'settings';

export interface TutorialChapterMeta {
  id: TutorialChapterId;
  group?: TutorialChapterGroup;
  title: string;
  shortLabel: string;
  description: string;
  entryRoute: string;
  /** Restrict visibility & auto-launch to admin-only routes when set. */
  audience?: 'all' | 'admin';
}
```

### 2. Route-to-Chapter Resolver (`tourScripts.ts`)
Expand `resolveSpecialistChapterForPath(pathname: string): DeepScreenChapterId | null`:
- `/markets/:symbol/orderbook` → `'orderbook'` (checked BEFORE `/markets/` prefix!)
- `/markets/:symbol` → `'symbol-detail'`
- `/inflection` → `'inflection'`
- `/activity/analytics` → `'analytics'`
- `/activity/health` → `'health'`
- `/activity/cycles` → `'cycles'`
- `/activity/fills` → `'fills'`
- `/activity/positions` → `'positions'`
- `/activity/orders` → `'orders'`
- `/activity/income` → `'income'`
- `/activity/logs` → `'logs'`
- `/settings/strategy` → `'strategy'`
- `/settings/accounts/new` → `'account-new'`
- `/settings/accounts` → `'accounts'`
- `/settings/notifications` → `'notifications'`

### 3. Storage Persistence Backwards Compatibility (`tourStorage.ts`)
- Keep `version: 1` in `zr_helper_tutorial_v1` so users who already completed `core` or the original 3 specialist chapters keep their progress untouched.
- Expand `VALID_CHAPTERS` to include all 16 `TutorialChapterId` values (`core` + 15 deep chapters).
- Keep `resetAllGuides()` / add `resetDeepScreenGuides()` (resets only `completedChapters` for deep screens without forcing the `core` tour to auto-reopen).

### 4. New `data-tour-id` Anchors & Step Definitions
Add semantic `data-tour-id` hooks (with `fallbackTargetId` + `missingTargetDescription` for empty/loading/unselected-account states):
1. **`OrderbookView.tsx` / `OrderbookPage.tsx`** (`orderbook`):
   - `orderbook-levels` (header + asks/bids container), `orderbook-spread` (center mark price & spread bar).
2. **`AnalyticsPage.tsx`** (`analytics`):
   - `analytics-kpi-grid` (4 KPI cards), `analytics-contrib-card` (diverging symbol contribution card).
3. **`HealthPage.tsx`** (`health`):
   - `health-status-grid` (engine / stream / history-verified cards), `health-tabs` (`원장 대조` / `복구 감사` tab bar), `health-recon-list` (reconciliation cards container, fallback `health-tabs`).
4. **`CyclesPage.tsx`** (`cycles`):
   - `cycles-list` (cycle cards list; centered fallback when 0 cycles).
5. **`FillsPage.tsx`** (`fills`):
   - `fills-subtotal-strip` (count / realized net / fee subtotal strip), `fills-filter-btn` (TopBar filter button) / `fills-list`.
6. **`PositionsHistoryPage.tsx`** (`positions`):
   - `positions-symbol-chips` (symbol filter chips), `positions-list` (closed position history cards).
7. **`OrdersPage.tsx`** (`orders`):
   - `orders-status-chips` (status filter chips), `orders-list` (order ledger cards).
8. **`IncomePage.tsx`** (`income`):
   - `income-summary-grid` (commission / funding fee summary cards), `income-list` (settlement rows).
9. **`LogsPage.tsx`** (`logs`):
   - `logs-controls-bar` (level filter chips + pause/clear buttons), `logs-list` (realtime log feed).
10. **`AccountsPage.tsx`** (`accounts`):
    - `accounts-mode-tabs` (DEMO / LIVE tabs), `accounts-list` (exchange account cards, fallback `accounts-add-btn`).
11. **`AccountNewWizardPage.tsx`** (`account-new`, `audience: 'admin'`):
    - `account-new-steps` (1→2 step indicator), `account-new-form` (exchange/mode/API key card).
12. **`NotificationsPage.tsx`** (`notifications`, `audience: 'admin'`):
    - `notifications-telegram-card` (Telegram config card), `notifications-grid` (Telegram + Slack cards).

### 5. TopBar Contextual Help Button (`TopBar.tsx` + `HelperTourContext.tsx`)
- Add a lightweight `TourHelpButton` component (or integrate into `TopBar` when `variant === 'sub'`) that reads `useOptionalHelperTour()` and `useLocation()`:
  - Checks `resolveSpecialistChapterForPath(location.pathname)` and checks `audience` against `session?.role`.
  - If a matching deep-screen chapter exists, renders a subtle `HelpCircle` icon button (`aria-label="이 화면 가이드 보기"`, `36×36px` touch target) inside `.ds-topbar-right` alongside any existing `right` action (like refresh/filter).
  - Clicking it fires `triggerFeedback('tap')` and calls `startChapter(chapterId)` on the current page without navigating away.
  - Because `useOptionalHelperTour()` returns `null` in isolated unit tests without `AppShell`, `TopBar` stays 100% backwards compatible with all existing tests.

### 6. SettingsHubPage Helper Card Grouping (`SettingsHubPage.tsx`)
- Keep the primary `핵심 투어 다시 시작` button at the top.
- Organize deep-screen replay chips into 3 clean collapsible or labeled rows (`종목·차트` 3개, `기록·진단` 8개, `관리` 2~4개 — Admin-only chapters hidden for Guest).
- Add a secondary `세부 가이드 기록 초기화` button next to the `심화 화면 첫 방문 가이드` toggle so the user can re-experience first-visit deep guides cleanly.
- For `orderbook` replay from `/settings`, resolve entry path using the same preferred watchlist symbol helper as `symbol-detail`: `/markets/${encodeURIComponent(preferred ?? 'BTCUSDT')}/orderbook`.

### 7. Files to Touch
- **Modify**: `src/features/helper-tour/types.ts` — expand `TutorialChapterId`, add `DeepScreenChapterId` & `TutorialChapterGroup` & `audience`
- **Modify**: `src/features/helper-tour/tourStorage.ts` — expand `VALID_CHAPTERS`, add `resetDeepScreenGuidesInState`
- **Modify**: `src/features/helper-tour/tourScripts.ts` — add 12 deep-screen script builders, grouped chapter metadata, updated `resolveSpecialistChapterForPath`
- **Modify**: `src/features/helper-tour/HelperTourContext.tsx` — role-check `audience` before auto-launch, resolve `/markets/:sym/orderbook` entry path, expose `resetDeepScreenGuides`
- **Modify**: `src/components/ui/TopBar.tsx` + `src/components/ui/ui.css` — optional automatic contextual `?` help icon button for sub-screens with registered deep-screen chapters (guarded via `useOptionalHelperTour`)
- **Modify**: `src/features/settings/SettingsHubPage.tsx` + `src/features/settings/settings.css` — grouped deep-screen replay chips (role-filtered) + deep-guide reset action
- **Modify**: 12 deep screen page/view components (`OrderbookView.tsx`, `AnalyticsPage.tsx`, `HealthPage.tsx`, `CyclesPage.tsx`, `FillsPage.tsx`, `PositionsHistoryPage.tsx`, `OrdersPage.tsx`, `IncomePage.tsx`, `LogsPage.tsx`, `AccountsPage.tsx`, `AccountNewWizardPage.tsx`, `NotificationsPage.tsx`) — add semantic `data-tour-id` attributes only
- **Modify**: `src/features/helper-tour/__tests__/tourLayout.test.ts` & `src/features/helper-tour/__tests__/helperTour.test.tsx` — test all 15 route mappings, role filtering for Admin-only deep chapters, storage compatibility, TopBar `?` replay, and representative deep-screen auto-launch + empty-state fallback

### 8. Testing Plan
1. **Unit tests**:
   - Every sub-route in `AppRouter.tsx` resolves to its expected `DeepScreenChapterId` (specifically verifying `/markets/BTCUSDT/orderbook` → `orderbook` instead of `symbol-detail`, and `/settings/accounts/new` → `account-new` instead of `accounts`).
   - `tourStorage` preserves existing `v1` state (`coreCompleted`, `completedChapters`) and persists all 15 deep chapters; `resetDeepScreenGuides` clears deep chapters while preserving `coreCompleted`.
   - `getStepsForChapter` returns valid steps with `badge`, `title`, `description`, and role-appropriate copy for all 16 chapters.
2. **Integration tests**:
   - Auto-launch triggers on first visit to newly added deep screens (e.g., `/activity/analytics`, `/activity/health`, `/settings/accounts`) after core tour is done/dismissed.
   - Guest role never sees or auto-launches `account-new` / `notifications`.
   - Clicking the TopBar `?` button on a completed deep screen replays that screen's guide immediately without navigation.
   - Empty-state deep screens (e.g., 0 cycles or no active account) cleanly display centered fallback explanation.
3. **Full verification**: `npm test && npm run typecheck && npm run build && npm run check:tokens`.

### Execution Note
This expansion touches `tourScripts.ts` / `HelperTourContext.tsx` / `TopBar.tsx` / `SettingsHubPage.tsx` plus lightweight `data-tour-id` wiring across 12 page files. Keep the `helper-tour` core updates, `TopBar` integration, `SettingsHubPage` grouping, and final full verification (`npm test && npm run typecheck && npm run build && npm run check:tokens`) in the main session; optionally run targeted Vitest runs (`vitest run src/features/helper-tour src/features/activity src/features/settings`) before the full suite, keeping output summaries concise (changed files + pass/fail only).

---

## Technical Choices (file-only)
| # | Choice | Answer | Why |
|---|---|---|---|
| 11 | Storage schema version | Keep `version: 1` on `STORAGE_KEYS.HELPER_TUTORIAL` (`zr_helper_tutorial_v1`) and expand `VALID_CHAPTERS` in `src/features/helper-tour/tourStorage.ts:11-16` | Preserves existing users' `coreCompleted` and completed specialist progress without forcing a schema migration or re-showing the welcome tour. |
| 12 | Route prefix precedence in `resolveSpecialistChapterForPath` | Match `/markets/:symbol/orderbook` before `/markets/:symbol`, and `/settings/accounts/new` before `/settings/accounts` (`src/features/helper-tour/tourScripts.ts:335-344`) | Prevents longer nested routes from accidentally matching their parent prefix chapter. |
| 13 | Optional floating opt-in prompt architecture (if `#4` chooses floating chip) | Reuse `HelperTourContext` state with a lightweight `pendingPromptChapter` state rendered in `HelperTourOverlay` (non-modal pill at bottom above safe area, `z-index: 40`) | Avoids blocking page clicks or pull-to-refresh while keeping a single source of truth for first-visit tracking and dismissal. |
| 14 | `TopBar` coupling to `helper-tour` | Read `useOptionalHelperTour()` + `useLocation()` inside `TopBar` (`src/components/ui/TopBar.tsx:56-77`) only when `variant === 'sub'` | Keeps standalone component unit tests (mounted without `HelperTourProvider`) passing with zero prop changes across 15 pages. |
| 15 | `orderbook` replay symbol resolution from `/settings` | Resolve entry path to `/markets/${encodeURIComponent(preferred ?? 'BTCUSDT')}/orderbook` using `readGlobalWatchlistWithMigration()` (`src/features/helper-tour/HelperTourContext.tsx:52-61`) | Matches `symbol-detail` replay behavior so users land on a real symbol in their watchlist instead of a broken placeholder route. |
| 16 | `HealthPage` tab handling during guide | Keep `health` guide as 3 `spotlight` steps on the default `원장 대조` view (pointing to 3-card status grid, reconciliation cards, and `복구 감사` tab label) rather than forcing tab mutations | Prevents disorienting tab-switch side effects when the user presses `이전` or `건너뛰기` mid-guide. |
