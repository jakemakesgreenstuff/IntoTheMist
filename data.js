// ---------- DATA: change these to change the game ----------

// The ship's hold, seen from above: stern (back) on the left, bow (front) on the right.
// # is a usable square, . is not.
const HOLD = [
  ".##########...",
  "############..",
  "#############.",
  "##############",
  "#############.",
  "############..",
  ".##########...",
];

// How many squares along the edge of the hull one collision breaks.
const HIT_SIZE = 6;

// How many stops a smashed square can go unrepaired before it floods. After that, the water spreads
// FLOOD_SPREAD squares further at every stop. If the whole hold floods, the ship sinks.
const FLOOD_STOPS = 2;
const FLOOD_SPREAD = 3;
// With a Pump in the hold, holes take PUMP_DELAY stops longer to flood, and water spreads PUMP_SLOWS squares less far.
const PUMP_DELAY = 2;
const PUMP_SLOWS = 1;

// Every kind of item: its name, colour, shape, and the text shown when you hover over it.
// "fixed" items can't be moved once you have set sail, unless damage knocks them loose.
// "qualities" are the versions of an item, one for each of the AREAS. Which one you find depends on where
// you are. Everywhere else in this file, use the plain name, such as "Lamp". What each one does is in game.js.
// "counts" is the supply that an item counts as. "raw" food makes the crew unhappy, unless a Stove cooks it.
// "cooked" is what an item is called once it has been cooked.
// "picture" is its place on the sheet art/items.png, which has 8 pictures in each row: 0 to 7, then 8 to 15 and so on.
// That one is used ashore. "art" is what you see in the hold, which fills the shape exactly: its [column, row] on the
// sheet art/shapes.png, counted in squares. "cookedPicture" and "cookedArt" are the same for once it is cooked.
// "icon" is the emoji used for a supply at the top of the page.
// "repairs: true" means the item can mend the hull. It loses one square for each smashed square it mends.
const ITEMS = [
  { name: "Water",       color: "#4f8fa8", picture: 0, art: [13, 3], shape: ["##", "##", "##"], icon: "\u{1F4A7}",
    text: "Fresh barrel water. Yer crew drinks at least two squares each stop. Three dry stops and the voyage ends." },
  { name: "Planks",      color: "#a9794a", picture: 1, art: [4, 6], shape: ["####.", ".####"], repairs: true,
    text: "Sturdy timber. Each square patches one damaged hull square and stops it flooding. Might prove handy ashore too." },
  { name: "Lamp",        color: "#e0b04a", shape: ["##", "#."],
    text: "A steady flame against the dark. Opens the way into the mist, improves your odds in gloomy places, and may reveal hidden things ashore.",
    qualities: [
      { name: "Tin Lamp", color: "#e0b04a", picture: 5, art: [14, 6], text: "" },
      { name: "Storm Lamp", color: "#e6d08f", picture: 6, art: [9, 14], text: "Shows rocks hidden in fog." },
      { name: "Beacon Lamp", color: "#fff0b8", picture: 7, art: [11, 14], text: "Burns through any fog, and dims when trouble waits at a destination." },
    ] },
  { name: "Rope",        color: "#c2a878", picture: 47, art: [3, 3], shape: ["###", "###", "..#"],
    text: "Strong and well-tied. Lowers the risk of injury on far-off ground ashore, and deep under water." },
  { name: "Cannon",      color: "#7b858a", picture: 3, art: [9, 6], shape: ["#####", ".#.#."], fixed: true,
    text: "Heavy iron for heavy trouble. Improves your odds in a Ship Battle. Needs cannonballs to fire." },
  { name: "Chest",       color: "#b8653c", picture: 4, art: [4, 8], shape: ["####", "####"],
    text: "Locked tight. Someone with a talent for locks could open it and see what's inside." },
  { name: "Hook",        color: "#64a08a", shape: ["..#", "#.#", "###"],
    text: "Lets your crew haul themselves over rocky ground, and it's never used up.",
    qualities: [
      { name: "Iron Hook", color: "#64a08a", picture: 50, art: [0, 0], text: "Each rock is twice as risky as open ground." },
      { name: "Steel Grapple", color: "#93b7bf", picture: 12, art: [3, 0], text: "Rocks are no riskier than open ground." },
      { name: "Wraith Hook", color: "#b7a5e3", picture: 13, art: [6, 0], text: "Rocks are no riskier than open ground, and ravines can be hopped without Planks." },
    ] },
  { name: "Spyglass",    color: "#d3954f", shape: ["##..", "####"],
    text: "Peer through the mist. While it's in the hold, you can see what waits at each destination.",
    qualities: [
      { name: "Brass Spyglass", color: "#d3954f", picture: 8, art: [8, 8], text: "Shows roughly how dangerous it is." },
      { name: "Silver Spyglass", color: "#bcc7cd", picture: 9, art: [12, 8], text: "Shows roughly how dangerous it is, and what you might find." },
      { name: "Gold Spyglass", color: "#efc93f", picture: 10, art: [0, 9], text: "Shows exactly how dangerous it is, and what you might find." },
    ] },
  { name: "Cannonballs", color: "#5f6f86", picture: 51, art: [0, 11], shape: [".##", "###"],
    text: "Iron shot for a cannon. Useless alone, and one set is used up in each battle." },
  { name: "Pump",        color: "#c98b6b", picture: 52, art: [9, 0], shape: [".#.", ".#.", "###"],
    text: "While it's in the hold, damage takes longer to flood and the water spreads more slowly. It won't mend the hole, though. One is enough." },
  { name: "Hammock",     color: "#9fb36b", picture: 53, art: [6, 14], shape: ["#.#", "###"], fixed: true,
    text: "A place to sleep. Every sailor who needs one must have one, or you can't set sail." },
  { name: "Raw Chicken", color: "#e3b7a0", picture: 17, art: [13, 14], shape: [".#", "##"], counts: "Food", raw: true, cooked: "Cooked Chicken", cookedPicture: 24, cookedArt: [0, 15],
    text: "Cook it beside a Stove. Eaten raw, it makes the whole crew unhappy until the next stop." },
  { name: "Raw Pork",    color: "#e59aa0", picture: 62, art: [4, 10], shape: ["####", "#..#"], counts: "Food", raw: true, cooked: "Cooked Pork", cookedPicture: 25, cookedArt: [8, 10],
    text: "Cook it beside a Stove. Eaten raw, it makes the whole crew unhappy until the next stop." },
  { name: "Raw Goat",    color: "#d08d84", picture: 63, art: [12, 0], shape: ["#..", "###", "#.#"], counts: "Food", raw: true, cooked: "Goat Curry", cookedPicture: 26, cookedArt: [0, 3],
    text: "Cook it beside a Stove. Eaten raw, it makes the whole crew unhappy until the next stop." },
  { name: "Hops",        color: "#a4c24a", picture: 55, art: [15, 12], shape: ["#", "#"],
    text: "Fresh and bitter. With a Cask and some Water aboard, they can be brewed into Grog. It takes until the next stop, or a rest at anchor." },
  { name: "Cask",        color: "#8f6b45", picture: 21, art: [0, 13], shape: ["##.", "###"],
    text: "Brews Grog from Hops and 2 squares of Water, by the next stop or while you rest at anchor. It's never used up." },
  { name: "Grog",        color: "#e0a640", picture: 22, art: [15, 3], shape: ["#", "#"],
    text: "Share it out to make the whole crew happy until the end of the next stop, whatever is bothering them. That stop needs 2 squares less Water." },
  { name: "Stove",       color: "#a7a3b8", picture: 23, art: [15, 5], shape: ["#"], fixed: true,
    text: "Cooks any raw Food touching it, which takes one stop or a rest at anchor. Cooked food goes twice as far, and lifts the whole crew's mood." },
];

