/*
  # Fix Security and Performance Issues

  1. Foreign Key Indexes
    - Add index on parameter_history.session_id
    - Add index on portfolio_trades.position_id
    - Add index on trade_ledger.prediction_id

  2. RLS Policy Optimization
    - Update policies to use (select auth.jwt()) or (select auth.uid()) pattern
    - This prevents re-evaluation for each row

  3. Function Search Path Security
    - Set immutable search_path for functions

  4. Remove Overly Permissive Anon Policies
*/

-- 1. Add missing foreign key indexes
CREATE INDEX IF NOT EXISTS idx_parameter_history_session_id 
  ON parameter_history(session_id);

CREATE INDEX IF NOT EXISTS idx_portfolio_trades_position_id 
  ON portfolio_trades(position_id);

CREATE INDEX IF NOT EXISTS idx_trade_ledger_prediction_id 
  ON trade_ledger(prediction_id);

-- 2. Fix RLS policies to use (select auth.jwt()) pattern

-- admin_users table
DROP POLICY IF EXISTS "Only admins can view admin_users" ON admin_users;
CREATE POLICY "Only admins can view admin_users" ON admin_users
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

-- admin_credentials table
DROP POLICY IF EXISTS "Only admins can view credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can insert credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can update credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can delete credentials" ON admin_credentials;

CREATE POLICY "Only admins can view credentials" ON admin_credentials
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

CREATE POLICY "Only admins can insert credentials" ON admin_credentials
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

CREATE POLICY "Only admins can update credentials" ON admin_credentials
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

CREATE POLICY "Only admins can delete credentials" ON admin_credentials
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

-- paper_trades table
DROP POLICY IF EXISTS "Users can view own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Users can create own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Users can update own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Admins can view all paper trades" ON paper_trades;

CREATE POLICY "Users can view own paper trades" ON paper_trades
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can create own paper trades" ON paper_trades
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update own paper trades" ON paper_trades
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Admins can view all paper trades" ON paper_trades
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = ((select auth.jwt()) ->> 'email')
    )
  );

-- adjustment_log table
DROP POLICY IF EXISTS "Allow admin to manage adjustments" ON adjustment_log;

CREATE POLICY "Admins can select adjustments" ON adjustment_log
  FOR SELECT TO authenticated
  USING (
    ((select auth.jwt()) ->> 'email') = 'babar.by@gmail.com'
  );

CREATE POLICY "Admins can insert adjustments" ON adjustment_log
  FOR INSERT TO authenticated
  WITH CHECK (
    ((select auth.jwt()) ->> 'email') = 'babar.by@gmail.com'
  );

CREATE POLICY "Admins can update adjustments" ON adjustment_log
  FOR UPDATE TO authenticated
  USING (
    ((select auth.jwt()) ->> 'email') = 'babar.by@gmail.com'
  )
  WITH CHECK (
    ((select auth.jwt()) ->> 'email') = 'babar.by@gmail.com'
  );

CREATE POLICY "Admins can delete adjustments" ON adjustment_log
  FOR DELETE TO authenticated
  USING (
    ((select auth.jwt()) ->> 'email') = 'babar.by@gmail.com'
  );

-- 3. Fix function search paths
DROP FUNCTION IF EXISTS get_portfolio_balance();
CREATE FUNCTION get_portfolio_balance()
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  balance NUMERIC;
BEGIN
  SELECT total_portfolio_usd INTO balance
  FROM agent_config
  WHERE config_key = 'default'
  LIMIT 1;
  
  RETURN COALESCE(balance, 100.00);
END;
$$;

DROP FUNCTION IF EXISTS get_trade_statistics();
CREATE FUNCTION get_trade_statistics()
RETURNS TABLE(
  total_trades BIGINT,
  winning_trades BIGINT,
  losing_trades BIGINT,
  win_rate NUMERIC,
  total_pnl NUMERIC,
  avg_pnl NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::BIGINT as total_trades,
    COUNT(*) FILTER (WHERE pnl_usd > 0)::BIGINT as winning_trades,
    COUNT(*) FILTER (WHERE pnl_usd < 0)::BIGINT as losing_trades,
    CASE 
      WHEN COUNT(*) > 0 THEN 
        ROUND((COUNT(*) FILTER (WHERE pnl_usd > 0)::NUMERIC / COUNT(*)::NUMERIC) * 100, 2)
      ELSE 0
    END as win_rate,
    COALESCE(SUM(pnl_usd), 0) as total_pnl,
    COALESCE(AVG(pnl_usd), 0) as avg_pnl
  FROM trade_ledger
  WHERE status = 'closed';
END;
$$;

DROP FUNCTION IF EXISTS detect_market_regime();
CREATE FUNCTION detect_market_regime()
RETURNS TABLE(
  regime TEXT,
  hurst NUMERIC,
  vol NUMERIC,
  trend NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  h_val NUMERIC;
  vol_val NUMERIC;
  trend_val NUMERIC;
  regime_type TEXT;
BEGIN
  SELECT hurst_exponent INTO h_val FROM agent_config WHERE config_key = 'default';
  
  h_val := COALESCE(h_val, 0.5);
  vol_val := 0.02;
  trend_val := 0;
  
  IF h_val >= 0.45 AND h_val <= 0.55 THEN
    regime_type := 'RANDOM_WALK';
  ELSIF h_val > 0.65 THEN
    regime_type := 'TRENDING';
  ELSIF h_val < 0.45 THEN
    regime_type := 'MEAN_REVERTING';
  ELSE
    regime_type := 'TRANSITIONAL';
  END IF;
  
  RETURN QUERY SELECT regime_type, h_val, vol_val, trend_val;
END;
$$;

-- 4. Remove overly permissive anon policies
DROP POLICY IF EXISTS "Allow anon insert to convergence signals" ON convergence_signals;
DROP POLICY IF EXISTS "Allow anon insert to price history" ON price_history;
