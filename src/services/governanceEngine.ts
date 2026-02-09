/**
 * GOVERNANCE ENGINE
 * 
 * Central authority for decision-making in the Orbital AI system.
 * Enforces the ownership hierarchy defined in GOVERNANCE_ARCHITECTURE.md
 * 
 * Authority Levels:
 * 0. USER - Absolute override (kill switch, manual controls)
 * 1. GEMINI - Strategic intelligence (veracity, risk, auto-tune approval)
 * 2. MIDI - Safety monitoring (Hurst-based vetos, cannot be overridden by AI)
 * 3. DEEP - Learning & optimization (parameter recommendations)
 * 4. NANO - Execution (trade signals, entry/exit)
 */

import { supabase } from '../lib/supabase';
import { geminiService } from './geminiService';
import { openAIService } from './openAIService';
import { thirdwebNebulaService } from './thirdwebNebulaService';
import { IAIService } from './IAIService';

export type AuthorityLevel = 'USER' | 'GEMINI' | 'MIDI' | 'DEEP' | 'NANO' | 'SYSTEM';
export type DecisionType =
    | 'TRADE_OPEN'
    | 'TRADE_CLOSE'
    | 'PARAMETER_TUNE'
    | 'SAFETY_VETO'
    | 'SYSTEM_HALT'
    | 'RISK_ASSESSMENT';

export interface DecisionRequest {
    type: DecisionType;
    proposedBy: AuthorityLevel;
    context: {
        assetSymbol?: string;
        entryPrice?: number;
        targetPrice?: number;
        direction?: 'LONG' | 'SHORT';
        phi?: number;
        syncPercent?: number;
        hurstExponent?: number;
        currentBeta?: number;
        currentTau?: number;
        proposedBeta?: number;
        proposedTau?: number;
        winRate?: number;
        reason?: string;
    };
}

export interface DecisionResult {
    approved: boolean;
    decidedBy: AuthorityLevel;
    reason: string;
    confidence: number;
    vetoes: { level: AuthorityLevel; reason: string }[];
    approvals: { level: AuthorityLevel; confidence: number }[];
    timestamp: number;
}

export interface GovernanceConfig {
    masterKillSwitch: boolean;
    vetoActive: boolean;
    hurstExponent: number;
    deepAutoPilot: boolean;
    geminiEnabled: boolean;
    minVeracityConfidence: number;
    minSyncPercent: number;
}

class GovernanceEngine {
    private config: GovernanceConfig = {
        masterKillSwitch: false,
        vetoActive: false,
        hurstExponent: 0.5,
        deepAutoPilot: false,
        geminiEnabled: false,
        minVeracityConfidence: 0.10,
        minSyncPercent: 10,
    };

    private decisionLog: DecisionResult[] = [];
    private activeBrain: IAIService = geminiService;

    public async setBrain(brainId: string) {
        console.log(`[Governance] Switching Strategic Brain to: ${brainId}`);
        if (brainId === 'OPENAI') this.activeBrain = openAIService;
        else if (brainId === 'NEBULA') this.activeBrain = thirdwebNebulaService;
        else this.activeBrain = geminiService;

        if (!this.activeBrain.initialized) {
            try {
                await this.activeBrain.initialize();
            } catch (err) {
                console.error(`[Governance] Failed to initialize brain ${brainId}:`, err);
            }
        }
    }

    public getActiveBrain(): IAIService {
        return this.activeBrain;
    }

    async initialize(): Promise<void> {
        await this.loadConfig();
        this.config.geminiEnabled = geminiService.initialized;
        console.log('[Governance] Initialized with Gemini:', this.config.geminiEnabled);
    }

    private async loadConfig(): Promise<void> {
        try {
            const { data } = await supabase
                .from('agent_config')
                .select('master_kill_switch, veto_active, hurst_exponent, deep_auto_pilot')
                .eq('config_key', 'default')
                .maybeSingle();

            if (data) {
                this.config.masterKillSwitch = data.master_kill_switch ?? false;
                this.config.vetoActive = data.veto_active ?? false;
                this.config.hurstExponent = Number(data.hurst_exponent) || 0.5;
                this.config.deepAutoPilot = data.deep_auto_pilot ?? false;
            }
        } catch (err) {
            console.warn('[Governance] Config load failed, using defaults');
        }
    }

    /**
     * LEVEL 0: USER AUTHORITY CHECK
     * Absolute override - cannot be bypassed by any AI component
     */
    private checkUserAuthority(): { blocked: boolean; reason?: string } {
        if (this.config.masterKillSwitch) {
            return { blocked: true, reason: 'Master Kill Switch Active (USER OVERRIDE)' };
        }
        return { blocked: false };
    }

