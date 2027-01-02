// ---------- SETUP ----------

// The board is drawn as if it were this many pixels, then shrunk to fit the screen: the boat on the
// left, and choices or cargo on the right.
const BOARD_W = 1200, BOARD_H = 580;
const SHARPNESS = 2;                   // draw at this many times the size, so it is never blurry
const CELL = 42;                       // size of one square
const INK = "#14212b", RED = "#d2402f", CREAM = "#f4e4bd";
const FONT = '"VT323", "Courier New", monospace';
const PIXEL = 2.5;                       // the size of the big pixels that pictures are drawn in
const HOLD_X = 24, HOLD_Y = 143;       // top-left of the hold
const DOCK_X = 640, DOCK_Y = 50;       // top-left of the cargo area
const DOCK_COLS = 13, DOCK_ROWS = 12.5; // size of the cargo area in squares
const PORT_ROW = 6.5;                  // in a port, cargo goes below this row, under the people waiting there
const OFFER_ROW = 7.5;                 // when trading, your offer goes below this row
const SIDE_X = HOLD_X + 12, SIDE_Y = 532, SIDE_COLS = 13;     // the strip under the boat for throwing things overboard
const ADRIFT_ROW = 6;                  // containers float in the water below this row
const HEX = 36;                        // size of an island hex, from its middle to a corner
const HEX_COLS = 15, HEX_ROWS = 9;     // the most hexes an island can cover
const ISLAND_X = 288, ISLAND_Y = 81;   // middle of the island's first hex. The cards of whoever is ashore go on its left
const SEA_X = 205;                     // the same across, for a dive
const PACK_X = 4, PACK_Y = 40, PACK_HEAD = 41, PACK_EDGE = 19;     // the top-left of the first of those cards, the room for a face and a name, and the edges beside the squares, for the curls
const PACK_HIGH = PACK_HEAD + 3 * CELL + 9, PACK_WIDE = 5 * CELL + 2 * PACK_EDGE;
const PACK_DOCK_X = 634, PACK_ROW = 4.5;     // back at the boat two cards go along the top of the cargo area, and anything loose goes below this row
const THIRD_PACK = { dock: [-1, 3.5], shape: Array(5).fill("#######") };     // the squares to keep clear for a third card, which goes under the first
const OPEN_CHEST_AT = [-0.21, -0.49, 3.43, 2.8];     // where the picture of an open Chest sits on its squares
const PANEL = 14, PANEL_TOP = 44;      // the edge around the insides of an open box, and the room above for its name
const LONG_MESSAGE = 220;                // a message with more letters than this is written smaller
const WORDY_MESSAGE = 110;               // and on a phone, more than this makes the crew's tiles make room for it
const PICTURE = 32;                    // size of each picture on the sheet of items
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.scale(SHARPNESS, SHARPNESS);
const sheet = new Image();              // the pictures of the items
const crates = new Image();             // crates, barrels and so on
const ground = new Image();             // the ground of the islands, their trees, and the rowing boat
const props = new Image();              // animals, plants, rocks and things on the beach
const faces = new Image();              // the crew
[ground, props, faces].forEach(image => { image.onload = () => draw(); });
faces.src = "art/crew.png";
ground.src = "art/island.png";
props.src = "art/props.png";
const ready = image => image.complete && image.naturalWidth > 0;
const TILE_W = 42, TILE_H = 48, VERSIONS = 6;     // each hex on that sheet, and how many versions of it there are
const TREE_W = 64, TREE_H = 72;                   // each tree below them
crates.onload = () => draw();
crates.src = "art/crates.png";
sheet.onload = () => draw();
sheet.src = "art/items.png";

let pieces = [];
let broken = [];                       // smashed hold squares, as [column, row] pairs
let leakAge = {};                      // how many stops each smashed square has gone unrepaired
let crew = [];                         // the crew members on this run
let sailed = [];                       // the names of everyone who has been in the crew on this run
let port = null;                       // the port you are in, if any: the "people" on its cards, and who is "chosen"
let ashore = [];                       // the names of anyone who sailed with you and was left in a port
let newcomer = null;                   // someone waiting to join, if you stow their Hammock
let missed = {};                       // stops in a row without each supply
let phase = "crew";                    // "crew" (picking them), "dock" (loading), "choose" (where to go), "stow" (after an event), "trade", "island", "dive" or "over"
let adrift = [];                       // containers floating in the water, waiting to be opened
let offers = [];                       // the two events on offer
let visited = [];                      // the kind of every stop so far, in order
let trading = null;                    // what the current trader sells and how, if there is one
let dive = null;                       // the wreck being dived on, if any
let island = null;                     // the island being explored, if any
let packs = [];                        // what the people ashore are carrying, and then until you sail on, what they brought back. See PACKS
let threat = null;                      // the event that stays on offer until it is faced, if there is one
let twin = null;                        // a second one, which hardly ever happens. See "twins" in AREAS
let threatsFrom = 1;                   // how many stops must be made before the next one can turn up
let keptOffers = null;                 // the events to go back to after resting at anchor or opening a Chest
let area = 0;                          // which of the AREAS the ship is in
let laps = 0;                          // how many times the ship has been through every area
let areaThreats = 0;                   // how many threats have been on offer in this area
let areaStops = 0;                     // how many events the ship has visited in this area
let distance = 0;                      // what the stops so far have added to the score multiplier
let stops = 0;                         // how many events the ship has visited
let shipSaved = false;                 // true once someone has saved the ship from sinking
let points = {};                       // points earned so far for each kind of risk
let runs = [...loadRuns(), ...RIVALS.map(run => ({ ...run, rival: true }))].sort((a, b) => b.score - a.score).slice(0, BEST_RUNS);                 // the best voyages so far, best first
let thisRun = null;                    // this voyage's place in the records, once it is over
let everyone = { rows: null, at: 0, failed: false };     // the best voyages by all players, once they have been fetched
let boardShown = "everyone";           // which leaderboard to show: "everyone" or "mine"
let posting = null;                    // how far this voyage has got with being posted for everyone to see
let pickedUp = [];                     // the "pickups" already found on this voyage
let cheer = CHEER.start;               // how happy the crew are, from 0 to 100
let atSea = 0;                         // how many stops in a row without landing on an island
let speech = null;                     // who is saying something in a speech bubble, and what
let lastSaid = "";                     // so that nobody repeats it straight away
let shownScore = 0;                    // the score when it was last drawn, to spot it going up
let gain = null;                       // the points that have just been won, and when to stop showing them
let hintsGiven = [];                   // the hints they have already given on this voyage
let squawk = null;                     // the Parrot that is squawking, and until when
let nextSquawk = 0;                    // when it is next due to
let flourishes = [];                   // little puffs and sparkles waiting until the boat is next in view
let nextSpeech = 0;                    // when the next speech bubble is due, by the clock of performance.now()
let cheerNews = [];                    // what has changed that since the last stop, as [why, amount] pairs
let lessThirsty = 0;                   // how much less Water the next stop needs, if they have drunk Grog since the last one
let relicsFound = [];                  // the names of every Relic that has turned up on this voyage
let dudChests = 0;                     // how many Chests have been opened since the last Relic
let powers = [];                       // the names of the Relics left on an altar, whose powers now last
let hold = HOLD;                       // the shape of the hold now
let warned = false;                    // true once told you are sailing off without supplies
let drag = null;                       // the item being dragged, if any
let openBox = null;                    // the box whose insides are showing, if any
let held = null;                       // the item being pressed, which shows its box

function reset() {
  drag = held = openBox = null;
  packs = [];
  flourishes = [];
  broken = [];
  leakAge = {};
  pieces = [];
  adrift = [];
  offers = [];
  visited = [];
  stops = areaStops = areaThreats = laps = 0;
  area = distance = 0;
  crew = [];
  sailed = [];
  newcomer = port = null;
  ashore = [];
  island = dive = null;
  keptOffers = threat = twin = null;
  threatsFrom = 1;
  missed = Object.fromEntries(SUPPLIES.map(name => [name, 0]));
  warned = false;
  shipSaved = false;
  pickedUp = [];
  islesSeen = [];
  relicsFound = [];
  dudChests = 0;
  powers = [];
  hold = HOLD;
  lessThirsty = 0;
  cheer = CHEER.start;
  atSea = 0;
  hintsGiven = [];
  speech = squawk = null;
  nextSquawk = 0;
  cheerNews = [];
  points = { danger: 0, chests: 0, recruits: 0, sold: 0 };
  thisRun = posting = null;
  phase = "crew";
  say(`Choose ${CREW_SIZE} crew for the voyage.`);
  draw();
  fetchBest();
}

// Add someone to the crew, or take them off again.
function toggleCrew(person) {
  if (crew.includes(person)) crew = crew.filter(p => p !== person);
  else if (crew.length < CREW_SIZE) crew = [...crew, person];
  draw();
}

function startLoading() {
  crew = crew.map(person => ({ ...person, hurt: 0 }));   // hurt is how many hearts they have lost since they last rested
  sailed = crew.map(person => person.name);
  phase = "dock";
  sleepers().forEach(() => addCargo("Hammock"));
  STARTING_CARGO.forEach(name => addCargo(name));
  say(`Load up, then set sail. ${hammockRule()} Anything still on the dock gets left behind.`);
  draw();
}

// Someone who might offer to join: never a person who has already sailed with you on this run,
// even if they were lost. Null if nobody does.
function findRecruit(chance) {
  const pool = CREW.filter(person => !sailed.includes(person.name));
  if (!pool.length || crew.length >= CREW_MAX || Math.random() * 100 >= chance * LAP.recruits ** laps) return null;
  return { ...pickRandom(pool), hurt: 0 };
}

function join(person) {
  crew = [...crew, person];
  points.recruits += SCORE.recruit;
  cheerUp(`${person.name} joining`, CHEER.recruit);
  sailed.push(person.name);
  newcomer = null;
}

// The crew who need a Hammock.
function sleepers() {
  return crew.filter(person => !person.noHammock);
}

function hammockRule() {
  const awake = crew.filter(person => person.noHammock).map(person => person.name);
  return `Every crew member${awake.length ? ` except ${awake.join(" and ")}` : ""} needs a Hammock.`;
}

// Which version of an item is found in this area: 0 is the first of its "qualities". After a whole lap it is always the best.
function qualityHere(item) {
  return item.qualities ? Math.min(laps ? AREAS.length : area, item.qualities.length - 1) : 0;
}

// What an item found here is called, such as "Storm Lamp" for a Lamp found in the mist.
function foundName(name) {
  const item = ITEMS.find(i => i.name === name);
  return item && item.qualities ? item.qualities[qualityHere(item)].name : name;
}

// The name, colour and description of an item you already have.
function looksOf({ item, quality, cooked, brewing, unlocked }) {
  if (unlocked) return { name: item.name, color: item.color, picture: SEA_CHEST.open, crate: true, at: OPEN_CHEST_AT, text: "Unlocked. Click it to look inside, and drag out what you want. The rest is left behind when you sail on." };
  if (item.counts === "Relic") return { ...RELIC_LOOK, picture: item.picture, at: item.at };
  if (brewing) return { name: `Brewing ${item.name}`, color: item.color, picture: item.picture, at: item.at, text: `Bubbling away. This will turn into ${BREWS.find(brew => brew.from === item.name).makes === "Grog" ? "Grog" : "a Half Pint"} by the next stop, or once you have rested at anchor.` };
  if (cooked) return { name: item.cooked, color: "#b5673a", picture: item.cookedPicture, at: item.cookedAt, text: `Hot from the Stove. Each square feeds the crew like ${COOKED_WORTH}, and eating it lifts everyone's mood until the next stop.` };
  const version = item.qualities ? item.qualities[quality] : item;
  return { name: version.name, color: version.color, picture: version.picture, at: version.at, wide: version.wide, crate: version.crate, text: version === item ? item.text : `${item.text} ${version.text}`.trim() };
}

// The best version of an item in the hold: 0 for none, then 1, 2 or 3.
function levelOf(name) {
  return Math.max(0, ...pieces.filter(p => p.item.name === name && inHold(p) && !p.trader).map(p => p.quality + 1));
}

// The Relics that haven't turned up yet on this voyage.
function relicsLeft() {
  return ITEMS.filter(item => item.counts === "Relic" && !relicsFound.includes(item.name));
}

// A list of finds with any Relics swapped for Chests, if there aren't enough left to find.
function realFinds(list) {
  let left = relicsLeft().length;
  return list.map(name => name === "Relic" && left-- <= 0 ? "Chest" : name);
}

// Names that stand for a whole kind of item, and what each one can turn out to be.
const KINDS = { Food: FOODS, Weapon: ITEMS.filter(item => item.counts === "Weapon" && !item.unique), "Storage box": ITEMS.filter(item => item.counts === "Storage box") };

// Pick one of a kind, such as Bananas for "Food", and one that isn't aboard already if possible.
function pickKind(kind, taken = []) {
  const all = KINDS[kind].filter(item => !item.raw || phase !== "dock");     // nobody sets out with raw food
  const fresh = all.filter(({ name }) => !taken.includes(name) && !pieces.some(p => p.item.name === name));
  return pickRandom(fresh.length ? fresh : all).name;
}

// A list of finds where each kind, such as "Food", has become a real item, such as Bananas.
function nameKinds(list) {
  const named = [];
  list.forEach(name => named.push(KINDS[name] ? pickKind(name, named) : name));
  return named;
}

// Is this item in the hold? It can be on the deck, or inside a box that is. Nothing in a pack is, as a pack is never anywhere itself.
function inHold(piece) {
  while (piece.box) piece = piece.box;
  return piece.col !== null;
}

// Is it on the deck itself, taking up squares of the hold?
function onDeck(piece) {
  return piece.col !== null && !piece.box;
}

// Has this Relic been left on an altar?
function hasPower(name) {
  return powers.includes(name);
}

// A new item, which isn't anywhere yet.
function makePiece(name, trader = false) {
  if (KINDS[name]) name = pickKind(name);
  const item = name === "Relic" ? pickRandom(relicsLeft()) || ITEMS.find(i => i.name === "Chest") : ITEMS.find(i => i.name === name);
  if (item.counts === "Relic") relicsFound.push(item.name);
  return { item, quality: qualityHere(item), cooked: false, shape: item.shape, col: null, row: null, dock: null, box: null, trader, locked: false };
}

// Put a new item in the cargo area. col and row are null until it is stowed in the hold.
function addCargo(name, trader = false) {
  const piece = makePiece(name, trader);
  pieces.push(piece);
  unstow(piece);
}

// Move an item to the first free spot in the cargo area.
// When trading, the trader's goods stay in the top half and your offer goes in the bottom half.
function unstow(piece) {
  piece.col = piece.row = piece.box = null;
  piece.locked = false;
  const top = port ? PORT_ROW : packs.length ? PACK_ROW : phase !== "trade" ? 0 : piece.trader ? SHOP_ROW : OFFER_ROW;
  const bottom = phase === "trade" && piece.trader ? OFFER_ROW - 1 : phase === "dock" ? DOCK_FLOOR : DOCK_ROWS;
  const sameSide = pieces.filter(p => p !== piece && p.col === null &&
    (phase !== "trade" || p.trader === piece.trader)), cards = packs.length > 2 ? [THIRD_PACK] : [];
  // Keep clear of anything floating in the water, if there is room.
  piece.dock = adrift.length && freeSpot(piece, [...sameSide, ...cards], top, ADRIFT_ROW) || freeSpot(piece, [...sameSide, ...cards], top, bottom);
  if (piece.dock) return;

  // Too crowded: lay this side out again. Try the biggest, the tallest, then the widest first, and then with no gaps at all.
  const high = p => p.shape.length, wide = p => p.shape[0].length;
  const orders = [p => high(p) * wide(p), p => high(p) * 10 + wide(p), p => wide(p) * 10 + high(p)];
  const layouts = [[0.5, 0], [0]].flatMap(gaps => orders.map(order => () => {
    const placed = [];
    let fits = true;
    [...sameSide, piece].sort((a, b) => order(b) - order(a)).forEach(p => {
      const spot = freeSpot(p, [...placed, ...cards], top, bottom, gaps);
      fits &&= Boolean(spot);
      // With no room left at all they overlap, but each one still shows.
      p.dock = spot || [Math.min(DOCK_COLS - wide(p), placed.length * 1.5 % DOCK_COLS), Math.max(top, bottom - high(p))];
      placed.push(p);
    });
    return fits;
  }));
  layouts.some(layOut => layOut()) || layouts[0]();
}

// The first spot between two rows where an item doesn't touch the others, or null if none.
function freeSpot(piece, others, top, bottom, gaps = [0.5, 0]) {
  const w = piece.shape[0].length, h = piece.shape.length;
  for (const gap of gaps) {
    for (let y = top; y + h <= bottom; y += 0.5) {
      for (let x = 0; x + w <= DOCK_COLS; x += 0.5) {
        const clear = others.every(({ dock, shape }) =>
          x >= dock[0] + shape[0].length + gap || dock[0] >= x + w + gap ||
          y >= dock[1] + shape.length + gap || dock[1] >= y + h + gap);
        if (clear) return [x, y];
      }
    }
  }
  return null;
}

// ---------- RULES ----------

// List the squares a shape covers, as [column, row] pairs.
function cells(shape) {
  const list = [];
  shape.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === "#") list.push([c, r]); }));
  return list;
}

// Is this square part of the hull as it was built?
function inHull(col, row) {
  return hold[row]?.[col] === "#";
}

function isBroken(col, row) {
  return broken.some(([c, r]) => c === col && r === row);
}

// Fixed items stay put once you have sailed. If a Hammock is knocked loose, everything can be
// moved, because you can't sail on until there is room for it.
function isFixed(piece) {
  return piece.locked && !pieces.some(p => p.item.name === "Hammock" && p.col === null);
}

// Which item, if any, is on this hold square?
function pieceAt(col, row, ignore) {
  return pieces.find(p => p !== ignore && onDeck(p) &&
    cells(p.shape).some(([c, r]) => p.col + c === col && p.row + r === row));
}

// An item fits if every square it covers is inside the hold, unbroken and empty. An open Chest never goes back in.
function fits(piece, col, row) {
  return !piece.unlocked && cells(piece.shape).every(([c, r]) =>
    inHull(col + c, row + r) && !isBroken(col + c, row + r) && !pieceAt(col + c, row + r, piece));
}

// The outside squares that are still whole. Inner squares never count, even next to a break.
function outerSquares() {
  return cells(hold).filter(([c, r]) => !isBroken(c, r) &&
    !(inHull(c - 1, r) && inHull(c + 1, r) && inHull(c, r - 1) && inHull(c, r + 1)));
}

// Start at one square and spread to touching ones from the list, nearest first.
function spread(start, squares, size) {
  const distance = ([c, r]) => Math.hypot(c - start[0], r - start[1]);
  const rest = [...squares].sort((a, b) => distance(a) - distance(b));
  const section = [rest.shift()];
  while (section.length < size) {
    const next = rest.findIndex(([c, r]) =>
      section.some(([i, j]) => Math.abs(i - c) <= 1 && Math.abs(j - r) <= 1));
    if (next === -1) break;
    section.push(...rest.splice(next, 1));
  }
  return section;
}

// The squares one bit of damage breaks. A collision hits the edge; a cannonball can land anywhere.
function pickSection(kind) {
  if (kind === "cannonball") {
    const intact = cells(hold).filter(([c, r]) => !isBroken(c, r));
    return intact.length ? [pickRandom(intact)] : [];
  }
  const whole = outerSquares();
  if (!whole.length) return [];
  return spread(pickRandom(whole), whole, HIT_SIZE + AREAS[area].extraHit + laps * LAP.extraHit);
}

// The smashed squares the dragged item would mend if dropped now. Usually none.
function repairTarget() {
  const { item, shape } = drag.piece;
  if (!item.repairs || drag.piece.trader) return [];   // no using goods you haven't paid for
  const [col, row] = target();
  const covered = cells(shape).map(([c, r]) => [col + c, row + r]).filter(([c, r]) => isBroken(c, r));
  if (!covered.length) return [];
  // Start from the covered damage nearest the pointer.
  const distance = ([c, r]) => Math.hypot(HOLD_X + (c + 0.5) * CELL - drag.x, HOLD_Y + (r + 0.5) * CELL - drag.y);
  covered.sort((a, b) => distance(a) - distance(b));
  return spread(covered[0], broken, cells(shape).length);
}

// Mend some smashed squares, using up one square of the item for each.
function repair(piece, section) {
  const before = floodedSquares().length;
  broken = broken.filter(square => !section.includes(square));
  section.forEach(square => { delete leakAge[square]; });
  section.forEach(([c, r]) => burst("sawdust", HOLD_X + (c + 0.5) * CELL, HOLD_Y + (r + 0.6) * CELL));
  const saver = whoManages("savesPlanks");      // if someone does, none of the Planks are used
  if (!saver) section.forEach(() => { if (piece.shape.length) piece.shape = shrink(piece.shape); });
  if (!piece.shape.length) pieces = pieces.filter(p => p !== piece);
  const left = cells(piece.shape).length;
  const after = floodedSquares().length;
  sound("hammer");
  say(((saver ? `${saver.name} makes the repair without using any ${piece.item.name}.` : "") +
    ` Squares repaired: ${section.length}. ${piece.item.name} left: ${left || "none"}.` +
    (after === before ? "" : after ? " Some of the water drains away." : " The water drains away.")).trim());
}

// How many stops a hole can go unrepaired before it floods.
function floodStops() {
  return FLOOD_STOPS + (aboard("Pump") ? PUMP_DELAY : 0);
}

