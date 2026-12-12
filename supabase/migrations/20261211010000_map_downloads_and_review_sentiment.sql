alter table public.maps
  add column if not exists download_url text not null default '';

grant insert (user_id, title, game, server_ip, download_url, description)
  on public.maps to authenticated;
grant update (title, game, server_ip, download_url, description)
  on public.maps to authenticated;

create table if not exists public.map_review_sentiments (
  map_id uuid not null references public.maps(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  sentiment_pos numeric not null,
  sentiment_neg numeric not null,
  created_at timestamptz not null default now(),
  primary key (map_id, user_id)
);

alter table public.map_review_sentiments enable row level security;

with ranked_sentiments as (
  select
    id,
    map_id,
    user_id,
    sentiment_pos,
    sentiment_neg,
    row_number() over (
      partition by map_id, user_id
      order by created_at, id
    ) as position
  from public.reviews
  where sentiment_pos <> 0 or sentiment_neg <> 0
)
insert into public.map_review_sentiments (
  map_id,
  user_id,
  sentiment_pos,
  sentiment_neg
)
select map_id, user_id, sentiment_pos, sentiment_neg
from ranked_sentiments
where position = 1
on conflict (map_id, user_id) do nothing;

with ranked_sentiments as (
  select
    id,
    row_number() over (
      partition by map_id, user_id
      order by created_at, id
    ) as position
  from public.reviews
  where sentiment_pos <> 0 or sentiment_neg <> 0
)
update public.reviews
set sentiment_pos = 0,
    sentiment_neg = 0
where id in (
  select id
  from ranked_sentiments
  where position > 1
);

revoke insert (map_id, user_id, text, sentiment_pos, sentiment_neg)
  on public.reviews from authenticated;
grant insert (map_id, user_id, text)
  on public.reviews to authenticated;

create or replace function public.create_map_review(
  p_map_id uuid,
  p_text text,
  p_sentiment_pos numeric,
  p_sentiment_neg numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  authenticated_user uuid := auth.uid();
  sentiment_recorded boolean := false;
begin
  if authenticated_user is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(p_text), '') is null then
    raise exception 'Review text is required';
  end if;

  if p_sentiment_pos is null
    or p_sentiment_neg is null
    or p_sentiment_pos < 0
    or p_sentiment_neg < 0 then
    raise exception 'Sentiment values must be non-negative';
  end if;

  if p_sentiment_pos > 0 or p_sentiment_neg > 0 then
    insert into public.map_review_sentiments (
      map_id,
      user_id,
      sentiment_pos,
      sentiment_neg
    )
    values (
      p_map_id,
      authenticated_user,
      p_sentiment_pos,
      p_sentiment_neg
    )
    on conflict (map_id, user_id) do nothing;
    sentiment_recorded := found;
  end if;

  insert into public.reviews (
    map_id,
    user_id,
    text,
    sentiment_pos,
    sentiment_neg
  )
  values (
    p_map_id,
    authenticated_user,
    p_text,
    case when sentiment_recorded then p_sentiment_pos else 0 end,
    case when sentiment_recorded then p_sentiment_neg else 0 end
  );
end;
$$;

revoke all on function public.create_map_review(uuid, text, numeric, numeric)
  from public, anon;
grant execute on function public.create_map_review(uuid, text, numeric, numeric)
  to authenticated;
