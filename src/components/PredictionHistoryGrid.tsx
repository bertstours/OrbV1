import { motion } from 'framer-motion';
import { useState } from 'react';
import { CheckCircle, XCircle, Clock } from 'lucide-react';
import { TimeframeHistory } from '../services/selfTrainEngine';
import { HistoryExplorerModal } from './HistoryExplorerModal';

interface PredictionHistoryGridProps {
  history: TimeframeHistory;
  color: string;
  label: string;
}

const formatTime = (isoString: string): string => {
  const date = new Date(isoString);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
};

export const PredictionHistoryGrid = ({ history, color, label }: PredictionHistoryGridProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!history || !history.records) {
    return (
      <div className="bg-black/40 rounded-lg p-2 border border-gray-800">
        <div className="flex items-center justify-between mb-2">
          <span
            className="text-[10px] font-bold uppercase underline cursor-pointer hover:opacity-80 transition-opacity decoration-slate-500/50 underline-offset-4"
            style={{ color }}
            onClick={() => setIsModalOpen(true)}
          >
            {label} History
          </span>
          <span className="text-[10px] font-bold text-gray-500 uppercase">Wait...</span>
        </div>
        <div className="text-center py-3 text-gray-600 text-[10px] uppercase font-bold">
          Syncing records...
        </div>
      </div>
    );
  }

  const recentRecords = history.records.slice(0, 5);

  if (recentRecords.length === 0) {
    return (
      <div className="bg-black/40 rounded-lg p-2 border border-gray-800">
        <div className="flex items-center justify-between mb-2">
          <span
            className="text-[10px] font-bold uppercase underline cursor-pointer hover:opacity-80 transition-opacity decoration-slate-500/50 underline-offset-4"
            style={{ color }}
            onClick={() => setIsModalOpen(true)}
          >
            {label} History
          </span>
          <span className="text-[10px] font-bold text-gray-500 uppercase">No data yet</span>
        </div>
        <div className="text-center py-3 text-gray-600 text-[10px] uppercase font-bold">
          Waiting for first prediction...
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="bg-black/40 rounded-lg p-2 border border-gray-800"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="flex items-center justify-between mb-2">
        <span
          className="text-[10px] font-bold uppercase underline cursor-pointer hover:opacity-80 transition-opacity decoration-slate-500/50 underline-offset-4"
          style={{ color }}
          onClick={() => setIsModalOpen(true)}
        >
          {label} History
        </span>
        <div className="flex items-center gap-2 text-[10px] font-bold">
          <span className="text-lime-400">{history.hits}H</span>
          <span className="text-red-400">{history.misses}M</span>
          <span className={history.accuracy >= 90 ? 'text-lime-400' : history.accuracy >= 70 ? 'text-yellow-400' : 'text-red-400'}>
            {history.accuracy.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-gray-500 border-b border-gray-800">
              <th className="text-left py-1 px-1">Time</th>
              <th className="text-right py-1 px-1">Pred</th>
              <th className="text-right py-1 px-1">Actual</th>
              <th className="text-right py-1 px-1">Var</th>
              <th className="text-center py-1 px-1">Result</th>
            </tr>
          </thead>
          <tbody>
            {recentRecords.map((record) => {
              const isPending = record.validated_at === null;
              const isHit = record.hit === true;
              const isMiss = record.hit === false;

              return (
                <motion.tr
                  key={record.id}
                  className="border-b border-gray-900"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                >
                  <td className="py-1 px-1 text-gray-400 font-mono">
                    {formatTime(record.locked_at)}
                  </td>
                  <td className="py-1 px-1 text-right font-mono text-white">
                    ${record.predicted_price.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-1 px-1 text-right font-mono">
                    {isPending ? (
                      <span className="text-yellow-400">---</span>
                    ) : (
                      <span className={isHit ? 'text-lime-400' : 'text-red-400'}>
                        ${record.actual_price?.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </span>
                    )}
                  </td>
                  <td className="py-1 px-1 text-right font-mono">
                    {isPending ? (
                      <span className="text-gray-600">---</span>
                    ) : (
                      <span className={
                        Math.abs(record.segment_variance || 0) < 10 ? 'text-lime-400' :
                          Math.abs(record.segment_variance || 0) < 50 ? 'text-yellow-400' : 'text-red-400'
                      }>
                        {record.segment_variance && record.segment_variance >= 0 ? '+' : ''}
                        {record.segment_variance?.toFixed(2)}
                      </span>
                    )}
                  </td>
                  <td className="py-1 px-1 text-center">
                    {isPending ? (
                      <Clock className="w-3 h-3 text-yellow-400 inline animate-spin" />
                    ) : isHit ? (
                      <CheckCircle className="w-3 h-3 text-lime-400 inline" />
                    ) : isMiss ? (
                      <XCircle className="w-3 h-3 text-red-400 inline" />
                    ) : null}
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {history.accuracy > 0 && (
        <div className="mt-2 pt-2 border-t border-gray-800">
          <div className="flex items-center justify-between text-[13px] font-bold">
            <span className="text-gray-500 uppercase">Avg Segment Capture:</span>
            <span className="text-cyan-400">
              {(() => {
                const totalVar = history.records.reduce((acc, r) => acc + (r.segment_variance || 0), 0);
                return (totalVar / (history.records.length || 1)).toFixed(1);
              })()}%
            </span>
          </div>
        </div>
      )}

      <HistoryExplorerModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        label={label}
        history={history}
        color={color}
      />
    </motion.div>
  );
};