// Every hold square that is under water, or will be some stops later if nothing is repaired.
// Water starts at a smashed square once it is old enough, then spreads FLOOD_SPREAD squares further
// each stop. It is worked out from the damage each time, so mending a hole also drains its water.
function floodedSquares(later = 0) {
  const age = square => (leakAge[square] || 0) + later;
  const wet = new Set(), speed = Math.max(1, FLOOD_SPREAD - (hasPower("Drowned Idol") ? IDOL_SLOWS : 0) - (aboard("Pump") ? PUMP_SLOWS : 0));
  for (let stage = Math.max(0, ...broken.map(age)); stage >= floodStops(); stage--) {
    for (let i = 0; i < speed; i++) {
      cells(hold).filter(([c, r]) => [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(next => wet.has(String(next))))
        .forEach(square => wet.add(String(square)));
    }
    broken.filter(square => age(square) === stage).forEach(square => wet.add(String(square)));
  }
  return cells(hold).filter(square => wet.has(String(square)));
}

// How many stops until the whole hold is under water, if nothing is repaired. 0 means it is now.
function stopsToSink() {
  if (!broken.length) return Infinity;
  let stop = 0;
  while (stop < 99 && floodedSquares(stop).length < cells(hold).length) stop++;
  return stop;
}

// Every hole gets one stop older. Returns what to tell the player.
function worsenLeaks() {
  const before = floodedSquares().length;
  broken.forEach(square => { leakAge[square] = (leakAge[square] || 0) + 1; });
  if (!floodedSquares().length) return "";
  const left = stopsToSink();
  return (left === 0 ? "The whole hold is under water. " : before ? "The flood spreads. " : "Water pours in through the damaged hull. ") +
    (left === 1 ? "One more stop without repairs and the ship sinks. " : "");
}

// Roll for an ability that is a percentage chance. Returns who pulls it off, if anyone healthy does.
function whoManages(ability) {
  return crew.find(person => person[ability] && !person.hurt && Math.random() * 100 < person[ability]);
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Pick from a list where each thing has a "chance". They don't have to add up to 100.
function pickByChance(list) {
  let roll = Math.random() * list.reduce((sum, { chance }) => sum + chance, 0);
  return list.find(({ chance }) => (roll -= chance) < 0) || list[0];
}

function names(list) {
  return list.map(p => looksOf(p).name).join(", ");
}

// What the hull suffers at any stop once the ship has been all the way round, as a list for damageHull.
function wearOut() {
  return laps && Math.random() * 100 < LAP.wear ? Array(laps).fill("cannonball") : [];
}

// Break some squares. Returns the items that were sitting on them, now loose.
// A Figurehead on the deck takes the first hit on the list, which comes off it. Returns what to tell the player.
function takeBlow(kinds) {
  const figure = kinds.length && pieces.find(p => p.item.name === "Figurehead" && onDeck(p) && !p.trader);
  if (!figure) return "";
  kinds.shift();
  pieces = pieces.filter(p => p !== figure);
  return " The Figurehead takes a blow meant for the hull, and breaks apart.";
}

function damageHull(kinds) {
  const before = broken.length;
  kinds.forEach(kind => broken.push(...pickSection(kind)));
  if (broken.length > before) sound(broken.length - before > 2 ? "big break" : "small break", { after: 0.9 });
  const loose = pieces.filter(p => onDeck(p) &&
    cells(p.shape).some(([c, r]) => isBroken(p.col + c, p.row + r)));
  loose.forEach(unstow);
  return loose;
}

// Throw everything in the hold into new places. Anything that no longer fits ends up loose.
function spinHold() {
  const area = p => cells(p.shape).length + (p.item.name === "Hammock" ? 100 : 0);     // hammocks first, then big items
  const stowed = pieces.filter(onDeck).sort((a, b) => area(b) - area(a));
  let loose = [];
  for (let i = 0; i < 40; i++) {
    stowed.forEach(p => { p.col = p.row = null; });
    loose = stowed.filter(p => {
      const spots = cells(hold.map(row => row.replace(/\./g, "#"))).filter(([c, r]) => fits(p, c, r));
      if (spots.length) [p.col, p.row] = pickRandom(spots);
      return !spots.length;
    });
    if (!loose.length) break;
  }
  loose.forEach(p => { p.col = p.row = 0; });       // unstow expects items that are still aboard
  loose.forEach(unstow);
  return loose;
}

// Something reaches in and takes an item that isn't fixed. Returns its name, if there was one.
function grabItem() {
  const squares = pieces.filter(p => onDeck(p) && !p.item.fixed).flatMap(p => cells(p.shape).map(() => p));
  if (!squares.length) return "";
  const taken = pickRandom(squares);
  const inside = pieces.some(p => p.box === taken);
  pieces = pieces.filter(p => p !== taken && p.box !== taken);
  return looksOf(taken).name + (inside ? ", and everything in it" : "");
}

// Is this item a kind of this supply? Bananas and Raw Chicken both count as Food.
function countsAs(piece, name) {
  return piece.item.name === name || piece.item.counts === name;
}

// How much one square of this item counts for when the crew eat or drink it.
function feeds(piece) {
  return piece.cooked ? COOKED_WORTH : 1;
}

// How much of a supply is stowed in the hold, in squares. Cooked food counts for more.
function supply(name) {
  return pieces.filter(p => countsAs(p, name) && inHold(p))
    .reduce((n, p) => n + cells(p.shape).length * feeds(p), 0);
}

// Use up one square of a supply: cooked first, raw last, and the smallest of each first. Grog is left until the Water is gone.
// Returns the item it came from.
function consume(name) {
  const size = p => cells(p.shape).length;
  const order = p => p.cooked ? 0 : p.item.raw || name === "Water" && p.item.name !== name ? 2 : 1;
  const piece = pieces.filter(p => countsAs(p, name) && inHold(p))
    .sort((a, b) => order(a) - order(b) || size(a) - size(b))[0];
  piece.shape = shrink(piece.shape);
  if (!piece.shape.length) pieces = pieces.filter(p => p !== piece);
  return piece;
}

// Take the last square off a shape, then trim any empty row or column left behind.
function shrink(shape) {
  const [lastC, lastR] = cells(shape).pop();
  const lines = shape.map((line, r) => r === lastR ? line.slice(0, lastC) + "." + line.slice(lastC + 1) : line)
    .filter(line => line.includes("#"));
  const width = Math.max(...lines.map(line => line.lastIndexOf("#") + 1));
  return lines.map(line => line.slice(0, width));
}

// Is this item in the hold and touching a Stove? Corners don't count.
function besideStove(piece) {
  return onDeck(piece) && cells(piece.shape).some(([c, r]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => {
    const other = pieceAt(piece.col + c + x, piece.row + r + y, piece);
    return other && other.item.name === "Stove" && !other.trader;
  }));
}

// How many squares of each supply the crew use at a given stop, before any saving.
function hungerAt(stop) {
  return HUNGER.filter(level => level.fromStop <= stop).pop().uses + laps * LAP.hunger;
}

// How many squares of one supply the crew need at a stop, which is the next one unless you say.
function neededOf(name, stop = stops + 1) {
  const saving = name === "Water" ? lessThirsty : 0;
  return Math.max(0, hungerAt(stop) - saving) + (name === "Food" ? PARROT_EATS * parrotsAboard() + (stop % CAT.eats === 0 && aboard("Ship's Cat") ? 1 : 0) : 0);
}

function parrotsAboard() {
  return pieces.filter(p => p.item.name === "Parrot" && inHold(p) && !p.trader).length;
}

// The chance, as a percentage, that a cook makes this stop's meal without using up any Food.
function foodSaving(person) {
  return (person.savesFood || 0) / (person.hurt ? 2 : 1);
}

// How much of each supply a rest at anchor uses.
function restNeeds() {
  return Math.ceil(hungerAt(stops + 1) * REST.share);
}

// The crew eat and drink, if they can, and whatever is cooking or brewing is finished. Returns what to tell the player.
// "ashore" means they have landed on an island, where they live off the land. They use nothing from the hold, and don't get any hungrier either.
function feedCrew(resting = false, ashore = false) {
  const needed = Object.fromEntries(SUPPLIES.map(name => [name, ashore ? 0 : resting ? restNeeds() : neededOf(name, stops)]));
  const missing = SUPPLIES.filter(name => supply(name) < needed[name]);
  // A cook can only stretch a meal if there is enough Food for one.
  const cook = needed.Food > 0 && supply("Food") >= needed.Food && crew.find(person => Math.random() * 100 < foodSaving(person));
  const eaten = [];
  SUPPLIES.filter(name => !(cook && name === "Food")).forEach(name => {
    for (let left = needed[name]; left > 0 && supply(name); left -= feeds(eaten[eaten.length - 1])) eaten.push(consume(name));
  });
  // A smaller meal at anchor doesn't make up for the stops without enough.
  SUPPLIES.forEach(name => { missed[name] = missing.includes(name) ? missed[name] + 1 : resting || ashore ? missed[name] : 0; });
  if (!resting && !ashore) lessThirsty = 0;
  const wellFed = eaten.some(piece => piece.cooked), queasy = eaten.some(piece => piece.item.raw && !piece.cooked);
  missing.forEach(name => cheerUp(`Not enough ${name}`, CHEER.short));
  if (wellFed) cheerUp("A cooked meal", CHEER.cooked);
  if (queasy) cheerUp("Raw food", CHEER.raw);

  // Raw food that spent this stop beside the Stove is ready for the next meal.
  const ready = pieces.filter(p => p.item.raw && !p.cooked && !p.trader && besideStove(p));
  ready.forEach(p => { p.cooked = true; });
  if (ready.length) flourish("smoke", pieces.find(p => p.item.name === "Stove" && onDeck(p) && !p.trader), 0.55);
  const brewed = pieces.filter(p => p.brewing && p.col !== null);
  brewed.forEach(p => { p.item = ITEMS.find(item => item.name === BREWS.find(brew => brew.from === p.item.name).makes); p.brewing = false; });
  if (brewed.length) flourish("foam", brewed.find(onDeck) || pieces.find(p => p.item.name === "Cask" && onDeck(p)));
  return (cook ? `${cook.name} makes a meal from scraps, so no Food is used. ` : "") +
    (missing.length ? `The crew went short of ${missing.join(" and ")}. ` : "") +
    (wellFed ? "A cooked meal cheers everyone up. " : "") +
    (queasy ? "Nobody enjoys eating raw food. " : "") +
    (ready.length ? `The Stove has made ${names(ready)}. ` : "") +
    (brewed.length ? `The ${names(brewed)} is ready. ` : "");
}

// Chests can be opened, and things thrown overboard, between stops and while stowing.
function handsFree() {
  return ["choose", "stow"].includes(phase);
}

// Who can open a Chest right now without a Lockpick, if anyone.
function lockpicker() {
  return handsFree() && crew.find(person => person.picksLocks && !person.hurt) || null;
}

// How to open a Chest, or what is stopping you.
function chestHint() {
  const person = crew.find(p => p.picksLocks);
  if (!handsFree()) return "It can be opened once the trading is done.";
  if (lockpicker()) return `Click it, and ${person.name} will pick the lock.`;
  if (pieces.some(p => p.item.name === "Lockpick")) return "Drag your Lockpick onto it to open it.";
  return person ? `${person.name} can open it after a rest at anchor.` : "Nobody aboard can pick locks. A Lockpick would open it.";
}

// The locked Chest that the dragged Lockpick would open if dropped now, if any.
function lockTarget() {
  const { piece, x, y } = drag;
  if (piece.item.name !== "Lockpick" || piece.trader || !handsFree() || overPanel(x, y)) return null;
  return pieces.find(p => p.item.name === "Chest" && !p.unlocked && !p.trader && (!p.box || p.box.person) && covers(p, x, y)) || null;
}

// What turns out to be in a Chest. Nothing is in there twice, and a happy crew find more Relics.
function chestFinds() {
  const needed = (AREAS[area + 1]?.needs || []).filter(name => !aboard(name)), { relics } = crewLevel(), [fewest, most] = CHEST_ITEMS;
  const found = needed.length && Math.random() * 100 < GEAR_HELP ? [pickRandom(needed)] : [];
  if (relicsLeft().length && Math.random() * 100 < (RELIC_IN_CHEST + RELIC_LUCK * dudChests) * (1 + (relics > 0 ? 3 : 1) * relics)) found.push("Relic");
  for (let left = fewest + Math.floor(Math.random() * (most - fewest + 1)) - found.length; left > 0; left--) {
    found.push(pickByChance(CHEST_LOOT.filter(({ name }) => !found.includes(name))).name);
  }
  return [...found, ...strayCoin(COIN_IN_CHEST), ...lateFind("chest")];
}

// Open a Chest, with a Lockpick that gets used up, or for free if someone picks the lock. It leaves the hold and waits in the
// cargo area, which makes room for what is in it. Whatever isn't dragged out by the time you sail on is left behind.
function unlock(chest, lockpick) {
  const person = lockpicker();
  if (!lockpick && !person) return;
  pieces = pieces.filter(p => p !== lockpick);
  chest.unlocked = true;
  sound("lock");
  if (phase === "choose") keptOffers = offers;    // come back to the same choices afterwards
  phase = "stow";
  unstow(chest);
  const found = chestFinds().map(name => makePiece(name));
  dudChests = found.some(piece => piece.item.counts === "Relic") ? 0 : dudChests + 1;
  // The biggest goes in first, so that there is always room.
  found.sort((a, b) => cells(b.shape).length - cells(a.shape).length).forEach(piece => {
    pieces.push(piece);
    piece.box = chest;
    putInside(chest, piece, roomInside(chest, piece));
  });
  openBox = chest;
  say(`${lockpick ? "The lock clicks open, and the Lockpick snaps." : `${person.name} picks the lock.`} Inside: ${names(found)}. Drag what you want into the hold before you sail on.`);
  draw();
  const [x, y] = boxCorner(chest);
  burst("sparkle", x + chest.item.grid[0] * CELL / 2, y + CELL / 2);
}

// ---------- OVER THE SIDE ----------

// Whether an item can be thrown overboard. Hammocks can't, as the crew can't sail without them.
function canThrow(piece) {
  return (handsFree() || phase === "trade") && !piece.trader && piece.item.name !== "Hammock";
}

// Is the dragged item over the strip of water under the boat? A little past the edges still counts.
function overSide() {
  return canThrow(drag.piece) && drag.x < SIDE_X + SIDE_COLS * CELL + 8 && drag.y > SIDE_Y - 6 && drag.y < SIDE_Y + CELL + 24;
}

// Throw something away for good, or sell it if it is a Doubloon.
function throwOver(piece) {
  const inside = pieces.some(p => p.box === piece), worth = piece.item.points;
  pieces = pieces.filter(p => p !== piece && p.box !== piece);
  if (openBox === piece) openBox = null;
  points.sold += worth || 0;
  document.getElementById("choices").shown = null;     // the cards may depend on what is aboard
  say(piece.item.name === "Parrot" ? "The Parrot says something very rude, and flies off." : piece.item.name === "Crab" ? "The Crab goes back over the side, waving its claws." : piece.item.name === "Ship's Cat" ? "The Ship's Cat steps into a passing rowing boat, and doesn't look back." : worth ? `Sold the ${piece.item.name}. +${worth} points.` : `Thrown overboard: ${looksOf(piece).name}${inside ? ", and everything in it" : ""}.`);
}

// Now and then a Crab makes itself at home in an empty space in the hold. Returns what to tell the player.
function crabAboard() {
  if (aboard("Ship's Cat")) return "";     // it sees to that
  const crab = makePiece("Crab"), room = cells(hold).filter(([c, r]) => fits(crab, c, r));
  if (!room.length || pieces.some(p => p.item.name === "Crab") || Math.random() * 100 >= CRAB_CHANCE) return "";
  [crab.col, crab.row] = pickRandom(room);
  pieces.push(crab);
  return "A Crab has climbed aboard. ";
}

function hopsToBrew(name) {
  return pieces.find(p => p.item.name === name && inHold(p) && !p.trader && !p.brewing);
}

// What the Cask can make right now, from BREWS in data.js: Grog if possible, or else a Half Pint. It takes real Water, not more Grog.
function canBrew() {
  const water = pieces.filter(p => p.item.name === "Water" && inHold(p)).reduce((n, p) => n + cells(p.shape).length, 0);
  return ["choose", "stow"].includes(phase) && aboard("Cask") && BREWS.find(brew => hopsToBrew(brew.from) && water >= brew.water);
}

// What the Ship's Cat gets up to at each stop: it chases off any Crab, and it and a Parrot don't last long together. Returns what to tell the player.
function catAboard() {
  const mine = name => pieces.find(p => p.item.name === name && inHold(p) && !p.trader), cat = mine("Ship's Cat"), crab = mine("Crab"), parrot = mine("Parrot");
  if (!cat) return "";
  let news = "";
  const leaves = piece => { pieces = pieces.filter(p => p !== piece); };
  if (crab) {
    leaves(crab);
    news += "The Ship's Cat chases the Crab back over the side. ";
  }
  if (parrot && Math.random() * 100 < CAT.fights) {
    const gone = pickRandom([cat, parrot]);
    leaves(gone);
    news += gone === cat ? "The Ship's Cat has had enough of the Parrot, and is nowhere to be found. " : "The Parrot has had enough of the Ship's Cat, and flies off. ";
  }
  return news;
}

// Turn some Hops into a drink, right where they are in the hold or in a box.
function brewGrog() {
  const brew = canBrew();
  if (!brew) return;
  for (let i = 0; i < brew.water; i++) consume("Water");
  hopsToBrew(brew.from).brewing = true;
  flourish("foam", pieces.find(p => p.item.name === "Cask" && onDeck(p) && !p.trader));
  document.getElementById("choices").shown = null;     // there is less Water now
  say(`The ${brew.from === "Hops" ? "Hops go" : `${brew.from} goes`} into the Cask with ${brew.water} ${brew.water === 1 ? "square" : "squares"} of Water. The ${brew.makes} will be ready by the next stop, or once you have rested.`);
  draw();
}

// One lot at a time: there is no point drinking more before the next stop.
function canDrink() {
  return ["choose", "stow"].includes(phase) && !lessThirsty && BREWS.find(brew => aboard(brew.makes));
}

function drinkGrog() {
  const drink = canDrink();
  if (!drink) return;
  flourish("foam", pieces.find(p => countsAs(p, drink.makes) && inHold(p) && !p.trader));
  useUp(drink.makes);
  cheerUp(drink.makes, drink.cheer);
  lessThirsty = drink.saves;
  atSea = 0;
  document.getElementById("choices").shown = null;     // happier crew can change what the choices say
  say(`${drink.makes === "Grog" ? "Everyone shares the Grog. It settles their stomachs, and the singing goes on all night." : "The Half Pint goes round, one sip each. It settles their stomachs, and somebody hums."} The next stop needs ${drink.saves} less Water.`);
  draw();
}

// Which part of the happiness bar the crew are in.
function crewLevel() {
  return CHEER_LEVELS.filter(level => cheer >= level.from).pop();
}

// Move the happiness bar, and remember why. With the Black Pearl it never falls out of the middle.
function cheerUp(why, amount) {
  const lowest = hasPower("Black Pearl") ? Math.min(cheer, CHEER_LEVELS.find(level => level.mood === "Content").from) : 0;
  cheer = Math.min(100, Math.max(lowest, cheer + amount));
  cheerNews.push([why, amount]);
}

// What every stop does to it, whatever happens there. Returns what to tell the player.
function passTime() {
  const pleased = crew.filter(person => aboard(person.likes)).length, sore = crew.filter(person => person.hurt).length;
  cheerUp("Life at sea", CHEER.atSea);
  const pests = crew.filter(person => person.upsets && crew.length > 1);
  pests.forEach(person => cheerUp(`Putting up with ${person.name}`, CHEER.upset));
  if (laps) cheerUp("Worn to the bone", laps * LAP.cheer);
  if (AREAS[area].cheer) cheerUp(AREAS[area].name, AREAS[area].cheer);
  if (pleased) cheerUp("Favourite items", CHEER.liked * pleased);
  if (parrotsAboard()) cheerUp("The Parrot", CHEER.parrot * parrotsAboard());
  if (aboard("Ship's Cat")) cheerUp("The Ship's Cat", CHEER.cat);
  if (aboard("Voodoo Doll")) cheerUp("The Voodoo Doll", CHEER.doll);
  if (sore) cheerUp("Injuries", CHEER.hurt * sore);
  if (!isSeasick()) return "";
  cheerUp("Seasickness", CHEER.seasick);
  return atSea === landStops() + 1 ? "The crew are seasick, and long for land. " : "";     // only say so when it starts
}

// How many stops the crew can go without land.
function landStops() {
  return LAND_STOPS + (aboard("Concertina") ? MUSIC_STOPS : 0);
}

function isSeasick() {
  return atSea > landStops();
}

// ---------- SPEECH BUBBLES ----------

// What is on someone's mind: the lists from SPEECH in data.js that they could pick from.
function worriesOf(person) {
  const short = name => missed[name] > 0 || supply(name) < neededOf(name);
  return Object.entries({ hungry: short("Food"), thirsty: short("Water"), seasick: isSeasick(), grog: isSeasick() && canDrink(),
    hurt: person.hurt, upset: !person.upsets && crew.some(other => other.upsets), leaking: broken.length, unhappy: crewLevel().mood === "Unhappy" }).filter(([, worried]) => worried).map(([name]) => name);
}

// The hints that make sense right now and are still new. The ones about this very moment go before the general ones.
function hintsNow() {
  const fits = HINTS.filter(({ text, offer, carry, turnsUp }) => !hintsGiven.includes(text) && (!carry || aboard(carry)) && (!turnsUp || canTurnUp(turnsUp))
    && (!offer || phase === "choose" && offers.some(event => event.name === offer)));
  const timely = fits.filter(({ offer, carry }) => offer || carry);
  return timely.length ? timely : fits;
}

// Somebody says something: a hint, or whatever is wrong, or just small talk.
function speakUp() {
  const worried = crew.filter(person => worriesOf(person).length), hints = hintsNow();
  if (hints.length && Math.random() * 100 < HINT_CHANCE[worried.length ? "worried" : "calm"]) {
    const { text } = pickRandom(hints);
    hintsGiven.push(text);
    speech = { person: pickRandom(crew), text };
    return;
  }
  const person = pickRandom(worried.length ? worried : crew);
  const about = worried.length ? pickRandom(worriesOf(person)) : crewLevel().mood === "Happy" ? pickRandom(["happy", "quiet"]) : "quiet";
  lastSaid = pickRandom(SPEECH[about].filter(line => line !== lastSaid || SPEECH[about].length === 1));
  speech = { person, text: lastSaid };
}

// This runs all the time, a few times a second.
function chatter(now = performance.now()) {
  const quiet = ["crew", "dock", "over"].includes(phase) || !crew.length, { fewest, most, stays } = SPEECH_SECONDS;
  if (speech && (quiet || now > speech.until)) speech = null;
  else if (!speech && !quiet && now > nextSpeech) {
    speakUp();
    speech.until = now + 1000 * stays;
    nextSpeech = speech.until + 1000 * (fewest + Math.random() * (most - fewest));
  } else return;
  drawSpeech();
}

// The bubble comes out of the top of the speaker's face, or out of the side on a phone, where the tiles are down the right side.
function drawSpeech() {
  const bubble = document.getElementById("bubble"), tile = speech && document.getElementById("party").children[crew.indexOf(speech.person)];
  bubble.hidden = !tile || phase === "over" || Boolean(island);
  if (bubble.hidden) return;
  bubble.textContent = speech.text;
  const deck = bubble.parentElement, edge = deck.getBoundingClientRect(), box = tile.querySelector(".face").getBoundingClientRect();
  const beside = getComputedStyle(deck).flexDirection === "column", middle = box.left + box.width / 2 - edge.left;
  const left = beside ? box.left - edge.left - bubble.offsetWidth : Math.min(middle - bubble.offsetWidth / 2, edge.width - bubble.offsetWidth);     // it stays on the screen
  const top = beside ? Math.min(box.top + box.height / 2 - bubble.offsetHeight / 2, edge.bottom - bubble.offsetHeight) - edge.top : box.top - edge.top - bubble.offsetHeight;
  bubble.classList.toggle("beside", beside);
  Object.assign(bubble.style, { left: `${left}px`, top: `${top}px` });
  bubble.style.setProperty("--tail", `${beside ? box.top + box.height / 2 - edge.top - top : middle - left}px`);
}

// The Parrot speaks for itself, but not often. This runs all the time too. A new one squawks straight away.
function parrotTalk(now = performance.now()) {
  const parrot = pieces.find(p => p.item.name === "Parrot" && onDeck(p) && !p.trader);
  const quiet = !parrot || island || dive || ["crew", "dock", "over"].includes(phase);
  if (squawk && (quiet || squawk.parrot !== parrot || now > squawk.until)) squawk = null;
  else if (!squawk && !quiet && now > nextSquawk) {
    squawk = { parrot, until: now + 1000 * SQUAWK.stays };
    nextSquawk = squawk.until + 1000 * (SQUAWK.fewest + Math.random() * (SQUAWK.most - SQUAWK.fewest));
    const [x, y] = position(parrot);
    if (!drag) burst("feather", x + CELL, y + CELL / 2);
  } else return;
  drawSquawk();
}

// Its bubble sits just above it in the hold, and waits out of sight while it is being dragged.
function drawSquawk() {
  const bubble = document.getElementById("squawk");
  bubble.hidden = !squawk || !pieces.includes(squawk.parrot) || !onDeck(squawk.parrot) || Boolean(island || dive || drag && drag.piece === squawk.parrot) || phase === "over";
  if (bubble.hidden) return;
  bubble.textContent = SQUAWK.text;
  const [x, y] = position(squawk.parrot), u = canvas.offsetHeight / BOARD_H, middle = (x + CELL / 2) * u;
  const left = Math.max(4 * u, middle - bubble.offsetWidth / 2);
  Object.assign(bubble.style, { left: `${left}px`, top: `${(y - 12) * u - bubble.offsetHeight}px` });
  bubble.style.setProperty("--tail", `${middle - left}px`);
}

// A happy crew turn up more Relics, and an unhappy one miss them. Returns the finds with any changes made.
function luckOf(list) {
  const { relics } = crewLevel();
  return !relics ? list : list.map(name => name === (relics > 0 ? "Chest" : "Relic") && Math.random() < Math.abs(relics) ? (relics > 0 ? "Relic" : "Chest") : name);
}

// Warn once if there are supplies to hand but none in the hold. True means "stop, don't sail yet".
function warnSupplies() {
  const missing = SUPPLIES.filter(name => !supply(name) && pieces.some(p => countsAs(p, name)));
  if (!missing.length || warned) return false;
  warned = true;
  say(`There is no ${missing.join(" or ")} in your hold, but there is some here. Press again to sail without it.`);
  return true;
}

// Leave behind whatever isn't stowed, and offer two new places to go.
function setSail() {
  const beds = pieces.filter(p => p.item.name === "Hammock" && p.col !== null).length;
  if (beds < sleepers().length) {
    say(`${hammockRule()} Stow ${sleepers().length - beds} more before you sail.`);
    return;
  }
  if (phase === "trade") { closeTrade(); return; }
  // A newcomer joins if there is a Hammock for them. Warn once before leaving them behind.
  const hasBed = newcomer && beds > sleepers().length;
  if (newcomer && !hasBed && !newcomer.warned) {
    newcomer.warned = true;
    say(`There is no Hammock stowed for ${newcomer.name}. Press again to sail without them.`);
    return;
  }
  if (warnSupplies()) return;
  const heavy = port ? pieces.filter(p => p.item.fixed && p.item.name !== "Hammock" && !inHold(p)) : [];
  if (heavy.length && !warned) {
    warned = true;
    say(`The ${names(heavy)} ${heavy.length > 1 ? "are" : "is"} still on the dock. Press again to leave ${heavy.length > 1 ? "them" : "it"} behind.`);
    return;
  }
  if (adrift.some(box => !box.opened) && !warned) {
    warned = true;
    say("You haven't opened everything in the water. Press again to leave the rest behind.");
    return;
  }
  let news = "";
  if (newcomer) {
    news = hasBed ? `${newcomer.name} joins the crew. ` : `${newcomer.name} stays behind. `;
    if (hasBed) join(newcomer);
    newcomer = null;
  }

  if (phase === "dock") sound("creak");
  if (port) leavePort();
  const left = pieces.filter(p => !inHold(p));
  pieces = pieces.filter(inHold);
  packs = [];
  openBox = null;
  say(news + (left.length ? `Left behind: ${names(left)}. ` : "") + nextLeg());
  draw();
}

// ---------- BOXES ----------

// Whether a box takes this kind of item at all. Nothing can go in or out of a box until the trader has been paid.
function takes(box, piece) {
  if (box.unlocked || piece.box === box) return piece.box === box;     // things only come out of a Chest, though they can be moved about in there
  if (box.rows) return !piece.trader && !inHold(piece) && piece.item.name !== "Hammock" && inReach(box, piece);
  return Boolean(box.item.holds) && !box.trader && !piece.trader &&
    box.item.holds.some(name => name === "Anything" ? !piece.item.grid && piece.item.name !== "Hammock" : countsAs(piece, name));
}

// What a box takes, in words.
function holdsWhat(box) {
  const words = { Weapon: "weapons", Spyglass: "Spyglasses", Lamp: "Lamps", Anything: "anything except Hammocks and other boxes", "Single Hop": "Single Hops" }, list = box.item.holds.map(name => words[name] || name);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
}

function fitsInside(box, piece, col, row) {
  const [across, down] = box.item.grid;
  const full = pieces.filter(p => p.box === box && p !== piece).flatMap(p => cells(p.shape).map(([c, r]) => `${p.col + c},${p.row + r}`));
  return takes(box, piece) && cells(piece.shape).every(([c, r]) =>
    col + c >= 0 && col + c < across && row + r >= 0 && row + r < down && !full.includes(`${col + c},${row + r}`) && (!box.rows || box.rows[row + r][col + c] === "#"));
}

// The first free place in a box for an item, as [column, row], or null if there is none.
function roomInside(box, piece) {
  const [across, down] = box.item.grid;
  for (let row = 0; row < down; row++) for (let col = 0; col < across; col++) if (fitsInside(box, piece, col, row)) return [col, row];
  return null;
}

function putInside(box, piece, [col, row]) {
  Object.assign(piece, { box, col, row, locked: false });
}

// Where the insides of a box are drawn: the top-left of its grid, on the right of the board. A pack is on its owner's card.
function boxCorner(box) {
  if (box.room) { const [x, y] = roomCorner(box), [left, top] = ROOMS[box.room].at; return [x + 2 * left, y + 2 * top]; }
  const { item: { grid: [across, down] }, person } = box;
  if (person) { const [x, y, wide] = packCard(box); return [x + (wide - across * CELL) / 2, y + PACK_HEAD]; }
  return [DOCK_X + (DOCK_COLS - across) * CELL / (packs.length > 2 && !island ? 1 : 2), 510 - down * CELL];     // over to the right if there is a third card
}

// Is this point on the panel that shows the insides of the open box?
function overPanel(x, y) {
  if (!openBox) return false;
  if (openBox.room) { const [x0, y0] = roomCorner(openBox); return x > x0 - 7 && x < x0 + ROOM_SIZE[0] + 7 && y > y0 - 7 && y < y0 + ROOM_SIZE[1] + 7; }
  const [left, top] = boxCorner(openBox), [across, down] = openBox.item.grid;
  return x > left - PANEL && x < left + across * CELL + PANEL && y > top - PANEL_TOP && y < top + down * CELL + PANEL;
}

// The box the dragged item would go into if dropped now, and the place in it, if there is room. Null if it is not over a box.
function boxTarget() {
  const { piece, x, y } = drag;
  if (overPanel(x, y)) {
    const [px, py] = position(piece), [left, top] = boxCorner(openBox);
    const spot = [Math.round((px - left) / CELL), Math.round((py - top) / CELL)];
    return { box: openBox, spot: fitsInside(openBox, piece, ...spot) ? spot : null, wanted: spot };
  }
  const pack = packUnder(x, y);
  if (pack) {
    const [px, py] = position(piece), [left, top] = boxCorner(pack), spot = [Math.round((px - left) / CELL), Math.round((py - top) / CELL)];
    return { box: pack, spot: fitsInside(pack, piece, ...spot) ? spot : null, wanted: spot };
  }
  if (island) return null;     // the hold is out of sight
  const box = pieces.find(p => p !== piece && !p.box && takes(p, piece) && covers(p, x, y));
  return box ? { box, spot: roomInside(box, piece) } : null;
}

// Click a box to look inside it, and click it again to close it.
function toggleBox(box) {
  openBox = openBox === box ? null : box;
  if (openBox && box.unlocked) say("Chest: drag what you want into the hold. The rest is left behind when you sail on.");
  else if (openBox) say(`${looksOf(box).name}: drag things in or out. It takes ${holdsWhat(box)}. Click it again to close it.`);
}

// ---------- PACKS: what each person ashore is carrying ----------

// A pack works like a box, but it belongs to a "person" and isn't an item. "rows" are its squares, like the HOLD. A pile is another one,
// for whatever there was no room for. It has the "hex" it was left on instead, and opens like any other box.
function makePack(person) {
  return { person, rows: person.pack, col: null, box: null, item: { name: `${person.name}'s pack`, grid: [person.pack[0].length, person.pack.length] } };
}

function makePile(hex) {
  const rows = Array(5).fill("#######");
  return { hex, rows, col: null, box: null, item: { name: "On the ground", grid: [rows[0].length, rows.length] } };
}

function packOf(person) {
  return packs.find(pack => pack.person === person);
}

function inside(box) {
  return pieces.filter(p => p.box === box);
}

// Which hex a pack or a pile is on.
function whereIs({ person, hex }) {
  return person ? island.places.get(person) : hex;
}

// Ashore, things can only be handed to somebody in the same place. Something that has only just been found can go to anyone.
function inReach(box, piece) {
  return !island || !piece.box || hexKey(whereIs(box)) === hexKey(whereIs(piece.box));
}

// Where a pack's card is on the board: its left, its top and how wide it is. Ashore they go down the side, and at the boat in rows of two.
function packCard(pack) {
  const i = packs.indexOf(pack), [across, down] = island ? [0, i] : [i % 2, Math.floor(i / 2)];
  return [(island ? PACK_X : PACK_DOCK_X) + across * (PACK_WIDE + 5), PACK_Y + down * (PACK_HIGH + 3), PACK_WIDE];
}

function packUnder(x, y) {
  return packs.find(pack => { const [left, top, wide] = packCard(pack); return x >= left && x < left + wide && y >= top && y < top + PACK_HIGH; }) || null;
}

// Someone picks things up. Whatever they have no room for is left in a pile at their feet. Returns what was left.
function pickUp(person, found) {
  const made = found.map(name => makePiece(name)).sort((a, b) => cells(b.shape).length - cells(a.shape).length), hex = island.places.get(person), left = [];
  made.forEach(piece => {
    pieces.push(piece);
    const spot = roomInside(packOf(person), piece);
    if (spot) { putInside(packOf(person), piece, spot); return; }
    const room = island.isle && roomAt(hex), floor = room && room.entered && roomInside(room, piece);
    if (floor) { putInside(room, piece, floor); left.push(piece); return; }
    const pile = pileAt(hex) || makePile(hex);
    if (!island.piles.includes(pile)) island.piles.push(pile);
    while (!roomInside(pile, piece)) { pile.rows = [...pile.rows, pile.rows[0]]; pile.item.grid[1]++; }
    putInside(pile, piece, roomInside(pile, piece));
    left.push(piece);
  });
  return left;
}

function pileAt(hex) {
  return island.piles.find(pile => hexKey(pile.hex) === hexKey(hex)) || null;
}

// Why something can't go in a pack, in words.
function whyNot(box, piece) {
  return island && !inReach(box, piece) ? box.person ? `${box.person.name} is too far away to hand that to.` : "That is too far away to put down here." : !takes(box, piece) ? "Packs are only for what was found ashore." : `The ${looksOf(piece).name} won't fit there.`;
}

// Show what is on the ground beside whoever is selected, if anything is.
function lookDown() {
  const hex = island.selected && island.places.get(island.selected), pile = hex && pileAt(hex), room = hex && island.isle && roomAt(hex);
  // If there is a room and a pile in the same place, looking again shows the other one.
  const here = [room && room.entered && room, pile && inside(pile).length && pile].filter(Boolean);
  openBox = island.looked = here[(here.indexOf(island.looked) + 1) % here.length] || null;
}

// Someone isn't coming back, and neither is anything they had on them. Returns what to tell the player.
function losePack(person) {
  const pack = packOf(person), lost = inside(pack);
  pieces = pieces.filter(p => p.box !== pack);
  packs = packs.filter(p => p !== pack);
  return lost.length ? ` Lost with them: ${names(lost)}.` : "";
}

// ---------- ISLANDS ----------

// Hexes are [column, row] pairs. Odd rows sit half a hex to the right.
function hexKey([c, r]) {
  return `${c},${r}`;
}

function neighbours([c, r]) {
  const side = r % 2 ? 1 : -1;
  return [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1], [c + side, r - 1], [c + side, r + 1]];
}

// What the crew can use to get around an island. For "hook", 1 climbs rocks, 2 does it at no extra
// risk, and 3 also hops ravines.
function toolsAboard() {
  return { hook: levelOf("Hook"), planks: aboard("Planks") };
}

// How many steps a hex counts as, given what the crew can use. Infinity means no way through.
// Bridging a ravine costs a lot, so routes only do it when there is no other way.
const BRIDGE_COST = 1000;
function stepCost(spot, { hook, planks }) {
  if (!spot || spot.shark) return Infinity;
  if (spot.wild) return Infinity;        // thick jungle, and the sides of a volcano
  if (spot.unseen) return 1;             // the crew assume that ground hidden by fog is clear
  if (spot.ravine && !spot.bridged) return hook >= 3 ? 1 : planks ? BRIDGE_COST : Infinity;
  if (spot.rock) return hook >= 2 ? 1 : hook ? ROCK_RISK : Infinity;
  return 1;
}

// Explore outwards from one hex, always taking the cheapest hex next. For every hex that can be
// reached, this records the hex before it, so a route can be traced back, and the steps to get there.
function explore(land, start, tools = {}) {
  const first = { hex: start, before: null, steps: 0 };
  const found = new Map([[hexKey(start), first]]);
  const queue = [first];
  while (queue.length) {
    queue.sort((a, b) => a.steps - b.steps);
    const here = queue.shift();
    if (found.get(hexKey(here.hex)) !== here) continue;    // a cheaper way here was found since
    for (const next of neighbours(here.hex)) {
      const key = hexKey(next);
      const steps = here.steps + (canStep(land.get(hexKey(here.hex)), land.get(key)) ? stepCost(land.get(key), tools) : Infinity);
      if (steps === Infinity || (found.has(key) && found.get(key).steps <= steps)) continue;
      const entry = { hex: next, before: here.hex, steps };
      found.set(key, entry);
      queue.push(entry);
    }
  }
  return found;
}

// The best route between two hexes, not counting the one you start on. Null if there is none.
function findRoute(land, from, to, tools) {
  const found = explore(land, from, tools);
  if (!found.has(hexKey(to))) return null;
  const route = [];
  for (let step = found.get(hexKey(to)); step.before; step = found.get(hexKey(step.before))) route.unshift(step.hex);
  return route;
}

// How many hexes apart two hexes are in a straight line.
function hexDistance([c1, r1], [c2, r2]) {
  const q = (c, r) => c - (r - r % 2) / 2;
  const dq = q(c1, r1) - q(c2, r2), dr = r1 - r2;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

// A wandering line of touching hexes from top to bottom: the ravine's column in each row.
function makeRavine() {
  const columns = [pickRandom([9, 10])];
  for (let r = 0; r < HEX_ROWS - 1; r++) {
    columns.push(columns[r] + (Math.random() < 0.5 ? 0 : r % 2 ? 1 : -1));
  }
  return columns;
}

// Make a random island: a rough oval of land with rocks on it, and chests that can all be reached.
// If there is a ravine, the last chest is beyond it and needs a bridge.
function makeIsland({ rocks, chests, ravine, hidden, cache, pickups = [], washedUp = [0, 0], fields = 0, altar, campfire = 0, parrot = false }) {
  const start = [0, (HEX_ROWS - 1) / 2];
  while (true) {
    const land = new Map();
    const gap = ravine ? makeRavine() : [];
    for (let r = 0; r < HEX_ROWS; r++) {
      for (let c = 0; c < HEX_COLS; c++) {
        const x = (c - (HEX_COLS - 1) / 2) / (HEX_COLS / 2), y = (r - start[1]) / (HEX_ROWS / 2);
        if (r % 2 && c === HEX_COLS - 1) continue;  // there is no room for it on the board
        const landing = r === start[1] && c < 2;    // always leave a way ashore
        const inRavine = gap[r] === c;
        if (landing || x * x + y * y < 0.75 + Math.random() * 0.35)
          land.set(hexKey([c, r]), { hex: [c, r], ravine: inRavine, bridged: false,
            rock: !landing && !inRavine && Math.random() < rocks });
      }
    }
    const shrine = altar ? makeAltar(land, start) : null;
    if (altar && !shrine) continue;
    const near = [...explore(land, start).values()].filter(s => !land.get(hexKey(s.hex)).paved).filter(s => s.steps >= 3).sort((a, b) => a.steps - b.steps);
    const far = !ravine ? [] : [...explore(land, start, { planks: true }).values()].filter(s =>
      s.steps > BRIDGE_COST && s.steps < 2 * BRIDGE_COST && s.hex[0] > gap[s.hex[1]]);
    if (near.length < (ravine ? 25 : 40) || (ravine && far.length < 6)) continue;   // too cut off, so try again
    // Split the near spots into bands by distance, one chest in each.
    const nearChests = ravine ? chests.slice(0, -1) : chests;
    const band = Math.floor(near.length / nearChests.length);
    const spots = nearChests.map((_, i) => pickRandom(near.slice(i * band, (i + 1) * band)));
    if (ravine) spots.push(pickRandom(far));
    const placed = chests.map((items, i) => ({ hex: spots[i].hex, items, open: false }));
    const emptySpot = () => pickRandom(near.filter(s => !placed.some(chest => chest.hex === s.hex))).hex;
    if (hidden) placed.push({ hex: emptySpot(), items: hidden, open: false, hidden: true });
    if (cache) placed.push({ hex: emptySpot(), items: cache, open: false, cache: true });
    pickups.forEach(name => placed.push({ hex: emptySpot(), items: [name], open: false, pickup: name }));
    // Broken planks wash up on the beach, so somewhere beside the sea.
    const free = near.filter(s => !placed.some(chest => chest.hex === s.hex)), beach = free.filter(s => neighbours(s.hex).some(next => !land.has(hexKey(next))));
    for (let left = washedUp[0] + Math.floor(Math.random() * (washedUp[1] - washedUp[0] + 1)); left > 0 && beach.length; left--) {
      const [spot] = beach.splice(Math.floor(Math.random() * beach.length), 1);
      placed.push({ hex: spot.hex, items: ["Loose Planks"], open: false, pickup: "Loose Planks" });
    }
    if (washedUp[0] && !placed.some(chest => chest.pickup === "Loose Planks")) continue;     // no beach within reach, so try again
    const fire = Math.random() * 100 < campfire ? emptySpot() : null;
    let perch = null;     // where the parrot is
    while (parrot && (!perch || perch === fire)) perch = emptySpot();
    return { land, start, altar: shrine, chests: placed, fire, perch, fields: makeFields(fields, near.map(s => s.hex).filter(hex => hex !== fire && hex !== perch && !placed.some(chest => chest.hex === hex))) };
  }
}

// Put an altar well away from the boat, with paving all around it. Returns its hex, or null if there is no room.
function makeAltar(land, start) {
  const spots = [...explore(land, start).values()].map(s => s.hex).filter(hex =>
    hexDistance(hex, start) >= 5 && neighbours(hex).every(next => land.has(hexKey(next)) && !land.get(hexKey(next)).ravine));
  if (!spots.length) return null;
  const altar = pickRandom(spots);
  [altar, ...neighbours(altar)].forEach(hex => Object.assign(land.get(hexKey(hex)), { paved: true, rock: false }));
  return altar;
}

function isFire(hex) {
  if (island.fires) return island.fires.some(fire => hexKey(fire.hex) === hexKey(hex));
  return Boolean(island.fire) && hexKey(island.fire) === hexKey(hex);
}

// Is there a campfire along this route that can be seen and is still burning?
function fireOn(route) {
  return !island.fireOut && route.some(hex => isFire(hex) && !island.land.get(hexKey(hex)).unseen);
}

// Everyone comes ashore to sit by the fire. It does the same good as a rest at anchor, but costs nothing. Returns what to tell the player.
function sitByFire() {
  const sore = crew.filter(person => person.hurt);
  sore.forEach(person => { person.hurt = 0; });
  island.fireOut = true;
  island.out = [];                       // they can all go on again
  cheerUp("The campfire", CHEER.campfire);
  return ` Everyone sits round the campfire until it burns out. ${sore.length ? `${sore.map(person => person.name).join(" and ")} ${sore.length === 1 ? "is" : "are"} back on their feet.` : "It does them all good."}`;
}

function isAltar(hex) {
  return Boolean(island.altar) && hexKey(island.altar) === hexKey(hex);
}

// Leave every Relic in the hold on the altar. Returns what to tell the player.
function useAltar(person) {
  const relics = pieces.filter(p => countsAs(p, "Relic") && inHold(p) && !p.trader);
  if (!relics.length) return ` There is a hollow in the altar. Nothing aboard fits it.`;
  pieces = pieces.filter(p => !relics.includes(p));
  return relics.map(({ item }) => {
    powers.push(item.name);
    if (item.name === "Tide Tablet") hold = GROWN_HOLD;
    return ` ${person.name} sets the Relic down, and knows its name: the ${item.name}. ${item.power}`;
  }).join("");
}

// Pick some different FIELDS and give each a few touching hexes from the list. The first hex of each
// one is somewhere the crew can always get to.
function makeFields(count, hexes) {
  let kinds = [...FIELDS], free = [...hexes];
  return Array.from({ length: Math.min(count, kinds.length) }, () => {
    const must = kinds.filter(({ always }) => always && always.includes(area + 1));
    const kind = pickRandom(must.length ? must : kinds), seed = pickRandom(free);
    kinds = kinds.filter(other => other !== kind);
    const beside = new Set(neighbours(seed).map(hexKey));
    const patch = [seed, ...free.filter(hex => beside.has(hexKey(hex)))].slice(0, FIELD_SIZE);
    free = free.filter(hex => !patch.includes(hex));
    return { kind, hexes: patch, crossed: false };
  });
}

// The field on a hex, if any.
function fieldAt(hex) {
  return island.fields.find(field => field.hexes.some(one => hexKey(one) === hexKey(hex)));
}

// The shore is any land with sea beside it.
function isShore(hex) {
  return neighbours(hex).some(next => !island.land.has(hexKey(next)));
}

// The chests the crew can see. A Lamp shows hidden ones, and at night the dark hides them all.
function chestsSeen() {
  return island.chests.filter(chest => (!chest.hidden || aboard("Lamp")) && !(AREAS[area].night && island.land.get(hexKey(chest.hex)).unseen));
}

// The crew can see the hex they are on and the ones around it, even in fog.
function reveal(hex) {
  [hex, ...neighbours(hex)].forEach(near => {
    const spot = island.land.get(hexKey(near));
    if (spot) spot.unseen = false;
  });
}

// At night nobody can see further than their own feet, or the hexes around them with a Lamp aboard: one hex further for each quality of it. As they move on, it gets
// dark again behind them. This works like fog, but it has to be done again whenever somebody moves.
function inSight(hex) {
  if (island.isle && isLit(hex)) return true;     // there is a fire there, or a lit window
  return hexDistance(hex, island.places.get(island.selected) || island.start) <= (aboard("Lamp") ? lampReach() : 0);
}

// How many hexes the best Lamp aboard lights up. On the old islands, which only the checks still use, it is always one.
const lampReach = () => island.isle ? levelOf("Lamp") : 1;

function lookAround() {
  if (AREAS[area].night) island.land.forEach(spot => { spot.unseen = !inSight(spot.hex); });
}

// A Storm Lamp shows every rock in the fog, and a Beacon Lamp shows everything.
function lightFog() {
  const lamp = levelOf("Lamp");
  island.land.forEach(spot => { if (lamp >= 3 || (lamp === 2 && spot.rock)) spot.unseen = false; });
}

// How far along a route the crew get before something the fog was hiding blocks the way. They always
// stop at a ravine they didn't know about, so that Planks are never used up by surprise.
function walk(route) {
  const tools = toolsAboard();
  const unknown = route.map(hex => island.land.get(hexKey(hex)).unseen);
  const blocked = route.findIndex((hex, i) => {
    const spot = island.land.get(hexKey(hex));
    if (unknown[i] && spot.ravine && !spot.bridged && tools.hook < 3) return true;
    if (stepCost({ ...spot, unseen: false }, tools) === Infinity) return true;
    reveal(hex);
    return false;
  });
  const walked = blocked === -1 ? [...route] : route.slice(0, blocked);
  // Nobody can stop in mid-air over a ravine, even one they didn't know about.
  while (walked.length && (spot => spot.ravine && !spot.bridged)(island.land.get(hexKey(walked[walked.length - 1])))) walked.pop();
  return walked;
}

// The island as it really is, without any fog or dark over it.
function clearLand() {
  return new Map([...island.land].map(([key, spot]) => [key, { ...spot, unseen: false }]));
}

// Move the rocks around. Every crew member, chest and field stays as easy to get to as before: nothing is
// cut off, and nothing needs another bridge.
function shiftRocks() {
  const { land, start, chests, places, event, fields } = island;
  const important = [...[island.fire, island.perch].filter(Boolean), ...places.values(), ...chests.map(chest => chest.hex), ...fields.map(field => field.hexes[0])];
  const keep = new Set([start, [1, start[1]], ...important, ...fields.flatMap(field => field.hexes)].map(hexKey));
  const spots = [...land.values()].filter(spot => !spot.ravine && !keep.has(hexKey(spot.hex)));
  const before = spots.map(spot => spot.rock);
  const bridges = () => {
    const found = explore(clearLand(), start, { planks: true });     // rocks hidden by fog are in the way too
    return important.map(hex => found.has(hexKey(hex)) ? Math.floor(found.get(hexKey(hex)).steps / BRIDGE_COST) : Infinity);
  };
  const enough = bridges();
  for (let i = 0; i < 100; i++) {
    spots.forEach(spot => { spot.rock = Math.random() < event.island.rocks; });
    if (bridges().every((number, n) => number <= enough[n])) return;
  }
  spots.forEach((spot, n) => { spot.rock = before[n]; });
}

// The unopened chests a route passes.
function chestsOn(route) {
  return chestsSeen().filter(chest => !chest.open && route.some(hex => hexKey(hex) === hexKey(chest.hex)));
}

// Whether an item can turn up here. Some belong to certain areas, and some don't while somebody in the crew can already do the same thing.
function canTurnUp(name) {
  const { notWith, areas } = ITEMS.find(item => item.name === name) || {};
  return (!areas || areas.includes(area + 1)) && (!notWith || !crew.some(person => person[notWith]));
}

// Which of the Lamp and the Spyglass could be found here in a better version than the one aboard. In calm waters, any is better than none.
// Whichever is needed to reach the next area comes first.
// Decide what is in a crate on an island. A Chest stays locked until it is aboard, so that is decided when it is opened.
function fillSpot(spot) {
  if (spot.items === "Chest" || isChest(spot)) { spot.items = ["Chest"]; return; }
  if (typeof spot.items === "string") {
    const crate = CRATES.find(({ name }) => name === spot.items) || pickByChance(CRATES);
    spot.look = crate.look;
    spot.items = Array.from({ length: crate.holds }, () => null);
    spot.items.forEach((_, i) => {
      const from = crate.from.filter(({ name }) => canTurnUp(name) && !spot.items.includes(name));
      spot.items[i] = from.length ? pickByChance(from).name : null;
    });
    spot.items = spot.items.filter(Boolean);
  }
  spot.items = nameKinds(realFinds(luckOf(spot.items)));
}

// Is this thing on an island a locked Chest? It is carried back whole.
function isChest({ items }) {
  return items.length === 1 && items[0] === "Chest";
}

// Everything an island's crates and Chests might give, for the card.
function spotFinds(spot) {
  if (typeof spot !== "string") return spot;
  return spot === "Chest" ? ["Chest"] : CRATES.filter(({ name }) => spot === "Crate" || spot === name).flatMap(crate => crate.from.map(({ name }) => name)).filter(canTurnUp);
}

function openIsland(event, news) {
  if (event.isle) { openIsle(event, news); return; }
  phase = "island";
  const spotter = crew.find(person => person.findsCache);
  if (spotter) news += `${spotter.name} spots a cache of supplies! `;
  const { sometimes = {} } = event.island, lucky = Object.keys(sometimes).filter(name => canTurnUp(name) && Math.random() * 100 < sometimes[name]);
  const pickups = [...(event.island.pickups || []).filter(name => !pickedUp.includes(name)), ...lucky];
  const party = pickParty();
  island = { ...makeIsland({ ...event.island, pickups, cache: spotter && CACHE, parrot: !parrotsAboard() }), event, risk: islandRisk(event), route: null, loot: [], flown: false, fireOut: false,
    places: new Map(), piles: [], party, out: [], selected: party[0] };     // "loot" is already in the boat, and "out" is who has been hurt here
  packs = party.map(makePack);
  island.chests.forEach(fillSpot);
  // Deeper in, the furthest crate this side of a ravine has more in it.
  const fullest = island.chests.slice(0, event.island.chests.length - (event.island.ravine ? 1 : 0)).filter(chest => !isChest(chest)).pop();
  if (fullest) fullest.items = nameKinds([...fullest.items, ...bonusItems(BONUS_LOOT.filter(name => name !== "Planks"))]);
  if (fullest) fullest.items.push(...lateFind(event.island.altar ? "temple" : "island"));
  if (aboard("Ship's Cat") && Math.random() * 100 < CAT.catches) {
    const caught = pickRandom(CAT.catch);
    island.loot.push(caught);
    news += `The Ship's Cat is off the boat first, and comes back with a ${caught}. `;
  }
  if (event.island.fog) {
    island.land.forEach(spot => { spot.unseen = true; });
    reveal(island.start);
    lightFog();
  }
  party.forEach(person => island.places.set(person, island.start));
  lookAround();
  const dark = !AREAS[area].night ? "" : aboard("Lamp") ? " It is night, and the Lamp only lights the ground right around whoever you send." : " It is night, and without a Lamp nobody can see past their own feet.";
  const ashore = listOf(party.map(person => person.name)), staying = crew.filter(person => !party.includes(person)).map(person => person.name);
  say(news + `${titleOf(event)}:${dark} ` + (party[0].hurt
    ? `Everyone is hurt, so only ${ashore} will risk it.${onLastLegs(party[0]) ? " Getting hurt again would kill them." : ""}`
    : `${ashore} ${party.length > 1 ? "go" : "goes"} ashore${staying.length ? `, and ${listOf(staying)} ${staying.length > 1 ? "stay" : "stays"} aboard` : ""}. Click a card, then somewhere to go. The further, the riskier, and they have to get back to the boat.`));
}

// Some names in a row, such as "Pip, Quill and Wren".
function listOf(list) {
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list.join("");
}

// Who goes ashore: some of the healthy crew at random. If nobody is healthy, one of them goes anyway, whoever has the most hearts left.
function pickParty() {
  const healthy = crew.filter(person => !person.hurt).map(person => [Math.random(), person]).sort((a, b) => a[0] - b[0]).slice(0, PARTY_SIZE).map(([, person]) => person);
  const left = person => (person.lives || LIVES) - person.hurt;
  return healthy.length ? crew.filter(person => healthy.includes(person)) : [...crew].sort((a, b) => left(b) - left(a)).slice(0, 1);
}

// Who to send next: someone who isn't hurt, or at least has a heart to spare. Null if nobody has.
function fittest() {
  const { party } = island;
  return party.find(person => !person.hurt) || party.find(person => !onLastLegs(person)) || null;
}

function selectCrew(person) {
  if (island && (!island.party.includes(person) || island.walking)) return;     // they stayed aboard, or someone is on the way
  (island || dive).selected = person;
  if (island) { island.route = null; lookAround(); lookDown(); }
  else dive.plan = [];
  draw();
}

// The selected crew member's route to a hex, using what is in the hold. Null if there is none.
function routeTo(hex) {
  const planks = pieces.filter(p => p.item.name === "Planks" && inHold(p)).length;
  const route = findRoute(island.land, island.places.get(island.selected), hex, toolsAboard());
  // Nobody can stop in mid-air over a ravine.
  const end = island.land.get(hexKey(hex));
  if (end && end.ravine && !end.bridged && !end.unseen && levelOf("Hook") >= 3) return null;
  return route && route.length && bridgesNeeded(route).length <= planks ? route : null;
}

// The ravine hexes on a route that need Planks laid across them, not counting any hidden by fog.
function bridgesNeeded(route) {
  if (levelOf("Hook") >= 3) return [];
  return route.map(hex => island.land.get(hexKey(hex))).filter(spot => spot.ravine && !spot.bridged && !spot.unseen);
}

// Show the route to a hex. Choosing the same hex again sends them, unless it would use up Planks.
function chooseHex(hex) {
  if (!island.selected || island.walking) return;
  const { route } = island;
  if (route && hexKey(route[route.length - 1]) === hexKey(hex)) {
    if (!bridgesNeeded(route).length) sendCrew();
    return;
  }
  island.route = routeTo(hex);
  if (!island.route && hexKey(hex) !== hexKey(island.places.get(island.selected))) say("There is no way through to there.");
  draw();
}

// How risky one hex is for the selected crew member, as a percentage.
function hexRisk(hex) {
  let risk = island.risk * armed("ashore") * crewLevel().injuries;
  const spot = island.land.get(hexKey(hex));
  if (spot.rock && !spot.unseen && levelOf("Hook") < 2) risk *= ROCK_RISK;
  if (aboard("Rope") && hexDistance(hex, island.start) >= FAR_HEXES) risk *= ROPE_RISK;
  return risk;
}

// The chance of getting hurt somewhere along the route, as a percentage. Every hex is its own
// small risk, so one long trip is exactly as risky as the same trip in short hops.
function routeRisk(route = island.route) {
  const safe = route.reduce((chance, hex) => chance * (1 - hexRisk(hex) / 100), 1);
  return 100 * (1 - safe);
}

// The way back to the boat for someone ashore. They have been over the ground already, so fog and dark don't matter.
function wayBack(person) {
  const from = island.places.get(person);
  return findRoute(clearLand(), from, island.start, { ...toolsAboard(), planks: false }) || Array(hexDistance(from, island.start)).fill(island.start);
}

// Everyone who still has to get back to the boat.
function away() {
  return island.party.filter(person => hexKey(island.places.get(person)) !== hexKey(island.start));
}

// The chance that somebody gets hurt if they all head back now, as a percentage.
function returnRisk() {
  return 100 * (1 - away().reduce((chance, person) => chance * (1 - routeRisk(wayBack(person)) / 100), 1));
}

// Is this someone's last heart, so that getting hurt again would kill them?
function onLastLegs(person) {
  return person.hurt >= (person.lives || LIVES) - 1;
}

// How many hearts someone has left, and what that means.
function healthOf(person) {
  return `${"\u2665".repeat((person.lives || LIVES) - person.hurt)} ${!person.hurt ? "Healthy" : onLastLegs(person) ? "Needs rest" : "Hurt"}`;
}

// Someone's trip has gone wrong. They get hurt, or are lost if they already were. False means that nobody is left.
// A devoted crew sometimes come through what should have hurt them.
function shrugsOff() {
  const { shrug } = crewLevel();
  return shrug > 0 && Math.random() * 100 < shrug;
}

// Someone is about to die. With a Voodoo Doll aboard it goes instead, and this is true.
function dollDies() {
  const doll = pieces.find(p => p.item.name === "Voodoo Doll" && inHold(p) && !p.trader);
  pieces = pieces.filter(p => p !== doll);
  return Boolean(doll);
}

function harm(person, how) {
  if (shrugsOff()) {
    say(`${person.name} has a very narrow escape, and comes back laughing about it, with nothing new to show for the trip.`);
    return true;
  }
  if (!onLastLegs(person)) {
    person.hurt++;
    cheerUp(`${person.name} getting hurt`, CHEER.injury);
    say(`${person.name} ${how}. They need a rest at anchor to heal${onLastLegs(person) ? ", and getting hurt again before then would kill them" : ", but can still take another knock"}.`);
    return true;
  }
  if (dollDies()) {
    say(`${person.name} should have died, and can't say why it didn't happen. Back on the boat, the Voodoo Doll has come apart at the seams.`);
    return true;
  }
  crew = crew.filter(p => p !== person);
  cheerUp(`Losing ${person.name}`, CHEER.death);
  say(`${person.name} was already hurt, and does not come back.`);
  if (crew.length) return true;
  endVoyage(island ? "Lost ashore" : "Lost beneath the waves");
  say(`${person.name} does not come back. There is nobody left to sail the ship.`);
  draw();
  return false;
}

function sendCrew() {
  if (!island.route || island.walking || walkFirst(sendCrew)) return;
  const { selected: person, places } = island;
  const planned = island.route.length;
  const route = island.route = walk(island.route);
  const danger = routeRisk();
  bridgesNeeded(route).forEach(spot => {
    spot.bridged = true;                 // the bridge stays for the rest of the visit
    useUp("Planks");
    if (island.isle) layBridge(spot);
  });
  if ((island.fate ?? Math.random() * 100) < danger) {
    if (!harmAshore(person, "gets hurt on the way and is carried back to the boat")) return;
    if (island.party.every(one => island.out.includes(one))) {     // nobody is left who can go on
      leaveIsland(`${said} `);
      return;
    }
    island.selected = fittest() || island.party.find(one => !island.out.includes(one));
  } else {
    const end = route[route.length - 1] || places.get(person);     // in the dark, the very first step can be blocked
    places.set(person, end);
    const opened = chestsOn(route);
    const earned = opened.reduce((sum, chest) => sum + chestPoints(chest, person), 0);
    points.chests += earned;
    if (opened.some(chest => /crate|barrel/i.test(chest.labels || ""))) sound("smash");
    opened.forEach(chest => { chest.open = true; if (chest.pickup) pickedUp.push(chest.pickup); });
    const items = opened.flatMap(chest => chest.items);
    const crossed = island.fields.filter(field => !field.crossed && route.some(hex => fieldAt(hex) === field));
    crossed.forEach(field => { field.crossed = true; field.found = fieldFinds(field.kind); });
    const birds = [], tamed = meetParrots(route, birds), left = pickUp(person, [...items, ...crossed.flatMap(field => field.found), ...birds]);
    say((route.length < planned ? `${person.name} finds the way blocked in the ${AREAS[area].night ? "dark" : "fog"}, and stops there.` : `${person.name} makes it safely.`) + (items.length ? ` Found: ${items.map(foundName).join(", ")}. +${earned} points.` : "") +
      crossed.map(({ kind, found }) => ` Crossed the ${kind.name}: ${found[0]}${found.length > 1 ? ` x${found.length}` : ""}.`).join("") +
      tamed + (left.length ? ` No room for: ${names(left)}. Drag things about to choose what to take.` : "") + (fireOn(route) ? sitByFire() : "") +
      (island.isle && route.length ? enterRoom(person, end) : "") + (route.length && isAltar(end) ? useAltar(person) : ""));
  }
  if (island.isle) tidyIsle();
  island.route = null;
  if (island.event.island.shifts) { shiftRocks(); if (island.event.island.fog) lightFog(); }
  lookAround();
  lookDown();
  draw();
}

// Something happens to someone on an island. They end up back at the boat, with everything they had, or they are lost and so is all of it.
// False means that nobody is left to sail.
function harmAshore(person, how) {
  const before = person.hurt;
  if (!harm(person, how)) return false;
  if (crew.includes(person)) {
    island.places.set(person, island.start);
    if (person.hurt > before) island.out.push(person);
  } else {
    say(said + losePack(person));
    island.places.delete(person);
    island.party = island.party.filter(one => one !== person);
  }
  return true;
}

// Someone walks up to the parrot along a route. It either comes along or flies away. Returns what to tell the player.
function meetParrots(route, tamed) {
  return parrotsOn(route).map(hex => {
    island.flown = true;
    (island.perches || []).filter(perch => hexKey(perch.hex) === hexKey(hex)).forEach(perch => { perch.flown = true; });
    if (tamed.length || Math.random() * 100 >= TAME_CHANCE) return " The parrot looks them up and down, and flies away.";
    tamed.push("Parrot");
    return " The parrot hops onto their shoulder, and won't get off. You have tamed a Parrot!";
  }).join("");
}

// What crossing a field gives you this time.
function fieldFinds({ gives }) {
  let roll = Math.random() * 100;
  return (gives.find(({ chance }) => (roll -= chance) < 0) || gives[0]).finds;
}

// Everyone walks back to the boat, which is as risky as any other walk, and what they are carrying waits there to be stowed.
function leaveIsland(news = "") {
  if (island.walking) return;
  for (const person of away()) {
    if (Math.random() * 100 >= routeRisk(wayBack(person))) continue;
    if (!harmAshore(person, "gets hurt on the way back")) return;
    news += `${said} `;
  }
  const { loot, piles, rooms = [] } = island;
  pieces = pieces.filter(p => !piles.includes(p.box) && !rooms.includes(p.box));
  if (!packs.some(pack => inside(pack).length)) packs = [];     // there is nothing to show
  island = openBox = null;
  bringBack(loot, news);
}

// Come back from an island or a wreck with whatever was found. What came back in packs stays in them until it is stowed.
function bringBack(loot, news = "") {
  const carried = packs.flatMap(inside).map(p => looksOf(p).name), all = [...carried, ...loot.map(foundName)];
  const worn = wearOut(), loose = damageHull(worn), trouble = worn.length ? `While you were away, the tired hull gave way. ${loose.length ? `Knocked loose: ${names(loose)}. ` : ""}` : "";
  if (all.length || loose.length) {
    phase = "stow";
    loot.forEach(name => addCargo(name));
    say(`${news}${trouble}${all.length ? `Brought back: ${all.join(", ")}. ` : ""}Stow what you can before you sail on.`
      + (!all.includes("Chest") ? "" : lockpicker() ? ` Click the Chest, and ${lockpicker().name} will open it.` : pieces.some(p => p.item.name === "Lockpick") ? " Drag a Lockpick onto the Chest to open it." : " The Chest needs a Lockpick."));
  } else {
    say(news + trouble + "You leave with nothing. " + nextLeg());
  }
  draw();
}

// ---------- DIVES ----------

// The sea over a wreck, seen from the side, as hexes like an island's: row 0 is the surface, where the boat waits, and
// the lower rows are deeper. Timbers block the way like rocks do. The wreck lies in rows 5 to 7, with its mast sticking up.
const DIVE_START = [6, 0];
const WRECK_SPOTS = {
  mast: [[4, 3], [5, 3], [8, 3]],
  deck: [[3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]],
  upper: [[4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6]],
  lower: [[4, 7], [5, 7], [6, 7], [7, 7], [8, 7]],
  floor: [[0, 8], [1, 8], [2, 8], [11, 8], [12, 8]],
};
const WRECK_LAYOUT = ["mast", "deck", "upper", "upper", "lower", "floor", "floor"];     // where the finds are, from the nearest

function makeSea() {
  const water = new Map([[hexKey(DIVE_START), { hex: DIVE_START }]]);
  for (let r = 1; r <= 8; r++) {
    for (let c = -2; c <= 15; c++) {
      const sand = r === 8 && (c < 0 || c > 12 || (c > 2 && c < 11)) || r === 7 && (c < -1 || c > 13);
      if (!sand && !(c === 15 && r % 2)) water.set(hexKey([c, r]), { hex: [c, r], rock: false });
    }
  }
  return water;
}

// Make a wreck where everything can be reached and brought up by someone who is fresh, even without a Hook.
// If that keeps failing, it tries with fewer timbers, and in the end it settles for what it has.
function makeWreck({ loot, empties = 0, hidden, strange, lying = [], timbers = 0 }) {
  const contents = [...loot];
  for (let i = 0; i < empties; i++) contents.splice(1 + Math.floor(Math.random() * contents.length), 0, null);
  const wanted = contents.map((item, i) => ({ item, place: WRECK_LAYOUT[Math.min(i, WRECK_LAYOUT.length - 1)] }));
  if (hidden) wanted.push({ item: hidden, place: "lower", hidden: true });
  if (strange) wanted.push({ item: strange, place: pickRandom(["lower", "floor"]), strange: true });
  lying.forEach(item => wanted.push({ item, place: pickRandom(["deck", "upper"]), lying: true }));
  for (let tries = 0; ; tries++) {
    const water = makeSea(), finds = [];
    for (const want of wanted) {
      // Not right beside anything else. If its own part of the wreck is full, it goes wherever there is room.
      const clear = hex => finds.every(find => find.hex[1] !== hex[1] || Math.abs(find.hex[0] - hex[0]) > 1);
      const own = WRECK_SPOTS[want.place].filter(clear);
      const free = own.length ? own : Object.values(WRECK_SPOTS).flat().filter(clear);
      if (!free.length) break;
      const kind = want.strange ? pickRandom(STRANGE_BOXES) : want.item === "Chest" ? SEA_CHEST : pickRandom(WRECK_BOXES);
      finds.push({ ...want, hex: pickRandom(free), kind, opened: false });
    }
    if (finds.length < wanted.length) continue;
    const taken = finds.map(find => hexKey(find.hex));
    const spare = [...water.values()].filter(({ hex: [c, r] }) => r >= 6 && r <= 7 && c >= 3 && c <= 9 && !taken.includes(hexKey([c, r])));
    for (let i = Math.floor(tries / 50); i < timbers; i++) pickRandom(spare).rock = true;
    if (tries > 500 || finds.every(({ hex }) => { const route = findRoute(water, DIVE_START, hex, {}); return route && route.length + hex[1] <= BREATH; })) return { water, finds };
  }
}

function openDive(event, news) {
  phase = "dive";
  const wreck = makeWreck({ ...event.dive, loot: [...event.dive.loot, ...bonusItems(), ...strayCoin(), ...lateFind("dive")] });
  const names = nameKinds(realFinds(luckOf(wreck.finds.map(find => find.item || "nothing"))));
  wreck.finds.forEach((find, i) => { if (find.item) find.item = names[i]; });
  dive = { ...wreck, event, risk: islandRisk(event), plan: [], loot: [], dives: new Map(), selected: null };
  dive.selected = freshest();
  for (let i = 0; i < (event.dive.sharks || 0); i++) placeShark();
  say(news + `${titleOf(event)}: Pick who dives, then click what they should swim to. Click more things to add them to the same dive, but each extra one slows them down and costs breath.`
    + (findsSeen().some(find => find.hidden) ? " The Lamp picks out something in the dark below decks." : "") + (sharks().length ? " Keep clear of the sharks. They move after every dive." : ""));
}

// The hexes with a shark in them.
function sharks() {
  return [...dive.water.values()].filter(spot => spot.shark);
}

// Is there a shark in this hex, or right beside it?
function nearShark(hex) {
  return [hex, ...neighbours(hex)].some(next => dive.water.get(hexKey(next))?.shark);
}

// Put a shark in open water, away from the boat, the finds and the other sharks. "from" is where it swims from, if it is
// already here, and it stays where it is if there is nowhere to go.
function placeShark(from) {
  if (from) from.shark = false;
  const spots = [...dive.water.values()].filter(({ hex, rock }) => hex[1] >= 3 && hex[0] >= 0 && hex[0] <= 13 && !rock && !nearShark(hex)
    && !dive.finds.some(find => hexKey(find.hex) === hexKey(hex)) && (!from || hex !== from.hex && hexDistance(hex, from.hex) <= SHARK_SWIM));
  const spot = spots.length ? pickRandom(spots) : from;
  if (!spot) return;
  spot.shark = true;
  spot.left = from ? hexCentre(spot.hex)[0] < hexCentre(from.hex)[0] : Math.random() < 0.5;     // which way it faces
}

// What can be seen down there. The dark corners need a Lamp.
function findsSeen() {
  return dive.finds.filter(find => !find.hidden || aboard("Lamp"));
}

// How many hexes someone can swim before they must be back at the surface. Every dive tires them out, and so does being hurt.
function breathOf(person) {
  return Math.max(0, BREATH - TIRING * ((dive.dives.get(person) || 0) + (person.hurt ? 1 : 0)));
}

function freshest() {
  return crew.filter(person => !onLastLegs(person)).sort((a, b) => a.hurt - b.hurt || breathOf(b) - breathOf(a))[0] || null;
}

// The way down from the boat to everything in the plan, in order. Null if something is in the way.
function diveRoute(plan = dive.plan, water = dive.water) {
  let from = DIVE_START;
  const route = [];
  for (const { hex } of plan) {
    const leg = findRoute(water, from, hex, toolsAboard());
    if (!leg) return null;
    route.push(...leg);
    from = hex;
  }
  return route;
}

// The breath a dive takes, with the swim straight back up at the end. Everything they carry after the first slows them down.
function breathFor(route, things = 1) {
  return route.length ? route.length + route[route.length - 1][1] + CARRYING * (things - 1) : 0;
}

// What the weapons aboard multiply the risk by, "ashore" or "below". Two of the same kind are no better than one.
function armed(place) {
  const weapons = new Map(pieces.filter(p => p.item[place] && inHold(p) && !p.trader).map(p => [p.item.sameAs || p.item.name, p.item]));
  return [...weapons.values()].reduce((risk, item) => risk * item[place], 1);
}

// How risky one hex of a dive is, as a percentage. It gets worse with every row down.
function depthRisk(hex) {
  let risk = dive.risk * armed("below") * (1 + DEPTH_RISK * hex[1]) * crewLevel().injuries;
  if (dive.water.get(hexKey(hex)).rock && levelOf("Hook") < 2) risk *= ROCK_RISK;
  if (aboard("Rope") && hex[1] >= ROPE_DEPTH) risk *= ROPE_RISK;
  if (nearShark(hex)) risk *= SHARK_RISK * (aboard("Harpoon") ? HARPOON_HELPS : 1);
  return risk;
}

// The chance that a dive goes wrong, as a percentage. Things that look back at you make it worse.
function diveRisk() {
  const safe = diveRoute().reduce((chance, hex) => chance * (1 - depthRisk(hex) / 100), 1);
  return 100 * (1 - dive.plan.filter(find => find.strange).reduce((chance) => chance * (1 - BITE / 100), safe));
}

// Points for how far they go, even if it turns out to be empty, so that the button doesn't give that away.
function divePoints(finds, person) {
  return finds.reduce((sum, { hex }) => sum + Math.round(hexDistance(hex, DIVE_START) * dive.risk * SCORE.wreck * (onLastLegs(person) ? SCORE.hurt : 1)), 0);
}

// Add something to the dive. Choosing the last thing again sends the diver, and choosing an earlier one goes back to there.
function chooseFind(find) {
  const { selected: person, plan } = dive;
  if (!person || find.opened) return;
  if (plan.length && plan[plan.length - 1] === find) { sendDiver(); return; }
  if (plan.includes(find)) {
    dive.plan = plan.slice(0, plan.indexOf(find) + 1);
  } else {
    const route = diveRoute([...plan, find]);
    if (!route) {
      if (diveRoute([...plan, find], new Map([...dive.water].map(([key, spot]) => [key, { ...spot, shark: false }])))) {
        say(`A shark is in the way of the ${find.kind.name}. It will move on after the next dive.`);
        return;
      }
      say(`Broken timbers block the way to the ${find.kind.name}. A Hook would shift them.`);
      return;
    }
    const needs = breathFor(route, plan.length + 1);
    if (needs > breathOf(person)) {
      say(`The ${find.kind.name} is too much for one dive. ${person.name} would need ${needs} breath and has ${breathOf(person)}.` + (plan.length ? " They would have to come up for air first." : " Try someone fresher."));
      return;
    }
    dive.plan = [...plan, find];
  }
  const used = breathFor(diveRoute(), dive.plan.length);
  say(`${person.name} will swim to the ${dive.plan.map(one => one.kind.name).join(", then the ")}. That takes ${used} of their ${breathOf(person)} breath.` + (dive.plan.some(one => one.strange) ? " Something in there is looking back." : "") + (diveRoute().some(nearShark) ? " They would pass right by a shark." : ""));
  draw();
}

function sendDiver() {
  const { selected: person, plan, dives, loot } = dive;
  if (!person || !plan.length) return;
  const danger = diveRisk(), earned = divePoints(plan, person);
  showDiver(person, diveRoute());
  dives.set(person, (dives.get(person) || 0) + 1);
  dive.plan = [];
  if (Math.random() * 100 < danger) {
    if (!harm(person, "gets into trouble down there and is pulled back up with nothing")) return;
  } else {
    plan.forEach(find => { find.opened = true; });
    const items = plan.map(find => find.item).filter(Boolean);
    loot.push(...items);
    points.chests += earned;
    say(`${person.name} comes up gasping. ` + (items.length ? `Found: ${items.map(foundName).join(", ")}. +${earned} points.` : `${pickRandom(EMPTY_TEXT)} +${earned} points.`));
  }
  sharks().forEach(placeShark);
  dive.selected = freshest();
  draw();
}

function leaveDive() {
  const { loot } = dive;
  dive = null;
  bringBack(loot);
}

// Show a diver swimming down and back up. It is only for show, and everything has already been worked out.
function showDiver(person, route) {
  if (!document.body.classList.contains("game") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const end = route[route.length - 1], [endX] = hexCentre(end), surface = hexCentre(DIVE_START)[1];
  const points = [hexCentre(DIVE_START), ...route.map(hexCentre), [endX, surface]], total = breathFor(route);
  const token = Object.assign(document.createElement("div"), { className: "diver", textContent: person.name[0] });
  canvas.parentElement.append(token);
  token.animate(points.map(([x, y], i) => ({ left: `${100 * x / BOARD_W}%`, top: `${100 * y / BOARD_H}%`, offset: i === points.length - 1 ? 1 : i / total })),
    { duration: 110 * total, easing: "linear" }).onfinish = () => token.remove();
}

// ---------- SCORE ----------

// Every kind of points in the score, as [what for, points] pairs.
function scoreParts() {
  const relics = powers.length + pieces.filter(p => countsAs(p, "Relic") && p.col !== null && !p.trader).length;
  return [["Stops made", stops * SCORE.stop], ["Danger faced", points.danger], ["Chests and crates", points.chests],
    ["Crew recruited", points.recruits], ["Relics kept", relics * SCORE.relic]];
}

function multiplier() {
  return 1 + distance;
}

function score() {
  return Math.round(scoreParts().reduce((sum, [, amount]) => sum + amount, 0) * multiplier()) + points.sold;
}

// Points for opening an island chest. Going further, or sending someone on their last heart, earns more.
function chestPoints(chest, person) {
  return Math.round(hexDistance(chest.hex, island.start) * island.risk * SCORE.chest * (onLastLegs(person) ? SCORE.hurt : 1));
}

// The leaderboard is kept in this browser. If the browser won't allow that, it lasts until the page closes.
const RUNS_KEY = "into-the-mist-runs";
function loadRuns() {
  try {
    const saved = JSON.parse(localStorage.getItem(RUNS_KEY));
    return Array.isArray(saved) ? saved.filter(run => run && Number.isFinite(run.score) && !run.rival) : [];
  } catch { return []; }
}

function saveRuns() {
  try { localStorage.setItem(RUNS_KEY, JSON.stringify(runs)); } catch { /* carry on without saving */ }
}

// The voyage is over: work out the score and put it on the leaderboard if it is good enough.
function endVoyage(ending) {
  pieces = pieces.filter(p => !p.box || !p.box.rows);
  packs = [];
  island = dive = port = null;
  phase = "over";
  thisRun = { score: score(), stops, crew: sailed.join(", "), ending: `${ending} in ${AREAS[area].name.toLowerCase()}` };
  runs = [...runs, thisRun].sort((a, b) => b.score - a.score).slice(0, BEST_RUNS);
  saveRuns();
  posting = { state: "ask", problem: "" };
  boardShown = "everyone";
  fetchBest();
}

// Get the best voyages by all players, unless that was done in the last minute. online.js does the asking.
let lastAsked = 0;
function fetchBest(now = false) {
  if (!window.online || !now && Date.now() - everyone.at < 60000) return;
  const asked = ++lastAsked;           // if two are on their way, only the newest counts
  everyone.at = Date.now();
  online.best(BEST_RUNS).then(
    rows => { if (asked === lastAsked) { Object.assign(everyone, { rows, failed: false }); drawScore(); } },
    () => { if (asked === lastAsked) { Object.assign(everyone, { at: 0, failed: true }); drawScore(); } });
}

// Put this voyage on the leaderboard for all players, under the name they typed in.
function postScore(typed) {
  const name = typed.trim().replace(/\s+/g, " "), run = thisRun, mine = posting;
  if (!window.online || !run || !["ask", "failed"].includes(mine.state)) return;
  if (!name) { Object.assign(mine, { state: "failed", problem: "Type a name first." }); drawScore(); return; }
  try { localStorage.setItem(NAME_KEY, name); } catch { /* they can type it again next time */ }
  Object.assign(mine, { state: "sending", problem: "" });
  drawScore();
  online.post(name, run).then(
    ({ id, place }) => {
      Object.assign(mine, { state: "done", id, place, name });
      if (posting === mine) boardShown = "everyone";
      drawScore();
      fetchBest(true);
    },
    error => {
      Object.assign(mine, { state: "failed", problem: error.forPlayer ? error.message : "That didn't get through. Check your connection and try again." });
      drawScore();
    });
}

const NAME_KEY = "into-the-mist-name", NAME_LENGTH = 16;
function savedName() {
  try { return (localStorage.getItem(NAME_KEY) || "").slice(0, NAME_LENGTH); } catch { return ""; }
}

// ---------- TRADING ----------

function openTrade(event, news) {
  phase = "trade";
  trading = event.trade;
  // The tallest things go in the crate first, as that packs them best.
  const size = ({ shape }) => shape.length * 10 + shape[0].length;
  [pickRandom(event.trade.oneOf), ...event.trade.always, ...lateFind("trade")].map(name => makePiece(name, true)).sort((a, b) => size(b) - size(a)).forEach(piece => { pieces.push(piece); unstow(piece); });
  say(`${news}${titleOf(event)}: Drag goods into your hold, and drag cargo out as your offer. ` +
    `For every ${FREE_SQUARE} squares you offer, you get 1 more free.` + (haggled() ? ` ${crew.find(person => person.haggles).name} gets you ${haggled()} squares for nothing.` : ""));
}

// How many squares someone in the crew talks the trader into giving away.
function haggled() {
  return crew.reduce((sum, person) => sum + (person.haggles || 0), 0);
}

// What you would take and what you would give, if the trade closed now. "paid" is what your offer buys, with the free squares.
function deal() {
  const squares = list => list.reduce((n, p) => n + cells(p.shape).length, 0);
  const taking = pieces.filter(p => p.trader && inHold(p));
  const giving = pieces.filter(p => !p.trader && !inHold(p));
  const offered = giving.reduce((n, p) => n + (p.item.worth ?? cells(p.shape).length), 0), free = Math.floor(offered / FREE_SQUARE) + haggled();
  return { taking, giving, cost: squares(taking), offered, free, paid: offered + free };
}

function closeTrade() {
  const { taking, giving, cost, offered, paid } = deal();
  if (paid < cost) {
    let more = 1;
    while (offered + more + Math.floor((offered + more) / FREE_SQUARE) + haggled() < cost) more++;
    say(`Your offer isn't enough. Add ${more} more ${more === 1 ? "square" : "squares"}, or put something back.`);
    return;
  }
  if (giving.length && !taking.length) {
    say(`You are offering ${names(giving)} for nothing. Take some goods, or put it back in your hold.`);
    return;
  }
  if (warnSupplies()) return;

  // What's in the hold is yours. Your offer and the unsold goods stay behind.
  pieces = pieces.filter(inHold);
  openBox = null;
  pieces.forEach(p => { p.trader = false; });
  if (taking.length) sound("trade");
  const swapped = !taking.length ? "" : giving.length ? `Traded ${names(giving)} for ${names(taking)}. ` : `${crew.find(person => person.haggles).name} talks them into giving you ${names(taking)} for nothing. `;
  phase = "stow";
  const cursed = taking.length && trading.curse;
  if (cursed) points.danger += SCORE.curse;
  const curse = cursed ? `${sufferCurse()}+${SCORE.curse} points for the danger. ` : "";
  const loose = pieces.some(p => p.col === null);
  say(swapped + curse + (loose ? "Stow what you can before you sail on." : nextLeg()));
  draw();
}

// The hidden cost of a cursed trade. Returns what to tell the player.
function sufferCurse() {
  const healthy = crew.filter(person => !onLastLegs(person));
  if (pickRandom(trading.curse) === "hurt" && healthy.length) {
    const victim = pickRandom(healthy);
    if (shrugsOff()) return `As she fades away, ${victim.name} falls down, then gets up again and laughs about it. `;
    victim.hurt++;
    cheerUp(`${victim.name} getting hurt`, CHEER.injury);
    return `As she fades away, ${victim.name} falls down hurt, and can't say why. `;
  }
  const hole = ["cannonball"], saved = takeBlow(hole);
  if (saved) return `As she fades away, something hits the boat.${saved} `;
  const loose = damageHull(hole);
  return "As she fades away, there is a hole in your hull that wasn't there before. " + (loose.length ? `Knocked loose: ${names(loose)}. ` : "");
}

// ---------- PORTS ----------

// Tie up in a port. Everything aboard can be moved until you sail on, even the fixed items.
function openPort(event, news) {
  phase = "stow";
  port = { event, people: portCrew(), chosen: null };
  pieces.forEach(piece => { piece.locked = false; });
  const { always = [], cooked = 0 } = event.port;
  const gifts = [...always.map(name => makePiece(name)), ...Array.from({ length: cooked }, () => ({ ...makePiece(pickRandom(ITEMS.filter(item => item.cooked)).name), cooked: true }))];
  const tip = aboard("Concertina") ? makePiece(strayCoin(100)[0]) : null;
  if (tip) gifts.push(tip);
  gifts.forEach(piece => { pieces.push(piece); unstow(piece); });
  say(`${news}${titleOf(event)}: ${tip ? "Someone strikes up a tune on the Concertina, and a coin lands at their feet. " : ""}${gifts.length ? `Waiting on the dock for you: ${names(gifts)}. ` : ""}You can move everything aboard while you are tied up here, even the ${["Cannon", "Stove"].find(name => pieces.some(p => p.item.name === name && inHold(p))) || "Hammocks"}.`
    + (port.people.length ? " To swap someone in your crew for someone here, click their card." : ""));
}

// Who is waiting in a port: some of the ordinary crew, then someone who is only ever met here. Nobody who has
// sailed with you on this voyage, which covers anyone aboard or dead, unless they were left in a port before.
function portCrew() {
  const free = list => list.filter(({ name }) => !sailed.includes(name) || ashore.includes(name)).sort(() => Math.random() - 0.5);
  const special = free(PORT_CREW).slice(0, 1);
  return [...free(CREW).slice(0, PORT_LOCALS + 1 - special.length), ...special].map(person => ({ ...person, hurt: 0 }));
}

function choosePort(person) {
  port.chosen = port.chosen === person ? null : person;
  say(port.chosen ? `${person.text} Who should make way for ${person.name}? Click one of your crew, or click the card again to change your mind.` : "Nobody has been swapped.");
  draw();
}

// Swap the chosen person with one of the crew, who takes their place on the cards. So it can be undone until you sail on.
function swapCrew(leaver) {
  const { chosen: person } = port;
  crew = crew.map(p => p === leaver ? person : p);
  port.people = port.people.map(p => p === person ? leaver : p);
  port.chosen = null;
  let news = `${person.name} comes aboard, and ${leaver.name} goes ashore.`;
  // What they own goes with them. It is made once, and kept for them in case they come back.
  if (leaver.brings) {
    leaver.kit = pieces.filter(p => !p.trader && leaver.brings.includes(p.item.name));
    pieces = pieces.filter(p => !leaver.kit.includes(p));
    if (leaver.kit.length) news += ` The ${names(leaver.kit)} goes too.`;
  }
  if (person.brings) {
    person.kit ??= person.brings.map(name => makePiece(name));
    person.kit.forEach(piece => { pieces.push(piece); unstow(piece); });
    if (person.kit.length) news += ` The ${names(person.kit)} is on the dock.`;
  }
  // Everyone who sleeps needs a Hammock. A spare one goes again if it was never stowed.
  const beds = () => pieces.filter(p => p.item.name === "Hammock"), loose = beds().find(p => !inHold(p));
  if (beds().length < sleepers().length) {
    addCargo("Hammock");
    news += ` ${person.name} needs a Hammock, so there is one on the dock to stow.`;
  } else if (beds().length > sleepers().length && loose) {
    pieces = pieces.filter(p => p !== loose);
  } else if (beds().length > sleepers().length) {
    news += " That leaves you a spare Hammock, which can stay on the dock.";
  }
  say(news);
  draw();
}

// Sail on with whoever is aboard now. Until then, nobody has really joined or left.
function leavePort() {
  const aboardNow = crew.map(person => person.name);
  sailed.push(...aboardNow.filter(name => !sailed.includes(name)));
  ashore = [...ashore, ...port.people.map(person => person.name)].filter((name, i, all) => sailed.includes(name) && !aboardNow.includes(name) && all.indexOf(name) === i);
  port = null;
}

// Someone waiting in a port, on a card of their own.
function portCard(person) {
  const button = card(person.name, healthOf(person).replace(" Healthy", ""), "", () => choosePort(person));
  button.children[1].className = "hearts";
  const add = text => { if (text) button.appendChild(document.createElement("span")).textContent = text; };
  add(`Likes: ${person.likes}`);
  add(abilityOf(person));
  if (person.brings) button.appendChild(document.createElement("em")).textContent = `Brings a ${person.brings.join(" and a ")}`;
  const face = button.appendChild(Object.assign(document.createElement("i"), { className: "face" }));
  face.style.setProperty("--face", person.face);
  button.title = person.text;
  return button;
}

// What kind of place this is, for keeping the stops varied.
function kindOf(event) {
  return event.kind || event.name;
}

// Pick a place, favouring kinds that haven't been visited lately: up to four times as likely as one from two stops ago.
function pickFresh(places) {
  const weigh = event => {
    const last = visited.lastIndexOf(kindOf(event));
    return (event.rarity?.[area + 1] ?? 1) * (last < 0 ? 4 : Math.min(4, Math.max(1, visited.length - last - 1)));
  };
  let roll = Math.random() * places.reduce((sum, event) => sum + weigh(event), 0);
  return places.find(event => (roll -= weigh(event)) < 0);
}

// A wizard turns something in the hold into a supply, just before the lack of it ends the voyage. That buys at least one
// more stop. Returns what to tell the player, which is nothing if there is no wizard or nothing to change.
function conjure(name) {
  const wizard = crew.find(person => person.conjures);
  const spare = pieces.filter(p => onDeck(p) && p.item.name !== "Hammock" && !SUPPLIES.some(supply => countsAs(p, supply)) && !pieces.some(inside => inside.box === p));
  if (!wizard || !spare.length) return "";
  const old = pickRandom(spare), made = makePiece(name);
  pieces = pieces.filter(p => p !== old);
  // It goes where the old one was if it can, then anywhere else. If there isn't room for all of it, there is less of it.
  const squares = [...cells(old.shape).map(([c, r]) => [old.col + c, old.row + r]), ...cells(hold)];
  const place = () => { const [[c, r]] = cells(made.shape); return [[old.col, old.row], ...squares.map(([col, row]) => [col - c, row - r])].find(([col, row]) => fits(made, col, row)); };
  let spot;
  while (!(spot = place())) made.shape = shrink(made.shape);
  [made.col, made.row] = spot;
  pieces.push(made);
  missed[name] = GRACE_STOPS - 1;
  return `With nothing left to ${name === "Water" ? "drink" : "eat"}, ${wizard.name} waves a hand, and your ${looksOf(old).name} turns into ${looksOf(made).name}. `;
}

// Offer two new places, or end the run if the ship has sunk or the crew have starved.
// Returns what to tell the player.
function nextLeg() {
  drag = held = null;
  warned = false;
  adrift = [];
  let rescue = "";
  if (stopsToSink() === 0) {
    const hero = !shipSaved && whoManages("savesShip");
    if (!hero) {
      endVoyage("Sank");
      return "With the whole hold flooded, the ship sinks into the mist.";
    }
    shipSaved = true;
    broken = [];
    leakAge = {};
    rescue = `As the ship goes under, ${hero.name} whispers something to the mist. The water is gone, and the hull is whole again. `;
  }
  const ranOut = name => supply(name) < neededOf(name) && missed[name] >= GRACE_STOPS;
  SUPPLIES.filter(ranOut).forEach(name => { rescue += conjure(name); });
  const fatal = SUPPLIES.filter(ranOut);
  if (fatal.length) {
    endVoyage(`Ran out of ${fatal.join(" and ")}`);
    return `${rescue}${GRACE_STOPS} stops without enough ${fatal.join(" or ")}, and still not enough aboard. The crew are lost to the mist.`;
  }
  if (cheer <= 0) {
    endVoyage("Mutiny");
    return `${rescue}The crew have had enough. They put you over the side in the smallest boat, and sail on without you.`;
  }
  phase = "choose";
  pieces.forEach(p => { p.locked = Boolean(p.item.fixed); });
  if (keptOffers) {
    offers = keptOffers;
    keptOffers = null;
    return rescue + "Two shapes on the horizon. Where to?";
  }
  rescue += clearUp();
  const { reds = 1, twins = 0 } = AREAS[area], limit = laps ? Infinity : AREAS[area].threats || THREAT_MAX;
  const here = EVENTS.filter(event => event.areas.includes(area + 1) && kindOf(event) !== visited[visited.length - 1]);
  const make = event => ({ ...giveName(event), roll: Math.random() });
  const pool = here.filter(event => !event.threat), threats = here.filter(event => event.threat);
  const slot = offers.indexOf(threat);
  const first = pickFresh(pool);
  offers = [first, pickFresh(pool.filter(event => kindOf(event) !== kindOf(first)))].map(make);
  if (threat) {
    offers[Math.max(0, slot)] = threat;     // it stays where it was, and only the other choice changes
  } else if (threats.length && stops >= threatsFrom && areaThreats < limit && Math.random() * 100 < THREAT_CHANCE * reds * LAP.reds ** laps * crewLevel().reds) {
    threat = make(pickRandom(threats));
    areaThreats++;
    const place = Math.floor(Math.random() * 2), others = threats.filter(event => event.name !== threat.name);
    offers[place] = threat;
    if (others.length && Math.random() * 100 < twins) {
      twin = make(pickRandom(others));
      areaThreats++;
      offers[1 - place] = twin;
      return rescue + "Two shapes on the horizon, and you like the look of neither. Where to?";
    }
  }
  return rescue + "Two shapes on the horizon. Where to?";
}

// ---------- AREAS ----------

// The area the ship could sail on to, once it has made enough stops in this one. Null if none.
function nextArea() {
  const next = AREAS[area + 1];
  return next && !next.clears && areaStops >= next.after ? next : null;
}

// Some areas come to you. Returns what to tell the player when that happens, which is usually nothing.
function clearUp() {
  const next = AREAS[area + 1];
  if (next ? !next.clears || areaStops < next.after : areaStops < DAWN.after) return "";
  enterNext();
  return `${next ? next.clears : DAWN.text} `;
}

// After the last area comes the first one again.
function enterNext() {
  area = (area + 1) % AREAS.length;
  if (!area) laps++;
  areaStops = 0;
  areaThreats = threat ? 1 : 0;     // one that is still waiting comes along
}

function missingFor(next) {
  return next.needs.filter(name => !aboard(name));
}

// The Hourglass can be turned whenever at least one of the places on offer isn't a red one.
function canTurn() {
  return phase === "choose" && aboard("Hourglass") && offers.some(event => event !== threat && event !== twin);
}

// Swap the places on offer for new ones, and use the Hourglass up. A red one stays where it is.
function turnHourglass() {
  if (!canTurn()) return;
  const here = EVENTS.filter(event => !event.threat && event.areas.includes(area + 1) && kindOf(event) !== visited[visited.length - 1]);
  const fresh = here.filter(event => !offers.some(old => old.name === event.name)), picked = [];
  offers = offers.map(old => {
    if (old === threat || old === twin) return old;
    const pool = fresh.filter(event => !picked.some(other => kindOf(other) === kindOf(event))), next = pickFresh(pool.length ? pool : here);
    picked.push(next);
    return { ...giveName(next), roll: Math.random() };
  });
  useUp("Hourglass");
  say(`You turn the Hourglass. The horizon blurs, and when it clears there ${picked.length > 1 ? "are two new shapes on it" : "is a new shape on it, beside the one that won't go away"}. The glass is empty.`);
  draw();
}

// Sail on to the next area. This doesn't count as a stop.
function travel() {
  const next = nextArea();
  if (phase !== "choose" || !next || missingFor(next).length) return;
  enterNext();
  sound("creak");
  say(`You leave ${AREAS[area - 1].name.toLowerCase()} behind and sail into ${next.name.toLowerCase()}. ${nextLeg()}`);
  draw();
}

// The extra items that come with a find in this area.
// Sometimes a Doubloon, to go with whatever else is found here. A list, which is usually empty.
function strayCoin(chance = COIN_CHANCE) {
  const { coins } = AREAS[area];
  if (Math.random() * 100 >= chance) return [];
  const kinds = ITEMS.filter(item => item.counts === "Doubloon");
  let roll = Math.random() * 100;
  return [(kinds.find((kind, i) => (roll -= coins[i]) < 0) || kinds[0]).name];
}

// Now and then one of the things that only turn up late in the voyage. "place" is one of the LATE_FINDS. A list, which is usually empty.
function lateFind(place) {
  if (!LATE_AREAS.includes(area + 1)) return [];
  const { chance, items } = LATE_FINDS[place], free = items.filter(name => name === "Medicine" || !pieces.some(p => p.item.name === name));
  return free.length && Math.random() * 100 < chance ? [pickRandom(free)] : [];
}

function bonusItems(list = BONUS_LOOT) {
  return Array.from({ length: AREAS[area].bonus }, () => pickRandom(list));
}

// The chance of getting hurt on each hex of an island or a dive in this area, as a percentage.
function islandRisk(event) {
  return (event.island || event.dive).risk * AREAS[area].risk * LAP.risk ** laps;
}

// The same, with the weapons aboard and how happy the crew are, as it shows on a card.
function shownRisk(event) {
  return Math.round(10 * islandRisk(event) * armed(event.dive ? "below" : "ashore") * crewLevel().injuries) / 10;
}

// A copy of an event with its blanks filled in, such as {ship}. See EVENTS in data.js.
function giveName(event) {
  if (event.island && newIslands) return giveIsle(event);
  const words = { ship: `${pickRandom(SHIP_FIRST)} ${pickRandom(SHIP_SECOND)}`, fate: pickRandom(SHIP_FATES), name: pickRandom(event.names || [event.name]) };
  const fill = text => text.replace(/\{(\w+)\}/g, (blank, word) => words[word] || blank);
  return { ...event, title: fill(event.called || event.name), text: fill(event.text) };
}

function titleOf(event) {
  return event.title || event.name;
}

// Is this item stowed in the hold and paid for?
function aboard(name) {
  return pieces.some(p => countsAs(p, name) && inHold(p) && !p.trader);
}

function useUp(name) {
  const piece = pieces.find(p => countsAs(p, name) && inHold(p) && !p.trader);
  pieces = pieces.filter(p => p !== piece);
}

function isBoosted(event) {
  return Boolean(event.boost) && event.boost.needs.every(aboard);
}

// The chance that at least one of the crew is lured by sirens, as a percentage.
function lureChance(event) {
  if (isBoosted(event) || hasPower("Black Pearl")) return 0;
  return 100 * (1 - crew.reduce(safe => safe * (1 - LURED[crewLevel().mood] / 100), 1));
}

function chanceOf(event, outcome) {
  if (event.lure) return outcome.damage ? lureChance(event) : 100 - lureChance(event);
  if (event.without && !aboard(event.without)) return outcome.unarmed;
  return isBoosted(event) ? outcome.boosted : outcome.chance;
}

// What happens at an event. The roll for each destination is made when it comes into view, so that
// a Beacon Lamp can see it coming.
function pickOutcome(event) {
  let roll = (event.roll ?? Math.random()) * event.outcomes.reduce((sum, o) => sum + chanceOf(event, o), 0);
  return event.outcomes.find(o => (roll -= chanceOf(event, o)) < 0);
}

// Stay where you are for a while. The leaks get worse and the crew eat a little, but it isn't a stop: nothing happens, there
// are no points for it, and the same places are still on offer afterwards.
function rest() {
  if (phase !== "choose") return;
  cheerNews = [];
  const sore = crew.filter(person => person.hurt);
  const news = worsenLeaks() + feedCrew(true);
  sore.forEach(person => { person.hurt = 0; });
  cheerUp("A rest", CHEER.rest);
  if (aboard("Concertina")) cheerUp("The Concertina", CHEER.music);
  keptOffers = offers;
  document.getElementById("choices").shown = null;
  say(`You drop anchor for a while. ${news}${sore.length ? `${sore.map(person => person.name).join(" and ")} ${sore.length === 1 ? "is" : "are"} back on their feet. ` : "The rest does everyone good. "}${nextLeg()}`);
  draw();
}

function visit(event) {
  drag = held = null;
  if (event === threat || event === twin) {
    threatsFrom = stops + 1 + (laps ? 0 : AREAS[area].rest ?? THREAT_REST);     // this stop hasn't been counted yet
    threat = event === twin ? threat : twin;      // if there were two, the other one still waits
    twin = null;
  }
  visited.push(kindOf(event));
  sound("creak");
  stops++;
  areaStops++;
  distance += AREAS[area].distance * (hasPower("Whispering Bell") ? BELL_BOOST : 1);
  cheerNews = [];
  const knownWorries = crew.flatMap(worriesOf);
  atSea = event.island || event.port ? 0 : atSea + 1;
  const news = worsenLeaks() + feedCrew(false, Boolean(event.island)) + passTime() + catAboard() + crabAboard();
  if (crew.flatMap(worriesOf).some(worry => !knownWorries.includes(worry))) nextSpeech = Math.min(nextSpeech, performance.now() + 3000);     // they soon speak up about something new
  if (event.island) {
    openIsland(event, news);
    draw();
    return;
  }
  if (event.dive) {
    openDive(event, news);
    draw();
    return;
  }
  if (event.trade) {
    openTrade(event, news);
    draw();
    return;
  }
  if (event.port) {
    openPort(event, news);
    draw();
    return;
  }
  const danger = Math.round(risk(event) * SCORE.danger);
  points.danger += danger;
  const outcome = pickOutcome(event);
  const { text } = outcome;
  const losses = Object.entries(outcome.loses || {});
  const unpaid = losses.some(([name, amount]) => supply(name) < amount) ? outcome.unpaid || [] : [];
  const worn = wearOut(), damage = [...(outcome.damage || []), ...unpaid, ...worn];
  const sore = crew.filter(onLastLegs);
  const nuisance = sufferNuisance(outcome, losses) + (event.threat ? sufferThreat(sore) : "");
  if (!crew.length) {
    endVoyage("Lost at sea");
    say(`${news}${titleOf(event)}: ${text}${nuisance} There is nobody left to sail the ship.`);
    draw();
    return;
  }
  const recruit = outcome.recruit ? findRecruit(outcome.recruit) : null;
  const finds = recruit ? (recruit.noHammock ? [] : ["Hammock"]) : outcome.finds ? [...nameKinds(realFinds(luckOf([...outcome.finds, ...bonusItems()]))), ...(outcome.adrift ? [] : [...strayCoin(), ...lateFind("stop")])] : [];
  const boost = isBoosted(event) ? event.boost.text + " " : "";
  if (boost && event.boost.uses) useUp(event.boost.uses);
  if (boost && event.boost.needs.includes("Cannon")) flourish("cannon", pieces.find(p => p.item.name === "Cannon" && onDeck(p) && !p.trader), 1, 0);     // out of its mouth
  if (boost && event.boost.needs.includes("Cannon")) sound("cannon", { after: 0.3 });
  if (outcome.damage?.includes("cannonball")) sound("struck", { after: 0.8 });
  if (kindOf(event) === "Sea Creature") sound("roar", { after: 0.2 });
  const brokenBefore = broken.length;
  const saved = takeBlow(damage), loose = damageHull(damage);
  const taken = outcome.grab ? grabItem() : "";
  if (outcome.spin) loose.push(...spinHold());
  if (outcome.adrift) setAdrift(finds, outcome);
  else finds.forEach(name => addCargo(name));

  let report = `${news}${titleOf(event)}: ${boost}${text}${nuisance}`;
  report += saved;
  if (broken.length > brokenBefore) report += ` Squares smashed: ${broken.length - brokenBefore}.`;
  if (worn.length) report += " The tired hull gives way.";
  if (taken) report += ` It takes your ${taken}.`;
  if (outcome.spin) report += " Everything in the hold has moved.";
  if (loose.length) report += ` Knocked loose: ${names(loose)}.`;
  if (recruit && recruit.noHammock) {
    join(recruit);
    report += ` ${recruit.name} joins your crew. ${abilityOf(recruit)}.`;
  } else if (recruit) {
    newcomer = recruit;
    report += ` ${recruit.name} wants to join you. ${abilityOf(recruit)}. Stow their Hammock to take them along.`;
  } else if (finds.length && !adrift.length) report += ` Found: ${finds.map(foundName).join(", ")}.`;

  if (danger) report += ` +${danger} points for the danger.`;

  if (loose.length || finds.length || adrift.length || outcome.spin) {
    phase = "stow";
    if (!adrift.length) report += " Stow what you can before you sail on.";
  } else {
    report += " " + nextLeg();
  }
  say(report);
  draw();
}

// Leave containers floating in the water, some with a find in them and some empty.
function setAdrift(finds, { adrift: chance, empties = 0, sure }) {
  const contents = [...finds.map(name => Math.random() * 100 < chance ? name : null), ...Array(empties).fill(null)];
  const [coin] = strayCoin();
  if (coin && empties > 1) contents[contents.length - 2] = coin;
  if (sure && canTurnUp(sure)) contents[contents.length - 1] = sure;
  const [late] = lateFind("adrift"), spare = contents.indexOf(null);
  if (late && spare >= 0) contents[spare] = late;
  adrift = contents.map(item => ({ kind: pickRandom(CONTAINERS), item, opened: false, order: Math.random() })).sort((a, b) => a.order - b.order);
}

function openContainer(box) {
  if (box.opened || phase !== "stow") return;
  box.opened = true;
  sound("open");
  if (box.item) addCargo(box.item);
  say(`You open the ${box.kind.name}. ${box.item ? `Found: ${foundName(box.item)}. Stow what you can before you sail on.` : pickRandom(EMPTY_TEXT)}`);
  draw();
}
// The milder troubles: cargo used up, someone hurt, or someone unhappy. Returns what to tell the player.
function sufferNuisance(outcome, losses) {
  let report = "";
  const lost = losses.map(([name, amount]) => {
    let gone = 0;
    while (gone < amount && supply(name)) { consume(name); gone++; }
    return gone ? `${gone} ${name}` : "";
  }).filter(Boolean);
  if (lost.length) report += ` Used up: ${lost.join(" and ")}.`;
  const healthy = crew.filter(person => !onLastLegs(person));
  if (outcome.tires && healthy.length && shrugsOff()) {
    report += ` ${pickRandom(healthy).name} was nearly hurt, but shrugs it off.`;
  } else if (outcome.tires && healthy.length) {
    const victim = pickRandom(healthy);
    victim.hurt++;
    cheerUp(`${victim.name} getting hurt`, CHEER.injury);
    report += ` ${victim.name} is hurt, and needs a rest at anchor to heal.`;
  }
  if (outcome.gloom === "everyone") {
    cheerUp("Something strange", CHEER.gloomAll);
    report += " It leaves the whole crew shaken.";
  } else if (outcome.gloom) {
    cheerUp("Something strange", CHEER.gloom);
    report += ` ${pickRandom(crew).name} won't say what they saw.`;
  }
  return report;
}

// Each of the crew might get hurt at a red stop, and anyone who was on their last heart before they got there dies instead. "sore" is who
// that was. Returns what to tell the player.
function sufferThreat(sore) {
  const struck = crew.filter(person => (sore.includes(person) || !onLastLegs(person)) && Math.random() * 100 < THREAT_HURTS && !shrugsOff());
  const doomed = struck.filter(person => sore.includes(person)), spared = doomed.length && dollDies() ? doomed[0] : null;
  const lost = doomed.filter(person => person !== spared), hurt = struck.filter(person => !sore.includes(person));
  hurt.forEach(person => {
    person.hurt++;
    cheerUp(`${person.name} getting hurt`, CHEER.injury);
  });
  crew = crew.filter(person => !lost.includes(person));
  lost.forEach(person => cheerUp(`Losing ${person.name}`, CHEER.death));
  const list = people => people.map(person => person.name).join(", ").replace(/, ([^,]*)$/, " and $1");
  return (spared ? ` ${spared.name} should have died, but the Voodoo Doll comes apart at the seams instead.` : "")
    + (hurt.length ? ` ${list(hurt)} ${hurt.length > 1 ? "are" : "is"} hurt, and will need a rest at anchor.` : "")
    + (lost.length ? ` ${list(lost)} ${lost.length > 1 ? "were" : "was"} already hurt, and ${lost.length > 1 ? "do" : "does"} not survive it.` : "");
}

// What a mild trouble will cost you, or nothing for any other event. Unlike danger, this needs no Spyglass.
function nuisanceOf(event) {
  if (!event.threat || event.outcomes.some(outcome => outcome.damage)) return "";
  return event.outcomes.map(({ loses = {}, unpaid, tires, gloom, grab }) => {
    const cost = Object.entries(loses).map(([name, amount]) => `${amount} ${name}`).join(" and ");
    return [cost ? `Costs ${cost}` + (unpaid ? ", or a hole in the hull" : "") : "", tires ? "Someone gets hurt" : "", gloom ? `Happiness falls by ${-(gloom === "everyone" ? CHEER.gloomAll : CHEER.gloom)}` : "", grab ? "Takes something from your hold" : ""].filter(Boolean).join(". ");
  }).join(". ");
}

// How likely an event is to damage the ship, as a percentage.
function risk(event) {
  const sum = list => list.reduce((n, o) => n + chanceOf(event, o), 0);
  return Math.round(100 * sum(event.outcomes.filter(o => o.damage)) / sum(event.outcomes));
}

// ---------- DRAWING ----------

let said = "";     // the last thing the player was told
function say(text) {
  const box = document.getElementById("message");
  said = text;
  box.textContent = text;
  box.classList.toggle("long", text.length > LONG_MESSAGE);
  box.classList.toggle("wordy", text.length > WORDY_MESSAGE);
}

// Show what someone in the crew can do, beside their tile.
function showPerson(person) {
  const tip = document.getElementById("tip");
  tip.hidden = false;
  tip.children[0].textContent = person.name;
  tip.children[1].textContent = `${person.text} Happy with: ${person.likes}. ${abilityOf(person)}`.trim() + ` Can carry ${cells(person.pack).length} squares on an island.`;
  Object.assign(tip.style, { left: `${99 - 100 * tip.offsetWidth / canvas.offsetWidth}%`, top: "", bottom: "2%" });
}

// Show an item's description next to it, or hide it if there is no item.
function showTip(piece) {
  const tip = document.getElementById("tip");
  tip.hidden = !piece;
  if (!piece) return;
  const { name, text } = looksOf(piece);
  tip.children[0].textContent = name;
  tip.children[1].textContent = [text, piece.item.fixed ? "Can't be moved once you set sail." : "",
    piece.item.name === "Chest" && !piece.unlocked ? chestHint() : "", piece.item.holds || piece.unlocked ? `Inside: ${names(pieces.filter(p => p.box === piece)) || (piece.unlocked ? "nothing" : "nothing yet")}.` : ""].filter(Boolean).join(" ");
  // Go below items in the top half of the board and above the rest, so it stays on screen.
  const [x, y] = position(piece);
  const percent = (value, whole) => `${100 * value / whole}%`;
  const below = y < BOARD_H / 2;
  tip.style.left = percent(Math.min(x, BOARD_W * (0.99 - tip.offsetWidth / canvas.offsetWidth)), BOARD_W);
  tip.style.top = below ? percent(y + piece.shape.length * CELL + 8, BOARD_H) : "";
  tip.style.bottom = below ? "" : percent(BOARD_H - y + 8, BOARD_H);
}

// Show the crew to pick from or the two destinations, and set up the main button.
let dealt = null;                      // the places on offer the last time the cards were drawn
function drawChoices() {
  const box = document.getElementById("choices");
  const sail = document.getElementById("sail");
  const back = island && away().length ? `Back to the boat: ${Math.round(returnRisk())}% chance someone gets hurt` : "Back to the boat";
  const labels = { crew: "Take them aboard", dock: "Set sail", island: back, dive: "Finish diving" };
  sail.hidden = phase === "choose" || phase === "over";
  sail.disabled = phase === "crew" && crew.length < CREW_SIZE || Boolean(island && island.walking);
  sail.textContent = labels[phase] || (phase === "trade" && deal().taking.length ? "Trade and sail on" : "Sail on");

  const picking = phase === "crew";
  box.hidden = !picking && (phase !== "choose" && !(port && phase === "stow") || Boolean(openBox));     // the insides of a box go in the same place
  if (box.hidden) { box.shown = null; return; }     // make the cards again next time, as cargo may have changed
  if (port) {
    box.className = "port";
    if (box.shown !== port.people) box.replaceChildren(...port.people.map(portCard));
    box.shown = port.people;
    port.people.forEach((person, i) => box.children[i].setAttribute("aria-pressed", person === port.chosen));
    return;
  }
  // The way to the next area is a third choice, below the other two. Resting is always there, at the bottom.
  const next = picking ? null : nextArea();
  box.className = picking ? "crew" : next ? "three" : "";
  const shown = picking ? CREW : offers;
  if (box.shown !== shown || box.next !== next || box.holes !== broken.length) {
    if (!picking && dealt !== offers) sound("cards");     // only for new ones, and not when a box has been closed
    dealt = offers;
    box.shown = shown;
    box.next = next;
    box.holes = broken.length;
    box.replaceChildren(...shown.map(picking ? crewCard : eventCard), ...(next ? [areaCard(next)] : []), ...(picking ? [] : [restCard()]));
  }
  if (picking) CREW.forEach((person, i) => box.children[i].setAttribute("aria-pressed", crew.includes(person)));
}

// The containers bobbing in the water. style.css places them and makes them move.
function drawAdrift() {
  const water = document.getElementById("adrift");
  water.hidden = phase !== "stow" || !adrift.length || Boolean(openBox);
  if (water.shown !== adrift) {
    water.shown = adrift;
    water.replaceChildren(...adrift.map(box => {
      const button = document.createElement("button");
      button.addEventListener("click", () => openContainer(box));
      return button;
    }));
  }
  adrift.forEach((box, i) => {
    const button = water.children[i], picture = box.opened ? box.kind.open : box.kind.shut;
    button.disabled = box.opened;
    button.title = box.opened ? `An open ${box.kind.name}` : `Open the ${box.kind.name}`;
    button.setAttribute("aria-label", button.title);
    button.style.setProperty("--across", picture % 4);
    button.style.setProperty("--down", Math.floor(picture / 4));
  });
}
// Show a tile for each crew member, and the button that sends them ashore. On an island,
// clicking a tile picks who to send.
function drawParty() {
  const party = document.getElementById("party");
  const send = document.getElementById("send");
  const brew = document.getElementById("brew");
  const brewable = canBrew(), drink = document.getElementById("drink"), drinkable = canDrink();
  brew.hidden = !brewable;
  if (brewable) brew.textContent = `Brew ${brewable.makes === "Grog" ? "Grog" : `a ${brewable.makes}`} (uses ${brewable.from === "Hops" ? "Hops" : `a ${brewable.from}`} and ${brewable.water} Water)`;
  drink.hidden = !drinkable;
  document.getElementById("turn").hidden = !canTurn();
  if (drinkable) drink.textContent = `Share the ${drinkable.makes}`;
  party.hidden = phase === "crew" || !crew.length || Boolean(island);     // on an island they are on cards on the board instead
  party.classList.toggle("swap", Boolean(port && port.chosen));
  send.hidden = !(island && island.route && !island.walking) && !(dive && dive.plan.length);
  if (party.shown !== crew) {
    party.shown = crew;
    party.replaceChildren(...crew.map(person => {
      const button = document.createElement("button");
      ["strong", "span", "span", "span", "em"].forEach(tag => button.appendChild(document.createElement(tag)));
      button.appendChild(Object.assign(document.createElement("i"), { className: "face" }));
      button.addEventListener("click", () => island || dive ? selectCrew(person) : port && port.chosen ? swapCrew(person) : showPerson(person));
      return button;
    }));
  }
  crew.forEach((person, i) => {
    const button = party.children[i];
    const pleased = aboard(person.likes);
    [person.name, healthOf(person), dive ? `Breath: ${breathOf(person)}` : `Likes: ${person.likes}${pleased ? " (aboard)" : ""}`, abilityOf(person), person.text]
      .forEach((text, line) => { button.children[line].textContent = text; });
    button.children[1].className = person.hurt ? "hurt" : "";
    button.children[2].className = pleased && !dive ? "happy" : "";
    button.lastChild.style.setProperty("--face", person.face);
    button.title = person.text;
    button.setAttribute("aria-pressed", Boolean(island || dive) && person === (island || dive).selected);
  });
  if (dive && dive.plan.length) send.textContent = `Dive: ${Math.round(diveRisk())}% chance ${dive.selected.name} ${onLastLegs(dive.selected) ? "dies" : "gets hurt"}, +${divePoints(dive.plan, dive.selected)} points`;
  const reward = island && island.route ? chestsOn(island.route).reduce((sum, chest) => sum + chestPoints(chest, island.selected), 0) : 0;
  if (island && island.route) send.textContent = `Send ${island.selected.name}: ${Math.round(routeRisk())}% chance of ${onLastLegs(island.selected) ? "dying" : "getting hurt"}`
    + (bridgesNeeded(island.route).length ? ", uses up Planks" : "") + (parrotsOn(island.route).length ? ", might tame the parrot" : "") + (fireOn(island.route) ? ", rest by the campfire" : "") + (reward ? `, +${reward} points` : "")
    + (isAltar(island.route[island.route.length - 1]) && aboard("Relic") && !(AREAS[area].night && island.land.get(hexKey(island.altar)).unseen) ? ", leaves the Relic" : "");
  drawSpeech();
  drawSquawk();
}

// A table with one row for each list of words. "now" is the row to pick out, if any.
function table(rows, now = -1) {
  const element = document.createElement("table");
  rows.forEach((words, i) => {
    const row = element.insertRow();
    if (i === now) row.className = "now";
    words.forEach(word => { row.insertCell().textContent = word; });
  });
  return element;
}

function heading(tag, text) {
  return Object.assign(document.createElement(tag), { textContent: text });
}

// Show what is left of each supply and how much the next stop will use, then the state of the hold.
function drawSupplies() {
  const box = document.getElementById("supplies");
  const plural = n => `${n} ${n === 1 ? "stop" : "stops"}`;
  box.hidden = phase === "crew";
  document.getElementById("hull").replaceChildren();
  if (box.hidden) return;

  // Each entry is a picture, some words, a smaller note, whether to worry, and a full description.
  const entries = SUPPLIES.map(name => {
    const needed = neededOf(name);
    const amount = supply(name), left = GRACE_STOPS - missed[name];
    const short = amount < needed;
    const raw = pieces.filter(p => countsAs(p, name) && p.item.raw && !p.cooked && inHold(p)).reduce((n, p) => n + cells(p.shape).length, 0);
    return [name, amount, `\u2212${needed}` + (raw ? `, ${raw} raw` : "") + (short ? `, ${plural(Math.max(0, left))} left` : ""), amount <= needed,
      `${name}: ${amount} aboard${raw ? `, and ${raw} of it is raw` : ""}. The next stop uses ${needed}, unless it is an island.` + (short ? ` ${plural(Math.max(0, left))} left to find enough.` : "")];
  });
  const total = cells(hold).length;
  const hull = [];
  if (broken.length) {
    // While there is damage, say how long is left before it floods or sinks the ship.
    const flooded = floodedSquares().length, left = stopsToSink();
    const untilFlood = floodStops() - Math.max(...broken.map(hole => leakAge[hole] || 0));
    const note = !flooded ? `floods in ${plural(untilFlood)}` : phase === "over" ? "" : left ? `sinks in ${plural(left)}` : "repair now or sink";
    hull.push(["Flood", `${flooded}/${total}`, note, true, `Flooding: ${flooded} of ${total} squares under water. ${note}`]);
  }
  const show = ([icon, words, note, worry, description]) => {
    const entry = Object.assign(document.createElement("span"), { title: description, className: worry ? "low" : "" });
    entry.setAttribute("aria-label", description);
    entry.setAttribute("role", "img");
    entry.append(badge(icon), ` ${words} `, Object.assign(document.createElement("small"), { textContent: note ? `(${note})` : "" }));
    return entry;
  };
  box.replaceChildren(...entries.map(show));
  document.getElementById("hull").replaceChildren(...hull.map(show));
}

// List the Relics left on an altar, and what each one does.
// The happiness bar under the boat, with a marker for where the crew are and a name on each part.
function drawCheer() {
  const box = document.getElementById("cheer"), now = crewLevel();
  box.hidden = phase === "crew";
  if (box.hidden) return;
  if (!box.children.length) {
    box.append(document.createElement("p"), Object.assign(document.createElement("div"), { className: "bar" }));
    box.lastChild.append(...CHEER_LEVELS.map(({ from, name, mood }, i) => {
      const part = Object.assign(document.createElement("span"), { textContent: name, className: mood });
      part.style.width = `${(CHEER_LEVELS[i + 1]?.from ?? 100) - from}%`;
      return part;
    }), document.createElement("i"));
  }
  const change = cheerNews.reduce((sum, [, amount]) => sum + amount, 0), signed = n => n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "no change";
  const [words, bar] = box.children;
  words.replaceChildren("Happiness: ", Object.assign(document.createElement("strong"), { textContent: now.name }), `. ${now.text}.`,
    Object.assign(document.createElement("small"), { textContent: cheerNews.length ? ` ${signed(change)}` : "", className: change < 0 ? "low" : "" }));
  CHEER_LEVELS.forEach((level, i) => {
    bar.children[i].classList.toggle("now", level === now);
    bar.children[i].title = `${level.name}: ${level.text}`;
  });
  bar.lastChild.style.left = `${cheer}%`;
  words.title = `Happiness is ${cheer} out of 100, and there is a mutiny at 0. ` + (cheerNews.length ? `Since the last stop: ${cheerNews.map(([why, amount]) => `${why} ${signed(amount)}`).join(", ")}.` : "");
}

function drawPowers() {
  const list = document.getElementById("powers");
  list.className = powers.length > 2 ? "many" : "";     // there is only room for their names then, and the rest shows on hover
  list.hidden = !powers.length || phase === "crew";
  list.replaceChildren(...RELICS.filter(relic => hasPower(relic.name)).map(({ name, icon, power }) => {
    const line = Object.assign(document.createElement("li"), { title: power });
    line.append(`${icon} `, Object.assign(document.createElement("strong"), { textContent: name }), Object.assign(document.createElement("span"), { textContent: ` ${power}` }));
    return line;
  }));
}

const GAIN_SECONDS = 3;

// When the score goes up, a little box under it says by how much. Points that come almost together are added up.
function showGain(now = performance.now()) {
  const box = document.getElementById("gain"), quiet = ["crew", "dock", "over"].includes(phase), won = score() - shownScore;
  if (quiet) gain = null;
  else if (won > 0) gain = { amount: won + (gain && now - gain.from < 400 ? gain.amount : 0), from: now };
  else if (gain && now > gain.from + 1000 * GAIN_SECONDS) gain = null;
  shownScore = score();
  box.hidden = !gain;
  if (!gain) return;
  box.textContent = `+${gain.amount.toLocaleString("en-GB")} ${gain.amount === 1 ? "point" : "points"}`;
  const head = box.parentElement.getBoundingClientRect(), line = document.getElementById("score").getBoundingClientRect();
  box.style.left = `${line.left + line.width / 2 - head.left - box.offsetWidth / 2}px`;
  if (won <= 0) return;
  box.style.animation = "none";     // start it again if it was still showing
  box.offsetWidth;
  box.style.animation = "";
}

// Show the score so far, the result at the end, and the leaderboard while picking a crew.
function drawScore() {
  const line = document.getElementById("score");
  const result = document.getElementById("result");
  const best = document.getElementById("best");
  const times = `x${multiplier().toFixed(1)}`;
  line.hidden = phase === "crew";
  line.replaceChildren(heading("small", "Score"), " ", heading("strong", score().toLocaleString("en-GB")), " ", heading("small", times));
  showGain();
  line.title = "The small number multiplies your score. It grows the further you sail";
  result.hidden = phase !== "over";
  best.hidden = phase !== "crew" || !runs.length && !window.online;
  if (!best.hidden) fill(best, [heading("h2", "Best voyages"), ...leaderboard(BEST_RUNS)]);
  if (!result.hidden) {
    fill(result, [heading("h2", `Final score: ${thisRun.score}` + (runs[0] === thisRun ? " (your best yet!)" : "")),
      table([...scoreParts().filter(([, amount]) => amount), [`Distance: ${stops} stops`, times], ...(points.sold ? [["Doubloons sold", `+${points.sold}`]] : [])]),
      ...(window.online ? [posting.state === "done" ? heading("p", `Posted! ${posting.name} is number ${posting.place} of all players.`) : nameForm()] : []),
      ...leaderboard(5)]);
  }
}

// Swap what is in a box, but only if it has changed, so that nobody loses their place while typing or scrolling.
function fill(box, parts) {
  const next = document.createElement("div");
  next.append(...parts.map(part => part.cloneNode(true)));
  if (box.shown === next.innerHTML) return;
  box.shown = next.innerHTML;
  const typing = parts.find(part => part.contains(document.activeElement)) && document.activeElement;
  box.replaceChildren(...parts);
  if (typing) typing.focus();
}

// A leaderboard, best first: the one for all players, or the one kept in this browser. Without online.js there is only the second.
function leaderboard(most) {
  const mineRow = (run, i) => [`${i + 1}.`, `${run.stops} stops`, run.ending, run.crew, run.score];
  const row = (run, place) => [`${place}.`, run.name, `${run.stops} stops`, run.score];
  const { rows, failed } = everyone, useMine = !window.online || boardShown === "mine" || failed && !rows;
  const parts = [];
  if (window.online) {
    const tabs = Object.assign(document.createElement("div"), { className: "tabs" });
    [["everyone", "All players"], ["mine", "This browser"]].forEach(([which, words]) => {
      const tab = Object.assign(document.createElement("button"), { textContent: words, onclick: () => { boardShown = which; fetchBest(); drawScore(); } });
      tab.setAttribute("aria-pressed", boardShown === which);
      tabs.append(tab);
    });
    parts.push(tabs);
  } else if (phase === "over") parts.push(heading("h3", "Best voyages"));
  if (useMine) {
    if (boardShown === "everyone" && window.online) parts.push(heading("p", "The leaderboard for all players can't be reached just now. These are the ones from this browser."));
    return [...parts, table(runs.slice(0, most).map(mineRow), runs.indexOf(thisRun))];
  }
  if (!rows) return [...parts, heading("p", "Fetching the best voyages...")];
  if (!rows.length) return [...parts, heading("p", "Nobody has posted a voyage yet. Yours could be the first.")];
  const list = rows.slice(0, most).map((run, i) => row(run, i + 1));
  const done = posting && posting.state === "done", at = done ? rows.slice(0, most).findIndex(run => run.id === posting.id) : -1;
  // A voyage that isn't near the top still gets a row, underneath.
  if (done && at === -1) list.push(row({ ...thisRun, name: posting.name }, posting.place));
  return [...parts, Object.assign(table(list, done && at === -1 ? list.length - 1 : at), { id: "players" })];
}

// Somewhere to type a name and post the voyage. The same one is kept the whole time, so nothing typed gets lost.
let nameParts = null;
function nameForm() {
  if (!nameParts) {
    const box = Object.assign(document.createElement("input"), { type: "text", maxLength: NAME_LENGTH, value: savedName(), placeholder: "Your name", autocomplete: "off", spellcheck: false });
    box.setAttribute("aria-label", "Your name");
    nameParts = { form: document.createElement("form"), box, button: document.createElement("button"), note: document.createElement("p") };
    nameParts.form.append(box, nameParts.button, nameParts.note);
    nameParts.form.onsubmit = e => { e.preventDefault(); postScore(box.value); };
  }
  const { form, box, button, note } = nameParts, sending = posting.state === "sending";
  box.readOnly = button.disabled = sending;
  button.textContent = sending ? "Posting..." : "Post score";
  note.textContent = posting.problem || "Put this voyage on the leaderboard. Everyone will see the name you type.";
  note.className = posting.problem ? "low" : "";
  return form;
}

function hexCentre([c, r]) {
  if (island && island.isle) return isleCentre([c, r]);
  return [(dive ? SEA_X : ISLAND_X) + Math.sqrt(3) * HEX * (c + (r % 2) / 2), ISLAND_Y + 1.5 * HEX * r];
}

// The land hex under a point, if any.
function hexAt(x, y) {
  if (island.isle) return isleHexAt(x, y);
  const distance = ({ hex }) => { const [hx, hy] = hexCentre(hex); return Math.hypot(hx - x, hy - y); };
  const nearest = [...island.land.values()].sort((a, b) => distance(a) - distance(b))[0];
  return distance(nearest) < HEX ? nearest.hex : null;
}

// The planned walk: a dashed red line, with an X where it ends.
function drawRoute() {
  if (!island.route || !island.route.length) return;
  const points = island.route.map(hexCentre), [x, y] = points[points.length - 1];
  ctx.strokeStyle = RED;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  points.forEach(point => ctx.lineTo(...point));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 24); ctx.lineTo(x + 24, y + 24);
  ctx.moveTo(x + 24, y - 24); ctx.lineTo(x - 24, y + 24);
  ctx.stroke();
}

// ---------- DRAWING AN ISLAND ----------

// A number from 0 to 1 that depends only on the hex, the island and "salt", so that the scenery stays put between drawings.
function chanceAt([c, r], salt) {
  const place = island.event.name.length + 31 * titleOf(island.event).length;
  const n = Math.sin(c * 127.1 + r * 311.7 + salt * 74.7 + place) * 43758.5453;
  return n - Math.floor(n);
}

function pickAt(list, hex, salt) {
  return list[Math.floor(chanceAt(hex, salt) * list.length)];
}

function hexPath(x, y, size) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 3 * i + Math.PI / 6;
    ctx.lineTo(x + size * Math.cos(angle), y + size * Math.sin(angle));
  }
  ctx.closePath();
}

