import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { CheckCircle2, XCircle, Clock } from 'lucide-react';

interface LedgerEntry {
  id: string;
  timestamp: string;
  timeframe: string;
  predicted: number;
  actual: number;
  deviation: number;
  accuracy: number;
  hit: boolean;
  beta: number;
}

export const HistoricalLedger = () => {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [stats, setStats] = useState({ hits: 0, misses: 0, accuracy: 0 });

  useEffect(() => {
    loadEntries();

    const channel = supabase
      .channel('ledger_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'historical_ledger'
        },
        (payload: any) => {
          const newEntry = payload.new as LedgerEntry;
          setEntries(prev => [newEntry, ...prev].slice(0, 20));
          updateStats(newEntry);
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, []);

  const loadEntries = async () => {
    const { data, error } = await supabase
      .from('historical_ledger')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(20);

    if (error) {
      console.error('Error loading ledger:', error);
      return;
    }

    if (data) {
      setEntries(data);
      calculateStats(data);
    }
  };

  const calculateStats = (data: LedgerEntry[]) => {
    const hits = data.filter(e => e.hit).length;
    const misses = data.length - hits;
    const accuracy = data.length > 0 ? (hits / data.length) * 100 : 0;
    setStats({ hits, misses, accuracy });
  };

  const updateStats = (newEntry: LedgerEntry) => {
    setStats(prev => {
      const total = prev.hits + prev.misses + 1;
      const hits = prev.hits + (newEntry.hit ? 1 : 0);
      const accuracy = (hits / total) * 100;
      return {
        hits,
        misses: total - hits,
        accuracy
      };
    });
  };

  return (
    <div className="bg-gradient-to-br from-[#0a0a0a]/95 to-[#050505]/95 backdrop-blur-[24px] border border-cyan-400/10 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_2px_rgba(0,245,255,0.1)]">
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-400/5 to-transparent rounded-2xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#FFD700]" />
            <h3 className="text-sm font-light tracking-[0.2em] uppercase text-gray-400">
              Historical Ledger
            </h3>
          </div>

          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00F5FF]" />
              <span className="text-sm text-[#00F5FF] font-light">{stats.hits}</span>
            </div>
            <div className="flex items-center gap-2">
              <XCircle className="w-4 h-4 text-red-400" />
              <span className="text-sm text-red-400 font-light">{stats.misses}</span>
            </div>
            <div className="text-sm text-[#FFD700] font-light">
              {stats.accuracy.toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="h-[1px] bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent mb-4" />

        <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
          <AnimatePresence mode="popLayout">
            {entries.map((entry, index) => (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, x: -20, height: 0 }}
                animate={{ opacity: 1, x: 0, height: 'auto' }}
                exit={{ opacity: 0, x: 20, height: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 400,
                  damping: 30,
                  delay: index * 0.03
                }}
                className="relative"
              >
                <div className={`
                  flex items-center justify-between p-3 rounded-lg
                  ${entry.hit
                    ? 'bg-gradient-to-r from-[#00F5FF]/10 to-transparent border border-[#00F5FF]/20'
                    : 'bg-gradient-to-r from-red-500/10 to-transparent border border-red-500/20'
                  }
                `}>
                  <div className="flex items-center gap-3">
                    {entry.hit ? (
                      <CheckCircle2 className="w-4 h-4 text-[#00F5FF]" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400" />
                    )}

                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500 uppercase tracking-wider">
                          {entry.timeframe}
                        </span>
                        <span className="text-[10px] text-gray-600">
                          β={entry.beta.toFixed(3)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <span>P: ${entry.predicted.toFixed(2)}</span>
                        <span className="text-gray-600">→</span>
                        <span>A: ${entry.actual.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <motion.span
                      className={`text-xs font-light ${entry.hit ? 'text-[#00F5FF]' : 'text-red-400'
                        }`}
                      animate={{
                        scale: [1, 1.1, 1]
                      }}
                      transition={{
                        duration: 0.5,
                        delay: index * 0.05
                      }}
                    >
                      {entry.deviation > 0 ? '+' : ''}{entry.deviation.toFixed(2)}%
                    </motion.span>
                    <span className="text-[10px] text-gray-600">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {entries.length === 0 && (
            <div className="text-center text-gray-600 text-sm py-8">
              Awaiting validation data...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
