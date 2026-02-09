import { History, Circle } from 'lucide-react';
import type { SignalEvent } from '../../types/market';

interface SignalHistoryProps {
  signals: SignalEvent[];
}

export function SignalHistory({ signals }: SignalHistoryProps) {
  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);
  };

  return (
    <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-4 shadow-2xl">
      <div className="flex items-center gap-2 mb-4">
        <History className="w-4 h-4 text-white/40" />
        <span className="text-white/60 text-xs uppercase tracking-wider">Signal History</span>
        <span className="ml-auto backdrop-blur-md bg-white/10 px-2 py-0.5 rounded-full text-white/60 text-xs">
          {signals.length}
        </span>
      </div>

      <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
        {signals.length === 0 ? (
          <div className="text-center py-6">
            <Circle className="w-8 h-8 text-white/20 mx-auto mb-2" />
            <p className="text-white/30 text-xs">Waiting for convergence signals...</p>
          </div>
        ) : (
          signals.map((signal, index) => (
            <div
              key={signal.timestamp}
              className={`flex items-center gap-3 p-2 rounded-lg transition-all duration-500 ${
                index === 0 ? 'bg-cyan-500/20 border border-cyan-500/30' : 'bg-white/5'
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${
                signal.strength > 0.7 ? 'bg-cyan-400' : signal.strength > 0.4 ? 'bg-amber-400' : 'bg-white/40'
              }`} />
              <div className="flex-1 min-w-0">
                <div className="text-white/80 text-xs font-medium truncate">
                  ${formatPrice(signal.price)}
                </div>
                <div className="text-white/40 text-[10px]">{formatTime(signal.timestamp)}</div>
              </div>
              <div className="text-right">
                <div className={`text-xs font-medium ${
                  signal.strength > 0.7 ? 'text-cyan-400' : signal.strength > 0.4 ? 'text-amber-400' : 'text-white/40'
                }`}>
                  {(signal.strength * 100).toFixed(0)}%
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
