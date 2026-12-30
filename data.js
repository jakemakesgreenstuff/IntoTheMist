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

// Every kind of item: its name, colour, shape, and the text shown when you hover over it.
// "fixed" items can't be moved once you have set sail, unless damage knocks them loose.
// "repairs" is how many smashed squares the item can mend. Mending uses it up.
const ITEMS = [
  { name: "Water",       color: "#4f8fa8", shape: ["##", "##"],
    text: "Fresh barrel water. Yer crew drinks at least one square each stop. Three dry stops and the voyage ends." },
  { name: "Planks",      color: "#a9794a", shape: ["####"], repairs: 4,
    text: "Sturdy timber. Patches up to four damaged hull squares, and might prove handy ashore. Used up when spent." },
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
    text: "Every sailor needs a place to sleep. One hammock per crew member, or you can't set sail." },
];

// Who you can pick from at the start of a run, and how many you take.
// Each one needs a Hammock in the hold, so that many are added to the dock.
// "likes" is the item that makes them happy while it is in the hold.
// "picksLocks" means they can open a Chest in the hold, as long as they aren't hurt.
const CREW = [
  { name: "Marlow",  likes: "Spyglass", text: "Has sailed into the mist before. Won't discuss it." },
  { name: "Pip",     likes: "Cannon",   text: "First voyage. Far too cheerful about it." },
  { name: "Sable",   likes: "Lamp",     text: "Never seems to sleep." },
  { name: "Quill",   likes: "Chest",    picksLocks: true, text: "Keeps a diary, and hides it." },
  { name: "Bracken", likes: "Hook",     text: "Can fix anything, slowly." },
  { name: "Wren",    likes: "Rope",     text: "Hears things before anyone else does." },
];
const CREW_SIZE = 3;

// How many stops a hurt crew member takes to recover. Getting hurt again before then kills them.
const HURT_STOPS = 3;

// Each crew member's mood changes their risk on islands. Risk is multiplied by these numbers.
// Happy: healthy, with the item they like aboard. Unhappy: hurt, without it. Content: in between.
const MOOD_RISK = { Happy: 0.7, Content: 1, Unhappy: 1.5 };

// What can be inside a locked Chest, and the fewest and most items it can hold.
const CHEST_LOOT = ["Food", "Water", "Planks", "Rope", "Lamp", "Spyglass", "Cannonballs", "Relic"];
const CHEST_ITEMS = [1, 2];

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

// What waits on the dock at the start, by item name.
const STARTING_CARGO = ["Water", "Water", "Planks", "Lamp", "Rope", "Cannon", "Chest",
  "Hook", "Food", "Spyglass", "Cannonballs", "Food"];

// What items do on islands. Hook: crew can climb rocks, but each counts as ROCK_RISK hexes.
// Rope: hexes at least FAR_HEXES from the boat have their risk multiplied by ROPE_RISK.
const ROCK_RISK = 2;
const FAR_HEXES = 6;
const ROPE_RISK = 0.5;

// Places the ship can sail to. Two different ones are offered each time.
// One outcome is picked at random when you arrive. A bigger "chance" makes it more likely;
// they add up to 100 within each event, so read them as percentages.
//   finds:  item names you can pick up
//   damage: a list of "collision" (breaks a section of the edge)
//           or "cannonball" (one hole anywhere, even the middle)
// An island has "island" instead: "risk" is the chance of getting hurt per hex walked, as a
// percentage, "rocks" is the share of hexes that are blocked, and "chests" lists what each
// chest holds, from the nearest to the furthest from the boat.
//   "hidden" is what an extra chest holds, which only shows up if you have a Lamp aboard.
//   With "ravine: true" a ravine splits the island, and the last chest is on the far side.
// "boost" means having every item in "needs" aboard switches outcomes to their "boosted" chances.
// If there is a "uses" item, one of them is used up.
// A trader has "trade" instead of outcomes: everything in "always", plus one pick from "oneOf".
const EVENTS = [
  { name: "Quiet Island", text: "Palm trees, a still beach, and no footprints.",
    island: { risk: 2, rocks: 0.18, chests: [["Food"], ["Water"], ["Planks"]] } },
  { name: "Overgrown Island", text: "Something in the trees goes quiet as you land.",
    island: { risk: 4, rocks: 0.28, ravine: true, hidden: ["Chest"], chests: [["Rope"], ["Food", "Food"], ["Planks", "Lamp"], ["Relic", "Water"]] } },
  { name: "Stranded Shipwreck", text: "A broken hull on the rocks. Its lamps are still lit.", outcomes: [
    { chance: 60, text: "You strip the wreck of anything useful.", finds: ["Planks", "Rope"] },
    { chance: 40, text: "You scrape the rocks getting close, but salvage some timber.", finds: ["Planks"], damage: ["collision"] },
  ] },
  { name: "Ship Battle", text: "Black sails ahead, and they have seen you.",
    boost: { needs: ["Cannon", "Cannonballs"], uses: "Cannonballs", text: "Your cannon roars." }, outcomes: [
    { chance: 30, boosted: 60, text: "They surrender without firing a shot.", finds: ["Chest"] },
    { chance: 40, boosted: 30, text: "You win, but not before they land a shot.", finds: ["Chest", "Cannonballs"], damage: ["cannonball"] },
    { chance: 30, boosted: 10, text: "They rake your hull with cannon fire and ram you before you escape.", damage: ["cannonball", "cannonball", "collision"] },
  ] },
  { name: "Trade Post", text: "Lanterns on a jetty, and someone waving you in.",
    trade: { oneOf: ["Food", "Water"], always: ["Planks", "Rope", "Cannonballs", "Lamp"] } },
  { name: "Narrow Reef", text: "A gap in the rocks, with something glinting beyond it.", outcomes: [
    { chance: 50, text: "You slip through and find a stash on the far side.", finds: ["Spyglass", "Chest"] },
    { chance: 50, text: "The reef bites into the hull.", damage: ["collision"] },
  ] },
  { name: "Drifting Crates", text: "Cargo bobbing in the fog, with no ship in sight.", outcomes: [
    { chance: 65, text: "You haul the good crates aboard.", finds: ["Food", "Rope"] },
    { chance: 35, text: "Every crate is empty, and nailed shut from the inside." },
  ] },
  { name: "Dark Lighthouse", text: "Its light went out years ago. Tonight it turns.",
    boost: { needs: ["Lamp"], text: "Your lamp holds back the dark." }, outcomes: [
    { chance: 55, boosted: 80, text: "At the top of the stairs, something is waiting to be taken.", finds: ["Relic", "Lamp"] },
    { chance: 45, boosted: 20, text: "The light leads you straight onto the rocks.", damage: ["collision"] },
  ] },
];
