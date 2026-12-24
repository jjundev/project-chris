import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { OrderbookSnapshot } from '@/types/domain';
import {
  Badge,
  Button,
  NavigatingError,
  PriceFlash,
  Skeleton,
  SkeletonStatus,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import { useMarks } from '@/core/realtime/MarksContext';
import { subscribeMarketWs } from '@/core/realtime/wsManager';
import {
  formatPercent,
  formatPrice,
  formatQty,
  isValidNumeric,
} from '@/core/math/decimal';
import { computeOrderbookLevels } from './chartMath';
import './tradingChart.css';

export interface OrderbookViewProps {
  symbol: string;
  compact?: boolean;
  onOpenFullScreen?: () => void;
}

interface OrderbookWsData {
  asks?: [string, string][];
  bids?: [string, string][];
}

export function OrderbookView({ symbol, compact = false, onOpenFullScreen }: OrderbookViewProps) {
  const normalizedSymbol = symbol.trim().toUpperCase();
  const { api, exchange, mode } = useScope();
  const { getMark } = useMarks();

  const [snapshot, setSnapshot] = useState<OrderbookSnapshot | null>(null);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'stale' | 'closed'>('connecting');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reqSeqRef = useRef(0);
  const maxLevels = compact ? 10 : 20;

  const fetchSnapshot = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.get<OrderbookSnapshot>(
        `/api/market/orderbook?mode=${mode}&symbol=${encodeURIComponent(normalizedSymbol)}`,
      );
      if (seq !== reqSeqRef.current) return;
      setSnapshot(data);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : '호가 정보를 불러오지 못했어요.');
    } finally {
      if (seq === reqSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [api, mode, normalizedSymbol]);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  useEffect(() => {
    const unsubscribe = subscribeMarketWs<OrderbookWsData>(
      {
        exchange,
        mode,
        symbol: normalizedSymbol,
        channel: 'orderbook',
      },
      {
        onData: (envelope) => {
          if (!envelope.data?.asks || !envelope.data?.bids) return;
          setSnapshot({
            symbol: normalizedSymbol,
            exchange_time: envelope.exchange_time,
            asks: envelope.data.asks,
            bids: envelope.data.bids,
          });
          setError(null);
        },
        onStale: () => {
          setWsStatus('stale');
        },
        onStatusChange: (nextStatus) => {
          setWsStatus(nextStatus);
        },
      },
    );

    return () => {
      unsubscribe();
    };
  }, [exchange, mode, normalizedSymbol]);

  const computed = useMemo(
    () =>
      computeOrderbookLevels(snapshot?.asks ?? [], snapshot?.bids ?? [], maxLevels),
    [snapshot, maxLevels],
  );

  const liveMark = getMark(normalizedSymbol);

  if (error && !snapshot) {
    return (
      <NavigatingError
        situation="호가창 데이터를 불러오지 못했어요."
        guidance="잠시 후 다시 시도해 주세요."
        actionLabel="다시 불러오기"
        onAction={() => void fetchSnapshot()}
      />
    );
  }

  return (
    <div
      className="zr-orderbook"
      aria-label={`${normalizedSymbol} 호가창`}
      data-tour-id="orderbook-root"
    >
      <div className="zr-orderbook-header" data-tour-id="orderbook-levels">
        <div className="zr-row">
          <span className="ds-type-caption1 ds-fg-secondary">
            매도·매수 상위 {maxLevels}호가
          </span>
          {wsStatus === 'stale' && (
            <Badge tone="warning" size="sm">
              지연됨
            </Badge>
          )}
          {wsStatus === 'open' && (
            <Badge tone="success" size="sm">
              실시간
            </Badge>
          )}
        </div>
        {onOpenFullScreen && (
          <Button
            variant="ghost"
            size="sm"
            rightIcon={<Maximize2 size={14} aria-hidden="true" />}
            onClick={onOpenFullScreen}
          >
            전체 화면 ›
          </Button>
        )}
      </div>

      <div className="zr-orderbook-cols" aria-hidden="true">
        <span className="zr-orderbook-col-price">가격 ($)</span>
        <span className="zr-orderbook-col-qty">수량</span>
        <span className="zr-orderbook-col-cum">누적</span>
      </div>

      {isLoading && !snapshot ? (
        <SkeletonStatus label="호가 정보를 불러오고 있어요">
          <div className="zr-stack-sm">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={`ask-sk-${idx}`} height={28} radius="xs" />
            ))}
            <Skeleton height={40} radius="sm" />
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={`bid-sk-${idx}`} height={28} radius="xs" />
            ))}
          </div>
        </SkeletonStatus>
      ) : (
        <>
          {/* Asks (Reversed: Highest price top -> Best ask bottom) */}
          <div className="zr-orderbook-side" role="list" aria-label="매도 호가">
            {computed.asks.map((row, idx) => (
              <div
                key={`ask-${idx}`}
                className="zr-orderbook-row ds-tabular-nums"
                role="listitem"
              >
                <div
                  className="zr-orderbook-depth zr-orderbook-depth--ask"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, row.depthPct / 100)).toFixed(4)})`,
                  }}
                  aria-hidden="true"
                />
                <PriceFlash
                  numericValue={row.price}
                  resetKey={`${normalizedSymbol}:ask-p:${idx}`}
                  className="zr-orderbook-col-price"
                >
                  <span className="ds-fg-danger" style={{ fontWeight: 600 }}>
                    {formatPrice(normalizedSymbol, row.price)}
                  </span>
                </PriceFlash>
                <PriceFlash
                  numericValue={row.quantity}
                  resetKey={`${normalizedSymbol}:ask-q:${idx}`}
                  className="zr-orderbook-col-qty"
                >
                  <span className="ds-fg-primary">{formatQty(row.quantity, 4)}</span>
                </PriceFlash>
                <span className="zr-orderbook-col-cum ds-fg-secondary">
                  {formatQty(row.cumulative, 4)}
                </span>
              </div>
            ))}
          </div>

          {/* Center Spread & Mark Price */}
          <div className="zr-orderbook-spread" data-tour-id="orderbook-spread">
            <div className="zr-row">
              <span className="ds-type-caption2 ds-fg-tertiary">현재 마크가</span>
              <PriceFlash
                numericValue={
                  liveMark && isValidNumeric(liveMark.price)
                    ? liveMark.price
                    : computed.bestAsk
                }
                resetKey={`${normalizedSymbol}:mark`}
              >
                <span className="ds-type-body2 ds-tabular-nums" style={{ fontWeight: 700 }}>
                  {liveMark && isValidNumeric(liveMark.price)
                    ? formatPrice(normalizedSymbol, liveMark.price)
                    : computed.bestAsk
                      ? formatPrice(normalizedSymbol, computed.bestAsk)
                      : '-'}
                </span>
              </PriceFlash>
            </div>
            <div className="zr-row">
              <span className="ds-type-caption2 ds-fg-tertiary">스프레드</span>
              <span className="ds-type-caption1 ds-tabular-nums ds-fg-secondary">
                {computed.spread !== null
                  ? `${formatPrice(normalizedSymbol, computed.spread)}${
                      computed.spreadPct !== null
                        ? ` (${formatPercent(computed.spreadPct, 3, false)})`
                        : ''
                    }`
                  : '-'}
              </span>
            </div>
          </div>

          {/* Bids (Best bid top -> Lowest price bottom) */}
          <div className="zr-orderbook-side" role="list" aria-label="매수 호가">
            {computed.bids.map((row, idx) => (
              <div
                key={`bid-${idx}`}
                className="zr-orderbook-row ds-tabular-nums"
                role="listitem"
              >
                <div
                  className="zr-orderbook-depth zr-orderbook-depth--bid"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, row.depthPct / 100)).toFixed(4)})`,
                  }}
                  aria-hidden="true"
                />
                <PriceFlash
                  numericValue={row.price}
                  resetKey={`${normalizedSymbol}:bid-p:${idx}`}
                  className="zr-orderbook-col-price"
                >
                  <span className="ds-fg-success" style={{ fontWeight: 600 }}>
                    {formatPrice(normalizedSymbol, row.price)}
                  </span>
                </PriceFlash>
                <PriceFlash
                  numericValue={row.quantity}
                  resetKey={`${normalizedSymbol}:bid-q:${idx}`}
                  className="zr-orderbook-col-qty"
                >
                  <span className="ds-fg-primary">{formatQty(row.quantity, 4)}</span>
                </PriceFlash>
                <span className="zr-orderbook-col-cum ds-fg-secondary">
                  {formatQty(row.cumulative, 4)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
