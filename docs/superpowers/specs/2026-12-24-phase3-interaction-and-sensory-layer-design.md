# 3단계: 인터랙션·감각 레이어 설계

`Zone Recovery` 웹 앱을 사용하는 게스트와 관리자 모두를 위해 차트 캔들·피벗 클릭 헬퍼 말풍선, 실시간 숫자 슬롯머신 롤링·플래시, 절제된 화면·시트 전환 애니메이션, 그리고 모바일을 고려한 소리·진동 피드백 레이어를 일관된 환경설정 체계와 함께 구축하는 3단계 설계입니다.

## 요청을 이렇게 이해했습니다

| # | 요청하신 내용 | 실제 반영 결과 |
|---|---|---|
| 1 | "그래프에서 각 점을 클릭했을 때 헬퍼 말풍선 등을 표시해주면 좋을듯(설정에서 켜고 끌 수 있게)" | 트레이딩 차트(`/markets/:symbol`)와 변곡점 비교 차트(`/inflection`)에서 캔들·체결 마커·피벗(`H`/`L`)을 클릭·탭하면 해당 시점의 상세 수치를 담은 헬퍼 말풍선이 표시되고, `관리` 화면의 토글로 언제든 켜고 끌 수 있습니다. |
| 2 | "실시간으로 바뀌는 숫자들(슬롯머신 이펙트 추가)" | 실시간 시세·손익이 바뀔 때 핵심 대표 숫자가 세로 슬롯머신처럼 부드럽게 굴러가며 바뀌고, 밀집 목록의 가격·손익은 방향(상승/하락)에 맞춰 짧은 컬러 플래시로 변동을 직관적으로 보여줍니다. |
| 3 | "전환 애니메이션을 추가" | 화면·탭 전환, 바텀시트·다이얼로그·토스트의 열기/닫기, 탭 인디케이터 이동, 즐겨찾기·관심 아이콘 토글에 150~200ms의 절제된 GPU 전환 모션이 적용됩니다. |
| 4 | "소리 및 진동 효과 추가(모바일 대비)" | 봇 제어·긴급청산·오류·저장 완료·주요 탭 조작 시 Web Audio API 경량 합성 사운드와 모바일 진동(`navigator.vibrate`)이 우선순위 규칙에 따라 동작하며, `관리` 화면에서 소리·진동을 각각 켜고 끌 수 있습니다. |

## 말씀하지 않으셔서 제가 정한 것 (❓는 확인이 필요합니다)

