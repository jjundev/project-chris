import type { FingerPlacement } from './types';

export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface BubbleSize {
  width: number;
  height: number;
}

export type ResolvedBubblePlacement = 'bottom' | 'top' | 'center';

export interface ComputedBubblePosition {
  placement: ResolvedBubblePlacement;
  top: number;
  left: number;
  /** Caret horizontal offset relative to bubble left edge (px), or null when centered */
  caretX: number | null;
}

export interface ComputedFingerPosition {
  top: number;
  left: number;
  /** Direction the finger points toward the highlighted target */
  direction: 'up-left' | 'up' | 'down';
}

export const VIEWPORT_GUTTER_PX = 16;
export const BUBBLE_GAP_PX = 14;
export const SPOTLIGHT_PADDING_PX = 8;
export const CARET_MIN_INSET_PX = 22;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Expands a DOM element's rect by padding and clamps it cleanly to the viewport bounds.
 */
export function expandSpotlightRect(
  rect: TourRect,
  viewport: ViewportSize,
  padding = SPOTLIGHT_PADDING_PX,
): TourRect {
  const rawLeft = rect.left - padding;
  const rawTop = rect.top - padding;
  const rawRight = rect.left + rect.width + padding;
  const rawBottom = rect.top + rect.height + padding;

  const left = clamp(rawLeft, 4, Math.max(4, viewport.width - 4));
  const top = clamp(rawTop, 4, Math.max(4, viewport.height - 4));
  const right = clamp(rawRight, left + 12, viewport.width - 4);
  const bottom = clamp(rawBottom, top + 12, viewport.height - 4);

  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * Finds the currently visible DOM element matching `[data-tour-id="<id>"]`.
 * Handles responsive dual navigation (mobile bottom nav vs desktop top nav)
 * by selecting the element that is both visually rendered and has non-zero layout bounds.
 */
export function findVisibleTourTarget(
  targetId?: string,
  fallbackTargetId?: string,
): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const candidates = [targetId, fallbackTargetId].filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );

  for (const id of candidates) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour-id="${id}"]`);
    for (const el of nodes) {
      if (isElementVisibleInLayout(el)) {
        return el;
      }
    }
  }
  return null;
}

export function isElementVisibleInLayout(el: HTMLElement): boolean {
  if (typeof window === 'undefined') return false;
  if (!el.isConnected) return false;
  if (el.hidden) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }

  let parent: HTMLElement | null = el.parentElement;
  while (parent && parent !== document.body) {
    if (parent.hidden) return false;
    const parentStyle = window.getComputedStyle(parent);
    if (parentStyle.display === 'none' || parentStyle.visibility === 'hidden') {
      return false;
    }
    parent = parent.parentElement;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Pure speech-bubble placement calculator:
 * - Prefers 'bottom' below targetRect, flips to 'top' if bottom space is insufficient,
 *   and falls back to 'center' when targetRect is null or occupies too much vertical space.
 * - Clamps horizontal coordinates to VIEWPORT_GUTTER_PX and aligns caret to target center.
 */
export function computeBubblePlacement(
  targetRect: TourRect | null,
  bubbleSize: BubbleSize,
  viewport: ViewportSize,
): ComputedBubblePosition {
  const safeWidth = Math.min(bubbleSize.width, Math.max(220, viewport.width - VIEWPORT_GUTTER_PX * 2));
  const safeHeight = Math.min(bubbleSize.height, Math.max(120, viewport.height - VIEWPORT_GUTTER_PX * 2));

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      placement: 'center',
      left: Math.round(clamp((viewport.width - safeWidth) / 2, VIEWPORT_GUTTER_PX, viewport.width - safeWidth - VIEWPORT_GUTTER_PX)),
      top: Math.round(clamp((viewport.height - safeHeight) / 2, VIEWPORT_GUTTER_PX, viewport.height - safeHeight - VIEWPORT_GUTTER_PX)),
      caretX: null,
    };
  }

  const targetBottom = targetRect.top + targetRect.height;
  const targetCenterX = targetRect.left + targetRect.width / 2;

  const spaceBelow = viewport.height - targetBottom - VIEWPORT_GUTTER_PX - BUBBLE_GAP_PX;
  const spaceAbove = targetRect.top - VIEWPORT_GUTTER_PX - BUBBLE_GAP_PX;

  const horizontalLeft = clamp(
    targetCenterX - safeWidth / 2,
    VIEWPORT_GUTTER_PX,
    viewport.width - safeWidth - VIEWPORT_GUTTER_PX,
  );
  const caretX = clamp(
    targetCenterX - horizontalLeft,
    CARET_MIN_INSET_PX,
    safeWidth - CARET_MIN_INSET_PX,
  );

  // If the target itself fills almost the entire viewport height, place centered/floating cleanly
  if (targetRect.height > viewport.height * 0.72 && spaceBelow < safeHeight && spaceAbove < safeHeight) {
    return {
      placement: 'center',
      left: Math.round(horizontalLeft),
      top: Math.round(
        clamp(
          viewport.height - safeHeight - VIEWPORT_GUTTER_PX * 1.5,
          VIEWPORT_GUTTER_PX,
          viewport.height - safeHeight - VIEWPORT_GUTTER_PX,
        ),
      ),
      caretX: null,
    };
  }

  if (spaceBelow >= safeHeight) {
    return {
      placement: 'bottom',
      left: Math.round(horizontalLeft),
      top: Math.round(targetBottom + BUBBLE_GAP_PX),
      caretX: Math.round(caretX),
    };
  }

  if (spaceAbove >= safeHeight) {
    return {
      placement: 'top',
      left: Math.round(horizontalLeft),
      top: Math.round(targetRect.top - BUBBLE_GAP_PX - safeHeight),
      caretX: Math.round(caretX),
    };
  }

  // Neither side has full room: pick the roomier side and clamp within viewport
  if (spaceAbove > spaceBelow) {
    return {
      placement: 'top',
      left: Math.round(horizontalLeft),
      top: Math.round(
        clamp(
          targetRect.top - BUBBLE_GAP_PX - safeHeight,
          VIEWPORT_GUTTER_PX,
          viewport.height - safeHeight - VIEWPORT_GUTTER_PX,
        ),
      ),
      caretX: Math.round(caretX),
    };
  }

  return {
    placement: 'bottom',
    left: Math.round(horizontalLeft),
    top: Math.round(
      clamp(
        targetBottom + BUBBLE_GAP_PX,
        VIEWPORT_GUTTER_PX,
        viewport.height - safeHeight - VIEWPORT_GUTTER_PX,
      ),
    ),
    caretX: Math.round(caretX),
  };
}

/**
 * Computes coordinates for the animated finger pointer anchored right next to the spotlight.
 */
export function computeFingerPosition(
  spotlightRect: TourRect,
  bubblePlacement: ResolvedBubblePlacement,
  preferred: FingerPlacement | undefined,
  viewport: ViewportSize,
): ComputedFingerPosition {
  const fingerSize = 40;
  const centerX = spotlightRect.left + spotlightRect.width / 2;
  const rightEdge = spotlightRect.left + spotlightRect.width;
  const bottomEdge = spotlightRect.top + spotlightRect.height;

  // When target sits near the bottom edge (e.g. mobile bottom nav), point downward from above
  const nearBottom = bottomEdge > viewport.height - 56;
  if (nearBottom || preferred === 'top-center') {
    return {
      left: Math.round(clamp(centerX - fingerSize / 2, 12, viewport.width - fingerSize - 12)),
      top: Math.round(clamp(spotlightRect.top - fingerSize - 2, 12, viewport.height - fingerSize - 12)),
      direction: 'down',
    };
  }

  if (preferred === 'top-right') {
    return {
      left: Math.round(clamp(rightEdge - fingerSize * 0.6, 12, viewport.width - fingerSize - 12)),
      top: Math.round(clamp(spotlightRect.top - fingerSize * 0.7, 12, viewport.height - fingerSize - 12)),
      direction: 'down',
    };
  }

  if (preferred === 'bottom-center' || bubblePlacement === 'top') {
    return {
      left: Math.round(clamp(centerX - fingerSize / 2, 12, viewport.width - fingerSize - 12)),
      top: Math.round(clamp(bottomEdge - 6, 12, viewport.height - fingerSize - 12)),
      direction: 'up',
    };
  }

  // Default: bottom-right corner pointing up-left toward the highlighted target
  return {
    left: Math.round(
      clamp(rightEdge - Math.min(26, spotlightRect.width * 0.25), 12, viewport.width - fingerSize - 12),
    ),
    top: Math.round(clamp(bottomEdge - 10, 12, viewport.height - fingerSize - 12)),
    direction: 'up-left',
  };
}
