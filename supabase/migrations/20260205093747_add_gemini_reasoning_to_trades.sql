/*
  # Add Gemini AI Reasoning to Trades

  1. Modifications
    - Add `reasoning_path` to orbital_trades - Stores DEEP agent's thought process
    - Add `veracity_confidence_score` to orbital_trades - AI confidence level
    - Add `gemini_model` to orbital_trades - Which Gemini model was used
    - Add `reasoning_timestamp` to orbital_trades - When reasoning was generated

  2. New Tables
    - `gemini_thought_log` - Complete log of all AI reasoning for analysis
      - Stores every thought stream from Gemini
      - Allows replay and analysis of AI decision-making
    
  3. Notes
    - Reasoning paths are JSON objects with full thought chain
    - Veracity scores are 0-1 confidence levels
    - Thought log enables debugging and improvement
*/

-- Add reasoning columns to orbital_trades
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orbital_trades' AND column_name = 'reasoning_path'
  ) THEN
    ALTER TABLE orbital_trades ADD COLUMN reasoning_path jsonb DEFAULT '{}'::jsonb;
    ALTER TABLE orbital_trades ADD COLUMN veracity_confidence_score numeric DEFAULT 0;
    ALTER TABLE orbital_trades ADD COLUMN gemini_model text DEFAULT 'gemini-3-pro-preview';
    ALTER TABLE orbital_trades ADD COLUMN reasoning_timestamp timestamptz;
    
    CREATE INDEX IF NOT EXISTS idx_orbital_trades_reasoning ON orbital_trades(reasoning_timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_orbital_trades_veracity ON orbital_trades(veracity_confidence_score DESC);
  END IF;
END $$;

-- Create gemini_thought_log table
CREATE TABLE IF NOT EXISTS gemini_thought_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_id uuid REFERENCES orbital_trades(id),
  agent_type text NOT NULL CHECK (agent_type IN ('DEEP', 'NANO')),
  model_name text NOT NULL,
  reasoning_path jsonb NOT NULL DEFAULT '{}'::jsonb,
  veracity_confidence_score numeric DEFAULT 0 CHECK (veracity_confidence_score >= 0 AND veracity_confidence_score <= 1),
  function_calls jsonb DEFAULT '[]'::jsonb,
  auto_tuning_triggered boolean DEFAULT false,
  parameters_adjusted jsonb DEFAULT '{}'::jsonb,
  asset_symbol text DEFAULT 'BTC' NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE gemini_thought_log ENABLE ROW LEVEL SECURITY;

-- Admin can read all thoughts
CREATE POLICY "Admin can view all thought logs"
  ON gemini_thought_log
  FOR SELECT
  TO authenticated
  USING (auth.jwt()->>'email' = 'babar.by@gmail.com');

-- System can insert thoughts
CREATE POLICY "System can insert thought logs"
  ON gemini_thought_log
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_gemini_thought_log_asset ON gemini_thought_log(asset_symbol);
CREATE INDEX IF NOT EXISTS idx_gemini_thought_log_agent ON gemini_thought_log(agent_type);
CREATE INDEX IF NOT EXISTS idx_gemini_thought_log_created ON gemini_thought_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gemini_thought_log_trade ON gemini_thought_log(trade_id);

-- Function to get recent AI thoughts
CREATE OR REPLACE FUNCTION get_recent_ai_thoughts(
  p_asset_symbol text DEFAULT 'BTC',
  p_limit integer DEFAULT 50
)
RETURNS TABLE(
  id uuid,
  agent_type text,
  reasoning_path jsonb,
  veracity_confidence_score numeric,
  auto_tuning_triggered boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
AS $$
  SELECT 
    id,
    agent_type,
    reasoning_path,
    veracity_confidence_score,
    auto_tuning_triggered,
    created_at
  FROM gemini_thought_log
  WHERE asset_symbol = p_asset_symbol
  ORDER BY created_at DESC
  LIMIT p_limit;
$$;
