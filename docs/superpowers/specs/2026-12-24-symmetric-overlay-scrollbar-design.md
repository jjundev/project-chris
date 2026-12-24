데스크톱·모바일 모든 환경에서 우측 스크롤바가 레이아웃 폭을 차지해 좌우 대칭을 깨뜨리지 않도록 `scrollbar-gutter: stable`을 제거하고, 고정 폭 스크롤바 OS에서는 네이티브 바를 숨긴 뒤 평소에는 보이지 않는 초슬림 플로팅 오버레이 썸으로 대체한다.

## 요청 이해
| # | 요청하신 내용 | 반영 결과 |
|---|---|---|
| 1 | "앱에서 우측 스크롤바가 최대한 거슬리지 않고 좌우대칭을 깨뜨리지 않도록 하는 방법을 고안해봐." | 현재 `html`에 걸려 있는 우측 전용 여백(`scrollbar-gutter: stable`)을 없애 좌우 여백과 중앙 정렬(`margin: 0 auto`, 하단 플로팅 독)이 1px도 어긋나지 않게 하고, 고정 폭 스크롤바가 생기는 환경에서는 평소 보이지 않는 얇은 오버레이 썸으로 대체한다. |

## 말씀하지 않으셔서 제가 정한 항목   (확정 완료)
| # | 상황 | 제 선택 | 다른 선택지 |
|---|---|---|---|
| 2 **[confirmed]** | 고정 폭 스크롤바 환경(Windows·Linux·외장 마우스 연결 macOS 등)에서 세로 스크롤이 생길 때 | 고정 폭 스크롤바가 감지될 때(`sbw > 0`)만 네이티브 바를 숨기고 화면 우측 끝에 겹쳐 뜨는 초슬림 오버레이 썸을 표시한다. 이미 0px 오버레이인 환경(모바일·macOS 트랙패드)은 OS 기본 오버레이를 유지한다. | 모든 OS에서 네이티브를 숨기고 커스텀 오버레이 썸으로 통일 / 우측 바를 완전히 없애고 상단 헤더 하단에 2px 가로 진행선(대칭 헤어라인)만 표시 / CSS만으로 `scrollbar-gutter: stable both-edges` + 얇은 네이티브 바 유지 |
| 3 **[confirmed]** | 커스텀 오버레이 썸이 켜진 상태에서 스크롤을 멈추고 화면을 읽을 때 | 마지막 스크롤 후 약 0.9초 뒤 완전히 사라지고(투명도 0), 다시 스크롤하거나 마우스를 우측 끝(16px 영역)에 대면 4px→7px로 확장되며 나타나 드래그할 수 있다. | 아주 흐리게(투명도 약 15%) 상시 표시 / 스크롤할 때만 잠깐 보여주고 우측 호버·드래그는 빼기 |
| 4 **[confirmed]** | 바텀시트(`ScopeSheet`, `BotControlSheet`)나 셀렉트 드롭다운 내부 목록이 길어져 세로 스크롤이 생길 때 | 기존 가로 스크롤 영역(`.zr-scroll-x`, `.ds-tabs--scroll`)처럼 내부 스크롤바를 숨겨 시트·드롭다운 좌우 패딩 대칭을 유지한다 (휠·터치 스크롤 정상 동작). | 얇은 반투명 네이티브 스크롤바(`scrollbar-width: thin`) 표시 / 시트·드롭다운에도 커스텀 오버레이 썸 적용 |
| 5 **[confirmed by default]** | 모달(`Dialog`)이나 바텀시트(`BottomSheet`)가 열려 배경 스크롤이 잠겼을 때 | 커스텀 오버레이 썸을 즉시 숨기고 포인터 입력을 막아 시트 위로 비치거나 배경이 드래그되지 않게 한다. | 시트 뒤(`z-index` 아래)에 그대로 두기 |
| 6 **[confirmed by default]** | 콘텐츠가 화면 높이 안에 다 들어와 스크롤할 내용이 없을 때 | 오버레이 썸을 렌더링하지 않고 우측 끝 호버에도 반응하지 않는다. | 비활성 트랙 유지 |
| 7 **[confirmed by default]** | OS에서 '동작 줄이기(`prefers-reduced-motion`)'를 켠 상태일 때 | 썸의 페이드·너비 확장 애니메이션을 끄고 즉시 나타나고 사라지게 한다. | 짧은 페이드(100ms)만 유지 |

