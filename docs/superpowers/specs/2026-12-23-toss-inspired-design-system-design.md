토스의 단순함·사용자 중심 UX 철학만 차용해 저작권 이슈 없는 독자적인 디자인 토큰(JSON/CSS/TS)과 UI/UX·라이팅 가이드라인을 이 프로젝트의 디자이너·개발자용으로 구축합니다.

## 요청하신 내용 정리
| # | 요청하신 내용 | 만들어질 결과 | 상태 |
|---|---|---|---|
| 1 | "토스 철학을 참고한 ... 가이드라인" | 단순함·`Value first, Cost later`·`Easy to answer`·다크패턴 금지·에러 내비게이션·접근성 원칙을 프로젝트용 문서(`DESIGN_GUIDELINES.md`, `UX_WRITING_GUIDE.md`, `COMPONENT_SPECS.md`)로 정리해, 화면 설계와 문구 작성 시 바로 체크리스트로 쓰게 됩니다. | **[confirmed]** |
| 2 | "독자적인 디자인 토큰" | 토스 원본 자산·컬러(`#0064FF`)·폰트를 복제하지 않고, 독자적인 컬러·타이포·여백·라운드·그림자·모션 값을 단일 원본 파일과 바로 적용 가능한 코드(`tokens.css`, `tokens.ts`) 및 브라우저 확인용 프리뷰(`preview.html`)로 생성합니다. | **[confirmed]** |

## 말씀하지 않으셔서 제가 정한 항목   (❓ 확인 필요)
| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 3 ❓ | 가이드라인과 컴포넌트의 정보 밀도를 어떤 제품 기준으로 맞출지 정할 때 | **B2C 모바일 중심 일반 서비스** (화면당 1개 핵심 행동, 넉넉한 여백, 하단 CTA·바텀시트 중심) | B2B SaaS·대시보드(고밀도 테이블·사이드바) / B2C·B2B 범용 하이브리드 | **[confirmed]** |
| 4 ❓ | 생성된 토큰을 어떤 개발·디자인 환경에서 바로 불러다 쓸지 정할 때 | **모바일 퍼스트 반응형 웹** (W3C DTCG JSON 원본 + CSS 변수 + TypeScript 상수) | Tailwind CSS v4 `@theme` 중심 / React Native·네이티브 앱(`dp`/`pt`) / Figma Tokens Studio JSON 중심 | **[confirmed]** |
| 5 ❓ | 토스 블루(`#0064FF`)를 대신할 독자 브랜드 대표 색상을 정할 때 | **딥 인디고 블루 계열** (OKLCH 기반 독자 스케일, 기준색 `#3653E6` 계열 + 뉴트럴 쿨 그레이) | 에메랄드·딥그린 계열 / 딥바이올렛 계열 / 모노크롬(블랙 포인트) / 이미 정해진 브랜드 컬러 사용 | **[confirmed]** |
| 6 ❓ | UX 라이팅 가이드의 기본 말투(보이스 & 톤)를 정할 때 | **부드러운 해요체 조력자 톤** ("다시 확인해 주세요" 대신 "카드 번호를 한 번 더 확인해 주세요") | 격식 있는 합쇼체(B2B·공식) / 더 캐주얼한 친근체 / 영문 기본(글로벌) | **[confirmed]** |
| 7 ❓ | 테마 전환(다크 모드) 토큰을 처음부터 같이 설계할지 정할 때 | **라이트 + 다크 모드 동시 지원** (`[data-theme="dark"]` 및 OS 설정 자동 대응) | 라이트 모드 단독 우선 구축 | **[confirmed]** |
| 8 ❓ | 배포 불가인 `Toss Product Sans` 대신 기본 한글·영문 폰트를 정할 때 | **Pretendard Variable** (OFL 무료 상업 라이선스, 숫자 폭 고정 지원) + OS 시스템 폰트 폴백 | Wanted Sans / SUIT / Noto Sans KR + Inter / 웹폰트 없이 OS 시스템 폰트만 사용 | **[confirmed]** |
| 9 | 50~900 컬러 단계의 밝기 균형을 맞출 때 | **OKLCH 색공간**으로 같은 단계의 체감 명도를 균일하게 맞추고 구형 브라우저용 Hex 폴백을 함께 생성 | 일반 HSL/Hex 수동 팔레트 | **[confirmed]** |
| 10 | 토큰을 어떤 계층으로 나눌지 정할 때 | **3계층(Primitive → Semantic → Component)**으로 분리해 브랜드 컬러나 테마를 바꿔도 컴포넌트 코드를 고치지 않게 설계 | 2계층(Primitive + Semantic) / 단일 플랫 변수 | **[confirmed]** |
| 11 | 가이드에 포함할 컴포넌트 명세 범위를 정할 때 | 실무 빈도가 가장 높은 **핵심 10종**(Button, TextField, ListRow, Card, BottomSheet, Dialog, Toast, Badge, Tab, TopBar)의 상태·여백·최악 케이스(긴 텍스트/에러)·접근성 규격 수록 | 파운데이션 토큰만 제공하고 컴포넌트 명세 제외 / 30종 이상 전체 카탈로그 | **[confirmed]** |
| 12 | 만든 토큰과 컴포넌트를 눈으로 검수할 때 | 별도 빌드 도구 없이 브라우저에서 바로 열어 컬러·타이포·간격·컴포넌트·다크모드를 확인하는 **`preview.html` 1파일**을 함께 생성 | Markdown 문서와 토큰 파일만 제공 / Storybook 환경 세팅 | **[confirmed]** |
| 13 | 대비율·터치 영역 등 접근성 통과 기준을 정할 때 | **WCAG 2.1 AA**(일반 텍스트 4.5:1, 큰 텍스트·UI 3:1), 최소 터치 영역 `44×44px`, 폰트 확대 대응을 필수 기준으로 강제 | WCAG AAA 엄격 기준 / 최소 기준만 느슨하게 적용 | **[confirmed]** |
| 14 | 가이드라인에서 권장할 아이콘·이모지 자산을 정할 때 | **Lucide(MIT 무료)** 선형 아이콘 + 필요 시 **2D 토스페이스**(출처 표기 조건) 조합 권장, 토스 3D·TDS 원본 아이콘은 사용 금지 명시 | Phosphor / Heroicons / 자체 커스텀 SVG 세트 제작 | **[confirmed]** |

