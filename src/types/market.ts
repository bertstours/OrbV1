export interface PricePoint {
  price: number;
  volume: number;
  timestamp: number;
}

export interface BollingerBands {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
}

export interface TechnicalIndicators {
  rsi: number;
  bollingerBands: BollingerBands;
  sma20: number;
  ema12: number;
  ema26: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
}

export interface OrbitalPrediction {
  convergenceInSeconds: number;
  predictedConvergencePrice: number;
  systemEnergy: number;
  orbitRadius: number;
  orbitSpeed: number;
  scatterIntensity: number;
}

export interface MarketState {
  livePrice: number;
  equilibrium: number;
  deviation: number;
  deviationPercent: number;
  deviationNormalized: number;
  isConverging: boolean;
  isFlashing: boolean;
  signalStrength: number;
  volatility: number;
  volume24h: number;
  change24h: number;
  marketCap: number;
  indicators: TechnicalIndicators;
  lastUpdated: number;
  isRealData: boolean;
  prediction: OrbitalPrediction;
}

export interface HudData {
  price: number;
  equilibrium: number;
  deviation: number;
  deviationPercent: number;
  converging: boolean;
  flashing: boolean;
  signalStrength: number;
  volatility: number;
  volume24h: number;
  change24h: number;
  recentSignals: SignalEvent[];
}

export interface SignalEvent {
  timestamp: number;
  price: number;
  equilibrium: number;
  strength: number;
  rsi?: number;
  bollingerPosition?: 'upper' | 'middle' | 'lower';
}

export interface TradePosition {
  id: string;
  type: 'long' | 'short';
  entryPrice: number;
  quantity: number;
  currentPnl: number;
  signalStrength: number;
  timestamp: number;
}