- **#2 참고:** '2px 가로 진행선(대칭 헤어라인)'을 고르면 우측 가장자리가 완전히 비어 시각적으로 가장 깔끔하지만, 긴 거래 기록/종목 목록에서 마우스로 스크롤바를 잡아 빠르게 이동하는 드래그 조작은 사라진다.

**따르는 기존 규칙:**
- 네이티브 문서 스크롤(`window.scrollY` / `window.scrollTo`) 유지 — 당겨서 새로고침(`src/app/usePullToRefresh.ts:35-38`), 하단 탭 재클릭 최상단 복귀(`src/app/AppShell.tsx:356-365`), 상단 바 스크롤 감지(`src/components/ui/TopBar.tsx:36`)가 모두 `window` 스크롤에 의존함.
- 라이트/다크 테마 양쪽 지원(`src/styles/global.css:362-432`) 및 기존 가로 스크롤바 숨김 규칙(`src/styles/global.css:697-702`, `src/components/ui/ui.css:757-763`).

**포함되지 않는 항목:**
- 차트 캔버스(Lightweight Charts) 내부의 줌·패닝 컨트롤 — 별도 캔버스 영역이라 앱 문서 스크롤바 범위에서 제외.
- OS 시스템 설정 자체(예: macOS '스크롤 막대 보기' 환경설정) 변경 — 웹 앱이 제어할 수 없는 영역.

### Lateral
| # | Technique | Candidates | Adopted / partly / rejected, and why |
|---|---|---|---|
| 2 | Concept Fan | 1) Adaptive Native-First Split (`sbw === 0`은 OS 네이티브 유지, `sbw > 0`만 커스텀 오버레이) <br> 2) Symmetric Progress Hairline (우측 바 제거 + 헤더 하단 2px 가로 진행선) <br> 3) Wide-Viewport Margin Absorption (넓은 화면에서만 외곽 여백에 `padding-left: var(--sbw)` 보정) | **1) Adopted:** 모바일·macOS 트랙패드의 0px 네이티브 오버레이 성능·일체감을 살리면서, 실제로 대칭을 깨뜨리는 고정 폭 스크롤바 환경(Windows·Linux·외장 마우스 macOS)만 정밀 대체함.<br>**2) Rejected (다른 선택지에 유지):** 우측을 완전히 비우는 장점이 크지만 긴 금융 원장·종목 목록에서 데스크톱 마우스 드래그 스크러빙을 잃어 기본안에서는 제외하고 #2 선택지로 제시.<br>**3) Rejected:** 고정 폭 스크롤바가 여전히 상시 노출되어 "최대한 거슬리지 않게" 요구와 어긋나고, `position: fixed` 바에도 별도 보정이 필요함. |

기술적 세부 선택 7건은 설계 파일에만 기록함: `docs/superpowers/specs/2026-12-24-symmetric-overlay-scrollbar-design.md`

---

## Implementation Spec

### Components & Files to Touch
1. **`src/app/scrollbarMetrics.ts`** (신규, 순수 유틸리티)
   - `measureNativeScrollbarWidth(): number` — 오프스크린 100×100 `overflow-y: scroll` 프로브로 `offsetWidth - clientWidth`를 측정해 반환 (SSR/jsdom 안전 가드 포함).
   - `computeOverlayThumbMetrics(input: { scrollTop: number; scrollHeight: number; clientHeight: number; trackHeight: number; minThumbHeight?: number }): { visible: boolean; height: number; top: number }` — 썸 높이(최소 `36px`)와 `translateY` 위치 계산 순수 함수.
   - `computeScrollTopFromTrackOffset(input: { pointerOffsetY: number; trackHeight: number; thumbHeight: number; maxScrollTop: number }): number` — 드래그 시 목표 `scrollTop` 역산 순수 함수.
