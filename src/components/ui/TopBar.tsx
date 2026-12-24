import React, { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useOptionalNavigationHistory } from '@/app/NavigationHistoryContext';

export interface TopBarProps {
  title: React.ReactNode;
  variant?: 'root' | 'sub';
  onBack?: () => void;
  backTo?: string;
  right?: React.ReactNode;
  className?: string;
}

export function TopBar({
  title,
  variant = 'sub',
  onBack,
  backTo,
  right,
  className = '',
}: TopBarProps) {
  const navigate = useNavigate();
  const navHistory = useOptionalNavigationHistory();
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
      {right && <div className="ds-topbar-right">{right}</div>}
    </header>
  );
}
