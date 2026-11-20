-- Fix start_room: gen_random_bytes lives in extensions schema on Supabase,
-- so encode(gen_random_bytes(...)) failed under search_path = public.

create or replace function public.start_room(p_room_id uuid)
returns public.game_sessions
language plpgsql
security definer
set search_path = public, extensions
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

  -- Idempotent: if a previous attempt created a session, reuse it.
  select * into session from public.game_sessions where room_id = p_room_id;
  if session.id is not null then
    update public.rooms
    set status = 'in_game', game_id = coalesce(game_id, 'tiny-towns')
    where id = p_room_id;
    return session;
  end if;

  update public.rooms
  set status = 'in_game', game_id = coalesce(game_id, 'tiny-towns')
  where id = p_room_id;

  insert into public.game_sessions (room_id, game_id, status, seed, state, version)
  values (
    p_room_id,
    coalesce(r.game_id, 'tiny-towns'),
    'in_game',
    replace(gen_random_uuid()::text, '-', ''),
    jsonb_build_object('stub', true, 'note', 'Tiny Towns engine not wired yet'),
    0
  )
  returning * into session;

  return session;
end;
$$;