2. **`src/app/OverlayScrollbar.tsx`** (신규)
   - `AppShell` 내부에 마운트되는 경량 컴포넌트.
   - 마운트 시 및 `resize` / `matchMedia('(pointer: fine)')` 변경 시 `measureNativeScrollbarWidth()`를 실행해 `sbw > 0`일 때 `document.documentElement.dataset.customScrollbar = 'true'` 설정 (언마운트 시 정리).
   - `sbw > 0`이고 `scrollHeight > clientHeight + 1`이며 `document.body.style.overflow !== 'hidden'`일 때만 우측 고정 트랙(`.zr-overlay-scrollbar`) 및 썸(`.zr-overlay-scrollbar-thumb`) 렌더링.
   - `window` `scroll`(`{ passive: true }`), `resize`, `ResizeObserver(document.documentElement)`, `MutationObserver(document.body, { attributes: true, attributeFilter: ['style'] })`를 구독하고 `requestAnimationFrame`으로 썸 위치/크기만 갱신.
   - 스크롤 발생 시 `visible = true`로 전환하고 900ms 디바운스 타이머 후 `visible = false`로 복귀 (트랙 호버 중이거나 드래그 중에는 타이머 일시 정지).
   - 썸 `onPointerDown`에서 `setPointerCapture` 후 수직 드래그로 `window.scrollTo({ top, behavior: 'auto' })` 수행; 트랙 빈 영역 클릭 시 해당 비율 위치로 점프.
3. **`src/app/AppShell.tsx`** (수정)
   - `<OverlayScrollbar />`를 `AppShell` 루트(`.zr-shell`)에 마운트.
4. **`src/styles/global.css`** (수정)
   - `html`에서 `scrollbar-gutter: stable;` 제거 (`src/styles/global.css:12`).
   - `html[data-custom-scrollbar='true']` 및 `html[data-custom-scrollbar='true'] body`에 `scrollbar-width: none;` + `::-webkit-scrollbar { display: none; width: 0; height: 0; }` 추가.
   - 라이트/다크 토큰(`--zr-scrollbar-thumb`, `--zr-scrollbar-thumb-active`) 및 `.zr-overlay-scrollbar`, `.zr-overlay-scrollbar-thumb`, `.zr-overlay-scrollbar--visible`, `.zr-overlay-scrollbar--dragging` 스타일 추가 (`prefers-reduced-motion: reduce` 대응 포함).
5. **`src/components/ui/ui.css`** (수정)
   - `.ds-sheet-body` (`src/components/ui/ui.css:434-438`)와 `.ds-select-popover` (`src/components/ui/ui.css:1218-1232`)에 `scrollbar-width: none;` + `::-webkit-scrollbar { display: none; }` 추가.
6. **`src/app/__tests__/overlayScrollbar.test.tsx`** (신규)
   - `computeOverlayThumbMetrics`, `computeScrollTopFromTrackOffset` 경계값 단위 테스트 (오버플로우 없음, 최소 썸 높이 `36px` 클램프, 최상단/최하단).
   - `sbw === 0`일 때 `data-custom-scrollbar` 미설정 및 썸 미렌더링 검증.
   - `sbw > 0`일 때 `data-custom-scrollbar="true"` 설정, 스크롤 시 노출 → 900ms 후 자동 숨김, `document.body.style.overflow = 'hidden'`(모달/시트 열림) 시 즉시 숨김, 포인터 드래그 시 `window.scrollTo` 호출 검증.

### Data Flow & Error Handling
- `window` 스크롤/리사이즈/DOM 높이 변화 → `requestAnimationFrame` 1회 예약 → `computeOverlayThumbMetrics` → 썸 인라인 스타일(`height`, `transform: translate3d(0, ${top}px, 0)`) 직접 반영 (React 리렌더 최소화).
- `ResizeObserver` 미지원 환경(구형 브라우저/일부 테스트 환경)에서는 가드(`typeof ResizeObserver === 'function'`)로 우아하게 폴백해 `window` `resize` + `scroll`만으로 동작.
- 드래그 도중 `pointercancel`이나 언마운트가 발생하면 `document.body.style.userSelect` 복구 및 타이머/rAF 정리.

