import { motion, useSpring } from 'framer-motion';
import { useEffect, useState } from 'react';

interface LuxurySlotWheelProps {
  label: string;
  livePrice: number;
  predictedPrice: number;
  isGoldBloom?: boolean;
}

export const LuxurySlotWheel = ({
  label,
  livePrice,
  predictedPrice,
  isGoldBloom = false
}: LuxurySlotWheelProps) => {
  const [displayLive, setDisplayLive] = useState(livePrice);
  const [displayPredicted, setDisplayPredicted] = useState(predictedPrice);

  const liveSpring = useSpring(livePrice, {
    stiffness: 50,
    damping: 15,
    mass: 2
  });

  const predictedSpring = useSpring(predictedPrice, {
    stiffness: 60,
    damping: 18,
    mass: 1.8
  });

  useEffect(() => {
    liveSpring.set(livePrice);
    const unsubscribe = liveSpring.on('change', (latest) => {
      setDisplayLive(latest);
    });
    return unsubscribe;
  }, [livePrice, liveSpring]);

  useEffect(() => {
    predictedSpring.set(predictedPrice);
    const unsubscribe = predictedSpring.on('change', (latest) => {
      setDisplayPredicted(latest);
    });
    return unsubscribe;
  }, [predictedPrice, predictedSpring]);

  const deviation = ((predictedPrice - livePrice) / livePrice) * 100;
  const deviationColor = deviation > 0 ? '#00F5FF' : deviation < 0 ? '#FF4444' : '#FFD700';

  return (
    <motion.div
      className="relative"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
    >
      <div className="relative bg-gradient-to-br from-[#0a0a0a]/95 to-[#050505]/95 backdrop-blur-[24px] border border-cyan-400/10 rounded-xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_2px_rgba(0,245,255,0.1)]">
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-400/5 to-transparent rounded-xl pointer-events-none" />

        {isGoldBloom && (
          <motion.div
            className="absolute inset-0 bg-gradient-radial from-[#FFD700]/20 to-transparent rounded-xl pointer-events-none"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{
              opacity: [0, 1, 0],
              scale: [0.8, 1.2, 1]
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
        )}

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="text-xs font-light tracking-[0.2em] uppercase text-cyan-400/60">
              {label}
            </div>
            <motion.div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: deviationColor }}
              animate={{
                boxShadow: [
                  `0 0 8px ${deviationColor}40`,
                  `0 0 16px ${deviationColor}80`,
                  `0 0 8px ${deviationColor}40`
                ]
              }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="text-[10px] text-gray-600 uppercase tracking-widest">Live</span>
              <div className="flex-1 flex items-center gap-1">
                {displayLive.toFixed(2).split('').map((char, idx) => (
                  <motion.div
                    key={`live-${idx}-${char}`}
                    className={`
                      ${char === '.' ? 'w-2' : 'w-6 h-8'}
                      flex items-center justify-center
                      ${char !== '.' ? 'bg-gradient-to-b from-[#0d0d0d] to-[#060606]' : ''}
                      ${char !== '.' ? 'border border-cyan-400/20' : ''}
                      ${char !== '.' ? 'shadow-[inset_0_1px_1px_rgba(0,245,255,0.15)]' : ''}
                      rounded-sm
                      font-mono text-sm
                      ${char === '.' ? 'text-cyan-400' : 'text-cyan-300'}
                      relative
                      overflow-hidden
                    `}
                    initial={{ rotateX: 90, opacity: 0 }}
                    animate={{ rotateX: 0, opacity: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 300,
                      damping: 20,
                      delay: idx * 0.02
                    }}
                  >
                    {char !== '.' && (
                      <div className="absolute inset-0 bg-gradient-to-b from-cyan-400/10 to-transparent pointer-events-none" />
                    )}
                    <motion.span
                      className="relative z-10"
                      animate={{
                        y: [0, -1, 0]
                      }}
                      transition={{
                        duration: 0.3,
                        repeat: Infinity,
                        repeatDelay: 3,
                        delay: idx * 0.05
                      }}
                    >
                      {char}
                    </motion.span>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="h-[1px] bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent" />

            <div className="flex items-baseline gap-2">
              <span className="text-[10px] text-gray-600 uppercase tracking-widest">Pred</span>
              <div className="flex-1 flex items-center gap-1">
                {displayPredicted.toFixed(2).split('').map((char, idx) => (
                  <motion.div
                    key={`pred-${idx}-${char}`}
                    className={`
                      ${char === '.' ? 'w-2' : 'w-6 h-8'}
                      flex items-center justify-center
                      ${char !== '.' ? 'bg-gradient-to-b from-[#1a1200] to-[#0a0600]' : ''}
                      ${char !== '.' ? 'border border-[#FFD700]/20' : ''}
                      ${char !== '.' ? 'shadow-[inset_0_1px_1px_rgba(255,215,0,0.15)]' : ''}
                      rounded-sm
                      font-mono text-sm
                      ${char === '.' ? 'text-[#FFD700]' : 'text-[#FFD700]/90'}
                      relative
                      overflow-hidden
                    `}
                    initial={{ rotateX: -90, opacity: 0 }}
                    animate={{ rotateX: 0, opacity: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 280,
                      damping: 22,
                      delay: idx * 0.02
                    }}
                  >
                    {char !== '.' && (
                      <div className="absolute inset-0 bg-gradient-to-b from-[#FFD700]/10 to-transparent pointer-events-none" />
                    )}
                    <motion.span
                      className="relative z-10"
                      animate={{
                        y: [0, -1, 0]
                      }}
                      transition={{
                        duration: 0.35,
                        repeat: Infinity,
                        repeatDelay: 2.5,
                        delay: idx * 0.05
                      }}
                    >
                      {char}
                    </motion.span>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[9px] text-gray-600 uppercase tracking-widest">Δ</span>
              <motion.span
                className="text-xs font-light"
                style={{ color: deviationColor }}
                animate={{
                  scale: [1, 1.05, 1]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity
                }}
              >
                {deviation > 0 ? '+' : ''}{deviation.toFixed(3)}%
              </motion.span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-0 right-0 w-20 h-20 bg-gradient-radial from-cyan-400/5 to-transparent blur-xl pointer-events-none" />
      </div>
    </motion.div>
  );
};
