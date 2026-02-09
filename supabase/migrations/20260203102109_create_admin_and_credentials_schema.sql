/*
  # Admin Credentials and Paper Trading Schema

  1. New Tables
    - `admin_credentials`
      - `id` (uuid, primary key)
      - `key_name` (text) - Name of the credential (e.g., "coingecko_api_key")
      - `key_value` (text) - Encrypted/stored value
      - `description` (text) - Optional description
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `paper_trades`
      - `id` (uuid, primary key)
      - `user_id` (uuid) - Reference to auth.users
      - `trade_type` (text) - 'buy' or 'sell'
      - `entry_price` (numeric) - Price at entry
      - `exit_price` (numeric) - Price at exit (null if open)
      - `quantity` (numeric) - Amount in BTC
      - `status` (text) - 'open', 'closed', 'cancelled'
      - `signal_strength` (numeric) - Signal strength at entry
      - `pnl` (numeric) - Profit/loss (calculated on close)
      - `created_at` (timestamptz)
      - `closed_at` (timestamptz)

    - `admin_users`
      - `id` (uuid, primary key)
      - `email` (text, unique) - Admin email
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on all tables
    - Only admin users can access credentials
    - Users can only see their own paper trades
*/

CREATE TABLE IF NOT EXISTS admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name text UNIQUE NOT NULL,
  key_value text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS paper_trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_type text NOT NULL CHECK (trade_type IN ('buy', 'sell')),
  entry_price numeric NOT NULL,
  exit_price numeric,
  quantity numeric NOT NULL DEFAULT 0.001,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'cancelled')),
  signal_strength numeric,
  pnl numeric,
  created_at timestamptz DEFAULT now(),
  closed_at timestamptz
);

INSERT INTO admin_users (email) VALUES ('babar.by@gmail.com')
ON CONFLICT (email) DO NOTHING;

INSERT INTO admin_credentials (key_name, key_value, description)
VALUES ('coingecko_api_key', 'CG-uuRNhDocT69DCPhHpVhnL4fM', 'CoinGecko Pro API Key')
ON CONFLICT (key_name) DO UPDATE SET key_value = EXCLUDED.key_value, updated_at = now();

CREATE INDEX IF NOT EXISTS idx_paper_trades_user ON paper_trades(user_id);
CREATE INDEX IF NOT EXISTS idx_paper_trades_status ON paper_trades(status);
CREATE INDEX IF NOT EXISTS idx_admin_credentials_name ON admin_credentials(key_name);

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_trades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Only admins can view admin_users"
  ON admin_users
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );

CREATE POLICY "Only admins can view credentials"
  ON admin_credentials
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );

CREATE POLICY "Only admins can insert credentials"
  ON admin_credentials
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );

CREATE POLICY "Only admins can update credentials"
  ON admin_credentials
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );

CREATE POLICY "Only admins can delete credentials"
  ON admin_credentials
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );

CREATE POLICY "Users can view own paper trades"
  ON paper_trades
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own paper trades"
  ON paper_trades
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own paper trades"
  ON paper_trades
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all paper trades"
  ON paper_trades
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users au
      WHERE au.email = auth.jwt()->>'email'
    )
  );