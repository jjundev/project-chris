# 전략별 기록 상한 안내 문구·UI 개선 설계

기록(Activity) 화면의 전략 탭(`존리커버리`, `추세`, `미확정`)에서 집계 상한 도달 시 표시되는 노란 경고 배너를, 사용자가 오류로 오해하지 않도록 구체적이고 차분한 안내 문구로 바꿉니다.

## 요청 정리
| # | 요청 내용 | 바뀔 결과 |
|---|---|---|
| 1 | "에러 메세지를 좀더 구체적이고 직관적인 문구로 다듬고" | `(상한 도달)` 같은 모호한 표현 대신, 실제 조회된 건수(예: 최근 체결 100건)를 밝혀 오류나 누락이 아니라 집계 범위 안내임을 바로 알 수 있게 바뀝니다. |
| 2 | "ui 디자인도 너무 눈에 띄지 않게 해줘" | 노란 경고 테두리·배경과 삼각형 경고 아이콘을 없애고, 본문 시선을 방해하지 않는 무채색의 얇은 안내 줄로 바뀝니다. |

## 말씀하지 않으셔서 제가 정한 부분 (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 3 ❓ | 상한 도달 시 보여줄 문구 | 실제 건수를 반영해 `최근 체결 100건까지만 집계된 수치예요.` 표시 (건수가 0이면 `최근 기록 일부만 집계된 수치예요.`) | `최근 체결 100건 기준 합계예요. 전체 기록은 체결 내역에서 확인하세요.` / 건수 고정 문구(`최근 체결 100건까지만 집계된 수치예요.`) | **[confirmed]** |
| 4 ❓ | 안내 UI 형태와 위치 | KPI 카드 **위쪽**에 배경·테두리 없는(또는 아주 연한 회색) 1줄 무채색 캡션 + 작은 `i` 아이콘(`14px`)으로 표시 | KPI 카드 **아래쪽**에 각주(footnote)로 표시 / 기존 박스 형태 유지하고 색상만 회색(`info`)으로 변경 | **[confirmed]** |
| 5 ❓ | 전체 체결 내역으로 이동하는 링크 포함 여부 | 링크 없이 안내 문구만 표시 (바로 아래/옆 `세부 기록 > 체결 내역` 메뉴와 중복 방지) | 문구 끝에 `전체 체결 보기 →` 인라인 링크 추가(`/activity/fills` 이동) | **[confirmed]** |
| 6 | 다른 화면의 경고 배너 영향 범위 | 이 상한 안내에만 전용 스타일(`.act-notice-subtle`)을 쓰고, 다른 페이지의 노란 경고 배너는 그대로 유지 | 기록 영역의 모든 경고 배너 색상을 전체적으로 낮춤 | **[confirmed by default]** |

**따르는 기존 규칙:** 백엔드 응답이 `truncated: true`일 때만 노출하고(`src/features/activity/ActivityHubPage.tsx:483`), 체결 원장 지연 경고(`src/features/activity/FillsPage.tsx:286`)와 원장 대조 갭 경고(`src/features/activity/HealthPage.tsx:365`)는 기존 경고 배너 스타일을 유지합니다.
**포함하지 않는 것:** 백엔드의 100건 집계 상한 자체를 늘리는 작업(서버 변경 범위 밖), `전체` 탭의 `누적 N건 · 최근 체결 100건 기준` 서브 캡션(`src/features/activity/ActivityHubPage.tsx:439` — 이미 차분한 캡션 형태).

---

## Implementation Spec

### Files to touch
1. `src/features/activity/ActivityHubPage.tsx`
   - Import `Info` from `lucide-react` (keep `AlertTriangle` only if still used elsewhere in the file; remove unused import otherwise).
   - Replace the `strategyData.truncated` block (`lines 483-490`):
     - Render `<div role="status" className="act-notice-subtle">` (position above or below `.act-kpi-grid` per `#4`).
     - Use `<Info size={14} className="act-notice-subtle-icon" aria-hidden="true" />`.
     - Render dynamic copy:
       ```tsx
       {strategyData.fills.length > 0
         ? `최근 체결 ${strategyData.fills.length}건까지만 집계된 수치예요.`
         : '최근 기록 일부만 집계된 수치예요.'}
       ```
       (Update exact wording and optional link to `/activity/fills` per `#3` and `#5`.)
2. `src/features/activity/activity.css`
   - Add `.act-notice-subtle` and `.act-notice-subtle-icon` using existing design tokens:
     - `display: flex; align-items: center; gap: var(--ds-space-1-5);`
     - `color: var(--ds-color-fg-tertiary);` (or `--ds-color-fg-secondary` for legible caption contrast)
     - `font-size: var(--ds-type-caption2-size);` / `.ds-type-caption1`
     - No warning border/amber background (`padding: 0 var(--ds-space-1)` for borderless inline caption, or subtle `--ds-color-bg-subtle` + `--ds-color-border-subtle` if boxed).
   - Keep `.act-banner--warning` untouched so `FillsPage.tsx` and `HealthPage.tsx` keep their warning severity.
3. `src/features/activity/__tests__/activity.test.tsx`
   - Update `S3-1 ActivityHubPage` assertion (`line 313`) from `'최근 기록 일부만 집계되었어요 (상한 도달)'` to match the settled copy (in mock mode `mockServer.ts` returns 38 zone fills, so e.g. `/최근 체결 38건까지만 집계된 수치예요/` or the final confirmed text).

### Data flow & Error handling
- No API or adapter changes (`liveAdapter.ts:1023` already passes `truncated: Boolean(r.truncated)`).
- Edge case: if `truncated === true` while `fills.length === 0` (e.g., funding/positions truncated with zero fills), fall back to the count-free copy so it never displays `최근 체결 0건까지만...`.

### Verification
- `npm test -- src/features/activity/__tests__/activity.test.tsx`
- `npm run typecheck`
- Visual check on `http://localhost:5175/activity` (`존리커버리` tab in live mode) to verify copy, contrast, and non-intrusive visual hierarchy on both desktop and mobile viewports.

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 7 | 아이콘 및 접근성 속성 | `AlertTriangle` 대신 `Info` (`lucide-react`) 사용, `role="status"` 유지 | 오류가 아닌 상태 안내임을 시각적으로 전달하면서 스크린리더 상태 알림 유지 (`src/features/activity/ActivityHubPage.tsx:484`). |
| 8 | 기존 단위 테스트 갱신 | `activity.test.tsx:313`의 텍스트 검증을 확정 문구로 수정 | 기존 테스트가 구 문구 문자열에 직접 결합되어 있음 (`src/features/activity/__tests__/activity.test.tsx:313`). |
