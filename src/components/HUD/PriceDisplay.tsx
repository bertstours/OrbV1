import { TrendingUp, TrendingDown, Activity, BarChart2 } from 'lucide-react';
import type { MarketState } from '../../types/market';

interface PriceDisplayProps {
  marketState: MarketState;
}

export function PriceDisplay({ marketState }: PriceDisplayProps) {
  const { livePrice, change24h, volume24h, marketCap, indicators, isRealData } = marketState;

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(price);
  };

  const formatLargeNumber = (num: number) => {
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toLocaleString()}`;
  };

  const getRsiColor = (rsi: number) => {
    if (rsi >= 70) return 'text-rose-400';
    if (rsi <= 30) return 'text-emerald-400';
    return 'text-amber-400';
  };

  const getRsiLabel = (rsi: number) => {
    if (rsi >= 70) return 'Overbought';
    if (rsi <= 30) return 'Oversold';
    return 'Neutral';
  };

  return (
    <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-500 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">B</span>
          </div>
          <div>
            <span className="text-white font-medium">Bitcoin</span>
            <span className="text-white/40 text-xs ml-2">BTC/USD</span>
          </div>
        </div>
        {isRealData && (
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-emerald-400 text-xs">LIVE</span>
          </div>
        )}
      </div>

      <div className="mb-4">
        <div className="text-3xl font-bold text-white mb-1">
          {livePrice > 0 ? formatPrice(livePrice) : 'Loading...'}
        </div>
        <div className="flex items-center gap-2">
          {change24h >= 0 ? (
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          ) : (
            <TrendingDown className="w-4 h-4 text-rose-400" />
          )}
          <span className={`text-sm font-medium ${change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {change24h >= 0 ? '+' : ''}{change24h.toFixed(2)}%
          </span>
          <span className="text-white/40 text-sm">24h</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="bg-white/5 rounded-xl p-3">
          <div className="flex items-center gap-1 text-white/40 text-xs mb-1">
            <Activity className="w-3 h-3" />
            Volume 24h
          </div>
          <span className="text-white text-sm font-medium">
            {volume24h > 0 ? formatLargeNumber(volume24h) : '...'}
          </span>
        </div>
        <div className="bg-white/5 rounded-xl p-3">
          <div className="flex items-center gap-1 text-white/40 text-xs mb-1">
            <BarChart2 className="w-3 h-3" />
            Market Cap
          </div>
          <span className="text-white text-sm font-medium">
            {marketCap > 0 ? formatLargeNumber(marketCap) : '...'}
          </span>
        </div>
      </div>

      <div className="border-t border-white/10 pt-4">
        <div className="text-white/40 text-xs uppercase tracking-wider mb-3">Technical Indicators</div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-white/60 text-sm">RSI (14)</span>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium ${getRsiColor(indicators.rsi)}`}>
                {indicators.rsi.toFixed(1)}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${
                indicators.rsi >= 70
                  ? 'bg-rose-500/20 text-rose-400'
                  : indicators.rsi <= 30
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-amber-500/20 text-amber-400'
              }`}>
                {getRsiLabel(indicators.rsi)}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-white/60 text-sm">Bollinger Bands</span>
              <span className="text-white/40 text-xs">
                BW: {indicators.bollingerBands.bandwidth.toFixed(2)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-white/5 rounded-lg p-2 text-center">
                <div className="text-white/40 mb-1">Upper</div>
                <div className="text-rose-400 font-medium">
                  {indicators.bollingerBands.upper > 0 ? `$${indicators.bollingerBands.upper.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '...'}
                </div>
              </div>
              <div className="bg-white/5 rounded-lg p-2 text-center">
                <div className="text-white/40 mb-1">Middle</div>
                <div className="text-white font-medium">
                  {indicators.bollingerBands.middle > 0 ? `$${indicators.bollingerBands.middle.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '...'}
                </div>
              </div>
              <div className="bg-white/5 rounded-lg p-2 text-center">
                <div className="text-white/40 mb-1">Lower</div>
                <div className="text-emerald-400 font-medium">
                  {indicators.bollingerBands.lower > 0 ? `$${indicators.bollingerBands.lower.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '...'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-white/60 text-sm">MACD</span>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium ${indicators.macdHistogram >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {indicators.macdHistogram >= 0 ? '+' : ''}{indicators.macdHistogram.toFixed(2)}
              </span>
              <span className={`text-xs ${indicators.macdHistogram >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {indicators.macdHistogram >= 0 ? 'Bullish' : 'Bearish'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
