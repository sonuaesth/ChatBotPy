alter table user_image_assets
add column if not exists outfit_version_id uuid references outfit_versions(id) on delete set null;

create index if not exists idx_user_image_assets_outfit_version_id
  on user_image_assets(outfit_version_id);

create index if not exists idx_user_image_assets_chat_purpose_created
  on user_image_assets(chat_id, purpose, created_at desc);
