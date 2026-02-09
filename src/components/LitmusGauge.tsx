import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';

interface LitmusGaugeProps {
  phi: number;
  status: 'STABLE' | 'CRITICAL_SNAP_ZONE';
}

export const LitmusGauge = ({ phi, status }: LitmusGaugeProps) => {
  const phiPercent = Math.min(100, phi * 100);
  const isGold = phi >= 0.90;

  return (
    <motion.div
      className="relative bg-black/80 backdrop-blur-xl rounded-2xl p-4 border-2"
      style={{
        borderColor: isGold ? '#FFD700' : '#10B981',
        boxShadow: isGold ? '0 0 40px rgba(255, 215, 0, 0.6), 0 0 80px rgba(255, 215, 0, 0.3)' : '0 0 20px rgba(16, 185, 129, 0.3)'
      }}
      animate={isGold ? {
        boxShadow: [
          '0 0 40px rgba(255, 215, 0, 0.6), 0 0 80px rgba(255, 215, 0, 0.3)',
          '0 0 60px rgba(255, 215, 0, 0.8), 0 0 120px rgba(255, 215, 0, 0.5)',
          '0 0 40px rgba(255, 215, 0, 0.6), 0 0 80px rgba(255, 215, 0, 0.3)'
        ]
      } : {}}
      transition={{ duration: 2, repeat: Infinity }}
    >
      <div className="flex items-center gap-2 mb-3">
        <motion.div
          animate={isGold ? { rotate: 360 } : {}}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
        >
          <Zap className={`w-5 h-5 ${isGold ? 'text-yellow-400' : 'text-emerald-400'}`} />
        </motion.div>
        <h3 className={`text-lg font-black uppercase tracking-wider ${isGold ? 'text-yellow-400' : 'text-emerald-400'}`}>
          90% LITMUS GAUGE
        </h3>
      </div>

      <div className="relative h-24 bg-black rounded-xl overflow-hidden border-2 border-gray-700">
        <motion.div
          className="absolute inset-0 origin-left"
          style={{
            background: isGold
              ? 'linear-gradient(90deg, #FFD700, #FFA500, #FF8C00)'
              : 'linear-gradient(90deg, #10B981, #34D399, #6EE7B7)',
            width: `${phiPercent}%`
          }}
          animate={isGold ? {
            opacity: [0.9, 1, 0.9]
          } : {}}
          transition={{ duration: 1, repeat: Infinity }}
        />

        <div className="absolute inset-0 flex items-center justify-center z-10">
          <motion.div
            className="text-center"
            animate={status === 'CRITICAL_SNAP_ZONE' ? {
              scale: [1, 1.1, 1]
            } : {}}
            transition={{ duration: 0.5, repeat: Infinity }}
          >
            <div className={`text-5xl font-black ${isGold ? 'text-yellow-300' : 'text-white'}`}
              style={{ textShadow: '0 0 20px rgba(0,0,0,0.8)' }}
            >
              Φ = {phi.toFixed(3)}
            </div>
            <div className={`text-lg font-bold mt-1 ${isGold ? 'text-yellow-400' : 'text-gray-300'}`}
              style={{ textShadow: '0 0 10px rgba(0,0,0,0.8)' }}
            >
              {phiPercent.toFixed(1)}%
            </div>
          </motion.div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
      </div>

      {status === 'CRITICAL_SNAP_ZONE' && (
        <motion.div
          className="mt-3 bg-yellow-500/20 border-2 border-yellow-400 rounded-xl p-2"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <div className="flex items-center gap-2 justify-center">
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 0.5, repeat: Infinity }}
            >
              <Zap className="w-4 h-4 text-yellow-400" />
            </motion.div>
            <span className="text-sm font-black text-yellow-300 uppercase tracking-wider">
              CRITICAL SNAP ZONE
            </span>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};
