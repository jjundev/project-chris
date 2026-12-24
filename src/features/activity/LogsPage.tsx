import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Terminal, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  NavigatingError,
  Skeleton,
  SkeletonCard,
  SkeletonStatus,
  TopBar,
  type BadgeTone,
} from '@/components/ui';
import { useScope } from '@/core/scope/ScopeContext';
import { formatKstTime, formatSymbolDisplay } from '@/core/math/decimal';
import type { DashboardResponse, SystemLogEntry } from '@/types/domain';
import './activity.css';

type LogLevelFilter = 'ALL' | 'INFO' | 'TRADE' | 'CYCLE';

const LEVEL_FILTERS: LogLevelFilter[] = ['ALL', 'INFO', 'TRADE', 'CYCLE'];

function getLevelBadgeTone(level: SystemLogEntry['level']): BadgeTone {
  switch (level) {
    case 'TRADE':
      return 'brand';
    case 'CYCLE':
      return 'success';
    case 'WARN':
      return 'warning';
    case 'ERROR':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function LogsPage() {
  const { activeAccount, mode, api, isScopeReady, openScopeSheet } = useScope();

  const [levelFilter, setLevelFilter] = useState<LogLevelFilter>('ALL');
  const [paused, setPaused] = useState(false);
  const [logs, setLogs] = useState<SystemLogEntry[]>([]);
  const [clearedIds, setClearedIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const reqSeqRef = useRef(0);

  // Reset cleared ids when scope changes
  useEffect(() => {
    setClearedIds(new Set());
  }, [activeAccount?.id, mode]);

  useEffect(() => {
    if (!isScopeReady) return;
    if (!activeAccount) {
      setLogs([]);
      return;
    }

    const fetchLogs = async (isInitial: boolean) => {
      if (pausedRef.current && !isInitial) return;
      const seq = ++reqSeqRef.current;
      if (isInitial) {
        setLoading(true);
        setError(null);
      }
      try {
        const dash = await api.get<DashboardResponse>(
          `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
        );
        if (seq !== reqSeqRef.current) return;
        if (!pausedRef.current) {
          const sorted = [...(dash.logs ?? [])].sort((a, b) => b.timestamp - a.timestamp);
          setLogs(sorted);
        }
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        if (isInitial) {
          setError(err instanceof Error ? err.message : '시스템 로그를 불러오지 못했어요.');
        }
      } finally {
        if (seq === reqSeqRef.current && isInitial) setLoading(false);
      }
    };

    void fetchLogs(true);
    const intervalId = window.setInterval(() => {
      void fetchLogs(false);
    }, 5_000);

    return () => window.clearInterval(intervalId);
  }, [activeAccount?.id, mode, api, isScopeReady, refreshKey]);

  const handleTogglePause = () => {
    setPaused((prev) => {
      const next = !prev;
      if (!next) {
        setRefreshKey((k) => k + 1);
      }
      return next;
    });
  };

  const handleClear = () => {
    setClearedIds((prev) => {
      const next = new Set(prev);
      for (const entry of logs) next.add(entry.id);
      return next;
    });
    setLogs([]);
  };

  const visibleLogs = useMemo(() => {
    return logs
      .filter((entry) => !clearedIds.has(entry.id))
      .filter((entry) => (levelFilter === 'ALL' ? true : entry.level === levelFilter));
  }, [logs, clearedIds, levelFilter]);

  return (
    <div className="act-page">
      <TopBar title="시스템 로그" variant="sub" backTo="/activity" />

      {isScopeReady && !activeAccount && (
        <EmptyState
          icon={<Terminal size={24} />}
          title="선택된 계정이 없어요"
          description="계좌를 선택하면 봇 실행 로그를 확인할 수 있어요."
          actionLabel="계좌 선택하기"
          onAction={openScopeSheet}
        />
      )}

      {error && (
        <NavigatingError
          situation="시스템 로그를 불러오지 못했어요."
          guidance="잠시 후 다시 시도해 주세요."
          actionLabel="다시 시도하기"
          onAction={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {activeAccount && (
        <>
          <div
            className="zr-row-between"
            style={{ flexWrap: 'wrap' }}
            data-tour-id="logs-controls-bar"
          >
            <div
              className="act-chip-row"
              role="group"
              aria-label="로그 레벨 필터"
              data-tour-id="logs-level-chips"
            >
              {LEVEL_FILTERS.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`act-chip ${levelFilter === level ? 'act-chip--active' : ''}`.trim()}
                  onClick={() => setLevelFilter(level)}
                >
                  {level}
                </button>
              ))}
            </div>

            <div className="zr-row" data-tour-id="logs-action-controls">
              <Button
                variant={paused ? 'primary' : 'secondary'}
                size="sm"
                leftIcon={
                  paused ? (
                    <Play size={14} aria-hidden="true" />
                  ) : (
                    <Pause size={14} aria-hidden="true" />
                  )
                }
                onClick={handleTogglePause}
              >
                {paused ? '재개' : '일시정지'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Trash2 size={14} aria-hidden="true" />}
                onClick={handleClear}
              >
                화면 비우기
              </Button>
            </div>
          </div>

          {paused && (
            <div role="status" className="act-banner act-banner--info">
              <div className="act-banner-body">
                <p className="ds-type-caption1">
                  로그 갱신이 일시정지되었어요. 재개를 누르면 최신 로그를 다시 받아와요.
                </p>
              </div>
            </div>
          )}

          {loading && visibleLogs.length === 0 ? (
            <SkeletonStatus label="시스템 로그를 불러오고 있어요">
              {[0, 1, 2, 3].map((idx) => (
                <SkeletonCard key={idx} compact>
                  <div className="zr-row-between">
                    <Skeleton width={76} height={20} radius="xs" />
                    <Skeleton width={112} height={12} />
                  </div>
                  <Skeleton width={idx % 2 === 0 ? '88%' : '74%'} height={14} />
                </SkeletonCard>
              ))}
            </SkeletonStatus>
          ) : visibleLogs.length === 0 && !error ? (
            <EmptyState
              icon={<Terminal size={24} />}
              title="표시할 로그가 없어요"
              description="새로운 봇 이벤트가 기록되면 이곳에 최신순으로 표시돼요."
            />
          ) : (
            <div className="act-log-list" role="log" aria-live="off" data-tour-id="logs-list">
              {visibleLogs.map((entry) => (
                <div key={entry.id} className="act-log-row">
                  <div className="zr-row-between">
                    <div className="zr-row">
                      <Badge tone={getLevelBadgeTone(entry.level)}>{entry.level}</Badge>
                      {entry.symbol && (
                        <Badge tone="neutral">{formatSymbolDisplay(entry.symbol)}</Badge>
                      )}
                    </div>
                    <span className="ds-type-caption2 ds-fg-tertiary ds-mono ds-tabular-nums">
                      {formatKstTime(entry.timestamp, 'full')}
                    </span>
                  </div>
                  <p className="act-log-msg ds-mono">{entry.message}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
