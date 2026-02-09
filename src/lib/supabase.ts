import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// MOCK SUPABASE CLIENT FOR LOCAL DEV WITHOUT CREDENTIALS
// This provides default data so the Admin Panel doesn't hang or crash.
const mockConfig = {
  master_kill_switch: false,
  deep_allocation_percent: 50,
  deep_auto_pilot: true,
  total_portfolio_usd: 10000,
  deep_allocated_usd: 5000,
  deep_pnl_usd: 1250,
  deep_trades_count: 42,
  deep_wins: 38,
  deep_losses: 4,
  deep_win_rate: 90.5,
  hurst_exponent: 0.55,
  veto_active: false,
  last_sync_percent: 98.2,
  nano_status: 'READY',
  midi_status: 'MONITORING',
  deep_status: 'LEARNING',
  beta: 0.618,
  tau: 0.1,
  sensitivity: 0.5,
  active_gemini_key: 'GEMINI_API_KEY',
  created_at: new Date().toISOString()
};

const createMockBuilder = (data: any = null) => {
  const builder: any = {
    select: () => builder,
    eq: () => builder,
    neq: () => builder,
    order: () => builder,
    limit: () => builder,
    single: async () => ({ data: data || mockConfig, error: null }),
    maybeSingle: async () => ({ data: data || mockConfig, error: null }),
    insert: () => builder,
    update: () => builder,
    upsert: () => builder,
    delete: () => builder,
    then: (resolve: any) => resolve({ data: data || [mockConfig], error: null }),
    rpc: async () => ({ data: 10000, error: null })
  };
  return builder;
};

export const supabase = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => { } } } }),
      signInWithPassword: async () => ({ error: { message: 'Supabase not configured' } }),
      signUp: async () => ({ error: { message: 'Supabase not configured' } }),
      signOut: async () => { },
    },
    from: (table: string) => {
      if (table === 'agent_config') return createMockBuilder(mockConfig);
      return createMockBuilder(null);
    },
    channel: () => ({
      on: () => ({ subscribe: () => { } }),
      unsubscribe: () => { }
    }),
    rpc: async () => ({ data: 10000, error: null })
  } as any;

export interface PriceHistoryRecord {
  id?: string;
  price: number;
  volume: number;
  equilibrium: number;
  deviation_percent: number;
  timestamp?: string;
}

export interface ConvergenceSignal {
  id?: string;
  price_at_signal: number;
  equilibrium_at_signal: number;
  deviation_percent: number;
  signal_strength: number;
  timestamp?: string;
}

export interface AdminCredential {
  id: string;
  key_name: string;
  key_value: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaperTrade {
  id: string;
  user_id: string;
  trade_type: 'buy' | 'sell';
  entry_price: number;
  exit_price: number | null;
  quantity: number;
  status: 'open' | 'closed' | 'cancelled';
  signal_strength: number | null;
  pnl: number | null;
  created_at: string;
  closed_at: string | null;
}

export async function recordPriceHistory(data: Omit<PriceHistoryRecord, 'id' | 'timestamp'>) {
  const { error } = await supabase.from('price_history').insert(data);
  if (error) console.error('Failed to record price:', error);
}

export async function recordConvergenceSignal(data: Omit<ConvergenceSignal, 'id' | 'timestamp'>) {
  const { error } = await supabase.from('convergence_signals').insert(data);
  if (error) console.error('Failed to record signal:', error);
}

export async function getRecentSignals(limit = 20): Promise<ConvergenceSignal[]> {
  const { data, error } = await supabase
    .from('convergence_signals')
    .select('*')
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Failed to fetch signals:', error);
    return [];
  }
  return data || [];
}

export async function checkIsAdmin(email: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('admin_users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (error) {
    console.error('Failed to check admin status:', error);
    return false;
  }
  return !!data;
}

export async function getAdminCredentials(): Promise<AdminCredential[]> {
  console.log('[Supabase] Fetching admin credentials...');

  // First try the new table
  let { data, error } = await supabase
    .from('admin_credentials')
    .select('*')
    .order('key_name');

  // If successfully fetched and has data, return it
  if (!error && data && data.length > 0) {
    console.log(`[Supabase] Found ${data.length} credentials in 'admin_credentials'`);
    return data;
  }

  if (error) {
    console.warn(`[Supabase] 'admin_credentials' fetch failed: ${error.message}. Checking legacy...`);
  } else if (!data || data.length === 0) {
    console.log(`[Supabase] 'admin_credentials' is empty. Checking legacy...`);
  }

  // If error (e.g. table missing) or empty, try legacy api_keys table
  const { data: legacyData, error: legacyError } = await supabase
    .from('api_keys')
    .select('*');

  if (legacyError) {
    console.error('[Supabase] Failed to fetch legacy credentials:', legacyError);
    return [];
  }

  if (!legacyData || legacyData.length === 0) {
    console.warn('[Supabase] No credentials found in either table.');
    return [];
  }

  console.log(`[Supabase] Found ${legacyData.length} legacy credentials in 'api_keys'`);

  // Map legacy format to new format
  return legacyData.map((k: any) => ({
    id: k.id,
    key_name: k.service_name,
    key_value: k.api_key,
    description: 'Legacy API Key',
    created_at: k.created_at,
    updated_at: k.created_at
  }));
}

