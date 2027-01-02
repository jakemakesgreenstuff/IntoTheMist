// The new islands: what there is to find on them, how the crew get about, and the rooms inside the buildings.
// islands-art.js paints them, and has the list of all of them. game.js has the rest of the rules, and comes after this.
// An island of this kind has "isle", which is the copy of it that is being played on.
let newIslands = !window.OLD_ISLANDS;     // checks.html turns them off, and then on again for its own checks of them

const ISLE_AREAS = ["calm", "mist", "deep", "storm", "night"];     // in the order of AREAS

// The rooms. "at" is where the top-left square of the floor is on the picture, and "floor" how many squares it has. "finds" are what might be
// lying about in there, with how likely each is next to the others, and "holds" the fewest and the most of them. "rare" is the chance of each, as a percentage.
const ROOM_SIZE = [560, 544];
const ROOMS = {
  trader: { name: "Trader's hut", at: [35, 123], floor: [10, 6], holds: [3, 4], finds: { Food: 4, Water: 3, Rope: 1, Nails: 1, Hops: 1, Planks: 1 } },
  beachhut: { name: "Beach hut", at: [46, 136], floor: [9, 5], holds: [2, 3], finds: { Food: 3, Water: 3, Rope: 1, Hops: 1, "Loose Planks": 1 } },
  stone: { name: "Stone house", at: [35, 138], floor: [10, 5], holds: [2, 3], finds: { Food: 4, Water: 3, Nails: 2, Lockpick: 1, Hops: 1 } },
  swamphut: { name: "Hut on legs", at: [35, 128], floor: [10, 5], holds: [2, 3], finds: { Water: 3, Food: 2, Hops: 2, Rope: 1, Lockpick: 1 } },
  tent: { name: "Tent", at: [24, 128], floor: [11, 6], holds: [1, 2], finds: { Food: 2, Water: 2, Lockpick: 1, Rope: 1 } },
  lookout: { name: "Lookout", at: [56, 138], floor: [8, 5], holds: [1, 2], finds: { Water: 2, Rope: 1, Cannonballs: 1, Food: 1 }, rare: { Spyglass: 30 } },
  lighthouse: { name: "Lighthouse", at: [35, 132], floor: [10, 6], holds: [2, 3], finds: { Food: 2, Water: 2, Rope: 1, Nails: 1 }, rare: { Lamp: 40 } },
  forge: { name: "Forge", at: [35, 158], floor: [10, 4], holds: [2, 3], finds: { Nails: 4, Planks: 1, Cannonballs: 3 }, rare: { Hook: 20, Cutlass: 15 } },
  fort: { name: "Big fort", at: [24, 138], floor: [11, 5], holds: [3, 4], finds: { Cannonballs: 4, Food: 2, Water: 2, Planks: 1, Lockpick: 1 }, rare: { Flintlock: 12, Cutlass: 12 } },
  fortbad: { name: "Smashed fort", at: [46, 157], floor: [9, 4], holds: [2, 3], finds: { Cannonballs: 4, "Loose Planks": 2, Nails: 1, Lockpick: 1 }, rare: { Cutlass: 12 } },
  tower: { name: "Watchtower", at: [46, 155], floor: [9, 4], holds: [2, 2], finds: { Cannonballs: 3, Water: 1, Rope: 1, Lockpick: 1 }, rare: { Spyglass: 15 } },
  ruin: { name: "Ruined house", at: [35, 178], floor: [10, 4], holds: [2, 2], finds: { "Loose Planks": 3, Nails: 2, Food: 2, Water: 1, Lockpick: 1 } },
  chapel: { name: "Chapel", at: [56, 152], floor: [8, 4], holds: [2, 2], finds: { Water: 2, Food: 1, Lockpick: 2, Hops: 1 } },
  temple: { name: "Temple", at: [35, 136], floor: [10, 5], holds: [1, 2], finds: { Rope: 1, Lockpick: 1, Water: 1 } },
};
// Which room each building of the builder has inside it, and which things are containers, animals and so on.
const ROOM_OF = { hut: "trader", hutlit: "trader", beachhut: "beachhut", stone: "stone", stonelit: "stone", swamphut: "swamphut", camp: "tent", tent: "tent", lookout: "lookout", light: "lighthouse", lightlit: "lighthouse",
  forge: "forge", fort: "fort", fortbad: "fortbad", tower: "tower", ruin: "ruin", chapel: "chapel", temple: "temple", templelit: "temple" };
const CHEST_ROOMS = ["fort", "fortbad", "ruin", "temple", "chapel", "tower", "forge"];     // where a locked Chest is most likely to have been left
const ISLE_LOOT = { crate: ["Crate", 1], crates: ["Crates", 2], barrel: ["Barrel", 1], barrels: ["Barrels", 2], chest: ["Locked Chest", 1] };
const LONE_CHEST = 50;     // the chance, as a percentage, of a Chest on an island with no buildings
const ISLE_ANIMALS = [["Chicken Run", ["hen", "henbrown", "rooster", "chicks"]], ["Pig Wallow", ["pig", "pigroot"]], ["Goat Hill", ["goat", "goatgraze"]]];
const ISLE_BLOCKS = { j: "Thick jungle", b: "Thick bushes", r: "Rocks" };
const STRIDE = 190;     // how long each step takes to show, in thousandths of a second

const roomPictures = {};
for (const name in ROOMS) { roomPictures[name] = new Image(); roomPictures[name].src = `art/rooms/${name}.png`; }

// ---------- CHOOSING ONE ----------

let islesSeen = [];     // the names of the islands already offered on this voyage

const isleHas = (isle, kinds) => isle.has.some(kind => kinds.includes(kind));

// What can be seen of an island from the boat, in words.
function isleText(isle) {
  const list = [...new Set(isle.has.map(kind => ROOM_OF[kind]).filter(Boolean))].map(room => ROOMS[room].name.toLowerCase());
  if (isleHas(isle, ["ring", "ringlit"])) list.push("ring of old stones");
  const size = isle.size < 12 ? "A scrap of an island" : isle.size < 32 ? "A small island" : isle.size < 55 ? "A good-sized island" : "A big island";
  return list.length ? `${size}. You can make out ${listOf(list.map(name => `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`))}.` : `${size}, with nobody on it.`;
}

