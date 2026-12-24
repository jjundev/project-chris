import { beforeEach, describe, expect, it } from 'vitest';
import { clearAccountScopedStorage, STORAGE_KEYS } from '@/core/storage/storageKeys';
import {
  computeBubblePlacement,
  computeFingerPosition,
  expandSpotlightRect,
  VIEWPORT_GUTTER_PX,
} from '../tourLayout';
import {
  DEEP_SCREEN_CHAPTER_GROUPS,
  getStepsForChapter,
  isChapterAccessibleForRole,
  resolveRootTabChapterForPath,
  resolveSpecialistChapterForPath,
  SPECIALIST_CHAPTER_IDS,
} from '../tourScripts';
import {
  DEFAULT_HELPER_TOUR_STATE,
  markChapterCompletedInState,
  markChapterDismissedInState,
  readHelperTourState,
  resetDeepScreenGuidesInState,
  resetHelperTourState,
  writeHelperTourState,
} from '../tourStorage';

describe('helper-tour pure layout & geometry', () => {
  it('places speech bubble below target when bottom space is sufficient and tracks caretX', () => {
    const pos = computeBubblePlacement(
      { top: 20, left: 24, width: 180, height: 40 },
      { width: 320, height: 200 },
      { width: 375, height: 812 },
    );

    expect(pos.placement).toBe('bottom');
    expect(pos.top).toBeGreaterThan(60);
    expect(pos.left).toBeGreaterThanOrEqual(VIEWPORT_GUTTER_PX);
    expect(pos.left + 320).toBeLessThanOrEqual(375 - VIEWPORT_GUTTER_PX);
    expect(pos.caretX).not.toBeNull();
    expect(pos.caretX!).toBeGreaterThanOrEqual(22);
    expect(pos.caretX!).toBeLessThanOrEqual(320 - 22);
  });

  it('flips speech bubble above target when target is near bottom nav on 375px mobile', () => {
    const pos = computeBubblePlacement(
      { top: 740, left: 100, width: 80, height: 56 },
      { width: 320, height: 220 },
      { width: 375, height: 812 },
    );

    expect(pos.placement).toBe('top');
    expect(pos.top + 220).toBeLessThan(740);
    expect(pos.left).toBeGreaterThanOrEqual(VIEWPORT_GUTTER_PX);
  });

  it('falls back to centered placement with null caretX when targetRect is null', () => {
    const pos = computeBubblePlacement(
      null,
      { width: 340, height: 220 },
      { width: 960, height: 720 },
    );

    expect(pos.placement).toBe('center');
    expect(pos.caretX).toBeNull();
    expect(pos.left).toBe(Math.round((960 - 340) / 2));
    expect(pos.top).toBe(Math.round((720 - 220) / 2));
  });

  it('points finger downward when spotlight sits near the bottom viewport edge', () => {
    const finger = computeFingerPosition(
      { top: 740, left: 110, width: 70, height: 56 },
      'top',
      'bottom-center',
      { width: 375, height: 812 },
    );

    expect(finger.direction).toBe('down');
    expect(finger.top).toBeLessThan(740);
  });

  it('expands spotlight rect with padding while clamping inside viewport bounds', () => {
    const expanded = expandSpotlightRect(
      { top: 2, left: 2, width: 371, height: 48 },
      { width: 375, height: 812 },
      8,
    );

    expect(expanded.left).toBe(4);
    expect(expanded.top).toBe(4);
    expect(expanded.left + expanded.width).toBeLessThanOrEqual(371);
  });
});

