// ---------- SETUP ----------

const CELL = 48;                       // size of one square in pixels
const HOLD_X = 24, HOLD_Y = 150;       // top-left of the hold
const DOCK_X = 528, DOCK_Y = 50;       // top-left of the cargo area
const DOCK_COLS = 10.5, DOCK_ROWS = 10; // size of the cargo area in squares
const HEX = 31;                        // size of an island hex, from its middle to a corner
const HEX_COLS = 15, HEX_ROWS = 9;     // the most hexes an island can cover
const ISLAND_X = 175, ISLAND_Y = 91;   // middle of the island's first hex
const OFFER_ROW = 4.5;                 // when trading, your offer goes below this row
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let pieces = [];
let broken = [];                       // smashed hold squares, as [column, row] pairs
let leakAge = {};                      // how many stops each smashed square has gone unrepaired
let crew = [];                         // the crew members on this run
let sailed = [];                       // the names of everyone who has been in the crew on this run
let newcomer = null;                   // someone waiting to join, if you stow their Hammock
let missed = {};                       // stops in a row without each supply
let phase = "crew";                    // "crew" (picking them), "dock" (loading), "choose" (where to go), "stow" (after an event), "trade", "island" or "over"
let offers = [];                       // the two events on offer
let trading = null;                    // what the current trader sells and how, if there is one
let island = null;                     // the island being explored, if any
let keptOffers = null;                 // the events to go back to after opening a Chest
let area = 0;                          // which of the AREAS the ship is in
let areaStops = 0;                     // how many events the ship has visited in this area
let distance = 0;                      // what the stops so far have added to the score multiplier
let stops = 0;                         // how many events the ship has visited
let shipSaved = false;                 // true once someone has saved the ship from sinking
let points = {};                       // points earned so far for each kind of risk
let runs = [...loadRuns(), ...RIVALS.map(run => ({ ...run, rival: true }))].sort((a, b) => b.score - a.score).slice(0, BEST_RUNS);                 // the best voyages so far, best first
let thisRun = null;                    // this voyage's place in the records, once it is over
let warned = false;                    // true once told you are sailing off without supplies
let drag = null;                       // the item being dragged, if any

function reset() {
  drag = null;
  broken = [];
  leakAge = {};
  pieces = [];
  offers = [];
  stops = areaStops = 0;
  area = distance = 0;
  crew = [];
  sailed = [];
  newcomer = null;
  island = null;
  keptOffers = null;
  missed = Object.fromEntries(SUPPLIES.map(name => [name, 0]));
  warned = false;
  shipSaved = false;
  points = { danger: 0, chests: 0, recruits: 0 };
  thisRun = null;
  phase = "crew";
  say(`Choose ${CREW_SIZE} crew for the voyage.`);
  draw();
}

// Add someone to the crew, or take them off again.
function toggleCrew(person) {
  if (crew.includes(person)) crew = crew.filter(p => p !== person);
  else if (crew.length < CREW_SIZE) crew = [...crew, person];
  draw();
}

function startLoading() {
  crew = crew.map(person => ({ ...person, hurt: 0 }));   // hurt = stops left until they recover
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
  if (!pool.length || crew.length >= CREW_MAX || Math.random() * 100 >= chance) return null;
  return { ...pickRandom(pool), hurt: 0 };
}

