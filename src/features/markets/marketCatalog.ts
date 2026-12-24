import type { InstrumentInfo } from '@/types/domain';

export interface QuickSearchChip {
  id: string;
  label: string;
  query: string;
}

/**
 * 35+ item Korean/English search alias dictionary (screen_logic_analysis.md §4.2)
 * Maps uppercase base asset -> array of searchable Korean & English aliases.
 * Index 0 is the primary human-readable Korean display subtitle when available.
 */
export const MARKET_ALIAS_MAP: Record<string, readonly string[]> = {
  // Major Crypto (12)
  BTC: ['비트코인', '비트', 'bitcoin', 'btc', '비코'],
  ETH: ['이더리움', '이더', 'ethereum', 'eth'],
  SOL: ['솔라나', '솔', 'solana', 'sol'],
  XRP: ['리플', '엑스알피', 'ripple', 'xrp'],
  DOGE: ['도지코인', '도지', 'dogecoin', 'doge'],
  BNB: ['바이낸스코인', '바이낸스', '비앤비', 'binance', 'bnb'],
  ADA: ['에이다', '카르다노', 'cardano', 'ada'],
  AVAX: ['아발란체', '아박스', 'avalanche', 'avax'],
  LINK: ['체인링크', '링크', 'chainlink', 'link'],
  DOT: ['폴카닷', '닷', 'polkadot', 'dot'],
  SUI: ['수이', 'sui'],
  TRX: ['트론', 'tron', 'trx'],

  // Korean & US Equities / TradFi (15)
  SKHYNIX: ['SK하이닉스', '하이닉스', '에스케이하이닉스', 'hynix', 'skhynix'],
  HYNIX: ['SK하이닉스', '하이닉스', '에스케이하이닉스', 'hynix', 'skhynix'],
  SAMSUNG: ['삼성전자', '삼성', '삼전', 'samsung'],
  HYUNDAI: ['현대차', '현대자동차', '현대', 'hyundai'],
  NVDA: ['엔비디아', '엔비', 'nvidia', 'nvda'],
  TSLA: ['테슬라', 'tesla', 'tsla'],
  AAPL: ['애플', 'apple', 'aapl'],
  MSFT: ['마이크로소프트', '마소', 'microsoft', 'msft'],
  AMZN: ['아마존', 'amazon', 'amzn'],
  GOOGL: ['구글', '알파벳', 'google', 'alphabet', 'googl'],
  META: ['메타', '페이스북', 'meta', 'facebook'],
  PLTR: ['팔란티어', 'palantir', 'pltr'],
  AMD: ['에이엠디', 'amd'],
  INTC: ['인텔', 'intel', 'intc'],
  NFLX: ['넷플릭스', 'netflix', 'nflx'],
  COIN: ['코인베이스', 'coinbase', 'coin'],
  MSTR: ['마이크로스트래티지', '스트래티지', 'microstrategy', 'mstr'],
  SOXL: ['반도체 3배 ETF', '속슬', 'soxl', '반도체'],

  // Commodities, Indices & FX (8)
  XAU: ['금 · 골드', '금', '골드', 'gold', 'xau', '금(xau)'],
  XAG: ['은 · 실버', '은', '실버', 'silver', 'xag'],
  USOIL: ['원유 · 유가', '유가', '원유', '오일', 'wti', 'oil', 'usoil'],
  WTI: ['원유 · 유가', '유가', '원유', '오일', 'wti', 'oil', 'usoil'],
  SP500: ['S&P 500', '에스앤피', 's&p500', 's&p', 'sp500', 'spx'],
  NAS100: ['나스닥 100', '나스닥', 'nasdaq', 'nas100', 'ndx'],
  EUR: ['유로', '유로화', 'euro', 'eur', 'eurusd'],
  JPY: ['엔화', '일본엔', 'yen', 'jpy', 'usdjpy'],
  KRW: ['원화', '한국원', 'won', 'krw', 'usdkrw'],
};

/**
 * 8 toggleable quick search chips for S2-1 MarketsPage.
 */
export const QUICK_SEARCH_CHIPS: readonly QuickSearchChip[] = [
  { id: 'hynix', label: '하이닉스', query: '하이닉스' },
  { id: 'nvda', label: '엔비디아', query: '엔비디아' },
  { id: 'tsla', label: '테슬라', query: '테슬라' },
  { id: 'xau', label: '금 (XAU)', query: '금' },
  { id: 'btc', label: 'BTC', query: 'BTC' },
  { id: 'eth', label: 'ETH', query: 'ETH' },
  { id: 'sol', label: 'SOL', query: 'SOL' },
  { id: 'xrp', label: 'XRP', query: 'XRP' },
];

/**
 * 30-asset TradFi fallback base/symbol set (plus exchange-specific variants like SKHYNIX/WTI/SPX/NDX/SOXL).
 */
export const TRADFI_BASE_ASSETS: ReadonlySet<string> = new Set([
  'NVDA',
  'TSLA',
  'AAPL',
  'MSFT',
  'AMZN',
  'GOOGL',
  'META',
  'PLTR',
  'AMD',
  'INTC',
  'NFLX',
  'COIN',
  'MSTR',
  'HYNIX',
  'SKHYNIX',
  'SAMSUNG',
  'HYUNDAI',
  'XAU',
  'XAG',
  'XPT',
  'XPD',
  'USOIL',
  'UKOIL',
  'WTI',
  'NGAS',
  'SP500',
  'SPX',
  'NAS100',
  'NDX',
  'US30',
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'DXY',
  'TLT',
  'SOXL',
  'QQQ',
  'SPY',
  'AVGO',
  'TSM',
]);