- **#3**: B2C 모바일 중심과 B2B 대시보드는 여백·타이포 스케일·핵심 컴포넌트(바텀시트 vs 데이터 테이블) 구조가 완전히 달라집니다.
- **#4**: 웹(`rem`/`px`, CSS 변수)과 네이티브(`dp`/`pt`)·Tailwind v4는 빌드 파이프라인과 출력 파일 형태가 바뀝니다.
- **#5**: 브랜드 메인 컬러는 모든 버튼·링크·포커스 링·배지·예시 화면의 기준이 되므로 기존 브랜드 색상이 있다면 지금 정하는 것이 가장 싸게 먹힙니다.

**포함되지 않는 항목:**
- 실제 React/Vue 프로덕션 UI 컴포넌트 패키지 구현 — 먼저 토큰과 규격을 확정한 뒤 별도 작업으로 진행해야 재작업을 줄일 수 있습니다.
- Figma `.fig` 바이너리 파일 자동 생성 — 비공개 바이너리 포맷이므로, 대신 Figma Variables / Tokens Studio에서 바로 가져올 수 있는 W3C JSON 토큰을 제공합니다.
- 토스 고유 상표·자산(TDS 원본, Toss Blue `#0064FF`, Toss Product Sans, 3D 토스페이스) — 저작권·라이선스 분쟁을 원천 차단하기 위해 원칙만 차용하고 모든 수치와 자산은 독자 설계합니다.

8개의 기술적 선택은 문서에만 기록했습니다: `docs/superpowers/specs/2026-12-23-toss-inspired-design-system-design.md`

---

## Implementation Spec

### 1. Directory & File Layout
All artifacts live under `design-system/` at the repository root:

