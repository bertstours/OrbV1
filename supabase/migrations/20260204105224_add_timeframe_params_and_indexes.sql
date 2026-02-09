/*
  # Add Timeframe Parameters Table and Indexes for Prediction System

  ## Overview
  This migration adds a table to store per-timeframe learning parameters (beta, tau)
  that will be used by the self-learning prediction engine.

  ## New Tables
    - `timeframe_params`
      - `id` (uuid, primary key)
      - `timeframe` (text, unique) - The timeframe key (1m, 5m, 10m, 30m, 1h)
      - `beta` (numeric) - KWW stretch exponent, adjusted based on accuracy
      - `tau` (numeric) - Time constant for decay
      - `total_predictions` (integer) - Count of all predictions made
      - `successful_predictions` (integer) - Count of hits
      - `current_accuracy` (numeric) - Running accuracy percentage
      - `updated_at` (timestamptz) - Last update time

  ## Indexes
    - Index on historical_ledger(timeframe) for per-timeframe queries
    - Index on predictions(timeframe, validated) for pending prediction lookups

  ## Security
    - Enable RLS on timeframe_params
    - Allow public read/write for the prediction system
*/

CREATE TABLE IF NOT EXISTS timeframe_params (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text UNIQUE NOT NULL,
  beta numeric NOT NULL DEFAULT 0.85,
  tau numeric NOT NULL DEFAULT 100,
  total_predictions integer NOT NULL DEFAULT 0,
  successful_predictions integer NOT NULL DEFAULT 0,
  current_accuracy numeric NOT NULL DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);

INSERT INTO timeframe_params (timeframe, beta, tau) VALUES
  ('1m', 0.85, 100),
  ('5m', 0.85, 100),
  ('10m', 0.85, 100),
  ('30m', 0.85, 100),
  ('1h', 0.85, 100)
ON CONFLICT (timeframe) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_historical_ledger_timeframe ON historical_ledger(timeframe);
CREATE INDEX IF NOT EXISTS idx_predictions_timeframe_validated ON predictions(timeframe, validated);
CREATE INDEX IF NOT EXISTS idx_predictions_validated_at ON predictions(validated_at DESC);

ALTER TABLE timeframe_params ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access to timeframe params"
  ON timeframe_params
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public update to timeframe params"
  ON timeframe_params
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow authenticated read to timeframe params"
  ON timeframe_params
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow authenticated update to timeframe params"
  ON timeframe_params
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'target_validation_time'
  ) THEN
    ALTER TABLE predictions ADD COLUMN target_validation_time timestamptz;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'direction'
  ) THEN
    ALTER TABLE predictions ADD COLUMN direction text DEFAULT 'neutral';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'phi'
  ) THEN
    ALTER TABLE predictions ADD COLUMN phi numeric DEFAULT 0;
  END IF;
END $$;