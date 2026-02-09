import { useEffect, useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Waves, Zap, Wind, ChevronLeft, Mic2, VolumeX, Sliders,
    Activity, TrendingUp, Radio, LayoutPanelLeft, ListMusic, Sparkles
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useOrbitalEngine } from '../hooks/useOrbitalEngine';
import { selfTrainEngine } from '../services/selfTrainEngine';
import { OrbitalLogo } from '../components/OrbitalLogo';
import { MarketRhythmStream } from '../components/MarketRhythmStream';

const FREQUENCIES = [
    65.41, 73.42, 77.78, 87.31, 98.00, 110.00, // Oct 2
    130.81, 146.83, 155.56, 174.61, 196.00, 220.00, // Oct 3
    261.63, 293.66, 311.13, 349.23, 392.00, 440.00, // Oct 4
    523.25, 587.33, 622.25, 698.46, 783.99, 880.00  // Oct 5
];

export const PriceSynthesizer = () => {
    const navigate = useNavigate();
    const { price, phi, accuracy, tickCount, status, timeframePredictions } = useOrbitalEngine();
    const [isPlaying, setIsPlaying] = useState(false);
    const [volume, setVolume] = useState(0.5);
    const [transcription, setTranscription] = useState({ scoreSheet: '', interpretation: '' });
    const [isHarmony, setIsHarmony] = useState(false);
    const [narrativeFeed, setNarrativeFeed] = useState<string[]>(["SYSTEM_INITIALIZED :: STANDBY"]);
    const [systemConclusion, setSystemConclusion] = useState<string>("ASSESSING_MACRO_COHERENCE :: FETCHING_NEURAL_ARTIFACTS...");

    const audioCtx = useRef<AudioContext | null>(null);
    const masterBus = useRef<GainNode | null>(null);
    const lastTickRef = useRef(tickCount);
    const lastPriceRef = useRef(price);

    const isCritical = status === 'CRITICAL_SNAP_ZONE';

    const sentiment = useMemo(() => {
        if (isCritical) return { label: 'CRITICAL_SNAP', color: 'text-yellow-400', border: 'border-yellow-400/30', glow: 'shadow-yellow-400/20' };
        if (phi > 0.0005) return { label: 'UPWARD_TENSION', color: 'text-emerald-400', border: 'border-emerald-400/30', glow: 'shadow-emerald-400/20' };
        if (phi < -0.0005) return { label: 'DOWNWARD_TENSION', color: 'text-rose-400', border: 'border-rose-400/30', glow: 'shadow-rose-400/20' };
        return { label: 'STABLE_ORBIT', color: 'text-cyan-400', border: 'border-cyan-400/30', glow: 'shadow-cyan-400/20' };
    }, [isCritical, phi]);

    useEffect(() => {
        const update = () => {
            setTranscription(selfTrainEngine.getHarmonicTranscription());
        };
        const fetchConclusion = async () => {
            const { data } = await selfTrainEngine.getLatestSystemConclusion();
            if (data?.reasoning_path?.macro_conclusion) {
                setSystemConclusion(data.reasoning_path.macro_conclusion);
            }
        };
        const interval = setInterval(update, 2000);
        const conclusionInterval = setInterval(fetchConclusion, 15000);
        update();
        fetchConclusion();
        return () => { clearInterval(interval); clearInterval(conclusionInterval); };
    }, []);

    const initAudio = () => {
        if (!audioCtx.current) {
            audioCtx.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            masterBus.current = audioCtx.current.createGain();
            masterBus.current.gain.setValueAtTime(volume, audioCtx.current.currentTime);
            masterBus.current.connect(audioCtx.current.destination);
        }
        audioCtx.current.resume();
        setIsPlaying(true);
    };

    const stopAudio = () => {
        if (audioCtx.current) audioCtx.current.suspend();
        setIsPlaying(false);
    };

    const getFrequency = (p: number, multiplier: number) => {
        const priceRange = 800;
        const basePrice = Math.floor(p / priceRange) * priceRange;
        const normalized = (p - basePrice) / priceRange;
        const noteIndex = Math.floor(normalized * FREQUENCIES.length);
        return FREQUENCIES[Math.max(0, Math.min(FREQUENCIES.length - 1, noteIndex))] * multiplier;
    };

    const triggerStrings = (p: number, v: number) => {
        if (!audioCtx.current || !masterBus.current) return;
        const now = audioCtx.current.currentTime;
        const freq = getFrequency(p, 0.5);
        const str1 = audioCtx.current.createOscillator();
        str1.type = 'sawtooth';
        str1.frequency.setValueAtTime(freq / 2, now);
        const strGain = audioCtx.current.createGain();
        strGain.gain.setValueAtTime(0, now);
        strGain.gain.linearRampToValueAtTime(0.1 * v, now + 0.5);
        strGain.gain.exponentialRampToValueAtTime(0.0001, now + 3);
        str1.connect(strGain);
        strGain.connect(masterBus.current);
        str1.start(now); str1.stop(now + 3.1);
    };

    const triggerBrass = (p: number, v: number) => {
        if (!audioCtx.current || !masterBus.current) return;
        const now = audioCtx.current.currentTime;
        const freq = getFrequency(p, 1.5);
        const osc = audioCtx.current.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now);
        const gain = audioCtx.current.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12 * v, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
        osc.connect(gain);
        gain.connect(masterBus.current);
        osc.start(now); osc.stop(now + 0.51);
    };

    const triggerWoodwinds = (p: number, v: number) => {
        if (!audioCtx.current || !masterBus.current) return;
        const now = audioCtx.current.currentTime;
        const freq = getFrequency(p, 1.0);
        const osc = audioCtx.current.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        const gain = audioCtx.current.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.15 * v, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1);
        osc.connect(gain);
        gain.connect(masterBus.current);
        osc.start(now); osc.stop(now + 1.1);
    };

    const triggerPercussion = (v: number) => {
        if (!audioCtx.current || !masterBus.current) return;
        const now = audioCtx.current.currentTime;
        const perc = audioCtx.current.createBufferSource();
        const buffer = audioCtx.current.createBuffer(1, audioCtx.current.sampleRate * 0.05, audioCtx.current.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        perc.buffer = buffer;
        const pGain = audioCtx.current.createGain();
        pGain.gain.setValueAtTime(0.2 * v, now);
        pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        perc.connect(pGain);
        pGain.connect(masterBus.current);
        perc.start(now);
    };

    useEffect(() => {
        if (!isPlaying || tickCount === lastTickRef.current) return;
        const priceDiff = Math.abs(price - lastPriceRef.current);
        const velocity = Math.min(0.2 + (priceDiff / 10), 1.0);

        const newNarrative: string[] = [];

        if (priceDiff > 5) {
            triggerPercussion(velocity);
            newNarrative.push(`PULSE_DETECTED :: ${priceDiff.toFixed(2)} delta triggers Percussion`);
        }

        if (timeframePredictions['1m']?.phi > 0.0006) {
            triggerBrass(price, velocity);
            newNarrative.push(`BRASS_LOGIC :: 1m Phi ${timeframePredictions['1m'].phi.toFixed(6)} triggers high tension`);
        }

        if (timeframePredictions['5m']?.locked) {
            triggerWoodwinds(price, velocity);
            newNarrative.push(`FIDELITY_SYNC :: 5m Prediction Locked triggers Woodwinds`);
        }

        if (timeframePredictions['30m']?.locked || timeframePredictions['1h']?.locked) {
            triggerStrings(price, velocity * 0.5);
            newNarrative.push(`MACRO_LAYER :: Foundation resonance detected on higher timeframes`);
        }

        const m1 = timeframePredictions['1m'] as any;
        const m5 = timeframePredictions['5m'] as any;
        if (m1?.locked && m5?.locked && m1.direction === m5.direction) {
            const priceDirection = price > lastPriceRef.current ? 'up' : 'down';
            if (m1.direction === priceDirection) {
                setIsHarmony(true);
                newNarrative.push(`HARMONY_ACHIEVED :: Directional convergence with real-time veracity`);
                setTimeout(() => setIsHarmony(false), 2000);
            }
        }

        if (newNarrative.length > 0) {
            setNarrativeFeed(prev => [...newNarrative, ...prev].slice(0, 8));
        }

        lastTickRef.current = tickCount;
        lastPriceRef.current = price;
    }, [tickCount, isPlaying, timeframePredictions, price]);

    useEffect(() => {
        if (masterBus.current && audioCtx.current) {
            masterBus.current.gain.setTargetAtTime(volume, audioCtx.current.currentTime, 0.1);
        }
    }, [volume]);

    return (
        <div className="min-h-screen bg-[#050505] text-white p-4 selection:bg-cyan-900 overflow-hidden flex flex-col font-sans">
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-cyan-500/10 blur-[120px] rounded-full" />
                <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-pink-500/10 blur-[120px] rounded-full" />
            </div>

            <header className="flex items-center justify-between gap-4 mb-4 relative z-10 bg-white/[0.02] border border-white/5 p-4 rounded-3xl backdrop-blur-xl">
                <div className="flex items-center gap-6">
                    <button onClick={() => navigate('/admin')} className="p-3 hover:bg-white/10 rounded-2xl border border-white/10 bg-black/40 transition-colors group">
                        <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                    </button>
                    <div className="flex items-center gap-4">
                        <OrbitalLogo size={42} intensity={0.5} />
                        <div>
                            <h1 className="text-xl font-black tracking-[0.2em] bg-gradient-to-r from-cyan-400 to-pink-500 bg-clip-text text-transparent uppercase">Price Synthesizer</h1>
                            <p className="text-[9px] font-bold text-slate-500 tracking-[0.5em] uppercase leading-none mt-1">Sonification Node v1.0.5</p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-6">
                    <div className="text-right">
                        <div className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Maestro Acc.</div>
                        <div className="text-sm font-black text-white tabular-nums">{accuracy.toFixed(1)}%</div>
                    </div>
                    <div className={`px-4 py-2 rounded-full border ${sentiment.border} bg-white/[0.02] shadow-sm`}>
                        <div className="flex items-center gap-3">
                            <i className={`w-2 h-2 rounded-full ${sentiment.color.replace('text', 'bg')} animate-pulse`} />
                            <span className={`text-[10px] font-black ${sentiment.color} tracking-wider text-upper`}>{sentiment.label}</span>
                        </div>
                    </div>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 h-full min-h-0 overflow-hidden">
                <div className="lg:col-span-3 flex flex-col gap-4 overflow-hidden">
                    <div className="flex-1 bg-white/[0.03] border border-white/5 rounded-[2rem] p-6 flex flex-col overflow-hidden group hover:border-cyan-500/20 transition-colors">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <ListMusic className="w-4 h-4 text-cyan-400" />
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none">Scoresheet</span>
                            </div>
                            <Activity className="w-3 h-3 text-white/20 animate-pulse" />
                        </div>
                        <div className="flex-1 font-mono text-xs bg-black/40 rounded-2xl p-4 border border-white/5 overflow-y-auto custom-scrollbar leading-relaxed">
                            <AnimatePresence mode="wait">
                                <motion.pre key={transcription.scoreSheet} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="text-emerald-400/90 whitespace-pre-wrap font-mono">
                                    {transcription.scoreSheet}
                                </motion.pre>
                            </AnimatePresence>
                        </div>
                        <div className="mt-4 p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/10">
                            <p className="text-[10px] text-slate-400 italic leading-relaxed">"{transcription.interpretation}"</p>
                        </div>
                    </div>

                    <div className="bg-white/[0.03] border border-white/5 rounded-3xl p-6">
                        <div className="flex items-center gap-2 mb-4">
                            <Activity className="w-4 h-4 text-pink-400" />
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none">Vitals Monitor</span>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <div className="text-[9px] text-slate-600 font-bold uppercase tracking-widest mb-1">Execution Sync</div>
                                <div className="text-2xl font-black text-white font-mono">{accuracy > 75 ? 'UNLOCKED' : 'CALIBRATING'}</div>
                            </div>
                            <div className="h-[1px] bg-white/5" />
                            <div>
                                <div className="text-[9px] text-slate-600 font-bold uppercase tracking-widest mb-1">Success Propensity</div>
                                <div className="text-2xl font-black text-pink-500 font-mono">{accuracy.toFixed(1)}%</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-6 flex flex-col gap-4">
                    <div className="flex-[3] relative bg-white/[0.02] border border-white/5 rounded-[3rem] overflow-hidden group">
                        <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-pink-500/5" />
                        <div className="absolute top-6 left-12 z-20 flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-3 h-3 text-cyan-400" />
                                <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest">Neural Auto-Tune</span>
                            </div>
                            <p className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Refining Beta: {accuracy > 80 ? 'Optimal' : accuracy > 60 ? 'Stable' : 'Aggressive Calibration'}</p>
                        </div>

                        <div className="relative h-full p-12 flex flex-col">
                            <div className="flex items-center justify-between z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_#22d3ee]" />
                                        <span className="text-[10px] font-black text-cyan-400 uppercase tracking-[0.4em]">Phonic Veracity_Feed</span>
                                    </div>
                                    <p className="text-[9px] font-bold text-slate-500 tracking-[0.2em] uppercase">Segmental Rhythm Processing</p>
                                </div>
                                {isHarmony && (
                                    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3 px-6 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded-full">
                                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">In Harmony_Chord</span>
                                    </motion.div>
                                )}
                            </div>

                            <div className="absolute inset-x-0 bottom-48 h-[1px] bg-white/5" />

                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-12">
                                <MarketRhythmStream
                                    price={price}
                                    phi={phi}
                                    timeframePredictions={timeframePredictions}
                                    isHarmony={isHarmony}
                                />
                            </div>

                            <div className="mt-auto flex items-end justify-between z-10">
                                <div>
                                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Market Anchor</div>
                                    <div className="text-7xl font-black tabular-nums tracking-tighter bg-gradient-to-b from-white to-white/40 bg-clip-text text-transparent">
                                        ${price.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                    </div>
                                </div>
                                <div className="flex flex-col items-end pb-2">
                                    <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-white/5 border border-white/5 mb-3">
                                        <Radio className="w-3 h-3 text-red-500 animate-pulse" />
                                        <span className="text-[10px] font-black text-white/60 tracking-widest uppercase">Live Stream</span>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-[10px] font-black text-slate-500 uppercase">Sentiment Vector</div>
                                        <div className={`text-xl font-black ${sentiment.color}`}>{sentiment.label.split('_')[0]}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Maestro Logic - ENLARGED */}
                    <div className="flex-1 bg-gradient-to-br from-cyan-900/10 to-black p-8 rounded-[2rem] border border-white/10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl rounded-full" />
                        <div className="relative z-10 flex flex-col h-full">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-3">
                                    <Radio className="w-5 h-5 text-cyan-400 animate-pulse" />
                                    <span className="text-[11px] font-black text-white uppercase tracking-widest">Maestro Decision Logs</span>
                                </div>
                                <span className="text-[8px] px-2 py-1 bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 rounded-full font-black uppercase">Realtime Veto-Check Engine</span>
                            </div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-2 min-h-[100px]">
                                <AnimatePresence initial={false}>
                                    {narrativeFeed.map((msg, idx) => (
                                        <motion.div
                                            key={msg + idx}
                                            initial={{ opacity: 0, x: -10 }}
                                            animate={{ opacity: 1 - (idx * 0.12), x: 0 }}
                                            className="text-[10px] font-mono text-cyan-400/90 tracking-tighter flex items-center gap-2"
                                        >
                                            <span className="text-slate-600 shrink-0">[{new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}]</span>
                                            <span className="truncate">&gt; {msg}</span>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </div>
                    </div>

                    {/* AI Learning Assessment */}
                    <div className="flex-1 bg-black/40 border border-white/5 rounded-[2rem] p-8 flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <Sparkles className="w-4 h-4 text-emerald-400" />
                            <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Autonomous Deep Synthesis (Gemini 2.5 Pro)</span>
                        </div>
                        <div className="p-4 bg-emerald-500/[0.03] border border-emerald-500/10 rounded-2xl">
                            <p className="text-[11px] text-emerald-400/80 leading-relaxed italic font-medium">
                                "{systemConclusion.length > 300 ? systemConclusion.slice(0, 300) + '...' : systemConclusion}"
                            </p>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-3 flex flex-col gap-4">
                    <div className="bg-white/[0.03] border border-white/5 p-8 rounded-[2rem] flex flex-col gap-8">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Sliders className="w-4 h-4 text-cyan-400" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Master Desk</span>
                            </div>
                            <span className="text-xs font-mono font-bold text-white tabular-nums">{Math.round(volume * 100)}%</span>
                        </div>

                        <div className="relative h-2 bg-white/5 rounded-full overflow-hidden group">
                            <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500 to-pink-500 group-hover:from-cyan-400 group-hover:to-pink-400 transition-all" style={{ width: `${volume * 100}%` }} />
                            <input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(parseFloat(e.target.value))} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                        </div>

                        <button onClick={isPlaying ? stopAudio : initAudio} className={`w-full py-7 rounded-2xl flex items-center justify-center gap-4 transition-all duration-500 active:scale-95 ${isPlaying ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400 shadow-[0_0_30px_rgba(244,63,94,0.1)]' : 'bg-white text-black font-black hover:bg-cyan-50 shadow-[0_0_30px_rgba(255,255,255,0.1)]'}`}>
                            {isPlaying ? <><VolumeX className="w-6 h-6" /><span className="text-sm font-black uppercase tracking-widest italic">Mute Feed</span></> : <><Mic2 className="w-6 h-6" /><span className="text-sm font-black uppercase tracking-widest italic">Ignite Maestro</span></>}
                        </button>
                    </div>

                    <div className="flex-1 bg-white/[0.03] border border-white/5 p-6 rounded-[2rem] flex flex-col gap-2">
                        <div className="flex items-center gap-2 mb-2">
                            <LayoutPanelLeft className="w-4 h-4 text-cyan-400" />
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Section Monitors</span>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {[
                                { icon: Waves, label: 'Strings', active: timeframePredictions['1h']?.locked, color: 'text-cyan-400', bg: 'bg-cyan-500', border: 'border-cyan-500/30' },
                                { icon: Zap, label: 'Brass', active: Math.abs(phi) > 0.0006, color: 'text-amber-400', bg: 'bg-amber-500', border: 'border-amber-500/30' },
                                { icon: Wind, label: 'Winds', active: timeframePredictions['5m']?.locked, color: 'text-pink-400', bg: 'bg-pink-500', border: 'border-pink-500/30' },
                                { icon: TrendingUp, label: 'Perc.', active: true, color: 'text-white', bg: 'bg-white', border: 'border-white/20' },
                            ].map((sec, i) => (
                                <div key={i} className={`p-4 rounded-2xl border transition-all flex items-center justify-between ${sec.active ? `${sec.border} bg-white/5` : 'border-white/5 bg-black/20 opacity-30 grayscale'}`}>
                                    <div className="flex items-center gap-3">
                                        <sec.icon className={`w-4 h-4 ${sec.color}`} />
                                        <span className="text-[10px] font-black uppercase text-white/80">{sec.label}</span>
                                    </div>
                                    <div className={`w-1.5 h-1.5 rounded-full ${sec.bg} ${sec.active ? 'animate-pulse' : ''}`} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 bg-white/[0.03] border border-white/5 rounded-[2rem] p-6 flex flex-col overflow-hidden group hover:border-cyan-500/20 transition-colors">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <ListMusic className="w-4 h-4 text-cyan-400" />
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Market Notation (Raw Feed)</span>
                            </div>
                            <div className="text-[8px] font-black text-slate-600 uppercase">Input for Gemini</div>
                        </div>
                        <div className="flex-1 font-mono text-xs bg-black/40 rounded-2xl p-4 border border-white/5 overflow-y-auto custom-scrollbar leading-relaxed">
                            <AnimatePresence mode="wait">
                                <motion.pre key={transcription.scoreSheet} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="text-emerald-400/90 whitespace-pre-wrap font-mono">
                                    {transcription.scoreSheet}
                                </motion.pre>
                            </AnimatePresence>
                        </div>
                        <div className="mt-4 p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/10">
                            <div className="text-[8px] font-black text-cyan-500 uppercase mb-2 opacity-50">Translation Artifact</div>
                            <p className="text-[10px] text-slate-400 italic leading-relaxed line-clamp-3">"{transcription.interpretation}"</p>
                        </div>
                    </div>
                </div>
            </main>

            <footer className="mt-4 py-2 border-t border-white/5 flex items-center justify-between pointer-events-none">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-mono text-slate-600 font-bold uppercase tracking-widest underline decoration-emerald-500/30">Node_Stable</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-700 font-bold uppercase tracking-widest truncate max-w-[200px]">Station: {window.location.hostname}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-700 font-bold uppercase tracking-[0.2em]">LATENCY_OPTIMIZED :: {new Date().toLocaleTimeString()}</div>
            </footer>
        </div>
    );
};
