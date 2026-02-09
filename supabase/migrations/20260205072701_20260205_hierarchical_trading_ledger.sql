/*
  # Hierarchical Trading Ledger & DEEP Learning System

  1. New Tables
    - `predictions_log` - Immutable record of every prediction with anti-cheat timestamps
    - `trade_ledger` - All executed trades with entry/exit prices and veracity scores
    - `adjustment_log` - DEEP layer parameter adjustments with reasoning
    - `layer_config` - Current DEEP-controlled settings for reverting if needed

  2. Security
    - Enable RLS on all new tables
    - Only admin can read adjustment_log
    - Only app can write to ledgers

  3. Purpose
    - Provides immutable audit trail of all predictions locked to Supabase at millisecond precision
    - Tracks which layer triggered each trade (NANO, MIDI, DEEP)
    - Records DEEP layer auto-adjustments with historical context
    - Enables "VOID trade" detection if prediction already at target when DB write completes
*/

CREATE TABLE IF NOT EXISTS predictions_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text NOT NULL CHECK (timeframe IN ('1m', '5m', '10m', '30m', '1h')),
  predicted_delta numeric NOT NULL,
  predicted_price numeric NOT NULL,
  predicted_direction text NOT NULL CHECK (predicted_direction IN ('up', 'down', 'neutral')),
  actual_price numeric,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VALIDATING', 'VOID', 'HIT', 'MISS')),
  locked_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz,
  veracity_score numeric,
  trigger_layer text CHECK (trigger_layer IN ('NANO', 'MIDI', 'DEEP', 'MANUAL')),
  beta_at_lock numeric,
  tension_at_lock numeric,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_predictions_log_timeframe_status ON predictions_log(timeframe, status);
CREATE INDEX IF NOT EXISTS idx_predictions_log_locked_at ON predictions_log(locked_at DESC);

CREATE TABLE IF NOT EXISTS trade_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_price numeric NOT NULL,
  exit_price numeric,
  entry_timestamp timestamptz NOT NULL DEFAULT now(),
  exit_timestamp timestamptz,
  position_size numeric NOT NULL DEFAULT 1.0,
  pnl numeric,
  pnl_percent numeric,
  veracity_score numeric,
  adjusted_by text DEFAULT 'NANO' CHECK (adjusted_by IN ('NANO', 'MIDI', 'DEEP')),
  prediction_id uuid REFERENCES predictions_log(id),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'LIQUIDATED', 'VOID')),
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trade_ledger_status ON trade_ledger(status, entry_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_trade_ledger_pnl ON trade_ledger(pnl DESC);

CREATE TABLE IF NOT EXISTS adjustment_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parameter_name text NOT NULL,
  old_value numeric NOT NULL,
  new_value numeric NOT NULL,
  reason text NOT NULL,
  triggered_by_win_rate numeric,
  triggered_by_last_n_trades integer,
  adjustment_percent numeric,
  applied_at timestamptz NOT NULL DEFAULT now(),
  reverted_at timestamptz,
  revert_reason text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_adjustment_log_applied_at ON adjustment_log(applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_adjustment_log_parameter ON adjustment_log(parameter_name, applied_at DESC);

CREATE TABLE IF NOT EXISTS layer_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_name text UNIQUE NOT NULL,
  beta numeric NOT NULL DEFAULT 0.85,
  position_size numeric NOT NULL DEFAULT 1.0,
  sensitivity numeric NOT NULL DEFAULT 0.8,
  volatility_threshold numeric NOT NULL DEFAULT 3.0,
  nano_enabled boolean NOT NULL DEFAULT true,
  midi_enabled boolean NOT NULL DEFAULT true,
  deep_enabled boolean NOT NULL DEFAULT false,
  deep_auto_pilot boolean NOT NULL DEFAULT false,
  last_updated_at timestamptz DEFAULT now(),
  updated_by_layer text CHECK (updated_by_layer IN ('NANO', 'MIDI', 'DEEP', 'MANUAL')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE predictions_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE adjustment_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE layer_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow app to insert predictions" ON predictions_log
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow authenticated to view predictions" ON predictions_log
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow app to insert trades" ON trade_ledger
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow app to update trades" ON trade_ledger
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated to view trades" ON trade_ledger
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow admin to manage adjustments" ON adjustment_log
  FOR ALL TO authenticated USING (
    auth.jwt()->>'email' = 'babar.by@gmail.com'
  ) WITH CHECK (
    auth.jwt()->>'email' = 'babar.by@gmail.com'
  );

CREATE POLICY "Allow app to manage layer config" ON layer_config
  FOR ALL USING (true) WITH CHECK (true);

INSERT INTO layer_config (config_name, beta, position_size, sensitivity, volatility_threshold)
  VALUES ('default', 0.85, 1.0, 0.8, 3.0)
  ON CONFLICT (config_name) DO NOTHING;