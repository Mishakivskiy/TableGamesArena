-- Profile avatar emoji (fixed set of 6) + room RPCs for create/join/leave/start/close.

-- ---------------------------------------------------------------------------
-- Profiles: avatar_emoji
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists avatar_emoji text not null default '🎲';

alter table public.profiles
  drop constraint if exists profiles_avatar_emoji_allowed;

alter table public.profiles
  add constraint profiles_avatar_emoji_allowed
  check (avatar_emoji in ('🎲', '🦊', '🐸', '🦉', '🐯', '🐉'));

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
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Player'
  );
  chosen_name := left(chosen_name, 32);

  insert into public.profiles (id, display_name, avatar_emoji)
  values (new.id, chosen_name, '🎲');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.generate_join_code()
returns text
language plpgsql
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where join_code = code);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_room — host creates room and takes seat 0
-- ---------------------------------------------------------------------------
create or replace function public.create_room(p_max_players int default 6)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_room public.rooms;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_max_players < 1 or p_max_players > 6 then
    raise exception 'max_players must be 1..6';
  end if;

  insert into public.rooms (join_code, host_id, status, game_id, max_players)
  values (public.generate_join_code(), uid, 'lobby', 'tiny-towns', p_max_players)
  returning * into new_room;

  insert into public.room_players (room_id, user_id, seat, is_ready)
  values (new_room.id, uid, 0, false);

  return new_room;
end;
$$;

revoke all on function public.create_room(int) from public;
grant execute on function public.create_room(int) to authenticated;

-- ---------------------------------------------------------------------------
-- join_room_by_code
-- ---------------------------------------------------------------------------
create or replace function public.join_room_by_code(p_code text)
returns public.room_players
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  target public.rooms;
  taken int;
  free_seat smallint;
  membership public.room_players;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into target
  from public.rooms
  where join_code = upper(trim(p_code))
    and status = 'lobby'
  for update;

  if target.id is null then
    raise exception 'Room not found or not joinable';
  end if;

  select * into membership
  from public.room_players
  where room_id = target.id and user_id = uid;

  if membership.id is not null then
    return membership;
  end if;

  select count(*)::int into taken from public.room_players where room_id = target.id;
  if taken >= target.max_players then
    raise exception 'Room is full';
  end if;

  select s.seat into free_seat
  from generate_series(0, target.max_players - 1) as s(seat)
  where not exists (
    select 1 from public.room_players rp
    where rp.room_id = target.id and rp.seat = s.seat
  )
  order by s.seat
  limit 1;

  insert into public.room_players (room_id, user_id, seat, is_ready)
  values (target.id, uid, free_seat, false)
  returning * into membership;

  return membership;
end;
$$;

revoke all on function public.join_room_by_code(text) from public;
grant execute on function public.join_room_by_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- leave_room
-- ---------------------------------------------------------------------------
create or replace function public.leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r public.rooms;
  remaining int;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into r from public.rooms where id = p_room_id;
  if r.id is null then
    return;
  end if;

  if r.host_id = uid then
    -- Host leaving closes the party (ephemeral).
    delete from public.rooms where id = p_room_id;
    return;
  end if;

  delete from public.room_players
  where room_id = p_room_id and user_id = uid;

  select count(*)::int into remaining
  from public.room_players where room_id = p_room_id;

  if remaining = 0 then
    delete from public.rooms where id = p_room_id;
  end if;
end;
$$;

revoke all on function public.leave_room(uuid) from public;
grant execute on function public.leave_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- set_ready
-- ---------------------------------------------------------------------------
create or replace function public.set_ready(p_room_id uuid, p_ready boolean)
returns public.room_players
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  membership public.room_players;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.room_players
  set is_ready = p_ready
  where room_id = p_room_id and user_id = uid
  returning * into membership;

  if membership.id is null then
    raise exception 'Not a member of this room';
  end if;

  return membership;
end;
$$;

revoke all on function public.set_ready(uuid, boolean) from public;
grant execute on function public.set_ready(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- start_room — host only; creates stub game_sessions row
-- ---------------------------------------------------------------------------
create or replace function public.start_room(p_room_id uuid)
returns public.game_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r public.rooms;
  player_count int;
  session public.game_sessions;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into r from public.rooms where id = p_room_id for update;
  if r.id is null then
    raise exception 'Room not found';
  end if;
  if r.host_id <> uid then
    raise exception 'Only the host can start the game';
  end if;
  if r.status <> 'lobby' then
    raise exception 'Room is not in lobby';
  end if;

  select count(*)::int into player_count
  from public.room_players where room_id = p_room_id;
  if player_count < 1 then
    raise exception 'Need at least one player';
  end if;

  update public.rooms
  set status = 'in_game', game_id = coalesce(game_id, 'tiny-towns')
  where id = p_room_id;

  insert into public.game_sessions (room_id, game_id, status, seed, state, version)
  values (
    p_room_id,
    coalesce(r.game_id, 'tiny-towns'),
    'in_game',
    encode(gen_random_bytes(16), 'hex'),
    jsonb_build_object('stub', true, 'note', 'Tiny Towns engine not wired yet'),
    0
  )
  returning * into session;

  return session;
end;
$$;

revoke all on function public.start_room(uuid) from public;
grant execute on function public.start_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- close_room — host wipe (same as cleanup_room but for authenticated host)
-- ---------------------------------------------------------------------------
create or replace function public.close_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r public.rooms;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into r from public.rooms where id = p_room_id;
  if r.id is null then
    return;
  end if;
  if r.host_id <> uid then
    raise exception 'Only the host can close the room';
  end if;

  delete from public.rooms where id = p_room_id;
end;
$$;

revoke all on function public.close_room(uuid) from public;
grant execute on function public.close_room(uuid) to authenticated;

-- Realtime for lobby sync
do $$
begin
  begin
    alter publication supabase_realtime add table public.rooms;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_players;
  exception when duplicate_object then null;
  end;
end $$;
