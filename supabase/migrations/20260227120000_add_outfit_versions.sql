create table if not exists outfit_versions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chat_id uuid not null references chats(id) on delete cascade,
  message_id uuid references messages(id) on delete set null,
  parent_id uuid references outfit_versions(id) on delete set null,
  instruction text not null default '',
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_outfit_versions_chat_id_created_at
  on outfit_versions(chat_id, created_at desc);

alter table outfit_versions enable row level security;

create policy "Allow full access to own outfit_versions"
  on outfit_versions
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
