# 종목명(`***`) 및 달러(`$`) 표기 통일 설계

모든 화면의 종목 표기에서 `/USDT`를 제거해 베이스 심볼(`BTC`, `ETH`, `NVDA` 등)만 보여주고, 가격 및 USDT 금액의 뒷단위(`USDT`)를 앞쪽 `$` 기호(`$13.40`)로 통일합니다.

## 요청하신 내용 정리
| # | 요청하신 내용 | 적용 결과 |
|---|---|---|
| 1 | "현재는 모든 상품이 ***/USDT로 표시되어있는데, 그냥 ***로 표시하고, 가격 숫자 앞에 달러기호를 표시하는 식으로 보여줘. 13.40 USDT -> $13.40" | 화면 전체의 종목명이 `BTC/USDT` → `BTC`, `ETH/USDT` → `ETH`로 표시되고, 가격·금액 표기가 `13.40 USDT` → `$13.40` 형태로 바뀝니다. |

## 직접 정하지 않으신 부분 — 제가 먼저 정해 둔 안   (❓ 답변이 필요한 항목)
| # | 상황 | 제가 정한 안 | 다른 선택지 |
|---|---|---|---|
| 2 ❓ [confirmed] | 잔고·손익·수수료·원금·전략 예산·입력창 단위 등 '가격' 외의 USDT 금액 표시 | 시세/체결가뿐 아니라 잔고(`$10,000.00`), 손익(`+$219.44`), 수수료, 원금, 1유닛 예산, 입력창 우측 단위(`USDT` → `$`)까지 모든 USDT 금액을 `$`로 통일합니다. | 시세·체결가·진입가·호가 같은 '가격'만 `$`로 바꾸고, 잔고·손익·자본 입력은 `USDT` 유지 |
| 3 ❓ [confirmed] | 호가창(Orderbook) 행 가격과 캔들·변곡점 차트 Y축(가격 모드) | 호가창 컬럼 헤더를 `가격 ($)`로 바꾸고 각 호가 행·스프레드·마크가에도 `$`를 붙이며, 캔들/변곡점 차트(가격 모드) Y축에도 `$`를 표시합니다. | 호가창은 헤더 `가격 ($)`만 바꾸고 호가 행과 차트 Y축은 숫자만 유지(폭·밀도 유지) |
| 4 [confirmed by default] | 손익·펀딩비처럼 `+`/`-` 부호가 붙는 금액 | 부호를 `$` 앞에 둡니다 (`+$13.40`, `-$13.40`, 0은 `$0.00`). | `$`를 부호 앞에 둡니다 (`$+13.40`, `$-13.40`) |
| 5 [confirmed by default] | `BNB` 등 비-USDT 자산 수수료·정산 내역과 비-USDT 종목 페어 | `BNB` 수수료·정산은 `$`로 바꾸지 않고 `0.0012 BNB`처럼 원래 자산명을 유지하며, `USDT`로 끝나지 않는 심볼(예: `BTC/USDC`)은 그대로 표시합니다. | 예외 없이 모든 금액에 `$` 적용 / 모든 슬래시 뒤 접미사 제거 |
| 6 [confirmed by default] | 홈 총 순손익·종목 상세 현재가 히어로 영역의 별도 `USDT` 단위 라벨 | 숫자 오른쪽에 작게 붙어있던 `USDT` 텍스트를 제거하고, 슬롯머신 숫자(`RollingNumber`) 자체에 `$`를 포함합니다 (`+$219.44`, `$3,412.80`). | 숫자 왼쪽에 별도 작은 `$` 라벨을 분리 배치 |
| 7 [confirmed by default] | 종목 검색 및 수동 종목 추가 입력창 | 사용자가 `BTC`, `ETH/USDT`, `ETHUSDT` 어느 형식으로 입력해도 기존처럼 인식·검색되며, 수동 추가 미리보기만 `ETH (ETHUSDT)`로 표시합니다. | 수동 추가·검색에서 `/USDT` 형식 입력 비허용 |

