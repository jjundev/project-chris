실서버 브라우저 QA에서 발견된 표시 불일치 5건(계정 카드 상태·주문 원장 가짜 가격·포지션 이력 빈 가격·중복 화살표·영문 사유 배지)과 프록시 임시 로그를 실데이터 구조에 맞게 정직하고 정확하게 보정합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 구현 결과 |
|---|---|---|
| 1 | 실서버 QA 개선 5건 + 프록시 임시 로그 정리 설계 | `ScopeSheet`·`계정 관리`의 거짓 `대기 중/0종목`, `주문 원장`의 `0.00000`/`ORDER`, `포지션 이력`의 빈 `진입가/청산가`, `변곡점`의 중복 화살표(`← ← 과거`), `원장 대조`의 영문 코드(`rest_snapshot_non_atomic`), `SOXS`/`KORU` 404 아이콘, `[live-proxy]` 임시 로그가 실백엔드 응답 계약에 맞게 정리된다. [confirmed by default] |

## 명시하지 않으셔서 제가 고른 항목 (❓는 결정 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 [confirmed] | 원본 `GET /api/accounts`에 봇 실행 여부·활성 종목 수·총 손익이 없을 때 `ScopeSheet`와 `계정 관리` 카드 표시 | 현재 조회한 계정은 `/dashboard` 메모리 캐시에서 실제 상태(`운용 중 · 활성 3종목 · 총 손익`)를 반영해 보여주고, 아직 열지 않은 다른 계정은 거짓 `대기 중 · 0종목` 대신 `별칭 · 선택해 현황 보기`만 정직하게 표시한다(자동 추가 요청 0건). | `ScopeSheet`/`계정 관리`에 수동 `전체 현황 불러오기` 버튼(조회 시각 스탬프 포함) 추가 / `계정 관리` 화면 열 때만 최대 4계정까지 `/dashboard` 자동 병렬 조회 / 실서버 모드에서는 상태·손익 줄 자체를 영구 숨김 |
| 3 [confirmed] | 원본 `GET /history`의 `orders`/`rest_orders`에 `price`·`type` 필드가 없을 때 `주문 원장` 표시 | `0.00000`·`ORDER` 가짜 기본값을 제거하고, 같은 응답의 `fills`와 `exchange_order_id`의 **수량 합계가 100% 일치할 때만** 별도 라벨(`평균 체결가 (N건)` · `봇 동작`)로 표시한다. 미체결·미매칭 주문은 수량·상태·주문번호·클라이언트 ID만 표시한다. | `fills` 조인 없이 원시 필드(수량·상태·주문번호·클라이언트 ID)만 표시하고 체결 내역 이동 링크 제공 / 기존 `가격`·`주문 유형` 칸을 유지하되 `미제공`으로만 표시 |
| 4 [confirmed by default] | 원본 `GET /position-history`에 `entry_price`·`exit_price` 대신 `close_reason`·`recovery_round`·`complete`가 내려올 때 `방향별 포지션 이력` 표시 | 빈 `진입가 -` / `청산가 -` 대신 `청산 사유`(`익절`/`긴급청산`), `회복 회차`(`N회차`), 미확정 시 경고 배지를 표시한다(목업·향후 응답에 가격이 있으면 가격도 그대로 표시). | 기존 `진입가`·`청산가` 4칸 격자를 유지하고 미제공 값만 `미제공`으로 표기 |
| 5 [confirmed by default] | `변곡점` 중복 화살표(`← ← 과거`), `원장 대조` 영문 사유(`rest_snapshot_non_atomic`), `SOXS`/`KORU` CoinCap 404 아이콘 | `과거` 버튼의 중복 문자 `← `를 제거해 아이콘 1개만 남기고, 원본 번들(`app.pretty.js:15966`)의 원장 대조 사유 11종을 모두 한글화하며, `SymbolBadge`에 `SOXS`·`KORU` TradFi 배지를 추가해 404 요청을 없앤다. | `SOXS`/`KORU` 404 폴백은 그대로 두고 버튼·한글 라벨 2건만 수정 |
| 6 [confirmed by default] | 쿠키 진단용으로 [vite.config.ts](file:///Users/hyunjun_macbook_pro/Documents/Private/project-chris/vite.config.ts)에 넣은 `[live-proxy]` 콘솔 로그 | 평소에는 출력하지 않고 `VITE_DEBUG_PROXY=true`일 때만 값 마스킹 상태로 출력한다(`__Host-` 쿠키 `Secure` 유지 로직은 그대로 보존). | 디버그 로그 코드를 완전히 삭제 / 개발 편의를 위해 항상 출력 유지 |

- **#2 참고:** `/dashboard` 응답에는 전체 체결·로그·포지션이 모두 포함되어 있어 계정이 늘어날수록 자동 병렬 호출 시 서버 부하와 지연이 커집니다. 반대로 `localStorage`에 영구 캐시하면 "운용 중 · 2시간 전"처럼 오래된 상태를 실시간으로 오해할 위험이 있어 세션 메모리 캐시만 사용합니다.
- **#3 참고:** `GET /history`는 체결 건수 상한(`limit`)이 있어 일부 체결만 잘려 내려올 수 있습니다. 수량 합계(`sum(fills.quantity) === order.filled_quantity`)가 100% 일치할 때만 `평균 체결가`를 표기하고 원시 `order.price`에는 절대 덮어쓰지 않아 잘못된 가격 왜곡을 막습니다.

**따르는 기존 규칙:**
- 기존 목업 모드(`mockServer.ts`)와 92개 단위 테스트의 가격·유형·계정 요약 계약은 계속 호환 유지 (`src/core/network/mockServer.ts`, `src/features/activity/__tests__/activity.test.tsx`)
- 원장 주문 중복 제거 시 `realtime` 소스를 `rest`보다 우선 유지 (`src/features/activity/activityUtils.ts:90-124`)
- `__Host-` / `__Secure-` / `SameSite=None` 쿠키의 `; Secure` 속성 유지 (`vite.config.ts:70-81`)

**포함하지 않음:**
- 원본 백엔드(`35.206.249.118.sslip.io`) FastAPI 응답 스키마 수정 (`GET /api/accounts`에 `bot_running` 추가 등) — 프론트엔드 저장소 범위 밖.
- `/activity/ledger` 별칭 라우트 추가 — 앱 내부 내비게이션은 모두 `/activity/fills`를 사용하며 QA 시 수동 URL 입력으로만 발생한 경로.

기술적 세부 결정 4건은 설계 파일에만 기록했습니다: `docs/superpowers/specs/2026-12-24-live-qa-fixes-design.md`

### Lateral
| # | Technique | Candidates | Adopted / partly / rejected, and why |
|---|---|---|---|
| 2 | `inversion` | 1) `localStorage` 시각 스탬프 캐시 + 수동 `전체 현황 불러오기`, 2) 화면 분리 정책(`ScopeSheet` 수동 · `계정 관리` 최대 4계정 자동 팬아웃), 3) 경량 `/strategy-allocations` 2단계 조회 | **Rejected (1, 2, 3) — leading answer stands (1, 2는 선택지로 보존):** (1) 영구 캐시는 오래된 `운용 중` 상태를 실시간으로 오인할 위험이 있음. (2) `계정 관리`에서도 무거운 `/dashboard` 팬아웃 부담이 남음. (3) 전략 설정(`zone_paused`)은 실제 엔진 가동(`bot_running`)이나 손익과 의미가 달라 혼동 유발. |
| 3 | `inversion` | 1) 출처 분리 `Order→Fills`(수량 100% 일치 시에만 별도 `평균 체결가 (N건)` 표시) + 회복 중심 `Positions`, 2) 무조인 원시 카드 + 체결 내역 딥링크, 3) 라이브/레거시 판별 레이아웃 분기 | **Adopted (1) — leading answer upgraded:** 기존 안은 `order.price`에 `fills` 가격을 직접 채워 잘린 응답 시 VWAP 왜곡 및 지정가/체결가 혼동 위험이 있었음. (1)을 채택해 출처를 분리하고 수량 완전 일치 시에만 평균 체결가를 표시. (2)는 대안 선택지로 보존, (3)은 UI 분기 중복으로 기각. |