### How to Test
- `npm test -- src/app/__tests__/overlayScrollbar.test.tsx src/app/__tests__/pullToRefresh.test.tsx src/routes/__tests__/appIntegration.test.tsx`
- `npm run build` (TypeScript + Vite 프로덕션 빌드 확인)
- 브라우저 수동 검증: macOS(트랙패드 `sbw === 0` vs 시스템 설정 '항상 보기' `sbw > 0`), 라이트/다크 테마 전환, 바텀시트/다이얼로그 열림 시 숨김, 짧은 페이지 vs 긴 페이지.

---

## Technical Choices

| # | Choice | Answer | Why |
|---|---|---|---|
| 8 | 고정 폭 스크롤바(`sbw`) 감지 방식 | 100×100 오프스크린 `overflow-y: scroll` 프로브 요소로 `offsetWidth - clientWidth` 측정, `resize`·`matchMedia('(pointer: fine)')` 변화 시 재측정 | CSS 미디어 쿼리만으로는 macOS 외장 마우스 연결이나 '스크롤 막대 항상 보기' 설정을 구분할 수 없어 실측이 가장 정확함. |
| 9 | 네이티브 스크롤바 숨김 조건 및 기존 `scrollbar-gutter` 처리 | `src/styles/global.css:12`의 `scrollbar-gutter: stable`을 무조건 제거하고, `html[data-custom-scrollbar='true']`일 때만 `scrollbar-width: none` + `::-webkit-scrollbar { display: none }` 적용 | `scrollbar-gutter: stable` 자체가 우측 비대칭의 직접 원인이며, `sbw === 0` 환경에서는 네이티브 오버레이를 유지해야 함. |
| 10 | 오버레이 썸 레이어(`z-index`) 및 위치·크기 | `position: fixed; top: 0; right: 0; bottom: 0; width: 16px; z-index: 25`, 썸은 우측 3px 여백에 너비 4px(호버/드래그 시 7px)·최소 높이 36px, 위치는 `translate3d(0, top, 0)` | `.zr-shell-header`(`z-index: 30`, `global.css:191`) 및 `.zr-bottom-nav`(`z-index: 30`, `global.css:439`), 시트/모달보다 아래에 두어 UI를 가리지 않으면서 GPU 합성만으로 60fps 유지. |
| 11 | 썸 색상 토큰 | 라이트: `rgba(21, 24, 33, 0.24)` / 활성 `0.44`, 다크: `rgba(247, 248, 250, 0.26)` / 활성 `0.48` (`--zr-scrollbar-thumb`, `--zr-scrollbar-thumb-active`) | 기존 캔버스 배경(`#ffffff` / `#10131a`)과 전경색(`#151821` / `#f7f8fa`) 대비에서 시선을 빼앗지 않으면서 호버·드래그 시 명확한 피드백 제공. |
| 12 | 드래그 스크러빙 구현 | `setPointerCapture`로 포인터 추적, 이동량을 `scrollHeight - clientHeight`에 선형 매핑해 `window.scrollTo({ top, behavior: 'auto' })` 호출, 드래그 중 `body` 텍스트 선택 차단 | 마우스·펜·터치 포인터를 단일 API로 처리하고 커서가 트랙 밖으로 벗어나도 끊김 없이 드래그 가능. |
| 13 | 동적 높이·모달 잠금 감지 | `ResizeObserver(document.documentElement)` + `MutationObserver(document.body, attributeFilter: ['style'])` | 라우트 전환·비동기 리스트 로딩 시 썸 비율을 즉시 보정하고, `BottomSheet.tsx:102`·`Dialog.tsx:96`의 `document.body.style.overflow = 'hidden'`을 컴포넌트 결합 없이 감지. |
| 14 | 접근성 처리 | 커스텀 오버레이 썸 컨테이너에 `aria-hidden="true"` 지정 | 문서 네이티브 스크롤(키보드 화살표·PageUp/Down·Space, 스크린리더 탐색)이 그대로 유지되므로 중복 보조기기 노출을 방지. |