```text
design-system/
├── package.json                       # Minimal ESM scripts: build, verify
├── tokens/
│   ├── primitive.tokens.json          # Tier 1: raw OKLCH+Hex ramps, typography, spacing, radius, shadow, motion
│   ├── semantic.light.tokens.json     # Tier 2: light theme semantic aliases (surface, fg, border, accent, status)
│   ├── semantic.dark.tokens.json      # Tier 2: dark theme semantic aliases
│   └── component.tokens.json          # Tier 3: component-level tokens for 10 core components
├── scripts/
│   ├── build-tokens.mjs               # Compiles tokens/*.tokens.json -> dist/{tokens.css,tokens.ts,tokens.json}
│   └── verify-tokens.mjs              # Validates schema, references, WCAG AA contrast, and Toss IP exclusions
├── dist/                              # Generated outputs (committed or reproducible via `npm run build`)
│   ├── tokens.css                     # :root (light), [data-theme="dark"], @media (prefers-color-scheme: dark)
│   ├── tokens.ts                      # Typed TS object + CSS var map (`as const`)
│   └── tokens.json                    # Resolved flat + grouped JSON for tooling/Figma import
├── docs/
│   ├── DESIGN_GUIDELINES.md           # Philosophy, 6 product principles, anti-dark-pattern checklist, layout & a11y rules
│   ├── UX_WRITING_GUIDE.md            # 5 core values, 8 writing rules, Navigating Error templates, Before/After examples
│   └── COMPONENT_SPECS.md             # Anatomy, states, spacing, worst-case overflow, a11y specs for 10 core components
└── preview/
    └── index.html                     # Zero-build interactive token & component specimen (light/dark toggle, font scale test)
```

### 2. Token Schema & Interfaces

#### Input Format (W3C DTCG JSON)
Every leaf token follows W3C DTCG conventions:
```json
{
  "color": {
    "brand": {
      "500": {
        "$type": "color",
        "$value": "#3653e6",
        "$extensions": {
          "oklch": "oklch(0.54 0.21 268)"
        },
        "$description": "Primary interactive brand color (light theme baseline)"
      }
    }
  }
}
```
Semantic and component tokens reference earlier tiers via `{path.to.token}` alias syntax:
```json
{
  "surface": {
    "canvas": { "$type": "color", "$value": "{color.neutral.0}" },
    "subtle": { "$type": "color", "$value": "{color.neutral.50}" }
  }
}
```

#### Core Token Groups
1. **Color Primitives (`primitive.tokens.json`)**:
   - `neutral`: `0` (`#ffffff`), `50`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900`, `950` (cool-tinted neutral ramp calibrated in OKLCH; deliberately distinct from TDS hex values).
   - `brand`: `50`–`900` (original Deep Indigo Blue ramp anchored at `500` / `600`, strictly excluding `#0064FF` and `#3182F6`).
   - `status`: `success` (emerald), `warning` (amber), `danger` (crimson), `info` (sky/slate) — each with `50`, `100`, `500`, `600`, `700` stops.
   - `alpha`: `scrim` (modal backdrop), `hover`, `pressed`, `divider` opacity steps for light & dark surfaces.
2. **Semantic Colors (`semantic.light.tokens.json`, `semantic.dark.tokens.json`)**:
   - `bg`: `canvas`, `subtle`, `elevated`, `inverse`, `brandSubtle`, `dangerSubtle`, `warningSubtle`, `successSubtle`.
   - `fg`: `primary`, `secondary`, `tertiary`, `disabled`, `inverse`, `brand`, `danger`, `warning`, `success`.
   - `border`: `subtle`, `default`, `strong`, `focus`, `danger`.
   - `interactive`: `primaryDefault`, `primaryHover`, `primaryActive`, `primaryDisabled`, `secondaryDefault`, `secondaryHover`, `dangerDefault`.
3. **Typography (`primitive.tokens.json`)**:
   - Scale: `display` (`2rem` / `1.25`), `t1` (`1.625rem` / `1.3`), `t2` (`1.375rem` / `1.35`), `t3` (`1.1875rem` / `1.4`), `t4` (`1.0625rem` / `1.45`), `body1` (`1rem` / `1.5`), `body2` (`0.9375rem` / `1.5`), `caption1` (`0.8125rem` / `1.45`), `caption2` (`0.75rem` / `1.4`).
   - Weights: `regular (400)`, `medium (500)`, `semibold (600)`, `bold (700)`.
   - Font stack: `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif`.
   - Numeric utility rule: `font-variant-numeric: tabular-nums` for amounts, percentages, timers, and counters.
