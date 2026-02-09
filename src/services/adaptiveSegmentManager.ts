import { supabase } from '../lib/supabase';

export type TimeframeKey = '1m' | '5m' | '10m' | '30m' | '1h';

interface SegmentConfig {
    min: number;
    max: number;
    current: number;
    lastAdjustment: number; // timestamp
}

class AdaptiveSegmentManager {
    private configs: Record<TimeframeKey, SegmentConfig> = {
        '1m': { min: 5, max: 60, current: 10, lastAdjustment: 0 },
        '5m': { min: 10, max: 120, current: 20, lastAdjustment: 0 },
        '10m': { min: 20, max: 240, current: 40, lastAdjustment: 0 },
        '30m': { min: 60, max: 480, current: 120, lastAdjustment: 0 },
        '1h': { min: 120, max: 720, current: 240, lastAdjustment: 0 }
    };

    constructor() {
        this.loadConfigs();
    }

    private async loadConfigs() {
        try {
            // In a real persistence scenario, we'd load from DB here.
            // For now, we utilize the defaults, effectively resetting on reload, 
            // but we will implement DB persistence in a later step if needed for long-term memory.
            // The user wants "Real-time" adjustment, so in-memory is critical for now.
        } catch (err) {
            console.warn('[SegmentManager] Failed to load configs', err);
        }
    }

    public getLookbackMinutes(timeframe: TimeframeKey): number {
        return this.configs[timeframe].current;
    }

    /**
     * Adjusts the segment size for a specific timeframe based on performance feedback.
     * @param timeframe The timeframe to adjust
     * @param accuracy Recent prediction accuracy (0-100)
     * @param variance The variance gap (0.0 - 1.0+)
     * @param action Explicit direction: 'EXPAND' | 'CONTRACT' | 'MAINTAIN'
     */
    public async adjustSegment(
        timeframe: TimeframeKey,
        accuracy: number,
        variance: number,
        action?: 'EXPAND' | 'CONTRACT' | 'MAINTAIN'
    ): Promise<{ old: number, new: number, reason: string }> {
        const config = this.configs[timeframe];
        const old = config.current;
        let adjustment = 0;
        let reason = '';

        // Logic: 
        // If explicit action is provided, follow it.
        // Else, deduce from accuracy/variance.

        if (action) {
            if (action === 'EXPAND') adjustment = 5;
            else if (action === 'CONTRACT') adjustment = -5;
        } else {
            // Auto-logic
            if (accuracy < 50) {
                // Very poor accuracy -> likely too much noise -> Increase smoothing (Expand)
                // OR -> signal is completely wrong.
                // Usually, increasing lookback smooths out noise.
                adjustment = 5;
                reason = 'Low accuracy (<50%), expanding window for noise reduction';
            } else if (accuracy > 90) {
                // High accuracy -> we are locked in.
                // Maybe try to tighten to catch turns faster? Or just maintain?
                // Let's slight contract to be more responsive if variance is low.
                if (variance < 0.1) {
                    adjustment = -2;
                    reason = 'High accuracy & low variance, contracting for responsiveness';
                }
            } else {
                // Moderate accuracy (50-90)
                // If variance is high, we might need more data.
                if (variance > 0.5) {
                    adjustment = 5;
                    reason = 'High variance, expanding window';
                }
            }
        }

        // Apply adjustment
        let newValue = old + adjustment;

        // Clamp
        newValue = Math.max(config.min, Math.min(config.max, newValue));

        // Update
        if (newValue !== old) {
            this.configs[timeframe].current = newValue;
            config.lastAdjustment = Date.now();

            // Log to Supabase (Async)
            this.logAdjustment(timeframe, old, newValue, reason || 'Auto-adjustment');
        }

        return { old, new: newValue, reason };
    }

    private async logAdjustment(timeframe: TimeframeKey, oldVal: number, newVal: number, reason: string) {
        try {
            await supabase.from('agent_actions').insert({
                agent_id: 'DEEP', // Attributing to DEEP layer
                action_type: 'SEGMENT_ADJUST',
                details: {
                    timeframe,
                    old_window_minutes: oldVal,
                    new_window_minutes: newVal,
                    reason
                }
            });
        } catch (e) {
            console.error('[SegmentManager] Failed to log adjustment', e);
        }
    }
}

export const adaptiveSegmentManager = new AdaptiveSegmentManager();
