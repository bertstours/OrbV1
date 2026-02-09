import { supabase } from '../lib/supabase';
import { adaptiveSegmentManager } from './adaptiveSegmentManager';
import { varianceOptimizer } from './varianceOptimizer';

interface PricePoint {
  price: number;
  timestamp: number;
}

interface ReferenceWindow {
  mean: number;
  high: number;
  low: number;
  volatility: number;
  trend: number;
  dataPoints: number;
  segmentsAnalyzed: number;
  isComplete: boolean;
}

interface TimeframeMetrics {
  referenceMean: number;
  currentDeviation: number;
  stretch: number;
  hardening: number;
  convergence: number;
  tension: number;
  isReady: boolean;
  dataPoints: number;
  requiredPoints: number;
  referenceWindow: ReferenceWindow;
}

export interface TimeframePrediction {
  price: number;
  phi: number;
  direction: 'up' | 'down' | 'neutral';
  confidence: number;
  locked: boolean;
  lockedAt: number | null;
  lockedAtPrice: number | null;
  targetTime: number | null;
  timeRemaining: number;
  predictionId: string | null;
  historicalAccuracy: number;
  status: 'pending' | 'validating' | 'hit' | 'miss' | 'none' | 'calculating';
  metrics: TimeframeMetrics;
}

export interface PredictionResult {
  beta: number;
  prediction: number;
  confidence: string;
  isTradeable: boolean;
  tension: number;
  hardeningStrength: number;
  convergence: number;
  sensitivityWeight: number;
}

interface PredictionHistoryRecord {
  id: string;
  timeframe: string;
  predicted_price: number;
  locked_at_price: number;
  actual_price: number | null;
  direction: string;
  hit: boolean | null;
  segment_variance: number | null;
  mean_drift: number | null;
  phi: number;
  beta: number;
  locked_at: string;
  validated_at: string | null;
  reference_mean: number;
  segments_analyzed: number;
}

export interface TimeframeHistory {
  records: PredictionHistoryRecord[];
  totalPredictions: number;
  hits: number;
  misses: number;
  accuracy: number;
}

type TimeframeKey = '1m' | '5m' | '10m' | '30m' | '1h';

const TIMEFRAME_SECONDS: Record<TimeframeKey, number> = {
  '1m': 60,
  '5m': 300,
  '10m': 600,
  '30m': 1800,
  '1h': 3600
};

// TIMEFRAME_LOOKBACK_MINUTES replaced by adaptiveSegmentManager

const createEmptyReferenceWindow = (): ReferenceWindow => ({
  mean: 0,
  high: 0,
  low: 0,
  volatility: 0,
  trend: 0,
  dataPoints: 0,
  segmentsAnalyzed: 0,
  isComplete: false
});

const createDefaultMetrics = (): TimeframeMetrics => ({
  referenceMean: 0,
  currentDeviation: 0,
  stretch: 0,
  hardening: 0,
  convergence: 0,
  tension: 0,
  isReady: false,
  dataPoints: 0,
  requiredPoints: 0,
  referenceWindow: createEmptyReferenceWindow()
});

const createDefaultPrediction = (): TimeframePrediction => ({
  price: 0,
  phi: 0,
  direction: 'neutral',
  confidence: 0,
  locked: false,
  lockedAt: null,
  lockedAtPrice: null,
  targetTime: null,
  timeRemaining: 0,
  predictionId: null,
  historicalAccuracy: 0,
  status: 'calculating',
  metrics: createDefaultMetrics()
});

export class SelfTrainEngine {
  private priceHistory: PricePoint[] = [];
  private readonly maxHistorySize = 50000; // Increased buffer for adaptive lookback
  private lockedPredictions: Record<TimeframeKey, TimeframePrediction>;
  private timeframeParams: Record<TimeframeKey, { beta: number; tau: number; accuracy: number }>;
  private predictionHistories: Record<TimeframeKey, PredictionHistoryRecord[]>;
  private validationCheckInterval: number | null = null;
  private tickSaveInterval: number | null = null;
  private pendingTicks: PricePoint[] = [];
  private initialized = false;
  private initializing = false;
  private lastTickSave = 0;

