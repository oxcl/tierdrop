-- Times are milliseconds since 1970. Days are whole days since 1970, UTC.
create table users (
  id text primary key, token_hash text unique not null, name text not null default 'Guest', created_at integer not null);
create table images (
  id text primary key, user_id text not null references users on delete cascade, created_at integer not null);
create index images_user on images (user_id, created_at);
-- hot is when the list was last popular, in half-lives. Every new player pushes it up, so sorting by it needs no counting.
create table lists (
  id text primary key, user_id text not null references users on delete cascade,
  title text not null, items text not null, games text not null,
  players integer not null default 0, pos_sum text not null, hot real not null,
  hidden integer not null default 0, featured integer not null default 0, created_at integer not null);
create index lists_new on lists (created_at desc) where hidden = 0;
create index lists_hot on lists (hot desc) where hidden = 0;
create index lists_user on lists (user_id, created_at);
create index lists_featured on lists (id) where featured = 1;
-- first marks a person's first run of a list, the only one that counts for the crowd.
create table plays (
  id text primary key, list_id text not null references lists on delete cascade,
  user_id text not null references users on delete cascade, rounds text not null,
  ranking text not null, tiers text not null, vs text references plays on delete set null,
  first integer not null, created_at integer not null);
create index plays_list on plays (list_id, user_id, created_at);
create index plays_day on plays (list_id, created_at);
create index plays_user on plays (user_id, created_at);
create index plays_vs on plays (vs);
create table pair_votes (
  list_id text not null references lists on delete cascade, a integer not null, b integer not null,
  a_wins integer not null, n integer not null, primary key (list_id, a, b)) without rowid;
create table dailies (
  day integer primary key, list_id text not null references lists on delete cascade);
create index dailies_list on dailies (list_id);
create table reports (
  target text not null, reporter_id text not null references users on delete cascade,
  reason text not null, created_at integer not null, primary key (target, reporter_id)) without rowid;
create index reports_user on reports (reporter_id);
create table blocks (
  user_id text not null references users on delete cascade,
  blocked_id text not null references users on delete cascade, primary key (user_id, blocked_id)) without rowid;
create index blocks_blocked on blocks (blocked_id);
create table group_results (
  id text primary key, list_id text not null references lists on delete cascade,
  data text not null, created_at integer not null);
create index group_results_list on group_results (list_id);
-- Which parties someone is in, to clear them out when they delete their data. The party itself lives in its Durable Object.
create table seats (
  user_id text not null references users on delete cascade, code text not null, host integer not null,
  created_at integer not null, primary key (user_id, code, created_at)) without rowid;
create index seats_age on seats (created_at);
