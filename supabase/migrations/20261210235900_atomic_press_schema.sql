create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar_url text not null default '',
  bio text not null default '',
  favorite_game text not null default 'Counter-Strike 2',
  rank_title text not null default 'Explorador',
  pagerank_weight numeric not null default 1.0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.maps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  game text not null,
  server_ip text not null default '',
  description text not null default '',
  downloads integer not null default 0 check (downloads >= 0),
  retention_factor numeric not null default 1.0,
  created_at timestamptz not null default now()
);

create table if not exists public.map_votes (
  map_id uuid not null references public.maps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  vote text not null check (vote in ('up', 'down')),
  weight numeric not null default 1.0 check (weight > 0),
  created_at timestamptz not null default now(),
  primary key (map_id, user_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  sentiment_pos numeric not null default 0,
  sentiment_neg numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.forum_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (
    category in (
      'Counter-Strike 2',
      'Counter-Strike 1.6',
      'Creación de Mapas',
      'Clanes y Torneos'
    )
  ),
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.forum_thread_votes (
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'EDITORIAL',
  headline text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.set_map_vote_weight()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select pagerank_weight
  into new.weight
  from public.profiles
  where id = new.user_id;

  if new.weight is null then
    raise exception 'Profile not found for map vote';
  end if;

  return new;
end;
$$;

drop trigger if exists map_vote_weight_before_write on public.map_votes;
create trigger map_vote_weight_before_write
  before insert or update on public.map_votes
  for each row execute procedure public.set_map_vote_weight();

create or replace function public.record_map_download(p_map_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.maps
  set downloads = downloads + 1,
      retention_factor = 1.15
  where id = p_map_id;

  if not found then
    raise exception 'Map not found';
  end if;
end;
$$;

revoke all on function public.record_map_download(uuid) from public;
grant execute on function public.record_map_download(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.maps enable row level security;
alter table public.map_votes enable row level security;
alter table public.reviews enable row level security;
alter table public.forum_threads enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_thread_votes enable row level security;
alter table public.news enable row level security;

drop policy if exists "Public profiles are readable" on public.profiles;
create policy "Public profiles are readable"
  on public.profiles for select
  using (true);
drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Maps are publicly readable" on public.maps;
create policy "Maps are publicly readable"
  on public.maps for select
  using (true);
drop policy if exists "Users create their own maps" on public.maps;
create policy "Users create their own maps"
  on public.maps for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Owners update their maps" on public.maps;
create policy "Owners update their maps"
  on public.maps for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Owners delete their maps" on public.maps;
create policy "Owners delete their maps"
  on public.maps for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Map votes are publicly readable" on public.map_votes;
create policy "Map votes are publicly readable"
  on public.map_votes for select
  using (true);
drop policy if exists "Users create their own map votes" on public.map_votes;
create policy "Users create their own map votes"
  on public.map_votes for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users update their own map votes" on public.map_votes;
create policy "Users update their own map votes"
  on public.map_votes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete their own map votes" on public.map_votes;
create policy "Users delete their own map votes"
  on public.map_votes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Reviews are publicly readable" on public.reviews;
create policy "Reviews are publicly readable"
  on public.reviews for select
  using (true);
drop policy if exists "Users create their own reviews" on public.reviews;
create policy "Users create their own reviews"
  on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete their own reviews" on public.reviews;
create policy "Users delete their own reviews"
  on public.reviews for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Forum threads are publicly readable" on public.forum_threads;
create policy "Forum threads are publicly readable"
  on public.forum_threads for select
  using (true);
drop policy if exists "Users create their own forum threads" on public.forum_threads;
create policy "Users create their own forum threads"
  on public.forum_threads for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Owners update their forum threads" on public.forum_threads;
create policy "Owners update their forum threads"
  on public.forum_threads for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Owners delete their forum threads" on public.forum_threads;
create policy "Owners delete their forum threads"
  on public.forum_threads for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Forum replies are publicly readable" on public.forum_replies;
create policy "Forum replies are publicly readable"
  on public.forum_replies for select
  using (true);
drop policy if exists "Users create their own forum replies" on public.forum_replies;
create policy "Users create their own forum replies"
  on public.forum_replies for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete their own forum replies" on public.forum_replies;
create policy "Users delete their own forum replies"
  on public.forum_replies for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Forum thread votes are publicly readable" on public.forum_thread_votes;
create policy "Forum thread votes are publicly readable"
  on public.forum_thread_votes for select
  using (true);
drop policy if exists "Users create their own forum votes" on public.forum_thread_votes;
create policy "Users create their own forum votes"
  on public.forum_thread_votes for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete their own forum votes" on public.forum_thread_votes;
create policy "Users delete their own forum votes"
  on public.forum_thread_votes for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "News are publicly readable" on public.news;
create policy "News are publicly readable"
  on public.news for select
  using (true);
drop policy if exists "Users create their own news" on public.news;
create policy "Users create their own news"
  on public.news for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Authors update their news" on public.news;
create policy "Authors update their news"
  on public.news for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Authors delete their news" on public.news;
create policy "Authors delete their news"
  on public.news for delete to authenticated
  using (user_id = (select auth.uid()));

grant select on public.profiles, public.maps, public.map_votes, public.reviews,
  public.forum_threads, public.forum_replies, public.forum_thread_votes,
  public.news to anon, authenticated;
grant insert (id, username, avatar_url, bio, favorite_game)
  on public.profiles to authenticated;
grant update (id, username, avatar_url, bio, favorite_game)
  on public.profiles to authenticated;
grant insert (user_id, title, game, server_ip, description)
  on public.maps to authenticated;
grant update (title, game, server_ip, description)
  on public.maps to authenticated;
grant delete on public.maps to authenticated;
grant insert (map_id, user_id, vote)
  on public.map_votes to authenticated;
grant update (vote)
  on public.map_votes to authenticated;
grant delete on public.map_votes to authenticated;
grant insert (map_id, user_id, text, sentiment_pos, sentiment_neg)
  on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
grant insert (user_id, category, title, body)
  on public.forum_threads to authenticated;
grant update (category, title, body)
  on public.forum_threads to authenticated;
grant delete on public.forum_threads to authenticated;
grant insert (thread_id, user_id, text)
  on public.forum_replies to authenticated;
grant delete on public.forum_replies to authenticated;
grant insert (thread_id, user_id)
  on public.forum_thread_votes to authenticated;
grant delete on public.forum_thread_votes to authenticated;
grant insert (user_id, category, headline, body)
  on public.news to authenticated;
grant update (category, headline, body)
  on public.news to authenticated;
grant delete on public.news to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles',
    'maps',
    'map_votes',
    'reviews',
    'forum_threads',
    'forum_replies',
    'forum_thread_votes',
    'news'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        table_name
      );
    end if;
  end loop;
end;
$$;