describe('helper-tour scripts & role branching', () => {
  it('omits Admin-only controls copy from Guest core tour and keeps Admin copy for Admin', () => {
    const adminSteps = getStepsForChapter('core', 'admin');
    const guestSteps = getStepsForChapter('core', 'guest');

    expect(adminSteps.length).toBeGreaterThanOrEqual(8);
    expect(guestSteps.length).toBe(adminSteps.length);

    const adminBanner = adminSteps.find((s) => s.id === 'core-home-banner');
    const guestBanner = guestSteps.find((s) => s.id === 'core-home-banner');
    expect(adminBanner?.description).toContain('봇 제어');
    expect(guestBanner?.description).not.toContain('봇 제어');

    const adminMarkets = adminSteps.find((s) => s.id === 'core-markets-overview');
    const guestMarkets = guestSteps.find((s) => s.id === 'core-markets-overview');
    expect(adminMarkets?.description).toContain('티커 추가');
    expect(guestMarkets?.description).not.toContain('티커 추가');
  });

  it('resolves all 17 deep-screen routes and symbol-detail ?tab= queries accurately', () => {
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT')).toBe('symbol-detail');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '')).toBe('symbol-detail');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '?tab=chart')).toBe('symbol-detail');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '?tab=unknown')).toBe('symbol-detail');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '?tab=strategy')).toBe(
      'symbol-strategy',
    );
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '?tab=orderbook')).toBe('orderbook');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT', '?tab=fills')).toBe('symbol-fills');
    expect(resolveSpecialistChapterForPath('/markets/BTCUSDT/orderbook')).toBe('orderbook');
    expect(resolveSpecialistChapterForPath('/inflection')).toBe('inflection');
    expect(resolveSpecialistChapterForPath('/activity/analytics')).toBe('analytics');
    expect(resolveSpecialistChapterForPath('/activity/health')).toBe('health');
    expect(resolveSpecialistChapterForPath('/activity/cycles')).toBe('cycles');
    expect(resolveSpecialistChapterForPath('/activity/fills')).toBe('fills');
    expect(resolveSpecialistChapterForPath('/activity/positions')).toBe('positions');
    expect(resolveSpecialistChapterForPath('/activity/orders')).toBe('orders');
    expect(resolveSpecialistChapterForPath('/activity/income')).toBe('income');
    expect(resolveSpecialistChapterForPath('/activity/logs')).toBe('logs');
    expect(resolveSpecialistChapterForPath('/settings/strategy')).toBe('strategy');
    expect(resolveSpecialistChapterForPath('/settings/accounts')).toBe('accounts');
    expect(resolveSpecialistChapterForPath('/settings/accounts/new')).toBe('account-new');
    expect(resolveSpecialistChapterForPath('/settings/notifications')).toBe('notifications');

    expect(resolveSpecialistChapterForPath('/home')).toBeNull();
    expect(resolveSpecialistChapterForPath('/markets')).toBeNull();
    expect(resolveSpecialistChapterForPath('/activity')).toBeNull();
    expect(resolveSpecialistChapterForPath('/settings')).toBeNull();

    expect(resolveRootTabChapterForPath('/home')).toBe('home-guide');
    expect(resolveRootTabChapterForPath('/markets')).toBe('markets-guide');
    expect(resolveRootTabChapterForPath('/activity')).toBe('activity-guide');
    expect(resolveRootTabChapterForPath('/settings')).toBe('settings-guide');
    expect(resolveRootTabChapterForPath('/markets/BTCUSDT')).toBeNull();
    expect(getStepsForChapter('home-guide', 'admin')).toHaveLength(4);
    expect(getStepsForChapter('markets-guide', 'admin')).toHaveLength(2);
    expect(getStepsForChapter('activity-guide', 'admin')).toHaveLength(3);
    expect(getStepsForChapter('settings-guide', 'admin')).toHaveLength(3);
  });

  it('builds valid steps for all 17 deep-screen chapters and enforces role filtering', () => {
    expect(SPECIALIST_CHAPTER_IDS).toHaveLength(17);
    expect(DEEP_SCREEN_CHAPTER_GROUPS.map((g) => g.id)).toEqual([
      'markets',
      'activity',
      'settings',
    ]);

    for (const id of SPECIALIST_CHAPTER_IDS) {
      const adminSteps = getStepsForChapter(id, 'admin');
      expect(adminSteps.length).toBeGreaterThanOrEqual(2);
      for (const step of adminSteps) {
        expect(step.badge.length).toBeGreaterThan(0);
        expect(step.title.length).toBeGreaterThan(0);
        expect(step.description.length).toBeGreaterThan(0);
      }
    }

    // Symbol-detail 4-tab chapters
    expect(getStepsForChapter('symbol-detail', 'admin')).toHaveLength(3);
    const adminSymStrategy = getStepsForChapter('symbol-strategy', 'admin');
    const guestSymStrategy = getStepsForChapter('symbol-strategy', 'guest');
    expect(adminSymStrategy).toHaveLength(2);
    expect(guestSymStrategy).toHaveLength(2);
    expect(adminSymStrategy[1]?.description).toContain('바로 수정·저장');
    expect(guestSymStrategy[1]?.description).not.toContain('바로 수정·저장');
    expect(getStepsForChapter('symbol-fills', 'admin')).toHaveLength(2);

    expect(isChapterAccessibleForRole('account-new', 'admin')).toBe(true);
    expect(isChapterAccessibleForRole('account-new', 'guest')).toBe(false);
    expect(isChapterAccessibleForRole('notifications', 'guest')).toBe(false);
    expect(getStepsForChapter('account-new', 'guest')).toEqual([]);
    expect(getStepsForChapter('notifications', 'guest')).toEqual([]);

    const adminAccounts = getStepsForChapter('accounts', 'admin');
    const guestAccounts = getStepsForChapter('accounts', 'guest');
    expect(adminAccounts[1]?.description).toContain('계정 추가');
    expect(guestAccounts[1]?.description).not.toContain('계정 추가');
  });
});

