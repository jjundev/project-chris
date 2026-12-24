import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Info, KeyRound } from 'lucide-react';
import type {
  DashboardResponse,
  StrategyAllocationResponse,
  StrategySettingsSummary,
  TrendSymbolConfig,
  WatchlistItem,
  ZoneSymbolConfig,
} from '@/types/domain';
import {
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ListRow,
  NavigatingError,
  Skeleton,
  SkeletonCard,
  SkeletonListRows,
  SkeletonStatus,
  Switch,
  SymbolBadge,
  TextField,
  TopBar,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/core/auth/AuthContext';
import { useScope } from '@/core/scope/ScopeContext';
import {
  calcMartingalePreview,
  calcUnitUsdt,
  formatSymbolDisplay,
  formatUsdt,
  isValidNumeric,
  toDec,
} from '@/core/math/decimal';
import { STORAGE_KEYS, writeJsonStorage } from '@/core/storage/storageKeys';
import './settings.css';

const DEFAULT_MAJOR_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'XRPUSDT',
  'DOGEUSDT',
  'BNBUSDT',
  'ADAUSDT',
  'AVAXUSDT',
] as const;

type SymbolAssignment = 'none' | 'zone' | 'trend';

interface SymbolDraftEntry {
  assignment: SymbolAssignment;
  zone: ZoneSymbolConfig;
  trend: TrendSymbolConfig;
}

function createDefaultZone(symbol: string): ZoneSymbolConfig {
  return {
    symbol,
    enabled: false,
    allocated_units: 10,
    zone_gap_pct: '1.2',
    target_profit_pct: '0.8',
    martingale_multiplier: '1.4',
    leverage: 10,
  };
}

function createDefaultTrend(symbol: string): TrendSymbolConfig {
  return {
    symbol,
    enabled: false,
    allocated_units: 10,
    trend_tp_pct: '3.0',
    leverage: 5,
    order_units: 5,
  };
}

