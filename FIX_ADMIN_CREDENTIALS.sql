-- Create admin_credentials table to match the application code
CREATE TABLE IF NOT EXISTS admin_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_name TEXT UNIQUE NOT NULL,
  key_value TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE admin_credentials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow All" ON admin_credentials;
CREATE POLICY "Allow All" ON admin_credentials FOR ALL USING (true) WITH CHECK (true);

-- Migrate data from api_keys if it exists
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'api_keys') THEN
    INSERT INTO admin_credentials (key_name, key_value, description)
    SELECT service_name, api_key, 'Migrated from api_keys'
    FROM api_keys
    ON CONFLICT (key_name) DO NOTHING;
  END IF;
END $$;
