-- Create gemini_chats table
CREATE TABLE IF NOT EXISTS gemini_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email text NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'model')),
  message text NOT NULL,
  context jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE gemini_chats ENABLE ROW LEVEL SECURITY;

-- Allow users to see their own chats
DROP POLICY IF EXISTS "Users can view their own chats" ON gemini_chats;
CREATE POLICY "Users can view their own chats" 
  ON gemini_chats FOR SELECT 
  USING (auth.jwt()->>'email' = user_email);

-- Allow users to insert their own chats
DROP POLICY IF EXISTS "Users can insert their own chats" ON gemini_chats;
CREATE POLICY "Users can insert their own chats" 
  ON gemini_chats FOR INSERT 
  WITH CHECK (auth.jwt()->>'email' = user_email);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_gemini_chats_user ON gemini_chats(user_email);
CREATE INDEX IF NOT EXISTS idx_gemini_chats_created ON gemini_chats(created_at ASC);

-- Fix admin_credentials if missing (Backup migration)
CREATE TABLE IF NOT EXISTS admin_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name TEXT UNIQUE NOT NULL,
  key_value TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Migrate from api_keys if only api_keys exists
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'api_keys') THEN
    INSERT INTO admin_credentials (key_name, key_value, description)
    SELECT service_name, api_key, 'Migrated' FROM api_keys
    ON CONFLICT (key_name) DO NOTHING;
  END IF;
END $$;
