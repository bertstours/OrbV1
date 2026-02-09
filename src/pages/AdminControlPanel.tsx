import { useEffect, useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings, TrendingUp, Activity, Brain,
  Power, ChevronLeft, Eye, EyeOff, Key, FileText, DollarSign,
  RefreshCw, Music, Trash2, CheckCircle2, Edit2, Save, X, Target, Shield, Lock
} from 'lucide-react';
import { supabase, getAdminCredentials, upsertCredential, setActiveGeminiKey, getActiveGeminiKeyName } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useOrbitalEngine } from '../hooks/useOrbitalEngine';
import { agentOrchestrator, type AgentConfig } from '../services/agentOrchestrator';
import { OrbitalLogo } from '../components/OrbitalLogo';
import { DeepPerformancePanel } from '../components/DeepPerformancePanel';
import { GeminiThoughtStream } from '../components/GeminiThoughtStream';
import { geminiService } from '../services/geminiService';

interface SystemControl {
  control_name: string;
  is_enabled: boolean;
  metadata: any;
}

interface ApiKey {
  service_name: string;
  api_key: string;
  is_active: boolean;
}

interface LogEntry {
  id: string;
  timestamp: string;
  type: 'price' | 'prediction' | 'trade';
  data: any;
}

export const AdminControlPanel = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    price,
    phi,
    status,
    accuracy,
    beta,
    connected,
    tickCount,
  } = useOrbitalEngine();

  const [agentConfig, setAgentConfig] = useState<AgentConfig | null>(null);
  const [systemControls, setSystemControls] = useState<SystemControl[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [showApiKeys, setShowApiKeys] = useState<{ [key: string]: boolean }>({});
  const [newApiKey, setNewApiKey] = useState({ service: '', key: '' });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logType, setLogType] = useState<'price' | 'prediction' | 'trade'>('prediction');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const prevPriceRef = useRef(price);
  const [priceIntensity, setPriceIntensity] = useState(0.5);
  const [activeModel, setActiveModel] = useState('gemini-2.5-flash');
  const [activeBrainId, setActiveBrainId] = useState('GEMINI');
  const [nodeRole, setNodeRole] = useState(agentOrchestrator.getNodeRole());
  const [activeKeyName, setActiveKeyName] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ service: '', key: '' });
  const [thirdwebKeys, setThirdwebKeys] = useState({ clientId: '', secretKey: '' });

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (user.email !== 'babar.by@gmail.com') {
      navigate('/orbital');
      return;
    }

    loadData();

    const interval = setInterval(() => {
      loadAgentConfig();
      loadLogs();
    }, 3000);

    return () => clearInterval(interval);
  }, [user, navigate]);

  useEffect(() => {
    if (price > 0 && prevPriceRef.current > 0) {
      const percentChange = Math.abs((price - prevPriceRef.current) / prevPriceRef.current) * 100;
      const intensity = Math.min(0.3 + (percentChange * 10), 1);
      setPriceIntensity(intensity);
    }
    prevPriceRef.current = price;
  }, [price]);

  const loadData = async () => {
    await Promise.all([
      loadAgentConfig(),
      loadSystemControls(),
      loadApiKeys(),
      loadLogs()
    ]);
  };

  const loadAgentConfig = async () => {
    try {
      const config = await agentOrchestrator.loadConfig();
      setAgentConfig(config);
    } catch (err) {
      console.error('Failed to load agent config:', err);
    }
  };

  const loadSystemControls = async () => {
    const { data, error } = await supabase
      .from('system_controls')
      .select('*')
      .order('control_name');

    if (!error && data) {
      setSystemControls(data);
      const modelControl = data.find((c: any) => c.control_name === 'GEMINI_MODEL');
      if (modelControl?.metadata?.model) {
        setActiveModel(modelControl.metadata.model);
      }

      const brainControl = data.find((c: any) => c.control_name === 'ACTIVE_BRAIN');
      if (brainControl?.metadata?.brainId) {
        setActiveBrainId(brainControl.metadata.brainId);
        import('../services/governanceEngine').then(mod => {
          mod.governanceEngine.setBrain(brainControl.metadata.brainId);
        });
      }
    }
  };

  const handleModelChange = async (modelId: string) => {
    try {
      await geminiService.setModel(modelId);
      setActiveModel(modelId);
      setMessage({ type: 'success', text: `Switched to ${modelId}` });
      loadSystemControls();
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message });
    }
  };

  const handleBrainChange = async (brainId: string) => {
    try {
      const { error } = await supabase
        .from('system_controls')
        .upsert({
          control_name: 'ACTIVE_BRAIN',
          is_enabled: true,
          metadata: { brainId },
          updated_at: new Date().toISOString()
        }, { onConflict: 'control_name' });

      if (!error) {
        setActiveBrainId(brainId);
        const mod = await import('../services/governanceEngine');
        await mod.governanceEngine.setBrain(brainId);
        setMessage({ type: 'success', text: `Primary Brain switched to ${brainId}` });
      }
    } catch (e: any) {
      setMessage({ type: 'error', text: 'Failed to switch strategic brain' });
    }
  };

  const loadApiKeys = async () => {
    const [creds, activeName] = await Promise.all([
      getAdminCredentials(),
      getActiveGeminiKeyName()
    ]);
    setActiveKeyName(activeName);
    setApiKeys(creds.map(c => ({
      service_name: c.key_name,
      api_key: c.key_value,
      is_active: c.key_name === activeName
    })));

    // Extract ThirdWeb specific keys
    const twClientId = creds.find(c => c.key_name === 'THIRDWEB_CLIENT_ID')?.key_value || '';
    const twSecretKey = creds.find(c => c.key_name === 'THIRDWEB_SECRET_KEY')?.key_value || '';
    setThirdwebKeys({ clientId: twClientId, secretKey: twSecretKey });
  };

  const loadLogs = async () => {
    if (logType === 'price') {
      const { data } = await supabase
        .from('price_ticks')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(20);

      if (data) {
        setLogs(data.map((d: any) => ({
          id: d.id,
          timestamp: d.timestamp,
          type: 'price',
          data: { price: d.price, volume: d.volume }
        })));
      }
    } else if (logType === 'prediction') {
      const { data } = await supabase
        .from('prediction_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);

      if (data) {
        setLogs(data.map((d: any) => ({
          id: d.id,
          timestamp: d.created_at,
          type: 'prediction',
          data: d
        })));
      }
    } else if (logType === 'trade') {
      const { data } = await supabase
        .from('trading_ledger')
        .select('*')
        .order('executed_at', { ascending: false })
        .limit(20);

      if (data) {
        setLogs(data.map((d: any) => ({
          id: d.id,
          timestamp: d.executed_at,
          type: 'trade',
          data: d
        })));
      }
    }
  };

  // No-op for now as balance is in config

  const toggleSystemControl = async (controlName: string) => {
    const control = systemControls.find(c => c.control_name === controlName);
    if (!control) return;

    const newState = !control.is_enabled;

    try {
      const { error } = await supabase
        .from('system_controls')
        .update({ is_enabled: newState })
        .eq('control_name', controlName);

      if (!error) {
        setMessage({
          type: 'success',
          text: `${controlName.replace('_', ' ').toUpperCase()} ${newState ? 'ENABLED' : 'DISABLED'} `
        });
        loadSystemControls();
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Failed to toggle ${controlName} ` });
    }
  };

  const handleKillSwitch = async () => {
    if (!agentConfig) return;
    const newState = !agentConfig.masterKillSwitch;

    try {
      await agentOrchestrator.setKillSwitch(newState);
      setMessage({
        type: newState ? 'error' : 'success',
        text: newState ? 'KILL SWITCH ACTIVATED' : 'Kill switch deactivated'
      });
      await loadAgentConfig();
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to toggle kill switch' });
    }
  };

  const handleAutoPilot = async () => {
    if (!agentConfig) return;
    const newState = !agentConfig.deepAutoPilot;

    try {
      await agentOrchestrator.setAutoPilot(newState);
      setMessage({
        type: 'success',
        text: `Deep AI Auto - Pilot ${newState ? 'ENABLED' : 'DISABLED'} `
      });
      await loadAgentConfig();
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to toggle auto-pilot' });
    }
  };

  const handleSetActiveKey = async (keyName: string) => {
    const success = await setActiveGeminiKey(keyName);
    if (success) {
      setMessage({ type: 'success', text: `Key [${keyName}] engaged as primary neural link.` });
      await loadApiKeys();
      // Re-initialize gemini
      geminiService.initialized = false;
      await geminiService.initialize();
    } else {
      setMessage({ type: 'error', text: 'Failed to update neural priority.' });
    }
  };

  const startEditingKey = (key: ApiKey) => {
    setEditingKey(key.service_name);
    setEditForm({ service: key.service_name, key: key.api_key });
  };

  const saveEditedKey = async (oldName: string) => {
    if (!editForm.service || !editForm.key) return;

    // If name changed, we need to delete old and insert new (since upsert is based on key_name)
    if (oldName !== editForm.service) {
      await supabase.from('admin_credentials').delete().eq('key_name', oldName);
    }

    const success = await upsertCredential(editForm.service, editForm.key, 'Updated via Admin Control');
    if (success) {
      setMessage({ type: 'success', text: 'Neural key updated successfully.' });

      // If this was the active key, update active key reference
      if (activeKeyName === oldName) {
        await setActiveGeminiKey(editForm.service);
      }

      setEditingKey(null);
      await loadApiKeys();
      geminiService.initialized = false;
      await geminiService.initialize();
    }
  };

  const saveApiKey = async () => {
    if (!newApiKey.service || !newApiKey.key) {
      setMessage({ type: 'error', text: 'Please enter service name and API key' });
      return;
    }

    const success = await upsertCredential(newApiKey.service, newApiKey.key, 'Added via Admin Control');

    if (success) {
      setMessage({ type: 'success', text: `Neural Key [${newApiKey.service}] Encrypted & Stored.` });
      setNewApiKey({ service: '', key: '' });
      await loadApiKeys();
      // Force re-initialization to pick up new key immediately
      geminiService.initialized = false;
      await geminiService.initialize();
    } else {
      setMessage({ type: 'error', text: 'Database Write Failed. Check Schema.' });
    }
  };

  const handleDeleteKey = async (keyName: string) => {
    if (confirm(`PERMANENTLY DELETE neural key for ${keyName}? This cannot be undone.`)) {
      // Delete from new table
      const { error: err1 } = await supabase.from('admin_credentials').delete().eq('key_name', keyName);
      // Delete from legacy table to ensure no ghosts remain
      const { error: err2 } = await supabase.from('api_keys').delete().eq('service_name', keyName);

      if (!err1 && !err2) {
        setMessage({ type: 'success', text: 'Neural Key purged from all sectors.' });
      } else if (err1 && !err2) {
        // If failed in new but worked in old (or didn't exist in new), still a partial success
        setMessage({ type: 'success', text: 'Neural Key purged (Legacy).' });
      } else if (!err1 && err2) {
        setMessage({ type: 'success', text: 'Neural Key purged (Modern).' });
      } else {
        setMessage({ type: 'error', text: 'Purge failed. Check console.' });
        console.error("Delete failed:", err1, err2);
      }

      // Always reload to reflect state
      await loadApiKeys();
    }
  };
  useEffect(() => {
    loadLogs();
  }, [logType]);

  const isCritical = status === 'CRITICAL_SNAP_ZONE';

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* Dynamic Background */}
      <div className="fixed inset-0 pointer-events-none opacity-20">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_0%,_#06b6d4_0%,_transparent_50%)]" />
        <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(circle_at_100%_100%,_#ec4899_0%,_transparent_50%)]" />
      </div>

      <div className="relative z-10 p-6 pb-24 max-w-full px-4 lg:px-12 mx-auto">
        <header className="mb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/" className="text-white/50 hover:text-white transition-colors">
                <ChevronLeft className="w-6 h-6" />
                <span className="sr-only">Back to Dashboard</span>
              </Link>
              <OrbitalLogo size={56} intensity={priceIntensity} />
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <Brain className="w-6 h-6 text-cyan-400" />
                  <h1 className="text-3xl font-black tracking-tighter uppercase italic">
                    Admin <span className="text-cyan-400">Control</span>
                  </h1>
                </div>
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.4em] ml-8">System Orchestration Layer</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Link
                to="/admin/intelligence"
                className="px-3 py-2 bg-pink-500/10 border border-pink-500/30 text-pink-400 rounded-lg font-bold text-xs hover:bg-pink-500/20 transition-all flex items-center gap-2"
              >
                <Brain className="w-3 h-3" />
                INTELLIGENCE CENTER
              </Link>

              <Link
                to="/admin/synth"
                className="px-3 py-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 rounded-lg font-bold text-xs hover:bg-cyan-500/20 transition-all flex items-center gap-2"
              >
                <Music className="w-3 h-3" />
                PRICE SYNTHESIZER
              </Link>

              <Link
                to="/admin/terminal"
                className="px-3 py-2 bg-lime-500/10 border border-lime-500/30 text-lime-400 rounded-lg font-bold text-xs hover:bg-lime-500/20 transition-all flex items-center gap-2"
              >
                <Target className="w-3 h-3" />
                TRADING TERMINAL
              </Link>

              <Link
                to="/admin/assets"
                className="px-3 py-2 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 rounded-lg font-bold text-xs hover:bg-cyan-500/20 transition-all flex items-center gap-2"
              >
                <Settings className="w-3 h-3" />
                ASSET MANAGEMENT
              </Link>

              <div className="flex items-center gap-2 px-3 py-1 bg-black/60 border border-white/10 rounded-lg">
                {connected ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
                    <span className="text-xs text-lime-400 font-bold">LIVE</span>
                  </>
                ) : (
                  <>
                    <div className="w-2 h-2 rounded-full bg-red-400" />
                    <span className="text-xs text-red-400 font-bold">DISCONNECTED</span>
                  </>
                )}
              </div>

              <button
                onClick={handleKillSwitch}
                className={`px-6 py-2 rounded-full font-black text-xs transition-all flex items-center gap-2 ${agentConfig?.masterKillSwitch
                  ? 'bg-red-500 text-white shadow-[0_0_20px_#ef4444]'
                  : 'bg-red-500/10 border border-red-500/30 text-red-500 hover:bg-red-500/20'
                  } `}
              >
                <Power className="w-4 h-4" />
                {agentConfig?.masterKillSwitch ? 'MASTER_KILL_ACTIVE' : 'KILL_SWITCH'}
              </button>
            </div>
          </div>
        </header>

        <AnimatePresence>
          {message && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className={`mb - 3 p - 3 rounded - lg border text - center ${message.type === 'success'
                ? 'bg-green-500/10 border-green-500/30 text-green-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
                } `}
            >
              {message.text}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mb-3">
          <DeepPerformancePanel phi={0} status="STABLE" />
        </div>

        <div className="mb-3">
          <GeminiThoughtStream assetSymbol="BTC" />
        </div>

        <div className="grid grid-cols-1 gap-3 mb-3">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8">
              <Activity className="w-5 h-5 text-cyan-400" />
              <span className="text-[11px] font-black text-white uppercase tracking-widest">Live Price Feed_Sync</span>
              <span className="text-[10px] text-slate-500 ml-auto font-mono">[{tickCount} Ticks_Processed]</span>
            </div>

            <div className="grid grid-cols-4 gap-6">
              <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/5">
                <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest mb-2">Current Price</div>
                <div className={`text-3xl font-black tracking-tighter ${isCritical ? 'text-yellow-400 animate-pulse' : 'text-white'} `}>
                  ${price > 0 ? price.toLocaleString(undefined, { minimumFractionDigits: 2 }) : '---'}
                </div>
              </div>

              <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/5">
                <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest mb-2">Tension (φ)</div>
                <div className="text-3xl font-black tracking-tighter text-cyan-400">
                  {phi.toFixed(5)}
                </div>
              </div>

              <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/5">
                <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest mb-2">Hardening (β)</div>
                <div className="text-3xl font-black tracking-tighter text-pink-500">
                  {beta.toFixed(3)}
                </div>
              </div>

              <div className="bg-white/[0.03] rounded-2xl p-6 border border-white/5">
                <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest mb-2">Success Rate</div>
                <div className={`text-3xl font-black tracking-tighter ${accuracy >= 90 ? 'text-emerald-400' : accuracy >= 70 ? 'text-yellow-400' : 'text-red-400'} `}>
                  {accuracy.toFixed(1)}%
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* 1. System Architecture Control */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 h-full relative z-20"
          >
            <div className="flex items-center gap-3 mb-8">
              <Settings className="w-6 h-6 text-cyan-400" />
              <span className="text-sm font-black text-white uppercase tracking-[0.2em] italic">System Architecture_Sync</span>
            </div>

            <div className="space-y-4">
              {systemControls.map(control => (
                <div key={control.control_name} className="flex items-center justify-between bg-white/[0.02] rounded-2xl p-5 border border-white/5 hover:border-cyan-500/20 transition-all group">
                  <div>
                    <div className="text-xs font-black text-white uppercase tracking-tight group-hover:text-cyan-400 transition-colors">
                      {control.control_name.replace(/_/g, ' ')}
                    </div>
                    <div className="text-[10px] text-slate-500 font-bold uppercase italic mt-1">{control.metadata.description}</div>
                  </div>
                  <button
                    onClick={() => toggleSystemControl(control.control_name)}
                    className={`px-6 py-2 rounded-full font-black text-[10px] tracking-widest transition-all ${control.is_enabled
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                      : 'bg-white/5 border border-white/10 text-slate-500'
                      } `}
                  >
                    {control.is_enabled ? 'CORE_ACTIVE' : 'CORE_HALTED'}
                  </button>
                </div>
              ))}
            </div>
          </motion.div>

          {/* New Section: Distributed Cluster Role */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <RefreshCw className="w-6 h-6 text-indigo-400" />
              <div className="flex flex-col">
                <span className="text-sm font-black text-white uppercase tracking-[0.2em] italic">Cluster Node_Configuration</span>
                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Dual-IP Consensus Logic</p>
              </div>
              <span className="ml-auto text-[10px] bg-indigo-500/20 text-indigo-400 px-3 py-1 rounded-full font-black border border-indigo-500/30 tracking-widest italic">{nodeRole}</span>
            </div>

            <div className="grid grid-cols-1 gap-4 relative z-10">
              {[
                { id: 'FEEDER', name: '📡 Data Feeder', desc: 'Binance WebSocket -> Supabase (VPN Mode)', color: 'cyan' },
                { id: 'EXECUTIVE', name: '🧠 Executive Brain', desc: 'Supabase -> AI -> Execution (US Mode)', color: 'emerald' },
                { id: 'HYBRID', name: '⚖️ Hybrid Node', desc: 'Standalone Operation (Direct Mode)', color: 'indigo' }
              ].map(role => (
                <button
                  key={role.id}
                  onClick={() => {
                    agentOrchestrator.setNodeRole(role.id as any);
                    setNodeRole(role.id as any);
                    setMessage({ type: 'success', text: `Node role assigned: ${role.id}` });
                    // Rapid Refresh logic to re-init services
                    setTimeout(() => window.location.reload(), 1500);
                  }}
                  className={`flex items-center gap-4 p-5 rounded-3xl border transition-all text-left ${nodeRole === role.id
                    ? `bg-${role.color}-500/10 border-${role.color}-500/40 text-${role.color}-400`
                    : 'bg-white/[0.02] border-white/5 text-slate-500 hover:border-white/20'
                    }`}
                >
                  <div className="flex-1">
                    <div className="text-xs font-black uppercase tracking-widest mb-1">{role.name}</div>
                    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">{role.desc}</div>
                  </div>
                  {nodeRole === role.id && <CheckCircle2 className="w-5 h-5" />}
                </button>
              ))}
            </div>

            <div className="mt-8 p-6 bg-indigo-500/5 border border-indigo-500/10 rounded-3xl">
              <p className="text-[10px] text-slate-400 font-bold uppercase leading-relaxed italic text-center">
                "One feeds the logs, the other decides the fate."
              </p>
            </div>
          </motion.div>

          {/* New Section: Strategic Brain Selection */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <Brain className="w-6 h-6 text-pink-400" />
              <div className="flex flex-col">
                <span className="text-sm font-black text-white uppercase tracking-[0.2em] italic">Strategic Brain_Orchestration</span>
                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Primary Logic Source</p>
              </div>
              <span className="ml-auto text-[10px] bg-pink-500/20 text-pink-400 px-3 py-1 rounded-full font-black border border-pink-500/30 tracking-widest italic">MULTI_Consensus</span>
            </div>

            <div className="grid grid-cols-3 gap-4 relative z-10">
              {[
                { id: 'GEMINI', name: 'Google Gemini', desc: 'High-speed reasoning', color: 'cyan', colorRgb: '6, 182, 212' },
                { id: 'OPENAI', name: 'OpenAI GPT-4', desc: 'Strategic mastery', color: 'emerald', colorRgb: '16, 185, 129' },
                { id: 'NEBULA', name: 'ThirdWeb AI', desc: 'Decentralized Sync', color: 'amber', colorRgb: '245, 158, 11' }
              ].map(brain => (
                <button
                  key={brain.id}
                  onClick={() => handleBrainChange(brain.id)}
                  className={`flex flex-col items-center justify-center p-6 rounded-3xl border transition-all ${activeBrainId === brain.id
                    ? `bg-${brain.color}-500/10 border-${brain.color}-500/40 text-${brain.color}-400`
                    : 'bg-white/[0.02] border-white/5 text-slate-500 hover:border-white/20'
                    }`}
                  style={activeBrainId === brain.id ? { boxShadow: `0 0 20px rgba(${brain.colorRgb}, 0.2)` } : {}}
                >
                  <div className={`text-xs font-black uppercase tracking-widest mb-1 ${activeBrainId === brain.id ? 'opacity-100' : 'opacity-60'}`}>{brain.id}</div>
                  <div className="text-[9px] font-bold uppercase tracking-widest text-slate-300 mb-4">{brain.name}</div>
                  <div className="text-[8px] italic opacity-50 font-bold uppercase tracking-tighter">{brain.desc}</div>
                </button>
              ))}
            </div>

            <div className="mt-8 p-6 bg-white/[0.02] border border-white/5 rounded-3xl">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Active Intelligence Source</span>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-lime-400 animate-pulse" />
                  <span className="text-[10px] text-lime-400 font-black uppercase tracking-widest">{activeBrainId}_ENGAGED</span>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase leading-relaxed italic">
                Consensus weight is currently concentrated in the {activeBrainId} brain. Secondary agents will still utilize Flash models for micro-analysis.
              </p>
            </div>
          </motion.div>

          {/* 2. Deep Optimization Core */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-pink-500/10 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-pink-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <Brain className="w-6 h-6 text-pink-400" />
              <span className="text-sm font-black text-pink-400 uppercase tracking-[0.2em] italic">Deep Optimization_Core</span>
            </div>

            <div className="space-y-8 relative z-10">
              <div>
                <div className="flex justify-between text-xs font-black mb-3 uppercase tracking-widest">
                  <span className="text-slate-500">Segment Capture Weight</span>
                  <span className="text-cyan-400 font-mono text-sm">{(agentConfig?.segmentWeight || 0.5).toFixed(2)}</span>
                </div>
                <input
                  type="range" min="0" max="1" step="0.01"
                  value={agentConfig?.segmentWeight || 0.5}
                  onChange={(e) => agentOrchestrator.updateConfig({ segmentWeight: parseFloat(e.target.value) }).then(loadAgentConfig)}
                  className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                />
                <p className="text-[10px] text-slate-500 font-bold uppercase mt-3 tracking-tighter italic opacity-60">Adjusts AI valuation of 'Capture %' vs target hits.</p>
              </div>

              <div>
                <div className="flex justify-between text-xs font-black mb-3 uppercase tracking-widest">
                  <span className="text-slate-500">Mean Reversion Bias</span>
                  <span className="text-pink-400 font-mono text-sm">{(agentConfig?.meanInfluence || 0.3).toFixed(2)}</span>
                </div>
                <input
                  type="range" min="0" max="1" step="0.01"
                  value={agentConfig?.meanInfluence || 0.3}
                  onChange={(e) => agentOrchestrator.updateConfig({ meanInfluence: parseFloat(e.target.value) }).then(loadAgentConfig)}
                  className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-pink-500"
                />
                <p className="text-[10px] text-slate-500 font-bold uppercase mt-3 tracking-tighter italic opacity-60">Sets 'Gravity' of segment mean on target predictions.</p>
              </div>

              <div className="flex items-center justify-between pt-8 border-t border-white/5">
                <div>
                  <div className="text-sm font-black text-white uppercase tracking-tight italic">Deep AI Auto-Pilot</div>
                  <div className="text-[10px] text-slate-500 font-bold uppercase tracking-widest italic mt-1">Autonomous parameter orchestration</div>
                </div>
                <button
                  onClick={handleAutoPilot}
                  disabled={agentConfig?.masterKillSwitch}
                  className={`px-8 py-3 rounded-full font-black text-[10px] tracking-[0.2em] transition-all ${agentConfig?.deepAutoPilot
                    ? 'bg-pink-500/20 border border-pink-500/40 text-pink-400 shadow-[0_0_20px_rgba(236,72,153,0.3)]'
                    : 'bg-white/5 border border-white/10 text-slate-500'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {agentConfig?.deepAutoPilot ? 'CORE_ACTIVE' : 'MANUAL_OVERRIDE'}
                </button>
              </div>
            </div>
          </motion.div>

          {/* 3. Timeframe Segment Control */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-cyan-500/10 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <TrendingUp className="w-6 h-6 text-cyan-400" />
              <span className="text-sm font-black text-cyan-400 uppercase tracking-[0.2em] italic">Timeframe Segment_Control</span>
            </div>

            <div className="grid grid-cols-1 gap-4 relative z-10">
              {['1m', '5m', '10m', '30m', '1h'].map((tf) => (
                <div key={tf} className="bg-white/[0.02] rounded-2xl p-5 border border-white/5 hover:border-cyan-500/20 transition-all">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black text-white uppercase italic">{tf} Counter</span>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Mode:</span>
                      <button
                        onClick={async () => {
                          const currentMode = (agentConfig as any)?.[`segment_${tf}_mode`] || 'auto';
                          const newMode = currentMode === 'auto' ? 'manual' : 'auto';
                          await supabase.from('timeframe_allocations').update({ segment_mode: newMode }).eq('timeframe', tf);
                          loadAgentConfig();
                        }}
                        className={`px-4 py-1.5 rounded-full text-[9px] font-black tracking-widest transition-all ${(agentConfig as any)?.[`segment_${tf}_mode`] === 'manual'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                          }`}
                      >
                        {(agentConfig as any)?.[`segment_${tf}_mode`] === 'manual' ? 'MANUAL' : 'AUTO'}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <input
                      type="range"
                      min={tf === '1m' ? 5 : tf === '5m' ? 10 : tf === '10m' ? 20 : tf === '30m' ? 60 : 120}
                      max={tf === '1m' ? 60 : tf === '5m' ? 120 : tf === '10m' ? 240 : tf === '30m' ? 480 : 720}
                      step="5"
                      value={(agentConfig as any)?.[`segment_${tf}_value`] || (tf === '1m' ? 10 : tf === '5m' ? 20 : tf === '10m' ? 40 : tf === '30m' ? 120 : 240)}
                      onChange={async (e) => {
                        await supabase.from('timeframe_allocations').update({ segment_value: parseInt(e.target.value) }).eq('timeframe', tf);
                        loadAgentConfig();
                      }}
                      className="flex-1 h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                    />
                    <span className="text-xs font-mono text-cyan-400 w-16 text-right font-black">
                      {(agentConfig as any)?.[`segment_${tf}_value`] || (tf === '1m' ? 10 : tf === '5m' ? 20 : tf === '10m' ? 40 : tf === '30m' ? 120 : 240)}M
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* 4. Capital Allocation Governance */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-emerald-500/10 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <DollarSign className="w-6 h-6 text-emerald-400" />
              <span className="text-sm font-black text-emerald-400 uppercase tracking-[0.2em] italic">Capital Allocation_Governance</span>
            </div>

            <div className="space-y-4 relative z-10">
              {['1m', '5m', '10m', '30m', '1h'].map((tf) => (
                <div key={tf} className="bg-white/[0.02] rounded-2xl p-5 border border-white/5 flex items-center justify-between group hover:border-emerald-500/20 transition-all">
                  <div className="flex flex-col gap-2 flex-1">
                    <div className="flex items-center justify-between pr-8">
                      <span className="text-xs font-black text-white uppercase italic">{tf} Node</span>
                      <span className="text-xs font-mono text-emerald-400 font-bold">
                        ${((agentConfig as any)?.[`allocation_${tf}`] || 10).toFixed(2)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden mr-8">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${((agentConfig as any)?.[`allocation_${tf}`] || 0) / 30 * 100}%` }}
                        className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={(agentConfig as any)?.[`allocation_${tf}`] || 10}
                      onChange={async (e) => {
                        await supabase.from('timeframe_allocations').update({ allocation_usd: parseFloat(e.target.value) }).eq('timeframe', tf);
                        loadAgentConfig();
                      }}
                      className="w-16 px-3 py-2 bg-black/60 border border-white/10 rounded-xl text-xs text-emerald-400 font-mono font-black text-center focus:border-emerald-500 outline-none"
                    />
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between pt-8 border-t border-white/5">
                <span className="text-xs font-black text-slate-500 uppercase tracking-widest">Total Active_Allocation:</span>
                <span className="text-lg font-black text-emerald-400 italic shadow-[0_0_20px_rgba(16,185,129,0.3)]">${agentConfig?.totalPortfolioUsd?.toFixed(2) || '100.00'}</span>
              </div>
            </div>
          </motion.div>

          {/* 5. Trading Wallet Funding - ADMIN ONLY */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-amber-500/10 h-full relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <DollarSign className="w-6 h-6 text-amber-400" />
              <span className="text-sm font-black text-amber-400 uppercase tracking-[0.2em] italic">Trading Wallet_Funding</span>
              <span className="ml-auto text-[10px] bg-red-500/20 text-red-500 px-3 py-1 rounded-full font-black border border-red-500/30 tracking-widest italic">ADMIN_ONLY</span>
            </div>

            <div className="grid grid-cols-1 gap-6 relative z-10">
              <div className="bg-white/[0.02] rounded-2xl p-6 border border-white/5">
                <div className="text-[10px] text-slate-500 uppercase mb-3 font-black tracking-widest">Current Node_Liquidity</div>
                <div className="text-4xl font-black text-amber-400 italic font-mono tracking-tighter tabular-nums">${agentConfig?.totalPortfolioUsd?.toFixed(2) || '100.00'}</div>
              </div>

              <div className="bg-white/[0.02] rounded-2xl p-6 border border-white/5">
                <div className="text-[10px] text-slate-500 uppercase mb-4 font-black tracking-widest">Inject Liquidity_Pulse</div>
                <div className="flex items-center gap-4">
                  <input
                    type="number"
                    min="1"
                    placeholder="$0.00"
                    className="flex-1 px-6 py-4 bg-black/60 border border-white/10 rounded-2xl text-2xl text-amber-400 font-mono font-black placeholder-slate-800 focus:border-amber-500 outline-none transition-all"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        const input = e.target as HTMLInputElement;
                        const amount = parseFloat(input.value);
                        if (amount > 0) {
                          const newTotal = (agentConfig?.totalPortfolioUsd || 0) + amount;
                          await supabase.from('agent_config').update({ total_portfolio_usd: newTotal }).eq('asset_symbol', 'BTC');
                          await supabase.from('agent_actions').insert({
                            agent_type: 'SYSTEM',
                            action_taken: 'WALLET_FUNDED',
                            details: { added: amount, new_total: newTotal, funded_by: 'ADMIN' }
                          });
                          input.value = '';
                          loadAgentConfig();
                          setMessage({ type: 'success', text: `Injected $${amount} liquidity pulse.` });
                        }
                      }
                    }}
                  />
                </div>
                <p className="text-[10px] text-slate-600 font-bold uppercase mt-4 italic tracking-tighter">Enter amount and press [RETURN] to finalize injection.</p>
              </div>

              <div className="bg-black/20 rounded-2xl p-6 border border-dashed border-amber-500/20">
                <div className="text-[10px] text-amber-500 uppercase mb-3 font-black tracking-widest">AI Liquidity_Requests</div>
                <p className="text-xs text-slate-500 italic leading-relaxed font-bold">
                  Autonomous agents may post requests here for additional node liquidity. Admin approval is required for all transfers.
                </p>
              </div>
            </div>
          </motion.div>

          {/* 6. Web3 & ThirdWeb Connectivity Hub */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-cyan-500/20 h-full relative overflow-hidden z-20"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl rounded-full" />
            <div className="flex items-center gap-3 mb-8 relative z-10">
              <Shield className="w-6 h-6 text-cyan-400" />
              <div className="flex flex-col">
                <span className="text-sm font-black text-white uppercase tracking-[0.2em] italic">Web3 & ThirdWeb_Sync</span>
                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Decentralized Execution Layer</p>
              </div>
              <span className="ml-auto text-[10px] bg-cyan-500/20 text-cyan-400 px-3 py-1 rounded-full font-black border border-cyan-500/30 tracking-widest italic">NEBULA_READY</span>
            </div>

            <div className="space-y-6 relative z-10">
              <div className="bg-white/[0.02] rounded-2xl p-6 border border-white/5 group hover:border-cyan-500/20 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">ThirdWeb Client ID</span>
                  <span className="text-[8px] bg-cyan-500/20 text-cyan-400 px-2 py-0.5 rounded-full font-black">PUBLIC_ACCESS</span>
                </div>
                <input
                  type="text"
                  value={thirdwebKeys.clientId}
                  onChange={(e) => setThirdwebKeys(prev => ({ ...prev, clientId: e.target.value }))}
                  placeholder="orbital-client-id"
                  className="w-full px-5 py-4 bg-black/60 border border-white/10 rounded-2xl text-xs text-white font-mono focus:border-cyan-500 outline-none transition-all placeholder:text-slate-800"
                />
              </div>

              <div className="bg-white/[0.02] rounded-2xl p-6 border border-white/5 group hover:border-cyan-500/20 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] text-slate-500 uppercase font-black tracking-widest">ThirdWeb Secret Key</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[8px] bg-red-500/20 text-red-500 px-2 py-0.5 rounded-full font-black uppercase">Enforced Encryption</span>
                    <Lock className="w-3 h-3 text-red-500/50" />
                  </div>
                </div>
                <input
                  type="password"
                  value={thirdwebKeys.secretKey}
                  onChange={(e) => setThirdwebKeys(prev => ({ ...prev, secretKey: e.target.value }))}
                  placeholder="••••••••••••••••"
                  className="w-full px-5 py-4 bg-black/60 border border-white/10 rounded-2xl text-xs text-white font-mono focus:border-cyan-500 outline-none transition-all placeholder:text-slate-800"
                />
              </div>

              <button
                onClick={async () => {
                  try {
                    const s1 = await upsertCredential('THIRDWEB_CLIENT_ID', thirdwebKeys.clientId, 'ThirdWeb Public Client ID');
                    const s2 = await upsertCredential('THIRDWEB_SECRET_KEY', thirdwebKeys.secretKey, 'ThirdWeb Secret API Key');
                    if (s1 && s2) {
                      setMessage({ type: 'success', text: 'ThirdWeb credentials synchronized successfully.' });
                      loadApiKeys();
                    }
                  } catch (e) {
                    setMessage({ type: 'error', text: 'Failed to sync ThirdWeb keys.' });
                  }
                }}
                className="w-full py-5 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 rounded-3xl font-black text-xs tracking-widest hover:bg-cyan-500/20 hover:border-cyan-500/50 shadow-[0_0_30px_rgba(6,182,212,0.1)] transition-all uppercase italic group overflow-hidden relative"
              >
                <div className="absolute inset-0 bg-cyan-400/5 -translate-x-full group-hover:translate-x-0 transition-transform duration-500" />
                <span className="relative z-10 flex items-center justify-center gap-2">
                  <Activity className="w-4 h-4" /> Engage Web3_Strategy Stack
                </span>
              </button>

              <div className="p-5 bg-cyan-500/5 border border-cyan-500/10 rounded-3xl flex gap-4">
                <div className="w-10 h-10 bg-cyan-400/10 rounded-2xl flex items-center justify-center shrink-0">
                  <Brain className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <div className="text-[10px] text-cyan-400 font-black uppercase tracking-widest mb-1">Orbital x Nebula AI</div>
                  <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest leading-relaxed italic">
                    ThirdWeb is utilized for high-fidelity execution and decentralized intelligence (Nebula). This repo can be synchronized to ThirdWeb for cloud orchestration.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* 7. Neural Encryption Keys */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-amber-500/10 relative overflow-hidden z-50"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-3xl rounded-full pointer-events-none" />
            <div className="flex items-center justify-between mb-8 relative z-50">
              <div className="flex items-center gap-3">
                <Key className="w-6 h-6 text-amber-500" />
                <span className="text-sm font-black text-amber-400 uppercase tracking-[0.2em] italic">Neural Encryption_Keys</span>
              </div>
              <button
                onClick={loadApiKeys}
                className="p-3 bg-white/5 hover:bg-white/10 rounded-full transition-all text-slate-500 hover:text-white"
                title="Sync Neural Keys"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 mb-8">
              {apiKeys.map(apiKey => (
                <div key={apiKey.service_name} className={`bg-white/[0.02] rounded-2xl p-5 border transition-all ${apiKey.is_active ? 'border-amber-500/40 bg-amber-500/[0.02]' : 'border-white/5'}`}>
                  {editingKey === apiKey.service_name ? (
                    <div className="flex flex-col gap-3">
                      <input
                        type="text"
                        value={editForm.service}
                        onChange={e => setEditForm(f => ({ ...f, service: e.target.value }))}
                        className="bg-black/60 border border-amber-500/30 rounded-xl px-4 py-2 text-xs text-white"
                        placeholder="Key Name"
                      />
                      <input
                        type="text"
                        value={editForm.key}
                        onChange={e => setEditForm(f => ({ ...f, key: e.target.value }))}
                        className="bg-black/60 border border-amber-500/30 rounded-xl px-4 py-2 text-xs font-mono text-white"
                        placeholder="API Key"
                      />
                      <div className="flex gap-2">
                        <button onClick={() => saveEditedKey(apiKey.service_name)} className="flex-1 bg-amber-500/20 text-amber-400 py-2 rounded-lg text-[10px] font-black uppercase flex items-center justify-center gap-2">
                          <Save className="w-3 h-3" /> SAVE
                        </button>
                        <button onClick={() => setEditingKey(null)} className="flex-1 bg-white/5 text-slate-500 py-2 rounded-lg text-[10px] font-black uppercase flex items-center justify-center gap-2">
                          <X className="w-3 h-3" /> CANCEL
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <div className={`text-xs font-black uppercase italic ${apiKey.is_active ? 'text-amber-500' : 'text-white'}`}>
                            {apiKey.service_name}
                          </div>
                          {apiKey.is_active && <span className="text-[8px] bg-amber-500/20 text-amber-500 px-2 py-0.5 rounded-full font-black tracking-widest">ACTIVE</span>}
                        </div>
                        <div className="flex items-center gap-1">
                          {!apiKey.is_active && (
                            <button
                              onClick={() => handleSetActiveKey(apiKey.service_name)}
                              className="p-2 text-slate-500 hover:text-amber-500 transition-colors"
                              title="Engage Account"
                            >
                              <CheckCircle2 className="w-5 h-5" />
                            </button>
                          )}
                          <button
                            onClick={() => startEditingKey(apiKey)}
                            className="p-2 text-slate-500 hover:text-white transition-colors"
                            title="Edit Key"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setShowApiKeys(prev => ({ ...prev, [apiKey.service_name]: !prev[apiKey.service_name] }))}
                            className="p-2 text-slate-500 hover:text-white transition-colors"
                          >
                            {showApiKeys[apiKey.service_name] ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                          </button>
                          <button
                            onClick={() => handleDeleteKey(apiKey.service_name)}
                            className="p-2 text-slate-500 hover:text-red-400 transition-colors"
                            title="Delete Key"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="text-xs font-mono text-slate-500 break-all p-4 bg-black/40 rounded-xl border border-white/5 leading-relaxed tracking-tight relative z-20">
                        {showApiKeys[apiKey.service_name] ? apiKey.api_key : '••••••••••••••••••••••••••••••••••••••••••••••••'}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-white/[0.02] rounded-3xl p-6 border border-amber-500/20 relative z-50">
              <div className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-4 italic">Provision New Neural_Key</div>
              <div className="flex flex-col gap-3">
                <input
                  type="text"
                  placeholder="Service Descriptor (e.g. GEMINI_1.5_PRO)"
                  value={newApiKey.service}
                  onChange={e => setNewApiKey(prev => ({ ...prev, service: e.target.value }))}
                  className="w-full px-5 py-4 bg-black/40 border border-white/5 rounded-2xl text-xs text-white placeholder-slate-700 focus:border-amber-500 outline-none transition-all font-black uppercase relative z-50"
                  tabIndex={0}
                />
                <input
                  type="text"
                  placeholder="Neural Access Token"
                  value={newApiKey.key}
                  onChange={e => setNewApiKey(prev => ({ ...prev, key: e.target.value }))}
                  className="w-full px-5 py-4 bg-black/40 border border-white/5 rounded-2xl text-xs text-white placeholder-slate-700 focus:border-amber-500 outline-none transition-all font-mono relative z-50"
                  tabIndex={0}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    saveApiKey();
                  }}
                  className="w-full py-4 bg-amber-500/20 border border-amber-500/40 text-amber-400 rounded-2xl font-black text-xs tracking-widest hover:bg-amber-500/30 transition-all uppercase italic relative z-50 cursor-pointer active:scale-95"
                >
                  Inject Neural Access_Token
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* 7. Generative Model Selection */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 mt-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <Brain className="w-5 h-5 text-purple-400" />
            <span className="text-[11px] font-black text-purple-400 uppercase tracking-widest">Generative Model_Selection</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {geminiService.availableModels.map((model) => (
              <button
                key={model.id}
                onClick={() => handleModelChange(model.id)}
                className={`group relative overflow-hidden rounded-2xl p-6 border transition-all text-left ${activeModel === model.id
                  ? 'bg-purple-500/10 border-purple-500/40 shadow-[0_0_20px_rgba(168,85,247,0.2)]'
                  : 'bg-white/[0.02] border-white/5 hover:border-purple-500/20'
                  }`}
              >
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div>
                    <div className={`text-xs font-black uppercase tracking-widest mb-2 ${activeModel === model.id ? 'text-purple-400' : 'text-slate-400 group-hover:text-purple-300'
                      }`}>
                      {model.name}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mb-4">
                      ID: {model.id}
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 border-t border-white/5 pt-4">
                    <span className="text-[10px] uppercase font-bold text-slate-600">Cost Profile</span>
                    <span className={`text-[10px] font-black uppercase ${model.cost === 'Low' ? 'text-emerald-400' : model.cost === 'Medium' ? 'text-amber-400' : 'text-pink-400'
                      }`}>
                      {model.cost}
                    </span>
                  </div>
                </div>
                {activeModel === model.id && (
                  <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent pointer-events-none" />
                )}
              </button>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-black/40 backdrop-blur-xl rounded-[2rem] p-8 border border-white/5 mt-8"
        >
          <div className="flex items-center gap-3 mb-8">
            <FileText className="w-5 h-5 text-pink-400" />
            <span className="text-[11px] font-black text-pink-400 uppercase tracking-widest">System Orchestration_Logs</span>
          </div>

          <div className="flex bg-black/40 border border-white/5 rounded-full p-1 gap-1 mb-8 w-fit">
            <button
              onClick={() => setLogType('price')}
              className={`px-6 py-2 rounded-full font-black text-[10px] tracking-widest transition-all ${logType === 'price'
                ? 'bg-cyan-500 text-black shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                : 'text-slate-500 hover:text-white'
                } `}
            >
              PRICE_TICKS
            </button>
            <button
              onClick={() => setLogType('prediction')}
              className={`px-6 py-2 rounded-full font-black text-[10px] tracking-widest transition-all ${logType === 'prediction'
                ? 'bg-pink-500 text-white shadow-[0_0_15px_rgba(236,72,153,0.4)]'
                : 'text-slate-500 hover:text-white'
                } `}
            >
              PREDICTIONS
            </button>
            <button
              onClick={() => setLogType('trade')}
              className={`px-6 py-2 rounded-full font-black text-[10px] tracking-widest transition-all ${logType === 'trade'
                ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                : 'text-slate-500 hover:text-white'
                } `}
            >
              TRADES
            </button>
          </div>

          <div className="bg-white/[0.02] border border-white/5 rounded-[2rem] p-6 max-h-[600px] overflow-y-auto custom-scrollbar">
            {logs.length === 0 ? (
              <div className="text-center text-slate-500 py-16 animate-pulse uppercase font-black text-[10px] tracking-[0.4em]">Autonomous Data Reservoir Empty...</div>
            ) : (
              <div className="space-y-3">
                {logs.map(log => (
                  <div key={log.id} className="bg-black/40 border border-white/5 rounded-2xl p-4 hover:border-white/10 transition-all">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[9px] text-slate-500 font-mono italic">{new Date(log.timestamp).toLocaleString()}</span>
                      <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest border ${log.type === 'price' ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' :
                        log.type === 'prediction' ? 'bg-pink-500/10 text-pink-400 border-pink-500/20' :
                          'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        } `}>
                        {log.type.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-slate-400 font-mono text-[10px] whitespace-pre-wrap break-all leading-relaxed">
                      {JSON.stringify(log.data, null, 2)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
};
