-- Votes per day, for the lines on the pages. duel_votes remembers the day too, so that a changed vote is changed where it counted.
create table duel_days (
  a text not null, b text not null, day integer not null, a_wins integer not null default 0, n integer not null default 0, primary key (a, b, day)) without rowid;
create index duel_days_b on duel_days (b, day);
alter table duel_votes add column day integer;
