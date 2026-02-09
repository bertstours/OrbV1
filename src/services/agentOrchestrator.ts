import { supabase } from '../lib/supabase';
import { deepAnalysisEngine } from './deepLayer';
import { geminiService } from './geminiService';
import { autonomousThinkingUnit } from './autonomousThinkingUnit';
import { governanceEngine, DecisionResult } from './governanceEngine';
import { layerBus } from './layerBus';
import { adaptiveSegmentManager } from './adaptiveSegmentManager';
import { multiAssetWebSocket } from './multiAssetWebSocket';
import { selfTrainEngine } from './selfTrainEngine';

export interface AgentConfig {
  masterKillSwitch: boolean;
  deepAllocationPercent: number;
  deepAutoPilot: boolean;
  totalPortfolioUsd: number;
  deepAllocatedUsd: number;
  deepPnlUsd: number;
  deepTradesCount: number;
  deepWins: number;
  deepLosses: number;
  deepWinRate: number;
  hurstExponent: number;
  vetoActive: boolean;
  lastSyncPercent: number;
  nanoStatus: string;
  midiStatus: string;
  deepStatus: string;
  beta: number;
  tau: number;
  sensitivity: number;
  segmentWeight: number; // Weight of segment capture ratio
  meanInfluence: number; // Influence of mean reversion in targeting
}

export interface AgentAction {
  id: number;
  timestamp: string;
  agentType: 'NANO' | 'MIDI' | 'DEEP' | 'SYSTEM';
  actionTaken: string;
  details: Record<string, unknown>;
}

export interface OrbitalTrade {
  id: string;
  entryTime: string;
  exitTime?: string;
  pair: string;
  entryPrice: number;
  targetPrice?: number;
  exitPrice?: number;
  direction: 'LONG' | 'SHORT';
  status: 'OPEN' | 'CLOSED' | 'VETOED' | 'VOID';
  veracityScore: number;
  profitLoss: number;
  positionSize: number;
  triggeredBy: string;
  vetoReason?: string;
  details?: any;
}

class AgentOrchestrator {
  private config: AgentConfig | null = null;
  private priceBuffer: number[] = [];
  private readonly HURST_WINDOW = 50;
  private lastHurstCalc = 0;
  private readonly HURST_INTERVAL = 5000;
  private nodeRole: 'FEEDER' | 'EXECUTIVE' | 'HYBRID' = 'HYBRID';

  constructor() {
    this.initNodeRole();
    this.initializeServices();
  }

  private initNodeRole() {
    try {
      const savedRole = localStorage.getItem('ORBITAL_NODE_ROLE');
      if (savedRole === 'FEEDER' || savedRole === 'EXECUTIVE' || savedRole === 'HYBRID') {
        this.nodeRole = savedRole;
      }
    } catch (e) {
      console.warn('[Orchestrator] LocalStorage access denied, defaulting to HYBRID role.');
    }
  }

  public setNodeRole(role: 'FEEDER' | 'EXECUTIVE' | 'HYBRID') {
    this.nodeRole = role;
    try {
      localStorage.setItem('ORBITAL_NODE_ROLE', role);
    } catch (e) { }
    console.log(`[Orchestrator] Node Role updated to: ${role}`);
  }

  public getNodeRole() {
    return this.nodeRole;
  }

  async toggleAutoPilot(active: boolean): Promise<void> {
    try {
      await supabase
        .from('agent_config')
        .update({ deep_auto_pilot: active })
        .eq('config_key', 'default');

      if (this.config) {
        this.config.deepAutoPilot = active;
      }

      await this.logAction('SYSTEM', 'AUTOPILOT_TOGGLE', { active });
    } catch (err) {
      console.error('[Orchestrator] Toggle autopilot failed:', err);
    }
  }

