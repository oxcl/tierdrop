# ZuzuPick design

**Photos first.** Full photos, edge to edge, on near-black `#0C0C10`. No cutouts, no frames, no cards around them. A photo is cropped only when nothing is lost. Wide ones, like cars, are shown whole with black around them.

**One screen, no scrolling, no jumping.** A game fills the screen and its parts stay where they are. What leaves falls, slides or shrinks away. It never lingers half see-through.

**Big screens get used.** No phone in the middle of a black page. Photos fill the width, each game has its own wide layout, and what is left takes its colour from the photos, far out of focus. The arrow keys and numbers work too.

**Room for a face.** Streamers sit on top of the picture, so games keep a margin, and the camera button in a game frees the right, the left or, on a phone, the bottom. Posts can leave the bottom free too. Sizes inside a game are in `cqw` and `cqh`, so they follow whatever room is left.

**One or the other.** `/vs/a-vs-b` and `/who/name` exist for everyone in our own sets. The winner of a vote stays and meets the next one. Search engines see a page once 20 people voted on it, so it has something to say.

**The logo is always there.** At the top of every game, post and share picture, with zuzupick.com below. The address people read is `HOME` in `web/lib/site.ts`. Links use wherever the site runs.

**Everything moves.** Nothing just appears or vanishes. Things that change place slide there. Movement is quick, 0.3 to 0.6 seconds, and never makes a fast player wait.

**Choices pay off.** A pick gets sparks, a sound and a small buzz. A streak, a last dollar or a final gets more, and finishing gets confetti. The bigger the moment, the bigger the effect, so small ones stay small.

**Colour is for meaning.** Pink `#FF3D7F` is the main button. Tiers are coral, orange, yellow, green and blue. Gold `#FFC53D` is winning.

**You can change your mind.** Tap to place, tap or drag to move. Buttons sit on or under what they're about, never off to the side.

**Several photos of one.** Dots under the name, swipe to see them. The one you left it on stays.

**Words.** Short, spoken, a bit cheeky. Say what happened, never "Oops". Nunito, heavy.

**Sound.** Files are in `shared/sounds`, made by `shared/make-sounds.py`.

**Videos** are drawn by `web/lib/film.ts` and packed by `web/lib/render.ts`. They should look like a person made them: one still picture, big plain text, no sound, because the song gets picked in TikTok. Rounds, an intro and an outro are options. Credits are on the list's page, which the caption links to.

## Pages about somebody, and about two of them

- What we write ourselves is in `web/content`: `people.ts` for biographies, `duels.ts` for articles about a pair. Whoever isn't there yet gets the start of their Wikipedia article, named and linked, and pairs get a text made out of the facts.
- `web/lib/facts.json` has the facts, from Wikidata. A birthday that didn't match the Wikipedia article was corrected or left out.
- Numbers only show once enough people voted. `?demo=1` behind any `/who/` or `/vs/` address fills the page with made-up ones, says so, saves no votes and stays out of search engines.

## Photos

- Our own have `at` (where the face is) and `fit` (how wide a crop may get before it cuts into it). In a box wider than that, the photo stays in the middle on a blurred copy of itself.
- Somebody's own photos are never cropped in a game, a share picture or a video.