// Put one of the islands of this area behind an event. The overgrown ones are the bigger half of calm waters, and a temple needs somewhere to leave a Relic.
function giveIsle(event, name) {
  const here = ISLES.list.filter(isle => isle.area === ISLE_AREAS[area]), fresh = here.filter(isle => !islesSeen.includes(isle.name));
  let from = fresh.length ? fresh : here;
  const narrow = test => { const some = from.filter(test); if (some.length) from = some; };
  const middle = [...here].sort((a, b) => a.size - b.size)[Math.floor(here.length / 2)].size;
  if (event.kind === "temple") narrow(isle => isleHas(isle, ["ring", "ringlit", "temple", "templelit"]));
  else if (event.name === "Quiet Island") narrow(isle => isle.size < middle);
  else if (event.name === "Overgrown Island") narrow(isle => isle.size >= middle);
  const isle = name ? ISLES.list.find(one => one.name === name) : pickRandom(from);
  islesSeen.push(isle.name);
  return { ...event, title: isle.name, text: isleText(isle), tag: event.kind === "temple" ? event.tag : "Island", isle: isle.name };
}

// ---------- SETTING IT OUT ----------

const isleLevel = spot => Math.max(1, +spot.tile[1]);

// Can anyone step between two hexes that touch? Cliffs are in the way, except up and down the steps, which go towards the top of the screen.
function canStep(from, to) {
  if (!from || !to || !from.tile || !to.tile) return true;
  const up = (steps, spot) => spot.hex[1] < steps.hex[1] ? isleLevel(spot) <= +steps.tile[1] + 1 : isleLevel(spot) <= isleLevel(steps);
  if (from.tile[0] === "u") return up(from, to);
  if (to.tile[0] === "u") return up(to, from);
  return isleLevel(from) === isleLevel(to);
}

// Is most of this hex under a hill or a volcano?
function underHill(isle, c, r) {
  return isle.hills.some(hill => Math.hypot((ISLES.hexX(c, r) - ISLES.hexX(hill.c, hill.r)) / hill.w, (ISLES.hexY(r) - ISLES.hexY(hill.r)) / (hill.w * ISLES.HILL)) < 0.8);
}

const groundGap = (thing, [c, r]) => Math.hypot(ISLES.hexX(c, r) - thing.x, (ISLES.hexY(r) - thing.y) / ISLES.HILL);

// Work out what is where. Everything that can be found is put on a hex that somebody can walk to.
function layOut(name) {
  const isle = ISLES.open(name), land = new Map(), things = isle.things;
  isle.tiles.forEach((row, r) => row.forEach((tile, c) => {
    if (tile === "..") return;
    land.set(hexKey([c, r]), { hex: [c, r], tile, rock: tile[0] === "r", ravine: /[w]/.test(tile) && !tile.includes("="), bridged: false, unseen: false,
      wild: "jb".includes(tile[0]) || tile.includes("f") || underHill(isle, c, r) });
  }));
  const open = spot => spot && !spot.wild && !spot.rock && !spot.ravine, nearest = (thing, list) => [...list].sort((a, b) => groundGap(thing, a) - groundGap(thing, b))[0];
  const landing = things.find(({ k }) => /^(jetty|pier)/.test(k)) || things.find(({ k }) => /^(boat[1-4]|longboat)$/.test(k)) || things.find(({ k }) => /^boat/.test(k));
  const clear = [...land.values()].filter(open).map(spot => spot.hex), start = nearest(landing || { x: 300, y: 290 }, clear);
  const walkable = () => [...explore(land, start).values()].map(found => found.hex);
  let reached = walkable();
  const taken = new Set([hexKey(start)]), claim = hex => { taken.add(hexKey(hex)); return hex; };
  const free = () => reached.filter(hex => !taken.has(hexKey(hex)));
  const isBeside = hex => neighbours(hex).some(next => reached.some(one => hexKey(one) === hexKey(next)) && canStep(land.get(hexKey(next)), land.get(hexKey(hex))));

  // The buildings, and the ring of stones. Whoever goes there stands on the hex that the building is on, even if it is among the trees.
  const settle = thing => {
    const hex = ISLES.hexUnder(thing.x, thing.y), spot = land.get(hexKey(hex));
    if (spot && !taken.has(hexKey(hex)) && !spot.ravine && (reached.some(one => hexKey(one) === hexKey(hex)) || isBeside(hex))) {
      Object.assign(spot, { wild: false, rock: false });
      return claim(hex);
    }
    const other = nearest(thing, free());
    return other && groundGap(thing, other) < 70 ? claim(other) : null;
  };
  const rooms = [], lost = [];
  let altar = null;
  things.forEach(thing => {
    const kind = ROOM_OF[thing.k], stones = /^ring/.test(thing.k);
    if (!kind && !(stones && !altar)) return;
    const hex = settle(thing);
    if (!hex) { lost.push({ thing, label: kind ? ROOMS[kind].name : "Ring of old stones" }); return; }
    if (stones) { altar = hex; return; }
    const { name, floor: [across, down] } = ROOMS[kind];
    rooms.push({ hex, room: kind, thing, rows: Array(down).fill("#".repeat(across)), col: null, box: null, item: { name, grid: [across, down] }, entered: false, finds: [] });
  });
  if (!altar) altar = rooms.find(({ room }) => room === "temple")?.hex || null;
  reached = walkable();

  // Crates, barrels and driftwood. Any that end up on the same hex are found together.
  // A locked Chest always has a hex to itself.
  const chests = [];
  [...things].sort((a, b) => (b.k === "chest") - (a.k === "chest")).forEach(thing => {
    const wood = thing.k === "drift", [label, amount] = wood ? ["Driftwood", 1] : ISLE_LOOT[thing.k] || [];
    if (!label) return;
    const near = reached.filter(hex => hexKey(hex) !== hexKey(start) && !rooms.some(room => hexKey(room.hex) === hexKey(hex)) && hexKey(hex) !== hexKey(altar || [-1, -1]) && !chests.some(one => hexKey(one.hex) === hexKey(hex) && (thing.k === "chest" || one.labels.includes("Locked Chest"))));
    const hex = nearest(thing, near);
    if (!hex || groundGap(thing, hex) > 48) { lost.push({ thing, label }); return; }
    taken.add(hexKey(hex));
    let chest = chests.find(one => hexKey(one.hex) === hexKey(hex));
    if (!chest) chests.push(chest = { hex, items: [], open: false, drawn: true, things: [], labels: [] });
    chest.things.push(thing);
    chest.labels.push(label);
    if (thing.k === "chest") { chest.items = ["Chest"]; return; }
    for (let i = 0; i < amount; i++) {
      const crate = wood ? null : thing.k.startsWith("barrel") ? CRATES.find(one => one.name === "Food crate") : pickRandom(["Tool crate", "Tool crate", "Timber crate"].map(one => CRATES.find(({ name }) => name === one)));
      const from = crate && crate.from.filter(({ name }) => canTurnUp(name));
      chest.items.push(wood ? "Loose Planks" : pickByChance(from.map(one => ({ ...one, chance: 100 * one.chance / from.reduce((sum, { chance }) => sum + chance, 0) }))).name);
    }
  });

  // Farms and paddocks: each is the hexes of its kind that touch. An animal on its own anywhere else counts as a small one.
  const fields = [], done = new Set(), isReached = hex => reached.some(one => hexKey(one) === hexKey(hex));
  const patch = (from, sort) => { const list = [from]; done.add(hexKey(from)); for (const hex of list) neighbours(hex).forEach(next => { const spot = land.get(hexKey(next)); if (spot && spot.tile[0] === sort && !done.has(hexKey(next))) { done.add(hexKey(next)); list.push(next); } }); return list; };
  const on = (list, kinds) => things.filter(thing => kinds.includes(thing.k) && list.some(hex => hexKey(hex) === hexKey(ISLES.hexUnder(thing.x, thing.y))));
  const addField = (name, hexes, found) => { const way = hexes.filter(isReached); if (way.length) fields.push({ kind: FIELDS.find(kind => kind.name === name), hexes: way, things: found, crossed: false }); };
  land.forEach(({ hex, tile }) => {
    if (!"hd".includes(tile[0]) || done.has(hexKey(hex))) return;
    const hexes = patch(hex, tile[0]);
    if (tile[0] === "h") { addField("Hop Field", hexes, on(hexes, ["hop", "hops"])); return; }
    const [found] = ISLE_ANIMALS.map(([name, kinds]) => [name, on(hexes, kinds)]).sort((a, b) => b[1].length - a[1].length);
    if (found[1].length) addField(found[0], hexes, found[1]);
  });
  ISLE_ANIMALS.forEach(([name, kinds]) => things.filter(thing => kinds.includes(thing.k) && !fields.some(field => field.things.includes(thing))).forEach(thing => {
    const hex = ISLES.hexUnder(thing.x, thing.y), beside = fields.find(field => field.kind.name === name && field.hexes.some(one => hexDistance(one, hex) < 2));
    if (beside) beside.things.push(thing);
    else if (isReached(hex) && !fields.some(field => field.hexes.some(one => hexKey(one) === hexKey(hex)))) addField(name, [hex], [thing]);
  }));

  const spotFor = thing => nearest(thing, reached.filter(hex => hexKey(hex) !== hexKey(start)));
  const fires = things.filter(({ k }) => k === "fire" || k === "camp").map(thing => ({ thing, hex: spotFor(thing.k === "camp" ? { x: thing.x + 21, y: thing.y + 8 } : thing) })).filter(({ hex }) => hex);
  const perches = things.filter(({ k }) => /^parrot/.test(k)).map(thing => ({ thing, hex: spotFor(thing), flown: false })).filter(({ hex }) => hex);
  return { isle, land, start, altar, chests, fields, rooms, fires, perches, fire: fires[0]?.hex || null, perch: null, lost, free };
}

