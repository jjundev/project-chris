import type { AuthRole } from '@/types/domain';
import type {
  DeepScreenChapterId,
  RootTabChapterId,
  TutorialChapterGroup,
  TutorialChapterId,
  TutorialChapterMeta,
  TutorialStep,
} from './types';

export const TUTORIAL_CHAPTERS: Record<TutorialChapterId, TutorialChapterMeta> = {
  core: {
    id: 'core',
    title: '핵심 화면 투어',
    shortLabel: '핵심 4탭',
    description: '계좌 스코프·봇 상태·손익 지표·4개 핵심 탭을 1분 만에 둘러봐요.',
    entryRoute: '/home',
    audience: 'all',
  },
  'home-guide': {
    id: 'home-guide',
    title: '홈 화면 가이드',
    shortLabel: '홈',
    description: '계좌 범위·봇 상태·총 손익·보유 포지션을 한눈에 확인하는 방법을 안내해요.',
    entryRoute: '/home',
    audience: 'all',
  },
  'markets-guide': {
    id: 'markets-guide',
    title: '종목 화면 가이드',
    shortLabel: '종목',
    description: '변곡점 비교·종목 검색·빠른 칩과 관심 종목 관리 방법을 안내해요.',
    entryRoute: '/markets',
    audience: 'all',
  },
  'activity-guide': {
    id: 'activity-guide',
    title: '기록 화면 가이드',
    shortLabel: '기록',
    description: '전략별 손익 탭·기준 원금·실질 자산과 세부 원장 메뉴를 안내해요.',
    entryRoute: '/activity',
    audience: 'all',
  },
  'settings-guide': {
    id: 'settings-guide',
    title: '관리 화면 가이드',
    shortLabel: '관리',
    description: '전략·계정·알림 관리, 화면·반응 설정과 헬퍼 모드 다시 보기를 안내해요.',
    entryRoute: '/settings',
    audience: 'all',
  },
  'symbol-detail': {
    id: 'symbol-detail',
    group: 'markets',
    title: '종목 상세 차트',
    shortLabel: '종목 차트',
    description: '6개 전략 기준선·존 음영, 하단 타임프레임·차트 전환과 4개 상세 탭을 안내해요.',
    entryRoute: '/markets/BTCUSDT',
    audience: 'all',
  },
  'symbol-strategy': {
    id: 'symbol-strategy',
    group: 'markets',
    title: '종목 보유 포지션 · 전략',
    shortLabel: '종목 전략',
    description: '종목별 롱·숏 보유 포지션, 적용 전략 파라미터와 1~3차 마틴게일 미리보기를 안내해요.',
    entryRoute: '/markets/BTCUSDT?tab=strategy',
    audience: 'all',
  },
  orderbook: {
    id: 'orderbook',
    group: 'markets',
    title: '호가창',
    shortLabel: '호가창',
    description: '매도·매수 누적 잔량 막대(인라인 10호가 · 전체 화면 20호가)와 중앙 마크가·스프레드 읽는 법을 안내해요.',
    entryRoute: '/markets/BTCUSDT/orderbook',
    audience: 'all',
  },
  'symbol-fills': {
    id: 'symbol-fills',
    group: 'markets',
    title: '종목 최근 체결',
    shortLabel: '종목 체결',
    description: '이 종목의 최근 15건 진입·청산 내역과 전체 체결 원장 이동 방법을 안내해요.',
    entryRoute: '/markets/BTCUSDT?tab=fills',
    audience: 'all',
  },
  inflection: {
    id: 'inflection',
    group: 'markets',
    title: '변곡점 비교',
    shortLabel: '변곡점 비교',
    description: '파동 비교와 수익률(%) 비교의 차이, 피벗 민감도(n) 읽는 법을 안내해요.',
    entryRoute: '/inflection',
    audience: 'all',
  },
  analytics: {
    id: 'analytics',
    group: 'activity',
    title: '성과 애널리틱스',
    shortLabel: '성과 애널리틱스',
    description: '4대 핵심 KPI와 종목별 정규화 손익 기여도 막대·드릴다운을 안내해요.',
    entryRoute: '/activity/analytics',
    audience: 'all',
  },
  health: {
    id: 'health',
    group: 'activity',
    title: '시스템 건전성·원장 대조',
    shortLabel: '원장 대조',
    description: '엔진·스트림·이력 검증 상태와 원장 대조·복구 감사 확인법을 안내해요.',
    entryRoute: '/activity/health',
    audience: 'all',
  },
  cycles: {
    id: 'cycles',
    group: 'activity',
    title: '과거 사이클',
    shortLabel: '과거 사이클',
    description: '존 리커버리 1사이클 흐름과 단계·투입 증거금·부분 집계 배지를 안내해요.',
    entryRoute: '/activity/cycles',
    audience: 'all',
  },
  fills: {
    id: 'fills',
    group: 'activity',
    title: '체결 내역',
    shortLabel: '체결 내역',
    description: '페이지 합계 스트립, 필터 조건, 미확정 배지와 수수료 전/후 손익을 안내해요.',
    entryRoute: '/activity/fills',
    audience: 'all',
  },
  positions: {
    id: 'positions',
    group: 'activity',
    title: '방향별 포지션 이력',
    shortLabel: '포지션 이력',
    description: '종목 필터 칩과 완료된 롱·숏 포지션의 진입·청산가 및 순손익을 안내해요.',
    entryRoute: '/activity/positions',
    audience: 'all',
  },
  orders: {
    id: 'orders',
    group: 'activity',
    title: '주문 원장',
    shortLabel: '주문 원장',
    description: '상태 필터와 실시간(WS)·조회(REST) 출처 배지, 봇 동작 확인법을 안내해요.',
    entryRoute: '/activity/orders',
    audience: 'all',
  },
  income: {
    id: 'income',
    group: 'activity',
    title: '수수료·펀딩비',
    shortLabel: '수수료·펀딩비',
    description: '거래 수수료와 펀딩비(+수령/-지급) 차이 및 개별 정산 내역을 안내해요.',
    entryRoute: '/activity/income',
    audience: 'all',
  },
  logs: {
    id: 'logs',
    group: 'activity',
    title: '시스템 로그',
    shortLabel: '시스템 로그',
    description: '로그 레벨 필터와 5초 자동 갱신 일시정지·화면 비우기 사용법을 안내해요.',
    entryRoute: '/activity/logs',
    audience: 'all',
  },
  strategy: {
    id: 'strategy',
    group: 'settings',
    title: '자본·전략 배분',
    shortLabel: '자본·전략',
    description: '운용 자본 ÷ 총 유닛 계산과 존 리커버리·추세추종 배분 구조를 안내해요.',
    entryRoute: '/settings/strategy',
    audience: 'all',
  },
  accounts: {
    id: 'accounts',
    group: 'settings',
    title: '거래소 계정 관리',
    shortLabel: '계정 관리',
    description: '모의/실전 탭 분리 조회, 계정 전환과 연동 관리 주의사항을 안내해요.',
    entryRoute: '/settings/accounts',
    audience: 'all',
  },
  'account-new': {
    id: 'account-new',
    group: 'settings',
    title: '새 거래소 계정 연결',
    shortLabel: '새 계정 연결',
    description: 'API 키 연결 검증(출금 권한 OFF)과 헤지 모드·권한 점검 절차를 안내해요.',
    entryRoute: '/settings/accounts/new',
    audience: 'admin',
  },
  notifications: {
    id: 'notifications',
    group: 'settings',
    title: '메신저 알림',
    shortLabel: '알림 연동',
    description: 'Telegram·Slack 봇 토큰/채널 연동과 정기 리포트 발송 주기를 안내해요.',
    entryRoute: '/settings/notifications',
    audience: 'admin',
  },
};

