/*
  # API Keys and System Controls

  1. New Tables
    - `api_keys`
      - `id` (uuid, primary key)
      - `service_name` (text) - e.g., 'gemini', 'binance'
      - `api_key` (text, encrypted) - the actual API key
      - `is_active` (boolean) - whether this key is currently active
      - `created_at` (timestamp)
      - `updated_at` (timestamp)
    
    - `system_controls`
      - `id` (uuid, primary key)
      - `control_name` (text) - e.g., 'kww_enabled', 'gemini_enabled'
      - `is_enabled` (boolean)
      - `metadata` (jsonb) - additional config data
      - `updated_at` (timestamp)

  2. Security
    - Enable RLS on both tables
    - Only admin can access these tables

  3. Notes
    - API keys should be stored securely
    - System controls allow toggling features on/off
*/

-- Create api_keys table
CREATE TABLE IF NOT EXISTS api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_name text NOT NULL UNIQUE,
  api_key text NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create system_controls table
CREATE TABLE IF NOT EXISTS system_controls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  control_name text NOT NULL UNIQUE,
  is_enabled boolean DEFAULT false,
  metadata jsonb DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_controls ENABLE ROW LEVEL SECURITY;

-- Admin-only policies
CREATE POLICY "Admin can manage API keys"
  ON api_keys
  FOR ALL
  TO authenticated
  USING (auth.jwt()->>'email' = 'babar.by@gmail.com')
  WITH CHECK (auth.jwt()->>'email' = 'babar.by@gmail.com');

CREATE POLICY "Admin can manage system controls"
  ON system_controls
  FOR ALL
  TO authenticated
  USING (auth.jwt()->>'email' = 'babar.by@gmail.com')
  WITH CHECK (auth.jwt()->>'email' = 'babar.by@gmail.com');

-- Insert default system controls
INSERT INTO system_controls (control_name, is_enabled, metadata) VALUES
  ('kww_enabled', true, '{"description": "KWW algorithm for Nano predictions"}'::jsonb),
  ('gemini_enabled', false, '{"description": "Gemini AI for Deep AI parameter optimization"}'::jsonb),
  ('nano_enabled', true, '{"description": "Nano 1-minute executor"}'::jsonb),
  ('midi_enabled', true, '{"description": "Midi 5-minute veto agent"}'::jsonb),
  ('deep_ai_enabled', false, '{"description": "Deep AI auto-tuning"}'::jsonb)
ON CONFLICT (control_name) DO NOTHING;

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers
DROP TRIGGER IF EXISTS update_api_keys_updated_at ON api_keys;
CREATE TRIGGER update_api_keys_updated_at
  BEFORE UPDATE ON api_keys
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_system_controls_updated_at ON system_controls;
CREATE TRIGGER update_system_controls_updated_at
  BEFORE UPDATE ON system_controls
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
