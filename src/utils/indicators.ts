import type { BollingerBands, TechnicalIndicators } from '../types/market';

export function calculateSMA(prices: number[], period: number): number {
  if (prices.length < period) return prices[prices.length - 1] || 0;
  const slice = prices.slice(-period);
  return slice.reduce((sum, p) => sum + p, 0) / period;
}

export function calculateEMA(prices: number[], period: number): number {
  if (prices.length === 0) return 0;
  if (prices.length === 1) return prices[0];

  const multiplier = 2 / (period + 1);
  let ema = prices[0];

  for (let i = 1; i < prices.length; i++) {
    ema = (prices[i] - ema) * multiplier + ema;
  }

  return ema;
}

export function calculateRSI(prices: number[], period: number = 14): number {
  if (prices.length < period + 1) return 50;

  const changes: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }

  const recentChanges = changes.slice(-period);
  let gains = 0;
  let losses = 0;

  for (const change of recentChanges) {
    if (change > 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

export function calculateBollingerBands(prices: number[], period: number = 20, stdDevMultiplier: number = 2): BollingerBands {
  if (prices.length < period) {
    const lastPrice = prices[prices.length - 1] || 0;
    return {
      upper: lastPrice,
      middle: lastPrice,
      lower: lastPrice,
      bandwidth: 0,
    };
  }

  const slice = prices.slice(-period);
  const middle = slice.reduce((sum, p) => sum + p, 0) / period;

  const squaredDiffs = slice.map(p => Math.pow(p - middle, 2));
  const variance = squaredDiffs.reduce((sum, d) => sum + d, 0) / period;
  const stdDev = Math.sqrt(variance);

  const upper = middle + stdDev * stdDevMultiplier;
  const lower = middle - stdDev * stdDevMultiplier;
  const bandwidth = ((upper - lower) / middle) * 100;

  return { upper, middle, lower, bandwidth };
}

export function calculateMACD(prices: number[]): { macd: number; signal: number; histogram: number } {
  const ema12 = calculateEMA(prices, 12);
  const ema26 = calculateEMA(prices, 26);
  const macd = ema12 - ema26;

  const macdHistory: number[] = [];
  for (let i = 26; i <= prices.length; i++) {
    const slice = prices.slice(0, i);
    const e12 = calculateEMA(slice, 12);
    const e26 = calculateEMA(slice, 26);
    macdHistory.push(e12 - e26);
  }

  const signal = macdHistory.length >= 9 ? calculateEMA(macdHistory, 9) : macd;
  const histogram = macd - signal;

  return { macd, signal, histogram };
}

export function calculateAllIndicators(prices: number[]): TechnicalIndicators {
  const rsi = calculateRSI(prices);
  const bollingerBands = calculateBollingerBands(prices);
  const sma20 = calculateSMA(prices, 20);
  const ema12 = calculateEMA(prices, 12);
  const ema26 = calculateEMA(prices, 26);
  const { macd, signal, histogram } = calculateMACD(prices);

  return {
    rsi,
    bollingerBands,
    sma20,
    ema12,
    ema26,
    macd,
    macdSignal: signal,
    macdHistogram: histogram,
  };
}

export function getBollingerPosition(price: number, bands: BollingerBands): 'upper' | 'middle' | 'lower' {
  const upperThreshold = bands.middle + (bands.upper - bands.middle) * 0.5;
  const lowerThreshold = bands.middle - (bands.middle - bands.lower) * 0.5;

  if (price >= upperThreshold) return 'upper';
  if (price <= lowerThreshold) return 'lower';
  return 'middle';
}

export function calculateSignalStrength(
  deviationNormalized: number,
  rsi: number,
  bollingerPosition: 'upper' | 'middle' | 'lower',
  isConverging: boolean
): number {
  if (!isConverging) return 0;

  let strength = 1 - deviationNormalized;

  if (rsi < 30 || rsi > 70) {
    strength += 0.2;
  }

  if (bollingerPosition === 'upper' || bollingerPosition === 'lower') {
    strength += 0.15;
  }

  return Math.min(1, strength);
}
