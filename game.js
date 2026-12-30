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
let crew = [];                         // the crew members on this run
let missed = {};                       // stops in a row without each supply
let phase = "crew";                    // "crew" (picking them), "dock" (loading), "choose" (where to go), "stow" (after an event), "trade", "island" or "over"
let offers = [];                       // the two events on offer
let island = null;                     // the island being explored, if any
let keptOffers = null;                 // the events to go back to after opening a Chest
let stops = 0;                         // how many events the ship has visited
let warned = false;                    // true once told you are sailing off without supplies
let drag = null;                       // the item being dragged, if any

function reset() {
  drag = null;
  broken = [];
  pieces = [];
  offers = [];
  stops = 0;
  crew = [];
  island = null;
  keptOffers = null;
  missed = Object.fromEntries(SUPPLIES.map(name => [name, 0]));
  warned = false;
  phase = "crew";
  say(`Choose ${CREW_SIZE} crew for the voyage.`);
  draw();
}

// Add someone to the crew, or take them off again.
function toggleCrew(person) {
  if (crew.includes(person)) crew = crew.filter(p => p !== person);
  else if (crew.length < CREW_SIZE) crew.push(person);
  draw();
}

function startLoading() {
  crew = crew.map(person => ({ ...person, hurt: 0 }));   // hurt = stops left until they recover
  phase = "dock";
  crew.forEach(() => addCargo("Hammock"));
  STARTING_CARGO.forEach(name => addCargo(name));
  say("Load up, then set sail. Every crew member needs a Hammock. Anything still on the dock gets left behind.");
  draw();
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
  return spread(pickRandom(whole), whole, HIT_SIZE);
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
  broken = broken.filter(square => !section.includes(square));
  pieces = pieces.filter(p => p !== piece);
  say(`${piece.item.name} used up. Squares repaired: ${section.length}.`);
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

// The crew eat and drink, if they can. Returns what to tell the player.
function feedCrew() {
  const needed = hungerAt(stops);
  const missing = SUPPLIES.filter(name => supply(name) < needed);
  SUPPLIES.forEach(name => {
    for (let i = 0; i < needed && supply(name); i++) consume(name);
    missed[name] = missing.includes(name) ? missed[name] + 1 : 0;
  });
  return missing.length ? `The crew went short of ${missing.join(" and ")}. ` : "";
}

// Who can open a Chest right now, if anyone.
function lockpicker() {
  if (!["choose", "stow"].includes(phase) || !aboard("Chest")) return null;
  return crew.find(person => person.picksLocks && !person.hurt) || null;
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
  if (beds < crew.length) {
    say(`Every crew member needs a Hammock. Stow ${crew.length - beds} more before you sail.`);
    return;
  }
  if (phase === "trade") { closeTrade(); return; }
  if (warnSupplies()) return;

  const left = pieces.filter(p => p.col === null);
  pieces = pieces.filter(p => p.col !== null);
  say((left.length ? `Left behind: ${names(left)}. ` : "") + nextLeg());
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
function makeIsland({ rocks, chests, ravine, hidden }) {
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
    if (hidden) placed.push({ hex: pickRandom(near.filter(s => !spots.includes(s))).hex, items: hidden, open: false, hidden: true });
    return { land, start, chests: placed };
  }
}

// The chests the crew can see. A Lamp shows hidden ones.
function chestsSeen() {
  return island.chests.filter(chest => !chest.hidden || aboard("Lamp"));
}

function openIsland(event, hunger) {
  phase = "island";
  island = { ...makeIsland(event.island), event, risk: event.island.risk, route: null, loot: [],
    places: new Map(), selected: crew.find(person => !person.hurt) || null };
  crew.forEach(person => island.places.set(person, island.start));
  say(hunger + (island.selected
    ? `${event.name}: Pick a crew member, then a hex to send them to. The longer the route, the bigger the risk.`
    : `${event.name}: Everyone is hurt. You can still send someone, but getting hurt again would kill them.`));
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
  if (island.land.get(hexKey(hex)).rock) risk *= ROCK_RISK;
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
  const { selected: person, route, places, loot } = island;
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
        island = null;
        phase = "over";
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
    const opened = chestsSeen().filter(chest => !chest.open && route.some(hex => hexKey(hex) === hexKey(chest.hex)));
    opened.forEach(chest => { chest.open = true; loot.push(...chest.items); });
    const items = opened.flatMap(chest => chest.items);
    say(`${person.name} makes it safely.` + (items.length ? ` In the chest: ${items.join(", ")}.` : ""));
  }
  island.route = null;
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

// ---------- TRADING ----------

function openTrade(event, hunger) {
  phase = "trade";
  [pickRandom(event.trade.oneOf), ...event.trade.always].forEach(name => addCargo(name, true));
  say(`${hunger}${event.name}: Drag goods into your hold, and drag cargo out as your offer. ` +
    "Your offer must be at least as many squares as you take.");
}

// What you would take and what you would give, if the trade closed now.
function deal() {
  const squares = list => list.reduce((n, p) => n + cells(p.shape).length, 0);
  const taking = pieces.filter(p => p.trader && p.col !== null);
  const giving = pieces.filter(p => !p.trader && p.col === null);
  return { taking, giving, cost: squares(taking), paid: squares(giving) };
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
  say((taking.length ? `Traded ${names(giving)} for ${names(taking)}. ` : "") + nextLeg());
  draw();
}

// Offer two new places, or end the run if the crew have starved. Returns what to tell the player.
function nextLeg(justVisited) {
  drag = null;
  warned = false;
  const fatal = SUPPLIES.filter(name => supply(name) < hungerAt(stops + 1) && missed[name] >= GRACE_STOPS);
  if (fatal.length) {
    phase = "over";
    return `${GRACE_STOPS} stops without enough ${fatal.join(" or ")}, and still not enough aboard. The crew are lost to the mist.`;
  }
  phase = "choose";
  pieces.forEach(p => { p.locked = Boolean(p.item.fixed); });
  if (keptOffers) {
    offers = keptOffers;
    keptOffers = null;
    return "Two shapes in the mist. Where to?";
  }
  const pool = EVENTS.filter(event => event !== justVisited);
  const first = pickRandom(pool);
  offers = [first, pickRandom(pool.filter(event => event !== first))];
  return "Two shapes in the mist. Where to?";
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

function chanceOf(event, outcome) {
  return isBoosted(event) ? outcome.boosted : outcome.chance;
}

function pickOutcome(event) {
  let roll = Math.random() * event.outcomes.reduce((sum, o) => sum + chanceOf(event, o), 0);
  return event.outcomes.find(o => (roll -= chanceOf(event, o)) < 0);
}

function visit(event) {
  drag = null;
  stops++;
  const hunger = feedCrew();
  crew.forEach(person => { person.hurt = Math.max(0, person.hurt - 1); });
  if (event.island) {
    openIsland(event, hunger);
    draw();
    return;
  }
  if (event.trade) {
    openTrade(event, hunger);
    draw();
    return;
  }
  const { text, finds = [], damage = [] } = pickOutcome(event);
  const boost = isBoosted(event) ? event.boost.text + " " : "";
  if (boost && event.boost.uses) useUp(event.boost.uses);
  const brokenBefore = broken.length;
  const loose = damageHull(damage);
  finds.forEach(name => addCargo(name));

  let report = `${hunger}${event.name}: ${boost}${text}`;
  if (broken.length > brokenBefore) report += ` Squares smashed: ${broken.length - brokenBefore}.`;
  if (loose.length) report += ` Knocked loose: ${names(loose)}.`;
  if (finds.length) report += ` Found: ${finds.join(", ")}.`;

  if (loose.length || finds.length) {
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
  tip.children[1].textContent = piece.item.text + (piece.item.fixed ? " Can't be moved once you set sail." : "");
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
  box.className = picking ? "crew" : "";
  const shown = picking ? CREW : offers;
  if (box.shown !== shown) {
    box.shown = shown;
    box.replaceChildren(...shown.map(picking ? crewCard : eventCard));
  }
  if (picking) CREW.forEach((person, i) => box.children[i].setAttribute("aria-pressed", crew.includes(person)));
}

// Show the crew to send ashore, and the button that sends them.
function drawParty() {
  const party = document.getElementById("party");
  const send = document.getElementById("send");
  const open = document.getElementById("open");
  open.hidden = !lockpicker();
  if (!open.hidden) open.textContent = `${lockpicker().name} opens the Chest`;
  party.hidden = phase !== "island";
  send.hidden = !island || !island.route;
  if (!island) return;
  if (party.shown !== crew) {
    party.shown = crew;
    party.replaceChildren(...crew.map(person => {
      const button = document.createElement("button");
      button.addEventListener("click", () => selectCrew(person));
      return button;
    }));
  }
  crew.forEach((person, i) => {
    const button = party.children[i];
    button.textContent = `${person.name}: ${person.hurt ? "Hurt" : "Healthy"}, ${moodOf(person)}`;
    button.setAttribute("aria-pressed", person === island.selected);
  });
  if (island.route) send.textContent = `Send ${island.selected.name}: ${Math.round(routeRisk())}% chance of ${island.selected.hurt ? "dying" : "getting hurt"}`
    + (bridgesNeeded(island.route).length ? ", uses up Planks" : "");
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
  ctx.fillText(`${island.event.name}   (found: ${island.loot.join(", ") || "nothing yet"})`, HOLD_X, 30);

  const onRoute = new Set((island.route || []).map(hexKey));
  island.land.forEach(({ hex, rock, ravine, bridged }, key) => {
    const [x, y] = hexCentre(hex);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 3 * i + Math.PI / 6;
      ctx.lineTo(x + (HEX - 1.5) * Math.cos(angle), y + (HEX - 1.5) * Math.sin(angle));
    }
    ctx.fillStyle = onRoute.has(key) ? "#e0b04a" : rock ? "#4a5457" : bridged ? "#a9794a" : ravine ? "#0b1214" : "#5f7f56";
    ctx.fill();
  });

  // The boat waits next to the landing hex.
  const [startX, startY] = hexCentre(island.start);
  ctx.fillStyle = "#3b3027";
  ctx.fillRect(HOLD_X, startY - 26, startX - HEX - HOLD_X, 52);
  label("Boat", (HOLD_X + startX - HEX) / 2, startY, 17, "#e9dfc7");

  chestsSeen().forEach(({ hex, open, hidden }) => {
    const [x, y] = hexCentre(hex);
    ctx.fillStyle = open ? "#6b5a4c" : hidden ? "#e8d06a" : "#b8653c";
    ctx.fillRect(x - 23, y - 13, 46, 26);
    label(open ? "Empty" : "Chest", x, y, 13, "#101a1d");
  });

  // Crew are circles with their first letter, spread out a little so they don't hide each other.
  crew.forEach((person, i) => {
    const [hx, hy] = hexCentre(island.places.get(person));
    const x = hx + (i - 1) * 15, y = hy + (i === 1 ? -14 : 14);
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

function crewCard(person) {
  return card(person.name, person.text, `Happy with: ${person.likes}` + (person.picksLocks ? ". Picks locks" : ""), () => toggleCrew(person));
}

function eventCard(event) {
  // Without a Spyglass, the dangers stay hidden.
  const extra = event.trade ? "Swap cargo, square for square" : !aboard("Spyglass") ? "The mist hides the dangers"
    : event.island ? `Risk ashore: ${event.island.risk}% for each hex walked`
    : `Chance of damage: ${risk(event)}%`;

  return card(event.name, event.text, extra, () => visit(event));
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
  // Put the label in the middle of the longest row of squares.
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
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  showTip(null);
  drawChoices();
  drawParty();
  if (island) { drawIsland(); return; }
  const total = cells(HOLD).length - broken.length;
  const used = pieces.filter(p => p.col !== null).reduce((n, p) => n + cells(p.shape).length, 0);
  ctx.fillStyle = "#e9dfc7";
  ctx.font = "20px Georgia";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`Hold: ${used} of ${total} squares used`, HOLD_X, 30);
  const titles = { crew: `Choose your crew: ${crew.length} of ${CREW_SIZE}`, dock: "Dock", choose: "Where to?", stow: "Cargo to stow", trade: "Trader's goods", over: "The voyage ends" };
  ctx.fillText(titles[phase] + (stops ? `   (stops made: ${stops})` : ""), DOCK_X, 30);

  if (phase === "trade") {
    const { cost, paid } = deal();
    ctx.fillStyle = paid < cost ? "#e0705f" : "#e9dfc7";
    ctx.fillText(`Your offer: ${paid}   Cost: ${cost}`, DOCK_X, DOCK_Y + OFFER_ROW * CELL - 14);
  }

  // One line for each crew member under the boat. Red means hurt, gold means happy.
  ctx.font = "17px Georgia";
  crew.forEach((person, i) => {
    const loading = phase === "crew";
    const state = moodOf(person);
    const health = person.hurt ? `Hurt (${person.hurt} ${person.hurt === 1 ? "stop" : "stops"})` : "Healthy";
    ctx.fillStyle = person.hurt ? "#e0705f" : state === "Happy" && !loading ? "#e0b04a" : "#b9c4bd";
    ctx.fillText(loading ? person.name : `${person.name}: ${health}, ${state}   (likes: ${person.likes})`,
      HOLD_X, HOLD_Y + HOLD.length * CELL + 32 + i * 25);
  });

  // Supplies turn red when the next stop will use the last of them.
  ctx.font = "20px Georgia";
  if (phase !== "crew") SUPPLIES.forEach((name, i) => {
    const amount = supply(name), left = GRACE_STOPS - missed[name];
    const needed = hungerAt(stops + 1);
    const note = amount < needed ? `need ${needed}, ${left} ${left === 1 ? "stop" : "stops"} left to find enough` : `${needed} used next stop`;
    ctx.fillStyle = amount > needed ? "#b9c4bd" : "#e0705f";
    ctx.fillText(`${name}: ${amount}   (${note})`, HOLD_X, 60 + i * 28);
  });

  cells(HOLD).forEach(([c, r]) => {
    const x = HOLD_X + c * CELL, y = HOLD_Y + r * CELL;
    square(x, y, isBroken(c, r) ? "#1d363e" : "#3b3027");
    if (!isBroken(c, r)) return;
    ctx.strokeStyle = "#a8443c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 14); ctx.lineTo(x + CELL - 14, y + CELL - 14);
    ctx.moveTo(x + CELL - 14, y + 14); ctx.lineTo(x + 14, y + CELL - 14);
    ctx.stroke();
  });

  pieces.forEach(p => { if (!drag || p !== drag.piece) drawPiece(p); });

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