// Every kind of ordinary Food. They all feed the crew in the same way, one square at a time, so a bigger
// one lasts longer. Everywhere else in this file, "Food" means a random one of these. Raw meat isn't here:
// it is in ITEMS, because it needs a Stove. Add a new Food by adding a line, with a shape nothing else has.
const FOOD_ICON = "\u{1F356}";
const FOODS = [
  { name: "Salt Pork",     color: "#c9605a", picture: 27, art: [12, 12], shape: ["##.", ".##"], text: "Mostly salt. The pork is a rumour." },
  { name: "Hardtack",      color: "#d9b679", picture: 28, art: [10, 16], shape: ["###"], text: "A biscuit that has outlived three captains." },
  { name: "Limes",         color: "#a9c94f", picture: 29, art: [13, 16], shape: ["##"], text: "Keeps the scurvy off, and the faces sour." },
  { name: "Cheese",        color: "#f0c64a", picture: 30, art: [2, 16], shape: ["#.", "##"], text: "It was a different colour when you bought it." },
  { name: "Bananas",       color: "#efd95c", picture: 31, art: [2, 6], shape: ["#.", "##", "##"], text: "Unlucky aboard, so they say. Delicious, though." },
  { name: "Salt Cod",      color: "#a9bcc4", picture: 32, art: [6, 16], shape: ["####"], text: "Stiff as a plank, and nearly as tasty." },
  { name: "Coconuts",      color: "#a87c55", picture: 58, art: [9, 3], shape: ["#.", "##", ".#"], text: "Good eating, once somebody finds the hammer." },
  { name: "Turnips",       color: "#c79bc0", picture: 34, art: [3, 14], shape: ["###", ".#."], text: "Nobody asked for turnips." },
  { name: "Pineapple",     color: "#e8a83e", picture: 35, art: [0, 6], shape: [".#", "##", "##"], text: "Fit for a king. He'll be missing it by now." },
  { name: "Sausages",      color: "#b9614a", picture: 57, art: [12, 10], shape: ["##..", ".###"], text: "One long string. Don't ask what's in the middle." },
  { name: "Pickled Eggs",  color: "#d5d59a", picture: 59, art: [6, 3], shape: [".#.", "###", "###"], text: "The jar is older than the cook." },
  { name: "Mystery Pie",   color: "#cf9257", picture: 38, art: [3, 12], shape: ["###", "###"], text: "The mist isn't the only thing out here that nobody can explain." },
];
ITEMS.push(...FOODS.map(food => ({ ...food, counts: "Food", text: ` Food for the crew, who eat some at every stop.` })));

