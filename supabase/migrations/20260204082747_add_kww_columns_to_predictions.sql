/*
  # Add KWW Engine columns to predictions table

  ## Changes
    - Add `price` column for current BTC price
    - Add `prediction` column for prediction type (REVERSION_IMMINENT, STRETCHING, NEUTRAL)
    - Add `accuracy` column for prediction accuracy percentage
    - Add `convergence` column for convergence value
    - Add `tension` column for market tension
    - Add `hardening_strength` column for structural hardening strength
    - Add `created_at` column for record creation time
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'price'
  ) THEN
    ALTER TABLE predictions ADD COLUMN price numeric NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'prediction'
  ) THEN
    ALTER TABLE predictions ADD COLUMN prediction text NOT NULL DEFAULT 'NEUTRAL';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'accuracy'
  ) THEN
    ALTER TABLE predictions ADD COLUMN accuracy numeric NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'convergence'
  ) THEN
    ALTER TABLE predictions ADD COLUMN convergence numeric NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'tension'
  ) THEN
    ALTER TABLE predictions ADD COLUMN tension numeric NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'hardening_strength'
  ) THEN
    ALTER TABLE predictions ADD COLUMN hardening_strength numeric NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'predictions' AND column_name = 'created_at'
  ) THEN
    ALTER TABLE predictions ADD COLUMN created_at timestamptz DEFAULT now();
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_predictions_prediction_type ON predictions(prediction);
CREATE INDEX IF NOT EXISTS idx_predictions_accuracy_kww ON predictions(accuracy DESC);
