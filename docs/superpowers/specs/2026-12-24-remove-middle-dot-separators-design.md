UI 전반에서 AI가 생성한 듯한 인상을 주는 공백 포함 가운뎃점 구분자(` · `) 32곳을 모두 제거하고, 한국어 핀테크 앱에 어울리는 여백·대비·자연어 위계로 교체합니다.

## 요청 이해 내용
| # | 요청하신 내용 | 적용 결과 |
|---|---|---|
| 1 | "2번 그룹은 상관없어. 1번 그룹을 모두 수정하자." | 공백 없는 복합명사(`자본·전략 배분`, `수수료·펀딩비`, `롱·숏` 등 25곳)는 그대로 두고, 공백 포함 구분자(` · `)가 쓰인 17개 파일 32곳을 전부 교체합니다. |

## 정해주지 않으셔서 제가 고른 항목 (❓ 답변 필요)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 ❓ **[confirmed]** | 계좌 키-값 표기 (`별칭 · TiXqf...`, `ID · ...` — 3곳) | 기호 없이 `별칭`을 흐린 라벨, 값을 고정폭 글꼴로 띄워 표시 (`별칭  TiXqf...`) | 콜론 사용 (`별칭: TiXqf...`) / 라벨 제거 후 값만 표시 (`TiXqf...`) |
| 3 ❓ **[confirmed]** | 메타데이터 한 줄 나열 (`활성 3종목 · 🕒 20:08:41 KST`, `L 0.02 · S 0.01`, `체결 N건 · 포지션 M종목`, `{가격} · 수량 {수량} · {시각}` 등 — 7곳) | 구분 기호를 완전히 없애고 요소 간 여백(`gap`)과 색상 대비로 분리 | 쉼표(`, `)로 연결 / 얇은 세로선(`1px`) 구분자 추가 |
| 4 ❓ **[confirmed]** | 상단 계좌 스코프 버튼 (`Binance · DEMO · 계좌명`)과 변곡점 모바일 필터 요약 (`15m · 파동 · 캔들+라인 · n=5`) | 스코프 버튼은 기호 없이 여백·대비로 분리 (`Binance DEMO` + `계좌명`), 모바일 필터 요약은 슬래시(`15m / 파동 / 캔들+라인 / n=5`) 사용 | 둘 다 쉼표(`, `) 사용 / 둘 다 슬래시(`/`) 사용 |
| 5 **[confirmed by default]** | 활동 허브 KPI 보조 문구 (`누적 205건 · 최근 체결 100건 기준`) | 성과 분석 카드와 동일하게 2줄로 분리 (`누적 205건` / `최근 체결 100건 기준`) | 한 줄 괄호 표기 (`누적 205건 (최근 체결 100건 기준)`) |
| 6 **[confirmed by default]** | 상태·안내·뱃지 문구 결합 (나머지 19곳) | 문맥에 맞게 자연어·괄호·쉼표로 정리 (`실서버 (조회전용)`, `봇 일시정지 후 전량 청산을 확인하고 있어요`, `존 갭 1.2%, 익절 0.8%, 2배`, `Telegram, Slack 연동` 등)하고, 봇 제어 시트에서 왼쪽과 중복되는 마감 시각을 제거해 카운트다운만 표시 | 모든 문구의 ` · `를 쉼표(`, `)로 단순 일괄 치환 |

**기존 규칙 준수:** 성과 분석 KPI 보조 문구는 2줄 분리 패턴을 이미 사용 중 (`src/features/activity/AnalyticsPage.tsx:194-198`), 모든 색상은 Tier 2/3 시맨틱 토큰(`--ds-color-*`)만 사용.
**미포함:** 2번 그룹 복합명사(`자본·전략 배분`, `수수료·펀딩비` 등 25곳) 및 내부 검색 별칭 배열(`src/features/markets/marketCatalog.ts:50-53`) — 사용자 요청으로 제외.

