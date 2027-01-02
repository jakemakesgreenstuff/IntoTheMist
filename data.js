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
// "qualities" are the versions of an item: one for each of the first AREAS, and the last one is found everywhere after that. Everywhere else in this file, use the plain name, such as "Lamp". What each one does is in game.js.
// "counts" is the supply that an item counts as. "raw" food upsets the crew, unless a Stove cooks it.
// "cooked" is what an item is called once it has been cooked.
// "ashore" and "below" are what a weapon multiplies the risk by on islands and on dives, so 0.75 is a quarter less risk.
// Different weapons add up, but two of the same kind don't, and "sameAs" makes a weapon count as the same kind as another.
// "unique: true" means nobody ever finds or buys it. It only comes with someone from PORT_CREW.
// "holds" makes an item a box that can be opened: it lists what fits inside, and "grid" is the space in there, across and down.
// A Chest has a "grid" too, but things only ever come out of it.
// "Anything" means just that, apart from Hammocks and other boxes. If the box is lost, so is everything in it.
// Traders sell the ones that count as a "Storage box", and nobody else has them.
// "picture" is its place on the sheet art/items.png, which has 8 pictures in each row: 0 to 7, then 8 to 15 and so on.
// "points" is what it can be sold for, at any time. This isn't multiplied by the distance.
// "worth" is how many squares a trader counts it as, if that isn't the space it takes up.
// "notWith" is an ability from CREW: the item never turns up while someone aboard has it.
// "areas" limits an item to the islands of those AREAS, counting from 1. Without it, the item can turn up in any of them.
// "ashorePicture" is what it looks like lying on an island, if that is different: a place on the sheet art/crates.png.
// "crate: true" means that "picture" is a place on that sheet too.
// "wide: 2" is for a long picture that takes up two places beside each other.
// "at" is where that picture sits on the item's squares in the hold: [left, top, width, height], counted in squares from the
// top left one. The pictures have empty edges, so it reaches a bit outside the shape, and a little overlap is fine.
// "cookedPicture" and "cookedAt" are the same for once it is cooked.
// "icon" is the emoji used for a supply at the top of the page.
// "repairs: true" means the item can mend the hull. It loses one square for each smashed square it mends.
const ITEMS = [
  { name: "Water",       color: "#4f8fa8", picture: 0, at: [-0.35, -0.21, 2.78, 3.43], shape: ["##", "##", "##"],
    text: "Fresh barrel water. Yer crew drinks at least two squares each stop. Three dry stops and the voyage ends." },
  { name: "Planks",      color: "#a9794a", picture: 46, at: [-0.33, -0.21, 2.67, 3.43], shape: ["##", "##", "##"], repairs: true,
    text: "Sturdy timber. Each square patches one damaged hull square and stops it flooding. Might prove handy ashore too." },
  { name: "Lamp",        color: "#e0b04a", shape: ["#", "#"],
    text: "A steady flame against the dark. Opens the way into the mist, improves your odds in gloomy places, and shows what the dark is hiding, ashore and below decks.",
    qualities: [
      { name: "Tin Lamp", color: "#e0b04a", picture: 5, at: [-0.64, -0.07, 2.29, 2.13], text: "Lights one hex around you on a dark island." },
      { name: "Storm Lamp", color: "#e6d08f", picture: 6, at: [-0.42, -0.09, 1.84, 2.19], text: "Lights two hexes around you on a dark island." },
      { name: "Beacon Lamp", color: "#fff0b8", picture: 7, at: [-0.37, -0.12, 1.73, 2.24], text: "Lights three hexes around you on a dark island, and dims when trouble waits at a destination." },
    ] },
  { name: "Rope",        color: "#c2a878", picture: 47, at: [-0.15, -0.33, 3.43, 3.17], shape: ["###", "###", "..#"],
    text: "Strong and well-tied. Lowers the risk of injury on far-off ground ashore, and deep under water." },
  { name: "Cannon",      color: "#7b858a", picture: 3, at: [-0.13, -0.95, 4.27, 4.15], shape: ["####", "###.", "###."], fixed: true,
    text: "Heavy iron for heavy trouble. Without one, you will lose almost any battle with another ship. Loaded with cannonballs, you will probably win." },
  { name: "Chest",       color: "#b8653c", picture: 4, at: [-0.21, -0.49, 3.43, 2.8], shape: ["###", "###"], grid: [6, 4],
    text: "Locked tight." },
  { name: "Lockpick",    color: "#8c9aa5", picture: 74, at: [-0.29, -0.29, 1.57, 1.57], shape: ["#"], notWith: "picksLocks",
    text: "Drag it onto a locked Chest to open it. It only works once, then it snaps." },
  { name: "Bronze Doubloon", color: "#c07a3e", picture: 83, at: [-0.25, -0.25, 1.5, 1.5], shape: ["#"], counts: "Doubloon", points: 100, worth: 2,
    text: "Round, worn, and somebody has bitten it. Drag it over the side to sell it for 100 points, or offer it to a trader, who counts it as 2 squares." },
  { name: "Silver Doubloon", color: "#aab8c2", picture: 84, at: [-0.25, -0.25, 1.5, 1.5], shape: ["#"], counts: "Doubloon", points: 300, worth: 4,
    text: "Six sides, and a face nobody recognises. Drag it over the side to sell it for 300 points, or offer it to a trader, who counts it as 4 squares." },
  { name: "Gold Doubloon", color: "#efb935", picture: 85, at: [-0.25, -0.25, 1.5, 1.5], shape: ["#"], counts: "Doubloon", points: 500, worth: 6,
    text: "Five sides, and far too warm to the touch. Drag it over the side to sell it for 500 points, or offer it to a trader, who counts it as 6 squares." },
  { name: "Hook",        color: "#64a08a", shape: ["##", "##", "##"],
    text: "Lets your crew haul themselves over rocky ground, and it's never used up.",
    qualities: [
      { name: "Iron Hook", color: "#64a08a", picture: 50, at: [-0.73, -0.21, 3.47, 3.31], text: "Each rock is twice as risky as open ground." },
      { name: "Steel Grapple", color: "#93b7bf", picture: 12, at: [-0.56, -0.21, 3.13, 3.31], text: "Rocks are no riskier than open ground." },
      { name: "Wraith Hook", color: "#b7a5e3", picture: 13, at: [-1.11, -0.33, 4.23, 3.56], text: "Rocks are no riskier than open ground, and ravines can be hopped without Planks." },
    ] },
  { name: "Spyglass",    color: "#d3954f", shape: ["..#", ".##", "##."],
    text: "Peer through the mist. While it's in the hold, you can see what waits at each destination.",
    qualities: [
      { name: "Brass Spyglass", color: "#d3954f", picture: 8, at: [-0.16, -0.16, 3.49, 3.37], text: "Shows roughly how dangerous it is." },
      { name: "Silver Spyglass", color: "#bcc7cd", picture: 9, at: [-0.16, -0.16, 3.49, 3.37], text: "Shows roughly how dangerous it is, and what you might find." },
      { name: "Gold Spyglass", color: "#efc93f", picture: 10, at: [-0.16, -0.16, 3.37, 3.37], text: "Shows exactly how dangerous it is, and what you might find." },
    ] },
  { name: "Cannonballs", color: "#5f6f86", picture: 14, at: [-0.1, -0.45, 3.2, 2.62], shape: [".#.", "###"],
    text: "Iron shot for a cannon. Useless alone, and one set is used up in each battle." },
  { name: "Pump",        color: "#c98b6b", picture: 52, at: [-0.74, -0.21, 3.37, 3.31], shape: ["##", "##", "##"],
    text: "While it's in the hold, damage takes longer to flood and the water spreads more slowly. It won't mend the hole, though. One is enough." },
  { name: "Hammock",     color: "#9fb36b", picture: 53, at: [-0.1, -0.23, 3.2, 2.46], shape: ["#.#", "###"], fixed: true,
    text: "A place to sleep. Every sailor who needs one must have one, or you can't set sail." },
  { name: "Raw Chicken", color: "#e3b7a0", picture: 17, at: [-0.21, -0.61, 3.31, 3.12], shape: ["###", "###"], counts: "Food", raw: true, cooked: "Cooked Chicken", cookedPicture: 24, cookedAt: [-0.21, -0.64, 3.43, 3.28],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Raw Pork",    color: "#e59aa0", picture: 62, at: [-0.13, -0.7, 3.25, 3.2], shape: ["###", "##."], counts: "Food", raw: true, cooked: "Cooked Pork", cookedPicture: 25, cookedAt: [-0.15, -0.49, 3.2, 2.91],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Raw Goat",    color: "#d08d84", picture: 63, at: [-0.32, -0.47, 2.65, 2.85], shape: ["##", "##"], counts: "Food", raw: true, cooked: "Goat Curry", cookedPicture: 26, cookedAt: [-0.22, -0.62, 2.44, 2.85],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Raw Chicken Leg", color: "#efaf9f", picture: 61, at: [-0.23, -0.31, 2.46, 2.46], shape: [".#", "#."], counts: "Food", raw: true, cooked: "Roast Chicken Leg", cookedPicture: 80, cookedAt: [-0.23, -0.31, 2.46, 2.46],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Raw Pork Leg", color: "#e88f95", picture: 18, at: [-0.25, -0.5, 2.75, 2.75], shape: ["##", "#."], counts: "Food", raw: true, cooked: "Roast Pork Leg", cookedPicture: 81, cookedAt: [-0.25, -0.5, 2.75, 2.75],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Raw Goat Leg", color: "#c2484a", picture: 19, at: [-0.23, -0.27, 2.46, 2.46], shape: ["##", "#."], counts: "Food", raw: true, cooked: "Roast Goat Leg", cookedPicture: 82, cookedAt: [-0.23, -0.27, 2.46, 2.46],
    text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Hops",        color: "#a4c24a", picture: 20, at: [-0.26, -0.24, 2.52, 2.34], shape: ["##", "##"],
    text: "Fresh and bitter. With a Cask and some Water aboard, they can be brewed into Grog. It takes until the next stop, or a rest at anchor." },
  { name: "Single Hop",  color: "#8fbf3f", picture: 55, at: [-0.18, -0.12, 1.35, 1.25], shape: ["#"],
    text: "Just the one. With a Cask and 1 square of Water aboard, it brews a Half Pint." },
  { name: "Cask",        color: "#8f6b45", picture: 21, at: [-0.1, -0.42, 3.2, 2.75], shape: ["###", "###"],
    text: "Brews Grog from Hops and 2 squares of Water, or a Half Pint from a Single Hop and 1, by the next stop or while you rest at anchor. It's never used up." },
  { name: "Grog",        color: "#e0a640", picture: 22, at: [-0.4, -0.34, 2.71, 2.52], shape: ["##", "##"], counts: "Water",
    text: "Counts as Water, and the crew only start on it once the Water is gone. Share it out to cheer up the whole crew and cure their seasickness for a while. The next stop needs 2 squares less Water." },
  { name: "Half Pint",   color: "#9aa7b3", picture: 89, at: [-0.2, -0.19, 1.35, 1.3], shape: ["#"], counts: "Water",
    text: "A very small Grog. Counts as Water. Share it out to cheer the crew up a little and cure their seasickness for a while. The next stop needs 1 square less Water." },
  { name: "Stove",       color: "#a7a3b8", picture: 23, at: [-0.23, -0.22, 2.46, 2.32], shape: ["##", "##"], fixed: true,
    text: "Cooks any raw Food touching it, which takes one stop or a rest at anchor. Cooked food goes twice as far, and cheers up the crew." },
  { name: "Parrot",      color: "#d8392f", picture: 86, at: [-0.58, -0.05, 2.03, 2.03], shape: ["#", "#"],
    text: "Loud, colourful and always hungry. Cheers the crew up by 2 at every stop, and eats 1 extra Food." },
  { name: "Crab",        color: "#c8323c", picture: 91, at: [-0.09, -0.2, 2.19, 2.19], shape: ["##", "##"], worth: 0,
    text: "It climbed aboard and it isn't leaving. It does nothing at all, and no trader wants it. Drag it over the side to be rid of it." },
  // These six only turn up in the storm and the silent night. See LATE_FINDS.
  { name: "Ship's Cat",  color: "#d9813a", picture: 92, at: [-0.29, -0.41, 2.66, 2.66], shape: ["##", "##"],
    text: "Cheers the crew up by 2 at every stop, keeps Crabs off the boat, and sometimes brings back a chicken or a fish from an island. Eats 1 extra Food at every third stop. It can't stand Parrots." },
  { name: "Concertina",  color: "#a5382f", picture: 93, at: [-0.12, -0.62, 2.24, 2.24], shape: ["##"],
    text: "A rest at anchor cheers everyone up twice as much, and the crew can go 2 stops longer before they get seasick. Play it in a port, and somebody always throws you a Doubloon." },
  { name: "Hourglass",   color: "#c9964a", picture: 94, at: [-0.55, -0.05, 2.1, 2.1], shape: ["#", "#"],
    text: "Turn it once when you are choosing where to go, and there are two new places on the horizon. Nothing gets rid of a red one." },
  { name: "Figurehead",  color: "#e0a640", picture: 95, at: [-0.23, -0.23, 2.47, 2.47], shape: ["##", "##"], worth: 8,
    text: "The next hit that would smash the hull breaks this instead. It has to be out on the deck. Traders count it as 8 squares." },
  { name: "Voodoo Doll", color: "#b08a5a", picture: 96, at: [-0.16, -0.16, 1.33, 1.33], shape: ["#"],
    text: "The next time one of the crew would die, it comes apart instead. Nobody likes the way it looks at them: happiness falls by 1 at every stop." },
  { name: "Medicine",    color: "#3f78b0", picture: 97, at: [-0.16, -0.16, 1.33, 1.33], shape: ["#"],
    text: "Drag it onto someone in the crew who is hurt, and they get one heart back. No rest needed." },
  { name: "Nails",       color: "#8a959c", picture: 68, at: [-0.31, -0.85, 2.61, 2.61], shape: ["##"], repairs: true,
    text: "Small, sharp and useful. Each square patches one damaged hull square, just like Planks." },
  { name: "Loose Planks", color: "#8d5f3a", picture: 1, ashorePicture: 13, at: [-0.23, -0.23, 2.46, 2.46], shape: ["##", "##"], repairs: true,
    text: "Pulled from a broken heap on the beach, and fine for patching. Each square mends one damaged hull square. Too short to bridge a ravine." },
  { name: "Cutlass",     color: "#b9c6cc", picture: 64, at: [-0.15, -1.72, 4.31, 4.31], shape: ["####"], counts: "Weapon", ashore: 0.75, below: 0.9,
    text: "A quarter less risk for the crew ashore, and a little less on dives." },
  { name: "Plain Cutlass", color: "#a3adb3", picture: 90, at: [-1.14, -0.19, 3.28, 3.28], shape: ["#", "#", "#"], counts: "Weapon", sameAs: "Cutlass", unique: true, ashore: 0.75, below: 0.9,
    text: "No frills, and no shine either, but it has been kept very sharp. A quarter less risk for the crew ashore, and a little less on dives. Carrying a second Cutlass doesn't help." },
  { name: "Flintlock",   color: "#a0714c", picture: 65, at: [-0.29, -0.44, 2.58, 2.58], shape: ["##", "#."], counts: "Weapon", ashore: 0.8, below: 0.8,
    text: "A fifth less risk for the crew, ashore and on dives. Nobody asks how it fires under water." },
  { name: "Harpoon",     color: "#8c9aa1", picture: 66, wide: 2, at: [-0.1, -1, 5.2, 2.6], shape: ["#####"], counts: "Weapon", ashore: 0.9, below: 0.7,
    text: "Nearly a third less risk on dives, and a little less ashore. Sharks are only half as dangerous." },
  { name: "Ammo Box",    color: "#a9794a", picture: 69, at: [-0.19, -0.37, 3.38, 2.63], shape: ["###", "###"], counts: "Storage box", holds: ["Cannonballs", "Weapon", "Spyglass", "Lamp"], grid: [5, 3],
    text: "Bigger on the inside. Click it to open it. Holds Cannonballs, weapons, Spyglasses and Lamps, which all work just as well in here." },
  { name: "Food Sack",   color: "#b08a5a", picture: 70, at: [-0.36, -0.21, 2.72, 3.33], shape: ["##", "##", "##"], counts: "Storage box", holds: ["Food"], grid: [4, 4],
    text: "Bigger on the inside. Click it to open it. Holds any Food, and the crew can eat straight out of it. Nothing in here will cook." },
  { name: "Wood Crate",  color: "#8d5f3a", picture: 71, at: [-0.18, -0.37, 3.27, 2.63], shape: ["###", "###"], counts: "Storage box", holds: ["Planks", "Loose Planks", "Nails"], grid: [4, 4],
    text: "Bigger on the inside. Click it to open it. Holds Planks, Loose Planks and Nails." },
  { name: "Grain Sack",  color: "#cdb891", picture: 88, at: [-0.25, -0.18, 2.5, 2.22], shape: ["##", "##"], counts: "Storage box", holds: ["Hops", "Single Hop"], grid: [4, 4],
    text: "Bigger on the inside. Click it to open it. Holds Hops and nothing else. They can be brewed without taking them out." },
  { name: "Wicker Basket", color: "#b98a4e", picture: 9, crate: true, at: [-0.35, -0.35, 2.65, 2.65], shape: ["##", "##"], areas: [3], holds: ["Anything"], grid: [3, 3],
    text: "Bigger on the inside, and nobody can say who wove it. Click it to open it. Holds anything that fits, except Hammocks and other boxes. Nothing in here will cook." },
];

