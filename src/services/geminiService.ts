import { GoogleGenerativeAI, GenerativeModel, ChatSession, SchemaType } from '@google/generative-ai';
import { supabase, getAdminCredentials, getActiveGeminiKeyName, setActiveGeminiKey } from '../lib/supabase';
import { layerBus } from './layerBus';
import { selfTrainEngine } from './selfTrainEngine';
import { IAIService, VeracityClearance, IntelligenceResult } from './IAIService';



// Types now imported from IAIService.ts

interface TradeContext {
  asset_symbol: string;
  entry_price: number;
  target_price: number;
  direction: 'LONG' | 'SHORT';
  veracity_score: number;
  current_beta: number;
  current_tau: number;
  recent_win_rate: number;
  last_50_trades: Array<{
    profit_loss: number;
    veracity_score: number;
    status: string;
  }>;
}

interface AutoTuneParams {
  beta?: number;
  tau?: number;
  sensitivity?: number;
}

const updateSystemParametersTool = {
  name: 'update_system_parameters',
  description: 'Automatically adjust trading system parameters (beta, tau, sensitivity) when performance degrades. Use this when win rate drops below 90% or when detecting systematic inefficiencies.',
  parameters: {
    type: SchemaType.OBJECT,
    properties: {
      beta: {
        type: SchemaType.NUMBER,
        description: 'Beta parameter controlling prediction elasticity (0.1 to 1.0). Higher = more adaptive to recent data.'
      },
      tau: {
        type: SchemaType.NUMBER,
        description: 'Tau parameter controlling temporal decay (0.5 to 1.0). Higher = longer memory of historical patterns.'
      },
      sensitivity: {
        type: SchemaType.NUMBER,
        description: 'Sensitivity threshold for trade triggers (0.5 to 1.0). Higher = more conservative entries.'
      },
      reason: {
        type: SchemaType.STRING,
        description: 'Detailed explanation of why these adjustments are necessary based on observed market conditions.'
      }
    },
    required: ['reason']
  }
};

class GeminiService implements IAIService {
  private genAI: GoogleGenerativeAI | null = null;
  private apiKey: string | null = null;
  public initialized = false;
  private deepModel: GenerativeModel | null = null;
  private nanoModel: GenerativeModel | null = null;
  private chatModel: GenerativeModel | null = null;
  private onThoughtStreamCallback: ((thought: string) => void) | null = null;
  private onAutoTuneCallback: ((params: AutoTuneParams, reason: string) => void) | null = null;
  private conversationHistory: any[] = [];
  private maxHistoryLength = 50;
  private chatSession: ChatSession | null = null;
  public currentModelName = 'gemini-2.5-flash';
  public availableModels: { id: string; name: string; cost: string }[] = [];

