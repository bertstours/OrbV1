-- LEARNING EVENTS TABLE
-- Tracks real-time adaptation of the system (variance tuning, segment adjustments)

CREATE TABLE IF NOT EXISTS learning_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL, -- 'SEGMENT_ADJUST', 'VARIANCE_DRIFT', 'ACCURACY_UPDATE'
  timeframe TEXT,
  old_value NUMERIC,
  new_value NUMERIC,
  confidence NUMERIC,
  reason TEXT,
  agent_id TEXT, -- 'DEEP', 'GEMINI', 'SYSTEM'
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for real-time dashboard fetching
CREATE INDEX IF NOT EXISTS idx_learning_events_created_at ON learning_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_events_type ON learning_events(event_type);

-- RLS
ALTER TABLE learning_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Universally readable learning events" ON learning_events
  FOR SELECT USING (true);

CREATE POLICY "System insert learning events" ON learning_events
  FOR INSERT WITH CHECK (true);

COMMENT ON TABLE learning_events IS 'Real-time log of self-learning adjustments for visualization';
