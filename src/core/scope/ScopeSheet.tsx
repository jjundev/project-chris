import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Plus, Wallet } from 'lucide-react';
import type { AccountSummary, ExchangeId, TradingMode } from '@/types/domain';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  Skeleton,
  SkeletonCard,
  SkeletonStatus,
  Tab,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { createScopedApi } from '@/core/network/httpClient';
import { formatSignedUsdt } from '@/core/math/decimal';
import {
  resolveAccountRuntimeSummary,
  useAccountRuntimeSummaryVersion,
} from './accountSummaryCache';
import { formatExchangeLabel, useScope } from './ScopeContext';

const EXCHANGES: ExchangeId[] = ['binance', 'bybit'];

export function ScopeSheet() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  useAccountRuntimeSummaryVersion();
  const {
    exchange,
    mode,
    accountId,
    isScopeSheetOpen,
    closeScopeSheet,
    selectScope,
    allAccountsByExchange,
  } = useScope();

  const [tabMode, setTabMode] = useState<TradingMode>(mode);
  const [modeAccounts, setModeAccounts] = useState<Record<ExchangeId, AccountSummary[]>>(
    allAccountsByExchange,
  );
  const [loadingTab, setLoadingTab] = useState(false);

  useEffect(() => {
    if (isScopeSheetOpen) {
      setTabMode(mode);
      setModeAccounts(allAccountsByExchange);
    }
  }, [isScopeSheetOpen, mode, allAccountsByExchange]);

  useEffect(() => {
    if (!isScopeSheetOpen) return;
    if (tabMode === mode) {
      setModeAccounts(allAccountsByExchange);
      return;
    }

    let cancelled = false;
    setLoadingTab(true);
    Promise.allSettled([
      createScopedApi('binance').get<{ accounts: AccountSummary[] }>(
        `/api/accounts?mode=${tabMode}`,
      ),
      createScopedApi('bybit').get<{ accounts: AccountSummary[] }>(
        `/api/accounts?mode=${tabMode}`,
      ),
    ])
      .then(([binRes, bybRes]) => {
        if (cancelled) return;
        setModeAccounts({
          binance:
            binRes.status === 'fulfilled'
              ? (binRes.value.accounts ?? []).filter(
                  (a) => a.exchange === 'binance' && a.mode === tabMode,
                )
              : [],
          bybit:
            bybRes.status === 'fulfilled'
              ? (bybRes.value.accounts ?? []).filter(
                  (a) => a.exchange === 'bybit' && a.mode === tabMode,
                )
              : [],
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingTab(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isScopeSheetOpen, tabMode, mode, allAccountsByExchange]);

  const totalCount = modeAccounts.binance.length + modeAccounts.bybit.length;

  const handleSelectAccount = (acc: AccountSummary) => {
    selectScope({ exchange: acc.exchange, mode: acc.mode, accountId: acc.id });
    closeScopeSheet();
    navigate('/home');
  };

  const handleConnectNew = () => {
    closeScopeSheet();
    navigate(`/settings/accounts/new?mode=${tabMode}`);
  };

  return (
    <BottomSheet
      open={isScopeSheetOpen}
      onClose={closeScopeSheet}
      title="어느 계좌를 볼까요?"
      footer={
        isAdmin ? (
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            leftIcon={<Plus size={20} aria-hidden="true" />}
            onClick={handleConnectNew}
          >
            새 거래소 연결하기
          </Button>
        ) : undefined
      }
    >
      <div className="zr-stack-md">
        <Tab<TradingMode>
          ariaLabel="거래 모드 선택"
          value={tabMode}
          onChange={setTabMode}
          accent="brand"
          items={[
            { value: 'demo', label: '모의 DEMO' },
            {
              value: 'live',
              label: '실전 LIVE',
              badge: <span className="zr-live-dot" aria-label="실전 주의" />,
            },
          ]}
        />

        {loadingTab ? (
          <SkeletonStatus label="계좌 목록을 불러오고 있어요">
            {[0, 1].map((idx) => (
              <SkeletonCard key={idx} compact>
                <div className="zr-row-between">
                  <Skeleton width={128} height={18} />
                  <Skeleton width={52} height={22} radius="xs" />
                </div>
                <div className="zr-row-between">
                  <Skeleton width={88} height={14} />
                  <Skeleton width={96} height={14} />
                </div>
              </SkeletonCard>
            ))}
          </SkeletonStatus>
        ) : totalCount === 0 ? (
          <EmptyState
            icon={<Wallet size={24} />}
            title={
              tabMode === 'live'
                ? '연결된 실전 계정이 아직 없어요'
                : '연결된 모의 계정이 아직 없어요'
            }
            description={
              isAdmin
                ? '거래소 API 키를 연결하면 봇 운용 현황을 바로 확인할 수 있어요.'
                : '관리자가 계정을 연결하면 이곳에 표시돼요.'
            }
            actionLabel={isAdmin ? (tabMode === 'live' ? '실전 계정 연결하기' : '모의 계정 연결하기') : undefined}
            onAction={isAdmin ? handleConnectNew : undefined}
          />
        ) : (
          <div className="zr-stack-md">
            {EXCHANGES.map((ex) => {
              const list = modeAccounts[ex];
              if (list.length === 0) return null;
              return (
                <section key={ex} className="zr-stack-sm">
                  <h3 className="ds-type-caption1 ds-fg-tertiary" style={{ fontWeight: 600 }}>
                    {formatExchangeLabel(ex)}
                  </h3>
                  {list.map((acc) => {
                    const isSelected =
                      acc.id === accountId && acc.exchange === exchange && acc.mode === mode;
                    const runtime = resolveAccountRuntimeSummary(acc);
                    const isRunning = runtime
                      ? Boolean(runtime.bot_running && !runtime.bot_paused_by_user)
                      : false;
                    const pnlNum =
                      runtime?.total_net_pnl != null ? Number(runtime.total_net_pnl) : null;
                    const pnlClass =
                      pnlNum === null
                        ? 'ds-fg-secondary'
                        : pnlNum > 0
                          ? 'ds-fg-success'
                          : pnlNum < 0
                            ? 'ds-fg-danger'
                            : 'ds-fg-secondary';

                    return (
                      <Card
                        key={acc.id}
                        padding="compact"
                        onClick={() => handleSelectAccount(acc)}
                        aria-label={`${formatExchangeLabel(acc.exchange)} ${acc.label} 선택`}
                        style={
                          isSelected
                            ? { borderColor: 'var(--ds-color-border-focus)' }
                            : undefined
                        }
                      >
                        <div className="zr-row-between">
                          <div className="zr-row" style={{ minWidth: 0 }}>
                            <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                              {acc.label}
                            </span>
                            {runtime && (
                              <Badge tone={isRunning ? 'success' : 'neutral'}>
                                {isRunning ? '운용 중' : '대기 중'}
                              </Badge>
                            )}
                          </div>
                          {isSelected && (
                            <Check size={20} className="ds-fg-brand" aria-hidden="true" />
                          )}
                        </div>
                        {runtime ? (
                          <div className="zr-row-between ds-type-caption1 ds-fg-secondary">
                            <span>활성 {runtime.active_symbol_count}종목</span>
                            <span
                              className={`ds-tabular-nums ${pnlClass}`}
                              style={{ fontWeight: 600 }}
                            >
                              총 손익{' '}
                              {runtime.total_net_pnl != null
                                ? formatSignedUsdt(runtime.total_net_pnl)
                                : '확인 중'}
                            </span>
                          </div>
                        ) : (
                          <div className="zr-row-between ds-type-caption1 ds-fg-secondary">
                            <span className="zr-kv-inline">
                              <span className="ds-fg-tertiary">{acc.alias ? '별칭' : 'ID'}</span>
                              <span className="ds-mono">{acc.alias ?? acc.id}</span>
                            </span>
                            <span className="ds-fg-tertiary">선택해 현황 보기</span>
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