// Relics. They are all just called "Relic" in the hold until someone puts one on an altar. Then
// it leaves the hold, and its power lasts for the rest of the voyage. Each is only ever found once in a
// voyage. Everywhere else in this file, "Relic" means a random one that hasn't been found yet, or a
// Chest if there are none left. What each one does is in game.js, which goes by its name.
const RELIC_LOOK = { name: "Relic", color: "#8d6bb0", picture: 39, text: "Strange and old. Something about it feels wrong, as if it wants to be somewhere else." };
const RELICS = [
  { name: "Drowned Idol", icon: "\u{1F5FF}", art: [15, 0], shape: ["#", "#", "#"], power: "Floods spread more slowly." },
  { name: "Hollow Compass", icon: "\u{1F9ED}", art: [6, 12], shape: ["#..", "###"], power: "The exact danger of every place is clear, even without a Spyglass." },
  { name: "Black Pearl", icon: "\u26AB", art: [4, 16], shape: ["##", "##"], power: "Nobody aboard is ever unhappy, or lured by sirens." },
  { name: "Tide Tablet", icon: "\u{1F30A}", art: [11, 3], shape: [".#", "##", "#."], power: "The hold has grown by a few squares." },
  { name: "Whispering Bell", icon: "\u{1F514}", art: [9, 12], shape: [".#.", "###"], power: "The distance multiplier climbs half as fast again at every stop." },
];
ITEMS.push(...RELICS.map(relic => ({ ...relic, counts: "Relic", color: RELIC_LOOK.color, text: RELIC_LOOK.text })));
const IDOL_SLOWS = 1;    // how many squares less far floods spread each stop with the Drowned Idol
const BELL_BOOST = 1.5;  // how many times faster the score multiplier climbs with the Whispering Bell
// The hold with the Tide Tablet. It must cover every square of HOLD, and be the same size overall.
const GROWN_HOLD = [
  "############..",
  "############..",
  "#############.",
  "##############",
  "#############.",
  "############..",
  "############..",
];

// Who you can pick from at the start of a run, and how many you take.
// Each one needs a Hammock in the hold, unless they have "noHammock", so that many are added to the dock.
// "likes" is the item that makes them happy while it is in the hold.
// "savesFood" is the chance, as a percentage, that a stop uses up no Food. It is halved while they are hurt.
// The other abilities only work while they aren't hurt. The numbers are chances, as percentages.
// "picksLocks" means they can open a Chest in the hold.
// "savesPlanks" is the chance that repairing the hull doesn't use up the Planks.
// "findsCache" is the chance that they spot a cache of supplies when you land on an island.
// "savesShip" is the chance that they mend the whole hull when the ship is about to sink, once a voyage.
const CREW = [
  { name: "Marlow",  likes: "Spyglass", savesShip: 10, text: "Has sailed into the mist before. Won't discuss it." },
  { name: "Pip",     likes: "Cannon",   savesFood: 30, text: "Ship's cook, on a first voyage. Far too cheerful about it." },
  { name: "Sable",   likes: "Lamp",     noHammock: true, text: "Never seems to sleep." },
  { name: "Quill",   likes: "Lamp",     picksLocks: true, text: "Keeps a diary, and hides it." },
  { name: "Bracken", likes: "Hook",     savesPlanks: 15, text: "Can fix anything, slowly." },
  { name: "Wren",    likes: "Rope",     findsCache: 35, text: "Hears things before anyone else does." },
];
const CREW_SIZE = 3;
const CREW_MAX = 5;      // the most you can have after recruiting more on the way

// How many stops a hurt crew member takes to recover. Getting hurt again before then kills them.
const HURT_STOPS = 3;

// Each crew member's mood changes their risk on islands. Risk is multiplied by these numbers.
// Happy: healthy, with the item they like aboard. Unhappy: hurt, without it. Content: in between.
const MOOD_RISK = { Happy: 0.7, Content: 1, Unhappy: 1.5 };

// What can be inside a locked Chest, and the fewest and most items it can hold.
const CHEST_LOOT = ["Food", "Water", "Planks", "Rope", "Lamp", "Spyglass", "Hook", "Cannonballs", "Relic"];
const CHEST_ITEMS = [1, 2];