// Every kind of ordinary Food. They all feed the crew in the same way, one square at a time, so a bigger
// one lasts longer. Everywhere else in this file, "Food" means a random one of these. Raw meat isn't here:
// it is in ITEMS, because it only comes from islands. Raw Fish can turn up anywhere but on the dock at the start. Add a new Food by adding a line.
const FOODS = [
  { name: "Salt Pork",     color: "#c9605a", picture: 56, at: [-0.24, -0.36, 3.49, 3.61], shape: [".##", "###", "##."], text: "Mostly salt. The pork is a rumour." },
  { name: "Hardtack",      color: "#d9b679", picture: 28, at: [-0.2, -0.28, 2.4, 2.49], shape: ["##", "##"], text: "A biscuit that has outlived three captains." },
  { name: "Limes",         color: "#a9c94f", picture: 29, at: [-0.28, -0.51, 2.49, 2.84], shape: ["##", "##"], text: "Keeps the scurvy off, and the faces sour." },
  { name: "Cheese",        color: "#f0c64a", picture: 30, at: [-0.4, -0.42, 2.8, 2.84], shape: ["##", "##"], text: "It was a different colour when you bought it." },
  { name: "Bananas",       color: "#efd95c", picture: 31, at: [-0.22, -0.35, 3.56, 3.69], shape: ["..#", "###", "###"], text: "Unlucky aboard, so they say. Delicious, though." },
  { name: "Raw Fish",      color: "#a9bcc4", picture: 32, at: [-0.06, -0.24, 3.42, 3.37], shape: [".##", ".##", "#.."], raw: true, cooked: "Cooked Fish", cookedPicture: 32, cookedAt: [-0.06, -0.24, 3.42, 3.37], text: "Cook it beside a Stove. Eaten raw, it upsets the whole crew." },
  { name: "Coconuts",      color: "#a87c55", picture: 33, at: [-0.21, -0.47, 3.31, 2.85], shape: ["###", "###"], text: "Good eating, once somebody finds the hammer." },
  { name: "Turnips",       color: "#c79bc0", picture: 34, at: [-0.54, -0.12, 2.02, 2.24], shape: ["#", "#"], text: "Nobody asked for turnips." },
  { name: "Pineapple",     color: "#e8a83e", picture: 35, at: [-0.73, -0.13, 3.47, 3.25], shape: ["##", "##", "##"], text: "Fit for a king. He'll be missing it by now." },
  { name: "Sausages",      color: "#b9614a", picture: 36, at: [-0.21, -0.21, 3.43, 3.31], shape: ["###", "#.#", "###"], text: "One long string. Don't ask what's in the middle." },
  { name: "Pickled Eggs",  color: "#d5d59a", picture: 59, at: [-0.6, -0.18, 3.2, 3.26], shape: ["##", "##", "##"], text: "The jar is older than the cook." },
  { name: "Mystery Pie",   color: "#cf9257", picture: 38, at: [-0.1, -0.43, 3.2, 2.78], shape: ["###", "###"], text: "The mist isn't the only thing out here that nobody can explain." },
];
ITEMS.push(...FOODS.map(food => ({ ...food, counts: "Food", text: ` Food for the crew, who eat some at every stop.` })));