describe('helper-tour storage persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('falls back cleanly on corrupt JSON or mismatched schema version', () => {
    window.localStorage.setItem(STORAGE_KEYS.HELPER_TUTORIAL, '{bad-json');
    expect(readHelperTourState()).toEqual(DEFAULT_HELPER_TOUR_STATE);

    window.localStorage.setItem(
      STORAGE_KEYS.HELPER_TUTORIAL,
      JSON.stringify({ version: 99, coreCompleted: true }),
    );
    expect(readHelperTourState()).toEqual(DEFAULT_HELPER_TOUR_STATE);
  });

  it('persists completion/dismissal and survives clearAccountScopedStorage on logout', () => {
    let state = readHelperTourState();
    state = writeHelperTourState(markChapterCompletedInState(state, 'core'));
    state = writeHelperTourState(markChapterDismissedInState(state, 'inflection'));

    window.localStorage.setItem(STORAGE_KEYS.basePrincipal('acc-1'), '1000');
    clearAccountScopedStorage();

    // Account-scoped key removed, helper tutorial state preserved
    expect(window.localStorage.getItem(STORAGE_KEYS.basePrincipal('acc-1'))).toBeNull();
    const afterLogout = readHelperTourState();
    expect(afterLogout.coreCompleted).toBe(true);
    expect(afterLogout.completedChapters.core).toBe(true);
    expect(afterLogout.completedChapters.inflection).toBe(true);

    // Reset deep guides preserves coreCompleted while clearing deep chapters
    state = writeHelperTourState(markChapterCompletedInState(afterLogout, 'analytics'));
    state = writeHelperTourState(markChapterCompletedInState(state, 'health'));
    state = writeHelperTourState(markChapterCompletedInState(state, 'symbol-strategy'));
    state = writeHelperTourState(markChapterCompletedInState(state, 'symbol-fills'));
    expect(readHelperTourState().completedChapters.analytics).toBe(true);
    expect(readHelperTourState().completedChapters.health).toBe(true);
    expect(readHelperTourState().completedChapters['symbol-strategy']).toBe(true);
    expect(readHelperTourState().completedChapters['symbol-fills']).toBe(true);

    const deepReset = writeHelperTourState(resetDeepScreenGuidesInState(state));
    expect(deepReset.coreCompleted).toBe(true);
    expect(deepReset.completedChapters.core).toBe(true);
    expect(deepReset.completedChapters.inflection).toBeUndefined();
    expect(deepReset.completedChapters.analytics).toBeUndefined();
    expect(deepReset.completedChapters.health).toBeUndefined();
    expect(deepReset.completedChapters['symbol-strategy']).toBeUndefined();
    expect(deepReset.completedChapters['symbol-fills']).toBeUndefined();

    // Reset preserves screenGuidesEnabled while clearing completion flags
    const reset = writeHelperTourState(
      resetHelperTourState({ ...afterLogout, screenGuidesEnabled: false }),
    );
    expect(reset.coreCompleted).toBe(false);
    expect(reset.completedChapters).toEqual({});
    expect(reset.screenGuidesEnabled).toBe(false);
  });
});
