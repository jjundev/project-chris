import { useParams } from 'react-router-dom';
import { Card, TopBar } from '@/components/ui';
import { formatSymbolDisplay } from '@/core/math/decimal';
import { OrderbookView } from './OrderbookView';

export function OrderbookPage() {
  const { symbol: rawSymbol } = useParams<{ symbol: string }>();
  const symbol = (rawSymbol || 'BTCUSDT').trim().toUpperCase();

  return (
    <div className="zr-stack-md">
      <TopBar
        variant="sub"
        backTo={`/markets/${symbol}`}
        title={`${formatSymbolDisplay(symbol)} 호가창`}
      />
      <Card variant="elevated" padding="compact">
        <OrderbookView symbol={symbol} />
      </Card>
    </div>
  );
}
