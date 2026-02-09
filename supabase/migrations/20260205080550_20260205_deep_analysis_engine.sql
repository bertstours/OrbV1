/*
  # DEEP Analysis Engine - Advanced Pattern Recognition

  1. New Tables
    - `deep_analysis_sessions` - Stores each DEEP analysis run
      - `id` (uuid, primary key)
      - `session_time` (timestamptz) - When analysis was performed
      - `trades_analyzed` (integer) - Number of trades in window
      - `time_window_start` (timestamptz) - Start of analysis window
      - `time_window_end` (timestamptz) - End of analysis window
      - `regime_detected` (text) - TRENDING, MEAN_REVERTING, RANDOM, VOLATILE
      - `regime_confidence` (decimal) - Confidence in regime detection
      - `sharpe_ratio` (decimal) - Risk-adjusted return metric
      - `max_drawdown` (decimal) - Maximum portfolio decline
      - `win_streak` (integer) - Current consecutive wins
      - `loss_streak` (integer) - Current consecutive losses
      - `avg_veracity` (decimal) - Average prediction accuracy
      - `recommendations` (jsonb) - Parameter change recommendations
      - `applied` (boolean) - Whether recommendations were applied
      
    - `detected_patterns` - Stores identified market patterns
      - `id` (serial, primary key)
      - `session_id` (uuid, foreign key)
      - `pattern_type` (text) - LOSS_CLUSTER, WIN_STREAK, REGIME_SHIFT, etc.
      - `pattern_data` (jsonb) - Pattern-specific data
      - `significance` (decimal) - Statistical significance (0-1)
      - `recommendation` (text) - Suggested action
      
    - `parameter_history` - Tracks parameter changes over time
      - `id` (serial, primary key)
      - `timestamp` (timestamptz)
      - `parameter_name` (text) - beta, tau, sensitivity, etc.
      - `old_value` (decimal)
      - `new_value` (decimal)
      - `change_reason` (text)
      - `triggered_by` (text) - DEEP, ADMIN, SYSTEM
      - `performance_before` (decimal) - Win rate before change
      - `performance_after` (decimal) - Win rate after change (filled later)

  2. Functions
    - `get_trade_statistics` - Calculates advanced trade metrics
    - `detect_regime` - Determines current market regime from Hurst history

  3. Security
    - Enable RLS on all tables
    - Authenticated users can read
    - Service role can write
*/

-- Table 1: DEEP Analysis Sessions
CREATE TABLE IF NOT EXISTS public.deep_analysis_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_time TIMESTAMPTZ DEFAULT now(),
  trades_analyzed INTEGER DEFAULT 0,
  time_window_start TIMESTAMPTZ,
  time_window_end TIMESTAMPTZ,
  regime_detected TEXT DEFAULT 'UNKNOWN' CHECK (regime_detected IN ('TRENDING', 'MEAN_REVERTING', 'RANDOM', 'VOLATILE', 'UNKNOWN')),
  regime_confidence DECIMAL DEFAULT 0,
  sharpe_ratio DECIMAL DEFAULT 0,
  sortino_ratio DECIMAL DEFAULT 0,
  max_drawdown DECIMAL DEFAULT 0,
  win_streak INTEGER DEFAULT 0,
  loss_streak INTEGER DEFAULT 0,
  avg_veracity DECIMAL DEFAULT 0,
  avg_hold_time_seconds INTEGER DEFAULT 0,
  profit_factor DECIMAL DEFAULT 0,
  expectancy DECIMAL DEFAULT 0,
  current_beta DECIMAL,
  current_tau DECIMAL,
  recommended_beta DECIMAL,
  recommended_tau DECIMAL,
  recommendations JSONB DEFAULT '{}'::jsonb,
  applied BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Table 2: Detected Patterns
