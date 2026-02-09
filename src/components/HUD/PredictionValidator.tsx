import { CheckCircle, XCircle, Clock, BarChart2 } from 'lucide-react';
import type { PredictionRecord } from '../../services/orbitalPredictor';

interface PredictionValidatorProps {
  predictions: PredictionRecord[];
  accuracyStats: {
    total: number;
    accurate: number;
    pending: number;
    accuracy: number;
  };
}

export function PredictionValidator({ predictions, accuracyStats }: PredictionValidatorProps) {
  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  const formatPrice = (price: number) => {
    return `$${price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  };

  const getStatusIcon = (record: PredictionRecord) => {
    if (record.wasAccurate === null) {
      return <Clock className="w-3.5 h-3.5 text-amber-400" />;
    }
    return record.wasAccurate ? (
      <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
    ) : (
      <XCircle className="w-3.5 h-3.5 text-rose-400" />
    );
  };

  const getStatusText = (record: PredictionRecord) => {
    if (record.wasAccurate === null) {
      const remaining = Math.max(0, record.targetTime - Date.now());
      if (remaining > 0) {
        const secs = Math.round(remaining / 1000);
        return `${secs}s`;
      }
      return 'Validating...';
    }
    return record.wasAccurate ? 'HIT' : 'MISS';
  };

  const displayPredictions = predictions.slice(0, 8);

  return (
    <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-4 shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-cyan-400" />
          <span className="text-white/60 text-xs uppercase tracking-wider">Prediction Log</span>
        </div>
        {accuracyStats.total > 0 && (
          <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            accuracyStats.accuracy >= 60 ? 'bg-emerald-500/20 text-emerald-400' :
            accuracyStats.accuracy >= 40 ? 'bg-amber-500/20 text-amber-400' :
            'bg-rose-500/20 text-rose-400'
          }`}>
            {accuracyStats.accuracy.toFixed(0)}% ACC
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-white/5 rounded-lg p-2 text-center">
          <div className="text-emerald-400 text-lg font-bold">{accuracyStats.accurate}</div>
          <div className="text-white/40 text-[9px] uppercase">Hits</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2 text-center">
          <div className="text-rose-400 text-lg font-bold">{accuracyStats.total - accuracyStats.accurate}</div>
          <div className="text-white/40 text-[9px] uppercase">Misses</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2 text-center">
          <div className="text-amber-400 text-lg font-bold">{accuracyStats.pending}</div>
          <div className="text-white/40 text-[9px] uppercase">Pending</div>
        </div>
      </div>

      <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
        {displayPredictions.length === 0 ? (
          <div className="text-center py-4 text-white/30 text-xs">
            Collecting predictions...
          </div>
        ) : (
          displayPredictions.map((record) => (
            <div
              key={record.id}
              className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-colors ${
                record.wasAccurate === true
                  ? 'bg-emerald-500/10'
                  : record.wasAccurate === false
                  ? 'bg-rose-500/10'
                  : 'bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2">
                {getStatusIcon(record)}
                <div className="flex flex-col">
                  <span className="text-white/70 text-[10px]">
                    {formatTime(record.predictedAt)}
                  </span>
                  <span className="text-white/40 text-[9px]">
                    {Math.round(record.predictedConvergenceTime)}s pred
                  </span>
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-cyan-400 text-[10px] font-medium">
                  {formatPrice(record.predictedConvergencePrice)}
                </span>
                <span className={`text-[9px] font-bold ${
                  record.wasAccurate === true
                    ? 'text-emerald-400'
                    : record.wasAccurate === false
                    ? 'text-rose-400'
                    : 'text-amber-400'
                }`}>
                  {getStatusText(record)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {predictions.length > 8 && (
        <div className="mt-2 text-center text-white/30 text-[10px]">
          +{predictions.length - 8} more predictions
        </div>
      )}
    </div>
  );
}
