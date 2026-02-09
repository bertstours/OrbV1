/*
  ORBITAL AI - COMPLETE DATABASE SETUP
  Run this ENTIRE script in Supabase SQL Editor to fully initialize the system.
*/

-- 1. Core Tables
CREATE TABLE IF NOT EXISTS agent_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_symbol TEXT DEFAULT 'BTC' NOT NULL UNIQUE,
  config_key TEXT DEFAULT 'default',
  master_kill_switch BOOLEAN DEFAULT false,
  deep_allocation_percent INTEGER DEFAULT 50,
  deep_auto_pilot BOOLEAN DEFAULT true,
  total_portfolio_usd DECIMAL DEFAULT 100.00,
  deep_allocated_usd DECIMAL DEFAULT 50.00,
  deep_pnl_usd DECIMAL DEFAULT 0,
  deep_trades_count INTEGER DEFAULT 0,
  deep_wins INTEGER DEFAULT 0,
  deep_losses INTEGER DEFAULT 0,
  deep_win_rate DECIMAL DEFAULT 0,
  hurst_exponent DECIMAL DEFAULT 0.5,
  veto_active BOOLEAN DEFAULT false,
  last_sync_percent DECIMAL DEFAULT 0,
  nano_status TEXT DEFAULT 'READY',
  midi_status TEXT DEFAULT 'MONITORING',
  deep_status TEXT DEFAULT 'LEARNING',
  beta DECIMAL DEFAULT 0.85,
  tau DECIMAL DEFAULT 1.0,
  sensitivity DECIMAL DEFAULT 0.8,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS price_ticks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_symbol TEXT DEFAULT 'BTC' NOT NULL,
  price DECIMAL NOT NULL,
  volume DECIMAL DEFAULT 0,
  source TEXT DEFAULT 'binance',
  timestamp TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prediction_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_symbol TEXT DEFAULT 'BTC' NOT NULL,
  timeframe TEXT NOT NULL,
  predicted_price DECIMAL NOT NULL,
  actual_price DECIMAL,
  phi DECIMAL DEFAULT 0,
  direction TEXT DEFAULT 'neutral',
  is_hit BOOLEAN DEFAULT false,
  error_percent DECIMAL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  validated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS orbital_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_symbol TEXT DEFAULT 'BTC' NOT NULL,
  entry_time TIMESTAMPTZ DEFAULT now(),
  exit_time TIMESTAMPTZ,
  pair TEXT DEFAULT 'BTCUSDT',
  entry_price DECIMAL NOT NULL,
  target_price DECIMAL,
  exit_price DECIMAL,
  direction TEXT CHECK (direction IN ('LONG', 'SHORT')),
  status TEXT DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'VETOED', 'VOID')),
  veracity_score DECIMAL DEFAULT 0,
  profit_loss DECIMAL DEFAULT 0,
  position_size DECIMAL DEFAULT 10.00,
  triggered_by TEXT DEFAULT 'NANO',
  veto_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_actions (
  id SERIAL PRIMARY KEY,
  asset_symbol TEXT DEFAULT 'BTC' NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT now(),
  agent_type TEXT NOT NULL,
  action_taken TEXT NOT NULL,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_name TEXT UNIQUE NOT NULL,
  api_key TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_controls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  control_name TEXT UNIQUE NOT NULL,
  is_enabled BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Enable RLS and Create Policies (Permissive for Local Dev)
ALTER TABLE agent_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_ticks ENABLE ROW LEVEL SECURITY;
ALTER TABLE prediction_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbital_trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_controls ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to avoid conflicts
DROP POLICY IF EXISTS "Allow All" ON agent_config;
DROP POLICY IF EXISTS "Allow All" ON price_ticks;
DROP POLICY IF EXISTS "Allow All" ON prediction_history;
DROP POLICY IF EXISTS "Allow All" ON orbital_trades;
DROP POLICY IF EXISTS "Allow All" ON agent_actions;
DROP POLICY IF EXISTS "Allow All" ON api_keys;
DROP POLICY IF EXISTS "Allow All" ON system_controls;

CREATE POLICY "Allow All" ON agent_config FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON price_ticks FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON prediction_history FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON orbital_trades FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON agent_actions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON api_keys FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow All" ON system_controls FOR ALL USING (true) WITH CHECK (true);

-- 3. Create Indexes for Performance
CREATE INDEX IF NOT EXISTS idx_price_ticks_asset ON price_ticks(asset_symbol);
CREATE INDEX IF NOT EXISTS idx_price_ticks_timestamp ON price_ticks(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_prediction_history_asset ON prediction_history(asset_symbol);
CREATE INDEX IF NOT EXISTS idx_prediction_history_timeframe ON prediction_history(timeframe);
CREATE INDEX IF NOT EXISTS idx_orbital_trades_status ON orbital_trades(status);

-- 4. Insert Default Data
INSERT INTO agent_config (asset_symbol, config_key, master_kill_switch, deep_auto_pilot, beta, tau, sensitivity)
VALUES ('BTC', 'default', false, true, 0.85, 1.0, 0.8)
ON CONFLICT (asset_symbol) DO UPDATE SET
  master_kill_switch = false,
  deep_auto_pilot = true,
  nano_status = 'READY',
  midi_status = 'MONITORING',
  deep_status = 'LEARNING';

INSERT INTO system_controls (control_name, is_enabled, metadata) VALUES
  ('live_trading', false, '{"description": "Enable live trading execution"}'),
  ('auto_rebalance', false, '{"description": "Automatic portfolio rebalancing"}'),
  ('gemini_analysis', true, '{"description": "Enable Gemini AI analysis"}')
ON CONFLICT (control_name) DO NOTHING;

-- 5. RPC Function to Get Portfolio Balance
CREATE OR REPLACE FUNCTION get_portfolio_balance()
RETURNS DECIMAL AS $$
DECLARE
  initial_balance DECIMAL := 100.00;
  total_pnl DECIMAL;
BEGIN
  SELECT COALESCE(SUM(profit_loss), 0) INTO total_pnl
  FROM orbital_trades
  WHERE status = 'CLOSED';
  
  RETURN initial_balance + total_pnl;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- COMPLETE! Your database is now fully initialized.