export interface DeepScreenChapterGroupConfig {
  id: TutorialChapterGroup;
  label: string;
  chapters: readonly DeepScreenChapterId[];
}

export const DEEP_SCREEN_CHAPTER_GROUPS: readonly DeepScreenChapterGroupConfig[] = [
  {
    id: 'markets',
    label: '종목 · 차트',
    chapters: ['symbol-detail', 'symbol-strategy', 'orderbook', 'symbol-fills', 'inflection'],
  },
  {
    id: 'activity',
    label: '기록 · 진단',
    chapters: [
      'analytics',
      'health',
      'cycles',
      'fills',
      'positions',
      'orders',
      'income',
      'logs',
    ],
  },
  {
    id: 'settings',
    label: '관리',
    chapters: ['strategy', 'accounts', 'account-new', 'notifications'],
  },
];

export const SPECIALIST_CHAPTER_IDS: readonly DeepScreenChapterId[] =
  DEEP_SCREEN_CHAPTER_GROUPS.flatMap((g) => g.chapters);

export function isChapterAccessibleForRole(
  chapter: TutorialChapterId,
  role: AuthRole | null,
): boolean {
  const meta = TUTORIAL_CHAPTERS[chapter];
  if (!meta) return false;
  if (meta.audience === 'admin' && role !== 'admin') {
    return false;
  }
  return true;
}

function buildCoreSteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'core-welcome',
      chapter: 'core',
      route: '/home',
      interaction: 'welcome',
      badge: '헬퍼 모드',
      title: 'Zone Recovery 사용법을 1분 만에 둘러볼까요?',
      description: isAdmin
        ? '자동매매 상태 확인부터 핵심 손익 지표 해석, 종목·기록·전략 설정까지 손가락 안내로 짚어 드려요.'
        : '실시간 손익과 보유 포지션, 종목 차트와 거래 기록을 조회하는 방법을 핵심만 짚어 드려요.',
      primaryCtaLabel: '튜토리얼 시작하기',
    },
    {
      id: 'core-scope-pill',
      chapter: 'core',
      route: '/home',
      targetId: 'scope-pill',
      interaction: 'spotlight',
      badge: '계좌 범위',
      title: '지금 보고 있는 거래소·모드·계좌예요',
      description:
        '이 앱의 모든 손익·포지션·전략은 거래소 × 모드(DEMO/LIVE) × 계좌 단위로 완전히 나뉘어요. 상단 알약을 누르면 언제든 다른 계좌로 전환할 수 있어요.',
      metricHints: [
        { label: 'DEMO', meaning: '모의 투자 계좌' },
        { label: 'LIVE · 빨간 점', meaning: '실전 자금 운용 계좌' },
      ],
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'core-home-banner',
      chapter: 'core',
      route: '/home',
      targetId: 'home-status-banner',
      interaction: 'spotlight',
      badge: '봇 상태',
      title: '가장 중요한 상태부터 맨 위에 떠요',
      description: isAdmin
        ? '평소엔 자동매매 실행 여부와 활성 종목 수를 보여주고, 원장 불일치나 긴급 청산이 생기면 경고 배너로 바뀌어요. 오른쪽 "봇 제어"에서 시작·일시정지·긴급 청산을 조작해요.'
        : '평소엔 자동매매 실행 여부와 활성 종목 수를 보여주고, 원장 불일치나 긴급 청산이 생기면 경고 배너가 최우선으로 올라와요.',
      missingTargetDescription:
        '계좌를 연결하면 홈 상단에 자동매매 실행 여부와 원장 이상·긴급 청산 경고가 가장 먼저 표시돼요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'core-home-pnl',
      chapter: 'core',
      route: '/home',
      targetId: 'home-pnl-card',
      interaction: 'spotlight',
      badge: '핵심 지표',
      title: '내 총 손익은 이렇게 계산돼요',
      description:
        '확정된 거래 수익에 현재 열려 있는 포지션의 평가 손익과 예상 청산 수수료까지 반영한 대표 지표예요.',
      missingTargetDescription:
        '거래소 계정을 연결하면 이 자리에 총 손익·가용 잔고·실현 순손익·미실현 손익 요약 카드가 표시돼요.',
      metricHints: [
        { label: '가용 잔고', meaning: '주문·증거금으로 바로 쓸 수 있는 여유 USDT' },
        { label: '실현 순손익', meaning: '청산 완료 거래의 확정 손익(수수료 포함)' },
        { label: '미실현 손익', meaning: '보유 중 포지션의 실시간 평가 손익' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'core-home-positions',
      chapter: 'core',
      route: '/home',
      targetId: 'home-positions-section',
      interaction: 'spotlight',
      badge: '보유 포지션',
      title: '보유 종목을 누르면 상세 차트가 열려요',
      description:
        '각 종목의 전략(존리커버리·추세), 레버리지, 롱(L)/숏(S) 보유 수량과 실시간 손익을 한눈에 보여줘요. 종목을 누르면 전략 기준선이 그려진 차트로 이동해요.',
      missingTargetDescription:
        '봇이 포지션에 진입하면 이곳에 종목별 전략·레버리지·롱/숏 수량과 실시간 손익이 표시돼요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'core-nav-markets',
      chapter: 'core',
      route: '/home',
      targetId: 'nav-markets',
      interaction: 'click-through',
      advanceOnRoute: '/markets',
      badge: '종목 탭',
      title: '이제 "종목" 탭을 눌러 볼까요?',
      description:
        '빛나는 "종목" 탭을 직접 눌러 이동해 보세요. 아래 "다음" 버튼으로도 바로 넘어갈 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'core-markets-overview',
      chapter: 'core',
      route: '/markets',
      targetId: 'markets-header-and-tabs',
      fallbackTargetId: 'markets-search',
      interaction: 'spotlight',
      badge: '종목 탐색',
      title: '관심 종목과 변곡점 비교를 여기서 열어요',
      description: isAdmin
        ? '크립토 선물과 주식·원자재(TradFi) 시세를 검색하고 관심 종목을 관리해요. 상단 "변곡점 비교"에서 여러 종목의 추세 파동을 겹쳐 보고, "티커 추가"로 종목을 바로 등록할 수 있어요.'
        : '크립토 선물과 주식·원자재(TradFi) 시세를 검색하고 관심 종목을 살펴봐요. 상단 "변곡점 비교" 버튼으로 여러 종목의 추세 파동을 한 화면에서 비교할 수 있어요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'core-nav-activity',
      chapter: 'core',
      route: '/markets',
      targetId: 'nav-activity',
      interaction: 'click-through',
      advanceOnRoute: '/activity',
      badge: '기록 탭',
      title: '손익과 원장을 보는 "기록" 탭으로 가 볼까요?',
      description:
        '"기록" 탭을 직접 누르거나 "다음"을 누르면 전략별 성과와 체결 원장 화면으로 이동해요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'core-activity-overview',
      chapter: 'core',
      route: '/activity',
      targetId: 'activity-summary',
      fallbackTargetId: 'activity-tabs',
      interaction: 'spotlight',
      badge: '성과 · 원장',
      title: '기준 원금 대비 수익률과 세부 기록을 확인해요',
      description:
        '상단 탭으로 존리커버리·추세 전략별 손익을 따로 볼 수 있어요. 아래 메뉴에서 익절 승률(성과 애널리틱스)과 거래소 실제 포지션 비교(원장 대조)를 점검해요.',
      missingTargetDescription:
        '계좌를 선택하면 기준 원금 대비 수익률, 실질 자산, 전략별 성과와 체결 원장이 이곳에 표시돼요.',
      metricHints: [
        { label: '기준 원금', meaning: '수익률(%)과 실질 자산을 계산하는 기준 투자금' },
        { label: '실질 자산', meaning: '기준 원금 + 실현·미실현 손익 − 예상 청산 수수료' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'core-nav-settings',
      chapter: 'core',
      route: '/activity',
      targetId: 'nav-settings',
      interaction: 'click-through',
      advanceOnRoute: '/settings',
      badge: '관리 탭',
      title: '마지막으로 "관리" 탭을 확인해 볼까요?',
      description:
        '"관리" 탭에서 전략·계정 설정, 화면 취향, 그리고 이 헬퍼 모드를 언제든 다시 실행할 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'core-settings-finish',
      chapter: 'core',
      route: '/settings',
      targetId: 'settings-helper-card',
      interaction: 'spotlight',
      badge: '다시 보기',
      title: '언제든 여기에서 다시 시작할 수 있어요',
      description: isAdmin
        ? '위 메뉴에서 자본·전략 배분과 거래소 계정을 관리하고, 설명이 다시 필요하면 이 "헬퍼 모드" 카드에서 핵심 투어나 심화 화면 가이드를 언제든 다시 켜세요.'
        : '화면 테마와 반응 설정을 바꾸거나, 설명이 다시 필요할 때 이 "헬퍼 모드" 카드에서 핵심 투어와 심화 화면 가이드를 언제든 다시 볼 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '튜토리얼 완료',
    },
  ];
}

function buildHomeGuideSteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'home-guide-scope',
      chapter: 'home-guide',
      route: '/home',
      targetId: 'scope-pill',
      interaction: 'spotlight',
      badge: '계좌 범위',
      title: '지금 보고 있는 거래소·모드·계좌예요',
      description:
        '이 앱의 모든 손익·포지션·전략은 거래소 × 모드(DEMO/LIVE) × 계좌 단위로 완전히 나뉘어요. 상단 알약을 누르면 언제든 다른 계좌로 전환할 수 있어요.',
      metricHints: [
        { label: 'DEMO', meaning: '모의 투자 계좌' },
        { label: 'LIVE · 빨간 점', meaning: '실전 자금 운용 계좌' },
      ],
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'home-guide-banner',
      chapter: 'home-guide',
      route: '/home',
      targetId: 'home-status-banner',
      interaction: 'spotlight',
      badge: '봇 상태',
      title: '가장 중요한 상태부터 맨 위에 떠요',
      description: isAdmin
        ? '평소엔 자동매매 실행 여부와 활성 종목 수를 보여주고, 원장 불일치나 긴급 청산이 생기면 경고 배너로 바뀌어요. 오른쪽 "봇 제어"에서 시작·일시정지·긴급 청산을 조작해요.'
        : '평소엔 자동매매 실행 여부와 활성 종목 수를 보여주고, 원장 불일치나 긴급 청산이 생기면 경고 배너가 최우선으로 올라와요.',
      missingTargetDescription:
        '계좌를 연결하면 홈 상단에 자동매매 실행 여부와 원장 이상·긴급 청산 경고가 가장 먼저 표시돼요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'home-guide-pnl',
      chapter: 'home-guide',
      route: '/home',
      targetId: 'home-pnl-card',
      interaction: 'spotlight',
      badge: '핵심 지표',
      title: '내 총 손익은 이렇게 계산돼요',
      description:
        '확정된 거래 수익에 현재 열려 있는 포지션의 평가 손익과 예상 청산 수수료까지 반영한 대표 지표예요.',
      missingTargetDescription:
        '거래소 계정을 연결하면 이 자리에 총 손익·가용 잔고·실현 순손익·미실현 손익 요약 카드가 표시돼요.',
      metricHints: [
        { label: '가용 잔고', meaning: '주문·증거금으로 바로 쓸 수 있는 여유 USDT' },
        { label: '실현 순손익', meaning: '청산 완료 거래의 확정 손익(수수료 포함)' },
        { label: '미실현 손익', meaning: '보유 중 포지션의 실시간 평가 손익' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'home-guide-positions',
      chapter: 'home-guide',
      route: '/home',
      targetId: 'home-positions-section',
      interaction: 'spotlight',
      badge: '보유 포지션',
      title: '보유 종목을 누르면 상세 차트가 열려요',
      description:
        '각 종목의 전략(존리커버리·추세), 레버리지, 롱(L)/숏(S) 보유 수량과 실시간 손익을 한눈에 보여줘요. 종목을 누르면 전략 기준선이 그려진 차트로 이동해요.',
      missingTargetDescription:
        '봇이 포지션에 진입하면 이곳에 종목별 전략·레버리지·롱/숏 수량과 실시간 손익이 표시돼요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildMarketsGuideSteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'markets-guide-header',
      chapter: 'markets-guide',
      route: '/markets',
      targetId: 'markets-header-and-tabs',
      fallbackTargetId: 'markets-search',
      interaction: 'spotlight',
      badge: '종목 탐색',
      title: '변곡점 비교와 종목 관리를 여기서 열어요',
      description: isAdmin
        ? '상단 "변곡점 비교"에서 여러 종목의 추세 파동을 한 화면에 겹쳐 보고, "티커 추가"로 관심 종목을 바로 등록할 수 있어요.'
        : '상단 "변곡점 비교" 버튼으로 여러 종목의 추세 파동과 상대 수익률을 한 화면에서 비교할 수 있어요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'markets-guide-search',
      chapter: 'markets-guide',
      route: '/markets',
      targetId: 'markets-search',
      interaction: 'spotlight',
      badge: '검색 · 관심 종목',
      title: '한글 별칭과 빠른 칩으로 종목을 바로 찾아요',
      description:
        '엔비디아·금·BTC 같은 한글 별칭이나 빠른 칩으로 크립토·TradFi 시세를 찾고, 종목을 눌러 캔들 차트·전략·호가·체결 탭으로 바로 들어가세요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildActivityGuideSteps(): TutorialStep[] {
  return [
    {
      id: 'activity-guide-tabs',
      chapter: 'activity-guide',
      route: '/activity',
      targetId: 'activity-tabs',
      interaction: 'spotlight',
      badge: '전략별 필터',
      title: '전체·존리커버리·추세추종 성과를 나눠 봐요',
      description:
        '상단 탭을 전환하면 계좌 전체 손익뿐 아니라 존리커버리와 추세추종 전략별 실현손익·수수료·펀딩비를 따로 확인할 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'activity-guide-summary',
      chapter: 'activity-guide',
      route: '/activity',
      targetId: 'activity-summary',
      fallbackTargetId: 'activity-tabs',
      interaction: 'spotlight',
      badge: '성과 요약',
      title: '기준 원금 대비 수익률과 실질 자산을 확인해요',
      description:
        '기준 원금을 입력해 두면 수익률(%)과 실질 자산이 자동 계산돼요. 아래 종목별 손익 칩을 누르면 해당 종목의 체결 내역으로 바로 이동해요.',
      missingTargetDescription:
        '계좌를 선택하면 기준 원금 대비 수익률, 실질 자산, 실현 순손익과 종목별 손익 요약이 이곳에 표시돼요.',
      metricHints: [
        { label: '기준 원금', meaning: '수익률(%)과 실질 자산을 계산하는 기준 투자금' },
        { label: '실질 자산', meaning: '기준 원금 + 실현·미실현 손익 − 예상 청산 수수료' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'activity-guide-menu',
      chapter: 'activity-guide',
      route: '/activity',
      targetId: 'activity-drilldown-menu',
      fallbackTargetId: 'activity-summary',
      interaction: 'spotlight',
      badge: '세부 기록 메뉴',
      title: '성과 분석·원장 대조·체결·로그로 드릴다운해요',
      description:
        '익절 승률과 종목 기여도는 "성과 애널리틱스", 봇과 거래소 포지션 일치 여부는 "시스템 건전성·원장 대조"에서 바로 점검할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildSettingsGuideSteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'settings-guide-menu',
      chapter: 'settings-guide',
      route: '/settings',
      targetId: 'settings-menu-card',
      fallbackTargetId: 'settings-helper-card',
      interaction: 'spotlight',
      badge: isAdmin ? '운영 설정' : '계좌 · 전략 조회',
      title: isAdmin
        ? '자본·전략 배분, 거래소 계정, 메신저 알림을 관리해요'
        : '적용 중인 전략 배분과 연결된 계정을 확인해요',
      description: isAdmin
        ? '종목별 유닛·존 갭·마틴게일 설정, 모의/실전 거래소 API 계정 관리, Telegram·Slack 알림 연동 메뉴로 바로 이동할 수 있어요.'
        : '현재 계좌에 적용된 자본·전략 배분과 연결된 거래소 계정 목록을 안전하게 읽기 전용으로 확인할 수 있어요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'settings-guide-prefs',
      chapter: 'settings-guide',
      route: '/settings',
      targetId: 'settings-prefs-card',
      fallbackTargetId: 'settings-helper-card',
      interaction: 'spotlight',
      badge: '화면 · 반응 설정',
      title: '차트 말풍선·숫자 모션·진동을 취향대로 조절해요',
      description:
        '이 기기에만 저장되는 개인 설정이에요. 캔들 클릭 말풍선, 실시간 숫자 롤링, 모바일 진동과 화면 테마를 언제든 바꿀 수 있어요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'settings-guide-helper',
      chapter: 'settings-guide',
      route: '/settings',
      targetId: 'settings-helper-card',
      interaction: 'spotlight',
      badge: '헬퍼 모드 다시 보기',
      title: '핵심 4탭 투어와 모든 심화 가이드를 다시 열어요',
      description:
        '"핵심 투어 다시 시작"으로 전체 4탭 투어를 처음부터 다시 보거나, "화면별 심화 가이드 다시 보기"를 펼쳐 원하는 화면 가이드를 바로 실행할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildSymbolDetailSteps(): TutorialStep[] {
  return [
    {
      id: 'sd-chart-area',
      chapter: 'symbol-detail',
      route: '/markets/',
      targetId: 'symbol-chart-area',
      interaction: 'spotlight',
      badge: '종목 차트',
      title: '전략 기준선과 회복 구간 음영을 함께 봐요',
      description:
        '캔들을 누르면 해당 시점의 상세 수치와 체결 내역이 말풍선으로 떠요. 상단 "자세한 차트"를 켜면 6개 전략 기준선과 존 리커버리 회복 구간 음영까지 한눈에 볼 수 있어요.',
      metricHints: [
        { label: '롱/숏 평단', meaning: '현재 진입 중인 평균 단가 기준선' },
        { label: '익절 · 물타기', meaning: '목표 익절가와 다음 마틴게일 진입 기준선' },
        { label: '존 음영', meaning: '롱·숏 기준선 사이의 양방향 회복 구간' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'sd-chart-controls',
      chapter: 'symbol-detail',
      route: '/markets/',
      targetId: 'symbol-chart-controls',
      fallbackTargetId: 'symbol-chart-area',
      interaction: 'spotlight',
      badge: '타임프레임 · 차트 전환',
      title: '봉 간격을 바꾸고 캔들·라인 차트를 전환해요',
      description:
        '1분(1m)부터 일봉(1d)까지 타임프레임을 즉시 바꿀 수 있어요. 왼쪽 초기화 버튼으로 최신 캔들 위치로 돌아오고, 오른쪽 버튼으로 캔들 차트와 라인 차트를 오갈 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'sd-tabs',
      chapter: 'symbol-detail',
      route: '/markets/',
      targetId: 'symbol-detail-tabs',
      interaction: 'spotlight',
      badge: '상세 섹션',
      title: '차트·전략·호가·체결을 탭으로 전환해요',
      description:
        '이 종목의 보유 포지션과 전략 설정, 실시간 호가 잔량, 최근 체결 기록을 탭으로 오가며 볼 수 있어요. 각 탭에 처음 들어가면 탭별 맞춤 가이드도 자동으로 열려요.',
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildSymbolStrategySteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'ss-positions',
      chapter: 'symbol-strategy',
      route: '/markets/',
      targetId: 'symbol-strategy-positions',
      fallbackTargetId: 'symbol-strategy-panel',
      interaction: 'spotlight',
      badge: '보유 포지션',
      title: '이 종목의 롱·숏 보유 현황을 바로 확인해요',
      description:
        '현재 열려 있는 롱(LONG)·숏(SHORT) 포지션의 진입가, 보유 수량과 실시간 평가 손익을 방향별로 따로 보여줘요.',
      missingTargetDescription:
        '상단 계좌 범위에서 거래소 계좌를 선택하면 이 종목의 롱·숏 보유 포지션과 실시간 평가 손익이 이곳에 표시돼요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'ss-config',
      chapter: 'symbol-strategy',
      route: '/markets/',
      targetId: 'symbol-strategy-config',
      fallbackTargetId: 'symbol-strategy-panel',
      interaction: 'spotlight',
      badge: isAdmin ? '적용 전략 · 수정' : '적용 전략 · 미리보기',
      title: '적용 전략 파라미터와 마틴게일 투입을 점검해요',
      description: isAdmin
        ? '존리커버리·추세추종 배지와 배치 유닛, 존 갭, 목표 수익률, 1~3차 마틴게일 투입 예산을 한눈에 확인해요. 단일 존리커버리 모드에서는 이 자리에서 바로 수정·저장할 수 있고, 분리 전략 모드나 추세추종은 자본·전략 배분 화면에서 안전하게 변경해요.'
        : '존리커버리·추세추종 배지와 배치 유닛, 존 갭, 목표 수익률, 1~3차 마틴게일 투입 예산을 읽기 전용으로 확인할 수 있어요.',
      missingTargetDescription:
        '계좌가 연결되면 적용 전략(존리커버리·추세추종) 파라미터와 1~3차 마틴게일 추가 진입 투입 미리보기가 이곳에 표시돼요.',
      metricHints: [
        { label: '존 갭', meaning: '반대 방향 헤지·물타기가 발동하는 가격 간격(%)' },
        { label: '마틴게일 배수', meaning: '회복 단계마다 수량을 늘리는 배율(x)' },
        { label: '1~3차 미리보기', meaning: '현재 1유닛 금액 기준 단계별 필요 예산' },
      ],
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildOrderbookSteps(): TutorialStep[] {
  return [
    {
      id: 'ob-levels',
      chapter: 'orderbook',
      route: '/markets/',
      targetId: 'orderbook-levels',
      fallbackTargetId: 'orderbook-root',
      interaction: 'spotlight',
      badge: '호가 깊이',
      title: '매도·매수 호가와 누적 잔량 벽을 읽어요',
      description:
        '위 빨간색은 매도 호가, 아래 초록색은 매수 호가예요. 배경 막대가 길수록 대기 물량이 두껍다는 뜻이고, 종목 탭에서는 상위 10호가, 우측 "전체 화면"을 누르면 20호가까지 넓게 볼 수 있어요.',
      missingTargetDescription:
        '호가 데이터가 연결되면 매도·매수 상위 호가와 누적 잔량 막대, 실시간 연결 상태 배지가 표시돼요.',
      metricHints: [
        { label: '수량 / 누적', meaning: '단일 가격대 대기 물량과 최우선 호가부터의 누적 합계' },
        { label: '실시간 / 지연됨', meaning: '거래소 웹소켓 호가 스트림 연결 상태' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'ob-spread',
      chapter: 'orderbook',
      route: '/markets/',
      targetId: 'orderbook-spread',
      fallbackTargetId: 'orderbook-root',
      interaction: 'spotlight',
      badge: '마크가 · 스프레드',
      title: '청산 기준 마크가와 시장가 체감 비용을 봐요',
      description:
        '가운데 바에 표시되는 현재 마크가는 선물 미실현 손익과 청산의 기준 가격이에요. 스프레드가 넓을수록 시장가 주문 시 체감 슬리피지가 커질 수 있어요.',
      missingTargetDescription:
        '호가가 로드되면 매도와 매수 사이에 현재 마크가와 최우선 호가 차이(스프레드)가 표시돼요.',
      metricHints: [
        { label: '현재 마크가', meaning: '선물 평가 손익 및 강제 청산 계산 기준 가격' },
        { label: '스프레드', meaning: '최우선 매도가 − 최우선 매수가 (시장가 진입 비용 체감)' },
      ],
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildSymbolFillsSteps(): TutorialStep[] {
  return [
    {
      id: 'sf-list',
      chapter: 'symbol-fills',
      route: '/markets/',
      targetId: 'symbol-fills-list',
      fallbackTargetId: 'symbol-fills-panel',
      interaction: 'spotlight',
      badge: '종목 최근 체결',
      title: '이 종목의 최근 15건 진입·청산 흐름을 봐요',
      description:
        '롱·숏 방향 배지, 진입·청산 구분, 체결가와 수량을 최신순으로 정리해요. 청산 체결 오른쪽에는 수수료가 반영된 확정 순손익이 함께 표시돼요.',
      missingTargetDescription:
        '계좌가 연결되고 이 종목에서 진입이나 익절이 발생하면 최근 15건의 체결 내역과 청산 순손익이 이곳에 표시돼요.',
      metricHints: [
        { label: '진입 / 청산', meaning: '신규·물타기 진입과 익절·종료 청산 구분' },
        { label: '청산 순손익', meaning: '수수료를 반영한 해당 청산 건의 확정 손익' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'sf-all-btn',
      chapter: 'symbol-fills',
      route: '/markets/',
      targetId: 'symbol-fills-all-btn',
      fallbackTargetId: 'symbol-fills-panel',
      interaction: 'spotlight',
      badge: '전체 원장 이동',
      title: '더 많은 체결 이력과 합계는 전체 원장에서 봐요',
      description:
        '15건 이전 기록이나 수수료 전/후 손익 비교, 페이지 합계 스트립이 필요하면 "전체 체결 내역 보기"를 눌러 이 종목이 미리 필터된 원장으로 바로 이동하세요.',
      missingTargetDescription:
        '계좌 연결 후 하단 "전체 체결 내역 보기"를 누르면 이 종목으로 필터된 전체 체결 원장으로 이동할 수 있어요.',
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildInflectionSteps(): TutorialStep[] {
  return [
    {
      id: 'inf-scale-mode',
      chapter: 'inflection',
      route: '/inflection',
      targetId: 'inflection-scale-controls',
      fallbackTargetId: 'inflection-controls-bar',
      interaction: 'spotlight',
      badge: '비교 방식',
      title: '파동 비교와 % 비교를 목적에 맞게 골라요',
      description:
        '가격대가 완전히 다른 종목도 한 차트에 겹쳐 추세 동조성과 상대 강도를 바로 비교할 수 있어요.',
      metricHints: [
        { label: '파동 비교', meaning: '각 종목의 고점·저점에 맞춰 굴곡 동조성 비교' },
        { label: '% 비교', meaning: '첫 봉 종가(0%) 대비 상대 수익률 변화 비교' },
      ],
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'inf-pivot-window',
      chapter: 'inflection',
      route: '/inflection',
      targetId: 'inflection-pivot-controls',
      fallbackTargetId: 'inflection-chart-area',
      interaction: 'spotlight',
      badge: '피벗 민감도',
      title: 'n 값으로 고점·저점 변곡점 민감도를 조절해요',
      description:
        '양쪽 n개 봉을 기준으로 고점(H)과 저점(L)을 엄격히 교대 확정해요. 숫자가 작을수록 단기 변곡점을 촘촘하게, 클수록 큰 추세 전환만 굵직하게 잡아줘요.',
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildAnalyticsSteps(): TutorialStep[] {
  return [
    {
      id: 'an-kpis',
      chapter: 'analytics',
      route: '/activity/analytics',
      targetId: 'analytics-kpi-grid',
      interaction: 'spotlight',
      badge: '핵심 성과 KPI',
      title: '4가지 핵심 지표로 전략 효율을 점검해요',
      description:
        '총 순손익뿐 아니라 최근 체결 기준 익절 승률, 수수료가 수익에서 차지하는 비중, 현재 포지션에 묶인 증거금까지 한눈에 비교할 수 있어요.',
      missingTargetDescription:
        '계좌가 선택되고 거래가 쌓이면 총 순손익·익절 승률·수수료 부담률·활성 증거금 4대 KPI 카드가 여기에 표시돼요.',
      metricHints: [
        { label: '익절 승률', meaning: '최근 체결 100건 중 순이익(+)으로 청산된 비율' },
        { label: '수수료 부담률', meaning: '총 실현손익 대비 누적 거래 수수료 비중' },
        { label: '활성 증거금', meaning: '현재 보유 중인 포지션에 묶여 있는 증거금' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'an-contrib',
      chapter: 'analytics',
      route: '/activity/analytics',
      targetId: 'analytics-contrib-card',
      interaction: 'spotlight',
      badge: '종목 기여도',
      title: '어느 종목이 수익을 이끌었는지 바로 확인해요',
      description:
        '가장 큰 절대값 종목을 기준으로 왼쪽(손실)·오른쪽(수익) 막대 길이를 정규화했어요. 종목 행을 누르면 해당 종목의 방향별 포지션 이력으로 바로 이동해요.',
      missingTargetDescription:
        '거래가 누적되면 종목별 손익 기여도 막대가 표시되고, 종목을 눌러 방향별 포지션 이력으로 바로 드릴다운할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildHealthSteps(): TutorialStep[] {
  return [
    {
      id: 'hl-status',
      chapter: 'health',
      route: '/activity/health',
      targetId: 'health-status-grid',
      interaction: 'spotlight',
      badge: '시스템 상태',
      title: '엔진·스트림·거래 이력 검증 3가지를 확인해요',
      description:
        '자동매매 엔진 가동 여부, 거래소 포지션 실시간 스트림 연결 상태와 최근 이벤트 시각, 누락 없는 이력 검증 완료 여부를 가장 먼저 점검하는 영역이에요.',
      missingTargetDescription:
        '계좌를 선택하면 상단에 엔진·포지션 스트림·거래 이력 검증 3대 상태 카드가 표시돼요.',
      metricHints: [
        { label: '포지션 스트림', meaning: '거래소 실시간 체결·포지션 이벤트 수신 연결' },
        { label: '거래 이력 검증', meaning: '봇 원장과 거래소 체결 이력의 정합성 확인 상태' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'hl-recon',
      chapter: 'health',
      route: '/activity/health',
      targetId: 'health-recon-list',
      fallbackTargetId: 'health-tabs',
      interaction: 'spotlight',
      badge: '원장 대조',
      title: '봇 내부 기록과 거래소 실제 포지션을 대조해요',
      description:
        '각 종목의 봇 원장과 거래소 스냅샷이 일치하는지 비교해요. "차이 감지" 배지가 뜨면 아래 사유 코드와 롱/숏 포지션 레그를 확인해 원인을 바로 파악할 수 있어요.',
      missingTargetDescription:
        '봇이 종목을 관찰하기 시작하면 종목별 원장 대조 카드에 일치/차이 감지 배지와 포지션 스냅샷이 표시돼요.',
      metricHints: [
        { label: '일치 / 차이 감지', meaning: '봇 원장과 거래소 실제 포지션·주문 비교 결과' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'hl-recovery',
      chapter: 'health',
      route: '/activity/health',
      targetId: 'health-tabs',
      interaction: 'spotlight',
      badge: '복구 감사 탭',
      title: '"복구 감사" 탭에서 누락 보정 이력을 확인해요',
      description:
        '네트워크 끊김 등으로 생긴 미해결 데이터 갭, 자동 이력 복구 실행 기록, 미확인 주문 재조회 감사 내역은 오른쪽 "복구 감사" 탭에서 확인할 수 있어요.',
      missingTargetDescription:
        '계좌 연결 후 "복구 감사" 탭을 열면 미해결 갭·이력 복구 실행·주문 복구 감사 내역을 확인할 수 있어요.',
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildCyclesSteps(): TutorialStep[] {
  return [
    {
      id: 'cy-concept',
      chapter: 'cycles',
      route: '/activity/cycles',
      targetId: 'cycles-list',
      interaction: 'spotlight',
      badge: '존 리커버리 사이클',
      title: '진입부터 양방향 회복·최종 익절까지가 1사이클이에요',
      description:
        '1차 포지션 진입 후 가격이 반대로 움직이면 물타기와 반대 방향 헤지(롱/숏)로 회복을 시도하고, 최종 익절 또는 종료까지를 하나의 사이클로 묶어 보여줘요.',
      missingTargetDescription:
        '존 리커버리 사이클이 시작되거나 종료되면 1차 진입부터 회복·청산까지의 전 과정이 카드 형태로 이곳에 기록돼요.',
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'cy-metrics',
      chapter: 'cycles',
      route: '/activity/cycles',
      targetId: 'cycles-list',
      interaction: 'spotlight',
      badge: '사이클 지표',
      title: '진행 단계와 투입 증거금, 부분 집계 여부를 봐요',
      description:
        '오른쪽의 "n단계"는 마틴게일이 몇 차까지 진행됐는지 뜻해요. 일부 체결 기록이 아직 합산되지 않았을 때는 노란색 "부분 집계" 배지가 함께 표시돼요.',
      missingTargetDescription:
        '사이클 카드에서는 마틴게일 진행 단계(n단계), 투입 증거금, 롱·숏 수량, 부분 집계 경고 배지를 확인할 수 있어요.',
      metricHints: [
        { label: 'n단계', meaning: '해당 사이클에서 진행된 마틴게일 회복 회차' },
        { label: '부분 집계', meaning: '일부 체결이 누락되었거나 정산 중인 상태 안내' },
      ],
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildFillsSteps(): TutorialStep[] {
  return [
    {
      id: 'fl-subtotal',
      chapter: 'fills',
      route: '/activity/fills',
      targetId: 'fills-subtotal-strip',
      interaction: 'spotlight',
      badge: '페이지 합계',
      title: '현재 페이지에 보이는 체결의 손익·수수료 합계예요',
      description:
        '상단 요약 스트립은 지금 페이지에 표시된 체결 건수, 청산 실현 순손익 합계, USDT 기준 수수료 합계를 즉시 더해 보여줘요. BNB 등 비-USDT 수수료는 합계에서 제외되고 안내가 붙어요.',
      missingTargetDescription:
        '계좌를 선택하면 상단에 현재 페이지의 표시 건수·실현 순손익 합계·수수료 합계 스트립이 표시돼요.',
      metricHints: [
        { label: '비-USDT 제외', meaning: 'USDT 외 자산(BNB 등)으로 낸 수수료는 $ 합산 제외' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'fl-filter-list',
      chapter: 'fills',
      route: '/activity/fills',
      targetId: 'fills-list',
      fallbackTargetId: 'fills-filter-btn',
      interaction: 'spotlight',
      badge: '필터 · 미확정',
      title: '필터로 조건을 좁히고 수수료 전/후 손익을 비교해요',
      description:
        '우측 상단 "필터"에서 종목·진입/청산 구분·정렬 순서를 바꿀 수 있어요. 거래소 수수료 정산이 아직 확정되지 않은 체결은 노란색 "미확정" 배지로 표시돼요.',
      missingTargetDescription:
        '체결이 쌓이면 우측 상단 "필터"로 종목·진입/청산을 걸러 보고, 수수료 전 손익과 확정 순손익을 카드마다 비교할 수 있어요.',
      metricHints: [
        { label: '미확정', meaning: '수수료 정산 대기 중이거나 비-USDT 수수료로 순손익 보류' },
      ],
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildPositionsSteps(): TutorialStep[] {
  return [
    {
      id: 'pos-chips',
      chapter: 'positions',
      route: '/activity/positions',
      targetId: 'positions-symbol-chips',
      interaction: 'spotlight',
      badge: '종목 필터',
      title: '원하는 종목의 완료된 포지션만 모아볼 수 있어요',
      description:
        '상단 종목 칩을 눌러 특정 종목의 청산 완료 포지션만 골라보세요. 성과 애널리틱스에서 종목을 눌러 넘어오면 해당 종목이 자동으로 선택돼요.',
      missingTargetDescription:
        '계좌를 선택하면 상단에 종목 필터 칩이 나타나 원하는 종목의 완료된 롱·숏 포지션만 모아볼 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'pos-list',
      chapter: 'positions',
      route: '/activity/positions',
      targetId: 'positions-list',
      fallbackTargetId: 'positions-symbol-chips',
      interaction: 'spotlight',
      badge: '포지션 결과',
      title: '롱·숏 방향별 최종 순손익과 회복 회차를 확인해요',
      description:
        '각 카드 오른쪽 상단의 대표 숫자는 수수료를 뺀 최종 순손익이에요. 아래에서 진입가·청산가(또는 청산 사유·회복 회차)와 수수료 전 실현 손익을 함께 비교할 수 있어요.',
      missingTargetDescription:
        '포지션이 청산되면 이곳에 롱/숏 방향, 수수료 제외 최종 순손익, 진입·청산가 또는 회복 회차가 카드로 기록돼요.',
      metricHints: [
        { label: '최종 순손익', meaning: '실현 손익에서 거래 수수료를 차감한 순수익(net_pnl)' },
        { label: '회복 회차', meaning: '청산 전까지 존 리커버리 물타기·헤지가 진행된 횟수' },
      ],
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildOrdersSteps(): TutorialStep[] {
  return [
    {
      id: 'ord-status',
      chapter: 'orders',
      route: '/activity/orders',
      targetId: 'orders-status-chips',
      interaction: 'spotlight',
      badge: '주문 상태 필터',
      title: '체결·대기·취소 주문을 상태별로 빠르게 걸러요',
      description:
        '거래소로 전송된 모든 주문을 전체·체결·대기·취소 상태로 나누어 볼 수 있어요. 미체결 지정가 주문을 확인할 때는 "대기" 칩을 눌러 보세요.',
      missingTargetDescription:
        '계좌를 선택하면 전체·체결·대기·취소 상태 필터로 거래소 주문 원장을 걸러 볼 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'ord-list',
      chapter: 'orders',
      route: '/activity/orders',
      targetId: 'orders-list',
      fallbackTargetId: 'orders-status-chips',
      interaction: 'spotlight',
      badge: '출처 · 봇 동작',
      title: '주문 수집 경로와 봇의 의도를 함께 확인해요',
      description:
        '오른쪽 배지로 웹소켓 실시간 수신("실시간")인지 REST 재조회 보정("조회")인지 구분해요. 카드 하단에서는 봇 동작(진입·익절·회복 등)과 거래소 주문번호를 확인할 수 있어요.',
      missingTargetDescription:
        '주문이 발생하면 실시간(WS)/조회(REST) 출처 배지와 봇 동작, 체결/주문 수량, 거래소 주문번호가 표시돼요.',
      metricHints: [
        { label: '실시간 / 조회', meaning: '웹소켓 즉시 수신 주문 vs REST API 재조회 보정 주문' },
        { label: '봇 동작', meaning: '봇이 이 주문을 낸 목적(진입·익절·회복 등)' },
      ],
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildIncomeSteps(): TutorialStep[] {
  return [
    {
      id: 'inc-summary',
      chapter: 'income',
      route: '/activity/income',
      targetId: 'income-summary-grid',
      interaction: 'spotlight',
      badge: '비용 · 정산 요약',
      title: '거래 수수료와 펀딩비 합계를 한눈에 구분해요',
      description:
        '매매할 때마다 빠져나가는 거래 수수료와, 선물 포지션을 들고 있을 때 주기적으로 주고받는 펀딩비 합계를 따로 집계해 보여줘요.',
      missingTargetDescription:
        '수수료나 펀딩비 정산 내역이 쌓이면 상단에 거래 수수료 합계와 펀딩비 합계 요약 카드가 표시돼요.',
      metricHints: [
        { label: '거래 수수료', meaning: '포지션 진입·청산 체결 시 거래소에 지불하는 비용' },
        { label: '펀딩비', meaning: '선물 보유 중 주기 정산 (+는 수령, −는 지급)' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'inc-list',
      chapter: 'income',
      route: '/activity/income',
      targetId: 'income-list',
      fallbackTargetId: 'income-summary-grid',
      interaction: 'spotlight',
      badge: '개별 정산 내역',
      title: '종목·자산 단위의 개별 정산 기록을 확인해요',
      description:
        '각 정산 시각별로 어떤 종목에서 어느 자산(USDT, BNB 등)으로 얼마가 가감되었는지 최신순으로 확인할 수 있어요.',
      missingTargetDescription:
        '정산 이벤트가 발생하면 종목별·자산별 개별 수수료와 펀딩비 내역이 최신순으로 기록돼요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildLogsSteps(): TutorialStep[] {
  return [
    {
      id: 'log-levels',
      chapter: 'logs',
      route: '/activity/logs',
      targetId: 'logs-level-chips',
      fallbackTargetId: 'logs-controls-bar',
      interaction: 'spotlight',
      badge: '로그 레벨 필터',
      title: '원하는 이벤트 종류만 골라 봇 동작을 추적해요',
      description:
        '전체 로그가 많을 때는 상단 레벨 칩으로 보고 싶은 기록만 추려보세요. 주문·체결 흐름은 TRADE, 사이클 전환은 CYCLE로 빠르게 확인할 수 있어요.',
      missingTargetDescription:
        '계좌를 선택하면 ALL·INFO·TRADE·CYCLE 레벨 필터로 봇 실행 로그를 분류해 볼 수 있어요.',
      metricHints: [
        { label: 'INFO', meaning: '봇 상태 변화 및 일반 동작 안내' },
        { label: 'TRADE / CYCLE', meaning: '주문·체결 이벤트와 존 리커버리 사이클 전환' },
      ],
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'log-controls',
      chapter: 'logs',
      route: '/activity/logs',
      targetId: 'logs-action-controls',
      fallbackTargetId: 'logs-list',
      interaction: 'spotlight',
      badge: '실시간 제어',
      title: '5초 자동 갱신을 멈추거나 화면만 깔끔히 비워요',
      description:
        '로그는 5초마다 자동 갱신돼요. 긴 메시지를 천천히 읽을 땐 "일시정지"를 누르고, 새 로그만 보고 싶을 땐 "화면 비우기"를 쓰세요. 화면을 비워도 서버의 실제 로그 파일은 지워지지 않아요.',
      missingTargetDescription:
        '로그는 5초마다 자동 갱신되며, 일시정지로 화면을 고정하거나 화면 비우기로 보기 영역만 정리할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildStrategySteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'st-capital-units',
      chapter: 'strategy',
      route: '/settings/strategy',
      targetId: 'strategy-capital-card',
      interaction: 'spotlight',
      badge: '자본 · 유닛',
      title: '운용 자본 ÷ 총 유닛 = 1유닛 예산이에요',
      description: isAdmin
        ? '전체 운용 자본을 총 유닛 수로 나눈 금액이 기본 진입 단위예요. 배정 합계가 총 유닛 수를 넘지 않도록 하단 막대에서 실시간으로 확인하며 조정해요.'
        : '전체 운용 자본을 총 유닛 수로 나눈 1유닛 금액을 기준으로 종목별 진입 규모와 마틴게일 예산이 계산돼요.',
      missingTargetDescription:
        '계좌가 연결되면 운용 자본과 총 유닛 수, 1유닛당 배정 금액 계산 카드가 여기에 표시돼요.',
      metricHints: [
        { label: '1유닛 금액', meaning: '운용 자본 ÷ 총 유닛 수 (최소 배분 단위)' },
        { label: '배정 합계', meaning: '존리커버리 + 추세추종 배정 유닛 총합' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'st-symbol-list',
      chapter: 'strategy',
      route: '/settings/strategy',
      targetId: 'strategy-symbol-list',
      interaction: 'spotlight',
      badge: '종목별 전략',
      title: '종목을 누르면 전략 세부 수치를 볼 수 있어요',
      description: isAdmin
        ? '각 종목에 존 리커버리(양방향 회복·마틴게일 배수) 또는 추세추종(목표 익절률)을 배정하고, 1~3차 마틴게일 투입 금액을 미리 보면서 저장할 수 있어요.'
        : '각 종목에 적용된 존 리커버리(존 갭·익절·마틴게일 배수)와 추세추종 목표 익절률을 눌러 상세히 확인할 수 있어요.',
      missingTargetDescription:
        '계좌 연결 후 이 영역에서 종목별 존 리커버리·추세추종 배분과 마틴게일 설정을 확인할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildAccountsSteps(isAdmin: boolean): TutorialStep[] {
  return [
    {
      id: 'acc-mode-tabs',
      chapter: 'accounts',
      route: '/settings/accounts',
      targetId: 'accounts-mode-tabs',
      interaction: 'spotlight',
      badge: '모드 분리 조회',
      title: '모의(DEMO)와 실전(LIVE) 계정을 분리해 관리해요',
      description:
        '탭을 전환하면 바이낸스·바이비트에 연결된 모의 계정과 실전 계정을 섞이지 않게 따로 확인할 수 있어요.',
      fingerPlacement: 'bottom-center',
    },
    {
      id: 'acc-list',
      chapter: 'accounts',
      route: '/settings/accounts',
      targetId: 'accounts-list',
      fallbackTargetId: 'accounts-mode-tabs',
      interaction: 'spotlight',
      badge: isAdmin ? '계정 전환 · 연동' : '계정 전환',
      title: isAdmin
        ? '계정을 전환하거나 새 거래소 API를 연동해요'
        : '계정 현황을 확인하고 조회할 계좌를 전환해요',
      description: isAdmin
        ? '카드마다 활성 종목 수·총 손익·현재 선택됨 배지를 확인할 수 있어요. "선택"으로 즉시 전환하고, 상단 "계정 추가"로 새 API를 연결해요. 연동을 해제해도 거래소의 실제 포지션은 자동 청산되지 않으니 유의하세요.'
        : '카드마다 활성 종목 수·총 손익·현재 선택됨 배지를 확인할 수 있어요. 다른 계정을 살펴보려면 카드의 "선택" 버튼을 눌러 바로 전환해 보세요.',
      missingTargetDescription: isAdmin
        ? '아직 연결된 계정이 없어요. 상단 "계정 추가" 버튼으로 거래소 API 키를 연결하면 이곳에 계정 카드와 현황이 표시돼요.'
        : '등록된 거래소 계정이 생기면 이곳에 활성 종목 수와 총 손익이 표시되며, "선택"으로 조회 계좌를 전환할 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildAccountNewSteps(): TutorialStep[] {
  return [
    {
      id: 'accnew-probe',
      chapter: 'account-new',
      route: '/settings/accounts/new',
      targetId: 'account-new-form',
      fallbackTargetId: 'account-new-steps',
      interaction: 'spotlight',
      badge: '1단계 · 연결 검증',
      title: '거래소·모드를 고르고 API 키를 검증해요',
      description:
        '바이낸스/바이비트와 모의·실전 모드를 선택한 뒤 API Key와 Secret을 입력해 "연결 검증하기"를 누르세요. 실전(LIVE) API 키는 거래소 설정에서 반드시 출금 권한이 꺼져 있는지 확인해 주세요.',
      metricHints: [
        { label: '출금 권한 OFF', meaning: '선물 조회·주문 권한만 켜고 출금 권한은 비활성 권장' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'accnew-steps',
      chapter: 'account-new',
      route: '/settings/accounts/new',
      targetId: 'account-new-steps',
      interaction: 'spotlight',
      badge: '2단계 · 권한 점검',
      title: '검증 통과 후 헤지 모드와 권한을 확인하고 등록해요',
      description:
        '2단계 화면에서는 양방향 존 리커버리에 필요한 "헤지 모드 활성", "포트폴리오 마진" 여부, "선물 주문 권한"을 자동으로 점검해 줘요. 구분하기 쉬운 별칭을 붙여 등록을 마치세요.',
      metricHints: [
        { label: '헤지 모드', meaning: '롱·숏 양방향 동시 보유를 위해 필수인 포지션 모드' },
        { label: '포트폴리오 마진', meaning: '사용 중이면 자동매매보다 조회용으로 권장' },
      ],
      fingerPlacement: 'bottom-center',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

function buildNotificationsSteps(): TutorialStep[] {
  return [
    {
      id: 'noti-providers',
      chapter: 'notifications',
      route: '/settings/notifications',
      targetId: 'notifications-telegram-card',
      fallbackTargetId: 'notifications-grid',
      interaction: 'spotlight',
      badge: '메신저 연동',
      title: 'Telegram과 Slack 봇을 연결해 실시간 알림을 받아요',
      description:
        '이미 저장된 봇 토큰은 비워두고 저장해도 그대로 유지돼요. Slack은 채널 ID를 비워두면 봇이 초대된 채널을 자동으로 찾아주고, 상단 배지로 최근 발송 상태를 바로 확인할 수 있어요.',
      missingTargetDescription:
        '거래소 계정을 먼저 연결하면 이곳에서 Telegram·Slack 봇 토큰과 채팅/채널 ID를 설정하고 발송 상태를 확인할 수 있어요.',
      metricHints: [
        { label: '토큰 유지', meaning: '토큰 칸을 비워두고 저장하면 기존 저장 토큰 그대로 사용' },
        { label: 'Slack 자동 탐색', meaning: '채널 ID를 비워두면 봇이 초대된 채널로 자동 발송' },
      ],
      fingerPlacement: 'bottom-right',
    },
    {
      id: 'noti-interval',
      chapter: 'notifications',
      route: '/settings/notifications',
      targetId: 'notifications-grid',
      interaction: 'spotlight',
      badge: '리포트 주기',
      title: '이벤트 알림만 받을지, 정기 리포트를 받을지 골라요',
      description:
        '정기 리포트 발송 주기를 "비활성 (이벤트만)"으로 두면 체결·경고 같은 중요 이벤트만 받고, 5분~24시간을 고르면 계좌 손익 요약을 주기적으로 받아볼 수 있어요.',
      missingTargetDescription:
        '계정 연결 후 각 메신저 카드에서 "비활성 (이벤트만)" 또는 5분~24시간 정기 리포트 주기를 고를 수 있어요.',
      fingerPlacement: 'bottom-right',
      primaryCtaLabel: '가이드 완료',
    },
  ];
}

export function getStepsForChapter(
  chapter: TutorialChapterId,
  role: AuthRole | null,
): TutorialStep[] {
  if (!isChapterAccessibleForRole(chapter, role)) {
    return [];
  }
  const isAdmin = role === 'admin';
  switch (chapter) {
    case 'core':
      return buildCoreSteps(isAdmin);
    case 'home-guide':
      return buildHomeGuideSteps(isAdmin);
    case 'markets-guide':
      return buildMarketsGuideSteps(isAdmin);
    case 'activity-guide':
      return buildActivityGuideSteps();
    case 'settings-guide':
      return buildSettingsGuideSteps(isAdmin);
    case 'symbol-detail':
      return buildSymbolDetailSteps();
    case 'symbol-strategy':
      return buildSymbolStrategySteps(isAdmin);
    case 'orderbook':
      return buildOrderbookSteps();
    case 'symbol-fills':
      return buildSymbolFillsSteps();
    case 'inflection':
      return buildInflectionSteps();
    case 'analytics':
      return buildAnalyticsSteps();
    case 'health':
      return buildHealthSteps();
    case 'cycles':
      return buildCyclesSteps();
    case 'fills':
      return buildFillsSteps();
    case 'positions':
      return buildPositionsSteps();
    case 'orders':
      return buildOrdersSteps();
    case 'income':
      return buildIncomeSteps();
    case 'logs':
      return buildLogsSteps();
    case 'strategy':
      return buildStrategySteps(isAdmin);
    case 'accounts':
      return buildAccountsSteps(isAdmin);
    case 'account-new':
      return buildAccountNewSteps();
    case 'notifications':
      return buildNotificationsSteps();
  }
}

export function resolveRootTabChapterForPath(
  pathname: string,
): RootTabChapterId | null {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/home') return 'home-guide';
  if (normalized === '/markets') return 'markets-guide';
  if (normalized === '/activity') return 'activity-guide';
  if (normalized === '/settings') return 'settings-guide';
  return null;
}

export function resolveSpecialistChapterForPath(
  pathname: string,
  search = '',
): DeepScreenChapterId | null {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  // Markets & Trading Chart (check /orderbook BEFORE /markets/:symbol)
  if (/^\/markets\/[^/]+\/orderbook$/.test(normalized)) return 'orderbook';
  if (/^\/markets\/[^/]+$/.test(normalized)) {
    const tab = search ? new URLSearchParams(search).get('tab') : null;
    if (tab === 'strategy') return 'symbol-strategy';
    if (tab === 'orderbook') return 'orderbook';
    if (tab === 'fills') return 'symbol-fills';
    return 'symbol-detail';
  }
  if (normalized === '/inflection') return 'inflection';

  // Activity sub-routes
  if (normalized === '/activity/analytics') return 'analytics';
  if (normalized === '/activity/health') return 'health';
  if (normalized === '/activity/cycles') return 'cycles';
  if (normalized === '/activity/fills') return 'fills';
  if (normalized === '/activity/positions') return 'positions';
  if (normalized === '/activity/orders') return 'orders';
  if (normalized === '/activity/income') return 'income';
  if (normalized === '/activity/logs') return 'logs';

  // Settings sub-routes (check /settings/accounts/new BEFORE /settings/accounts)
  if (normalized === '/settings/strategy') return 'strategy';
  if (normalized === '/settings/accounts/new') return 'account-new';
  if (normalized === '/settings/accounts') return 'accounts';
  if (normalized === '/settings/notifications') return 'notifications';

  return null;
}
