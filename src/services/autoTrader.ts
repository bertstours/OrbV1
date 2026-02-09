import { selfTrainEngine } from './selfTrainEngine';
import { agentOrchestrator } from './agentOrchestrator';
import { supabase } from '../lib/supabase';

class AutoTrader {
    private active = false;
    private lastTradeTime = 0;
    private tradeInterval = 1000; // Check every second
    private minTradeGap = 10000; // Min 10s between trades for stability
    private timer: number | null = null;

    // Public wrapper for agentOrchestrator.logAction
    public async logAction(
        agentType: 'NANO' | 'MIDI' | 'DEEP' | 'SYSTEM',
        actionTaken: string,
        details: Record<string, unknown>
    ): Promise<void> {
        await agentOrchestrator.logAction(agentType, actionTaken, details);
    }

    public async start() {
        if (this.active) return;
        this.active = true;
        console.log('[AutoTrader] Autonomous Execution Engine STARTING...');

        // Always start the loop, regardless of initial autopilot state
        this.runLoop();
    }

    public stop() {
        this.active = false;
        if (this.timer) clearTimeout(this.timer);
    }

    private async runLoop() {
        if (!this.active) return; // Only stop if stop() was called

        try {
            await this.evaluateMarket();
        } catch (e) {
            console.error('[AutoTrader] Loop Error:', e);
        }

        this.timer = window.setTimeout(() => this.runLoop(), this.tradeInterval);
    }

    private async evaluateMarket() {
        const config = await agentOrchestrator.loadConfig();
        const now = Date.now();

        if (config.masterKillSwitch) {
            if (now % 60000 < 1000) {
                await agentOrchestrator.logAction('SYSTEM', 'HEARTBEAT', { status: 'HALTED', reason: 'Kill Switch Active' });
            }
            return;
        }

        if (!config.deepAutoPilot) {
            if (now % 60000 < 1000) {
                await agentOrchestrator.logAction('SYSTEM', 'HEARTBEAT', { status: 'STANDBY', reason: 'Auto-Pilot OFF' });
            }
            return;
        }

        const universe = selfTrainEngine.getMacroUniverse();
        const price = universe.currentPrice;
        if (price === 0) return;

        if (now - this.lastTradeTime < this.minTradeGap) return;

        // "GOLDEN WINDOW" LOGIC: Multi-timeframe Confluence
        const tf1m = universe.timeframes['1m'];
        if (!tf1m) {
            if (now % 30000 < 1000) {
                await agentOrchestrator.logAction('SYSTEM', 'DIAGNOSTIC', { reason: 'No 1m prediction available (warming up)' });
            }
            return;
        }

        const winRate = config.deepWinRate;
        const isAggressive = winRate > 85 || true; // Force aggressive for user fix

        // Thresholds shrink in aggressive mode (take more trades)
        const phiThreshold = isAggressive ? 0.00005 : 0.0001;
        const accuracyThreshold = isAggressive ? 0 : 30;

        const isStretched = Math.abs(tf1m.phi) > phiThreshold;
        const highConfidence = tf1m.accuracy >= accuracyThreshold;

        if (isStretched && highConfidence) {
            const direction = tf1m.phi > 0 ? 'SHORT' : 'LONG';
            const targetPrice = tf1m.prediction?.target || 0;

            if (targetPrice === 0) return;

            console.log(`[AutoTrader] GOLDEN WINDOW [${isAggressive ? 'AGGRESSIVE' : 'STABLE'}]: Phi=${tf1m.phi.toFixed(5)}, Direction=${direction}`);

            // Call Orchestrator to handle Governance & Execution
            const trade = await agentOrchestrator.openTrade(
                price,
                targetPrice,
                direction,
                tf1m.accuracy,
                'BTC',
                '1m'
            );

            if (trade) {
                this.lastTradeTime = now;
                console.log(`[AutoTrader] Trade Executed: ${trade.id} | ${direction} @ ${price}`);
            }
        } else {
            // DIAGNOSTIC LOOP: Tell the user exactly why we are holding off
            if (now % 30000 < 1000) {
                await agentOrchestrator.logAction('SYSTEM', 'DIAGNOSTIC', {
                    reason: 'Trade thresholds not met',
                    phi: tf1m.phi.toFixed(6),
                    phiThreshold: phiThreshold.toFixed(6),
                    accuracy: tf1m.accuracy.toFixed(1) + '%',
                    accuracyThreshold: accuracyThreshold + '%'
                });
            }
        }
    }

    public async getPortfolioHealth() {
        const { data } = await supabase.from('agent_config').select('total_portfolio_usd, deep_win_rate, deep_status').single();
        return data;
    }
}

export const autoTrader = new AutoTrader();
