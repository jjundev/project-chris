# 0001. 클린룸 독자 디자인 시스템과 W3C DTCG 기반 무의존성 토큰 파이프라인

## Context
프로젝트는 토스의 단순함·사용자 중심 UX 철학을 참고한 디자인 토큰 및 UI/UX 가이드라인을 필요로 한다. 토스는 앱인토스 개발자센터를 통해 TDS Figma UI Kit과 일부 npm 패키지를 공개하고 있으나, 해당 UI Kit과 그래픽 자산은 앱인토스 미니앱 제작 전용으로 라이선스가 엄격히 제한되어 있으며, `Toss Product Sans` 폰트는 별도 배포되지 않는다. 또한 프로젝트는 초기(그린필드) 단계로 특정 CSS 프레임워크나 디자인 툴에 종속되지 않는 단일 원본(Single Source of Truth)이 필요하다.

## Decision
1. **클린룸 독자 설계**: 토스의 공개된 설계 원칙(Simplicity, Value first/Cost later, Easy to answer, 다크패턴 금지, 명확한 UX 라이팅, 접근성)만 개념적으로 차용하고, 모든 컬러·타이포그래피·아이콘·컴포넌트 규격은 독자 설계한다. 토스 고유 브랜드 컬러(`#0064FF`, `#3182F6`, `#202632`) 및 비배포 자산은 자동 검증 스크립트로 원천 배제한다.
2. **W3C DTCG 3계층 토큰 + 무의존성 빌드**: 토큰 원본을 W3C Design Tokens Community Group JSON(Primitive → Semantic Light/Dark → Component 3계층)으로 관리하고, 외부 빌드 도구 없이 Node.js ESM 스크립트(`build-tokens.mjs`, `verify-tokens.mjs`)로 CSS 변수(`--ds-*`), TypeScript 상수, 검증된 JSON을 생성한다.

## Alternatives Considered
- **TDS 공식 패키지(`@toss/tds-mobile`, Figma UI Kit) 직접 사용**: 초기 속도는 빠르지만 앱인토스 외 외부 프로젝트 사용 시 라이선스 위반 위험이 있으며, 독자 브랜드 아이덴티티를 구축하기 어렵다.
- **Tailwind CSS v4 `@theme` 또는 Style Dictionary 직접 채택**: Tailwind 전용으로 묶이면 비-Tailwind 웹/앱 환경이나 Figma Variables 연동이 번거로워지고, Style Dictionary는 초기 규모 대비 설정·의존성 오버헤드가 크다. W3C DTCG JSON을 원본으로 두면 추후 어느 도구로든 무손실 이식이 가능하다.

## Consequences
- **장점**: 저작권·라이선스 분쟁 위험이 없으며, 라이트/다크 테마 전환·브랜드 컬러 교체·WCAG AA 대비율 자동 검증이 단일 파이프라인에서 보장된다.
- **단점**: 토스 앱과 동일한 수준의 프로덕션 UI 컴포넌트 구현체까지는 포함되지 않으므로, 향후 앱 개발 단계에서 생성된 토큰을 소비하는 UI 컴포넌트를 별도로 구현해야 한다.
