/*
  # Fix RLS Policy Performance and Cleanup Unused Indexes

  ## Overview
  This migration addresses security warnings and performance issues:
  
  ## Changes Made

  1. **RLS Performance Fixes**
    - Wrapped all `auth.uid()` and `auth.jwt()` calls in `(select ...)` to prevent
      per-row re-evaluation and improve query performance at scale
    - Affected tables: admin_users, admin_credentials, paper_trades

  2. **Unused Index Cleanup**
    - Dropped unused indexes to reduce storage overhead and write latency:
      - idx_price_history_timestamp
      - idx_convergence_signals_timestamp
      - idx_paper_trades_user
      - idx_paper_trades_status
      - idx_admin_credentials_name
      - idx_price_ticks_timestamp
      - idx_prediction_history_timeframe
      - idx_prediction_history_validated
      - idx_prediction_history_locked
      - idx_predictions_prediction_type
      - idx_predictions_accuracy_kww
      - idx_predictions_validated_at

  3. **Duplicate Policy Fix**
    - Removed duplicate SELECT policy on paper_trades for admins (consolidated with user policy)

  ## Security Notes
  - All policies maintain same access control logic
  - Performance optimizations only, no permission changes
*/

-- Drop existing policies that need performance fixes
DROP POLICY IF EXISTS "Only admins can view admin_users" ON admin_users;
DROP POLICY IF EXISTS "Only admins can view credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can insert credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can update credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Only admins can delete credentials" ON admin_credentials;
DROP POLICY IF EXISTS "Users can view own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Users can create own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Users can update own paper trades" ON paper_trades;
DROP POLICY IF EXISTS "Admins can view all paper trades" ON paper_trades;

-- Recreate admin_users policy with optimized auth function call
CREATE POLICY "Only admins can view admin_users"
  ON admin_users
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

-- Recreate admin_credentials policies with optimized auth function calls
CREATE POLICY "Only admins can view credentials"
  ON admin_credentials
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

CREATE POLICY "Only admins can insert credentials"
  ON admin_credentials
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

CREATE POLICY "Only admins can update credentials"
  ON admin_credentials
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

CREATE POLICY "Only admins can delete credentials"
  ON admin_credentials
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

-- Recreate paper_trades policies with optimized auth function calls
-- Combined user + admin access in single policy for SELECT
CREATE POLICY "Users can view own paper trades or admins can view all"
  ON paper_trades
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = (select auth.jwt()->>'email')
    )
  );

CREATE POLICY "Users can create own paper trades"
  ON paper_trades
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update own paper trades"
  ON paper_trades
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- Drop unused indexes
DROP INDEX IF EXISTS idx_price_history_timestamp;
DROP INDEX IF EXISTS idx_convergence_signals_timestamp;
DROP INDEX IF EXISTS idx_paper_trades_user;
DROP INDEX IF EXISTS idx_paper_trades_status;
DROP INDEX IF EXISTS idx_admin_credentials_name;
DROP INDEX IF EXISTS idx_price_ticks_timestamp;
DROP INDEX IF EXISTS idx_prediction_history_timeframe;
DROP INDEX IF EXISTS idx_prediction_history_validated;
DROP INDEX IF EXISTS idx_prediction_history_locked;
DROP INDEX IF EXISTS idx_predictions_prediction_type;
DROP INDEX IF EXISTS idx_predictions_accuracy_kww;
DROP INDEX IF EXISTS idx_predictions_validated_at;