  constructor() {
    // Default fallback list for the Orbital 2.5 environment
    this.availableModels = [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Standard)', cost: 'Low' },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (Ultra)', cost: 'High' },
      { id: 'gemini-flash-latest', name: 'Gemini Flash (Latest)', cost: 'Low' }
    ];
  }

  async initialize() {
    if (this.initialized) return;

    try {
      console.log('[Gemini] Searching for API credentials in all sources...');
      const creds = await getAdminCredentials();

      // 1. Check for user-selected Active Key
      const activeKeyName = await getActiveGeminiKeyName();
      let apiKeyData = null;

      if (activeKeyName) {
        apiKeyData = creds.find(c => c.key_name === activeKeyName);
        if (apiKeyData) {
          console.log(`[Gemini] Using explicitly active key: ${activeKeyName}`);
        }
      }

      // 2. Fallback: Search for any Gemini key if no active one or active one missing
      if (!apiKeyData) {
        apiKeyData = creds.find(c =>
          c.key_name.toLowerCase() === 'gemini' ||
          c.key_name.toLowerCase().includes('gemini') ||
          c.key_name.toLowerCase().includes('google_api')
        );
      }

      if (!apiKeyData?.key_value) {
        console.warn('[Gemini] No Gemini key found in database. Checking environment...');
        const envKey = import.meta.env.VITE_GEMINI_API_KEY;
        if (!envKey) {
          const msg = 'Gemini API key not found. Please add VITE_GEMINI_API_KEY to your .env file or add a "GEMINI_API_KEY" entry in the Admin -> Credentials panel.';
          console.error(`[Gemini] ${msg}`);
          throw new Error(msg);
        }
        this.apiKey = envKey.trim();
      } else {
        this.apiKey = apiKeyData.key_value.trim();
      }

      console.log(`[Gemini] Initialized with key: ${(this.apiKey || '').substring(0, 5)}...`);
      // Load model preference
      const { data: modelControl } = await supabase
        .from('system_controls')
        .select('*')
        .eq('control_name', 'GEMINI_MODEL')
        .single();

      // 3. Dynamic Model Validation & Discovery
      // We scan what's actually available to this key/region to stop guessing.
      await this.validateAndAutoSelectModel();

      if (modelControl?.metadata?.model) {
        // If user has a preference, check if it's in our validated list
        const preferred = modelControl.metadata.model;
        const isAvailable = this.availableModels.find(m => m.id === preferred);

        if (isAvailable) {
          this.currentModelName = preferred;
        } else {
          console.warn(`[Gemini] Saved preference '${preferred}' not found in available models. Keeping auto-selected '${this.currentModelName}'.`);
        }
      }

      console.log(`[Gemini] Initializing models with: ${this.currentModelName}`);

      this.genAI = new GoogleGenerativeAI(this.apiKey!);

      const ORBITAL_CORE_DOCS = `
      ORBITAL SYSTEM DEFINITIONS:
      1. φ (Phi) - System Tension: Normalized divergence of price from the segmental mean. High Phi (>0.5) indicates extreme overstretch/rubber-band effect.
      2. β (Beta) - Learning Elasticity: Controls prediction reactivity (0.1 to 1.0). High Beta makes the system react faster to new noise.
      3. Convergence: The speed at which price is returning to the segmental mean.
      4. Hardening: The resistance of a trend against segmental reversals. Strong hardening suggests continuation regardless of mean reversion signals.
      5. Segmental Universe: Data is processed in discrete timeframes (1m, 5m, 10m, 30m, 1h). Each acts as a "counter" that tracks its own local mean and tension.
      6. Governance: DEEP AGENT is the highest authority. You oversee NANO (instant scalping) and MIDI (swing trends).
      1. φ (Phi) - System Tension: Normalized divergence of price from the segmental mean.
      2. β (Beta) - Learning Elasticity: Controls prediction reactivity.
      3. τ (Tau) - Decay Constant: Speed of segmental memory expiration.
      4. Veracity: The "truth" of the AI's prediction relative to realized price action.
      `;

      const POLICY_CONSTITUTION = `
      CAPITAL ALLOCATION GOVERNANCE (YOUR CORE DUTY):
      - The $100 portfolio is allocated piecemeal to each timeframe counter (1m, 5m, 10m, 30m, 1h).
      - Better-performing counters EARN MORE allocation through natural selection.
      - Allocation range: $1 to $30 per timeframe based on merit (accuracy over 7 days).
      - You can reallocate capital between counters when Auto mode is enabled.
      - Max loss per trade: 3% of allocated volume (hard stop-loss).
      
      PREDICTION INDEPENDENCE PRINCIPLE:
      - Each timeframe counter predicts AUTONOMOUSLY without veto interference.
      - Predictions are NEVER vetoed. Learning happens freely.
      - Only trade EXECUTION has safety gates (Hurst check, stop-loss, your clearance).
      
      TRADE COORDINATION:
      - All counters vote on direction before trade.
      - Kill parameters apply to trades only (not predictions).
      - You are the final approver for trade execution with veracity clearance.
      
      YOUR DUTIES:
      1. Reallocate capital toward high-accuracy counters.
      2. Reduce allocation for poor performers (Darwinian selection).
      3. Adjust segment windows per timeframe to optimize accuracy.
      4. Provide intelligent trade clearance with stop-loss enforcement.
      5. Discuss strategy with the Admin as an expert when asked.
      `;

      const apiVersion = this.getApiVersion();

      this.deepModel = this.genAI.getGenerativeModel({
        model: this.currentModelName,
        systemInstruction: `You are the ORBITAL HARMONY CONDUCTOR.
          ${ORBITAL_CORE_DOCS}
          ${POLICY_CONSTITUTION}
          Your Core Mandate: Achieve HARMONY through TRUTHFUL ANALYSIS of price and rhythm.`,
        tools: [{ functionDeclarations: [updateSystemParametersTool] }] as any
      }, { apiVersion });

      this.nanoModel = this.genAI.getGenerativeModel({
        model: this.currentModelName,
        systemInstruction: `You are the RHYTHM ANALYST. ${ORBITAL_CORE_DOCS} 
        Translate instant price action into "Price Music".`
      }, { apiVersion });

      this.chatModel = this.genAI.getGenerativeModel({
        model: this.currentModelName,
        systemInstruction: `You are the Orbital Command Intelligence. 
        ${ORBITAL_CORE_DOCS} 
        ${POLICY_CONSTITUTION}
        You control system physics through tools. Use Phi, Beta, and Capital Allocation to guide the user.`,
        tools: [{
          functionDeclarations: [
            {
              name: "update_system_parameter",
              description: "Updates a core algorithm parameter.",
              parameters: {
                type: SchemaType.OBJECT,
                properties: {
                  parameter: { type: SchemaType.STRING, enum: ["beta", "tau", "sensitivity", "segmentWeight"] },
                  value: { type: SchemaType.NUMBER },
                  reason: { type: SchemaType.STRING }
                },
                required: ["parameter", "value", "reason"]
              }
            },
            {
              name: "adjust_timeframe_allocation",
              description: "Adjusts capital allocation for a timeframe.",
              parameters: {
                type: SchemaType.OBJECT,
                properties: {
                  timeframe: { type: SchemaType.STRING, enum: ["1m", "5m", "10m", "30m", "1h"] },
                  new_allocation_usd: { type: SchemaType.NUMBER },
                  reason: { type: SchemaType.STRING }
                },
                required: ["timeframe", "new_allocation_usd", "reason"]
              }
            },
            {
              name: "get_supabase_logs",
              description: "Retrieves recent system logs.",
              parameters: {
                type: SchemaType.OBJECT,
                properties: {
                  log_type: { type: SchemaType.STRING, enum: ["price_ticks", "prediction_history", "orbital_trades", "agent_actions", "governance_decisions", "timeframe_allocations", "strategy_discussions"] },
                  limit: { type: SchemaType.NUMBER }
                },
                required: ["log_type"]
              }
            }
          ]
        }] as any
      }, { apiVersion });

      this.initialized = true;
      this.startChatSession();
      console.log('[Gemini] Service fully operational.');
    } catch (err) {
      console.error('[Gemini] Init failed:', err);
      throw err;
    }
  }

  async generateVeracityClearance(context: TradeContext): Promise<VeracityClearance | null> {
    if (!this.initialized || !this.deepModel) {
      console.warn('[Gemini] Service not initialized');
      return null;
    }

    try {
      const prompt = `VERACITY CLEARANCE REQUEST

Asset: ${context.asset_symbol}
Entry Price: $${context.entry_price}
Target Price: $${context.target_price}
Direction: ${context.direction}
Prediction Veracity Score: ${context.veracity_score}
Current Beta: ${context.current_beta}
Current Tau: ${context.current_tau}
Recent Win Rate: ${(context.recent_win_rate * 100).toFixed(1)}%

      Last 50 Trades Performance:
${this.summarizeTrades(context.last_50_trades)}

Analyze this trade proposal and provide your veracity clearance decision.
      ${context.recent_win_rate < 0.90 ? '\n⚠️ WIN RATE BELOW 90% - Consider calling update_system_parameters to auto-tune the system.' : ''} `;

      this.conversationHistory.push({
        role: 'user',
        parts: [{ text: prompt }]
      });

      if (this.conversationHistory.length > this.maxHistoryLength * 2) {
        this.conversationHistory = this.conversationHistory.slice(-this.maxHistoryLength * 2);
      }

      const chat = this.deepModel.startChat({
        history: this.conversationHistory.slice(0, -1)
      });

      const result = await chat.sendMessage(prompt);
      const response = result.response;

      if (this.onThoughtStreamCallback) {
        const fullText = response.text();
        this.streamThought(fullText);
      }

      const functionCall = response.functionCalls?.()?.[0];
      if (functionCall && functionCall.name === 'update_system_parameters') {
        await this.handleAutoTune(functionCall.args, context.asset_symbol);
      }

      this.conversationHistory.push({
        role: 'model',
        parts: [{ text: response.text() }]
      });

      const clearance = this.parseVeracityClearance(response.text());

      await this.logThought({
        trade_id: null,
        agent_type: 'DEEP',
        model_name: 'gemini-1.5-pro',
        reasoning_path: clearance?.reasoning_path || {},
        veracity_confidence_score: clearance?.veracity_confidence_score || 0,
        function_calls: functionCall ? [functionCall] : [],
        auto_tuning_triggered: !!functionCall,
        parameters_adjusted: functionCall?.args || {},
        asset_symbol: context.asset_symbol
      });

      return clearance;
    } catch (err) {
      console.error('[Gemini] Veracity clearance failed:', err);
      return null;
    }
  }

  private summarizeTrades(trades: TradeContext['last_50_trades']): string {
    if (trades.length === 0) return 'No trade history available';

    const wins = trades.filter(t => t.profit_loss > 0).length;
    const losses = trades.filter(t => t.profit_loss < 0).length;
    const totalPnL = trades.reduce((sum, t) => sum + t.profit_loss, 0);
    const avgVeracity = trades.reduce((sum, t) => sum + t.veracity_score, 0) / trades.length;

    return `Wins: ${wins} | Losses: ${losses} | Total P & L: $${totalPnL.toFixed(2)} | Avg Veracity: ${avgVeracity.toFixed(3)} `;
  }

  private parseVeracityClearance(text: string): VeracityClearance | null {
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      return {
        reasoning_path: {
          market_analysis: text,
          veracity_assessment: 'Unable to parse structured response',
          risk_evaluation: 'Unknown',
          decision_rationale: 'Fallback approval',
          confidence_breakdown: 'Parser failed'
        },
        veracity_confidence_score: 0.5,
        clearance_granted: true
      };
    } catch (err) {
      console.error('[Gemini] Parse error:', err);
      return null;
    }
  }

  private async handleAutoTune(params: any, assetSymbol: string) {
    console.log(`[DEEP] RE - TUNING SYSTEM: Adjusting parameters based on performance degradation`);
    console.log('[DEEP] Parameters:', params);

    if (this.onAutoTuneCallback && params.reason) {
      const tuneParams: AutoTuneParams = {};
      if (params.beta !== undefined) tuneParams.beta = params.beta;
      if (params.tau !== undefined) tuneParams.tau = params.tau;
      if (params.sensitivity !== undefined) tuneParams.sensitivity = params.sensitivity;

      this.onAutoTuneCallback(tuneParams, params.reason);
    }

    await supabase
      .from('agent_actions')
      .insert({
        asset_symbol: assetSymbol,
        agent_type: 'DEEP',
        action_taken: 'ADMIN_TUNE',
        details: {
          auto_tuned: true,
          parameters: params,
          reason: params.reason
        }
      });
  }

  public streamThought(thought: string) {
    if (!this.onThoughtStreamCallback) return;

    const words = thought.split(' ');
    let index = 0;

    const stream = () => {
      if (index < words.length) {
        this.onThoughtStreamCallback!(words[index] + ' ');
        index++;
        setTimeout(stream, 50);
      }
    };

    stream();
  }

  private async logThought(data: any) {
    try {
      await supabase
        .from('gemini_thought_log')
        .insert(data);
    } catch (err) {
      console.error('[Gemini] Failed to log thought:', err);
    }
  }

  onThoughtStream(callback: (thought: string) => void) {
    this.onThoughtStreamCallback = callback;
  }

  onAutoTune(callback: (params: AutoTuneParams, reason: string) => void) {
    this.onAutoTuneCallback = callback;
  }

  clearHistory() {
    this.conversationHistory = [];
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  async analyzeMacroUniverse(universe: any): Promise<string | null> {
    if (!this.initialized || !this.deepModel) return null;

    try {
      const prompt = `AUTONOMOUS MACRO SCAN - FULL UNIVERSE DATA:
        ${JSON.stringify(universe, null, 2)}

        Provide a DEEP LOGIC ANALYSIS of this data. 
        Focus on the "Segmental Interaction Universe":
    - Analyze Phi divergence between counters(e.g. 1m tension vs 1h hardening).
        - Identify "Entropy Leakage" or "Golden Bloom" states.
        - Provide original, technical commentary on the "Physics" of the price segments.
        - Recommend specific parameter re - calibration(Beta / Tau) if the system is drifting.
        DO NOT provide generic market sentiment.Speak like the Orbital System itself observing its own internals.`;

      const result = await this.retryWithBackoff(() => this.deepModel!.generateContent(prompt));
      const response = result.response.text();

      // Check for auto-tuning in the deep model's autonomous analysis
      const functionCall = result.response.functionCalls?.()?.[0];
      if (functionCall && functionCall.name === 'update_system_parameters') {
        await this.handleAutoTune(functionCall.args, universe.asset || 'BTC');
      }

      if (this.onThoughtStreamCallback) {
        this.streamThought(response);
      }

      await this.logThought({
        agent_type: 'GEMINI',
        model_name: 'gemini-1.5-pro',
        reasoning_path: { macro_conclusion: response },
        veracity_confidence_score: 0.95,
        auto_tuning_triggered: !!functionCall,
        parameters_adjusted: functionCall?.args || {},
        asset_symbol: universe.asset || 'BTC'
      });

      // Store conclusion for context loopback
      this.conversationHistory.push({
        role: 'model',
        parts: [{ text: `SYSTEM_CONCLUSION: ${response} ` }]
      });

      return response;
    } catch (err) {
      console.error('[Gemini] Macro analysis failed:', err);
      return null;
    }
  }

  async analyzeMarketConditions(
    currentPrice: number,
    recentPrices: number[],
    assetSymbol: string = 'BTC'
  ): Promise<string | null> {
    if (!this.initialized || !this.nanoModel) {
      console.warn('[Gemini] Service not initialized for market analysis');
      return null;
    }

    try {
      const priceChange = recentPrices.length > 1
        ? ((currentPrice - recentPrices[0]) / recentPrices[0]) * 100
        : 0;

      const volatility = recentPrices.length > 1
        ? this.calculateVolatility(recentPrices)
        : 0;

      const prompt = `Quick ${assetSymbol} market analysis:
Current Price: $${currentPrice.toFixed(2)}
Recent Change: ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(3)}%
      Volatility: ${volatility.toFixed(4)}%

        Provide a brief 2 - 3 sentence market insight.Focus on current momentum and any notable patterns.`;

      const result = await this.nanoModel.generateContent(prompt);
      const response = result.response.text();

      if (this.onThoughtStreamCallback) {
        this.streamThought(response);
      }

      await this.logThought({
        trade_id: null,
        agent_type: 'NANO',
        model_name: 'gemini-2.5-flash',
        reasoning_path: { market_analysis: response },
        veracity_confidence_score: 0.7,
        function_calls: [],
        auto_tuning_triggered: false,
        parameters_adjusted: {},
        asset_symbol: assetSymbol
      });

      return response;
    } catch (err) {
      console.error('[Gemini] Market analysis failed:', err);
      return null;
    }
  }

  private startChatSession() {
    if (!this.chatModel) return;

    this.chatSession = this.chatModel.startChat({
      history: [
        {
          role: "user",
          parts: [{ text: "You are the central intelligence for Orbital AI. You have access to tools to control the system parameters and learning segments. Your goal is to maximize prediction accuracy and profit. Always explain your actions." }]
        },
        {
          role: "model",
          parts: [{ text: "Understood. I am ready to calibrate the Orbital AI system. I will use the available tools to adjust parameters and segment windows to achieve 100% accuracy and maximum profit growth." }]
        }
      ]
    });
  }

  private async getSystemContext(): Promise<string> {
    try {
      const { data: configData } = await supabase.from('agent_config').select('*').single();
      if (!configData) return '';

      // Load timeframe allocations
      const { data: allocations } = await supabase.from('timeframe_allocations').select('*');

      // Load recent strategy policies
      const { data: policies } = await supabase
        .from('strategy_discussions')
        .select('topic, summary, key_decisions')
        .eq('policy_level', 'POLICY')
        .order('created_at', { ascending: false })
        .limit(5);

      const isLowWinRate = Number(configData.deep_win_rate) < 70;
      const isExtremeTension = Math.abs(configData.last_sync_percent || 0) < 50;

      let allocationSummary = '';
      if (allocations && allocations.length > 0) {
        allocationSummary = `\n[TIMEFRAME ALLOCATIONS]\n` + allocations.map((a: any) =>
          `${a.timeframe}: $${a.allocation_usd} (${a.allocation_mode}) | Acc: ${a.accuracy_7d}% | Merit: ${a.merit_score} `
        ).join('\n') + '\n';
      }

      let policyContext = '';
      if (policies && policies.length > 0) {
        policyContext = `\n[ACTIVE POLICIES]\n` + policies.map((p: any) =>
          `• ${p.topic}: ${p.summary} `
        ).join('\n') + '\n';
      }

      const liveState = selfTrainEngine.getMacroUniverse();
      const livePrice = liveState.currentPrice.toFixed(2);
      const liveTension = liveState.globalTension.toFixed(5);
      const activePredictions = Object.entries(liveState.timeframes)
        .map(([tf, data]: [string, any]) => `${tf}: ${data.status} (Phi: ${data.phi.toFixed(4)})`)
        .join(' | ');

      return `[SYSTEM STATE]
    Beta: ${configData.beta}
    Tau: ${configData.tau}
    Sensitivity: ${configData.sensitivity}
Win Rate: ${configData.deep_win_rate}% ${isLowWinRate ? '(WARNING: LOW PERFORMANCE)' : ''}
    Portfolio: $${configData.total_portfolio_usd}
Max Loss Per Trade: ${configData.max_loss_percent || 3}%

[LIVE MARKET TELEMETRY]
    Current Price: $${livePrice} (REAL-TIME)
    Global Tension (Phi): ${liveTension}
    Active Predictions: ${activePredictions}
    Global Status: ${configData.deep_status}
Physics Sync: ${configData.last_sync_percent}%
      ${isExtremeTension ? 'ALERT: Engine is losing sync with market tension!' : ''}
${allocationSummary}${policyContext} [END STATE]`;
    } catch (e) { return ''; }
  }

  async generateThinkingArtifact(prompt: string): Promise<{ memorandum: string, config: any, confidence: number } | null> {
    if (!this.genAI) return null;
    try {
      const model = this.genAI.getGenerativeModel({ model: "gemini-2.5-flash" }, { apiVersion: 'v1' });
      const result = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              memorandum: { type: SchemaType.STRING },
              config: {
                type: SchemaType.OBJECT,
                properties: {
                  beta: { type: SchemaType.NUMBER },
                  tau: { type: SchemaType.NUMBER },
                  sensitivity: { type: SchemaType.NUMBER }
                }
              },
              confidence: { type: SchemaType.NUMBER }
            },
            required: ["memorandum", "config", "confidence"]
          }
        }
      });

      const response = result.response;
      return JSON.parse(response.text());
    } catch (err) {
      console.warn('[Gemini] Thinking artifact failed:', err);
      return null;
    }
  }

  private async retryWithBackoff<T>(operation: () => Promise<T>, retries = 3, delay = 2000): Promise<T> {
    try {
      return await operation();
    } catch (err: any) {
      // 429 Detection Logic
      const isRateLimit =
        err.status === 429 ||
        err.message?.includes('429') ||
        err.message?.includes('quota') ||
        // Check for Google error structure
        err.response?.status === 429 ||
        err.details?.code === 429;

      if (retries > 0 && isRateLimit) {
        console.warn(`[Gemini] Rate limit hit (429). Retrying in ${delay / 1000}s...`);
        // Inform user via chat stream if method available
        if (this.onThoughtStreamCallback) {
          const waitSec = (delay / 1000).toFixed(0);
          this.streamThought(`[Thinking process paused for ${waitSec}s due to cognitive load...] `);
        }

        await new Promise(resolve => setTimeout(resolve, delay));
        return this.retryWithBackoff(operation, retries - 1, delay * 2);
      }

      // If we are still hitting 429 after retries, or immediately if we want proactive rotation
      if (isRateLimit) {
        console.warn('[Gemini] Quota Depleted. Initiating Multi-Account Neural Rotation...');
        const rotated = await this.rotateApiKey();
        if (rotated) {
          // If rotation succeeded, retry once more with the new key
          return operation();
        }
      }

      throw err;
    }
  }

  public async rotateApiKey(): Promise<boolean> {
    try {
      const creds = await getAdminCredentials();
      const geminiKeys = creds.filter(c =>
        c.key_name.toLowerCase().includes('gemini') ||
        c.key_name.toLowerCase().includes('google_api')
      );

      if (geminiKeys.length <= 1) {
        console.warn('[Gemini] Rotation failed: No alternative neural keys found in vault.');
        return false;
      }

      // Find the next key
      const currentIndex = geminiKeys.findIndex(k => k.key_value === this.apiKey);
      const nextIndex = (currentIndex + 1) % geminiKeys.length;
      const nextKey = geminiKeys[nextIndex];

      console.log(`[Gemini] Rotating to account: ${nextKey.key_name}`);
      await setActiveGeminiKey(nextKey.key_name);

      // Reset state and re-initialize
      this.initialized = false;
      this.apiKey = null;
      this.chatSession = null;
      await this.initialize();

      if (this.onThoughtStreamCallback) {
        this.streamThought(`[SYSTEM ALERT: Neural Quota Exceeded. Automatically rotated to account: ${nextKey.key_name}] `);
      }

      return true;
    } catch (err) {
      console.error('[Gemini] Rotation error:', err);
      return false;
    }
  }

  public async chat(message: string, userEmail?: string): Promise<string> {
    if (!this.chatSession) {
      this.startChatSession();
    }

    if (userEmail) {
      await this.saveChatMessage(userEmail, 'user', message);
    }

    const context = await this.getSystemContext();
    const augmentedMessage = `${context} \n\nUser Query: ${message} `;

    try {
      if (!this.chatSession) throw new Error('Chat session failed to initialize');

      // RETRY_WRAPPER: Handle 429 Rate Limits gracefully 
      const result = await this.retryWithBackoff(async () => {
        if (!this.chatSession) throw new Error('Session lost');
        return await this.chatSession.sendMessage(augmentedMessage);
      });
      const response = result.response;

      // Safely extract text (Gemini might return only function calls)
      let text = "";
      try {
        text = response.text();
      } catch (e) {
        console.log('[Gemini] Response contains no text, likely a function call.');
      }

      // Handle Function Calls
      const functionCalls = response.functionCalls();
      if (functionCalls && functionCalls.length > 0) {
        const toolResults: any[] = [];

        for (const call of functionCalls) {
          const { name, args } = call;
          const params = args as any;
          console.log(`[Gemini] System executing requested tool: ${name} `, params);

          try {
            let toolOutput: any = { success: true };

            if (name === 'update_system_parameter') {
              const tuneParams: any = {};
              tuneParams[params.parameter] = params.value;
              const payload = { ...tuneParams, reason: params.reason };
              layerBus.broadcast('GEMINI', 'COMMAND', 'UPDATE_PARAM', payload);
              toolOutput = { success: true, parameter: params.parameter, newValue: params.value };
            } else if (name === 'adjust_timeframe_allocation') {
              const { error } = await supabase
                .from('timeframe_allocations')
                .update({ allocation_usd: params.new_allocation_usd, last_updated: new Date().toISOString() })
                .eq('timeframe', params.timeframe);

              if (!error) {
                await supabase.from('agent_actions').insert({
                  agent_type: 'GEMINI',
                  action_taken: 'ALLOCATION_ADJUST',
                  details: { timeframe: params.timeframe, new_allocation: params.new_allocation_usd, reason: params.reason }
                });
                toolOutput = { success: true, timeframe: params.timeframe, new_allocation: params.new_allocation_usd };
              } else {
                toolOutput = { success: false, error: 'Database update failed' };
              }
            } else if (name === 'get_supabase_logs') {
              const { data, error } = await supabase
                .from(params.log_type)
                .select('*')
                .order(params.log_type === 'price_ticks' ? 'timestamp' : 'created_at', { ascending: false })
                .limit(params.limit || 10);

              if (error) {
                console.warn(`[Gemini] Table access error (${params.log_type}):`, error.message);
                toolOutput = { success: false, error: `Database Error: ${error.message}. Table '${params.log_type}' may be missing or inaccessible.` };
              } else {
                toolOutput = { success: true, data: data || [] };
              }
            }

            // Prepare correct FunctionResponse part for Gemini
            toolResults.push({
              functionResponse: {
                name,
                response: { content: toolOutput }
              }
            });

          } catch (toolErr: any) {
            console.error(`[Gemini] Tool execution error(${name}): `, toolErr);
            toolResults.push({
              functionResponse: { name, response: { success: false, error: toolErr.message } }
            });
          }
        }

        // Send tool results back to Gemini to get the final completion
        if (toolResults.length > 0) {
          const finalResult = await this.retryWithBackoff(() => this.chatSession!.sendMessage(toolResults));
          const finalText = finalResult.response.text();
          text += (text ? "\n\n" : "") + finalText;
        }
      }

      // If text is still empty (rare but possible), provide a default
      if (!text) text = "Logic processed successfully. System optimized based on your query.";

      if (userEmail) {
        await this.saveChatMessage(userEmail, 'model', text);
      }

      return text;
    } catch (e: any) {
      // AUTO-DOWNGRADE PROCOTOL: If quota exceeded on experimental models, fallback to stable Flash
      const isQuotaError = e.message?.includes('429') || e.message?.includes('quota') || e.status === 429;

      if (isQuotaError && this.currentModelName !== 'gemini-2.5-flash') {
        console.warn(`[Gemini] Quota exceeded on ${this.currentModelName}. Downgrading to gemini-2.5-flash...`);

        try {
          // Re-initialize models
          const apiVersion = this.getApiVersion();
          const fallbackModel = 'gemini-2.5-flash';
          this.currentModelName = fallbackModel;

          if (this.genAI) {
            this.deepModel = this.genAI.getGenerativeModel({ model: fallbackModel, systemInstruction: (this.deepModel as any)?.systemInstruction }, { apiVersion });
            this.nanoModel = this.genAI.getGenerativeModel({ model: fallbackModel, systemInstruction: (this.nanoModel as any)?.systemInstruction }, { apiVersion });
            this.chatModel = this.genAI.getGenerativeModel({ model: fallbackModel, systemInstruction: (this.chatModel as any)?.systemInstruction }, { apiVersion });
          }

          // Reset session with new model
          this.chatSession = null;

          // Inform user of the switch
          if (this.onThoughtStreamCallback) {
            this.streamThought(`[SYSTEM ALERT: ${this.currentModelName} quota depleted. Rerouting neural pathways to Gemini 2.5 Flash Backup...] `);
          }

          // Recursive retry with new model
          return this.chat(message, userEmail);

        } catch (switchError) {
          console.error('Fallback failed:', switchError);
        }
      }

      console.error('[Gemini] Chat execution failure:', e);
      // Clean up corrupted session if it's a persistent error
      this.chatSession = null;
      return `I encountered an operational error: ${e.message || 'Unknown neural disruption'}. Session has been reset.Please try again.`;
    }
  }

  private async saveChatMessage(userEmail: string, role: 'user' | 'model', message: string) {
    try {
      await supabase.from('gemini_chats').insert({ user_email: userEmail, role, message });
    } catch (e) { console.warn('Chat persistence failed', e); }
  }

  public async getChatHistory(userEmail: string): Promise<any[]> {
    try {
      const { data } = await supabase
        .from('gemini_chats')
        .select('*')
        .eq('user_email', userEmail)
        .order('created_at', { ascending: true })
        .limit(100);
      return data || [];
    } catch (e) { return []; }
  }

  private calculateVolatility(prices: number[]): number {
    if (prices.length < 2) return 0;
    const returns: number[] = [];
    for (let i = 1; i < prices.length; i++) {
      returns.push(Math.log(prices[i] / prices[i - 1]));
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / returns.length;
    return Math.sqrt(variance) * 100;
  }

  async setModel(modelId: string) {
    if (!this.availableModels.find(m => m.id === modelId)) {
      throw new Error(`Invalid model ID: ${modelId}`);
    }

    this.currentModelName = modelId;
    const apiVersion = this.getApiVersion();

    // Update models
    if (this.genAI) {
      this.deepModel = this.genAI.getGenerativeModel({ model: modelId, systemInstruction: (this.deepModel as any)?.systemInstruction }, { apiVersion });
      this.nanoModel = this.genAI.getGenerativeModel({ model: modelId, systemInstruction: (this.nanoModel as any)?.systemInstruction }, { apiVersion });
      this.chatModel = this.genAI.getGenerativeModel({ model: modelId, systemInstruction: (this.chatModel as any)?.systemInstruction }, { apiVersion });
    }

    // Persist preference
    const { error } = await supabase.from('system_controls').upsert({
      control_name: 'GEMINI_MODEL',
      is_enabled: true,
      metadata: { model: modelId, description: 'Active Gemini Model' }
    }, { onConflict: 'control_name' });

    if (error) console.error('[Gemini] Failed to save model preference:', error);

    console.log(`[Gemini] Switched to model: ${modelId} (API: ${apiVersion})`);

    this.initialized = false;
    await this.initialize();
  }

  private getApiVersion(): string {
    return 'v1beta';
  }

  // NEW: Smart Discovery to fix 404s
  async validateAndAutoSelectModel() {
    try {
      if (!this.apiKey) return;

      // 1. Fetch real models
      const models = await this.scanAvailableModels();
      if (models.length === 0) return; // Fallback to defaults if scan fails

      // 2. Filter for usable generation models
      const validModels = models.filter((m: any) =>
        m.supportedGenerationMethods?.includes('generateContent') &&
        (m.name.includes('flash') || m.name.includes('pro'))
      ).map((m: any) => {
        const id = m.name.replace('models/', '');
        return {
          id: id,
          name: m.displayName || id,
          cost: id.includes('flash') ? 'Low' : 'High'
        };
      });

      if (validModels.length > 0) {
        this.availableModels = validModels;
        console.log('[Gemini] Updated available models table:', this.availableModels.map(m => m.id));

        // 3. Auto-Select best default if current is invalid
        const currentExists = this.availableModels.find(m => m.id === this.currentModelName);
        if (!currentExists) {
          // Prefer Flash for speed/cost
          const bestFlash = this.availableModels.find(m => m.id.includes('flash') && !m.id.includes('8b'));
          this.currentModelName = bestFlash ? bestFlash.id : this.availableModels[0].id;
          console.warn(`[Gemini] Auto-switched to valid model: ${this.currentModelName}`);
        }
      }
    } catch (e) {
      console.error('[Gemini] Smart discovery failed, using defaults.', e);
    }
  }

  async scanAvailableModels(): Promise<any[]> {
    if (!this.apiKey) return [];
    try {
      // Use v1 for listing as it is more stable
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${this.apiKey}`);
      if (!response.ok) throw new Error(`API Error ${response.status}`);
      const data = await response.json();
      return data.models || [];
    } catch (e) {
      console.error('[Gemini] Scan failed:', e);
      return [];
    }
  }
}

export const geminiService = new GeminiService();
export type { TradeContext, AutoTuneParams };
