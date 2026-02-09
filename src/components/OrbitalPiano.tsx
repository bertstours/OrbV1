import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, Play, Zap, Activity, ShieldCheck, Lock, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { selfTrainEngine } from '../services/selfTrainEngine';
import { agentOrchestrator, type OrbitalTrade } from '../services/agentOrchestrator';
import { useOrbitalEngine } from '../hooks/useOrbitalEngine';

interface PianoKeyProps {
    timeframe: string;
    phi: number;
    accuracy: number;
    prediction: any;
    currentPrice: number;
    activeTrade?: OrbitalTrade;
    onExecute: (tf: string) => void;
}

const PianoKey = ({ timeframe, phi, accuracy, prediction, activeTrade, onExecute }: PianoKeyProps) => {
    const navigate = useNavigate();
    const intensity = Math.min(Math.abs(phi) * 1000, 1);
    const isLocked = prediction?.locked;

    return (
        <motion.div
            className={`relative h-20 mb-2 rounded-xl overflow-hidden border transition-all duration-500 ${activeTrade
                ? 'bg-cyan-500/20 border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.2)]'
                : 'bg-black/40 border-white/5 hover:border-white/10'
                }`}
            whileHover={{ scale: 1.01 }}
        >
            {/* Visual Frequency Waveform (CSS animation) */}
            <div className="absolute inset-0 opacity-10 pointer-events-none">
                <div className={`absolute inset-0 bg-gradient-to-r from-transparent ${phi > 0 ? 'via-pink-500' : 'via-cyan-500'} to-transparent`}
                    style={{
                        width: '200%',
                        left: '-50%',
                        animation: `moveWave ${2 / (intensity || 0.1)}s infinite linear`
                    }}
                />
            </div>

            <div className="relative z-10 flex items-center px-6 h-full">
                <div className="w-16">
                    <div className="text-[10px] text-slate-500 font-black uppercase">{timeframe}</div>
                    <div className={`text-xl font-black ${activeTrade ? 'text-cyan-400' : 'text-white'}`}>
                        {timeframe === '1m' ? 'HI-HAT' : timeframe === '5m' ? 'SNARE' : timeframe === '15m' ? 'CHORD' : 'BASS'}
                    </div>
                </div>

                <div className="flex-1 px-8 grid grid-cols-3 gap-6">
                    <div>
                        <div className="text-[10px] text-slate-500 uppercase font-black mb-1">Tension (Note Bias)</div>
                        <div className={`text-lg font-mono font-black ${phi > 0 ? 'text-pink-400' : 'text-cyan-400'}`}>
                            {phi.toFixed(5)}
                        </div>
                    </div>
                    <div>
                        <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Veracity Fidelity</div>
                        <div className="text-lg font-mono font-bold text-amber-400">
                            {accuracy.toFixed(1)}%
                        </div>
                    </div>
                    <div>
                        <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Target Interval</div>
                        <div className="text-lg font-mono font-bold text-white">
                            ${prediction?.price?.toLocaleString() || '---'}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <AnimatePresence>
                        {activeTrade && (
                            <motion.div
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                className="flex items-center"
                            >
                                <button
                                    onClick={() => navigate('/admin/synth')}
                                    className="py-3 px-4 bg-gradient-to-r from-cyan-600 to-pink-600 text-white rounded-full font-black text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(236,72,153,0.3)] transition-all"
                                >
                                    Ignite Audio Feed
                                    <ExternalLink className="w-3 h-3" />
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <button
                        onClick={() => onExecute(timeframe)}
                        disabled={!isLocked || !!activeTrade}
                        className={`flex items-center gap-2 px-8 py-3 rounded-full font-black text-[10px] tracking-widest transition-all ${!isLocked
                            ? 'bg-white/5 text-slate-600 cursor-not-allowed border border-white/5'
                            : activeTrade
                                ? 'bg-cyan-500 text-black shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                                : 'bg-gradient-to-r from-cyan-600/20 to-cyan-400/20 text-cyan-400 hover:bg-cyan-500/30 border border-cyan-500/30'
                            }`}
                    >
                        {isLocked ? (activeTrade ? <ShieldCheck className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />) : <Lock className="w-4 h-4" />}
                        {activeTrade ? 'ECHOING' : isLocked ? 'PLAY_NOTE' : 'WAITING'}
                    </button>
                </div>
            </div>

            {/* Tension Progress Bar */}
            <div className="absolute bottom-0 left-0 w-full h-[2px] bg-white/5">
                <motion.div
                    className={`h-full ${phi > 0 ? 'bg-pink-500' : 'bg-cyan-500'}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(Math.abs(phi) * 5000, 100)}%` }}
                />
            </div>
        </motion.div>
    );
};

export const OrbitalPiano = () => {
    const { timeframePredictions, price } = useOrbitalEngine();
    const [openTrades, setOpenTrades] = useState<OrbitalTrade[]>([]);
    const [harmony, setHarmony] = useState({ score: 0, chord: 'C Major', details: {} });

    useEffect(() => {
        const fetchTrades = async () => {
            const trades = await agentOrchestrator.getOpenTrades();
            setOpenTrades(trades);
            setHarmony(selfTrainEngine.getMarketHarmony());
        };
        const interval = setInterval(fetchTrades, 2000);
        return () => clearInterval(interval);
    }, []);

    const handleExecute = async (tf: string) => {
        const pred = timeframePredictions[tf];
        if (!pred) return;

        const direction = pred.phi > 0 ? 'SHORT' : 'LONG';
        await agentOrchestrator.openTrade(price, pred.price, direction, pred.historicalAccuracy, 'BTC');

        // Play sound analogy (visual feedback for now)
        console.log(`[Piano] Playing Note ${tf} -> Resolving to ${pred.price}`);
    };

    return (
        <div className="p-1">
            <div className="flex items-center justify-between mb-8 bg-black/40 border border-white/5 p-6 rounded-2xl">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-cyan-500/20 rounded-full flex items-center justify-center p-3 border border-cyan-500/30">
                        <Music className="w-full h-full text-cyan-400" />
                    </div>
                    <div>
                        <h2 className="text-xl font-black uppercase tracking-tight text-white">The Orbital Piano</h2>
                        <p className="text-xs text-slate-500 uppercase font-black tracking-widest">Multi-Timeframe Market Confluence Layer</p>
                    </div>
                </div>

                <div className="text-right">
                    <div className="text-[10px] text-slate-500 uppercase font-black mb-1">Current Market Chord</div>
                    <div className={`text-2xl font-black italic tracking-tighter ${harmony.score > 50 ? 'text-lime-400' : 'text-cyan-400'}`}>
                        {harmony.chord}
                    </div>
                    <div className="text-[10px] text-slate-500 font-bold uppercase mt-1">
                        Harmony Alignment: {harmony.score.toFixed(1)}%
                    </div>
                </div>
            </div>

            <div className="space-y-3">
                {Object.entries(timeframePredictions).map(([tf, pred]) => (
                    <PianoKey
                        key={tf}
                        timeframe={tf}
                        phi={pred.phi}
                        accuracy={pred.historicalAccuracy}
                        prediction={pred}
                        currentPrice={price}
                        activeTrade={openTrades.find(t => t.details?.timeframe === tf)}
                        onExecute={handleExecute}
                    />
                ))}
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4">
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                        <Zap className="w-4 h-4 text-amber-400" />
                        <span className="text-[10px] font-black text-white uppercase">Sustain Mode</span>
                    </div>
                    <p className="text-[10px] text-slate-500 uppercase leading-relaxed font-bold">
                        The sustain pedal is engaged on 100 portfolio trades to prevent premature exit during harmonic resonance.
                    </p>
                </div>
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl text-center">
                    <Activity className="w-6 h-6 text-purple-400 mx-auto mb-2" />
                    <div className="text-[10px] font-black text-white uppercase mb-1">Syncopation Analysis</div>
                    <div className="text-lg font-black text-purple-400">0.82 Hz</div>
                </div>
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span className="text-[10px] font-black text-white uppercase">Governance Maestro</span>
                    </div>
                    <p className="text-[10px] text-slate-500 uppercase leading-relaxed font-bold">
                        Gemini Deep Agent is conducting the orchestration, ensuring no dissonant trades are executed.
                    </p>
                </div>
            </div>

            <style>{`
        @keyframes moveWave {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
        </div>
    );
};
