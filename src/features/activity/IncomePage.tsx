import { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, RefreshCw } from 'lucide-react';
import {
  Badge,
  Card,
  EmptyState,
  NavigatingError,
  SkeletonListRows,
  SkeletonStatus,
  SymbolBadge,
  TopBar,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import {
  formatKstTime,
  formatSignedAsset,
  formatSignedUsdt,
  formatSymbolDisplay,
  isValidNumeric,
  toDec,
  ZrDecimal,
} from '@/core/math/decimal';
import type { HistoryResponse, IncomeRecord } from '@/types/domain';
import { getIncomeTypeMeta, getPnlToneClass } from './activityUtils';
import './activity.css';

export function IncomePage() {
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [records, setRecords] = useState<IncomeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setRecords([]);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);

    api
      .get<HistoryResponse>(`/api/accounts/${activeAccount.id}/history?mode=${mode}`)
      .then((res) => {
        if (seq !== reqSeqRef.current) return;
        const sorted = [...(res.income ?? [])].sort((a, b) => b.event_time - a.event_time);
        setRecords(sorted);
      })
      .catch((err) => {
        if (seq !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : '수수료·펀딩비 내역을 불러오지 못했어요.');
      })
      .finally(() => {
        if (seq === reqSeqRef.current) setLoading(false);
      });
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const summary = useMemo(() => {
    let commission = new ZrDecimal(0);
    let funding = new ZrDecimal(0);
    for (const r of records) {
      if (!isValidNumeric(r.income)) continue;
      if (r.income_type === 'COMMISSION') commission = commission.plus(toDec(r.income));
      if (r.income_type === 'FUNDING_FEE') funding = funding.plus(toDec(r.income));
    }
    return { commission, funding };
  }, [records]);

  return (
    <div className="act-page">
      <TopBar
        title="수수료·펀딩비"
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
          icon={<Coins size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 거래 수수료와 펀딩비 정산 내역을 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="수수료·펀딩비 내역을 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          {records.length > 0 && (
            <div className="act-kpi-grid" data-tour-id="income-summary-grid">
              <Card variant="subtle" padding="compact" className="act-kpi-card">
                <span className="act-kpi-label">조회 거래 수수료 합계</span>
                <p className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(summary.commission)}`}>
                  {formatSignedUsdt(summary.commission, 6)}
                </p>
              </Card>
              <Card variant="subtle" padding="compact" className="act-kpi-card">
                <span className="act-kpi-label">조회 펀딩비 합계</span>
                <p className={`act-kpi-value ds-tabular-nums ${getPnlToneClass(summary.funding)}`}>
                  {formatSignedUsdt(summary.funding, 6)}
                </p>
              </Card>
            </div>
          )}

          {loading && records.length === 0 ? (
            <SkeletonStatus label="정산 내역을 불러오고 있어요">
              <SkeletonListRows count={5} avatarSize={28} />
            </SkeletonStatus>
          ) : records.length === 0 && !error ? (
            <EmptyState
              icon={<Coins size={24} />}
              title="수수료·펀딩비 내역이 없어요"
              description="거래 수수료나 펀딩비 정산이 발생하면 이곳에 기록돼요."
            />
          ) : (
            <div className="act-ledger-list" data-tour-id="income-list">
              {records.map((item) => {
                const meta = getIncomeTypeMeta(item.income_type);
                return (
                  <Card key={item.id} variant="elevated" padding="compact">
                    <div className="zr-row-between">
                      <div className="zr-row">
                        <SymbolBadge symbol={item.symbol} size="sm" />
                        <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                          <div className="zr-row">
                            <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                              {formatSymbolDisplay(item.symbol)}
                            </span>
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                          </div>
                          <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                            {formatKstTime(item.event_time, 'full')}
                          </span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <p
                          className={`ds-type-body2 ds-tabular-nums ${getPnlToneClass(item.income)}`}
                          style={{ fontWeight: 700 }}
                        >
                          {formatSignedAsset(item.income, item.asset, 6)}
                        </p>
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
