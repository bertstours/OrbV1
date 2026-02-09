import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface PortfolioMetrics {
  balance: number;
  pnl: number;
  pnlPercent: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  openPositions: number;
  closedPositions: number;
}

interface PortfolioDisplayProps {
  metrics: PortfolioMetrics;
  isLoading?: boolean;
}

export const PortfolioDisplay = ({ metrics, isLoading = false }: PortfolioDisplayProps) => {
  const [prevBalance, setPrevBalance] = useState(metrics.balance);
  const [balanceChanged, setBalanceChanged] = useState(false);

  useEffect(() => {
    if (metrics.balance !== prevBalance) {
      setBalanceChanged(true);
      setPrevBalance(metrics.balance);
      const timer = setTimeout(() => setBalanceChanged(false), 500);
      return () => clearTimeout(timer);
    }
  }, [metrics.balance, prevBalance]);

  const isProfit = metrics.pnl >= 0;
  const balanceColor = isProfit ? 'text-emerald-400' : 'text-red-400';
  const trendsColor = isProfit ? 'text-emerald-500' : 'text-red-500';
  const bgColor = isProfit ? 'bg-emerald-500/10' : 'bg-red-500/10';

  return (
    <div className="bg-gradient-to-r from-slate-900/40 to-slate-800/40 backdrop-blur border border-slate-700/50 rounded-lg p-4">
      <div className="flex items-center justify-between gap-8">
        <div className="flex items-center gap-4 flex-1">
          <motion.div
            animate={balanceChanged ? { scale: 1.05 } : { scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 10 }}
            className="flex flex-col"
          >
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Portfolio</span>
            <span className={`text-2xl font-bold ${balanceColor}`}>
              ${metrics.balance.toFixed(2)}
            </span>
          </motion.div>

          <div className={`${bgColor} border border-slate-700/50 rounded-md px-3 py-2`}>
            <div className="flex items-center gap-2">
              {isProfit ? (
                <TrendingUp className={`w-4 h-4 ${trendsColor}`} />
              ) : (
                <TrendingDown className={`w-4 h-4 ${trendsColor}`} />
              )}
              <div className="flex flex-col">
                <span className={`text-sm font-bold ${trendsColor}`}>
                  {isProfit ? '+' : ''}{metrics.pnl.toFixed(2)}
                </span>
                <span className="text-xs text-slate-400">
                  {metrics.pnlPercent.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 text-sm">
          <div className="text-right">
            <div className="text-xs text-slate-500 uppercase tracking-wide">Trades</div>
            <div className="text-lg font-bold text-slate-100">
              {metrics.trades}
              <span className="text-xs text-slate-500 ml-2">
                W:{metrics.wins} L:{metrics.losses}
              </span>
            </div>
          </div>

          {metrics.trades > 0 && (
            <div className="text-right">
              <div className="text-xs text-slate-500 uppercase tracking-wide">Win Rate</div>
              <motion.div
                className="text-lg font-bold text-slate-100"
                animate={{ opacity: isLoading ? 0.5 : 1 }}
              >
                {metrics.winRate.toFixed(1)}%
              </motion.div>
            </div>
          )}

          {metrics.openPositions > 0 && (
            <div className="flex items-center gap-1 bg-blue-500/10 border border-blue-500/30 px-2 py-1 rounded">
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
              <span className="text-xs font-semibold text-blue-300">
                {metrics.openPositions} Open
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
