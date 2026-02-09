import { supabase } from '../lib/supabase';

export type LayerId = 'USER' | 'GEMINI' | 'NANO' | 'MIDI' | 'DEEP' | 'SYSTEM';
export type MessageType =
    | 'COMMAND'        // Do this
    | 'QUERY'          // What is X?
    | 'EVENT'          // Something happened
    | 'RESPONSE'       // Reply to command/query
    | 'THOUGHT';       // Internal thought stream

export interface LayerMessage {
    id: string;
    from: LayerId;
    to: LayerId | 'ALL';
    type: MessageType;
    action?: string;   // e.g. 'TUNE_PARAM', 'OPEN_TRADE'
    payload: any;
    timestamp: number;
    correlationId?: string; // For request-response
}

type MessageHandler = (msg: LayerMessage) => void;

class LayerBus {
    private handlers: { [key: string]: MessageHandler[] } = {};
    private history: LayerMessage[] = [];
    private readonly MAX_HISTORY = 1000;

    constructor() {
        console.log('[LayerBus] Initialized neural pathway');
    }

    public subscribe(layerId: LayerId | 'ALL', handler: MessageHandler) {
        if (!this.handlers[layerId]) {
            this.handlers[layerId] = [];
        }
        this.handlers[layerId].push(handler);
        return () => {
            this.handlers[layerId] = this.handlers[layerId].filter(h => h !== handler);
        };
    }

    public emit(msg: Omit<LayerMessage, 'id' | 'timestamp'>) {
        const fullMsg: LayerMessage = {
            ...msg,
            id: Math.random().toString(36).substring(7),
            timestamp: Date.now()
        };

        // Store history
        this.history.push(fullMsg);
        if (this.history.length > this.MAX_HISTORY) this.history.shift();

        // Log significant events to Supabase (Async)
        if (msg.type === 'COMMAND' || msg.type === 'EVENT') {
            this.logToSupabase(fullMsg);
        }

        // Route to subscribers
        // 1. Specific recipient
        if (this.handlers[msg.to]) {
            this.handlers[msg.to].forEach(h => h(fullMsg));
        }

        // 2. 'ALL' channel
        if (msg.to !== 'ALL' && this.handlers['ALL']) {
            this.handlers['ALL'].forEach(h => h(fullMsg));
        }

        // 3. Debug logging
        // console.log(`[LayerBus] ${msg.from} -> ${msg.to}: [${msg.type}] ${msg.action || ''}`, msg.payload);
    }

    public broadcast(from: LayerId, type: MessageType, action: string, payload: any) {
        this.emit({
            from,
            to: 'ALL',
            type,
            action,
            payload
        });
    }

    private async logToSupabase(msg: LayerMessage) {
        // We reuse 'agent_actions' or 'learning_events' or a new table?
        // 'agent_actions' is good for commands.
        if (msg.type === 'COMMAND' || (msg.type === 'EVENT' && msg.action)) {
            try {
                await supabase.from('agent_actions').insert({
                    agent_type: msg.from,
                    action_taken: msg.action || 'UNKNOWN',
                    details: {
                        target: msg.to,
                        payload: msg.payload,
                        type: msg.type
                    }
                });
            } catch (e) {
                // silent
            }
        }
    }

    public getHistory(limit = 50): LayerMessage[] {
        return this.history.slice(-limit);
    }
}

export const layerBus = new LayerBus();
