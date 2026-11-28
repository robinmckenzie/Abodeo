-- Version: v1.140.0

-- AD #140 Demo Visit Tracking: what each demo visitor did, one row per
-- event, in time order. Safe to run again. Run it in the Neon SQL Editor for
-- each account store, after db/visitor-word.sql.

create table if not exists demo_event (
    id bigint generated always as identity primary key,
    occurred_at timestamptz not null default clock_timestamp(),
    label text not null default '' check (char_length(label) <= 30),
    visitor_word text not null default '' check (char_length(visitor_word) <= 30),
    kind text not null check (kind in (
        'entry_new', 'entry_returning', 'tour_start', 'tour_restart',
        'step', 'tour_finished', 'tour_skipped', 'click'
    )),
    -- For a step and a skip: the step, from 1, and the tour's length.
    step_number integer,
    step_count integer,
    step_name text not null default '' check (char_length(step_name) <= 50),
    -- The path and query, such as /dashboard.
    page text not null default '' check (char_length(page) <= 200),
    -- For a click: what was clicked, such as button "Next".
    target text not null default '' check (char_length(target) <= 200)
);

create index if not exists demo_event_visitor
    on demo_event (visitor_word, occurred_at);
