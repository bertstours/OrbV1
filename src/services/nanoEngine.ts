import { supabase } from '../lib/supabase';

export interface NanoSignal {
  ready: boolean;
  confidence: number;
  beta: number;
  tension: number;
  triggerType: 'BUY' | 'SELL' | 'NONE';
  reason: string;
}

export class NanoEngine {
  private recentTension: number[] = [];
  private recentBeta: number[] = [];
  private maxWindowSize = 100;
  private lastSignalTime = 0;
  private minSignalIntervalMs = 1000;

  processMetrics(beta: number, tension: number, convergence: number, mechanicalSync: number): NanoSignal {
    this.recentBeta.push(beta);
    this.recentTension.push(tension);

    if (this.recentBeta.length > this.maxWindowSize) {
      this.recentBeta.shift();
      this.recentTension.shift();
    }

    const avgBeta = this.recentBeta.reduce((a, b) => a + b, 0) / this.recentBeta.length;
    const avgTension = this.recentTension.reduce((a, b) => a + b, 0) / this.recentTension.length;

    const now = Date.now();
    const timeSinceLastSignal = now - this.lastSignalTime;

    if (timeSinceLastSignal < this.minSignalIntervalMs) {
      return {
        ready: false,
        confidence: 0,
        beta: avgBeta,
        tension: avgTension,
        triggerType: 'NONE',
        reason: 'Rate-limited: signal cooldown active'
      };
    }

    const isReady = beta > 0.80 && mechanicalSync > 0.95;
    const buySignal = isReady && tension > 0.5 && convergence > 0.6;
    const sellSignal = isReady && tension < 0.3;

    if (buySignal || sellSignal) {
      this.lastSignalTime = now;
    }

    const confidence = Math.max(0, Math.min(1, (beta - 0.70) * (mechanicalSync - 0.90) * 10));

    return {
      ready: isReady,
      confidence,
      beta: avgBeta,
      tension: avgTension,
      triggerType: buySignal ? 'BUY' : sellSignal ? 'SELL' : 'NONE',
      reason: buySignal ? 'High tension + convergence' : sellSignal ? 'Low tension break' : 'Conditions not met'
    };
  }

  async lockPredictionToLedger(
    timeframe: string,
    predictedPrice: number,
    actualPrice: number,
    direction: string,
    beta: number,
    tension: number
  ): Promise<string | null> {
    try {
      const predictedDelta = predictedPrice - actualPrice;

      const isVoid = Math.abs(actualPrice - predictedPrice) < 0.01;

      const { data, error } = await supabase
        .from('predictions_log')
        .insert({
          timeframe,
          predicted_delta: predictedDelta,
          predicted_price: predictedPrice,
          predicted_direction: direction,
          actual_price: actualPrice,
          status: isVoid ? 'VOID' : 'PENDING',
          trigger_layer: 'NANO',
          beta_at_lock: beta,
          tension_at_lock: tension
        })
        .select('id')
        .single();

      if (error) throw error;

      console.log(`[NANO] Prediction locked: ${timeframe} | Predicted: $${predictedPrice.toFixed(2)} | Actual: $${actualPrice.toFixed(2)} | ${isVoid ? 'VOID' : 'PENDING'}`);

      return data?.id || null;
    } catch (err) {
      console.error('[NANO] Failed to lock prediction:', err);
      return null;
    }
  }

  reset(): void {
    this.recentTension = [];
    this.recentBeta = [];
    this.lastSignalTime = 0;
  }
}

export const nanoEngine = new NanoEngine();
