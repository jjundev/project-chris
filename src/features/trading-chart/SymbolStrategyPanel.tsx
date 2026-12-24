import React from 'react';
import type Decimal from 'decimal.js';
import type {
  AccountSummary,
  DashboardResponse,
  PairPosition,
  TrendSymbolConfig,
  ZoneSymbolConfig,
} from '@/types/domain';
import { Badge, Button, Card, EmptyState, TextField } from '@/components/ui';
import {
  formatPrice,
  formatQty,
  formatSignedUsdt,
  formatUsdt,
  type MartingaleStepPreview,
} from '@/core/math/decimal';

export interface SymbolStrategyPanelProps {
  symbol: string;
  activeAccount: AccountSummary | null;
  isAdmin: boolean;
  dashboard: DashboardResponse | null;
  pairPosition: PairPosition | null;
  longPnl: Decimal | null;
  shortPnl: Decimal | null;
  symbolStrategyType: 'trend' | 'zone';
  trendConfig: TrendSymbolConfig | null;
  zoneConfig: ZoneSymbolConfig | null;
  unitUsdtDec: Decimal;
  martingalePreview: MartingaleStepPreview[];
  nextTrendCloseFormatted: string;
  canInlineEditZone: boolean;
  editUnits: string;
  editGapPct: string;
  editTpPct: string;
  editMartingale: string;
  isSavingStrategy: boolean;
  onChangeUnits: (value: string) => void;
  onChangeGapPct: (value: string) => void;
  onChangeTpPct: (value: string) => void;
  onChangeMartingale: (value: string) => void;
  onSaveInlineZone: (e: React.FormEvent) => void;
  onNavigateStrategySettings: () => void;
}

