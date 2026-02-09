/*
  # Fix Missing Tables for SelfTrainEngine

  1. New Tables
    - `prediction_history` - Stores prediction outcomes for each timeframe
    - `price_ticks` - Stores raw price ticks for analysis

  2. Security
    - Enable RLS on both tables
    - Allow app to insert and read

  3. Purpose
    - Required by SelfTrainEngine to create and validate predictions
    - Stores raw tick data for lookback calculations
*/

CREATE TABLE IF NOT EXISTS prediction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text NOT NULL CHECK (timeframe IN ('1m', '5m', '10m', '30m', '1h')),
  predicted_price numeric NOT NULL,
  predicted_direction text NOT NULL CHECK (predicted_direction IN ('up', 'down', 'neutral')),
  confidence numeric NOT NULL DEFAULT 0.5,
  lock_price numeric NOT NULL,
  target_time timestamptz NOT NULL,
  actual_price numeric,
  result text CHECK (result IN ('pending', 'validating', 'hit', 'miss', 'void')),
  error_amount numeric,
  error_percent numeric,
  beta_at_lock numeric,
  tension_at_lock numeric,
  phi_at_lock numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_prediction_history_timeframe ON prediction_history(timeframe, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prediction_history_result ON prediction_history(result, timeframe);

CREATE TABLE IF NOT EXISTS price_ticks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  price numeric NOT NULL,
  timestamp timestamptz NOT NULL DEFAULT now(),
  source text DEFAULT 'binance'
);

CREATE INDEX IF NOT EXISTS idx_price_ticks_timestamp ON price_ticks(timestamp DESC);

ALTER TABLE prediction_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_ticks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow app to insert prediction_history" ON prediction_history
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow app to update prediction_history" ON prediction_history
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated to view prediction_history" ON prediction_history
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow anon to view prediction_history" ON prediction_history
  FOR SELECT TO anon USING (true);

CREATE POLICY "Allow app to insert price_ticks" ON price_ticks
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow authenticated to view price_ticks" ON price_ticks
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow anon to view price_ticks" ON price_ticks
  FOR SELECT TO anon USING (true);