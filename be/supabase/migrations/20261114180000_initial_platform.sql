-- TableGamesArena — initial platform schema
-- Auth: Supabase Auth (auth.users). Public profile is thin metadata only.
-- Play data is ephemeral: when a party ends, room + session rows are deleted (no stats).

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 32)
);

create index profiles_display_name_idx on public.profiles (display_name);

-- ---------------------------------------------------------------------------
-- Rooms (lobby → play). Deleted entirely after the party finishes.
-- ---------------------------------------------------------------------------
create type public.room_status as enum (
  'lobby',
  'starting',
  'in_game',
  'finished'
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  join_code text not null,
  host_id uuid not null references public.profiles (id) on delete restrict,
  status public.room_status not null default 'lobby',
  -- Selected game while in lobby / play. v1: only 'tiny-towns'.
  game_id text,
  game_options jsonb not null default '{}'::jsonb,
  max_players int not null default 6,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rooms_join_code_format check (join_code ~ '^[A-Z0-9]{6}$'),
  constraint rooms_max_players_range check (max_players between 1 and 6),
  constraint rooms_game_id_known check (
    game_id is null or game_id in ('tiny-towns')
  )
);

create unique index rooms_join_code_uidx on public.rooms (join_code);
create index rooms_host_id_idx on public.rooms (host_id);
create index rooms_status_idx on public.rooms (status);

-- ---------------------------------------------------------------------------
-- Room players (seats). Cascades away with the room.
-- ---------------------------------------------------------------------------
create table public.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seat smallint not null,
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  constraint room_players_seat_range check (seat between 0 and 5),
  constraint room_players_room_seat_uidq unique (room_id, seat),
  constraint room_players_room_user_uidq unique (room_id, user_id)
);

create index room_players_user_id_idx on public.room_players (user_id);

-- ---------------------------------------------------------------------------
-- Game session — hot metadata + opaque engine snapshot for DO restore.
-- Tiny Towns (and future games) store full rules state in `state` jsonb.
-- No per-game SQL tables: card catalogs live in code; no post-game history.
-- ---------------------------------------------------------------------------
create type public.game_session_status as enum (
  'in_game',
  'finished'
);

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  game_id text not null,
  status public.game_session_status not null default 'in_game',
  seed text not null,
  -- Full plugin state (Tiny Towns board, deck, secrets, etc.). DO is source of
  -- truth while alive; this row is for hibernation / reconnect only.
  state jsonb not null default '{}'::jsonb,
  -- Monotonic apply counter for idempotency / stale writes.
  version bigint not null default 0,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint game_sessions_room_uidq unique (room_id),
  constraint game_sessions_game_id_known check (game_id in ('tiny-towns'))
);

create index game_sessions_status_idx on public.game_sessions (status);

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

create trigger game_sessions_set_updated_at
  before update on public.game_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create profile on signup (Supabase Auth)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(split_part(new.email, '@', 1)), ''),
    'Player'
  );
  chosen_name := left(chosen_name, 32);

  insert into public.profiles (id, display_name)
  values (new.id, chosen_name);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Ephemeral cleanup: wipe the whole party (room → players → session via FK).
-- Call from Worker/DO when lifecycle reaches FINISHED (or host abandons).
-- No statistics, no match history — intentional.
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.rooms where id = p_room_id;
end;
$$;

revoke all on function public.cleanup_room(uuid) from public;
grant execute on function public.cleanup_room(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- RLS helpers (security definer — avoid recursive policies on room_players)
-- ---------------------------------------------------------------------------
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_players
    where room_id = p_room_id and user_id = auth.uid()
  )
  or exists (
    select 1 from public.rooms
    where id = p_room_id and host_id = auth.uid()
  );
$$;

revoke all on function public.is_room_member(uuid) from public;
grant execute on function public.is_room_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.game_sessions enable row level security;

-- Profiles
create policy profiles_select_authenticated
  on public.profiles for select
  to authenticated
  using (true);

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Rooms: members can read; host creates; host updates; deletes via service_role cleanup
create policy rooms_select_member
  on public.rooms for select
  to authenticated
  using (public.is_room_member(id));

create policy rooms_insert_host
  on public.rooms for insert
  to authenticated
  with check (host_id = auth.uid());

create policy rooms_update_host
  on public.rooms for update
  to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

-- Join-by-code: single-room lookup (no public lobby listing)
create or replace function public.get_room_by_join_code(p_code text)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.rooms;
begin
  select * into result
  from public.rooms
  where join_code = upper(trim(p_code))
    and status = 'lobby'
  limit 1;
  return result;
end;
$$;

revoke all on function public.get_room_by_join_code(text) from public;
grant execute on function public.get_room_by_join_code(text) to authenticated;

-- Room players
create policy room_players_select_member
  on public.room_players for select
  to authenticated
  using (public.is_room_member(room_id));

create policy room_players_insert_self
  on public.room_players for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.rooms r
      where r.id = room_id and r.status = 'lobby'
    )
  );

create policy room_players_update_self
  on public.room_players for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy room_players_delete_self_or_host
  on public.room_players for delete
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.rooms r
      where r.id = room_players.room_id and r.host_id = auth.uid()
    )
  );

-- Game sessions: readable by room members; writes from service_role / Worker only
create policy game_sessions_select_member
  on public.game_sessions for select
  to authenticated
  using (public.is_room_member(room_id));

-- Note: INSERT/UPDATE/DELETE on game_sessions intentionally have no authenticated
-- policies — Worker uses service_role. Clients play through the Durable Object.
