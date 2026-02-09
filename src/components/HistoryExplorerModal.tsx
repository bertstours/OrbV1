import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronUp, ChevronDown, CheckCircle, XCircle, Clock } from 'lucide-react';
import { TimeframeHistory } from '../services/selfTrainEngine';

interface HistoryExplorerModalProps {
    isOpen: boolean;
    onClose: () => void;
    label: string;
    history: TimeframeHistory;
    color: string;
}

type SortField = 'locked_at' | 'predicted_price' | 'actual_price' | 'segment_variance' | 'hit';

export const HistoryExplorerModal = ({ isOpen, onClose, label, history, color }: HistoryExplorerModalProps) => {
    const [sortField, setSortField] = useState<SortField>('locked_at');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder('desc');
        }
    };

    const sortedRecords = useMemo(() => {
        if (!history?.records) return [];
        return [...history.records].sort((a, b) => {
            let valA: any = a[sortField];
            let valB: any = b[sortField];

            // Handle nulls
            if (valA === null) return 1;
            if (valB === null) return -1;

            if (sortField === 'locked_at') {
                valA = new Date(valA).getTime();
                valB = new Date(valB).getTime();
            }

            if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
            if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
            return 0;
        });
    }, [history, sortField, sortOrder]);

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6">
                <motion.div
                    className="absolute inset-0 bg-black/90 backdrop-blur-xl"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                />

                <motion.div
                    className="relative w-full max-w-4xl bg-[#0a0a0a] border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                >
                    {/* Header */}
                    <div className="p-6 border-b border-white/5 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-2 h-8 rounded-full" style={{ backgroundColor: color }} />
                            <div>
                                <h2 className="text-2xl font-black tracking-widest uppercase" style={{ color }}>{label} AUDIT_EXPLORER</h2>
                                <div className="flex gap-6 mt-1">
                                    <span className="text-[13px] font-bold text-slate-500 uppercase">Hits: <span className="text-lime-400">{history.hits}</span></span>
                                    <span className="text-[13px] font-bold text-slate-500 uppercase">Misses: <span className="text-red-400">{history.misses}</span></span>
                                    <span className="text-[13px] font-bold text-slate-500 uppercase">Precision: <span className="text-cyan-400">{history.accuracy.toFixed(1)}%</span></span>
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="p-2 hover:bg-white/5 rounded-full transition-colors group"
                        >
                            <X className="w-6 h-6 text-slate-500 group-hover:text-white" />
                        </button>
                    </div>

                    {/* Table Container */}
                    <div className="flex-1 overflow-auto p-2 sm:p-6 custom-scrollbar">
                        <table className="w-full border-collapse">
                            <thead className="sticky top-0 bg-[#0a0a0a] z-10">
                                <tr className="text-[13px] font-black text-slate-500 uppercase tracking-widest border-b border-white/10">
                                    <th className="p-4 text-left cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('locked_at')}>
                                        Time {sortField === 'locked_at' && (sortOrder === 'asc' ? <ChevronUp className="inline w-3 h-3" /> : <ChevronDown className="inline w-3 h-3" />)}
                                    </th>
                                    <th className="p-4 text-right cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('predicted_price')}>
                                        Prediction {sortField === 'predicted_price' && (sortOrder === 'asc' ? <ChevronUp className="inline w-3 h-3" /> : <ChevronDown className="inline w-3 h-3" />)}
                                    </th>
                                    <th className="p-4 text-right cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('actual_price')}>
                                        Actual {sortField === 'actual_price' && (sortOrder === 'asc' ? <ChevronUp className="inline w-3 h-3" /> : <ChevronDown className="inline w-3 h-3" />)}
                                    </th>
                                    <th className="p-4 text-right cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('segment_variance')}>
                                        Variance {sortField === 'segment_variance' && (sortOrder === 'asc' ? <ChevronUp className="inline w-3 h-3" /> : <ChevronDown className="inline w-3 h-3" />)}
                                    </th>
                                    <th className="p-4 text-center cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('hit')}>
                                        State {sortField === 'hit' && (sortOrder === 'asc' ? <ChevronUp className="inline w-3 h-3" /> : <ChevronDown className="inline w-3 h-3" />)}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedRecords.map((record) => {
                                    const isPending = record.validated_at === null;
                                    const isHit = record.hit === true;

                                    return (
                                        <tr key={record.id} className="border-b border-white/[0.02] hover:bg-white/[0.01] transition-colors">
                                            <td className="p-4 text-[11px] font-mono text-slate-400">
                                                {new Date(record.locked_at).toLocaleString()}
                                            </td>
                                            <td className="p-4 text-right text-xs font-black tracking-tighter">
                                                ${record.predicted_price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                            </td>
                                            <td className="p-4 text-right text-xs font-black tracking-tighter">
                                                {isPending ? (
                                                    <span className="text-yellow-400/50">PENDING...</span>
                                                ) : (
                                                    <span className={isHit ? 'text-lime-400' : 'text-red-400'}>
                                                        ${record.actual_price?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-4 text-right font-mono text-xs">
                                                {isPending ? (
                                                    <span className="text-slate-700">---</span>
                                                ) : (
                                                    <span className={
                                                        Math.abs((record.segment_variance || 0) - 100) < 20 ? 'text-lime-400' :
                                                            Math.abs((record.segment_variance || 0) - 100) < 50 ? 'text-yellow-400' : 'text-red-400'
                                                    }>
                                                        {record.segment_variance?.toFixed(1)}%
                                                    </span>
                                                )}
                                            </td>
                                            <td className="p-4 text-center">
                                                {isPending ? (
                                                    <Clock className="w-4 h-4 text-yellow-400 mx-auto animate-spin" />
                                                ) : isHit ? (
                                                    <CheckCircle className="w-4 h-4 text-lime-400 mx-auto" />
                                                ) : (
                                                    <XCircle className="w-4 h-4 text-red-400 mx-auto" />
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer */}
                    <div className="p-4 bg-white/[0.02] rounded-b-2xl flex justify-between items-center px-8">
                        <span className="text-[12px] font-black text-slate-700 uppercase tracking-[0.5em]">
                            HISTORICAL_AUDIT_PROTOCOL_v4.2
                        </span>
                        <span className="text-[12px] font-black text-slate-700 uppercase tracking-[0.2em]">
                            Showing {sortedRecords.length} most recent segments
                        </span>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
};
