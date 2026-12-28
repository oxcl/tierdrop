/** Articles about two against each other. The key is the end of the page's address: whoever comes first in the alphabet comes first.
 * Written like the ones in people.ts. Pairs without one get a text made out of what's known about both. */
export type Post = { title: string; text: string; /** When it was written or last changed. */ date: string };

export const DUELS: Record<string, Post> = {
  "margot-robbie-vs-zendaya": {
    title: "Barbie or Rue: who's the bigger star?", date: "2026-12-28",
    text: `They have both been on every poster of the last ten years, and still they got there on opposite roads. Zendaya grew up on Disney Channel. Margot Robbie learned the job in *Neighbours*, an Australian soap, and then flew to Hollywood without knowing whether it would work.

## The one role
For Zendaya it's Rue in *Euphoria*. It's uncomfortable to watch, and it won her two Emmys. For Robbie it depends on whom you ask: Harley Quinn if you like comics, Tonya Harding if you like the Oscars, and Barbie if you were alive in 2023.

## Awards
Zendaya has two Emmys and a Golden Globe. Robbie has three Oscar nominations, two for acting and one for producing *Barbie*. Neither has an Oscar yet, so that race is still open.

## Who's in charge
This is where Robbie pulls ahead. Her company LuckyChap made *Promising Young Woman*, *Saltburn* and *Barbie*. Zendaya's answer is range: she sings, she dances, and nobody else was named Fashion Icon of the year this young.

## So?
If you want someone who disappears into a part, take Robbie. If you want someone you can't look away from, take Zendaya. There are no wrong answers, but there's a vote above.`,
  },
  "sydney-sweeney-vs-zendaya": {
    title: "The Euphoria question: Cassie or Rue?", date: "2026-12-28",
    text: `Same school, same hallway, completely different problems. *Euphoria* made both of them famous to people who had never watched Disney Channel or *The Handmaid's Tale*, and the internet has compared them ever since.

## In the show
Zendaya's Rue tells the story, so everything goes through her. It won her two Emmys. Sweeney's Cassie starts as a side character and turns into the person that every episode ends up being about. It got her an Emmy nomination in 2022, the same year as one for *The White Lotus*.

## Outside of it
Zendaya went big: *Dune*, *Spider-Man*, *The Odyssey*. Sweeney went everywhere: a romantic comedy, a nun in a horror film, a boxer in *Christy*, and *The Housemaid*. She produced several of those with her own company.

## Style
Zendaya has a CFDA Fashion Icon award. Sweeney has advertising campaigns that the whole internet argues about. Both of them know exactly what they're doing.

## So?
Rue would tell you not to choose. Cassie would cry if you didn't choose her.`,
  },
  "anya-taylor-joy-vs-jenna-ortega": {
    title: "The big eyes final", date: "2026-12-28",
    text: `Two actresses who can scare you without moving. One of them made the world play chess, the other one made it dance like a corpse.

## Horror first
Anya Taylor-Joy began with *The Witch* and *Split*. Jenna Ortega had her year in 2022 with *Scream* and *X*. If you need someone to survive until the credits, both have the training.

## The Netflix year
*The Queen's Gambit* gave Taylor-Joy a Golden Globe in 2021. *Wednesday* gave Ortega nominations for a Golden Globe and an Emmy, and a character people still dress up as.

## Everything else
Taylor-Joy has the bigger films: *Furiosa*, *Dune* and the voice of Princess Peach. Ortega is six years younger and has been working since she was nine.

## So?
Beth would think ten moves ahead. Wednesday would have poisoned the board.`,
  },
  "jennie-vs-lisa": {
    title: "Blackpink's oldest argument", date: "2026-12-28",
    text: `Ask four Blackpink fans and you get five answers. Jennie and Lisa started on the same day in August 2016, in the same group, and since then both have built a career that would be enough without it.

## Going solo
Jennie was first. "Solo" came out in 2018, and its video was the first by a Korean female soloist to reach a billion views on YouTube. Lisa followed in 2021 with "Lalisa" and "Money", the first song by a K-pop soloist with a billion streams on Spotify.

## The albums
Both released their first full album in 2025, and both went into the American top ten: *Ruby* and *Alter Ego*. Jennie's sold a million copies and had a number one in South Korea with "Like Jennie".

## On screen
Jennie acted in *The Idol*, Lisa in *The White Lotus*.

## On Instagram
Jennie is the most-followed Korean. Lisa is Thai, and the most-followed K-pop artist. Yes, that's one point each.

## So?
If you came for the stage, it's hard to look past Lisa. If you came for the songs, or for the look on her face, it's Jennie. And if your answer is [Rosé](/who/rose), there's [another page](/vs/jennie-vs-rose) for you.`,
  },
  "billie-eilish-vs-taylor-swift": {
    title: "The whisper against the stadium", date: "2026-12-28",
    text: `One fills stadiums for three hours a night. The other one made the whole world lean in to hear her. They're the two songwriters of their time, twelve years apart.

## Numbers
On size it's Swift, and it isn't close. The Eras Tour is the highest-grossing tour of all time, and eight of her albums have each sold more than a million copies in one week in the US.

## Trophies
Eilish has two Oscars, and nobody has ever won two at a younger age. She also won all four main Grammys in one night. Swift was *Time*'s Person of the Year.

## The songs
Swift tells you what happened, with names if necessary. Eilish tells you how it felt, and her brother Finneas builds the room around it. "Birds of a Feather" is the most-streamed solo song by a woman on Spotify. "All Too Well" is ten minutes long and went to number one anyway.

## So?
For singing in the car with everyone you know: Swift. For lying on the floor in the dark: Eilish. Most people need both, but you only get one vote.`,
  },
  "ana-de-armas-vs-scarlett-johansson": {
    title: "The spy and the scene-stealer", date: "2026-12-28",
    text: `Both have fought in an evening dress, and both looked as if it was easy. After that they have less in common than you'd think.

## The long way and the short way
Scarlett Johansson has been making films since 1994. Ana de Armas started in Cuba, became a star in Spain and then began again from zero in Los Angeles, in a new language.

## Action
Johansson was Black Widow in eight films. De Armas needed only one part of *No Time to Die* to steal it, and then got a whole film for herself with *Ballerina*.

## Drama
Johansson was nominated for two Oscars in the same year, for *Marriage Story* and *Jojo Rabbit*. De Armas has one nomination, for playing Marilyn Monroe in *Blonde*, and it was the first ever for a Cuban in that category.

## A strange coincidence
Both have played somebody who isn't really there and whom a lonely man falls in love with. Johansson was the voice in *Her*, de Armas the hologram in *Blade Runner 2049*.

## So?
Experience or surprise. The vote is above.`,
  },
};