  private async initializeServices() {
    try {
      // 0. Load Strategic Brain priority
      try {
        const { data: brainControl } = await supabase
          .from('system_controls')
          .select('metadata')
          .eq('control_name', 'ACTIVE_BRAIN')
          .maybeSingle();

        if (brainControl?.metadata?.brainId) {
          await governanceEngine.setBrain(brainControl.metadata.brainId);
        }
      } catch (err) {
        console.warn('[Orchestrator] Failed to fetch brain priority, defaulting to Gemini.');
      }

      // Initialize Gemini first (independently caught)
      try {
        await geminiService.initialize();

        geminiService.onAutoTune(async (params, reason) => {
          console.log(`[DEEP] AUTO-TUNING TRIGGERED: ${reason}`);
          await this.applyAutoTune(params, reason);
        });

        // Subscribe to Gemini Commands via LayerBus
        layerBus.subscribe('GEMINI', async (msg) => {
          if (msg.type === 'COMMAND' && msg.action) {
            console.log('[Orchestrator] Received Gemini Command:', msg.action, msg.payload);

            if (msg.action === 'UPDATE_PARAM') {
              await this.applyAutoTune(msg.payload, msg.payload.reason);
            } else if (msg.action === 'ADJUST_SEGMENT') {
              await adaptiveSegmentManager.adjustSegment(
                msg.payload.timeframe,
                50,
                0.5, // dummy variance
                msg.payload.action as any
              );
            }
          }
        });
      } catch (geminiErr) {
        console.error('[AgentOrchestrator] Gemini Service failed to initialize:', geminiErr);
        // Continue with other services even if Gemini fails
      }

      // Initialize Governance Engine (depends on Gemini state, but should handle failure)
      await governanceEngine.initialize();

      // Start Autonomous Trader only on EXECUTIVE or HYBRID nodes
      const { autoTrader } = await import('./autoTrader');
      if (this.nodeRole !== 'FEEDER') {
        autoTrader.start();
      }

      console.log('[AgentOrchestrator] Core AI services initialized');
      console.log('[AgentOrchestrator] Governance Engine: ACTIVE');

      // 5. GLOBAL PRICE FEED SUBSCRIPTION (Crucial for headless operation)
      multiAssetWebSocket.subscribe('BTC', 'BTCUSDT', (price) => {
        // Feed the local engine
        selfTrainEngine.addTick(price);
        this.priceBuffer.push(price);
        if (this.priceBuffer.length > 1000) this.priceBuffer.shift();
      });

      // EXECUTIVE/HYBRID nodes handle strategy and the main decision loop
      if (this.nodeRole !== 'FEEDER') {
        autonomousThinkingUnit.start();
        this.runLoop();
      }
    } catch (err) {
      console.error('[AgentOrchestrator] Critical service initialization failed:', err);
    }
  }

  private async runLoop() {
    setInterval(async () => {
      try {
        const config = await this.loadConfig();
        if (config.masterKillSwitch) return;

        // Background orchestration items could go here
        // like periodic Hurst recalculation or syncing prices
      } catch (err) {
        console.error('[Orchestrator] Loop Error:', err);
      }
    }, 10000);
  }

  private async applyAutoTune(params: { beta?: number; tau?: number; sensitivity?: number }, reason: string) {
    const updates: { [key: string]: any } = {};

    if (params.beta !== undefined) {
      updates.beta = Math.max(0.1, Math.min(1.0, params.beta));
      console.log(`[DEEP] RE-TUNING SYSTEM: Adjusting Beta to ${updates.beta}`);
    }
    if (params.tau !== undefined) {
      updates.tau = Math.max(0.5, Math.min(1.0, params.tau));
      console.log(`[DEEP] RE-TUNING SYSTEM: Adjusting Tau to ${updates.tau}`);
    }
    if (params.sensitivity !== undefined) {
      updates.sensitivity = Math.max(0.5, Math.min(1.0, params.sensitivity));
      console.log(`[DEEP] RE-TUNING SYSTEM: Adjusting Sensitivity to ${updates.sensitivity}`);
    }

    if (Object.keys(updates).length > 0) {
      updates.last_updated_at = new Date().toISOString();
      updates.updated_by = 'DEEP';

      await supabase
        .from('agent_config')
        .update(updates)
        .eq('config_key', 'default');

      await this.logAction('DEEP', 'ADMIN_TUNE', {
        auto_tuned: true,
        parameters: params,
        reason
      });
    }
  }