### Lateral
| # | 기법 | 후보 | 채택 / 일부 채택 / 기각 및 이유 |
|---|---|---|---|
| 2–6 | `concept-fan` | 1. **정보 감량·격하** (중복 라벨 삭제 및 단서 팝오버 격하)<br>2. **시맨틱 인라인 프리미티브** (`<MetaRow>` 등 재사용 컴포넌트화)<br>3. **한국어 위계 문법** (조사·괄호로 주/부 정보 구분) | **1 일부 채택** (`BotControlSheet` 중복 마감 시각 제거; 단, `비-USDT 제외` 등 금융 단서 숨김은 가시성 저하로 기각)<br>**2 일부 채택** (무거운 컴포넌트 대신 경량 CSS `.zr-meta-inline` 유틸리티로 재사용)<br>**3 채택** (문장·뱃지 슬롯에 가장 자연스러움) |

---

## Implementation Spec

### 1. Shared CSS Utility
- Add `.zr-meta-inline` in `src/styles/layout.css` (or `src/components/ui/ui.css`):
  ```css
  .zr-meta-inline {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--ds-space-2);
    row-gap: var(--ds-space-0-5);
  }
  .zr-kv-inline {
    display: inline-flex;
    align-items: baseline;
    gap: var(--ds-space-1-5);
  }
  ```

### 2. File-by-File Mapping (17 UI Files, 32 Occurrences)
1. `src/app/AppShell.tsx`
   - L111-112: Keep `scopeLabel` accessible string as `${formatExchangeLabel(exchange)} ${mode.toUpperCase()} ${activeAccount?.label ?? '계좌 선택'}` for `aria-label`, and render `.zr-scope-pill-text` with spaced spans (`exchange`, `mode`, `accountLabel`).
   - L173-176: `'실서버 · 조회전용'` → `'실서버 (조회전용)'`, `'실서버 · DEMO쓰기'` → `'실서버 (DEMO 쓰기)'`.
2. `src/core/scope/ScopeSheet.tsx`
   - L247: Render `.zr-kv-inline` with `<span className="ds-fg-tertiary">{acc.alias ? '별칭' : 'ID'}</span> <span className="ds-mono">{acc.alias ?? acc.id}</span>`.
3. `src/core/auth/LoginGate.tsx`
   - L80: `'실서버 · 조회전용'` → `'실서버 (조회전용)'`.
4. `src/features/home/HomePage.tsx`
   - L530: Remove `<span aria-hidden="true">·</span>`; rely on `.zr-home-banner-meta` flex gap (set `gap: var(--ds-space-2-5)`).
   - L692: Render `qtyParts` as `.zr-meta-inline` `<span>` items instead of `qtyParts.join(' · ')`.
5. `src/features/home/homeMath.ts`
   - L234: `'봇 일시정지 · 전량 청산을 확인하고 있어요'` → `'봇 일시정지 후 전량 청산을 확인하고 있어요'`.
   - L240: `'전량 청산 완료 · 봇 일시정지'` → `'전량 청산 완료, 봇 일시정지'`.
6. `src/features/home/BotControlSheet.tsx`
   - L332: `activeZoneSymbols.join(' · ')` → `activeZoneSymbols.join(', ')`.
   - L381: `{nextClose.formattedKst} · {remainingCountdown}` → `{remainingCountdown}` (left side already shows `다음 마감 {nextClose.formattedKst}`).
   - L394: Merge `최소 주문 보정` cleanly into parentheses: e.g. `(예상 ${item.expected_units}U, 최소 주문 보정)` or `(최소 주문 보정)`.
7. `src/features/trading-chart/SymbolDetailPage.tsx`
   - L1597, L1604: `롱 {price} · {qty}` → `롱 {price} / {qty}` (or spaced inline spans inside Badge).
   - L1703: `최근 {candles.length}봉 로드 완료 · 종가 {close}` → `최근 {candles.length}봉 로드 완료 (종가 {close})`.
8. `src/features/trading-chart/SymbolStrategyPanel.tsx`
   - L278: `{item.units.toFixed(2)} U · {formatUsdt(item.budgetUsdt, 2)}` → `{item.units.toFixed(2)} U ({formatUsdt(item.budgetUsdt, 2)})`.
