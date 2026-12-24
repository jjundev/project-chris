import React, { useEffect, useState } from 'react';
import { ChevronLeft, HelpCircle } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useOptionalNavigationHistory } from '@/app/NavigationHistoryContext';
import { triggerFeedback } from '@/core/feedback/feedback';
import { useOptionalHelperTour } from '@/features/helper-tour/HelperTourContext';
import { resolveSpecialistChapterForPath } from '@/features/helper-tour/tourScripts';

export interface TopBarProps {
  title: React.ReactNode;
  variant?: 'root' | 'sub';
  onBack?: () => void;
  backTo?: string;
  right?: React.ReactNode;
  className?: string;
  /** Set to true to hide the automatic contextual guide button on sub-screens. */
  hideHelpButton?: boolean;
}

export function TopBar({
  title,
  variant = 'sub',
  onBack,
  backTo,
  right,
  className = '',
  hideHelpButton = false,
}: TopBarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const navHistory = useOptionalNavigationHistory();
  const helperTour = useOptionalHelperTour();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (navHistory) {
      navHistory.goBack(backTo);
      return;
    }
    if (backTo) {
      navigate(backTo, { replace: true });
      return;
    }
    navigate(-1);
  };

  const helpChapter =
    variant === 'sub' && !hideHelpButton && helperTour
      ? resolveSpecialistChapterForPath(location.pathname, location.search)
      : null;
  const showHelpButton = Boolean(
    helpChapter && helperTour && helperTour.canStartChapter(helpChapter),
  );
  const isHelpUnseen = Boolean(
    helpChapter &&
      helperTour &&
      !helperTour.storageState.completedChapters[helpChapter],
  );

  const handleOpenHelp = () => {
    if (!helpChapter || !helperTour) return;
    triggerFeedback('tap');
    helperTour.startChapter(helpChapter);
  };

  return (
    <header
      className={`ds-topbar ${scrolled ? 'ds-topbar--scrolled' : ''} ${className}`.trim()}
    >
      <div className="ds-topbar-left">
        {variant === 'sub' && (
          <button
            type="button"
            className="ds-topbar-back"
            aria-label="이전 화면으로 이동"
            onClick={handleBack}
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </button>
        )}
        <h1
          className={`ds-topbar-title ${
            variant === 'root' ? 'ds-type-t2' : 'ds-type-t4'
          }`}
        >
          {typeof title === 'string' || typeof title === 'number' ? (
            <span className="ds-topbar-title-text">{title}</span>
          ) : (
            title
          )}
        </h1>
      </div>
      {(right || showHelpButton) && (
        <div className="ds-topbar-right">
          {right}
          {showHelpButton && (
            <button
              type="button"
              className={`ds-topbar-help ${isHelpUnseen ? 'ds-topbar-help--unseen' : ''}`.trim()}
              data-help-unseen={isHelpUnseen ? 'true' : 'false'}
              aria-label="이 화면 가이드 보기"
              title="이 화면 가이드 보기"
              onClick={handleOpenHelp}
            >
              <HelpCircle size={19} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </header>
  );
}
