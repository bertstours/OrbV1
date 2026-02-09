import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus, Lock, CheckCircle, XCircle, Clock, Activity } from 'lucide-react';
import { TimeframePrediction, TimeframeHistory } from '../services/selfTrainEngine';

interface TimeframePredictionCardProps {
  label: string;
  prediction: TimeframePrediction;
  currentPrice: number;
  color: string;
  seconds: number;
  history?: TimeframeHistory; // Keeping as optional to avoid breaking parent components, but won't use it
}

const formatTime = (totalSeconds: number): string => {
  if (totalSeconds <= 0) return '0:00';
  const minutes = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
};

const getStatusIcon = (status: TimeframePrediction['status'], hasPrediction: boolean) => {
  if (status === 'validating' && !hasPrediction) {
    return <Activity className="w-4 h-4 text-orange-400 animate-pulse" />;
  }
  switch (status) {
    case 'hit':
      return <CheckCircle className="w-4 h-4 text-lime-400" />;
    case 'miss':
      return <XCircle className="w-4 h-4 text-red-400" />;
    case 'validating':
      return <Clock className="w-4 h-4 text-yellow-400 animate-spin" />;
    case 'pending':
      return <Lock className="w-4 h-4 text-cyan-400" />;
    case 'calculating':
      return <Activity className="w-4 h-4 text-orange-400 animate-pulse" />;
    default:
      return null;
  }
};

const getStatusBorder = (status: TimeframePrediction['status'], hasPrediction: boolean) => {
  if (status === 'validating' && !hasPrediction) {
    return 'border-orange-400/50';
  }
  switch (status) {
    case 'hit': return 'border-lime-400';
    case 'miss': return 'border-red-400';
    case 'validating': return 'border-yellow-400';
    case 'pending': return 'border-cyan-400';
    case 'calculating': return 'border-orange-400/50';
    default: return 'border-gray-600';
  }
};