// Relics. They are all just called "Relic" in the hold until someone puts one on an altar. Then
// it leaves the hold, and its power lasts for the rest of the voyage. Each is only ever found once in a
// voyage. Everywhere else in this file, "Relic" means a random one that hasn't been found yet, or a
// Chest if there are none left. What each one does is in game.js, which goes by its name.
const RELIC_LOOK = { name: "Relic", color: "#8d6bb0", picture: 39, text: "Strange and old. Something about it feels wrong, as if it wants to be somewhere else." };
const RELICS = [
  { name: "Drowned Idol", icon: "\u{1F5FF}", picture: 40, at: [-0.45, -0.07, 2.91, 3.15], shape: ["##", "##", "##"], power: "Floods spread more slowly." },
  { name: "Hollow Compass", icon: "\u{1F9ED}", picture: 41, at: [-0.42, -0.09, 1.84, 2.19], shape: ["#", "#"], power: "The exact danger of every place is clear, even without a Spyglass." },
  { name: "Black Pearl", icon: "\u26AB", picture: 42, at: [-0.29, -0.29, 1.57, 1.57], shape: ["#"], power: "Happiness never sinks into the red, and nobody is lured by sirens." },
  { name: "Tide Tablet", icon: "\u{1F30A}", picture: 43, at: [-0.33, -0.17, 2.67, 2.34], shape: ["##", "##"], power: "The hold has grown by a few squares." },
  { name: "Whispering Bell", icon: "\u{1F514}", picture: 44, at: [-0.33, -0.17, 3.67, 2.26], shape: [".#.", "###"], power: "The distance multiplier climbs half as fast again at every stop." },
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
// "likes" is an item that cheers them up while it is in the hold.
// "savesFood" is the chance, as a percentage, that a stop uses up no Food. It is halved while they are hurt.
// The other abilities only work while they aren't hurt. The numbers are chances, as percentages.
// "face" is the place of their picture on the sheet art/crew.png, which has one row of 9.
// "picksLocks" means they can open a Chest in the hold.
// "savesPlanks" is the chance that repairing the hull doesn't use up the Planks.
// "findsCache" means there is a cache of supplies on every island, even while they are hurt. Nobody else ever finds one.
// "savesShip" is the chance that they mend the whole hull when the ship is about to sink, once a voyage.
// "pack" is the space someone has for carrying things on an island, drawn like the HOLD. Everything has to be able to go in an empty one
// somewhere, so leave room for 3 across by 2 down, and for 2 across by 3 down. The most there is room to draw is 5 across and 3 down.
const CREW = [
  { name: "Marlow",  face: 0, pack: ["#####", "#####", ".####"], likes: "Spyglass", savesShip: 10, text: "Has sailed into the mist before. Won't discuss it." },
  { name: "Pip",     face: 1, pack: ["#####", "#####", "###.."], likes: "Cannon",   savesFood: 30, text: "Ship's cook, on a first voyage. Far too cheerful about it." },
  { name: "Sable",   face: 2, pack: ["####.", "#####", ".####"], likes: "Lamp",     noHammock: true, text: "Never seems to sleep." },
  { name: "Quill",   face: 3, pack: ["#####", "#####", ".###."], likes: "Lamp",     picksLocks: true, text: "Keeps a diary, and hides it." },
  { name: "Bracken", face: 4, pack: ["#####", "#####", "####."], likes: "Hook",     savesPlanks: 15, text: "Can fix anything, slowly." },
  { name: "Wren",    face: 5, pack: ["####", "####", "####"], likes: "Rope",     findsCache: true, text: "Hears things before anyone else does." },
];
// People who can't be picked at the start, and are only ever met in a port. They have the same things as the CREW, and:
// "lives" is how many hearts they have, if it isn't LIVES. "brings" lists what comes aboard with them, and leaves with them too.
// "conjures" means that when the voyage is about to end for want of Food or Water, they turn something in the hold into it.
// "upsets" means the rest of the crew can't stand them. See CHEER.
// "haggles" is how many squares of a trader's goods they get you for nothing at every trade.
const PORT_CREW = [
  { name: "Rook",    face: 6, pack: ["#####", "#####", "#####"], likes: "Grog",     lives: 3, brings: ["Plain Cutlass"], text: "Lost the eye in a fight. Won the fight." },
  { name: "Zoltan",  face: 7, pack: ["####", "####", "####"], likes: "Parrot",   conjures: true, upsets: true, text: "A wizard, or so he says. When you are about to lose the voyage for want of Food or Water, he turns something in your hold into it. Nobody can stand him." },
  { name: "Jasper",  face: 8, pack: [".####", "#####", "####."], likes: "Doubloon", haggles: 2, text: "Could sell sand to an island. Traders always throw something in for him." },
];
// How many hearts everyone else has. Each injury takes one until they rest, and losing the last one kills them.
const LIVES = 2;
// Who is waiting in a port: this many of the CREW who aren't aboard, and then one of the PORT_CREW.
const PORT_LOCALS = 2;
const CREW_SIZE = 3;
const CREW_MAX = 5;      // the most you can have after recruiting more on the way
const PARTY_SIZE = 3;    // the most who go ashore on an island. They are picked at random from everyone who isn't hurt

// Everyone has two lives. The first injury leaves them hurt until the ship drops anchor to rest, and the second kills them.

// The crew share one happiness bar, from 0 to 100. If it ever reaches 0 there is a mutiny, and the voyage ends.
// These are how far each thing moves it. The first four count at every stop.
const CHEER = {
  start: 50,
  upset: -4,         // for each of the crew who "upsets" the others, at every stop
  atSea: -1,         // life at sea wears everyone down
  liked: 1,          // for each of the crew whose favourite item is in the hold
  hurt: -2,          // for each of the crew who is hurt
  seasick: -3,       // too long since they last set foot on an island. See LAND_STOPS
  short: -5,         // not enough Food or Water, for each one
  raw: -5,           // eating raw food
  cooked: 3,         // eating a cooked meal
  parrot: 2,         // for each Parrot aboard. It counts at every stop too
  cat: 2,            // the Ship's Cat, at every stop
  doll: -1,          // the Voodoo Doll, at every stop
  grog: 10,          // sharing the Grog
  halfPint: 3,       // sharing a Half Pint
  rest: 4,           // dropping anchor
  music: 4,          // on top of that, with the Concertina aboard
  campfire: 4,       // finding a campfire ashore
  injury: -2,        // someone getting hurt
  death: -10,        // someone being lost
  recruit: 3,        // someone new joining
  gloom: -4,         // a stop with "gloom: true"
  gloomAll: -8,      // a stop with "gloom: everyone"
};
// How many stops in a row the crew can go without landing on an island before they get seasick. Grog settles their stomachs, and
// the count starts again.
const LAND_STOPS = 3;
// How many stops longer that is with the Concertina aboard.
const MUSIC_STOPS = 2;

// The Ship's Cat. "eats" is how many stops apart it has 1 extra Food, "catches" is the chance, as a percentage, that it brings back one of
// its "catch" from an island, and "fights" is the chance at every stop that it or a Parrot leaves, if both are aboard.
const CAT = { eats: 3, catches: 20, catch: ["Raw Chicken", "Raw Fish"], fights: 15 };

// The chance, as a percentage, that a Crab climbs aboard at each stop. It needs an empty space of 2 by 2, and there is only ever one at a time.
const CRAB_CHANCE = 15;

// What the Parrot says when it is in the hold, which isn't often. The seconds are like the ones in SPEECH_SECONDS below.
const SQUAWK = { text: "SQUAWK!!", fewest: 90, most: 240, stays: 3 };

// What the crew say in their speech bubbles, for each thing that can be on their minds. When nothing is wrong they say something
// "happy" if they are, or "quiet" if not. The seconds are how long there is between bubbles, at least and at most, and how long each one stays.
const SPEECH = {
  hungry: ["My stomach is louder than the waves.", "Is anyone going to eat that rope?", "I dreamt about pie again.", "We need food, Captain."],
  thirsty: ["Water everywhere, and none of it for us.", "My tongue feels like old rope.", "We need water, Captain."],
  seasick: ["I'm seasick. Can we head for land?", "I want to stand on something that stays still.", "Even a small island would do.", "I've forgotten what sand feels like.", "The horizon won't stop moving."],
  grog: ["A drop of Grog would settle my stomach."],
  hurt: ["It only hurts when the ship moves.", "Could we drop anchor for a while?"],
  leaking: ["My boots are wet. Should they be?", "There's a hole in the ship, Captain."],
  unhappy: ["We've been talking, Captain. About you.", "Whose idea was this voyage?"],
  upset: ["He turned my boots into soup.", "Can we leave the wizard somewhere?", "He hums all night. In no known tune."],
  happy: ["Best ship I ever sailed on.", "Let the mist come. We're ready."],
  quiet: ["Did you hear that?", "The mist is watching us.", "Something just swam under the ship."],
};
// Hints on how to play, which the crew drop in between. With "offer" they only say it when that stop is one of the choices, and with
// "carry" only when that is in the hold. "turnsUp" is for items that don't always turn up, such as a Lockpick when someone can pick locks.
// HINT_CHANCE is how often they give a hint, as a percentage, when something is wrong and when nothing is.
const HINTS = [
  { text: "Barrels on islands hold food and water." },
  { text: "Crates are the place to look for a Lockpick.", turnsUp: "Lockpick" },
  { text: "Some crates have Planks in them." },
  { text: "A weapon makes it safer to go ashore." },
  { text: "The longer the walk, the bigger the risk." },
  { text: "Drop anchor, and the hurt will heal." },
  { text: "Grog settles a seasick stomach." },
  { text: "A Pump buys us time when the ship leaks." },
  { text: "Put raw food beside a Stove and it cooks." },
  { text: "Too full? Drag something over the side." },
  { text: "Every two squares you trade earn one free.", offer: "Trade Post" },
  { text: "Traders will buy a Lamp, but never sell one.", offer: "Trade Post" },
  { text: "There's always a Lockpick in lost cargo.", offer: "Drifting Crates", turnsUp: "Lockpick" },
  { text: "Battles go badly without a Cannon.", offer: "Ship Battle" },
  { text: "A better Lamp lights more of a dark island.", carry: "Lamp" },
  { text: "Planks will get us over a ravine.", offer: "Overgrown Island" },
  { text: "There may be animals or Hops on that island.", offer: "Quiet Island" },
  { text: "There's a good Pump on most old wrecks.", offer: "Stranded Shipwreck" },
  { text: "Look in the buildings. The good things are inside." },
  { text: "Temples have altars. They like Relics.", offer: "Nameless Temple" },
  { text: "Only a happy crew can ignore the Sirens.", offer: "Sirens" },
  { text: "Ghosts trade fairly, but it always costs you.", offer: "Ghost Ship" },
  { text: "The sharks move after every dive.", offer: "Storm Wreck" },
  { text: "Drag a Lockpick onto that Chest.", carry: "Chest", turnsUp: "Lockpick" },
  { text: "Traders love a Doubloon. Gold most of all.", offer: "Trade Post", carry: "Doubloon" },
  { text: "Drop that Doubloon overboard to sell it.", carry: "Doubloon" },
  { text: "Hops and a Cask make Grog.", carry: "Hops" },
  { text: "One Hop and a Cask make a Half Pint.", carry: "Single Hop" },
  { text: "That Relic belongs on an altar.", carry: "Relic" },
  { text: "A campfire ashore is as good as a rest." },
  { text: "Walk up to a parrot, and it might come with us." },
  { text: "That Parrot eats as much as I do.", carry: "Parrot" },
  { text: "That doll has moved. I'm sure of it.", carry: "Voodoo Doll" },
  { text: "The cat's been looking at my supper.", carry: "Ship's Cat" },
  { text: "Play us something in the next port.", carry: "Concertina" },
];
const HINT_CHANCE = { worried: 30, calm: 60 };
const SPEECH_SECONDS = { fewest: 40, most: 64, stays: 5 };

// What each part of the bar does, from the worst to the best. Each one starts "from" that number, and the effects of a part
// carry on into the ones beyond it, away from the middle.
//   reds:     how many red stops turn up, compared with usual
//   relics:   above 0, the chance that a Chest you find is a Relic instead. Below 0, the chance that a Relic is a Chest instead. It also
//             changes how often there is a Relic inside a Chest
//   injuries: how much riskier it is ashore and on dives
//   shrug:    the chance, as a percentage, that someone who should get hurt doesn't
const CHEER_LEVELS = [
  { from: 0,  name: "Mutinous", mood: "Unhappy", reds: 1.5, relics: -0.5, injuries: 1.3, shrug: 0, text: "More injuries and red stops, fewer Relics" },
  { from: 10, name: "Bitter",   mood: "Unhappy", reds: 1.5, relics: -0.5, injuries: 1, shrug: 0, text: "Fewer Relics, and more red stops" },
  { from: 25, name: "Uneasy",   mood: "Unhappy", reds: 1.5, relics: 0, injuries: 1, shrug: 0, text: "More red stops" },
  { from: 40, name: "Content",  mood: "Content", reds: 1, relics: 0, injuries: 1, shrug: 0, text: "All is well enough" },
  { from: 60, name: "Cheerful", mood: "Happy", reds: 0.6, relics: 0, injuries: 1, shrug: 0, text: "Fewer red stops" },
  { from: 75, name: "Proud",    mood: "Happy", reds: 0.6, relics: 0.3, injuries: 1, shrug: 0, text: "More Relics, and fewer red stops" },
  { from: 90, name: "Devoted",  mood: "Happy", reds: 0.6, relics: 0.3, injuries: 1, shrug: 20, text: "May shrug off injuries, more Relics, fewer red stops" },
];

// What can be inside a locked Chest, from common to rare. A bigger "chance" makes something more likely. RELIC_IN_CHEST is the
// chance, as a percentage, that one of the things in there is a Relic, until they have all been found. RELIC_LUCK is how much that
// goes up with every Chest opened since the last Relic, so nobody is unlucky for long. COIN_IN_CHEST is the
// chance, as a percentage, of a Doubloon as well. GEAR_HELP is the chance that it holds something the next area needs, if you
// have none aboard. CHEST_ITEMS is the fewest and most items in there, not counting the Doubloon.
const CHEST_LOOT = [
  { name: "Rope", chance: 32 },
  { name: "Hook", chance: 19 },
  { name: "Lamp", chance: 13 },
  { name: "Spyglass", chance: 10 },
  { name: "Pump", chance: 8 },
  { name: "Cutlass", chance: 4 },
  { name: "Flintlock", chance: 3 },
  { name: "Harpoon", chance: 3 },
];
const RELIC_IN_CHEST = 25;
const RELIC_LUCK = 15;
const COIN_IN_CHEST = 50;
const GEAR_HELP = 80;
const CHEST_ITEMS = [1, 2];

// The crates on islands. "look" is which of the CONTAINERS it is, so the crew can tell what kind it is from the boat. "holds" is how
// many different things are inside, picked from "from".
const CRATES = [
  { name: "Food crate", chance: 35, look: 1, holds: 2, from: [{ name: "Food", chance: 50 }, { name: "Water", chance: 50 }] },
  { name: "Tool crate", chance: 45, look: 0, holds: 2, from: [{ name: "Lockpick", chance: 50 }, { name: "Nails", chance: 25 }, { name: "Cannonballs", chance: 25 }] },
  { name: "Timber crate", chance: 20, look: 2, holds: 1, from: [{ name: "Planks", chance: 100 }] },
];

// What is in a cache of supplies on an island. It looks like a sack.
const CACHE = ["Cannonballs", "Planks", "Food"];

// How many squares of each supply the crew use per stop. They get hungrier the deeper they sail.
const HUNGER = [
  { fromStop: 1, uses: 2 },
  { fromStop: 4, uses: 4 },
  { fromStop: 8, uses: 6 },
];

// How many squares of ordinary Food one square of cooked food is worth. A cooked meal also
// cheers up the crew.
const COOKED_WORTH = 2;

// How many squares of Water it takes to brew Grog from Hops, and how many squares less Water the crew
// need at the stop after drinking it.
const BREW_WATER = 2;
const GROG_SAVING = 2;
// What the Cask can make, best first. "from" turns into "makes", which has to be the same shape. "water" is the squares of Water it takes,
// "saves" is how much less Water the next stop needs after drinking it, and "cheer" is how happy it makes the crew.
const BREWS = [
  { from: "Hops", makes: "Grog", water: BREW_WATER, saves: GROG_SAVING, cheer: CHEER.grog },
  { from: "Single Hop", makes: "Half Pint", water: 1, saves: 1, cheer: CHEER.halfPint },
];

// Dropping anchor to rest, instead of sailing to a new place. It uses this share of the Food and Water that the next stop
// would, rounded up, and heals everyone who is hurt. The symbols are places on art/stops.png.
const REST = { share: 0.5 };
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
  chest: 2,          // points for an island chest or cache: its distance from the boat x the island's risk x this
  wreck: 1,          // the same, for a find on a dive
  hurt: 2,           // those points are multiplied by this if the person who opens it is hurt
  curse: 200,        // points for trading with someone who curses you
  recruit: 50,       // points for each person who joins along the way
  relic: 50,         // points for each Relic in the hold at the end, or left on an altar
};
const BEST_RUNS = 10;  // how many voyages the leaderboard keeps