export async function upsertCredential(keyName: string, keyValue: string, description?: string): Promise<boolean> {
  // 1. Try Modern Table (admin_credentials)
  const { error } = await supabase
    .from('admin_credentials')
    .upsert({
      key_name: keyName,
      key_value: keyValue,
      description: description || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'key_name' });

  if (!error) return true;

  console.warn(`[Supabase] 'admin_credentials' write failed (${error.message}). Attempting legacy 'api_keys'...`);

  // 2. Try Legacy Table (api_keys)
  const { error: legacyError } = await supabase
    .from('api_keys')
    .upsert({
      service_name: keyName,
      api_key: keyValue,
      is_active: true,
      created_at: new Date().toISOString()
    }, { onConflict: 'service_name' });

  if (legacyError) {
    console.error('[Supabase] Failed to upsert credential to both tables:', legacyError);
    return false;
  }

  return true;
}

export async function deleteCredential(keyName: string): Promise<boolean> {
  const { error } = await supabase
    .from('admin_credentials')
    .delete()
    .eq('key_name', keyName);

  if (error) {
    console.error('Failed to delete credential:', error);
    return false;
  }
  return true;
}

export async function setActiveGeminiKey(keyName: string): Promise<boolean> {
  const { error } = await supabase
    .from('system_controls')
    .upsert({
      control_name: 'ACTIVE_GEMINI_KEY',
      is_enabled: true,
      metadata: { key_name: keyName },
      updated_at: new Date().toISOString()
    }, { onConflict: 'control_name' });

  if (error) {
    console.error('Failed to set active Gemini key:', error);
    return false;
  }
  return true;
}

export async function getActiveGeminiKeyName(): Promise<string | null> {
  const { data, error } = await supabase
    .from('system_controls')
    .select('metadata')
    .eq('control_name', 'ACTIVE_GEMINI_KEY')
    .maybeSingle();

  if (error || !data || !data.metadata?.key_name) return null;
  return data.metadata.key_name;
}

export async function createPaperTrade(
  userId: string,
  tradeType: 'buy' | 'sell',
  entryPrice: number,
  quantity: number,
  signalStrength: number | null
): Promise<PaperTrade | null> {
  const { data, error } = await supabase
    .from('paper_trades')
    .insert({
      user_id: userId,
      trade_type: tradeType,
      entry_price: entryPrice,
      quantity,
      signal_strength: signalStrength,
    })
    .select()
    .single();

  if (error) {
    console.error('Failed to create paper trade:', error);
    return null;
  }
  return data;
}

export async function closePaperTrade(tradeId: string, exitPrice: number): Promise<boolean> {
  const { data: trade, error: fetchError } = await supabase
    .from('paper_trades')
    .select('*')
    .eq('id', tradeId)
    .single();

  if (fetchError || !trade) {
    console.error('Failed to fetch trade:', fetchError);
    return false;
  }

  const pnl = trade.trade_type === 'buy'
    ? (exitPrice - trade.entry_price) * trade.quantity
    : (trade.entry_price - exitPrice) * trade.quantity;

  const { error } = await supabase
    .from('paper_trades')
    .update({
      exit_price: exitPrice,
      status: 'closed',
      pnl,
      closed_at: new Date().toISOString(),
    })
    .eq('id', tradeId);

  if (error) {
    console.error('Failed to close trade:', error);
    return false;
  }
  return true;
}

export async function getUserPaperTrades(userId: string): Promise<PaperTrade[]> {
  const { data, error } = await supabase
    .from('paper_trades')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to fetch paper trades:', error);
    return [];
  }
  return data || [];
}

export async function getOpenTrades(userId: string): Promise<PaperTrade[]> {
  const { data, error } = await supabase
    .from('paper_trades')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'open')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to fetch open trades:', error);
    return [];
  }
  return data || [];
}