// What is in a cache of supplies on an island.
const CACHE = ["Cannonballs", "Planks", "Food"];

// How many squares of each supply the crew use per stop. They get hungrier the deeper they sail.
const HUNGER = [
  { fromStop: 1, uses: 2 },
  { fromStop: 4, uses: 4 },
  { fromStop: 8, uses: 6 },
];

// How many squares of ordinary Food one square of cooked food is worth. A cooked meal also lifts everyone's
// mood by one step until the next stop, from Unhappy to Content or from Content to Happy.
const COOKED_WORTH = 2;

// How many squares of Water it takes to brew Grog from Hops, and how many squares less Water the crew
// need at the stop after drinking it.
const BREW_WATER = 2;
const GROG_SAVING = 2;

// Dropping anchor to rest, instead of sailing to a new place. It uses this share of the Food and Water that the next stop
// would, rounded up, and heals the hurt as if they had made this many stops. The symbols are places on art/stops.png.
const REST = { share: 0.5, heals: 2 };
const REST_SYMBOL = 26, AREA_SYMBOL = 25;

// The crew use up some of each of these at every stop. After running out of one, they have
// GRACE_STOPS stops to find more before the run ends. Each supply is counted separately.
const GRACE_STOPS = 3;
const SUPPLIES = ["Food", "Water"];

// How a voyage is scored. The points are added up, then multiplied by the distance sailed. The
// multiplier starts at 1, and goes up at every stop by the "distance" of the area you are in.
const SCORE = {
  stop: 10,          // points for every stop
  danger: 3,         // points for each 1% chance of damage faced at a stop, whatever happens there
  chest: 1,          // points for an island chest or cache: its distance from the boat x the island's risk x this
  hurt: 2,           // those points are multiplied by this if the person who opens it is hurt
  curse: 200,        // points for trading with someone who curses you
  recruit: 50,       // points for each person who joins along the way
  relic: 50,         // points for each Relic in the hold at the end, or left on an altar
};
const BEST_RUNS = 10;  // how many voyages the leaderboard keeps

// Voyages played by Claude, for you to beat. They are always in the running for the leaderboard.
const RIVALS = [
  { score: 14560, stops: 27, crew: "Claude: Marlow, Pip, Wren", ending: "Sank in the deep mist" },
  { score: 11680, stops: 22, crew: "Claude: Pip, Sable, Quill", ending: "Sank in the deep mist" },
  { score: 4468, stops: 17, crew: "Claude: Sable, Bracken, Wren", ending: "Ran out of Food in the mist" },
  { score: 4086, stops: 13, crew: "Claude: Marlow, Quill, Wren", ending: "Ran out of Food in the deep mist" },
  { score: 2712, stops: 17, crew: "Claude: Pip, Quill, Bracken", ending: "Ran out of Water in the mist" },
];

// What waits on the dock at the start, by item name.
const STARTING_CARGO = ["Water", "Water", "Planks", "Rope", "Cannon",
  "Food", "Cannonballs", "Food"];

// What items do on islands. Hook: crew can climb rocks, but each counts as ROCK_RISK hexes.
// Rope: hexes at least FAR_HEXES from the boat have their risk multiplied by ROPE_RISK.
const ROCK_RISK = 2;
const FAR_HEXES = 6;
const ROPE_RISK = 0.5;

// The words a Spyglass uses for danger. Below the first number is low, and from the second is high.
// "stop" is the chance of damage, and "island" is the chance of getting hurt on each hex, as percentages.
const DANGER_LEVELS = { stop: [30, 50], island: [3, 5] };

// The areas of the voyage, in order. You start in the first and choose when to sail on.
//   after:    how many stops you must make in the area before, until the way onward appears
//   needs:    what must be aboard to go there. It isn't used up.
//   risk:     the risk of getting hurt on islands is multiplied by this
//   extraHit: how many more squares each collision smashes
//   bonus:    how many extra items, picked from BONUS_LOOT, come with every find. On an island
//             they are in the last chest that can be reached without crossing a ravine.
//   distance: how much the score multiplier goes up at every stop
const AREAS = [
  { name: "Calm waters", after: 0, needs: [], risk: 1, extraHit: 0, bonus: 0, distance: 0.1,
    text: "Blue sky, and land never far away." },
  { name: "The mist", after: 4, needs: ["Lamp"], risk: 1.25, extraHit: 2, bonus: 1, distance: 0.2,
    text: "Richer pickings and harder knocks. There is no way back." },
  { name: "The deep mist", after: 4, needs: ["Lamp", "Spyglass"], risk: 1.5, extraHit: 4, bonus: 2, distance: 0.3,
    text: "Nobody who charted it came home. There is no way back." },
];
// Something listed twice is twice as likely. More Planks than this mostly get left behind for lack of room.
const BONUS_LOOT = ["Food", "Water", "Food", "Water", "Planks", "Hops"];

