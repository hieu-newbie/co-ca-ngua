-- ============================================================================
-- CỜ CÁ NGỰA 3D ONLINE — SUPABASE DATABASE SCHEMA (GIAI ĐOẠN 3)
-- Chạy toàn bộ file này trong: Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Bảng `rooms`: lưu thông tin phòng chơi, mã PIN 6 số, cấu hình & state đồng bộ
-- ----------------------------------------------------------------------------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  pin_code text not null unique check (pin_code ~ '^[0-9]{6}$'),
  host_id text not null check (char_length(trim(host_id)) between 6 and 64),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  config jsonb not null default '{"diceCount": 2, "enableBlocking": true}'::jsonb,
  game_state jsonb,
  state_version integer not null default 0 check (state_version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rooms_status_updated
  on public.rooms (status, updated_at desc);

-- ----------------------------------------------------------------------------
-- 2. Bảng `room_players`: danh sách người chơi & Bot AI trong từng phòng (tối đa 4)
-- ----------------------------------------------------------------------------
create table if not exists public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  player_id text not null check (char_length(trim(player_id)) between 6 and 64),
  display_name text not null check (char_length(trim(display_name)) between 1 and 24),
  color text not null check (color in ('red', 'blue', 'yellow', 'green')),
  is_ready boolean not null default false,
  is_host boolean not null default false,
  is_bot boolean not null default false,
  joined_at timestamptz not null default now(),
  constraint uq_room_players_room_player unique (room_id, player_id),
  constraint uq_room_players_room_color unique (room_id, color)
);

create index if not exists idx_room_players_room_id
  on public.room_players (room_id);

create index if not exists idx_room_players_player_id
  on public.room_players (player_id);

-- ----------------------------------------------------------------------------
-- 3. Bảng `room_messages`: khung chat nhanh nhỏ gọn trong phòng
-- ----------------------------------------------------------------------------
create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  player_id text not null check (char_length(trim(player_id)) between 6 and 64),
  display_name text not null check (char_length(trim(display_name)) between 1 and 24),
  color text check (color is null or color in ('red', 'blue', 'yellow', 'green')),
  content text not null check (char_length(trim(content)) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_room_messages_room_created
  on public.room_messages (room_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Triggers bảo toàn dữ liệu (SECURITY INVOKER, tìm kiếm schema an toàn)
-- ----------------------------------------------------------------------------
create or replace function public.handle_rooms_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_rooms_updated_at on public.rooms;
create trigger trg_rooms_updated_at
  before update on public.rooms
  for each row
  execute function public.handle_rooms_updated_at();

-- Khóa dòng phòng khi thêm người để chống trùng ghế / vượt quá 4 người / vào phòng đang chơi
create or replace function public.enforce_room_player_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room_status text;
  v_player_count integer;
begin
  select r.status
    into v_room_status
  from public.rooms as r
  where r.id = new.room_id
  for update;

  if v_room_status is null then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_room_status <> 'waiting' then
    raise exception 'ROOM_ALREADY_PLAYING';
  end if;

  select count(*)
    into v_player_count
  from public.room_players as rp
  where rp.room_id = new.room_id;

  if v_player_count >= 4 then
    raise exception 'ROOM_FULL';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_room_player_capacity on public.room_players;
create trigger trg_enforce_room_player_capacity
  before insert on public.room_players
  for each row
  execute function public.enforce_room_player_capacity();

-- ----------------------------------------------------------------------------
-- 5. Cấp quyền Data API & bật Row Level Security (RLS)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.rooms to anon, authenticated;
grant select, insert, update, delete on public.room_players to anon, authenticated;
grant select, insert on public.room_messages to anon, authenticated;

alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.room_messages enable row level security;

-- Chính sách RLS cho `rooms`
drop policy if exists "rooms_select_all" on public.rooms;
create policy "rooms_select_all"
  on public.rooms
  for select
  to anon, authenticated
  using (true);

drop policy if exists "rooms_insert_waiting" on public.rooms;
create policy "rooms_insert_waiting"
  on public.rooms
  for insert
  to anon, authenticated
  with check (
    pin_code ~ '^[0-9]{6}$'
    and status = 'waiting'
    and char_length(trim(host_id)) between 6 and 64
  );

drop policy if exists "rooms_update_valid" on public.rooms;
create policy "rooms_update_valid"
  on public.rooms
  for update
  to anon, authenticated
  using (status in ('waiting', 'playing', 'finished'))
  with check (
    pin_code ~ '^[0-9]{6}$'
    and status in ('waiting', 'playing', 'finished')
    and state_version >= 0
  );

drop policy if exists "rooms_delete_waiting_only" on public.rooms;
create policy "rooms_delete_waiting_only"
  on public.rooms
  for delete
  to anon, authenticated
  using (status = 'waiting');

-- Chính sách RLS cho `room_players`
drop policy if exists "room_players_select_all" on public.room_players;
create policy "room_players_select_all"
  on public.room_players
  for select
  to anon, authenticated
  using (true);

drop policy if exists "room_players_insert_in_waiting_room" on public.room_players;
create policy "room_players_insert_in_waiting_room"
  on public.room_players
  for insert
  to anon, authenticated
  with check (
    color in ('red', 'blue', 'yellow', 'green')
    and char_length(trim(display_name)) between 1 and 24
    and exists (
      select 1
      from public.rooms as r
      where r.id = room_id
        and r.status = 'waiting'
    )
  );

drop policy if exists "room_players_update_in_waiting_room" on public.room_players;
create policy "room_players_update_in_waiting_room"
  on public.room_players
  for update
  to anon, authenticated
  using (
    exists (
      select 1
      from public.rooms as r
      where r.id = room_id
        and r.status = 'waiting'
    )
  )
  with check (
    color in ('red', 'blue', 'yellow', 'green')
    and char_length(trim(display_name)) between 1 and 24
  );

drop policy if exists "room_players_delete_in_waiting_room" on public.room_players;
create policy "room_players_delete_in_waiting_room"
  on public.room_players
  for delete
  to anon, authenticated
  using (
    exists (
      select 1
      from public.rooms as r
      where r.id = room_id
        and r.status = 'waiting'
    )
  );

-- Chính sách RLS cho `room_messages` (chỉ thành viên trong phòng mới gửi được tin nhắn)
drop policy if exists "room_messages_select_all" on public.room_messages;
create policy "room_messages_select_all"
  on public.room_messages
  for select
  to anon, authenticated
  using (true);

drop policy if exists "room_messages_insert_room_members" on public.room_messages;
create policy "room_messages_insert_room_members"
  on public.room_messages
  for insert
  to anon, authenticated
  with check (
    char_length(trim(content)) between 1 and 200
    and exists (
      select 1
      from public.room_players as rp
      where rp.room_id = room_messages.room_id
        and rp.player_id = room_messages.player_id
    )
  );

-- ----------------------------------------------------------------------------
-- 6. Bật Supabase Realtime (REPLICA IDENTITY FULL để nhận đủ payload DELETE/UPDATE)
-- ----------------------------------------------------------------------------
alter table public.rooms replica identity full;
alter table public.room_players replica identity full;
alter table public.room_messages replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.room_players;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.room_messages;
exception
  when duplicate_object then null;
end $$;
