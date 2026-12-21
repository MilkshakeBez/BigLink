-- Big Link: players per day. Paste into Supabase → SQL Editor and click Run,
-- then switch the results to Chart (x = day, y = players).
select date '2026-11-09' + (puzzle_no - 1) as day,
       puzzle_no,
       count(*)                                   as players,
       count(*) filter (where won)                as solved,
       round(avg(guesses) filter (where won), 1)  as avg_guesses_when_solved
from public.results
group by puzzle_no
order by puzzle_no;

-- Players per country, all time:
-- select country, count(distinct device) as players, count(*) as results from public.results group by country order by 2 desc;