// The rows of art/island.png, in order.
const GROUND = ["sand", "grass", "rock", "ravine", "bridge", "fog", "paving", "altar", "hops", "chickens", "pigs", "goats", "trodden"];
// What is scattered over the islands. These are only for show. The numbers are places on art/props.png, which has 8 in each
// row, so 0 to 7 are the first row. "palms" and "trees" are places in the row of trees on art/island.png. Not used yet: 5 a
// wild pig, 18 and 19 cows, 45 pebbles, 54 coconuts, 55 a bottle, 57 an anchor, 63 a campfire.
const SCENERY = {
  rocks: [40, 41, 42, 43, 44, 46, 47],
  shrubs: [24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 58],
  animals: [59, 60],
  beach: [33, 33, 48, 49, 50, 51, 52, 53, 56],
  logs: [61, 62],
  palms: [0, 1, 2, 3, 4],
  trees: [0, 3, 5, 5, 6, 7, 7],
};

// Patches of ground on islands. Crossing one gives you the item it "gives", once each visit. "ground" is its
// row above, and "pictures" are what stands on its hexes, from art/props.png.
const FIELDS = [
  { name: "Hop Field", gives: "Hops", ground: "hops", pictures: [21, 23, 20, 22] },
  { name: "Chicken Run", gives: "Raw Chicken", ground: "chickens", pictures: [12, 17, 15, 14, 13, 16] },
  { name: "Pig Wallow", gives: "Raw Pork", ground: "pigs", pictures: [4, 1, 2, 3, 0] },
  { name: "Goat Hill", gives: "Raw Goat", ground: "goats", pictures: [6, 8, 10, 11, 9, 7] },
];
const FIELD_SIZE = 4;    // the most hexes in each one

// Ships are named with one word from each list, such as the Crimson Gull.
const SHIP_FIRST = ["Crimson", "Salty", "Sorry", "Laughing", "Black", "Drunken", "Gilded", "Hollow", "Merry", "Second", "Weeping", "Lucky"];
const SHIP_SECOND = ["Gull", "Widow", "Promise", "Mermaid", "Biscuit", "Duchess", "Magpie", "Lantern", "Fortune", "Barnacle", "Sparrow", "Apology"];
// What became of a wreck. Each one follows "She ".
const SHIP_FATES = ["went down in a storm that nobody else saw", "struck the only rock for a hundred miles", "was sunk by her own cannon",
  "was abandoned halfway through supper", "trusted the wrong lighthouse", "was lost in a bet, and then lost at sea",
  "followed a mermaid into the shallows", "sailed in circles until she gave up"];

// The chance that each crew member is lured by sirens, as a percentage, depending on their mood.
const LURED = { Happy: 0, Content: 20, Unhappy: 70 };

// Places the ship can sail to. Two different ones are offered each time, from those in the area
// you are in. "areas" lists where each one can be found: 1 is the first area, 2 the second and so on.
// "name" says what kind of place it is. "called" is what the player sees, where {ship} is a made-up
// ship, {fate} is what became of it, and {name} is one of the place's own "names". They work in "text" too.
// "kind" groups places that feel alike. The same kind, or the same place, is never offered twice or visited twice in a row.
// "tag" is a word or two under its symbol in the corner of the card. "symbol" is the place of that symbol on the sheet
// art/stops.png, which has 8 in each row: 0 to 7, then 8 to 15 and so on.
// One outcome is picked at random when you arrive. A bigger "chance" makes it more likely;
// they add up to 100 within each event, so read them as percentages.
//   finds:  item names you can pick up
//   damage: a list of "collision" (breaks a section of the edge)
//           or "cannonball" (one hole anywhere, even the middle)
//   adrift: the finds float in the water, in CONTAINERS to click on. This is the chance that each one is
//           there at all, as a percentage. "empties" is how many more containers have nothing in them.
//   recruit: the chance, as a percentage, that someone from CREW offers to join instead of the finds
//   spin:   true if everything in the hold is thrown into new places
//   grab:   true if one item is taken from the hold. Bigger items are easier to grab.
// "threat: true" makes it a red choice that stays on offer until you face it, even in the next area.
// There is never more than one on offer, so there is always another way to go. Mild ones have these instead of damage:
//   loses:  how many squares of cargo it uses up, such as { Food: 2 }
//   unpaid: the damage it does instead, if there isn't enough aboard to lose
//   tires:  true if someone is hurt until after the next stop
//   gloom:  true if someone is unhappy until after the next stop, or "everyone" if they all are
//   (grab, from the list above, works here too)
// "lure: true" means there are no chances: the outcome with damage happens if anyone is LURED.
// An island has "island" instead: "risk" is the chance of getting hurt per hex walked, as a
// percentage, "rocks" is the share of hexes that are blocked, and "chests" lists what each
// chest holds, from the nearest to the furthest from the boat.
//   "hidden" is what an extra chest holds, which only shows up if you have a Lamp aboard.
//   With "ravine: true" a ravine splits the island, and the last chest is on the far side.
//   "lush" is how thick the plants are. 1 is normal, and they are only for show.
//   "altar: true" adds an altar with paving around it, where Relics can be left.
//   "fields" is how many different FIELDS the island has, picked at random.
//   "pickups" are items lying in the open. You can only find each one once in a voyage.
//   "fog: true" hides rocks and ravines until the crew are next to them. "shifts: true" moves them after every trip.
// A wreck has "dive" instead: "risk" is the chance of getting hurt per hex at the surface, as a percentage, which goes up with
// depth. "loot" lists what the crates and barrels hold, from the shallowest to the deepest, and "empties" is how many more hold
// nothing. "hidden" can only be seen with a Lamp, "strange" is in something that might bite, and "timbers" block the way.
// "boost" means having every item in "needs" aboard switches outcomes to their "boosted" chances.
// If there is a "uses" item, one of them is used up.
// A trader has "trade" instead of outcomes: everything in "always", plus one pick from "oneOf".
//   "curse" lists what might happen to you after a trade: "hurt" (someone gets hurt) or "hole" (one hole in the hull).
// How often a "threat" turns up: the chance each time new places are offered, as a percentage, the most in
// each area, and how many stops you get after facing one before the next.
const THREAT_CHANCE = 40;
const THREAT_MAX = 2;
const THREAT_REST = 2;
// What can float past, and its pictures on the sheet art/crates.png, which has 4 in each row: shut, then open.
const CONTAINERS = [
  { name: "crate", shut: 0, open: 1 },
  { name: "barrel", shut: 2, open: 3 },
  { name: "bundle", shut: 4, open: 5 },
];
const EMPTY_TEXT = ["Empty, and nailed shut from the inside.", "Nothing but seawater.", "Empty. Something has licked it clean.", "Empty, apart from a very small footprint."];

