-- One against one, for ours. Both are called what their page is called, and a comes before b in the alphabet.
create table duels (
  a text not null, b text not null, a_wins integer not null default 0, n integer not null default 0, primary key (a, b)) without rowid;
create index duels_b on duels (b);
create index duels_n on duels (n desc);
-- Everyone has one vote in each, and can change it. won is 1 when it was for a.
create table duel_votes (
  user_id text not null references users on delete cascade, a text not null, b text not null, won integer not null,
  primary key (user_id, a, b)) without rowid;
