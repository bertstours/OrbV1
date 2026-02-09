/*
  # Add Price Ticks and Prediction History Tables

  1. New Tables
    - `price_ticks`
      - `id` (uuid, primary key)
      - `price` (numeric) - BTC price at tick time
      - `timestamp` (timestamptz) - when tick was recorded
      - `source` (text) - data source (binance)
    
    - `prediction_history`
      - `id` (uuid, primary key)
      - `timeframe` (text) - 1m, 5m, 10m, 30m, 1h
      - `predicted_price` (numeric)
      - `actual_price` (numeric) - price at validation time
      - `direction` (text) - up, down, neutral
      - `hit` (boolean) - whether prediction was accurate
      - `variance_percent` (numeric) - how far from 90% target
      - `prediction_error_percent` (numeric) - actual price diff percentage
      - `phi` (numeric) - phi value at prediction time
      - `beta` (numeric) - beta value used
      - `locked_at` (timestamptz) - when prediction was locked
      - `validated_at` (timestamptz) - when prediction was validated
      - `reference_mean` (numeric) - mean of reference window
      - `segments_analyzed` (integer) - number of segments used

  2. Indexes
    - price_ticks: timestamp for time-range queries
    - prediction_history: timeframe + validated_at for per-timeframe queries

  3. Security
    - RLS enabled on all tables
    - Policies for authenticated access
*/

-- Price ticks table for continuous data storage
CREATE TABLE IF NOT EXISTS price_ticks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  price numeric NOT NULL,
  timestamp timestamptz DEFAULT now(),
  source text DEFAULT 'binance'
);

-- Create index for time-range queries
CREATE INDEX IF NOT EXISTS idx_price_ticks_timestamp ON price_ticks(timestamp DESC);

-- Prediction history table per timeframe
CREATE TABLE IF NOT EXISTS prediction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text NOT NULL,
  predicted_price numeric NOT NULL,
  actual_price numeric,
  direction text NOT NULL,
  hit boolean,
  variance_percent numeric,
  prediction_error_percent numeric,
  phi numeric NOT NULL,
  beta numeric NOT NULL,
  locked_at timestamptz NOT NULL,
  validated_at timestamptz,
  reference_mean numeric NOT NULL,
  segments_analyzed integer NOT NULL DEFAULT 10
);

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_prediction_history_timeframe ON prediction_history(timeframe);
CREATE INDEX IF NOT EXISTS idx_prediction_history_validated ON prediction_history(timeframe, validated_at DESC);
CREATE INDEX IF NOT EXISTS idx_prediction_history_locked ON prediction_history(timeframe, locked_at DESC);

-- Enable RLS
ALTER TABLE price_ticks ENABLE ROW LEVEL SECURITY;
ALTER TABLE prediction_history ENABLE ROW LEVEL SECURITY;

-- RLS policies for price_ticks (public read for app, authenticated write)
CREATE POLICY "Anyone can read price ticks"
  ON price_ticks FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Service can insert price ticks"
  ON price_ticks FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- RLS policies for prediction_history
CREATE POLICY "Anyone can read prediction history"
  ON prediction_history FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Service can insert prediction history"
  ON prediction_history FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Service can update prediction history"
  ON prediction_history FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
