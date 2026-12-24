# 0003. 프론트엔드 실백엔드 어댑터 및 2단계 쓰기 안전 가드

## Context
`project-chris` 프론트엔드는 기존 Zone Recovery 서버(`https://35.206.249.118.sslip.io`, FastAPI + nginx)에 직접 연결해 실제 거래소(Binance/Bybit DEMO 및 향후 LIVE) 계좌를 조회·제어해야 한다. 실서버 응답을 확인한 결과, CORS 미허용(동일 출처 정책), `GET /api/accounts` 배열 응답, `GET /api/accounts/{id}/market-marks` 경로 구조, `strategy_positions` 분리, `zone_width`/`individual_target`/`take_profit`의 소수(`0.045`)↔퍼센트(`4.5`) 단위 차이, 쓰기 페이로드 키(`secret`, `destination`, `is_favorite`, `/bot/stop`) 등 14개 이상의 계약 불일치가 존재한다.

## Decision
1. **프론트엔드 내부 Anti-Corruption Layer (`liveAdapter.ts`) + `MarksContext` 경로 직접 수정**:
   - 별도 BFF 서버를 두지 않고, 프론트엔드 전송 계층 내부에 순수 함수 기반 어댑터(`src/core/network/liveAdapter.ts`)를 두어 실서버 입출력을 정규화한다.
   - 단, `MarksContext.tsx`의 `/api/market-marks` 경로 누락(`accountId` 필요)은 어댑터 우회 대신 호출 경로 자체를 `/api/accounts/{id}/market-marks`로 직접 수정한다.
   - `api_batch1~3.json`에서 추출·비식별화한 실측 픽스처로 자동 계약 테스트를 유지하고, 전략 비율 변환은 `Decimal` 고정소수점 연산과 범위 검증(`0 < rate < 1`)을 강제한다.
2. **로컬 Vite 프록시 + 원본 nginx 정적 배포 호환성 유지**:
   - 로컬 개발/미리보기에서는 `vite.config.ts`(`server.proxy` + `preview.proxy`)가 `/api`(HTTP·WS·SSE)를 원본 서버로 프록시하며 `Origin`/`Referer` 재작성과 로컬 HTTP `Set-Cookie` 보정을 수행한다.
   - `dist/` 번들은 동일 출처 `/api/*`만 호출하므로 향후 원본 서버 nginx에 그대로 배포할 수 있다.
3. **프록시 + 번들 내장 2단계 쓰기 안전 가드 (`livePolicy.ts`)**:
   - 기본 `npm run dev`는 목업 모드를 유지하고, `npm run dev:live`는 기본적으로 **안전 조회 모드**로 실행해 `/api/auth/*` 외 모든 변경 요청을 프록시와 `httpClient` 양쪽에서 `403`으로 차단한다.
   - `npm run dev:live:write`(`VITE_LIVE_WRITES=true`)로 실행하면 `DEMO` 계좌 쓰기만 허용하고, `LIVE` 계좌 쓰기는 별도 플래그(`VITE_ALLOW_LIVE_TRADING_WRITES=true`) 없이는 번들 내부 가드에서 계속 차단한다.

## Alternatives Considered
- **별도 BFF(Cloudflare Worker / Node 프록시)에서 스키마 변환 수행**: 브라우저 코드를 단순화할 수 있지만 추가 배포 인프라가 필요하며 원본 서버 nginx 정적 배포 호환성을 잃는다.
- **어댑터 없이 `domain.ts`·목업·18개 화면 전체를 원본 서버 원시 스키마로 리팩터링**: 어댑터 계층을 없앨 수 있으나 기존 18개 화면과 85개 테스트를 광범위하게 다시 작성해야 하고 백엔드 변경에 UI가 직접 결합된다.
- **관리자 로그인 시 `DEMO`/`LIVE` 모든 쓰기를 즉시 허용**: 원래 사이트와 동일하지만, 소수↔퍼센트 변환·미실측 관리자 응답에서 오류가 발생할 경우 실제 자금에 즉시 영향이 가므로 2단계 명시적 잠금 해제를 채택했다.

## Consequences
- **장점**: 기존 18개 화면과 85개 목업 테스트를 건드리지 않고 실서버에 안전하게 연결할 수 있으며, `dist/`를 원본 nginx에 올려도 번들 내장 쓰기 가드와 어댑터가 그대로 작동한다.
- **단점**: 원본 백엔드 API 스키마가 변경될 때 `liveAdapter.ts`와 계약 테스트 픽스처를 함께 갱신해야 하며, 실거래 쓰기가 필요할 때는 명시적으로 환경변수를 켜야 한다.