| # | 상황 | 제 선택 | 다른 선택지 | 상태 |
|---|---|---|---|---|
| 5 | 트레이딩·변곡점 차트에서 캔들이나 피벗 점을 클릭했을 때 말풍선이 뜨는 위치와 닫힘 방식 | 데스크톱·모바일 공통으로 차트 카드 상단 영역에 말풍선을 고정하고, 말풍선 꼬리와 세로 점선 스템이 클릭한 봉의 X좌표를 따라갑니다(팬·줌 시 자동 추적, 화면 밖으로 벗어나면 자동 닫힘). 캔들을 가리지 않고 드래그 제스처가 차트로 통과되며 `×`·빈 영역 클릭·`Esc`로 닫힙니다. 기본값은 **켜짐(ON)**입니다. | 데스크톱은 클릭한 봉 옆 플로팅 말풍선 + 모바일만 상단 고정 바 분리 / 호버 시 실시간 따라다니는 툴팁 + 클릭 시 고정 / 클릭 시 최소 가격 필만 띄우고 펼치기 버튼으로 상세 확장 | `[confirmed]` |
| 6 | 실시간 숫자가 1~4초마다 바뀔 때 슬롯머신 롤링 이펙트를 적용하는 범위 | **핵심 대표 숫자 2곳**(홈 `총 손익` Hero, 종목 상세 상단 `현재가` Hero)에만 자릿수별 세로 슬롯머신 롤링(`220ms`, 빠른 연속 갱신은 최신값으로 병합)을 적용하고, 동시에 여러 줄이 바뀌는 **종목 목록·홈 보유 포지션 손익·호가창**은 `250ms` 상승(초록)/하락(빨강) 배경 플래시 틴트만 적용합니다. | 종목 목록·보유 포지션까지 모든 실시간 가격에 슬롯머신 적용 / 슬롯머신 없이 전체 화면 컬러 플래시로 통일 / 의미 있는 변동(손익 임계치·체결 발생)일 때만 롤링 | `[confirmed]` |
| 7 | 소리·진동 피드백의 초기 기본값과 울리는 이벤트 범위 | **소리는 기본 OFF**, **진동은 지원 기기(Android) 기본 ON**(iOS Safari는 미지원 안내 표시 + 긴급/오류 시 미세 시각 펄스 대체)으로 둡니다. 우선순위 큐(`P0` 긴급청산·오류 > `P1` 봇 제어·저장 완료·체결 감지 > `P2` 즐겨찾기·탭/스위치 탭)로 겹침을 막으며, 설정에서 소리를 켤 때 즉시 짧은 미리보기 차임으로 오디오를 활성화합니다. | 소리·진동 모두 기본 OFF(완전 옵트인) / P0~P1(봇 제어·긴급청산·체결·오류)에만 울리고 일반 버튼·탭 클릭은 무음 / 개별 스위치 대신 프리셋 3단계(`조용한 집중` / `기본` / `생생한 피드백`)로 통합 제어 | `[confirmed]` |
| 8 | 화면 이동·모달·탭 전환 애니메이션의 범위와 모바일 제스처 | GPU 속성(`transform`·`opacity`)만 사용해 ① 라우트/탭 전환 `160ms` 페이드+미세 상승(`6px`), ② `BottomSheet`·`Dialog`·`Toast` 열기/닫기 양방향 애니메이션(`180ms`), ③ 모바일 `BottomSheet` 상단 핸들 아래로 스와이프 닫기, ④ `Tab`·세그먼트 슬라이딩 인디케이터, ⑤ 즐겨찾기·관심 아이콘 스프링 스케일을 적용합니다. | 시트·다이얼로그·탭 인디케이터만 적용하고 라우트 이동은 즉시 전환 유지 / 모바일 상세 진입 시 좌우 슬라이드 전환까지 추가 | `[confirmed]` |
| 9 | `관리`(`/settings`) 화면의 설정 배치와 게스트 사용 권한 | `화면 테마` 카드 아래에 **`화면·반응 설정`** 카드를 추가해 4개 토글(`차트 클릭 헬퍼 말풍선`, `실시간 숫자 모션`, `효과음`, `진동 (모바일)`)을 배치합니다. 브라우저 로컬(`localStorage`)에만 저장되는 개인 기기 설정이므로 **게스트·관리자 모두** 변경할 수 있고 로그아웃해도 유지됩니다. | 프리셋 1개(`조용한 집중/기본/생생한 피드백`) + 차트 말풍선 토글 2개만 노출 / 게스트는 차트 말풍선만 허용하고 반응 설정은 숨김 | `[confirmed]` |
| 10 | 트레이딩 차트(`/markets/:symbol`)에서 캔들·체결 마커를 클릭했을 때 말풍선 내용 | 클릭한 봉의 **KST 시각 · OHLC(시/고/저/종) · 봉 등락률(%)**을 기본 표시하고, 해당 봉에 체결 마커가 있으면 **체결 목록(롱/숏·수량·단가, 최대 3건 + 나머지 건수)**을, 전략 기준선이 있으면 **종가 대비 가장 가까운 익절/물타기 기준선과 남은 거리(%)**를 함께 보여줍니다. | OHLC + 시각만 단순 표시 / 체결 내역은 `기록 > 체결 내역` 링크로만 이동 | `[confirmed by default]` |
| 11 | 변곡점 비교 차트(`/inflection`)에서 시점·피벗(`H`/`L`)을 클릭했을 때 말풍선 내용 | 클릭한 시점의 **KST 시각**과 비교 중인 종목별 가격(또는 `%` 모드 수익률)을 표시하고, 해당 봉(또는 인접 ±1봉 내)에 확정된 `H`/`L` 피벗이 있으면 **고점/저점 뱃지 · 피벗가 · 직전 피벗 대비 파동 등락폭(`changePctFromPrev`)**을 강조합니다. | 주 종목(Primary) 1개 정보만 표시 / 피벗이 정확히 찍힌 봉을 클릭했을 때만 말풍선 표시 | `[confirmed by default]` |
| 12 | OS `동작 줄이기(prefers-reduced-motion)`와 앱 내 `실시간 숫자 모션` 설정이 겹칠 때 | 둘 중 **하나라도 꺼짐/감소 상태면** 슬롯머신 롤링·리스트 플래시·전환 애니메이션을 모두 비활성화하고 즉시 정적 렌더링합니다. OS 동작 줄이기가 켜져 있으면 설정 카드에 안내 한 줄을 함께 표시합니다. | 앱 내 토글을 켜면 OS 동작 줄이기 설정을 덮어쓰고 강제 재생 | `[confirmed by default]` |

- `#5`에서 상단 고정 말풍선+추적 스템을 택하면 데스크톱·모바일 모두 캔들 가림과 제스처 충돌이 사라지고 변곡점 6종목 비교에도 깨지지 않지만, 화면 하단 캔들을 클릭했을 때 시선이 차트 상단으로 살짝 이동합니다.
- `#7`에서 iOS Safari는 브라우저 정책상 `navigator.vibrate()`를 지원하지 않으므로, iOS에서는 진동 토글을 끄지 못하게 막는 대신 "현재 기기에서는 진동을 지원하지 않아요" 안내를 노출하고 긴급/오류 알림에 시각 펄스로만 보완합니다.

### Lateral

