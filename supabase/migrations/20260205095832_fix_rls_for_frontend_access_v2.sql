/*
  # Fix RLS Policies for Frontend Access
  
  ## Problem
  The frontend application cannot insert/update rows in certain tables because
  the RLS policies are too restrictive (service_role only).
  
  ## Changes Made
  
  1. **portfolio_state Table**
     - Allow authenticated and anon users to INSERT and UPDATE
     - Keep SELECT open to authenticated and anon users
  
  2. **agent_actions Table**
     - Allow all users to INSERT actions
     - Keep SELECT open to authenticated users
  
  3. **api_keys Table**
     - Add a SELECT policy for authenticated users to read API keys
     - This allows the Gemini service to initialize from the frontend
  
  ## Security Notes
  - These are permissive for demo/development purposes
  - In production, add user_id ownership checks
*/

-- Fix portfolio_state: Allow authenticated and anon users to INSERT and UPDATE
DROP POLICY IF EXISTS "portfolio_state_insert" ON portfolio_state;
DROP POLICY IF EXISTS "portfolio_state_update" ON portfolio_state;

CREATE POLICY "portfolio_state_insert_authenticated"
  ON portfolio_state
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "portfolio_state_update_authenticated"
  ON portfolio_state
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "portfolio_state_insert_anon"
  ON portfolio_state
  FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "portfolio_state_update_anon"
  ON portfolio_state
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

-- Fix api_keys: Allow authenticated users to READ (for Gemini initialization)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'api_keys' AND policyname = 'Authenticated can read API keys'
  ) THEN
    CREATE POLICY "Authenticated can read API keys"
      ON api_keys
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- Ensure agent_actions INSERT works for both authenticated and anon
DROP POLICY IF EXISTS "Service can insert agent_actions" ON agent_actions;

CREATE POLICY "Users can insert agent_actions"
  ON agent_actions
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (true);

-- Create default portfolio state if none exists
INSERT INTO portfolio_state (id, initial_balance, current_balance, total_pnl, pnl_percent, trades_executed, wins, losses, win_rate, last_update, created_at)
SELECT gen_random_uuid(), 100.00, 100.00, 0.00, 0.00, 0, 0, 0, 0.00, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM portfolio_state LIMIT 1);