export const TimeframePredictionCard = ({
  label,
  prediction,
  currentPrice,
  color,
  seconds,
}: TimeframePredictionCardProps) => {

  if (!prediction) {
    return (
      <div className="bg-black/80 backdrop-blur-xl rounded-xl p-3 border-2 border-gray-800 animate-pulse">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-black uppercase" style={{ color }}>{label}</span>
            <Activity className="w-4 h-4 text-gray-600" />
          </div>
        </div>
        <div className="py-2 text-center text-gray-600 text-[13px] uppercase font-bold tracking-widest">
          NODE_SYNCING...
        </div>
      </div>
    );
  }

  const isLocked = prediction.locked;
  const status = prediction.status;
  const timeRemaining = prediction.timeRemaining;
  const metrics = prediction.metrics;
  const refWindow = metrics.referenceWindow;

  const hasPrediction = prediction.price > 0;
  const isCalculating = status === 'calculating' || status === 'none' || (status === 'validating' && !hasPrediction);
  const isHit = status === 'hit';
  const isMiss = status === 'miss';
  const isValidating = status === 'validating' && hasPrediction;

  const dataProgress = Math.min(100, (refWindow.dataPoints / metrics.requiredPoints) * 100);
  const segmentsProgress = Math.min(100, (refWindow.segmentsAnalyzed / 10) * 100);

  const priceDiff = prediction.price - currentPrice;
  const priceDiffPercent = currentPrice > 0 ? (priceDiff / currentPrice) * 100 : 0;

  const DirectionIcon = prediction.direction === 'up' ? TrendingUp :
    prediction.direction === 'down' ? TrendingDown : Minus;

  const directionColor = prediction.direction === 'up' ? 'text-lime-400' :
    prediction.direction === 'down' ? 'text-red-400' : 'text-gray-400';

  const progressPercent = isLocked && seconds > 0
    ? ((seconds - timeRemaining) / seconds) * 100
    : 0;

  return (
    <div
      className={`bg-black/80 backdrop-blur-xl rounded-xl p-3 border-2 transition-all duration-300 ${getStatusBorder(status, hasPrediction)}`}
      style={{
        boxShadow: isHit ? '0 0 20px rgba(132, 204, 22, 0.4)' :
          isMiss ? '0 0 20px rgba(239, 68, 68, 0.4)' :
            isLocked ? `0 0 15px ${color}20` : 'none'
      }}
    >
      <div
        className="mb-2 cursor-pointer group"
        onClick={() => window.location.href = `/admin/audit?tf=${label}`}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-black uppercase tracking-tighter" style={{ color }}>{label}</span>
            {getStatusIcon(status, hasPrediction)}
          </div>
          <div className="flex items-center gap-2">
            {isLocked && (status === 'pending' || status === 'validating') && (
              <span className="text-[13px] font-mono font-bold text-cyan-400">
                {formatTime(timeRemaining)}
              </span>
            )}
          </div>
        </div>
        {/* Thick clickable trigger line */}
        <div
          className="h-1.5 w-full rounded-full transition-all duration-300 group-hover:h-2 opacity-50 group-hover:opacity-100"
          style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}40` }}
        />
        <div className="text-[9px] text-slate-600 font-bold uppercase mt-1 tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">
          Click for Historical Audit
        </div>
      </div>

      {isCalculating ? (
        <div className="py-2">
          <div className="text-center mb-3">
            <div className="text-gray-400 text-[13px] font-bold uppercase mb-1">
              Building Segment Data
            </div>
            <div className="text-white text-lg font-black">
              {refWindow.segmentsAnalyzed} / 10
            </div>
            <div className="text-gray-500 text-[10px] font-bold mt-1 uppercase tracking-widest">
              segments analyzed
            </div>
          </div>

          <div className="mb-3">
            <div className="flex justify-between text-[13px] font-bold mb-1">
              <span className="text-gray-500">Historical Data</span>
              <span className="text-orange-400">{refWindow.dataPoints} ticks</span>
            </div>
            <div className="relative h-1.5 bg-black rounded-full overflow-hidden border border-gray-700">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-orange-500 to-orange-400"
                style={{ width: `${dataProgress}%` }}
                animate={{ width: `${dataProgress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>

          <div className="mb-3">
            <div className="flex justify-between text-[13px] font-bold mb-1">
              <span className="text-gray-500">Analysis Complete</span>
              <span className={segmentsProgress >= 80 ? 'text-lime-400' : 'text-cyan-400'}>
                {segmentsProgress.toFixed(0)}%
              </span>
            </div>
            <div className="relative h-1.5 bg-black rounded-full overflow-hidden border border-gray-700">
              <motion.div
                className={`absolute inset-y-0 left-0 rounded-full ${segmentsProgress >= 80 ? 'bg-gradient-to-r from-lime-500 to-lime-400' : 'bg-gradient-to-r from-cyan-500 to-cyan-400'}`}
                style={{ width: `${segmentsProgress}%` }}
                animate={{ width: `${segmentsProgress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>

          {refWindow.mean > 0 && (
            <div className="bg-black/40 rounded p-2 text-center mt-2">
              <div className="text-gray-500 text-[13px] mb-1 font-bold uppercase">Mean Price</div>
              <div className="text-cyan-400 font-mono font-bold text-sm">${refWindow.mean.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
            </div>
          )}
        </div>
      ) : hasPrediction ? (
        <>
          <div className="flex justify-between items-start mb-2">
            <div className={`text-xl font-black ${isHit ? 'text-lime-400' : isMiss ? 'text-red-400' : 'text-white'}`}>
              ${prediction.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
            {isLocked && prediction.lockedAtPrice && (
              <div className="text-right">
                <div className="text-[13px] text-slate-500 font-bold uppercase">Variance</div>
                <div className={`text-[13px] font-mono font-bold ${Math.abs(currentPrice - (prediction.lockedAtPrice + (prediction.price - prediction.lockedAtPrice) * ((seconds - timeRemaining) / seconds))) < 10 ? 'text-emerald-400' : 'text-orange-400'
                  }`}>
                  {(() => {
                    const elapsed = Math.max(0, seconds - timeRemaining);
                    const progress = seconds > 0 ? elapsed / seconds : 0;
                    const ideal = prediction.lockedAtPrice + (prediction.price - prediction.lockedAtPrice) * progress;
                    const variance = currentPrice - ideal;
                    return `${variance >= 0 ? '+' : ''}${variance.toFixed(2)}`;
                  })()}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 mb-2">
            <DirectionIcon className={`w-3.5 h-3.5 ${directionColor}`} />
            <span className={`text-[13px] font-bold ${directionColor}`}>
              {priceDiff >= 0 ? '+' : ''}{priceDiff.toLocaleString(undefined, { minimumFractionDigits: 2 })} ({priceDiffPercent >= 0 ? '+' : ''}{priceDiffPercent.toFixed(3)}%)
            </span>
          </div>

          {isLocked && status === 'pending' && (
            <div className="relative h-2 bg-black rounded-full overflow-hidden border border-gray-700 mb-3">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  background: `linear-gradient(90deg, ${color}, ${color}88)`,
                  width: `${progressPercent}%`
                }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 text-[13px] mb-2">
            <div className="bg-black/40 rounded p-2">
              <div className="text-gray-500 mb-0.5 font-bold uppercase">Mean</div>
              <div className="text-cyan-400 font-mono font-bold">${metrics.referenceMean.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
            </div>
            <div className="bg-black/40 rounded p-2">
              <div className="text-gray-500 mb-0.5 font-bold uppercase">Confidence</div>
              <div className="text-pink-400 font-mono font-bold">{prediction.confidence.toFixed(1)}%</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[13px] font-bold bg-black/40 rounded p-2">
            <span className="text-gray-500 uppercase">Success Rate</span>
            <span className={`font-bold ${prediction.historicalAccuracy >= 90 ? 'text-lime-400' : prediction.historicalAccuracy >= 70 ? 'text-yellow-400' : 'text-gray-400'}`}>
              {prediction.historicalAccuracy.toFixed(1)}%
            </span>
          </div>
        </>
      ) : (
        <div className="text-center py-4">
          <div className="text-gray-500 text-[13px] uppercase font-bold tracking-widest">Awaiting_Data...</div>
        </div>
      )}

      {(isHit || isMiss) && (
        <motion.div
          className={`mt-4 text-center py-2 rounded border-2 ${isHit ? 'bg-lime-400/10 border-lime-400/20' : 'bg-red-400/10 border-red-400/20'}`}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div className={`text-[11px] font-black uppercase mb-1 ${isHit ? 'text-lime-400' : 'text-red-400'}`}>
            {isHit ? 'PREDICTION HIT' : 'PREDICTION MISS'}
          </div>
          {prediction.lockedAtPrice && (
            <div className="text-[11px] font-mono font-bold text-white/50">
              CAPTURE: {(() => {
                const expected = prediction.price - (prediction.lockedAtPrice || 0);
                const actual = currentPrice - (prediction.lockedAtPrice || 0);
                const ratio = expected !== 0 ? (actual / expected) * 100 : 0;
                return `${ratio.toFixed(1)}%`;
              })()}
            </div>
          )}
        </motion.div>
      )}

      {isValidating && (
        <motion.div
          className="mt-4 text-center py-2 rounded bg-yellow-400/10 border-2 border-yellow-400/20"
          animate={{ opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 0.5, repeat: Infinity }}
        >
          <span className="text-[11px] font-black uppercase text-yellow-400 tracking-widest">VALIDATING...</span>
        </motion.div>
      )}

    </div>
  );
};
