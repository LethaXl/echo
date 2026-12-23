-- Automatic movie and episode playback progress. Reuses viewing_status for Watching / Completed.
-- Safe to re-run. Does not delete existing viewing_status rows.

begin;

create table if not exists public.viewing_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tmdb_id integer not null check (tmdb_id > 0),
  media_type text not null check (media_type in ('movie', 'tv')),
  season_number integer check (season_number >= 0),
  episode_number integer check (episode_number > 0),
  position_seconds integer not null default 0 check (position_seconds >= 0),
  duration_seconds integer not null check (duration_seconds > 0),
  completed boolean not null default false,
  client_updated_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (position_seconds <= duration_seconds),
  check (
    (media_type = 'movie' and season_number is null and episode_number is null)
    or (media_type = 'tv' and season_number is not null and episode_number is not null)
  )
);

create unique index if not exists viewing_progress_movie_uidx
  on public.viewing_progress (user_id, tmdb_id)
  where media_type = 'movie';

create unique index if not exists viewing_progress_episode_uidx
  on public.viewing_progress (user_id, tmdb_id, season_number, episode_number)
  where media_type = 'tv';

create index if not exists viewing_progress_user_updated_idx
  on public.viewing_progress (user_id, updated_at desc, id);

create index if not exists viewing_progress_user_title_idx
  on public.viewing_progress (user_id, media_type, tmdb_id);

drop trigger if exists viewing_progress_set_updated_at on public.viewing_progress;
create trigger viewing_progress_set_updated_at
  before update on public.viewing_progress
  for each row execute function public.set_updated_at();

alter table public.viewing_progress enable row level security;

drop policy if exists "Users can view their own viewing progress" on public.viewing_progress;
create policy "Users can view their own viewing progress"
  on public.viewing_progress for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Subscribers can record their own viewing progress" on public.viewing_progress;
create policy "Subscribers can record their own viewing progress"
  on public.viewing_progress for insert
  to authenticated
  with check ((select auth.uid()) = user_id and public.has_active_subscription());

drop policy if exists "Subscribers can update their own viewing progress" on public.viewing_progress;
create policy "Subscribers can update their own viewing progress"
  on public.viewing_progress for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.has_active_subscription());

drop policy if exists "Users can delete their own viewing progress" on public.viewing_progress;
create policy "Users can delete their own viewing progress"
  on public.viewing_progress for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Viewing progress requires Echo+" on public.viewing_progress;
create policy "Viewing progress requires Echo+"
  on public.viewing_progress as restrictive for all
  to authenticated
  using ((select public.has_active_subscription()))
  with check ((select public.has_active_subscription()));

revoke all on table public.viewing_progress from anon, authenticated;
grant select, insert, update, delete on table public.viewing_progress to authenticated;

-- Ignore stale writes from slower requests. Partial unique indexes need explicit conflict targets.
create or replace function public.save_viewing_progress(
  p_tmdb_id integer,
  p_media_type text,
  p_season_number integer,
  p_episode_number integer,
  p_position_seconds integer,
  p_duration_seconds integer,
  p_completed boolean,
  p_client_updated_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  written integer := 0;
begin
  if p_media_type = 'movie' then
    insert into public.viewing_progress (
      user_id, tmdb_id, media_type, season_number, episode_number,
      position_seconds, duration_seconds, completed, client_updated_at
    ) values (
      (select auth.uid()), p_tmdb_id, 'movie', null, null,
      p_position_seconds, p_duration_seconds, p_completed, p_client_updated_at
    )
    on conflict (user_id, tmdb_id) where media_type = 'movie'
    do update set
      position_seconds = excluded.position_seconds,
      duration_seconds = excluded.duration_seconds,
      completed = excluded.completed,
      client_updated_at = excluded.client_updated_at
    where public.viewing_progress.client_updated_at <= excluded.client_updated_at;
    get diagnostics written = row_count;
  elsif p_media_type = 'tv' then
    insert into public.viewing_progress (
      user_id, tmdb_id, media_type, season_number, episode_number,
      position_seconds, duration_seconds, completed, client_updated_at
    ) values (
      (select auth.uid()), p_tmdb_id, 'tv', p_season_number, p_episode_number,
      p_position_seconds, p_duration_seconds, p_completed, p_client_updated_at
    )
    on conflict (user_id, tmdb_id, season_number, episode_number) where media_type = 'tv'
    do update set
      position_seconds = excluded.position_seconds,
      duration_seconds = excluded.duration_seconds,
      completed = excluded.completed,
      client_updated_at = excluded.client_updated_at
    where public.viewing_progress.client_updated_at <= excluded.client_updated_at;
    get diagnostics written = row_count;
  end if;

  return written > 0;
end;
$$;

revoke all on function public.save_viewing_progress(integer, text, integer, integer, integer, integer, boolean, timestamptz) from public, anon;
grant execute on function public.save_viewing_progress(integer, text, integer, integer, integer, integer, boolean, timestamptz) to authenticated;

commit;
