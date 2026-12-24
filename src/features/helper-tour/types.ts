export type RootTabChapterId =
  | 'home-guide'
  | 'markets-guide'
  | 'activity-guide'
  | 'settings-guide';

export type DeepScreenChapterId =
  | 'symbol-detail'
  | 'symbol-strategy'
  | 'orderbook'
  | 'symbol-fills'
  | 'inflection'
  | 'analytics'
  | 'health'
  | 'cycles'
  | 'fills'
  | 'positions'
  | 'orders'
  | 'income'
  | 'logs'
  | 'strategy'
  | 'accounts'
  | 'account-new'
  | 'notifications';

export type TutorialChapterId = 'core' | RootTabChapterId | DeepScreenChapterId;

export type TutorialChapterGroup = 'markets' | 'activity' | 'settings';

export type TutorialInteractionMode =
  | 'welcome'
  | 'spotlight'
  | 'click-through';

export type FingerPlacement = 'bottom-right' | 'bottom-center' | 'top-center' | 'top-right';

export interface TutorialMetricHint {
  label: string;
  meaning: string;
}

export interface TutorialStep {
  id: string;
  chapter: TutorialChapterId;
  /** Route required before anchoring this step. */
  route: string;
  /** Semantic data-tour-id attribute to highlight; omitted for centered cards. */
  targetId?: string;
  /** Optional fallback data-tour-id when primary target is absent or hidden. */
  fallbackTargetId?: string;
  /** Role filter: 'all' (default), 'admin', or 'guest'. */
  audience?: 'all' | 'admin' | 'guest';
  interaction: TutorialInteractionMode;
  /** Target route when click-through navigates to another tab. */
  advanceOnRoute?: string;
  badge: string;
  title: string;
  description: string;
  /** Extra fallback description shown if neither targetId nor fallbackTargetId is visible. */
  missingTargetDescription?: string;
  /** Optional concise metric formula/legend items shown inside the speech bubble. */
  metricHints?: TutorialMetricHint[];
  fingerPlacement?: FingerPlacement;
  primaryCtaLabel?: string;
}

export interface TutorialChapterMeta {
  id: TutorialChapterId;
  group?: TutorialChapterGroup;
  title: string;
  shortLabel: string;
  description: string;
  entryRoute: string;
  /** Restrict visibility & auto-launch to admin-only routes when set to 'admin'. */
  audience?: 'all' | 'admin';
}

export interface HelperTourStorageState {
  version: 1;
  coreCompleted: boolean;
  coreDismissed: boolean;
  screenGuidesEnabled: boolean;
  completedChapters: Partial<Record<TutorialChapterId, boolean>>;
}

export interface StartChapterOptions {
  navigateToEntry?: boolean;
  skipWelcome?: boolean;
  /** Optional override entry path (e.g. /markets/BTCUSDT) */
  entryPathOverride?: string;
}

export interface HelperTourContextValue {
  isActive: boolean;
  activeChapter: TutorialChapterId | null;
  activeStepIndex: number;
  activeSteps: TutorialStep[];
  currentStep: TutorialStep | null;
  storageState: HelperTourStorageState;
  startChapter: (chapter: TutorialChapterId, options?: StartChapterOptions) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
  setScreenGuidesEnabled: (enabled: boolean) => void;
  resetAllGuides: () => void;
  resetDeepScreenGuides: () => void;
  canStartChapter: (chapter: TutorialChapterId) => boolean;
}
