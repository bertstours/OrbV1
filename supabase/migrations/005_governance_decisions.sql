-- GOVERNANCE DECISIONS TABLE
-- Stores audit trail of all AI decisions with approval chain
-- Run this in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS governance_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_type TEXT NOT NULL, -- 'TRADE_OPEN', 'TRADE_CLOSE', 'PARAMETER_TUNE', etc.
  proposed_by TEXT NOT NULL,   -- 'NANO', 'DEEP', 'GEMINI', etc.
  decided_by TEXT NOT NULL,    -- Which authority made the final decision
  approved BOOLEAN NOT NULL,
  confidence NUMERIC(5,4),
  reason TEXT,
  context JSONB,               -- Full context of the decision
  vetoes JSONB,                -- Array of authorities that vetoed
  approvals JSONB,             -- Array of authorities that approved
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for efficient querying
CREATE INDEX IF NOT EXISTS idx_governance_decisions_type ON governance_decisions(decision_type);
CREATE INDEX IF NOT EXISTS idx_governance_decisions_decided_by ON governance_decisions(decided_by);
CREATE INDEX IF NOT EXISTS idx_governance_decisions_created_at ON governance_decisions(created_at DESC);

-- Enable RLS
ALTER TABLE governance_decisions ENABLE ROW LEVEL SECURITY;

-- Policy for authenticated users to read all decisions
CREATE POLICY "Users can read governance decisions" ON governance_decisions
  FOR SELECT USING (true);

-- Policy for system to insert decisions
CREATE POLICY "System can insert governance decisions" ON governance_decisions
  FOR INSERT WITH CHECK (true);

-- Add missing columns to agent_config if they don't exist
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'agent_config' AND column_name = 'segment_weight') THEN
    ALTER TABLE agent_config ADD COLUMN segment_weight NUMERIC(5,4) DEFAULT 0.7;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'agent_config' AND column_name = 'mean_influence') THEN
    ALTER TABLE agent_config ADD COLUMN mean_influence NUMERIC(5,4) DEFAULT 0.3;
  END IF;
END $$;

COMMENT ON TABLE governance_decisions IS 'Audit trail of all AI decisions with full approval chain';