| # | 기법 | 후보 | 채택 / 부분 채택 / 기각 및 이유 |
|---|---|---|---|
| 5 | 가정 반전(`inversion`) | ① 차트 상단 거터 고정 말풍선 + X좌표 추적 꼬리·점선 스템(데스크톱/모바일 단일 패턴), ② 데이터 좌표 고정 패스스루 콜아웃(`pointer-events: none` + `subscribeVisibleLogicalRangeChange` 추적), ③ 2단계 미니 필 + 하단 드로어 펼침 | **부분 채택 (후보 ① 중심 + 후보 ② 추적·패스스루 결합)** — 기존 안의 "데스크톱 캔들 위 불투명 플로팅 카드" 가정을 깨서 캔들 가림·데스크톱/모바일 이중 구현·더블클릭 충돌(`SymbolDetailPage.tsx:1082`)을 한 번에 없애는 후보 ①을 채택하고, 후보 ②의 팬/줌 좌표 동기화와 `pointer-events: none` 제스처 통과를 결합했습니다. 후보 ③은 체결/다종목 확인에 2탭이 필요해 대안으로만 남겼습니다. |
| 6, 7 | 강제 유추(`analogy`) | ① 의미 변동 임계치 게이트 + 쿨다운(면역계), ② 3~4종 시맨틱 리듬 패턴 + iOS 시각 폴백 + 헤더 인라인 음소거(등대), ③ 우선순위 선점 피드백 아비터(`P0 > P1 > P2`) + 역할별 프리셋(응급실 트리아지) | **부분 채택 (후보 ③ 우선순위 아비터 + 후보 ② 시맨틱 패턴·iOS 시각 폴백 + 후보 ① 롤링 병합 쿨다운)** — 긴급청산/오류(`P0`)가 일반 탭음(`P2`)을 선점하고 iOS 무진동 공백을 보완하는 구조를 채택했습니다. 단, 후보 ①의 엄격한 임계치 차단은 1초 실시간 슬롯머신이 멈춘 것처럼 보일 우려가 있어 기각하고, 후보 ②의 헤더 음소거 버튼은 상단 바 단순성 원칙(`DESIGN_GUIDELINES.md:58`)에 따라 설정 카드 + 즉시 미리보기 차임으로 대체했습니다. |

**따르는 기존 규칙:** 4개 루트 탭(`홈·종목·기록·관리`) 및 1화면 1범주 구조·게스트 서버 쓰기 격리 유지 (`docs/adr/0002-four-tab-single-category-ia-and-safe-supervision.md:6-10`, `src/app/AppShell.tsx:23-30`), Tier 2/3 시맨틱 토큰 전용 사용 및 최소 터치 타깃 `44px` (`design-system/docs/DESIGN_GUIDELINES.md:66, 102`), OS `prefers-reduced-motion: reduce` 시 모션 `0.01ms` 준수 (`design-system/dist/tokens.css:490-496`, `design-system/docs/DESIGN_GUIDELINES.md:105`), 숫자 `ds-tabular-nums` 고정 (`design-system/docs/DESIGN_GUIDELINES.md:84`), 레이아웃 속성(`width`/`height`/`top`/`left`) 애니메이션 금지 (`impeccable detect` 기준), 테마 설정(`zr_theme_mode`)의 로그아웃 시 보존 패턴 (`src/app/ThemeProvider.tsx:6`, `src/core/storage/storageKeys.ts:103-118`), 차트 더블클릭 리셋 동작 보존 (`src/features/trading-chart/SymbolDetailPage.tsx:1082`).

**포함하지 않은 항목:** 푸시 알림(Web Push / Service Worker 백그라운드 알림), 외부 MP3/WAV 오디오 에셋 번들링, 네이티브 앱 래핑(Capacitor/React Native) 햅틱 브리지, 게스트 `/markets` `관심 종목` 탭의 즐겨찾기·워치리스트 IA 재분리 — 브라우저 웹 앱 범위의 즉각적 인터랙션·감각 레이어에 집중하기 위해 제외했습니다(단, `feedback.ts` 추상화로 추후 네이티브 햅틱 교체는 1곳 수정으로 가능하게 설계합니다).

8개의 기술 선택 사항은 이 문서 하단의 **Technical Choices** 섹션에 정리되어 있습니다.

---

## Implementation Spec

### Architecture Overview

Phase 3 introduces four cohesive layers wired through one lightweight client-side `UserPreferencesProvider`:

```
App.tsx
  BrowserRouter
    ThemeProvider
      UserPreferencesProvider          <-- NEW: chartHelperEnabled, liveNumberMotionEnabled, soundEnabled, hapticsEnabled
        ToastProvider                  <-- invokes feedback arbiter on toast tone (info / success / danger)
          AuthProvider
            ScopeProvider
              MarksProvider
                AppRouter
                  AppShell             <-- route transition wrapper + sensory tap feedback on nav/scope
```

### 1. User Preferences & Sensory Feedback Core

