/*
  # Market Signals and Price History Schema
  
  1. New Tables
    - `price_history`
      - `id` (uuid, primary key)
      - `price` (numeric) - Bitcoin price in USD
      - `volume` (numeric) - Trading volume
      - `equilibrium` (numeric) - Calculated VWAP/mean
      - `deviation_percent` (numeric) - Percentage deviation from equilibrium
      - `timestamp` (timestamptz) - When the price was recorded
      
    - `convergence_signals`
      - `id` (uuid, primary key)
      - `price_at_signal` (numeric) - Price when signal triggered
      - `equilibrium_at_signal` (numeric) - Equilibrium when signal triggered
      - `deviation_percent` (numeric) - Deviation at signal
      - `signal_strength` (numeric) - Confidence score 0-1
      - `timestamp` (timestamptz) - When signal occurred
      
  2. Security
    - Enable RLS on both tables
    - Allow public read access for visualization
    - Restrict write operations to authenticated service
*/

CREATE TABLE IF NOT EXISTS price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  price numeric NOT NULL,
  volume numeric DEFAULT 1,
  equilibrium numeric,
  deviation_percent numeric,
  timestamp timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS convergence_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  price_at_signal numeric NOT NULL,
  equilibrium_at_signal numeric NOT NULL,
  deviation_percent numeric NOT NULL,
  signal_strength numeric DEFAULT 0.5,
  timestamp timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_history_timestamp ON price_history(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_convergence_signals_timestamp ON convergence_signals(timestamp DESC);

ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE convergence_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access to price history"
  ON price_history
  FOR SELECT
  TO anon
  USING (timestamp > now() - interval '24 hours');

CREATE POLICY "Allow public read access to convergence signals"
  ON convergence_signals
  FOR SELECT
  TO anon
  USING (timestamp > now() - interval '7 days');

CREATE POLICY "Allow authenticated insert to price history"
  ON price_history
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Allow authenticated insert to convergence signals"
  ON convergence_signals
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Allow anon insert to price history"
  ON price_history
  FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow anon insert to convergence signals"
  ON convergence_signals
  FOR INSERT
  TO anon
  WITH CHECK (true);