// The online leaderboard only shows voyages from the same season. Add 1 to this after a change that makes the old scores unfair,
// and everyone starts again with an empty one. The old scores are kept in the database.
const SEASON = 1;

// Voyages played by Claude, for you to beat. They are always in the running for the leaderboard kept in your browser.
const RIVALS = [
  { score: 14560, stops: 27, crew: "Claude: Marlow, Pip, Wren", ending: "Sank in the deep mist" },
  { score: 11680, stops: 22, crew: "Claude: Pip, Sable, Quill", ending: "Sank in the deep mist" },
  { score: 4468, stops: 17, crew: "Claude: Sable, Bracken, Wren", ending: "Ran out of Food in the mist" },
  { score: 4086, stops: 13, crew: "Claude: Marlow, Quill, Wren", ending: "Ran out of Food in the deep mist" },
  { score: 2712, stops: 17, crew: "Claude: Pip, Quill, Bracken", ending: "Ran out of Water in the mist" },
];

// Traders are generous: for every this many squares you offer, one more is free. So with 2, offering 2 squares buys 3.
const FREE_SQUARE = 2;

// What waits on the dock at the start, by item name.
const STARTING_CARGO = ["Water", "Water", "Planks", "Rope", "Cannon",
  "Food", "Cannonballs", "Food"];