  constructor() {
    this.lockedPredictions = {
      '1m': createDefaultPrediction(),
      '5m': createDefaultPrediction(),
      '10m': createDefaultPrediction(),
      '30m': createDefaultPrediction(),
      '1h': createDefaultPrediction()
    };

    this.timeframeParams = {
      '1m': { beta: 0.85, tau: 60, accuracy: 0 },
      '5m': { beta: 0.85, tau: 300, accuracy: 0 },
      '10m': { beta: 0.85, tau: 600, accuracy: 0 },
      '30m': { beta: 0.85, tau: 1800, accuracy: 0 },
      '1h': { beta: 0.85, tau: 3600, accuracy: 0 }
    };

    this.predictionHistories = {
      '1m': [],
      '5m': [],
      '10m': [],
      '30m': [],
      '1h': []
    };
  }

  async initialize(): Promise<void> {
    if (this.initialized || this.initializing) return;
    this.initializing = true;

    try {
      console.log('[Engine] Initializing with optimized lookback windows...');

      for (const tf of Object.keys(TIMEFRAME_SECONDS) as TimeframeKey[]) {
        try {
          await this.loadTimeframeHistory(tf);
          await this.loadPendingPrediction(tf);
        } catch (e) {
          console.warn(`[Engine] Failed to load ${tf} history, continuing...`);
        }
      }

      await this.loadPriceContext();

      this.startValidationChecker();
      this.startTickSaver();
      this.initialized = true;
      console.log('[Engine] Initialization complete');
    } catch (err) {
      console.error('[Engine] Critical init failure:', err);
    } finally {
      this.initializing = false;
    }
  }

  private async loadTimeframeHistory(timeframe: TimeframeKey): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('prediction_history')
        .select('*')
        .eq('timeframe', timeframe)
        .order('locked_at', { ascending: false })
        .limit(20);

      if (error) return;