// What lies around a sunken wreck, and its pictures on the same sheet.
const WRECK_BOXES = [...CONTAINERS, { name: "weedy crate", shut: 6, open: 1 }, { name: "weedy barrel", shut: 7, open: 3 }, { name: "sack", shut: 8, open: 5 }];
const SEA_CHEST = { name: "sea chest", shut: 11, open: 12 };
const STRANGE_BOXES = [{ name: "crate with eyes", shut: 14, open: 1 }, { name: "barrel with too many arms", shut: 15, open: 3 }];

// Diving. BREATH is how many hexes someone can swim, there and back. Below 17, some of the sea floor is out of reach.
// Each dive or injury takes TIRING off it until the ship sails on, and each thing carried up after the first costs CARRYING.
// Each row down adds DEPTH_RISK to the risk of a hex, so 0.25 is a quarter more. Rope makes hexes from ROPE_DEPTH down
// safer, by ROPE_RISK. BITE is the extra chance, as a percentage, that something strange hurts whoever opens it.
const BREATH = 17;
const TIRING = 6;
const CARRYING = 3;
const DEPTH_RISK = 0.25;
const ROPE_DEPTH = 5;
const BITE = 20;
const EVENTS = [
  // ----- Calm waters -----
  { name: "Quiet Island", kind: "island", tag: "Island", symbol: 0, areas: [1], called: "{name}", text: "A quiet island. Palm trees, a still beach, and no footprints.",
    names: ["Parrot's Rest", "Little Biscuit", "Saint Agnes", "Turtleback", "Widow's Garden"],
    island: { risk: 2, rocks: 0.18, fields: 1, chests: [["Food"], ["Water"], ["Cannonballs"]] } },
  { name: "Overgrown Island", kind: "island", tag: "Jungle", symbol: 1, areas: [1], called: "{name}", text: "An overgrown island. Something in the trees goes quiet as you land.",
    names: ["Bramble Cay", "Old Tangle", "Green Molly", "The Thicket", "Snakeroot"],
    island: { risk: 4, rocks: 0.28, lush: 1.8, fields: 1, ravine: true, hidden: ["Chest"], chests: [["Rope"], ["Food", "Food"], ["Lamp"], ["Relic", "Water"]] } },
  { name: "Stranded Shipwreck", tag: "Shipwreck", symbol: 2, areas: [1], called: "The wreck of the {ship}", text: "She {fate}. Her lamps are still lit.", 
    dive: { risk: 1.2, timbers: 4, empties: 2, loot: ["Planks", "Food", "Pump", "Planks", "Hook"], hidden: "Chest", strange: "Chest" } },
  { name: "Narrow Reef", tag: "Reef", symbol: 3, areas: [1], called: "{name}", text: "A gap in the reef, with something glinting beyond it.",
    names: ["The Shark's Grin", "Needle Pass", "The Broken Comb", "Captain's Regret"], outcomes: [
    { chance: 60, text: "You slip through and find a stash on the far side.", finds: ["Spyglass", "Chest", "Water"] },
    { chance: 40, text: "The reef bites into the hull.", damage: ["collision"] },
  ] },
  { name: "Drifting Crates", tag: "Lost cargo", symbol: 4, areas: [1], called: "Cargo from the {ship}", text: "Crates bobbing on the swell, with no ship in sight.", outcomes: [
    { chance: 100, text: "Crates and barrels knock against the hull. Click one to see what's inside.", finds: ["Food", "Rope", "Pump"], adrift: 65, empties: 2 },
  ] },
  { name: "Dark Lighthouse", tag: "Lighthouse", symbol: 5, areas: [1], called: "{name}", text: "A lighthouse. Its light went out years ago. Tonight it turns.",
    names: ["Blind Margaret", "The Cold Candle", "Keeper's Folly", "The Last Wick"],
    boost: { needs: ["Lamp"], text: "Your lamp holds back the dark." }, outcomes: [
    { chance: 55, boosted: 80, text: "At the top of the stairs, something is waiting to be taken.", finds: ["Relic", "Lamp"] },
    { chance: 45, boosted: 20, text: "The light leads you straight onto the rocks.", damage: ["collision"] },
  ] },

  { name: "Becalmed", tag: "No wind", symbol: 6, areas: [1], threat: true, text: "The wind has gone off somewhere without you. The sails hang like washing.", outcomes: [
    { chance: 100, text: "You drift for a day, and the crew eat and drink to pass the time.", loses: { Food: 2, Water: 2 } },
  ] },
  { name: "Barnacled Hull", tag: "Barnacles", symbol: 7, areas: [1], threat: true, text: "Something crusty has grown all over the hull, and the ship is dragging.", outcomes: [
    { chance: 100, text: "You scrape it clean, and find it was holding some of the boards together.", loses: { Planks: 2 }, unpaid: ["cannonball"] },
  ] },
  { name: "Squawking Gulls", tag: "Gulls", symbol: 8, areas: [1], threat: true, text: "A cloud of gulls has noticed your larder.", outcomes: [
    { chance: 100, text: "They leave fatter than they came, and not a bit sorry.", loses: { Food: 3 } },
  ] },

  // ----- Calm waters and the mist -----
  { name: "Ship Battle", tag: "Battle", symbol: 9, areas: [1, 2], called: "The {ship}", text: "A pirate ship under black sails, and she has seen you.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 35, boosted: 75, text: "They surrender without firing a shot.", finds: ["Chest", "Food"], recruit: 40 },
    { chance: 40, boosted: 20, text: "You win, but not before they land a shot.", finds: ["Chest", "Cannonballs", "Planks"], damage: ["cannonball"] },
    { chance: 25, boosted: 5, text: "They rake your hull with cannon fire and ram you before you escape.", damage: ["cannonball", "cannonball", "collision"] },
  ] },
  { name: "Trade Post", kind: "trader", tag: "Trader", symbol: 10, areas: [1, 2], called: "{name}", text: "A trade post. Lanterns on a jetty, and someone waving you in.",
    names: ["The Rusty Anchor", "Honest Tom's", "Barnacle Bess's", "The Last Lantern"],
    trade: { oneOf: ["Food", "Water"], always: ["Rope", "Cannonballs", "Lamp", "Pump"] } },

  // ----- The mist -----
  { name: "Fogbound Island", kind: "island", tag: "Foggy island", symbol: 11, areas: [2], called: "{name}", text: "An island wrapped in fog. You can only see the ground around your feet.",
    names: ["Lost Sunday", "Grey Hannah", "The Muffled Isle", "Nobody's Acre", "Whisper Cay"],
    island: { risk: 3, rocks: 0.22, fields: 2, fog: true, pickups: ["Stove"], chests: [["Water"], ["Food", "Planks"], ["Spyglass"]] } },
  { name: "Whirlpool", tag: "Whirlpool", symbol: 12, areas: [2], threat: true, called: "{name}", text: "A whirlpool, turning slowly. It has swallowed better ships than yours.",
    names: ["The Drain", "Old Dizzy", "The Devil's Teacup", "Mother's Spoon"], outcomes: [
    { chance: 40, text: "It spins you round and spits you out, along with someone else's cargo.", finds: ["Chest", "Food", "Water", "Lamp"], spin: true },
    { chance: 60, text: "It spins you round and throws you against the rocks.", damage: ["collision"], spin: true },
  ] },
  { name: "Sea Creature", tag: "Sea monster", symbol: 13, areas: [2, 3], threat: true, called: "{name}", text: "Something with too many arms has taken an interest in your hold.",
    names: ["Long Meg", "The Collector", "Uncle Inkwell", "Old Many-Hands"],
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 40, boosted: 80, text: "It thinks better of it, and drops what it was holding.", finds: ["Chest", "Water", "Planks", "Hook"] },
    { chance: 60, boosted: 20, text: "It cracks the hull and reaches inside.", damage: ["collision"], grab: true },
  ] },

  { name: "Tangled Rigging", tag: "Tangled ropes", symbol: 14, areas: [2], threat: true, text: "The ropes have knotted themselves in the night. Someone will have to climb up.", outcomes: [
    { chance: 100, text: "The knots come loose, all at once.", tires: true },
  ] },
  { name: "Cold Fog", tag: "Cold fog", symbol: 15, areas: [2], threat: true, text: "A fog that gets into your boots, and then into your thoughts.", outcomes: [
    { chance: 100, text: "It lifts in the end, but it leaves something behind.", gloom: true },
  ] },
  { name: "Foul Current", tag: "Current", symbol: 16, areas: [2], threat: true, text: "The sea is running the wrong way, and it wants you to come too.", outcomes: [
    { chance: 100, text: "You row against it for hours. It's thirsty work.", loses: { Water: 4 } },
  ] },

  // ----- The mist and the deep mist -----
  { name: "Nameless Temple", kind: "temple", tag: "Temple", symbol: 17, areas: [2, 3], called: "{name}", text: "Black steps, worn by something that wasn't feet, climb to an altar older than the sea. The stones are warm.",
    names: ["Yhl-Gothar", "The Listening Stones", "The Place Beneath", "Where It Dreams", "The Wrong Angle"],
    island: { risk: 3, rocks: 0.2, altar: true, fields: 1, chests: [["Food"], ["Water"], ["Chest"]] } },

  // ----- The deep mist -----
  { name: "The Other Ship", tag: "Your ship?", symbol: 18, areas: [3], threat: true, text: "She is exactly like yours, down to the scratches. Your own crew are waving from her rail.", outcomes: [
    { chance: 100, text: "By morning she has gone. Nobody wants to say which of you was the real one.", grab: true },
  ] },
  { name: "The Voice Below", tag: "Voice", symbol: 19, areas: [3], threat: true, text: "Something under the ship is saying everyone's name, slowly, as if it is learning them.", outcomes: [
    { chance: 100, text: "It stops when it reaches the last of you. Nobody sleeps.", gloom: "everyone" },
  ] },
  { name: "Shifting Island", kind: "island", tag: "Moving island", symbol: 20, areas: [3], called: "{name}", text: "An island half hidden in fog, that won't hold still. The rocks move whenever you do.",
    names: ["The Unfinished Isle", "Yesterday", "The Island That Blinked", "Elsewhere", "Not Here"],
    island: { risk: 4, rocks: 0.25, fields: 2, shifts: true, fog: true, ravine: true, chests: [["Food"], ["Water", "Hook"], ["Relic", "Chest"]] } },
  { name: "Ghost Ship", kind: "trader", tag: "Ghost trader", symbol: 21, areas: [3], called: "The ghost of the {ship}", text: "She {fate}. Her crew would still like to trade.",
    trade: { oneOf: ["Chest", "Spyglass"], always: ["Food", "Water", "Planks", "Lamp", "Cask"], curse: ["hurt", "hole"] } },
  { name: "Sirens", tag: "Sirens", symbol: 22, areas: [3], called: "{name}", text: "Singing, from the rocks. Only a happy crew can be trusted not to listen.", lure: true,
    names: ["The Choir", "Three Sisters", "The Sweet Rocks", "Lullaby Point"],
    boost: { needs: ["Relic"], text: "The Relic hums, and drowns out the song." }, outcomes: [
    { text: "Nobody listens. The rocks are littered with what other ships left behind.", finds: ["Water", "Cask", "Lamp"] },
    { text: "Someone at the wheel turns towards the song.", damage: ["collision", "collision"] },
  ] },
  { name: "Still Water", tag: "Still water", symbol: 23, areas: [3], called: "{name}", text: "No wind and no waves. Something enormous is asleep underneath.",
    names: ["The Glass Mile", "The Held Breath", "Hush"], outcomes: [
    { chance: 60, text: "You drift through in silence, gathering what others dropped in their hurry.", finds: ["Water", "Chest", "Spyglass"] },
    { chance: 40, text: "It wakes.", damage: ["collision", "collision"] },
  ] },
  { name: "Drowned Temple", kind: "temple", tag: "Sunken temple", symbol: 24, areas: [3], called: "{name}", text: "Steps lead down into the sea. The altar at the bottom has a space on it, about the size of a Relic.",
    names: ["The Sunken Bell", "The House of Salt", "The Ninth Stair"],
    boost: { needs: ["Relic"], uses: "Relic", text: "You put the Relic back where it belongs." }, outcomes: [
    { chance: 45, boosted: 95, text: "The doors open, and the sea gives back what it took.", finds: ["Food", "Water", "Planks", "Chest", "Spyglass"] },
    { chance: 55, boosted: 5, text: "The doors stay shut, and the water starts to rise.", damage: ["collision", "cannonball"] },
  ] },
];
