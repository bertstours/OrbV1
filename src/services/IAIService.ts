export interface VeracityClearance {
    reasoning_path: {
        market_analysis: string;
        veracity_assessment: string;
        risk_evaluation: string;
        decision_rationale: string;
        confidence_breakdown: string;
    };
    veracity_confidence_score: number;
    clearance_granted: boolean;
    recommended_adjustments?: {
        beta?: number;
        tau?: number;
        sensitivity?: number;
    };
}

export interface IntelligenceResult {
    memorandum: string;
    config: any;
    confidence: number;
}

export interface IntelligenceProvider {
    id: string;
    name: string;
    icon?: string;
}

export interface IAIService {
    initialized: boolean;
    currentModelName: string;
    availableModels: { id: string; name: string; cost: string }[];

    initialize(): Promise<void>;
    chat(message: string, userEmail?: string): Promise<string>;
    generateVeracityClearance(context: any): Promise<VeracityClearance | null>;
    generateThinkingArtifact(prompt: string): Promise<IntelligenceResult | null>;
    onThoughtStream(callback: (thought: string) => void): void;
    onAutoTune(callback: (params: any, reason: string) => void): void;
    streamThought(text: string): void;
}
