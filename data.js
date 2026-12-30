// ---------- DATA: change these to change the game ----------

// The ship's hold, seen from above: stern (back) on the left, bow (front) on the right.
// # is a usable square, . is not.
const HOLD = [
  ".#######..",
  "#########.",
  "##########",
  "#########.",
  ".#######..",
];

// How many squares along the edge of the hull one collision breaks.
const HIT_SIZE = 3;

// How many stops a smashed square can go unrepaired before it floods. After that, the water spreads
// FLOOD_SPREAD squares further at every stop. If the whole hold floods, the ship sinks.
const FLOOD_STOPS = 2;
const FLOOD_SPREAD = 2;

// Every kind of item: its name, colour, shape, and the text shown when you hover over it.
// "fixed" items can't be moved once you have set sail, unless damage knocks them loose.
// "repairs" is how many smashed squares the item can mend. Mending uses it up.
const ITEMS = [
  { name: "Water",       color: "#4f8fa8", shape: ["##", "##"],
    text: "Fresh barrel water. Yer crew drinks at least one square each stop. Three dry stops and the voyage ends." },
  { name: "Planks",      color: "#a9794a", shape: ["####"], repairs: 4,
    text: "Sturdy timber. Patches up to four damaged hull squares and stops the flooding, and might prove handy ashore. Used up when spent." },
  { name: "Lamp",        color: "#e0b04a", shape: ["#"],
    text: "A steady flame against the dark. Improves your odds in gloomy places, and may reveal hidden paths ashore." },
  { name: "Rope",        color: "#c2a878", shape: ["##", "#."],
    text: "Strong and well-tied. Lowers the risk of injury on far-off ground ashore." },
  { name: "Cannon",      color: "#7b858a", shape: ["###", ".#."], fixed: true,
    text: "Heavy iron for heavy trouble. Improves your odds in a Ship Battle. Needs cannonballs to fire." },
  { name: "Chest",       color: "#b8653c", shape: ["##", "##"],
    text: "Locked tight. Someone with a talent for locks could open it and see what's inside." },
  { name: "Relic",       color: "#8d6bb0", shape: ["##.", ".##"],
    text: "Strange and old. Something about it feels wrong." },
  { name: "Hook",        color: "#64a08a", shape: ["#..", "###"],
    text: "A sturdy iron hook. Lets your crew haul themselves over rocky ground, and it's never used up." },
  { name: "Food",        color: "#c9605a", shape: ["##"],
    text: "Hardtack and salt pork. Yer crew chews through at least one square at every port o' call. Go three stops without and the whole crew starves, ending the voyage." },
  { name: "Spyglass",    color: "#d3954f", shape: ["###"],
    text: "Peer through the mist. While it's in the hold, you can see the dangers waiting at each destination." },
  { name: "Cannonballs", color: "#5f6f86", shape: ["##.", "###"],
    text: "Iron shot for a cannon. Useless alone, and one set is used up in each battle." },
  { name: "Hammock",     color: "#9fb36b", shape: ["##"], fixed: true,
    text: "A place to sleep. Every sailor who needs one must have one, or you can't set sail." },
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
  { fromStop: 1, uses: 1 },
  { fromStop: 4, uses: 2 },
  { fromStop: 8, uses: 3 },
];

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
  recruit: 50,       // points for each person who joins along the way
  relic: 50,         // points for each Relic in the hold at the end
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