export type SymbolAssetShape = 'crypto' | 'equity' | 'commodity';

const TICKER_BASE_ALIASES: Readonly<Record<string, string>> = {
  XBT: 'BTC',
  MATIC: 'POL',
  HYNIX: 'SKHYNIX',
  USOIL: 'WTI',
  SP500: 'SPX',
  NAS100: 'NDX',
  EURUSD: 'EUR',
};

const COMMODITY_INDEX_FX_BASES: ReadonlySet<string> = new Set([
  'XAU',
  'XAG',
  'XPT',
  'XPD',
  'WTI',
  'USOIL',
  'UKOIL',
  'NGAS',
  'SPX',
  'SP500',
  'NDX',
  'NAS100',
  'US30',
  'DXY',
  'EUR',
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'JPY',
  'KRW',
]);

const EQUITY_ETF_BASES: ReadonlySet<string> = new Set([
  'SKHYNIX',
  'HYNIX',
  'SAMSUNG',
  'HYUNDAI',
  'NVDA',
  'TSLA',
  'AAPL',
  'MSFT',
  'AMZN',
  'GOOGL',
  'META',
  'PLTR',
  'AMD',
  'INTC',
  'NFLX',
  'COIN',
  'MSTR',
  'AVGO',
  'TSM',
  'SOXL',
  'SOXS',
  'KORU',
  'QQQ',
  'SPY',
  'TLT',
]);

export function extractBaseAsset(symbol: string, explicitBase?: string): string {
  if (explicitBase && explicitBase.trim()) {
    return explicitBase.trim().toUpperCase();
  }
  const clean = symbol.trim().toUpperCase().replace('/', '');
  if (clean.endsWith('USDT') && clean.length > 4) {
    return clean.slice(0, -4);
  }
  return clean;
}

/**
 * Normalizes exchange contract tickers into canonical icon/catalog base symbols:
 * - Strips trailing USDT / USDC / PERP suffixes
 * - Strips 1000 / 1000000 / 1M multiplier prefixes (e.g. 1000PEPEUSDT -> PEPE)
 * - Maps common aliases (XBT -> BTC, MATIC -> POL, SP500 -> SPX, etc.)
 */
export function normalizeTickerBase(symbol: string, explicitBase?: string): string {
  let base = extractBaseAsset(symbol, explicitBase).replace(/-/g, '');
  if (base.endsWith('PERP') && base.length > 4) {
    base = base.slice(0, -4);
  }
  if (base.endsWith('USDC') && base.length > 4) {
    base = base.slice(0, -4);
  }
  const multMatch = base.match(/^(?:1000000|1000|1M)([A-Z]{2,})$/);
  if (multMatch) {
    base = multMatch[1];
  }
  return TICKER_BASE_ALIASES[base] ?? base;
}

export function getSymbolAssetShape(base: string): SymbolAssetShape {
  const normalized = base.trim().toUpperCase();
  if (COMMODITY_INDEX_FX_BASES.has(normalized)) {
    return 'commodity';
  }
  if (EQUITY_ETF_BASES.has(normalized)) {
    return 'equity';
  }
  return 'crypto';
}

/**
 * TradFi classifier:
 * 1. Trust instrument.category === 'tradfi' (or 'crypto') first.
 * 2. Fallback to TRADFI_BASE_ASSETS check against base_asset and symbol.
 */
export function classifyMarketCategory(
  instrument: Pick<InstrumentInfo, 'symbol' | 'base_asset' | 'category'>,
): 'tradfi' | 'crypto' {
  const cat = instrument.category?.toLowerCase();
  if (cat === 'tradfi') return 'tradfi';
  if (cat === 'crypto') return 'crypto';

  const cleanSymbol = instrument.symbol.trim().toUpperCase().replace('/', '');
  const base = extractBaseAsset(cleanSymbol, instrument.base_asset);
  if (TRADFI_BASE_ASSETS.has(base) || TRADFI_BASE_ASSETS.has(cleanSymbol)) {
    return 'tradfi';
  }
  return 'crypto';
}

export function getMarketSubtitle(symbol: string, baseAsset?: string): string | null {
  const base = extractBaseAsset(symbol, baseAsset);
  const aliases = MARKET_ALIAS_MAP[base];
  if (aliases && aliases.length > 0) {
    return aliases[0];
  }
  return null;
}

function normalizeQueryText(input: string): string {
  return input.replace(/\s+/g, '').toLowerCase();
}

export function matchesMarketQuery(
  target: { symbol: string; base_asset?: string },
  rawQuery: string,
): boolean {
  const q = normalizeQueryText(rawQuery);
  if (!q) return true;

  const sym = target.symbol.trim().toUpperCase();
  const base = extractBaseAsset(sym, target.base_asset);
  const display = `${base}/USDT`;

  if (
    normalizeQueryText(sym).includes(q) ||
    normalizeQueryText(base).includes(q) ||
    normalizeQueryText(display).includes(q)
  ) {
    return true;
  }

  const aliases = MARKET_ALIAS_MAP[base];
  if (aliases) {
    for (const alias of aliases) {
      if (normalizeQueryText(alias).includes(q)) {
        return true;
      }
    }
  }

  // Handle pairs like EURUSDT -> EUR, USDJPY -> JPY
  if (base.length > 3) {
    for (const [aliasKey, aliasList] of Object.entries(MARKET_ALIAS_MAP)) {
      if (base.includes(aliasKey) && aliasKey.length >= 3) {
        if (aliasList.some((a) => normalizeQueryText(a).includes(q))) {
          return true;
        }
      }
    }
  }

  return false;
}
