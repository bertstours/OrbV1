/*
  # Portfolio Tracking Engine

  1. New Tables
    - `portfolio_state`: Tracks $100 portfolio real-time metrics
    - `portfolio_positions`: 10 × $10 position slots (idle/open/closed)
    - `portfolio_trades`: Trade history with delta veracity scores

  2. All data is publicly readable for dashboard display
  3. System writes via service_role for internal operations
*/

CREATE TABLE IF NOT EXISTS portfolio_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initial_balance numeric DEFAULT 100.00,
  current_balance numeric DEFAULT 100.00,
  total_pnl numeric DEFAULT 0,
  pnl_percent numeric DEFAULT 0,
  trades_executed integer DEFAULT 0,
  wins integer DEFAULT 0,
  losses integer DEFAULT 0,
  win_rate numeric DEFAULT 0,
  last_update timestamptz DEFAULT now(),
  snapshot_data jsonb DEFAULT '{"positions": [], "updated_at": null}',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  position_number integer NOT NULL CHECK (position_number >= 1 AND position_number <= 10),
  status text DEFAULT 'idle' CHECK (status = ANY (ARRAY['idle'::text, 'open'::text, 'closed'::text])),
  entry_price numeric,
  exit_price numeric,
  notional_amount numeric DEFAULT 10.00,
  pnl numeric DEFAULT 0,
  pnl_percent numeric DEFAULT 0,
  entry_time timestamptz,
  exit_time timestamptz,
  prediction_used text,
  delta_veracity numeric DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_sequence integer NOT NULL,
  position_id uuid REFERENCES portfolio_positions(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action = ANY (ARRAY['open'::text, 'close'::text])),
  price numeric NOT NULL,
  direction text CHECK (direction = ANY (ARRAY['up'::text, 'down'::text])),
  snap_predicted numeric,
  snap_actual numeric,
  delta_veracity numeric DEFAULT 0,
  pnl numeric DEFAULT 0,
  timestamp timestamptz DEFAULT now()
);

ALTER TABLE portfolio_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_trades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "portfolio_state_select" ON portfolio_state FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "portfolio_state_insert" ON portfolio_state FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY "portfolio_state_update" ON portfolio_state FOR UPDATE TO service_role WITH CHECK (true);

CREATE POLICY "portfolio_positions_select" ON portfolio_positions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "portfolio_positions_insert" ON portfolio_positions FOR INSERT TO service_role WITH CHECK (true);
CREATE POLICY "portfolio_positions_update" ON portfolio_positions FOR UPDATE TO service_role WITH CHECK (true);

CREATE POLICY "portfolio_trades_select" ON portfolio_trades FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "portfolio_trades_insert" ON portfolio_trades FOR INSERT TO service_role WITH CHECK (true);

CREATE INDEX idx_portfolio_positions_status ON portfolio_positions(status);
CREATE INDEX idx_portfolio_positions_position_number ON portfolio_positions(position_number);
CREATE INDEX idx_portfolio_trades_sequence ON portfolio_trades(trade_sequence);
CREATE INDEX idx_portfolio_trades_timestamp ON portfolio_trades(timestamp);