function parseNonNegativeInt(raw: string, fallback = 0): number {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

export function StrategySettingsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAdmin, isGuest } = useAuth();
  const { exchange, mode, activeAccount, isScopeReady, api } = useScope();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [availableBalance, setAvailableBalance] = useState('0');
  const [splitStrategies, setSplitStrategies] = useState(false);
  const [capital, setCapital] = useState('1000');
  const [totalUnitsInput, setTotalUnitsInput] = useState('100');
  const [symbolOrder, setSymbolOrder] = useState<string[]>([...DEFAULT_MAJOR_SYMBOLS]);
  const [symbolDrafts, setSymbolDrafts] = useState<Record<string, SymbolDraftEntry>>({});

  // S4-2b BottomSheet editing state
  const [editingSymbol, setEditingSymbol] = useState<string | null>(null);
  const [sheetDraft, setSheetDraft] = useState<SymbolDraftEntry | null>(null);
  const [sheetUnitsInput, setSheetUnitsInput] = useState('10');

  const reqSeqRef = useRef(0);
  const handledQuerySymbolRef = useRef<string | null>(null);

  const loadStrategyData = useCallback(async () => {
    if (!activeAccount) {
      setLoading(false);
      return;
    }

    const seq = ++reqSeqRef.current;
    setLoading(true);
    setErrorMsg(null);

    try {
      const [dashRes, allocRes, watchRes] = await Promise.allSettled([
        api.get<DashboardResponse>(
          `/api/accounts/${activeAccount.id}/dashboard?mode=${mode}&symbol=BTCUSDT`,
        ),
        api.get<StrategyAllocationResponse>(
          `/api/accounts/${activeAccount.id}/strategy-allocations?mode=${mode}`,
        ),
        api.get<{ items: WatchlistItem[] }>(`/api/watchlist?mode=${mode}`),
      ]);

      if (seq !== reqSeqRef.current) return;

      let legacySettings: StrategySettingsSummary | null = null;
      if (allocRes.status === 'rejected') {
        try {
          legacySettings = await api.get<StrategySettingsSummary>(
            `/api/accounts/${activeAccount.id}/settings?mode=${mode}&allow_missing=true`,
          );
        } catch {
          // ignore if both fail; checked below
        }
      }

      if (seq !== reqSeqRef.current) return;

      if (
        dashRes.status === 'rejected' &&
        allocRes.status === 'rejected' &&
        !legacySettings
      ) {
        throw new Error('전략 설정 데이터를 불러오지 못했어요.');
      }

      const dashboard = dashRes.status === 'fulfilled' ? dashRes.value : null;
      const alloc = allocRes.status === 'fulfilled' ? allocRes.value : null;
      const watchlist = watchRes.status === 'fulfilled' ? (watchRes.value.items ?? []) : [];

      const effectiveSettings = legacySettings ?? dashboard?.settings ?? null;

      setAvailableBalance(dashboard?.balance_usdt ?? '0');
      setSplitStrategies(Boolean(dashboard?.split_strategies));

      const nextCapital = alloc?.capital ?? effectiveSettings?.capital ?? '1000';
      const nextTotalUnits = alloc?.total_units ?? effectiveSettings?.total_units ?? 100;
      setCapital(String(nextCapital));
      setTotalUnitsInput(String(nextTotalUnits));

      // Build union of symbols: 8 majors + zone + trend + legacy symbols + watchlist
      const unionSet = new Set<string>(DEFAULT_MAJOR_SYMBOLS);
      const zoneBySym = new Map<string, ZoneSymbolConfig>();
      const trendBySym = new Map<string, TrendSymbolConfig>();

      if (alloc) {
        for (const z of alloc.zone ?? []) {
          const sym = z.symbol.toUpperCase();
          unionSet.add(sym);
          zoneBySym.set(sym, { ...z, symbol: sym });
        }
        for (const t of alloc.trend ?? []) {
          const sym = t.symbol.toUpperCase();
          unionSet.add(sym);
          // Preserve every single field including hidden fields
          trendBySym.set(sym, { ...t, symbol: sym });
        }
      } else if (effectiveSettings?.symbols) {
        for (const [rawSym, z] of Object.entries(effectiveSettings.symbols)) {
          const sym = rawSym.toUpperCase();
          unionSet.add(sym);
          zoneBySym.set(sym, { ...z, symbol: sym });
        }
      }

      for (const item of watchlist) {
        if (item.symbol) {
          unionSet.add(item.symbol.toUpperCase());
        }
      }

      const querySym = searchParams.get('symbol')?.trim().toUpperCase();
      if (querySym) {
        unionSet.add(querySym);
      }

      const nextOrder = Array.from(unionSet);
      const nextDrafts: Record<string, SymbolDraftEntry> = {};

      for (const sym of nextOrder) {
        const z = zoneBySym.get(sym);
        const t = trendBySym.get(sym);
        const assignment: SymbolAssignment = t ? 'trend' : z ? 'zone' : 'none';
        nextDrafts[sym] = {
          assignment,
          zone: z ? { ...z } : createDefaultZone(sym),
          trend: t ? { ...t } : createDefaultTrend(sym),
        };
      }

      setSymbolOrder(nextOrder);
      setSymbolDrafts(nextDrafts);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : '전략 설정을 불러오지 못했어요.',
      );
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeAccount, api, mode, searchParams]);

  useEffect(() => {
    void loadStrategyData();
  }, [loadStrategyData]);

  // Open S4-2b BottomSheet automatically if ?symbol=... is present in URL
  const openSymbolSheet = useCallback(
    (sym: string, draftsSource: Record<string, SymbolDraftEntry> = symbolDrafts) => {
      const upper = sym.toUpperCase();
      const entry = draftsSource[upper] ?? {
        assignment: 'none' as SymbolAssignment,
        zone: createDefaultZone(upper),
        trend: createDefaultTrend(upper),
      };
      const cloned: SymbolDraftEntry = {
        assignment: entry.assignment,
        zone: { ...entry.zone },
        trend: { ...entry.trend },
      };
      setEditingSymbol(upper);
      setSheetDraft(cloned);
      const activeUnits =
        cloned.assignment === 'trend'
          ? cloned.trend.allocated_units
          : cloned.zone.allocated_units;
      setSheetUnitsInput(String(activeUnits));
    },
    [symbolDrafts],
  );

  useEffect(() => {
    const querySym = searchParams.get('symbol')?.trim().toUpperCase();
    if (!querySym || loading || errorMsg) return;
    if (handledQuerySymbolRef.current === querySym) return;
    if (!symbolDrafts[querySym]) return;
    handledQuerySymbolRef.current = querySym;
    openSymbolSheet(querySym, symbolDrafts);
  }, [searchParams, loading, errorMsg, symbolDrafts, openSymbolSheet]);

  const parsedTotalUnits = useMemo(() => {
    const trimmed = totalUnitsInput.trim();
    if (!trimmed) return 0;
    const num = Number(trimmed);
    return Number.isFinite(num) ? Math.floor(num) : 0;
  }, [totalUnitsInput]);

  const unitUsdt = useMemo(
    () => calcUnitUsdt(capital, parsedTotalUnits),
    [capital, parsedTotalUnits],
  );

  const { zoneUnits, trendUnits, assignedUnits } = useMemo(() => {
    let zSum = 0;
    let tSum = 0;
    for (const sym of symbolOrder) {
      const entry = symbolDrafts[sym];
      if (!entry) continue;
      if (entry.assignment === 'zone' && entry.zone.enabled) {
        zSum += Math.max(0, entry.zone.allocated_units);
      } else if (entry.assignment === 'trend' && entry.trend.enabled) {
        tSum += Math.max(0, entry.trend.allocated_units);
      }
    }
    return {
      zoneUnits: zSum,
      trendUnits: tSum,
      assignedUnits: zSum + tSum,
    };
  }, [symbolOrder, symbolDrafts]);

  const isCapitalInvalid = !isValidNumeric(capital) || toDec(capital).lte(0);
  const isTotalUnitsInvalid = parsedTotalUnits < 10;
  const isOverflow = !isTotalUnitsInvalid && assignedUnits > parsedTotalUnits;
  const hasValidationError = isCapitalInvalid || isTotalUnitsInvalid || isOverflow;

  const zonePct =
    parsedTotalUnits > 0 ? Math.min(100, (zoneUnits / parsedTotalUnits) * 100) : 0;
  const trendPct =
    parsedTotalUnits > 0
      ? Math.min(100 - zonePct, (trendUnits / parsedTotalUnits) * 100)
      : 0;

  const handleCapitalChip = (ratio: number) => {
    if (!isAdmin) return;
    const computed = toDec(availableBalance).times(ratio).floor();
    setCapital(computed.toString());
  };

  const handleSheetAssignmentChange = (nextAssignment: SymbolAssignment) => {
    if (!isAdmin || !sheetDraft) return;
    if (nextAssignment === 'zone') {
      const nextZone = { ...sheetDraft.zone, enabled: true };
      setSheetDraft({ ...sheetDraft, assignment: 'zone', zone: nextZone });
      setSheetUnitsInput(String(nextZone.allocated_units));
    } else if (nextAssignment === 'trend') {
      // Preserve ALL existing hidden Trend fields untouched!
      const nextTrend = { ...sheetDraft.trend, enabled: true };
      setSheetDraft({ ...sheetDraft, assignment: 'trend', trend: nextTrend });
      setSheetUnitsInput(String(nextTrend.allocated_units));
    } else {
      setSheetDraft({ ...sheetDraft, assignment: 'none' });
    }
  };

  const handleApplySheet = () => {
    if (!isAdmin || !editingSymbol || !sheetDraft) return;
    const unitsVal = parseNonNegativeInt(sheetUnitsInput, 0);
    const updatedEntry: SymbolDraftEntry = {
      assignment: sheetDraft.assignment,
      zone:
        sheetDraft.assignment === 'zone'
          ? { ...sheetDraft.zone, allocated_units: unitsVal }
          : { ...sheetDraft.zone },
      trend:
        sheetDraft.assignment === 'trend'
          ? {
              // Spread existing trend object first to preserve hidden fields:
              // leverage, order_units, candle_hours, reason, expected_units, adjusted
              ...sheetDraft.trend,
              allocated_units: unitsVal,
            }
          : { ...sheetDraft.trend },
    };

    setSymbolDrafts((prev) => ({
      ...prev,
      [editingSymbol]: updatedEntry,
    }));
    setEditingSymbol(null);
    setSheetDraft(null);
  };

  const handleSave = async () => {
    if (!isAdmin || !activeAccount || hasValidationError) return;

    setSaving(true);
    try {
      const zoneList: ZoneSymbolConfig[] = [];
      const trendList: TrendSymbolConfig[] = [];

      for (const sym of symbolOrder) {
        const entry = symbolDrafts[sym];
        if (!entry) continue;
        if (entry.assignment === 'zone') {
          zoneList.push({ ...entry.zone, symbol: sym });
        } else if (entry.assignment === 'trend') {
          // Preserve all hidden fields verbatim
          trendList.push({ ...entry.trend, symbol: sym });
        }
      }

      const useSplitEndpoint = splitStrategies || trendList.length > 0;
      const capitalNormalized = toDec(capital).toString();
      const unitUsdtStr = unitUsdt.toString();

      if (useSplitEndpoint) {
        const payload = {
          capital: capitalNormalized,
          total_units: parsedTotalUnits,
          unit_usdt: unitUsdtStr,
          zone_units: zoneUnits,
          trend_units: trendUnits,
          zone: zoneList,
          trend: trendList,
        };
        await api.put(
          `/api/accounts/${activeAccount.id}/strategy-allocations?mode=${mode}`,
          payload,
        );
        writeJsonStorage(
          STORAGE_KEYS.strategyConfig(exchange, mode, activeAccount.id),
          { ...payload, saved_at: Date.now() },
        );
      } else {
        const symbolsObj: Record<string, ZoneSymbolConfig> = {};
        for (const z of zoneList) {
          symbolsObj[z.symbol] = z;
        }
        const payload = {
          capital: capitalNormalized,
          total_units: parsedTotalUnits,
          unit_usdt: unitUsdtStr,
          symbols: symbolsObj,
        };
        await api.put(
          `/api/accounts/${activeAccount.id}/settings?mode=${mode}`,
          payload,
        );
        writeJsonStorage(
          STORAGE_KEYS.strategyConfig(exchange, mode, activeAccount.id),
          { ...payload, saved_at: Date.now() },
        );
      }

      showToast({ message: '전략 설정을 저장했어요.', tone: 'success' });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : '전략 설정을 저장하지 못했어요.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  const martingalePreview = useMemo(() => {
    if (!sheetDraft || sheetDraft.assignment !== 'zone') return [];
    return calcMartingalePreview(unitUsdt, sheetDraft.zone.martingale_multiplier);
  }, [sheetDraft, unitUsdt]);

  return (
    <div className="zr-settings-page">
      <TopBar title="자본·전략 배분" backTo="/settings" />

      {!isScopeReady || loading ? (
        <SkeletonStatus label="전략 설정을 불러오고 있어요">
          <div className="zr-settings-desktop-grid">
            <SkeletonCard>
              <div className="zr-row-between">
                <Skeleton width={132} height={20} />
                <Skeleton width={96} height={14} />
              </div>
              <Skeleton height={52} radius="md" />
              <Skeleton height={52} radius="md" />
              <Skeleton height={8} radius="full" />
            </SkeletonCard>
            <SkeletonListRows count={4} avatarSize={32} />
          </div>
        </SkeletonStatus>
      ) : !activeAccount ? (
        <EmptyState
          icon={<KeyRound size={24} />}
          title="선택된 거래소 계정이 없어요"
          description={
            isAdmin
              ? '거래소 계정을 먼저 연결하면 자본과 전략을 배분할 수 있어요.'
              : '연결된 계정이 등록되면 전략 배분 현황을 확인할 수 있어요.'
          }
          actionLabel={isAdmin ? '거래소 계정 연결하기' : undefined}
          onAction={isAdmin ? () => navigate('/settings/accounts/new') : undefined}
        />
      ) : errorMsg ? (
        <NavigatingError
          situation="자본과 전략 설정을 불러오지 못했어요."
          guidance="네트워크 상태를 확인한 뒤 다시 불러와 주세요."
          actionLabel="다시 불러오기"
          onAction={() => void loadStrategyData()}
        />
      ) : (
        <>
          {isGuest && (
            <div className="zr-callout zr-callout--subtle" role="note">
              <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>조회 전용 모드에서는 현재 적용 중인 자본과 전략 배분만 확인할 수 있어요.</span>
            </div>
          )}

          {/* Capital & Total Units + Ticker Union Grid */}
          <div className="zr-settings-desktop-grid">
            <Card variant="elevated" data-tour-id="strategy-capital-card">
              <div className="zr-row-between">
                <h2 className="zr-section-title">운용 자본 및 유닛</h2>
                <span className="ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                  가용 {formatUsdt(availableBalance)}
                </span>
              </div>

              <div className="zr-stack-sm">
                <TextField
                  label="운용 자본"
                  unit="$"
                  inputMode="decimal"
                  tabularNums
                  disabled={isGuest}
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                  error={isCapitalInvalid ? '운용 자본은 0보다 크게 입력해 주세요.' : undefined}
                />
                {isAdmin && (
                  <div className="zr-settings-chip-row" aria-label="운용 자본 빠른 선택">
                    <button
                      type="button"
                      className="zr-settings-chip"
                      onClick={() => handleCapitalChip(0.5)}
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      className="zr-settings-chip"
                      onClick={() => handleCapitalChip(1)}
                    >
                      전액
                    </button>
                  </div>
                )}
              </div>

              <div className="zr-stack-sm">
                <TextField
                  label="총 유닛 수"
                  unit="U"
                  inputMode="numeric"
                  tabularNums
                  disabled={isGuest}
                  value={totalUnitsInput}
                  onChange={(e) => setTotalUnitsInput(e.target.value)}
                  error={
                    isTotalUnitsInvalid ? '총 유닛 수는 최소 10U 이상이어야 해요.' : undefined
                  }
                />
                {isAdmin && (
                  <div className="zr-settings-chip-row" aria-label="총 유닛 빠른 선택">
                    {[100, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="zr-settings-chip ds-tabular-nums"
                        onClick={() => setTotalUnitsInput(String(preset))}
                      >
                        {preset}U
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Unit Budget & Allocation Progress */}
              <Card variant="subtle" padding="compact">
                <div className="zr-row-between">
                  <span className="ds-type-body2 ds-fg-secondary">1유닛당 배정 금액</span>
                  <span className="ds-type-t4 ds-tabular-nums">
                    {formatUsdt(unitUsdt, 0)}
                  </span>
                </div>

                <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-1-5)' }}>
                  <div className="zr-row-between">
                    <span className="ds-type-caption1 ds-fg-secondary">
                      배정 합계 (존 {zoneUnits}U, 추세 {trendUnits}U)
                    </span>
                    <span
                      className={`ds-type-caption1 ds-tabular-nums ${
                        isOverflow ? 'ds-fg-danger' : 'ds-fg-primary'
                      }`}
                      style={{ fontWeight: 600 }}
                    >
                      {assignedUnits} / {parsedTotalUnits} U
                    </span>
                  </div>

                  <div
                    className="zr-alloc-bar-track"
                    role="progressbar"
                    aria-label="유닛 배정 현황"
                    aria-valuenow={assignedUnits}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, parsedTotalUnits)}
                  >
                    {isOverflow ? (
                      <div
                        className="zr-alloc-bar-fill--danger"
                        style={{ transform: 'scaleX(1)' }}
                      />
                    ) : (
                      <>
                        <div
                          className="zr-alloc-bar-fill--zone"
                          style={{
                            transform: `scaleX(${Math.max(0, Math.min(1, zonePct / 100))})`,
                          }}
                        />
                        <div
                          className="zr-alloc-bar-fill--trend"
                          style={{
                            transform: `translateX(${Math.max(0, Math.min(100, zonePct))}%) scaleX(${Math.max(0, Math.min(1, trendPct / 100))})`,
                          }}
                        />
                      </>
                    )}
                  </div>
                </div>
              </Card>

              {hasValidationError && (
                <div className="zr-callout zr-callout--danger" role="alert">
                  <AlertTriangle
                    size={18}
                    style={{ flexShrink: 0, marginTop: 2 }}
                    aria-hidden="true"
                  />
                  <span>
                    {isOverflow
                      ? `활성 종목 배정 합계(${assignedUnits}U)가 총 유닛 수(${parsedTotalUnits}U)를 초과했어요. 종목별 유닛을 줄이거나 총 유닛 수를 늘려 주세요.`
                      : isTotalUnitsInvalid
                        ? '총 유닛 수는 10U 이상으로 설정해야 저장할 수 있어요.'
                        : '운용 자본을 $0보다 크게 입력해 주세요.'}
                  </span>
                </div>
              )}
            </Card>

            {/* Ticker Union List */}
            <section
              className="zr-stack-sm"
              aria-label="종목별 전략 배분"
              data-tour-id="strategy-symbol-list"
            >
              <div className="zr-row-between">
                <h2 className="zr-section-title">종목별 전략 ({symbolOrder.length})</h2>
                <span className="ds-type-caption1 ds-fg-tertiary">
                  {isAdmin ? '종목을 눌러 상세 편집' : '종목을 눌러 상세 확인'}
                </span>
              </div>

              <Card variant="elevated" className="zr-settings-menu-card">
                {symbolOrder.map((sym) => {
                  const entry = symbolDrafts[sym];
                  if (!entry) return null;

                  const isZone = entry.assignment === 'zone';
                  const isTrend = entry.assignment === 'trend';
                  const isEnabled = isZone
                    ? entry.zone.enabled
                    : isTrend
                      ? entry.trend.enabled
                      : false;
                  const units = isZone
                    ? entry.zone.allocated_units
                    : isTrend
                      ? entry.trend.allocated_units
                      : 0;

                  const subtitle = isZone
                    ? `존 갭 ${entry.zone.zone_gap_pct}%, 익절 ${entry.zone.target_profit_pct}%, ${entry.zone.martingale_multiplier}배`
                    : isTrend
                      ? `추세 목표 익절 ${entry.trend.trend_tp_pct}%`
                      : '배정된 전략 없음';

                  return (
                    <ListRow
                      key={sym}
                      compact
                      className="zr-strategy-row"
                      left={<SymbolBadge symbol={sym} size="sm" />}
                      title={
                        <span className="zr-strategy-symbol-title">
                          {formatSymbolDisplay(sym)}
                        </span>
                      }
                      subtitle={<span className="ds-tabular-nums">{subtitle}</span>}
                      right={
                        <div className="zr-strategy-row-right">
                          <span className="ds-type-body2 ds-tabular-nums zr-strategy-units">
                            {entry.assignment === 'none' ? '-' : `${units}U`}
                          </span>
                          <div className="zr-strategy-row-badges">
                            <Badge
                              tone={isZone ? 'brand' : isTrend ? 'success' : 'neutral'}
                              size="sm"
                            >
                              {isZone ? '존리커버리' : isTrend ? '추세' : '미배정'}
                            </Badge>
                            {entry.assignment !== 'none' && (
                              <Badge tone={isEnabled ? 'success' : 'neutral'} size="sm">
                                {isEnabled ? 'ON' : 'OFF'}
                              </Badge>
                            )}
                          </div>
                        </div>
                      }
                      showChevron
                      onClick={() => openSymbolSheet(sym)}
                    />
                  );
                })}
              </Card>
            </section>
          </div>

          {/* Admin-only Primary Save CTA */}
          {isAdmin && (
            <div className="zr-thumb-cta">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={saving}
                disabled={hasValidationError}
                onClick={() => void handleSave()}
              >
                전략 설정 저장하기
              </Button>
            </div>
          )}
        </>
      )}

      {/* S4-2b Symbol Strategy Detail BottomSheet */}
      <BottomSheet
        open={Boolean(editingSymbol && sheetDraft)}
        onClose={() => {
          setEditingSymbol(null);
          setSheetDraft(null);
        }}
        title={
          editingSymbol
            ? `${formatSymbolDisplay(editingSymbol)} 전략 설정`
            : '종목 전략 설정'
        }
        footer={
          isAdmin ? (
            <Button variant="primary" size="lg" fullWidth onClick={handleApplySheet}>
              적용하기
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                setEditingSymbol(null);
                setSheetDraft(null);
              }}
            >
              확인
            </Button>
          )
        }
      >
        {sheetDraft && (
          <div className="zr-stack-md">
            {/* Strategy Type Selector */}
            <div className="zr-stack-sm">
              <p className="ds-field-label">전략 유형</p>
              {isGuest ? (
                <div className="zr-row">
                  <Badge
                    tone={
                      sheetDraft.assignment === 'zone'
                        ? 'brand'
                        : sheetDraft.assignment === 'trend'
                          ? 'success'
                          : 'neutral'
                    }
                    size="md"
                  >
                    {sheetDraft.assignment === 'zone'
                      ? '존리커버리 (Zone)'
                      : sheetDraft.assignment === 'trend'
                        ? '추세 (Trend)'
                        : '미배정'}
                  </Badge>
                </div>
              ) : (
                <div className="zr-segmented" role="group" aria-label="종목 전략 유형 선택">
                  <button
                    type="button"
                    className="zr-segmented-btn"
                    aria-pressed={sheetDraft.assignment === 'none'}
                    onClick={() => handleSheetAssignmentChange('none')}
                  >
                    미배정
                  </button>
                  <button
                    type="button"
                    className="zr-segmented-btn"
                    aria-pressed={sheetDraft.assignment === 'zone'}
                    onClick={() => handleSheetAssignmentChange('zone')}
                  >
                    존리커버리
                  </button>
                  <button
                    type="button"
                    className="zr-segmented-btn"
                    aria-pressed={sheetDraft.assignment === 'trend'}
                    onClick={() => handleSheetAssignmentChange('trend')}
                  >
                    추세
                  </button>
                </div>
              )}
            </div>

            {sheetDraft.assignment === 'none' && (
              <div className="zr-callout zr-callout--subtle">
                <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  이 종목에는 배정된 전략이 없어요. 존리커버리 또는 추세 전략을 선택하면 상세
                  파라미터를 설정할 수 있어요.
                </span>
              </div>
            )}

            {sheetDraft.assignment === 'zone' && (
              <div className="zr-stack-md">
                <div className="zr-row-between">
                  <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      종목 활성화
                    </span>
                    <span className="ds-type-caption1 ds-fg-secondary">
                      활성화된 종목만 총 유닛 배정 합계에 포함돼요.
                    </span>
                  </div>
                  <Switch
                    checked={sheetDraft.zone.enabled}
                    disabled={isGuest}
                    ariaLabel="존리커버리 종목 활성화"
                    onChange={(checked) =>
                      setSheetDraft({
                        ...sheetDraft,
                        zone: { ...sheetDraft.zone, enabled: checked },
                      })
                    }
                  />
                </div>

                <div className="zr-grid-2">
                  <TextField
                    label="배정 유닛"
                    unit="U"
                    inputMode="numeric"
                    tabularNums
                    disabled={isGuest}
                    value={sheetUnitsInput}
                    onChange={(e) => setSheetUnitsInput(e.target.value)}
                  />
                  <TextField
                    label="존 간격 (%)"
                    unit="%"
                    inputMode="decimal"
                    tabularNums
                    disabled={isGuest}
                    value={sheetDraft.zone.zone_gap_pct}
                    onChange={(e) =>
                      setSheetDraft({
                        ...sheetDraft,
                        zone: { ...sheetDraft.zone, zone_gap_pct: e.target.value },
                      })
                    }
                  />
                  <TextField
                    label="익절 목표 (%)"
                    unit="%"
                    inputMode="decimal"
                    tabularNums
                    disabled={isGuest}
                    value={sheetDraft.zone.target_profit_pct}
                    onChange={(e) =>
                      setSheetDraft({
                        ...sheetDraft,
                        zone: { ...sheetDraft.zone, target_profit_pct: e.target.value },
                      })
                    }
                  />
                  <TextField
                    label="마틴게일 배수"
                    unit="배"
                    inputMode="decimal"
                    tabularNums
                    disabled={isGuest}
                    value={sheetDraft.zone.martingale_multiplier}
                    onChange={(e) =>
                      setSheetDraft({
                        ...sheetDraft,
                        zone: { ...sheetDraft.zone, martingale_multiplier: e.target.value },
                      })
                    }
                  />
                </div>

                {/* Live 1~3 Step Martingale Preview Table */}
                <Card variant="subtle" padding="compact">
                  <div className="zr-row-between">
                    <span className="ds-type-body2" style={{ fontWeight: 600 }}>
                      1~3차 마틴게일 투입 미리보기
                    </span>
                    <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                      1U = {formatUsdt(unitUsdt, 0)}
                    </span>
                  </div>
                  <table className="zr-preview-table" aria-label="마틴게일 회차별 예산 미리보기">
                    <thead>
                      <tr>
                        <th>회차</th>
                        <th>투입 유닛</th>
                        <th>예상 예산</th>
                      </tr>
                    </thead>
                    <tbody>
                      {martingalePreview.map((row) => (
                        <tr key={row.step}>
                          <td className="ds-tabular-nums">{row.step}차</td>
                          <td className="ds-tabular-nums">{row.units.toFixed(2)} U</td>
                          <td className="ds-tabular-nums">
                            {formatUsdt(row.budgetUsdt, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            )}

            {sheetDraft.assignment === 'trend' && (
              <div className="zr-stack-md">
                <div className="zr-row-between">
                  <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-0-5)' }}>
                    <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                      종목 활성화
                    </span>
                    <span className="ds-type-caption1 ds-fg-secondary">
                      활성화된 추세 종목만 총 유닛 배정 합계에 포함돼요.
                    </span>
                  </div>
                  <Switch
                    checked={sheetDraft.trend.enabled}
                    disabled={isGuest}
                    ariaLabel="추세 종목 활성화"
                    onChange={(checked) =>
                      setSheetDraft({
                        ...sheetDraft,
                        trend: { ...sheetDraft.trend, enabled: checked },
                      })
                    }
                  />
                </div>

                <div className="zr-grid-2">
                  <TextField
                    label="배정 유닛"
                    unit="U"
                    inputMode="numeric"
                    tabularNums
                    disabled={isGuest}
                    value={sheetUnitsInput}
                    onChange={(e) => setSheetUnitsInput(e.target.value)}
                  />
                  <TextField
                    label="추세 익절 목표 (%)"
                    unit="%"
                    inputMode="decimal"
                    tabularNums
                    disabled={isGuest}
                    value={sheetDraft.trend.trend_tp_pct}
                    onChange={(e) =>
                      setSheetDraft({
                        ...sheetDraft,
                        trend: { ...sheetDraft.trend, trend_tp_pct: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="zr-callout zr-callout--subtle">
                  <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span className="ds-tabular-nums">
                    내부 운용값(레버리지 {sheetDraft.trend.leverage ?? 5}x, 1회 주문{' '}
                    {sheetDraft.trend.order_units ?? 5}U)은 저장 시 그대로 보존돼요.
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