---

## Implementation Spec

### 1. Files to Create / Modify
- **Create**:
  - `src/core/scope/accountSummaryCache.ts`: In-memory `Map<string, AccountRuntimeSummary>` keyed by `${exchange}:${mode}:${accountId}` storing `{ bot_running, bot_paused_by_user, active_symbol_count, total_net_pnl, observed_at }`, with `setAccountRuntimeSummary`, `getAccountRuntimeSummary`, `clearAccountRuntimeSummaries`, and subscription/hook helper. Cleared whenever `clearAccountScopedStorage()` runs (logout / user switch).
- **Modify**:
  - `src/types/domain.ts`:
    - `OrderRecord`: make `type?: string | null`, `price?: string | null`, add optional `client_order_id?: string | null`, `executed_avg_price?: string | null`, `executed_fill_count?: number`, `order_action?: string | null`.
    - `PositionHistoryRecord`: make `entry_price?: string | null`, `exit_price?: string | null`, add optional `close_reason?: string | null`, `recovery_round?: number | null`, `complete?: boolean`.
  - `src/core/network/liveAdapter.ts`:
    - `adaptDashboardResponse`: update `accountSummaryCache` with live `bot_running`, `bot_paused_by_user`, `pair_positions.length`, `pnl_summary.total_net_pnl` on every successful dashboard fetch.
    - `adaptHistoryResponse`: stop defaulting `price: '0'` and `type: 'ORDER'` (leave `null` when absent). Group `raw.fills` by `exchange_order_id`; for each order with `filled_quantity > 0`, compute exact `Decimal` VWAP ONLY when `sum(matchedFills.quantity)` equals `order.filled_quantity`, setting `executed_avg_price`, `executed_fill_count`, and `order_action` without touching `order.price`/`order.type`.
    - `adaptPositionHistoryResponse`: keep `entry_price`/`exit_price` as `null` when absent; map `close_reason`, `recovery_round`, `complete`.
  - `src/core/storage/storageKeys.ts`: call `clearAccountRuntimeSummaries()` inside `clearAccountScopedStorage()`.
  - `src/core/scope/ScopeSheet.tsx` & `src/features/settings/AccountsPage.tsx`:
    - Merge `account` fields with `getAccountRuntimeSummary(acc.exchange, acc.mode, acc.id)` when `acc.bot_running === undefined`.
    - If status is still `undefined` (unvisited live account): omit false `"대기 중"` / `"활성 0종목"` / `"총 손익 확인 중"` and render honest metadata (`acc.alias`, `"선택해 현황 보기"`).
    - If `bot_running !== undefined` (visited live account OR mock mode): render `운용 중`/`대기 중`, `활성 N종목`, `총 손익` identically to today.
  - `src/features/activity/OrdersPage.tsx`:
    - Render `주문 유형` / `가격` when native `order.type` / `order.price` exist.
    - When native price is absent and `order.executed_avg_price` exists, render `평균 체결가 (${order.executed_fill_count}건)` and optional `봇 동작` (`재진입`/`익절`/`긴급청산` 등).
    - When neither exists, show `클라이언트 ID` (`client_order_id`) + `체결 / 주문 수량` + `거래소 주문번호` cleanly without `0.00000` or `ORDER`.
  - `src/features/activity/PositionsHistoryPage.tsx`:
    - When `entry_price` & `exit_price` are present (mock or future backend), render `진입가` / `청산가` as before.
    - When absent, render `청산 사유` (`take` → `익절`, `emergency` → `긴급청산`, `stop` → `손절`, fallback raw) and `회복 회차` (`${recovery_round}회차`), plus a `미확정` warning badge when `complete === false`.
  - `src/features/activity/activityUtils.ts`:
    - Expand `RECONCILIATION_REASON_LABELS` with all 11 backend reason codes verified from `app.pretty.js:15966`.
    - Add `getCloseReasonLabel(reason)` and `getOrderActionLabel(action)` helpers.
  - `src/features/inflection/InflectionPage.tsx` & `src/features/inflection/__tests__/inflection.test.tsx`:
    - Change button text from `'← 과거'` to `'과거'` (keep `leftIcon={<ArrowLeft size={15} />}`), update test matcher `/← 과거/` → `/과거/`.
  - `src/components/ui/SymbolBadge.tsx`:
    - Add `SOXS` and `KORU` to `TRADFI_GRADIENTS` to eliminate CoinCap 404 image requests.
  - `vite.config.ts`:
    - Gate `[live-proxy]` `console.info` behind `VITE_DEBUG_PROXY === 'true'`.

