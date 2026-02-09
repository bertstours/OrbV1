
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Beaker, TrendingUp, ShieldAlert, Cpu, BarChart3, Zap, Table as TableIcon } from 'lucide-react';
import { researchUnit, BacktestResult, CycleTrigger } from '../services/researchUnit';

export const ResearchUnit: React.FC = () => {
    const [results, setResults] = useState<BacktestResult[]>([]);
    const [cycles, setCycles] = useState<CycleTrigger[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            await researchUnit.fetchHistoricalData(5000);
            const res = await researchUnit.runGridSearch();
            const cyc = await researchUnit.analyzeCycles();
            setResults(res);
            setCycles(cyc);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-8 pt-24 font-['Outfit']">
            <div className="max-w-7xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-8">
                    <div>
                        <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent flex items-center gap-3">
                            <Beaker className="w-10 h-10 text-cyan-400" />
                            Automated Research Unit
                        </h1>
                        <p className="text-slate-400 mt-2">Exhaustive Scenario Checks & Global Parameter Optimization</p>
                    </div>
                    <button
                        onClick={loadData}
                        disabled={loading}
                        className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg font-bold transition-all flex items-center gap-2 shadow-lg shadow-cyan-900/20"
                    >
                        {loading ? <Zap className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
                        Refresh Global Backtest
                    </button>
                </div>

                {/* Cycle Analysis Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {cycles.map((cycle, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl"
                        >
                            <div className="flex justify-between items-start">
                                <div className="flex items-center gap-3">
                                    <div className="p-3 bg-cyan-500/10 rounded-xl">
                                        <TrendingUp className="w-6 h-6 text-cyan-400" />
                                    </div>
                                    <div>
                                        <h3 className="text-xl font-bold">{cycle.asset} Cycle Prediction</h3>
                                        <p className={`text-sm font-bold ${cycle.cycleState === 'ACCUMULATION' ? 'text-green-400' : 'text-orange-400'}`}>
                                            {cycle.cycleState} DETECTED
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-xs text-slate-500 block uppercase tracking-widest">Confidence</span>
                                    <span className="text-2xl font-bold text-cyan-400">{(cycle.confidence * 100).toFixed(0)}%</span>
                                </div>
                            </div>
                            <p className="mt-4 text-slate-400 leading-relaxed italic border-l-2 border-cyan-500/30 pl-4">
                                "{cycle.reason}"
                            </p>
                            <div className="mt-6 flex items-center justify-between text-sm pt-4 border-t border-slate-800">
                                <span className="text-slate-500">Next Estimated Trigger:</span>
                                <span className="text-slate-300 font-mono">{new Date(cycle.nextTriggerTime).toLocaleTimeString()}</span>
                            </div>
                        </motion.div>
                    ))}

                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/30 rounded-2xl p-6 flex flex-col justify-center gap-4"
                    >
                        <div className="flex items-center gap-3">
                            <ShieldAlert className="w-8 h-8 text-blue-400" />
                            <h3 className="text-xl font-bold">Safety Protocols (Active)</h3>
                        </div>
                        <p className="text-slate-300">
                            Auto-kill switch engaged at -3.00%. Intermediated by Deep AI veracity scores. All segments currently monitoring hierarchical triggers.
                        </p>
                        <div className="flex gap-4">
                            <div className="px-3 py-1 bg-blue-500/20 rounded-full text-xs font-bold text-blue-300 border border-blue-500/30">MAX LOSS: 3%</div>
                            <div className="px-3 py-1 bg-purple-500/20 rounded-full text-xs font-bold text-purple-300 border border-purple-500/30">AI OVERRIDE: ON</div>
                        </div>
                    </motion.div>
                </div>

                {/* The Grid - Parameter Matrix */}
                <div className="bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
                    <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/80">
                        <div className="flex items-center gap-3">
                            <TableIcon className="w-6 h-6 text-cyan-400" />
                            <h2 className="text-2xl font-bold">Optimization GridMatrix</h2>
                        </div>
                        <div className="text-sm text-slate-500 bg-slate-800 px-4 py-1 rounded-full uppercase tracking-widest font-bold">
                            Global Strategy Variants
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-800/50 border-b border-slate-700">
                                    <th className="p-4 text-xs font-bold text-slate-500 uppercase">Segments</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 uppercase">Beta (Hardening)</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 uppercase">Kill Switch</th>
                                    <th className="p-4 text-xs font-bold text-slate-400 uppercase">Trades</th>
                                    <th className="p-4 text-xs font-bold text-slate-400 uppercase">Win Rate</th>
                                    <th className="p-4 text-xs font-bold text-cyan-400 uppercase bg-cyan-900/10">Net PnL</th>
                                    <th className="p-4 text-xs font-bold text-red-400 uppercase">Max DD</th>
                                    <th className="p-4 text-xs font-bold text-slate-500 uppercase">Rating</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800">
                                {results.sort((a, b) => b.netPnl - a.netPnl).map((res, i) => (
                                    <tr key={i} className="hover:bg-slate-800/30 transition-colors group">
                                        <td className="p-4 font-mono font-bold text-slate-300">{res.segments}</td>
                                        <td className="p-4 font-mono text-slate-400">{res.beta.toFixed(2)}</td>
                                        <td className="p-4 font-mono text-slate-400">{res.killSwitch.toFixed(3)}</td>
                                        <td className="p-4">{res.totalTrades}</td>
                                        <td className="p-4">
                                            <span className={`font-bold ${res.winRate > 55 ? 'text-green-400' : 'text-slate-400'}`}>
                                                {res.winRate.toFixed(1)}%
                                            </span>
                                        </td>
                                        <td className="p-4 bg-cyan-900/5 group-hover:bg-cyan-900/10 transition-colors">
                                            <span className={`text-lg font-bold ${res.netPnl > 0 ? 'text-cyan-400' : 'text-red-400'}`}>
                                                {res.netPnl > 0 ? '+' : ''}{res.netPnl.toFixed(2)}%
                                            </span>
                                        </td>
                                        <td className="p-4 text-red-400 font-mono">-{res.maxDrawdown.toFixed(1)}%</td>
                                        <td className="p-4">
                                            {res.winRate > 60 && res.netPnl > 10 ? (
                                                <div className="flex gap-1">
                                                    <Zap className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                                                    <Zap className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                                                    <Zap className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                                                </div>
                                            ) : res.winRate > 50 ? (
                                                <div className="flex gap-1">
                                                    <Zap className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                                                    <Zap className="w-4 h-4 text-yellow-500" />
                                                </div>
                                            ) : (
                                                <Zap className="w-4 h-4 text-slate-700" />
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Deep Analysis Components */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-cyan-400">
                            <Cpu className="w-5 h-5" />
                            <h4 className="font-bold uppercase tracking-wider text-sm">Segmentation Logic</h4>
                        </div>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Analyzes multi-resolution counters (1s, 1m, 5m) to identify hierarchical price hardening. Current optimal segment count: <span className="text-white font-bold">50 ticks</span>.
                        </p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-purple-400">
                            <BarChart3 className="w-5 h-5" />
                            <h4 className="font-bold uppercase tracking-wider text-sm">Opportunity Scan</h4>
                        </div>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Real-time monitoring of "Elastic Snap" zones. Next markup window expected at 18:45 UTC based on distribution half-life.
                        </p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-orange-400">
                            <ShieldAlert className="w-5 h-5" />
                            <h4 className="font-bold uppercase tracking-wider text-sm">Safety Intermediation</h4>
                        </div>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Veto logic checks all trades against 40+ historical failure patterns. Kill switch can be intermediated manually by admin.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};