// Decide what is in the rooms, and what else is lying about.
function stockIsle(made, event) {
  const { rooms, chests, start, free } = made, far = place => hexDistance(place.hex, start), deep = [...rooms].sort((a, b) => CHEST_ROOMS.includes(b.room) - CHEST_ROOMS.includes(a.room) || far(b) - far(a));
  const settings = event.island, { sometimes = {} } = settings;
  rooms.forEach(place => {
    const { finds, holds: [fewest, most], rare = {} } = ROOMS[place.room], list = Object.keys(finds).filter(canTurnUp), bag = list.flatMap(name => Array(finds[name]).fill(name));
    place.finds = Array.from({ length: fewest + Math.floor(Math.random() * (most - fewest + 1)) }, () => pickRandom(bag));
    Object.keys(rare).forEach(name => { if (canTurnUp(name) && Math.random() * 100 < rare[name]) place.finds.push(name); });
  });
  // One locked Chest, or two on an island with plenty of buildings, on top of any that were put there in the island builder.
  // With no buildings and none put there, there might be one in the open. It is painted into the island like the crates are.
  deep.slice(0, rooms.length > 2 ? 2 : 1).forEach(place => place.finds.push("Chest"));
  // On clear ground if there is any, where no tree or rock hides it, and as far from the boat as can be.
  const clear = ([c, r]) => !made.isle.things.some(thing => Math.abs(thing.x - ISLES.hexX(c, r)) < 20 && thing.y > ISLES.hexY(r) - 9 && thing.y < ISLES.hexY(r) + 24) && !neighbours([c, r]).some(next => next[1] > r && "jbr".includes(made.land.get(hexKey(next))?.tile[0] || "-"));
  const open = free().sort((a, b) => clear(b) - clear(a) || hexDistance(b, start) - hexDistance(a, start));
  const paintIn = (k, label, [c, r]) => { const thing = { k, x: ISLES.hexX(c, r), y: ISLES.hexY(r), n: 0 }; made.isle.things.push(thing); return { drawn: true, things: [thing], labels: [label] }; };
  const lay = (name, more = {}) => { const hex = open.shift(); if (hex) chests.push({ hex, items: [name], open: false, ...more }); };
  // If a place was chosen for it in the builder it is only ever there. The chance of it is the same.
  const placed = chests.find(isChest), lucky = Math.random() * 100 < LONE_CHEST;
  if (!rooms.length && placed && !lucky) { chests.splice(chests.indexOf(placed), 1); made.isle.things = made.isle.things.filter(thing => !placed.things.includes(thing)); }
  if (!rooms.length && open.length && !placed && lucky) lay("Chest", paintIn("chest", "Locked Chest", open[0]));
  const special = [...(settings.pickups || []).filter(name => !pickedUp.includes(name)), ...Object.keys(sometimes).filter(name => canTurnUp(name) && Math.random() * 100 < sometimes[name])];
  // The building with the most floor to spare.
  const squares = name => cells((ITEMS.find(item => item.name === name) || FOODS.find(item => item.name === name) || ITEMS[0]).shape).length, spare = ({ item: { grid: [c, r] }, finds }) => c * r - finds.reduce((sum, name) => sum + squares(name), 0);
  const roomiest = () => [...rooms].sort((a, b) => spare(b) - spare(a))[0];
  special.forEach(name => rooms.length ? roomiest().finds.push(name) : lay(name, name === "Water" && open.length ? paintIn("barrel", "Barrel", open[0]) : { pickup: name }));
  if (crew.some(person => person.findsCache) && open.length) {
    const some = open.filter(clear), hex = pickRandom(some.length ? some : open);
    open.splice(open.indexOf(hex), 1);
    chests.push({ hex, items: [...CACHE], open: false, cache: true, ...paintIn("crates", "Cache of supplies", hex) });
  }
  // Deeper in, the furthest place has more in it.
  const extra = [...bonusItems(BONUS_LOOT.filter(name => name !== "Planks"))], fullest = roomiest() || [...chests].filter(chest => !isChest(chest) && !chest.labels?.includes("Driftwood")).sort((a, b) => far(b) - far(a))[0];
  if (fullest) (fullest.finds || fullest.items).push(...extra);
  rooms.forEach(place => { place.finds = place.finds.map(name => name === "Chest" ? name : nameKinds(realFinds([name]))[0]); });
  chests.forEach(fillSpot);
  if (fullest) (fullest.finds || fullest.items).push(...lateFind(made.altar ? "temple" : "island"));
}