function join(person) {
  crew = [...crew, person];
  points.recruits += SCORE.recruit;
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

// Put a new item in the cargo area. col and row are null until it is stowed in the hold.
function addCargo(name, trader = false) {
  const item = ITEMS.find(i => i.name === name);
  const piece = { item, shape: item.shape, col: null, row: null, dock: null, trader, locked: false };
  pieces.push(piece);
  unstow(piece);
}

// Move an item to the first free spot in the cargo area.
// When trading, the trader's goods stay in the top half and your offer goes in the bottom half.
function unstow(piece) {
  piece.col = piece.row = null;
  piece.locked = false;
  const top = phase === "trade" && !piece.trader ? OFFER_ROW : 0;
  const bottom = phase === "trade" && piece.trader ? OFFER_ROW - 1 : DOCK_ROWS;
  const sameSide = pieces.filter(p => p !== piece && p.col === null &&
    (phase !== "trade" || p.trader === piece.trader));
  piece.dock = freeSpot(piece, sameSide, top, bottom);
  if (piece.dock) return;

  // Too crowded: lay this side out again, biggest first.
  const area = p => p.shape.length * p.shape[0].length;
  const placed = [];
  [...sameSide, piece].sort((a, b) => area(b) - area(a)).forEach(p => {
    p.dock = freeSpot(p, placed, top, bottom) || [0, top];
    placed.push(p);
  });
}

// The first spot between two rows where an item doesn't touch the others, or null if none.
function freeSpot(piece, others, top, bottom) {
  const w = piece.shape[0].length, h = piece.shape.length;
  for (const gap of [0.5, 0]) {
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
  return HOLD[row]?.[col] === "#";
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
  return pieces.find(p => p !== ignore && p.col !== null &&
    cells(p.shape).some(([c, r]) => p.col + c === col && p.row + r === row));
}

// An item fits if every square it covers is inside the hold, unbroken and empty.
function fits(piece, col, row) {
  return cells(piece.shape).every(([c, r]) =>
    inHull(col + c, row + r) && !isBroken(col + c, row + r) && !pieceAt(col + c, row + r, piece));
}

// The outside squares that are still whole. Inner squares never count, even next to a break.
function outerSquares() {
  return cells(HOLD).filter(([c, r]) => !isBroken(c, r) &&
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
    const intact = cells(HOLD).filter(([c, r]) => !isBroken(c, r));
    return intact.length ? [pickRandom(intact)] : [];
  }
  const whole = outerSquares();
  if (!whole.length) return [];
  return spread(pickRandom(whole), whole, HIT_SIZE + AREAS[area].extraHit);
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
  return spread(covered[0], broken, item.repairs);
}

function repair(piece, section) {
  const before = floodedSquares().length;
  broken = broken.filter(square => !section.includes(square));
  section.forEach(square => { delete leakAge[square]; });
  const saver = whoManages("savesPlanks");      // if someone does, the Planks go back where they were
  if (!saver) pieces = pieces.filter(p => p !== piece);
  const after = floodedSquares().length;
  say((saver ? `${saver.name} makes the repair without using up the ${piece.item.name}.` : `${piece.item.name} used up.`) +
    ` Squares repaired: ${section.length}.` +
    (after === before ? "" : after ? " Some of the water drains away." : " The water drains away."));
}

// Every hold square that is under water, or will be some stops later if nothing is repaired.
// Water starts at a smashed square once it is old enough, then spreads FLOOD_SPREAD squares further
// each stop. It is worked out from the damage each time, so mending a hole also drains its water.
function floodedSquares(later = 0) {
  const age = square => (leakAge[square] || 0) + later;
  const wet = new Set();
  for (let stage = Math.max(0, ...broken.map(age)); stage >= FLOOD_STOPS; stage--) {
    for (let i = 0; i < FLOOD_SPREAD; i++) {
      cells(HOLD).filter(([c, r]) => [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(next => wet.has(String(next))))
        .forEach(square => wet.add(String(square)));
    }
    broken.filter(square => age(square) === stage).forEach(square => wet.add(String(square)));
  }
  return cells(HOLD).filter(square => wet.has(String(square)));
}

// How many stops until the whole hold is under water, if nothing is repaired. 0 means it is now.
function stopsToSink() {
  if (!broken.length) return Infinity;
  let stop = 0;
  while (stop < 99 && floodedSquares(stop).length < cells(HOLD).length) stop++;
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

function names(list) {
  return list.map(p => p.item.name).join(", ");
}

// Break some squares. Returns the items that were sitting on them, now loose.
function damageHull(kinds) {
  kinds.forEach(kind => broken.push(...pickSection(kind)));
  const loose = pieces.filter(p => p.col !== null &&
    cells(p.shape).some(([c, r]) => isBroken(p.col + c, p.row + r)));
  loose.forEach(unstow);
  return loose;
}

// Throw everything in the hold into new places. Anything that no longer fits ends up loose.
function spinHold() {
  const area = p => cells(p.shape).length + (p.item.name === "Hammock" ? 100 : 0);     // hammocks first, then big items
  const stowed = pieces.filter(p => p.col !== null).sort((a, b) => area(b) - area(a));
  let loose = [];
  for (let i = 0; i < 40; i++) {
    stowed.forEach(p => { p.col = p.row = null; });
    loose = stowed.filter(p => {
      const spots = cells(HOLD.map(row => row.replace(/\./g, "#"))).filter(([c, r]) => fits(p, c, r));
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
  const squares = pieces.filter(p => p.col !== null && !p.item.fixed).flatMap(p => cells(p.shape).map(() => p));
  if (!squares.length) return "";
  const taken = pickRandom(squares);
  pieces = pieces.filter(p => p !== taken);
  return taken.item.name;
}

// How many squares of a supply are stowed in the hold.
function supply(name) {
  return pieces.filter(p => p.item.name === name && p.col !== null)
    .reduce((n, p) => n + cells(p.shape).length, 0);
}

// Use up one square of a supply, finishing the smallest one first.
function consume(name) {
  const size = p => cells(p.shape).length;
  const piece = pieces.filter(p => p.item.name === name && p.col !== null)
    .sort((a, b) => size(a) - size(b))[0];
  piece.shape = shrink(piece.shape);
  if (!piece.shape.length) pieces = pieces.filter(p => p !== piece);
}

// Take the last square off a shape, then trim any empty row or column left behind.
function shrink(shape) {
  const [lastC, lastR] = cells(shape).pop();
  const lines = shape.map((line, r) => r === lastR ? line.slice(0, lastC) + "." + line.slice(lastC + 1) : line)
    .filter(line => line.includes("#"));
  const width = Math.max(...lines.map(line => line.lastIndexOf("#") + 1));
  return lines.map(line => line.slice(0, width));
}

// How many squares of each supply the crew use at a given stop.
function hungerAt(stop) {
  return HUNGER.filter(level => level.fromStop <= stop).pop().uses;
}

// The chance, as a percentage, that a cook makes this stop's meal without using up any Food.
function foodSaving(person) {
  return (person.savesFood || 0) / (person.hurt ? 2 : 1);
}

// The crew eat and drink, if they can. Returns what to tell the player.
function feedCrew() {
  const needed = hungerAt(stops);
  const missing = SUPPLIES.filter(name => supply(name) < needed);
  // A cook can only stretch a meal if there is enough Food for one.
  const cook = supply("Food") >= needed && crew.find(person => Math.random() * 100 < foodSaving(person));
  SUPPLIES.filter(name => !(cook && name === "Food")).forEach(name => {
    for (let i = 0; i < needed && supply(name); i++) consume(name);
  });
  SUPPLIES.forEach(name => { missed[name] = missing.includes(name) ? missed[name] + 1 : 0; });
  return (cook ? `${cook.name} makes a meal from scraps, so no Food is used. ` : "") +
    (missing.length ? `The crew went short of ${missing.join(" and ")}. ` : "");
}

// Who can open a Chest right now, if anyone.
function lockpicker() {
  if (!["choose", "stow"].includes(phase) || !aboard("Chest")) return null;
  return crew.find(person => person.picksLocks && !person.hurt) || null;
}

// How to open a Chest, or what is stopping you.
function chestHint() {
  if (lockpicker()) return "Use the button below to open it.";
  const person = crew.find(p => p.picksLocks);
  if (!person) return "Nobody aboard can pick locks.";
  if (person.hurt) return `${person.name} can open it once healed.`;
  return `${person.name} can open it once it is in the hold and you have set sail.`;
}

function openChest() {
  const person = lockpicker();
  if (!person) return;
  if (phase === "choose") keptOffers = offers;    // come back to the same choices afterwards
  phase = "stow";
  useUp("Chest");
  const [fewest, most] = CHEST_ITEMS;
  const found = Array.from({ length: fewest + Math.floor(Math.random() * (most - fewest + 1)) }, () => pickRandom(CHEST_LOOT));
  found.forEach(name => addCargo(name));
  say(`${person.name} picks the lock. Inside: ${found.join(", ")}. Stow what you can before you sail on.`);
  draw();
}

// Mood depends on whether the item they like is in the hold, and whether they are hurt.
function moodOf(person) {
  const pleased = aboard(person.likes);
  if (pleased && !person.hurt) return "Happy";
  return pleased || !person.hurt ? "Content" : "Unhappy";
}

// Warn once if there are supplies to hand but none in the hold. True means "stop, don't sail yet".
function warnSupplies() {
  const missing = SUPPLIES.filter(name => !supply(name) && pieces.some(p => p.item.name === name));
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
  let news = "";
  if (newcomer) {
    news = hasBed ? `${newcomer.name} joins the crew. ` : `${newcomer.name} stays behind. `;
    if (hasBed) join(newcomer);
    newcomer = null;
  }

  const left = pieces.filter(p => p.col === null);
  pieces = pieces.filter(p => p.col !== null);
  say(news + (left.length ? `Left behind: ${names(left)}. ` : "") + nextLeg());
  draw();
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

// How many steps a hex counts as, given what the crew can use. Infinity means no way through.
// Bridging a ravine costs a lot, so routes only do it when there is no other way.
const BRIDGE_COST = 1000;
function stepCost(spot, { hook, planks }) {
  if (!spot) return Infinity;
  if (spot.unseen) return 1;             // the crew assume that ground hidden by fog is clear
  if (spot.ravine && !spot.bridged) return planks ? BRIDGE_COST : Infinity;
  if (spot.rock) return hook ? ROCK_RISK : Infinity;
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
      const steps = here.steps + stepCost(land.get(key), tools);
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
function makeIsland({ rocks, chests, ravine, hidden, cache }) {
  const start = [0, (HEX_ROWS - 1) / 2];
  while (true) {
    const land = new Map();
    const gap = ravine ? makeRavine() : [];
    for (let r = 0; r < HEX_ROWS; r++) {
      for (let c = 0; c < HEX_COLS; c++) {
        const x = (c - (HEX_COLS - 1) / 2) / (HEX_COLS / 2), y = (r - start[1]) / (HEX_ROWS / 2);
        const landing = r === start[1] && c < 2;    // always leave a way ashore
        const inRavine = gap[r] === c;
        if (landing || x * x + y * y < 0.75 + Math.random() * 0.35)
          land.set(hexKey([c, r]), { hex: [c, r], ravine: inRavine, bridged: false,
            rock: !landing && !inRavine && Math.random() < rocks });
      }
    }
    const near = [...explore(land, start).values()].filter(s => s.steps >= 3).sort((a, b) => a.steps - b.steps);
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
    return { land, start, chests: placed };
  }
}

// The chests the crew can see. A Lamp shows hidden ones.
function chestsSeen() {
  return island.chests.filter(chest => !chest.hidden || aboard("Lamp"));
}

// The crew can see the hex they are on and the ones around it, even in fog.
function reveal(hex) {
  [hex, ...neighbours(hex)].forEach(near => {
    const spot = island.land.get(hexKey(near));
    if (spot) spot.unseen = false;
  });
}

// How far along a route the crew get before something the fog was hiding blocks the way.
function walk(route) {
  const tools = { hook: aboard("Hook"), planks: aboard("Planks") };
  const blocked = route.findIndex(hex => {
    if (stepCost({ ...island.land.get(hexKey(hex)), unseen: false }, tools) === Infinity) return true;
    reveal(hex);
    return false;
  });
  return blocked === -1 ? route : route.slice(0, blocked);
}

// Move the rocks around, leaving a way from the boat to every crew member and unopened chest.
function shiftRocks() {
  const { land, start, chests, places, event } = island;
  const keep = new Set([start, [1, start[1]], ...places.values(), ...chests.map(chest => chest.hex)].map(hexKey));
  const spots = [...land.values()].filter(spot => !keep.has(hexKey(spot.hex)));
  const before = spots.map(spot => spot.rock);
  for (let i = 0; i < 100; i++) {
    spots.forEach(spot => { spot.rock = Math.random() < event.island.rocks; });
    const reached = explore(land, start);
    if ([...places.values(), ...chests.map(chest => chest.hex)].every(hex => reached.has(hexKey(hex)))) return;
  }
  spots.forEach((spot, n) => { spot.rock = before[n]; });
}

// The unopened chests a route passes.
function chestsOn(route) {
  return chestsSeen().filter(chest => !chest.open && route.some(hex => hexKey(hex) === hexKey(chest.hex)));
}

function openIsland(event, news) {
  phase = "island";
  const spotter = whoManages("findsCache");
  if (spotter) news += `${spotter.name} spots a cache of supplies! `;
  island = { ...makeIsland({ ...event.island, cache: spotter && CACHE }), event, risk: islandRisk(event), route: null, loot: [],
    places: new Map(), selected: crew.find(person => !person.hurt) || null };
  const last = island.chests[event.island.chests.length - 1];
  last.items = [...last.items, ...bonusItems()];
  if (event.island.fog) {
    island.land.forEach(spot => { spot.unseen = true; });
    reveal(island.start);
  }
  crew.forEach(person => island.places.set(person, island.start));
  say(news + (island.selected
    ? `${titleOf(event)}: Pick a crew member, then a hex to send them to. The longer the route, the bigger the risk.`
    : `${titleOf(event)}: Everyone is hurt. You can still send someone, but getting hurt again would kill them.`));
}

function selectCrew(person) {
  island.selected = person;
  island.route = null;
  draw();
}

// The selected crew member's route to a hex, using what is in the hold. Null if there is none.
function routeTo(hex) {
  const planks = pieces.filter(p => p.item.name === "Planks" && p.col !== null).length;
  const route = findRoute(island.land, island.places.get(island.selected), hex, { hook: aboard("Hook"), planks: planks > 0 });
  return route && route.length && bridgesNeeded(route).length <= planks ? route : null;
}

// The ravine hexes on a route that need Planks laid across them.
function bridgesNeeded(route) {
  return route.map(hex => island.land.get(hexKey(hex))).filter(spot => spot.ravine && !spot.bridged);
}

// Show the route to a hex. Choosing the same hex again sends them, unless it would use up Planks.
function chooseHex(hex) {
  if (!island.selected) return;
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
  let risk = island.risk * MOOD_RISK[moodOf(island.selected)];
  const spot = island.land.get(hexKey(hex));
  if (spot.rock && !spot.unseen) risk *= ROCK_RISK;
  if (aboard("Rope") && hexDistance(hex, island.start) >= FAR_HEXES) risk *= ROPE_RISK;
  return risk;
}

// The chance of getting hurt somewhere along the route, as a percentage. Every hex is its own
// small risk, so one long trip is exactly as risky as the same trip in short hops.
function routeRisk() {
  const safe = island.route.reduce((chance, hex) => chance * (1 - hexRisk(hex) / 100), 1);
  return 100 * (1 - safe);
}

function sendCrew() {
  const { selected: person, places, loot } = island;
  const planned = island.route.length;
  const route = island.route = walk(island.route);
  const danger = routeRisk();
  bridgesNeeded(route).forEach(spot => {
    spot.bridged = true;                 // the bridge stays for the rest of the visit
    useUp("Planks");
  });
  if (Math.random() * 100 < danger) {
    if (person.hurt) {
      crew = crew.filter(p => p !== person);
      places.delete(person);
      say(`${person.name} was already hurt, and does not come back.`);
      if (!crew.length) {
        endVoyage("Lost ashore");
        say(`${person.name} does not come back. There is nobody left to sail the ship.`);
        draw();
        return;
      }
    } else {
      person.hurt = HURT_STOPS;
      places.set(person, island.start);
      say(`${person.name} gets hurt on the way and is carried back to the boat. Recovery takes ${HURT_STOPS} stops, and getting hurt again before then would kill them.`);
    }
    island.selected = crew.find(p => !p.hurt) || null;
  } else {
    places.set(person, route[route.length - 1]);
    const opened = chestsOn(route);
    const earned = opened.reduce((sum, chest) => sum + chestPoints(chest, person), 0);
    points.chests += earned;
    opened.forEach(chest => { chest.open = true; loot.push(...chest.items); });
    const items = opened.flatMap(chest => chest.items);
    say((route.length < planned ? `${person.name} finds rocks in the fog, and stops there.` : `${person.name} makes it safely.`) + (items.length ? ` Found: ${items.join(", ")}. +${earned} points.` : ""));
  }
  island.route = null;
  if (island.event.island.shifts) shiftRocks();
  draw();
}

// Take everything found back to the boat to be stowed.
function leaveIsland() {
  const { event, loot } = island;
  island = null;
  if (loot.length) {
    phase = "stow";
    loot.forEach(name => addCargo(name));
    say(`Brought back: ${loot.join(", ")}. Stow what you can before you sail on.`);
  } else {
    say("You leave with nothing. " + nextLeg(event));
  }
  draw();
}

// ---------- SCORE ----------

// Every kind of points in the score, as [what for, points] pairs.
function scoreParts() {
  const relics = pieces.filter(p => p.item.name === "Relic" && p.col !== null && !p.trader).length;
  return [["Stops made", stops * SCORE.stop], ["Danger faced", points.danger], ["Chests reached", points.chests],
    ["Crew recruited", points.recruits], ["Relics aboard", relics * SCORE.relic]];
}

function multiplier() {
  return 1 + distance;
}

function score() {
  return Math.round(scoreParts().reduce((sum, [, amount]) => sum + amount, 0) * multiplier());
}

// Points for opening an island chest. Going further, or sending someone who is hurt, earns more.
function chestPoints(chest, person) {
  return Math.round(hexDistance(chest.hex, island.start) * island.risk * SCORE.chest * (person.hurt ? SCORE.hurt : 1));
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
  island = null;
  phase = "over";
  thisRun = { score: score(), stops, crew: sailed.join(", "), ending: `${ending} in ${AREAS[area].name.toLowerCase()}` };
  runs = [...runs, thisRun].sort((a, b) => b.score - a.score).slice(0, BEST_RUNS);
  saveRuns();
}

// ---------- TRADING ----------

function openTrade(event, news) {
  phase = "trade";
  trading = event.trade;
  [pickRandom(event.trade.oneOf), ...event.trade.always].forEach(name => addCargo(name, true));
  say(`${news}${titleOf(event)}: Drag goods into your hold, and drag cargo out as your offer. ` +
    (trading.price ? "They only want half as many squares as you take." : "Your offer must be at least as many squares as you take."));
}

// What you would take and what you would give, if the trade closed now.
function deal() {
  const squares = list => list.reduce((n, p) => n + cells(p.shape).length, 0);
  const taking = pieces.filter(p => p.trader && p.col !== null);
  const giving = pieces.filter(p => !p.trader && p.col === null);
  return { taking, giving, cost: Math.ceil(squares(taking) * (trading.price || 1)), paid: squares(giving) };
}

function closeTrade() {
  const { taking, giving, cost, paid } = deal();
  if (paid < cost) {
    say(`Your offer is ${cost - paid} short. Offer more, or put something back.`);
    return;
  }
  if (giving.length && !taking.length) {
    say(`You are offering ${names(giving)} for nothing. Take some goods, or put it back in your hold.`);
    return;
  }
  if (warnSupplies()) return;

  // What's in the hold is yours. Your offer and the unsold goods stay behind.
  pieces = pieces.filter(p => p.col !== null);
  pieces.forEach(p => { p.trader = false; });
  const swapped = taking.length ? `Traded ${names(giving)} for ${names(taking)}. ` : "";
  phase = "stow";
  const curse = taking.length && trading.curse ? sufferCurse() : "";
  const loose = pieces.some(p => p.col === null);
  say(swapped + curse + (loose ? "Stow what you can before you sail on." : nextLeg()));
  draw();
}

// The hidden cost of a cursed trade. Returns what to tell the player.
function sufferCurse() {
  const healthy = crew.filter(person => !person.hurt);
  if (pickRandom(trading.curse) === "hurt" && healthy.length) {
    const victim = pickRandom(healthy);
    victim.hurt = HURT_STOPS;
    return `As she fades away, ${victim.name} falls down hurt, and can't say why. `;
  }
  const loose = damageHull(["cannonball"]);
  return "As she fades away, there is a hole in your hull that wasn't there before. " + (loose.length ? `Knocked loose: ${names(loose)}. ` : "");
}

// Offer two new places, or end the run if the ship has sunk or the crew have starved.
// Returns what to tell the player.
function nextLeg(justVisited) {
  drag = null;
  warned = false;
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
  const fatal = SUPPLIES.filter(name => supply(name) < hungerAt(stops + 1) && missed[name] >= GRACE_STOPS);
  if (fatal.length) {
    endVoyage(`Ran out of ${fatal.join(" and ")}`);
    return `${rescue}${GRACE_STOPS} stops without enough ${fatal.join(" or ")}, and still not enough aboard. The crew are lost to the mist.`;
  }
  phase = "choose";
  pieces.forEach(p => { p.locked = Boolean(p.item.fixed); });
  if (keptOffers) {
    offers = keptOffers;
    keptOffers = null;
    return rescue + "Two shapes on the horizon. Where to?";
  }
  const pool = EVENTS.filter(event => (!justVisited || event.name !== justVisited.name) && event.areas.includes(area + 1));
  const first = pickRandom(pool);
  offers = [first, pickRandom(pool.filter(event => event !== first))].map(giveName);
  return rescue + "Two shapes on the horizon. Where to?";
}

// ---------- AREAS ----------

// The area the ship could sail on to, once it has made enough stops in this one. Null if none.
function nextArea() {
  const next = AREAS[area + 1];
  return next && areaStops >= next.after ? next : null;
}

function missingFor(next) {
  return next.needs.filter(name => !aboard(name));
}

// Sail on to the next area. This doesn't count as a stop.
function travel() {
  const next = nextArea();
  if (phase !== "choose" || !next || missingFor(next).length) return;
  area++;
  areaStops = 0;
  say(`You leave ${AREAS[area - 1].name.toLowerCase()} behind and sail into ${next.name.toLowerCase()}. ${nextLeg()}`);
  draw();
}

// The extra items that come with a find in this area.
function bonusItems() {
  return Array.from({ length: AREAS[area].bonus }, () => pickRandom(BONUS_LOOT));
}

// The chance of getting hurt on each hex of an island in this area, as a percentage.
function islandRisk(event) {
  return event.island.risk * AREAS[area].risk;
}

// A copy of an event with its blanks filled in, such as {ship}. See EVENTS in data.js.
function giveName(event) {
  const words = { ship: `${pickRandom(SHIP_FIRST)} ${pickRandom(SHIP_SECOND)}`, fate: pickRandom(SHIP_FATES), name: pickRandom(event.names || [event.name]) };
  const fill = text => text.replace(/\{(\w+)\}/g, (blank, word) => words[word] || blank);
  return { ...event, title: fill(event.called || event.name), text: fill(event.text) };
}

function titleOf(event) {
  return event.title || event.name;
}

// Is this item stowed in the hold and paid for?
function aboard(name) {
  return pieces.some(p => p.item.name === name && p.col !== null && !p.trader);
}

function useUp(name) {
  const piece = pieces.find(p => p.item.name === name && p.col !== null && !p.trader);
  pieces = pieces.filter(p => p !== piece);
}

function isBoosted(event) {
  return Boolean(event.boost) && event.boost.needs.every(aboard);
}

// The chance that at least one of the crew is lured by sirens, as a percentage.
function lureChance(event) {
  if (isBoosted(event)) return 0;
  return 100 * (1 - crew.reduce((safe, person) => safe * (1 - LURED[moodOf(person)] / 100), 1));
}

function chanceOf(event, outcome) {
  if (event.lure) return outcome.damage ? lureChance(event) : 100 - lureChance(event);
  return isBoosted(event) ? outcome.boosted : outcome.chance;
}

function pickOutcome(event) {
  let roll = Math.random() * event.outcomes.reduce((sum, o) => sum + chanceOf(event, o), 0);
  return event.outcomes.find(o => (roll -= chanceOf(event, o)) < 0);
}

function visit(event) {
  drag = null;
  stops++;
  areaStops++;
  distance += AREAS[area].distance;
  const news = worsenLeaks() + feedCrew();
  crew.forEach(person => { person.hurt = Math.max(0, person.hurt - 1); });
  if (event.island) {
    openIsland(event, news);
    draw();
    return;
  }
  if (event.trade) {
    openTrade(event, news);
    draw();
    return;
  }
  const danger = Math.round(risk(event) * SCORE.danger);
  points.danger += danger;
  const outcome = pickOutcome(event);
  const { text, damage = [] } = outcome;
  const recruit = outcome.recruit ? findRecruit(outcome.recruit) : null;
  const finds = recruit ? (recruit.noHammock ? [] : ["Hammock"]) : outcome.finds ? [...outcome.finds, ...bonusItems()] : [];
  const boost = isBoosted(event) ? event.boost.text + " " : "";
  if (boost && event.boost.uses) useUp(event.boost.uses);
  const brokenBefore = broken.length;
  const loose = damageHull(damage);
  const taken = outcome.grab ? grabItem() : "";
  if (outcome.spin) loose.push(...spinHold());
  finds.forEach(name => addCargo(name));

  let report = `${news}${titleOf(event)}: ${boost}${text}`;
  if (broken.length > brokenBefore) report += ` Squares smashed: ${broken.length - brokenBefore}.`;
  if (taken) report += ` It takes your ${taken}.`;
  if (outcome.spin) report += " Everything in the hold has moved.";
  if (loose.length) report += ` Knocked loose: ${names(loose)}.`;
  if (recruit && recruit.noHammock) {
    join(recruit);
    report += ` One of them, ${recruit.name}, joins your crew. ${abilityOf(recruit)}.`;
  } else if (recruit) {
    newcomer = recruit;
    report += ` One of them, ${recruit.name}, wants to join you. ${abilityOf(recruit)}. Stow their Hammock to take them along.`;
  } else if (finds.length) report += ` Found: ${finds.join(", ")}.`;

  if (danger) report += ` +${danger} points for the danger.`;

  if (loose.length || finds.length || outcome.spin) {
    phase = "stow";
    report += " Stow what you can before you sail on.";
  } else {
    report += " " + nextLeg(event);
  }
  say(report);
  draw();
}

// How likely an event is to damage the ship, as a percentage.
function risk(event) {
  const sum = list => list.reduce((n, o) => n + chanceOf(event, o), 0);
  return Math.round(100 * sum(event.outcomes.filter(o => o.damage)) / sum(event.outcomes));
}

// ---------- DRAWING ----------

function say(text) {
  document.getElementById("message").textContent = text;
}

// Show an item's description next to it, or hide it if there is no item.
function showTip(piece) {
  const tip = document.getElementById("tip");
  tip.hidden = !piece;
  if (!piece) return;
  tip.children[0].textContent = piece.item.name;
  tip.children[1].textContent = [piece.item.text, piece.item.fixed ? "Can't be moved once you set sail." : "",
    piece.item.name === "Chest" ? chestHint() : ""].filter(Boolean).join(" ");
  // Go below items in the top half of the board and above the rest, so it stays on screen.
  const [x, y] = position(piece);
  const percent = (value, whole) => `${100 * value / whole}%`;
  const below = y < canvas.height / 2;
  tip.style.left = percent(Math.min(x, canvas.width * 0.67), canvas.width);
  tip.style.top = below ? percent(y + piece.shape.length * CELL + 8, canvas.height) : "";
  tip.style.bottom = below ? "" : percent(canvas.height - y + 8, canvas.height);
}

// Show the crew to pick from or the two destinations, and set up the main button.
function drawChoices() {
  const box = document.getElementById("choices");
  const sail = document.getElementById("sail");
  const labels = { crew: "Take them aboard", dock: "Set sail", island: "Back to the boat" };
  sail.hidden = phase === "choose" || phase === "over";
  sail.disabled = phase === "crew" && crew.length < CREW_SIZE;
  sail.textContent = labels[phase] || (phase === "trade" && deal().taking.length ? "Trade and sail on" : "Sail on");

  const picking = phase === "crew";
  box.hidden = !picking && phase !== "choose";
  if (box.hidden) { box.shown = null; return; }     // make the cards again next time, as cargo may have changed
  // The way to the next area is a third choice, below the other two.
  const next = picking ? null : nextArea();
  box.className = picking ? "crew" : next ? "three" : "";
  const shown = picking ? CREW : offers;
  if (box.shown !== shown || box.next !== next) {
    box.shown = shown;
    box.next = next;
    box.replaceChildren(...shown.map(picking ? crewCard : eventCard), ...(next ? [areaCard(next)] : []));
  }
  if (picking) CREW.forEach((person, i) => box.children[i].setAttribute("aria-pressed", crew.includes(person)));
}

// Show a tile for each crew member, and the button that sends them ashore. On an island,
// clicking a tile picks who to send.
function drawParty() {
  const party = document.getElementById("party");
  const send = document.getElementById("send");
  const open = document.getElementById("open");
  open.hidden = !lockpicker();
  if (!open.hidden) open.textContent = `${lockpicker().name} opens the Chest`;
  party.hidden = phase === "crew" || !crew.length;
  send.hidden = !island || !island.route;
  if (party.shown !== crew) {
    party.shown = crew;
    party.replaceChildren(...crew.map(person => {
      const button = document.createElement("button");
      ["strong", "span", "span", "span", "em"].forEach(tag => button.appendChild(document.createElement(tag)));
      button.addEventListener("click", () => selectCrew(person));
      return button;
    }));
  }
  crew.forEach((person, i) => {
    const button = party.children[i];
    const state = moodOf(person);
    const health = person.hurt ? `Hurt (${person.hurt} ${person.hurt === 1 ? "stop" : "stops"})` : "Healthy";
    [person.name, `${health}, ${state}`, `Likes: ${person.likes}`, abilityOf(person), person.text]
      .forEach((text, line) => { button.children[line].textContent = text; });
    button.children[1].className = person.hurt ? "hurt" : state === "Happy" ? "happy" : "";
    button.disabled = !island;
    button.setAttribute("aria-pressed", Boolean(island) && person === island.selected);
  });
  const reward = island && island.route ? chestsOn(island.route).reduce((sum, chest) => sum + chestPoints(chest, island.selected), 0) : 0;
  if (island && island.route) send.textContent = `Send ${island.selected.name}: ${Math.round(routeRisk())}% chance of ${island.selected.hurt ? "dying" : "getting hurt"}`
    + (bridgesNeeded(island.route).length ? ", uses up Planks" : "") + (reward ? `, +${reward} points` : "");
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

// Show the score so far, the result at the end, and the leaderboard while picking a crew.
function drawScore() {
  const line = document.getElementById("score");
  const result = document.getElementById("result");
  const best = document.getElementById("best");
  const times = `x${multiplier().toFixed(1)}`;
  const runRow = (run, i) => [`${i + 1}.`, `${run.stops} stops`, run.ending, run.crew, run.score];
  line.hidden = phase === "crew";
  line.textContent = `Score: ${score()}   (distance ${times})`;
  result.hidden = phase !== "over";
  best.hidden = phase !== "crew" || !runs.length;
  if (!best.hidden) best.replaceChildren(heading("h2", "Best voyages"), table(runs.map(runRow)));
  if (!result.hidden) {
    const place = runs.indexOf(thisRun);
    result.replaceChildren(heading("h2", `Final score: ${thisRun.score}` + (place === 0 ? " (your best yet!)" : "")),
      table([...scoreParts().filter(([, amount]) => amount), [`Distance: ${stops} stops`, times]]),
      heading("h3", place === -1 ? "Best voyages" : `Best voyages (this one is number ${place + 1})`),
      table(runs.slice(0, 5).map(runRow), place));
  }
}

function hexCentre([c, r]) {
  return [ISLAND_X + Math.sqrt(3) * HEX * (c + (r % 2) / 2), ISLAND_Y + 1.5 * HEX * r];
}

// The land hex under a point, if any.
function hexAt(x, y) {
  const distance = ({ hex }) => { const [hx, hy] = hexCentre(hex); return Math.hypot(hx - x, hy - y); };
  const nearest = [...island.land.values()].sort((a, b) => distance(a) - distance(b))[0];
  return distance(nearest) < HEX ? nearest.hex : null;
}

function drawIsland() {
  const label = (text, x, y, size, color) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px Georgia`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  };
  ctx.fillStyle = "#e9dfc7";
  ctx.font = "20px Georgia";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`${titleOf(island.event)}   (found: ${island.loot.join(", ") || "nothing yet"})`, HOLD_X, 30);

  const onRoute = new Set((island.route || []).map(hexKey));
  island.land.forEach(({ hex, rock, ravine, bridged, unseen }, key) => {
    const [x, y] = hexCentre(hex);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 3 * i + Math.PI / 6;
      ctx.lineTo(x + (HEX - 1.5) * Math.cos(angle), y + (HEX - 1.5) * Math.sin(angle));
    }
    ctx.fillStyle = onRoute.has(key) ? "#e0b04a" : unseen ? "#93a3a6" : rock ? "#4a5457" : bridged ? "#a9794a" : ravine ? "#0b1214" : "#5f7f56";
    ctx.fill();
  });

  // The boat waits next to the landing hex.
  const [startX, startY] = hexCentre(island.start);
  ctx.fillStyle = "#3b3027";
  ctx.fillRect(HOLD_X, startY - 26, startX - HEX - HOLD_X, 52);
  label("Boat", (HOLD_X + startX - HEX) / 2, startY, 17, "#e9dfc7");

  chestsSeen().forEach(({ hex, open, hidden, cache }) => {
    const [x, y] = hexCentre(hex);
    ctx.fillStyle = open ? "#6b5a4c" : cache ? "#8fc3d9" : hidden ? "#e8d06a" : "#b8653c";
    ctx.fillRect(x - 23, y - 13, 46, 26);
    label(open ? "Empty" : cache ? "Cache" : "Chest", x, y, 13, "#101a1d");
  });

  // Crew are circles with their first letter, spread out in a ring so they don't hide each other.
  crew.forEach((person, i) => {
    const [hx, hy] = hexCentre(island.places.get(person));
    const angle = 2 * Math.PI * i / crew.length - Math.PI / 2;
    const x = hx + 18 * Math.cos(angle), y = hy + 18 * Math.sin(angle);
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, 2 * Math.PI);
    ctx.fillStyle = person.hurt ? "#e0705f" : person === island.selected ? "#ffffff" : "#c9d6d0";
    ctx.fill();
    ctx.strokeStyle = person === island.selected ? "#e0705f" : "#101a1d";
    ctx.lineWidth = person === island.selected ? 3 : 1.5;
    ctx.stroke();
    label(person.name[0], x, y, 13, "#101a1d");
  });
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
  if (person.savesFood) return `Cook: ${foodSaving(person)}% chance to use no Food at a stop`;
  if (person.picksLocks) return person.hurt ? "Can't pick locks while hurt" : "Picks locks";
  if (person.noHammock) return "Doesn't need a Hammock";
  if (person.savesPlanks) return person.hurt ? "Can't save Planks while hurt" : `${person.savesPlanks}% chance a repair uses no Planks`;
  if (person.findsCache) return person.hurt ? "Can't spot caches while hurt" : `${person.findsCache}% chance to spot a supply cache`;
  if (person.savesShip) return person.hurt ? "Can't save the ship while hurt" : `${person.savesShip}% chance to save a sinking ship, once a voyage`;
  return "";
}

function crewCard(person) {
  return card(person.name, person.text, [`Happy with: ${person.likes}`, abilityOf(person)].filter(Boolean).join(". "), () => toggleCrew(person));
}

// The way to the next area. It can't be clicked until everything it needs is aboard.
function areaCard(next) {
  const missing = missingFor(next);
  const button = card(`Sail into ${next.name.toLowerCase()}`, next.text,
    missing.length ? `Locked: you need a ${missing.join(" and a ")} aboard` : "The way is open", travel);
  button.disabled = missing.length > 0;
  return button;
}

function eventCard(event) {
  // Without a Spyglass, the dangers stay hidden.
  const extra = event.trade ? (event.trade.price ? "Everything half price. No questions asked" : "Swap cargo, square for square") : !aboard("Spyglass") ? "You need a Spyglass to see the dangers"
    : event.island ? `Risk ashore: ${islandRisk(event)}% for each hex walked`
    : `Chance of damage: ${risk(event)}%`;

  return card(titleOf(event), event.text, extra, () => visit(event));
}

function position(p) {
  if (drag && drag.piece === p) return [drag.x - drag.gx, drag.y - drag.gy];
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

function drawPiece(p) {
  const [x, y] = position(p);
  const list = cells(p.shape);
  list.forEach(([c, r]) => {
    ctx.fillStyle = p.item.color;
    ctx.fillRect(x + c * CELL, y + r * CELL, CELL, CELL);
  });
  // Outline only the outside edges, so it reads as one object.
  ctx.strokeStyle = "#101a1d";
  ctx.lineWidth = 3;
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
  drawLabel(p);
}

// An item's name, in the middle of its longest row of squares.
function drawLabel(p) {
  const [x, y] = position(p);
  let best = { len: 0 };
  p.shape.forEach((line, r) => {
    const len = line.split("#").length - 1;
    if (len > best.len) best = { len, r, c: line.indexOf("#") };
  });
  ctx.fillStyle = "#101a1d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 17;
  do { ctx.font = `bold ${size--}px Georgia`; }
  while (size > 8 && ctx.measureText(p.item.name).width > best.len * CELL - 8);
  ctx.fillText(p.item.name, x + (best.c + best.len / 2) * CELL, y + (best.r + 0.5) * CELL);
}

function draw() {
  document.body.dataset.area = area;     // style.css changes the background colour to match
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  showTip(null);
  drawChoices();
  drawParty();
  drawScore();
  if (island) { drawIsland(); return; }
  const total = cells(HOLD).length - broken.length;
  const used = pieces.filter(p => p.col !== null).reduce((n, p) => n + cells(p.shape).length, 0);
  ctx.fillStyle = "#e9dfc7";
  ctx.font = "20px Georgia";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`Hold: ${used} of ${total} squares used`, HOLD_X, 30);
  const titles = { crew: `Choose your crew: ${crew.length} of ${CREW_SIZE}`, dock: "Dock", choose: "Where to?", stow: "Cargo to stow", trade: "Trader's goods", over: "The voyage ends" };
  ctx.fillText(titles[phase] + (["crew", "dock"].includes(phase) ? "" : `   (${AREAS[area].name}, ${stops} ${stops === 1 ? "stop" : "stops"} made)`), DOCK_X, 30);

  if (phase === "trade") {
    const { cost, paid } = deal();
    ctx.fillStyle = paid < cost ? "#e0705f" : "#e9dfc7";
    ctx.fillText(`Your offer: ${paid}   Cost: ${cost}`, DOCK_X, DOCK_Y + OFFER_ROW * CELL - 14);
  }

  // Supplies turn red when the next stop will use the last of them.
  ctx.font = "20px Georgia";
  if (phase !== "crew") SUPPLIES.forEach((name, i) => {
    const amount = supply(name), left = GRACE_STOPS - missed[name];
    const needed = hungerAt(stops + 1);
    const note = amount < needed ? `need ${needed}, ${left} ${left === 1 ? "stop" : "stops"} left to find enough` : `${needed} used next stop`;
    ctx.fillStyle = amount > needed ? "#b9c4bd" : "#e0705f";
    ctx.fillText(`${name}: ${amount}   (${note})`, HOLD_X, 60 + i * 28);
  });

  // While there is damage, say how long is left before it floods or sinks the ship.
  const flooded = floodedSquares();
  if (broken.length) {
    const inStops = n => `in ${n} ${n === 1 ? "stop" : "stops"}`;
    const left = stopsToSink();
    const untilFlood = FLOOD_STOPS - Math.max(...broken.map(hole => leakAge[hole] || 0));
    ctx.fillStyle = "#e0705f";
    ctx.fillText(!flooded.length ? `Hull damaged   (floods ${inStops(untilFlood)})`
      : `Flooded: ${flooded.length} of ${cells(HOLD).length}` +
        (phase === "over" ? "" : left ? `   (sinks ${inStops(left)})` : "   (repair it now or sink)"), HOLD_X, 116);
  }

  cells(HOLD).forEach(([c, r]) => {
    const x = HOLD_X + c * CELL, y = HOLD_Y + r * CELL;
    square(x, y, isBroken(c, r) ? "#1d363e" : "#3b3027");
    if (!isBroken(c, r)) return;
    // Older damage gets a brighter, thicker cross.
    const old = leakAge[[c, r]] > 0;
    ctx.strokeStyle = old ? "#ff6a55" : "#a8443c";
    ctx.lineWidth = old ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 14); ctx.lineTo(x + CELL - 14, y + CELL - 14);
    ctx.moveTo(x + CELL - 14, y + 14); ctx.lineTo(x + 14, y + CELL - 14);
    ctx.stroke();
  });

  pieces.forEach(p => { if (!drag || p !== drag.piece) drawPiece(p); });
  flooded.forEach(([c, r]) => drawWater(HOLD_X + c * CELL, HOLD_Y + r * CELL));
  if (flooded.length) pieces.forEach(p => { if (p.col !== null && (!drag || p !== drag.piece)) drawLabel(p); });   // keep names readable

  if (drag) {
    // Yellow squares will be repaired. Green means it fits here, red means it doesn't.
    const mend = repairTarget();
    mend.forEach(([c, r]) => square(HOLD_X + c * CELL, HOLD_Y + r * CELL, "#e0b04a"));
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
  return [(e.clientX - box.left) * canvas.width / box.width,
          (e.clientY - box.top) * canvas.height / box.height];
}

// The item under a point, if any.
function pieceUnder(x, y) {
  return [...pieces].reverse().find(p => {
    const [px, py] = position(p);
    return cells(p.shape).some(([c, r]) =>
      x >= px + c * CELL && x < px + (c + 1) * CELL && y >= py + r * CELL && y < py + (r + 1) * CELL);
  });
}

canvas.addEventListener("pointerdown", e => {
  if (e.button !== 0 || drag || phase === "over") return;
  const [x, y] = mouse(e);
  if (island) {
    const hex = hexAt(x, y);
    if (hex) chooseHex(hex);
    return;
  }
  const piece = pieceUnder(x, y);
  if (!piece) return;
  if (isFixed(piece)) {
    say(`The ${piece.item.name} is fixed in place now you have sailed.`);
    return;
  }
  const [px, py] = position(piece);
  drag = { piece, x, y, gx: x - px, gy: y - py };
  canvas.setPointerCapture(e.pointerId);
  draw();
});

canvas.addEventListener("pointermove", e => {
  if (!drag) {
    showTip(island ? null : pieceUnder(...mouse(e)));
    return;
  }
  [drag.x, drag.y] = mouse(e);
  draw();
});

canvas.addEventListener("pointerleave", () => showTip(null));

canvas.addEventListener("pointerup", () => {
  if (!drag) return;
  const { piece } = drag;
  const [col, row] = target();
  const mend = repairTarget();
  if (mend.length) {
    repair(piece, mend);
  } else if (fits(piece, col, row)) {
    piece.col = col; piece.row = row;
  } else if (phase !== "choose" && piece.col !== null && drag.x > DOCK_X - CELL / 2) {
    unstow(piece);                       // back to the cargo area
  }                                      // anywhere else: it returns to where it was
  drag = null;
  draw();
});

canvas.addEventListener("pointercancel", () => {
  if (!drag) return;
  drag = null;
  draw();
});

document.getElementById("open").addEventListener("click", openChest);
document.getElementById("send").addEventListener("click", sendCrew);
document.getElementById("sail").addEventListener("click", () => {
  if (phase === "crew") startLoading();
  else if (phase === "island") leaveIsland();
  else setSail();
});
document.getElementById("reset").addEventListener("click", reset);
reset();
