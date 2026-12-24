import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, KeyRound, Plus, Trash2 } from 'lucide-react';
import type { AccountSummary, ExchangeId, TradingMode } from '@/types/domain';
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  NavigatingError,
  Skeleton,
  SkeletonCard,
  SkeletonStatus,
  Tab,
  TopBar,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { createScopedApi } from '@/core/network/httpClient';
import { formatExchangeLabel, useScope } from '@/core/scope/ScopeContext';
import {
  resolveAccountRuntimeSummary,
  useAccountRuntimeSummaryVersion,
} from '@/core/scope/accountSummaryCache';
import { formatSignedUsdt } from '@/core/math/decimal';
import './settings.css';

export function AccountsPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  useAccountRuntimeSummaryVersion();
  const { exchange, mode, activeAccount, selectScope, refreshAccounts } = useScope();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<TradingMode>(mode);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AccountSummary | null>(null);
  const [liveConfirmChecked, setLiveConfirmChecked] = useState(false);
  const [liveCheckError, setLiveCheckError] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const reqSeqRef = useRef(0);

  const fetchAccountsForMode = useCallback(async (targetMode: TradingMode) => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const binanceApi = createScopedApi('binance');
      const bybitApi = createScopedApi('bybit');
      const [binanceRes, bybitRes] = await Promise.allSettled([
        binanceApi.get<{ accounts: AccountSummary[] }>(`/api/accounts?mode=${targetMode}`),
        bybitApi.get<{ accounts: AccountSummary[] }>(`/api/accounts?mode=${targetMode}`),
      ]);

      if (seq !== reqSeqRef.current) return;

      if (binanceRes.status === 'rejected' && bybitRes.status === 'rejected') {
        throw new Error('계정 목록을 불러오지 못했어요.');
      }

      const list: AccountSummary[] = [];
      if (binanceRes.status === 'fulfilled') {
        list.push(
          ...(binanceRes.value.accounts ?? []).filter(
            (a) => a.exchange === 'binance' && a.mode === targetMode,
          ),
        );
      }
      if (bybitRes.status === 'fulfilled') {
        list.push(
          ...(bybitRes.value.accounts ?? []).filter(
            (a) => a.exchange === 'bybit' && a.mode === targetMode,
          ),
        );
      }
      setAccounts(list);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : '계정 목록을 불러오지 못했어요.');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchAccountsForMode(viewMode);
  }, [viewMode, fetchAccountsForMode]);

  const handleSelectAccount = (acc: AccountSummary) => {
    selectScope({ exchange: acc.exchange, mode: acc.mode, accountId: acc.id });
    showToast({
      message: `${acc.label} 계정을 선택했어요.`,
      tone: 'success',
    });
  };

  const openDeleteDialog = (acc: AccountSummary) => {
    setDeleteTarget(acc);
    setLiveConfirmChecked(false);
    setLiveCheckError(false);
  };

  const closeDeleteDialog = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setLiveConfirmChecked(false);
    setLiveCheckError(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isAdmin) return;
    if (deleteTarget.mode === 'live' && !liveConfirmChecked) {
      setLiveCheckError(true);
      return;
    }

    setDeleting(true);
    try {
      const scopedApi = createScopedApi(deleteTarget.exchange);
      await scopedApi.delete(`/api/accounts/${deleteTarget.id}?mode=${deleteTarget.mode}`);
      await refreshAccounts();
      await fetchAccountsForMode(viewMode);
      showToast({
        message: `${deleteTarget.label} 계정 연동을 해제했어요.`,
        tone: 'success',
      });
      setDeleteTarget(null);
      setLiveConfirmChecked(false);
      setLiveCheckError(false);
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : '계정 연동을 해제하지 못했어요.',
        tone: 'danger',
      });
    } finally {
      setDeleting(false);
    }
  };

  const visibleExchangeGroups: Array<{ ex: ExchangeId; items: AccountSummary[] }> = (
    [
      { ex: 'binance' as const, items: accounts.filter((a) => a.exchange === 'binance') },
      { ex: 'bybit' as const, items: accounts.filter((a) => a.exchange === 'bybit') },
    ] satisfies Array<{ ex: ExchangeId; items: AccountSummary[] }>
  ).filter((g) => g.items.length > 0);
  const useExchangeColumns = visibleExchangeGroups.length >= 2;

  const isLiveDelete = deleteTarget?.mode === 'live';

  return (
    <div className="zr-settings-page">
      <TopBar
        title="거래소 계정 관리"
        backTo="/settings"
        right={
          isAdmin ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus size={16} aria-hidden="true" />}
              onClick={() => navigate('/settings/accounts/new')}
            >
              계정 추가
            </Button>
          ) : undefined
        }
      />

      <div data-tour-id="accounts-mode-tabs">
        <Tab
          ariaLabel="계정 모드 선택"
          value={viewMode}
          onChange={setViewMode}
          items={[
            { value: 'demo', label: '모의 (DEMO)' },
            {
              value: 'live',
              label: '실전 (LIVE)',
              badge: <span className="zr-live-dot" aria-hidden="true" />,
            },
          ]}
        />
      </div>

      {errorMsg ? (
        <NavigatingError
          situation="거래소 계정 목록을 불러오지 못했어요."
          guidance="잠시 네트워크 상태를 확인한 뒤 다시 불러와 주세요."
          actionLabel="다시 불러오기"
          onAction={() => void fetchAccountsForMode(viewMode)}
        />
      ) : loading ? (
        <SkeletonStatus label="계정 목록을 불러오고 있어요">
          <div className="zr-settings-desktop-grid">
            {[0, 1].map((idx) => (
              <SkeletonCard key={idx}>
                <div className="zr-row-between">
                  <Skeleton width={140} height={20} />
                  <Skeleton width={56} height={22} radius="xs" />
                </div>
                <Skeleton width="62%" height={14} />
                <div className="zr-row-between">
                  <Skeleton width={92} height={14} />
                  <Skeleton width={108} height={16} />
                </div>
              </SkeletonCard>
            ))}
          </div>
        </SkeletonStatus>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<KeyRound size={24} />}
          title={
            viewMode === 'live'
              ? '연결된 실전 계정이 없어요'
              : '연결된 모의 계정이 없어요'
          }
          description={
            isAdmin
              ? '거래소 API 키를 연결해 자동매매와 원장 관리를 시작해 보세요.'
              : '등록된 계정이 생기면 이곳에서 바로 확인할 수 있어요.'
          }
          actionLabel={isAdmin ? '새 거래소 계정 연결하기' : undefined}
          onAction={isAdmin ? () => navigate('/settings/accounts/new') : undefined}
        />
      ) : (
        <div
          className={useExchangeColumns ? 'zr-settings-desktop-grid' : 'zr-stack-lg'}
          data-tour-id="accounts-list"
        >
          {visibleExchangeGroups.map(({ ex, items }) => (
            <section key={ex} className="zr-stack-sm" aria-label={formatExchangeLabel(ex)}>
              <h2 className="zr-section-title">{formatExchangeLabel(ex)}</h2>
              <div className={useExchangeColumns ? 'zr-stack-sm' : 'zr-settings-desktop-grid'}>
                {items.map((acc) => {
                  const isActive =
                    activeAccount?.id === acc.id &&
                    exchange === acc.exchange &&
                    mode === acc.mode;
                  const runtime = resolveAccountRuntimeSummary(acc);
                  const isRunning = runtime
                    ? Boolean(runtime.bot_running && !runtime.bot_paused_by_user)
                    : false;

                  return (
                    <Card key={acc.id} variant="elevated">
                      <div className="zr-row-between">
                        <div className="zr-row" style={{ flexWrap: 'wrap' }}>
                          <Badge tone="brand" size="sm">
                            {formatExchangeLabel(acc.exchange)}
                          </Badge>
                          <Badge tone={acc.mode === 'live' ? 'danger' : 'neutral'} size="sm">
                            {acc.mode === 'live' ? 'LIVE' : 'DEMO'}
                          </Badge>
                          {runtime && (
                            <Badge tone={isRunning ? 'success' : 'neutral'} size="sm">
                              {isRunning ? '운용 중' : '대기 중'}
                            </Badge>
                          )}
                        </div>
                        {isActive && (
                          <Badge tone="brand" size="sm">
                            <Check size={12} aria-hidden="true" />
                            현재 선택됨
                          </Badge>
                        )}
                      </div>

                      <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-1)' }}>
                        <p className="ds-type-t4">{acc.label}</p>
                        <p className="ds-type-caption1 ds-fg-secondary">
                          <span className="zr-kv-inline">
                            <span className="ds-fg-tertiary">{acc.alias ? '별칭' : 'ID'}</span>
                            <span className="ds-mono">{acc.alias ?? acc.id}</span>
                          </span>
                        </p>
                        {runtime ? (
                          <p className="zr-meta-inline ds-type-caption1 ds-fg-tertiary ds-tabular-nums">
                            <span>활성 {runtime.active_symbol_count}종목</span>
                            {runtime.total_net_pnl !== null && (
                              <span>총 손익 {formatSignedUsdt(runtime.total_net_pnl)}</span>
                            )}
                          </p>
                        ) : (
                          <p className="ds-type-caption1 ds-fg-tertiary">선택해 현황 보기</p>
                        )}
                      </div>

                      {(!isActive || isAdmin) && (
                        <div className="zr-row-between">
                          {!isActive ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleSelectAccount(acc)}
                            >
                              선택
                            </Button>
                          ) : (
                            <span />
                          )}

                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="zr-btn-danger-ghost"
                              leftIcon={<Trash2 size={15} aria-hidden="true" />}
                              onClick={() => openDeleteDialog(acc)}
                              aria-label={`${acc.label} 삭제`}
                            >
                              삭제
                            </Button>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        destructive
        loading={deleting}
        onClose={closeDeleteDialog}
        title={
          isLiveDelete
            ? '실전(LIVE) 계정 연동을 해제할까요?'
            : `${deleteTarget?.label ?? '계정'} 연동을 해제할까요?`
        }
        confirmLabel={isLiveDelete ? '실전 계정 연동 해제' : '연동 해제하기'}
        cancelLabel="취소"
        onConfirm={() => void handleConfirmDelete()}
        description={
          <div className="zr-stack-sm">
            <p>
              로컬 원장과 연동 설정만 삭제되며, 거래소에 보유 중인 실제 포지션이나 주문은
              청산되지 않아요.
            </p>
            {isLiveDelete && (
              <>
                <div className="zr-callout zr-callout--danger" role="alert">
                  <AlertTriangle
                    size={18}
                    style={{ flexShrink: 0, marginTop: 2 }}
                    aria-hidden="true"
                  />
                  <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-1)' }}>
                    <strong>실전(LIVE) 계정 2중 주의 안내</strong>
                    <span>
                      연동을 해제하면 봇이 더 이상 이 실전 계정의 포지션을 감시하거나 청산하지
                      않아요. 거래소 앱에서 열려 있는 포지션과 미체결 주문을 직접 확인해 주세요.
                    </span>
                  </div>
                </div>
                <label className="zr-checkbox-row">
                  <input
                    type="checkbox"
                    className="zr-checkbox-input"
                    checked={liveConfirmChecked}
                    onChange={(e) => {
                      setLiveConfirmChecked(e.target.checked);
                      if (e.target.checked) setLiveCheckError(false);
                    }}
                  />
                  <span>거래소 실제 포지션은 자동 청산되지 않음을 확인했어요.</span>
                </label>
                {liveCheckError && (
                  <p role="alert" className="ds-type-caption1 ds-fg-danger">
                    실전 계정 연동을 해제하려면 위 확인 항목에 체크해 주세요.
                  </p>
                )}
              </>
            )}
          </div>
        }
      />
    </div>
  );
}
