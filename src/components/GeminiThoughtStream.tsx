import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Zap, Activity, RefreshCw, MessageSquare, Send, Terminal, Layers } from 'lucide-react';
import { geminiService } from '../services/geminiService';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { selfTrainEngine } from '../services/selfTrainEngine';

interface ThoughtEntry {
  id: string;
  agent_type: 'DEEP' | 'NANO' | 'GEMINI';
  reasoning_path: any;
  veracity_confidence_score: number;
  auto_tuning_triggered: boolean;
  created_at: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  isToolSelect?: boolean;
}

interface Props {
  assetSymbol?: string;
}

export const GeminiThoughtStream = ({ assetSymbol = 'BTC' }: Props) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'STREAM' | 'CHAT'>('CHAT');

  // Stream State
  const [currentThought, setCurrentThought] = useState('');
  const [thoughtHistory, setThoughtHistory] = useState<ThoughtEntry[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Chat State
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isChatting, setIsChatting] = useState(false);

  const streamRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);

  // No price buffer needed for macro analysis

  // Initialize
  useEffect(() => {
    const init = async () => {
      try {
        await geminiService.initialize();
        if (geminiService.isInitialized()) {
          setInitialized(true);
          setError(null);

          geminiService.onThoughtStream((thought) => {
            setIsStreaming(true);
            setCurrentThought(prev => prev + thought);
          });

          loadThoughtHistory();

          if (user?.email) {
            const history = await geminiService.getChatHistory(user.email);
            if (history && history.length > 0) {
              setMessages(history.map(m => ({
                id: m.id,
                role: m.role,
                text: m.message,
                timestamp: new Date(m.created_at).getTime()
              })));
            } else {
              setMessages([{
                id: 'init',
                role: 'model',
                text: 'Orbital AI Command Center initialized. I am ready to calibrate system parameters and optimize learning segments. How can I help you?',
                timestamp: Date.now()
              }]);
            }
          }
        } else {
          setError('Gemini API key not configured');
        }
      } catch (err: any) {
        setError(err.message || 'Unknown error');
      }
    };

    init();

    const channel = supabase
      .channel('thought-stream')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'gemini_thought_log', filter: `asset_symbol=eq.${assetSymbol}` },
        (payload: any) => {
          const newThought = payload.new as ThoughtEntry;
          setThoughtHistory(prev => [newThought, ...prev].slice(0, 50));
        }
      )
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, [assetSymbol, user?.email]);

  // Autonomous Heartbeat Analysis
  useEffect(() => {
    if (!initialized || activeTab !== 'STREAM') return;

    const heartbeat = setInterval(async () => {
      console.log('[Gemini] Autonomous Heartbeat Triggered');
      const universe = selfTrainEngine.getMacroUniverse();
      await geminiService.analyzeMacroUniverse(universe);
      loadThoughtHistory();
    }, 60000); // Every 60 seconds

    return () => clearInterval(heartbeat);
  }, [initialized, activeTab]);

  useEffect(() => {
    if (streamRef.current) streamRef.current.scrollTop = streamRef.current.scrollHeight;
  }, [currentThought]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  const loadThoughtHistory = async () => {
    const { data } = await supabase
      .from('gemini_thought_log')
      .select('*')
      .eq('asset_symbol', assetSymbol)
      .order('created_at', { ascending: false })
      .limit(50);
    if (data) setThoughtHistory(data);
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || isChatting) return;

    const userMsg: ChatMessage = {
      id: Math.random().toString(36),
      role: 'user',
      text: chatInput,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatting(true);

    try {
      const reply = await geminiService.chat(userMsg.text, user?.email || undefined);

      const aiMsg: ChatMessage = {
        id: Math.random().toString(36),
        role: 'model',
        text: reply,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (e) {
      console.error("Chat error", e);
    } finally {
      setIsChatting(false);
    }
  };

  const manualAnalysis = async () => {
    setIsAnalyzing(true);
    setCurrentThought('');
    try {
      const universe = selfTrainEngine.getMacroUniverse();
      await geminiService.analyzeMacroUniverse(universe);
      await loadThoughtHistory();
    } finally {
      setIsAnalyzing(false);
      setIsStreaming(false);
    }
  };

  const formatThought = (reasoning: any): string => {
    if (typeof reasoning === 'string') return reasoning;
    if (!reasoning) return 'Processing...';
    return Object.entries(reasoning)
      .map(([k, v]) => `${k.toUpperCase().replace('_', ' ')}: ${v}`)
      .join('\n\n');
  };

  if (error) return <div className="bg-red-900/20 p-4 border border-red-500 rounded text-red-200 text-xs">{error}</div>;
  if (!initialized) return <div className="bg-cyan-900/20 p-4 border border-cyan-500 rounded text-cyan-200 text-xs animate-pulse">Initializing Neural Link...</div>;

  return (
    <div className="bg-black/80 backdrop-blur-xl rounded-xl border border-cyan-500/30 p-0 overflow-hidden flex flex-col h-[500px]">
      <div className="flex items-center justify-between p-3 border-b border-gray-800 bg-gray-900/50">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-black text-cyan-400 tracking-wider uppercase">Neural Intelligence Layer</h3>
        </div>
        <div className="flex bg-black/50 rounded-lg p-1 gap-1">
          <button
            onClick={() => setActiveTab('CHAT')}
            className={`px-3 py-1 rounded text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'CHAT' ? 'bg-cyan-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <MessageSquare className="w-3 h-3" /> COMMAND
          </button>
          <button
            onClick={() => setActiveTab('STREAM')}
            className={`px-3 py-1 rounded text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'STREAM' ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}
          >
            <Activity className="w-3 h-3" /> THOUGHTS
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden relative">
        {activeTab === 'CHAT' && (
          <div className="absolute inset-0 flex flex-col">
            <div ref={chatRef} className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
              {messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3 rounded-lg border ${msg.role === 'user' ? 'bg-cyan-900/10 border-cyan-500/20 text-cyan-100' : 'bg-gray-800/20 border-gray-700/50 text-gray-300'}`}>
                    <div className="flex items-center gap-2 mb-1 opacity-50 text-[10px] uppercase font-black">
                      {msg.role === 'user' ? 'User' : 'Deep_Logic'}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                  </div>
                </div>
              ))}
              {isChatting && (
                <div className="flex justify-start">
                  <div className="bg-cyan-500/10 border border-cyan-500/30 p-3 rounded-lg flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 text-cyan-400 animate-spin" />
                    <span className="text-[10px] text-cyan-400 font-bold uppercase animate-pulse">Computing Inference...</span>
                  </div>
                </div>
              )}
            </div>
            <div className="p-3 border-t border-gray-800 bg-gray-900/50">
              <div className="flex gap-2">
                <input
                  className="flex-1 bg-black border border-gray-700 rounded-lg px-3 py-2 text-xs text-white focus:border-cyan-500 outline-none transition-all"
                  placeholder="Ask Gemini to optimize parameters or scan segments..."
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={isChatting || !chatInput.trim()}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg px-4 py-2 disabled:opacity-50 transition-all flex items-center justify-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'STREAM' && (
          <div className="absolute inset-0 flex flex-col">
            <div className="p-2 border-b border-gray-800 flex justify-between items-center bg-black/20">
              <div className="text-[10px] text-gray-500 font-bold flex items-center gap-2 uppercase tracking-widest pl-2">
                <Terminal className="w-3 h-3" /> Thinking Reservoir
                {isStreaming && <span className="text-emerald-400 animate-pulse font-black ml-2">DATA_LINK_ACTIVE</span>}
              </div>
              <button
                onClick={manualAnalysis}
                disabled={isAnalyzing}
                className="text-[10px] bg-cyan-500/20 border border-cyan-500/40 px-3 py-1 rounded-md hover:bg-cyan-500/30 text-cyan-400 font-black transition-all"
              >
                {isAnalyzing ? 'SCANNING...' : 'SCAN_SEGMENTS'}
              </button>
            </div>
            <div ref={streamRef} className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
              {currentThought && (
                <div className="p-4 border-l-2 border-yellow-500 bg-yellow-500/5 text-yellow-100 mb-4 rounded-r">
                  <div className="text-[10px] text-yellow-500 mb-1 flex items-center gap-1 font-black">
                    <Zap className="w-3 h-3" /> REALTIME_INFERENCE
                  </div>
                  <div className="whitespace-pre-wrap">{currentThought}</div>
                </div>
              )}

              <AnimatePresence>
                {thoughtHistory.map(entry => (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-4 rounded-lg border ${entry.auto_tuning_triggered ? 'border-orange-500/50 bg-orange-500/5 shadow-[0_0_15px_rgba(249,115,22,0.1)]' : 'border-gray-800 bg-white/[0.02]'}`}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] px-2 py-0.5 rounded font-black tracking-widest ${entry.agent_type === 'DEEP' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'}`}>
                          {entry.agent_type}_COORDINATOR
                        </span>
                        {entry.auto_tuning_triggered && (
                          <span className="text-[9px] bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2 py-0.5 rounded font-black tracking-widest flex items-center gap-1">
                            <Layers className="w-3 h-3" /> CALIBRATED
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] font-black ${entry.veracity_confidence_score > 0.8 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {(entry.veracity_confidence_score * 100).toFixed(0)}%_VERACITY
                      </span>
                    </div>
                    <div className="text-slate-400 whitespace-pre-wrap leading-relaxed text-[11px]">
                      {formatThought(entry.reasoning_path)}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