- **Files to create/touch:**
  - Create `src/core/preferences/UserPreferencesContext.tsx`
  - Create `src/core/feedback/soundEngine.ts`
  - Create `src/core/feedback/feedback.ts`
  - Update `src/core/storage/storageKeys.ts` (add `UI_PREFERENCES: 'zr_ui_preferences_v1'`)
  - Update `src/app/App.tsx` (mount `UserPreferencesProvider` inside `ThemeProvider`, outside `ToastProvider`)
  - Update `src/features/settings/SettingsHubPage.tsx` & `src/features/settings/settings.css` (add **"화면·반응 설정"** card below `화면 테마` card in the right column)
  - Update `src/components/ui/Toast.tsx` (trigger `triggerFeedback` on `showToast`: `danger` → `P0 error`, `success` → `P1 confirm`, `info` → silent/light visual only)

- **Interfaces (`UserPreferencesContext.tsx`):**
  ```ts
  export interface UserPreferences {
    chartHelperEnabled: boolean;      // default: true
    liveNumberMotionEnabled: boolean; // default: true
    soundEnabled: boolean;            // default: false
    hapticsEnabled: boolean;          // default: true (effective only when vibrate supported)
  }

  export interface UserPreferencesContextValue {
    prefs: UserPreferences;
    prefersReducedMotion: boolean;    // live media query '(prefers-reduced-motion: reduce)'
    hapticsSupported: boolean;        // typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
    effectiveNumberMotion: boolean;   // prefs.liveNumberMotionEnabled && !prefersReducedMotion
    setPreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
    resetPreferences: () => void;
  }
  ```
  - Persists to `localStorage` under `STORAGE_KEYS.UI_PREFERENCES` (`zr_ui_preferences_v1`).
  - Survives `clearAccountScopedStorage()` on logout/account switch (same policy as `zr_theme_mode`).
  - Mirrors latest preferences to a module-level snapshot consumed by `feedback.ts` so non-hook callers or callbacks stay zero-boilerplate and always up-to-date.

- **Priority-Preempting Feedback Arbiter (`src/core/feedback/feedback.ts` & `soundEngine.ts`):**
  ```ts
  export type FeedbackEvent =
    | 'tap'       // P2: nav tab, segment switch, star/bookmark toggle, sheet open
    | 'confirm'   // P1: save succeeded, bot started/paused, preview chime
    | 'fill'      // P1: new fill detected / emergency close completed
    | 'warning'   // P1: reconciliation mismatch / stale warning
    | 'error'     // P0: API error / destructive dialog confirmation
    | 'emergency';// P0: emergency close triggered
  ```
  - **Priority preemption**: `P0` (`emergency`, `error`) preempts active `P1`/`P2` cues immediately (cancels pending vibration pattern & ramps down active Web Audio gain node within 15ms before playing `P0`); `P2` (`tap`) is dropped if a `P0`/`P1` cue played within the last `250ms` (refractory cooldown).
  - **Sound synthesis (`soundEngine.ts`)**:
    - Lazily instantiates `AudioContext` (or `webkitAudioContext`) only after first user gesture (e.g., pointerdown/keydown or toggling `효과음` ON).
    - Zero external audio files. Synthesizes short, soft sine/triangle envelopes (`gain <= 0.08`, exponential decay, 40–180ms):
      - `tap`: subtle 660Hz → 880Hz 28ms soft click
      - `confirm`: 2-note ascending fifth (523Hz → 784Hz, 120ms)
      - `fill`: warm triad arpeggio (587Hz → 880Hz, 140ms)
      - `warning`: muted double-pulse (440Hz, 140ms)
      - `error` / `emergency`: low attention double-tone (330Hz → 262Hz, 180ms)
    - When `setPreference('soundEnabled', true)` is called from `SettingsHubPage`, immediately unlocks `AudioContext` inside the click handler and plays a single `confirm` preview chime.
  - **Haptics (`feedback.ts`)**:
    - `tap`: `[8]` ms
    - `confirm`: `[14]` ms
    - `fill`: `[12, 40, 16]` ms
    - `warning`: `[20, 40, 20]` ms
    - `error` / `emergency`: `[35, 50, 35]` ms
    - Safe no-op when `navigator.vibrate` is unavailable (iOS Safari, desktop browsers, JSDOM).
    - On `P0` events when `hapticsEnabled && !hapticsSupported && !prefersReducedMotion`, emits a custom lightweight DOM event (`zr:visual-pulse`) that `Toast` uses to add a single 220ms subtle ring pulse on danger toasts (strictly suppressed under `prefers-reduced-motion`).

- **Call sites wired to `triggerFeedback`:**
  - `SettingsHubPage.tsx`: theme segment (`tap`), preference switches (`tap`, plus `confirm` preview when enabling sound)
  - `MarketsPage.tsx` & `SymbolDetailPage.tsx`: star/bookmark toggles (`tap`)
  - `BotControlSheet.tsx`: bot start/pause success (`confirm`), emergency close request (`emergency`), emergency close completed (`fill`)
  - `Toast.tsx`: `success` (`confirm`), `danger` (`error`)