// Which row of art/island.png a hex is drawn with.
function groundOf({ hex, rock, ravine, bridged, unseen, paved }) {
  if (unseen) return "fog";
  if (rock) return "rock";
  if (bridged) return "bridge";
  if (ravine) return "ravine";
  if (isAltar(hex)) return "altar";
  if (paved) return "paving";
  const field = fieldAt(hex);
  if (field) return field.crossed ? "trodden" : field.kind.ground;
  return isShore(hex) ? "sand" : "grass";
}

function drawGround(name, x, y, version) {
  if (!ready(ground)) return;
  ctx.drawImage(ground, version * TILE_W, GROUND.indexOf(name) * TILE_H, TILE_W, TILE_H, x - TILE_W * 0.75, y - TILE_H * 0.75, TILE_W * 1.5, TILE_H * 1.5);
}

// A tree stands with its trunk at x, y.
function drawTree(number, x, y) {
  if (!ready(ground)) return;
  ctx.drawImage(ground, number * TREE_W, GROUND.length * TILE_H, TREE_W, TREE_H, x - TREE_W * 0.75, y - TREE_H * 1.5, TREE_W * 1.5, TREE_H * 1.5);
}

// One of the pictures on art/props.png, by its number.
function drawProp(number, x, y, scale = 1.5) {
  if (ready(props)) ctx.drawImage(props, number % 8 * PICTURE, Math.floor(number / 8) * PICTURE, PICTURE, PICTURE, x - PICTURE * scale / 2, y - PICTURE * scale / 2, PICTURE * scale, PICTURE * scale);
}