- **#2 참고**: 현재 앱에서 `13.40 USDT`처럼 뒤에 `USDT`가 붙는 곳은 대부분 잔고·손익·수수료·예산 금액이고, 시세 목록·호가·체결가는 숫자만 있거나 `USDT`가 섞여 있어 `#2`에서 전체 통일을 선택하면 화면 전체에서 `USDT` 단위가 일관되게 `$`로 정리됩니다.
- **#3 참고**: 호가창 행과 차트 Y축에 `$`를 붙이면 앱 전체 규칙이 100% 통일되지만, 좁은 모바일 화면에서 호가창·차트 우측 축 폭이 1글자(`$`)만큼 늘어납니다.

**기존 규칙을 그대로 따르는 부분:**
- 종목별 가격 소수점 자리수 규칙(`XRP` 4자리, `DOGE` 5자리, 가격 구간별 2~5자리)과 천 단위 콤마, `tabular-nums` 정렬은 유지됩니다 (`src/core/math/decimal.ts:36-46`, `79-83`).
- API 요청, 라우트 URL(`/markets/BTCUSDT`), `localStorage` 키, 수동 입력 정규화 결과(`BTCUSDT`) 등 내부 식별자는 기존 그대로 유지됩니다 (`src/core/math/decimal.ts:64-70`).

**이번 범위에 포함되지 않는 부분:**
- 백엔드 서버가 문자열 그대로 내려주는 원문 로그 메시지(`LogsPage`의 `entry.message`, 예: `[신규/추매 진입] BTCUSDT ... @ 48,831.90 USDT`) — 프론트엔드에서 원문 로그를 임의로 치환하면 서버 기록과 달라질 수 있어 심볼 배지만 `BTC`로 표시하고 원문 본문은 유지합니다.
- 계좌/네트워크 설정 내부의 결제 자산 식별자(`commission_asset`, `quote_asset`) — 데이터 모델 값 자체는 `USDT`로 유지합니다.

---

## Implementation Spec

### 1. Core Formatting (`src/core/math/decimal.ts`)
- `formatSymbolDisplay(symbol: string): string`
  - 입력 문자열을 `trim().toUpperCase()`한 뒤:
    - `/USDT`로 끝나고 길이가 5보다 크면 끝 5글자 제거 (`ETH/USDT` → `ETH`).
    - `USDT`로 끝나고 길이가 4보다 크면 끝 4글자 제거 (`BTCUSDT` → `BTC`, `NVDAUSDT` → `NVDA`).
    - 그 외 비-USDT 페어(`BTC/USDC`, `ETHBTC` 등)나 짧은 문자열은 그대로 반환.
- `formatPrice(symbol: string, price: NumericLike): string`
  - `!isValidNumeric(price)` → `'-'`.
  - 유효 수치 → `'$' + addCommas(toDec(price).toFixed(decimals))` (음수가 들어올 경우 `-$...` 처리).
  - `#3`에서 호가창 행 / 차트 Y축 `$` 생략이 선택될 경우 `formatPriceRaw` 또는 옵션 `{ currency?: boolean }` 지원.
- `formatUsdt(value: NumericLike, decimals = 2): string` (`#2` 전체 통일 기준)
  - `!isValidNumeric(value)` → `'-'`.
  - `d.lt(0)` → `'-' + '$' + addCommas(d.abs().toFixed(decimals))`, 그 외 `'$' + addCommas(d.toFixed(decimals))`.
  - 프리셋 버튼 등 순수 숫자 포맷이 필요 없다면 프리셋 버튼도 `$1,000` 형태로 통일.
- `formatSignedUsdt(value: NumericLike, decimals = 2): string` (`#2` 전체 통일 기준)
  - `!isValidNumeric(value)` → `'-'`.
  - `d.gt(0)` → `+$${absFormatted}`
  - `d.lt(0)` → `-$${absFormatted}`
  - `d.eq(0)` → `$${absFormatted}`
- 비-USDT 자산(예: `BNB`) 표시용 경량 헬퍼 `formatSignedNumber(value: NumericLike, decimals = 2): string` (또는 `formatAssetSigned(value, asset, decimals)` / `formatAssetAmount(value, asset, decimals)`) 추가:
  - `asset.toUpperCase() === 'USDT'` (또는 미지정) → `$` 접두사 포맷.
  - 그 외 자산(`BNB` 등) → `±0.001200 BNB` / `0.0012 BNB`.

### 2. RollingNumber Compatibility (`src/components/ui/RollingNumber.tsx`)
- `parseComparableNumber(raw: string)`에서 `$` 기호도 제거하도록 수정:
  ```ts
  const cleaned = raw.replace(/[,\s+$]/g, '');
  ```
