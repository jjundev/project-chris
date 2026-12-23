# project-chris

단순함(Simplicity)과 사용자 중심 UX 철학에서 영감을 받아 클린룸으로 독자 설계한 **B2C 모바일 퍼스트 디자인 토큰 시스템 및 UI/UX·라이팅 가이드라인** 저장소입니다.

> 토스(Toss)의 원본 자산·상표·고유 컬러(`#0064FF`, `#3182F6`, `#202632`)·폰트(`Toss Product Sans`)·TDS 컴포넌트를 복제하지 않고, 공개된 UX 원칙만 참고해 모든 토큰과 문서를 독자적으로 설계했습니다.

## 구성

- **`design-system/tokens/`** — W3C DTCG JSON 3계층 토큰 원본
  - `primitive.tokens.json`: OKLCH + Hex 컬러 스케일(딥 인디고 블루 `#3653E6` 기준 + 쿨 뉴트럴), Pretendard 타이포그래피, 4px 여백 그리드, 라운드·그림자·모션
  - `semantic.light.tokens.json` / `semantic.dark.tokens.json`: 라이트·다크 100% 키 일치 시맨틱 토큰
  - `component.tokens.json`: 핵심 컴포넌트 10종 규격 토큰
- **`design-system/dist/`** — 자동 생성 산출물 (`tokens.css`, `tokens.ts`, `tokens.json`)
- **`design-system/scripts/`** — 무의존성 Node.js ESM 빌드 및 검증 스크립트 (`build-tokens.mjs`, `verify-tokens.mjs`)
- **`design-system/docs/`** — 가이드라인 문서
  - [DESIGN_GUIDELINES.md](./design-system/docs/DESIGN_GUIDELINES.md) — 6대 프로덕트 원칙, 다크패턴 방지 체크리스트, 레이아웃·컬러·접근성 기준
  - [UX_WRITING_GUIDE.md](./design-system/docs/UX_WRITING_GUIDE.md) — 부드러운 해요체 보이스 & 톤, 5대 가치, 8원칙 Before/After, Navigating Error 템플릿
  - [COMPONENT_SPECS.md](./design-system/docs/COMPONENT_SPECS.md) — 핵심 컴포넌트 10종 규격 명세
- **`design-system/preview/index.html`** — 빌드 없이 브라우저로 바로 열어 라이트/다크 전환, 글자 확대(100%~150%), 컴포넌트 10종을 확인하는 인터랙티브 프리뷰
- **`docs/`** — 설계 명세 및 ADR 기록

## 빌드 및 검증

```bash
cd design-system
npm run check
```

`npm run check`는 토큰 컴파일(`tokens.css`, `tokens.ts`, `tokens.json`)과 함께 라이트/다크 키 일치, WCAG 2.1 AA 대비율(52개 조합), 프리뷰 CSS 변수 참조, 외부 브랜드 HEX 미사용을 자동 검증합니다.
