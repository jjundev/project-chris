import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type {
  AccountProbeResult,
  AccountSummary,
  ExchangeId,
  TradingMode,
} from '@/types/domain';
import {
  Badge,
  Button,
  Card,
  NavigatingError,
  TextField,
  TopBar,
  useToast,
} from '@/components/ui';
import { useOptionalNavigationHistory } from '@/app/NavigationHistoryContext';
import { useAuth } from '@/core/auth/AuthContext';
import { createScopedApi } from '@/core/network/httpClient';
import { formatExchangeLabel, useScope } from '@/core/scope/ScopeContext';
import { formatUsdt } from '@/core/math/decimal';
import './settings.css';

export function AccountNewWizardPage() {
  const navigate = useNavigate();
  const navHistory = useOptionalNavigationHistory();
  const { status, isAdmin } = useAuth();
  const { exchange: currentExchange, mode: currentMode, selectScope, refreshAccounts } = useScope();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedExchange, setSelectedExchange] = useState<ExchangeId>(currentExchange);
  const [selectedMode, setSelectedMode] = useState<TradingMode>(currentMode);
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ apiKey?: string; apiSecret?: string; label?: string }>({});

  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<AccountProbeResult | null>(null);

  const [label, setLabel] = useState('');
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  if (status === 'loading') {
    return null;
  }

  if (!isAdmin) {
    return <Navigate to="/settings/accounts" replace />;
  }

  const handleProbe = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const nextErrors: { apiKey?: string; apiSecret?: string } = {};
    if (!apiKey.trim()) {
      nextErrors.apiKey = 'API Key를 입력해 주세요.';
    }
    if (!apiSecret.trim()) {
      nextErrors.apiSecret = 'API Secret을 입력해 주세요.';
    }
    if (nextErrors.apiKey || nextErrors.apiSecret) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setProbeError(null);
    setProbing(true);

    try {
      const scopedApi = createScopedApi(selectedExchange);
      const res = await scopedApi.post<AccountProbeResult>('/api/accounts/probe', {
        exchange: selectedExchange,
        mode: selectedMode,
        api_key: apiKey.trim(),
        api_secret: apiSecret.trim(),
      });
      setProbeResult(res);
      setLabel(
        `${formatExchangeLabel(res.exchange)} ${res.mode === 'live' ? '실전' : '모의'}`,
      );
      setStep(2);
    } catch (err) {
      setProbeError(
        err instanceof Error ? err.message : '거래소 API 연결을 확인하지 못했어요.',
      );
    } finally {
      setProbing(false);
    }
  };

  const handleRegister = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!probeResult) return;

    if (!label.trim()) {
      setFieldErrors({ label: '계정 별칭을 입력해 주세요.' });
      return;
    }

    setFieldErrors({});
    setRegisterError(null);
    setRegistering(true);

    const secretToSubmit = apiSecret.trim();
    try {
      const scopedApi = createScopedApi(probeResult.exchange);
      const created = await scopedApi.post<AccountSummary>('/api/accounts', {
        exchange: probeResult.exchange,
        mode: probeResult.mode,
        label: label.trim(),
        api_key: apiKey.trim(),
        api_secret: secretToSubmit,
        confirmed_alias: probeResult.confirmed_alias,
        confirmation: probeResult.confirmation,
      });

      selectScope({
        exchange: probeResult.exchange,
        mode: probeResult.mode,
        accountId: created.id,
      });
      await refreshAccounts();
      showToast({
        message: '새 거래소 계정을 연결했어요.',
        tone: 'success',
      });
      if (navHistory?.previousPathname === '/settings/accounts') {
        navigate(-1);
      } else {
        navigate('/settings/accounts', { replace: true });
      }
    } catch (err) {
      setRegisterError(
        err instanceof Error ? err.message : '계정 등록을 완료하지 못했어요.',
      );
    } finally {
      setApiSecret('');
      setRegistering(false);
    }
  };

  return (
    <div className="zr-settings-page zr-settings-form-narrow">
      <TopBar
        title="새 거래소 계정 연결"
        backTo="/settings/accounts"
        onBack={
          step === 2
            ? () => {
                setRegisterError(null);
                setStep(1);
              }
            : undefined
        }
      />

      {/* 2-Step Indicator */}
      <div
        className="zr-wizard-steps"
        aria-label="계정 연결 단계"
        data-tour-id="account-new-steps"
      >
        <span className={`zr-wizard-step ${step === 1 ? 'zr-wizard-step--active' : ''}`}>
          <span className="zr-wizard-step-num ds-tabular-nums">1</span>
          <span>연결 검증</span>
        </span>
        <span className="zr-wizard-divider" aria-hidden="true" />
        <span className={`zr-wizard-step ${step === 2 ? 'zr-wizard-step--active' : ''}`}>
          <span className="zr-wizard-step-num ds-tabular-nums">2</span>
          <span>확인 및 등록</span>
        </span>
      </div>

      {step === 1 ? (
        <form className="zr-stack-md" onSubmit={handleProbe} noValidate>
          <Card variant="elevated" data-tour-id="account-new-form">
            <div className="zr-stack-sm">
              <p className="ds-field-label">거래소 선택</p>
              <div className="zr-segmented" role="group" aria-label="거래소 선택">
                {(['binance', 'bybit'] as ExchangeId[]).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    className="zr-segmented-btn"
                    aria-pressed={selectedExchange === ex}
                    onClick={() => setSelectedExchange(ex)}
                  >
                    {formatExchangeLabel(ex)}
                  </button>
                ))}
              </div>
            </div>

            <div className="zr-stack-sm">
              <p className="ds-field-label">운용 모드</p>
              <div className="zr-segmented" role="group" aria-label="운용 모드 선택">
                <button
                  type="button"
                  className="zr-segmented-btn"
                  aria-pressed={selectedMode === 'demo'}
                  onClick={() => setSelectedMode('demo')}
                >
                  모의 DEMO
                </button>
                <button
                  type="button"
                  className="zr-segmented-btn"
                  aria-pressed={selectedMode === 'live'}
                  onClick={() => setSelectedMode('live')}
                >
                  <span className="zr-live-dot" aria-hidden="true" />
                  <span>실전 LIVE</span>
                </button>
              </div>
            </div>

            {selectedMode === 'live' && (
              <div className="zr-callout zr-callout--danger" role="note">
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span>
                  실전(LIVE) 모드는 실제 자금으로 선물 주문이 실행돼요. API 키에서 출금 권한이
                  반드시 꺼져 있는지 확인해 주세요.
                </span>
              </div>
            )}

            <TextField
              label="API Key"
              placeholder="거래소에서 발급한 API Key를 입력해 주세요"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              error={fieldErrors.apiKey}
              autoComplete="off"
              spellCheck={false}
            />

            <TextField
              label="API Secret"
              type="password"
              placeholder="API Secret을 입력해 주세요"
              value={apiSecret}
              onChange={(e) => setApiSecret(e.target.value)}
              error={fieldErrors.apiSecret}
              autoComplete="new-password"
            />
          </Card>

          {probeError && (
            <NavigatingError
              situation="거래소 API 연결을 확인하지 못했어요."
              guidance={`${probeError} API Key·Secret과 거래소/모드 설정을 다시 확인해 주세요.`}
              actionLabel="다시 확인하기"
              onAction={() => void handleProbe()}
            />
          )}

          <div className="zr-thumb-cta">
            <Button type="submit" variant="primary" size="lg" fullWidth loading={probing}>
              연결 검증하기
            </Button>
          </div>
        </form>
      ) : (
        probeResult && (
          <form className="zr-stack-md" onSubmit={handleRegister} noValidate>
            <Card variant="elevated">
              <div className="zr-row">
                <CheckCircle2 size={20} className="ds-fg-success" aria-hidden="true" />
                <h2 className="zr-section-title">거래소 연결이 확인됐어요</h2>
              </div>

              <div className="zr-kv-list">
                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">거래소 및 모드</span>
                  <div className="zr-row">
                    <Badge tone="brand" size="sm">
                      {formatExchangeLabel(probeResult.exchange)}
                    </Badge>
                    <Badge tone={probeResult.mode === 'live' ? 'danger' : 'neutral'} size="sm">
                      {probeResult.mode === 'live' ? '실전 LIVE' : '모의 DEMO'}
                    </Badge>
                  </div>
                </div>

                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">가용 잔고</span>
                  <span className="ds-type-body1 ds-tabular-nums" style={{ fontWeight: 600 }}>
                    {formatUsdt(probeResult.available_usdt)}
                  </span>
                </div>

                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">포지션 모드</span>
                  <Badge
                    tone={
                      probeResult.hedge_mode === true
                        ? 'success'
                        : probeResult.hedge_mode === false
                          ? 'warning'
                          : 'neutral'
                    }
                    size="sm"
                  >
                    {probeResult.hedge_mode === true
                      ? '헤지 모드 활성'
                      : probeResult.hedge_mode === false
                        ? '단방향 주의'
                        : '종목별로 확인'}
                  </Badge>
                </div>

                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">포트폴리오 마진</span>
                  <Badge tone={probeResult.portfolio_margin ? 'warning' : 'neutral'} size="sm">
                    {probeResult.portfolio_margin ? '사용 중 (조회용 권장)' : '일반 마진'}
                  </Badge>
                </div>

                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">선물 주문 권한</span>
                  <Badge tone={probeResult.trade_allowed ? 'success' : 'warning'} size="sm">
                    {probeResult.trade_allowed ? '주문 가능' : '조회 전용'}
                  </Badge>
                </div>

                <div className="zr-kv-row">
                  <span className="ds-type-body2 ds-fg-secondary">확인된 계정 ID</span>
                  <span className="ds-type-caption1 ds-mono ds-fg-primary">
                    {probeResult.confirmed_alias}
                  </span>
                </div>
              </div>

              {probeResult.warnings && probeResult.warnings.length > 0 && (
                <div className="zr-callout zr-callout--warning" role="note">
                  <AlertTriangle
                    size={18}
                    style={{ flexShrink: 0, marginTop: 2 }}
                    aria-hidden="true"
                  />
                  <div className="zr-stack-sm" style={{ gap: 'var(--ds-space-1)' }}>
                    {probeResult.warnings.map((w, idx) => (
                      <p key={idx}>{w}</p>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            <Card variant="elevated">
              <TextField
                label="계정 별칭"
                placeholder="구분하기 쉬운 이름을 입력해 주세요"
                helperText="홈과 스코프 시트에 표시되는 이름이에요."
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                error={fieldErrors.label}
              />
            </Card>

            {registerError && (
              <NavigatingError
                situation="계정 등록을 완료하지 못했어요."
                guidance={`${registerError} 이전 단계에서 API Secret을 다시 입력한 뒤 시도해 주세요.`}
                actionLabel="1단계로 돌아가기"
                onAction={() => {
                  setRegisterError(null);
                  setStep(1);
                }}
              />
            )}

            <div className="zr-thumb-cta zr-stack-sm">
              <Button type="submit" variant="primary" size="lg" fullWidth loading={registering}>
                계정 등록 완료
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                disabled={registering}
                onClick={() => {
                  setRegisterError(null);
                  setStep(1);
                }}
              >
                이전 단계로 돌아가기
              </Button>
            </div>
          </form>
        )
      )}
    </div>
  );
}