    /**
     * LEVEL 2: MIDI SAFETY CHECK
     * Cannot be overridden by GEMINI, DEEP, or NANO
     * Only USER can override via manual controls
     */
    private checkMidiSafety(hurstExponent?: number): { blocked: boolean; reason?: string } {
        const h = hurstExponent ?? this.config.hurstExponent;

        // Noise zone detection (random walk)
        if (h >= 0.49 && h <= 0.51) {
            return {
                blocked: true,
                reason: `MIDI SAFETY VETO: Random walk detected (H=${h.toFixed(3)})`
            };
        }

        // Dangerous trend/plasticity
        if (h > 0.65) {
            return {
                blocked: true,
                reason: `MIDI SAFETY VETO: High plasticity/dangerous trend (H=${h.toFixed(3)})`
            };
        }

        // General veto flag
        if (this.config.vetoActive) {
            return {
                blocked: true,
                reason: 'MIDI SAFETY VETO: Active veto flag'
            };
        }

        return { blocked: false };
    }

    /**
     * LEVEL 1: GEMINI STRATEGIC CHECK
     * Has authority over NANO trade proposals and DEEP parameter recommendations
     * Cannot override USER or MIDI
     */
    private async checkGeminiAuthority(
        request: DecisionRequest
    ): Promise<{ approved: boolean; confidence: number; reason: string }> {
        // If Gemini is not available, defer to DEEP (with reduced confidence)
        if (!this.config.geminiEnabled || !geminiService.isInitialized()) {
            return {
                approved: true,
                confidence: 0.80,
                reason: 'Gemini unavailable - deferred to algorithmic decision'
            };
        }

        // For trade decisions, require veracity clearance
        if (request.type === 'TRADE_OPEN' && request.context.entryPrice && request.context.targetPrice) {
            try {
                // Get recent trade performance for context
                const { data: recentTrades } = await supabase
                    .from('orbital_trades')
                    .select('profit_loss, veracity_score, status')
                    .eq('asset_symbol', request.context.assetSymbol || 'BTC')
                    .order('created_at', { ascending: false })
                    .limit(50);

                const clearance = await this.activeBrain.generateVeracityClearance({
                    asset_symbol: request.context.assetSymbol || 'BTC',
                    entry_price: request.context.entryPrice,
                    target_price: request.context.targetPrice,
                    direction: request.context.direction || 'LONG',
                    veracity_score: (request.context.syncPercent || 95) / 100,
                    current_beta: request.context.currentBeta || 0.85,
                    current_tau: request.context.currentTau || 1.0,
                    recent_win_rate: request.context.winRate || 0,
                    last_50_trades: (recentTrades || []).map((t: any) => ({
                        profit_loss: Number(t.profit_loss),
                        veracity_score: Number(t.veracity_score),
                        status: t.status
                    }))
                });

                if (clearance) {
                    return {
                        approved: clearance.clearance_granted,
                        confidence: clearance.veracity_confidence_score,
                        reason: clearance.clearance_granted
                            ? `Gemini approved: ${clearance.reasoning_path?.decision_rationale || 'Trade viable'}`
                            : `Gemini rejected: ${clearance.reasoning_path?.risk_evaluation || 'Risk too high'}`
                    };
                }
            } catch (err) {
                console.warn('[Governance] Gemini clearance failed, deferring to DEEP');
                return {
                    approved: true,
                    confidence: 0.55,
                    reason: 'Gemini clearance failed - deferred with reduced confidence'
                };
            }
        }

        // For parameter tuning, Gemini reviews but doesn't block
        if (request.type === 'PARAMETER_TUNE') {
            // Gemini can suggest modifications but DEEP has primary authority
            return {
                approved: true,
                confidence: 0.80,
                reason: 'Gemini acknowledges parameter adjustment'
            };
        }

        // Default approval for other decision types
        return {
            approved: true,
            confidence: 0.75,
            reason: 'Gemini defers to lower authority'
        };
    }

    /**
     * LEVEL 3: DEEP LEARNING CHECK
     * Validates against learned parameters and performance history
     */
    private async checkDeepAuthority(
        request: DecisionRequest
    ): Promise<{ approved: boolean; confidence: number; reason: string }> {
        // DEEP checks if the trade aligns with learned optimal conditions
        const { context } = request;

        // Check sync percentage threshold
        if (context.syncPercent !== undefined && context.syncPercent < this.config.minSyncPercent) {
            return {
                approved: false,
                confidence: 0.30,
                reason: `DEEP: Sync ${context.syncPercent.toFixed(1)}% below threshold ${this.config.minSyncPercent}%`
            };
        }

        // Check if win rate justifies aggressive trading
        if (context.winRate !== undefined && context.winRate < 30) {
            return {
                approved: true,
                confidence: 0.40,
                reason: `DEEP: Low win rate ${context.winRate.toFixed(0)}% - proceed with caution`
            };
        }

        // High win rate = high confidence
        if (context.winRate !== undefined && context.winRate > 70) {
            return {
                approved: true,
                confidence: 0.90,
                reason: `DEEP: Excellent win rate ${context.winRate.toFixed(0)}% - high confidence`
            };
        }

        return {
            approved: true,
            confidence: 0.70,
            reason: 'DEEP: Conditions within acceptable parameters'
        };
    }

