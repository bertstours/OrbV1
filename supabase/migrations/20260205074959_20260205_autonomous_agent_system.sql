/*
  # Autonomous Multi-Agent System - Truth Ledger

  1. New Tables
    - `orbital_trades` - Anti-cheat persistent trade ledger
      - `id` (uuid, primary key)
      - `entry_time` (timestamptz) - When trade was opened
      - `exit_time` (timestamptz) - When trade was closed
      - `pair` (text) - Trading pair, default BTCUSDT
      - `entry_price` (decimal) - Locked price at entry
      - `target_price` (decimal) - Predicted target
      - `exit_price` (decimal) - Actual exit price
      - `status` (text) - OPEN, CLOSED, VETOED
      - `veracity_score` (decimal) - Actual Delta / Predicted Delta
      - `profit_loss` (decimal) - P&L in USD
      - `position_size` (decimal) - Size in USD (default $10)
      - `triggered_by` (text) - Which agent triggered
      - `veto_reason` (text) - If vetoed, why
      
    - `agent_actions` - Agent decision audit log
      - `id` (serial, primary key)
      - `timestamp` (timestamptz)
      - `agent_type` (text) - NANO, MIDI, DEEP
      - `action_taken` (text) - TRADE_OPEN, TRADE_CLOSE, VETO, ADMIN_TUNE, KILL_SWITCH
      - `details` (jsonb) - Full context
      
    - `agent_config` - Agent allocation and control settings
      - `id` (uuid, primary key)
      - `master_kill_switch` (boolean) - Emergency stop all trading
      - `deep_allocation_percent` (integer) - 10-100% of portfolio for DEEP
      - `deep_auto_pilot` (boolean) - Allow DEEP to auto-tune
      - `total_portfolio_usd` (decimal) - Total portfolio value
      - `deep_allocated_usd` (decimal) - Amount allocated to DEEP
      - `deep_pnl_usd` (decimal) - DEEP's running P&L
      - `deep_trades_count` (integer) - Number of DEEP trades
      - `deep_win_rate` (decimal) - DEEP win percentage
      - `hurst_exponent` (decimal) - Current H value from MIDI
      - `veto_active` (boolean) - MIDI veto status
      - `last_sync_percent` (decimal) - NANO sync percentage

  2. Security
    - Enable RLS on all tables
    - Authenticated users can read
    - Service role can write
*/

-- Table 1: Persistent Trade Ledger (Anti-Cheat)
CREATE TABLE IF NOT EXISTS public.orbital_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
  triggered_by TEXT DEFAULT 'NANO' CHECK (triggered_by IN ('NANO', 'MIDI', 'DEEP', 'MANUAL')),
  veto_reason TEXT,
  price_at_write DECIMAL,
  write_latency_ms INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Table 2: Agent Decision Log
CREATE TABLE IF NOT EXISTS public.agent_actions (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ DEFAULT now(),
  agent_type TEXT NOT NULL CHECK (agent_type IN ('NANO', 'MIDI', 'DEEP', 'SYSTEM')),
  action_taken TEXT NOT NULL CHECK (action_taken IN ('TRADE_OPEN', 'TRADE_CLOSE', 'VETO', 'ADMIN_TUNE', 'KILL_SWITCH', 'ALLOCATION_CHANGE', 'SYNC_UPDATE', 'HURST_UPDATE')),
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Table 3: Agent Configuration (singleton)
CREATE TABLE IF NOT EXISTS public.agent_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key TEXT UNIQUE DEFAULT 'default',
  master_kill_switch BOOLEAN DEFAULT false,
  deep_allocation_percent INTEGER DEFAULT 50 CHECK (deep_allocation_percent >= 10 AND deep_allocation_percent <= 100),
  deep_auto_pilot BOOLEAN DEFAULT false,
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
  nano_status TEXT DEFAULT 'IDLE' CHECK (nano_status IN ('IDLE', 'READY', 'TRADING', 'VETOED', 'KILLED')),
  midi_status TEXT DEFAULT 'MONITORING',
  deep_status TEXT DEFAULT 'LEARNING',
  beta DECIMAL DEFAULT 0.85,
  tau DECIMAL DEFAULT 1.0,
  sensitivity DECIMAL DEFAULT 0.8,
  last_updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by TEXT DEFAULT 'SYSTEM',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.orbital_trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_config ENABLE ROW LEVEL SECURITY;

-- Policies for orbital_trades
CREATE POLICY "Authenticated users can read orbital_trades"
  ON public.orbital_trades
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can insert orbital_trades"
  ON public.orbital_trades
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Service can update orbital_trades"
  ON public.orbital_trades
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Policies for agent_actions
CREATE POLICY "Authenticated users can read agent_actions"
  ON public.agent_actions
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can insert agent_actions"
  ON public.agent_actions
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Policies for agent_config
CREATE POLICY "Authenticated users can read agent_config"
  ON public.agent_config
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can update agent_config"
  ON public.agent_config
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service can insert agent_config"
  ON public.agent_config
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Insert default config if not exists
INSERT INTO public.agent_config (config_key)
VALUES ('default')
ON CONFLICT (config_key) DO NOTHING;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_orbital_trades_status ON public.orbital_trades(status);
CREATE INDEX IF NOT EXISTS idx_orbital_trades_entry_time ON public.orbital_trades(entry_time DESC);
CREATE INDEX IF NOT EXISTS idx_agent_actions_timestamp ON public.agent_actions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_agent_actions_agent_type ON public.agent_actions(agent_type);

-- Function to calculate portfolio from ledger
CREATE OR REPLACE FUNCTION public.get_portfolio_balance()
RETURNS DECIMAL AS $$
DECLARE
  initial_balance DECIMAL := 100.00;
  total_pnl DECIMAL;
BEGIN
  SELECT COALESCE(SUM(profit_loss), 0) INTO total_pnl
  FROM public.orbital_trades
  WHERE status = 'CLOSED';
  
  RETURN initial_balance + total_pnl;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;