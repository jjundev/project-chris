import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

export interface NavigatingErrorProps {
  /** [상황/결과] 무엇이 안 되었는지 + 필요 시 안심 문구 */
  situation: string;
  /** [해결 방법] 사용자가 지금 할 수 있는 구체적 행동 */
  guidance: string;
  /** [CTA 버튼] 해결 행동으로 이어지는 동사형 라벨 */
  actionLabel?: string;
  onAction?: () => void;
  /** 고객지원/디버깅용 보조 코드 */
  code?: string;
}

export function NavigatingError({
  situation,
  guidance,
  actionLabel,
  onAction,
  code,
}: NavigatingErrorProps) {
  return (
    <div role="alert" className="ds-nav-error">
      <div className="zr-row" style={{ alignItems: 'flex-start' }}>
        <AlertTriangle
          size={20}
          className="ds-fg-danger"
          style={{ flexShrink: 0, marginTop: 2 }}
          aria-hidden="true"
        />
        <div className="zr-stack-sm" style={{ flex: 1 }}>
          <p className="ds-type-body1" style={{ fontWeight: 600 }}>
            {situation}
          </p>
          <p className="ds-type-body2 ds-fg-secondary">{guidance}</p>
          {code && <p className="ds-type-caption2 ds-fg-tertiary ds-mono">코드: {code}</p>}
        </div>
      </div>
      {actionLabel && onAction && (
        <div>
          <Button variant="secondary" size="md" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