### 2. Chart Click Helper Speech-Bubble (Trading Chart & Inflection Chart)

- **Files to create/touch:**
  - Create `src/features/trading-chart/chartHelperMath.ts` (pure helpers for both charts: candle lookup, fill grouping lookup, nearest strategy level calculation, pivot proximity match, X-coordinate clamping)
  - Create `src/components/ui/ChartHelperBubble.tsx` (reusable top-docked speech-bubble + sliding caret + vertical dashed stem overlay component)
  - Update `src/components/ui/index.ts`, `src/components/ui/ui.css`
  - Update `src/features/trading-chart/SymbolDetailPage.tsx` & `src/features/trading-chart/tradingChart.css`
  - Update `src/features/inflection/InflectionPage.tsx` & `src/features/inflection/inflection.css`

- **Pure Helper Contract (`chartHelperMath.ts`):**
  ```ts
  export interface TradingCandleInspection {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    changePct: number | null;
    fills: FillRecord[];
    nearestLevel: {
      label: string;
      tone: 'success' | 'danger' | 'brand' | 'info' | 'warning';
      price: string;
      divergencePct: string;
    } | null;
  }

  export interface InflectionPointInspection {
    time: number;
    scaleMode: 'wave' | 'pct';
    rows: Array<{
      symbol: string;
      colorCss: string;
      isPrimary: boolean;
      value: number;          // raw close in 'wave', normalized % in 'pct'
      rawPrice: number;
      pivot: PivotPoint | null; // matched within ±1 bar of clicked time
    }>;
  }
  ```
  - `buildTradingCandleInspection(clickedTime, candles, fills, strategyLines)`: binary-searches exact candle, pulls fills from `groupFillMarkersByCandle` matching `candleTime`, finds strategy line with smallest `|calcDivergencePct(line.rawPrice, candle.close)|`.
  - `buildInflectionPointInspection(clickedTime, selectedSymbols, primarySymbol, scaleMode, candlesBySymbol, pivotsBySymbol, colorMap)`: matches nearest bar at `clickedTime` per symbol and checks `pivotsBySymbol[sym]` within `±1` candle index of that bar.
  - `clampCaretX(rawX, containerWidth, marginPx = 20)`: returns `{ visible: boolean; clampedX: number }` so when the clicked bar scrolls completely outside `[0, containerWidth]`, the bubble auto-dismisses cleanly.

- **Component (`ChartHelperBubble.tsx`):**
  - Renders inside `.zr-chart-viewport` / `.inf-chart-canvas-wrap` as a top-docked overlay container (`position: absolute; top: 8px; left: 8px; right: 8px; z-index: 6; pointer-events: none;`).
  - Contains:
    1. **Bubble card** (`role="status"`, `aria-live="polite"`): Tier 2 `--ds-color-bg-elevated` + `1px solid --ds-color-border-default` + `--ds-elevation-floating`, `pointer-events: none` on the card body so drags/pinches pass through to the canvas, and `pointer-events: auto` ONLY on the `44×44px` close button (`aria-label="말풍선 닫기"`).
    2. **Sliding caret & vertical dashed stem**: positioned horizontally via `transform: translateX(${caretX}px)` (GPU composited — zero `left` animation!), connecting the bottom edge of the bubble downward toward the clicked bar.
  - **Lifecycle**:
    - Subscribes to `chart.subscribeClick(param)` on both charts; ignored when `!prefs.chartHelperEnabled`.
    - Clicking an empty area (where `param.time` is undefined) or clicking the same bar again dismisses the bubble.
    - Clicking a different bar updates the inspection immediately and slides the caret/stem smoothly.
    - Subscribes to `chart.timeScale().subscribeVisibleLogicalRangeChange` to recalculate `timeToCoordinate(selectedTime)` via `requestAnimationFrame`; if `coord === null` or outside viewport bounds, auto-dismisses.
    - Pressing `Escape` dismisses the active bubble.
    - Double-click on `.zr-chart-viewport` still triggers `handleChartDoubleClick` without interference (and clears any stale bubble if auto-fit moves out of view).
    - Turning `chartHelperEnabled` OFF in Settings immediately hides any open bubble.

### 3. Live Number Slot-Machine Rolling & List Color Flash

- **Files to create/touch:**
  - Create `src/components/ui/RollingNumber.tsx`
  - Create `src/components/ui/PriceFlash.tsx`
  - Update `src/components/ui/index.ts`, `src/components/ui/ui.css`
  - Update `src/features/home/HomePage.tsx` (`home-total-net-pnl` → `<RollingNumber />`; position row PnL → `<PriceFlash />`)
  - Update `src/features/trading-chart/SymbolDetailPage.tsx` (Hero price → `<RollingNumber />`; sticky TopBar price remains plain `tabular-nums`)
  - Update `src/features/markets/MarketsPage.tsx` (list row price → `<PriceFlash />`)
  - Update `src/features/trading-chart/OrderbookView.tsx` (ask/bid price & quantity cells → `<PriceFlash />` on value change)

