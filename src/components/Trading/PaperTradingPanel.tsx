import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  createPaperTrade,
  closePaperTrade,
  getOpenTrades,
  getUserPaperTrades,
} from '../../lib/supabase';
import type { PaperTrade } from '../../lib/supabase';
import type { MarketState } from '../../types/market';
import {
  TrendingUp,
  TrendingDown,
  X,
  DollarSign,
  BarChart3,
  Clock,
  CheckCircle,
} from 'lucide-react';

interface PaperTradingPanelProps {
  marketState: MarketState;
  onClose: () => void;
  onLoginRequired: () => void;
}

export function PaperTradingPanel({ marketState, onClose, onLoginRequired }: PaperTradingPanelProps) {
  const { user } = useAuth();
  const [openTrades, setOpenTrades] = useState<PaperTrade[]>([]);
  const [tradeHistory, setTradeHistory] = useState<PaperTrade[]>([]);
  const [quantity, setQuantity] = useState('0.001');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'open' | 'history'>('open');

  useEffect(() => {
    if (user) {
      loadTrades();
    }
  }, [user]);

  const loadTrades = async () => {
    if (!user) return;
    const [open, history] = await Promise.all([
      getOpenTrades(user.id),
      getUserPaperTrades(user.id),
    ]);
    setOpenTrades(open);
    setTradeHistory(history.filter((t) => t.status === 'closed'));
  };

  const handleOpenTrade = async (type: 'buy' | 'sell') => {
    if (!user) {
      onLoginRequired();
      return;
    }

    setIsLoading(true);
    const trade = await createPaperTrade(
      user.id,
      type,
      marketState.livePrice,
      parseFloat(quantity),
      marketState.signalStrength
    );

    if (trade) {
      await loadTrades();
    }
    setIsLoading(false);
  };

  const handleCloseTrade = async (tradeId: string) => {
    setIsLoading(true);
    const success = await closePaperTrade(tradeId, marketState.livePrice);
    if (success) {
      await loadTrades();
    }
    setIsLoading(false);
  };

  const calculateUnrealizedPnl = (trade: PaperTrade) => {
    if (trade.trade_type === 'buy') {
      return (marketState.livePrice - trade.entry_price) * trade.quantity;
    }
    return (trade.entry_price - marketState.livePrice) * trade.quantity;
  };

  const totalUnrealizedPnl = openTrades.reduce((sum, t) => sum + calculateUnrealizedPnl(t), 0);
  const totalRealizedPnl = tradeHistory.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const winRate = tradeHistory.length > 0
    ? (tradeHistory.filter((t) => (t.pnl || 0) > 0).length / tradeHistory.length) * 100
    : 0;

  if (!user) {
    return (
      <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-medium">Paper Trading</h3>
          <button onClick={onClose} className="text-white/40 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="text-center py-8">
          <DollarSign className="w-12 h-12 text-white/20 mx-auto mb-4" />
          <p className="text-white/60 mb-4">Sign in to start paper trading</p>
          <button
            onClick={onLoginRequired}
            className="px-6 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 rounded-xl transition-colors"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-medium flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-cyan-400" />
          Paper Trading
        </h3>
        <button onClick={onClose} className="text-white/40 hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-white/5 rounded-xl p-3 text-center">
          <p className="text-white/40 text-xs mb-1">Unrealized</p>
          <p className={`font-medium ${totalUnrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${totalUnrealizedPnl.toFixed(2)}
          </p>
        </div>
        <div className="bg-white/5 rounded-xl p-3 text-center">
          <p className="text-white/40 text-xs mb-1">Realized</p>
          <p className={`font-medium ${totalRealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            ${totalRealizedPnl.toFixed(2)}
          </p>
        </div>
        <div className="bg-white/5 rounded-xl p-3 text-center">
          <p className="text-white/40 text-xs mb-1">Win Rate</p>
          <p className="font-medium text-amber-400">{winRate.toFixed(0)}%</p>
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-white/40 text-xs mb-2">Quantity (BTC)</label>
        <input
          type="number"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          min="0.0001"
          step="0.0001"
          className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm focus:outline-none focus:border-cyan-500/50"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 mb-6">
        <button
          onClick={() => handleOpenTrade('buy')}
          disabled={isLoading}
          className="flex items-center justify-center gap-2 py-3 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-400 rounded-xl transition-colors disabled:opacity-50"
        >
          <TrendingUp className="w-4 h-4" />
          Long
        </button>
        <button
          onClick={() => handleOpenTrade('sell')}
          disabled={isLoading}
          className="flex items-center justify-center gap-2 py-3 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-400 rounded-xl transition-colors disabled:opacity-50"
        >
          <TrendingDown className="w-4 h-4" />
          Short
        </button>
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab('open')}
          className={`flex-1 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'open'
              ? 'bg-white/10 text-white'
              : 'text-white/40 hover:text-white'
          }`}
        >
          Open ({openTrades.length})
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex-1 py-2 text-sm rounded-lg transition-colors ${
            activeTab === 'history'
              ? 'bg-white/10 text-white'
              : 'text-white/40 hover:text-white'
          }`}
        >
          History ({tradeHistory.length})
        </button>
      </div>

      <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-2">
        {activeTab === 'open' ? (
          openTrades.length === 0 ? (
            <p className="text-white/30 text-sm text-center py-4">No open trades</p>
          ) : (
            openTrades.map((trade) => {
              const pnl = calculateUnrealizedPnl(trade);
              return (
                <div
                  key={trade.id}
                  className="bg-white/5 rounded-lg p-3 flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      {trade.trade_type === 'buy' ? (
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-400" />
                      )}
                      <span className="text-white text-sm font-medium">
                        {trade.trade_type.toUpperCase()}
                      </span>
                      <span className="text-white/40 text-xs">
                        {trade.quantity} BTC @ ${trade.entry_price.toLocaleString()}
                      </span>
                    </div>
                    <p className={`text-sm ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleCloseTrade(trade.id)}
                    disabled={isLoading}
                    className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg transition-colors"
                  >
                    Close
                  </button>
                </div>
              );
            })
          )
        ) : tradeHistory.length === 0 ? (
          <p className="text-white/30 text-sm text-center py-4">No trade history</p>
        ) : (
          tradeHistory.slice(0, 10).map((trade) => (
            <div
              key={trade.id}
              className="bg-white/5 rounded-lg p-3 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-white/30" />
                  <span className="text-white/60 text-sm">
                    {trade.trade_type.toUpperCase()} {trade.quantity} BTC
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-white/40">
                  <Clock className="w-3 h-3" />
                  {new Date(trade.closed_at || '').toLocaleDateString()}
                </div>
              </div>
              <p className={`text-sm font-medium ${(trade.pnl || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {(trade.pnl || 0) >= 0 ? '+' : ''}${(trade.pnl || 0).toFixed(2)}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
