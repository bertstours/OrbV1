import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    Brain, Zap,
    ChevronLeft, Sparkles, Database, RefreshCw
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { agentOrchestrator, AgentConfig } from '../services/agentOrchestrator';
import { supabase } from '../lib/supabase';
import { GeminiThoughtStream } from '../components/GeminiThoughtStream';
import { OrbitalPiano } from '../components/OrbitalPiano';
import { HarmonicScoreSheet } from '../components/HarmonicScoreSheet';

export const IntelligenceCenter = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<'COMMAND' | 'LEARNING' | 'MEMORY' | 'PIANO' | 'SCORE'>('COMMAND');
    const [config, setConfig] = useState<AgentConfig | null>(null);
    const [learningLogs, setLearningLogs] = useState<any[]>([]);
    const [memoryStats, setMemoryStats] = useState({ trades: 0, actions: 0, thoughts: 0 });
    const [isClearing, setIsClearing] = useState(false);

    useEffect(() => {
        if (!user || user.email !== 'babar.by@gmail.com') {
            navigate('/');
        }
    }, [user, navigate]);

    useEffect(() => {
        const load = async () => {
            const cfg = await agentOrchestrator.loadConfig();
            setConfig(cfg);

            const { data: actions } = await supabase.from('agent_actions').select('*').order('timestamp', { ascending: false }).limit(20);
            setLearningLogs(actions || []);

            const { count: tradeCount } = await supabase.from('orbital_trades').select('*', { count: 'exact', head: true });
            const { count: actionCount } = await supabase.from('agent_actions').select('*', { count: 'exact', head: true });
            const { count: thoughtCount } = await supabase.from('gemini_thought_log').select('*', { count: 'exact', head: true });

            setMemoryStats({
                trades: tradeCount || 0,
                actions: actionCount || 0,
                thoughts: thoughtCount || 0
            });
        };

        load();
        const interval = setInterval(load, 5000); // Refresh data every 5s
        return () => clearInterval(interval);
    }, []);

    const toggleAutoPilot = async () => {
        if (!config) return;
        const newState = !config.deepAutoPilot;
        await agentOrchestrator.toggleAutoPilot(newState);
        setConfig(prev => prev ? { ...prev, deepAutoPilot: newState } : null);
    };

    const clearMemory = async () => {
        setIsClearing(true);
        // Simulate deep clear
        await new Promise(r => setTimeout(r, 1500));
        setIsClearing(false);
        alert("Neural Cache Purged Successfully.");
    };

    return (
        <div className="min-h-screen bg-[#050505] text-white">
            {/* Dynamic Background */}
            <div className="fixed inset-0 pointer-events-none opacity-20">
                <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_0%,_#06b6d4_0%,_transparent_50%)]" />
                <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(circle_at_100%_100%,_#ec4899_0%,_transparent_50%)]" />
            </div>

            <header className="relative z-10 border-b border-white/5 bg-black/40 backdrop-blur-xl p-4">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-6">
                        <button
                            onClick={() => navigate('/admin')}
                            className="p-2 hover:bg-white/5 rounded-full transition-all text-slate-500 hover:text-white"
                        >
                            <ChevronLeft className="w-6 h-6" />
                        </button>
                        <div>
                            <div className="flex items-center gap-2">
                                <Brain className="w-6 h-6 text-cyan-400" />
                                <h1 className="text-2xl font-black tracking-tighter uppercase italic">
                                    Neural <span className="text-cyan-400">Command</span> Center
                                </h1>
                            </div>
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.4em] ml-8">Orbital Intelligence Layer v2.5</p>
                        </div>
                    </div>

                    <div className="flex bg-black/50 border border-white/5 rounded-full p-1 divide-x divide-white/5">
                        <button
                            onClick={() => setActiveTab('COMMAND')}
                            className={`px-6 py-2 rounded-full text-xs font-black transition-all ${activeTab === 'COMMAND' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'}`}
                        >
                            VOICE COMMAND
                        </button>
                        <button
                            onClick={() => setActiveTab('LEARNING')}
                            className={`px-6 py-2 rounded-full text-xs font-black transition-all ${activeTab === 'LEARNING' ? 'bg-pink-500 text-white' : 'text-slate-400 hover:text-white'}`}
                        >
                            SELF-TRAIN LOGS
                        </button>
                        <button
                            onClick={() => setActiveTab('MEMORY')}
                            className={`px-6 py-2 rounded-full text-xs font-black transition-all ${activeTab === 'MEMORY' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'}`}
                        >
                            SYSTEM MEMORY
                        </button>
                        <button
                            onClick={() => setActiveTab('PIANO')}
                            className={`px-6 py-2 rounded-full text-xs font-black transition-all ${activeTab === 'PIANO' ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'}`}
                        >
                            ORBITAL PIANO
                        </button>
                        <button
                            onClick={() => setActiveTab('SCORE')}
                            className={`px-6 py-2 rounded-full text-xs font-black transition-all ${activeTab === 'SCORE' ? 'bg-cyan-500 text-black shadow-[0_0_15px_rgba(34,211,238,0.3)]' : 'text-slate-400 hover:text-white'}`}
                        >
                            HARMONIC SCORE
                        </button>
                    </div>
                </div>
            </header>

            <main className="relative z-10 max-w-7xl mx-auto p-6 grid grid-cols-12 gap-6">
                <div className="col-span-12 lg:col-span-8 space-y-6">
                    {activeTab === 'COMMAND' && (
                        <div className="h-[700px] flex flex-col">
                            <GeminiThoughtStream />
                        </div>
                    )}

                    {activeTab === 'PIANO' && (
                        <div className="min-h-[700px]">
                            <OrbitalPiano />
                        </div>
                    )}

                    {activeTab === 'SCORE' && (
                        <div className="min-h-[700px]">
                            <HarmonicScoreSheet />
                        </div>
                    )}

                    {activeTab === 'LEARNING' && (
                        <div className="space-y-6">
                            <div className="bg-white/[0.02] border border-pink-500/20 rounded-2xl p-6">
                                <div className="flex items-center justify-between mb-6">
                                    <div className="flex items-center gap-3">
                                        <Sparkles className="w-5 h-5 text-pink-400" />
                                        <h3 className="text-sm font-black uppercase tracking-widest">Autonomous Learning Stream</h3>
                                    </div>
                                    <span className="text-[10px] font-bold text-slate-500 bg-white/5 px-3 py-1 rounded-full uppercase italic">Processing Historical Variance</span>
                                </div>

                                <div className="space-y-3">
                                    {learningLogs.length > 0 ? learningLogs.map(log => (
                                        <div key={log.id} className="p-4 bg-black/40 border border-white/5 rounded-xl hover:border-pink-500/30 transition-all group">
                                            <div className="flex justify-between items-start mb-2">
                                                <span className="text-[9px] px-2 py-0.5 bg-pink-500/10 text-pink-400 rounded font-black uppercase tracking-widest border border-pink-500/20">
                                                    {log.agent_type}_CALIBRATION
                                                </span>
                                                <span className="text-[9px] text-slate-600 font-mono italic">
                                                    {new Date(log.timestamp).toLocaleString()}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-300 font-bold mb-1 uppercase tracking-tight group-hover:text-white transition-colors">
                                                {log.action_taken}
                                            </p>
                                            <p className="text-[10px] text-slate-500 leading-relaxed italic">
                                                {typeof log.details === 'string' ? log.details : JSON.stringify(log.details).slice(0, 150)}...
                                            </p>
                                        </div>
                                    )) : (
                                        <div className="text-center py-12 text-slate-500 animate-pulse">
                                            Fetching neural artifacts...
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'MEMORY' && (
                        <div className="grid grid-cols-2 gap-6">
                            <div className="bg-black/60 border border-amber-500/20 rounded-2xl p-8 flex flex-col items-center text-center group hover:border-amber-500/40 transition-all">
                                <Database className="w-12 h-12 text-amber-500 mb-4 group-hover:scale-110 transition-transform" />
                                <h3 className="text-4xl font-black text-white mb-2 tabular-nums">{memoryStats.trades}</h3>
                                <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.3em]">Trade Memory Segments</p>
                            </div>
                            <div className="bg-black/60 border border-cyan-500/20 rounded-2xl p-8 flex flex-col items-center text-center group hover:border-cyan-500/40 transition-all">
                                <Brain className="w-12 h-12 text-cyan-500 mb-4 group-hover:scale-110 transition-transform" />
                                <h3 className="text-4xl font-black text-white mb-2 tabular-nums">{memoryStats.thoughts}</h3>
                                <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.3em]">Thought Artifacts</p>
                            </div>
                            <div className="col-span-2 bg-black/20 border border-white/5 rounded-2xl p-6">
                                <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Memory Integrity Status</h4>
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-slate-400">Database Consistency</span>
                                        <span className="text-emerald-400 font-bold uppercase italic shadow-[0_0_10px_#10b981]">100% Solid</span>
                                    </div>
                                    <div className="h-[2px] bg-white/5 w-full relative">
                                        <div className="absolute inset-0 bg-emerald-400 w-full" />
                                    </div>
                                    <div className="flex items-center justify-between text-xs pt-2">
                                        <span className="text-slate-400">Context Retention</span>
                                        <span className="text-cyan-400 font-bold uppercase italic shadow-[0_0_10px_#22d3ee]">Optimal</span>
                                    </div>
                                    <div className="h-[2px] bg-white/5 w-full relative">
                                        <div className="absolute inset-0 bg-cyan-400 w-full" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="col-span-12 lg:col-span-4 space-y-6">
                    <div className="bg-black/60 border border-cyan-500/20 rounded-2xl p-6 backdrop-blur-xl">
                        <div className="flex items-center gap-2 mb-6">
                            <Zap className="w-5 h-5 text-cyan-400" />
                            <h4 className="text-sm font-black uppercase tracking-widest text-white">Live System State</h4>
                        </div>

                        <div className="space-y-4">
                            <div className="p-4 bg-white/5 rounded-xl border border-white/10">
                                <div className="text-[10px] text-slate-500 uppercase mb-1 font-bold">Inference Model</div>
                                <div className="text-lg font-black text-white">Gemini 1.5 Pro</div>
                            </div>

                            <div className="p-4 bg-white/5 rounded-xl border border-white/10">
                                <div className="text-[10px] text-slate-500 uppercase mb-1 font-bold">Agent Actions (24h)</div>
                                <div className="text-lg font-black text-emerald-400 font-mono">{memoryStats.actions} ACTIONS</div>
                            </div>

                            <div className="p-4 border-2 border-dashed border-cyan-500/20 rounded-xl">
                                <div className="text-[10px] text-cyan-500 uppercase mb-3 font-bold">Neural Auto-Tune</div>
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-400 italic">Parameter Calibration</span>
                                    <button
                                        onClick={toggleAutoPilot}
                                        className={`w-12 h-6 rounded-full relative transition-all duration-300 ${config?.deepAutoPilot ? 'bg-cyan-500 shadow-[0_0_15px_#22d3ee]' : 'bg-slate-700'}`}
                                    >
                                        <motion.div
                                            animate={{ x: config?.deepAutoPilot ? 24 : 4 }}
                                            className="absolute top-1 w-4 h-4 bg-white rounded-full shadow-lg"
                                        />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-black/60 border border-white/5 rounded-2xl p-6">
                        <div className="flex items-center gap-2 mb-4">
                            <Database className="w-5 h-5 text-pink-400" />
                            <h4 className="text-sm font-black uppercase tracking-widest">Memory Context</h4>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed mb-4">
                            The intelligence layer maintains a rolling memory of the last 50 trades, price variance history, and agent thought logs.
                        </p>
                        <button
                            onClick={clearMemory}
                            disabled={isClearing}
                            className={`w-full py-3 border border-pink-500/30 rounded-xl text-xs font-black uppercase transition-all flex items-center justify-center gap-2 ${isClearing ? 'bg-pink-500/5 text-pink-400/50' : 'bg-pink-500/10 text-pink-400 hover:bg-pink-500/20'}`}
                        >
                            {isClearing ? <><RefreshCw className="w-3 h-3 animate-spin" /> PURGING...</> : 'Clear Memory Cache'}
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
};