- **`RollingNumber.tsx` design:**
  ```tsx
  export interface RollingNumberProps {
    value: string;           // already formatted string, e.g. "+1,245.50" or "96,474.64"
    className?: string;
    'data-testid'?: string;
  }
  ```
  - Reads `effectiveNumberMotion` from `useUserPreferences()`.
  - When `!effectiveNumberMotion`: renders a plain `<span className={...} data-testid={...}>{value}</span>` (100% zero overhead, preserves exact text content).
  - When `effectiveNumberMotion`:
    - Splits `value` into characters. Digits `0–9` render a fixed-height `1em` clipped window (`overflow: hidden; display: inline-block; vertical-align: bottom`) holding a 10-row vertical column `0\n1\n...\n9` translated via `transform: translateY(-${digit * 10}%)` with `transition: transform 220ms var(--ds-motion-ease-decelerate)`.
    - Non-digit characters (`+`, `-`, `,`, `.`, space) render inline without rolling.
    - Keying digits from the right (`len - 1 - idx`) keeps fractional/ones/tens columns stable even when digit count grows (e.g. `999.99` → `1,000.00`).
    - Coalesces burst updates naturally: CSS transition smoothly retargets to the latest digit without queueing backlog frames.
    - Accessibility: outer wrapper has `aria-label={value}` and inner character spans are `aria-hidden="true"` (with a `.ds-sr-only` text fallback or `aria-label` so Testing Library `toHaveTextContent` and screen readers read the full formatted number cleanly — note: to keep existing `data-testid="home-total-net-pnl"` assertions like `toHaveTextContent(...)` working, render `<span className="ds-sr-only">{value}</span>` and mark the visual digit reel `aria-hidden="true"`, OR verify all existing tests use `textContent` cleanly!).
    - **Critical test compatibility note**: In React Testing Library, `toHaveTextContent` reads `element.textContent`, which concatenates ALL child text nodes INCLUDING `0123456789` if all 10 digits are in the DOM! Therefore, each digit reel MUST render ONLY `[prevDigit, currDigit]` (2 rows max, unmounting `prevDigit` after the 220ms animation ends — or using CSS custom property / single-text-node pseudo/active digit) so at rest `element.textContent === value` ALWAYS! Even better: keep a 2-slot transient reel (`prevDigit` → `currDigit`) that animates `translateY(0 → -50%)` or `translateY(-50% → 0)` depending on up/down direction and collapses back to a single `<span>{currDigit}</span>` after `220ms`! That gives true directional slot-machine rolling (up when increasing, down when decreasing), minimal DOM nodes (2× instead of 10×), AND exact `textContent === value` at rest!

