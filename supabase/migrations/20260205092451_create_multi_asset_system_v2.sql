/*
  # Multi-Asset Trading System

  1. New Tables
    - `assets` - Tracks all tradeable assets (BTC, ETH, SOL, etc.)

  2. Modifications to Existing Tables
    - Add `asset_symbol` column to all relevant tables

  3. Security
    - Enable RLS on assets table
    - Admin-only access to asset management
    - Public read access to enabled assets

  4. Notes
    - Initially supports up to 3 assets
    - Each asset has independent algorithm instances
    - All historical data is preserved per asset
*/

-- Create assets table
CREATE TABLE IF NOT EXISTS assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol text NOT NULL UNIQUE,
  name text NOT NULL,
  is_enabled boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  binance_symbol text NOT NULL,
  display_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;

-- Anyone can read enabled assets
CREATE POLICY "Anyone can view enabled assets"
  ON assets
  FOR SELECT
  TO authenticated
  USING (is_enabled = true);

-- Admin can manage assets
CREATE POLICY "Admin can manage assets"
  ON assets
  FOR ALL
  TO authenticated
  USING (auth.jwt()->>'email' = 'babar.by@gmail.com')
  WITH CHECK (auth.jwt()->>'email' = 'babar.by@gmail.com');

-- Insert default BTC asset
INSERT INTO assets (symbol, name, is_enabled, is_featured, binance_symbol, display_order) 
VALUES ('BTC', 'Bitcoin', true, true, 'BTCUSDT', 1)
ON CONFLICT (symbol) DO NOTHING;

-- Add asset_symbol column to price_ticks
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'price_ticks' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE price_ticks ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_price_ticks_asset_symbol ON price_ticks(asset_symbol);
    CREATE INDEX IF NOT EXISTS idx_price_ticks_asset_timestamp ON price_ticks(asset_symbol, timestamp DESC);
  END IF;
END $$;

-- Add asset_symbol to prediction_history
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prediction_history' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE prediction_history ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_prediction_history_asset ON prediction_history(asset_symbol);
    CREATE INDEX IF NOT EXISTS idx_prediction_history_asset_timeframe ON prediction_history(asset_symbol, timeframe);
  END IF;
END $$;

-- Add asset_symbol to trade_ledger
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'trade_ledger' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE trade_ledger ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_trade_ledger_asset ON trade_ledger(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to orbital_trades
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'orbital_trades' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE orbital_trades ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_orbital_trades_asset ON orbital_trades(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to agent_config
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'agent_config' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE agent_config ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    
    -- Drop the old unique constraint on config_key if exists
    ALTER TABLE agent_config DROP CONSTRAINT IF EXISTS agent_config_config_key_key;
    
    -- Create unique index on asset_symbol
    CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_config_asset ON agent_config(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to agent_actions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'agent_actions' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE agent_actions ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_agent_actions_asset ON agent_actions(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to deep_analysis_sessions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'deep_analysis_sessions' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE deep_analysis_sessions ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_deep_analysis_sessions_asset ON deep_analysis_sessions(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to paper_trades
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'paper_trades' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE paper_trades ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_paper_trades_asset ON paper_trades(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to predictions_log
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'predictions_log' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE predictions_log ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_predictions_log_asset ON predictions_log(asset_symbol);
  END IF;
END $$;

-- Add asset_symbol to portfolio_positions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'portfolio_positions' AND column_name = 'asset_symbol'
  ) THEN
    ALTER TABLE portfolio_positions ADD COLUMN asset_symbol text DEFAULT 'BTC' NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_portfolio_positions_asset ON portfolio_positions(asset_symbol);
  END IF;
END $$;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS update_assets_updated_at ON assets;
CREATE TRIGGER update_assets_updated_at
  BEFORE UPDATE ON assets
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function to get featured asset
CREATE OR REPLACE FUNCTION get_featured_asset()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT symbol FROM assets WHERE is_featured = true AND is_enabled = true LIMIT 1;
$$;

-- Function to get all enabled assets
CREATE OR REPLACE FUNCTION get_enabled_assets()
RETURNS TABLE(symbol text, name text, binance_symbol text, display_order integer)
LANGUAGE sql
STABLE
AS $$
  SELECT symbol, name, binance_symbol, display_order 
  FROM assets 
  WHERE is_enabled = true 
  ORDER BY display_order;
$$;