export function SymbolStrategyPanel({
  symbol,
  activeAccount,
  isAdmin,
  dashboard,
  pairPosition,
  longPnl,
  shortPnl,
  symbolStrategyType,
  trendConfig,
  zoneConfig,
  unitUsdtDec,
  martingalePreview,
  nextTrendCloseFormatted,
  canInlineEditZone,
  editUnits,
  editGapPct,
  editTpPct,
  editMartingale,
  isSavingStrategy,
  onChangeUnits,
  onChangeGapPct,
  onChangeTpPct,
  onChangeMartingale,
  onSaveInlineZone,
  onNavigateStrategySettings,
}: SymbolStrategyPanelProps) {
  if (!activeAccount) {
    return (
      <div className="zr-tab-panel" data-tour-id="symbol-strategy-panel">
        <EmptyState
          title="연결된 계좌가 없어요"
          description="상단 계좌 범위에서 계좌를 선택하면 포지션과 전략 요약을 확인할 수 있어요."
        />
      </div>
    );
  }

  return (
    <div
      className="zr-stack-md zr-tab-panel"
      data-testid="symbol-strategy-panel"
      data-tour-id="symbol-strategy-panel"
    >
      {/* Current Position Legs */}
      <div className="zr-stack-sm" data-tour-id="symbol-strategy-positions">
        <p className="ds-type-t4">현재 보유 포지션</p>
        {!pairPosition?.long && !pairPosition?.short ? (
          <Card variant="subtle" padding="compact">
            <p className="ds-type-body2 ds-fg-secondary">
              현재 이 종목으로 보유 중인 포지션이 없어요.
            </p>
          </Card>
        ) : (
          <div className="zr-stack-sm">
            {pairPosition.long && (
              <Card variant="subtle" padding="compact">
                <div className="zr-row-between">
                  <Badge tone="success" size="sm">
                    롱 (LONG)
                  </Badge>
                  <span
                    className={`ds-type-body2 ds-tabular-nums ${
                      longPnl && longPnl.gt(0)
                        ? 'ds-fg-success'
                        : longPnl && longPnl.lt(0)
                          ? 'ds-fg-danger'
                          : 'ds-fg-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {longPnl ? formatSignedUsdt(longPnl) : '-'}
                  </span>
                </div>
                <div className="zr-row-between ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                  <span>진입가 {formatPrice(symbol, pairPosition.long.entry_price)}</span>
                  <span>수량 {formatQty(pairPosition.long.quantity, 4)}</span>
                </div>
              </Card>
            )}

            {pairPosition.short && (
              <Card variant="subtle" padding="compact">
                <div className="zr-row-between">
                  <Badge tone="danger" size="sm">
                    숏 (SHORT)
                  </Badge>
                  <span
                    className={`ds-type-body2 ds-tabular-nums ${
                      shortPnl && shortPnl.gt(0)
                        ? 'ds-fg-success'
                        : shortPnl && shortPnl.lt(0)
                          ? 'ds-fg-danger'
                          : 'ds-fg-primary'
                    }`}
                    style={{ fontWeight: 600 }}
                  >
                    {shortPnl ? formatSignedUsdt(shortPnl) : '-'}
                  </span>
                </div>
                <div className="zr-row-between ds-type-caption1 ds-fg-secondary ds-tabular-nums">
                  <span>진입가 {formatPrice(symbol, pairPosition.short.entry_price)}</span>
                  <span>수량 {formatQty(pairPosition.short.quantity, 4)}</span>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Strategy Config Section */}
      <div className="zr-stack-sm" data-tour-id="symbol-strategy-config">
        <div className="zr-row-between">
          <p className="ds-type-t4">적용 전략</p>
          <Badge tone={symbolStrategyType === 'trend' ? 'brand' : 'success'} size="md">
            {symbolStrategyType === 'trend' ? '추세추종 (Trend)' : '존리커버리 (Zone)'}
          </Badge>
        </div>

        {symbolStrategyType === 'trend' ? (
          <Card variant="subtle" padding="compact">
            <div className="zr-strat-kv-grid ds-tabular-nums">
              <div className="zr-strat-kv">
                <span className="ds-type-caption2 ds-fg-tertiary">배치 유닛</span>
                <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                  {trendConfig?.allocated_units ?? '-'} U
                </span>
              </div>
              <div className="zr-strat-kv">
                <span className="ds-type-caption2 ds-fg-tertiary">목표 수익률</span>
                <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                  {trendConfig ? `${trendConfig.trend_tp_pct}%` : '-'}
                </span>
              </div>
              <div className="zr-strat-kv">
                <span className="ds-type-caption2 ds-fg-tertiary">레버리지</span>
                <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                  {trendConfig?.leverage ??
                    dashboard?.position_strategies?.[symbol]?.leverage ??
                    5}
                  x
                </span>
              </div>
              <div className="zr-strat-kv">
                <span className="ds-type-caption2 ds-fg-tertiary">다음 마감봉</span>
                <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                  {nextTrendCloseFormatted}
                </span>
              </div>
            </div>
            <p className="ds-type-caption1 ds-fg-secondary">
              추세추종 종목은 읽기 전용으로 표시돼요. 세부 파라미터는 자본·전략 배분 화면에서
              바꿀 수 있어요.
            </p>
          </Card>
        ) : canInlineEditZone ? (
          <form
            id="zr-inline-zone-form"
            className="zr-stack-sm"
            onSubmit={onSaveInlineZone}
          >
            <div className="zr-strat-kv-grid">
              <TextField
                label="배치 유닛"
                unit="U"
                tabularNums
                value={editUnits}
                onChange={(e) => onChangeUnits(e.target.value)}
              />
              <TextField
                label="존 갭"
                unit="%"
                tabularNums
                value={editGapPct}
                onChange={(e) => onChangeGapPct(e.target.value)}
              />
              <TextField
                label="목표 수익률"
                unit="%"
                tabularNums
                value={editTpPct}
                onChange={(e) => onChangeTpPct(e.target.value)}
              />
              <TextField
                label="마틴게일 배수"
                unit="x"
                tabularNums
                value={editMartingale}
                onChange={(e) => onChangeMartingale(e.target.value)}
              />
            </div>
          </form>
        ) : (
          <div className="zr-strat-kv-grid ds-tabular-nums">
            <div className="zr-strat-kv">
              <span className="ds-type-caption2 ds-fg-tertiary">배치 유닛</span>
              <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                {zoneConfig?.allocated_units ?? '-'} U
              </span>
            </div>
            <div className="zr-strat-kv">
              <span className="ds-type-caption2 ds-fg-tertiary">존 갭</span>
              <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                {zoneConfig ? `${zoneConfig.zone_gap_pct}%` : '-'}
              </span>
            </div>
            <div className="zr-strat-kv">
              <span className="ds-type-caption2 ds-fg-tertiary">목표 수익률</span>
              <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                {zoneConfig ? `${zoneConfig.target_profit_pct}%` : '-'}
              </span>
            </div>
            <div className="zr-strat-kv">
              <span className="ds-type-caption2 ds-fg-tertiary">마틴게일 배수</span>
              <span className="ds-type-body1" style={{ fontWeight: 600 }}>
                {zoneConfig ? `${zoneConfig.martingale_multiplier}x` : '-'}
              </span>
            </div>
          </div>
        )}

        {/* Martingale 1~3 Step Preview for Zone strategy */}
        {symbolStrategyType === 'zone' && (
          <div className="zr-stack-sm">
            <div className="zr-row-between">
              <span className="ds-type-caption1 ds-fg-secondary">
                1~3차 마틴게일 투입 미리보기
              </span>
              <span className="ds-type-caption2 ds-fg-tertiary ds-tabular-nums">
                1유닛 = {formatUsdt(unitUsdtDec, 0)}
              </span>
            </div>
            <div className="zr-martingale-list">
              {martingalePreview.map((item) => (
                <div key={item.step} className="zr-martingale-row ds-tabular-nums">
                  <span className="ds-fg-secondary">{item.step}차 추가 진입</span>
                  <span style={{ fontWeight: 600 }}>
                    {item.units.toFixed(2)} U ({formatUsdt(item.budgetUsdt, 2)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {isAdmin && symbolStrategyType === 'zone' && dashboard?.split_strategies && (
          <p className="ds-type-caption1 ds-fg-tertiary">
            분리 전략 모드가 켜져 있어요. 아래 버튼을 누르면 자본·전략 배분 화면에서 안전하게
            수정할 수 있어요.
          </p>
        )}

        {isAdmin && symbolStrategyType === 'zone' && (
          <div className="zr-strat-cta">
            {dashboard?.split_strategies ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                onClick={onNavigateStrategySettings}
              >
                전략 설정 수정하기
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                loading={isSavingStrategy}
                type="submit"
                form="zr-inline-zone-form"
              >
                전략 설정 저장하기
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