// The best Lamp aboard, by its full name.
const nameOfLamp = () => ITEMS.find(({ name }) => name === "Lamp").qualities[levelOf("Lamp") - 1].name;

// Land on one of the new islands. Does the same as openIsland in game.js.
function openIsle(event, news) {
  const spotter = crew.find(person => person.findsCache), party = pickParty(), made = layOut(event.isle);
  if (spotter) news += `${spotter.name} spots a cache of supplies! `;
  phase = "island";
  stockIsle(made, event);
  if (parrotsAboard()) { made.isle.things = made.isle.things.filter(thing => !made.perches.some(perch => perch.thing === thing)); made.perches = []; }
  // The fog and the moving ground of the old islands aren't on these: they would hide the islands. The dark of the silent night is.
  island = { ...made, event: { ...event, island: { ...event.island, fog: false, shifts: false } }, risk: islandRisk(event), route: null, loot: [], flown: false, fireOut: false, places: new Map(), piles: [], party, out: [], selected: party[0], hover: null, walking: null, fate: null };
  packs = party.map(makePack);
  if (aboard("Ship's Cat") && Math.random() * 100 < CAT.catches) {
    const caught = pickRandom(CAT.catch);
    island.loot.push(caught);
    news += `The Ship's Cat is off the boat first, and comes back with a ${caught}. `;
  }
  party.forEach(person => island.places.set(person, island.start));
  lookAround();
  paintIsle(made.isle);
  const ashore = listOf(party.map(person => person.name)), staying = crew.filter(person => !party.includes(person)).map(person => person.name);
  const dark = !AREAS[area].night ? "" : aboard("Lamp") ? ` It is night, and the ${nameOfLamp()} lights ${["one hex", "two hexes", "three hexes"][lampReach() - 1]} around whoever you send.` : " It is night, and without a Lamp nobody can see past their own feet.";
  say(news + `${titleOf(event)}:${dark} ` + (party[0].hurt ? `Everyone is hurt, so only ${ashore} will risk it.${onLastLegs(party[0]) ? " Getting hurt again would kill them." : ""}`
    : `${ashore} ${party.length > 1 ? "go" : "goes"} ashore${staying.length ? `, and ${listOf(staying)} ${staying.length > 1 ? "stay" : "stays"} aboard` : ""}. Click somewhere to see the way there, and again to walk. Every step is a risk, and they have to get back to the boat.`));
}

// ---------- GOING ABOUT ----------

const sameHex = (a, b) => Boolean(a && b) && hexKey(a) === hexKey(b);
const roomAt = hex => island.rooms?.find(room => sameHex(room.hex, hex)) || null;

// Somebody stops at a building and looks inside. Returns what to tell the player.
function enterRoom(person, hex) {
  const room = roomAt(hex);
  if (!room) return "";
  if (room.entered) return ` Back in the ${room.item.name}.`;
  room.entered = true;
  const earned = roomPoints(room, person), made = room.finds.map(name => makePiece(name)).sort((a, b) => cells(b.shape).length - cells(a.shape).length);
  points.chests += earned;
  // Scatter them over the floor. If the last ones have no room left, pack them in from a corner.
  const spotsFor = piece => cells(room.rows).filter(([col, row]) => fitsInside(room, piece, col, row)), others = pieces;
  for (let i = 0; i < 20; i++) {
    pieces = [...others];
    if (made.every(piece => { const spots = spotsFor(piece); if (spots.length) { pieces.push(piece); putInside(room, piece, i < 19 ? pickRandom(spots) : spots[0]); } return spots.length; })) break;
  }
  // Whatever still doesn\x27t fit is stacked outside the door.
  const outside = made.filter(piece => !pieces.includes(piece));
  if (outside.length) {
    const stack = pileAt(hex) || makePile(hex);
    if (!island.piles.includes(stack)) island.piles.push(stack);
    outside.forEach(piece => { const spot = roomInside(stack, piece); if (spot) { pieces.push(piece); putInside(stack, piece, spot); } });
  }
  made.forEach(({ item: { name } }) => { if (island.event.island.pickups?.includes(name)) pickedUp.push(name); });
  // Anything there was no room for on the way goes on the floor too, and not in a pile outside.
  const pile = pileAt(hex);
  if (pile) inside(pile).forEach(piece => { const spot = roomInside(room, piece); if (spot) putInside(room, piece, spot); });
  return ` ${person.name} looks inside the ${room.item.name}. +${earned} points. ${inside(room).length ? `Drag anything you want onto ${person.name}'s card.` : "It is empty."}`;
}

function roomPoints(room, person) {
  return chestPoints(room, person);
}

