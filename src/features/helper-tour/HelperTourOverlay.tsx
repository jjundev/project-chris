import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useUserPreferences } from '@/core/preferences/UserPreferencesContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { useOptionalHelperTour } from './HelperTourContext';
import {
  computeBubblePlacement,
  computeFingerPosition,
  expandSpotlightRect,
  findVisibleTourTarget,
  type BubbleSize,
  type TourRect,
  type ViewportSize,
} from './tourLayout';
import { TutorialFingerIcon } from './TutorialFingerIcon';
import './helperTour.css';

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') {
    return { width: 390, height: 844 };
  }
  return {
    width: window.innerWidth || 390,
    height: window.innerHeight || 844,
  };
}

export function HelperTourOverlay() {
  const tour = useOptionalHelperTour();
  const { prefersReducedMotion } = useUserPreferences();
  const maskId = useId();
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledTargetRef = useRef<string | null>(null);

  const [viewport, setViewport] = useState<ViewportSize>(readViewport);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [bubbleSize, setBubbleSize] = useState<BubbleSize>({ width: 336, height: 224 });

  const isActive = tour?.isActive ?? false;
  const currentStep = tour?.currentStep ?? null;
  const activeSteps = tour?.activeSteps ?? [];
  const activeStepIndex = tour?.activeStepIndex ?? 0;

  const measureTarget = useCallback(() => {
    setViewport(readViewport());
    if (!isActive || !currentStep || currentStep.interaction === 'welcome') {
      setTargetRect(null);
      return;
    }

    const el = findVisibleTourTarget(currentStep.targetId, currentStep.fallbackTargetId);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const domRect = el.getBoundingClientRect();
    if (domRect.width <= 0 || domRect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: domRect.top,
      left: domRect.left,
      width: domRect.width,
      height: domRect.height,
    });
  }, [isActive, currentStep]);

  // Auto-scroll target into view once per step, then track rect during route transitions & resizes
  useEffect(() => {
    if (!isActive || !currentStep || currentStep.interaction === 'welcome') {
      lastScrolledTargetRef.current = null;
      setTargetRect(null);
      return;
    }

    const stepKey = `${currentStep.id}:${activeStepIndex}`;
    const ensureTargetVisibleAndMeasure = () => {
      const el = findVisibleTourTarget(currentStep.targetId, currentStep.fallbackTargetId);
      if (el && lastScrolledTargetRef.current !== stepKey) {
        lastScrolledTargetRef.current = stepKey;
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight || 844;
        if (rect.top < 72 || rect.bottom > vh - 96) {
          if (typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({
              block: 'center',
              inline: 'nearest',
              behavior: prefersReducedMotion ? 'auto' : 'smooth',
            });
          }
        }
      }
      measureTarget();
    };

    ensureTargetVisibleAndMeasure();

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(ensureTargetVisibleAndMeasure);
    };

    // Short settle timer window so `.zr-route-stage` enter animation & async page loads anchor cleanly
    const settleTimers = [80, 220, 420].map((delay) =>
      window.setTimeout(ensureTargetVisibleAndMeasure, delay),
    );

    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('scroll', scheduleMeasure, true);

    let ro: ResizeObserver | null = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(scheduleMeasure);
      ro.observe(document.body);
      const found = findVisibleTourTarget(currentStep.targetId, currentStep.fallbackTargetId);
      if (found) ro.observe(found);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      settleTimers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
      ro?.disconnect();
    };
  }, [isActive, currentStep, activeStepIndex, prefersReducedMotion, measureTarget]);

  // Measure speech bubble dimensions so placement & clamping stay accurate
  useLayoutEffect(() => {
    if (!isActive || !bubbleRef.current) return;
    const updateSize = () => {
      const el = bubbleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBubbleSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev,
        );
      }
    };
    updateSize();

    if (typeof window.ResizeObserver === 'function') {
      const ro = new window.ResizeObserver(updateSize);
      ro.observe(bubbleRef.current);
      return () => ro.disconnect();
    }
    return undefined;
  }, [isActive, currentStep?.id]);

  // Move keyboard focus into the bubble on step change
  useEffect(() => {
    if (!isActive || !currentStep) return;
    const focusTimer = window.setTimeout(() => {
      bubbleRef.current?.focus({ preventScroll: true });
    }, 10);
    return () => window.clearTimeout(focusTimer);
  }, [isActive, currentStep]);

  // Keyboard navigation: Escape to skip, ArrowRight to advance, ArrowLeft to go back
  useEffect(() => {
    if (!isActive || !tour || !currentStep) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        tour.skipTour();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        tour.nextStep();
      } else if (event.key === 'ArrowLeft' && activeStepIndex > 0) {
        event.preventDefault();
        tour.prevStep();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, tour, currentStep, activeStepIndex]);

  if (!isActive || !tour || !currentStep || typeof document === 'undefined') {
    return null;
  }

  const isWelcome = currentStep.interaction === 'welcome';
  const hasWelcomeStep = activeSteps[0]?.interaction === 'welcome';
  const totalGuideSteps = hasWelcomeStep ? Math.max(1, activeSteps.length - 1) : activeSteps.length;
  const displayStepNumber = hasWelcomeStep ? Math.max(1, activeStepIndex) : activeStepIndex + 1;
  const progressRatio = Math.min(1, Math.max(0, displayStepNumber / totalGuideSteps));
  const isLastStep = activeStepIndex >= activeSteps.length - 1;
  const canGoPrev = activeStepIndex > (hasWelcomeStep ? 1 : 0);

  const spotlightRect =
    !isWelcome && targetRect ? expandSpotlightRect(targetRect, viewport) : null;

  const isClickThrough =
    currentStep.interaction === 'click-through' && spotlightRect !== null;

  const bubblePos = computeBubblePlacement(spotlightRect, bubbleSize, viewport);
  const fingerPos = spotlightRect
    ? computeFingerPosition(
        spotlightRect,
        bubblePos.placement,
        currentStep.fingerPlacement,
        viewport,
      )
    : null;

  const descriptionText =
    !isWelcome && !spotlightRect && currentStep.missingTargetDescription
      ? currentStep.missingTargetDescription
      : currentStep.description;

  const primaryCtaLabel =
    currentStep.primaryCtaLabel ?? (isLastStep ? '튜토리얼 완료' : '다음');

  // Welcome Card Overlay
  if (isWelcome) {
    return createPortal(
      <div
        className="zr-tour-root"
        data-helper-tour="true"
        data-testid="helper-tour-overlay"
        data-tour-mode="welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zr-tour-title"
        aria-describedby="zr-tour-desc"
      >
        <div
          className="zr-tour-welcome-scrim"
          aria-hidden="true"
          onClick={() => tour.skipTour()}
        />
        <div
          ref={bubbleRef}
          tabIndex={-1}
          className="zr-tour-welcome-card"
        >
          <div className="zr-tour-welcome-hero">
            <span className="zr-tour-welcome-emblem" aria-hidden="true">
              <Sparkles size={22} />
            </span>
            <TutorialFingerIcon
              size={34}
              direction="up-left"
              showRipple={!prefersReducedMotion}
              className="zr-tour-welcome-finger"
            />
          </div>

          <div className="zr-tour-welcome-copy">
            <Badge tone="brand" size="md">
              {currentStep.badge}
            </Badge>
            <h2 id="zr-tour-title" className="ds-type-t3 zr-tour-title">
              {currentStep.title}
            </h2>
            <p id="zr-tour-desc" className="ds-type-body2 ds-fg-secondary zr-tour-desc">
              {currentStep.description}
            </p>
            <p className="ds-type-caption1 ds-fg-tertiary zr-tour-welcome-note">
              언제든 건너뛸 수 있고, 관리 탭에서 다시 시작할 수 있어요.
            </p>
          </div>

          <div className="zr-tour-welcome-actions">
            <Button
              variant="secondary"
              size="md"
              onClick={() => tour.skipTour()}
            >
              건너뛰기
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => tour.nextStep()}
            >
              {primaryCtaLabel}
            </Button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      className="zr-tour-root"
      data-helper-tour="true"
      data-testid="helper-tour-overlay"
      data-tour-mode={isClickThrough ? 'click-through' : spotlightRect ? 'spotlight' : 'centered'}
      data-tour-step={currentStep.id}
      role="dialog"
      aria-modal="true"
      aria-labelledby="zr-tour-title"
      aria-describedby="zr-tour-desc"
    >
      {/* 1. Scrim Layer */}
      {isClickThrough && spotlightRect ? (
        /* 4-panel scrim leaves the real target completely unobstructed for native click-through */
        <>
          <div
            className="zr-tour-scrim-panel"
            style={{ top: 0, left: 0, right: 0, height: `${Math.max(0, spotlightRect.top)}px` }}
            aria-hidden="true"
          />
          <div
            className="zr-tour-scrim-panel"
            style={{
              top: `${spotlightRect.top + spotlightRect.height}px`,
              left: 0,
              right: 0,
              bottom: 0,
            }}
            aria-hidden="true"
          />
          <div
            className="zr-tour-scrim-panel"
            style={{
              top: `${spotlightRect.top}px`,
              left: 0,
              width: `${Math.max(0, spotlightRect.left)}px`,
              height: `${spotlightRect.height}px`,
            }}
            aria-hidden="true"
          />
          <div
            className="zr-tour-scrim-panel"
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left + spotlightRect.width}px`,
              right: 0,
              height: `${spotlightRect.height}px`,
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        /* Full-viewport SVG scrim with crisp rounded spotlight cutout */
        <svg
          className="zr-tour-scrim-svg"
          width={viewport.width}
          height={viewport.height}
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          aria-hidden="true"
        >
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
              {spotlightRect && (
                <rect
                  x={spotlightRect.left}
                  y={spotlightRect.top}
                  width={spotlightRect.width}
                  height={spotlightRect.height}
                  rx="14"
                  ry="14"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={viewport.width}
            height={viewport.height}
            className="zr-tour-scrim-fill"
            mask={`url(#${maskId})`}
          />
        </svg>
      )}

      {/* 2. Glowing Spotlight Ring + Optional Tap-to-Advance Hitbox */}
      {spotlightRect && (
        <>
          <div
            className={`zr-tour-spotlight-ring ${
              isClickThrough ? 'zr-tour-spotlight-ring--interactive' : ''
            }`.trim()}
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left}px`,
              width: `${spotlightRect.width}px`,
              height: `${spotlightRect.height}px`,
            }}
            aria-hidden="true"
          />
          {!isClickThrough && (
            <button
              type="button"
              className="zr-tour-spotlight-hitbox"
              data-testid="tour-spotlight-hitbox"
              aria-label="강조 영역을 눌러 다음 설명 보기"
              style={{
                top: `${spotlightRect.top}px`,
                left: `${spotlightRect.left}px`,
                width: `${spotlightRect.width}px`,
                height: `${spotlightRect.height}px`,
              }}
              onClick={() => {
                triggerFeedback('tap');
                tour.nextStep();
              }}
            />
          )}
        </>
      )}

      {/* 3. Animated Finger Pointer */}
      {fingerPos && (
        <TutorialFingerIcon
          size={40}
          direction={fingerPos.direction}
          showRipple={!prefersReducedMotion}
          className="zr-tour-finger-floating"
          style={{
            top: `${fingerPos.top}px`,
            left: `${fingerPos.left}px`,
          }}
        />
      )}

      {/* 4. Speech Bubble Card */}
      <div
        ref={bubbleRef}
        tabIndex={-1}
        className={`zr-tour-bubble zr-tour-bubble--${bubblePos.placement}`}
        data-testid="tour-speech-bubble"
        style={{
          top: `${bubblePos.top}px`,
          left: `${bubblePos.left}px`,
        }}
      >
        {bubblePos.caretX !== null && bubblePos.placement !== 'center' && (
          <span
            className={`zr-tour-bubble-caret zr-tour-bubble-caret--${bubblePos.placement}`}
            style={{ left: `${bubblePos.caretX}px` }}
            aria-hidden="true"
          />
        )}

        <div className="zr-tour-bubble-head">
          <div className="zr-tour-bubble-meta">
            <Badge tone="brand" size="sm">
              {currentStep.badge}
            </Badge>
            <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
              {displayStepNumber} / {totalGuideSteps}
            </span>
            {isClickThrough && (
              <span className="zr-tour-tap-chip ds-type-caption2">직접 눌러보세요</span>
            )}
          </div>
          <button
            type="button"
            className="zr-tour-close-btn"
            aria-label="튜토리얼 닫기"
            onClick={() => tour.skipTour()}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="zr-tour-progress-track" aria-hidden="true">
          <div
            className="zr-tour-progress-fill"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        <div className="zr-tour-bubble-body">
          <h2 id="zr-tour-title" className="ds-type-t4 zr-tour-title">
            {currentStep.title}
          </h2>
          <p id="zr-tour-desc" className="ds-type-body2 ds-fg-secondary zr-tour-desc">
            {descriptionText}
          </p>

          {currentStep.metricHints && currentStep.metricHints.length > 0 && (
            <dl className="zr-tour-hints">
              {currentStep.metricHints.map((hint) => (
                <div key={hint.label} className="zr-tour-hint-row">
                  <dt className="zr-tour-hint-label ds-type-caption2">{hint.label}</dt>
                  <dd className="zr-tour-hint-meaning ds-type-caption1 ds-fg-secondary">
                    {hint.meaning}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="zr-tour-bubble-footer">
          <Button variant="ghost" size="sm" onClick={() => tour.skipTour()}>
            건너뛰기
          </Button>
          <div className="zr-tour-bubble-nav">
            {canGoPrev && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ChevronLeft size={15} aria-hidden="true" />}
                onClick={() => tour.prevStep()}
              >
                이전
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              rightIcon={!isLastStep ? <ChevronRight size={15} aria-hidden="true" /> : undefined}
              onClick={() => tour.nextStep()}
            >
              {primaryCtaLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
