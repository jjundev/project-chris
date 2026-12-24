import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { AccountSummary, FillRecord } from '@/types/domain';
import { Badge, Button, EmptyState } from '@/components/ui';
import {
  formatKstTime,
  formatPrice,
  formatQty,
  formatSignedUsdt,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';

export interface SymbolFillsPanelProps {
  symbol: string;
  activeAccount: AccountSummary | null;
  fills: readonly FillRecord[];
  onOpenAllFills: () => void;
}

const MAX_INLINE_FILLS = 15;

export function SymbolFillsPanel({
  symbol,
  activeAccount,
  fills,
  onOpenAllFills,
}: SymbolFillsPanelProps) {
  const recentFills = useMemo(
    () => [...fills].sort((a, b) => b.event_time - a.event_time).slice(0, MAX_INLINE_FILLS),
    [fills],
  );

  if (!activeAccount) {
    return (
      <div className="zr-tab-panel" data-tour-id="symbol-fills-panel">
        <EmptyState
          title="연결된 계좌가 없어요"
          description="상단 계좌 범위에서 계좌를 선택하면 종목 체결 내역을 확인할 수 있어요."
        />
      </div>
    );
  }

  return (
    <div
      className="zr-stack-md zr-tab-panel"
      data-testid="symbol-fills-panel"
      data-tour-id="symbol-fills-panel"
    >
      <div className="zr-row-between">
        <p className="ds-type-t4">최근 체결</p>
        {fills.length > 0 && (
          <span className="ds-type-caption1 ds-fg-tertiary ds-tabular-nums">
            최근 {recentFills.length}건
          </span>
        )}
      </div>

      {recentFills.length === 0 ? (
        <div data-tour-id="symbol-fills-list">
          <EmptyState
            title="최근 체결 내역이 없어요"
            description="이 종목에서 봇 진입이나 익절이 발생하면 이곳에 바로 표시돼요."
          />
        </div>
      ) : (
        <ul
          className="zr-fills-list"
          aria-label="종목 최근 체결 내역"
          data-tour-id="symbol-fills-list"
        >
          {recentFills.map((fill) => {
            const pnlRaw = fill.net_realized_pnl ?? fill.realized_pnl;
            const hasPnl = fill.action_type === 'CLOSE' && isValidNumeric(pnlRaw);
            const pnlDec = hasPnl ? toDec(pnlRaw) : null;
            const pnlToneClass =
              pnlDec && pnlDec.gt(0)
                ? 'ds-fg-success'
                : pnlDec && pnlDec.lt(0)
                  ? 'ds-fg-danger'
                  : 'ds-fg-secondary';

            return (
              <li key={fill.id} className="zr-fill-item">
                <div className="zr-fill-item-left">
                  <div className="zr-row" style={{ gap: 'var(--ds-space-1-5)' }}>
                    <Badge
                      tone={fill.position_side === 'LONG' ? 'success' : 'danger'}
                      size="sm"
                    >
                      {fill.position_side === 'LONG' ? '롱' : '숏'}
                    </Badge>
                    <span className="ds-type-body2 zr-fill-action">
                      {fill.action_type === 'CLOSE' ? '청산' : '진입'}
                    </span>
                  </div>
                  <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                    {formatKstTime(fill.event_time, 'short')} KST
                  </span>
                </div>

                <div className="zr-fill-item-right ds-tabular-nums">
                  <span className="ds-type-body2 zr-fill-price">
                    {formatPrice(symbol, fill.price)}
                  </span>
                  <div className="zr-row" style={{ gap: 'var(--ds-space-1-5)', justifyContent: 'flex-end' }}>
                    <span className="ds-type-caption2 ds-fg-tertiary">
                      수량 {formatQty(fill.quantity, 4)}
                    </span>
                    {pnlDec && (
                      <span className={`ds-type-caption1 zr-fill-pnl ${pnlToneClass}`}>
                        {formatSignedUsdt(pnlDec)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div data-tour-id="symbol-fills-all-btn">
        <Button
          variant="secondary"
          size="md"
          fullWidth
          rightIcon={<ArrowUpRight size={16} aria-hidden="true" />}
          onClick={onOpenAllFills}
        >
          전체 체결 내역 보기
        </Button>
      </div>
    </div>
  );
}