4. **Spacing, Radius, Elevation, Motion (`primitive.tokens.json`)**:
   - Spacing (`--ds-space-*`): `0`, `0.5 (2px)`, `1 (4px)`, `1.5 (6px)`, `2 (8px)`, `3 (12px)`, `4 (16px)`, `5 (20px)`, `6 (24px)`, `8 (32px)`, `10 (40px)`, `12 (48px)`, `16 (64px)`.
   - Radius (`--ds-radius-*`): `none (0)`, `xs (6px)`, `sm (8px)`, `md (12px)`, `lg (16px)`, `xl (24px)`, `full (9999px)`.
   - Elevation (`--ds-shadow-*`): `none`, `sm`, `md`, `lg` (plus dark-mode border-luminance compensation).
   - Motion (`--ds-duration-*`, `--ds-ease-*`): `fast (120ms)`, `normal (220ms)`, `slow (360ms)`; `standard (cubic-bezier(0.2, 0, 0, 1))`, `decelerate (cubic-bezier(0, 0, 0.2, 1))`, `accelerate (cubic-bezier(0.4, 0, 1, 1))`.

#### Generated Output Interfaces
- **`dist/tokens.css`**:
  - `:root` with all primitive, light semantic, and component `--ds-*` variables, plus `@supports (color: oklch(0 0 0))` progressive enhancement block where OKLCH extensions are present.
  - `[data-theme="dark"]` and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }` overriding semantic tokens.
  - `@media (prefers-reduced-motion: reduce)` clamping motion durations to `0.01ms`.
- **`dist/tokens.ts`**:
  - `export const tokens = { ... } as const;` (resolved values for light/dark)
  - `export const cssVars = { ... } as const;` (typed `'var(--ds-...)'` references)
  - `export type TokenTheme = 'light' | 'dark';`

### 3. Data Flow & Error Handling
```text
tokens/*.tokens.json
  ──▶ scripts/build-tokens.mjs
        1. Parse JSON & validate required `$type` / `$value` fields
        2. Resolve `{alias}` references with cycle detection
        3. Emit dist/tokens.css, dist/tokens.ts, dist/tokens.json
  ──▶ scripts/verify-tokens.mjs
        1. Verify zero unresolved aliases and zero circular references
        2. Verify light & dark key parity between semantic.light and semantic.dark
        3. Compute WCAG 2.1 contrast ratios for all defined fg/bg pairs (fail if < 4.5:1 normal text or < 3.0:1 large/UI)
        4. Assert forbidden Toss proprietary hex codes (`#0064ff`, `#3182f6`, `#202632`) and brand names do not appear in token values
```
- **Error Handling**: Both `build-tokens.mjs` and `verify-tokens.mjs` fail fast with non-zero exit codes, printing the exact token path, offending value, and remediation hint (e.g., `FAIL [dark] fg.secondary on bg.canvas: contrast 3.92:1 < 4.5:1`). No partial/corrupt `dist/` files are written if validation fails (atomic write via in-memory buffer generation before disk write).

### 4. Documentation Deliverables
1. **`docs/DESIGN_GUIDELINES.md`**:
   - Core philosophy adapted from Toss's publicly shared principles (Simplicity, Value First / Cost Later, Easy to Answer, Just One Best Choice, Product Ethics / Anti-Dark-Pattern checklist, Universal & Senior-Friendly UX).
   - Layout rhythm (screen-level 1 primary CTA rule, 20–24px horizontal page gutter on mobile, vertical section grouping, thumb-zone placement).
   - Color & typography usage do's and don'ts, plus dark-mode elevation rules.
   - Accessibility checklist (contrast, 44px touch targets, logical focus/reading order, dynamic type resilience).
2. **`docs/UX_WRITING_GUIDE.md`**:
   - 5 Core Values (Clear, Concise, Warm/Polite, Respectful, Empathetic) and 8 actionable writing rules with concrete Korean Before/After examples.
   - "Navigating Error" 6-rule framework and copy templates (inline validation, network failure, empty state, destructive confirmation).
   - CTA button labeling rules (verb + concrete outcome, avoiding ambiguous "확인/취소").
3. **`docs/COMPONENT_SPECS.md`**:
   - 10 core components: `Button`, `TextField`, `ListRow`, `Card`, `BottomSheet`, `Dialog`, `Toast`, `Badge`, `Tab`, `TopBar`.
   - Standardized spec reading order for each component: (1) Purpose & When to Use, (2) Anatomy & Token Mapping, (3) Variants & Interactive States, (4) Worst-Case & Edge Rules (2-line wrapping, truncation, empty/error states), (5) Accessibility & Keyboard/Screen-Reader Rules.

### 5. Interactive Preview (`preview/index.html`)
- Single standalone HTML file importing `../dist/tokens.css` (works via `file://` or any static server with zero build tools).
- Displays:
  - Light / Dark theme switcher & OS font-size scale slider (`100%`–`150%`) to visually verify Dynamic Type resilience.
  - Color swatches with live contrast badges (`AA` / `AAA`) and copy-on-click CSS variable names.
  - Typography specimen (Korean + English + `tabular-nums` financial numbers).
  - Spacing, radius, shadow, and motion interactive demos.
  - Visual specimens of all 10 core components demonstrating default, hover, focus, error, and disabled states.

### 6. How to Test
1. Run `node design-system/scripts/build-tokens.mjs` — confirm exit code `0` and generation of `dist/tokens.css`, `dist/tokens.ts`, `dist/tokens.json`.
2. Run `node design-system/scripts/verify-tokens.mjs` — confirm exit code `0`:
   - 100% schema validity and alias resolution.
   - Exact key parity between `semantic.light.tokens.json` and `semantic.dark.tokens.json`.
   - All required text/surface contrast pairs ≥ `4.5:1` and UI/large pairs ≥ `3.0:1` in both themes.
   - Zero forbidden Toss brand hex collisions.
3. Open `design-system/preview/index.html` in a browser — visually verify light/dark switching, font scaling (`150%`), contrast badges, and zero layout overflow on mobile (`375px`) and desktop (`1280px`) viewports.

---

## Technical Choices (Not Shown in Chat)
| # | Choice | Answer | Why | Status |
|---|---|---|---|---|
| 15 | 디렉터리 구조 | `design-system/{tokens,scripts,dist,docs,preview}`로 단일 모듈화 | 빈 워크스페이스에서 향후 앱 코드(`src/`)와 충돌하지 않고 독립 패키지처럼 관리·이전하기 쉬움 | **[confirmed by default]** |
| 16 | 토큰 원본 포맷 | W3C DTCG JSON (`$value`, `$type`, `$description`, `$extensions`) | 산업 표준 포맷이라 Figma Variables, Tokens Studio, Style Dictionary 등 외부 도구로 손실 없이 이식 가능 | **[confirmed by default]** |
| 17 | 토큰 빌드 방식 | 외부 npm 의존성 없는 Node.js ESM 스크립트 (`build-tokens.mjs`) | 설치·버전 충돌 없이 `node`만으로 즉시 실행 가능하며, 향후 Style Dictionary로 교체하기도 쉬움 | **[confirmed by default]** |
| 18 | CSS 변수 접두사 | `--ds-*` (예: `--ds-color-bg-canvas`, `--ds-space-4`) | 타 라이브러리(Tailwind, Radix 등) 변수와 충돌을 피하고 디자인 시스템 소유 토큰임을 명확히 구분 | **[confirmed by default]** |
| 19 | 여백 및 레이아웃 그리드 | 4px 기본 그리드 + 2px 미세 스텝(`0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64px`) | 모바일·웹 화면에서 8px 리듬과 세밀한 컴포넌트 내부 패딩(6px/12px)을 모두 일관되게 표현 가능 | **[confirmed by default]** |
| 20 | 타이포그래피 단위 및 숫자 규칙 | `rem` 단위(16px 루트 기준) + 금액·수치 영역 `font-variant-numeric: tabular-nums` | 사용자 브라우저 폰트 확대 설정(접근성)에 자동 대응하고, 숫자 변동 시 레이아웃 흔들림 방지 | **[confirmed by default]** |
| 21 | 모션 및 저감 모드 대응 | 3단계 duration(`120/220/360ms`) + `prefers-reduced-motion: reduce` 자동 비활성화 | 토스식 경쾌한 피드백을 구현하면서도 전정기관 민감 사용자의 접근성 요구를 기본 준수 | **[confirmed by default]** |
| 22 | 자동 검증 스크립트 | `verify-tokens.mjs`로 스키마·별칭 참조·라이트/다크 키 일치·WCAG AA 대비율·토스 고유 HEX 미사용 자동 검증 | 문서와 토큰이 어긋나거나 대비율이 깨지는 실수를 코드 수준에서 차단하고, 저작권 안전성을 자동 확인 | **[confirmed by default]** |
