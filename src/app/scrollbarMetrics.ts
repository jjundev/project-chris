export interface OverlayThumbMetricsInput {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  trackHeight: number;
  minThumbHeight?: number;
}

export interface OverlayThumbMetrics {
  visible: boolean;
  height: number;
  top: number;
}

export interface ScrollTopFromTrackOffsetInput {
  pointerOffsetY: number;
  trackHeight: number;
  thumbHeight: number;
  maxScrollTop: number;
}

export const DEFAULT_MIN_THUMB_HEIGHT = 36;
export const OVERLAY_TRACK_INSET_PX = 4;

/**
 * Measures the OS/browser native classic scrollbar width using an offscreen probe.
 * Returns 0 on overlay-scrollbar environments (iOS, Android, macOS trackpad default)
 * and > 0 on classic layout-consuming scrollbar environments (Windows, Linux, macOS with mouse/always-show).
 */
export function measureNativeScrollbarWidth(): number {
  if (typeof document === 'undefined' || !document.body) {
    return 0;
  }

  const probe = document.createElement('div');
  probe.style.position = 'fixed';
  probe.style.top = '-9999px';
  probe.style.left = '-9999px';
  probe.style.width = '100px';
  probe.style.height = '100px';
  probe.style.overflowY = 'scroll';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';

  document.body.appendChild(probe);
  const width = Math.max(0, probe.offsetWidth - probe.clientWidth);
  probe.remove();

  return width;
}

export function computeOverlayThumbMetrics(
  input: OverlayThumbMetricsInput,
): OverlayThumbMetrics {
  const {
    scrollTop,
    scrollHeight,
    clientHeight,
    trackHeight,
    minThumbHeight = DEFAULT_MIN_THUMB_HEIGHT,
  } = input;

  const maxScrollTop = scrollHeight - clientHeight;
  if (
    clientHeight <= 0 ||
    trackHeight <= 0 ||
    scrollHeight <= 0 ||
    maxScrollTop <= 1
  ) {
    return { visible: false, height: 0, top: 0 };
  }

  const rawHeight = (clientHeight / scrollHeight) * trackHeight;
  const clampedMin = Math.min(minThumbHeight, trackHeight);
  const height = Math.min(trackHeight, Math.max(clampedMin, rawHeight));
  const availableTravel = Math.max(0, trackHeight - height);
  const ratio = Math.min(1, Math.max(0, scrollTop / maxScrollTop));
  const top = availableTravel * ratio;

  return {
    visible: true,
    height,
    top,
  };
}

export function computeScrollTopFromTrackOffset(
  input: ScrollTopFromTrackOffsetInput,
): number {
  const { pointerOffsetY, trackHeight, thumbHeight, maxScrollTop } = input;
  if (maxScrollTop <= 0) return 0;

  const availableTravel = Math.max(0, trackHeight - thumbHeight);
  if (availableTravel <= 0) return 0;

  const clampedOffset = Math.min(availableTravel, Math.max(0, pointerOffsetY));
  return (clampedOffset / availableTravel) * maxScrollTop;
}
