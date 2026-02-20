ALTER TABLE user_image_assets
ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'general',
ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_chat_primary_reference
ON user_image_assets(user_id, chat_id)
WHERE is_primary = TRUE AND purpose = 'outfit_reference';