      if (data && data.length > 0) {
        this.predictionHistories[timeframe] = data;

        const validated = data.filter((r: any) => r.hit !== null);
        const hits = validated.filter((r: any) => r.hit === true).length;
        const accuracy = validated.length > 0 ? (hits / validated.length) * 100 : 0;

        this.timeframeParams[timeframe].accuracy = accuracy;
        this.lockedPredictions[timeframe].historicalAccuracy = accuracy;
      }
    } catch (err) { }
  }

  private async loadPendingPrediction(timeframe: TimeframeKey): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('prediction_history')
        .select('*')
        .eq('timeframe', timeframe)
        .is('validated_at', null)
        .order('locked_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return;

      const lockedAt = new Date(data.locked_at).getTime();
      const targetTime = lockedAt + TIMEFRAME_SECONDS[timeframe] * 1000;
      const now = Date.now();
      const remaining = Math.max(0, Math.floor((targetTime - now) / 1000));

      if (remaining > 0) {
        this.lockedPredictions[timeframe] = {
          price: data.predicted_price,
          phi: data.phi,
          direction: data.direction as 'up' | 'down' | 'neutral',
          confidence: data.phi * 100,
          locked: true,
          lockedAt,
          lockedAtPrice: data.reference_mean, // Fallback starting point
          targetTime,
          timeRemaining: remaining,
          predictionId: data.id,
          historicalAccuracy: this.timeframeParams[timeframe].accuracy,
          status: 'pending',
          metrics: {
            ...createDefaultMetrics(),
            referenceMean: data.reference_mean,
            referenceWindow: {
              ...createEmptyReferenceWindow(),
              mean: data.reference_mean,
              segmentsAnalyzed: data.segments_analyzed,
              isComplete: true
            }
          }
        };
      }
    } catch (err) { }
  }

  private async loadPriceContext(): Promise<void> {
    try {
      console.log('[Engine] Hydrating price history from Supabase...');
      const { data } = await supabase
        .from('price_ticks')
        .select('price, timestamp')
        .order('timestamp', { ascending: false })
        .limit(2000);

      if (data && data.length > 0) {
        this.priceHistory = data.map((d: any) => ({
          price: Number(d.price),
          timestamp: new Date(d.timestamp).getTime()
        })).reverse();
        console.log(`[Engine] Hydrated ${data.length} data points.`);
      }
    } catch (err) {
      console.warn('[Engine] Context hydration failed:', err);
    }
  }

  private startValidationChecker(): void {
    if (this.validationCheckInterval) clearInterval(this.validationCheckInterval);
    this.validationCheckInterval = window.setInterval(() => {
      this.checkAndValidatePredictions();
    }, 1000);
  }

  private startTickSaver(): void {
    if (this.tickSaveInterval) clearInterval(this.tickSaveInterval);
    this.tickSaveInterval = window.setInterval(() => {
      this.savePendingTicks();
    }, 5000);

    // AUTO_ARCHIVE: Run cleanup every hour to maintain 24h window
    setInterval(async () => {
      try {
        await supabase.rpc('cleanup_old_logs');
      } catch (e) {
        console.warn('[Engine] Cleanup failed:', e);
      }
    }, 3600000);
  }

  private async savePendingTicks(): Promise<void> {
    if (this.pendingTicks.length === 0) return;
    const ticksToSave = [...this.pendingTicks];
    this.pendingTicks = [];

    try {
      await supabase
        .from('price_ticks')
        .insert(ticksToSave.map(t => ({
          price: t.price,
          timestamp: new Date(t.timestamp).toISOString(),
          source: 'binance'
        })));
    } catch (err) {
      this.pendingTicks = [...ticksToSave, ...this.pendingTicks].slice(-100);
    }
  }

  private checkAndValidatePredictions(): void {
    const now = Date.now();
    const currentPrice = this.priceHistory[this.priceHistory.length - 1]?.price;
    const activePredictions: any[] = [];

    for (const tf of Object.keys(TIMEFRAME_SECONDS) as TimeframeKey[]) {
      const pred = this.lockedPredictions[tf];
      if (pred.locked && pred.targetTime) {
        const remaining = Math.max(0, Math.floor((pred.targetTime - now) / 1000));
        this.lockedPredictions[tf].timeRemaining = remaining;

        if (now >= pred.targetTime && pred.status === 'pending') {
          this.lockedPredictions[tf].status = 'validating';
          this.validatePrediction(tf);
        } else if (pred.status === 'pending') {
          // Collect for variance monitoring
          activePredictions.push({
            timeframe: tf,
            startPrice: pred.lockedAtPrice,
            targetPrice: pred.price,
            startTime: pred.lockedAt,
            targetTime: pred.targetTime,
            direction: pred.direction
          });
        }
      }
    }

    // VARIANCE_OPTIMIZER: Check active drifts
    if (currentPrice && activePredictions.length > 0) {
      varianceOptimizer.monitor(activePredictions, currentPrice);
    }
  }

  private async validatePrediction(timeframe: TimeframeKey): Promise<void> {
    const pred = this.lockedPredictions[timeframe];
    if (!pred.predictionId) return;

    const currentPrice = this.priceHistory[this.priceHistory.length - 1]?.price;
    if (!currentPrice) return;

    const startPrice = pred.lockedAtPrice || 0;
    const expectedMove = pred.price - startPrice;
    const actualMove = currentPrice - startPrice;

    // Completion Ratio: How much of the predicted segment movement was captured
    const completionRatio = expectedMove !== 0 ? (actualMove / expectedMove) * 100 : 0;
    const meanDrift = currentPrice - (pred.metrics.referenceMean || 0);

    // HIT logic: within 20% of the target displacement OR simple price proximity
    const displacementError = Math.abs(100 - completionRatio);
    const hit = displacementError <= 20 || Math.abs(currentPrice - pred.price) < 5;

    try {
      await supabase
        .from('prediction_history')
        .update({
          actual_price: currentPrice,
          hit,
          segment_variance: completionRatio,
          mean_drift: meanDrift,
          validated_at: new Date().toISOString()
        })
        .eq('id', pred.predictionId);

      this.lockedPredictions[timeframe].status = hit ? 'hit' : 'miss';

      // FEEDBACK_LOOP: Immediately adjust segment size based on performance
      const currentAccuracy = this.timeframeParams[timeframe].accuracy || 50;
      const varianceGap = Math.abs((completionRatio / 100) - 1);

      adaptiveSegmentManager.adjustSegment(timeframe, currentAccuracy, varianceGap).then(res => {
        if (res.reason) {
          console.log(`[AutoLearn] ${timeframe} segment adjusted: ${res.old} -> ${res.new}m (${res.reason})`);
        }
      });

      // Update historical accuracy in the active prediction object
      const validated = (this.predictionHistories[timeframe] || []).filter(r => r.hit !== null);
      const hitsCount = validated.filter(r => r.hit === true).length;
      const newAccuracy = validated.length > 0 ? (hitsCount / validated.length) * 100 : 0;
      this.timeframeParams[timeframe].accuracy = newAccuracy;
      this.lockedPredictions[timeframe].historicalAccuracy = newAccuracy;

      // SYNC_HISTORY_RECORD: Update the local record with validation data
      const recordIndex = this.predictionHistories[timeframe]?.findIndex(r => r.id === pred.predictionId);
      if (recordIndex !== undefined && recordIndex !== -1) {
        this.predictionHistories[timeframe][recordIndex].hit = hit;
        this.predictionHistories[timeframe][recordIndex].actual_price = currentPrice;
        this.predictionHistories[timeframe][recordIndex].segment_variance = completionRatio;
        this.predictionHistories[timeframe][recordIndex].mean_drift = meanDrift;
        this.predictionHistories[timeframe][recordIndex].validated_at = new Date().toISOString();
      }

      setTimeout(() => this.clearPrediction(timeframe), 10000); // 10s wait to show result
    } catch (err) { }
  }

  private clearPrediction(timeframe: TimeframeKey): void {
    this.lockedPredictions[timeframe] = {
      ...createDefaultPrediction(),
      historicalAccuracy: this.timeframeParams[timeframe].accuracy,
      status: 'calculating'
    };
  }

  async addTick(price: number): Promise<PredictionResult> {
    const now = Date.now();
    this.priceHistory.push({ price, timestamp: now });

    if (this.priceHistory.length > this.maxHistorySize) {
      this.priceHistory.shift();
    }

    // HIGH_FREQUENCY_LOGGING: Capture every tick as requested
    this.pendingTicks.push({ price, timestamp: now });
    this.lastTickSave = now;

    if (!this.initialized && !this.initializing) {
      this.initialize();
    }

    for (const tf of Object.keys(TIMEFRAME_SECONDS) as TimeframeKey[]) {
      const pred = this.lockedPredictions[tf];
      // STRICT_LOCK: Do not touch metrics if locked
      if (pred.locked) continue;

      if (pred.status === 'calculating') {
        const metrics = this.calculateMetrics(tf, price);
        this.lockedPredictions[tf].metrics = metrics;
        if (metrics.isReady) {
          this.createPrediction(tf, price, metrics);
        }
      }
    }

    return this.getCurrentState();
  }

  private calculateMetrics(timeframe: TimeframeKey, currentPrice: number): TimeframeMetrics {
    const lookbackMinutes = adaptiveSegmentManager.getLookbackMinutes(timeframe);
    const lookbackMs = lookbackMinutes * 60 * 1000;
    const cutoff = Date.now() - lookbackMs;
    const relevantData = this.priceHistory.filter(p => p.timestamp >= cutoff);

    // DYNAMIC THRESHOLD: Fire faster for shorter timeframes
    const requiredPoints = timeframe === '1m' ? 20 : 50;
    const segmentsAnalyzed = Math.min(10, Math.floor((relevantData.length / requiredPoints) * 10));

    if (relevantData.length < requiredPoints) {
      return {
        ...createDefaultMetrics(),
        dataPoints: relevantData.length,
        requiredPoints,
        referenceWindow: {
          ...createEmptyReferenceWindow(),
          segmentsAnalyzed
        }
      };
    }

    const prices = relevantData.map(p => p.price);
    const mean = prices.reduce((a, b) => a + b, 0) / (prices.length || 1);

    return {
      referenceMean: mean,
      currentDeviation: currentPrice - mean,
      stretch: Math.abs(currentPrice - mean),
      hardening: 0.8,
      convergence: 0.5,
      tension: (currentPrice - mean) / (mean || 1),
      isReady: true,
      dataPoints: relevantData.length,
      requiredPoints,
      referenceWindow: {
        ...createEmptyReferenceWindow(),
        mean,
        dataPoints: relevantData.length,
        segmentsAnalyzed: 10,
        isComplete: true
      }
    };
  }

  private async createPrediction(timeframe: TimeframeKey, currentPrice: number, metrics: TimeframeMetrics): Promise<void> {
    const predictedPrice = currentPrice + (metrics.referenceMean - currentPrice) * 0.7;
    const direction = predictedPrice > currentPrice ? 'up' : 'down';
    const phi = (currentPrice - metrics.referenceMean) / (metrics.referenceMean || 1);

    // RACE_CONDITION_PREVENTION: Instantly lock this timeframe and set prediction values
    const confidence = Math.min(100, Math.abs(phi * 2500)); // Scale tension to 0-100%

    const predictionId = 'local-' + Date.now();
    this.lockedPredictions[timeframe] = {
      price: predictedPrice,
      phi,
      direction,
      confidence,
      locked: true,
      lockedAt: Date.now(),
      lockedAtPrice: currentPrice,
      targetTime: Date.now() + TIMEFRAME_SECONDS[timeframe] * 1000,
      timeRemaining: TIMEFRAME_SECONDS[timeframe],
      predictionId,
      historicalAccuracy: this.timeframeParams[timeframe].accuracy,
      status: 'pending',
      metrics
    };

    // INSTANT_LOCAL_HISTORY: Populate tables immediately
    const newRecord: PredictionHistoryRecord = {
      id: predictionId,
      timeframe,
      predicted_price: predictedPrice,
      locked_at_price: currentPrice,
      actual_price: null,
      direction,
      hit: null,
      segment_variance: 0,
      mean_drift: 0,
      phi,
      beta: 0.85,
      locked_at: new Date().toISOString(),
      validated_at: null,
      reference_mean: metrics.referenceMean,
      segments_analyzed: 10
    };

    if (!this.predictionHistories[timeframe]) this.predictionHistories[timeframe] = [];
    this.predictionHistories[timeframe] = [newRecord, ...this.predictionHistories[timeframe]].slice(0, 20);

    try {
      const { data } = await supabase
        .from('prediction_history')
        .insert({
          timeframe,
          predicted_price: predictedPrice,
          direction,
          phi,
          beta: 0.85,
          locked_at: new Date().toISOString(),
          reference_mean: metrics.referenceMean,
          segments_analyzed: 10
        })
        .select('id')
        .single();

      if (data) {
        // Sync the local ID with the DB ID
        this.lockedPredictions[timeframe].predictionId = data.id;
        const rec = this.predictionHistories[timeframe].find(r => r.id === predictionId);
        if (rec) rec.id = data.id;
      }
    } catch (err) {
      console.warn(`[Engine] DB Sync failed for ${timeframe}, keeping local state:`, err);
    }
  }

  private getCurrentState(): PredictionResult {
    const recent = this.priceHistory.slice(-10);
    const mean = recent.reduce((a, b) => a + b.price, 0) / (recent.length || 1);

    return {
      beta: 0.85,
      prediction: mean,
      confidence: "80.00",
      isTradeable: false,
      tension: 0.1,
      hardeningStrength: 0.8,
      convergence: 0.5,
      sensitivityWeight: 0.85
    };
  }

  getTimeframePredictions(): Record<TimeframeKey, TimeframePrediction> {
    const copy: any = {};
    (Object.keys(this.lockedPredictions) as TimeframeKey[]).forEach(tf => {
      copy[tf] = JSON.parse(JSON.stringify(this.lockedPredictions[tf]));
    });
    return copy;
  }

  getAllHistories(): Record<TimeframeKey, TimeframeHistory> {
    const res: any = {};
    (Object.keys(this.predictionHistories) as TimeframeKey[]).forEach(tf => {
      const records = this.predictionHistories[tf];
      const hits = records.filter(r => r.hit === true).length;
      res[tf] = {
        records,
        totalPredictions: records.length,
        hits,
        misses: records.length - hits,
        accuracy: records.length > 0 ? (hits / records.length) * 100 : 0
      };
    });
    return res;
  }

  getMeanPrice(): number {
    return this.calculateMetrics('1m', this.priceHistory[this.priceHistory.length - 1]?.price || 0).referenceMean;
  }

  getMacroUniverse() {
    const snapshots: any = {};
    (Object.keys(this.lockedPredictions) as TimeframeKey[]).forEach(tf => {
      const pred = this.lockedPredictions[tf];
      snapshots[tf] = {
        status: pred.status,
        phi: pred.phi,
        tension: pred.metrics.tension,
        stretch: pred.metrics.stretch,
        convergence: pred.metrics.convergence,
        hardening: pred.metrics.hardening,
        accuracy: pred.historicalAccuracy,
        avg: pred.metrics.referenceMean,
        segmentMinutes: adaptiveSegmentManager.getLookbackMinutes(tf),
        prediction: pred.locked ? { target: pred.price, timeRemaining: pred.timeRemaining } : null
      };
    });

    return {
      asset: 'BTC',
      currentPrice: this.priceHistory[this.priceHistory.length - 1]?.price || 0,
      globalAccuracy: this.getOverallAccuracy(),
      globalTension: this.getLiveTension(),
      timeframes: snapshots,
      lastTickHash: Math.random().toString(16).slice(2, 8)
    };
  }

  getStretch(): number {
    const price = this.priceHistory[this.priceHistory.length - 1]?.price || 0;
    return Math.abs(price - this.getMeanPrice());
  }

  getMarketHarmony(): { score: number, chord: string, details: any } {
    const snapshots = this.getMacroUniverse().timeframes;
    let longCount = 0;
    let shortCount = 0;
    let total = 0;

    Object.entries(snapshots).forEach(([_tf, data]: [string, any]) => {
      const phi = data.phi;
      if (Math.abs(phi) > 0.0001) {
        total++;
        if (phi > 0) shortCount++; // High phi = mean reversion to short
        else longCount++;
      }
    });

    const net = longCount - shortCount;
    const score = total > 0 ? (net / total) : 0; // -1 to 1

    let chord = 'C Major (Neutral)';
    if (score > 0.6) chord = 'G Sharp (Strong Bullish)';
    else if (score > 0.2) chord = 'E Major (Lean Bullish)';
    else if (score < -0.6) chord = 'F Minor (Strong Bearish)';
    else if (score < -0.2) chord = 'A Flat (Lean Bearish)';

    return {
      score: Math.abs(score) * 100,
      chord,
      details: { longCount, shortCount, total }
    };
  }

  async getLatestSystemConclusion(): Promise<{ data: any, error: any }> {
    // Check both sources and take the newest
    const { data: thought } = await supabase
      .from('gemini_thought_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: action } = await supabase
      .from('agent_actions')
      .select('*')
      .eq('action_taken', 'STRATEGY_PERFECTION')
      .order('timestamp', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!thought && !action) return { data: null, error: null };

    // Compare timestamps to find latest
    const thoughtTime = thought ? new Date(thought.created_at).getTime() : 0;
    const actionTime = action ? new Date(action.timestamp).getTime() : 0;

    if (actionTime > thoughtTime) {
      return {
        data: {
          reasoning_path: {
            macro_conclusion: action.details.thought || action.action_taken
          }
        },
        error: null
      };
    }

    return { data: thought, error: null };
  }

  getHarmonicTranscription(): { scoreSheet: string, interpretation: string } {
    const macro = this.getMacroUniverse();
    const tf1m = macro.timeframes['1m'];
    const tf5m = macro.timeframes['5m'];

    // Rhythm Theory: Variance between 1m and 5m averages
    const syncopation = Math.abs(tf1m.avg - tf5m.avg) / 10;
    const tempo = Math.min(180, 60 + (syncopation * 100)); // Price speed to BPM

    // Note Theory: Current price relative to 1m volatility range
    const range = tf1m.high - tf1m.low || 1;
    const pos = (this.getMeanPrice() - tf1m.low) / range;

    let notation = '';
    if (pos > 0.8) notation = '⎍[OVERTONE]';
    else if (pos > 0.5) notation = '⏀[STACCATO]';
    else if (pos > 0.2) notation = '⌸[LEGATO]';
    else notation = '⎖[SUB-BASS]';

    // Harmony Theory: Multi-TF Confluence
    const harmony = this.getMarketHarmony();

    const scoreSheet = `
[TEMPO: ${tempo.toFixed(0)} BPM]
[KEY: ${harmony.chord.split(' ')[0]}]
[PHRASING: ${notation}]
[RHYTHM: ${syncopation > 5 ? 'Syncopated' : 'Harmonic'}]
[VOICING: ${tf1m.phi > 0 ? 'Dissonant' : 'Resonant'}]
    `.trim();

    const interpretation = `
The market is currently performing in ${harmony.chord}. 
The ${notation} phrasing suggests a ${pos > 0.5 ? 'expansion' : 'contraction'} in price liquidity.
Prediction/Reality sync is at ${(this.getOverallAccuracy() * 100).toFixed(1)}%, 
indicating that the 'musical resolution' to target ${tf1m.prediction?.target || '---'} is ${(this.getOverallAccuracy() > 0.7) ? 'highly probable' : 'speculative'}.
    `.trim();

    return { scoreSheet, interpretation };
  }

  getOrchestralArrangement(): { strings: string, brass: string, woodwinds: string, percussion: string } {
    const macro = this.getMacroUniverse();
    const metrics = this.getOverallAccuracy();
    const hurst = this.getMeanPrice() > this.getMeanPrice() ? 0.6 : 0.4; // Simplified Hurst proxy for now

    return {
      strings: hurst > 0.55 ? 'Violin (Trending)' : 'Cello (Stable)',
      brass: Math.abs(macro.timeframes['1m'].phi) > 0.0008 ? 'Trumpet (Breakout)' : 'French Horn (Neutral)',
      woodwinds: metrics > 0.75 ? 'Flute (High Fidelity)' : 'Oboe (Speculative)',
      percussion: 'Timpani (Tick-Synchronized)'
    };
  }

  getOverallAccuracy(): number {
    const allRecords = Object.values(this.predictionHistories).flat();
    const validatedRecords = allRecords.filter(r => r.hit !== null);
    if (validatedRecords.length === 0) return 0;

    const hits = validatedRecords.filter(r => r.hit === true).length;
    return (hits / validatedRecords.length) * 100;
  }

  getAverageConfidence(): number {
    const active = Object.values(this.lockedPredictions).filter(p => p.price > 0);
    if (active.length === 0) return 0;
    return active.reduce((acc, p) => acc + p.confidence, 0) / active.length;
  }

  getLiveTension(): number {
    const price = this.priceHistory[this.priceHistory.length - 1]?.price || 0;
    const mean = this.getMeanPrice();
    if (mean === 0) return 0;
    return Math.abs((price - mean) / mean);
  }

  destroy(): void {
    if (this.validationCheckInterval) clearInterval(this.validationCheckInterval);
    if (this.tickSaveInterval) clearInterval(this.tickSaveInterval);
  }
}

export const selfTrainEngine = new SelfTrainEngine();