// What items do on islands. Hook: crew can climb rocks, but each counts as ROCK_RISK hexes.
// Rope: hexes at least FAR_HEXES from the boat have their risk multiplied by ROPE_RISK.
const ROCK_RISK = 2;
const FAR_HEXES = 6;
const ROPE_RISK = 0.5;

// The words a Spyglass uses for danger. Below the first number is low, and from the second is high.
// "stop" is the chance of damage, and "island" is the chance of getting hurt on each hex, and "dive" the same, as percentages.
const DANGER_LEVELS = { stop: [30, 50], island: [1.5, 2.5], dive: [3, 5] };

// The areas of the voyage, in order. You start in the first and choose when to sail on.
//   after:    how many stops you must make in the area before, until the way onward appears
//   needs:    what must be aboard to go there. It isn't used up.
//   risk:     the risk of getting hurt on islands is multiplied by this
//   extraHit: how many more squares each collision smashes
//   bonus:    how many extra items, picked from BONUS_LOOT, come with every find. On an island
//             they are in the last chest that can be reached without crossing a ravine, and are never Planks.
//   distance: how much the score multiplier goes up at every stop
//   coins: when there is a Doubloon to find, the chances of bronze, silver and gold
//   threats:  the most red stops in this area, if that isn't THREAT_MAX
//   reds:     how often red stops turn up, compared with everywhere else
//   rest:     how many stops you get after facing a red one, if that isn't THREAT_REST
//   twins:    the chance, as a percentage, that a new red stop brings a second one, so that both choices are red
//   cheer:    how much happiness every stop here costs, on top of the usual
//   clears:   the ship drifts into this area by itself once it is time. There is nothing to choose, and no way to stay. This is what it says
//   night:    islands are pitch dark. You see the hex that your explorer is on, and with a Lamp the ones touching it
const AREAS = [
  { name: "Calm waters", after: 0, needs: [], risk: 1, extraHit: 0, bonus: 0, distance: 0.1, coins: [75, 22, 3],
    text: "Blue sky, and land never far away." },
  { name: "The mist", after: 4, needs: ["Lamp"], risk: 1.25, extraHit: 2, bonus: 1, distance: 0.2, coins: [50, 38, 12],
    text: "Richer pickings and harder knocks. There is no way back." },
  { name: "The deep mist", after: 4, needs: ["Lamp", "Spyglass"], risk: 1.5, extraHit: 4, bonus: 2, distance: 0.3, coins: [25, 45, 30],
    text: "Nobody who charted it came home. There is no way back." },
  { name: "The storm", after: 4, needs: ["Lamp", "Spyglass"], risk: 1.75, extraHit: 5, bonus: 1, distance: 0.4, coins: [10, 40, 50], threats: 8,
    text: "Thunder, black water, and hardly anywhere to land. There is no way back." },
  { name: "The silent night", after: 10, needs: [], risk: 2.25, extraHit: 7, bonus: 0, distance: 0.5, coins: [5, 35, 60], threats: 99, reds: 1.6, rest: 1, twins: 8, cheer: -2, night: true,
    clears: "The storm blows itself out. The sea goes flat, the stars come out, and there is not a sound anywhere. It is worse.",
    text: "Flat water, bright stars, and something listening. There is no way back." },
];
// After this many stops in the last area the sun comes up, and the voyage starts again from the first area with everything you have.
const DAWN = { after: 10, text: "The sky turns grey, then gold. Somehow the night is over, and the gulls are back. You have sailed right round the world, and the ship and the crew are worn to the bone. Nobody was meant to get this far." };
// From then on everything is far harder, so that hardly anyone lasts long. Each of these counts again for every extra lap.
//   wear:     the chance, as a percentage, that the hull gives way somewhere at each stop, whatever happens there. Not at traders
//   risk:     how many times riskier it gets on islands and dives
//   extraHit: how many more squares each collision smashes
//   cheer:    how much more happiness every stop costs
//   hunger:   how much more Food and Water the crew need at every stop
//   recruits: what the chance of someone joining is multiplied by
//   reds:     how many times more often red stops turn up. There is no limit to them, and no rest in between
const LAP = { wear: 60, risk: 3, extraHit: 4, cheer: -6, hunger: 2, recruits: 0.2, reds: 2 };
// The chance, as a percentage, that a Doubloon turns up with the other finds: on an island, on a dive, among floating crates, in a
// Chest, and anywhere else that gives you something.
const COIN_CHANCE = 30;

