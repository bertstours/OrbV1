import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { OrbitalLogo } from '../components/OrbitalLogo';
import { PortfolioDisplay } from '../components/PortfolioDisplay';
import { DeepPerformancePanel } from '../components/DeepPerformancePanel';
import { Footer } from '../components/Footer';
import { binanceWS } from '../services/binanceWebSocket';
import { SelfTrainEngine } from '../services/selfTrainEngine';
import { portfolioEngine } from '../services/portfolioEngine';
import { agentOrchestrator } from '../services/agentOrchestrator';
import { useAuth } from '../contexts/AuthContext';
import { Activity, Zap, TrendingUp, Shield } from 'lucide-react';

const ADMIN_EMAIL = 'babar.by@gmail.com';

const selfTrainEngine = new SelfTrainEngine();

export const OrbitalDashboard = () => {
  const { user } = useAuth();
  const isAdmin = user?.email === ADMIN_EMAIL;

  const [currentPrice, setCurrentPrice] = useState(0);
  const [priceChange, setPriceChange] = useState(0);
  const [priceHistory, setPriceHistory] = useState<{ price: number; timestamp: number }[]>([]);
  const [engineResult, setEngineResult] = useState({
    beta: 0.5,
    tension: 0,
  });
  const [tradeCount, setTradeCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [portfolioMetrics, setPortfolioMetrics] = useState({
    balance: 100,
    pnl: 0,
    pnlPercent: 0,
    trades: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    openPositions: 0,
    closedPositions: 0
  });

  useEffect(() => {
    let mounted = true;
    let lastPrice = 0;
    let portfolioUpdateInterval: number | null = null;

    const initPortfolio = async () => {
      await portfolioEngine.initialize();
      if (mounted) {
        const metrics = portfolioEngine.getMetrics();
        setPortfolioMetrics(metrics);
      }
    };

    initPortfolio();

    console.log('[🚀 Orbital] Initializing Binance WebSocket connection...');
    binanceWS.connect();

    const processPriceTick = async (price: number) => {
      if (!mounted) return;

      const change = price - lastPrice;
      setPriceChange(change);
      setCurrentPrice(price);
      setTradeCount(prev => prev + 1);
      lastPrice = price;

      setPriceHistory(prev => {
        const newHistory = [...prev, { price, timestamp: Date.now() }];
        return newHistory.slice(-100);
      });

      const result = await selfTrainEngine.addTick(price);
      setEngineResult(result);

      agentOrchestrator.updateHurst(price);
      agentOrchestrator.updateSyncPercent(result.beta * 100);

      if (connectionError) {
        setConnectionError(null);
      }
    };

    const unsubscribeTrade = binanceWS.onTrade((trade) => {
      processPriceTick(trade.price);
    });

    const unsubscribeStatus = binanceWS.onStatusChange((connected) => {
      console.log(`[${connected ? '✅' : '❌'} Orbital] Connection status:`, connected);
      setIsConnected(connected);

      if (!connected && mounted) {
        setConnectionError('Binance WebSocket disconnected. Attempting to reconnect...');
      }
    });

    const unsubscribeError = binanceWS.onError((error) => {
      console.error('[❌ Orbital] WebSocket error:', error);
      setConnectionError('Failed to connect to Binance. Check console for details.');
    });

    portfolioUpdateInterval = window.setInterval(() => {
      if (mounted) {
        const metrics = portfolioEngine.getMetrics();
        setPortfolioMetrics(metrics);
      }
    }, 2000);

    return () => {
      mounted = false;
      unsubscribeTrade();
      unsubscribeStatus();
      unsubscribeError();
      binanceWS.disconnect();
      if (portfolioUpdateInterval) clearInterval(portfolioUpdateInterval);
    };
  }, [connectionError]);

  const safeBeta = isNaN(engineResult.beta) || engineResult.beta === null ? 0.5 : engineResult.beta;
  const safeTension = isNaN(engineResult.tension) || engineResult.tension === null ? 0 : engineResult.tension;
  const isGoldBloom = safeBeta > 0.85;
  const statusColor = isGoldBloom ? 'text-yellow-400' : safeBeta > 0.6 ? 'text-lime-400' : 'text-cyan-400';

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-black to-gray-900 text-white overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-cyan-900/20 via-transparent to-pink-900/20" />

      <div className="relative z-10 container mx-auto px-6 py-8">
        <header className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-6">
              <OrbitalLogo size={64} />
              <div>
                <h1 className="text-5xl font-black bg-gradient-to-r from-cyan-400 via-pink-500 to-lime-400 bg-clip-text text-transparent">
                  ORBITAL AI
                </h1>
                <p className="text-lg text-gray-400 mt-1 font-medium">Live Market Intelligence</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {isAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500/20 to-orange-500/20
                             border border-amber-500/30 rounded-full text-amber-400 text-sm font-bold
                             hover:from-amber-500/30 hover:to-orange-500/30 transition-all duration-200"
                >
                  <Shield className="w-4 h-4" />
                  Admin Panel
                </Link>
              )}
              <motion.div
                className={`flex items-center gap-3 px-6 py-3 rounded-full border-2 ${isConnected ? 'border-lime-400 bg-lime-400/10' : 'border-red-500 bg-red-500/10'
                  }`}
                animate={isConnected ? { scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Activity className={`w-5 h-5 ${isConnected ? 'text-lime-400' : 'text-red-500'}`} />
                <span className="text-lg font-bold uppercase tracking-wider">
                  {isConnected ? 'LIVE' : 'CONNECTING'}
                </span>
              </motion.div>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <PortfolioDisplay metrics={portfolioMetrics} isLoading={!isConnected} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-4"
          >
            <DeepPerformancePanel />
          </motion.div>
        </header>

        {connectionError && (
          <motion.div
            className="mb-8 bg-red-500/20 border-2 border-red-500 rounded-2xl p-6"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-start gap-4">
              <Activity className="w-6 h-6 text-red-500 flex-shrink-0 mt-1" />
              <div>
                <h3 className="text-xl font-bold text-red-400 mb-2">Connection Issue</h3>
                <p className="text-gray-300 mb-3">{connectionError}</p>
                <p className="text-sm text-gray-400">
                  Open browser console (F12) for detailed diagnostics. This may be due to network firewall, corporate proxy, or browser security settings blocking WebSocket connections to Binance.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
          <motion.div
            className="lg:col-span-2 bg-gradient-to-br from-gray-800/50 to-gray-900/50 backdrop-blur-xl rounded-3xl p-8 border border-cyan-500/20"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-400 mb-2">BTC/USDT</h2>
                <motion.div
                  className={`text-7xl font-black ${priceChange > 0 ? 'text-lime-400' : priceChange < 0 ? 'text-pink-500' : 'text-cyan-400'
                    }`}
                  key={currentPrice}
                  animate={{ scale: [1.05, 1] }}
                  transition={{ duration: 0.3 }}
                >
                  ${currentPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </motion.div>
                <div className="flex items-center gap-4 mt-3">
                  <span
                    className={`text-2xl font-bold ${priceChange > 0 ? 'text-lime-400' : priceChange < 0 ? 'text-pink-500' : 'text-gray-500'
                      }`}
                  >
                    {priceChange > 0 ? '+' : ''}
                    {priceChange.toFixed(2)}
                  </span>
                  {priceChange !== 0 && (
                    <TrendingUp
                      className={`w-6 h-6 ${priceChange > 0 ? 'text-lime-400' : 'text-pink-500 rotate-180'
                        }`}
                    />
                  )}
                </div>
              </div>

              <div className="text-right">
                <div className="text-lg text-gray-400 font-medium mb-2">TRADES</div>
                <div className="text-5xl font-black text-cyan-400">{tradeCount.toLocaleString()}</div>
              </div>
            </div>

            {/* Serpent Removed by User Request */}
            <div className="h-[500px] flex items-center justify-center bg-black/40 rounded-2xl border border-cyan-500/10 relative group">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(6,182,212,0.05)_0%,_transparent_70%)]" />
              <div className="text-center z-10">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full border border-cyan-500/20 flex items-center justify-center bg-cyan-500/5">
                  <Activity className="w-8 h-8 text-cyan-400/50" />
                </div>
                <h3 className="text-cyan-400 font-black tracking-widest uppercase text-sm mb-2">Market Neural Stream</h3>
                <p className="text-gray-500 text-[10px] font-bold uppercase tracking-[0.3em]">Visualizer Synchronized</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="space-y-6"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div className="bg-gradient-to-br from-cyan-500/20 to-cyan-600/10 backdrop-blur-xl rounded-3xl p-6 border border-cyan-400/30">
              <div className="flex items-center gap-3 mb-4">
                <Zap className="w-6 h-6 text-cyan-400" />
                <h3 className="text-xl font-bold text-cyan-400 uppercase tracking-wider">AI STATUS</h3>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-sm text-gray-400 uppercase tracking-wider mb-2">Beta Level</div>
                  <div className="flex items-center gap-3">
                    <div className={`text-5xl font-black ${statusColor}`}>
                      {(safeBeta * 100).toFixed(0)}%
                    </div>
                    {isGoldBloom && (
                      <motion.div
                        className="text-2xl"
                        animate={{ rotate: [0, 360] }}
                        transition={{ duration: 2, repeat: Infinity }}
                      >
                      </motion.div>
                    )}
                  </div>
                  <div className="mt-3 h-3 bg-gray-800 rounded-full overflow-hidden">
                    <motion.div
                      className={`h-full ${isGoldBloom
                        ? 'bg-gradient-to-r from-yellow-400 to-orange-500'
                        : 'bg-gradient-to-r from-cyan-400 to-lime-400'
                        }`}
                      initial={{ width: 0 }}
                      animate={{ width: `${safeBeta * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-400 uppercase tracking-wider mb-2">Market State</div>
                  <div className="text-3xl font-black text-white">
                    {isGoldBloom
                      ? 'HARDENING'
                      : safeBeta > 0.6
                        ? 'STABLE'
                        : 'VOLATILE'}
                  </div>
                </div>

                <div>
                  <div className="text-sm text-gray-400 uppercase tracking-wider mb-2">Tension</div>
                  <div className="text-4xl font-black text-pink-400">
                    {(safeTension * 100).toFixed(0)}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-pink-500/20 to-pink-600/10 backdrop-blur-xl rounded-3xl p-6 border border-pink-400/30">
              <div className="flex items-center gap-3 mb-4">
                <Activity className="w-6 h-6 text-pink-400" />
                <h3 className="text-xl font-bold text-pink-400 uppercase tracking-wider">SIGNALS</h3>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between py-3 px-4 bg-black/30 rounded-xl">
                  <span className="text-lg font-medium text-gray-300">Connection</span>
                  <span className={`text-xl font-black ${isConnected ? 'text-lime-400' : 'text-red-400'}`}>
                    {isConnected ? 'BINANCE LIVE' : 'DISCONNECTED'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 px-4 bg-black/30 rounded-xl">
                  <span className="text-lg font-medium text-gray-300">Data Points</span>
                  <span className="text-xl font-black text-cyan-400">{priceHistory.length}</span>
                </div>
                <div className="flex items-center justify-between py-3 px-4 bg-black/30 rounded-xl">
                  <span className="text-lg font-medium text-gray-300">Particles</span>
                  <span className="text-xl font-black text-lime-400">3000</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.6 }}
          className="mt-8 mb-16 bg-gradient-to-br from-gray-900/90 to-black/90 backdrop-blur-xl rounded-3xl p-6 border border-gray-700/50"
        >
          <div className="mb-4">
            <h3 className="text-lg font-bold text-gray-300 uppercase tracking-wider">Terminology</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div>
              <span className="font-semibold text-cyan-400">Mean:</span>
              <span className="text-gray-400 ml-2">Average price over the lookback window</span>
            </div>
            <div>
              <span className="font-semibold text-pink-400">Stretch:</span>
              <span className="text-gray-400 ml-2">Distance of current price from mean</span>
            </div>
            <div>
              <span className="font-semibold text-lime-400">Phi:</span>
              <span className="text-gray-400 ml-2">Prediction confidence score (0-1)</span>
            </div>
            <div>
              <span className="font-semibold text-yellow-400">Data Points:</span>
              <span className="text-gray-400 ml-2">Number of price ticks analyzed</span>
            </div>
            <div>
              <span className="font-semibold text-cyan-400">NANO:</span>
              <span className="text-gray-400 ml-2">1-min executor agent for trades</span>
            </div>
            <div>
              <span className="font-semibold text-amber-400">MIDI:</span>
              <span className="text-gray-400 ml-2">5-min veto agent using Hurst exponent</span>
            </div>
            <div>
              <span className="font-semibold text-green-400">DEEP:</span>
              <span className="text-gray-400 ml-2">10-min auditor that auto-tunes parameters</span>
            </div>
            <div>
              <span className="font-semibold text-rose-400">Hurst (H):</span>
              <span className="text-gray-400 ml-2">Market regime indicator (0.5 = random)</span>
            </div>
            <div>
              <span className="font-semibold text-teal-400">Veracity:</span>
              <span className="text-gray-400 ml-2">Actual vs predicted delta accuracy</span>
            </div>
          </div>
        </motion.div>
      </div>

      <Footer />
    </div>
  );
};
