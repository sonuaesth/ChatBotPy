CREATE TABLE IF NOT EXISTS user_image_assets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- ownership
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

   -- optional links
  chat_id UUID REFERENCES chats(id) ON DELETE SET NULL,
  message_id UUID REFERENCES messages(id) ON DELETE SET NULL,

  -- storage reference
  bucket TEXT NOT NULL DEFAULT 'message_images',
  storage_path TEXT NOT NULL UNIQUE CHECK (char_length(storage_path) <= 1000),
  mime_type TEXT NOT NULL CHECK (char_length(mime_type) <= 100),
  size_bytes INT NOT NULL CHECK (size_bytes > 0),

  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ
);

CREATE INDEX idx_user_image_assets_user_id ON user_image_assets(user_id);
CREATE INDEX idx_user_image_assets_chat_id ON user_image_assets(chat_id);
CREATE INDEX idx_user_image_assets_message_id ON user_image_assets(message_id);

ALTER TABLE user_image_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow full access to own user_image_assets"
    ON user_image_assets
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());


CREATE TRIGGER update_user_image_assets_updated_at
BEFORE UPDATE ON user_image_assets
FOR EACH ROW
EXECUTE PROCEDURE update_updated_at_column();