// The middles of the hexes that a tree mustn't hide: where the crew land, and anything with something on it or in the way.
function mustShow() {
  const chests = new Set(chestsSeen().map(chest => hexKey(chest.hex))), crossing = new Set(island.fields.flatMap(field => field.hexes.map(hexKey)));
  return [...island.land].filter(([key, { rock, ravine, paved, unseen }]) =>
    key === hexKey(island.start) || chests.has(key) || !unseen && (isFire(island.land.get(key).hex) || isPerch(island.land.get(key).hex) || rock || ravine || paved || crossing.has(key))).map(([, { hex }]) => hexCentre(hex));
}

// Whether a tree with its trunk at x, y would hide any of those points.
function treeHides(x, y, points) {
  return points.some(([px, py]) => Math.abs(px - x) <= 68 && y - py >= 20 && y - py <= 120);
}

// The one hex of a field of animals that has an animal on it, out of the way of the chests and of where the crew land.
function animalSpot(field) {
  const taken = [island.start, ...island.chests.map(chest => chest.hex)].map(hexKey), free = field.hexes.filter(hex => !taken.includes(hexKey(hex)));
  return pickAt(free.length ? free : field.hexes, field.hexes[0], 11);
}

function hasTree(hex, points) {
  const lush = island.event.island.lush || 1, side = chanceAt(hex, 4) < 0.5 ? -1 : 1;
  return hex[1] > 0 && chanceAt(hex, 1) < (isShore(hex) ? 0.1 : 0.13) * lush && !treeHides(hexCentre(hex)[0] + side * 8, hexCentre(hex)[1] + 22, points);
}