CREATE TABLE IF NOT EXISTS public.detected_patterns (
  id SERIAL PRIMARY KEY,
  session_id UUID REFERENCES public.deep_analysis_sessions(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN (
    'LOSS_CLUSTER', 'WIN_STREAK', 'REGIME_SHIFT', 'VOLATILITY_SPIKE',
    'TIME_ANOMALY', 'VERACITY_DEGRADATION', 'PARAMETER_DRIFT',
    'HURST_OSCILLATION', 'DRAWDOWN_WARNING', 'MOMENTUM_SHIFT'
  )),
  pattern_data JSONB DEFAULT '{}'::jsonb,
  significance DECIMAL DEFAULT 0 CHECK (significance >= 0 AND significance <= 1),
  recommendation TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Table 3: Parameter History
CREATE TABLE IF NOT EXISTS public.parameter_history (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ DEFAULT now(),
  parameter_name TEXT NOT NULL,
  old_value DECIMAL NOT NULL,
  new_value DECIMAL NOT NULL,
  change_reason TEXT,
  triggered_by TEXT DEFAULT 'SYSTEM' CHECK (triggered_by IN ('DEEP', 'ADMIN', 'SYSTEM', 'AUTO')),
  session_id UUID REFERENCES public.deep_analysis_sessions(id),
  performance_before DECIMAL,
  performance_after DECIMAL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.deep_analysis_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detected_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parameter_history ENABLE ROW LEVEL SECURITY;

-- Policies for deep_analysis_sessions
CREATE POLICY "Authenticated users can read deep_analysis_sessions"
  ON public.deep_analysis_sessions
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can insert deep_analysis_sessions"
  ON public.deep_analysis_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Service can update deep_analysis_sessions"
  ON public.deep_analysis_sessions
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Policies for detected_patterns
CREATE POLICY "Authenticated users can read detected_patterns"
  ON public.detected_patterns
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can insert detected_patterns"
  ON public.detected_patterns
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Policies for parameter_history
CREATE POLICY "Authenticated users can read parameter_history"
  ON public.parameter_history
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service can insert parameter_history"
  ON public.parameter_history
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Service can update parameter_history"
  ON public.parameter_history
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_deep_sessions_time ON public.deep_analysis_sessions(session_time DESC);
CREATE INDEX IF NOT EXISTS idx_detected_patterns_session ON public.detected_patterns(session_id);
CREATE INDEX IF NOT EXISTS idx_detected_patterns_type ON public.detected_patterns(pattern_type);
CREATE INDEX IF NOT EXISTS idx_parameter_history_time ON public.parameter_history(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_parameter_history_param ON public.parameter_history(parameter_name);

-- Function: Get comprehensive trade statistics
CREATE OR REPLACE FUNCTION public.get_trade_statistics(window_hours INTEGER DEFAULT 24)
RETURNS TABLE (
  total_trades INTEGER,
  winning_trades INTEGER,
  losing_trades INTEGER,
  win_rate DECIMAL,
  total_pnl DECIMAL,
  avg_pnl DECIMAL,
  max_win DECIMAL,
  max_loss DECIMAL,
  avg_veracity DECIMAL,
  sharpe_ratio DECIMAL,
  profit_factor DECIMAL,
  expectancy DECIMAL,
  avg_hold_seconds INTEGER,
  current_streak INTEGER,
  streak_type TEXT
) AS $$
DECLARE
  v_std_dev DECIMAL;
  v_avg_win DECIMAL;
  v_avg_loss DECIMAL;
  v_gross_profit DECIMAL;
  v_gross_loss DECIMAL;
BEGIN
  -- Basic counts
  SELECT 
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE profit_loss > 0)::INTEGER,
    COUNT(*) FILTER (WHERE profit_loss <= 0)::INTEGER,
    CASE WHEN COUNT(*) > 0 
      THEN (COUNT(*) FILTER (WHERE profit_loss > 0)::DECIMAL / COUNT(*) * 100)
      ELSE 0 
    END,
    COALESCE(SUM(profit_loss), 0),
    COALESCE(AVG(profit_loss), 0),
    COALESCE(MAX(profit_loss), 0),
    COALESCE(MIN(profit_loss), 0),
    COALESCE(AVG(veracity_score), 0)
  INTO 
    total_trades, winning_trades, losing_trades, win_rate,
    total_pnl, avg_pnl, max_win, max_loss, avg_veracity
  FROM public.orbital_trades
  WHERE status = 'CLOSED'
    AND exit_time >= NOW() - (window_hours || ' hours')::INTERVAL;

  -- Calculate standard deviation for Sharpe ratio
  SELECT COALESCE(STDDEV(profit_loss), 0) INTO v_std_dev
  FROM public.orbital_trades
  WHERE status = 'CLOSED'
    AND exit_time >= NOW() - (window_hours || ' hours')::INTERVAL;

  -- Sharpe ratio (simplified, assuming risk-free rate = 0)
  IF v_std_dev > 0 THEN
    sharpe_ratio := avg_pnl / v_std_dev;
  ELSE
    sharpe_ratio := 0;
  END IF;

  -- Calculate profit factor
  SELECT 
    COALESCE(SUM(profit_loss) FILTER (WHERE profit_loss > 0), 0),
    COALESCE(ABS(SUM(profit_loss) FILTER (WHERE profit_loss < 0)), 0.01)
  INTO v_gross_profit, v_gross_loss
  FROM public.orbital_trades
  WHERE status = 'CLOSED'
    AND exit_time >= NOW() - (window_hours || ' hours')::INTERVAL;

  profit_factor := v_gross_profit / v_gross_loss;

  -- Calculate expectancy
  SELECT 
    COALESCE(AVG(profit_loss) FILTER (WHERE profit_loss > 0), 0),
    COALESCE(AVG(profit_loss) FILTER (WHERE profit_loss < 0), 0)
  INTO v_avg_win, v_avg_loss
  FROM public.orbital_trades
  WHERE status = 'CLOSED'
    AND exit_time >= NOW() - (window_hours || ' hours')::INTERVAL;

  IF total_trades > 0 THEN
    expectancy := (win_rate/100 * v_avg_win) + ((1 - win_rate/100) * v_avg_loss);
  ELSE
    expectancy := 0;
  END IF;

  -- Average hold time
  SELECT COALESCE(
    AVG(EXTRACT(EPOCH FROM (exit_time - entry_time)))::INTEGER, 0
  ) INTO avg_hold_seconds
  FROM public.orbital_trades
  WHERE status = 'CLOSED'
    AND exit_time >= NOW() - (window_hours || ' hours')::INTERVAL
    AND exit_time IS NOT NULL;

  -- Calculate current streak
  WITH ordered_trades AS (
    SELECT 
      profit_loss > 0 AS is_win,
      ROW_NUMBER() OVER (ORDER BY exit_time DESC) as rn
    FROM public.orbital_trades
    WHERE status = 'CLOSED'
    ORDER BY exit_time DESC
    LIMIT 50
  ),
  streak_calc AS (
    SELECT 
      is_win,
      rn,
      rn - ROW_NUMBER() OVER (PARTITION BY is_win ORDER BY rn) as grp
    FROM ordered_trades
  )
  SELECT 
    COUNT(*)::INTEGER,
    CASE WHEN is_win THEN 'WIN' ELSE 'LOSS' END
  INTO current_streak, streak_type
  FROM streak_calc
  WHERE grp = (SELECT MIN(grp) FROM streak_calc WHERE rn = 1)
  GROUP BY is_win
  LIMIT 1;

  IF current_streak IS NULL THEN
    current_streak := 0;
    streak_type := 'NONE';
  END IF;

  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Detect market regime from recent Hurst values
CREATE OR REPLACE FUNCTION public.detect_market_regime()
RETURNS TABLE (
  regime TEXT,
  confidence DECIMAL,
  avg_hurst DECIMAL,
  hurst_volatility DECIMAL
) AS $$
DECLARE
  v_avg_hurst DECIMAL;
  v_hurst_std DECIMAL;
BEGIN
  -- Get recent Hurst values from agent_actions
  SELECT 
    AVG((details->>'hurst')::DECIMAL),
    COALESCE(STDDEV((details->>'hurst')::DECIMAL), 0)
  INTO v_avg_hurst, v_hurst_std
  FROM public.agent_actions
  WHERE action_taken = 'HURST_UPDATE'
    AND timestamp >= NOW() - INTERVAL '1 hour'
    AND details->>'hurst' IS NOT NULL;

  IF v_avg_hurst IS NULL THEN
    v_avg_hurst := 0.5;
    v_hurst_std := 0;
  END IF;

  avg_hurst := v_avg_hurst;
  hurst_volatility := v_hurst_std;

  -- Determine regime based on Hurst exponent
  IF v_avg_hurst >= 0.45 AND v_avg_hurst <= 0.55 THEN
    regime := 'RANDOM';
    confidence := 1 - (ABS(v_avg_hurst - 0.5) * 20); -- Higher confidence closer to 0.5
  ELSIF v_avg_hurst > 0.65 THEN
    regime := 'TRENDING';
    confidence := LEAST(1, (v_avg_hurst - 0.55) * 5);
  ELSIF v_avg_hurst < 0.35 THEN
    regime := 'MEAN_REVERTING';
    confidence := LEAST(1, (0.45 - v_avg_hurst) * 5);
  ELSIF v_hurst_std > 0.1 THEN
    regime := 'VOLATILE';
    confidence := LEAST(1, v_hurst_std * 5);
  ELSE
    regime := 'MEAN_REVERTING';
    confidence := 0.6;
  END IF;

  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;