- **`PriceFlash.tsx` design:**
  ```tsx
  export interface PriceFlashProps {
    numericValue: number | string | null | undefined;
    resetKey?: string;       // e.g. symbol name so switching symbol never triggers a false flash
    children: React.ReactNode;
    className?: string;
  }
  ```
  - Compares `numericValue` against `prevRef.current` (parsed via `Number()` or `toDec` fallback); skips flash on initial mount or when `resetKey` changes.
  - When `effectiveNumberMotion` is true and value increased/decreased: applies `.ds-price-flash--up` or `.ds-price-flash--down` (animates a `::before` pseudo-element's `opacity: 0.9 → 0` over `260ms` using `--ds-color-bg-success-subtle` / `--ds-color-bg-danger-subtle` — pure GPU composited, zero layout reflow).
  - Resets flash class via `onAnimationEnd` (with a `300ms` safety timeout for headless environments).

### 4. Restrained Transition Animations & Mobile Sheet Swipe-Down

- **Files to touch:**
  - `src/app/AppShell.tsx` & `src/styles/global.css`: wrap `<Outlet />` in `<div key={location.pathname} className="zr-route-stage">` with `160ms` fade + `translateY(6px)` entrance (`@keyframes zr-route-enter`), strictly disabled under `prefers-reduced-motion: reduce`.
  - `src/components/ui/BottomSheet.tsx` & `src/components/ui/ui.css`:
    - Two-way open/close animation (`ds-overlay-scrim--closing`, `ds-sheet--closing` over `180ms`; instant unmount when `prefers-reduced-motion: reduce` or JSDOM where `matchMedia` is absent so existing unit tests stay synchronous and deterministic).
    - Mobile swipe-down gesture on `.ds-sheet` (`onTouchStart` / `onTouchMove` / `onTouchEnd`): activates only when `dismissible`, viewport `< 768px`, and touch starts on `.ds-sheet-header` or when `.ds-sheet-body.scrollTop <= 0`. Applies live `transform: translateY(${dragY}px)` (no layout thrash); if `dragY >= 88` or downward velocity `>= 0.5px/ms`, calls `onClose()`, otherwise springs back to `0`.
  - `src/components/ui/Dialog.tsx` & `src/components/ui/ui.css`:
    - Open scale+fade (`0.96 → 1`, `160ms`) and matching close animation (`160ms`, instant under reduced-motion / JSDOM).
  - `src/components/ui/Toast.tsx` & `src/components/ui/ui.css`:
    - Enter (`translateY(10px) scale(0.98) → 0`, `160ms`) and exit fade (`140ms`) + optional `.ds-toast--pulse` visual cadence for iOS `P0` alerts.
  - `src/components/ui/Tab.tsx` & `src/components/ui/ui.css`:
    - Replace per-tab `::after` snap with a single sliding indicator bar (`transform: translateX(${left}px) scaleX(${width / trackWidth})`, GPU composited!) measured via `ResizeObserver` / `useLayoutEffect`, with automatic fallback to static `::after` in JSDOM where `offsetWidth === 0`.
  - `src/features/settings/SettingsHubPage.tsx` & `src/features/settings/settings.css` + `src/features/inflection/InflectionPage.tsx`:
    - Add sliding active pill motion on `.zr-segmented` (or crisp `transform` micro-press `scale(0.98)`).
  - `src/components/ui/icons/BrandIcons.tsx` & `src/components/ui/ui.css`:
    - Add `.ds-icon-pop` keyframe (`scale(1) → scale(1.24) → scale(0.94) → scale(1)`, `220ms`) triggered when `BrandStarIcon` / `BrandBookmarkIcon` transitions from inactive to active.

### 5. Error Handling & Edge Cases

- **Storage failures**: Safari private mode / quota errors in `localStorage` are caught silently; preferences work in memory for the current session.
- **AudioContext autoplay policy**: `soundEngine.ts` never throws if `AudioContext` is blocked or missing (JSDOM, restricted WebViews); silently attempts `ctx.resume()` on next user gesture.
- **Chart coordinate edge cases**: If `lightweight-charts` returns `null` for `timeToCoordinate`, or in JSDOM where canvas is unsupported (`supportsChartCanvas() === false`), `ChartHelperBubble` stays safely hidden without throwing.
- **Reduced motion & accessibility**: Every animation uses `--ds-motion-duration-*` or explicit `@media (prefers-reduced-motion: reduce)` guards; `ChartHelperBubble` exposes `role="status"` and a `44×44px` keyboard-focusable `×` button + `Escape` dismiss.

### 6. Testing Plan

- **New unit tests:**
  - `src/core/__tests__/preferencesAndFeedback.test.tsx`: persistence (`zr_ui_preferences_v1`), logout survival (`clearAccountScopedStorage`), `prefers-reduced-motion` override, priority preemption (`P0` preempts `P1`/`P2`, cooldown drops rapid `P2`), safe iOS no-vibrate & missing `AudioContext` handling.
  - `src/features/trading-chart/__tests__/chartHelperMath.test.ts`: candle lookup, grouped fill attachment, nearest strategy level & divergence %, inflection multi-symbol & ±1 bar pivot matching, caret clamping & off-screen auto-dismiss.
  - `src/components/ui/__tests__/phase3Components.test.tsx`: `RollingNumber` (exact `textContent` at rest, reduced-motion static fallback, digit change transition), `PriceFlash` (up/down class on delta, suppressed on initial mount and `resetKey` change), `ChartHelperBubble` (render, `×` close, `Esc` close, caret transform).
- **Updated feature tests:**
  - `src/features/settings/__tests__/settings.test.tsx`: verify **"화면·반응 설정"** card renders for both Guest and Admin, toggles persist, and iOS unsupported-haptics hint displays when `navigator.vibrate` is absent.
  - `src/features/trading-chart/__tests__/tradingChart.test.tsx` & `src/features/inflection/__tests__/inflection.test.tsx`: verify chart helper bubble opens on simulated click when enabled and stays hidden when `chartHelperEnabled === false`.
- **Full verification commands:**
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run check:tokens`
  - `impeccable detect --json src` (confirm 0 `layout-transition` or antipattern regressions)

### Execution Note

Phase 3 spans 4 well-scoped, largely independent subsystems (`preferences + feedback`, `chartHelperMath + ChartHelperBubble`, `RollingNumber + PriceFlash`, and `CSS/component transitions`). During implementation:
- Keep main agent focused on architecture wiring (`App.tsx`, `AppShell.tsx`, `SettingsHubPage.tsx`), chart integration, and final verification (`typecheck`, `test`, `build`, `impeccable detect`).
- If delegating independent leaf modules or test runs to subagents, avoid parallel file-editing subagents in the same workspace (use isolated workspaces or sequential edits) and ask subagents for short summaries only (changed files, pass/fail, key errors — no raw logs).
- If running inline without subagents, build bottom-up (preferences/feedback → UI motion primitives → chart helper → feature wiring) and check concise test tail output after each batch.

---

## Technical Choices

| # | Choice | Answer | Why | 상태 |
|---|---|---|---|---|
| 13 | 로컬 설정 저장 키와 로그아웃 정리 정책 | `STORAGE_KEYS.UI_PREFERENCES = 'zr_ui_preferences_v1'` 단일 JSON 키로 저장하고, `clearAccountScopedStorage()` 대상에서 제외합니다. | `ThemeProvider`의 `zr_theme_mode`(`src/app/ThemeProvider.tsx:6`) 및 전역 선호 키 보존 정책(`src/core/storage/storageKeys.ts:103-118`)과 일관성을 맞추기 위함입니다. | `[confirmed by default]` |
| 14 | `UserPreferencesProvider` 마운트 계층 | `App.tsx`에서 `ThemeProvider` 바로 안쪽, `ToastProvider` 바깥쪽에 배치합니다. | `ToastProvider`(`src/components/ui/Toast.tsx:36-60`)가 성공/오류 토스트 표시 시 별도 prop 없이 피드백 아비터를 직접 호출할 수 있도록 하기 위함입니다(`src/app/App.tsx:12-16`). | `[confirmed by default]` |
| 15 | `RollingNumber` 슬롯머신 DOM 구조 | 10개 숫자 전체(`0~9`)를 상시 렌더링하지 않고, 값이 바뀔 때만 2슬롯(`이전 숫자 → 새 숫자`) 방향성 릴을 `220ms` 애니메이션한 뒤 단일 숫자 노드로 복원합니다. | DOM 노드 수를 1/5로 줄이고, 상승/하락 방향에 맞는 롤링 방향을 주며, 평상시 `element.textContent`가 정확한 포맷 문자열과 일치해 기존 테스트(`home-total-net-pnl`, `src/features/home/HomePage.tsx:553`)와 스크린리더 호환성을 지킵니다. | `[confirmed by default]` |
| 16 | `PriceFlash` 리페인트 최소화 방식 | 요소 배경색을 직접 애니메이션하지 않고 `::before` 의사요소의 `opacity`만 `260ms` 페이드 아웃하며, 초기 마운트 및 `resetKey`(심볼명) 변경 시에는 플래시를 억제합니다. | 다수의 종목 행(`MarketsPage.tsx:699`)과 호가 20~40행(`OrderbookView.tsx:161, 207`)이 동시 갱신될 때 GPU 합성만으로 프레임을 유지하고, 필터·정렬 시 거짓 플래시를 막기 위함입니다. | `[confirmed by default]` |
| 17 | Web Audio 사운드 엔진 구현 | 외부 오디오 파일 없이 `src/core/feedback/soundEngine.ts`에서 싱글톤 `AudioContext`를 지연 생성해 짧은 사인/트라이앵글 오실레이터 파형을 합성합니다. | 번들 용량 0KB 증가, 네트워크/캐시 실패 0건, JSDOM·제한된 브라우저에서 예외 없이 안전하게 폴백됩니다. | `[confirmed by default]` |
| 18 | `BottomSheet` / `Dialog` / `Toast` 닫기 애니메이션과 테스트 호환성 | 실제 브라우저에서는 `open=false` 시 `180ms` closing 상태를 거친 뒤 언마운트하되, `prefers-reduced-motion: reduce` 또는 `matchMedia`가 없는 JSDOM 환경에서는 즉시 언마운트합니다. | 실제 사용자에게는 매끄러운 닫기 모션을 제공하면서 기존 동기식 Vitest 모달 닫힘 검증(`src/components/ui/__tests__/uiComponents.test.tsx`, `home.test.tsx`)이 타이머 없이 100% 통과하도록 보장합니다. | `[confirmed by default]` |
| 19 | 차트 클릭 헬퍼 계산 분리 및 테스트 전략 | `lightweight-charts` API 호출과 순수 매칭 로직(`chartHelperMath.ts`)을 분리하고, `SymbolDetailPage`·`InflectionPage`는 `subscribeClick`과 `subscribeVisibleLogicalRangeChange`만 연결합니다. | 캔버스가 렌더링되지 않는 JSDOM 환경(`SymbolDetailPage.tsx:488`, `InflectionPage.tsx:777`)에서도 캔들·체결·기준선·피벗 매칭과 좌표 클램핑을 단위 테스트로 완전히 검증할 수 있습니다. | `[confirmed by default]` |
| 20 | 모바일 `BottomSheet` 스와이프 다운 임계값 | `.ds-sheet-header` 또는 `scrollTop === 0`인 본문 상단에서 시작한 하향 터치만 추적해 `>= 88px` 이동 또는 `>= 0.5px/ms` 속도면 닫고, 미만이면 탄성 복귀합니다(`dismissible={false}` 시 비활성). | 시트 내부 리스트 스크롤(`ScopeSheet`, `Inflection` 종목 피커 등)과 충돌하지 않으면서 자연스러운 모바일 네이티브 닫기 감각을 제공합니다(`src/components/ui/BottomSheet.tsx:100`). | `[confirmed by default]` |