function isPerch(hex) {
  return Boolean(island.perch) && hexKey(island.perch) === hexKey(hex);
}

// The hexes of a route where there is a parrot to be seen: one at most, and none once it has gone.
function parrotsOn(route) {
  if (island.perches) return route.filter(hex => island.perches.some(perch => !perch.flown && hexKey(perch.hex) === hexKey(hex)));
  return route.filter(hex => isPerch(hex) && !island.flown && !island.land.get(hexKey(hex)).unseen);
}

// What grows, lives or lies on a hex. Only rocks get boulders, so that anything else is clearly somewhere to walk.
function drawScenery({ hex, rock, ravine, bridged, unseen, paved }, chests, points) {
  const [x, y] = hexCentre(hex), key = hexKey(hex);
  if (unseen || ravine || bridged || paved || isAltar(hex)) return;
  if (rock) { drawProp(pickAt(SCENERY.rocks, hex, 2), x, y - 3); return; }
  if (isFire(hex)) {
    ctx.globalAlpha = island.fireOut ? 0.45 : 1;
    drawProp(CAMPFIRE, x, y);
    ctx.globalAlpha = 1;
    return;
  }
  // The parrot stands on a red case, which stays behind when it has gone.
  if (isPerch(hex)) {
    ctx.globalAlpha = island.flown ? 0.45 : 1;
    drawPicture(PARROT_CASE, x, y + 10, PICTURE);
    ctx.globalAlpha = 1;
    if (!island.flown) drawProp(PARROT, x, y - 13, 1.1);
    return;
  }
  if (key === hexKey(island.start) || chests.has(key)) return;
  const field = fieldAt(hex);
  if (field) {
    const spot = field.hexes.findIndex(one => hexKey(one) === key), first = Math.floor(chanceAt(field.hexes[0], 3) * 9);
    if (!field.crossed && (!field.kind.animals || key === hexKey(animalSpot(field)))) drawProp(field.kind.pictures[(spot + first) % field.kind.pictures.length], x, y - 2);
    return;
  }
  const lush = island.event.island.lush || 1, sand = isShore(hex), side = chanceAt(hex, 4) < 0.5 ? -1 : 1;
  if (hasTree(hex, points)) {
    drawTree(pickAt(sand ? SCENERY.palms : SCENERY.trees, hex, 5), x + side * 8, y + 22);
  } else if (sand) {
    if (chanceAt(hex, 6) < 0.15) drawProp(pickAt(SCENERY.beach, hex, 7), x + side * 9, y + 14 * (chanceAt(hex, 8) - 0.5), 1);
  } else if (chanceAt(hex, 6) < 0.25 * lush) {
    drawProp(pickAt(SCENERY.shrubs, hex, 7), x - side * 13, y - 8, 1);
    const second = chanceAt(hex, 9);
    const extra = second < 0.3 && pickAt(second < 0.025 ? SCENERY.animals : second < 0.13 ? SCENERY.logs : SCENERY.shrubs, hex, 10);
    if (extra) drawProp(extra, x + side * 13, y + 9, 1);
  }
}

