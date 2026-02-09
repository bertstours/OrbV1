import { supabase } from '../lib/supabase';

interface TradeStatistics {
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  total_pnl: number;
  avg_pnl: number;
  max_win: number;
  max_loss: number;
  avg_veracity: number;
  sharpe_ratio: number;
  profit_factor: number;
  expectancy: number;
  avg_hold_seconds: number;
  current_streak: number;
  streak_type: string;
}

interface MarketRegime {
  regime: 'TRENDING' | 'MEAN_REVERTING' | 'RANDOM' | 'VOLATILE' | 'UNKNOWN';
  confidence: number;
  avg_hurst: number;
  hurst_volatility: number;
}

interface DetectedPattern {
  type: string;
  data: Record<string, unknown>;
  significance: number;
  recommendation: string;
}

interface ParameterRecommendation {
  beta: number;
  tau: number;
  reason: string;
  confidence: number;
  patterns: DetectedPattern[];
}

export interface AnalysisSession {
  id: string;
  stats: TradeStatistics;
  regime: MarketRegime;
  patterns: DetectedPattern[];
  recommendation: ParameterRecommendation;
}

export interface DeepAdjustment {
  parameter: string;
  oldValue: number;
  newValue: number;
  reason: string;
  timestamp: number;
  winRate: number;
  lastNTrades: number;
}

class DeepAnalysisEngine {
  private lastAnalysisTime = 0;
  private readonly ANALYSIS_COOLDOWN = 60000;
  private tradeBuffer: Array<{
    pnl: number;
    veracity: number;
    timestamp: number;
    holdTime: number;
  }> = [];
  private recentAdjustments: DeepAdjustment[] = [];

  async runAnalysis(forceRun = false): Promise<AnalysisSession | null> {
    const now = Date.now();
    if (!forceRun && now - this.lastAnalysisTime < this.ANALYSIS_COOLDOWN) {
      return null;
    }

    this.lastAnalysisTime = now;

    try {
      const configResult = await supabase
        .from('agent_config')
        .select('beta, tau')
        .eq('config_key', 'default')
        .maybeSingle();

      let statsResult = { data: null, error: null as Error | null };
      let regimeResult = { data: null, error: null as Error | null };

      try {
        statsResult = await supabase.rpc('get_trade_statistics', { window_hours: 24 });
      } catch (e) {
        console.warn('[DEEP] Stats RPC not available:', e);
      }

      try {
        regimeResult = await supabase.rpc('detect_market_regime');
      } catch (e) {
        console.warn('[DEEP] Regime RPC not available:', e);
      }

      const stats: TradeStatistics = statsResult.data?.[0] || this.getDefaultStats();
      const regime: MarketRegime = regimeResult.data?.[0] || this.getDefaultRegime();
      const currentBeta = configResult.data?.beta || 0.85;
      const currentTau = configResult.data?.tau || 1.0;

      const patterns = await this.detectPatterns(stats, regime);
      const recommendation = this.calculateOptimalParameters(stats, regime, patterns, currentBeta, currentTau);

      const { data: session } = await supabase
        .from('deep_analysis_sessions')
        .insert({
          trades_analyzed: stats.total_trades,
          time_window_start: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          time_window_end: new Date().toISOString(),
          regime_detected: regime.regime,
          regime_confidence: regime.confidence,
          sharpe_ratio: stats.sharpe_ratio,
          max_drawdown: await this.calculateMaxDrawdown(),
          win_streak: stats.streak_type === 'WIN' ? stats.current_streak : 0,
          loss_streak: stats.streak_type === 'LOSS' ? stats.current_streak : 0,
          avg_veracity: stats.avg_veracity,
          avg_hold_time_seconds: stats.avg_hold_seconds,
          profit_factor: stats.profit_factor,
          expectancy: stats.expectancy,
          current_beta: currentBeta,
          current_tau: currentTau,
          recommended_beta: recommendation.beta,
          recommended_tau: recommendation.tau,
          recommendations: {
            beta: recommendation.beta,
            tau: recommendation.tau,
            reason: recommendation.reason,
            confidence: recommendation.confidence,
          },
        })
        .select()
        .single();

      if (session && patterns.length > 0) {
        await supabase.from('detected_patterns').insert(
          patterns.map(p => ({
            session_id: session.id,
            pattern_type: p.type,
            pattern_data: p.data,
            significance: p.significance,
            recommendation: p.recommendation,
          }))
        );
      }

      return {
        id: session?.id || '',
        stats,
        regime,
        patterns,
        recommendation,
      };
    } catch (error) {
      console.error('[DEEP] Analysis failed:', error);
      return null;
    }
  }

