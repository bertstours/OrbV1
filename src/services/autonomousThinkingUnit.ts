import { supabase } from '../lib/supabase';
import { geminiService } from './geminiService';
import { agentOrchestrator } from './agentOrchestrator';

class AutonomousThinkingUnit {
    private isRunning: boolean = false;
    private intervalMs: number = 300000; // Optimize every 5 minutes
    private loopId: any = null;

    async start() {
        if (this.isRunning) return;
        this.isRunning = true;
        console.log('[Maestro] Autonomous Thinking Unit IGNITED.');
        this.runLoop();
    }

    stop() {
        this.isRunning = false;
        if (this.loopId) clearTimeout(this.loopId);
    }

    private async runLoop() {
        if (!this.isRunning) return;

        try {
            await this.performStrategyAudit();
            await this.syncIntelligence();
        } catch (err) {
            console.error('[Maestro] Autonomous failure:', err);
        }

        this.loopId = setTimeout(() => this.runLoop(), this.intervalMs);
    }

    /**
     * AI analyzes its own performance and perfects its theory
     */
    private async performStrategyAudit() {
        console.log('[Maestro] Performing Autonomous Strategy Audit...');

        // 1. Fetch recent performance metrics
        const { data: recentTrades } = await supabase
            .from('orbital_trades')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50);

        const winRate = recentTrades ?
            (recentTrades.filter((t: any) => t.status === 'CLOSED' && Number(t.profit_loss) > 0).length /
                recentTrades.filter((t: any) => t.status === 'CLOSED').length) * 100 : 0;

        // 2. Ask Gemini to "Perfectionize" the theory
        const prompt = `
      Current Portfolio Win Rate: ${winRate.toFixed(1)}%
      Recent Trades Analysis: ${JSON.stringify(recentTrades?.slice(0, 10))}
      
      You are the Maestro. Refine our "Harmonic Trading Theory".
      Should we increase sensitivity to Phi? Adjust Tau? 
      Assign a new musical arrangement for the Grand Orchestra.
      
      Respond with:
      1. New Config Parameters (JSON)
      2. Strategic Memorandum (Text)
    `;

        // This uses the general chat or a specialized method
        const thought = await geminiService.generateThinkingArtifact(prompt);

        if (thought) {
            // 3. Store the thought in agent_actions
            await supabase.from('agent_actions').insert({
                agent_type: 'GEMINI',
                action_taken: 'STRATEGY_PERFECTION',
                details: {
                    thought: thought.memorandum,
                    suggested_config: thought.config,
                    win_rate: winRate
                }
            });

            // 4. Autonomously update config if confidence is high
            if (thought.confidence > 0.8) {
                await agentOrchestrator.updateConfig(thought.config);
                console.log('[Maestro] Theory perfected. Config updated autonomously.');
            }
        }
    }

    /**
     * Transfer data between units for priority goals
     */
    private async syncIntelligence() {
        // Logic to move summarized data from price_ticks to more permanent analytics if needed
        // For now, let's just log heartbeats
        console.log('[Maestro] Intelligence Synced across all units.');
    }
}

export const autonomousThinkingUnit = new AutonomousThinkingUnit();
