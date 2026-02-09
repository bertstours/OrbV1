/*
  # Fix prediction_history table columns

  1. Changes
    - Drop and recreate prediction_history with correct columns
    - Add missing columns: direction, phi, beta, locked_at, reference_mean, segments_analyzed
    - Add columns for validation: actual_price, hit, variance_percent, prediction_error_percent, validated_at

  2. Purpose
    - Match the SelfTrainEngine expected schema
*/

DROP TABLE IF EXISTS prediction_history CASCADE;

CREATE TABLE prediction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text NOT NULL CHECK (timeframe IN ('1m', '5m', '10m', '30m', '1h')),
  predicted_price numeric NOT NULL,
  direction text NOT NULL CHECK (direction IN ('up', 'down', 'neutral')),
  phi numeric NOT NULL DEFAULT 0.5,
  beta numeric NOT NULL DEFAULT 0.85,
  locked_at timestamptz NOT NULL DEFAULT now(),
  reference_mean numeric,
  segments_analyzed integer DEFAULT 0,
  actual_price numeric,
  hit boolean,
  variance_percent numeric,
  prediction_error_percent numeric,
  validated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_prediction_history_timeframe ON prediction_history(timeframe, created_at DESC);
CREATE INDEX idx_prediction_history_hit ON prediction_history(hit, timeframe);

ALTER TABLE prediction_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow app to insert prediction_history" ON prediction_history
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow app to update prediction_history" ON prediction_history
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated to view prediction_history" ON prediction_history
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow anon to view prediction_history" ON prediction_history
  FOR SELECT TO anon USING (true);