/*
  # Add Admin Settings Table

  1. New Tables
    - `admin_settings`
      - `id` (uuid, primary key)
      - `timeframe` (text) - '1m', '5m', '10m', '30m', '1h'
      - `beta` (numeric) - KWW algorithm sensitivity parameter (default 0.85)
      - `tau` (numeric) - KWW time constant parameter
      - `lookback_minutes` (integer) - How many minutes of history to analyze
      - `min_ticks` (integer) - Minimum ticks needed before prediction (default 10)
      - `updated_at` (timestamptz) - When settings were last modified
      - `updated_by` (uuid) - Which admin user modified settings

  2. Security
    - Enable RLS on `admin_settings` table
    - Add policy for admin users to read settings
    - Add policy for admin users to update settings (only babar.by@gmail.com)

  3. Important Notes
    - Settings are read by the prediction engine to adjust algorithm behavior
    - Only the specific admin email can modify these settings
    - All users can read settings (for transparency)
*/

-- Create admin_settings table
CREATE TABLE IF NOT EXISTS admin_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timeframe text NOT NULL UNIQUE CHECK (timeframe IN ('1m', '5m', '10m', '30m', '1h')),
  beta numeric NOT NULL DEFAULT 0.85 CHECK (beta >= 0.5 AND beta <= 0.99),
  tau numeric NOT NULL DEFAULT 60,
  lookback_minutes integer NOT NULL DEFAULT 10 CHECK (lookback_minutes > 0),
  min_ticks integer NOT NULL DEFAULT 10 CHECK (min_ticks > 0),
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

-- Insert default settings for each timeframe
INSERT INTO admin_settings (timeframe, beta, tau, lookback_minutes, min_ticks)
VALUES
  ('1m', 0.85, 60, 10, 10),
  ('5m', 0.85, 300, 20, 10),
  ('10m', 0.85, 600, 40, 10),
  ('30m', 0.85, 1800, 120, 10),
  ('1h', 0.85, 3600, 240, 10)
ON CONFLICT (timeframe) DO NOTHING;

-- Enable RLS
ALTER TABLE admin_settings ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can read settings (transparency)
CREATE POLICY "Anyone can read admin settings"
  ON admin_settings
  FOR SELECT
  USING (true);

-- Policy: Only specific admin can update settings
CREATE POLICY "Admin can update settings"
  ON admin_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.email = 'babar.by@gmail.com'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.email = 'babar.by@gmail.com'
    )
  );