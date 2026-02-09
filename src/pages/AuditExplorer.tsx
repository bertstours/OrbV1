import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    ChevronLeft, Database, Download,
    Search, RefreshCw, CheckCircle, XCircle, Clock,
    ArrowUpDown, FileText
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface AuditRecord {
    id: string;
    timeframe: string;
    locked_at: string;
    validated_at: string | null;
    direction: string;
    locked_price: number;
    predicted_price: number;
    actual_price: number | null;
    segment_variance: number | null;
    hit: boolean | null;
    confidence: number;
    market_volatility: number;
}

export const AuditExplorer = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const filterTf = searchParams.get('tf');

    const [records, setRecords] = useState<AuditRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: keyof AuditRecord, direction: 'asc' | 'desc' }>({
        key: 'locked_at',
        direction: 'desc'
    });

    useEffect(() => {
        if (!user || user.email !== 'babar.by@gmail.com') {
            navigate('/');
            return;
        }
        loadData();
    }, [user, navigate, filterTf]);

    const loadData = async () => {
        setLoading(true);
        let query = supabase
            .from('prediction_history')
            .select('*')
            .order('locked_at', { ascending: false })
            .limit(200);

        if (filterTf) {
            query = query.eq('timeframe', filterTf);
        }

        const { data, error } = await query;

        if (!error && data) {
            setRecords(data);
        }
        setLoading(false);
    };

    const sortedAndFiltered = useMemo(() => {
        let result = [...records];

        if (searchTerm) {
            result = result.filter(r =>
                r.timeframe.toLowerCase().includes(searchTerm.toLowerCase()) ||
                r.direction.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        result.sort((a, b) => {
            const aVal = a[sortConfig.key];
            const bVal = b[sortConfig.key];

            if (aVal === null) return 1;
            if (bVal === null) return -1;

            if (sortConfig.direction === 'asc') {
                return aVal > bVal ? 1 : -1;
            } else {
                return aVal < bVal ? 1 : -1;
            }
        });

        return result;
    }, [records, searchTerm, sortConfig]);

    const handleSort = (key: keyof AuditRecord) => {
        setSortConfig(prev => ({
            key,
            direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
        }));
    };

    const exportCSV = () => {
        const headers = ['ID', 'Timeframe', 'Timestamp', 'Direction', 'Locked Price', 'Predicted', 'Actual', 'Variance %', 'Status'];
        const rows = sortedAndFiltered.map(r => [
            r.id,
            r.timeframe,
            new Date(r.locked_at).toISOString(),
            r.direction,
            r.locked_price,
            r.predicted_price,
            r.actual_price || 'PENDING',
            r.segment_variance || '0',
            r.hit === null ? 'PENDING' : (r.hit ? 'HIT' : 'MISS')
        ]);

        const csvContent = "data:text/csv;charset=utf-8," +
            headers.join(",") + "\n" +
            rows.map(e => e.join(",")).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `orbital_audit_${new Date().toISOString()}.csv`);
        document.body.appendChild(link);
        link.click();
    };

    return (
        <div className="min-h-screen bg-[#050505] text-white flex flex-col">
            <header className="border-b border-white/5 bg-black/40 backdrop-blur-xl p-4 sticky top-0 z-20">
                <div className="max-w-[1800px] mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-6">
                        <button
                            onClick={() => navigate('/admin')}
                            className="p-2 hover:bg-white/5 rounded-full transition-all text-slate-500 hover:text-white"
                        >
                            <ChevronLeft className="w-6 h-6" />
                        </button>
                        <div>
                            <div className="flex items-center gap-2">
                                <Database className="w-5 h-5 text-emerald-400" />
                                <h1 className="text-xl font-black tracking-tighter uppercase italic">
                                    Historical <span className="text-emerald-400">Audit</span> Explorer
                                </h1>
                            </div>
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.4em]">Deep Segment Data Repository</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                            <input
                                type="text"
                                placeholder="Filter records..."
                                className="bg-white/5 border border-white/10 rounded-lg pl-10 pr-4 py-2 text-xs focus:border-emerald-500 outline-none w-64"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <button
                            onClick={loadData}
                            className="p-2 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors"
                        >
                            <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                            onClick={exportCSV}
                            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-black rounded-lg text-xs font-black hover:bg-emerald-400 transition-colors"
                        >
                            <Download className="w-4 h-4" />
                            EXPORT_CSV
                        </button>
                    </div>
                </div>
            </header>

            <main className="flex-1 overflow-auto p-4 max-w-[1800px] mx-auto w-full">
                <div className="bg-[#0a0a0a] border border-white/5 rounded-xl overflow-hidden shadow-2xl">
                    <table className="w-full border-collapse text-[11px] font-mono leading-none">
                        <thead>
                            <tr className="bg-black/60 border-b border-white/10 text-slate-500 uppercase font-black tracking-widest">
                                <th className="p-3 text-left cursor-pointer hover:text-emerald-400" onClick={() => handleSort('locked_at')}>
                                    Timestamp <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                </th>
                                <th className="p-3 text-left cursor-pointer hover:text-emerald-400" onClick={() => handleSort('timeframe')}>
                                    Timeframe <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                </th>
                                <th className="p-3 text-left">Direction</th>
                                <th className="p-3 text-right">Locked Price</th>
                                <th className="p-3 text-right">Predicted</th>
                                <th className="p-3 text-right">Actual</th>
                                <th className="p-3 text-right cursor-pointer hover:text-emerald-400" onClick={() => handleSort('segment_variance')}>
                                    Variance % <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                </th>
                                <th className="p-3 text-center">Status</th>
                                <th className="p-3 text-right">Confidence</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.02]">
                            {loading ? (
                                <tr>
                                    <td colSpan={9} className="p-12 text-center text-slate-600 uppercase font-bold tracking-[0.5em] animate-pulse">
                                        Scanning Segment Registers...
                                    </td>
                                </tr>
                            ) : sortedAndFiltered.map(record => (
                                <tr key={record.id} className="hover:bg-white/[0.02] transition-colors group">
                                    <td className="p-3 text-slate-500">
                                        {new Date(record.locked_at).toLocaleString()}
                                    </td>
                                    <td className="p-3">
                                        <span className="px-2 py-0.5 bg-white/5 rounded text-white font-bold">{record.timeframe}</span>
                                    </td>
                                    <td className="p-3">
                                        <span className={record.direction === 'up' ? 'text-lime-400' : 'text-rose-400'}>
                                            {record.direction.toUpperCase()}
                                        </span>
                                    </td>
                                    <td className="p-3 text-right text-slate-300 font-bold">
                                        ${record.locked_price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-3 text-right text-white font-black">
                                        ${record.predicted_price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </td>
                                    <td className="p-3 text-right">
                                        {record.actual_price ? (
                                            <span className={record.hit ? 'text-lime-400 font-black' : 'text-rose-400'}>
                                                ${record.actual_price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                            </span>
                                        ) : (
                                            <span className="text-yellow-400/50">PENDING</span>
                                        )}
                                    </td>
                                    <td className="p-3 text-right">
                                        {record.segment_variance ? (
                                            <span className={Math.abs(record.segment_variance - 100) < 30 ? 'text-emerald-400' : 'text-orange-400'}>
                                                {record.segment_variance.toFixed(2)}%
                                            </span>
                                        ) : '---'}
                                    </td>
                                    <td className="p-3 text-center">
                                        {record.hit === null ? (
                                            <Clock className="w-4 h-4 text-yellow-500/50 mx-auto animate-spin" />
                                        ) : record.hit ? (
                                            <CheckCircle className="w-4 h-4 text-lime-400 mx-auto shadow-[0_0_10px_rgba(163,230,53,0.3)]" />
                                        ) : (
                                            <XCircle className="w-4 h-4 text-rose-400 mx-auto" />
                                        )}
                                    </td>
                                    <td className="p-3 text-right text-slate-500">
                                        {record.confidence.toFixed(1)}%
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </main>

            <footer className="border-t border-white/5 bg-black/40 p-3 text-center">
                <div className="flex items-center justify-center gap-8 text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-emerald-400" />
                        SYNCED WITH SUPABASE CLUSTER
                    </div>
                    <div className="flex items-center gap-2">
                        <FileText className="w-3 h-3" />
                        TOTAL_AUDITED_SEGMENTS: {records.length}
                    </div>
                    <div>CALIBRATION_HASH: 0x{Math.random().toString(16).slice(2, 10).toUpperCase()}</div>
                </div>
            </footer>
        </div>
    );
};
