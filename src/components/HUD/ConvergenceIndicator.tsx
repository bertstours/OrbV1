import { Target, Zap, TrendingUp, Activity } from 'lucide-react';
import type { MarketState } from '../../types/market';

interface ConvergenceIndicatorProps {
  marketState: MarketState;
}

export function ConvergenceIndicator({ marketState }: ConvergenceIndicatorProps) {
  const {
    deviationPercent,
    deviationNormalized,
    isConverging,
    isFlashing,
    signalStrength,
    equilibrium,
    prediction,
  } = marketState;

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(price);
  };

  const formatTime = (seconds: number) => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  const getStatusColor = () => {
    if (isFlashing) return 'from-cyan-400 to-white';
    if (prediction.convergenceInSeconds < 30) return 'from-emerald-400 to-cyan-400';
    if (prediction.convergenceInSeconds < 60) return 'from-cyan-400 to-blue-400';
    if (deviationNormalized > 0.7) return 'from-rose-500 to-amber-500';
    return 'from-amber-400 to-cyan-500';
  };

  const getStatusText = () => {
    if (isFlashing) return 'SIGNAL ACTIVE';
    if (prediction.convergenceInSeconds < 30) return `IN ${Math.round(prediction.convergenceInSeconds)}s`;
    if (prediction.convergenceInSeconds < 60) return `IN ${Math.round(prediction.convergenceInSeconds)}s`;
    if (isConverging) return 'CONVERGING';
    if (deviationNormalized > 0.7) return 'HIGH DIVERGENCE';
    return 'TRACKING';
  };

  const isUrgent = prediction.convergenceInSeconds < 60;
  const energyPercent = Math.round(prediction.systemEnergy * 100);

  return (
    <div className={`backdrop-blur-xl border rounded-2xl p-6 shadow-2xl transition-all duration-300 ${
      isFlashing
        ? 'bg-white/20 border-cyan-400/50 shadow-cyan-500/30'
        : isUrgent
        ? 'bg-emerald-500/10 border-emerald-400/30 shadow-emerald-500/20'
        : 'bg-white/5 border-white/10'
    }`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Target className={`w-5 h-5 ${isConverging || isUrgent ? 'text-cyan-400' : 'text-white/40'}`} />
          <span className="text-white/60 text-xs uppercase tracking-wider">Orbital Prediction</span>
        </div>
        {(isFlashing || isUrgent) && (
          <div className="flex items-center gap-1 animate-pulse">
            <Zap className="w-4 h-4 text-cyan-400" />
            <span className="text-cyan-400 text-xs font-bold">
              {isFlashing ? 'SCALP' : 'IMMINENT'}
            </span>
          </div>
        )}
      </div>

      <div className="mb-4">
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r ${getStatusColor()}`}>
          <div className={`w-2 h-2 rounded-full ${isFlashing || isUrgent ? 'bg-white animate-ping' : 'bg-black/30'}`} />
          <span className="text-xs font-bold text-black tracking-wider">{getStatusText()}</span>
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="backdrop-blur-md bg-white/5 rounded-xl p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp className="w-3 h-3 text-emerald-400" />
              <span className="text-white/40 text-[10px] uppercase">Convergence</span>
            </div>
            <span className={`text-lg font-bold ${isUrgent ? 'text-emerald-400' : 'text-white'}`}>
              {formatTime(prediction.convergenceInSeconds)}
            </span>
          </div>
          <div className="backdrop-blur-md bg-white/5 rounded-xl p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Activity className="w-3 h-3 text-cyan-400" />
              <span className="text-white/40 text-[10px] uppercase">Energy</span>
            </div>
            <span className={`text-lg font-bold ${
              energyPercent > 70 ? 'text-emerald-400' : energyPercent < 30 ? 'text-rose-400' : 'text-amber-400'
            }`}>
              {energyPercent}%
            </span>
          </div>
        </div>

        {prediction.predictedConvergencePrice > 0 && (
          <div className="backdrop-blur-md bg-cyan-500/10 border border-cyan-500/20 rounded-xl p-3">
            <div className="flex justify-between items-center">
              <span className="text-cyan-300/70 text-xs uppercase">Target Price</span>
              <span className="text-cyan-400 text-base font-bold">
                {formatPrice(prediction.predictedConvergencePrice)}
              </span>
            </div>
          </div>
        )}

        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-white/40 text-xs uppercase">Equilibrium (VWAP)</span>
            <span className="text-amber-400 text-sm font-medium">{formatPrice(equilibrium)}</span>
          </div>
        </div>

        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-white/40 text-xs uppercase">Deviation</span>
            <span className={`text-sm font-medium ${
              deviationNormalized > 0.7 ? 'text-rose-400' : deviationNormalized < 0.3 ? 'text-emerald-400' : 'text-amber-400'
            }`}>
              {deviationPercent.toFixed(3)}%
            </span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 bg-gradient-to-r ${
                deviationNormalized > 0.7
                  ? 'from-rose-500 to-amber-500'
                  : deviationNormalized < 0.3
                  ? 'from-emerald-400 to-cyan-400'
                  : 'from-amber-400 to-cyan-500'
              }`}
              style={{ width: `${Math.min(deviationNormalized * 100, 100)}%` }}
            />
          </div>
        </div>

        {isConverging && (
          <div className="backdrop-blur-md bg-cyan-500/10 border border-cyan-500/30 rounded-xl p-3">
            <div className="flex justify-between items-center">
              <span className="text-cyan-300 text-xs uppercase">Signal Strength</span>
              <span className="text-cyan-400 text-lg font-bold">{(signalStrength * 100).toFixed(0)}%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