- 이유: `value`가 `$96,420.50`, `+$219.44`, `-$13.40`일 때 방향(`up` / `down`) 계산이 `NaN`이 되지 않도록 보장.

### 3. Screen-by-Screen Updates (trailing `USDT`/`USD` removal & unit updates)
- **`src/features/home/HomePage.tsx`**
  - 히어로 총 순손익: `<span className="zr-home-hero-unit">USDT</span>` 제거 (`RollingNumber`가 `+$219.44` 렌더).
  - 가용 잔고 / 실현 순손익 / 미실현 손익: ` USDT` 접미사 제거.
  - 보유 포지션 행 우측: `<span className="ds-type-caption2 ds-fg-tertiary">USDT</span>` 제거.
- **`src/features/trading-chart/SymbolDetailPage.tsx`**
  - TopBar sticky 가격: ` USDT` 제거 (`$3,412.80`).
  - 히어로 현재가: `<span className="ds-type-caption1 ds-fg-tertiary">USDT</span>` 제거 (`RollingNumber`가 `$3,412.80` 렌더).
  - 포지션 배지 / 카드 손익 / 캔들 마지막 종가 / 전략 요약 1유닛·마틴게일 예산: ` USDT` 제거.
  - (`#3` 채택 시) `addCandlestickSeries`에 `priceFormat: { type: 'custom', formatter: (p: number) => formatPrice(symbol, p) }` 적용.
- **`src/features/trading-chart/OrderbookView.tsx`**
  - 컬럼 헤더: `가격 (USDT)` → `가격 ($)`.
  - 각 호가 행 / 마크가 / 스프레드: `formatPrice` 결과(`$...`) 사용 (`#3`에 따라 조정).
- **`src/features/inflection/InflectionPage.tsx`**
  - (`#3` 채택 시) `scaleMode === 'price'`일 때 시리즈 `priceFormat`에 `$` 커스텀 포매터 적용 (`scaleMode === 'pct'`는 기존 `%` 유지).
- **`src/features/activity/ActivityHubPage.tsx`**
  - 기준 원금, 실질 자산, 총 순손익, 실현 손익, 수수료, 펀딩, 거래량, 종목별 손익, 전략 요약: ` USDT` 제거.
  - 기준 원금 설정 `TextField`: `unit="USDT"` → `unit="$"`.
- **`src/features/activity/AnalyticsPage.tsx`**
  - 총 순손익, 평균 순수익, 누적 수수료, 투입 마진, 종목별 손익: ` USDT` 제거.
- **`src/features/activity/FillsPage.tsx`**
  - 실현 순손익 합계, 체결별 순손익/실현손익: ` USDT` 제거.
  - 수수료 합계 라벨: `수수료 합계 (USDT)` → `수수료 합계 ($)`, 값에서 ` USDT` 제거 (`비-USDT 제외` 안내 유지).
  - 체결별 수수료: `commission_asset`이 `'USDT'`(또는 빈 값)이면 `$` 포맷, 비-USDT(`BNB` 등)이면 `${fill.commission} ${fill.commission_asset}` 유지.
- **`src/features/activity/IncomePage.tsx`**
  - 조회 수수료/펀딩비 합계: ` USDT` 제거.
  - 항목별 금액: `item.asset.toUpperCase() === 'USDT'`이면 `formatSignedUsdt(item.income, 6)` (`+$...`/`-$...`), 비-USDT이면 부호 포함 숫자 + `{item.asset}` 유지.
- **`src/features/activity/CyclesPage.tsx`**, **`PositionsHistoryPage.tsx`**
  - 실현 손익, 투입 마진, 순손익: ` USDT` 제거.
- **`src/features/activity/HealthPage.tsx`**
  - 가용 잔고: `{formatUsdt(balanceSnap.available_usd, 2)} USD` → `{formatUsdt(balanceSnap.available_usd, 2)}`.
- **`src/core/scope/ScopeSheet.tsx`**, **`src/features/settings/AccountsPage.tsx`**, **`src/features/settings/AccountNewWizardPage.tsx`**
  - 총 손익 / 가용 잔고: ` USDT` 제거.