9. `src/features/inflection/InflectionPage.tsx`
   - L1275: `${interval} · ${activeScaleLabel} · ${activeRenderLabel} · n=${windowN}` → `${interval} / ${activeScaleLabel} / ${activeRenderLabel} / n=${windowN}`.
   - L1417: `'기준 시점(C₀) 대비 변동률 · 과거 데이터 불러오면 기준 재계산'` → `'기준 시점(C₀) 대비 변동률 (과거 데이터 로드 시 재계산)'`.
   - L1531, L1538: Remove leading `· ` from both spans; rely on `.inf-chart-meta` flex gap.
10. `src/features/activity/ActivityHubPage.tsx`
    - L441: Split into two `<span className="act-kpi-sub ds-tabular-nums">` elements (`누적 {pnlSummary.fill_count}건` and `최근 체결 100건 기준`), matching `AnalyticsPage.tsx:194-198`.
    - L537: Render `.zr-meta-inline` with `<span>체결 {n}건</span><span>포지션 {m}종목</span>`.
    - L563: Render `.zr-meta-inline` with `<span>{price}</span><span>수량 {qty}</span><span>{time}</span>`.
11. `src/features/activity/AnalyticsPage.tsx`
    - L188: `'익절 승률 · 평균 순이익'` → `'익절 승률 / 평균 순이익'`.
12. `src/features/activity/FillsPage.tsx`
    - L327: `' · 비-USDT 제외'` → `' (비-USDT 제외)'`.
13. `src/features/activity/OrdersPage.tsx`
    - L183: ` · ${order.position_side}` → ` (${order.position_side})`.
14. `src/features/activity/HealthPage.tsx`
    - L374: `{symbol} · {reason}` → `{symbol} ({reason})`.
    - L421: ` · ${detailLabel}` → ` (${detailLabel})`.
15. `src/features/settings/SettingsHubPage.tsx`
    - L105-107: Render `.zr-kv-inline` with muted label `별칭` / `ID` and monospace value.
    - L155: `'Telegram · Slack 연동'` → `'Telegram, Slack 연동'`.
16. `src/features/settings/AccountsPage.tsx`
    - L274: Render `.zr-kv-inline` with muted label `별칭` / `ID` and monospace value.
    - L280: Render `.zr-meta-inline` with `<span>활성 {n}종목</span>` and optional `<span>총 손익 {pnl}</span>`.
17. `src/features/settings/AccountNewWizardPage.tsx`
    - L258: `'거래소 · 모드'` → `'거래소 및 모드'`.
18. `src/features/settings/StrategySettingsPage.tsx`
    - L579: `배정 합계 (존 {zoneUnits}U · 추세 {trendUnits}U)` → `배정 합계 (존 {zoneUnits}U, 추세 {trendUnits}U)`.
    - L670: `존 갭 {a}% · 익절 {b}% · {c}배` → `존 갭 {a}%, 익절 {b}%, {c}배`.
    - L995: `레버리지 {x}x · 1회 주문 {y}U` → `레버리지 {x}x, 1회 주문 {y}U`.

### 3. Tests to Update & Verify
- Update exact-string assertions in:
  - `src/features/home/__tests__/home.test.tsx` (L101, L250)
  - `src/features/inflection/__tests__/inflection.test.tsx` (L380, L523)
  - `src/features/settings/__tests__/settings.test.tsx` (L575)
- Verification:
  - `rg -n " · " src/ --glob '!**/__tests__/**'` returns only `marketCatalog.ts` search aliases (0 UI occurrences).
  - `npm run typecheck && npm test && npm run check:tokens && npm run build`.
  - Visual check in built-in browser at `390×844` on `/home`, `/activity`, `/settings`.

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 7 | CSS 유틸리티 위치 | `src/styles/layout.css`에 `.zr-meta-inline`, `.zr-kv-inline` 추가 | 전역 레이아웃 헬퍼(`.zr-row`, `.zr-stack-sm`)가 이미 모여 있어 모든 feature 페이지에서 추가 import 없이 사용 가능 |
| 8 | 테스트 문자열 갱신 범위 | 기존 단위/통합 테스트 3개 파일의 스냅샷/정확 일치 문구만 새 포맷에 맞춰 갱신 | UI 동작은 유지하면서 문구 변경에 따른 테스트 회귀 방지 |