    /**
     * MAIN DECISION FUNCTION
     * Processes a decision request through the authority hierarchy
     */
    async requestDecision(request: DecisionRequest): Promise<DecisionResult> {
        await this.loadConfig(); // Refresh config

        const result: DecisionResult = {
            approved: false,
            decidedBy: 'SYSTEM',
            reason: '',
            confidence: 0,
            vetoes: [],
            approvals: [],
            timestamp: Date.now()
        };

        // LEVEL 0: USER CHECK (Absolute)
        const userCheck = this.checkUserAuthority();
        if (userCheck.blocked) {
            result.decidedBy = 'USER';
            result.reason = userCheck.reason!;
            result.vetoes.push({ level: 'USER', reason: userCheck.reason! });
            await this.logDecision(request, result);
            return result;
        }

        // LEVEL 2: MIDI SAFETY CHECK (Cannot be overridden by AI)
        const midiCheck = this.checkMidiSafety(request.context.hurstExponent);
        if (midiCheck.blocked) {
            result.decidedBy = 'MIDI';
            result.reason = midiCheck.reason!;
            result.vetoes.push({ level: 'MIDI', reason: midiCheck.reason! });
            await this.logDecision(request, result);
            return result;
        }

        // LEVEL 1: GEMINI STRATEGIC CHECK
        const geminiCheck = await this.checkGeminiAuthority(request);
        if (!geminiCheck.approved) {
            result.decidedBy = 'GEMINI';
            result.reason = geminiCheck.reason;
            result.confidence = geminiCheck.confidence;
            result.vetoes.push({ level: 'GEMINI', reason: geminiCheck.reason });
            await this.logDecision(request, result);
            return result;
        }
        result.approvals.push({ level: 'GEMINI', confidence: geminiCheck.confidence });

        // LEVEL 3: DEEP LEARNING CHECK
        const deepCheck = await this.checkDeepAuthority(request);
        if (!deepCheck.approved) {
            result.decidedBy = 'DEEP';
            result.reason = deepCheck.reason;
            result.confidence = deepCheck.confidence;
            result.vetoes.push({ level: 'DEEP', reason: deepCheck.reason });
            await this.logDecision(request, result);
            return result;
        }
        result.approvals.push({ level: 'DEEP', confidence: deepCheck.confidence });

        // ALL CHECKS PASSED
        result.approved = true;
        result.decidedBy = 'SYSTEM';

        // Calculate final confidence as weighted average
        const totalConfidence = result.approvals.reduce((sum, a) => sum + a.confidence, 0);
        result.confidence = totalConfidence / result.approvals.length;

        result.reason = `Approved by all authorities (Gemini: ${geminiCheck.confidence.toFixed(0)}%, DEEP: ${deepCheck.confidence.toFixed(0)}%)`;

        await this.logDecision(request, result);
        return result;
    }

    /**
     * Specific method for trade decisions
     */
    async canOpenTrade(
        assetSymbol: string,
        entryPrice: number,
        targetPrice: number,
        direction: 'LONG' | 'SHORT',
        syncPercent: number,
        hurstExponent: number,
        winRate: number,
        beta: number,
        tau: number
    ): Promise<DecisionResult> {
        return this.requestDecision({
            type: 'TRADE_OPEN',
            proposedBy: 'NANO',
            context: {
                assetSymbol,
                entryPrice,
                targetPrice,
                direction,
                syncPercent,
                hurstExponent,
                winRate,
                currentBeta: beta,
                currentTau: tau
            }
        });
    }

    /**
     * Specific method for parameter tuning
     */
    async canTuneParameters(
        proposedBy: AuthorityLevel,
        currentBeta: number,
        proposedBeta: number,
        currentTau: number,
        proposedTau: number,
        reason: string
    ): Promise<DecisionResult> {
        return this.requestDecision({
            type: 'PARAMETER_TUNE',
            proposedBy,
            context: {
                currentBeta,
                proposedBeta,
                currentTau,
                proposedTau,
                reason
            }
        });
    }

    /**
     * Log decision to database for audit trail
     */
    private async logDecision(request: DecisionRequest, result: DecisionResult): Promise<void> {
        try {
            await supabase.from('governance_decisions').insert({
                decision_type: request.type,
                proposed_by: request.proposedBy,
                decided_by: result.decidedBy,
                approved: result.approved,
                confidence: result.confidence,
                reason: result.reason,
                context: request.context,
                vetoes: result.vetoes,
                approvals: result.approvals,
                created_at: new Date(result.timestamp).toISOString()
            });
        } catch (err) {
            console.warn('[Governance] Failed to log decision:', err);
        }

        // Keep local log
        this.decisionLog.push(result);
        if (this.decisionLog.length > 100) {
            this.decisionLog.shift();
        }
    }

    /**
     * Get recent decisions for UI display
     */
    getRecentDecisions(limit: number = 10): DecisionResult[] {
        return [...this.decisionLog].reverse().slice(0, limit);
    }

    /**
     * Get current governance config
     */
    getConfig(): GovernanceConfig {
        return { ...this.config };
    }

    /**
     * Update config (called when agent_config changes)
     */
    updateConfig(updates: Partial<GovernanceConfig>): void {
        this.config = { ...this.config, ...updates };
    }
}

export const governanceEngine = new GovernanceEngine();