// Broken ground where a ravine carries on from one hex into the next.
function joinRavine() {
  const deep = [...island.land.values()].filter(spot => spot.ravine && !spot.unseen);
  deep.forEach(({ hex }) => neighbours(hex).filter(next => next[1] > hex[1] && deep.some(spot => hexKey(spot.hex) === hexKey(next))).forEach(next => {
    const [x1, y1] = hexCentre(hex), [x2, y2] = hexCentre(next);
    [["#412b26", 15], ["#1c1518", 10]].forEach(([color, half]) => {
      ctx.fillStyle = color;
      for (let y = y1; y < y2; y += 1.5) {
        const x = x1 + (x2 - x1) * (y - y1) / (y2 - y1), wide = half + 3 * Math.sin(y * 0.7 + half);
        ctx.fillRect(Math.round((x - wide) / 1.5) * 1.5, Math.round(y / 1.5) * 1.5, Math.round(2 * wide / 1.5) * 1.5, 1.5);
      }
    });
  }));
}

// The dark, which is the same over land and sea so that it gives nothing away. Lit hexes of sea show as water.
function drawDark() {
  for (let r = 0; r < HEX_ROWS; r++) for (let c = 0; c < HEX_COLS; c++) {
    const lit = inSight([c, r]);
    hexPath(...hexCentre([c, r]), HEX);
    ctx.fillStyle = lit ? "#2a5d78" : "#0a0f22";
    ctx.fill();
    ctx.strokeStyle = "#1d2746";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// Lamplight on the hexes that can be seen, warm in the middle and dim at the edge.
function drawGlow(spots) {
  const [x, y] = hexCentre(island.places.get(island.selected) || island.start), lamp = aboard("Lamp"), far = HEX * (lamp ? 2.9 : 1.1);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, far);
  [[0, lamp ? "rgba(255, 205, 110, 0.28)" : "rgba(10, 15, 34, 0.25)"], [0.5, lamp ? "rgba(120, 80, 50, 0.16)" : "rgba(10, 15, 34, 0.35)"], [1, "rgba(10, 15, 34, 0.62)"]].forEach(([at, color]) => glow.addColorStop(at, color));
  ctx.fillStyle = glow;
  spots.forEach(({ hex }) => { hexPath(...hexCentre(hex), HEX); ctx.fill(); });
}

function drawIsland() {
  if (island.isle) { drawIsle(); return; }
  const night = Boolean(AREAS[area].night), spots = [...island.land.values()].filter(spot => !night || !spot.unseen), onRoute = (island.route || []).map(hexCentre);
  const write = (text, x, y, size, color) => {
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  if (night) drawDark();
  // Shallow water around the coast, and the wet edge of the beach. Everything after this stays sharp.
  (night ? [] : [[HEX + 15, "rgba(190, 235, 225, 0.3)", 3], [HEX + 8, "#7fd0c4", 3], [HEX + 3, "#d8f3e6", 3], [HEX - 1, "#b8925a", 6]]).forEach(([size, color, down]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    spots.forEach(({ hex }) => { const [x, y] = hexCentre(hex); ctx.moveTo(x + size, y + down); ctx.arc(x, y + down, size, 0, 2 * Math.PI); });
    ctx.fill();
  });
  if (!night) pixelate();
  ctx.imageSmoothingEnabled = false;
  const tile = spot => drawGround(groundOf(spot), ...hexCentre(spot.hex), Math.floor(chanceAt(spot.hex, 0) * VERSIONS));
  spots.forEach(tile);
  joinRavine();
  spots.filter(spot => spot.bridged && !spot.unseen).forEach(tile);
  onRoute.forEach(([x, y]) => {
    hexPath(x, y, HEX - 2);
    ctx.fillStyle = "rgba(255, 214, 92, 0.5)";
    ctx.fill();
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // The boat waits next to the landing hex.
  const [startX, startY] = hexCentre(island.start);
  if (ready(ground)) ctx.drawImage(ground, 0, GROUND.length * TILE_H + TREE_H, 100, 40, startX - 30 - 92, startY - 22, 100, 40);

  const chests = new Set(chestsSeen().map(chest => hexKey(chest.hex))), points = mustShow();
  spots.sort((a, b) => a.hex[1] - b.hex[1]).forEach(spot => drawScenery(spot, chests, points));
  if (night) drawGlow(spots);
  drawRoute();
  if (island.altar && !island.land.get(hexKey(island.altar)).unseen) {
    const [x, y] = hexCentre(island.altar);
    title("Altar", x - 28, y + 8, "#e8dcff");
  }

  chestsSeen().forEach(spot => {
    const { hex, open, pickup, cache, look = 0 } = spot, locked = isChest(spot);
    if ((pickup || locked) && open) return;     // it was carried away
    const [x, y] = hexCentre(hex), item = ITEMS.find(item => item.name === (pickup || "Chest"));
    const lying = item.crate ? item.picture : item.ashorePicture;
    if (!pickup && !locked || lying) {
      ctx.globalAlpha = open ? 0.8 : 1;
      const number = lying || (cache ? WRECK_BOXES.find(({ name }) => name === "sack") : CONTAINERS[look])[open ? "open" : "shut"];
      if (ready(crates)) ctx.drawImage(crates, number % 4 * 48, Math.floor(number / 4) * 48, 48, 48, x - 24, y - 26, 48, 48);
      ctx.globalAlpha = 1;
    } else if (ready(sheet)) {
      drawPicture(item.picture, x, y, PICTURE * 1.5);
    }
  });

  // A sack marks anything that was left behind.
  island.piles.filter(pile => inside(pile).length && !island.land.get(hexKey(pile.hex)).unseen).forEach(({ hex }) => {
    const [x, y] = hexCentre(hex), number = WRECK_BOXES.find(({ name }) => name === "sack").open;
    if (ready(crates)) ctx.drawImage(crates, number % 4 * 48, Math.floor(number / 4) * 48, 48, 48, x - 24, y - 26, 48, 48);
  });

  // Crew are circles with their first letter, spread out in a ring so they don't hide each other.
  island.party.forEach((person, i) => {
    const [hx, hy] = hexCentre(island.places.get(person));
    const angle = 2 * Math.PI * i / island.party.length - Math.PI / 2;
    const x = hx + 21 * Math.cos(angle), y = hy + 21 * Math.sin(angle);
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 2 * Math.PI);
    ctx.fillStyle = person.hurt ? "#ef8370" : person === island.selected ? "#ffd866" : CREAM;
    ctx.fill();
    ctx.strokeStyle = person === island.selected ? RED : INK;
    ctx.lineWidth = person === island.selected ? 3 : 2;
    ctx.stroke();
    write(person.name[0], x, y, 22, "#101a1d");
  });
  title(titleOf(island.event), HOLD_X, 28);
  drawPacks();
  if (openBox) drawOpenBox();
  const into = drag && boxTarget();
  if (into) drawInto(into);
  if (drag) drawPiece(drag.piece);
}

// The cards of whoever is ashore, each with a face, a name, hearts and a pack. Back at the boat they show what was brought home.
const packPaper = new Map();
function drawPacks() {
  packs.forEach(pack => {
    const { person, rows } = pack, [x, y, wide] = packCard(pack), [left, top] = boxCorner(pack), picked = Boolean(island) && island.selected === person;
    if (typeof drawCard === "function") {
      const key = `${wide} ${picked}`;
      if (!packPaper.has(key)) packPaper.set(key, drawCard(Math.round(wide / 2), Math.round(PACK_HIGH / 2), PANEL_LOOKS[picked ? "chosen" : "crew"], "pack"));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(packPaper.get(key), x, y, wide, PACK_HIGH);
    } else {
      ctx.fillStyle = picked ? "#f5c55a" : "#f3e6c8";
      ctx.fillRect(x, y, wide, PACK_HIGH);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(x + 21, y + 6, 34, 34);     // in from the curl in the corner
    ctx.fillStyle = "#2d5f73";
    ctx.fillRect(x + 22, y + 7, 32, 32);
    if (ready(faces)) ctx.drawImage(faces, person.face * 32, 0, 32, 32, x + 22, y + 7, 32, 32);
    const write = (text, size, down, color) => { ctx.font = `bold ${size}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(text, x + 61, y + down); };
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    write(person.name, 26, 23, INK);
    write("\u2665".repeat((person.lives || LIVES) - person.hurt) + "\u2661".repeat(person.hurt), 20, 38, "#b3261e");
    cells(rows).forEach(([c, r]) => square(left + c * CELL, top + r * CELL, picked ? "#b98a3c" : "#bfa67c"));
    inside(pack).forEach(p => { if (!drag || p !== drag.piece) drawPiece(p); });
  });
}

// The squares of an open box or a pack that the dragged item would take up: green if it can go there, and red if it can't.
function drawInto({ box, spot, wanted }) {
  const [x, y] = boxCorner(box), [across, down] = box.item.grid;
  cells(drag.piece.shape).map(([c, r]) => [c + wanted[0], r + wanted[1]]).filter(([c, r]) => c >= 0 && r >= 0 && c < across && r < down && (!box.rows || box.rows[r][c] === "#"))
    .forEach(([c, r]) => square(x + c * CELL, y + r * CELL, spot ? "#6fae6a" : "#a8443c"));
}

// A button made of a heading, some text and an optional last line.
function card(heading, text, extra, onClick) {
  const button = document.createElement("button");
  const add = (tag, words) => button.appendChild(document.createElement(tag)).textContent = words;
  add("strong", heading);
  add("span", text);
  if (extra) add("em", extra);
  button.addEventListener("click", onClick);
  return button;
}

// What a crew member can do, in a few words. Empty if they have no ability.
function abilityOf(person) {
  if (person.lives > LIVES) return `Can be hurt ${person.lives - 1 === 2 ? "twice" : `${person.lives - 1} times`} and live`;
  if (person.conjures) return "Saves you from starving, but upsets the crew";
  if (person.haggles) return `${person.haggles} squares free at every trader`;
  if (person.savesFood) return `Cook: ${foodSaving(person)}% of stops use no Food`;
  if (person.picksLocks) return person.hurt ? "Can't pick locks while hurt" : "Picks locks";
  if (person.noHammock) return "Doesn't need a Hammock";
  if (person.savesPlanks) return person.hurt ? "Can't save Planks while hurt" : `${person.savesPlanks}% chance a repair uses no Planks`;
  if (person.findsCache) return "Finds a supply cache on every island";
  if (person.savesShip) return person.hurt ? "Can't save the ship while hurt" : `${person.savesShip}% chance to save a sinking ship, once a voyage`;
  return "";
}

function crewCard(person) {
  return card(person.name, person.text, [`Happy with: ${person.likes}`, abilityOf(person)].filter(Boolean).join(". "), () => toggleCrew(person));
}

// The small picture in the corner of a card that says what kind of place it is, with a word or two under it.
function symbolOf(number, tag) {
  const box = Object.assign(document.createElement("span"), { className: "symbol" });
  const picture = box.appendChild(document.createElement("i"));
  picture.style.setProperty("--across", number % 8);
  picture.style.setProperty("--down", Math.floor(number / 8));
  box.append(tag);
  return box;
}

function restCard() {
  const button = card("Drop anchor and rest", `Uses ${restNeeds()} Food and ${restNeeds()} Water. Heals, cheers, cooks and brews.` + (broken.length ? " Leaks get worse." : ""), "", rest);
  button.className = "rest";
  button.append(symbolOf(REST_SYMBOL, ""));
  return button;
}

// The way to the next area. It can't be clicked until everything it needs is aboard.
function areaCard(next) {
  const missing = missingFor(next);
  const button = card(`Sail into ${next.name.toLowerCase()}`, next.text,
    missing.length ? `Locked: you need a ${missing.join(" and a ")} aboard` : "The way is open", travel);
  button.className = "area";
  button.append(symbolOf(AREA_SYMBOL, "Next area"));
  button.disabled = missing.length > 0;
  return button;
}

// Everything a destination might give you, for the better Spyglasses.
function mightHold(event) {
  const items = event.trade ? [...event.trade.oneOf, ...event.trade.always]
    : event.island ? [...event.island.chests.flatMap(spotFinds), ...(event.island.pickups || []).filter(name => !pickedUp.includes(name)), ...Object.keys(event.island.sometimes || {}).filter(canTurnUp), ...(event.island.washedUp ? ["Loose Planks"] : [])]
    : event.port ? []
    : event.dive ? [...event.dive.loot, event.dive.hidden, event.dive.strange, ...(event.dive.lying || [])].filter(Boolean)
    : event.outcomes.flatMap(outcome => [...(outcome.finds || []), ...[outcome.sure].filter(name => name && canTurnUp(name))]);
  const list = [...new Set(realFinds(items).map(foundName))];
  if (event.outcomes && event.outcomes.some(outcome => outcome.recruit)) list.push("a new crew member");
  return list.length ? `Might ${event.trade ? "sell" : "hold"}: ${list.join(", ")}` : "";
}

function dangerWord(event) {
  const [amount, [medium, high]] = event.island || event.dive ? [shownRisk(event), event.dive ? DANGER_LEVELS.dive : DANGER_LEVELS.island] : [risk(event), DANGER_LEVELS.stop];
  return amount === 0 ? "none" : amount < medium ? "low" : amount < high ? "medium" : "high";
}

// A destination. What it says about the dangers depends on the Spyglass: none, Brass, Silver or Gold.
// The Hollow Compass shows the exact danger whatever the Spyglass.
function eventCard(event) {
  const spyglass = levelOf("Spyglass");
  const exact = spyglass >= 3 || hasPower("Hollow Compass");
  const danger = nuisanceOf(event) ? nuisanceOf(event) : event.port ? "Move anything aboard, even fixed items, and swap your crew. Grog and a cooked meal for free" : event.trade ? `Swap cargo. For every ${FREE_SQUARE} squares you offer, 1 more is free` : !spyglass && !exact ? (event.island ? "Danger unknown" : "You need a Spyglass to see the dangers")
    : !exact ? `Danger: ${dangerWord(event)}`
    : event.island ? `Risk ashore: ${shownRisk(event)}% a step` : event.dive ? `Risk below: ${shownRisk(event)}% for each hex, and worse with depth` : `Chance of damage: ${risk(event)}%`;
  const trouble = levelOf("Lamp") >= 3 && event.outcomes && event.roll !== undefined && pickOutcome(event).damage;
  const button = card(titleOf(event), event.text, [event.threat ? `Waits until you face it. ${THREAT_HURTS}% chance to hurt each of the crew${crew.some(onLastLegs) ? ", or kill anyone on one heart" : ""}` : "", event.island && AREAS[area].night && !aboard("Lamp") ? "Pitch dark without a Lamp" : "", event.island ? "No Food or Water used" : "", trouble ? "The Beacon Lamp dims. Trouble waits here" : "", danger, spyglass >= 2 ? mightHold(event) : ""]
    .filter(Boolean).join(". "), () => visit(event));
  if (event.tag) button.append(symbolOf(event.symbol, event.tag));
  button.classList.toggle("threat", Boolean(event.threat));
  return button;
}

function position(p) {
  if (drag && drag.piece === p) return [drag.x - drag.gx, drag.y - drag.gy];
  if (p.box) { const [x, y] = boxCorner(p.box); return [x + p.col * CELL, y + p.row * CELL]; }
  if (p.col !== null) return [HOLD_X + p.col * CELL, HOLD_Y + p.row * CELL];
  return [DOCK_X + p.dock[0] * CELL, DOCK_Y + p.dock[1] * CELL];
}

// The hold square a dragged item would snap to.
function target() {
  const [x, y] = position(drag.piece);
  return [Math.round((x - HOLD_X) / CELL), Math.round((y - HOLD_Y) / CELL)];
}

function square(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
}

// See-through water with two waves, so the cargo underneath can still be read.
function drawWater(x, y) {
  ctx.fillStyle = "rgba(40, 125, 235, 0.5)";
  ctx.fillRect(x, y, CELL, CELL);
  ctx.strokeStyle = "rgba(190, 225, 255, 0.75)";
  ctx.lineWidth = 2;
  [9, CELL - 9].forEach(height => {
    ctx.beginPath();
    for (let i = 0; i <= CELL; i += 4) ctx.lineTo(x + i, y + height + 3 * Math.sin(i / CELL * 4 * Math.PI));
    ctx.stroke();
  });
}

// Trace the outside edges of some squares, so they read as one object.
function outline(list, x, y, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "square";
  ctx.beginPath();
  list.forEach(([c, r]) => {
    const has = (a, b) => list.some(([i, j]) => i === a && j === b);
    const l = x + c * CELL, t = y + r * CELL, rt = l + CELL, b = t + CELL;
    if (!has(c, r - 1)) { ctx.moveTo(l, t); ctx.lineTo(rt, t); }
    if (!has(c, r + 1)) { ctx.moveTo(l, b); ctx.lineTo(rt, b); }
    if (!has(c - 1, r)) { ctx.moveTo(l, t); ctx.lineTo(l, b); }
    if (!has(c + 1, r)) { ctx.moveTo(rt, t); ctx.lineTo(rt, b); }
  });
  ctx.stroke();
  ctx.lineCap = "butt";
}

// Turn everything drawn so far into big square pixels.
const tiny = document.createElement("canvas");
tiny.width = BOARD_W / PIXEL;
tiny.height = BOARD_H / PIXEL;
function pixelate() {
  const small = tiny.getContext("2d");
  small.imageSmoothingEnabled = ctx.imageSmoothingEnabled = false;
  small.clearRect(0, 0, tiny.width, tiny.height);
  small.drawImage(canvas, 0, 0, tiny.width, tiny.height);
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  ctx.drawImage(tiny, 0, 0, BOARD_W, BOARD_H);
}

// A heading on the board, with a dark edge so it shows up against the sky and the sea.
function title(text, x, y, color = CREAM) {
  ctx.font = `bold 28px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// The masts and sails above the hold. The sails fade in the mist, and are full of holes from the deep mist on.
const SAILS = [["#f6ead0", "#d3b98a"], ["#d3d6c6", "#a3aa9c"], ["#a58fae", "#6f5a80"], ["#b4bfc6", "#74838f"], ["#8d9dba", "#5c6b8c"]];     // cloth and shade in each area
const SKULL = [".#####.", "#######", "#..#..#", "#..#..#", "###.###", ".#####.", ".#.#.#."];
function drawSails() {
  const size = 5, [cloth, shade] = SAILS[area];
  const block = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const mast = (x, top) => { block(x - 5, top, 10, HOLD_Y - top, INK); block(x - 2.5, top, 5, HOLD_Y - top, "#8d5f3a"); };
  const sail = (x, y, width, rows) => {
    block(x - width / 2 - 10, y - 5, width + 20, 5, INK);
    for (let r = 0; r < rows; r++) {
      const puff = Math.round(3 * Math.sin((r + 0.5) / rows * Math.PI)) * size, left = x - width / 2 - size + puff / 3;
      block(left, y + r * size, width + puff + size, size, INK);
      block(left + size, y + r * size, width + puff - size, size, cloth);
      block(left + width + puff - 4 * size, y + r * size, 3 * size, size, shade);
      if (area >= 2) for (let c = 2; c < width / size - 3; c++) if ((c * 7 + r * 5 + x) % 13 === 0) block(left + c * size, y + r * size, size, size, INK);
    }
    block(x - width / 2, y + rows * size, width + size, size, INK);
  };
  mast(150, 22); mast(300, 4); mast(430, 34);
  sail(150, 36, 90, 7); sail(150, 82, 110, 8);
  sail(300, 24, 90, 6); sail(300, 66, 130, 11);
  sail(430, 48, 70, 6); sail(430, 88, 90, 7);
  SKULL.forEach((row, r) => [...row].forEach((dot, c) => { if (dot === "#") block(282.5 + c * size, 76 + r * size, size, size, INK); }));
  block(302.5, 0, 35, 15, INK); block(337.5, 5, 10, 10, INK);                                   // the flag
  for (let i = 0; i < 9; i++) block(505 + i * 12.5, HOLD_Y - 5 - i * 5, 15, 7.5, i < 8 ? "#8d5f3a" : INK);     // the bowsprit
}

// ---------- DRAWING A DIVE ----------

// What was clicked on or pointed at down there, if anything.
function findAt(x, y) {
  return findsSeen().find(({ hex, opened }) => { const [hx, hy] = hexCentre(hex); return !opened && Math.hypot(hx - x, hy - y) < HEX; }) || null;
}

function drawWreck() {
  const block = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const shape = (points, color, edge = 0) => {
    ctx.beginPath();
    points.forEach(point => ctx.lineTo(...point));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) { ctx.strokeStyle = INK; ctx.lineWidth = edge; ctx.lineJoin = "round"; ctx.stroke(); }
  };
  // The mast stands wherever something is caught in its top.
  const perch = dive.finds.find(find => find.hex[1] === 3), [mastX, perchY] = hexCentre(perch ? perch.hex : [5, 3]);
  shape([[mastX - 9, 380], [mastX - 6, 196], [mastX + 6, 196], [mastX + 9, 380]], "#6b4a30", 5);
  shape([[mastX - 96, 300], [mastX + 104, 288], [mastX + 104, 298], [mastX - 96, 310]], "#6b4a30", 5);
  shape([[mastX - 88, 310], [mastX - 12, 306], [mastX - 14, 350], [mastX - 30, 336], [mastX - 44, 362], [mastX - 60, 334], [mastX - 80, 352]], "#a9b8a6", 4);
  shape([[mastX + 16, 304], [mastX + 92, 299], [mastX + 84, 326], [mastX + 66, 316], [mastX + 50, 344], [mastX + 34, 322], [mastX + 20, 338]], "#a9b8a6", 4);
  shape([[mastX - 38, perchY + 27], [mastX + 38, perchY + 27], [mastX + 30, perchY + 40], [mastX - 30, perchY + 40]], "#8a6040", 5);
  const stump = mastX < 600 ? 800 : 440;
  shape([[stump - 9, 380], [stump + 4, 322], [stump + 11, 334], [stump + 16, 318], [stump + 9, 380]], "#6b4a30", 5);

  // The hull is cut open, so that you can see in.
  const hull = [[262, 338], [330, 372], [880, 372], [894, 318], [972, 306], [962, 410], [926, 492], [866, 552], [402, 552], [342, 496], [300, 420]];
  shape(hull, "#7d5638", 10);
  shape([[306, 372], [884, 372], [906, 332], [956, 324], [946, 404], [912, 482], [858, 538], [410, 538], [356, 488], [318, 420]], "#241c2c");
  for (let x = 380; x < 900; x += 62) block(x, 384, 8, 154, "#3a2c38");
  // Decks, with planks missing.
  [[318, 268, 372], [612, 272, 372], [326, 150, 430], [520, 260, 430], [820, 112, 430], [366, 200, 484], [600, 120, 484], [760, 146, 484]].forEach(([x, w, y]) => {
    block(x, y, w, 11, INK);
    block(x + 2, y + 2, w - 4, 6, "#94683f");
  });
  shape([[262, 338], [330, 372], [330, 384], [300, 384]], "#94683f", 5);
  for (let y = 396; y < 540; y += 26) { block(312 + (y - 396) * 0.5, y, 22, 4, "#5a3c28"); block(930 - (y - 396) * 0.45, y, 18, 4, "#5a3c28"); }
  // Her lamps are still lit.
  [[352, 392], [672, 446], [934, 350], [540, 500]].forEach(([x, y]) => {
    ctx.fillStyle = "rgba(255, 214, 110, 0.16)";
    ctx.beginPath(); ctx.arc(x, y + 8, 40, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + 8, 24, 0, 2 * Math.PI); ctx.fill();
    block(x - 7, y, 14, 18, INK); block(x - 4, y + 3, 8, 11, "#ffe082");
  });
  // Weed and rocks on the sand.
  [[60, 540, 60], [96, 545, 40], [300, 548, 66], [985, 548, 54], [1010, 550, 80], [1140, 535, 60]].forEach(([x, y, tall]) => {
    ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 16, y - tall / 2, x + 6, y - tall); ctx.stroke();
    ctx.strokeStyle = "#3f8a5a"; ctx.lineWidth = 6; ctx.stroke(); ctx.lineCap = "butt";
  });
  shape([[1060, 560], [1072, 524], [1100, 514], [1122, 530], [1132, 560]], "#5d6a72", 5);
  shape([[0, 560], [6, 528], [30, 520], [46, 560]], "#5d6a72", 5);
}

// A shark, made of big square blocks like the sea behind it. Hexes beside it are tinted red.
const SHARK = [
  "..............dd............",
  ".............ddd............",
  "............dddd............",
  "dd.........ddddd............",
  "ddd.....dddddddddddddd......",
  ".ddd..dddddddddddddddddddd..",
  "..dddddddddddddggdggddddwedd",
  "..ddddddgggggggggdggggdddddd",
  ".ddd..lllllllllllllllllttttl",
  "ddd......llllldddlllllrrrrr.",
  "dd.............ddd...lllll..",
  ".................dd.........",
];
function drawShark({ hex, left }) {
  const [x, y] = hexCentre(hex), size = 3.6, wide = SHARK[0].length, inks = { d: "#4c6373", g: "#6f8998", l: "#c9d8d8", w: "#f6f3e4", e: INK, t: "#fffbe8", r: "#8c3a3a" };
  const letter = (c, r) => SHARK[r]?.[left ? wide - 1 - c : c];
  const block = (c, r, color) => { ctx.fillStyle = color; ctx.fillRect(x + (c - wide / 2) * size, y + (r - SHARK.length / 2) * size, size + 0.2, size + 0.2); };
  for (let r = -1; r <= SHARK.length; r++) for (let c = -1; c <= wide; c++) {
    const ink = inks[letter(c, r)];
    if (ink) block(c, r, ink);
    else if ([[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(([a, b]) => inks[letter(a, b)])) block(c, r, INK);
  }
}

// The boat, waiting on the surface.
function drawWaitingBoat() {
  const block = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const x = hexCentre(DIVE_START)[0], [cloth, shade] = SAILS[area];
  block(x - 4, 0, 8, 62, INK); block(x - 1.5, 0, 3, 62, "#8d5f3a");
  block(x - 42, 4, 84, 40, INK); block(x - 39, 7, 78, 34, cloth); block(x + 22, 7, 12, 34, shade);
  [[-92, 60, 184, 9], [-82, 69, 164, 14], [-68, 83, 136, 14]].forEach(([left, y, w, h]) => { block(x + left - 4, y - 3, w + 8, h + 7, INK); });
  block(x - 92, 60, 184, 9, "#b98250"); block(x - 82, 69, 164, 14, "#8d5f3a"); block(x - 68, 83, 136, 14, "#6f4a2c");
}

function drawDive() {
  const { selected, plan, finds, water, loot } = dive;
  const route = diveRoute(), onRoute = new Set(route.map(hexKey)), seen = findsSeen();
  drawWreck();
  drawWaitingBoat();
  water.forEach(({ hex, rock }, key) => {
    if (!hex[1]) return;
    const [x, y] = hexCentre(hex);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 3 * i + Math.PI / 6;
      ctx.lineTo(x + (HEX - 1.5) * Math.cos(angle), y + (HEX - 1.5) * Math.sin(angle));
    }
    ctx.closePath();
    ctx.fillStyle = onRoute.has(key) ? "rgba(255, 224, 130, 0.38)" : nearShark(hex) ? "rgba(239, 95, 80, 0.2)" : "rgba(190, 235, 240, 0.05)";
    ctx.fill();
    ctx.strokeStyle = "rgba(200, 240, 245, 0.2)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (rock) [[-24, -15, 24, 17], [-22, 17, 23, -14]].forEach(([a, b, c, d]) => [[15, INK], [9, "#8a6040"], [3, "#b98250"]].forEach(([width, color]) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x + a, y + b); ctx.lineTo(x + c, y + d); ctx.stroke();
    }));
  });
  if (route.length) {
    // The way down, then the way back up for air.
    const way = [DIVE_START, ...route].map(hexCentre), [x, y] = way[way.length - 1], top = hexCentre(DIVE_START)[1];
    const line = (points, color, dash) => {
      ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = 5;
      ctx.beginPath(); points.forEach(point => ctx.lineTo(...point)); ctx.stroke(); ctx.setLineDash([]);
    };
    line([[x + 9, y], [x + 9, top + 16]], "#d6f3fa", [5, 11]);
    line(way, "#ffd866", [12, 7]);
  }
  sharks().forEach(drawShark);
  pixelate();

  // Everything else stays sharp. A ring shows what is in reach with the breath that is left.
  const from = plan.length ? plan : [];
  seen.forEach(find => {
    if (find.opened && (find.lying || find.kind === SEA_CHEST)) return;     // it was carried up whole
    const [x, y] = hexCentre(find.hex), way = !find.opened && selected ? diveRoute([...from, find]) : null;
    const near = plan.includes(find) || Boolean(way) && breathFor(way, from.length + 1) <= breathOf(selected);
    if (!find.opened && near) {
      ctx.strokeStyle = plan.includes(find) ? "#ffd866" : "rgba(244, 228, 189, 0.75)";
      ctx.lineWidth = plan.includes(find) ? 5 : 2.5;
      ctx.beginPath(); ctx.arc(x, y, 30, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.globalAlpha = find.opened ? 0.55 : near ? 1 : 0.6;
    const number = find.opened ? find.kind.open : find.kind.shut;
    ctx.imageSmoothingEnabled = false;
    if (find.lying && ready(sheet)) drawPicture(ITEMS.find(item => item.name === find.item).picture, x, y, PICTURE * 1.5);
    else if (crates.complete && crates.naturalWidth) ctx.drawImage(crates, number % 4 * 48, Math.floor(number / 4) * 48, 48, 48, x - 24, y - 24, 48, 48);
    ctx.globalAlpha = 1;
    if (plan.includes(find)) title(String(plan.indexOf(find) + 1), x + 14, y - 12, "#ffd866");
  });

  crew.forEach((person, i) => {
    const x = hexCentre(DIVE_START)[0] + (i - (crew.length - 1) / 2) * 32, y = 54;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 2 * Math.PI);
    ctx.fillStyle = person.hurt ? "#ef8370" : person === selected ? "#ffd866" : CREAM;
    ctx.fill();
    ctx.strokeStyle = person === selected ? RED : INK;
    ctx.lineWidth = person === selected ? 3 : 2;
    ctx.stroke();
    ctx.fillStyle = "#101a1d";
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(person.name[0], x, y);
  });

  title(titleOf(dive.event), HOLD_X, 28);
  title(`Found: ${loot.map(foundName).join(", ") || "nothing yet"}`, HOLD_X, 56);
  if (!selected) return;
  // Breath, as bubbles: full ones are left over, gold ones are used by this dive, and hollow ones are gone.
  const has = breathOf(selected), used = breathFor(route, plan.length);
  title(`${selected.name}'s breath: ${has - used} of ${has} left`, 760, 28);
  for (let i = 0; i < BREATH; i++) {
    ctx.beginPath();
    ctx.arc(770 + i * 20.5, 48, 8, 0, 2 * Math.PI);
    ctx.fillStyle = i >= has ? "rgba(20, 33, 43, 0.35)" : i >= has - used ? "#ffd866" : "#bfeefa";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// An item is a picture lying over its squares. The box around it only shows while you are holding it.
function drawPiece(p) {
  const [x, y] = position(p).map(Math.round), look = looksOf(p), drawn = ready(look.crate ? crates : sheet);
  if (p === held || !drawn) drawBox(cells(p.shape), x, y, look.color);
  if (!drawn) return;
  const picture = pictureOf(look, p.item.shape, p.shape), wide = (p.item.shape[0].length + 1) * CELL, high = (p.item.shape.length + 1) * CELL;
  if (unpaid(p)) ctx.drawImage(ringRound(picture), x - CELL / 2 - RING, y - CELL / 2 - RING, wide + 2 * RING, high + 2 * RING);
  ctx.drawImage(picture, x - CELL / 2, y - CELL / 2, wide, high);
}

// ---------- THE TRADER'S SHOP: a counter with scales and coins on it, a big open crate for the stock, and another for your offer ----------
const SHOP_ROW = 1.5;                  // the stock goes below this row of the cargo area, inside the crate
const SHOP = { x: 626, y: 36, w: 568, h: 544, dot: 2 };     // where it is on the board, and how big its dots are
const shops = {};                      // both shops, once they have been drawn: ordinary and ghostly

function drawShop(ghostly) {
  const key = ghostly ? "ghostly" : "ordinary";
  shops[key] ??= makeShop(ghostly);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(shops[key], SHOP.x, SHOP.y, SHOP.w, SHOP.h);
}

// An open crate: an outside edge, then the inside, with straw in the bottom and iron on the corners.
function drawCrate(box, W, cy, ch, ghostly) {
  const end = cy + ch;
  box(0, cy, W, ch, INK);
  box(1, cy + 1, W - 2, ch - 2, "#a9713f"); box(1, cy + 1, W - 2, 1, "#d49a5e"); box(1, end - 2, W - 2, 1, "#74482a");
  box(4, cy + 3, W - 8, ch - 6, INK);
  box(5, cy + 4, W - 10, ch - 8, ghostly ? "#1d1626" : "#5d4030");
  for (let y = cy + 4; y < end - 6; y += 17) {
    box(5, y, W - 10, 1, ghostly ? "#0d0a14" : "#432c21"); box(5, y + 1, W - 10, 1, ghostly ? "#3a3048" : "#6b4b38");
    for (let x = 14 + y * 7 % 31; x < W - 24; x += 47) if (y + 6 + x % 5 < end - 6) box(x, y + 6 + x % 5, 9 + x % 6, 1, ghostly ? "#2c2338" : "#4f3628");
  }
  box(5, cy + 4, W - 10, 2, ghostly ? "#0d0a14" : "#3a261d");
  for (let x = 7; x < W - 9; x += 3) { const n = (x * 37 + 11) % 13; box(x, end - 6 - n % 4, 1, 2 + n % 4, n % 2 ? "#d9b45f" : "#b38a3d"); if (n > 8) box(x - 1, end - 5 - n % 3, 5, 1, "#e9cb7e"); }
  for (const x of [0, W - 11]) for (const y of [cy, end - 11]) { box(x, y, 11, 11, INK); box(x + 1, y + 1, 9, 9, "#6f7d85"); box(x + 1, y + 1, 9, 1, "#a3b0b6"); box(x + 4, y + 4, 3, 3, "#39444a"); box(x + 4, y + 4, 2, 1, "#c6d0d4"); }
}

function makeShop(ghostly) {
  const W = SHOP.w / SHOP.dot, H = SHOP.h / SHOP.dot, shop = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = shop.getContext("2d");
  const box = (x, y, w, h, color) => { pen.fillStyle = color; pen.fillRect(x, y, w, h); };
  const top = 28;                      // where things stand on the counter
  // The counter, with a worn front made of planks. The crate hides the bottom of it.
  box(3, top - 2, W - 6, 20, INK);
  box(4, top - 1, W - 8, 4, "#c98f52"); box(4, top - 1, W - 8, 1, "#e6b273"); box(4, top + 3, W - 8, 1, "#6b4326");
  box(7, top + 4, W - 14, 14, "#8d5f3a");
  for (let x = 7; x < W - 7; x += 23) { box(x, top + 4, 1, 14, "#5b3a22"); box(x + 1, top + 4, 1, 14, "#a87448"); }
  drawCrate(box, W, 36, 111, ghostly);
  drawCrate(box, W, 160, 112, ghostly);

  // A pile of coins, each one a flat oval from the side.
  const coins = (x, many) => { for (let i = 0; i < many; i++) { const y = top - 2 - i * 3, dx = (i * 5 + x) % 3 - 1; box(x + dx, y - 1, 11, 4, INK); box(x + dx + 1, y, 9, 2, "#e0a22e"); box(x + dx + 1, y, 9, 1, "#ffe08a"); box(x + dx + 8, y + 1, 2, 1, "#a86b1c"); } };
  // Brass scales, tipped by the gold in one pan.
  const scales = x => {
    const brass = "#d9a441", light = "#ffe3a0", dark = "#8f6224";
    box(x + 12, top - 1, 15, 2, INK); box(x + 14, top - 3, 11, 3, INK); box(x + 15, top - 2, 9, 2, brass); box(x + 15, top - 2, 9, 1, light);
    box(x + 18, 4, 3, top - 7, INK); box(x + 19, 4, 1, top - 7, brass); box(x + 17, 2, 5, 4, INK); box(x + 18, 3, 3, 2, light);
    for (let i = -14; i <= 14; i++) { const y = 7 + Math.round(i / 5); box(x + 19 + i, y - 1, 1, 3, INK); } for (let i = -13; i <= 13; i++) box(x + 19 + i, 7 + Math.round(i / 5), 1, 1, i % 4 ? brass : light);
    for (const [px, py, full] of [[x + 6, 5, false], [x + 32, 10, true]]) {
      for (let i = 0; i < 8; i++) { box(px - Math.ceil(i * 0.6), py + i, 1, 1, dark); box(px + Math.ceil(i * 0.6), py + i, 1, 1, dark); }
      if (full) { box(px - 4, py + 5, 8, 4, INK); box(px - 3, py + 6, 6, 2, "#f0b93c"); box(px - 2, py + 6, 2, 1, light); }
      box(px - 7, py + 8, 15, 2, INK); box(px - 6, py + 9, 13, 3, INK); box(px - 6, py + 8, 13, 1, light); box(px - 5, py + 9, 11, 1, brass); box(px - 3, py + 10, 7, 1, dark);
    }
  };
  coins(18, 2); coins(31, 5); coins(45, 3); coins(74, 1);
  scales(122);
  coins(188, 2); coins(218, 4); coins(231, 6); coins(245, 2);
  if (ghostly) {
    pen.globalCompositeOperation = "source-atop";     // only over what is there already
    box(0, 0, W, H, "rgba(90, 200, 196, 0.36)");
    pen.globalCompositeOperation = "source-over";
    // Cobwebs in the top corners of both crates.
    pen.fillStyle = "rgba(225, 255, 250, 0.75)";
    for (const y of [47, 171]) for (const [x, d] of [[11, 1], [W - 12, -1]]) for (let i = 0; i < 17; i++) {
      for (const [a, b] of [[i, 0], [0, i], [i, Math.round(i * 0.9)]]) pen.fillRect(x + d * a, y - 6 + b, 1, 1);
      if (i < 11) pen.fillRect(x + d * i, y + 4 - i - Math.round(i * (10 - i) / 12), 1, 1);
      if (i < 6) pen.fillRect(x + d * i, y - 1 - i, 1, 1);
    }
  }
  return shop;
}

// ---------- THE DOCK: the same crate, standing on wooden legs in the water ----------
const DOCK_FLOOR = 10;                 // cargo on the dock stays above this row, inside the crate
let dockPicture = null;                // once it has been drawn

function drawDock() {
  dockPicture ??= makeDock();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(dockPicture, SHOP.x, SHOP.y, SHOP.w, SHOP.h);
}

function makeDock() {
  const W = SHOP.w / SHOP.dot, H = SHOP.h / SHOP.dot, dock = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = dock.getContext("2d");
  const box = (x, y, w, h, color) => { pen.fillStyle = color; pen.fillRect(x, y, w, h); };
  const floor = 222, legs = [14, 95, 176, 257], water = floor + 15;     // the bottom of the crate, where the legs are, and where the water comes up to
  // Slanting braces between the legs, behind them.
  for (let i = 0; i < 3; i++) for (const d of [1, -1]) for (let n = 0; n < 69; n++) {
    const x = d > 0 ? legs[i] + 13 + n : legs[i + 1] - 1 - n, y = floor + 8 + Math.round(n * 0.42);
    box(x, y - 1, 1, 6, INK); box(x, y, 1, 4, "#6b4326"); box(x, y, 1, 1, "#8d5f3a");
  }
  // The legs: round posts with a grain, an iron band, and weed and barnacles lower down.
  legs.forEach((x, i) => {
    box(x - 1, floor, 15, H - floor, INK);
    box(x, floor, 13, H - floor, "#8d5f3a"); box(x + 1, floor, 3, H - floor, "#b57d4a"); box(x + 9, floor, 4, H - floor, "#6b4326");
    for (let y = floor + 9; y < H; y += 7) box(x + 4 + (y + i) % 4, y, 1, 4, "#6b4326");
    box(x - 1, floor + 8, 15, 5, INK); box(x, floor + 9, 13, 3, "#6f7d85"); box(x, floor + 9, 13, 1, "#a3b0b6");
    for (let n = 0; n < 13; n++) box(x + n, water, 1, 3 + (n * 7 + i * 5) % 6, n % 3 ? "#3f7a4a" : "#5fa05a");
    for (let n = 0; n < 5; n++) { const bx = x + 1 + (n * 5 + i * 3) % 10, by = water + 11 + n * 4; box(bx, by, 2, 2, "#d8d2bd"); box(bx + 1, by + 1, 1, 1, "#8c8672"); }
  });
  // Under the water everything turns bluer, then fades away into the deep.
  const shade = (from, to, mode) => { const g = pen.createLinearGradient(0, water, 0, H); g.addColorStop(0, from); g.addColorStop(1, to); pen.globalCompositeOperation = mode; box(0, water, W, H - water, g); pen.globalCompositeOperation = "source-over"; };
  shade("rgba(38, 120, 140, 0.3)", "rgba(24, 84, 112, 0.75)", "source-atop");
  shade("rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.85)", "destination-out");
  // Foam where the water laps round each leg.
  legs.forEach((x, i) => { box(x - 6, water, 25, 2, "#d9f2e4"); box(x - 9 - i % 2 * 2, water + 2, 9, 1, "#d9f2e4"); box(x + 15, water + 2, 8 + i % 2 * 3, 1, "#d9f2e4"); box(x - 2, water - 1, 6, 1, "#ffffff"); });
  // The beam the crate stands on, then the crate.
  box(5, floor - 1, W - 10, 8, INK); box(6, floor, W - 12, 6, "#a9713f"); box(6, floor, W - 12, 1, "#5b3a22"); box(6, floor + 5, W - 12, 1, "#74482a");
  for (const x of legs) { box(x + 3, floor + 2, 2, 2, "#39444a"); box(x + 8, floor + 2, 2, 2, "#39444a"); }
  drawCrate(box, W, 2, floor - 2, false);
  return dock;
}

// ---------- THE PORT: a stone quay, with the people in front of it and a crate for anything you have taken off the boat ----------
let quayPicture = null;                // once it has been drawn

function drawQuay() {
  quayPicture ??= makeQuay();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(quayPicture, SHOP.x, SHOP.y, SHOP.w, SHOP.h);
}

function makeQuay() {
  const W = SHOP.w / SHOP.dot, H = SHOP.h / SHOP.dot, quay = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = quay.getContext("2d");
  const box = (x, y, w, h, color) => { pen.fillStyle = color; pen.fillRect(x, y, w, h); };
  const crate = 137, stones = ["#7f8b93", "#87939b", "#76828a", "#8d98a0"];
  // The wall, in rows of big stones with a paler one along the top.
  box(0, 0, W, crate + 20, INK);
  box(1, 1, W - 2, 8, "#aeb9bf"); box(1, 1, W - 2, 2, "#d3dbdf"); box(1, 8, W - 2, 1, "#6a757c");
  for (let x = 40; x < W; x += 52) box(x, 1, 1, 8, "#59636e");
  for (let row = 0; row * 16 + 10 < crate + 19; row++) for (let x = 1 - row * 17 % 34, n = row; x < W - 1; x += 34, n++) {
    const y = row * 16 + 10, l = Math.max(1, x), w = Math.min(W - 1, x + 33) - l;
    if (w < 1) continue;
    box(l, y, w, 15, stones[(n * 7 + row * 3) % 4]); box(l, y, w, 1, "#a5b0b7"); box(l, y + 14, w, 1, "#5d6870");
    if (w > 20) { box(l + 5 + n * 5 % 9, y + 5, 4, 1, "#69747c"); box(l + 9 + n * 3 % 11, y + 10, 3, 1, "#a5b0b7"); }
    if ((n * 5 + row) % 7 === 0) { box(l, y + 12, Math.min(9, w), 2, "#5b7f4f"); box(l + 2, y + 11, Math.min(4, w), 1, "#76a05f"); }
  }
  drawCrate(box, W, crate, H - crate, false);
  return quay;
}

// Is this in your hold, but not paid for yet?
const unpaid = piece => piece.trader && onDeck(piece) && piece !== held;

// A light blue ring that follows the edge of an item's picture. It is RING wider than the picture on every side.
const RING = 4, rings = new WeakMap();
function ringRound(picture) {
  if (!rings.has(picture)) {
    const edge = RING * SHARPNESS, ring = Object.assign(document.createElement("canvas"), { width: picture.width + 2 * edge, height: picture.height + 2 * edge }), pen = ring.getContext("2d");
    for (let x = -edge; x <= edge; x += 2) for (let y = -edge; y <= edge; y += 2) if (Math.hypot(x, y) <= edge + 0.5) pen.drawImage(picture, edge + x, edge + y);
    pen.globalCompositeOperation = "source-in";     // turn all of it blue
    pen.fillStyle = "#7fdcff";
    pen.fillRect(0, 0, ring.width, ring.height);
    rings.set(picture, ring);
  }
  return rings.get(picture);
}

// The strip under the boat where things go overboard, or are sold. It lights up when the item is over it.
function drawSide(over) {
  const worth = drag.piece.item.points;
  ctx.globalAlpha = over ? 0.95 : 0.6;
  for (let c = 0; c < SIDE_COLS; c++) square(SIDE_X + c * CELL, SIDE_Y, over ? "#d2402f" : "#a8443c");
  ctx.globalAlpha = 1;
  ctx.font = `bold 28px ${FONT}`;
  const text = worth ? `Sell for ${worth} points` : "Throw overboard";
  title(text, SIDE_X + (SIDE_COLS * CELL - ctx.measureText(text).width) / 2, SIDE_Y + 30, worth ? "#f5c55a" : CREAM);
}

// The insides of the open box, on a panel of its own.
function drawOpenBox() {
  if (openBox.room) { drawRoom(openBox); return; }
  const [x, y] = boxCorner(openBox), [across, down] = openBox.item.grid;
  const wide = across * CELL + 2 * PANEL, high = down * CELL + PANEL + PANEL_TOP;
  [[INK, 7], ["#d9a441", 3], ["#33222a", 0]].forEach(([color, edge]) => {
    ctx.fillStyle = color;
    ctx.fillRect(x - PANEL - edge, y - PANEL_TOP - edge, wide + 2 * edge, high + 2 * edge);
  });
  title(openBox.hex ? openBox.item.name : looksOf(openBox).name, across > 3 ? x : x - 10, y - 14);     // a long name only just fits over a narrow box
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) square(x + c * CELL, y + r * CELL, "#5d4334");
  pieces.forEach(p => { if (p.box === openBox && !(drag && p === drag.piece)) drawPiece(p); });
}

// The picture of an item with any used-up squares cut away, and half a square of room all round. Each one is only drawn once.
const cutouts = new Map();
function pictureOf({ picture, at, wide = 1, crate }, whole, left) {
  const key = `${picture} ${at} ${left}`, [from, across, size] = crate ? [crates, 4, 48] : [sheet, 8, PICTURE];
  if (cutouts.has(key)) return cutouts.get(key);
  const cut = Object.assign(document.createElement("canvas"), { width: (whole[0].length + 1) * CELL * SHARPNESS, height: (whole.length + 1) * CELL * SHARPNESS });
  const pen = cut.getContext("2d"), kept = (c, r) => left[r]?.[c] === "#", gone = ([c, r]) => !kept(c, r);
  pen.scale(CELL * SHARPNESS, CELL * SHARPNESS);     // so that everything below is measured in squares
  pen.translate(0.5, 0.5);
  pen.imageSmoothingEnabled = false;
  pen.drawImage(from, picture % across * size, Math.floor(picture / across) * size, wide * size, size, ...at);
  const used = cells(whole).filter(gone);
  if (used.length) {
    // Only what lies over the squares that are left stays, with a dark edge where it was cut.
    for (let r = -1; r <= whole.length; r++) for (let c = -1; c <= whole[0].length; c++) if (!kept(c, r)) pen.clearRect(c, r, 1, 1);
    pen.globalCompositeOperation = "source-atop";
    pen.fillStyle = INK;
    used.forEach(([c, r]) => {
      if (kept(c - 1, r)) pen.fillRect(c - 0.07, r, 0.07, 1);
      if (kept(c, r - 1)) pen.fillRect(c, r - 0.07, 1, 0.07);
    });
  }
  cutouts.set(key, cut);
  return cut;
}

// The shape of an item, as a coloured box. Light catches the top and left edges, and the others are in shadow.
function drawBox(list, x, y, color) {
  const has = (a, b) => list.some(([i, j]) => i === a && j === b);
  list.forEach(([c, r]) => {
    const l = x + c * CELL, t = y + r * CELL;
    ctx.fillStyle = color;
    ctx.fillRect(l, t, CELL, CELL);
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    if (!has(c, r - 1)) ctx.fillRect(l, t, CELL, 6);
    if (!has(c - 1, r)) ctx.fillRect(l, t, 6, CELL);
    ctx.fillStyle = "rgba(20, 10, 30, 0.28)";
    if (!has(c, r + 1)) ctx.fillRect(l, t + CELL - 7, CELL, 7);
    if (!has(c + 1, r)) ctx.fillRect(l + CELL - 6, t, 6, CELL);
  });
  outline(list, x, y, 4, "#101a1d");
}

// Draw one picture from the sheet, with its middle at x, y.
function drawPicture(number, x, y, size) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, number % 8 * PICTURE, Math.floor(number / 8) * PICTURE, PICTURE, PICTURE, x - size / 2, y - size / 2, size, size);
}

function draw() {
  if (openBox && (openBox.hex ? !island : !pieces.includes(openBox) || island || dive || phase === "over")) openBox = null;
  soundOfBox();
  Object.assign(document.body.dataset, { area, phase, view: island ? "island" : dive ? "dive" : "boat" });     // for style.css and scene.js
  if (!island && !dive) flourishes.splice(0).forEach(args => burst(...args));
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  showTip(null);
  drawChoices();
  drawAdrift();
  drawParty();
  drawCarried();
  drawSupplies();
  drawPowers();
  drawCheer();
  drawScore();
  if (island) { drawIsland(); return; }
  if (dive) { drawDive(); return; }
  if (phase === "crew") { title(`Choose your crew: ${crew.length} of ${CREW_SIZE}`, DOCK_X, 32); return; }     // the title screen has no boat
  const titles = { dock: "Dock", choose: "Where to?", stow: port ? titleOf(port.event) : adrift.length ? "Cargo adrift" : "Cargo to stow", trade: "Trader's goods", over: "The voyage ends" };
  title(titles[phase] + (phase === "dock" ? "" : `   (${AREAS[area].name}${laps ? `, lap ${laps + 1}` : ""}, ${stops} ${stops === 1 ? "stop" : "stops"} made)`), DOCK_X, 32);

  if (phase === "dock") drawDock();
  if (port) drawQuay();
  if (phase === "trade") {
    drawShop(trading.ghostly);
    const { cost, offered, free, paid } = deal();
    title(`Your offer: ${offered}${free ? ` + ${free} free = ${paid}` : ""}   Cost: ${cost}`, DOCK_X, DOCK_Y + OFFER_ROW * CELL - 14, paid < cost ? "#ffb09c" : CREAM);
  }

  if (port) title("On the dock", DOCK_X, DOCK_Y + PORT_ROW * CELL - 12);

  // The sails, then the hull with foam along it.
  drawSails();
  outline(cells(hold), HOLD_X, HOLD_Y, 32, "rgba(215, 245, 235, 0.28)");
  outline(cells(hold), HOLD_X, HOLD_Y, 20, INK);
  outline(cells(hold), HOLD_X, HOLD_Y, 12, "#8d5f3a");

  const flooded = floodedSquares();
  ctx.fillStyle = "#4a2f20";    // the gaps between the deck squares
  cells(hold).forEach(([c, r]) => ctx.fillRect(HOLD_X + c * CELL, HOLD_Y + r * CELL, CELL, CELL));
  cells(hold).forEach(([c, r]) => {
    const x = HOLD_X + c * CELL, y = HOLD_Y + r * CELL;
    square(x, y, isBroken(c, r) ? "#1b4a5e" : "#7b5236");
    if (!isBroken(c, r)) {
      ctx.fillStyle = "#6a442c";       // the grain of the wood
      [13, 27].forEach(line => ctx.fillRect(x + 1, y + line, CELL - 2, 2.5));
      ctx.fillStyle = "#94683f";
      ctx.fillRect(x + 6 + (c * 5 + r * 11) % 20, y + 6, 10, 2.5);
      return;
    }
    // Older damage gets a brighter, thicker cross.
    const old = leakAge[[c, r]] > 0;
    ctx.strokeStyle = old ? "#ff5a3c" : "#e08a72";
    ctx.lineWidth = old ? 8 : 5;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 14); ctx.lineTo(x + CELL - 14, y + CELL - 14);
    ctx.moveTo(x + CELL - 14, y + 14); ctx.lineTo(x + 14, y + CELL - 14);
    ctx.stroke();
  });

  // The ones with a ring go on top, so that nothing covers it.
  [...pieces].sort((a, b) => unpaid(a) - unpaid(b)).forEach(p => { if (!p.box && (!drag || p !== drag.piece)) drawPiece(p); });
  flooded.forEach(([c, r]) => drawWater(HOLD_X + c * CELL, HOLD_Y + r * CELL));
  if (flooded.length) {                 // show the cargo through the water, so it is easy to see
    ctx.globalAlpha = 0.5;
    pieces.forEach(p => { if (onDeck(p) && p !== held) drawPiece(p); });
    ctx.globalAlpha = 1;
  }

  drawPacks();
  if (openBox) drawOpenBox();
  const into = drag && boxTarget(), chest = drag && lockTarget(), over = drag && overSide();
  const side = drag && canThrow(drag.piece);
  canvas.parentElement.dataset.side = !side ? "" : drag.y > HOLD_Y + 6.5 * CELL ? "near" : "showing";     // style.css clears the way for it
  if (side) drawSide(over);
  if (over || chest) {
    if (chest) outline(cells(chest.shape), ...position(chest), 9, "#6fae6a");     // green shows that the Lockpick will open it
    drawPiece(drag.piece);
  } else if (into) {
    // Over a box: green shows where it would go, or the whole box if that is shut. Red means it can't.
    if (into.wanted) drawInto(into);
    else outline(cells(into.box.shape), ...position(into.box), 9, into.spot ? "#6fae6a" : "#a8443c");
    ctx.globalAlpha = 0.8;
    drawPiece(drag.piece);
    ctx.globalAlpha = 1;
  } else if (drag) {
    // Yellow squares will be repaired. Green means it fits here, red means it doesn't.
    const mend = repairTarget();
    mend.forEach(([c, r]) => square(HOLD_X + c * CELL, HOLD_Y + r * CELL, "#f0b429"));
    const [col, row] = target();
    const ok = fits(drag.piece, col, row);
    if (!mend.length) cells(drag.piece.shape).forEach(([c, r]) => {
      if (inHull(col + c, row + r))
        square(HOLD_X + (col + c) * CELL, HOLD_Y + (row + r) * CELL, ok ? "#6fae6a" : "#a8443c");
    });
    ctx.globalAlpha = mend.length ? 0.4 : 0.8;   // see through it to the squares being mended
    drawPiece(drag.piece);
    ctx.globalAlpha = 1;
  }
}

// ---------- CONTROLS ----------

function mouse(e) {
  const box = canvas.getBoundingClientRect();
  return [(e.clientX - box.left) * BOARD_W / box.width,
          (e.clientY - box.top) * BOARD_H / box.height];
}

// Where the top of the sea is in the window, for scene.js and effects.js.
function waterline() {
  const box = canvas.getBoundingClientRect();
  return box.top + box.height * (island ? 0.02 : dive ? 0.155 : 0.262);
}

// Play a sound, if sounds.js is there to. The names are in KINDS there.
function sound(kind, options) {
  if (window.sounds) window.sounds.play(kind, options);
}

// The sound of picking an item up, or of putting it down.
function soundOf(piece, up) {
  if (window.sounds) sound(up ? window.sounds.liftOf(piece) : `put ${window.sounds.madeOf(piece)}`);
}

// A lid or a door, whenever a box has been opened or closed since the last time. Things lying on the ground make no noise.
let heardBox = null;
function soundOfBox() {
  if (openBox === heardBox) return;
  const before = heardBox;
  heardBox = openBox;
  if (openBox) { if (!openBox.hex || openBox.room) sound(openBox.room ? "door" : "open", { after: openBox.unlocked && before !== openBox ? 0.2 : 0 }); }
  else if (!before.hex && pieces.includes(before)) sound("close");
}

// A little splash or puff at a point on the board, if effects.js is there to draw it.
function burst(kind, x, y, colors) {
  const box = canvas.getBoundingClientRect();
  if (window.effects) window.effects.burst(kind, box.left + x * box.width / BOARD_W, box.top + y * box.height / BOARD_H, colors);
}

// The same from an item on the deck, as soon as the boat is in view. "across" and "down" are how far over it, from 0 to 1.
// It remembers the place and not the item, which might be used up or knocked loose in a moment.
function flourish(kind, piece, across = 0.5, down = 0) {
  if (!piece || !onDeck(piece)) return;
  const [x, y] = position(piece);
  flourishes.push([kind, x + across * piece.shape[0].length * CELL, y + down * piece.shape.length * CELL + 4]);
}

// What comes off some things when they are put down in the hold, and how far down them, from 0 to 1.
const LANDINGS = { Water: ["barrel", 0], Grog: ["foam", 0], "Half Pint": ["foam", 0], Stove: ["sparks", 0.35], "Food Sack": ["flour", 0.95], "Grain Sack": ["flour", 0.95] };

// ---------- MEDICINE: dragged off the boat and onto one of the crew ----------

// Whose tile a dragged Medicine is over, if anyone's.
function patient() {
  if (!drag || drag.piece.item.name !== "Medicine" || drag.piece.trader || !drag.at) return null;
  const [x, y] = drag.at;
  return crew.find((person, i) => {
    const box = document.getElementById("party").children[i]?.getBoundingClientRect();
    return box && box.width && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }) || null;
}

function giveMedicine(piece, person) {
  if (!person.hurt) {
    say(`${person.name} isn't hurt. Save it for someone who needs it.`);
    return;
  }
  person.hurt--;
  pieces = pieces.filter(p => p !== piece);
  say(`${person.name} drinks the lot, pulls a terrible face, and feels better.${person.hurt ? " They could do with another." : ""}`);
}

// The board can't draw outside its own edges, so the Medicine gets a little canvas of its own on the way to the crew.
const carried = document.body.appendChild(Object.assign(document.createElement("canvas"), { id: "carried", hidden: true }));
function drawCarried() {
  const box = canvas.getBoundingClientRect(), [x, y] = drag?.at || [];
  carried.hidden = !drag || drag.piece.item.name !== "Medicine" || !drag.at || !ready(sheet) || x > box.left && x < box.right && y > box.top && y < box.bottom;
  const target = patient();
  [...document.getElementById("party").children].forEach((tile, i) => {
    tile.classList.toggle("needs", Boolean(drag && drag.piece.item.name === "Medicine" && !drag.piece.trader && crew[i]?.hurt));
    tile.classList.toggle("over", Boolean(target && crew[i] === target && target.hurt));
  });
  if (carried.hidden) return;
  const picture = pictureOf(looksOf(drag.piece), drag.piece.item.shape, drag.piece.shape), u = box.width / BOARD_W;
  if (carried.picture !== picture) {
    Object.assign(carried, { width: picture.width, height: picture.height, picture });
    carried.getContext("2d").drawImage(picture, 0, 0);
  }
  Object.assign(carried.style, { left: `${x - CELL * u}px`, top: `${y - CELL * u}px`, width: `${2 * CELL * u}px`, height: `${2 * CELL * u}px` });
}

// A flash of light across an item, if it is there to be seen: a coin that has just been put down, or now and then a faint one on a Relic.
function glint(piece, faint = false) {
  if (!window.effects || !pieces.includes(piece) || piece.box && piece.box !== openBox && !packs.includes(piece.box)) return;
  const box = canvas.getBoundingClientRect(), [x, y] = position(piece), look = looksOf(piece), u = box.width / BOARD_W;
  const picture = ready(sheet) && pictureOf(look, piece.item.shape, piece.shape), [wide, high] = [piece.item.shape[0].length + 1, piece.item.shape.length + 1].map(squares => squares * CELL * u);
  window.effects.shineItem(picture, box.left + (x - CELL / 2) * u, box.top + (y - CELL / 2) * u, wide, high, look.at[2] * CELL * SHARPNESS / PICTURE, faint);
}

const TOUCH_SLACK = 10;     // how far a finger can slip during a tap, in points on the screen

// Is this point on one of an item's squares?
function covers(piece, x, y) {
  const [px, py] = position(piece);
  return cells(piece.shape).some(([c, r]) =>
    x >= px + c * CELL && x < px + (c + 1) * CELL && y >= py + r * CELL && y < py + (r + 1) * CELL);
}

// The item under a point, if any. The insides of an open box cover up anything behind them. On an island the hold is out of sight.
function pieceUnder(x, y) {
  const box = overPanel(x, y) ? openBox : packUnder(x, y);
  if (island && !box) return undefined;
  return [...pieces].reverse().find(p => p.box === box && covers(p, x, y));
}

canvas.addEventListener("pointerdown", e => {
  if (e.button !== 0 || drag || phase === "over" || island && island.walking) return;
  const [x, y] = mouse(e);
  if (island && overRoomClose(x, y)) { openBox = null; draw(); return; }
  if (island && !pieceUnder(x, y)) {
    const pack = packUnder(x, y), hex = hexAt(x, y);
    if (overPanel(x, y)) return;
    openBox = null;     // clicking anywhere else closes it
    if (pack) selectCrew(pack.person);
    else if (hex && island.selected && (pileAt(hex) || island.isle && roomAt(hex)) && hexKey(hex) === hexKey(island.places.get(island.selected))) { island.route = null; lookDown(); draw(); }
    else if (hex) chooseHex(hex);
    else draw();
    return;
  }
  if (dive) {
    const find = findAt(x, y);
    if (find) chooseFind(find);
    else if (dive.plan.length) { dive.plan = []; draw(); }     // clicking open water starts again
    return;
  }
  const piece = pieceUnder(x, y);
  if (!piece) {
    if (openBox && !overPanel(x, y)) { openBox = null; draw(); }     // clicking anywhere else closes it
    return;
  }
  if (isFixed(piece)) {
    say(`The ${looksOf(piece).name} is fixed in place now you have sailed.`);
    held = piece;
    canvas.setPointerCapture(e.pointerId);
    draw();
    showTip(piece);
    return;
  }
  const [px, py] = position(piece);
  held = piece;
  // A finger wobbles more than a mouse, so it has to go further before it counts as dragging.
  const slack = e.pointerType === "touch" ? Math.max(8, TOUCH_SLACK * BOARD_W / canvas.offsetWidth) : 8;
  drag = { piece, x, y, gx: x - px, gy: y - py, startX: x, startY: y, slack };
  canvas.setPointerCapture(e.pointerId);
  draw();
});

canvas.addEventListener("pointermove", e => {
  if (!drag) {
    showTip(dive ? null : pieceUnder(...mouse(e)));
    if (island && island.isle) { if (e.pointerType !== "touch") hoverIsle(...mouse(e)); return; }
    canvas.style.cursor = dive && findAt(...mouse(e)) ? "pointer" : "";
    return;
  }
  [drag.x, drag.y] = mouse(e);
  drag.at = [e.clientX, e.clientY];
  if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= drag.slack) { drag.moved = true; soundOf(drag.piece, true); }
  // It bumps across the deck, one square at a time.
  const over = island ? "" : target().join();
  if (drag.moved && over !== drag.over && drag.over !== undefined && cells(drag.piece.shape).some(([c, r]) => inHull(target()[0] + c, target()[1] + r))) sound("shuffle");
  drag.over = over;
  draw();
});

// Lifting a finger counts as leaving too, and then the description has only just appeared.
canvas.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") showTip(null); });

// On a touch screen the description stays until the next tap. A tap on it only closes it, and never presses what is underneath.
document.addEventListener("pointerdown", e => { if (!document.getElementById("tip").contains(e.target)) showTip(null); }, true);
document.getElementById("tip").addEventListener("click", () => showTip(null));

canvas.addEventListener("pointerup", () => {
  const fixed = held;
  held = null;
  if (!drag) {
    if (fixed) { draw(); showTip(fixed); }     // put its box away
    return;
  }
  const { piece } = drag;
  // A tap without dragging shows what the item is, as there is no hovering on a phone.
  if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < drag.slack) {
    drag = held = null;
    if (island) { draw(); showTip(piece); return; }
    if ((piece.item.holds || piece.unlocked) && !piece.trader) { toggleBox(piece); draw(); return; }
    if (piece.item.name === "Chest" && !piece.trader && lockpicker()) { unlock(piece); return; }
    draw();
    showTip(piece);
    return;
  }
  const [col, row] = target();
  const mend = repairTarget(), chest = lockTarget(), into = boxTarget(), person = patient();
  if (person) {
    giveMedicine(piece, person);
  } else if (overSide()) {
    if (!["Parrot", "Ship's Cat"].includes(piece.item.name)) { burst("overboard", drag.x, SIDE_Y + CELL / 2); sound(piece.item.points ? "put coin" : "splash"); }     // those two don't get wet
    throwOver(piece);
  } else if (chest) {
    unlock(chest, piece);
  } else if (into) {
    if (into.spot) putInside(into.box, piece, into.spot);
    if (into.spot) soundOf(piece);
    else sound("nope");
    if (into.spot) { /* it went in */ }
    else if (into.box.rows) say(whyNot(into.box, piece));
    else say(into.box.unlocked && !takes(into.box, piece) ? "Things only come out of a Chest. Nothing goes back in." : takes(into.box, piece) ? `The ${looksOf(piece).name} won't fit there.` : `That can't go in there. The ${looksOf(into.box).name} takes ${holdsWhat(into.box)}.`);
  } else if (island) {
    // It goes back to where it was.
  } else if (mend.length) {
    repair(piece, mend);
  } else if (fits(piece, col, row)) {
    piece.col = col; piece.row = row; piece.box = null;
    soundOf(piece);
    const [kind, down] = LANDINGS[piece.item.name] || [];
    if (kind) burst(kind, HOLD_X + (col + piece.shape[0].length / 2) * CELL, HOLD_Y + (row + down * piece.shape.length) * CELL + 4);
  } else if (phase !== "choose" && piece.col !== null && drag.x > DOCK_X - CELL / 2) {
    unstow(piece);                       // back to the cargo area
    soundOf(piece);
  } else if (cells(piece.shape).some(([c, r]) => inHull(col + c, row + r))) sound("nope");
  // Anywhere else, it returns to where it was.
  if (openBox && openBox.unlocked && !pieces.some(p => p.box === openBox)) {
    pieces = pieces.filter(p => p !== openBox);     // an empty Chest is no use to anyone
    openBox = null;
  }
  drag = held = null;
  draw();
  if (piece.item.counts === "Doubloon") glint(piece);
});

canvas.addEventListener("pointercancel", () => {
  if (!held) return;
  drag = held = null;
  draw();
});

document.getElementById("brew").addEventListener("click", brewGrog);
document.getElementById("drink").addEventListener("click", drinkGrog);
document.getElementById("turn").addEventListener("click", turnHourglass);
document.getElementById("send").addEventListener("click", () => dive ? sendDiver() : sendCrew());
document.getElementById("sail").addEventListener("click", () => {
  if (phase === "crew") startLoading();
  else if (phase === "island") leaveIsland();
  else if (phase === "dive") leaveDive();
  else setSail();
});
document.getElementById("reset").addEventListener("click", reset);
window.addEventListener("resize", () => { drawSpeech(); drawSquawk(); showGain(); });
setInterval(() => { if (!document.hidden) { chatter(); parrotTalk(); if (gain) showGain(); } }, 250);

// A phone's browser bars take up a lot of the screen. Android can hide them from a button. An iPhone only does it for
// games opened from the home screen, so there the button explains how. Opened that way, there is nothing to hide.
function offerFullScreen() {
  const button = document.getElementById("full"), is = query => matchMedia(query).matches;
  if (!button || !is("(pointer: coarse)") || navigator.standalone || is("(display-mode: standalone)") || is("(display-mode: fullscreen)")) return;
  button.hidden = false;
  button.addEventListener("click", () => {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (!document.fullscreenEnabled) { explainFullScreen(); return; }
    document.documentElement.requestFullscreen().then(() => screen.orientation.lock("landscape").catch(() => {}), explainFullScreen);     // not every phone can be turned for you
  });
  document.addEventListener("fullscreenchange", () => { button.textContent = document.fullscreenElement ? "Exit full screen" : "Full screen"; });
}

function explainFullScreen() {
  const tip = document.getElementById("tip");
  tip.hidden = false;
  tip.children[0].textContent = "Playing full screen";
  tip.children[1].textContent = "Tap your browser's Share button, then Add to Home Screen. Open the game from its new icon and the bars are gone. Finish this voyage first, as it won't carry over.";
  Object.assign(tip.style, { left: "27%", top: "20%", bottom: "" });
}
offerFullScreen();
reset();
