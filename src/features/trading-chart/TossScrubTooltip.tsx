import { Badge } from '@/components/ui';
import { formatPercent, formatPrice, formatQty } from '@/core/math/decimal';
import { computeTooltipSide, formatCompactVolume } from './chartMath';
import type { TradingCandleInspection } from './chartHelperMath';

export interface TossScrubTooltipProps {
  symbol: string;
  inspection: TradingCandleInspection | null;
  crosshairX: number | null;
  crosshairY: number | null;
  containerWidth: number;
  containerHeight: number;
}

const TOOLTIP_CARD_WIDTH = 176;

export function TossScrubTooltip({
  symbol,
  inspection,
  crosshairX,
  crosshairY,
  containerWidth,
  containerHeight,
}: TossScrubTooltipProps) {
  if (!inspection || crosshairX === null || !Number.isFinite(crosshairX)) {
    return null;
  }

  const safeWidth = containerWidth > 0 ? containerWidth : 340;
  const safeHeight = containerHeight > 0 ? containerHeight : 320;
  const clampedX = Math.max(0, Math.min(safeWidth, crosshairX));
  const placement = computeTooltipSide(clampedX, safeWidth, TOOLTIP_CARD_WIDTH);

  const hasDot =
    crosshairY !== null &&
    Number.isFinite(crosshairY) &&
    crosshairY >= 4 &&
    crosshairY <= safeHeight - 4;

  const changeToneClass =
    inspection.changePct === null
      ? 'ds-fg-secondary'
      : inspection.changePct > 0
        ? 'ds-fg-success'
        : inspection.changePct < 0
          ? 'ds-fg-danger'
          : 'ds-fg-secondary';

  return (
    <div className="zr-scrub-overlay" aria-hidden="true">
      <div
        className="zr-scrub-hairline"
        style={{ transform: `translate3d(${Math.round(clampedX)}px, 0, 0)` }}
      />

      {hasDot && (
        <div
          className="zr-scrub-dot"
          style={{
            transform: `translate3d(${Math.round(clampedX)}px, ${Math.round(crosshairY)}px, 0)`,
          }}
        />
      )}

      <div
        className="zr-scrub-card"
        data-testid="trading-chart-scrub-tooltip"
        data-side={placement.side}
        role="status"
        aria-live="polite"
        style={{
          width: `${TOOLTIP_CARD_WIDTH}px`,
          transform: `translate3d(${Math.round(placement.leftPx)}px, 0, 0)`,
        }}
      >
        <div className="zr-scrub-date ds-tabular-nums">{inspection.dateLabel}</div>

        <div className="zr-scrub-rows ds-tabular-nums">
          <div className="zr-scrub-row">
            <span className="zr-scrub-label">시작</span>
            <span className="zr-scrub-value">{formatPrice(symbol, inspection.open)}</span>
          </div>
          <div className="zr-scrub-row">
            <span className="zr-scrub-label">마지막</span>
            <span className="zr-scrub-value">{formatPrice(symbol, inspection.close)}</span>
          </div>
          <div className="zr-scrub-row">
            <span className="zr-scrub-label">최고</span>
            <span className="zr-scrub-value">{formatPrice(symbol, inspection.high)}</span>
          </div>
          <div className="zr-scrub-row">
            <span className="zr-scrub-label">최저</span>
            <span className="zr-scrub-value">{formatPrice(symbol, inspection.low)}</span>
          </div>
          {inspection.volume !== null && (
            <div className="zr-scrub-row">
              <span className="zr-scrub-label">거래량</span>
              <span className="zr-scrub-value">{formatCompactVolume(inspection.volume)}</span>
            </div>
          )}
          {inspection.changePct !== null && (
            <div className="zr-scrub-row">
              <span className="zr-scrub-label">등락률</span>
              <span className={`zr-scrub-value zr-scrub-value--strong ${changeToneClass}`}>
                {formatPercent(inspection.changePct, 2, true)}
              </span>
            </div>
          )}
        </div>

        {inspection.fills.length > 0 && (
          <div className="zr-scrub-divider-section">
            {inspection.fills.slice(0, 2).map((fill) => (
              <div key={fill.id} className="zr-scrub-meta-row ds-tabular-nums">
                <Badge tone={fill.position_side === 'LONG' ? 'success' : 'danger'} size="sm">
                  {fill.position_side === 'LONG' ? '롱' : '숏'}
                </Badge>
                <span className="zr-scrub-meta-text">
                  {formatQty(fill.quantity, 4)} @ {formatPrice(symbol, fill.price)}
                </span>
              </div>
            ))}
            {inspection.fills.length > 2 && (
              <span className="ds-type-caption2 ds-fg-tertiary">
                외 {inspection.fills.length - 2}건 체결
              </span>
            )}
          </div>
        )}

        {inspection.nearestLevel && (
          <div className="zr-scrub-divider-section">
            <div className="zr-scrub-meta-row ds-tabular-nums">
              <span
                className={`zr-strategy-level-dot zr-strategy-level-dot--${inspection.nearestLevel.tone}`}
              />
              <span className="ds-fg-secondary">{inspection.nearestLevel.label}</span>
              <span className={`zr-strategy-level-div--${inspection.nearestLevel.tone}`}>
                {inspection.nearestLevel.divergencePct}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
