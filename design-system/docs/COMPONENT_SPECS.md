# 핵심 컴포넌트 명세서 (Component Specs)

> B2C 모바일 퍼스트 서비스에서 가장 빈번하게 쓰이는 **핵심 10종 컴포넌트**의 구조, 토큰 매핑, 상태, 최악의 케이스(Worst-case), 접근성 규격을 표준 순서로 정리했습니다.

---

## 목차
1. [Button](#1-button)
2. [TextField](#2-textfield)
3. [ListRow](#3-listrow)
4. [Card](#4-card)
5. [BottomSheet](#5-bottomsheet)
6. [Dialog](#6-dialog)
7. [Toast](#7-toast)
8. [Badge](#8-badge)
9. [Tab](#9-tab)
10. [TopBar](#10-topbar)

---

## 1. Button
* **용도 및 사용 시점**: 화면의 핵심 행동(CTA)이나 보조 액션을 실행할 때 사용합니다. 한 화면에 `Primary` 버튼은 **최대 1개**만 배치합니다.
* **구조 및 토큰 매핑**:
  * 높이: `sm` (`--ds-component-button-height-sm`, `36px`, 시각적 소형 버튼이나 히트 영역은 `44px` 확보), `md` (`48px`), `lg` (`56px`, 하단 전체 폭 CTA)
  * 라운드: `sm/md` `--ds-component-button-radius` (`12px`), `lg` `--ds-component-button-radius-lg` (`16px`)
  * Primary: 배경 `--ds-color-interactive-primary-default`, 텍스트 `--ds-color-fg-on-brand`
  * Secondary: 배경 `--ds-color-interactive-secondary-default`, 텍스트 `--ds-color-fg-primary`
  * Ghost: 배경 투명, 호버 `--ds-color-interactive-ghost-hover`, 텍스트 `--ds-color-fg-secondary`
  * Danger: 배경 `--ds-color-interactive-danger-default`, 텍스트 `--ds-color-fg-on-danger`
* **변형 및 상태**: `default` / `hover` / `active` (`scale(0.985)` 미세 눌림 피드백) / `focus-visible` (`2px solid --ds-color-border-focus`, `outline-offset: 2px`) / `loading` (스피너 표시, 중복 클릭 차단) / `disabled` (`--ds-color-interactive-primary-disabled`, 텍스트 `--ds-color-fg-disabled`).
* **최악의 케이스 규칙**: 라벨이 길어지면 `padding-inline`을 유지한 채 최대 2줄까지 허용하되 높이가 자동 확장(`min-height`)되도록 합니다. `loading` 상태 전환 시 버튼 폭이 흔들리지 않게 유지합니다.
* **접근성**: 네이티브 `<button type="button">` 사용, 로딩 시 `aria-busy="true"`, 아이콘 전용 버튼은 필수 `aria-label` 지정.

---

## 2. TextField
* **용도 및 사용 시점**: 단일 줄 텍스트·숫자·이메일·비밀번호 등 사용자 입력을 받을 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 구성: 상단 `Label`(`body2`, `medium`) + 입력 박스(`--ds-component-text-field-height: 52px`, 배경 `--ds-color-bg-muted`, 라운드 `12px`, 보더 `1.5px solid transparent`) + 선택적 우측 클리어(`×`) 또는 단위 텍스트 + 하단 `Helper / Error` 메시지(`caption1`).
  * 포커스: 배경 `--ds-color-bg-canvas`, 보더 `--ds-color-border-focus`.
  * 에러: 보더 `--ds-color-border-danger`, 메시지 `--ds-color-fg-danger`.
* **변형 및 상태**: `default` / `filled` / `focus` / `error` / `disabled` / `readonly`.
* **최악의 케이스 규칙**: 에러 메시지가 2줄 이상 길어져도 아래 입력 필드와 겹치지 않도록 플로우 레이아웃을 유지합니다. 금액·전화번호 입력 시 `.ds-tabular-nums`와 `inputmode="numeric"` 적용.
* **접근성**: `<label for="...">` 명시적 연결, 에러 메시지는 `aria-describedby` 및 `aria-invalid="true"` 연결, 에러 발생 시 `role="alert"` 또는 `aria-live="polite"`로 즉시 낭독.

---

## 3. ListRow
* **용도 및 사용 시점**: 계좌 목록, 거래 내역, 설정 항목 등 반복적인 정보·네비게이션 행을 표현할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 3영역 슬롯: `[Left: 아이콘/아바타(선택)]` + `[Center: Title(body1 bold/medium) + Subtitle(caption1 fg-secondary)]` + `[Right: 값/뱃지/스위치/화살표]`
  * 최소 높이 `--ds-component-list-row-min-height` (`56px`), 패딩 `--ds-component-list-row-padding-y` (`12px`) × `--ds-component-list-row-padding-x` (`20px`), 슬롯 간격 `12px`.
  * 호버/눌림(클릭 가능 행): `--ds-color-interactive-ghost-hover` / `--ds-color-interactive-ghost-active`.
* **변형 및 상태**: 단순 표시형(비인터랙티브) / 네비게이션형(우측 `ChevronRight`) / 컨트롤형(우측 토글·버튼).
* **최악의 케이스 규칙**: 좌측 제목과 우측 금액이 동시에 길 경우, 우측 값에는 `flex-shrink: 0`을 주고 좌측 제목은 최대 2줄 줄바꿈(또는 말줄임)으로 레이아웃 붕괴를 막습니다.
* **접근성**: 행 전체가 이동 링크/버튼이면 `<button>` 또는 `<a>`로 감싸 최소 `56px` 터치 영역을 보장하며, 중첩 인터랙티브 요소(버튼 안의 버튼)를 금지합니다.

---

## 4. Card
* **용도 및 사용 시점**: 서로 관련된 정보 묶음(요약 대시보드, 추천 혜택, 상태 안내)을 하나의 시각적 단위로 그룹화할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 배경 `--ds-color-bg-elevated`, 보더 `1px solid --ds-color-border-default`, 라운드 `--ds-component-card-radius` (`16px`), 그림자 `--ds-elevation-card`.
  * 내부 패딩: 기본 `--ds-component-card-padding` (`20px`), 컴팩트 `--ds-component-card-padding-compact` (`16px`).
* **변형 및 상태**: `elevated` (기본 흰색/다크 상승 표면) / `subtle` (`--ds-color-bg-subtle`, 보더 없음) / `interactive` (클릭 가능 시 호버 보더 `--ds-color-border-strong` 및 미세 전환).
* **최악의 케이스 규칙**: 카드 중첩(카드 안에 또 다른 카드)을 피하고, 카드 내부 CTA는 최대 1~2개로 제한합니다.
* **접근성**: 클릭 가능한 카드는 내부 제목 링크를 확장하거나 카드 자체에 명확한 `aria-label`을 부여합니다.

---

## 5. BottomSheet
* **용도 및 사용 시점**: 모바일 환경에서 현재 화면 맥락을 유지한 채 옵션 선택, 필터, 추가 안내, 간편 확인을 수행할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 배경 스크림 `--ds-color-bg-scrim`, 시트 표면 `--ds-color-bg-elevated`, 상단 라운드 `--ds-component-bottom-sheet-radius-top` (`24px`), 그림자 `--ds-elevation-modal`.
  * 상단 드래그 핸들(`36×4px`, `--ds-color-border-strong`), 제목(`t3 bold`), 본문/리스트, 하단 고정 CTA(`Button lg`).
* **변형 및 상태**: 콘텐츠 높이 자동 맞춤(기본) / 스크롤 가능 확장형(최대 뷰포트 `85dvh`).
* **최악의 케이스 규칙**: 콘텐츠가 화면의 `85%`를 넘으면 헤더와 하단 CTA는 고정하고 본문 영역만 내부 스크롤합니다.
* **접근성**: `role="dialog"`, `aria-modal="true"`, 열릴 때 포커스 트랩 적용, `Escape` 키 및 스크림 클릭으로 닫기(단, 필수 동의/결제 중에는 의도적 닫기 확인), 닫힐 때 원래 트리거 버튼으로 포커스 복귀.

---

## 6. Dialog
* **용도 및 사용 시점**: 삭제·해지·결제 중단 등 사용자의 명시적인 확인이 꼭 필요한 중요 분기에서만 제한적으로 사용합니다.
* **구조 및 토큰 매핑**:
  * 중앙 정렬 카드, 최대 폭 `--ds-component-dialog-max-width` (`340px`), 패딩 `24px`, 라운드 `24px`, 배경 `--ds-color-bg-elevated`, 그림자 `--ds-elevation-modal`.
  * 제목(`t3 bold`) + 본문(`body2 fg-secondary`, 최대 3줄 권장) + 하단 버튼 2개(좌측 Secondary, 우측 Primary 또는 Danger, 간격 `8px`).
* **변형 및 상태**: 일반 확인형 / 파괴적 액션 확인형(`Danger` 버튼).
* **최악의 케이스 규칙**: 버튼 라벨이 길어 2열 배치가 깨지면(`font-size 150%` 확대 등) 자동으로 세로 스택(위: 주 행동, 아래: 취소)으로 전환합니다.
* **접근성**: `role="alertdialog"`(파괴적/긴급) 또는 `role="dialog"`, `aria-labelledby`/`aria-describedby` 연결, 포커스 트랩 및 `Escape` 닫기 지원.

---

## 7. Toast
* **용도 및 사용 시점**: 저장 완료, 복사됨, 일시적 네트워크 끊김 등 사용자의 흐름을 끊지 않고 짧은 피드백을 전달할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 배경 `--ds-color-bg-inverse`, 텍스트 `--ds-color-fg-inverse`, 최소 높이 `48px`, 라운드 `--ds-component-toast-radius` (`9999px` pill), 그림자 `--ds-elevation-floating`, 최대 폭 `400px`.
  * 선택적 좌측 상태 아이콘(`18px`) + 1~2줄 메시지.
* **변형 및 상태**: 기본 정보형 / 성공형 / 오류 경고형. 노출 시간 기본 `3초`(에러·액션 포함 시 `4~5초`), 한 번에 **최대 1개**만 표시(새 토스트가 기존 토스트를 교체).
* **최악의 케이스 규칙**: 하단 고정 CTA 버튼과 겹치지 않도록 CTA 위 `16px` 이상 띄워 배치합니다. 중요한 오류(재시도가 필수인 실패)는 토스트만으로 처리하지 않습니다.
* **접근성**: `role="status"` + `aria-live="polite"` (긴급 오류는 `role="alert"`), 포커스를 강제로 빼앗지 않습니다.

---

## 8. Badge
* **용도 및 사용 시점**: 상태("진행 중", "완료", "마감 임박"), 카테고리, 추천 표시 등 짧은 메타데이터를 강조할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 높이: `sm` (`22px`), `md` (`26px`), 좌우 패딩 `8px`, 라운드 `6px`, 텍스트 `caption2 semibold`.
  * 톤별 배경/텍스트:
    * Brand: `--ds-color-bg-brand-subtle` / `--ds-color-fg-brand`
    * Success: `--ds-color-bg-success-subtle` / `--ds-color-fg-success`
    * Warning: `--ds-color-bg-warning-subtle` / `--ds-color-fg-warning`
    * Danger: `--ds-color-bg-danger-subtle` / `--ds-color-fg-danger`
    * Neutral: `--ds-color-bg-muted` / `--ds-color-fg-secondary`
* **변형 및 상태**: 비인터랙티브 정보 표시 전용(클릭 가능 요소로 쓰려면 별도 Chip/Button 패턴 사용).
* **최악의 케이스 규칙**: 텍스트는 1~6자 내외로 유지하고 `white-space: nowrap`을 적용합니다. 한 카드/행에 뱃지는 최대 2개까지만 배치해 시각적 노이즈를 막습니다.
* **접근성**: 모든 톤 조합이 `4.5:1` 이상 대비율을 충족(`verify-tokens.mjs` 자동 검증)하며, 색상만으로 의미를 전달하지 않고 명확한 한글 텍스트를 포함합니다.

---

## 9. Tab
* **용도 및 사용 시점**: 같은 계층의 콘텐츠 뷰(예: 전체 / 입금 / 출금)를 화면 이동 없이 전환할 때 사용합니다.
* **구조 및 토큰 매핑**:
  * 높이 `--ds-component-tab-height` (`44px`), 하단 보더 `1px solid --ds-color-border-subtle`.
  * 활성 탭: 텍스트 `--ds-color-fg-primary` (`semibold`), 하단 인디케이터 `2px solid --ds-color-fg-primary`(또는 브랜드 강조형 `--ds-color-fg-brand`).
  * 비활성 탭: 텍스트 `--ds-color-fg-tertiary` (`medium`).
* **변형 및 상태**: 균등 분할형(2~4개 탭) / 가로 스크롤형(5개 이상 탭).
* **최악의 케이스 규칙**: 탭 개수가 많아 글자가 2줄로 깨지거나 말줄임되지 않도록, 4개 초과 시 자동으로 가로 스크롤 컨테이너로 전환하고 우측 페이드 힌트를 줍니다.
* **접근성**: `role="tablist"`, 각 버튼 `role="tab"` + `aria-selected`, 패널 `role="tabpanel"` + `aria-controls`, 좌/우 화살표 키로 탭 이동 지원.

---

## 10. TopBar
* **용도 및 사용 시점**: 모든 서브 화면 최상단에 고정되어 현재 위치와 뒤로 가기·보조 액션을 제공합니다.
* **구조 및 토큰 매핑**:
  * 높이 `--ds-component-top-bar-height` (`56px`), 좌우 패딩 `16px`, 배경 `--ds-color-bg-canvas`, 스크롤 시 하단 보더 `1px solid --ds-color-border-subtle` 노출.
  * 3슬롯: `[Left: 뒤로 가기 44×44px]` + `[Center/Left: 화면 제목 t4 semibold]` + `[Right: 보조 아이콘 또는 텍스트 액션 최대 1~2개]`.
* **변형 및 상태**: 루트 탭 화면(좌측 큰 제목 `t2 bold`, 뒤로 가기 없음) / 서브 화면(좌측 뒤로 가기 + 제목).
* **최악의 케이스 규칙**: 제목이 길어지면 우측 액션 버튼과 충돌하기 전에 `text-overflow: ellipsis`로 1줄 말줄임 처리하고, 우측 텍스트 액션은 4자 이내로 제한합니다.
* **접근성**: `<header>` 및 `<nav>` 랜드마크 사용, 뒤로 가기 버튼에 `aria-label="이전 화면으로 이동"`, 최상단 본문 제목은 `<h1>` 위계 준수.