- **`src/features/settings/StrategySettingsPage.tsx`**
  - 가용 잔고, 1유닛당 배정 금액, 1U, 마틴게일 예산: ` USDT` 제거.
  - 운용 자본 `TextField`: `unit="USDT"` → `unit="$"`, 오류 문구 `운용 자본을 $0보다 크게 입력해 주세요.`.
- **`src/features/markets/MarketsPage.tsx`**
  - 수동 종목 추가 helperText 문구 보완 (`BTC`, `ETH/USDT` 모두 허용 유지, 미리보기 `ETH (ETHUSDT)`).

### 4. Tests & Verification
- Unit tests 업데이트 및 신규 케이스 추가:
  - `src/core/__tests__/decimal.test.ts`: `formatSymbolDisplay` (`BTCUSDT` → `BTC`, `ETH/USDT` → `ETH`, `BTC/USDC` → `BTC/USDC`), `formatPrice` (`$96,420.50`), `formatUsdt` (`$13.40`), `formatSignedUsdt` (`+$13.40`, `-$13.40`, `$0.00`).
  - `src/components/ui/__tests__/phase3Components.test.tsx`: `RollingNumber`가 `$` 접두사가 포함된 값(`$100.00` → `$102.00`, `+$13.40` → `-$5.20`)에서 방향(`up`/`down`)을 올바르게 판정하는지 검증.
  - 기존 통합/페이지 테스트(`appIntegration.test.tsx`, `activity.test.tsx`, `home.test.tsx`, `markets.test.tsx`, `tradingChart.test.tsx`, `inflection.test.tsx`, `settings.test.tsx` 등) 기대 문자열 갱신.
- 검증 명령:
  - `npm run typecheck`
  - `npm test -- --run`
  - `npm run build`
  - `npm run check:tokens`
  - `impeccable detect --json src`
  - 내장 브라우저에서 `/`, `/markets`, `/markets/ETHUSDT`, `/activity`, `/settings/strategy` 실화면 확인.

---

## Technical Choices
| # | Choice | Answer | Why |
|---|---|---|---|
| 8 [confirmed by default] | `$` 접두사 삽입 위치 | `formatPrice`, `formatUsdt`, `formatSignedUsdt` 함수 내부에서 직접 `$` 포함 반환 (결측치 `'-'` 제외) | 15개 이상 페이지에 흩어진 호출부마다 수동으로 `$`를 붙이면 누락·불일치 위험이 크고, 포매터 단일 원천으로 관리해야 테스트·유지보수가 단순함 (`src/core/math/decimal.ts:79-98`). |
| 9 [confirmed by default] | `RollingNumber` 숫자 비교 파서 | `parseComparableNumber` 정규식에 `$` 제거 추가 (`raw.replace(/[,\s+$]/g, '')`) | `$`가 남아 있으면 `Number('$96420.50')`가 `NaN`이 되어 상승/하락 롤링 방향 판정이 깨짐 (`src/components/ui/RollingNumber.tsx:19`). |
| 10 [confirmed by default] | 비-USDT 자산 수수료/정산 포매팅 | `asset === 'USDT'`(또는 빈 값)일 때만 `$` 포맷, 그 외(`BNB` 등)는 숫자 + 원래 자산명 유지 | `FillsPage`의 비-USDT 수수료 `미확정` 로직(`src/features/activity/activityUtils.ts:233`)과 `IncomePage`의 다중 자산 레코드(`src/features/activity/IncomePage.tsx:166`) 의미를 보존. |
| 11 [confirmed by default] | `lightweight-charts` Y축 가격 포매터 | `#3` 채택 시 `priceFormat: { type: 'custom', formatter }`로 `formatPrice`와 동일 정밀도 + `$` 적용 | 캔들 차트와 변곡점 차트(가격 모드)가 화면 상단 시세·호가와 동일한 가격 형식을 유지 (`src/features/trading-chart/SymbolDetailPage.tsx:548`, `src/features/inflection/InflectionPage.tsx:1039`). |
| 12 [confirmed by default] | 내부 심볼 ID 및 원문 로그 보존 | API 요청/URL/스토리지 키(`BTCUSDT`)와 `LogsPage` `entry.message` 원문은 미변경 | 백엔드 계약과 감사 로그 무결성을 깨뜨리지 않고 프론트엔드 표시 계층만 안전하게 변경 (`src/core/math/decimal.ts:64-70`). |
