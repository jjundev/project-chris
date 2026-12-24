import { useEffect, useMemo, useRef, useState } from 'react';
import { ListOrdered, RefreshCw } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  NavigatingError,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TopBar,
  type BadgeTone,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatKstTime,
  formatPrice,
  formatQty,
  formatSymbolDisplay,
} from '@/core/math/decimal';
import type { HistoryResponse, OrderRecord } from '@/types/domain';
import { getOrderActionLabel, mergeAndDedupeOrders } from './activityUtils';
import './activity.css';

export { mergeAndDedupeOrders };

type OrderStatusFilter = 'ALL' | 'FILLED' | 'OPEN' | 'CANCELED';

const STATUS_FILTERS: Array<{ value: OrderStatusFilter; label: string }> = [
  { value: 'ALL', label: '전체' },
  { value: 'FILLED', label: '체결' },
  { value: 'OPEN', label: '대기' },
  { value: 'CANCELED', label: '취소' },
];

function getOrderStatusMeta(status: string): {
  label: string;
  tone: BadgeTone;
  bucket: Exclude<OrderStatusFilter, 'ALL'>;
} {
  const upper = status.toUpperCase();
  if (upper === 'FILLED') {
    return { label: '체결', tone: 'success', bucket: 'FILLED' };
  }
  if (upper === 'NEW' || upper === 'PARTIALLY_FILLED' || upper === 'OPEN') {
    return { label: upper === 'PARTIALLY_FILLED' ? '부분 체결' : '대기', tone: 'brand', bucket: 'OPEN' };
  }
  if (upper === 'CANCELED' || upper === 'CANCELLED' || upper === 'EXPIRED' || upper === 'REJECTED') {
    return { label: '취소', tone: 'neutral', bucket: 'CANCELED' };
  }
  return { label: upper, tone: 'neutral', bucket: 'OPEN' };
}

export function OrdersPage() {
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setOrders([]);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    api
      .get<HistoryResponse>(`/api/accounts/${activeAccount.id}/history?mode=${mode}`)
      .then((res) => {
        if (seq !== reqSeqRef.current) return;
        // Bug #4 Fix: merge and deduplicate orders + rest_orders by exchange_order_id
        setOrders(mergeAndDedupeOrders(res.orders ?? [], res.rest_orders ?? []));
      })
      .catch((err) => {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '주문 원장을 불러오지 못했어요.');
      })
      .finally(() => {
        if (seq === reqSeqRef.current) setLoading(false);
      });
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return orders;
    return orders.filter((o) => getOrderStatusMeta(o.status).bucket === statusFilter);
  }, [orders, statusFilter]);

  return (
    <div className="act-page">
      <TopBar
        title="주문 원장"
        variant="sub"
        backTo="/activity"
        right={
          <button
            type="button"
            className="act-icon-btn"
            aria-label="새로고침"
            onClick={() => setRefreshKey((k) => k + 1)}
          >
            <RefreshCw size={20} aria-hidden="true" />
          </button>
        }
      />

      {isScopeReady && !activeAccount && (
        <EmptyState
          icon={<ListOrdered size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 통합 주문 원장을 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="주문 원장을 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          <div
            className="act-chip-row"
            role="group"
            aria-label="주문 상태 필터"
            data-tour-id="orders-status-chips"
          >
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`act-chip ${statusFilter === f.value ? 'act-chip--active' : ''}`.trim()}
                onClick={() => setStatusFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading && orders.length === 0 ? (
            <SkeletonStatus label="주문 원장을 불러오고 있어요">
              <SkeletonListRows count={5} avatarSize={28} />
            </SkeletonStatus>
          ) : filteredOrders.length === 0 && !error ? (
            <EmptyState
              icon={<ListOrdered size={24} />}
              title="표시할 주문이 없어요"
              description="선택한 상태에 해당하는 주문 기록이 아직 없어요."
            />
          ) : (
            <div className="act-ledger-list" data-tour-id="orders-list">
              {filteredOrders.map((order) => {
                const statusMeta = getOrderStatusMeta(order.status);
                const isRealtime = order.source === 'realtime';
                const hasNativeTypeOrPrice = Boolean(
                  order.type || (order.price !== null && order.price !== undefined && order.price !== ''),
                );
                return (
                  <Card
                    key={order.exchange_order_id || order.id}
                    variant="elevated"
                    padding="compact"
                    data-order-id={order.exchange_order_id}
                  >
                    <div className="zr-row-between">
                      <div className="zr-row">
                        <SymbolBadge symbol={order.symbol} size="sm" />
                        <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                          <div className="zr-row">
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(order.symbol)}
                            </span>
                            <Badge tone={order.side === 'BUY' ? 'success' : 'danger'}>
                              {order.side === 'BUY' ? '매수' : '매도'}
                              {order.position_side ? ` (${order.position_side})` : ''}
                            </Badge>
                          </div>
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {formatKstTime(order.updated_at, 'full')}
                          </span>
                        </div>
                      </div>

                      <div className="zr-row">
                        <Badge tone={isRealtime ? 'brand' : 'neutral'}>
                          {isRealtime ? '실시간' : '조회'}
                        </Badge>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </div>
                    </div>

                    <div className="act-meta-grid">
                      {hasNativeTypeOrPrice ? (
                        <>
                          <div className="act-meta-item">
                            <span className="act-meta-label">주문 유형</span>
                            <span className="act-meta-value">{order.type ?? '-'}</span>
                          </div>
                          <div className="act-meta-item">
                            <span className="act-meta-label">가격</span>
                            <span className="act-meta-value ds-tabular-nums">
                              {order.price != null ? formatPrice(order.symbol, order.price) : '-'}
                            </span>
                          </div>
                        </>
                      ) : order.executed_avg_price ? (
                        <>
                          <div className="act-meta-item">
                            <span className="act-meta-label">
                              평균 체결가 ({order.executed_fill_count ?? 1}건)
                            </span>
                            <span className="act-meta-value ds-tabular-nums">
                              {formatPrice(order.symbol, order.executed_avg_price)}
                            </span>
                          </div>
                          {order.order_action ? (
                            <div className="act-meta-item">
                              <span className="act-meta-label">봇 동작</span>
                              <span className="act-meta-value">
                                {getOrderActionLabel(order.order_action)}
                              </span>
                            </div>
                          ) : order.client_order_id ? (
                            <div className="act-meta-item">
                              <span className="act-meta-label">클라이언트 ID</span>
                              <span className="act-meta-value ds-mono">
                                {order.client_order_id}
                              </span>
                            </div>
                          ) : null}
                        </>
                      ) : order.client_order_id ? (
                        <div className="act-meta-item">
                          <span className="act-meta-label">클라이언트 ID</span>
                          <span className="act-meta-value ds-mono">{order.client_order_id}</span>
                        </div>
                      ) : null}
                      <div className="act-meta-item">
                        <span className="act-meta-label">체결 / 주문 수량</span>
                        <span className="act-meta-value ds-tabular-nums">
                          {formatQty(order.filled_quantity, 4)} / {formatQty(order.quantity, 4)}
                        </span>
                      </div>
                      <div className="act-meta-item">
                        <span className="act-meta-label">거래소 주문번호</span>
                        <span className="act-meta-value ds-mono ds-tabular-nums">
                          {order.exchange_order_id}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