// Rare things that only turn up in these AREAS, counting from 1: the storm and the silent night. Each kind of place has its own list, and
// the chance, as a percentage, that it has one of them. There is never a second one of anything while you have it, apart from Medicine.
//   chest:  inside a locked Chest          stop:   with the finds at a battle, a wreck or anywhere else you don't land
//   adrift: in one of the floating crates  dive:   on a sunken wreck
//   island: in the furthest crate          temple: the same, on an island with an altar          trade:  for sale at a trader
const LATE_AREAS = [4, 5];
const LATE_FINDS = {
  chest: { chance: 45, items: ["Concertina", "Hourglass", "Medicine"] },
  stop: { chance: 35, items: ["Figurehead", "Medicine", "Ship's Cat"] },
  adrift: { chance: 60, items: ["Ship's Cat"] },
  dive: { chance: 60, items: ["Figurehead", "Medicine"] },
  island: { chance: 45, items: ["Medicine", "Hourglass", "Concertina"] },
  temple: { chance: 70, items: ["Voodoo Doll"] },
  trade: { chance: 100, items: ["Voodoo Doll", "Concertina", "Medicine"] },
};

// Something listed twice is twice as likely. More Planks than this mostly get left behind for lack of room.
// Traders will take these, but never sell them. Look for them in Chests.
const NEVER_SOLD = ["Lamp", "Spyglass"];
const BONUS_LOOT = ["Food", "Water", "Food", "Water", "Planks", "Hops"];

// The rows of art/island.png, in order.
const GROUND = ["sand", "grass", "rock", "ravine", "bridge", "fog", "paving", "altar", "hops", "chickens", "pigs", "goats", "trodden"];
// What is scattered over the islands. These are only for show. The numbers are places on art/props.png, which has 8 in each
// row, so 0 to 7 are the first row. "palms" and "trees" are places in the row of trees on art/island.png. Not used yet: 5 a
// wild pig, 18 and 19 cows, 45 pebbles, 54 coconuts, 55 a bottle, 57 an anchor.
const SCENERY = {
  rocks: [40, 41, 42, 43, 44, 46, 47],
  shrubs: [24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 58],
  animals: [60],
  beach: [33, 33, 48, 49, 50, 51, 52, 53, 56],
  logs: [61, 62],
  palms: [0, 1, 2, 3, 4],
  trees: [0, 3, 5, 5, 6, 7, 7],
};

// Every island has a parrot, unless there is one aboard already. PARROT is its place on art/props.png. Anyone who walks up to it has TAME_CHANCE, as a
// percentage, of bringing it back as an item. Otherwise it flies away. Each one aboard eats PARROT_EATS more Food at every stop.
// On an island it stands on a red case, so that it stands out. PARROT_CASE is the place of that on art/items.png.
const CAMPFIRE = 63;     // its place on the same sheet
const PARROT = 59, PARROT_CASE = 87, TAME_CHANCE = 10, PARROT_EATS = 1;

// Patches of ground on islands. Crossing one gives you something, once each visit: "gives" lists what
// it can be, with the chance of each as a percentage, which add up to 100. "ground" is its
// row above, and "pictures" are what stands on its hexes, from art/props.png.
// With "animals: true" only one of its hexes has a picture, so there is one animal to each field.
const FIELDS = [
  { name: "Hop Field", always: [2, 3, 4, 5], gives: [{ chance: 70, finds: ["Hops"] }, { chance: 30, finds: ["Single Hop", "Single Hop"] }], ground: "hops", pictures: [21, 23, 20, 22] },
  { name: "Chicken Run", gives: [{ chance: 45, finds: ["Raw Chicken"] }, { chance: 45, finds: ["Raw Chicken Leg", "Raw Chicken Leg"] }, { chance: 10, finds: ["Raw Chicken Leg"] }], ground: "chickens", animals: true, pictures: [12, 17, 15, 14, 13, 16] },
  { name: "Pig Wallow", gives: [{ chance: 50, finds: ["Raw Pork"] }, { chance: 50, finds: ["Raw Pork Leg"] }], ground: "pigs", animals: true, pictures: [4, 1, 2, 3, 0] },
  { name: "Goat Hill", gives: [{ chance: 50, finds: ["Raw Goat"] }, { chance: 50, finds: ["Raw Goat Leg"] }], ground: "goats", animals: true, pictures: [6, 8, 10, 11, 9, 7] },
];
// "always" lists the areas where every island that has any fields has this one.
const FIELD_SIZE = 4;    // the most hexes in each one

// Ships are named with one word from each list, such as the Crimson Gull.
const SHIP_FIRST = ["Crimson", "Salty", "Sorry", "Laughing", "Black", "Drunken", "Gilded", "Hollow", "Merry", "Second", "Weeping", "Lucky"];
const SHIP_SECOND = ["Gull", "Widow", "Promise", "Mermaid", "Biscuit", "Duchess", "Magpie", "Lantern", "Fortune", "Barnacle", "Sparrow", "Apology"];
// What became of a wreck. Each one follows "She ".
const SHIP_FATES = ["went down in a storm that nobody else saw", "struck the only rock for a hundred miles", "was sunk by her own cannon",
  "was abandoned halfway through supper", "trusted the wrong lighthouse", "was lost in a bet, and then lost at sea",
  "followed a mermaid into the shallows", "sailed in circles until she gave up"];

