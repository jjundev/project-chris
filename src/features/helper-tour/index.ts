export {
  HelperTourProvider,
  useHelperTour,
  useOptionalHelperTour,
  DEFAULT_AUTO_LAUNCH_DELAY_MS,
  type HelperTourProviderProps,
} from './HelperTourContext';
export { HelperTourOverlay } from './HelperTourOverlay';
export { TutorialFingerIcon } from './TutorialFingerIcon';
export {
  TUTORIAL_CHAPTERS,
  DEEP_SCREEN_CHAPTER_GROUPS,
  SPECIALIST_CHAPTER_IDS,
  getStepsForChapter,
  isChapterAccessibleForRole,
  resolveRootTabChapterForPath,
  resolveSpecialistChapterForPath,
  type DeepScreenChapterGroupConfig,
} from './tourScripts';
export {
  DEFAULT_HELPER_TOUR_STATE,
  readHelperTourState,
  writeHelperTourState,
  markChapterCompletedInState,
  markChapterDismissedInState,
  resetHelperTourState,
  resetDeepScreenGuidesInState,
} from './tourStorage';
export {
  computeBubblePlacement,
  computeFingerPosition,
  expandSpotlightRect,
  findVisibleTourTarget,
  type TourRect,
  type ViewportSize,
  type BubbleSize,
  type ResolvedBubblePlacement,
  type ComputedBubblePosition,
  type ComputedFingerPosition,
} from './tourLayout';
export type {
  RootTabChapterId,
  DeepScreenChapterId,
  TutorialChapterGroup,
  TutorialChapterId,
  TutorialInteractionMode,
  FingerPlacement,
  TutorialMetricHint,
  TutorialStep,
  TutorialChapterMeta,
  HelperTourStorageState,
  StartChapterOptions,
  HelperTourContextValue,
} from './types';
