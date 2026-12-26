-- Big Link: player results and the Country vs. Country league on Supabase.
-- Paste all of this into Supabase → SQL Editor → New query, and click Run. Safe to run again.
--
-- What it sets up:
--   results   one row per device per puzzle: the puzzle number, the country picked, guesses used and
--             whether it was solved. No names, no accounts, nothing the player typed, never the answer.
--   world_rank()  where one result places among everyone who finished that puzzle, worldwide.
--   league()  the league table for TODAY, MONTH or ALL-TIME: each country's average guesses and player count.
-- Rules (row level security):
--   - anyone can add a result, but only for today's puzzle (or yesterday's, for players who finish just
--     after midnight UK time), once per device
--   - nobody can read anyone's result; the game only gets the per-country totals from league()
--     and a place out of a total from world_rank()
--   - you (in the dashboard / SQL Editor) see everything

-- Puzzle #1 went out on 9 Nov 2026, UK time (the same as LAUNCH_DATE in js/config.js).
create or replace function public.biglink_today()
returns int language sql stable set search_path = public as $$
  select ((now() at time zone 'Europe/London')::date - date '2026-11-09') + 1;
$$;

-- ---------- table ----------
create table if not exists public.results (
  puzzle_no  int         not null check (puzzle_no >= 1),
  device     uuid        not null,
  country    text        not null check (country in ('UK', 'USA', 'IN', 'CA', 'AU', 'JP')),
  guesses    int         not null check (guesses between 0 and 10),   -- the limit is 8 now; early puzzles allowed 10
  won        boolean     not null,
  created_at timestamptz not null default now(),
  primary key (puzzle_no, device)
);
create index if not exists results_country on public.results (puzzle_no, country);

-- ---------- rules ----------
alter table public.results enable row level security;

drop policy if exists "add today's result" on public.results;
create policy "add today's result" on public.results for insert to anon, authenticated
  with check (puzzle_no between public.biglink_today() - 1 and public.biglink_today());

revoke all on public.results from anon, authenticated;
grant insert on public.results to anon, authenticated;

-- ---------- the league ----------
-- A loss counts as the full allowance (its row holds the limit that day: 8 now, 10 before), the same as the player's own AVG GUESSES. Lowest average ranks first.
-- TODAY = that puzzle, MONTH = puzzles in the same calendar month (UK), ALL-TIME = everything.
create or replace function public.league(p_tab text, p_no int)
returns table (code text, avg numeric, players int)
language sql stable security definer set search_path = public as $$
  select r.country,
         round(avg(r.guesses), 1),
         count(*)::int
  from public.results r
  where r.puzzle_no <= p_no
    and case upper(p_tab)
          when 'TODAY' then r.puzzle_no = p_no
          when 'MONTH' then date_trunc('month', date '2026-11-09' + (r.puzzle_no - 1))
                          = date_trunc('month', date '2026-11-09' + (p_no - 1))
          else true
        end
  group by r.country
  order by 2 asc, 3 desc;
$$;

revoke all on function public.league(text, int) from public;
grant execute on function public.league(text, int) to anon, authenticated;

-- ---------- the player's world rank ----------
-- Where a result places among everyone who has finished that puzzle, in any country. A win beats a loss, then fewer
-- guesses is better, and equal results share a place. Only gives counts, never anyone's row.
create or replace function public.world_rank(p_no int, p_guesses int, p_won boolean)
returns table (place int, tied int, players int)
language sql stable security definer set search_path = public as $$
  select (count(*) filter (where (r.won and not p_won) or (r.won = p_won and r.guesses < p_guesses)))::int + 1,
         (count(*) filter (where r.won = p_won and r.guesses = p_guesses))::int,
         count(*)::int
  from public.results r
  where r.puzzle_no = p_no;
$$;

revoke all on function public.world_rank(int, int, boolean) from public;
grant execute on function public.world_rank(int, int, boolean) to anon, authenticated;
