-- Adds an optional product image (stored as a data URL / external URL).
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;