// Planks go across a river, and stay there.
function layBridge({ hex: [c, r] }) {
  island.isle.tiles[r][c] += "=";
  paintIsle(island.isle);
}

// Take whatever has been carried off, eaten, burned or frightened away out of the picture.
function tidyIsle() {
  const gone = new Set([...island.chests.filter(chest => chest.open).flatMap(chest => chest.things || []), ...island.fields.filter(field => field.crossed).flatMap(field => field.things), ...island.perches.filter(perch => perch.flown).map(perch => perch.thing)]);
  const { isle } = island, before = isle.things.length;
  isle.things = isle.things.filter(thing => !gone.has(thing) && !(island.fireOut && thing.k === "fire"));
  const camps = island.fireOut ? isle.things.filter(({ k }) => k === "camp") : [];
  camps.forEach(camp => Object.assign(camp, { k: "tent", x: camp.x - 8, y: camp.y + 5 }));     // a camp is a tent with a fire
  if (before !== isle.things.length || camps.length) paintIsle(isle, false);
}

// Show somebody walking, and then do the rest of sendCrew. Whether they get hurt is settled first, so that they stop where it happens.
// False if there is nothing to show. Checks and hidden pages don't wait for it.
let skipWalks = false;
function walkFirst(then) {
  if (!island.isle || island.fate !== null || skipWalks || document.hidden) return false;
  const { selected: person, land } = island, seen = [...land.values()].map(spot => spot.unseen);
  // They only go as far as sendCrew will let them, if there is something in the way in the dark.
  const route = walk(island.route), risk = routeRisk(route), fate = Math.random() * 100;
  [...land.values()].forEach((spot, i) => { spot.unseen = seen[i]; });
  if (!route.length) return false;
  const shown = fate < risk ? route.slice(0, 1 + Math.floor(Math.random() * route.length)) : route;
  const points = [island.places.get(person), ...shown].map(hexCentre), mine = island;
  let trod = 0;
  mine.walking = { person, points, from: performance.now() };
  openBox = null;
  const step = now => {
    if (island !== mine || !mine.walking) return;     // the voyage was started again
    for (const gone = (now - mine.walking.from) / STRIDE; trod + 1 <= gone && trod + 1 < points.length;) footstep(points[++trod]);
    if ((now - mine.walking.from) / STRIDE < points.length - 1 && !document.hidden) { drawOnlyIsland(); requestAnimationFrame(step); return; }
    mine.walking = null;
    mine.fate = fate;
    then();
    if (island === mine) mine.fate = null;
  };
  requestAnimationFrame(step);
  draw();
  return true;
}

// A little of whatever they tread on comes up with each step.
function footstep([x, y]) {
  const { what, colors } = ISLES.under(x / 2, y / 2) || {};
  if (what) burst(what === "sea" ? "sea" : "step", x, y, colors);
  sound({ grass: "grass", leaf: "grass", rock: "rock", sawdust: "wood", sea: "wet" }[what]);
}

// Where somebody is on the board at this moment.
function standing(person, at = performance.now()) {
  const { walking } = island;
  if (!walking || walking.person !== person) return hexCentre(island.places.get(person));
  const { points, from } = walking, done = Math.max(0, Math.min(points.length - 1, (at - from) / STRIDE)), i = Math.min(points.length - 2, Math.floor(done)), part = done - i, [a, b] = [points[i], points[i + 1]];
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part - 9 * Math.sin(Math.PI * part)];
}

// ---------- POINTING AT IT ----------

const isleCentre = ([c, r]) => { const x = ISLES.hexX(c, r), y = ISLES.hexY(r); return [2 * x, 2 * ISLES.top(x, y)]; };

// The hex under a point on the board. Pointing at a building, a crate or an animal counts as pointing at the hex it belongs to.
function isleHexAt(x, y) {
  const at = [x / 2, y / 2], things = island.isle.things, has = thing => things.includes(thing) && ISLES.covers(thing, ...at), shown = [
    ...island.chests.filter(chest => !chest.open).flatMap(chest => (chest.things || []).map(thing => [thing, chest.hex])), ...island.perches.filter(perch => !perch.flown).map(({ thing, hex }) => [thing, hex]),
    ...island.lost.map(({ thing }) => [thing, ISLES.hexUnder(thing.x, thing.y)]),
    ...island.rooms.map(({ thing, hex }) => [thing, hex]).sort((a, b) => b[0].y - a[0].y)];
  const hit = shown.find(([thing, hex]) => !island.land.get(hexKey(hex))?.unseen && has(thing));
  if (hit && island.land.has(hexKey(hit[1]))) return hit[1];
  const hex = ISLES.hexUnder(...ISLES.spot(...at));
  return island.land.has(hexKey(hex)) ? hex : null;
}

// What is on a hex, in a few words. Empty if there is nothing to say.
function isleLabel(hex) {
  if (island.land.get(hexKey(hex)).unseen) return "Too dark to see";
  const spot = island.land.get(hexKey(hex)), room = roomAt(hex), chest = chestsSeen().find(one => !one.open && sameHex(one.hex, hex)), field = fieldAt(hex), words = [];
  if (room) words.push(room.item.name + (room.entered ? inside(room).length ? " (things left inside)" : " (empty)" : ""));
  if (chest) words.push(...(chest.labels ? [...new Set(chest.labels)] : [chest.cache ? "Cache of supplies" : foundName(chest.items[0])]));
  if (isAltar(hex) && !room) words.push("Ring of old stones");
  if (fireOn([hex])) words.push("Campfire");
  if (parrotsOn([hex]).length) words.push("Parrot");
  if (field && !field.crossed) words.push(field.kind.name);
  if (pileAt(hex) && inside(pileAt(hex)).length) words.push("Left on the ground");
  const beyond = island.lost.filter(({ thing }) => sameHex(ISLES.hexUnder(thing.x, thing.y), hex));
  if (!words.length && beyond.length) words.push(`${beyond[0].label}, out of reach`);
  if (!words.length && spot.wild) words.push(ISLE_BLOCKS[spot.tile[0]] || "Too steep");
  if (!words.length && spot.rock) words.push(aboard("Hook") ? "Rocks, which the Hook can climb" : "Rocks");
  if (!words.length && spot.ravine && !spot.bridged) words.push("River");
  if (!words.length && sameHex(hex, island.start)) words.push("The boat");
  return words.join(", ");
}

