-- Sets up the online leaderboard for Into the Mist.
-- Paste all of this into the SQL Editor in Supabase and press Run. It is safe to run again: no scores are lost.
-- It tests itself at the end. If anything is wrong, nothing is changed and you get an error instead.

-- ---------- THE SCORES ----------

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  name        text        not null,
  score       integer     not null,
  stops       integer     not null,
  crew        text        not null,
  ending      text        not null,
  season      integer     not null,             -- goes up when the rules change so much that old scores can't be compared
  created_at  timestamptz not null default now()
);
create index if not exists scores_best on public.scores (season, score desc, id);

-- Anyone can read the scores. Nobody can add, change or delete them directly: new ones only come in through post_score below.
-- You can still do anything you like to them from the Supabase website.
alter table public.scores enable row level security;
revoke all on public.scores from anon, authenticated;
grant select on public.scores to anon, authenticated;
drop policy if exists "Anyone can read the scores" on public.scores;
create policy "Anyone can read the scores" on public.scores for select to anon, authenticated using (true);

-- ---------- WORDS THAT CAN'T BE IN A NAME ----------

-- "anywhere" words are refused even inside a longer word. The others are only refused on their own, so that Peacock is fine.
create table if not exists public.banned_words (
  word      text    primary key,
  anywhere  boolean not null default false
);
alter table public.banned_words enable row level security;       -- with no policy, players can't see it
revoke all on public.banned_words from anon, authenticated;
insert into public.banned_words (word, anywhere) values
  ('fuck', true), ('shit', true), ('cunt', true), ('wank', true), ('bitch', true), ('whore', true), ('slut', true),
  ('penis', true), ('vagina', true), ('porn', true), ('hitler', true), ('nazi', true), ('nigger', true), ('nigga', true),
  ('faggot', true), ('retard', true), ('tranny', true), ('rapist', true),
  ('twat', false), ('cock', false), ('dick', false), ('rape', false), ('fag', false), ('paki', false), ('kike', false),
  ('coon', false), ('spic', false), ('chink', false), ('tits', false), ('arse', false), ('ass', false), ('cum', false)
on conflict (word) do nothing;

-- ---------- POSTING A SCORE ----------

-- Checks a score, saves it, and gives back its id and its place on the leaderboard.
create or replace function public.post_score(p_name text, p_score integer, p_stops integer, p_crew text, p_ending text, p_season integer)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name   text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_plain  text;      -- the name in small letters, with numbers that look like letters swapped back
  v_joined text;      -- the same, with everything but the letters taken out
  v_id     bigint;
begin
  if char_length(v_name) not between 1 and 16 then
    raise exception 'Names are 1 to 16 letters long.';
  end if;
  if v_name !~ '^[[:alnum:] _.''!?-]+$' or v_name !~ '[[:alnum:]]' then
    raise exception 'Names can only have letters, numbers and simple punctuation.';
  end if;

  v_plain  := translate(lower(v_name), '013457!', 'oieasti');
  v_joined := regexp_replace(v_plain, '[^a-z]', '', 'g');
  if exists (
    select 1 from public.banned_words b
    where (b.anywhere and position(b.word in v_joined) > 0)
       or b.word = v_joined
       or b.word = any (regexp_split_to_array(v_plain, '[^a-z]+'))
  ) then
    raise exception 'Please pick a different name.';
  end if;

  -- Far more than anyone should manage, but it stops the silliest fakes.
  if p_stops is null or p_stops not between 0 and 500
    or p_score is null or p_score < 0 or p_score > (p_stops + 1) * 400 * (1 + 0.4 * p_stops)
    or p_season is null or p_season not between 1 and 1000
    or p_crew is null or p_crew !~ '^[A-Za-z, ]{1,100}$'
    or p_ending is null or p_ending !~ '^[A-Za-z ]{1,80}$' then
    raise exception 'That score does not look right.';
  end if;

  -- Sending the same voyage twice, such as after a bad connection, only counts once.
  select s.id into v_id from public.scores s
  where s.season = p_season and s.name = v_name and s.score = p_score and s.stops = p_stops
    and s.crew = p_crew and s.ending = p_ending and s.created_at > now() - interval '1 day'
  limit 1;

  if v_id is null then
    if (select count(*) from public.scores s where s.created_at > now() - interval '1 minute') >= 30 then
      raise exception 'The leaderboard is busy. Try again in a minute.';
    end if;
    insert into public.scores (name, score, stops, crew, ending, season)
    values (v_name, p_score, p_stops, p_crew, p_ending, p_season)
    returning id into v_id;
  end if;

  return json_build_object('id', v_id, 'place', (
    select count(*) + 1 from public.scores s
    where s.season = p_season and (s.score > p_score or (s.score = p_score and s.id < v_id))));
end;
$$;
revoke all on function public.post_score(text, integer, integer, text, text, integer) from public;
grant execute on function public.post_score(text, integer, integer, text, text, integer) to anon, authenticated;

-- ---------- TESTING ITSELF ----------

-- Pretends to be a player, tries good and bad scores in a season nobody uses, then clears up.
do $$
declare
  v_me      text := current_user;
  v_first   json;
  v_second  json;
  v_refused boolean;
  v_bad     text;
begin
  delete from public.scores where season = 1000;
  perform set_config('role', 'anon', true);

  v_first  := public.post_score('Test  Player', 100, 3, 'Pip, Wren', 'Sank in the mist', 1000);
  v_second := public.post_score('Peacock', 200, 3, 'Pip, Wren', 'Sank in the mist', 1000);
  if (v_first->>'place')::int <> 1 or (v_second->>'place')::int <> 1 then raise exception 'Setup test: the places are wrong'; end if;
  v_second := public.post_score('Test Player', 100, 3, 'Pip, Wren', 'Sank in the mist', 1000);
  if v_second->>'id' <> v_first->>'id' or (v_second->>'place')::int <> 2 then raise exception 'Setup test: the same voyage counted twice'; end if;
  if (select count(*) from public.scores where season = 1000) <> 2 then raise exception 'Setup test: players cannot read the scores'; end if;

  foreach v_bad in array array['', '   ', 'A name that is far too long', '<b>Bold</b>', 'Sh1t', 'D i c k', '...'] loop
    v_refused := false;
    begin
      perform public.post_score(v_bad, 100, 3, 'Pip', 'Sank in the mist', 1000);
    exception when raise_exception then v_refused := true;
    end;
    if not v_refused then raise exception 'Setup test: it allowed the name "%"', v_bad; end if;
  end loop;

  v_refused := false;
  begin
    perform public.post_score('Cheat', 999999, 3, 'Pip', 'Sank in the mist', 1000);
  exception when raise_exception then v_refused := true;
  end;
  if not v_refused then raise exception 'Setup test: it allowed an impossible score'; end if;

  foreach v_bad in array array[
    'insert into public.scores (name, score, stops, crew, ending, season) values (''x'', 1, 1, ''x'', ''x'', 1000)',
    'update public.scores set score = 1 where season = 1000',
    'delete from public.scores where season = 1000',
    'select * from public.banned_words'] loop
    v_refused := false;
    begin
      execute v_bad;
    exception when insufficient_privilege then v_refused := true;
    end;
    if not v_refused then raise exception 'Setup test: a player could do this: %', v_bad; end if;
  end loop;

  perform set_config('role', v_me, true);
  delete from public.scores where season = 1000;
end;
$$;

select 'The leaderboard is ready' as result;
