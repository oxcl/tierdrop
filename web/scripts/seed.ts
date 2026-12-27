// Starter lists for an empty site. Run once against a running server: ADMIN_TOKEN=... npm run seed (SEED_URL to change the address).
// With the admin token the lists also go into the daily rotation.
const url = process.env.SEED_URL ?? "http://localhost:3000";
const call = async (path: string, token: string, body: unknown, method = "POST") => {
  const res = await fetch(`${url}/api${path}`, {
    method, headers: { "content-type": "application/json", "x-tierdrop-app": "1", authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<any>;
};
const LISTS: Record<string, string> = {
  "Best pizza toppings": "🍍 Pineapple|🍄 Mushrooms|🥓 Bacon|🫒 Olives|🌶️ Jalapeños|🧅 Onions|🍅 Fresh tomato|🧀 Extra cheese|🐟 Anchovies|🌽 Sweetcorn",
  "Which superpower would you pick?": "🫥 Invisibility|🕊️ Flying|⏪ Time travel|🧠 Mind reading|💪 Super strength|🌀 Teleporting|🔥 Fire hands|🐾 Talking to animals",
  "Ultimate snack showdown": "🍿 Popcorn|🍫 Chocolate|🍟 Fries|🥨 Pretzels|🍪 Cookies|🍩 Donuts|🥜 Peanuts|🍦 Ice cream|🧇 Waffles|🍎 Apple|🧁 Cupcakes|🍇 Grapes",
  "Best season (and other vibes)": "🌸 Spring|☀️ Summer|🍂 Autumn|❄️ Winter|🌧️ Rainy Sunday|🌅 Golden hour",
  "Pets, ranked": "🐶 Dog|🐱 Cat|🐹 Hamster|🐰 Rabbit|🦜 Parrot|🐠 Fish|🐢 Turtle|🦎 Lizard|🐍 Snake",
  "Worst household chore": "🍽️ Dishes|🧺 Laundry|🚽 Cleaning the toilet|🧹 Vacuuming|🗑️ Taking out the trash|👔 Ironing|🪟 Washing windows|🛏️ Changing the duvet",
  "Hot drink battle": "☕ Coffee|🍵 Green tea|🫖 Black tea|🍫 Hot chocolate|🧉 Mate|🥛 Warm milk",
  "Dream holiday": "🏖️ Beach|🏔️ Mountains|🏙️ Big city|🏕️ Camping|🚢 Cruise|🛤️ Train trip|🏝️ Desert island|🎢 Theme parks|🏛️ Old ruins|🎿 Skiing",
  "Which animal would win a talent show?": "🦜 Parrot|🐙 Octopus|🦭 Seal|🐒 Monkey|🐘 Elephant|🐧 Penguin|🦊 Fox|🐐 Goat|🦚 Peacock",
  "Best breakfast": "🥞 Pancakes|🥐 Croissant|🍳 Fried eggs|🥣 Cereal|🥓 Bacon|🥯 Bagel|🍓 Fruit|🧇 Waffles|🍕 Cold pizza",
  "Fruit, settled once and for all": "🥭 Mango|🍓 Strawberry|🍌 Banana|🍉 Watermelon|🍍 Pineapple|🍇 Grapes|🍒 Cherries|🍑 Peach|🥝 Kiwi|🍐 Pear|🍊 Orange|🥥 Coconut",
  "Street food world cup": "🌮 Tacos|🍜 Ramen|🥙 Kebab|🌭 Hot dog|🧆 Falafel|🥟 Dumplings|🍢 Skewers|🍔 Burger|🫔 Tamales|🍕 Pizza slice",
  "Zombie apocalypse weapon": "🪓 Axe|🏏 Cricket bat|🍳 Frying pan|🏹 Bow and arrow|🔨 Hammer|🎸 Guitar|🛹 Skateboard|🪃 Boomerang",
  "Most annoying thing": "🐌 Slow internet|🦟 Mosquito at 3am|🔋 One percent battery|🧦 Wet socks|⏰ Monday alarm|🚗 Traffic|📞 Unknown caller|🍿 Loud chewing",
  "Best party guest": "🧛 Vampire|🤖 Robot|👽 Alien|🧙 Wizard|👻 Ghost|🧜 Mermaid|🤠 Cowboy|🥷 Ninja|🤡 Clown",
  "Sports to watch": "⚽ Football|🏀 Basketball|🎾 Tennis|🏎️ Formula 1|🏉 Rugby|🏒 Ice hockey|🥊 Boxing|🏊 Swimming|🎿 Skiing|🎳 Bowling",
  "Dessert royal rumble": "🍰 Cheesecake|🍨 Ice cream|🍮 Flan|🥧 Apple pie|🍩 Donut|🍪 Cookie|🧁 Cupcake|🍫 Brownie|🍭 Candy floss",
  "How to spend a free day": "🎮 Video games|📚 Reading|🛌 Sleeping in|🏖️ Beach|🛍️ Shopping|🥾 Hiking|🍿 Movie marathon|🧑‍🍳 Cooking|🎨 Painting",
  "Instruments, by coolness": "🎸 Electric guitar|🥁 Drums|🎹 Piano|🎻 Violin|🎷 Saxophone|🎺 Trumpet|🪕 Banjo|🪗 Accordion",
  "Emoji you can't live without": "😂 Crying laughing|💀 Skull|🔥 Fire|❤️ Red heart|👀 Eyes|🙏 Thank you|🫠 Melting|😭 Sobbing|✨ Sparkles|🤡 Clown",
  "Ways to get around": "🚲 Bicycle|🚄 Fast train|🛴 Scooter|🚗 Car|🚁 Helicopter|⛵ Sailboat|🛹 Skateboard|🐎 Horse|🎈 Hot air balloon",
  "Dinosaur or not, who'd you ride?": "🦖 T. rex|🦕 Long neck|🐉 Dragon|🦄 Unicorn|🐋 Whale|🐪 Camel|🦒 Giraffe|🐊 Crocodile",
  "Comfort food": "🍝 Pasta|🍲 Soup|🍟 Fries|🧀 Grilled cheese|🍜 Noodles|🍛 Curry|🥔 Mashed potato|🍚 Rice pudding|🍗 Fried chicken",
  "Weather you'd choose forever": "☀️ Blazing sun|🌧️ Gentle rain|❄️ Snow|⛈️ Thunderstorms|🌫️ Fog|🌈 Rainbows|🍃 Breezy",
  "Vegetables deserve a ranking too": "🥕 Carrot|🥦 Broccoli|🌽 Corn|🥔 Potato|🍆 Aubergine|🥒 Cucumber|🫑 Pepper|🍅 Tomato, allegedly|🥬 Lettuce|🧄 Garlic",
  "Job you wanted as a kid": "🚀 Astronaut|🚒 Firefighter|🎤 Pop star|🕵️ Spy|🧑‍🔬 Scientist|⚽ Footballer|🐼 Zookeeper|🍦 Ice cream seller",
};
let token = "";
for (const [k, [title, raw]] of Object.entries(LISTS).entries()) {
  // A new account every 15 lists, to stay under the daily limit.
  if (k % 15 === 0) {
    token = (await call("/session", "", {})).token;
    await call("/me", token, { name: "Tierdrop" }, "PATCH");
  }
  const items = raw.split("|").map((x) => ({ emoji: x.slice(0, x.indexOf(" ")), name: x.slice(x.indexOf(" ") + 1) }));
  const { id } = await call("/lists", token, { title, items, games: ["duel", "tug", "best", "slot", "tier", "king", "blitz", "blind"] });
  if (process.env.ADMIN_TOKEN) await call("/admin/moderate", process.env.ADMIN_TOKEN, { action: "feature", id });
  console.log(id, title);
}
export {};