  private async detectPatterns(stats: TradeStatistics, regime: MarketRegime): Promise<DetectedPattern[]> {
    const patterns: DetectedPattern[] = [];

    if (stats.streak_type === 'LOSS' && stats.current_streak >= 3) {
      patterns.push({
        type: 'LOSS_CLUSTER',
        data: { streak: stats.current_streak, avgPnl: stats.avg_pnl },
        significance: Math.min(1, stats.current_streak / 5),
        recommendation: 'Increase beta to tighten predictions, reduce position size',
      });
    }

    if (stats.streak_type === 'WIN' && stats.current_streak >= 5) {
      patterns.push({
        type: 'WIN_STREAK',
        data: { streak: stats.current_streak, avgPnl: stats.avg_pnl },
        significance: Math.min(1, stats.current_streak / 10),
        recommendation: 'Maintain current parameters, consider gradual position increase',
      });
    }

    if (stats.avg_veracity < 0.7 && stats.total_trades >= 5) {
      patterns.push({
        type: 'VERACITY_DEGRADATION',
        data: { avgVeracity: stats.avg_veracity, threshold: 0.7 },
        significance: (0.7 - stats.avg_veracity) / 0.3,
        recommendation: 'Predictions are inaccurate. Increase beta, recalibrate tau.',
      });
    }

    if (regime.hurst_volatility > 0.15) {
      patterns.push({
        type: 'HURST_OSCILLATION',
        data: { volatility: regime.hurst_volatility, avgHurst: regime.avg_hurst },
        significance: Math.min(1, regime.hurst_volatility / 0.2),
        recommendation: 'Market regime unstable. Increase sensitivity, reduce trade frequency.',
      });
    }

    if (regime.regime === 'RANDOM' && regime.confidence > 0.7) {
      patterns.push({
        type: 'REGIME_SHIFT',
        data: { regime: regime.regime, confidence: regime.confidence },
        significance: regime.confidence,
        recommendation: 'Random walk detected. Halt trading until regime stabilizes.',
      });
    }

    try {
      const { data: recentLosses } = await supabase
        .from('orbital_trades')
        .select('entry_time')
        .eq('status', 'CLOSED')
        .lt('profit_loss', 0)
        .gte('exit_time', new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString());

      if (recentLosses && recentLosses.length >= 5) {
        const hours = recentLosses.map((t: { entry_time: string }) => new Date(t.entry_time).getHours());
        const hourCounts: Record<number, number> = {};
        hours.forEach((h: number) => { hourCounts[h] = (hourCounts[h] || 0) + 1; });

        const sortedHours = Object.entries(hourCounts).sort((a, b) => b[1] - a[1]);
        if (sortedHours.length > 0) {
          const [maxHour, maxCount] = sortedHours[0];
          if (maxCount >= 3) {
            patterns.push({
              type: 'TIME_ANOMALY',
              data: { problematicHour: maxHour, lossCount: maxCount },
              significance: Math.min(1, maxCount / 5),
              recommendation: `Losses cluster around hour ${maxHour}. Consider time-based veto.`,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[DEEP] Could not analyze time patterns:', err);
    }

    if (stats.profit_factor < 1.0 && stats.total_trades >= 10) {
      patterns.push({
        type: 'DRAWDOWN_WARNING',
        data: { profitFactor: stats.profit_factor, expectancy: stats.expectancy },
        significance: Math.min(1, (1 - stats.profit_factor) * 2),
        recommendation: 'System is losing money. Major parameter recalibration needed.',
      });
    }

    if (stats.sharpe_ratio < 0 && stats.total_trades >= 10) {
      patterns.push({
        type: 'MOMENTUM_SHIFT',
        data: { sharpe: stats.sharpe_ratio, avgPnl: stats.avg_pnl },
        significance: Math.min(1, Math.abs(stats.sharpe_ratio)),
        recommendation: 'Negative risk-adjusted returns. Reverse strategy direction.',
      });
    }

    return patterns.sort((a, b) => b.significance - a.significance);
  }

  private calculateOptimalParameters(
    stats: TradeStatistics,
    regime: MarketRegime,
    patterns: DetectedPattern[],
    currentBeta: number,
    currentTau: number
  ): ParameterRecommendation {
    let newBeta = currentBeta;
    let newTau = currentTau;
    let confidence = 0.5;
    const reasons: string[] = [];

    const veracityWeight = 0.3;
    const winRateWeight = 0.25;
    const regimeWeight = 0.25;
    const patternWeight = 0.2;

    if (stats.avg_veracity < 0.85 && stats.total_trades >= 5) {
      const veracityDelta = 0.85 - stats.avg_veracity;
      const betaAdjust = veracityDelta * veracityWeight;
      newBeta = Math.min(0.99, currentBeta + betaAdjust);
      reasons.push(`Veracity ${(stats.avg_veracity * 100).toFixed(0)}% < 85%: +beta`);
    }

    if (stats.win_rate < 55 && stats.total_trades >= 10) {
      const winDelta = (55 - stats.win_rate) / 100;
      const tauAdjust = winDelta * winRateWeight;
      newTau = Math.max(0.5, currentTau - tauAdjust);
      reasons.push(`Win rate ${stats.win_rate.toFixed(0)}% < 55%: -tau`);
    } else if (stats.win_rate > 70 && stats.total_trades >= 10) {
      const winDelta = (stats.win_rate - 70) / 100;
      const tauAdjust = winDelta * winRateWeight * 0.5;
      newTau = Math.min(2.0, currentTau + tauAdjust);
      reasons.push(`Win rate ${stats.win_rate.toFixed(0)}% > 70%: +tau`);
    }

    switch (regime.regime) {
      case 'MEAN_REVERTING':
        newBeta = Math.max(0.7, newBeta - 0.05 * regimeWeight);
        newTau = Math.min(2.0, newTau + 0.1 * regimeWeight);
        reasons.push('Mean-reverting regime: -beta, +tau');
        confidence += 0.1;
        break;
      case 'TRENDING':
        newBeta = Math.min(0.99, newBeta + 0.05 * regimeWeight);
        reasons.push('Trending regime: +beta');
        break;
      case 'RANDOM':
        confidence -= 0.2;
        reasons.push('Random regime: low confidence');
        break;
      case 'VOLATILE':
        newBeta = Math.min(0.99, newBeta + 0.03 * regimeWeight);
        newTau = Math.max(0.5, newTau - 0.05 * regimeWeight);
        reasons.push('Volatile regime: +beta, -tau');
        break;
    }

    patterns.forEach(pattern => {
      const adjustWeight = pattern.significance * patternWeight;
      switch (pattern.type) {
        case 'LOSS_CLUSTER':
          newBeta = Math.min(0.99, newBeta + 0.02 * adjustWeight);
          break;
        case 'VERACITY_DEGRADATION':
          newBeta = Math.min(0.99, newBeta + 0.03 * adjustWeight);
          newTau = Math.max(0.5, newTau - 0.02 * adjustWeight);
          break;
        case 'HURST_OSCILLATION':
          confidence -= 0.1 * pattern.significance;
          break;
        case 'DRAWDOWN_WARNING':
          newBeta = Math.min(0.99, newBeta + 0.05 * adjustWeight);
          newTau = Math.max(0.5, newTau - 0.1 * adjustWeight);
          break;
      }
    });

    newBeta = Math.round(newBeta * 1000) / 1000;
    newTau = Math.round(newTau * 1000) / 1000;

    const betaChange = Math.abs(newBeta - currentBeta);
    const tauChange = Math.abs(newTau - currentTau);
    const totalChange = betaChange + tauChange;

    if (totalChange > 0.1) {
      newBeta = currentBeta + (newBeta - currentBeta) * 0.5;
      newTau = currentTau + (newTau - currentTau) * 0.5;
      reasons.push('Large change dampened');
    }

    confidence = Math.max(0.1, Math.min(0.95, confidence + (stats.total_trades / 100)));

    return {
      beta: newBeta,
      tau: newTau,
      reason: reasons.join(' | '),
      confidence,
      patterns,
    };
  }

  async applyRecommendation(sessionId: string): Promise<boolean> {
    try {
      const { data: session } = await supabase
        .from('deep_analysis_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (!session || session.applied) return false;

      const { data: config } = await supabase
        .from('agent_config')
        .select('beta, tau, deep_auto_pilot, deep_win_rate')
        .eq('config_key', 'default')
        .single();

      if (!config) return false;

      const recommendedBeta = session.recommended_beta;
      const recommendedTau = session.recommended_tau;

      if (config.beta !== recommendedBeta) {
        await supabase.from('parameter_history').insert({
          parameter_name: 'beta',
          old_value: config.beta,
          new_value: recommendedBeta,
          change_reason: session.recommendations?.reason || 'DEEP analysis',
          triggered_by: 'DEEP',
          session_id: sessionId,
          performance_before: config.deep_win_rate,
        });

        this.recentAdjustments.push({
          parameter: 'beta',
          oldValue: config.beta,
          newValue: recommendedBeta,
          reason: session.recommendations?.reason || 'DEEP analysis',
          timestamp: Date.now(),
          winRate: config.deep_win_rate || 0,
          lastNTrades: session.trades_analyzed || 0,
        });
      }

      if (config.tau !== recommendedTau) {
        await supabase.from('parameter_history').insert({
          parameter_name: 'tau',
          old_value: config.tau,
          new_value: recommendedTau,
          change_reason: session.recommendations?.reason || 'DEEP analysis',
          triggered_by: 'DEEP',
          session_id: sessionId,
          performance_before: config.deep_win_rate,
        });

        this.recentAdjustments.push({
          parameter: 'tau',
          oldValue: config.tau,
          newValue: recommendedTau,
          reason: session.recommendations?.reason || 'DEEP analysis',
          timestamp: Date.now(),
          winRate: config.deep_win_rate || 0,
          lastNTrades: session.trades_analyzed || 0,
        });
      }

      await supabase
        .from('agent_config')
        .update({
          beta: recommendedBeta,
          tau: recommendedTau,
          deep_status: 'TUNING',
          updated_by: 'DEEP',
          last_updated_at: new Date().toISOString(),
        })
        .eq('config_key', 'default');

      await supabase
        .from('deep_analysis_sessions')
        .update({ applied: true })
        .eq('id', sessionId);

      await supabase.from('agent_actions').insert({
        agent_type: 'DEEP',
        action_taken: 'ADMIN_TUNE',
        details: {
          sessionId,
          oldBeta: config.beta,
          newBeta: recommendedBeta,
          oldTau: config.tau,
          newTau: recommendedTau,
          reason: session.recommendations?.reason,
          confidence: session.recommendations?.confidence,
        },
      });

      setTimeout(async () => {
        await supabase
          .from('agent_config')
          .update({ deep_status: 'LEARNING' })
          .eq('config_key', 'default');
      }, 3000);

      return true;
    } catch (error) {
      console.error('[DEEP] Failed to apply recommendation:', error);
      return false;
    }
  }

  async runAutoAnalysis(): Promise<AnalysisSession | null> {
    const { data: config } = await supabase
      .from('agent_config')
      .select('deep_auto_pilot, master_kill_switch')
      .eq('config_key', 'default')
      .maybeSingle();

    if (!config?.deep_auto_pilot || config?.master_kill_switch) {
      return null;
    }

    const session = await this.runAnalysis();
    if (!session) return null;

    if (session.recommendation.confidence >= 0.6) {
      const { data: currentConfig } = await supabase
        .from('agent_config')
        .select('beta, tau')
        .eq('config_key', 'default')
        .single();

      if (currentConfig) {
        const betaChange = Math.abs(session.recommendation.beta - currentConfig.beta);
        const tauChange = Math.abs(session.recommendation.tau - currentConfig.tau);

        if (betaChange > 0.01 || tauChange > 0.01) {
          await this.applyRecommendation(session.id);
        }
      }
    }

    return session;
  }

  private async calculateMaxDrawdown(): Promise<number> {
    try {
      const { data } = await supabase
        .from('orbital_trades')
        .select('profit_loss, exit_time')
        .eq('status', 'CLOSED')
        .order('exit_time', { ascending: true });

      if (!data || data.length === 0) return 0;

      let peak = 100;
      let maxDrawdown = 0;
      let runningBalance = 100;

      for (const trade of data) {
        runningBalance += Number(trade.profit_loss) || 0;
        if (runningBalance > peak) {
          peak = runningBalance;
        }
        const drawdown = (peak - runningBalance) / peak;
        if (drawdown > maxDrawdown) {
          maxDrawdown = drawdown;
        }
      }

      return maxDrawdown;
    } catch {
      return 0;
    }
  }

  private getDefaultStats(): TradeStatistics {
    return {
      total_trades: 0,
      winning_trades: 0,
      losing_trades: 0,
      win_rate: 0,
      total_pnl: 0,
      avg_pnl: 0,
      max_win: 0,
      max_loss: 0,
      avg_veracity: 0,
      sharpe_ratio: 0,
      profit_factor: 1,
      expectancy: 0,
      avg_hold_seconds: 0,
      current_streak: 0,
      streak_type: 'NONE',
    };
  }

  private getDefaultRegime(): MarketRegime {
    return {
      regime: 'UNKNOWN',
      confidence: 0,
      avg_hurst: 0.5,
      hurst_volatility: 0,
    };
  }

  addTradeToBuffer(pnl: number, veracity: number, holdTime: number): void {
    this.tradeBuffer.push({
      pnl,
      veracity,
      timestamp: Date.now(),
      holdTime,
    });

    if (this.tradeBuffer.length > 100) {
      this.tradeBuffer.shift();
    }

    if (this.tradeBuffer.length % 10 === 0) {
      this.runAutoAnalysis().catch(err => {
        console.warn('[DEEP] Auto-analysis failed:', err);
      });
    }
  }

  getRecentAdjustments(): DeepAdjustment[] {
    return [...this.recentAdjustments].reverse().slice(0, 20);
  }

  reset(): void {
    this.recentAdjustments = [];
    this.tradeBuffer = [];
    this.lastAnalysisTime = 0;
  }
}

export const deepAnalysisEngine = new DeepAnalysisEngine();
export const deepLayer = deepAnalysisEngine;