// The chance that each crew member is lured by sirens, as a percentage, depending on how happy the crew are.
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
//   sure: with "adrift", something that is always in one of the empty ones, unless it can't turn up (see "notWith")
//   adrift: the finds float in the water, in CONTAINERS to click on. This is the chance that each one is
//           there at all, as a percentage. "empties" is how many more containers have nothing in them.
//   recruit: the chance, as a percentage, that someone from CREW offers to join instead of the finds
//   spin:   true if everything in the hold is thrown into new places
//   grab:   true if one item is taken from the hold. Bigger items are easier to grab.
// "port" is somewhere to move things about and swap crew. "always" is what is on the dock there for nothing, and "cooked" is how
// many cooked meals there are too, each picked at random.
// "threat: true" makes it a red choice that stays on offer until you face it, even in the next area.
// There is only ever one on offer, so there is always another way to go, except now and then in an area with "twins". Mild ones have these instead of damage:
//   loses:  how many squares of cargo it uses up, such as { Food: 2 }
//   unpaid: the damage it does instead, if there isn't enough aboard to lose
//   tires:  true if someone gets hurt
//   gloom:  true if it makes the crew a little unhappier, or "everyone" if it is a lot. See CHEER
//   (grab, from the list above, works here too)
// "rarity" makes a stop turn up less often in an area: { 4: 0.5 } is half as often as usual in the fourth one.
// "lure: true" means there are no chances: the outcome with damage happens if anyone is LURED.
// An island has "island" instead: "risk" is the chance of getting hurt per hex walked, as a
// percentage, "rocks" is the share of hexes that are blocked, and "chests" lists what there is to find, from the nearest to the
// furthest from the boat: a "Chest", which is carried back locked, one of the CRATES by name, or "Crate" for any of them.
//   "hidden" is what an extra chest holds, which only shows up if you have a Lamp aboard.
//   With "ravine: true" a ravine splits the island, and the last chest is on the far side.
//   "lush" is how thick the plants are. 1 is normal, and they are only for show.
//   "altar: true" adds an altar with paving around it, where Relics can be left.
//   "fields" is how many different FIELDS the island has, picked at random.
//   "pickups" are items lying in the open. You can only find each one once in a voyage.
//   "sometimes" lists items that might be lying in the open, with the chance of each as a percentage. These can be found again.
//   "campfire" is the chance, as a percentage, of a campfire. Walking to it heals everyone and cheers them up, once each visit.
//   "washedUp" is the fewest and the most heaps of broken planks on its beaches. Each one gives Loose Planks.
//   "fog: true" hides rocks and ravines until the crew are next to them. "shifts: true" moves them after every trip.
// A wreck has "dive" instead: "risk" is the chance of getting hurt per hex at the surface, as a percentage, which goes up with
// depth. "loot" lists what the crates and barrels hold, from the shallowest to the deepest, and "empties" is how many more hold
// nothing. "hidden" can only be seen with a Lamp, "strange" is in something that might bite, and "timbers" block the way.
//   "lying" lists items that lie in the open on the wreck, where anyone can see what they are.
//   "sharks" is how many swim around it. Nobody can swim through one, and it is riskier right beside them. They move after every dive.
// "boost" means having every item in "needs" aboard switches outcomes to their "boosted" chances.
// If there is a "uses" item, one of them is used up.
// "without" names an item that you do very badly without: with none aboard, outcomes switch to their "unarmed" chances.
// A trader has "trade" instead of outcomes: everything in "always", plus one pick from "oneOf".
//   "ghostly: true" makes the shop look haunted.
//   "curse" lists what might happen to you after a trade: "hurt" (someone gets hurt) or "hole" (one hole in the hull).
// How often a "threat" turns up: the chance each time new places are offered, as a percentage, the most in
// each area, and how many stops you get after facing one before the next.
const THREAT_CHANCE = 40;
const THREAT_MAX = 2;
const THREAT_REST = 2;
// The chance that each of the crew gets hurt at a "threat", as a percentage. Anyone who was already hurt dies instead.
const THREAT_HURTS = 30;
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
// Hexes right beside a shark are SHARK_RISK times as risky. A shark swims up to SHARK_SWIM hexes away after each dive.
const SHARK_RISK = 3;
const SHARK_SWIM = 4;
const HARPOON_HELPS = 0.5;     // what a Harpoon multiplies that extra risk by
const EVENTS = [
  // ----- Calm waters -----
  { name: "Quiet Island", kind: "island", tag: "Island", symbol: 0, areas: [1, 5], called: "{name}", text: "A quiet island. Palm trees, a still beach, and no footprints.",
    names: ["Parrot's Rest", "Little Biscuit", "Saint Agnes", "Turtleback", "Widow's Garden"],
    island: { risk: 1, rocks: 0.18, campfire: 20, sometimes: { Lockpick: 40, Water: 20 }, washedUp: [1, 2], fields: 1, chests: ["Food crate", "Crate", "Chest"] } },
  { name: "Overgrown Island", kind: "island", tag: "Jungle", symbol: 1, areas: [1, 5], called: "{name}", text: "An overgrown island. Something in the trees goes quiet as you land.",
    names: ["Bramble Cay", "Old Tangle", "Green Molly", "The Thicket", "Snakeroot"],
    island: { risk: 2, rocks: 0.28, campfire: 20, sometimes: { Lockpick: 40, Water: 20 }, washedUp: [1, 2], lush: 1.8, fields: 1, ravine: true, hidden: ["Chest"], chests: ["Food crate", "Crate", "Crate", "Chest"] } },
  { name: "Stranded Shipwreck", tag: "Shipwreck", symbol: 2, areas: [1, 5], rarity: { 5: 0.5 }, called: "The wreck of the {ship}", text: "She {fate}. Her lamps are still lit.", 
    dive: { risk: 1.2, timbers: 4, empties: 2, lying: ["Cannon"], loot: ["Planks", "Food", "Pump", "Planks", "Hook"], hidden: "Chest", strange: "Chest" } },
  { name: "Narrow Reef", tag: "Reef", symbol: 3, areas: [1], called: "{name}", text: "A gap in the reef, with something glinting beyond it.",
    names: ["The Shark's Grin", "Needle Pass", "The Broken Comb", "Captain's Regret"], outcomes: [
    { chance: 60, text: "You slip through and find a stash on the far side.", finds: ["Spyglass", "Chest", "Water"] },
    { chance: 40, text: "The reef bites into the hull.", damage: ["collision"] },
  ] },
  { name: "Drifting Crates", tag: "Lost cargo", symbol: 4, areas: [1], called: "Cargo from the {ship}", text: "Crates bobbing on the swell, with no ship in sight.", outcomes: [
    { chance: 100, text: "Crates and barrels knock against the hull. Click one to see what's inside.", finds: ["Food", "Rope", "Pump"], adrift: 65, sure: "Lockpick", empties: 2 },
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
  { name: "Ship Battle", tag: "Battle", symbol: 9, areas: [1, 2, 5], called: "The {ship}", text: "A pirate ship under black sails, and she has seen you.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, without: "Cannon", outcomes: [
    { chance: 35, boosted: 75, unarmed: 4, text: "They surrender without firing a shot.", finds: ["Chest", "Food", "Weapon"], recruit: 40 },
    { chance: 40, boosted: 20, unarmed: 6, text: "You win, but not before they land a shot.", finds: ["Chest", "Cannonballs", "Planks"], damage: ["cannonball"] },
    { chance: 25, boosted: 5, unarmed: 90, text: "They rake your hull with cannon fire and ram you before you escape.", damage: ["cannonball", "cannonball", "collision"] },
  ] },
  { name: "Trade Post", kind: "trader", tag: "Trader", symbol: 10, areas: [1, 2], called: "{name}", text: "A trade post. Lanterns on a jetty, and someone waving you in.",
    names: ["The Rusty Anchor", "Honest Tom's", "Barnacle Bess's", "The Last Lantern"],
    trade: { oneOf: ["Food", "Water"], always: ["Nails", "Cannonballs", "Pump", "Cask", "Storage box"] } },
  { name: "Port", kind: "port", tag: "Port", symbol: 32, areas: [1, 2, 3], rarity: { 1: 0.5, 2: 0.5, 3: 0.5 }, called: "{name}", text: "A harbour town behind a stone quay. Plenty of sailors here are looking for a ship.",
    names: ["Gannet Port", "Widow's Port", "Lantern Port", "Crooked Port", "Saltmouth Port", "Brinewick Port", "Last Light Port", "Old Maggie's Port"],
    port: { always: ["Grog"], cooked: 1 } },

  // ----- The mist -----
  { name: "Fogbound Island", kind: "island", tag: "Foggy island", symbol: 11, areas: [2], called: "{name}", text: "An island wrapped in fog. You can only see the ground around your feet.",
    names: ["Lost Sunday", "Grey Hannah", "The Muffled Isle", "Nobody's Acre", "Whisper Cay"],
    island: { risk: 1.5, rocks: 0.22, campfire: 20, sometimes: { Lockpick: 40, Water: 20 }, washedUp: [1, 2], fields: 2, fog: true, pickups: ["Stove"], chests: ["Food crate", "Crate", "Chest"] } },
  { name: "Whirlpool", tag: "Whirlpool", symbol: 12, areas: [2, 4, 5], threat: true, called: "{name}", text: "A whirlpool, turning slowly. It has swallowed better ships than yours.",
    names: ["The Drain", "Old Dizzy", "The Devil's Teacup", "Mother's Spoon"], outcomes: [
    { chance: 40, text: "It spins you round and spits you out, along with someone else's cargo.", finds: ["Chest", "Food", "Water", "Lamp"], spin: true },
    { chance: 60, text: "It spins you round and throws you against the rocks.", damage: ["collision"], spin: true },
  ] },
  { name: "Sea Creature", tag: "Sea monster", symbol: 13, areas: [2, 3, 4, 5], threat: true, called: "{name}", text: "Something with too many arms has taken an interest in your hold.",
    names: ["Long Meg", "The Collector", "Uncle Inkwell", "Old Many-Hands"],
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 40, boosted: 80, text: "It thinks better of it, and drops what it was holding.", finds: ["Chest", "Water", "Planks", "Hook"] },
    { chance: 60, boosted: 20, text: "It cracks the hull and reaches inside.", damage: ["collision"], grab: true },
  ] },

  { name: "Tangled Rigging", tag: "Ropes", symbol: 14, areas: [2], threat: true, text: "The ropes have knotted themselves in the night. Someone will have to climb up.", outcomes: [
    { chance: 100, text: "The knots come loose, all at once.", tires: true },
  ] },
  { name: "Cold Fog", tag: "Cold fog", symbol: 15, areas: [2], threat: true, text: "A fog that gets into your boots, and then into your thoughts.", outcomes: [
    { chance: 100, text: "It lifts in the end, but it leaves something behind.", gloom: true },
  ] },
  { name: "Foul Current", tag: "Current", symbol: 16, areas: [2], threat: true, text: "The sea is running the wrong way, and it wants you to come too.", outcomes: [
    { chance: 100, text: "You row against it for hours. It's thirsty work.", loses: { Water: 4 } },
  ] },

  // ----- The mist and the deep mist -----
  { name: "Nameless Temple", kind: "temple", tag: "Temple", symbol: 17, areas: [2, 3, 4, 5], rarity: { 4: 0.5, 5: 0.5 }, called: "{name}", text: "Black steps, worn by something that wasn't feet, climb to an altar older than the sea. The stones are warm.",
    names: ["Yhl-Gothar", "The Listening Stones", "The Place Beneath", "Where It Dreams", "The Wrong Angle"],
    island: { risk: 1.5, rocks: 0.2, campfire: 20, sometimes: { Lockpick: 40, Water: 20, "Wicker Basket": 50 }, washedUp: [1, 2], altar: true, fields: 2, chests: ["Food crate", "Crate", "Chest"] } },

  // ----- The deep mist -----
  { name: "The Other Ship", tag: "Your ship?", symbol: 18, areas: [3, 5], threat: true, text: "She is exactly like yours, down to the scratches. Your own crew are waving from her rail.", outcomes: [
    { chance: 100, text: "By morning she has gone. Nobody wants to say which of you was the real one.", grab: true },
  ] },
  { name: "The Voice Below", tag: "Voice", symbol: 19, areas: [3, 5], threat: true, text: "Something under the ship is saying everyone's name, slowly, as if it is learning them.", outcomes: [
    { chance: 100, text: "It stops when it reaches the last of you. Nobody sleeps.", gloom: "everyone" },
  ] },
  { name: "Shifting Island", kind: "island", tag: "Moving island", symbol: 20, areas: [3, 4], rarity: { 4: 0.15 }, called: "{name}", text: "An island half hidden in fog, that won't hold still. The rocks move whenever you do.",
    names: ["The Unfinished Isle", "Yesterday", "The Island That Blinked", "Elsewhere", "Not Here"],
    island: { risk: 2, rocks: 0.25, campfire: 20, sometimes: { Lockpick: 40, Water: 20, "Wicker Basket": 50 }, washedUp: [1, 2], fields: 2, shifts: true, fog: true, ravine: true, chests: ["Food crate", "Crate", "Chest", "Chest"] } },
  { name: "Ghost Ship", kind: "trader", tag: "Ghost trader", symbol: 21, areas: [3, 5], rarity: { 5: 0.4 }, called: "The ghost of the {ship}", text: "She {fate}. Her crew would still like to trade.",
    trade: { oneOf: ["Chest", "Hook"], always: ["Food", "Water", "Planks", "Cask", "Weapon", "Storage box"], curse: ["hurt", "hole"], ghostly: true } },
  { name: "Sirens", tag: "Sirens", symbol: 22, areas: [3, 5], called: "{name}", text: "Singing, from the rocks. Only a happy crew can be trusted not to listen.", lure: true,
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

  // ----- The storm. There are no traders and hardly any land, so Food and Water come from battles and wrecks. -----
  { name: "Storm Battle", tag: "Storm battle", symbol: 27, areas: [4], called: "The {ship}", text: "She comes out of the rain with every gun showing. There is nowhere to hide from her.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars back at the thunder." }, without: "Cannon", outcomes: [
    { chance: 35, boosted: 70, unarmed: 4, text: "A wave turns her side on to your guns, and her crew think better of it.", finds: ["Chest", "Food", "Water", "Weapon"], recruit: 30 },
    { chance: 40, boosted: 22, unarmed: 6, text: "You win, but her guns and the sea both get a say.", finds: ["Food", "Water", "Planks", "Cannonballs"], damage: ["cannonball", "cannonball"] },
    { chance: 25, boosted: 8, unarmed: 90, text: "She rides down a wave and straight into you.", damage: ["collision", "cannonball", "cannonball"] },
  ] },
  { name: "Storm Wreck", tag: "Sharks", symbol: 28, areas: [4], called: "The wreck of the {ship}", text: "She went down tonight, with a full hold. There are fins circling above her.",
    dive: { risk: 1.3, timbers: 5, empties: 1, sharks: 3, lying: ["Cannon"], loot: ["Food", "Planks", "Water", "Food", "Water"], hidden: "Relic", strange: "Chest" } },
  { name: "Wreckage", tag: "Wreckage", symbol: 29, areas: [4], called: "What's left of the {ship}", text: "Barrels and broken masts, thrown about by the waves. Somebody was here an hour ago.", outcomes: [
    { chance: 50, text: "You get in among the barrels. Click one to see what's inside.", finds: ["Food", "Water", "Planks", "Nails"], adrift: 70, empties: 2 },
    { chance: 50, text: "A broken mast comes down a wave and straight through the hull.", damage: ["collision"] },
  ] },
  { name: "Lone Survivor", tag: "Raft", symbol: 30, areas: [4], rarity: { 4: 0.5 }, called: "A survivor of the {ship}", text: "Someone on a raft, waving with both arms. No raft should have lasted an hour out here.", outcomes: [
    { chance: 50, text: "You haul them up out of the waves, along with what they had left.", finds: ["Water", "Planks"], recruit: 100 },
    { chance: 20, text: "By the time you reach the raft there is nobody on it. The supper is still warm.", finds: ["Food", "Water"] },
    { chance: 30, text: "The survivor was the bait. The rest of them come over the rail, take what they like, and leave a hole behind.", damage: ["cannonball"], grab: true },
  ] },

  // ----- The silent night. Most of its stops are also found in other areas, above. -----
  { name: "Unlit Ship", tag: "No lights", symbol: 31, areas: [5], threat: true, called: "The {ship}", text: "A ship with every lamp out, and nobody on deck. She is coming straight for you without a sound.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon is the first thing anyone has heard all night." }, outcomes: [
    { chance: 20, boosted: 65, text: "She slides past, close enough to touch. Things have been left on her rail, as if for you.", finds: ["Chest", "Food", "Water"] },
    { chance: 80, boosted: 35, text: "She does not turn. She does not even creak. She goes through your side and on into the dark.", damage: ["collision", "collision"] },
  ] },
];