// ---------- DRAWING IT ----------

// Fill a block of the picture's dots, which are 2 units each.
const dots = (x, y, wide, high, color) => { ctx.fillStyle = color; ctx.fillRect(2 * x, 2 * y, 2 * wide, 2 * high); };

// A hex in dots: filled in, or only an edge this thick, this many dots in from the outside.
function dotHex([x, y], size, color, { thick = 0, inset = 0 } = {}) {
  const [cx, cy] = [Math.round(x / 2), Math.round(y / 2)], wide = Math.round(ISLES.HW * size / 2) - inset, high = ISLES.HW * size / Math.sqrt(3) * ISLES.HILL - inset;
  for (let a = -wide; a < wide; a++) {
    const half = Math.round(high - Math.abs(a + 0.5) * high / 2 / wide);
    if (!thick || a < thick - wide || a >= wide - thick) dots(cx + a, cy - half, 1, 2 * half, color);
    else { dots(cx + a, cy - half, 1, thick, color); dots(cx + a, cy + half - thick, 1, thick, color); }
  }
}

// The way someone will walk, as red dashes with a dark edge, and a cross where it ends.
function drawWay(way) {
  const marks = [], end = way[way.length - 1].map(n => Math.round(n / 2));
  let gone = 0;
  way.slice(1).forEach((to, i) => {
    const [x0, y0, x1, y1] = [...way[i], ...to].map(n => n / 2), far = Math.hypot(x1 - x0, y1 - y0), steps = Math.ceil(far);
    for (let n = 0; n < steps; n++) {
      const x = Math.round(x0 + (x1 - x0) * n / steps), y = Math.round(y0 + (y1 - y0) * n / steps);
      if ((gone + n) % 10 < 5 && Math.hypot(x - end[0], (y - end[1]) * 1.5) > 13) marks.push([x, y]);
    }
    gone += steps;
  });
  for (let n = -7; n <= 7; n++) { const down = Math.round(n * 0.6); marks.push([end[0] + n, end[1] + down], [end[0] + n, end[1] - down]); }
  marks.forEach(([x, y]) => dots(x - 2, y - 2, 4, 4, INK));
  marks.forEach(([x, y]) => dots(x - 1, y - 1, 2, 2, RED));
}

const stillIsles = matchMedia("(prefers-reduced-motion: reduce)").matches;     // for anyone who has asked for less movement
function drawOnlyIsland() {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  drawIsland();
}

