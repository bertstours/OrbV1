import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Music, Info, ExternalLink } from 'lucide-react';
import { selfTrainEngine } from '../services/selfTrainEngine';
import { useNavigate } from 'react-router-dom';

export const HarmonicScoreSheet = () => {
    const navigate = useNavigate();
    const [transcription, setTranscription] = useState({ scoreSheet: '', interpretation: '' });

    useEffect(() => {
        const update = () => {
            setTranscription(selfTrainEngine.getHarmonicTranscription());
        };
        const interval = setInterval(update, 2000);
        update();
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="grid grid-cols-12 gap-8 p-4">
            <div className="col-span-12 lg:col-span-7 bg-[#050505] rounded-3xl border border-white/5 p-10 font-mono shadow-2xl relative overflow-hidden">
                {/* Watermark */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[120px] font-black opacity-[0.02] rotate-12 pointer-events-none select-none">
                    ORBITAL
                </div>

                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-12 border-b border-white/10 pb-6">
                        <div className="flex items-center gap-4">
                            <FileText className="w-8 h-8 text-cyan-400" />
                            <div>
                                <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Formal Transcription</div>
                                <div className="text-xl font-black text-white italic">LIQUIDITY SCORE v1.0.4</div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none mb-1">Timestamp</div>
                            <div className="text-xs text-white">{new Date().toISOString()}</div>
                        </div>
                    </div>

                    <pre className="text-lg leading-relaxed text-emerald-400/90 whitespace-pre-wrap font-mono filter drop-shadow-[0_0_10px_rgba(52,211,153,0.2)]">
                        {transcription.scoreSheet}
                    </pre>

                    <div className="mt-12 pt-8 border-t border-white/5 text-[10px] text-slate-600 font-bold uppercase leading-relaxed">
                        This score is a direct representation of 512-bit segmental interaction.
                        It reflects the "Rhythm Theory of Price" where market volatility is interpreted as frequency oscillation.
                        The notation [OVERTONE] through [SUB-BASS] maps the fractal position of current price within its local adaptive lookback window.
                    </div>
                </div>
            </div>

            <div className="col-span-12 lg:col-span-5 space-y-6">
                <div className="bg-black/40 border border-white/5 p-8 rounded-3xl">
                    <div className="flex items-center gap-3 mb-6">
                        <Info className="w-5 h-5 text-cyan-400" />
                        <span className="text-sm font-black text-white uppercase tracking-widest">AI Interpretation</span>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed italic border-l-2 border-cyan-500/30 pl-6">
                        {transcription.interpretation}
                    </p>
                </div>

                <div className="bg-gradient-to-br from-cyan-900/20 to-pink-900/20 border border-white/10 p-8 rounded-3xl relative overflow-hidden group">
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-4">
                            <Music className="w-5 h-5 text-white" />
                            <span className="text-sm font-black text-white uppercase tracking-widest">Acoustic Sonification</span>
                        </div>
                        <p className="text-xs text-slate-400 mb-8 leading-relaxed">
                            Experience the harmonic resonance in real-time. Link the visual score to the Pulsar Piano's physical modeling engine.
                        </p>
                        <button
                            onClick={() => navigate('/admin/synth')}
                            className="w-full py-4 bg-white text-black rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 group-hover:scale-[1.02] transition-all"
                        >
                            Ignite Audio Feed
                            <ExternalLink className="w-3 h-3" />
                        </button>
                    </div>
                    {/* Animated visualizer bars */}
                    <div className="absolute bottom-0 left-0 right-0 flex items-end h-16 gap-1 px-8 opacity-20 pointer-events-none">
                        {[...Array(12)].map((_, i) => (
                            <motion.div
                                key={i}
                                className="flex-1 bg-white"
                                animate={{ height: [10, 40, 15, 30, 20] }}
                                transition={{ duration: 1, repeat: Infinity, delay: i * 0.1 }}
                            />
                        ))}
                    </div>
                </div>

                <div className="bg-black/80 border border-white/5 p-8 rounded-3xl">
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Functional Utility Proof</div>
                    <ul className="space-y-4">
                        <li className="flex gap-4">
                            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                            <p className="text-xs text-slate-400 leading-relaxed font-bold">
                                <span className="text-white">Pattern Recognition:</span> Sonification allows the AI and user to identify "harmonic drift" (early trend reversals) more quickly than visual candle lag.
                            </p>
                        </li>
                        <li className="flex gap-4">
                            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                            <p className="text-xs text-slate-400 leading-relaxed font-bold">
                                <span className="text-white">Governance Verification:</span> Every "note" played represents a mathematical proof of veracity clearance from the GEMINI-DEEP agent.
                            </p>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
};