### 2. Testing & Verification Plan
1. Update/add tests in `src/core/network/__tests__/liveAdapter.test.ts`:
   - `adaptHistoryResponse` leaves `price`/`type` `null` when absent, attaches `executed_avg_price` ONLY when fill quantities match `filled_quantity` exactly, and omits `executed_avg_price` when fills are truncated/partial.
   - `adaptPositionHistoryResponse` carries `close_reason`, `recovery_round`, `complete` and leaves missing prices `null`.
   - `adaptDashboardResponse` populates `accountSummaryCache` cleanly and `clearAccountScopedStorage()` resets it.
2. Add UI assertions in `src/features/activity/__tests__/activity.test.tsx` & `src/features/settings/__tests__/settings.test.tsx` for live-shaped orders/positions/accounts alongside existing mock tests.
3. Run `npm run check:tokens && npm run typecheck && npm test && npm run build`.

---

## Technical Choices (Design File Only)

| # | Choice | Answer | Why |
|---|---|---|---|
| 7 [confirmed by default] | `accountSummaryCache` 저장소 및 수명 | 인메모리 `Map` (`src/core/scope/accountSummaryCache.ts`)에 저장하고 로그아웃·사용자 전환 시 `clearAccountScopedStorage()`에서 즉시 비운다. | 새로고침/재로그인 후 오래된 `운용 중` 상태를 실시간으로 오해할 위험을 없애고 다른 사용자 세션 간 누출을 차단한다. |
| 8 [confirmed by default] | 주문-체결 평균가 계산 정밀도 및 완전성 기준 | `Decimal` 가중평균 `sum(price × qty) / sum(qty)`을 계산하되, `sum(fill.quantity).eq(order.filled_quantity)`이고 `filled_quantity > 0`인 경우에만 `executed_avg_price`를 채운다. | `GET /history` 체결 목록 잘림(`limit`)으로 일부 체결이 누락됐을 때 부정확한 평균 체결가가 표시되는 것을 방지한다. |
| 9 [confirmed by default] | 기존 92개 테스트 및 목업 호환성 | `OrderRecord`·`PositionHistoryRecord`의 기존 필드는 optional/nullable로 확장해 목업 응답을 깨지 않고, `inflection.test.tsx:384`의 버튼 텍스트 정규식만 `/과거/`로 맞춘다. | 목업 미리보기와 기존 회귀 테스트를 100% 녹색으로 유지하면서 실서버 전용 필드를 수용한다. |
| 10 [confirmed by default] | 원장 대조 사유 코드 매핑 출처 | 원본 번들(`app.pretty.js:15966` `h2`)에서 확인된 11개 사유 코드 전체를 `src/features/activity/activityUtils.ts`의 `RECONCILIATION_REASON_LABELS`에 등록한다. | 실서버가 내려줄 수 있는 모든 사유 코드가 영문 원시 키로 노출되는 일을 한 번에 방지한다. |
