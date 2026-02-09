import { useEffect, useState, useRef } from 'react';

interface MechanicalCounterProps {
  value: number;
  label: string;
  decimals?: number;
  className?: string;
}

export const MechanicalCounter = ({ value, label, decimals = 2, className = '' }: MechanicalCounterProps) => {
  const [displayValue, setDisplayValue] = useState(value);
  const [isAnimating, setIsAnimating] = useState(false);
  const prevValueRef = useRef(value);

  useEffect(() => {
    if (Math.abs(value - prevValueRef.current) > 0.01) {
      setIsAnimating(true);

      const animationDuration = 600;
      const steps = 20;
      const stepDuration = animationDuration / steps;
      const diff = value - prevValueRef.current;
      const stepValue = diff / steps;

      let currentStep = 0;

      const interval = setInterval(() => {
        currentStep++;
        const newValue = prevValueRef.current + (stepValue * currentStep);

        const jitter = (Math.random() - 0.5) * Math.abs(diff) * 0.1;
        setDisplayValue(newValue + jitter);

        if (currentStep >= steps) {
          clearInterval(interval);
          setDisplayValue(value);
          setIsAnimating(false);
          prevValueRef.current = value;
        }
      }, stepDuration);

      return () => clearInterval(interval);
    }
  }, [value]);

  const formattedValue = displayValue.toFixed(decimals);
  const digits = formattedValue.split('');

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div className="text-xs font-light tracking-widest mb-2 text-cyan-400/60 uppercase">
        {label}
      </div>
      <div className="flex gap-1 items-center">
        {digits.map((digit, idx) => (
          <div
            key={idx}
            className={`
              ${digit === '.' ? 'w-2' : 'w-7 h-10'}
              flex items-center justify-center
              ${digit !== '.' ? 'bg-gradient-to-b from-[#0a0a0a] to-[#050505]' : ''}
              ${digit !== '.' ? 'border border-cyan-400/20' : ''}
              ${digit !== '.' ? 'shadow-[inset_0_1px_2px_rgba(0,245,255,0.1)]' : ''}
              ${isAnimating ? 'animate-bounce' : ''}
              transition-all duration-150
              font-mono text-lg
              ${digit === '.' ? 'text-gold-500' : 'text-cyan-400'}
              relative
              overflow-hidden
            `}
            style={{
              animationDelay: `${idx * 50}ms`,
              animationDuration: '0.3s'
            }}
          >
            {digit !== '.' && (
              <div className="absolute inset-0 bg-gradient-to-b from-cyan-400/5 to-transparent" />
            )}
            <span className={`relative z-10 ${isAnimating ? 'filter blur-[0.5px]' : ''}`}>
              {digit}
            </span>
            {digit !== '.' && isAnimating && (
              <div
                className="absolute inset-0 bg-cyan-400/20 animate-pulse"
                style={{ animationDuration: '0.2s' }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
