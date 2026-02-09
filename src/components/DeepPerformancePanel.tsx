import { useEffect, useState, useRef } from 'react';
import { Brain, TrendingUp, TrendingDown, AlertTriangle, Zap, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { AgentConfig } from '../services/agentOrchestrator';

interface DeepPerformancePanelProps {
  phi?: number;
  status?: string;
  isCritical?: boolean;
}

interface TradeOpportunity {
  label: string;
  color: string;
  bg: string;
  confidence: number;
  reason: string;
  shouldExecute: boolean;
}

export const DeepPerformancePanel = ({ phi = 0, status = 'STABLE', isCritical = false }: DeepPerformancePanelProps) => {
  const [config, setConfig] = useState<AgentConfig | null>(null);
  const [recentWinRate, setRecentWinRate] = useState<number>(0);
  const [tradesToday, setTradesToday] = useState<number>(0);
  const mountedRef = useRef(true);

  const loadConfig = async () => {
    try {
      const { data, error } = await supabase
        .from('agent_config')
        .select('*')
        .eq('config_key', 'default')
        .maybeSingle();

      if (error) throw error;

      if (data && mountedRef.current) {
        setConfig({
          masterKillSwitch: data.master_kill_switch ?? false,
          deepAllocationPercent: data.deep_allocation_percent ?? 50,
          deepAutoPilot: data.deep_auto_pilot ?? false,
          totalPortfolioUsd: Number(data.total_portfolio_usd) || 100,
          deepAllocatedUsd: Number(data.deep_allocated_usd) || 50,
          deepPnlUsd: Number(data.deep_pnl_usd) || 0,
          deepTradesCount: data.deep_trades_count ?? 0,
          deepWins: data.deep_wins ?? 0,
          deepLosses: data.deep_losses ?? 0,
          deepWinRate: Number(data.deep_win_rate) || 0,
          hurstExponent: Number(data.hurst_exponent) || 0.5,
          vetoActive: data.veto_active ?? false,
          lastSyncPercent: Number(data.last_sync_percent) || 0,
          nanoStatus: data.nano_status ?? 'IDLE',
          midiStatus: data.midi_status ?? 'MONITORING',
          deepStatus: data.deep_status ?? 'STANDBY',
          beta: Number(data.beta) || 0.85,
          tau: Number(data.tau) || 1.0,
          sensitivity: Number(data.sensitivity) || 0.8,
          segmentWeight: Number(data.segment_weight) || 0.7,
          meanInfluence: Number(data.mean_influence) || 0.3,
        });
      }

      // Load recent trade stats for optimal frequency calculation
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const { data: trades } = await supabase
        .from('orbital_trades')
        .select('profit_loss, status')
        .gte('created_at', todayStart.toISOString())
        .eq('status', 'CLOSED');

      if (trades && mountedRef.current) {
        setTradesToday(trades.length);
        const wins = trades.filter((t: any) => Number(t.profit_loss) > 0).length;
        setRecentWinRate(trades.length > 0 ? (wins / trades.length) * 100 : 0);
      }

    } catch (err) {
      console.warn('Config load failed, using local defaults');
      if (mountedRef.current) {
        setConfig({
          masterKillSwitch: false, deepAllocationPercent: 50, deepAutoPilot: false,
          totalPortfolioUsd: 100, deepAllocatedUsd: 50, deepPnlUsd: 0,
          deepTradesCount: 0, deepWins: 0, deepLosses: 0, deepWinRate: 0,
          hurstExponent: 0.5, vetoActive: false, lastSyncPercent: 0,
          nanoStatus: 'IDLE', midiStatus: 'MONITORING', deepStatus: 'STANDBY',
          beta: 0.85, tau: 1.0, sensitivity: 0.8, segmentWeight: 0.7, meanInfluence: 0.3,
        });
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    loadConfig();

    // Subscribe to changes
    const channel = supabase
      .channel('config-sync')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'agent_config' }, loadConfig)
      .subscribe();

    const interval = setInterval(loadConfig, 10000); // Slower polling

    return () => {
      mountedRef.current = false;
      channel.unsubscribe();
      clearInterval(interval);
    };
  }, []);

  if (!config) {
    return (
      <div className="p-4 bg-white/5 animate-pulse rounded-xl text-[10px] text-slate-500 uppercase tracking-widest flex items-center gap-2">
        <Brain className="w-3 h-3" /> INITIALIZING_INTELLIGENCE_LAYER...
      </div>
    );
  }

  const pnlPercent = config.totalPortfolioUsd > 0 ? ((config.totalPortfolioUsd - 100) / 100) * 100 : 0;

  const getHurstStatus = (h: number) => {
    if (h >= 0.45 && h <= 0.55) return { label: 'Noise Zone', color: 'text-rose-400', bg: 'bg-rose-500/10' };
    if (h > 0.65) return { label: 'High Plasti', color: 'text-orange-400', bg: 'bg-orange-500/10' };
    return { label: 'Optimal', color: 'text-emerald-400', bg: 'bg-emerald-500/10' };
  };

  const hurst = getHurstStatus(config.hurstExponent);

  /**
   * INTELLIGENT TRADE DECISION ENGINE
   * 
   * This is the central logic that determines whether to enter/exit trades.
   * It's designed to maximize profit growth by finding the optimal trade frequency.
   * 
   * Key principles:
   * 1. AGGRESSIVE BUT SAFE: Enter trades when conditions are favorable, but always
   *    respect safety constraints (kill switch, veto, random market)
   * 
   * 2. ADAPTIVE THRESHOLDS: The phi thresholds adjust based on:
   *    - Beta (learned from performance) - higher beta = tighter entries
   *    - Win rate (recent performance) - higher win rate = more aggressive
   *    - Trade frequency (today's activity) - avoid overtrading
   * 
   * 3. OPTIMAL FREQUENCY: For rapid $100 growth, we want:
   *    - Minimum 3-5 trades per hour when conditions are good
   *    - Avoid trading in "noise zones" (Hurst 0.45-0.55)
   *    - Take advantage of mean-reversion patterns
   * 
   * 4. CONFIDENCE SCORING: Every decision has a confidence level that
   *    the Gemini AI can use for final verification
   */
  const getTradeDecision = (): TradeOpportunity => {
    // SAFETY FIRST: Kill switches and vetoes override everything
    if (config.masterKillSwitch) {
      return {
        label: 'HALT',
        color: 'text-rose-500',
        bg: 'bg-rose-500/20',
        confidence: 0,
        reason: 'Master kill switch active',
        shouldExecute: false
      };
    }

    if (config.vetoActive) {
      return {
        label: 'VETO',
        color: 'text-orange-500',
        bg: 'bg-orange-500/20',
        confidence: 0,
        reason: `MIDI veto: H=${config.hurstExponent.toFixed(3)}`,
        shouldExecute: false
      };
    }

    // MARKET REGIME CHECK: Don't trade in pure noise
    if (config.hurstExponent >= 0.45 && config.hurstExponent <= 0.55) {
      return {
        label: 'SKIP',
        color: 'text-orange-400',
        bg: 'bg-orange-500/10',
        confidence: 20,
        reason: 'Market noise zone detected',
        shouldExecute: false
      };
    }

    // ADAPTIVE THRESHOLDS based on learned parameters
    // Higher beta = more conservative (tighter thresholds)
    // Higher sensitivity = more responsive (lower thresholds)
    const beta = config.beta || 0.85;
    const sensitivity = config.sensitivity || 0.8;

    // Dynamic phi thresholds that adapt
    const entryThreshold = 0.001 * (1 - (beta - 0.8)) * sensitivity;  // ~0.001 baseline
    const exitThreshold = 0.0003 * sensitivity;                        // ~0.0003 baseline
    const tensionThreshold = 0.002 * (1 - (beta - 0.8));              // ~0.002 baseline

    // Win rate bonus: if we're doing well, be more aggressive
    const winRateMultiplier = recentWinRate > 70 ? 1.2 : (recentWinRate > 50 ? 1.0 : 0.8);

    // Trade frequency guard: avoid overtrading
    const tradesPerHour = tradesToday / Math.max(1, new Date().getHours());
    const frequencyPenalty = tradesPerHour > 10 ? 0.7 : 1.0;

    // Calculate base confidence from system sync
    let baseConfidence = Math.min(100, config.lastSyncPercent * winRateMultiplier * frequencyPenalty);

    // CRITICAL ENTRY: High phi + critical status = strong entry signal
    if (isCritical) {
      return {
        label: 'ENTRY',
        color: 'text-cyan-400',
        bg: 'bg-cyan-500/20',
        confidence: Math.min(95, baseConfidence + 15),
        reason: `Critical phi: ${(phi * 100).toFixed(3)}% | Target imminent`,
        shouldExecute: config.deepAutoPilot
      };
    }

    // HIGH TENSION: Price stretched far from mean, snap likely
    if (Math.abs(phi) > tensionThreshold) {
      return {
        label: 'PRIME',
        color: 'text-yellow-400',
        bg: 'bg-yellow-500/10',
        confidence: Math.min(85, baseConfidence + 10),
        reason: `High tension: ${(phi * 100).toFixed(3)}% | Snap expected`,
        shouldExecute: false // Wait for critical confirmation
      };
    }

    // ENTRY ZONE: Good opportunity for entry
    if (Math.abs(phi) > entryThreshold && config.lastSyncPercent >= 90) {
      return {
        label: 'READY',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10',
        confidence: Math.min(80, baseConfidence),
        reason: `Entry zone: Φ=${(phi * 100).toFixed(3)}% | Sync ${config.lastSyncPercent.toFixed(0)}%`,
        shouldExecute: config.deepAutoPilot && baseConfidence > 75
      };
    }

    // EXIT/WAIT: Near equilibrium, close positions or wait
    if (Math.abs(phi) < exitThreshold && status === 'STABLE') {
      return {
        label: 'EXIT',
        color: 'text-slate-400',
        bg: 'bg-slate-500/10',
        confidence: 50,
        reason: `Near equilibrium: Φ=${(phi * 100).toFixed(4)}%`,
        shouldExecute: false
      };
    }

    // DEFAULT: Monitoring
    return {
      label: 'HOLD',
      color: 'text-slate-500',
      bg: 'bg-slate-500/5',
      confidence: 40,
      reason: `Monitoring: Φ=${(phi * 100).toFixed(3)}%`,
      shouldExecute: false
    };
  };

  const trade = getTradeDecision();

  return (
    <div className="bg-[#0a0a0a] overflow-hidden rounded-xl border border-white/5 shadow-inner">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
        <div className="p-4">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">AI Managed Investment</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono tracking-tighter">${config.totalPortfolioUsd.toFixed(2)}</span>
            <span className={`text-xs font-black ${pnlPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {pnlPercent >= 0 ? '+' : ''}{pnlPercent.toFixed(2)}%
            </span>
          </div>
        </div>

        <div className="p-4 border-l-4 border-white/5">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">System Alignment</div>
          <div className="flex flex-col gap-2">
            <span className="text-2xl font-black text-white font-mono tracking-tighter">{config.lastSyncPercent.toFixed(1)}%</span>
            <div className="h-2.5 bg-white/5 rounded-full overflow-hidden border border-white/10">
              <div
                className={`h-full transition-all duration-300 ${config.lastSyncPercent >= 95 ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' :
                  config.lastSyncPercent >= 85 ? 'bg-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]' : 'bg-orange-500'
                  }`}
                style={{ width: `${config.lastSyncPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="p-4 border-l-4 border-white/5">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">Deep AI Status</div>
          <div className="flex items-center gap-2">
            <span className={`text-xl font-black text-emerald-400`}>{config.deepStatus}</span>
            {config.deepAutoPilot && <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">AUTO</span>}
          </div>
          <div className="text-[10px] text-slate-600 font-mono mt-0.5">
            β={config.beta?.toFixed(2)} τ={config.tau?.toFixed(2)}
          </div>
        </div>

        <div className="p-4 border-l-4 border-white/5">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">Realized P&L</div>
          <div className="flex items-center gap-2">
            <span className={`text-2xl font-black font-mono tracking-tighter ${config.deepPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              ${config.deepPnlUsd.toFixed(2)}
            </span>
            {config.deepPnlUsd >= 0 ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : <TrendingDown className="w-4 h-4 text-rose-400" />}
          </div>
        </div>

        <div className="p-4 border-l-4 border-white/5">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">Success Ratio</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono tracking-tighter">{config.deepWinRate.toFixed(0)}%</span>
            <span className="text-[10px] text-slate-600 font-black">{config.deepWins}W / {config.deepLosses}L</span>
          </div>
          <div className="text-[10px] text-slate-600 font-mono mt-0.5">
            Today: {tradesToday} trades
          </div>
        </div>

        <div className="p-4 border-l-4 border-white/5">
          <div className="text-[10px] text-slate-500 font-extrabold uppercase mb-1.5 opacity-70">Market State</div>
          <div className={`text-lg font-black ${hurst.color}`}>{hurst.label}</div>
          <div className="text-[10px] text-slate-600 font-mono">H = {config.hurstExponent.toFixed(3)}</div>
        </div>

        <div className={`p-4 border-l-4 border-white/5 transition-colors duration-500 ${trade.bg}`}>
          <div className="text-[10px] text-slate-400 font-extrabold uppercase mb-1.5 flex items-center gap-1 opacity-70">
            <Target className="w-3 h-3" />
            Trade Decision
          </div>
          <div className={`text-lg font-black tracking-widest ${trade.shouldExecute ? 'animate-pulse' : ''} ${trade.color}`}>
            {trade.label}
          </div>
          <div className="text-[10px] text-slate-600 font-mono mt-0.5 flex items-center gap-1">
            <Zap className="w-2.5 h-2.5" />
            {trade.confidence.toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Expanded reason section */}
      <div className="border-t border-white/5 px-4 py-2 bg-black/30">
        <div className="text-[10px] text-slate-500 font-mono">
          <span className="text-slate-400">DECISION_REASON:</span> {trade.reason}
        </div>
      </div>

      {(config.masterKillSwitch || config.vetoActive) && (
        <div className="bg-rose-500/10 border-t border-rose-500/20 px-4 py-1.5 flex items-center justify-center gap-2">
          <AlertTriangle className="w-3 h-3 text-rose-500" />
          <span className="text-[10px] font-black text-rose-500 uppercase tracking-widest">
            {config.masterKillSwitch ? 'MASTER KILL SWITCH ACTIVE' : `MIDI VETO ACTIVE: ${hurst.label}`}
          </span>
        </div>
      )}
    </div>
  );
};