// The edge of the picture fades into the sea behind the board, in steps the size of its dots.
function softenEdges() {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.16 + i * 0.012).toFixed(3)})`;
    const across = (12 - i) * 4, down = (12 - i) * 2;
    ctx.fillRect(0, 0, across, BOARD_H); ctx.fillRect(BOARD_W - across / 2, 0, across / 2, BOARD_H);     // less on the right, where the widest islands nearly reach
    ctx.fillRect(0, 0, BOARD_W, down); ctx.fillRect(0, BOARD_H - down, BOARD_W, down);
  }
  ctx.restore();
}

// ---------- THE MARKERS OF THE CREW ----------
// A little frame with a point under it, drawn in the same dots as the islands, 2 units each. The colours are its light side, its middle and its dark side.
const MARKERS = { picked: ["#fff0b0", "#f2b93c", "#a8642a"], crew: ["#f3e2b9", "#c9a468", "#80603c"], hurt: ["#ffb09c", "#dc4a38", "#7e2420"] };
const MARKER_FACE = 16, markerFrames = new Map();
function markerFrame(colors, thick) {
  const key = `${colors} ${thick}`;
  if (markerFrames.has(key)) return markerFrames.get(key);
  const edge = thick + 1, size = MARKER_FACE + 2 * edge, tail = 5;     // "edge" is the frame and the dark line round it
  const frame = Object.assign(document.createElement("canvas"), { width: size, height: size + tail }), pen = frame.getContext("2d");
  const dot = (x, y, color) => { pen.fillStyle = color; pen.fillRect(x, y, 1, 1); };
  // Whether a dot is in a square with its corners cut off in steps, this far in from the outside.
  const within = (x, y, inset, steps) => { const [a, b] = [x, y].map(n => Math.min(n, size - 1 - n) - inset); return a >= 0 && b >= 0 && a >= (steps[b] || 0); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!within(x, y, 0, [4, 2, 1, 1]) || within(x, y, edge, [2, 1])) continue;
    dot(x, y, !within(x, y, 1, [3, 2, 1]) ? INK : !within(x, y, 2, [2, 1]) ? (x + y < size - 1 ? colors[0] : colors[1]) : x + y < size - 1 ? colors[1] : colors[2]);
  }
  for (let i = -1; i < tail; i++) {
    const half = tail - i, middle = size / 2;
    for (let x = middle - half; x < middle + half; x++) dot(x, size + i, i === tail - 1 || i >= 0 && (x === middle - half || x === middle + half - 1) ? INK : x < middle ? colors[1] : colors[2]);
  }
  markerFrames.set(key, frame);
  return frame;
}

// Draw someone's marker with its point at this place on the board.
function drawMarker(person, x, y, picked) {
  const frame = markerFrame(MARKERS[person.hurt ? "hurt" : picked ? "picked" : "crew"], picked ? 3 : 2), wide = frame.width * 2, high = frame.height * 2, side = frame.width - MARKER_FACE;
  const left = 2 * Math.round((x - wide / 2) / 2), top = 2 * Math.round((y - high) / 2) + 2;
  ctx.fillStyle = "rgba(6, 16, 48, 0.35)";
  [[10, -4], [14, -2], [14, 0], [10, 2]].forEach(([half, down]) => ctx.fillRect(left + wide / 2 - half, top + high + down - 2, half * 2, 2));
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#2d5f73";
  ctx.fillRect(left + side, top + side, MARKER_FACE * 2, MARKER_FACE * 2);
  if (ready(faces)) ctx.drawImage(faces, person.face * 32, 0, 32, 32, left + side, top + side, MARKER_FACE * 2, MARKER_FACE * 2);
  else write(person.name[0], left + wide / 2, top + side + MARKER_FACE, 22, CREAM);
  ctx.drawImage(frame, left, top, wide, high);
}

// ---------- THE DARK OF THE SILENT NIGHT ----------
// A dark layer goes over the island, with a hole in it for what whoever is picked can see. Fires and lit windows show from far away, and light up
// the hex they are on. Anything that could be fetched, caught or tamed can't be seen at all until light falls on it, so the island is painted twice: without
// those things, and with them for inside the light.
const LIT_UP = { fire: [3, 28], camp: [-4, 28], torch: [11, 30], hutlit: [13, 30], stonelit: [13, 30], lightlit: [60, 32], templelit: [16, 30], ringlit: [6, 28] };     // how high the light is, and how far it reaches
const UNLIT = [...Object.keys(ISLE_LOOT), "drift", "hop", "hops", "cross", "parrot", "parrotdown", ...ISLE_ANIMALS.flatMap(([, kinds]) => kinds)];
const layer = () => { const sheet = Object.assign(document.createElement("canvas"), { width: ISLES.sheet.width, height: ISLES.sheet.height }); return sheet.getContext("2d"); };
const nightPen = layer(), barePen = layer(), litPen = layer();

// Paint an island, or paint it again after something on it has changed.
function paintIsle(isle, again = true) {
  if (AREAS[area].night) {
    ISLES.paint({ ...isle, things: isle.things.filter(({ k }) => !UNLIT.includes(k)) }, again);
    barePen.clearRect(0, 0, ISLES.sheet.width, ISLES.sheet.height);
    barePen.drawImage(ISLES.sheet, 0, 0);
    again = false;
  }
  ISLES.paint(isle, again);
}

// Whether a hex has a fire, a torch or a lit window on it.
const isLit = hex => island.isle.things.some(thing => LIT_UP[thing.k] && hexKey(ISLES.hexUnder(thing.x, thing.y)) === hexKey(hex));

// Where the light falls: the middle of each patch of it, how far it reaches, and how bright it is.
function lightsNow(now) {
  const { selected, walking, land, isle } = island, [x, y] = (selected ? standing(selected, now) : hexCentre(island.start)).map(n => n / 2), reach = aboard("Lamp") ? lampReach() : 0;
  const far = reach ? (reach + 0.72) * 34 : 25, lights = [[x, y, far * 1.08, 1]];     // 34 is how wide a hex is
  isle.things.forEach((thing, i) => { const [up, wide] = LIT_UP[thing.k] || []; if (wide) lights.push([thing.x + (thing.k === "camp" ? 21 : 0), ISLES.top(thing.x, thing.y) - up, wide + Math.sin(now / 130 + i), 0.7]); });
  // Ground that is much higher or lower can lie outside the circle.
  if (!walking && selected) land.forEach(({ hex, unseen }) => { if (!unseen && hexDistance(hex, island.places.get(selected) || island.start) <= reach) { const [a, b] = hexCentre(hex); lights.push([a / 2, b / 2 - 2, 19, 1]); } });
  return { lights, x, y, far, lamp: reach > 0 };
}

// Soft patches, in steps.
const shineOn = (pen, lights) => lights.forEach(([x, y, far, much]) => [[1, 0.15], [0.95, 0.18], [0.9, 0.24], [0.85, 0.34], [0.8, 0.5], [0.74, 1]].forEach(([size, part]) => {
  pen.fillStyle = `rgba(0, 0, 0, ${part * much})`;
  pen.beginPath(); pen.ellipse(Math.round(x), Math.round(y), far * size, far * size * 0.62, 0, 0, 2 * Math.PI); pen.fill();
}));

// The island as it is without a light, and then the things the light falls on.
function drawUnlit(now) {
  const { width, height } = ISLES.sheet;
  ctx.drawImage(barePen.canvas, 0, 0, BOARD_W, BOARD_H);
  litPen.globalCompositeOperation = "source-over";
  litPen.clearRect(0, 0, width, height);
  shineOn(litPen, lightsNow(now).lights);
  litPen.globalCompositeOperation = "source-in";
  litPen.drawImage(ISLES.sheet, 0, 0);
  ctx.drawImage(litPen.canvas, 0, 0, BOARD_W, BOARD_H);
}

function drawNight(now) {
  const { width, height } = ISLES.sheet, { lights, x, y, far, lamp } = lightsNow(now);
  nightPen.globalCompositeOperation = "source-over";
  nightPen.clearRect(0, 0, width, height);
  nightPen.fillStyle = "rgba(3, 6, 20, 0.8)";
  nightPen.fillRect(0, 0, width, height);
  nightPen.globalCompositeOperation = "destination-out";
  shineOn(nightPen, lights);
  // The Lamp is warm, and brightest in the middle.
  if (lamp) {
    nightPen.globalCompositeOperation = "source-over";
    const wave = 1 + 0.025 * Math.sin(now / 210) + 0.015 * Math.sin(now / 77);
    [0.9, 0.74, 0.55, 0.36, 0.2].forEach(size => {
      nightPen.fillStyle = "rgba(255, 168, 70, 0.075)";
      nightPen.beginPath(); nightPen.ellipse(Math.round(x), Math.round(y), far * size * wave, far * size * wave * 0.62, 0, 0, 2 * Math.PI); nightPen.fill();
    });
  }
  nightPen.globalCompositeOperation = "destination-in";     // only over the island, as the sea is dark enough
  nightPen.drawImage(ISLES.sheet, 0, 0);
  ctx.drawImage(nightPen.canvas, 0, 0, BOARD_W, BOARD_H);
}

function drawIsle() {
  const now = stillIsles ? 0 : performance.now(), { route, hover, walking, party } = island, picture = ISLES.sheet;
  ctx.imageSmoothingEnabled = false;
  if (AREAS[area].night) drawUnlit(now);
  else ctx.drawImage(picture, 0, 0, BOARD_W, BOARD_H);
  ctx.drawImage(ISLES.life(now / 1000), 0, 0, BOARD_W, BOARD_H);
  const write = (text, x, y, size, color) => { ctx.font = `bold ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y); };

  // Firelight that never keeps still.
  island.isle.things.filter(({ k }) => ["fire", "camp", "torch"].includes(k)).forEach((thing, i) => {
    const x = 2 * (thing.x + (thing.k === "camp" ? 21 : 0)), y = 2 * (ISLES.top(thing.x, thing.y) + (thing.k === "camp" ? 8 : 0) - (thing.k === "torch" ? 24 : 6)), far = 44 + 7 * Math.sin(now / 90 + i * 2) + 5 * Math.sin(now / 37 + i);
    const light = ctx.createRadialGradient(x, y, 2, x, y, far);
    light.addColorStop(0, "rgba(255, 200, 90, 0.4)");
    light.addColorStop(1, "rgba(255, 150, 50, 0)");
    ctx.fillStyle = light;
    ctx.fillRect(x - far, y - far, 2 * far, 2 * far);
  });

  // Chests and anything else that isn't part of the picture.
  chestsSeen().filter(chest => !chest.drawn && !chest.open).forEach(chest => {
    const [x, y] = hexCentre(chest.hex), item = ITEMS.find(({ name }) => name === (chest.pickup || "Chest")), number = chest.cache ? WRECK_BOXES.find(({ name }) => name === "sack").shut : item.crate ? item.picture : item.ashorePicture;
    if (number !== undefined) { if (ready(crates)) ctx.drawImage(crates, number % 4 * 48, Math.floor(number / 4) * 48, 48, 48, x - 24, y - 34, 48, 48); }
    else if (ready(sheet)) drawPicture(item.picture, x, y - 10, PICTURE * 1.5);
  });
  island.piles.filter(pile => inside(pile).length && !island.land.get(hexKey(pile.hex)).unseen).forEach(({ hex }) => {
    const [x, y] = hexCentre(hex), number = WRECK_BOXES.find(({ name }) => name === "sack").open;
    if (ready(crates)) ctx.drawImage(crates, number % 4 * 48, Math.floor(number / 4) * 48, 48, 48, x - 24, y - 34, 48, 48);
  });

  if (AREAS[area].night) drawNight(now);

  // The way they will go, and the hex under the mouse: gold if the one who is picked can get there, red if not.
  if (route && !walking) route.forEach(hex => { dotHex(hexCentre(hex), 0.86, "rgba(255, 214, 92, 0.42)"); dotHex(hexCentre(hex), 0.86, "#ffe9a3", { thick: 1 }); });
  if (hover && !walking && !openBox) {
    dotHex(hexCentre(hover.hex), 0.98, INK, { thick: 4 });
    dotHex(hexCentre(hover.hex), 0.98, hover.way ? "#ffe27a" : "#ef6a55", { thick: 2, inset: 1 });
  }
  if (route && route.length && !walking) drawWay([island.places.get(island.selected), ...route].map(hexCentre));

  // The crew, each as a portrait in a frame that points at where they stand. Whoever is picked is in front.
  const spots = new Map();
  party.forEach(person => { const key = walking?.person === person ? "walking" : hexKey(island.places.get(person)); spots.set(key, [...(spots.get(key) || []), person]); });
  [...party].sort((a, b) => (a === island.selected) - (b === island.selected) || standing(a, now)[1] - standing(b, now)[1]).forEach(person => {
    const mates = [...spots.values()].find(list => list.includes(person)), [hx, hy] = standing(person, now);
    drawMarker(person, hx + (mates.indexOf(person) - (mates.length - 1) / 2) * 38, hy, person === island.selected);
  });
  if (hover && hover.label && !walking && !openBox) { const [x, y] = hexCentre(hover.hex); write(hover.label, Math.max(350, Math.min(1090, x)), Math.max(60, y - 62), 24, hover.way || sameHex(hover.hex, island.places.get(island.selected)) ? CREAM : "#ffb09c"); }
  softenEdges();
  if (!openBox?.room) title(titleOf(island.event), HOLD_X, 28);
  drawPacks();
  if (openBox) drawOpenBox();
  const into = drag && boxTarget();
  if (into) drawInto(into);
  if (drag) drawPiece(drag.piece);
}

