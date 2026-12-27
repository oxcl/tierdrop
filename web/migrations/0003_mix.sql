-- The games a set is played with, in order, as chosen by whoever made it.
alter table sets add column mix text;
-- From here on a result is a whole mix: its game is 'mix' and its outcome a list of rounds. In tallies, 'mix' counts who came out on top.
