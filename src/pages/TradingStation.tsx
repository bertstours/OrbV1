import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Shield, Activity, Zap, TrendingUp, TrendingDown,
    ArrowLeft, Crosshair, Target, Lock, Unlock,
    ChevronUp, ChevronDown, AlertTriangle
} from 'lucide-react';
import { binanceWS } from '../services/binanceWebSocket';
import { SelfTrainEngine } from '../services/selfTrainEngine';
import { agentOrchestrator } from '../services/agentOrchestrator';
import { useAuth } from '../contexts/AuthContext';
import { OrbitalLogo } from '../components/OrbitalLogo';
import { Footer } from '../components/Footer';
import { ConnectButton, useAddress } from "@thirdweb-dev/react";
import { walletService } from '../services/walletService';

const selfTrainEngine = new SelfTrainEngine();

export const TradingStation = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const address = useAddress();
    const isAdmin = user?.email === 'babar.by@gmail.com';

    const [currentPrice, setCurrentPrice] = useState(0);
    const [priceChange, setPriceChange] = useState(0);
    const [predictions, setPredictions] = useState<any>({});
    const [isConnected, setIsConnected] = useState(false);
    const [isTrading, setIsTrading] = useState(false);
    const [lastTrade, setLastTrade] = useState<any>(null);

    useEffect(() => {
        if (!isAdmin) {
            navigate('/login');
            return;
        }

        binanceWS.connect();
        selfTrainEngine.initialize();

        const unsubscribeTrade = binanceWS.onTrade((trade) => {
            setCurrentPrice((prev) => {
                setPriceChange(trade.price - prev);
                return trade.price;
            });

            selfTrainEngine.addTick(trade.price).then(() => {
                setPredictions(selfTrainEngine.getTimeframePredictions());
            });
        });

        const unsubscribeStatus = binanceWS.onStatusChange((status) => {
            setIsConnected(status);
        });

        return () => {
            unsubscribeTrade();
            unsubscribeStatus();
        };
    }, [isAdmin, navigate]);

    const handleManualTrade = async (timeframe: string, direction: 'LONG' | 'SHORT') => {
        if (isTrading) return;
        setIsTrading(true);

        try {
            const pred = predictions[timeframe];
            if (!pred || !pred.locked) {
                alert('Prediction not locked for this timeframe yet.');
                return;
            }

            const result = await agentOrchestrator.openTrade(
                currentPrice,
                pred.price,
                direction,
                pred.historicalAccuracy,
                'BTC',
                timeframe
            );

            if (result) {
                if (address) {
                    console.log('[TradingStation] Wallet connected, preparing on-chain signal...');
                }

                setLastTrade({
                    ...result,
                    onChain: !!address,
                    wallet: address ? `${address.slice(0, 6)}...${address.slice(-4)}` : 'OFF-CHAIN'
                });
                setTimeout(() => setLastTrade(null), 8000);
            }
        } catch (e) {
            console.error('Manual trade failed:', e);
        } finally {
            setIsTrading(false);
        }
    };

    const getStatusColor = (phi: number) => {
        if (Math.abs(phi) > 0.0001) return 'text-yellow-400';
        if (Math.abs(phi) > 0.00005) return 'text-lime-400';
        return 'text-cyan-400';
    };

    return (
        <div className="min-h-screen bg-[#050505] text-white selection:bg-cyan-500/30">
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-0 center-0 w-full h-[600px] bg-gradient-to-b from-cyan-500/10 via-transparent to-transparent opacity-30" />
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-50" />
            </div>

            <div className="relative z-10 max-w-[1400px] mx-auto px-6 py-8">
                <header className="flex items-center justify-between mb-12">
                    <div className="flex items-center gap-6">
                        <button
                            onClick={() => navigate('/admin')}
                            className="p-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl transition-all group"
                        >
                            <ArrowLeft className="w-5 h-5 text-slate-400 group-hover:text-white" />
                        </button>
                        <div className="flex items-center gap-4">
                            <OrbitalLogo size={56} intensity={0.8} />
                            <div>
                                <h1 className="text-3xl font-black bg-gradient-to-r from-white via-white to-slate-500 bg-clip-text text-transparent italic tracking-tighter uppercase">
                                    Execution <span className="text-cyan-400">Station</span>
                                </h1>
                                <p className="text-[10px] font-bold text-cyan-400/60 uppercase tracking-[0.4em] ml-1">Manual Governance Layer</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className={`px-5 py-2 rounded-full border-2 transition-all flex items-center gap-3 ${isConnected ? 'border-lime-500/50 bg-lime-500/10' : 'border-red-500/50 bg-red-500/10'}`}>
                            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-lime-400 animate-pulse' : 'bg-red-500'}`} />
                            <span className={`text-xs font-black tracking-widest uppercase ${isConnected ? 'text-lime-400' : 'text-red-500'}`}>
                                {isConnected ? 'NODE_LIVE' : 'LINK_OFFLINE'}
                            </span>
                        </div>

                        <div className="flex items-center gap-4">
                            <ConnectButton
                                theme="dark"
                                btnTitle="CONNECT_AUTHORity"
                                className="!bg-white/5 !border !border-white/10 !rounded-full !px-5 !py-2 !text-[10px] !font-black !tracking-widest !uppercase !italic !text-slate-400 hover:!bg-white/10 transition-all"
                            />
                            {address && (
                                <div className="px-5 py-2 bg-lime-500/10 border border-lime-500/30 rounded-full flex items-center gap-3">
                                    <Shield className="w-4 h-4 text-lime-400" />
                                    <span className="text-[10px] font-black tracking-widest text-lime-400 uppercase italic">On-Chain Clearance Active</span>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                <section className="flex flex-col items-center justify-center mb-16 py-12 border-y border-white/5 relative overflow-hidden">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(6,182,212,0.05)_0%,_transparent_70%)]" />
                    <span className="text-xs font-black text-cyan-400/50 uppercase tracking-[0.5em] mb-4">Live Market Flux</span>
                    <motion.div
                        className="text-[120px] font-black tracking-tighter tabular-nums leading-none text-white"
                        key={currentPrice}
                        initial={{ opacity: 0.8 }}
                        animate={{ opacity: 1 }}
                    >
                        ${currentPrice > 0 ? currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '00,000.00'}
                    </motion.div>
                    <div className={`flex items-center gap-3 mt-4 px-6 py-2 rounded-full text-2xl font-black italic ${priceChange >= 0 ? 'text-lime-400 bg-lime-400/10' : 'text-pink-500 bg-pink-500/10'}`}>
                        {priceChange >= 0 ? <ChevronUp className="w-6 h-6" /> : <ChevronDown className="w-6 h-6" />}
                        {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(2)}
                    </div>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 mb-12">
                    {['1m', '5m', '10m', '30m', '1h'].map((tf) => {
                        const pred = predictions[tf];
                        const isReady = pred?.locked;
                        const phi = pred?.phi || 0;

                        return (
                            <motion.div
                                key={tf}
                                whileHover={{ y: -5 }}
                                className={`bg-black/60 backdrop-blur-2xl rounded-[2.5rem] p-8 border transition-all duration-300 flex flex-col items-center text-center relative overflow-hidden ${isReady ? 'border-white/10 hover:border-cyan-500/30' : 'border-white/5 opacity-50'}`}
                            >
                                {isReady && <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-${pred.direction === 'up' ? 'lime' : 'pink'}-500/50 to-transparent`} />}

                                <span className="text-sm font-black text-slate-500 uppercase tracking-[0.3em] mb-6 italic">{tf} Predictor</span>

                                <div className="mb-8">
                                    <div className={`text-4xl font-black tracking-tighter mb-2 ${isReady ? 'text-white' : 'text-slate-700'}`}>
                                        ${isReady ? pred.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '---'}
                                    </div>
                                    <div className="flex items-center justify-center gap-2">
                                        <span className={`text-[10px] font-black uppercase tracking-widest ${getStatusColor(phi)}`}>
                                            φ {phi.toFixed(5)}
                                        </span>
                                        <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">
                                            AC: {isReady ? pred.historicalAccuracy.toFixed(1) : 0}%
                                        </span>
                                    </div>
                                </div>

                                <div className="mt-auto w-full pt-6 border-t border-white/5 space-y-3">
                                    <button
                                        disabled={!isReady || isTrading}
                                        onClick={() => handleManualTrade(tf, pred.direction === 'up' ? 'LONG' : 'SHORT')}
                                        className={`w-full py-6 rounded-3xl font-black text-xs tracking-[0.2em] transition-all flex flex-col items-center justify-center gap-2 uppercase relative group overflow-hidden ${!isReady
                                            ? 'bg-white/5 text-slate-600 cursor-not-allowed'
                                            : pred.direction === 'up'
                                                ? 'bg-lime-500/10 border border-lime-500/20 text-lime-400 hover:bg-lime-500/20 hover:border-lime-500/40 shadow-[0_0_20px_rgba(132,204,22,0.1)] hover:shadow-[0_0_30px_rgba(132,204,22,0.2)]'
                                                : 'bg-pink-500/10 border border-pink-500/20 text-pink-400 hover:bg-pink-500/20 hover:border-pink-500/40 shadow-[0_0_20px_rgba(236,72,153,0.1)] hover:shadow-[0_0_30px_rgba(236,72,153,0.2)]'
                                            }`}
                                    >
                                        <div className="absolute inset-0 bg-white/5 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                                        <span className="relative z-10 flex items-center gap-2">
                                            <Zap className={`w-4 h-4 ${isReady ? 'animate-pulse' : ''}`} />
                                            EXECUTE {pred?.direction || 'PENDING'}
                                        </span>
                                        <span className="relative z-10 text-[9px] opacity-60 tracking-[0.1em]">Manual Override Signal</span>
                                    </button>

                                    <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest italic">
                                        {isReady ? `Auto-Validated @ ${new Date(pred.lockedAt).toLocaleTimeString()}` : 'Neural Sync in Progress...'}
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>

                <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-20">
                    <div className="bg-black/40 backdrop-blur-xl rounded-[2.5rem] p-10 border border-white/5">
                        <div className="flex items-center gap-3 mb-8">
                            <Crosshair className="w-6 h-6 text-cyan-400" />
                            <h2 className="text-xl font-black uppercase tracking-tighter italic">Authority <span className="text-cyan-400">Clearance</span></h2>
                        </div>
                        <div className="space-y-6">
                            <div className="flex items-center justify-between p-6 bg-white/[0.02] border border-white/5 rounded-3xl">
                                <div>
                                    <div className="text-xs font-black text-white uppercase tracking-widest mb-1 italic">Governance Mode</div>
                                    <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">Manual Decision Dominance</div>
                                </div>
                                <div className="px-5 py-2 bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 rounded-full text-[10px] font-black tracking-widest uppercase">
                                    ACTIVE_OVERRIDE
                                </div>
                            </div>
                            <div className="p-6 bg-amber-500/5 border border-amber-500/10 rounded-3xl flex gap-4">
                                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                <p className="text-[10px] text-amber-500/80 font-bold uppercase tracking-widest leading-relaxed italic">
                                    Attention: Manual trades bypass autonomous safety blocks but still respect the master kill switch. Ensure prediction veracity before execution.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="bg-black/40 backdrop-blur-xl rounded-[2.5rem] p-10 border border-white/5">
                        <div className="flex items-center gap-3 mb-8">
                            <Activity className="w-6 h-6 text-pink-400" />
                            <h2 className="text-xl font-black uppercase tracking-tighter italic">Execution <span className="text-pink-400">Ledger</span></h2>
                        </div>
                        <div className="space-y-4">
                            {lastTrade ? (
                                <motion.div
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="p-6 bg-lime-500/10 border border-lime-500/20 rounded-3xl flex items-center justify-between"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 bg-lime-400 rounded-2xl flex items-center justify-center">
                                            <Zap className="w-5 h-5 text-black" />
                                        </div>
                                        <div>
                                            <div className="text-xs font-black text-white uppercase tracking-widest">Trade Initiated</div>
                                            <div className="text-[10px] text-slate-400 font-bold uppercase">
                                                {lastTrade.direction} @ ${lastTrade.entry_price} | {lastTrade.wallet}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className={`text-[10px] font-black uppercase tracking-widest ${lastTrade.onChain ? 'text-cyan-400' : 'text-lime-400'}`}>
                                            {lastTrade.onChain ? 'ON_CHAIN_LINKED' : 'LOCAL_SUCCESS'}
                                        </div>
                                        <div className="text-[9px] text-slate-500 font-mono">ID: {lastTrade.id.slice(0, 8)}...</div>
                                    </div>
                                </motion.div>
                            ) : (
                                <div className="h-24 flex items-center justify-center border border-dashed border-white/10 rounded-3xl">
                                    <span className="text-[10px] text-slate-600 font-black uppercase tracking-[0.3em] italic">Waiting for Command Input...</span>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            </div>

            <Footer />
        </div>
    );
};
