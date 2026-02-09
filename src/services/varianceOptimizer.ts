import { adaptiveSegmentManager, TimeframeKey } from './adaptiveSegmentManager';
import { geminiService } from './geminiService';
import { supabase } from '../lib/supabase';

interface ActiveContext {
    timeframe: TimeframeKey;
    startPrice: number; // lockedAtPrice
    targetPrice: number; // price (predicted)
    startTime: number; // lockedAt
    targetTime: number;
    direction: string;
}

class VarianceOptimizer {
    private lastCheck: Record<TimeframeKey, number> = {
        '1m': 0, '5m': 0, '10m': 0, '30m': 0, '1h': 0
    };
    private readonly CHECK_INTERVAL = 30000; // 30 seconds

    /**
     * Monitor active predictions for deviation from expected path
     */
    public async monitor(predictions: ActiveContext[], currentPrice: number) {
        const now = Date.now();

        for (const pred of predictions) {
            if (now - this.lastCheck[pred.timeframe] < this.CHECK_INTERVAL) continue;

            this.lastCheck[pred.timeframe] = now;
            await this.analyzeDrift(pred, currentPrice);
        }
    }

    private async analyzeDrift(pred: ActiveContext, currentPrice: number) {
        const now = Date.now();
        const duration = pred.targetTime - pred.startTime;
        const elapsed = now - pred.startTime;
        const progress = Math.min(1, Math.max(0, elapsed / duration));

        if (progress < 0.1 || progress > 0.9) return; // Ignore start/end noise

        // Calculate expected price at this point (Linear for now, could be curve)
        // path = start + (target - start) * progress
        const expectedMove = pred.targetPrice - pred.startPrice;
        const expectedPrice = pred.startPrice + (expectedMove * progress);

        const deviation = currentPrice - expectedPrice;
        const deviationPct = Math.abs(deviation / pred.startPrice) * 100;

        // Variance relative to expected move
        // If we expected +10$ and we are at -10$, variance is huge.
        // Normalized variance: Deviation / |ExpectedMove|
        // If ExpectedMove is tiny, this blows up. Filter small moves.

        let varianceScore = 0;
        if (Math.abs(expectedMove) > 1) { // Min $1 move barrier
            varianceScore = Math.abs(deviation / expectedMove);
        } else {
            varianceScore = deviationPct * 10; // Fallback for stability
        }

        // THRESHOLDS
        // 0.5 = 50% deviation from path (Moderate)
        // 1.0 = 100% deviation (High - Lost tracking)
        // 2.0 = 200% (Critical failure)

        if (varianceScore > 1.0) {
            await this.handleHighVariance(pred, varianceScore, currentPrice, expectedPrice);
        }
    }

    private async handleHighVariance(pred: ActiveContext, variance: number, current: number, expected: number) {
        const msg = `[Variance] ${pred.timeframe} drift detected. Var: ${variance.toFixed(2)}. Exp: ${expected.toFixed(2)}, Act: ${current.toFixed(2)}`;
        console.log(msg);

        // 1. Notify Gemini (Thought Stream)
        // We assume Gemini wants to know about significant realities
        if (variance > 1.5 && geminiService.isInitialized()) {
            const thought = `High prediction variance in ${pred.timeframe} (${variance.toFixed(1)}x). Reality deviating from algo path.`;
            geminiService.streamThought(thought);
        }

        // 2. Adjust Segments
        // High variance usually means the model is "stiff" or "noisy".
        // Expanding the segment window usually creates a more stable mean, reducing erratic predictions.
        // Auto-expand.
        await adaptiveSegmentManager.adjustSegment(
            pred.timeframe,
            40, // Assume low accuracy since we are deviating
            variance,
            'EXPAND'
        );

        // 3. Log event
        this.logVarianceEvent(pred.timeframe, variance, current, expected);
    }

    private async logVarianceEvent(timeframe: string, variance: number, actual: number, expected: number) {
        try {
            await supabase.from('learning_events').insert({
                event_type: 'VARIANCE_DRIFT',
                timeframe,
                old_value: expected,
                new_value: actual,
                confidence: variance, // Storing variance in confidence col for now
                reason: 'Real-time drift detection'
            });
        } catch (e) {
            // Silent fail
        }
    }
}

export const varianceOptimizer = new VarianceOptimizer();