// The areas of the voyage, in order. You start in the first and choose when to sail on.
//   after:    how many stops you must make in the area before, until the way onward appears
//   needs:    what must be aboard to go there. It isn't used up.
//   risk:     the risk of getting hurt on islands is multiplied by this
//   extraHit: how many more squares each collision smashes
//   bonus:    how many extra items, picked from BONUS_LOOT, come with every find. On an island
//             they are in the last chest.
//   distance: how much the score multiplier goes up at every stop
const AREAS = [
  { name: "Calm waters", after: 0, needs: [], risk: 1, extraHit: 0, bonus: 0, distance: 0.1,
    text: "Blue sky, and land never far away." },
  { name: "The mist", after: 4, needs: ["Lamp"], risk: 1.25, extraHit: 1, bonus: 1, distance: 0.2,
    text: "Richer pickings and harder knocks. There is no way back." },
  { name: "The deep mist", after: 4, needs: ["Lamp", "Spyglass"], risk: 1.5, extraHit: 2, bonus: 2, distance: 0.3,
    text: "Nobody who charted it came home. There is no way back." },
];
const BONUS_LOOT = ["Food", "Water", "Planks"];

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
// One outcome is picked at random when you arrive. A bigger "chance" makes it more likely;
// they add up to 100 within each event, so read them as percentages.
//   finds:  item names you can pick up
//   damage: a list of "collision" (breaks a section of the edge)
//           or "cannonball" (one hole anywhere, even the middle)
//   recruit: the chance, as a percentage, that someone from CREW offers to join instead of the finds
//   spin:   true if everything in the hold is thrown into new places
//   grab:   true if one item is taken from the hold. Bigger items are easier to grab.
// "lure: true" means there are no chances: the outcome with damage happens if anyone is LURED.
// An island has "island" instead: "risk" is the chance of getting hurt per hex walked, as a
// percentage, "rocks" is the share of hexes that are blocked, and "chests" lists what each
// chest holds, from the nearest to the furthest from the boat.
//   "hidden" is what an extra chest holds, which only shows up if you have a Lamp aboard.
//   With "ravine: true" a ravine splits the island, and the last chest is on the far side.
//   "fog: true" hides rocks until the crew are next to them. "shifts: true" moves them after every trip.
// "boost" means having every item in "needs" aboard switches outcomes to their "boosted" chances.
// If there is a "uses" item, one of them is used up.
// A trader has "trade" instead of outcomes: everything in "always", plus one pick from "oneOf".
//   "price" is how many squares you pay for each one you take, if it isn't 1. "curse" lists what
//   might happen to you after a trade: "hurt" (someone gets hurt) or "hole" (one hole in the hull).
const EVENTS = [
  // ----- Calm waters -----
  { name: "Quiet Island", areas: [1], called: "{name}", text: "A quiet island. Palm trees, a still beach, and no footprints.",
    names: ["Parrot's Rest", "Little Biscuit", "Saint Agnes", "Turtleback", "Widow's Garden"],
    island: { risk: 2, rocks: 0.18, chests: [["Food"], ["Water"], ["Cannonballs"]] } },
  { name: "Overgrown Island", areas: [1], called: "{name}", text: "An overgrown island. Something in the trees goes quiet as you land.",
    names: ["Bramble Cay", "Old Tangle", "Green Molly", "The Thicket", "Snakeroot"],
    island: { risk: 4, rocks: 0.28, ravine: true, hidden: ["Chest"], chests: [["Rope"], ["Food", "Food"], ["Lamp"], ["Relic", "Water"]] } },
  { name: "Stranded Shipwreck", areas: [1], called: "The wreck of the {ship}", text: "She {fate}. Her lamps are still lit.", outcomes: [
    { chance: 60, text: "You strip the wreck of anything useful.", finds: ["Planks", "Rope", "Hook"] },
    { chance: 40, text: "You scrape the rocks getting close, but salvage some timber.", finds: ["Planks"], damage: ["collision"] },
  ] },
  { name: "Narrow Reef", areas: [1], called: "{name}", text: "A gap in the reef, with something glinting beyond it.",
    names: ["The Shark's Grin", "Needle Pass", "The Broken Comb", "Captain's Regret"], outcomes: [
    { chance: 50, text: "You slip through and find a stash on the far side.", finds: ["Spyglass", "Chest"] },
    { chance: 50, text: "The reef bites into the hull.", damage: ["collision"] },
  ] },
  { name: "Drifting Crates", areas: [1], called: "Cargo from the {ship}", text: "Crates bobbing on the swell, with no ship in sight.", outcomes: [
    { chance: 65, text: "You haul the good crates aboard.", finds: ["Food", "Rope"] },
    { chance: 35, text: "Every crate is empty, and nailed shut from the inside." },
  ] },
  { name: "Dark Lighthouse", areas: [1], called: "{name}", text: "A lighthouse. Its light went out years ago. Tonight it turns.",
    names: ["Blind Margaret", "The Cold Candle", "Keeper's Folly", "The Last Wick"],
    boost: { needs: ["Lamp"], text: "Your lamp holds back the dark." }, outcomes: [
    { chance: 55, boosted: 80, text: "At the top of the stairs, something is waiting to be taken.", finds: ["Relic", "Lamp"] },
    { chance: 45, boosted: 20, text: "The light leads you straight onto the rocks.", damage: ["collision"] },
  ] },

  // ----- Calm waters and the mist -----
  { name: "Ship Battle", areas: [1, 2], called: "The {ship}", text: "A pirate ship under black sails, and she has seen you.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 30, boosted: 60, text: "They surrender without firing a shot.", finds: ["Chest"], recruit: 40 },
    { chance: 40, boosted: 30, text: "You win, but not before they land a shot.", finds: ["Chest", "Cannonballs"], damage: ["cannonball"] },
    { chance: 30, boosted: 10, text: "They rake your hull with cannon fire and ram you before you escape.", damage: ["cannonball", "cannonball", "collision"] },
  ] },
  { name: "Trade Post", areas: [1, 2], called: "{name}", text: "A trade post. Lanterns on a jetty, and someone waving you in.",
    names: ["The Rusty Anchor", "Honest Tom's", "Barnacle Bess's", "The Last Lantern"],
    trade: { oneOf: ["Food", "Water"], always: ["Rope", "Cannonballs", "Lamp"] } },

  // ----- The mist -----
  { name: "Fogbound Island", areas: [2], called: "{name}", text: "An island wrapped in fog. You can only see the ground around your feet.",
    names: ["Lost Sunday", "Grey Hannah", "The Muffled Isle", "Nobody's Acre", "Whisper Cay"],
    island: { risk: 3, rocks: 0.22, fog: true, chests: [["Water"], ["Food", "Planks"], ["Spyglass"]] } },
  { name: "Whirlpool", areas: [2], called: "{name}", text: "A whirlpool, turning slowly. It has swallowed better ships than yours.",
    names: ["The Drain", "Old Dizzy", "The Devil's Teacup", "Mother's Spoon"], outcomes: [
    { chance: 60, text: "It spins you round and spits you out, along with someone else's cargo.", finds: ["Chest", "Food"], spin: true },
    { chance: 40, text: "It spins you round and throws you against the rocks.", damage: ["collision"], spin: true },
  ] },
  { name: "Sea Creature", areas: [2], called: "{name}", text: "Something with too many arms has taken an interest in your hold.",
    names: ["Long Meg", "The Collector", "Uncle Inkwell", "Old Many-Hands"],
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 45, boosted: 80, text: "It thinks better of it, and drops what it was holding.", finds: ["Chest", "Water"] },
    { chance: 55, boosted: 20, text: "It cracks the hull and reaches inside.", damage: ["collision"], grab: true },
  ] },

  // ----- The deep mist -----
  { name: "Shifting Island", areas: [3], called: "{name}", text: "An island that won't hold still. The rocks move whenever you do.",
    names: ["The Unfinished Isle", "Yesterday", "The Island That Blinked", "Elsewhere", "Not Here"],
    island: { risk: 4, rocks: 0.25, shifts: true, chests: [["Food"], ["Water"], ["Relic", "Chest"]] } },
  { name: "Ghost Ship", areas: [3], called: "The ghost of the {ship}", text: "She {fate}. Her crew would still like to trade.",
    trade: { oneOf: ["Planks", "Chest"], always: ["Food", "Water"], price: 0.5, curse: ["hurt", "hole"] } },
  { name: "Sirens", areas: [3], called: "{name}", text: "Singing, from the rocks. Only a happy crew can be trusted not to listen.", lure: true,
    names: ["The Choir", "Three Sisters", "The Sweet Rocks", "Lullaby Point"],
    boost: { needs: ["Relic"], text: "The Relic hums, and drowns out the song." }, outcomes: [
    { text: "Nobody listens. The rocks are littered with what other ships left behind.", finds: ["Water", "Food"] },
    { text: "Someone at the wheel turns towards the song.", damage: ["collision", "collision"] },
  ] },
  { name: "Still Water", areas: [3], called: "{name}", text: "No wind and no waves. Something enormous is asleep underneath.",
    names: ["The Glass Mile", "The Held Breath", "Hush"], outcomes: [
    { chance: 60, text: "You drift through in silence, gathering what others dropped in their hurry.", finds: ["Water", "Chest"] },
    { chance: 40, text: "It wakes.", damage: ["collision", "collision"] },
  ] },
  { name: "Drowned Temple", areas: [3], called: "{name}", text: "Steps lead down into the sea. The altar at the bottom has a space on it, about the size of a Relic.",
    names: ["The Sunken Bell", "The House of Salt", "The Ninth Stair"],
    boost: { needs: ["Relic"], uses: "Relic", text: "You put the Relic back where it belongs." }, outcomes: [
    { chance: 30, boosted: 95, text: "The doors open, and the sea gives back what it took.", finds: ["Food", "Water", "Planks", "Chest"] },
    { chance: 70, boosted: 5, text: "The doors stay shut, and the water starts to rise.", damage: ["collision", "cannonball"] },
  ] },
];