  async updateConfig(params: Partial<AgentConfig>): Promise<void> {
    const config = await this.loadConfig();
    const updates: { [key: string]: any } = {};

    if (params.beta !== undefined) updates.beta = params.beta;
    if (params.tau !== undefined) updates.tau = params.tau;
    if (params.sensitivity !== undefined) updates.sensitivity = params.sensitivity;
    if (params.segmentWeight !== undefined) updates.segment_weight = params.segmentWeight;
    if (params.meanInfluence !== undefined) updates.mean_influence = params.meanInfluence;

    if (Object.keys(updates).length > 0) {
      await supabase
        .from('agent_config')
        .update(updates)
        .eq('config_key', 'default');

      this.config = { ...config, ...params };
    }
  }

  async loadConfig(): Promise<AgentConfig> {
    const { data, error } = await supabase
      .from('agent_config')
      .select('*')
      .eq('config_key', 'default')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      const { data: newConfig, error: insertError } = await supabase
        .from('agent_config')
        .insert({ config_key: 'default' })
        .select()
        .single();

      if (insertError) throw insertError;
      return this.mapConfig(newConfig);
    }

    this.config = this.mapConfig(data);
    return this.config;
  }

  private mapConfig(data: Record<string, unknown>): AgentConfig {
    return {
      masterKillSwitch: data.master_kill_switch as boolean,
      deepAllocationPercent: data.deep_allocation_percent as number,
      deepAutoPilot: data.deep_auto_pilot as boolean,
      totalPortfolioUsd: Number(data.total_portfolio_usd),
      deepAllocatedUsd: Number(data.deep_allocated_usd),
      deepPnlUsd: Number(data.deep_pnl_usd),
      deepTradesCount: data.deep_trades_count as number,
      deepWins: data.deep_wins as number,
      deepLosses: data.deep_losses as number,
      deepWinRate: Number(data.deep_win_rate),
      hurstExponent: Number(data.hurst_exponent),
      vetoActive: data.veto_active as boolean,
      lastSyncPercent: Number(data.last_sync_percent),
      nanoStatus: data.nano_status as string,
      midiStatus: data.midi_status as string,
      deepStatus: data.deep_status as string,
      beta: Number(data.beta),
      tau: Number(data.tau),
      sensitivity: Number(data.sensitivity),
      segmentWeight: Number(data.segment_weight) || 0.7,
      meanInfluence: Number(data.mean_influence) || 0.3,
    };
  }

  calculateHurstExponent(prices: number[]): number {
    if (prices.length < 20) return 0.5;

    const n = prices.length;
    const returns: number[] = [];
    for (let i = 1; i < n; i++) {
      returns.push(Math.log(prices[i] / prices[i - 1]));
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const deviations = returns.map(r => r - mean);

    let cumSum = 0;
    const cumDeviations: number[] = [];
    for (const d of deviations) {
      cumSum += d;
      cumDeviations.push(cumSum);
    }

    const R = Math.max(...cumDeviations) - Math.min(...cumDeviations);
    const S = Math.sqrt(deviations.reduce((sum, d) => sum + d * d, 0) / deviations.length);

    if (S === 0) return 0.5;

    const RS = R / S;
    const H = Math.log(RS) / Math.log(n);

    return Math.max(0, Math.min(1, H));
  }

  async updateHurst(currentPrice: number): Promise<{ hurst: number; shouldVeto: boolean; reason?: string }> {
    this.priceBuffer.push(currentPrice);
    if (this.priceBuffer.length > this.HURST_WINDOW) {
      this.priceBuffer.shift();
    }

    const now = Date.now();
    if (now - this.lastHurstCalc < this.HURST_INTERVAL) {
      return { hurst: this.config?.hurstExponent || 0.5, shouldVeto: this.config?.vetoActive || false };
    }

    this.lastHurstCalc = now;
    const H = this.calculateHurstExponent(this.priceBuffer);

    let shouldVeto = false;
    let reason: string | undefined;

    if (H >= 0.45 && H <= 0.55) {
      shouldVeto = true;
      reason = `Random Walk Detected (H=${H.toFixed(3)})`;
    } else if (H > 0.65) {
      shouldVeto = true;
      reason = `High Plasticity/Dangerous Trend (H=${H.toFixed(3)})`;
    }

    await supabase
      .from('agent_config')
      .update({
        hurst_exponent: H,
        veto_active: shouldVeto,
        midi_status: shouldVeto ? 'VETO_ACTIVE' : 'MONITORING',
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    if (shouldVeto) {
      await this.logAction('MIDI', 'VETO', { hurst: H, reason });
    } else {
      await this.logAction('MIDI', 'HURST_UPDATE', { hurst: H, status: 'safe' });
    }

    return { hurst: H, shouldVeto, reason };
  }

  /**
   * Check if trade can be opened using the Governance Engine
   * This enforces the authority hierarchy: USER > GEMINI > MIDI > DEEP > NANO
   */
  async canOpenTrade(
    syncPercent: number,
    entryPrice?: number,
    targetPrice?: number,
    direction?: 'LONG' | 'SHORT',
    assetSymbol: string = 'BTC'
  ): Promise<{ allowed: boolean; reason?: string; decision?: DecisionResult }> {
    const config = await this.loadConfig();

    // Quick fund check (doesn't need governance)
    const availableFunds = config.deepAutoPilot
      ? config.deepAllocatedUsd
      : config.totalPortfolioUsd;

    if (availableFunds < 10) {
      return { allowed: false, reason: 'Insufficient funds' };
    }

    // Use Governance Engine for full authority check
    if (entryPrice && targetPrice && direction) {
      const decision = await governanceEngine.canOpenTrade(
        assetSymbol,
        entryPrice,
        targetPrice,
        direction,
        syncPercent,
        config.hurstExponent,
        config.deepWinRate,
        config.beta,
        config.tau
      );

      return {
        allowed: decision.approved,
        reason: decision.reason,
        decision
      };
    }

    // Legacy check for backwards compatibility
    if (config.masterKillSwitch) {
      return { allowed: false, reason: 'Master Kill Switch Active' };
    }

    if (config.vetoActive) {
      return { allowed: false, reason: `MIDI Veto: H=${config.hurstExponent.toFixed(3)}` };
    }

    if (syncPercent < 75) {
      return { allowed: false, reason: `Sync too low: ${syncPercent.toFixed(1)}%` };
    }

    return { allowed: true };
  }

  async openTrade(
    entryPrice: number,
    targetPrice: number,
    direction: 'LONG' | 'SHORT',
    syncPercent: number,
    assetSymbol: string = 'BTC',
    timeframe: string = '1m'
  ): Promise<OrbitalTrade | null> {
    const canOpen = await this.canOpenTrade(syncPercent);
    if (!canOpen.allowed) {
      await this.logAction('NANO', 'VETO', { reason: canOpen.reason, entryPrice, targetPrice });
      return null;
    }

    let veracityClearance = null;
    let reasoning_path: Record<string, unknown> = {};
    let veracity_confidence_score = 0.5;

    // Use the active strategic brain defined in Governance
    const activeBrain = governanceEngine.getActiveBrain();

    if (activeBrain) {
      try {
        const { data: recentTrades } = await supabase
          .from('orbital_trades')
          .select('profit_loss, veracity_score, status')
          .eq('asset_symbol', assetSymbol)
          .order('created_at', { ascending: false })
          .limit(50);

        const config = await this.loadConfig();

        veracityClearance = await activeBrain.generateVeracityClearance({
          asset_symbol: assetSymbol,
          entry_price: entryPrice,
          target_price: targetPrice,
          direction,
          veracity_score: syncPercent / 100,
          current_beta: config.beta,
          current_tau: config.tau,
          recent_win_rate: config.deepWinRate,
          last_50_trades: (recentTrades || []).map((t: { profit_loss: number; veracity_score: number; status: string }) => ({
            profit_loss: Number(t.profit_loss),
            veracity_score: Number(t.veracity_score),
            status: t.status
          }))
        });

        if (veracityClearance) {
          reasoning_path = veracityClearance.reasoning_path;
          veracity_confidence_score = veracityClearance.veracity_confidence_score;

          if (!veracityClearance.clearance_granted) {
            console.log('[DEEP] Veracity clearance DENIED');
            await this.logAction('DEEP', 'VETO', {
              reason: 'Low veracity confidence',
              confidence: veracity_confidence_score,
              entryPrice,
              targetPrice
            });
            return null;
          }

          console.log(`[DEEP] Veracity clearance GRANTED (confidence: ${(veracity_confidence_score * 100).toFixed(1)}%)`);
        }
      } catch (err) {
        console.warn('[DEEP] Veracity clearance failed, proceeding with trade:', err);
      }
    }

    const priceAtWrite = entryPrice;
    const writeStart = Date.now();

    const { data, error } = await supabase
      .from('orbital_trades')
      .insert({
        asset_symbol: assetSymbol,
        entry_price: entryPrice,
        target_price: targetPrice,
        direction,
        status: 'OPEN',
        position_size: 10.00,
        triggered_by: 'NANO',
        price_at_write: priceAtWrite,
        reasoning_path,
        veracity_confidence_score,
        gemini_model: 'gemini-2.5-pro',
        reasoning_timestamp: new Date().toISOString(),
        details: { timeframe }
      })
      .select()
      .single();

    const writeLatency = Date.now() - writeStart;

    if (error) {
      console.error('[NANO] Failed to open trade:', error);
      return null;
    }

    await supabase
      .from('orbital_trades')
      .update({ write_latency_ms: writeLatency })
      .eq('id', data.id);

    await supabase
      .from('agent_config')
      .update({
        nano_status: 'TRADING',
        last_sync_percent: syncPercent,
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    await this.logAction('NANO', 'TRADE_OPEN', {
      tradeId: data.id,
      entryPrice,
      targetPrice,
      direction,
      syncPercent,
      writeLatency,
    });

    return {
      id: data.id,
      entryTime: data.entry_time,
      pair: data.pair,
      entryPrice: Number(data.entry_price),
      targetPrice: Number(data.target_price),
      direction: data.direction,
      status: data.status,
      veracityScore: Number(data.veracity_score),
      profitLoss: Number(data.profit_loss),
      positionSize: Number(data.position_size),
      triggeredBy: data.triggered_by,
    };
  }

  async closeTrade(
    tradeId: string,
    exitPrice: number,
    actualDelta: number,
    predictedDelta: number
  ): Promise<OrbitalTrade | null> {
    const { data: trade, error: fetchError } = await supabase
      .from('orbital_trades')
      .select('*')
      .eq('id', tradeId)
      .maybeSingle();

    if (fetchError || !trade) {
      console.error('[NANO] Trade not found:', tradeId);
      return null;
    }

    const entryPrice = Number(trade.entry_price);
    const positionSize = Number(trade.position_size || 100);
    const direction = trade.direction as 'LONG' | 'SHORT';

    let profitLoss: number;
    if (direction === 'LONG') {
      profitLoss = ((exitPrice - entryPrice) / entryPrice) * positionSize;
    } else {
      profitLoss = ((entryPrice - exitPrice) / entryPrice) * positionSize;
    }

    const veracityScore = predictedDelta !== 0
      ? Math.abs(actualDelta / predictedDelta)
      : 0;

    const { data, error } = await supabase
      .from('orbital_trades')
      .update({
        exit_time: new Date().toISOString(),
        exit_price: exitPrice,
        status: 'CLOSED',
        profit_loss: profitLoss,
        veracity_score: veracityScore,
      })
      .eq('id', tradeId)
      .select()
      .single();

    if (error) {
      console.error('[NANO] Failed to close trade:', error);
      return null;
    }

    const config = await this.loadConfig();
    const isWin = profitLoss > 0;
    const newWins = config.deepWins + (isWin ? 1 : 0);
    const newLosses = config.deepLosses + (isWin ? 0 : 1);
    const totalTrades = newWins + newLosses;
    const newWinRate = totalTrades > 0 ? (newWins / totalTrades) * 100 : 0;

    await supabase
      .from('agent_config')
      .update({
        nano_status: 'READY',
        deep_pnl_usd: config.deepPnlUsd + profitLoss,
        deep_trades_count: config.deepTradesCount + 1,
        deep_wins: newWins,
        deep_losses: newLosses,
        deep_win_rate: newWinRate,
        total_portfolio_usd: config.totalPortfolioUsd + profitLoss,
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    await this.logAction('NANO', 'TRADE_CLOSE', {
      tradeId,
      exitPrice,
      profitLoss,
      veracityScore,
      isWin,
    });

    if (config.deepAutoPilot) {
      try {
        const holdTime = data.exit_time && data.entry_time
          ? new Date(data.exit_time).getTime() - new Date(data.entry_time).getTime()
          : 0;
        deepAnalysisEngine.addTradeToBuffer(profitLoss, veracityScore, holdTime);

        if (veracityScore < 0.85 || newWinRate < 60) {
          await this.deepAdjust(veracityScore, newWinRate);
        }
      } catch (err) {
        console.warn('[DEEP] Analysis integration error:', err);
      }
    }

    return {
      id: data.id,
      entryTime: data.entry_time,
      exitTime: data.exit_time,
      pair: data.pair,
      entryPrice: Number(data.entry_price),
      targetPrice: Number(data.target_price),
      exitPrice: Number(data.exit_price),
      direction: data.direction,
      status: data.status,
      veracityScore: Number(data.veracity_score),
      profitLoss: Number(data.profit_loss),
      positionSize: Number(data.position_size),
      triggeredBy: data.triggered_by,
    };
  }

  async deepAdjust(veracityScore: number, winRate: number): Promise<void> {
    const config = await this.loadConfig();

    if (!config.deepAutoPilot) return;

    try {
      const session = await deepAnalysisEngine.runAutoAnalysis();
      if (session) {
        console.log(`[DEEP] Analysis complete: ${session.patterns.length} patterns, confidence ${(session.recommendation.confidence * 100).toFixed(0)}%`);
        return;
      }
    } catch (err) {
      console.warn('[DEEP] Advanced analysis failed, falling back to simple rules:', err);
    }

    let newBeta = config.beta;
    let newTau = config.tau;
    let adjustmentMade = false;
    const adjustments: { param: string; old: number; new: number }[] = [];

    if (veracityScore < 0.85) {
      const betaShift = (0.85 - veracityScore) * 0.1;
      newBeta = Math.min(0.99, config.beta + betaShift);
      adjustments.push({ param: 'beta', old: config.beta, new: newBeta });
      adjustmentMade = true;
    }

    if (winRate < 60) {
      const tauShift = (60 - winRate) * 0.01;
      newTau = Math.max(0.5, config.tau - tauShift);
      adjustments.push({ param: 'tau', old: config.tau, new: newTau });
      adjustmentMade = true;
    }

    if (adjustmentMade) {
      await supabase
        .from('agent_config')
        .update({
          beta: newBeta,
          tau: newTau,
          deep_status: 'TUNING',
          updated_by: 'DEEP',
          last_updated_at: new Date().toISOString(),
        })
        .eq('config_key', 'default');

      await this.logAction('DEEP', 'ADMIN_TUNE', {
        adjustments,
        veracityScore,
        winRate,
        reason: 'Fallback adjustment triggered by low veracity/win rate',
      });

      setTimeout(async () => {
        await supabase
          .from('agent_config')
          .update({ deep_status: 'LEARNING' })
          .eq('config_key', 'default');
      }, 2000);
    }
  }

  async setKillSwitch(active: boolean): Promise<void> {
    await supabase
      .from('agent_config')
      .update({
        master_kill_switch: active,
        nano_status: active ? 'KILLED' : 'READY',
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    if (active) {
      const { data: openTrades } = await supabase
        .from('orbital_trades')
        .select('id')
        .eq('status', 'OPEN');

      if (openTrades && openTrades.length > 0) {
        await supabase
          .from('orbital_trades')
          .update({ status: 'VETOED', veto_reason: 'Master Kill Switch Activated' })
          .eq('status', 'OPEN');
      }
    }

    await this.logAction('SYSTEM', 'KILL_SWITCH', { active });
  }

  async setAllocation(percent: number): Promise<void> {
    const config = await this.loadConfig();
    const allocatedUsd = (config.totalPortfolioUsd * percent) / 100;

    await supabase
      .from('agent_config')
      .update({
        deep_allocation_percent: percent,
        deep_allocated_usd: allocatedUsd,
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    await this.logAction('SYSTEM', 'ALLOCATION_CHANGE', {
      percent,
      allocatedUsd,
      totalPortfolio: config.totalPortfolioUsd,
    });
  }

  async setAutoPilot(enabled: boolean): Promise<void> {
    await supabase
      .from('agent_config')
      .update({
        deep_auto_pilot: enabled,
        deep_status: enabled ? 'LEARNING' : 'STANDBY',
        last_updated_at: new Date().toISOString(),
      })
      .eq('config_key', 'default');

    await this.logAction('DEEP', 'ADMIN_TUNE', { autoPilot: enabled });
  }

  async getRecentActions(limit = 20): Promise<AgentAction[]> {
    const { data, error } = await supabase
      .from('agent_actions')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) return [];

    return data.map((a: any) => ({
      id: a.id,
      timestamp: a.timestamp,
      agentType: a.agent_type,
      actionTaken: a.action_taken,
      details: a.details,
    }));
  }

  async getOpenTrades(): Promise<OrbitalTrade[]> {
    const { data, error } = await supabase
      .from('orbital_trades')
      .select('*')
      .eq('status', 'OPEN')
      .order('entry_time', { ascending: false });

    if (error) return [];

    return data.map((t: any) => ({
      id: t.id,
      entryTime: t.entry_time,
      exitTime: t.exit_time,
      pair: t.pair,
      entryPrice: Number(t.entry_price),
      targetPrice: t.target_price ? Number(t.target_price) : undefined,
      exitPrice: t.exit_price ? Number(t.exit_price) : undefined,
      direction: t.direction,
      status: t.status,
      veracityScore: Number(t.veracity_score),
      profitLoss: Number(t.profit_loss),
      positionSize: Number(t.position_size),
      triggeredBy: t.triggered_by,
      vetoReason: t.veto_reason,
      details: t.details
    }));
  }

  async getPortfolioBalance(): Promise<number> {
    const { data, error } = await supabase.rpc('get_portfolio_balance');
    if (error) return 100;
    return Number(data);
  }

  async logAction(
    agentType: 'NANO' | 'MIDI' | 'DEEP' | 'SYSTEM',
    actionTaken: string,
    details: Record<string, unknown>
  ): Promise<void> {
    try {
      await supabase.from('agent_actions').insert({
        agent_type: agentType,
        action_taken: actionTaken,
        details,
      });
    } catch (err) {
      console.error(`[${agentType}] Failed to log action:`, err);
    }
  }

  updateSyncPercent(syncPercent: number): void {
    supabase
      .from('agent_config')
      .update({ last_sync_percent: syncPercent })
      .eq('config_key', 'default')
      .then(() => { });
  }
}

export const agentOrchestrator = new AgentOrchestrator();