// The inside of a building, on whichever side of the board is further from it. Returns its left and its top.
function roomCorner(room) {
  return [isleCentre(room.hex)[0] > 700 ? PACK_X + PACK_WIDE + 8 : BOARD_W - ROOM_SIZE[0] - 8, 30];
}

function drawRoom(room) {
  const [x, y] = roomCorner(room), [wide, high] = ROOM_SIZE, picture = roomPictures[room.room], [left, top] = boxCorner(room), [across, down] = room.item.grid;
  [[INK, 7], ["#d9a441", 3], ["#33222a", 0]].forEach(([color, edge]) => { ctx.fillStyle = color; ctx.fillRect(x - edge, y - edge, wide + 2 * edge, high + 2 * edge); });
  ctx.imageSmoothingEnabled = false;
  if (ready(picture)) ctx.drawImage(picture, x, y, wide, high);
  ctx.strokeStyle = "rgba(255, 240, 204, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= across; i++) { ctx.moveTo(left + i * CELL, top); ctx.lineTo(left + i * CELL, top + down * CELL); }
  for (let i = 0; i <= down; i++) { ctx.moveTo(left, top + i * CELL); ctx.lineTo(left + across * CELL, top + i * CELL); }
  ctx.stroke();
  title(room.item.name, x + 16, y + 30);
  ctx.fillStyle = INK; ctx.fillRect(x + wide - 46, y + 8, 38, 38);
  ctx.fillStyle = "#8a3b2c"; ctx.fillRect(x + wide - 43, y + 11, 32, 32);
  title("x", x + wide - 32, y + 35);
  pieces.forEach(p => { if (p.box === room && !(drag && p === drag.piece)) drawPiece(p); });
}

const overRoomClose = (x, y) => { if (!openBox?.room) return false; const [left, top] = roomCorner(openBox); return x > left + ROOM_SIZE[0] - 50 && x < left + ROOM_SIZE[0] - 4 && y > top + 4 && y < top + 50; };

// The label and the ring under the mouse. Only draws again when it moves to another hex.
function hoverIsle(x, y) {
  if (!island?.isle || island.walking || drag) return;
  const hex = openBox && overPanel(x, y) || packUnder(x, y) ? null : hexAt(x, y);
  if (hexKey(hex || [-1, -1]) === hexKey(island.hover?.hex || [-1, -1])) return;
  island.hover = hex && { hex, label: isleLabel(hex), way: Boolean(routeTo(hex)) };
  canvas.style.cursor = island.hover?.way ? "pointer" : "";
  drawOnlyIsland();
}

// The fires flicker for as long as anyone is ashore.
setInterval(() => { if (!stillIsles && !document.hidden && island?.isle && !island.walking && !drag) drawOnlyIsland(); }, 110);

