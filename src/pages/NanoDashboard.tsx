import { useState, useEffect, useMemo } from 'react';
import { TrendingUp, Zap, Target, Brain, Activity } from 'lucide-react';
import { useOrbitalEngine } from '../hooks/useOrbitalEngine';
import { OrbitalLogo } from '../components/OrbitalLogo';
import { TimeframePredictionCard } from '../components/TimeframePredictionCard';
import { PredictionHistoryGrid } from '../components/PredictionHistoryGrid';
import { DeepPerformancePanel } from '../components/DeepPerformancePanel';
import { Footer } from '../components/Footer';

export const NanoDashboard = () => {

  // 1. Get Engine Data with Fail-safe
  const engineData = useOrbitalEngine();
  const {
    price = 0,
    phi = 0,
    status = 'STABLE',
    accuracy = 0,
    stretch = 0,
    mean = 0,
    connected = false,
    tickCount = 0,
    timeframePredictions = {},
    timeframeHistories = {},
    avgConfidence = 0
  } = engineData || {};

  const [diagnostic, setDiagnostic] = useState('BOOT_SEQUENCE_OK');
  const isCritical = status === 'CRITICAL_SNAP_ZONE';

  // 2. Simplified Timeframe Config
  const timeframeConfig = useMemo(() => [
    { key: '1m', label: '1 MIN', color: '#06B6D4', seconds: 60 },
    { key: '5m', label: '5 MIN', color: '#84CC16', seconds: 300 },
    { key: '10m', label: '10 MIN', color: '#EAB308', seconds: 600 },
    { key: '30m', label: '30 MIN', color: '#F97316', seconds: 1800 },
    { key: '1h', label: '1 HOUR', color: '#EC4899', seconds: 3600 }
  ], []);

  // 3. Diagnostic Polling
  useEffect(() => {
    const diagInterval = setInterval(() => {
      if (!connected) {
        setDiagnostic('NODE_OFFLINE');
      } else {
        setDiagnostic((window as any).binance_diagnostic || 'SYNCING_PROTOCOL');
      }
    }, 1000);
    return () => clearInterval(diagInterval);
  }, [connected]);

  // 4. Sentiment logic
  const sentiment = useMemo(() => {
    if (isCritical) return { label: 'CRITICAL_SNAP', color: 'text-yellow-400', bg: 'bg-yellow-400', glow: 'shadow-[0_0_15px_rgba(250,204,21,0.5)]' };
    if (phi > 0.0005) return { label: 'UPWARD_TENSION', color: 'text-emerald-400', bg: 'bg-emerald-400', glow: 'shadow-[0_0_15px_rgba(52,211,153,0.5)]' };
    if (phi < -0.0005) return { label: 'DOWNWARD_TENSION', color: 'text-rose-400', bg: 'bg-rose-400', glow: 'shadow-[0_0_15px_rgba(251,113,133,0.5)]' };
    return { label: 'STABLE_ORBIT', color: 'text-cyan-400', bg: 'bg-cyan-400', glow: 'shadow-[0_0_15px_rgba(34,211,238,0.5)]' };
  }, [isCritical, phi]);

  return (
    <div className="min-h-screen bg-[#050505] text-white p-3 selection:bg-cyan-900 overflow-x-hidden flex flex-col">
      {/* Header Segment */}
      <header className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6 relative z-10">
        <div className="flex items-center gap-4">
          <OrbitalLogo size={48} intensity={0.5} />
          <div>
            <h1 className="text-2xl font-black tracking-[0.25em] bg-gradient-to-r from-cyan-400 to-pink-500 bg-clip-text text-transparent">
              ORBITAL AI
            </h1>
            <p className="text-[10px] font-bold text-slate-500 tracking-[0.49em] uppercase">HOROLOGY OF PRICE</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center">
          <div className="flex items-center gap-3 mb-1">
            <div className={`w-1.5 h-1.5 rounded-full ${sentiment.bg} ${sentiment.glow} animate-pulse`} />
            <span className={`text-[12px] font-black tracking-[0.2em] ${sentiment.color}`}>
              {sentiment.label} :: {((phi || 0) * 1000).toFixed(2)} Tension Units
            </span>
            <div className={`w-1.5 h-1.5 rounded-full ${sentiment.bg} ${sentiment.glow} animate-pulse`} />
          </div>
          <p className="text-[10px] font-bold text-white tracking-[0.6em] uppercase">REAL-TIME ELASTIC SNAP CALCULATION ENGINE</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[10px] text-slate-500 font-mono font-bold uppercase">Tick Sync</div>
            <div className="text-xs font-bold text-white font-mono">{tickCount.toLocaleString()}</div>
          </div>
          <div className={`px-3 py-1 rounded-full border ${connected ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-rose-500/30 bg-rose-500/5'}`}>
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-rose-500'} animate-pulse`} />
              <span className={`text-[10px] font-black ${connected ? 'text-emerald-500' : 'text-rose-500'}`}>
                {connected ? 'LIVE' : 'LINK_LOST'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Core */}
      <main className="flex-1 flex flex-col gap-4">
        {/* Top Intelligence Bar */}
        <section>
          <DeepPerformancePanel phi={phi} status={status} isCritical={isCritical} />
        </section>

        {/* Central Engine View */}
        <section className="grid grid-cols-1 lg:grid-cols-6 gap-4">
          {/* Price Node */}
          <div className={`lg:col-span-1 bg-white/[0.03] border-2 rounded-2xl p-5 flex flex-col justify-between transition-all duration-700 ${isCritical ? 'border-yellow-500 shadow-[0_0_50px_rgba(234,179,8,0.2)]' : 'border-white/5'}`}>
            <div>
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <span className="text-[10px] font-black text-cyan-400 tracking-[0.2em]">BTC_USDT</span>
              </div>
              <div className="py-2">
                <div className={`text-4xl font-black tracking-tighter tabular-nums ${isCritical ? 'text-yellow-400' : 'text-white'}`}>
                  {price > 0 ? `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'SYNCING...'}
                </div>
              </div>
            </div>
            <div className="space-y-2 mt-6">
              <div className="flex justify-between items-end border-b border-white/5 pb-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold">Mean</span>
                <span className="text-xs font-mono font-bold">${(mean || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-end border-b border-white/5 pb-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold">Stretch</span>
                <span className="text-xs font-mono font-bold text-orange-400">${(stretch || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          {/* Prediction Array */}
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {timeframeConfig.map(({ key, label, color, seconds }) => (
              <TimeframePredictionCard
                key={key}
                label={label}
                prediction={timeframePredictions[key]}
                currentPrice={price}
                color={color}
                seconds={seconds}
                history={timeframeHistories[key]}
              />
            ))}
          </div>
        </section>

        {/* Global Strategy Metrics */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Accuracy', value: `${accuracy.toFixed(1)}%`, icon: Target, color: 'text-pink-400' },
            { label: 'AI Confidence', value: `${avgConfidence.toFixed(1)}%`, icon: Brain, color: 'text-emerald-400' },
            { label: 'Analysis Density', value: tickCount.toLocaleString(), icon: Zap, color: 'text-cyan-400' },
            { label: 'Elastic Phase', value: isCritical ? 'SNAP' : 'ORBIT', icon: Activity, color: isCritical ? 'text-yellow-400' : 'text-emerald-400' }
          ].map((m, i) => (
            <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-4">
              <div className={`p-2 rounded-xl bg-white/5 ${m.color}`}>
                <m.icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{m.label}</p>
                <div className={`text-xl font-black ${m.color}`}>{m.value}</div>
              </div>
            </div>
          ))}
        </section>

        {/* Sentiment Grids */}
        <section className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {timeframeConfig.map(({ key, label, color }) => (
            <PredictionHistoryGrid
              key={`h-${key}`}
              history={timeframeHistories[key]}
              color={color}
              label={label}
            />
          ))}
        </section>
      </main>

      <Footer />

      {/* Low-Level Diagnostic Bar */}
      <div className="fixed bottom-0 left-0 right-0 h-10 bg-black/95 border-t border-white/10 px-6 flex items-center justify-between z-[9999] pointer-events-none">
        <div className="flex items-center gap-4">
          <div className={`w-2 h-2 rounded-full ${connected ? 'bg-cyan-500 shadow-[0_0_8px_#06b6d4]' : 'bg-rose-500'} animate-pulse`} />
          <span className={`text-[12px] font-mono ${connected ? 'text-cyan-400' : 'text-rose-500'} font-black uppercase tracking-[0.2em]`}>
            {diagnostic}
          </span>
        </div>
        <div className="flex gap-6 text-[11px] font-mono text-slate-500 uppercase font-black tracking-widest">
          <span>{new Date().toLocaleTimeString()}</span>
          <span>LATENCY_OPTIMIZED</span>
          <span>STATION: {window.location.host}</span>
        </div>
      </div>
    </div>
  );
};
