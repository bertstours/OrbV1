import { motion } from 'framer-motion';

interface OrbitalLogoProps {
  size?: number;
  intensity?: number;
}

export const OrbitalLogo = ({
  size = 48,
  intensity = 0.5
}: OrbitalLogoProps) => {
  const cyan = '#06B6D4';
  const lime = '#84CC16';
  const pink = '#EC4899';

  const rotationSpeed = 8 - (intensity * 4);
  const pulseScale = 1 + (intensity * 0.2);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <motion.svg
        viewBox="0 0 100 100"
        className="w-full h-full"
        style={{ filter: `drop-shadow(0 0 ${6 + intensity * 6}px rgba(6, 182, 212, 0.5))` }}
      >
        <defs>
          <linearGradient id="ringGradient1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={cyan} />
            <stop offset="50%" stopColor={lime} />
            <stop offset="100%" stopColor={pink} />
          </linearGradient>
          <linearGradient id="ringGradient2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={pink} />
            <stop offset="50%" stopColor={lime} />
            <stop offset="100%" stopColor={cyan} />
          </linearGradient>
          <radialGradient id="coreGradient" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={lime} />
            <stop offset="50%" stopColor={cyan} />
            <stop offset="100%" stopColor={pink} />
          </radialGradient>
        </defs>

        <motion.circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="url(#ringGradient1)"
          strokeWidth="2"
          strokeDasharray="6 3"
          animate={{ rotate: 360 }}
          transition={{ duration: rotationSpeed, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '50px 50px' }}
        />

        <motion.circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke="url(#ringGradient2)"
          strokeWidth="1.5"
          opacity={0.7}
          animate={{ rotate: -360 }}
          transition={{ duration: rotationSpeed * 0.7, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '50px 50px' }}
        />

        <motion.ellipse
          cx="50"
          cy="50"
          rx="40"
          ry="18"
          fill="none"
          stroke={lime}
          strokeWidth="1"
          opacity={0.5}
          animate={{ rotate: 360 }}
          transition={{ duration: rotationSpeed * 1.3, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '50px 50px' }}
        />

        <motion.circle
          cx="50"
          cy="50"
          r="14"
          fill="url(#coreGradient)"
          animate={{
            scale: [1, pulseScale, 1],
            opacity: [0.85, 1, 0.85]
          }}
          transition={{ duration: 2 - (intensity * 0.5), repeat: Infinity }}
          style={{ transformOrigin: '50px 50px' }}
        />

        <motion.circle
          cx="50"
          cy="6"
          r="3"
          fill={cyan}
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1, repeat: Infinity }}
        />

        <motion.circle
          cx="50"
          cy="94"
          r="2.5"
          fill={pink}
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: 0.2 }}
        />

        <motion.circle
          cx="6"
          cy="50"
          r="2.5"
          fill={lime}
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: 0.4 }}
        />

        <motion.circle
          cx="94"
          cy="50"
          r="2.5"
          fill={cyan}
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1, repeat: Infinity, delay: 0.6 }}
        />
      </motion.svg>
    </div>
  );
};
