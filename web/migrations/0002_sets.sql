-- The photo games. Lists, plays and the tables around them are from the version before this one and aren't used any more.
create table sets (
  id text primary key, user_id text not null references users on delete cascade,
  title text not null, items text not null, public integer not null default 0,
  plays integer not null default 0, hot real not null, hidden integer not null default 0, created_at integer not null);
create index sets_hot on sets (hot desc) where public = 1 and hidden = 0;
create index sets_user on sets (user_id, created_at);
-- set_id is one of ours (women, cars, ...) or a row in sets. first marks a person's first go at a game with a set, the only one that counts.
create table results (
  id text primary key, set_id text not null, game text not null,
  user_id text not null references users on delete cascade,
  deal text not null, outcome text not null, first integer not null, created_at integer not null);
create index results_set on results (set_id, game, user_id);
create index results_user on results (user_id, created_at);
-- How often someone ended up somewhere. item -1 counts the games themselves.
create table tallies (
  set_id text not null, game text not null, item integer not null, slot integer not null, n integer not null,
  primary key (set_id, game, item, slot)) without rowid;
