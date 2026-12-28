/** What we wrote about people ourselves. The key is what their page is called. Everybody else gets the start of their Wikipedia article.
 * text: ## for a heading, **bold**, [a link](/who/zendaya) and an empty line between paragraphs. Only things a source says; facts.json has the dates.
 * why: what to say when they face somebody. known: what everybody knows them from. */
export type Bio = { text: string; why: string; known: string[] };

export const PEOPLE: Record<string, Bio> = {
  "zendaya": {
    known: ["Euphoria", "Dune", "Spider-Man", "Challengers"],
    why: "Two Emmys for Euphoria, the Dune trilogy, three Spider-Man sequels and a CFDA Fashion Icon award. Hardly anyone else is this big on a red carpet and on a film set at the same time.",
    text: `Zendaya went from Disney Channel to the most wanted lead in Hollywood in under ten years. She was born in Oakland, California, as Zendaya Maree Stoermer Coleman, and got famous as a teenager in the sitcoms *Shake It Up* and *K.C. Undercover*.

## The role that changed everything
In 2019 she became Rue Bennett in HBO's *Euphoria*, a teenager fighting her addiction. It won her two Emmys for best lead actress in a drama, and made her the youngest person ever to get that award.

## Big films, all at once
She has been Michelle Jones in the *Spider-Man* films since *Homecoming* in 2017, sang with [Zac Efron](/who/zac-efron) in *The Greatest Showman* and crossed the desert in *Dune* with [Timothée Chalamet](/who/timothee-chalamet). In between came smaller, sharper films such as *Malcolm & Marie* and the tennis love triangle *Challengers*.

## Music and fashion
Before all that she was a singer: "Replay" from her 2013 debut went multi-platinum, and so did "Rewrite the Stars". In 2021 she was the youngest person to be named Fashion Icon at the CFDA awards.`,
  },
  "margot-robbie": {
    known: ["Barbie", "Harley Quinn", "The Wolf of Wall Street", "I, Tonya"],
    why: "Barbie, Harley Quinn and Tonya Harding are three completely different people, and she was all of them. She also produces, so half of the films you like may be hers anyway.",
    text: `Margot Robbie grew up in Queensland, Australia, and started out in the soap *Neighbours*, where she stayed from 2008 to 2011. Then she packed up for the United States.

## The breakthrough
After the short-lived series *Pan Am* came Martin Scorsese's *The Wolf of Wall Street* in 2013, next to [Leonardo DiCaprio](/who/leonardo-dicaprio). From there it went fast: *Focus*, *The Legend of Tarzan* and Harley Quinn, whom she played in three films.

## The serious side
She was nominated for an Oscar as figure skater Tonya Harding in *I, Tonya* and again for *Bombshell*. She has been Elizabeth I, Sharon Tate in *Once Upon a Time in Hollywood* and, in 2026, Catherine Earnshaw in *Wuthering Heights*.

## The boss
In 2014 she started the production company LuckyChap with Tom Ackerley, whom she later married. It made *Promising Young Woman*, *Saltburn* and *Barbie*, which got her a third Oscar nomination, this time as a producer.`,
  },
  "ana-de-armas": {
    known: ["Knives Out", "Blade Runner 2049", "No Time to Die", "Ballerina"],
    why: "A few minutes as Paloma in No Time to Die were enough for people to ask for a film of her own. Then she got one, inside the world of John Wick.",
    text: `Ana de Armas was born in Havana and had her first leading role in Cuba in 2006. At 18 she moved to Madrid, where the mystery series *El Internado* made her a star in Spain.

## Starting over in Los Angeles
In Hollywood she began again with English-speaking parts in *Knock Knock* and *War Dogs*. Then she was Joi, the hologram in *Blade Runner 2049* with [Ryan Gosling](/who/ryan-gosling), and nurse Marta in *Knives Out*, the one person in the house you wanted to win. That one brought her a Golden Globe nomination.

## From Bond to Marilyn
In 2021 she was Paloma in *No Time to Die*. A year later she played Marilyn Monroe in *Blonde* and became the first Cuban nominated for the Oscar for best actress. In 2025 she led *Ballerina*, an action film from the world of *John Wick*.`,
  },
  "scarlett-johansson": {
    known: ["Black Widow", "Lost in Translation", "Marriage Story", "Her"],
    why: "Eight films as Black Widow, two Oscar nominations in the same year and a Tony. In Her she didn't even need to be on screen.",
    text: `Scarlett Johansson has been acting since she was a child in New York. Her first film was *North* in 1994, and by *The Horse Whisperer* and *Ghost World* everyone knew that she would stay.

## 2003
At the end of her teens she made *Lost in Translation* and *Girl with a Pearl Earring* in the same year. The first one won her a BAFTA.

## Black Widow
From *Iron Man 2* in 2010 to a film of her own in 2021 she was Natasha Romanoff in eight Marvel films. Films with her in the lead have made more than 15 billion dollars, which puts her among the highest-grossing actors in history. She was the world's best-paid actress in 2018, 2019 and 2025.

## Everything else
She was a voice in *Her*, an alien in *Under the Skin* and unstoppable in *Lucy*. In 2020 she was up for two Oscars at once, for *Marriage Story* and *Jojo Rabbit*. She also has a Tony for her work on Broadway and has released two albums.`,
  },
  "sydney-sweeney": {
    known: ["Euphoria", "The White Lotus", "Anyone but You", "The Housemaid"],
    why: "Cassie in Euphoria, a hit romantic comedy and a boxing drama, all in a few years. And she's the producer of several of them.",
    text: `Sydney Sweeney is from Spokane, Washington, and moved to Los Angeles at 13 to become an actress. For years that meant small parts.

## 2018 and after
Then *Everything Sucks!*, *The Handmaid's Tale* and *Sharp Objects* all came out in one year. In 2019 she became Cassie Howard in *Euphoria*, next to [Zendaya](/who/zendaya), and in 2021 the terrifying student Olivia in *The White Lotus*. Both got her an Emmy nomination in the same year.

## On the big screen
*Anyone but You* was a hit in 2023, the same year critics praised her in *Reality*. The horror film *Immaculate* followed, then the boxer Christy Martin in *Christy*, and *The Housemaid*, another box office hit.

## Her own company
She started Fifty-Fifty Films in 2020. She produced *Immaculate* and *Christy* herself.`,
  },
  "gal-gadot": {
    known: ["Wonder Woman", "Fast & Furious", "Red Notice"],
    why: "For a whole generation she simply is Wonder Woman. Before that she was Miss Israel and part of the Fast & Furious crew.",
    text: `Gal Gadot grew up in Rosh HaAyin in Israel and won Miss Israel in 2004. After two years of military service she worked as a model.

## Fast cars first
Her first film was *Fast & Furious* in 2009, as Gisele. She came back for several of the sequels.

## Wonder Woman
In 2016 she appeared as Wonder Woman in *Batman v Superman*. A year later she had her own film, and it was a huge hit. She played the part until 2023.

## Since then
*Red Notice*, *Death on the Nile* and *Heart of Stone* followed, and in 2025 the Evil Queen in *Snow White*. That year she became the first Israeli actor with a star on the Hollywood Walk of Fame.`,
  },
  "emma-watson": {
    known: ["Harry Potter", "Beauty and the Beast", "Little Women"],
    why: "Hermione. That would be enough, but there's also Belle, Meg March, a degree from Brown and a speech or two for UN Women.",
    text: `Emma Watson was born in Paris and grew up in England. She had only ever been in school plays when she got the part of Hermione Granger, and she played it through all eight *Harry Potter* films.

## After Hogwarts
She chose carefully: Sam in *The Perks of Being a Wallflower*, a teenage burglar in Sofia Coppola's *The Bling Ring*, Belle in *Beauty and the Beast* and Meg in Greta Gerwig's *Little Women*, together with [Timothée Chalamet](/who/timothee-chalamet).

## More than films
Between films she studied, and finished a degree in English literature at Brown University in 2014. The same year she became a Goodwill Ambassador for UN Women and helped to launch HeForShe. She has also sat on the board of the fashion group Kering.`,
  },
  "jenna-ortega": {
    known: ["Wednesday", "Scream", "Beetlejuice Beetlejuice", "X"],
    why: "She doesn't need to smile, or to blink. Wednesday made her a star, and horror fans had already claimed her before that.",
    text: `Jenna Ortega is from the desert in California and has been working since she was nine, first in commercials. As a child she was the young Jane in *Jane the Virgin* and the lead in Disney's *Stuck in the Middle*.

## Scream queen
She moved on to darker things with *You* and *The Babysitter: Killer Queen*. In 2022 came *Scream* and *X*, and the title nobody has taken from her since: Gen Z's scream queen.

## Wednesday
Later that year she was Wednesday Addams in Netflix's *Wednesday*. She was nominated for a Golden Globe and an Emmy for it.

## Since then
She was in *Beetlejuice Beetlejuice* with [Monica Bellucci](/who/monica-bellucci), in *Hurry Up Tomorrow* with [The Weeknd](/who/the-weeknd), and played an android in *Klara and the Sun*.`,
  },
  "dua-lipa": {
    known: ["Levitating", "New Rules", "Don't Start Now", "Houdini"],
    why: "Future Nostalgia got everyone dancing in their kitchen. Seven Brit Awards and three Grammys say that it wasn't luck.",
    text: `Dua Lipa was born in London and signed with a big label in 2014. Three years later "New Rules" was number one in the UK, and everyone knew not to pick up the phone.

## One kiss was all it took
"One Kiss" with Calvin Harris was the best-selling song of 2018 in the UK. In 2019 she won the Grammy for best new artist.

## Future Nostalgia
Her second album came out in 2020 and turned kitchens into discos: "Don't Start Now", "Physical", "Break My Heart" and "Levitating", which was the biggest song of 2021 in the US. The album won a Grammy and the Brit Award for album of the year.

## Since then
She had number ones with Elton John and with "Dance the Night" from *Barbie*, where she's also a mermaid. *Radical Optimism* went straight to number one in the UK in 2024.`,
  },
  "rihanna": {
    known: ["Umbrella", "Diamonds", "We Found Love", "Work"],
    why: "Fourteen number ones in the US, more than 250 million records and an actual title: National Hero of Barbados. No new album since 2016, and people still wait.",
    text: `Robyn Rihanna Fenty is from Saint Michael in Barbados. Her first single, "Pon de Replay", went to number two in the US in 2005. She was 17.

## Good girl gone bad
With "Umbrella" in 2007 she became one of the biggest stars in the world. After that she put out an album nearly every year, and with them "Rude Boy", "Only Girl (In the World)", "We Found Love" and "Diamonds". She has had fourteen number ones in the US and nine Grammys.

## Anti, and then silence
*Anti* came out in 2016, with "Work". It's still her latest album.

## Business
Since then she has mostly been building companies, and became the first female musician to be a billionaire. In 2021 her country declared her a National Hero.`,
  },
  "deepika-padukone": {
    known: ["Om Shanti Om", "Padmaavat", "Piku", "Pathaan"],
    why: "One of India's best-paid actresses, and nearly a professional badminton player. Few people can carry a period drama and an action film like this.",
    text: `Deepika Padukone was born in Copenhagen and grew up in Bangalore. Her father is the badminton player Prakash Padukone, and she played in national championships herself before she became a model.

## Straight to the top
Her first Bollywood film, *Om Shanti Om* in 2007, put her next to Shah Rukh Khan in a double role. It won her the Filmfare Award for best female debut.

## The great roles
*Cocktail* was the turning point in 2012. *Ram-Leela* and *Piku* both won her the Filmfare Award for best actress, and *Bajirao Mastani* and *Padmaavat* are among the most splendid films that Bollywood has made. More recently she was in the action hits *Pathaan*, *Fighter* and *Kalki 2898 AD*.

## Speaking up
She founded the Live Love Laugh Foundation, which works for mental health in India, and received the World Economic Forum's Crystal Award for it in 2018.`,
  },
  "monica-bellucci": {
    known: ["Malèna", "The Matrix Reloaded", "Spectre", "The Passion of the Christ"],
    why: "At 50 she was the oldest Bond girl in the history of the series, and nobody asked why. She has filled cinemas in Italian, French and English.",
    text: `Monica Bellucci is from Città di Castello in Umbria. She was a model for Elite and for Dolce & Gabbana before she acted, and one of Dracula's brides in *Bram Stoker's Dracula* in 1992.

## Malèna
*The Apartment* got her a César nomination in 1996. In 2000 she was Malèna, the woman a whole Sicilian town stares at, and from then on the whole world knew her.

## Every kind of film
*Brotherhood of the Wolf*, Cleopatra in *Asterix & Obelix*, Persephone in two *Matrix* films, Mary Magdalene in *The Passion of the Christ*: she has never stayed with one language or one kind of story.

## Still going
In 2015 she was in the Bond film *Spectre*, at 50. In 2019 she stood on a stage for the first time, as Maria Callas, and in 2024 she was in *Beetlejuice Beetlejuice* with [Jenna Ortega](/who/jenna-ortega).`,
  },
  "megan-fox": {
    known: ["Transformers", "Jennifer's Body", "New Girl"],
    why: "Transformers put her on every wall in 2007. Jennifer's Body is the one people quote today.",
    text: `Megan Fox was born in Oak Ridge, Tennessee. Her first film was *Holiday in the Sun* in 2001, and from 2004 she was in the sitcom *Hope & Faith*.

## Transformers
In 2007 she was Mikaela Banes in *Transformers*, and overnight one of the most famous faces on earth. The sequel followed in 2009.

## Jennifer's Body
The same year she played the title role in the horror comedy *Jennifer's Body*, as a cheerleader with an appetite for boys.

## Later
She was April O'Neil in two *Teenage Mutant Ninja Turtles* films and joined *New Girl* for two seasons. She has four Teen Choice Awards and two Scream Awards.`,
  },
  "natalie-portman": {
    known: ["Black Swan", "Star Wars", "Léon", "Thor"],
    why: "Queen Amidala, a ballerina losing her mind, Jackie Kennedy and a degree from Harvard. She has an Oscar at home, too.",
    text: `Natalie Portman was born in Jerusalem and came to the United States when she was three. At 13 she was in *Léon: The Professional*, next to Jean Reno.

## A galaxy far away
In 1999 she became Padmé Amidala in *Star Wars*. She made three of those films, and got a degree in psychology from Harvard along the way.

## Black Swan
*Closer* won her a Golden Globe, and *V for Vendetta* cost her her hair. In 2010 she was the ballerina in *Black Swan* and won the Oscar for best actress. *Jackie* brought her a third nomination.

## Thor, and her own films
She was Jane Foster in three *Thor* films with [Chris Hemsworth](/who/chris-hemsworth). She also directs, and started the production company MountainA, which made *May December*.`,
  },
  "taylor-swift": {
    known: ["The Eras Tour", "Love Story", "1989", "Anti-Hero"],
    why: "The Eras Tour made more money than any other tour, ever. She has written a song for every feeling you've had, and probably for this vote.",
    text: `Taylor Swift was born in Pennsylvania in 1989 and began as a country singer. "Love Story" and "You Belong with Me" from *Fearless* made her a star far beyond Nashville.

## From country to pop
With *Red* and *1989* she changed over to pop: "Shake It Off", "Blank Space", "Bad Blood". *Reputation* was darker, *Lover* brighter, and in 2020 she surprised everyone with two quiet folk albums, *Folklore* and *Evermore*.

## Her own songs, again
She recorded four of her first six albums once more after a dispute with her old label. A ten-minute "All Too Well" went to number one.

## Eras
The Eras Tour of 2023 and 2024 is the highest-grossing tour of all time, and its film is the highest-grossing concert film. *Time* made her its Person of the Year in 2023. She's the wealthiest female musician there is.`,
  },
  "billie-eilish": {
    known: ["Bad Guy", "Birds of a Feather", "What Was I Made For?", "Ocean Eyes"],
    why: "Two Oscars before most people finish university. She whispers, and stadiums go quiet.",
    text: `Billie Eilish is from Los Angeles. In 2015 she put "Ocean Eyes" online, a song that her brother Finneas had written. She was 13.

## Bad Guy
Her first album, *When We All Fall Asleep, Where Do We Go?*, came out in 2019 and went to number one in the US and the UK. "Bad Guy" was everywhere. At the next Grammys she won all four main awards in one night, the first woman to do that.

## Two Oscars
She won the first one for "No Time to Die" and the second for "What Was I Made For?" from *Barbie*. Nobody younger has ever won two.

## Hit Me Hard and Soft
Her third album came out in 2024. "Birds of a Feather" from it became the most-streamed solo song by a woman on Spotify. She has ten Grammys now.`,
  },
  "jisoo": {
    known: ["Blackpink", "Flower", "Snowdrop"],
    why: "The calm one in Blackpink, until she sold over a million copies of her first solo album. She can act as well.",
    text: `Kim Ji-soo is the oldest member of Blackpink, which started in August 2016 and became one of the best-selling girl groups of all time. The others are [Jennie](/who/jennie), [Lisa](/who/lisa) and [Rosé](/who/rose).

## Flower
In March 2023 she released *Me*, the first album by a Korean female soloist to sell more than a million copies. "Flower" went to number two in the world.

## Her own label
She founded Blissoo in 2024. *Amortage* came out a year later, with "Earthquake".

## Acting
She had her first leading role in *Snowdrop* and has since been in *Newtopia* and *Boyfriend on Demand*. She's also a global ambassador for Dior and Cartier.`,
  },
  "lisa": {
    known: ["Blackpink", "Money", "Rockstar", "The White Lotus"],
    why: "Watch any dance practice and you'll see why. \"Money\" was the first song by a K-pop soloist with a billion streams on Spotify.",
    text: `Lalisa Manobal is from Buriram in Thailand. She's the rapper and dancer in Blackpink, with [Jennie](/who/jennie), [Jisoo](/who/jisoo) and [Rosé](/who/rose), since the group started in August 2016.

## Lalisa and Money
Her first solo record in 2021 sold more than 500,000 copies in South Korea in a week, which no woman had done before. "Money" went on to a billion streams on Spotify, the first song by a K-pop soloist to get there.

## On her own
In 2024 she started her company Lloud. "Rockstar" came first, then her album *Alter Ego* in 2025, which went into the top ten in the US.

## The White Lotus
She acted for the first time in the third season of *The White Lotus*, which is set in Thailand. No K-pop artist has more followers on Instagram.`,
  },
  "jennie": {
    known: ["Blackpink", "Solo", "Mantra", "Like Jennie"],
    why: "She has a song about how nobody is like her, and the charts agreed. First Blackpink member to go solo, too.",
    text: `Jennie Kim was born in South Korea, spent part of her childhood in New Zealand and joined YG Entertainment in 2010. Six years later she was on stage with Blackpink, next to [Jisoo](/who/jisoo), [Lisa](/who/lisa) and [Rosé](/who/rose).

## Solo
"Solo" came out in November 2018, and its video was the first by a Korean female soloist to pass a billion views on YouTube.

## Ruby
She started her label Odd Atelier in 2023. Her first album, *Ruby*, sold a million copies in 2025, with "Mantra" and "Like Jennie", a number one in South Korea. "Dracula" with Tame Impala then stayed in the American top ten longer than any other song by a Korean artist.

## Beyond music
She acted in *The Idol* with [The Weeknd](/who/the-weeknd), is an ambassador for Chanel and was on *Time*'s list of the 100 most influential people in 2026.`,
  },
  "anya-taylor-joy": {
    known: ["The Queen's Gambit", "Furiosa", "The Witch", "The Menu"],
    why: "She made the whole world buy chess boards. Then she raced a war rig through the desert in Furiosa.",
    text: `Anya Taylor-Joy was born in Miami. Her first big film was *The Witch* in 2015, and it was a lead. M. Night Shyamalan's *Split* and *Glass* followed.

## The Queen's Gambit
In 2020 she was Beth Harmon, the chess player who beats everybody except herself. The series won her a Golden Globe and brought chess back into living rooms everywhere.

## Never the same twice
She was Jane Austen's *Emma*, a singer in *Last Night in Soho*, a guest you worry about in *The Menu* and the voice of Princess Peach. In 2024 she led *Furiosa* with [Chris Hemsworth](/who/chris-hemsworth), and she's Alia in the *Dune* films, together with [Zendaya](/who/zendaya).

## On television
She was also in *Peaky Blinders* with [Cillian Murphy](/who/cillian-murphy), and leads the series *Lucky*.`,
  },
};
