// Automatic checks for the game. Open checks.html to run them.
// Each check returns true if all is well, or a message saying what is wrong.

const results = [];
let section = "";

function check(name, test) {
  let problem = "";
  try {
    const answer = test();
    if (answer !== true) problem = typeof answer === "string" ? answer : "This did not do what it should.";
  } catch (error) {
    problem = `Crashed: ${error.message}`;
  }
  results.push({ section, name, problem });
}

// Turn a list of problems into a check's answer.
function noneOf(problems) {
  return problems.length === 0 || problems.join("; ");
}

function repeated(list) {
  return [...new Set(list.filter((value, i) => list.indexOf(value) !== i))];
}

// ---------- HELPERS FOR PLAYING THE GAME ----------

// Play without drawing anything. Drawing is slow, so this is for doing something hundreds of times where the picture doesn't matter.
function unseen(action) {
  const real = draw;
  draw = () => {};
  try { return action(); } finally { draw = real; }
}

// Use the same "random" numbers every time, so a check doesn't pass one day and fail the next.
const realRandom = Math.random;
function restartRandom() {
  let seed = 12345;
  Math.random = () => {
    // A well-known recipe called mulberry32. Simpler ones repeat too soon to test chances with.
    seed = (seed + 0x6D2B79F5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), seed | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

// Do something while every random roll comes out the same. 0 is the worst luck ashore, 0.999 the best.
function withRoll(roll, action) {
  const before = Math.random;
  Math.random = () => roll;
  try { action(); } finally { Math.random = before; }
}

const message = () => document.getElementById("message").textContent;
const press = id => document.getElementById(id).click();
const cardNotes = () => [...document.querySelectorAll("#choices em")].map(em => em.textContent);
const isHammock = piece => piece.item.name === "Hammock";
const isNamed = (piece, name) => piece.item.name === name || (name === "Food" && FOODS.some(food => food.name === piece.item.name));     // "Food" is any kind that isn't raw
const isSupply = piece => SUPPLIES.some(name => isNamed(piece, name));
const squaresIn = piece => cells(piece.shape).length;

// Made-up stops, so these checks don't depend on what is in EVENTS.
const stopWith = outcome => ({ name: "Test stop", text: "", outcomes: [{ chance: 100, text: "Done.", ...outcome }] });
const quietStop = stopWith({});

// Is this waiting to be stowed? It can be loose, or in the pack of someone who has just come back from an island.
const isWaiting = piece => piece.col === null || Boolean(piece.box && piece.box.rows);

// Put a loose item in the first place it fits.
function stow(piece) {
  for (let row = 0; row < hold.length && isWaiting(piece); row++) {
    for (let col = 0; col < hold[row].length && isWaiting(piece); col++) {
      if (fits(piece, col, row)) Object.assign(piece, { col, row, box: null });
    }
  }
}

// What is in everybody's packs and on the ground, by name.
const foundAshore = () => pieces.filter(p => p.box && p.box.rows).map(p => p.item.name);
// Give everyone far more room than they could need.
const roomyPacks = () => packs.forEach(pack => { pack.rows = Array(6).fill("########"); pack.item.grid = [8, 6]; });

// Stow hammocks first, then supplies, then everything else.
function stowAll() {
  const rank = piece => isHammock(piece) ? 0 : isSupply(piece) ? 1 : 2;
  [...pieces].sort((a, b) => rank(a) - rank(b)).forEach(stow);
}

function loadedDock() {
  reset();
  CREW.slice(0, CREW_SIZE).forEach(toggleCrew);
  startLoading();
}

function carry(...names) {
  names.forEach(name => {
    addCargo(name === "Food" ? "Salt Pork" : name);     // always the same one, so the amounts are known
    const piece = pieces[pieces.length - 1];
    stow(piece);
    if (piece.col === null) throw new Error(`no room in the hold for ${name}`);
  });
}

// Set sail with hammocks, one of each supply and the named items. The crew have no favourite item
// and no abilities that rely on luck, so that every check knows what to expect.
const noLuck = { savesFood: 0, savesPlanks: 0, findsCache: false, savesShip: 0 };
function sailWith(...names) {
  loadedDock();
  pieces = pieces.filter(isHammock);
  stowAll();
  carry(...SUPPLIES, ...names);
  crew.forEach(person => { Object.assign(person, noLuck, { likes: "nothing" }); });
  setSail();
}

function remove(name) {
  pieces = pieces.filter(p => !isNamed(p, name));
}

function pointer(type, x, y) {
  const box = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new PointerEvent(type, { button: 0, pointerId: 1,
    clientX: box.left + x * box.width / BOARD_W, clientY: box.top + y * box.height / BOARD_H }));
}

// Click or drag an item with the real controls. Only real pointers can be captured, so that part is skipped.
function withoutCapture(action) {
  const capture = canvas.setPointerCapture;
  canvas.setPointerCapture = () => {};
  try { action(); } finally { canvas.setPointerCapture = capture; }
}
const tap = piece => withoutCapture(() => { const at = pointOn(piece); pointer("pointerdown", ...at); pointer("pointerup", ...at); });
const dragOnto = (piece, to) => withoutCapture(() => { pointer("pointerdown", ...pointOn(piece)); pointer("pointermove", ...to); pointer("pointerup", ...to); });

// Do something while every Chest holds one thing.
function withLoot(name, action) {
  const usual = chestFinds;
  chestFinds = () => [name];
  try { action(); } finally { chestFinds = usual; }
}

// A point inside the first square of an item.
function pointOn(piece) {
  const [x, y] = position(piece);
  const [c, r] = cells(piece.shape)[0];
  return [x + (c + 0.5) * CELL, y + (r + 0.5) * CELL];
}

// Use up any Planks in the hold on the oldest damage.
function mendHull() {
  const age = square => leakAge[square] || 0;
  const timber = () => pieces.find(p => p.item.repairs && inHold(p) && !p.trader);
  while (broken.length && timber()) {
    const oldest = [...broken].sort((a, b) => age(b) - age(a))[0];
    const planks = timber();
    repair(planks, spread(oldest, broken, squaresIn(planks)));
  }
}

// The part of the happiness bar at a number.
function crewLevelAt(number) {
  return CHEER_LEVELS.filter(level => number >= level.from).pop();
}

// Make some stops where nothing happens and nobody goes hungry.
function drift(count) {
  for (let i = 0; i < count; i++) {
    SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
    visit(quietStop);
  }
}

// Drag an item so that its top-left corner lands on a hold square.
function dragTo(piece, col, row) {
  const [x, y] = position(piece);
  const [startX, startY] = pointOn(piece);
  const endX = HOLD_X + col * CELL + startX - x, endY = HOLD_Y + row * CELL + startY - y;
  pointer("pointerdown", startX, startY);
  pointer("pointermove", endX, endY);
  pointer("pointerup", endX, endY);
}

function overlapping(list) {
  return list.some((a, i) => list.slice(i + 1).some(b =>
    a.dock[0] < b.dock[0] + b.shape[0].length && b.dock[0] < a.dock[0] + a.shape[0].length &&
    a.dock[1] < b.dock[1] + b.shape.length && b.dock[1] < a.dock[1] + a.shape.length));
}

// Is everything in the hold inside the hull, off the broken squares and not overlapping?
function holdIsLegal() {
  const inside = pieces.filter(p => p.box);
  if (inside.some(p => !(p.box.rows ? p.box.person ? packs.includes(p.box) : island && island.piles.includes(p.box) : pieces.includes(p.box)) || !fitsInside(p.box, p, p.col, p.row))) return false;
  const taken = pieces.filter(onDeck)
    .flatMap(p => cells(p.shape).map(([c, r]) => [p.col + c, p.row + r]));
  return taken.every(([c, r]) => inHull(c, r) && !isBroken(c, r)) && !repeated(taken.map(String)).length;
}

// An island that is one straight path of hexes, with rocks or ravines at the given columns.
function straightIsland(special = {}) {
  island.land = new Map();
  for (let c = 0; c < HEX_COLS; c++) {
    island.land.set(hexKey([c, 4]), { hex: [c, 4], rock: false, ravine: false, bridged: false, ...special[c] });
  }
  island.risk = 2;
  island.fire = island.perch = null;
  island.route = null;
  island.chests = [{ hex: [12, 4], items: [SUPPLIES[0]], open: false }];
  crew.forEach(person => island.places.set(person, island.start));
  island.selected = crew[0];
}

function landWith(...names) {
  sailWith(...names);
  visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [[SUPPLIES[0]]] } });
}

function send(person, hex, roll) {
  island.selected = person;
  island.route = routeTo(hex);
  withRoll(roll, sendCrew);
}

// Keep the voyages played here off your real leaderboard.
// Doubloons turn up at random, which would upset the checks that count what is found, so they only do in the checks about them.
const realCoin = loadErrors ? null : strayCoin, realCrab = loadErrors ? null : crabAboard, realLate = loadErrors ? null : lateFind;     // the same goes for Crabs, and for what only turns up late
if (!loadErrors) {
  strayCoin = () => [];
  crabAboard = () => "";
  lateFind = () => [];
  saveRuns = () => {};
  runs = [];
}

// ---------- THE CHECKS ----------

function checkData() {
  const itemNames = [...ITEMS.map(item => item.name), "Relic", ...Object.keys(KINDS)];
  const unknown = (names, where) => names.filter(name => !itemNames.includes(name)).map(name => `${where} uses "${name}", which is not in ITEMS`);
  const total = (event, key) => event.outcomes.reduce((sum, o) => sum + o[key], 0);
  const withOutcomes = EVENTS.filter(event => event.outcomes && !event.lure);

  section = "Your lists in data.js";
  check("Every row of the hold is the same length", () => HOLD.every(row => row.length === HOLD[0].length));
  check("Every item has its own name, a colour and a description", () => noneOf([
    ...repeated(itemNames).map(name => `${name} is listed twice`),
    ...ITEMS.filter(item => !item.name || !item.color || !item.text).map(item => `${item.name} is missing something`)]));
  check("Every item's shape is made of equal rows of # and .", () => noneOf(ITEMS.filter(({ shape }) =>
    !shape.join("").includes("#") || shape.some(row => row.length !== shape[0].length || /[^#.]/.test(row)))
    .map(item => `${item.name} has a bad shape`)));
  check("Every item is in one piece, and fits in an empty hold", () => noneOf(ITEMS.filter(({ shape }) => {
    const all = cells(shape), joined = [all[0]];
    for (const [c, r] of joined) all.forEach(square => {
      if (!joined.includes(square) && Math.abs(square[0] - c) + Math.abs(square[1] - r) === 1 || !joined.includes(square) && Math.max(Math.abs(square[0] - c), Math.abs(square[1] - r)) === 1) joined.push(square);     // corners may touch, like the tail of a fish
    });
    return joined.length !== all.length || !cells(HOLD.map(row => row.replace(/\./g, "#"))).some(([col, row]) => all.every(([c, r]) => inHull(col + c, row + r)));
  }).map(item => item.name)));
  check("Items with special rules in game.js still exist", () =>
    noneOf(unknown(["Food", "Hammock", "Planks", "Hook", "Rope", "Spyglass", "Lamp", "Chest", "Lockpick", "Stove", "Hops", "Single Hop", "Cask", "Grog", "Half Pint", "Pump", "Parrot", "Drowned Idol", "Hollow Compass", "Black Pearl", "Tide Tablet", "Whispering Bell"], "game.js")));
  check("The grown hold covers all of the old one, and adds a few squares", () => GROWN_HOLD.length === HOLD.length && GROWN_HOLD.every(row => row.length === HOLD[0].length) &&
    cells(HOLD).every(([c, r]) => GROWN_HOLD[r][c] === "#") && cells(GROWN_HOLD).length > cells(HOLD).length);
  check("Every Relic has a shape that no other Relic has", () => noneOf(RELICS.filter(({ shape }) =>
    cells(shape).length > 6 || RELICS.filter(relic => relic.shape.join() === shape.join()).length > 1).map(relic => relic.name)));
  check("Every item has a picture of its own", () => {
    const looks = [RELIC_LOOK, ...ITEMS.flatMap(item => item.qualities || (item.cooked && item.cookedPicture !== item.picture ? [item, { name: item.cooked, picture: item.cookedPicture }] : [item]))];
    return noneOf(looks.filter(({ picture, crate }) => !(picture >= 0 && picture < 104) || looks.filter(other => other.picture === picture && !other.crate === !crate).length > 1).map(({ name }) => name));
  });
  check("Every item's picture lies over its squares in the hold", () => {
    const all = ITEMS.flatMap(item => [...(item.qualities || [item]), ...(item.cooked ? [{ name: item.cooked, at: item.cookedAt }] : [])].map(({ name, at }) => ({ name, at, shape: item.shape, wide: item.wide || 1 })));
    return noneOf(all.filter(({ at, shape, wide }) => {
      if (!at || at.length !== 4) return true;
      const [left, top, width, height] = at, middle = [left + width / 2, top + height / 2];     // the empty edges mean it is always bigger than the shape
      return width < shape[0].length || height < shape.length || width / wide / height > 1.7 || height * wide / width > 1.7
        || Math.abs(middle[0] - shape[0].length / 2) > 0.5 || Math.abs(middle[1] - shape.length / 2) > 0.5;
    }).map(({ name }) => name));
  });
  check("Used-up squares are cut out of an item's picture", () => {
    // The browser won't let a page read back pictures from a file, so this watches what gets rubbed out instead.
    const water = ITEMS.find(item => item.name === "Water"), pen = CanvasRenderingContext2D.prototype, realClear = pen.clearRect;
    const cleared = [];
    pen.clearRect = function (...box) { cleared.push(box.join()); return realClear.apply(this, box); };
    try {
      cutouts.clear();
      const whole = pictureOf(water, water.shape, water.shape);
      if (cleared.length) return "a whole one should not be cut";
      const left = shrink(water.shape), less = pictureOf(water, water.shape, left), kept = cells(left).map(String);
      if (whole === less || whole.width !== less.width) return "it still shows the whole picture";
      return cells(water.shape).every(([c, r]) => cleared.includes([c, r, 1, 1].join()) !== kept.includes(String([c, r]))) || "the wrong squares were cut out";
    } finally { pen.clearRect = realClear; }
  });
  check("Using an item up takes one square off it at a time, and never moves the rest", () => noneOf(ITEMS.filter(({ shape }) => {
    for (let left = cells(shape); left.length; left = left.slice(0, -1)) {
      if (cells(shape).join(" ") !== left.join(" ")) return true;
      shape = shrink(shape);
    }
    return shape.length > 0;
  }).map(item => item.name)));
  check("Everything the Cask makes is the same shape as what it was made from, because it takes its place in the hold", () =>
    noneOf(BREWS.filter(({ from, makes }) => ITEMS.find(item => item.name === makes).shape.join() !== ITEMS.find(item => item.name === from).shape.join()).map(brew => brew.makes)));
  check("Items with qualities have no more than one for each area, all with names and colours", () => noneOf(ITEMS.filter(({ qualities }) =>
    qualities && (qualities.length < 2 || qualities.length > AREAS.length || qualities.some(q => !q.name || !q.color || q.text === undefined))).map(item => item.name)));
  check("Starting cargo, supplies and favourites are all real items", () => noneOf([
    ...unknown(STARTING_CARGO, "STARTING_CARGO"), ...unknown(SUPPLIES, "SUPPLIES"), ...unknown(CHEST_LOOT.map(({ name }) => name), "CHEST_LOOT"), ...unknown(CRATES.flatMap(crate => crate.from.map(({ name }) => name)), "CRATES"), ...unknown(CACHE, "CACHE"), ...unknown(FIELDS.flatMap(field => field.gives.flatMap(({ finds }) => finds)), "FIELDS"),
    ...CREW.flatMap(person => unknown([person.likes], person.name))]));
  check("There is some of every supply on the dock", () =>
    noneOf(SUPPLIES.filter(name => !STARTING_CARGO.includes(name)).map(name => `no ${name} in STARTING_CARGO`)));
  check("There are enough crew to choose from, each with their own name", () =>
    CREW.length >= CREW_SIZE && noneOf(repeated(CREW.map(person => person.name)).map(name => `${name} is listed twice`)));
  check("Crew ability chances are from 0 to 100", () => noneOf(CREW.flatMap(person => Object.keys(noLuck)
    .filter(ability => person[ability] !== undefined && !(person[ability] >= 0 && person[ability] <= 100))
    .map(ability => `${person.name}'s ${ability} is ${person[ability]}`))));
  check("Every area has at least three events, and needs real items", () => noneOf([
    ...AREAS.filter((_, i) => EVENTS.filter(event => (event.areas || []).includes(i + 1)).length < 3).map(a => `${a.name} has too few events`),
    ...EVENTS.filter(event => !event.areas || !event.areas.length || event.areas.some(n => !AREAS[n - 1])).map(event => `${event.name} is in an area that doesn't exist`),
    ...AREAS.flatMap(a => unknown(a.needs, a.name)), ...unknown(BONUS_LOOT, "BONUS_LOOT")]));
  check("Every place and ship has a name, with no blanks left in it", () => noneOf(EVENTS.filter(event => {
    const { title, text } = giveName(event);
    return !title || /[{}]/.test(title + text) || (event.called || "").includes("{name}") !== Boolean(event.names && event.names.length);
  }).map(event => `${event.name} is missing its names`)));
  check("Recruiting settings are sensible", () => CREW_MAX >= CREW_SIZE && noneOf(withOutcomes.flatMap(event => event.outcomes
    .filter(o => o.recruit !== undefined && !(o.recruit >= 0 && o.recruit <= 100)).map(o => `${event.name} has a recruit chance of ${o.recruit}`))));
  check("There are at least three events, each with its own name", () =>
    EVENTS.length >= 3 && noneOf(repeated(EVENTS.map(event => event.name)).map(name => `${name} is listed twice`)));
  check("Every event has outcomes, an island, a dive, a trade or a port, and only one of them", () => noneOf(EVENTS
    .filter(event => [event.outcomes, event.island, event.trade, event.dive, event.port].filter(Boolean).length !== 1).map(event => event.name)));
  check("Everything events give, sell or need is a real item", () => noneOf(EVENTS.flatMap(event => unknown([
    ...(event.outcomes || []).flatMap(o => [...(o.finds || []), ...(o.sure ? [o.sure] : []), ...Object.keys(o.loses || {})]), ...(event.island ? [...(event.island.hidden || []), ...(event.island.pickups || []), ...Object.keys(event.island.sometimes || {}), ...(event.island.washedUp ? ["Loose Planks"] : [])] : []),
    ...(event.dive ? [...event.dive.loot, event.dive.hidden, event.dive.strange, ...(event.dive.lying || [])].filter(Boolean) : []), ...(event.without ? [event.without] : []),
    ...(event.trade ? [...event.trade.oneOf, ...event.trade.always] : []),
    ...(event.boost ? [...event.boost.needs, ...(event.boost.uses ? [event.boost.uses] : [])] : [])], event.name))));
  check("Chances add up to 100 in every event", () => noneOf([
    ...withOutcomes.filter(event => total(event, "chance") !== 100).map(event => `${event.name} adds up to ${total(event, "chance")}`),
    ...withOutcomes.filter(event => event.without && total(event, "unarmed") !== 100).map(event => `${event.name} adds up to ${total(event, "unarmed")} without a ${event.without}`),
    ...withOutcomes.filter(event => event.boost && total(event, "boosted") !== 100)
      .map(event => `${event.name} adds up to ${total(event, "boosted")} when boosted`)]));
  check("Hunger starts at stop 1 and goes in order", () => HUNGER[0].fromStop === 1 &&
    HUNGER.every((level, i) => level.uses >= 1 && (!i || level.fromStop > HUNGER[i - 1].fromStop)));
  check("FLOOD_STOPS and FLOOD_SPREAD are whole numbers, 1 or more", () => [FLOOD_STOPS, FLOOD_SPREAD].every(n => Number.isInteger(n) && n >= 1));
  check("Damage is always \"collision\" or \"cannonball\"", () => noneOf(withOutcomes.flatMap(event => event.outcomes
    .flatMap(o => o.damage || []).filter(kind => !["collision", "cannonball"].includes(kind)).map(kind => `${event.name} has "${kind}"`))));
  check("Island settings are sensible", () => noneOf(EVENTS.filter(event => event.island).flatMap(({ name, island: { risk, rocks, chests, ravine } }) => [
    ...(rocks >= 0 && rocks <= 0.4 ? [] : [`${name}: rocks should be from 0 to 0.4, or a map may be impossible to make`]),
    ...(risk >= 0 && risk <= 30 ? [] : [`${name}: risk should be from 0 to 30`]),
    ...(chests.length >= (ravine ? 2 : 1) ? [] : [`${name}: needs more chests`]),
    ...chests.filter(spot => !["Chest", "Crate", ...CRATES.map(crate => crate.name)].includes(spot)).map(spot => `${name}: there is no "${spot}"`)])));
  check("Every island has one or two locked Chests, and crates in the other places, with food in the nearest", () => noneOf(EVENTS.filter(event => event.island).filter(({ island: { chests, hidden = [] } }) =>
    ![1, 2].includes([...chests, ...hidden].filter(spot => spot === "Chest").length) || chests[0] !== "Food crate" || CRATES.some(crate => !CONTAINERS[crate.look])).map(event => event.name)));
}

function checkHold() {
  section = "Packing the hold";
  check("Items on the dock don't overlap", () => { loadedDock(); return !overlapping(pieces); });
  check("An item can be dragged into the hold and back out", () => {
    loadedDock();
    const piece = pieces.find(isHammock);
    stow(piece);
    const { col, row } = piece;
    unstow(piece);
    dragTo(piece, col, row);
    const stowed = piece.col === col && piece.row === row;
    dragTo(piece, (DOCK_X - HOLD_X) / CELL + 3, 1);
    return stowed && piece.col === null;
  });
  check("Items can't overlap or hang over the side", () => {
    loadedDock();
    const [first, second] = pieces.filter(isHammock);
    stow(first);
    dragTo(second, first.col, first.row);
    const blocked = second.col === null;
    dragTo(second, 2, -1);
    return blocked && second.col === null;
  });
  check("Tapping an item shows its description and leaves it where it was", () => {
    loadedDock();
    const piece = pieces[0], tip = document.getElementById("tip"), before = String(piece.dock);
    ["pointerdown", "pointerup"].forEach(type => pointer(type, ...pointOn(piece)));
    return !drag && !tip.hidden && tip.textContent.includes(piece.item.text) && piece.col === null && String(piece.dock) === before;
  });
  check("On a touch screen, lifting the finger leaves the description there, and a wobbly tap is still a tap", () => {
    sailWith("Rope");
    const rope = pieces.find(p => p.item.name === "Rope"), tip = document.getElementById("tip"), was = [rope.col, rope.row], box = canvas.getBoundingClientRect(), [x, y] = pointOn(rope);
    const touch = (type, slip) => canvas.dispatchEvent(new PointerEvent(type, { button: 0, pointerId: 1, pointerType: "touch", bubbles: true, clientX: box.left + x * box.width / BOARD_W + slip, clientY: box.top + y * box.height / BOARD_H }));
    touch("pointerdown", 0); touch("pointermove", 8); touch("pointerup", 8); touch("pointerleave", 8);
    if (tip.hidden || !tip.textContent.includes("Rope") || [rope.col, rope.row].join() !== was.join()) return "the description went away";
    tip.click();
    if (!tip.hidden) return "tapping it should close it";
    touch("pointerdown", 0); touch("pointerup", 0); touch("pointerleave", 0);
    document.getElementById("message").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    if (!tip.hidden) return "tapping somewhere else should close it";
    touch("pointerdown", 0); touch("pointermove", 3 * CELL); touch("pointerup", 3 * CELL);
    return tip.hidden || "a drag should not show it";
  });
  check("The top of the page shows each supply, and how much the next stop will use", () => {
    sailWith();
    draw();
    const shown = [...document.querySelectorAll("#supplies > span")];
    const right = SUPPLIES.every((name, i) => shown[i].textContent.includes(`${supply(name)} `) && shown[i].textContent.includes(`${hungerAt(1)})`) && shown[i].title.includes(name));
    remove(SUPPLIES[0]);
    draw();
    const worried = document.querySelector("#supplies span").className === "low";
    return right && worried;
  });
  check("Hovering over an item shows its description", () => {
    loadedDock();
    const tip = document.getElementById("tip");
    return noneOf(pieces.filter(piece => {
      pointer("pointermove", ...pointOn(piece));
      return tip.hidden || !tip.textContent.includes(piece.item.text);
    }).map(piece => piece.item.name));
  });
}

function checkDamage() {
  section = "Damage and repairs";
  check("A collision breaks one section of the outside edge", () => {
    for (let i = 0; i < 200; i++) {
      sailWith();
      const edge = outerSquares().map(String);
      damageHull(["collision"]);
      const touching = ([c, r], [i, j]) => Math.abs(c - i) <= 1 && Math.abs(r - j) <= 1;
      const joined = [broken[0]];
      broken.forEach(() => broken.forEach(b => { if (!joined.includes(b) && joined.some(a => touching(a, b))) joined.push(b); }));
      if (broken.length < 1 || broken.length > HIT_SIZE) return `broke ${broken.length} squares`;
      if (!broken.every(b => edge.includes(String(b)))) return "broke a square that isn't on the edge";
      if (joined.length !== broken.length) return "broke squares that aren't touching";
    }
    return true;
  });
  check("A cannonball breaks one square, sometimes in the middle", () => {
    let middle = false;
    for (let i = 0; i < 200; i++) {
      sailWith();
      const edge = outerSquares().map(String);
      damageHull(["cannonball"]);
      if (broken.length !== 1) return `broke ${broken.length} squares`;
      if (!edge.includes(String(broken[0]))) middle = true;
    }
    return middle;
  });
  check("Only items on broken squares come loose", () => {
    for (let i = 0; i < 100; i++) {
      sailWith();
      const before = pieces.map(p => ({ p, col: p.col, row: p.row }));
      const loose = damageHull(["collision", "cannonball"]);
      const hit = before.filter(({ p, col, row }) => cells(p.shape).some(([c, r]) => isBroken(col + c, row + r))).map(({ p }) => p);
      if (hit.length !== loose.length || !hit.every(p => loose.includes(p) && p.col === null) || !holdIsLegal()) return false;
    }
    return true;
  });
  check("Planks lose one square for each square they mend, and stay where they were", () => {
    for (const size of [1, 4, 8, 10]) {
      sailWith("Planks");
      const planks = pieces.find(p => p.item.name === "Planks"), full = squaresIn(planks), place = [planks.col, planks.row].join();
      const edge = outerSquares().filter(([c, r]) => pieceAt(c, r) !== planks);
      broken = spread(edge[0], edge, size);
      pieces = pieces.filter(p => p === planks || isHammock(p));
      const holes = broken.length, mended = Math.min(holes, full);
      dragTo(planks, ...broken[0]);
      if (broken.length !== holes - mended) return `mended ${holes - broken.length} of ${holes}`;
      if (mended === full ? pieces.includes(planks) : squaresIn(planks) !== full - mended || [planks.col, planks.row].join() !== place) return `used the wrong amount to mend ${mended}`;
    }
    return true;
  });
  check("Planks dragged onto damage mend it", () => {
    sailWith("Planks");
    const planks = pieces.find(p => p.item.name === "Planks");
    const free = outerSquares().find(([c, r]) => !pieceAt(c, r));
    broken = [free];
    dragTo(planks, ...free);
    return broken.length === 0 && message().includes("Squares repaired: 1");
  });
  check("Damage floods after the right number of stops, then spreads the right distance", () => {
    sailWith();
    broken = [[5, 6]];
    drift(FLOOD_STOPS - 1);
    if (floodedSquares().length) return "flooded too soon";
    drift(1);
    if (floodedSquares().join(" ") !== "5,6") return "the damaged square should flood first, on its own";
    drift(1);
    const expected = cells(HOLD).filter(([c, r]) => Math.abs(c - 5) + Math.abs(r - 6) <= FLOOD_SPREAD);
    return floodedSquares().join(" ") === expected.join(" ") || `spread to ${floodedSquares().join(" ")}`;
  });
  check("The ship sinks when the whole hold is flooded, exactly when the warning says", () => {
    sailWith();
    broken = [[5, 6]];
    const left = stopsToSink();
    drift(left - 1);
    if (phase !== "choose" || floodedSquares().length === cells(HOLD).length) return "sank too soon";
    if (!message().includes("One more stop")) return "there was no warning on the stop before";
    drift(1);
    return phase === "over" && message().includes("sinks");
  });
  check("Mending a hole drains its water, but not water from other holes", () => {
    sailWith("Planks", "Planks");
    broken = [[1, 6], [10, 6]];
    drift(FLOOD_STOPS + 1);
    const before = floodedSquares().length;
    const [first, second] = pieces.filter(p => p.item.name === "Planks");
    repair(first, [broken[0]]);
    const between = floodedSquares();
    repair(second, [broken[0]]);
    return between.length > 0 && between.length < before && between.map(String).includes("10,6") &&
      floodedSquares().length === 0 && stopsToSink() === Infinity;
  });
  check("Planks found at the last moment can save a flooded ship", () => {
    sailWith();
    broken = [[5, 6]];
    drift(stopsToSink() - 1);
    visit(stopWith({ finds: ["Planks"] }));
    const waiting = phase === "stow" && stopsToSink() === 0;
    repair(pieces.find(p => p.item.name === "Planks"), broken);
    warned = true;
    SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
    setSail();
    return waiting && phase === "choose";
  });
}

function checkCrew() {
  section = "Crew and supplies";
  check("You can't sail without a hammock for everyone", () => {
    loadedDock();
    pieces.filter(p => !isHammock(p)).forEach(stow);
    setSail();
    return phase === "dock";
  });
  check("Every stop uses up the right amount of each supply", () => {
    sailWith(...SUPPLIES);
    const before = SUPPLIES.map(supply);
    visit(quietStop);
    return SUPPLIES.every((name, i) => supply(name) === before[i] - hungerAt(1));
  });
  check("The crew need more the deeper they sail, and going short counts as missing out", () => {
    const { fromStop, uses } = HUNGER[HUNGER.length - 1];
    sailWith();
    stops = fromStop - 1;
    pieces.filter(isSupply).forEach(p => { p.shape = ["#"]; });
    visit(quietStop);
    return hungerAt(fromStop) === uses && (uses === 1 || SUPPLIES.every(name => missed[name] === 1 && supply(name) === 0));
  });
  check("Fixed items can't be dragged after sailing, unless a hammock is loose", () => {
    sailWith("Planks");
    const [first, second] = pieces.filter(isHammock);
    const outside = (DOCK_X - HOLD_X) / CELL + 3;
    phase = "stow";
    dragTo(first, outside, 1);
    const stayed = first.col !== null;
    const planks = pieces.find(p => p.item.name === "Planks");
    dragTo(planks, outside, 1);
    unstow(second);
    dragTo(first, outside, 4);
    return stayed && planks.col === null && first.col === null;
  });
  check("Every crew member has a tile. It picks them on an island, and shows what they can do anywhere else", () => {
    const tiles = () => [...document.querySelectorAll("#party button")];
    sailWith();
    const atSea = tiles().every((tile, i) => tile.textContent.includes(crew[i].name) && tile.textContent.includes("Healthy"));
    const tip = document.getElementById("tip"), wren = crew.length - 1;
    tiles()[wren].click();
    if (tip.hidden || !tip.textContent.includes(crew[wren].name) || !tip.textContent.includes(abilityOf(crew[wren]))) return "their description should show";
    landWith();
    draw();
    tiles()[1].click();
    const picked = island.selected === crew[1] && tiles()[1].getAttribute("aria-pressed") === "true";
    crew[0].hurt = 1;
    draw();
    return atSea && tiles().length === crew.length && picked && tiles()[0].textContent.includes("Needs rest");
  });
  check("A cook saves Food about as often as promised, and half as often when hurt", () => {
    const savedPercent = hurt => {
      sailWith();
      Object.assign(crew[0], { savesFood: 30, hurt });
      stops = 1;
      let saved = 0;
      for (let i = 0; i < 4000; i++) {
        pieces.filter(isSupply).forEach(p => { p.shape = p.item.shape; });
        const before = supply("Food");
        feedCrew();
        if (supply("Food") === before) saved++;
      }
      return saved / 40;
    };
    const healthy = savedPercent(0), hurt = savedPercent(1);
    return (Math.abs(healthy - 30) < 3 && Math.abs(hurt - 15) < 3) || `saved ${healthy}% healthy and ${hurt}% hurt`;
  });
  check("A cook can't make a meal out of nothing", () => {
    sailWith();
    crew[0].savesFood = 100;
    remove("Food");
    visit(quietStop);
    return missed.Food === 1;
  });
  check("Raw food beside the Stove is cooked after one stop, and then feeds double and cheers everyone up", () => {
    sailWith("Raw Pork");
    remove("Food");
    const food = pieces.find(p => p.item.raw);
    addCargo("Stove");
    const stove = pieces.find(p => p.item.name === "Stove");
    const spot = cells(hold).find(([c, r]) => {
      if (!fits(stove, c, r)) return false;
      [stove.col, stove.row] = [c, r];
      const beside = besideStove(food);
      stove.col = stove.row = null;
      return beside;
    });
    if (!spot) return "there was no room beside the Food";
    [stove.col, stove.row] = spot;
    visit(quietStop);
    if (!food.cooked || !cheerNews.every(([why]) => why !== "A cooked meal")) return "it should be cooked after one stop, but not eaten yet";
    if (!stove.locked) return "the Stove should be fixed in place";
    const left = squaresIn(food);
    if (supply("Food") !== left * COOKED_WORTH) return "it should count for more once cooked";
    const mood = cheer;
    visit(quietStop);
    if (squaresIn(food) !== left - Math.ceil(hungerAt(2) / COOKED_WORTH) || missed.Food) return "the crew should need less of it";
    return cheer === mood + CHEER.cooked + CHEER.atSea || "it should cheer everyone up";
  });
  check("Raw food is eaten last, and upsets the crew", () => {
    sailWith();
    carry("Raw Pork", "Water");     // enough Water that nobody goes thirsty
    const pork = pieces.find(p => p.item.name === "Raw Pork"), size = squaresIn(pork);
    if (supply("Food") !== size + squaresIn(pieces.find(p => isNamed(p, "Food")))) return "it should count as Food";
    visit(quietStop);
    if (squaresIn(pork) !== size || cheer !== CHEER.start + CHEER.atSea) return "it was eaten before the other Food";
    remove("Food");
    visit(quietStop);
    return squaresIn(pork) === size - hungerAt(2) && cheer === CHEER.start + 2 * CHEER.atSea + CHEER.raw || "eating it should upset everyone";
  });
  check("Every raw food can be cooked, and then nobody minds eating it", () => {
    for (const item of ITEMS.filter(one => one.raw)) {
      sailWith();
      remove("Food");
      carry(item.name);
      const raw = pieces.find(p => p.item === item);
      raw.cooked = true;
      if (looksOf(raw).name !== item.cooked || !item.cooked) return `${item.name} has no cooked name`;
      visit(quietStop);
      if (cheer !== CHEER.start + CHEER.atSea + CHEER.cooked) return `${item.cooked} was not a good meal`;
    }
    return true;
  });
  check("Grog needs a Cask, Hops and enough Water, and uses up the Hops and Water", () => {
    const button = () => { draw(); return !document.getElementById("brew").hidden; };
    sailWith("Hops");
    if (button()) return "it was brewed without a Cask";
    sailWith("Cask");
    if (button()) return "it was brewed without Hops";
    sailWith("Cask", "Hops");
    const water = pieces.find(p => p.item.name === "Water"), full = water.shape;
    water.shape = ["#"];
    if (button()) return "it was brewed without enough Water";
    water.shape = full;
    const before = supply("Water");
    if (!button()) return "there was no way to brew it";
    press("brew");
    if (supply("Water") !== before - BREW_WATER || aboard("Grog") || button()) return "it should use the Water, then take time";
    visit(quietStop);
    return !aboard("Hops") && aboard("Grog") && aboard("Cask") && holdIsLegal() && !button() || "it should be ready by the next stop";
  });
  check("A Single Hop brews a Half Pint, which is a smaller Grog, and Grog always comes first", () => {
    const label = id => { draw(); const button = document.getElementById(id); return button.hidden ? "" : button.textContent; };
    sailWith("Cask", "Single Hop", "Hops");
    if (!label("brew").includes("Brew Grog")) return "the Hops should go first";
    remove("Hops");
    if (!label("brew").includes("a Half Pint (uses a Single Hop and 1 Water)")) return `the button says ${label("brew")}`;
    const water = supply("Water");
    press("brew");
    if (supply("Water") !== water - 1 || aboard("Half Pint") || label("brew")) return "it should use 1 Water, then take time";
    visit(quietStop);
    if (aboard("Single Hop") || !aboard("Half Pint") || !holdIsLegal()) return "it should be ready by the next stop";
    cheer = 50;
    atSea = LAND_STOPS + 1;
    if (label("drink") !== "Share the Half Pint") return `the button says ${label("drink")}`;
    const thirst = neededOf("Water");
    press("drink");
    if (cheer !== 50 + CHEER.halfPint || isSeasick() || neededOf("Water") !== thirst - 1 || aboard("Half Pint")) return "it should cheer them up a little, and settle their stomachs";
    sailWith("Half Pint", "Grog");
    return label("drink") === "Share the Grog" && CHEER.halfPint < CHEER.grog || "the Grog should go first";
  });
  check("Dropping anchor uses less Food and Water, and isn't a stop", () => {
    sailWith();
    draw();
    const was = [...offers], before = SUPPLIES.map(supply), points = score();
    document.querySelector("#choices button.rest").click();
    if (SUPPLIES.some((name, i) => supply(name) !== before[i] - hungerAt(1) * REST.share)) return "it used the wrong amount";
    if (stops || score() !== points) return "it should not count as a stop";
    return phase === "choose" && offers.every((offer, i) => offer === was[i]) && offers.length === 2 || "the same places should still be on offer";
  });
  check("Dropping anchor heals and cheers up the crew, and gives cooking and brewing time", () => {
    sailWith("Cask", "Hops", "Raw Chicken", "Water");
    const chicken = pieces.find(p => p.item.raw), next = besideStove;
    brewGrog();
    crew.forEach(person => { person.hurt = 1; });
    besideStove = piece => piece === chicken;
    try { rest(); } finally { besideStove = next; }
    if (crew.some(person => person.hurt)) return "it should heal the hurt";
    if (cheer !== CHEER.start + CHEER.rest) return "it should cheer everyone up a little";
    if (!chicken.cooked || !aboard("Grog") || aboard("Hops")) return "the Stove and the Cask should finish";
    return true;
  });
  check("Dropping anchor doesn't stop leaks, or make up for stops without Food", () => {
    sailWith();
    broken = [[5, 5]];
    leakAge = {};
    missed.Food = 2;
    rest();
    if (leakAge[[5, 5]] !== 1) return "the leak should get worse";
    if (missed.Food !== 2) return "a small meal should not start the count again";
    remove("Food");
    rest();
    return missed.Food === 3 || "resting without Food should count against them";
  });
  check("Every kind of stop has a short tag and a symbol of its own", () => noneOf(EVENTS.filter(event =>
    !event.tag || event.tag.length > 14 || !(event.symbol >= 0) || [AREA_SYMBOL, REST_SYMBOL].includes(event.symbol) || EVENTS.some(other => other !== event && (other.symbol === event.symbol || other.tag === event.tag))).map(event => event.name)));
  check("Grog counts as Water, but the crew drink the real Water first, and it can't be brewed again", () => {
    for (const [name, size] of [["Grog", 4], ["Half Pint", 1]]) {
      sailWith();
      const before = supply("Water");
      carry(name);
      if (supply("Water") !== before + size) return `a ${name} adds ${supply("Water") - before} Water`;
      for (let i = 0; i < before; i++) consume("Water");
      if (supply("Water") !== size || pieces.some(p => p.item.name === "Water")) return "the real Water should go first";
      consume("Water");
      if (supply("Water") !== size - 1) return "then they should drink the Grog";
    }
    sailWith("Grog");
    remove("Water");
    visit(quietStop);
    if (missed.Water) return "nobody should go thirsty with Grog aboard";
    sailWith("Cask", "Hops", "Grog");
    remove("Water");
    return !canBrew() || "Grog should not be brewed from Grog";
  });
  check("Every Chest without a Relic makes one more likely in the next", () => {
    const share = duds => { sailWith(); dudChests = duds; return Array.from({ length: 2000 }, chestFinds).filter(list => list.includes("Relic")).length / 20; };
    if (RELIC_IN_CHEST < 20) return "Relics should turn up fairly often";
    for (const duds of [0, 1, 3]) if (Math.abs(share(duds) - RELIC_IN_CHEST - RELIC_LUCK * duds) > 5) return `it is ${share(duds)}% after ${duds}`;
    const open = name => withLoot(name, () => { addCargo("Chest"); unlock(pieces[pieces.length - 1], { }); });
    sailWith();
    open("Rope"); open("Rope");
    if (dudChests !== 2) return "two without should count as two";
    open("Relic");
    if (dudChests) return "a Relic should start it again";
    open("Rope");
    reset();
    return dudChests === 0 || "a new voyage should start it again";
  });
  check("Grog cheers everyone up, and the next stop needs less Water", () => {
    sailWith("Grog", "Grog");
    draw();
    press("drink");
    if (cheer !== CHEER.start + CHEER.grog || pieces.filter(p => p.item.name === "Grog").length !== 1) return "they should share one lot, and be happy";
    if (neededOf("Water") !== Math.max(0, hungerAt(1) - GROG_SAVING) || neededOf("Food") !== hungerAt(1)) return "the next stop should need less Water, and as much Food";
    if (!document.getElementById("drink").hidden) return "a second lot would be wasted";
    visit(quietStop);
    if (neededOf("Water") !== hungerAt(2) || document.getElementById("drink").hidden) return "the saving should only last for one stop";
    return true;
  });
  check("Food away from the Stove stays raw", () => {
    sailWith("Raw Pork");
    remove("Food");
    const food = pieces.find(p => p.item.raw);
    addCargo("Stove");
    const stove = pieces.find(p => p.item.name === "Stove");
    const far = cells(HOLD).find(([c, r]) => fits(stove, c, r) && cells(food.shape).every(([x, y]) => Math.abs(food.col + x - c) + Math.abs(food.row + y - r) > 1));
    [stove.col, stove.row] = far;
    visit(quietStop);
    return !food.cooked;
  });
  check("Ordinary Food feeds the crew, but a Stove does nothing to it", () => {
    for (const { name } of FOODS.filter(food => !food.raw)) {
      sailWith();
      remove("Food");
      carry(name);
      const food = pieces.find(p => p.item.name === name), size = squaresIn(food);
      addCargo("Stove");
      const stove = pieces.find(p => p.item.name === "Stove");
      const spot = cells(HOLD).find(([c, r]) => fits(stove, c, r) && cells(food.shape).some(([x, y]) => Math.abs(food.col + x - c) + Math.abs(food.row + y - r) === 1));
      if (!spot) return `there was no room beside the ${name}`;
      [stove.col, stove.row] = spot;
      if (supply("Food") !== size) return `${name} should count as Food`;
      visit(quietStop);
      if (food.cooked || cheer !== CHEER.start + CHEER.atSea || missed.Food || supply("Food") !== size - hungerAt(1)) return `${name} was not eaten like ordinary Food`;
    }
    return true;
  });
  check("Finding Food gives a real kind, never raw on the dock, and a different one while there are more", () => {
    sailWith();
    pieces = pieces.filter(isHammock);
    const found = nameKinds(["Water", ...FOODS.map(() => "Food")]);
    if (found[0] !== "Water" || new Set(found.slice(1)).size !== FOODS.length) return `found ${found.join(", ")}`;
    if (!found.slice(1).every(name => FOODS.some(food => food.name === name))) return "it was not in FOODS";
    remove("Water");
    visit(stopWith({ finds: ["Food", "Food"] }));
    const loose = pieces.filter(p => p.col === null);
    return loose.length === 2 && loose[0].item !== loose[1].item && loose.every(p => isNamed(p, "Food") && message().includes(p.item.name)) || "the message and the cargo should match";
  });
  check("A Stove lies on the island until you pick it up, and then never again", () => {
    const place = { name: "Test island", text: "", island: { risk: 2, rocks: 0, pickups: ["Stove"], chests: [[SUPPLIES[0]]] } };
    const lying = () => island.chests.filter(chest => chest.pickup);
    sailWith();
    openIsland(place, "");
    if (lying().length !== 1) return "there was no Stove";
    openIsland(place, "");
    if (lying().length !== 1) return "it should still be there if you left it";
    send(crew[0], lying()[0].hex, 0.999);
    if (!foundAshore().includes("Stove")) return "it was not picked up";
    openIsland(place, "");
    return lying().length === 0;
  });
  check("Dragging a Lockpick onto a Chest opens it and uses the Lockpick up", () => {
    const count = name => pieces.filter(p => p.item.name === name).length;
    sailWith("Chest", "Lockpick", "Rope");
    crew.forEach(person => { person.picksLocks = false; });
    const chest = pieces.find(p => p.item.name === "Chest"), before = offers;
    tap(chest);
    if (chest.unlocked || openBox) return "a click alone should not open it";
    dragOnto(pieces.find(p => p.item.name === "Rope"), pointOn(chest));
    if (chest.unlocked) return "a Rope should not open it";
    dragOnto(pieces.find(p => p.item.name === "Lockpick"), pointOn(chest));
    const inside = pieces.filter(p => p.box === chest);
    if (!chest.unlocked || count("Lockpick") || !message().includes("snaps")) return "it should open, and the Lockpick should snap";
    if (openBox !== chest || inside.length < CHEST_ITEMS[0] || inside.length > CHEST_ITEMS[1]) return "it should show what is inside";
    if (onDeck(chest) || chest.box || inside.some(inHold)) return "it should leave the hold, with everything in it";
    addCargo("Lockpick");
    const spare = pieces.find(p => p.item.name === "Lockpick");
    stow(spare);
    openBox = null;
    dragOnto(spare, pointOn(chest));
    if (count("Lockpick") !== 1 || spare.box !== null) return "a second Lockpick should not be used on it";
    warned = true;
    setSail();
    return phase === "choose" && offers === before && !pieces.includes(chest) && !pieces.some(p => inside.includes(p)) || "the rest should be left behind, and the same places still be on offer";
  });
  check("A Chest is only for taking things out of, they fit where it was, and it goes once it is empty", () => {
    sailWith("Chest", "Rope");
    crew[0].picksLocks = true;
    const chest = pieces.find(p => p.item.name === "Chest"), rope = pieces.find(p => p.item.name === "Rope"), [wasCol, wasRow] = [chest.col, chest.row];
    tap(chest);
    pieces = pieces.filter(p => p.box !== chest);
    addCargo("Lamp");
    const lamp = pieces[pieces.length - 1];
    putInside(chest, lamp, [0, 0]);
    if (aboard("Lamp")) return "a Lamp inside should not count as aboard";
    if (cells(hold).some(([c, r]) => fits(chest, c, r))) return "the Chest could go back in the hold";
    const [left, top] = boxCorner(chest);
    dragOnto(rope, [left + 3 * CELL, top + 2 * CELL]);
    if (rope.box || !message().includes("only come out")) return "a Rope went in";
    dragOnto(lamp, [left + 4.5 * CELL, top + 0.5 * CELL]);
    if (lamp.box !== chest || lamp.col !== 4) return "things should move about inside";
    dragOnto(lamp, [HOLD_X + (wasCol + 0.5) * CELL, HOLD_Y + (wasRow + 0.5) * CELL]);
    if (lamp.box || lamp.col !== wasCol || lamp.row !== wasRow || !aboard("Lamp")) return "it should go where the Chest was";
    return !pieces.includes(chest) && openBox === null || "the empty Chest should be gone";
  });
  check("Anything found in a Chest fits inside it", () => {
    for (let i = 0; i < 600; i++) {
      sailWith("Chest");
      relicsFound = [];
      crew[0].picksLocks = true;
      strayCoin = () => ["Gold Doubloon"];
      const chest = pieces.find(p => p.item.name === "Chest");
      try { tap(chest); } finally { strayCoin = () => []; }
      const taken = pieces.filter(p => p.box === chest).flatMap(p => cells(p.shape).map(([c, r]) => [p.col + c, p.row + r]));
      if (pieces.some(p => p.box === chest && p.col === null) || repeated(taken.map(String)).length || taken.some(([c, r]) => c < 0 || r < 0 || c >= 6 || r >= 4)) return "something did not fit";
    }
    const biggest = [...new Set(CHEST_LOOT.flatMap(({ name }) => KINDS[name] ? KINDS[name].map(item => item.name) : [name])), ...RELICS.map(relic => relic.name)];
    for (const one of biggest) for (const other of biggest) {
      sailWith("Chest");
      const chest = pieces.find(p => p.item.name === "Chest");
      chest.unlocked = true;
      const all = [one, other, "Gold Doubloon"].map(name => ({ ...makePiece(name), box: chest })).sort((a, b) => cells(b.shape).length - cells(a.shape).length);
      for (const piece of all) { const spot = roomInside(chest, piece); if (!spot) return `${one} and ${other} don't fit`; pieces.push(piece); putInside(chest, piece, spot); }
    }
    return true;
  });
  check("Things can be thrown overboard, but not Hammocks, trader's goods, or anything on the dock", () => {
    const side = [SIDE_X + 3 * CELL, SIDE_Y + CELL / 2], named = name => pieces.find(p => p.item.name === name);
    sailWith("Rope", "Food Sack", "Chest");
    const before = score(), choices = offers, rope = named("Rope"), sack = named("Food Sack");
    addCargo("Cheese");
    const cheese = named("Cheese");
    putInside(sack, cheese, [0, 0]);
    dragOnto(rope, [SIDE_X + 3 * CELL, SIDE_Y - 20]);
    if (!pieces.includes(rope)) return "it should have to reach the strip";
    dragOnto(rope, side);
    if (pieces.includes(rope) || score() !== before || !message().includes("Rope") || phase !== "choose" || offers !== choices) return "the Rope should go, for no points";
    dragOnto(sack, side);
    if (pieces.includes(sack) || pieces.includes(cheese) || !message().includes("everything in it")) return "a box should take what is in it";
    const bed = named("Hammock");
    bed.locked = false;
    dragOnto(bed, side);
    if (!pieces.includes(bed)) return "a Hammock went overboard";
    visit(EVENTS.find(event => event.name === "Trade Post"));
    const theirs = pieces.find(p => p.trader);
    dragOnto(theirs, side);
    if (!pieces.includes(theirs)) return "the trader's goods went overboard";
    dragOnto(named("Chest"), side);
    if (pieces.some(p => p.item.name === "Chest" && !p.trader)) return "your own things can go while trading";
    reset();
    crew = CREW.slice(0, 3);
    startLoading();
    const loose = pieces.find(p => p.item.name !== "Hammock");
    dragOnto(loose, side);
    return pieces.includes(loose) || "nothing should go before you set sail";
  });
  check("There is always one Lockpick floating among the Drifting Crates, unless somebody aboard can pick locks", () => {
    const crates = EVENTS.find(event => event.name === "Drifting Crates");
    for (let i = 0; i < 60; i++) {
      sailWith();
      crew.forEach((person, n) => { person.picksLocks = !n && i % 2 > 0; });
      area = crates.areas[i % crates.areas.length] - 1;
      if (mightHold(crates).includes("Lockpick") !== !(i % 2)) return "a Spyglass should mention it";
      const before = pieces.filter(p => p.item.name === "Lockpick").length;
      visit(crates);
      if (adrift.length > 7) return "there are too many boxes";
      if (adrift.filter(box => box.item === "Lockpick").length !== (i % 2 ? 0 : 1)) return i % 2 ? "there should be none with a lockpicker aboard" : "there should be exactly one";
      [...adrift].forEach(openContainer);
      if (pieces.filter(p => p.item.name === "Lockpick").length !== before + (i % 2 ? 0 : 1)) return "it should come aboard";
    }
    return true;
  });
  check("Otherwise a Lockpick only lies on islands, more than once, and never while somebody aboard can pick locks", () => {
    const places = EVENTS.filter(event => JSON.stringify(event).includes("Lockpick") && event.name !== "Drifting Crates"), islands = EVENTS.filter(event => event.island);
    if (places.join() !== islands.join() || JSON.stringify([CHEST_LOOT, BONUS_LOOT, CACHE]).includes("Lockpick")) return "it should be on every island and nowhere else";
    const lying = () => island.chests.filter(chest => chest.pickup === "Lockpick").length;
    for (const event of islands) {
      let seen = 0;
      for (let i = 0; i < 120; i++) {
        if (!(i % 40)) sailWith();
        crew.forEach((person, n) => { person.picksLocks = !n && i % 2 > 0; person.hurt = 1; });
        openIsland(event, "");
        if (i % 2 && island.chests.some(chest => chest.items.includes("Lockpick"))) return "there should be none with a lockpicker aboard, even a hurt one";
        seen += lying();
      }
      if (Math.abs(seen / 0.6 - event.island.sometimes.Lockpick) > 22) return `${event.name} had ${seen} in 60 visits`;
      crew.forEach(person => { person.picksLocks = false; });
      if (!mightHold(event).includes("Lockpick")) return "a Spyglass should mention it";
    }
    return true;
  });
  check("A healthy lockpicker opens a Chest for free with a click, and nobody else can", () => {
    sailWith("Chest", "Lockpick");
    const chest = pieces.find(p => p.item.name === "Chest"), pick = pieces.find(p => p.item.name === "Lockpick"), before = offers;
    crew.forEach(person => { person.picksLocks = false; });
    if (lockpicker() || !chestHint().includes("Drag your Lockpick")) return "it should say to use the Lockpick";
    pieces = pieces.filter(p => p !== pick);
    if (!chestHint().includes("Nobody")) return "it should say that nobody can";
    pieces.push(pick);
    crew[0].picksLocks = true;
    crew[0].hurt = 1;
    tap(chest);
    if (chest.unlocked) return "they can't while they are hurt";
    crew[0].hurt = 0;
    tap(chest);
    return chest.unlocked && pieces.includes(pick) && message().includes("picks the lock") && !onDeck(chest) && keptOffers === before;
  });
  check("The run ends after too many stops without a supply", () => {
    for (const name of SUPPLIES) {
      sailWith(...SUPPLIES);
      remove(name);
      for (let i = 1; i <= GRACE_STOPS; i++) {
        if (phase !== "choose") return `no ${name}: ended after ${i - 1} stops`;
        SUPPLIES.filter(other => other !== name && !supply(other)).forEach(other => carry(other));
        visit(quietStop);
      }
      if (phase !== "over") return `no ${name}: still going after ${GRACE_STOPS} stops`;
    }
    return true;
  });
  check("Finding the supply at the last stop saves the run", () => {
    const [name, ...others] = SUPPLIES;
    sailWith();
    remove(name);
    for (let i = 1; i <= GRACE_STOPS; i++) {
      others.filter(other => !supply(other)).forEach(other => carry(other));
      visit(i < GRACE_STOPS ? quietStop : stopWith({ finds: [name === "Food" ? "Salt Pork" : name] }));     // enough for one more stop
    }
    stowAll();
    setSail();
    return phase === "choose";
  });
  check("Happiness moves slowly at every stop, with the favourite items aboard and with injuries", () => {
    const change = (likes, hurt) => {
      sailWith("Planks");
      crew.forEach(person => { Object.assign(person, { likes, hurt }); });
      visit(quietStop);
      return cheer - CHEER.start;
    };
    const got = [change("nothing", 0), change("Planks", 0), change("nothing", 1), change("Planks", 1)];
    const want = [0, CHEER.liked, CHEER.hurt, CHEER.liked + CHEER.hurt].map(each => CHEER.atSea + CREW_SIZE * each);
    return got.join() === want.join() && got.every(n => Math.abs(n) <= 8) || got.join();
  });
  check("The crew get seasick after too long without an island, and only land or Grog cures it", () => {
    const quietIsland = EVENTS.find(event => event.name === "Quiet Island"), sick = () => cheerNews.some(([why, amount]) => why === "Seasickness" && amount === CHEER.seasick);
    const sail = count => { for (let i = 0; i < count; i++) { SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = 50; visit(quietStop); } };
    sailWith();
    sail(LAND_STOPS);
    if (sick() || isSeasick()) return "they were seasick too soon";
    sail(1);
    if (!sick() || !message().includes("seasick")) return "they should be seasick, and it should say so";
    sail(1);
    if (!sick() || message().includes("seasick")) return "it should go on, but only be mentioned once";
    phase = "choose";
    rest();
    if (!isSeasick()) return "a rest at anchor is not land";
    carry("Grog");      // only now, or they would drink it once the Water ran out
    draw();
    drinkGrog();
    sail(LAND_STOPS);
    if (sick()) return "Grog should settle their stomachs for a while";
    sail(1);
    if (!sick()) return "it should come back";
    visit(quietIsland);
    if (sick() || isSeasick()) return "an island should cure it";
    reset();
    return atSea === 0;
  });
  check("The crew say what is wrong, and never the same thing twice in a row", () => {
    const bubble = document.getElementById("bubble"), listOf = text => Object.keys(SPEECH).find(name => SPEECH[name].includes(text));
    const heard = setUp => {
      sailWith("Food", "Water");
      SUPPLIES.forEach(name => { while (supply(name) < neededOf(name)) { addCargo(name); stow(pieces[pieces.length - 1]); } });
      crew.forEach(person => { person.hurt = 0; });
      setUp();
      hintsGiven = HINTS.map(({ text }) => text);     // only complaints and small talk for now
      const lists = new Set();
      for (let i = 0; i < 80; i++) { const before = lastSaid; speakUp(); if (speech.text === before && SPEECH[listOf(before)].length > 1) return "a repeat"; lists.add(listOf(speech.text)); }
      return [...lists].sort().join();
    };
    const cases = [["quiet", () => {}], ["happy,quiet", () => { cheer = 90; }], ["hungry", () => { missed.Food = 1; }], ["thirsty", () => { missed.Water = 1; }], ["seasick", () => { atSea = LAND_STOPS + 1; }],
      ["grog,seasick", () => { atSea = LAND_STOPS + 1; carry("Grog"); }], ["leaking", () => { broken = [[0, 1]]; }], ["unhappy", () => { cheer = 5; }], ["hurt", () => { crew[1].hurt = 1; }]];
    for (const [want, setUp] of cases) { const got = heard(setUp); if (got !== want) return `it was ${got}, not ${want}`; }
    for (let i = 0; i < 20; i++) { speakUp(); if (speech.person !== crew[1]) return "only the one who is hurt should mention it"; }
    speech = null;
    nextSpeech = 0;
    draw();
    chatter(1000);
    if (bubble.hidden || bubble.textContent !== speech.text || getComputedStyle(bubble).pointerEvents !== "none") return "the bubble should show, and not get in the way";
    chatter(1000 + 1000 * SPEECH_SECONDS.stays + 1);
    if (!bubble.hidden || speech) return "it should go away again";
    chatter(1000 + 1000 * (SPEECH_SECONDS.stays + SPEECH_SECONDS.fewest) - 1);
    if (speech) return "there should be some quiet in between";
    chatter(2000 + 1000 * (SPEECH_SECONDS.stays + SPEECH_SECONDS.most));
    if (!speech) return "somebody should speak again";
    endVoyage("Sank");
    draw();
    chatter(1e9);
    chatter(2e9);
    nextSpeech = 0;
    return bubble.hidden && !speech || "nobody should speak once the voyage is over";
  });
  check("The crew speak up soon about a new problem, but not at every stop about an old one", () => {
    const waits = setUp => {
      sailWith();
      crew.forEach(person => { person.hurt = 0; });
      cheer = 60;
      SUPPLIES.forEach(name => { while (pieces.some(p => countsAs(p, name))) pieces.splice(pieces.findIndex(p => countsAs(p, name)), 1); missed[name] = 1; });      // hungry and thirsty all along
      setUp();
      nextSpeech = 1e9;
      visit(quietStop);
      return nextSpeech === 1e9;
    };
    if (!waits(() => { atSea = 0; })) return "they should not go on about an old problem";
    return !waits(() => { atSea = LAND_STOPS; }) || "they should mention being seasick";
  });
  check("Everyone has a face of their own on their tile", () => {
    if (repeated([...CREW, ...PORT_CREW].map(person => person.face)).length || [...CREW, ...PORT_CREW].some(person => !(person.face >= 0 && person.face < 9))) return "two share one, or it is not on the sheet";
    sailWith();
    draw();
    return crew.every((person, i) => document.querySelectorAll("#party .face")[i].style.getPropertyValue("--face") === String(person.face));
  });
  check("Everything the crew can say is short enough for a speech bubble", () => noneOf([...Object.values(SPEECH).flat(), ...HINTS.map(({ text }) => text)].filter(line => line.length > 52)));
  check("The crew drop hints about what is on offer or aboard, each one once, and only when they are true", () => {
    const odd = HINTS.filter(({ offer, carry, turnsUp }) => offer && !EVENTS.some(event => event.name === offer) || carry && !ITEMS.some(item => [item.name, item.counts].includes(carry)) || turnsUp && !ITEMS.some(item => item.name === turnsUp));
    if (odd.length) return odd.map(({ text }) => text).join();
    sailWith("Chest");
    crew.forEach(person => { person.picksLocks = false; });
    offers = ["Trade Post", "Sirens"].map(name => EVENTS.find(event => event.name === name));
    const now = () => hintsNow().map(({ offer, carry }) => offer || carry || "any").sort().join();
    if (now() !== "Chest,Sirens,Trade Post,Trade Post") return `they thought of ${now()}`;
    crew[0].picksLocks = true;
    if (now() !== "Sirens,Trade Post,Trade Post") return "nobody needs a Lockpick when someone can pick locks";
    phase = "stow";
    if (new Set(now().split(",")).size !== 1 || !now().startsWith("any")) return "the rest of the time they should be general";
    const heard = [];
    for (let i = 0; i < 400; i++) { speakUp(); if (HINTS.some(({ text }) => text === speech.text)) heard.push(speech.text); }
    return !repeated(heard).length && heard.length === HINTS.filter(({ offer, carry, turnsUp }) => !offer && !carry && !turnsUp).length || `they gave ${heard.length} hints`;
  });
  check("The happiness bar goes from worst to best, and each part follows on from the one before", () => {
    const names = CHEER_LEVELS.map(level => level.name);
    if (repeated(names).length || CHEER_LEVELS[0].from !== 0) return "it should start at 0, with a name for each part";
    if (crewLevelAt(CHEER.start).name !== "Content") return "a voyage should start in the middle";
    return CHEER_LEVELS.slice(1).every((level, i) => { const last = CHEER_LEVELS[i]; return level.from > last.from && level.from < 100 && level.reds <= last.reds && level.relics >= last.relics && level.injuries <= last.injuries && level.shrug >= last.shrug; }) || "a better part should never be worse";
  });
  check("The bar under the boat shows how happy the crew are, and what changed", () => {
    sailWith();
    visit(quietStop);
    draw();
    const box = document.getElementById("cheer"), marker = box.querySelector("i");
    if (box.hidden || marker.style.left !== `${cheer}%` || !box.textContent.includes("Content")) return "it shows the wrong thing";
    return box.querySelector("p").title.includes("Life at sea") && box.querySelectorAll(".now").length === 1 || "it should say why";
  });
  check("Going short of Food or Water hurts happiness, once for each", () => {
    const after = (...gone) => {
      sailWith();
      pieces = pieces.filter(p => !gone.some(name => countsAs(p, name)));
      cheer = CHEER.start;
      stops = 1;
      feedCrew();
      return cheer - CHEER.start;
    };
    const changes = [after(), after("Food"), after("Water"), after("Food", "Water")];
    return changes.join() === [0, CHEER.short, CHEER.short, 2 * CHEER.short].join() || changes.join();
  });
  check("A happy crew meet fewer red stops, and an unhappy one more", () => {
    const count = level => {
      let seen = 0;
      sailWith();
      for (let i = 0; i < 1200; i++) { threat = null; areaThreats = 0; stops = 5; cheer = level; nextLeg(); if (threat) seen++; }
      return seen / 12;
    };
    const [sad, fine, glad] = [30, 50, 65].map(count);
    return Math.abs(sad - THREAT_CHANCE * crewLevelAt(30).reds) < 6 && Math.abs(fine - THREAT_CHANCE) < 6 && Math.abs(glad - THREAT_CHANCE * crewLevelAt(65).reds) < 6 || [sad, fine, glad].join(", ");
  });
  check("A proud crew find more Relics, and a bitter one fewer", () => {
    const count = (level, name) => { reset(); cheer = level; return Array.from({ length: 3000 }, () => luckOf([name])[0]).filter(found => found === "Relic").length / 3000; };
    if (count(50, "Chest") !== 0 || count(50, "Relic") !== 1) return "nothing should change in the middle";
    return Math.abs(count(80, "Chest") - crewLevelAt(80).relics) < 0.05 && Math.abs(count(15, "Relic") - 1 - crewLevelAt(15).relics) < 0.05 && count(15, "Chest") === 0;
  });
  check("At the ends of the bar, a devoted crew shrug off injuries and a mutinous one get hurt more", () => {
    landWith();
    straightIsland();
    const usual = hexRisk([2, 4]);
    cheer = 5;
    if (Math.abs(hexRisk([2, 4]) - usual * crewLevelAt(5).injuries) > 0.001 || usual >= hexRisk([2, 4])) return "it should be riskier";
    let safe = 0;
    for (let i = 0; i < 1500; i++) { cheer = 100; crew[0].hurt = 0; harm(crew[0], "trips"); if (!crew[0].hurt) safe++; }
    if (Math.abs(safe / 15 - crewLevelAt(100).shrug) >= 5) return `${safe} of 1500 were safe`;
    let spared = 0;
    for (let i = 0; i < 1500; i++) { cheer = 100; crew.forEach(person => { person.hurt = 0; }); sufferNuisance({ tires: true }, []); if (!crew.some(person => person.hurt)) spared++; }
    return Math.abs(spared / 15 - crewLevelAt(100).shrug) < 5 || `${spared} of 1500 were spared by strange things`;
  });
  check("At the bottom of the bar the crew mutiny, and never before that", () => {
    sailWith();
    cheer = 1 - CHEER.atSea;
    visit(quietStop);
    if (cheer !== 1 || phase !== "choose") return "it ended too soon";
    visit(quietStop);
    return phase === "over" && cheer === 0 && thisRun.ending.startsWith("Mutiny") || "the voyage should end";
  });
  check("Losing someone hurts happiness more than an injury does, and it stays between 0 and 100", () => {
    landWith();
    straightIsland();
    cheer = CHEER.start;
    harm(crew[0], "trips");
    if (cheer !== CHEER.start + CHEER.injury) return "an injury did the wrong thing";
    harm(crew[0], "trips");
    if (cheer !== CHEER.start + CHEER.injury + CHEER.death) return "a loss did the wrong thing";
    cheerUp("test", 500);
    if (cheer !== 100) return "it went over the top";
    cheerUp("test", -500);
    return cheer === 0;
  });
}

function checkAbilities() {
  section = "Crew abilities";
  check("Every crew member's card says what they can do", () => {
    reset();
    return noneOf(CREW.filter(person => !abilityOf(person)).map(person => `${person.name} has no ability`));
  });
  check("Crew with noHammock don't need one, and everyone else still does", () => {
    reset();
    const team = [...CREW.filter(p => p.noHammock).slice(0, 1), ...CREW.filter(p => !p.noHammock)].slice(0, CREW_SIZE);
    if (!team[0].noHammock) return true;       // nobody has this ability at the moment
    team.forEach(toggleCrew);
    startLoading();
    const beds = pieces.filter(isHammock);
    pieces.filter(p => isHammock(p) || isSupply(p)).forEach(stow);
    unstow(beds[0]);
    setSail();
    const refused = phase === "dock" && message().includes(`except ${team[0].name}`);
    stow(beds[0]);
    setSail();
    return beds.length === CREW_SIZE - 1 && refused && phase === "choose";
  });
  check("Someone good at repairs keeps the Planks about as often as promised, but never while hurt", () => {
    const keptPercent = hurt => {
      sailWith("Planks");
      Object.assign(crew[0], { savesPlanks: 15, hurt });
      const planks = pieces.find(p => p.item.name === "Planks"), all = pieces;
      let kept = 0;
      for (let i = 0; i < 4000; i++) {
        broken = [[5, 6]];
        repair(planks, [broken[0]]);
        if (broken.length) return "not repaired";
        if (squaresIn(planks) === cells(planks.item.shape).length) kept++;
        planks.shape = planks.item.shape;
        pieces = all;
      }
      return kept / 40;
    };
    const healthy = keptPercent(0), hurt = keptPercent(1);
    return (Math.abs(healthy - 15) < 3 && hurt === 0) || `kept ${healthy}% healthy and ${hurt}% hurt`;
  });
  check("There is a cache on every island with Wren aboard, even hurt, and never without", () => {
    const wren = CREW.filter(person => person.findsCache);
    if (wren.map(person => person.name).join() !== "Wren") return "only Wren should find them";
    for (const event of EVENTS.filter(e => e.island)) for (const [aboard, hurt] of [[true, 0], [true, 1], [false, 0]]) {
      landWith();
      Object.assign(crew[0], { findsCache: aboard, hurt });
      for (let i = 0; i < 30; i++) {
        openIsland(event, "");
        const caches = island.chests.filter(chest => chest.cache);
        if (caches.length !== (aboard ? 1 : 0) || message().includes("cache") !== aboard) return `${event.name} had ${caches.length}`;
        if (aboard && !findRoute(island.land, island.start, caches[0].hex, {})) return `nobody can reach the one on ${event.name}`;
      }
    }
    return true;
  });
  check("Everything in a cache is brought back to the boat", () => {
    landWith();
    straightIsland();
    island.chests = [{ hex: [5, 4], items: CACHE, open: false, cache: true }];
    draw();
    roomyPacks();
    send(crew[0], [5, 4], 0.999);
    withRoll(0.999, leaveIsland);
    const loose = pieces.filter(isWaiting);
    return phase === "stow" && loose.length === CACHE.length && CACHE.every(name => loose.some(p => isNamed(p, name)));
  });
  check("A sinking ship can be saved once, by someone healthy and lucky", () => {
    const sinkWith = (roll, hurt) => {
      SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
      broken = [[5, 6]];
      leakAge = { "5,6": 90 };
      Object.assign(crew[0], { savesShip: 10, hurt });
      withRoll(roll, () => nextLeg());
      return phase;
    };
    sailWith(); if (sinkWith(0.11, 0) !== "over") return "an unlucky roll saved the ship";
    sailWith(); if (sinkWith(0.09, 1) !== "over") return "someone hurt saved the ship";
    sailWith(); if (sinkWith(0.09, 0) !== "choose" || broken.length || floodedSquares().length) return "a lucky roll didn't save the ship";
    if (sinkWith(0.09, 0) !== "over") return "the ship was saved twice";
    sailWith();
    return shipSaved === false || "a new voyage should get a new chance";
  });
}

function checkRecruits() {
  section = "Recruiting";
  const rescue = stopWith({ finds: ["Chest"], recruit: 100 });
  // Meet someone who needs a Hammock.
  const meet = () => {
    do { sailWith(); visit(rescue); } while (!newcomer);
    return newcomer;
  };
  check("Someone new joins if their Hammock is stowed, with a tile of their own", () => {
    const person = meet();
    if (pieces.some(p => p.item.name === "Chest") || crew.includes(person)) return "they should wait for a Hammock, and replace the Chest";
    pieces.filter(p => p.col === null).forEach(stow);
    setSail();
    const tiles = [...document.querySelectorAll("#party button")];
    return phase === "choose" && crew.includes(person) && newcomer === null && tiles.length === CREW_SIZE + 1 && tiles[CREW_SIZE].textContent.includes(person.name);
  });
  check("You are warned once before leaving someone behind", () => {
    const person = meet();
    setSail();
    const warnedFirst = phase === "stow" && message().includes(person.name);
    setSail();
    return warnedFirst && phase === "choose" && crew.length === CREW_SIZE && newcomer === null;
  });
  check("Recruits turn up as often as promised, and never twice, even if they were lost", () => {
    sailWith();
    let met = 0;
    for (let i = 0; i < 4000; i++) {
      const person = findRecruit(40);
      if (person && sailed.includes(person.name)) return `${person.name} was offered twice`;
      if (person) met++;
    }
    if (Math.abs(met / 40 - 40) > 3) return `met someone ${met / 40}% of the time`;
    while (crew.length < CREW_MAX && findRecruit(100)) join(findRecruit(100));
    if (repeated(crew.map(person => person.name)).length) return "someone is in the crew twice";
    if (crew.length === CREW_MAX && findRecruit(100)) return "the crew got too big";
    crew = [crew[0]];
    sailed = CREW.map(person => person.name);
    return findRecruit(100) === null || "someone who was lost came back";
  });
}

function checkScore() {
  section = "Score";
  check("Facing danger earns points, and safe stops don't", () => {
    sailWith();
    drift(1);
    const safe = points.danger;
    withRoll(0, () => visit({ name: "Test stop", text: "", outcomes: [{ chance: 60, text: "" }, { chance: 40, text: "", damage: ["collision"] }] }));
    return safe === 0 && points.danger === 40 * SCORE.danger;
  });
  check("Further chests earn more, hurt crew earn extra, and each chest only counts once", () => {
    const earn = (hex, hurt) => {
      landWith();
      straightIsland();
      island.chests[0].hex = hex;
      crew[0].hurt = hurt;
      send(crew[0], hex, 0.999);
      const once = points.chests;
      send(crew[0], [1, 4], 0.999);
      send(crew[0], hex, 0.999);
      return points.chests === once ? once : NaN;
    };
    return earn([5, 4], 0) === 10 * SCORE.chest && earn([12, 4], 0) === 24 * SCORE.chest && earn([12, 4], 1) === 24 * SCORE.chest * SCORE.hurt;
  });
  check("The score is all the points times the distance", () => {
    sailWith("Relic");
    stops = 10; distance = 1.5;
    Object.assign(points, { danger: 70, chests: 30, recruits: 50 });
    return score() === Math.round((10 * SCORE.stop + 150 + SCORE.relic) * 2.5);
  });
  check("Finished voyages go on the leaderboard, best first, and it doesn't grow too long", () => {
    runs = [];
    for (let i = 0; i < BEST_RUNS + 3; i++) {
      sailWith();
      points.danger = 1000 + (i * 7 % 13) * 100;
      endVoyage("Test");
    }
    boardShown = "mine";
    draw();
    const shown = !document.getElementById("result").hidden && document.getElementById("result").textContent.includes(String(thisRun.score));
    const sorted = runs.every((run, i) => !i || runs[i - 1].score >= run.score);
    const best = runs[0].score, count = runs.length;
    reset();
    const listed = document.getElementById("best").textContent.includes(String(best));
    runs = [];
    return shown && sorted && listed && count === BEST_RUNS && best === Math.round(2200 * multiplier());
  });
}

// An answer that comes straight away, so that a check doesn't have to wait for it.
function answered(value, bad = false) {
  return { then(good, fail) {
    if (bad && !fail) return answered(value, true);
    try {
      const next = (bad ? fail : good)(value);
      return next && next.then ? next : answered(next);
    } catch (error) { return answered(error, true); }
  } };
}

function checkOnline() {
  section = "The leaderboard for all players";
  const real = window.online, realFetch = window.fetch, result = document.getElementById("result"), best = document.getElementById("best");
  const row = (id, score, name = `Player ${id}`) => ({ id, name, score, stops: 5, crew: "Pip", ending: "Sank in the mist" });
  const startAfresh = pretend => {
    window.online = pretend;
    everyone = { rows: null, at: 0, failed: false };
    boardShown = "everyone";
    nameParts = null;
    reset();
  };
  const finish = () => { sailWith(); points.danger = 500; endVoyage("Sank"); draw(); };
  const type = name => { result.querySelector("input").value = name; result.querySelector("form").onsubmit({ preventDefault() {} }); };
  const tidy = run => { try { return run(); } finally { window.online = real; window.fetch = realFetch; everyone = { rows: null, at: 0, failed: false }; nameParts = null; runs = []; reset(); } };
  check("A voyage can be posted once, under a name, and is picked out in the list", () => tidy(() => {
    const sent = [];
    let rows = [row(1, 900000), row(2, 800000)];
    startAfresh({ best: () => answered(rows), post: (name, run) => { sent.push([name, run]); rows = [...rows, { ...run, name, id: 3 }]; return answered({ id: 3, place: 3 }); } });
    if (!best.textContent.includes("Player 1") || best.querySelectorAll("tr").length !== 2) return "the list should be there before setting off";
    finish();
    if (!result.querySelector("form") || !result.textContent.includes("Player 1")) return "there should be a box for a name, and the list";
    type("   ");
    if (sent.length || !result.textContent.includes("Type a name")) return "it should ask for a name";
    type("  Captain   Test ");
    if (sent.length !== 1 || sent[0][0] !== "Captain Test" || sent[0][1] !== thisRun) return `sent ${JSON.stringify(sent)}`;
    if (result.querySelector("form") || !result.textContent.includes("number 3 of all players")) return "it should say how it went";
    if (!result.querySelector(".now")?.textContent.includes("Captain Test")) return "the row should stand out";
    postScore("Again");
    return sent.length === 1 || "it was posted twice";
  }));
  check("A voyage too low for the list still gets a row with its place", () => tidy(() => {
    startAfresh({ best: () => answered([1, 2, 3, 4, 5, 6].map(id => row(id, 900000))), post: () => answered({ id: 99, place: 42 }) });
    finish();
    type("Low");
    const rows = [...result.querySelectorAll("table")].pop().rows;
    return rows.length === 6 && rows[5].className === "now" && rows[5].textContent.startsWith("42.Low") || "it is missing";
  }));
  check("If a name is refused or nothing gets through, the player is told, keeps their name and can try again", () => tidy(() => {
    let answer = answered(Object.assign(new Error("Please pick a different name."), { forPlayer: true }), true);
    startAfresh({ best: () => answered([]), post: () => answer });
    if (!best.textContent.includes("Nobody has posted")) return "an empty list should say so";
    finish();
    type("Rude");
    if (!result.textContent.includes("pick a different name") || result.querySelector("input").value !== "Rude") return "it should say why";
    answer = answered(new Error("secret details"), true);
    type("Fine");
    if (!result.textContent.includes("get through") || result.textContent.includes("secret")) return "it should say it didn't get through";
    answer = answered({ id: 1, place: 1 });
    type("Fine");
    return result.textContent.includes("Posted!") || "it should work the second time";
  }));
  check("Without the internet, the leaderboard from this browser is shown instead", () => tidy(() => {
    startAfresh({ best: () => answered(new Error("offline"), true), post: () => answered(new Error("offline"), true) });
    finish();
    if (!result.textContent.includes("can't be reached") || !result.querySelector(".now")) return "it should fall back";
    startAfresh(undefined);
    finish();
    return !result.querySelector("form") && !result.querySelector(".tabs") && Boolean(result.querySelector(".now")) || "the game should work without online.js";
  }));
  check("Either leaderboard can be picked, and typing isn't interrupted when a list arrives", () => tidy(() => {
    let arrive;
    startAfresh({ best: () => ({ then: good => { arrive = good; } }) });
    finish();
    if (!result.textContent.includes("Fetching")) return "it should say it is fetching";
    const box = result.querySelector("input");
    box.value = "Half a na";
    box.focus();
    draw();
    if (!result.contains(box)) return "the box went away when the game was drawn again";
    arrive([row(1, 900000, "<b>Bold</b>")]);
    if (result.querySelector("input") !== box || box.value !== "Half a na" || document.activeElement !== box) return "what was typed got lost";
    if (result.querySelector("b") || !result.textContent.includes("<b>Bold</b>")) return "a name should only ever be shown as plain words";
    result.querySelectorAll(".tabs button")[1].onclick();
    return !result.textContent.includes("Bold") && Boolean(result.querySelector(".now")) || "the other list should show";
  }));
  check("What is sent to the database is what it expects, and its answers are understood", () => tidy(() => {
    const asked = [];
    let reply = [200, []];
    window.fetch = (url, options) => { asked.push([url, options]); return answered({ ok: reply[0] === 200, json: () => answered(reply[1]) }); };
    let got, wrong;
    real.best(10).then(rows => { got = rows; });
    if (got !== reply[1] || !asked[0][0].startsWith("https://") || !asked[0][0].endsWith(`&season=eq.${SEASON}&order=score.desc,id&limit=10`) || asked[0][1].method !== "GET" || !asked[0][1].headers.apikey.startsWith("sb_publishable_")) return "the list is asked for wrongly";
    reply = [400, { code: "P0001", message: "Please pick a different name." }];
    real.post("Test", { score: 5, stops: 1, crew: "Pip", ending: "Sank" }).then(() => {}, error => { wrong = error; });
    if (asked[1][1].method !== "POST" || !asked[1][0].endsWith("/rpc/post_score") || asked[1][1].body !== JSON.stringify({ p_name: "Test", p_score: 5, p_stops: 1, p_crew: "Pip", p_ending: "Sank", p_season: SEASON })) return "the voyage is sent wrongly";
    if (!wrong || !wrong.forPlayer || !wrong.message.includes("different name")) return "a refusal should reach the player";
    reply = [500, { code: "XX000", message: "Oops" }];
    real.post("Test", {}).then(() => {}, error => { wrong = error; });
    return !wrong.forPlayer || "other problems should stay hidden";
  }));
  check("Every crew name and ending is one the database will take", () =>
    noneOf([...CREW.map(person => person.name).filter(name => !/^[A-Za-z]+$/.test(name)), ...AREAS.map(place => place.name).filter(name => !/^[A-Za-z ]{1,30}$/.test(name))]));
}

function checkAreas() {
  section = "Areas";
  const gate = () => { draw(); return document.querySelector("#choices button.area"); };
  const goTo = number => { area = number; areaStops = 0; };
  AREAS.slice(1).filter(next => !next.clears).forEach((next, i) => check(`The way into ${next.name.toLowerCase()} appears on time, and is locked until you have what it needs`, () => {
    for (let have = 0; have <= next.needs.length; have++) {
      sailWith(...next.needs.slice(0, have));
      goTo(i);
      drift(next.after - 1);
      if (gate()) return "it appeared too soon";
      drift(1);
      if (!gate()) return "it didn't appear";
      const open = have === next.needs.length;
      if (gate().disabled === open) return `with ${have} of ${next.needs.length} items it was ${open ? "locked" : "open"}`;
      travel();
      if (area !== (open ? i + 1 : i)) return "travelling did not follow the lock";
      if (open && (areaStops !== 0 || stops !== next.after || !next.needs.every(aboard))) return "travelling cost something";
    }
    return true;
  }));
  check("There is no button to leave the last area, and a new voyage starts in the first", () => {
    sailWith();
    goTo(AREAS.length - 1);
    areaStops = 50;
    const end = nextArea() === null && gate() === null;
    reset();
    return end && area === 0 && distance === 0;
  });
  check("A Lamp found in a Chest opens the way straight away", () => {
    sailWith("Chest");
    areaStops = AREAS[1].after;
    crew[0].picksLocks = true;
    const locked = gate().disabled, chest = pieces.find(p => p.item.name === "Chest");
    withLoot("Lamp", () => tap(chest));
    const found = pieces.find(p => p.box === chest);
    unstow(found);     // out of the Chest first
    stow(found);
    warned = true;
    setSail();
    return locked && phase === "choose" && !gate().disabled;
  });
  check("What you find gets better in each area", () => {
    for (const item of ITEMS.filter(one => one.qualities)) {
      for (const i of AREAS.keys()) {
        sailWith();
        goTo(i);
        visit(stopWith({ finds: [item.name] }));
        const found = pieces.find(p => p.item === item);
        const best = Math.min(i, item.qualities.length - 1);     // the last one is found everywhere after that
        if (looksOf(found).name !== item.qualities[best].name || !message().includes(item.qualities[best].name)) return `${item.name} was wrong in ${AREAS[i].name}`;
        if (levelOf(item.name) !== 0) return "it should do nothing until it is stowed";
        stow(found);
        if (levelOf(item.name) !== best + 1 || !aboard(item.name)) return `${item.qualities[best].name} does not work`;
      }
    }
    return true;
  });
  check("A Spyglass found in a Chest shows the dangers of the same choices straight away", () => {
    sailWith("Chest");
    offers = EVENTS.filter(event => event.outcomes).slice(0, 2);
    crew[0].picksLocks = true;
    draw();
    const hidden = cardNotes().every(note => note.includes("You need a Spyglass"));
    const chest = pieces.find(p => p.item.name === "Chest");
    withLoot("Spyglass", () => tap(chest));
    const found = pieces.find(p => p.box === chest);
    unstow(found);     // out of the Chest first
    stow(found);
    warned = true;
    setSail();
    return hidden && cardNotes().every(note => note.includes("Danger: "));
  });
  check("Every area only offers its own events, with its own risks, prizes and score", () => {
    for (const [i, { risk: times, extraHit, bonus, distance: further }] of AREAS.entries()) {
      sailWith();
      goTo(i);
      for (let n = 0; n < 100; n++) { threat = null; nextLeg(); if (!offers.every(event => event.areas.includes(i + 1))) return "an event was in the wrong area"; }
      damageHull(["collision"]);
      if (broken.length > HIT_SIZE + extraHit || broken.length < 1) return "wrong collision size";
      sailWith();
      goTo(i);
      visit(stopWith({ finds: ["Lamp"] }));
      if (pieces.filter(p => p.col === null).length !== 1 + bonus) return "wrong number of finds";
      if (Math.abs(multiplier() - 1 - further) > 0.001) return "wrong multiplier";
      sailWith();
      goTo(i);
      visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [["Rope"], ["Rope"]] } });
      const usual = chest => chest.items.filter(name => !NEVER_SOLD.includes(name)).length;     // a Lamp or a Spyglass may be there too
      if (island.risk !== 2 * times || usual(island.chests[0]) !== 1 || usual(island.chests[1]) !== 1 + bonus) return "wrong island";
    }
    return true;
  });
}

function checkStrangeThings() {
  section = "Strange things in the mist";
  const strange = settings => ({ name: "Test island", text: "", island: { risk: 2, rocks: 0.25, chests: [["Rope"], ["Rope"], ["Rope"]], ...settings } });
  check("Fog hides rocks, and stops the crew when they find one", () => {
    sailWith();
    visit(strange({ fog: true }));
    if (![...island.land.values()].some(spot => spot.unseen) || island.land.get(hexKey(island.start)).unseen) return "the wrong hexes are hidden";
    straightIsland({ 6: { rock: true, unseen: true }, 7: { unseen: true } });
    island.selected = crew[0];
    island.route = routeTo([9, 4]);
    if (!island.route || Math.abs(routeRisk() - 100 * (1 - 0.98 ** 9)) > 0.001) return "the risk gave the rock away";
    withRoll(0.999, sendCrew);
    return hexKey(island.places.get(crew[0])) === "5,4" && !island.land.get("6,4").unseen && routeTo([9, 4]) === null;
  });
  check("A Storm Lamp shows rocks in the fog, and a Beacon Lamp shows everything", () => {
    for (const level of [1, 2, 3]) {
      sailWith();
      area = level - 1;
      carry("Lamp");
      visit(strange({ fog: true, ravine: true }));
      const unseen = [...island.land.values()].filter(spot => spot.unseen);
      const rocks = unseen.some(spot => spot.rock), ravine = unseen.some(spot => spot.ravine);
      if (rocks !== level < 2 || ravine !== level < 3) return `level ${level} showed the wrong things`;
    }
    return true;
  });
  check("A ravine hidden by fog stops the crew, without using up Planks", () => {
    landWith("Planks");
    straightIsland({ 8: { unseen: true }, 9: { ravine: true, unseen: true }, 10: { unseen: true } });
    island.selected = crew[0];
    island.route = routeTo([12, 4]);
    if (!island.route || bridgesNeeded(island.route).length) return "the route gave the ravine away";
    withRoll(0.999, sendCrew);
    island.selected = crew[0];
    return hexKey(island.places.get(crew[0])) === "8,4" && aboard("Planks") && bridgesNeeded(routeTo([12, 4])).length === 1;
  });
  check("Rocks never shift into a ravine, or make anything harder to reach", () => {
    for (let i = 0; i < 40; i++) {
      sailWith();
      visit(strange({ shifts: true, ravine: true }));
      const before = [...island.land.values()].filter(spot => spot.rock).map(spot => hexKey(spot.hex)).join();
      shiftRocks();
      const spots = [...island.land.values()];
      if (spots.filter(spot => spot.rock).map(spot => hexKey(spot.hex)).join() === before) return "nothing moved";
      if (spots.some(spot => spot.rock && spot.ravine)) return "a rock is in the ravine";
      const bridges = island.chests.map(chest => (findRoute(island.land, island.start, chest.hex, { planks: true }) || [[0, 0], [0, 0]]).filter(hex => (island.land.get(hexKey(hex)) || { ravine: true }).ravine).length);
      if (bridges.join() !== "0,0,1") return `bridges needed: ${bridges.join()}`;
    }
    return true;
  });
  check("Every chest in the fog can be found in the end", () => {
    for (let i = 0; i < 40; i++) {
      sailWith();
      visit(strange({ fog: true }));
      for (let trip = 0; trip < 200 && island.chests.some(chest => !chest.open); trip++) {
        const chest = island.chests.find(one => !one.open);
        island.selected = crew[0];
        if (!routeTo(chest.hex)) return "there was no way to a chest";
        send(crew[0], chest.hex, 0.999);
      }
      if (island.chests.some(chest => !chest.open)) return "a chest was never reached";
    }
    return true;
  });
  check("Extra finds on islands are never Planks, and every island sometimes has Water lying about", () => {
    for (let i = 0; i < 60; i++) {
      sailWith();
      area = 2;
      visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [["Rope"], ["Rope"]] } });
      if (island.chests.some(chest => chest.items.includes("Planks"))) return "there were Planks";
    }
    return noneOf(EVENTS.filter(event => event.island && !(event.island.sometimes && event.island.sometimes.Water > 0 && event.island.sometimes.Water < 50)).map(event => event.name));
  });
  check("Shifting islands move, but never trap the crew or cut off a chest", () => {
    let moved = 0;
    for (let i = 0; i < 40; i++) {
      sailWith();
      visit(strange({ shifts: true }));
      const rocks = () => [...island.land.values()].filter(spot => spot.rock).map(spot => hexKey(spot.hex)).join();
      for (const [n, chest] of island.chests.entries()) {
        const before = rocks();
        island.selected = crew[n % crew.length];
        const route = routeTo(chest.hex);
        if (!route) return "a chest was cut off";
        island.route = route;
        const wanted = Math.random;
        Math.random = () => 0.999;          // a safe trip, but let the rocks move at random
        const shift = shiftRocks;
        shiftRocks = () => { Math.random = wanted; shift(); };
        try { sendCrew(); } finally { Math.random = wanted; shiftRocks = shift; }
        if (rocks() !== before) moved++;
        if (crew.some(person => island.land.get(hexKey(island.places.get(person))).rock)) return "someone is stuck in a rock";
        if (crew.some(person => !findRoute(island.land, island.start, island.places.get(person), {}))) return "someone is trapped";
      }
    }
    return moved > 100 || `the rocks only moved ${moved} times`;
  });
  check("A whirlpool moves the cargo without losing or overlapping any of it", () => {
    let moved = 0;
    for (let i = 0; i < 60; i++) {
      sailWith("Planks", "Cannon", "Rope");
      const before = pieces.map(p => [p, p.col, p.row]);
      visit(stopWith({ spin: true }));
      const kept = before.filter(([p]) => pieces.includes(p) || isSupply(p)).length;
      if (kept !== before.length || !holdIsLegal() || phase !== "stow") return "something went wrong with the cargo";
      if (pieces.some(p => isHammock(p) && p.col === null)) return "a hammock came loose";
      moved += before.filter(([p, col, row]) => p.col !== col || p.row !== row).length;
    }
    return moved > 200;
  });
  check("A creature takes one item, and never a fixed one", () => {
    for (let i = 0; i < 60; i++) {
      sailWith("Planks", "Cannon", "Rope");
      const before = [...pieces];
      const name = grabItem();
      const gone = before.filter(p => !pieces.includes(p));
      if (gone.length !== 1 || gone[0].item.fixed || gone[0].item.name !== name) return false;
    }
    return true;
  });
  check("A red stop stays on offer until you face it, with one other choice that changes", () => {
    const red = EVENTS.filter(event => event.threat);
    if (!red.length) return "there are none";
    for (const kind of red) {
      sailWith();
      area = kind.areas[0] - 1;
      for (let n = 0; n < 500 && !(threat && threat.name === kind.name); n++) { threat = null; threatsFrom = areaThreats = 0; nextLeg(); }
      twin = null;     // pairs have a check of their own
      const waiting = threat, slot = offers.indexOf(waiting), others = new Set();
      if (slot < 0) return `${kind.name} never turned up`;
      draw();
      if (!document.querySelectorAll("#choices button")[slot].className.includes("threat")) return "it should be red";
      for (let n = 0; n < 40; n++) {
        areaStops = 0;     // or the area would change by itself
        SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
        visit(quietStop);
        if (offers[slot] !== waiting || offers.filter(event => event.threat).length !== 1) return `${kind.name} went away, or another one joined it`;
        others.add(offers[1 - slot].name);
      }
      if (others.size < 2) return "the other choice should change";
      if (AREAS[area + 1]) {
        area++;
        nextLeg();
        if (offers[slot] !== waiting) return "it should follow you to the next area";
        area--;
      }
      visit(waiting);
      if (threat === waiting) return "it should go once you have faced it";
      phase = "choose";
      nextLeg();
      for (let n = 0; n < 30; n++) {
        nextLeg();
        if (offers.some(event => event.threat)) return "another one should not come straight away";
      }
    }
    reset();
    return threat === null || "a new voyage should start without one";
  });
  check("Red stops are rare, with a limit in each area", () => {
    const counts = AREAS.map((_, i) => {
      let shown = 0, most = 0;
      for (let n = 0; n < 300; n++) {
        sailWith();
        area = i;
        threat = null;
        areaThreats = 0;
        for (stops = 1; stops <= 15; stops++) {
          if (stops === 7) shown += areaThreats;     // about as long as most voyages spend in one area
          nextLeg();
          if (threat) { threat = twin = null; threatsFrom = stops + 1 + (AREAS[i].rest ?? THREAT_REST); }     // faced straight away
        }
        most = Math.max(most, areaThreats);
      }
      return { average: shown / 300, most };
    });
    return counts.every(({ average, most }, i) => average > 0.8 && average < 2 && most <= THREAT_MAX || AREAS[i].reds && average > 2.2 && average < 4.5 || AREAS[i].threats && average > 1 && average < 2.5 && most <= AREAS[i].threats) || counts.map(({ average }) => average.toFixed(1)).join(", ");
  });
  check("Mild red stops cost exactly what their card says, and never end a voyage", () => {
    const mild = EVENTS.filter(event => nuisanceOf(event)), realThreat = sufferThreat;
    sufferThreat = () => "";     // the next check is about that
    try {
    for (const event of mild) {
      const { loses = {}, unpaid, tires, gloom, grab } = event.outcomes[0];
      sailWith("Planks", "Food", "Food", "Water");
      crew.forEach(person => { person.likes = "Water"; });
      const before = Object.fromEntries([...SUPPLIES, "Planks"].map(name => [name, supply(name)]));
      const items = pieces.length;
      visit(event);
      if (grab && pieces.length !== items - 1) return `${event.name} took the wrong number of items`;
      if (grab) continue;
      for (const name in before) {
        const spent = before[name] - supply(name), want = (loses[name] || 0) + (SUPPLIES.includes(name) ? hungerAt(1) : 0);
        if (spent !== want) return `${event.name} used ${spent} ${name}, not ${want}`;
      }
      const hurt = crew.filter(person => person.hurt).length, fell = cheer - CHEER.start - CHEER.atSea - CREW_SIZE * CHEER.liked;
      if (broken.length || hurt !== (tires ? 1 : 0) || fell !== (gloom === "everyone" ? CHEER.gloomAll : gloom ? CHEER.gloom : 0) + (tires ? CHEER.injury : 0) || phase !== "choose") return `${event.name} did something else`;
      if (unpaid) {
        sailWith();
        visit(event);
        if (broken.length !== unpaid.length) return `${event.name} should make a hole if you can't pay`;
      }
    }
    } finally { sufferThreat = realThreat; }
    return mild.length > 0;
  });
  check("Each of the crew might get hurt at a red stop, or die if they already were, and only there", () => {
    let hurt = 0, lost = 0;
    const tries = 1500, red = { ...quietStop, threat: true };
    for (let i = 0; i < tries; i++) {
      const [sore, ...well] = crew = CREW.slice(0, 3).map(person => ({ ...person, ...noLuck, hurt: 0 }));
      cheer = CHEER.start;
      sore.hurt = 1;
      const told = sufferThreat([sore]);
      if (!well.every(person => crew.includes(person))) return "someone healthy died";
      if (crew.includes(sore) === told.includes("not survive")) return "it should say who died";
      if (!crew.includes(sore)) lost++;
      hurt += well.filter(person => person.hurt).length;
    }
    if (Math.abs(50 * hurt / tries - THREAT_HURTS) > 5 || Math.abs(100 * lost / tries - THREAT_HURTS) > 5) return `${50 * hurt / tries}% were hurt and ${100 * lost / tries}% died`;
    sailWith();
    withRoll(0, () => visit(quietStop));
    if (crew.some(person => person.hurt)) return "it happened at an ordinary stop";
    sailWith();
    withRoll(0, () => visit(red));
    if (!crew.every(person => person.hurt) || !message().includes("are hurt")) return "nobody was hurt at a red stop";
    const note = eventCard(red).textContent;
    if (!note.includes(`${THREAT_HURTS}%`) || !note.includes("kill")) return "the card should say so";
    sailWith();
    withRoll(0, () => visit({ ...red, outcomes: [{ chance: 100, text: "", tires: true }] }));
    if (crew.length !== CREW_SIZE) return "nobody should be hurt and killed at the same stop";
    withRoll(0, () => visit(red));
    return phase === "over" && !crew.length && thisRun.ending.startsWith("Lost at sea") || "losing everyone should end the voyage";
  });
  check("Without a Cannon you lose nearly every battle, and a wreck has one lying on it", () => {
    const battles = EVENTS.filter(event => event.without === "Cannon"), lose = event => { const last = event.outcomes[event.outcomes.length - 1]; return chanceOf(event, last); };
    if (battles.length !== 2) return "both battles should need one";
    for (const event of battles) {
      sailWith();
      if (lose(event) < 85 || risk(event) < 90) return `${event.name} is too easy without one`;
      carry("Cannonballs");
      if (lose(event) < 85) return "Cannonballs alone should not help";
      carry("Cannon");
      if (lose(event) > 10) return "a loaded Cannon should help";
      sailWith("Cannon");
      if (lose(event) !== event.outcomes[event.outcomes.length - 1].chance) return "a Cannon with nothing to fire is in between";
    }
    for (const event of EVENTS.filter(event => event.dive)) {
      sailWith();
      visit(event);
      const cannon = dive.finds.filter(find => find.lying);
      if (cannon.length !== 1 || cannon[0].item !== "Cannon" || !findsSeen().includes(cannon[0])) return `${event.name} should have a Cannon in plain sight`;
      dive.selected = crew[0];
      dive.plan = [cannon[0]];
      withRoll(0.999, sendDiver);
      if (dive.loot.join() !== "Cannon") return "it should come up with the diver";
    }
    return true;
  });
  check("Every island in the mist and beyond has a Hop Field", () => {
    for (const event of EVENTS.filter(event => event.island)) for (const number of event.areas.filter(number => number > 1)) for (let i = 0; i < 10; i++) {
      sailWith();
      area = number - 1;
      visit(event);
      if (!island.fields.some(field => field.kind.name === "Hop Field" && field.hexes.length)) return `${event.name} has none in area ${number}`;
    }
    return true;
  });
  check("Raw Fish is cooked and eaten like other raw food, and an Ammo Box keeps a Lamp and a Spyglass working", () => {
    const fish = ITEMS.find(item => item.name === "Raw Fish");
    if (!fish.raw || !fish.cooked || fish.shape.join() !== ".##,.##,#..") return "the fish is wrong";
    for (let i = 0; i < 100; i++) { loadedDock(); if (pieces.some(p => p.item.raw)) return "it should not be there at the start"; }
    sailWith("Ammo Box", "Lamp", "Spyglass");
    const box = pieces.find(p => p.item.name === "Ammo Box");
    for (const name of ["Lamp", "Spyglass"]) {
      const piece = pieces.find(p => p.item.name === name), spot = roomInside(box, piece);
      if (!spot) return `the ${name} does not fit`;
      putInside(box, piece, spot);
      if (piece.box !== box || !aboard(name) || levelOf(name) !== 1) return `the ${name} stopped working`;
    }
    return missingFor(AREAS[2]).length === 0;
  });
  check("A ghost ship charges full price, and only curses you if you trade", () => {
    const ghost = { name: "Test ghost", text: "", trade: { oneOf: ["Rope"], always: ["Planks"], curse: ["hurt", "hole"] } };
    const cursed = () => crew.filter(person => person.hurt).length + broken.length;
    const seen = { hurt: 0, hole: 0 };
    for (let i = 0; i < 40; i++) {
      sailWith("Lamp", "Chest");
      visit(ghost);
      stow(pieces.find(p => p.trader && p.item.name === "Planks"));
      unstow(pieces.find(p => p.item.name === "Lamp"));
      if (deal().cost !== squaresIn(pieces.find(p => p.trader && p.item.name === "Planks"))) return `Planks cost ${deal().cost}`;
      setSail();
      if (phase !== "trade") return "it took too little";
      unstow(pieces.find(p => p.item.name === "Chest"));
      setSail();
      if (phase === "trade" || cursed() !== 1) return "a trade should cost exactly one curse";
      if (points.danger !== SCORE.curse) return "facing the curse should earn points";
      if (broken.length) seen.hole++; else seen.hurt++;
    }
    sailWith();
    visit(ghost);
    setSail();
    return seen.hurt > 5 && seen.hole > 5 && phase === "choose" && cursed() === 0 && points.danger === 0;
  });
  check("Sirens only lure crew who aren't happy, and a Relic keeps everyone safe", () => {
    const sirens = { name: "Test sirens", text: "", lure: true, boost: { needs: ["Relic"], text: "" }, outcomes: [{ text: "" }, { text: "", damage: ["collision"] }] };
    sailWith("Rope");
    const content = risk(sirens);
    cheer = 65;
    const happy = risk(sirens);
    cheer = 30;
    const unhappy = risk(sirens);
    carry("Relic");
    const all = mood => Math.round(100 * (1 - (1 - LURED[mood] / 100) ** crew.length));
    return (happy === all("Happy") && content === all("Content") && unhappy === all("Unhappy") && risk(sirens) === 0) || [happy, content, unhappy, risk(sirens)].join();
  });
  check("Every trader's goods fit side by side", () => {
    for (const event of EVENTS.filter(e => e.trade)) {
      for (let i = 0; i < 20; i++) { sailWith(); visit(event); if (overlapping(pieces.filter(p => p.trader))) return event.name; }
    }
    return true;
  });
}

function checkRelics() {
  section = "Relics and the altar";
  const temple = { name: "Test temple", text: "", island: { risk: 2, rocks: 0.2, altar: true, chests: [[SUPPLIES[0]]] } };
  const leave = name => powers.push(name);
  check("Each Relic is only found once in a voyage, and then Chests are found instead", () => {
    for (let i = 0; i < 30; i++) {
      sailWith();
      const names = [];
      RELICS.forEach(() => {
        visit(stopWith({ finds: ["Relic"] }));
        const found = pieces.find(p => p.col === null);
        names.push(found.item.name);
        pieces = pieces.filter(p => p !== found);
        SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
      });
      if ([...names].sort().join() !== RELICS.map(relic => relic.name).sort().join()) return `found ${names.join()}`;
      visit(stopWith({ finds: ["Relic", "Rope"] }));
      if (pieces.filter(p => p.col === null).map(p => p.item.name).join() !== "Chest,Rope" || message().includes("Relic")) return "a sixth Relic turned up";
    }
    reset();
    return relicsLeft().length === RELICS.length || "a new voyage should have them all again";
  });
  check("Nothing gives away which Relic is which until it is on the altar", () => {
    sailWith("Relic");
    visit(temple);
    draw();
    const telling = RELICS.filter(({ name }) => document.getElementById("offstage").textContent.includes(name) || looksOf(pieces.find(p => countsAs(p, "Relic"))).name !== "Relic");
    return noneOf(telling.map(relic => relic.name));
  });
  check("The altar is paved all round, clear of everything else, and within reach", () => {
    for (let i = 0; i < 150; i++) {
      const { land, start, altar, chests, fields } = makeIsland({ ...temple.island, fields: 2, chests: [["Food"], ["Water"], ["Chest"]] });
      const paved = [altar, ...neighbours(altar)].map(hexKey);
      if (paved.some(key => !land.get(key) || !land.get(key).paved || land.get(key).rock)) return "the paving is wrong";
      if ([...chests.map(chest => chest.hex), ...fields.flatMap(field => field.hexes)].some(hex => paved.includes(hexKey(hex)))) return "something is on the paving";
      if (!findRoute(land, start, altar, {})) return "the altar can't be reached";
    }
    return true;
  });
  check("Leaving Relics on the altar takes them out of the hold for good, and keeps their power and points", () => {
    sailWith("Relic", "Relic");
    const kinds = pieces.filter(p => countsAs(p, "Relic")).map(p => p.item.name), before = scoreParts().find(([what]) => what === "Relics kept")[1];
    visit(temple);
    crew.forEach(person => { person.hurt = 0; });
    send(crew[0], island.altar, 0);
    if (powers.length) return "someone who got hurt still left them there";
    send(crew[1], island.altar, 0.999);
    draw();
    const shown = document.getElementById("powers").textContent;
    return !aboard("Relic") && powers.join() === kinds.join() && kinds.every(name => shown.includes(name) && message().includes(name)) &&
      scoreParts().find(([what]) => what === "Relics kept")[1] === before && before === 2 * SCORE.relic;
  });
  check("The altar does nothing without a Relic", () => {
    sailWith();
    visit(temple);
    send(crew[0], island.altar, 0.999);
    return powers.length === 0 && message().includes("Nothing aboard fits");
  });
  check("A Pump slows floods while it is in the hold, and works alongside the Drowned Idol", () => {
    sailWith();
    broken = [[5, 6]];
    leakAge = { "5,6": FLOOD_STOPS + PUMP_DELAY + 1 };
    const seen = () => [floodedSquares().length, stopsToSink()];
    const [wet, left] = seen();
    addCargo("Pump");
    const pump = pieces[pieces.length - 1];
    if (seen().join() !== [wet, left].join()) return "it should do nothing until it is stowed";
    stow(pump);
    const [pumped, longer] = seen();
    if (pumped >= wet || longer <= left) return "it should slow the flood";
    carry("Pump");
    if (seen().join() !== [pumped, longer].join()) return "a second one should make no difference";
    leakAge = { "5,6": FLOOD_STOPS + PUMP_DELAY - 1 };
    if (floodedSquares().length) return "it should flood later";
    leakAge = { "5,6": FLOOD_STOPS + PUMP_DELAY };
    if (floodedSquares().length !== 1) return "it should still flood in the end";
    leakAge = { "5,6": FLOOD_STOPS + PUMP_DELAY + 1 };
    if (floodedSquares().length !== cells(HOLD).filter(([c, r]) => Math.abs(c - 5) + Math.abs(r - 6) <= FLOOD_SPREAD - PUMP_SLOWS).length) return "it should spread less far";
    leave("Drowned Idol");
    return seen()[1] > longer || "the Idol should still help";
  });
  check("The Drowned Idol slows floods", () => {
    sailWith();
    broken = [[5, 6]];
    leakAge = { "5,6": FLOOD_STOPS + 1 };
    const before = floodedSquares().length, left = stopsToSink();
    leave("Drowned Idol");
    return floodedSquares().length < before && stopsToSink() > left;
  });
  check("The Hollow Compass shows the exact danger of everywhere without a Spyglass", () => {
    sailWith();
    leave("Hollow Compass");
    return noneOf(EVENTS.filter(event => !event.trade && !event.port && !nuisanceOf(event)).filter(event => { offers = [event, event]; draw(); return !/\d+%/.test(cardNotes()[0]) || cardNotes()[0].includes("Might"); }).map(event => event.name));
  });
  check("The Black Pearl keeps the crew out of the red, and stops anyone being lured", () => {
    sailWith();
    leave("Black Pearl");
    cheerUp("test", -500);
    return crewLevel().name === "Content" && risk(EVENTS.find(event => event.lure)) === 0;
  });
  check("The Tide Tablet grows the hold, which still floods, breaks and carries cargo as it should", () => {
    do { sailWith("Relic"); } while (!pieces.some(p => p.item.name === "Tide Tablet"));
    const before = cells(hold).length;
    visit(temple);
    send(crew[0], island.altar, 0.999);
    if (cells(hold).length <= before) return "it didn't grow";
    leaveIsland();
    const extra = cells(hold).filter(([c, r]) => HOLD[r][c] !== "#");
    addCargo("Stove");
    const stove = pieces[pieces.length - 1];
    stove.shape = ["#"];     // small enough for a single new square
    if (!extra.every(([c, r]) => fits(stove, c, r))) return "nothing fits in the new squares";
    for (let i = 0; i < 40; i++) { damageHull(["collision", "cannonball"]); if (!holdIsLegal()) return "the hold went wrong"; broken = []; }
    broken = [extra[0]];
    leakAge = { [extra[0]]: 90 };
    if (floodedSquares().length !== cells(hold).length) return "the new squares don't flood";
    reset();
    return cells(hold).length === before || "a new voyage should have the usual hold";
  });
  check("The Whispering Bell makes the multiplier climb faster", () => {
    sailWith();
    leave("Whispering Bell");
    visit(quietStop);
    return Math.abs(multiplier() - 1 - AREAS[0].distance * BELL_BOOST) < 0.001;
  });}

function checkSailing() {
  section = "Choosing where to sail";
  check("There are always two different kinds of choice, and never the kind you just visited", () => {
    sailWith();
    for (let i = 0; i < 600; i++) {
      const last = EVENTS[i % EVENTS.length];
      area = pickRandom(last.areas) - 1;
      SUPPLIES.forEach(name => { missed[name] = 0; }); cheer = CHEER.start;
      visited = [kindOf(last)];
      nextLeg();
      if (offers.length !== 2 || kindOf(offers[0]) === kindOf(offers[1])) return `offered ${offers.map(event => event.name).join(" and ")}`;
      if (offers.some(event => kindOf(event) === kindOf(last) && !event.threat)) return `offered ${kindOf(last)} twice in a row`;
    }
    return true;
  });
  check("Whole voyages never make the same kind of stop twice in a row", () => {
    for (let i = 0; i < 15; i++) {
      playVoyage(i % 2 === 0);
      const again = visited.find((kind, stop) => stop && kind === visited[stop - 1]);
      if (again) return `${again} came up twice in a row`;
      if (visited.length !== stops) return "a stop was not remembered";
    }
    return true;
  });
  check("Places not visited lately come up more often", () => {
    const count = history => {
      reset();
      visited = history;
      return Array.from({ length: 2000 }, () => pickFresh(EVENTS.filter(event => ["Trade Post", "Narrow Reef"].includes(event.name)))).filter(event => event.name === "Trade Post").length;
    };
    const recent = count(["trader", "Ship Battle"]), never = count([]);
    return recent > 250 && recent < 550 && never > 850 || `${recent} and ${never} times in 2000`;
  });
  check("Each Spyglass shows more than the one before", () => {
    const shown = level => {
      sailWith();
      if (level) { area = level - 1; carry("Spyglass"); area = 0; }
      return EVENTS.map(event => { offers = [event, event]; draw(); return cardNotes()[0].replace(`${THREAT_HURTS}% chance to hurt each`, ""); });
    };
    const [none, brass, silver, gold] = [0, 1, 2, 3].map(shown);
    return noneOf(EVENTS.filter((event, i) => {
      if (nuisanceOf(event)) return [none, brass, silver, gold].some(notes => !notes[i].includes(nuisanceOf(event)));     // always plain to see
      if (event.port) return [none, brass, silver, gold].some(notes => notes[i] !== none[i] || /danger|Might/i.test(notes[i]));     // nothing to find out
      const holds = note => note.includes("Might ");
      if (holds(none[i]) || holds(brass[i]) || !holds(silver[i]) || !holds(gold[i])) return true;
      if (event.trade) return false;
      return !none[i].includes(event.island ? "Danger unknown" : "You need a Spyglass") || !/Danger: (none|low|medium|high)$/.test(brass[i]) || /\d+%/.test(silver[i]) || !/\d+%/.test(gold[i]);
    }).map(event => event.name));
  });
  check("A Beacon Lamp warns of trouble, and is always right", () => {
    let trouble = 0, fine = 0;
    for (let i = 0; i < 80; i++) {
      sailWith();
      area = 2;
      carry("Lamp");
      nextLeg();
      draw();
      const event = offers.find(one => !nuisanceOf(one));     // those say what they cost instead
      const said = cardNotes()[offers.indexOf(event)].includes("Beacon");
      if (!event.outcomes) { if (said) return "it warned about a place with no outcomes"; continue; }
      visit(event);
      if (said !== broken.length > 0) return `${event.name}: ${said ? "a false alarm" : "no warning"}`;
      if (said) trouble++; else fine++;
    }
    return (trouble > 5 && fine > 5) || "there were too few to tell";
  });
  check("Every trader can be offered with a Spyglass aboard", () => {
    sailWith("Spyglass");
    offers = EVENTS.filter(event => event.trade);
    draw();
    return true;
  });
  check("Items that help at an event only work as a full set, and are used up if they should be", () => {
    for (const event of EVENTS.filter(e => e.boost)) {
      const { needs, uses } = event.boost;
      sailWith();
      if (isBoosted(event)) return `${event.name} is boosted by nothing`;
      if (needs.length > 1) { carry(needs[0]); if (isBoosted(event)) return `${event.name} only needed ${needs[0]}`; }
      sailWith(...needs);
      if (!isBoosted(event)) return `${event.name} is not boosted by ${needs.join(" and ")}`;
      const count = () => pieces.filter(p => countsAs(p, uses) && !p.trader).length;
      const quietly = { ...event, outcomes: event.outcomes.map(o => ({ ...o, finds: undefined, damage: undefined })) };
      visit(quietly);
      if (uses && count() !== 0) return `${event.name} did not use up ${uses}`;
    }
    return true;
  });
}

function checkAdrift() {
  section = "Crates and barrels in the water";
  const wreckage = stopWith({ finds: ["Rope", "Planks", "Lamp"], adrift: 100, empties: 2 });
  const boxes = () => [...document.querySelectorAll("#adrift button")];
  check("Clicking each one gives what was inside it, once", () => {
    sailWith();
    visit(wreckage);
    if (phase !== "stow" || boxes().length !== 5 || adrift.length !== 5) return "there should be five to open";
    if (pieces.some(p => p.col === null) || /Rope|Planks|Lamp/.test(message())) return "nothing should be given away before you look";
    for (const box of [...adrift]) {
      const before = pieces.length;
      boxes()[adrift.indexOf(box)].click();
      if (pieces.length !== before + (box.item ? 1 : 0)) return "the wrong thing was inside";
      boxes()[adrift.indexOf(box)].click();
      openContainer(box);
      if (pieces.length !== before + (box.item ? 1 : 0)) return "it could be opened twice";
    }
    return pieces.filter(p => p.col === null).map(p => p.item.name).sort().join() === "Lamp,Planks,Rope" || "something was missing";
  });
  check("There is a place in the water for as many as can ever float there", () => {
    const most = Math.max(...EVENTS.flatMap(event => (event.outcomes || []).filter(outcome => outcome.adrift).map(outcome =>
      outcome.finds.length + (outcome.empties || 0) + Math.max(...event.areas.map(number => AREAS[number - 1].bonus)))));
    sailWith();
    visit(stopWith({ finds: [], adrift: 100, empties: most }));
    const water = canvas.getBoundingClientRect(), places = boxes().map(box => box.getBoundingClientRect()).map(({ left, top }) => [(left - water.left) / water.width, (top - water.top) / water.height]);
    if (!water.height || places.length !== most) return `${places.length} of ${most} are showing`;
    const lost = places.filter(([across, down]) => across < 0.5 || across > 0.91 || down < 0.5 || down > 0.85).length;
    return !lost && new Set(places.map(String)).size === most || `${lost} are out of the water`;
  });
  check("You are warned once before leaving any unopened, and they don't follow you", () => {
    sailWith();
    visit(wreckage);
    setSail();
    if (phase !== "stow" || !message().includes("opened everything")) return "there was no warning";
    setSail();
    return phase === "choose" && !adrift.length && !boxes().length && document.getElementById("adrift").hidden && !pieces.some(p => p.col === null);
  });
  check("There is no warning once they are all open", () => {
    sailWith();
    visit(stopWith({ finds: ["Rope"], adrift: 0, empties: 1 }));
    adrift.forEach(openContainer);
    setSail();
    return phase === "choose";
  });
  check("Finds are inside about as often as promised", () => {
    let full = 0;
    for (let i = 0; i < 1500; i++) { setAdrift(["Rope", "Rope"], { adrift: 65, empties: 1 }); full += adrift.filter(box => box.item).length; }
    adrift = [];
    return Math.abs(100 * full / 3000 - 65) < 4 || `${100 * full / 3000}%`;
  });
}

function checkPorts() {
  section = "Ports";
  const place = EVENTS.find(event => event.port), rook = PORT_CREW[0];
  const meet = name => port.people.find(person => person.name === name);
  const names = list => list.map(person => person.name).sort().join();
  const beds = () => pieces.filter(isHammock), loose = () => pieces.filter(p => !inHold(p)).map(p => p.item.name).sort().join();
  const swap = (arriving, leaving) => { choosePort(arriving); swapCrew(leaving); };
  const tieUp = (...cargo) => { sailWith(...cargo); visit({ ...giveName(place), roll: 0.5 }); };
  // Tie up with someone in particular waiting, leaving out everyone in "without".
  const tieUpWith = (name, ...cargo) => { for (let i = 0; i < 300; i++) { tieUp(...cargo); if (meet(name)) return meet(name); } throw new Error(`${name} never turned up`); };
  check("Every port has a name of its own that ends in Port", () => EVENTS.filter(event => event.port).length === 1 && place.names.length >= 5 && !repeated(place.names).length &&
    place.names.includes(giveName(place).title) && noneOf(place.names.filter(name => !/ Port$/.test(name) || name.length > 17)));
  check("Ports turn up now and then in every area they belong to", () => {
    sailWith();
    for (const n of place.areas) {
      area = n - 1; visited = []; threat = twin = null; threatsFrom = 999;
      let seen = 0;
      for (let i = 0; i < 400; i++) { nextLeg(); areaStops = 0; if (offers.some(event => event.port)) seen++; }
      if (seen < 25 || seen > 260) return `${seen} times in 400 in area ${n}`;
    }
    return true;
  });
  check("Two of the usual crew wait there, who aren't aboard, and someone who can't be picked at the start", () => {
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      tieUp();
      const usual = port.people.slice(0, 2), [special] = port.people.slice(2);
      if (port.people.length !== 3 || repeated(port.people.map(p => p.name)).length || port.people.some(p => p.hurt !== 0)) return "wrong people";
      if (usual.some(p => !CREW.some(one => one.name === p.name) || crew.some(one => one.name === p.name))) return "someone is there twice";
      if (!PORT_CREW.some(one => one.name === special.name) || CREW.some(one => one.name === special.name)) return "nobody new";
      usual.forEach(p => seen.add(p.name));
    }
    return seen.size === CREW.length - CREW_SIZE || `only ever ${[...seen].join()}`;
  });
  check("Nobody new is on offer at the start, or found at sea", () => {
    reset();
    const words = document.getElementById("choices").textContent;
    if (PORT_CREW.some(({ name }) => words.includes(name))) return "at the start";
    sailWith();
    for (let i = 0; i < 100; i++) { const found = findRecruit(1000); if (found && PORT_CREW.some(({ name }) => name === found.name)) return "at sea"; }
    return true;
  });
  check("Everything aboard can be moved in a port, and the fixed items are fixed again afterwards", () => {
    sailWith("Cannon", "Stove");
    const fixed = pieces.filter(p => p.item.fixed), before = fixed.every(isFixed) && fixed.length >= 4;
    visit(giveName(place));
    if (!before || phase !== "stow" || pieces.some(isFixed)) return "still fixed";
    const cannon = pieces.find(p => p.item.name === "Cannon");
    dragOnto(cannon, [DOCK_X + 200, DOCK_Y + 10 * CELL]);
    if (inHold(cannon) || cannon.dock[1] < PORT_ROW) return "it didn't come off";
    stow(cannon);
    setSail();
    return phase === "choose" && pieces.filter(p => p.item.fixed).every(isFixed) && port === null;
  });
  check("You are warned before you leave a Cannon or a Stove on the dock", () => {
    tieUp("Cannon");
    unstow(pieces.find(p => p.item.name === "Cannon"));
    setSail();
    const warnedFirst = phase === "stow" && message().includes("Cannon");
    setSail();
    return warnedFirst && phase === "choose" && !aboard("Cannon");
  });
  check("You can't leave a port without a Hammock for everyone", () => {
    tieUp();
    unstow(beds()[0]);
    setSail();
    setSail();
    return phase === "stow" && Boolean(port);
  });
  check("Clicking a card and then one of the crew swaps them", () => {
    const person = tieUpWith(rook.name), leaver = crew[1];
    const cards = () => [...document.querySelectorAll("#choices.port button")], at = port.people.indexOf(person);
    if (document.getElementById("choices").hidden || cards().length !== 3) return "no cards";
    cards()[at].click();
    if (cards()[at].getAttribute("aria-pressed") !== "true" || !message().includes(person.name)) return "not picked";
    cards()[at].click();
    if (port.chosen || cards()[at].getAttribute("aria-pressed") !== "false") return "can't change your mind";
    cards()[at].click();
    document.querySelectorAll("#party button")[1].click();
    return crew[1] === person && !crew.includes(leaver) && port.people[at] === leaver && crew.length === CREW_SIZE && !port.chosen &&
      cards()[at].textContent.includes(leaver.name) && document.querySelectorAll("#party button")[1].textContent.includes(person.name);
  });
  check("The cards get out of the way of an open box", () => {
    tieUp("Wood Crate");
    toggleBox(pieces.find(p => p.item.name === "Wood Crate"));
    draw();
    const gone = document.getElementById("choices").hidden;
    openBox = null;
    draw();
    return gone && !document.getElementById("choices").hidden;
  });
  check("A swap can be undone before you sail, and nothing is gained or lost", () => {
    const person = tieUpWith(rook.name), leaver = crew[0], count = pieces.length, all = names([...crew, ...port.people]), happy = cheer;
    for (let i = 0; i < 4; i++) { swap(person, leaver); swap(leaver, person); }
    swap(person, leaver);
    const gift = pieces.filter(p => p.item.name === "Plain Cutlass");
    if (gift.length !== 1 || pieces.length !== count + 1) return `${pieces.length - count} more items`;
    swap(leaver, person);
    return crew[0] === leaver && pieces.length === count && !pieces.some(p => p.item.name === "Plain Cutlass") && names([...crew, ...port.people]) === all && cheer === happy;
  });
  check("Swapping someone out and back in doesn't replace what they brought, once it is gone", () => {
    const person = tieUpWith(rook.name), leaver = crew[0];
    swap(person, leaver);
    throwOver(pieces.find(p => p.item.name === "Plain Cutlass"));
    swap(leaver, person);
    swap(person, leaver);
    return !pieces.some(p => p.item.name === "Plain Cutlass");
  });
  check("What someone brings leaves with them, even from the hold", () => {
    const person = tieUpWith(rook.name), leaver = crew[0];
    swap(person, leaver);
    stow(pieces.find(p => p.item.name === "Plain Cutlass"));
    if (!aboard("Plain Cutlass")) return "it didn't fit";
    swap(leaver, person);
    return !aboard("Plain Cutlass") && !loose().includes("Cutlass");
  });
  check("Someone who needs a Hammock gets one, and someone who doesn't leaves one spare", () => {
    tieUp();
    const sable = crew.find(person => person.noHammock), before = beds().length, sleeper = port.people.find(person => !person.noHammock);
    swap(sleeper, sable);
    if (beds().length !== before + 1 || !loose().includes("Hammock")) return "no new one";
    swap(sable, sleeper);
    if (beds().length !== before || loose().includes("Hammock")) return "it stayed when the swap was undone";
    swap(sleeper, sable);
    stowAll();
    swap(sable, sleeper);
    if (beds().length !== before + 1 || !message().includes("spare Hammock")) return "the stowed one went too";
    unstow(beds()[0]);
    for (let i = 0; i < 2 && phase === "stow"; i++) setSail();
    return phase === "choose" && beds().length === before;
  });
  check("The leaderboard names everyone who sailed, but not those who only tried the deck", () => {
    const person = tieUpWith(rook.name), leaver = crew[0], other = port.people[0];
    swap(other, leaver); swap(leaver, other);
    swap(person, leaver);
    stowAll();
    for (let i = 0; i < 2 && phase === "stow"; i++) setSail();
    return phase === "choose" && sailed.length === CREW_SIZE + 1 && sailed.includes(person.name) && sailed.includes(leaver.name) && !sailed.includes(other.name) && ashore.join() === leaver.name;
  });
  check("Someone left in a port can turn up in another, but someone who died never does", () => {
    for (let i = 0; i < 40; i++) {
      sailWith();
      const [dead, left] = crew;
      crew = crew.filter(p => p !== dead && p !== left);
      ashore = [left.name];
      port = { people: [] };
      const people = Array.from({ length: 30 }, portCrew).flat().map(p => p.name);
      port = null;
      if (people.includes(dead.name)) return "a ghost";
      if (!people.includes(left.name)) return "they never come back";
    }
    return true;
  });
  check("If everyone from the ports has died, a third of the usual crew is there instead", () => {
    sailWith();
    sailed.push(...PORT_CREW.map(person => person.name));
    const people = portCrew();
    return people.length === 3 && people.every(p => CREW.some(one => one.name === p.name));
  });
  check("A port counts as land, so it cures seasickness", () => {
    sailWith();
    atSea = LAND_STOPS + 2;
    visit(giveName(place));
    return atSea === 0;
  });
  check("What is on the dock stays in its crate, below the people", () => {
    tieUp("Cannon", "Stove", "Rope");
    [...pieces].forEach(unstow);
    return pieces.every(p => p.dock[1] >= PORT_ROW && p.dock[1] + p.shape.length <= DOCK_ROWS && p.dock[0] + p.shape[0].length <= DOCK_COLS);
  });
  check("Starting again in a port leaves it behind", () => { tieUp(); reset(); return port === null && !ashore.length; });

  check("There is always one Grog and one cooked meal on the dock, free to take", () => {
    const meals = new Set();
    for (let i = 0; i < 60; i++) {
      tieUp();
      const gifts = pieces.filter(p => !inHold(p)), meal = gifts.find(p => p.cooked);
      if (gifts.length !== 2 || gifts.filter(p => p.item.name === "Grog").length !== 1 || !meal || !meal.item.cooked || gifts.some(p => p.trader)) return `${gifts.length} things there`;
      if (!gifts.every(p => message().includes(looksOf(p).name))) return "the message doesn't say so";
      meals.add(looksOf(meal).name);
      if (i) continue;
      const before = supply("Food");
      stow(meal);
      if (supply("Food") !== before + squaresIn(meal) * COOKED_WORTH) return "it should count as cooked";
    }
    return meals.size > 2;
  });
  check("Everyone who can't be picked at the start turns up in the ports", () => {
    const seen = new Set();
    for (let i = 0; i < 90; i++) { sailWith(); portCrew().forEach(p => seen.add(p.name)); }
    return noneOf(PORT_CREW.filter(({ name }) => !seen.has(name)).map(({ name }) => name));
  });

  // Out of something, with a wizard aboard, a moment before the voyage would end.
  const wizard = PORT_CREW.find(person => person.conjures), talker = PORT_CREW.find(person => person.haggles);
  const starving = (names, lacking, who = wizard) => {
    sailWith(...names);
    crew = [{ ...who, likes: "nothing", hurt: 0 }, ...crew.slice(1)];
    pieces = pieces.filter(p => !lacking.some(name => countsAs(p, name)));
    SUPPLIES.forEach(name => { missed[name] = lacking.includes(name) ? GRACE_STOPS : 0; });
    cheer = 50;
  };
  check("The wizard saves the voyage by turning one item into what has run out", () => {
    for (const name of SUPPLIES) for (let i = 0; i < 30; i++) {
      starving(["Rope", "Hook", "Lamp"], [name]);
      const count = pieces.length, other = SUPPLIES.find(one => one !== name), had = supply(other);
      const words = nextLeg();
      if (phase !== "choose" || pieces.length !== count || supply(name) < 1 || supply(other) !== had || !holdIsLegal()) return `${name}: ${words}`;
      if (["Rope", "Hook", "Lamp"].filter(aboard).length !== 2 || !words.includes(wizard.name)) return "it should take exactly one thing";
    }
    return true;
  });
  check("He can save it from both at once, and uses up two items", () => {
    starving(["Rope", "Hook"], ["Food", "Water"]);
    nextLeg();
    return phase === "choose" && supply("Food") > 0 && supply("Water") > 0 && !aboard("Rope") && !aboard("Hook");
  });
  check("Which item he changes is random, but never a Hammock", () => {
    const gone = new Set();
    for (let i = 0; i < 80; i++) {
      starving(["Rope", "Hook", "Lamp"], ["Water"]);
      const sleeping = pieces.filter(isHammock).length;
      nextLeg();
      if (pieces.filter(isHammock).length !== sleeping) return "he took a Hammock";
      ["Rope", "Hook", "Lamp"].filter(name => !aboard(name)).forEach(name => gone.add(name));
    }
    return gone.size === 3;
  });
  check("He can't make more than there is room for, and a box with things in it is safe", () => {
    starving(["Lockpick"], ["Water"]);
    while (true) { addCargo("Nails"); const piece = pieces[pieces.length - 1]; stow(piece); if (piece.col === null) { pieces.pop(); break; } }
    stops = 20;     // they need more than he can make by now, but he still buys one more stop
    nextLeg();
    if (phase !== "choose" || !holdIsLegal() || supply("Water") < 1 || supply("Water") >= neededOf("Water")) return "a full hold";
    for (const food of FOODS) for (let i = 0; i < 3; i++) {     // every kind, in a hole of a single square on the left edge
      starving(["Lockpick"], ["Food"]);
      const pick = pieces.find(p => p.item.name === "Lockpick"), edge = cells(hold)[0];
      pieces = [pick];
      [pick.col, pick.row] = edge;
      const row = hold.indexOf(hold.find((line, r) => r > edge[1] && line[0] === "#"));
      [pick.col, pick.row] = [0, row];
      cells(hold).filter(([c, r]) => c !== 0 || r !== row).forEach(([col, r]) => pieces.push({ ...makePiece("Lockpick"), item: { name: "Hammock", shape: ["#"] }, shape: ["#"], col, row: r }));
      const usual = makePiece;
      makePiece = (name, ...rest) => usual(name === "Food" ? food.name : name, ...rest);
      try { conjure("Food"); } finally { makePiece = usual; }
      if (supply("Food") !== 1 || !holdIsLegal()) return `no room for ${food.name}`;
    }
    starving(["Wood Crate", "Nails"], ["Water"]);
    const box = pieces.find(p => p.item.name === "Wood Crate"), nails = pieces.find(p => p.item.name === "Nails");
    putInside(box, nails, roomInside(box, nails));
    nextLeg();
    return phase === "over" && pieces.includes(box);
  });
  check("Without him, or with nothing left to change, running out still ends the voyage", () => {
    starving(["Rope"], ["Water"], rook);
    nextLeg();
    if (phase !== "over") return "without him";
    starving([], ["Water"]);
    nextLeg();
    return phase === "over";
  });
  check("He does nothing until the very last moment", () => {
    starving(["Rope"], ["Water"]);
    missed.Water = GRACE_STOPS - 1;
    nextLeg();
    return phase === "choose" && aboard("Rope") && !supply("Water");
  });
  check("The wizard makes the crew unhappier at every stop, unless he is alone", () => {
    const change = list => { sailWith(); crew = list(crew); cheer = 50; passTime(); return cheer - 50; };
    const usual = change(list => list), pest = { ...wizard, likes: "nothing", hurt: 0 };
    return CHEER.upset <= -3 && change(list => [pest, ...list.slice(1)]) === usual + CHEER.upset && change(() => [pest]) === usual;
  });
  check("The sweet talker gets 2 squares free at a trader, on top of the usual ones", () => {
    const shop = { name: "Test trader", text: "", trade: { oneOf: ["Nails"], always: ["Planks"] } };
    const open = who => { sailWith("Rope"); crew = [{ ...who, likes: "nothing", hurt: 0 }, ...crew.slice(1)]; visit(shop); return pieces.find(p => p.trader && p.item.name === "Nails"); };
    stow(open(talker));
    draw();
    if (deal().cost !== 2 || deal().paid !== 2) return "Nails should be free";
    setSail();
    if (phase === "trade" || !aboard("Nails") || !aboard("Rope") || !message().includes(talker.name)) return `you can't take them: ${message()}`;
    stow(open(rook));
    setSail();
    if (phase !== "trade") return "anyone can do it";
    open(talker);
    unstow(pieces.find(p => p.item.name === "Rope"));
    const { offered, paid } = deal();
    if (paid !== offered + Math.floor(offered / FREE_SQUARE) + 2) return `${offered} bought ${paid}`;
    stow(pieces.find(p => p.item.name === "Rope"));
    stow(pieces.find(p => p.trader && p.item.name === "Planks"));
    setSail();
    return message().includes("Add 3 more") || message();     // Planks are 6 squares: 2 for nothing, and 3 squares buy the other 4
  });

  // The person with three hearts, aboard and with nothing else going on.
  const hardy = (hurt = 0) => { sailWith(); const person = { ...rook, likes: "nothing", hurt }; crew = [person, ...crew.slice(1)]; cheer = 50; return person; };
  const lucky = (roll, run) => { const random = Math.random; Math.random = () => roll; try { return run(); } finally { Math.random = random; } };
  check("Rook has three hearts, and is only on their last one after two injuries", () => {
    const person = hardy(), shown = [0, 1, 2].map(hurt => { person.hurt = hurt; draw(); return document.querySelector("#party button").children[1].textContent; });
    const usual = crew[1];
    usual.hurt = 1;
    draw();
    return rook.lives === 3 && shown.join("|") === "\u2665\u2665\u2665 Healthy|\u2665\u2665 Hurt|\u2665 Needs rest" && document.querySelectorAll("#party button")[1].children[1].textContent === "\u2665 Needs rest" || shown.join("|");
  });
  check("A trip ashore takes three goes to kill Rook, and two for anyone else", () => lucky(0.99, () => {
    const tries = person => { let n = 0; while (crew.includes(person)) { harm(person, "falls over"); n++; } return n; };
    return tries(hardy()) === 3 && tries(crew[0]) === 2;
  }));
  check("Curses and other troubles hurt Rook one heart at a time, and never take the last one", () => {
    const person = hardy();
    crew = [person];
    for (const expected of [1, 2, 2]) { lucky(0.9, () => sufferNuisance({ tires: true }, [])); if (person.hurt !== expected) return `trouble left ${person.hurt}`; }
    person.hurt = 0;
    for (const expected of [1, 2, 2]) { trading = { curse: ["hurt"] }; lucky(0.9, sufferCurse); if (person.hurt !== expected) return `a curse left ${person.hurt}`; }
    return crew.length === 1;
  });
  check("A red stop hurts Rook twice before it kills", () => {
    const person = hardy();
    crew = [person];
    cheer = 50;
    const struck = () => { const random = Math.random; Math.random = () => 0; try { sufferThreat(crew.filter(onLastLegs)); } finally { Math.random = random; } return crew.length ? person.hurt : "dead"; };
    return [struck(), struck(), struck()].join() === "1,2,dead";
  });
  check("The warnings about dying only show on someone's last heart", () => {
    const person = hardy(1), card = () => eventCard(EVENTS.find(event => event.threat)).textContent.includes("or kill");
    if (card()) return "too early";
    person.hurt = 2;
    return card();
  });
  check("Rest gives back every heart", () => { const person = hardy(2); rest(); return person.hurt === 0; });
  check("The Plain Cutlass is 1 wide and 3 tall, does just what the Cutlass does, and the two don't add up", () => {
    const [plain, old] = ["Plain Cutlass", "Cutlass"].map(name => ITEMS.find(item => item.name === name));
    if (plain.shape.join() !== "#,#,#" || plain.ashore !== old.ashore || plain.below !== old.below) return false;
    for (const [cargo, expected] of [[["Plain Cutlass"], 1], [["Plain Cutlass", "Cutlass"], 1], [["Plain Cutlass", "Flintlock"], ITEMS.find(item => item.name === "Flintlock").ashore]]) {
      sailWith(...cargo);
      if (Math.abs(armed("ashore") - old.ashore * expected) > 1e-9) return cargo.join();
    }
    return true;
  });
  check("The Plain Cutlass is never found or sold", () => !KINDS.Weapon.some(item => item.unique) &&
    !JSON.stringify([EVENTS, CHEST_LOOT, CRATES, FIELDS, BONUS_LOOT, STARTING_CARGO]).includes("Plain Cutlass"));
}

function checkTrading() {
  section = "Trading";
  const trader = { name: "Test trader", text: "", trade: { oneOf: SUPPLIES, always: ["Planks", "Rope"] } };
  const goods = name => pieces.find(p => p.trader && p.item.name === name);
  check("A trader has one of the choices, plus everything it always sells", () => {
    for (let i = 0; i < 50; i++) {
      sailWith();
      visit(trader);
      const stock = pieces.filter(p => p.trader);
      if (stock.length !== 3 || stock.filter(isSupply).length !== 1 || overlapping(stock)) return false;
    }
    return true;
  });
  check("You can't pay too little, or give something for nothing", () => {
    sailWith("Hook");
    visit(trader);
    const planks = goods("Planks");
    stow(planks);
    setSail();
    const refused = phase === "trade";
    unstow(planks);
    unstow(pieces.find(p => p.item.name === "Hook"));
    setSail();
    return refused && phase === "trade";
  });
  check("For every two squares offered, one more is free", () => {
    sailWith();
    visit(trader);
    pieces = pieces.filter(p => isHammock(p));
    const block = (squares, mine) => { const item = { name: "Test", shape: ["#".repeat(squares)] }, piece = { item, shape: item.shape, col: mine ? null : 0, row: mine ? null : 0, dock: [0, 0], box: null, trader: !mine, quality: 0 }; pieces.push(piece); return piece; };
    for (const [offer, buys] of [[1, 1], [2, 3], [3, 4], [4, 6], [6, 9], [12, 18]]) {
      const mine = block(offer, true), theirs = block(buys, false);
      if (deal().paid !== buys || deal().cost !== buys) return `${offer} squares bought ${deal().paid}`;
      theirs.shape = ["#".repeat(buys + 1)];
      closeTrade();
      const needed = Number(message().match(/Add (\d+) more/)?.[1]);
      if (phase !== "trade" || !(needed > 0)) return `${offer} squares should not buy ${buys + 1}`;
      mine.shape = ["#".repeat(offer + needed)];
      if (deal().paid < deal().cost) return "it asked for too little";
      mine.shape = ["#".repeat(offer + needed - 1)];
      if (deal().paid >= deal().cost) return "it asked for too much";
      pieces = pieces.filter(p => isHammock(p));
    }
    return true;
  });
  check("Crates on islands open on the spot and look like what is in them, and Chests are carried back locked", () => {
    const seen = {};
    for (const event of EVENTS.filter(e => e.island)) for (let i = 0; i < 60; i++) {
      if (!(i % 20)) sailWith();
      crew.forEach(person => { person.picksLocks = false; });
      area = event.areas[0] - 1;
      openIsland(event, "");
      const places = island.chests.slice(0, event.island.chests.length);
      for (const [n, spot] of places.entries()) {
        if (isChest(spot) !== (event.island.chests[n] === "Chest")) return `${event.name} has a Chest in the wrong place`;
        if (isChest(spot)) continue;
        const crate = CRATES.find(({ look }) => look === spot.look), most = crate.holds + AREAS[area].bonus;
        if (!crate || spot.items.length < crate.holds || spot.items.length > most) return `${event.name} has an odd crate`;
        if (!spot.items.slice(0, crate.holds).every(name => crate.from.some(one => one.name === name || KINDS[one.name]?.some(kind => kind.name === name)))) return `a ${crate.name} held ${spot.items}`;
        if (!n && crate.name !== "Food crate") return "the nearest should be food";
        seen[crate.name] = (seen[crate.name] || 0) + 1;
      }
    }
    if (Object.keys(seen).length !== CRATES.length) return `there were only ${Object.keys(seen)}`;
    sailWith("Lockpick");
    crew.forEach(person => { person.picksLocks = false; });
    visit({ name: "Test island", text: "", island: { risk: 0, rocks: 0, chests: ["Chest"] } });
    island.route = routeTo(island.chests[0].hex);
    withRoll(0.999, sendCrew);
    leaveIsland();
    const chest = pieces.find(p => p.item.name === "Chest");
    if (phase !== "stow" || !chest || chest.unlocked || !message().includes("Drag a Lockpick")) return "the Chest should come back locked";
    unlock(chest, pieces.find(p => p.item.name === "Lockpick"));
    return chest.unlocked && pieces.some(p => p.box === chest);
  });
  check("Chests mostly hold ordinary things, rarely the best ones, and never anything from a crate", () => {
    const seen = {}, open = count => { for (let i = 0; i < count; i++) chestFinds().forEach((name, n, all) => { if (all.indexOf(name) !== n) throw new Error(`two lots of ${name}`); seen[name] = (seen[name] || 0) + 1; }); };
    sailWith("Lamp");
    relicsFound = [];
    area = 0;
    open(3000);
    const wrong = Object.keys(seen).filter(name => name !== "Relic" && !CHEST_LOOT.some(one => one.name === name));
    if (wrong.length) return `there was ${wrong}`;
    if (Object.keys(seen).length !== CHEST_LOOT.length + 1) return "something was never there";
    const order = ["Rope", "Hook", "Spyglass", "Pump", "Flintlock"].map(name => seen[name]);
    if (order.some((n, i) => i && n >= order[i - 1]) || seen.Rope < 5 * seen.Harpoon) return `they came out as ${order}`;
    const usual = seen.Relic;
    if (Math.abs(usual / 30 - RELIC_IN_CHEST) > 4) return `${usual / 30}% of them had a Relic`;
    seen.Relic = 0;
    cheer = 95;
    open(3000);
    if (seen.Relic < 1.4 * usual) return "a happy crew should find more Relics";
    relicsFound = RELICS.map(relic => relic.name);
    seen.Relic = 0;
    open(500);
    return !seen.Relic || "there are no Relics left to find";
  });
  check("A Chest often holds what the next area needs, if there is none aboard", () => {
    const sold = EVENTS.filter(event => event.trade && /"(Lamp|Spyglass)"/.test(JSON.stringify(event.trade)));
    if (sold.length) return `${sold[0].name} still sells them`;
    const often = (at, name, ...carried) => { sailWith(...carried); area = at; return Array.from({ length: 1000 }, chestFinds).filter(list => list.includes(name)).length / 10; };
    const lamp = often(0, "Lamp"), glass = often(1, "Spyglass", "Lamp"), spare = often(0, "Lamp", "Lamp");
    return lamp > GEAR_HELP - 5 && glass > GEAR_HELP - 5 && spare < 35 || `${lamp}% and ${glass}%, or ${spare}% with one aboard`;
  });
  check("Now and again a barrel of Water lies out in the open on an island", () => {
    let seen = 0;
    for (const event of EVENTS.filter(e => e.island)) for (let i = 0; i < 80; i++) {
      if (!(i % 40)) sailWith();
      openIsland(event, "");
      seen += island.chests.filter(chest => chest.pickup === "Water").length;
    }
    return seen > 40 && seen < 130 || `${seen} in 400 visits`;
  });
  check("Every Trade Post sells a Cask", () => {
    sailWith();
    visit(EVENTS.find(event => event.name === "Trade Post"));
    return pieces.some(p => p.trader && p.item.name === "Cask");
  });
  // Which shops and docks get drawn, and which items get a blue ring.
  const watchDrawing = () => {
    const usual = [drawShop, drawDock, ringRound], seen = { shops: [], docks: 0, rings: 0 };
    drawShop = ghostly => { seen.shops.push(Boolean(ghostly)); usual[0](ghostly); };
    drawDock = () => { seen.docks++; usual[1](); };
    ringRound = picture => { seen.rings++; return usual[2](picture); };
    try { draw(); } finally { [drawShop, drawDock, ringRound] = usual; }
    if (!ready(sheet)) seen.rings = pieces.filter(unpaid).length;     // nothing has a picture to put a ring round yet
    return seen;
  };
  // Loose items that stick out of a crate. Its inside goes from one height on the board to another.
  const outside = (list, from, to) => list.filter(({ dock: [x, y], shape }) => x < 0 || x + shape[0].length > DOCK_COLS || DOCK_Y + y * CELL < from || DOCK_Y + (y + shape.length) * CELL > to).map(p => p.item.name);
  check("The trader's goods stay in the top crate, and your offer in the bottom one", () => {
    for (const name of ["Trade Post", "Ghost Ship"]) for (let i = 0; i < 40; i++) {
      sailWith("Planks", "Rope");
      unseen(() => visit(EVENTS.find(event => event.name === name)));
      pieces.filter(p => !p.trader && !isHammock(p)).forEach(unstow);
      const loose = pieces.filter(p => p.col === null), out = [...outside(loose.filter(p => p.trader), 112, 326), ...outside(loose.filter(p => !p.trader), 360, 576)];
      if (out.length) return `${out} at the ${name}`;
    }
    return true;
  });
  check("Only Ghost Ships have a haunted shop, and nowhere else has a shop at all", () => {
    for (const event of EVENTS.filter(one => one.trade)) {
      sailWith();
      if (watchDrawing().shops.length) return "there is a shop out at sea";
      visit(event);
      const { shops, docks } = watchDrawing();
      if (shops.join() !== String(event.name === "Ghost Ship") || docks) return `the ${event.name} looks wrong`;
    }
    return true;
  });
  check("Only things in your hold that aren't paid for have a blue ring", () => {
    sailWith("Planks");
    visit(trader);
    if (watchDrawing().rings) return "nothing has been taken yet";
    const wanted = goods("Planks");
    wanted.shape = ["#"];
    stow(wanted);
    if (watchDrawing().rings !== 1) return "what you take should have a ring";
    unstow(wanted);
    if (watchDrawing().rings) return "the ring should go when you put it back";
    stow(wanted);
    unstow(pieces.find(p => p.item.name === "Planks" && !p.trader));
    setSail();
    return phase !== "trade" && pieces.includes(wanted) && !watchDrawing().rings || "the ring should go once it is paid for";
  });
  check("Everything fits in the crate on the dock without overlapping", () => {
    for (let i = 0; i < 60; i++) {
      unseen(loadedDock);
      if (i % 2) { stowAll(); [...pieces].reverse().forEach(unstow); }
      const loose = pieces.filter(p => p.col === null), out = outside(loose, 48, 472);
      if (out.length) return `${out} sticks out`;
      const clash = loose.find((p, n) => loose.slice(n + 1).some(q => p.dock[0] < q.dock[0] + q.shape[0].length && q.dock[0] < p.dock[0] + p.shape[0].length && p.dock[1] < q.dock[1] + q.shape.length && q.dock[1] < p.dock[1] + p.shape.length));
      if (clash) return `${clash.item.name} overlaps something`;
    }
    if (watchDrawing().docks !== 1) return "the dock should be there";
    sailWith();
    return !watchDrawing().docks || "the dock should be left behind";
  });
  check("A Lamp or a Spyglass can be traded away", () => {
    for (const name of NEVER_SOLD) {
      sailWith(name, "Water");
      visit(trader);
      const mine = pieces.find(p => p.item.name === name), planks = goods("Planks");
      unstow(mine);
      if (deal().offered !== squaresIn(mine)) return `a ${name} should count`;
      planks.shape = ["#"];
      stow(planks);
      setSail();
      if (phase === "trade" || pieces.includes(mine) || planks.trader) return `the trader should take a ${name}`;
    }
    return true;
  });
  check("Doubloons are one square each, and bronze, silver and gold are worth 100, 300 and 500", () => {
    const coins = ITEMS.filter(item => item.counts === "Doubloon");
    return coins.map(item => `${item.name} ${item.points} ${item.shape}`).join() === "Bronze Doubloon 100 #,Silver Doubloon 300 #,Gold Doubloon 500 #" && coins.every(item => item.text.includes(`${item.points} points`))
      && noneOf(AREAS.filter(place => place.coins.reduce((a, b) => a + b) !== 100 || place.coins.length !== 3).map(place => place.name));
  });
  check("Dropping a Doubloon over the side sells it, for points that the distance doesn't multiply", () => {
    const coin = name => pieces.find(p => p.item.name === name), side = [SIDE_X + 3 * CELL, SIDE_Y + CELL / 2];
    sailWith("Bronze Doubloon", "Silver Doubloon", "Gold Doubloon");
    stops = 5; distance = 2; area = 3;
    const before = score();
    dragOnto(coin("Gold Doubloon"), side);
    if (coin("Gold Doubloon") || score() !== before + 500 || !message().includes("+500 points")) return "a gold one should be worth 500";
    visit(trader);
    const now = score();
    dragOnto(coin("Bronze Doubloon"), side);
    if (coin("Bronze Doubloon") || score() !== now + 100 || phase !== "trade") return "they should sell while trading too";
    endVoyage("Sank");
    draw();
    return document.getElementById("result").textContent.includes("Doubloons sold+600") && thisRun.score === score() || "the final score should show them";
  });
  check("When the score goes up, a box says by how much for a few seconds", () => {
    const box = document.getElementById("gain"), line = document.getElementById("score");
    sailWith("Gold Doubloon", "Rope");
    draw();
    points.sold += 70;
    draw();
    if (box.hidden || box.textContent !== "+70 points") return `after winning 70 it says ${box.textContent}`;
    showGain(1e9);
    if (!box.hidden) return "it should go away after a while";
    points.sold -= 20;
    draw();
    if (!box.hidden) return "losing points is not announced";
    const before = score();
    throwOver(pieces.find(p => p.item.name === "Rope"));
    draw();
    if (!box.hidden) return "nothing was won";
    throwOver(pieces.find(p => p.item.points));
    draw();
    if (box.hidden || box.textContent !== "+500 points" || getComputedStyle(box).pointerEvents !== "none") return `it says ${box.textContent}`;
    draw();
    if (box.textContent !== "+500 points" || !line.textContent.includes((before + 500).toLocaleString("en-GB"))) return "it should stay the same until there is more";
    visit(quietStop);
    if (box.hidden) return "a stop is worth something too";
    endVoyage("Sank");
    draw();
    if (!box.hidden) return "the result is enough at the end";
    reset();
    return box.hidden && shownScore === 0;
  });
  check("Traders count a Doubloon as 2, 4 or 6 squares, and give no points for it", () => {
    const shop = { name: "Test trader", text: "", trade: { oneOf: ["Nails"], always: ["Planks", "Rope"] } };
    for (const [name, worth, pays] of [["Bronze Doubloon", 2, 3], ["Silver Doubloon", 4, 6], ["Gold Doubloon", 6, 9]]) {
      sailWith(name);
      visit(shop);
      const mine = pieces.find(p => p.item.name === name);
      if (!mine.item.text.includes(`${worth} squares`)) return `${name} doesn't say so`;
      unstow(mine);
      if (deal().offered !== worth || deal().paid !== pays) return `${name} bought ${deal().paid}`;
      const before = score(), wanted = pieces.find(p => p.trader && p.item.name === (pays > 5 ? "Planks" : "Nails"));
      stow(wanted);
      setSail();
      if (phase === "trade" || pieces.includes(mine) || wanted.trader || score() !== before) return `${name} wasn't taken`;
    }
    sailWith("Bronze Doubloon");
    visit(shop);
    unstow(pieces.find(p => p.item.name === "Bronze Doubloon"));
    stow(pieces.find(p => p.trader && p.item.name === "Planks"));
    setSail();
    return phase === "trade" && message().includes("Add 2 more") || "bronze shouldn't buy Planks";
  });
  check("Doubloons turn up everywhere there is loot, and better ones further out", () => {
    const quiet = strayCoin;
    try {
      strayCoin = realCoin;
      const isCoin = name => / Doubloon$/.test(name || ""), worth = [];
      for (let at = 0; at < AREAS.length; at++) {
        sailWith();
        area = at;
        let seen = 0, total = 0;
        for (let i = 0; i < 2000; i++) strayCoin().forEach(name => { seen++; total += ITEMS.find(item => item.name === name).points; });
        if (Math.abs(seen / 20 - COIN_CHANCE) > 5) return `area ${at + 1} had ${seen} in 2000`;
        if (seen) worth.push(total / seen);
      }
      if (!worth.every((value, i) => !i || value > worth[i - 1])) return `they were worth ${worth.map(Math.round).join()}`;
      strayCoin = () => ["Gold Doubloon"];
      sailWith();
      if (chestFinds().filter(isCoin).length !== 1) return "one should be in a Chest";
      sailWith();
      openDive(EVENTS.find(event => event.dive), "");
      if (dive.finds.filter(find => isCoin(find.item)).length !== 1) return "one should be on a wreck";
      sailWith();
      visit(EVENTS.find(event => event.name === "Drifting Crates"));
      if (adrift.filter(box => isCoin(box.item)).length !== 1 || adrift.length !== 5) return "one should be afloat";
      sailWith();
      visit(stopWith({ finds: ["Lamp"] }));
      if (pieces.filter(p => isCoin(p.item.name)).length !== 1) return "one should come with other finds";
      sailWith("Chest", "Lockpick");
      crew.forEach(person => { person.picksLocks = false; });
      unlock(pieces.find(p => p.item.name === "Chest"), pieces.find(p => p.item.name === "Lockpick"));
      return pieces.filter(p => isCoin(p.item.name)).length === 1 || "one should be in a Chest";
    } finally { strayCoin = quiet; }
  });
  check("A fair trade swaps the items", () => {
    sailWith("Planks", "Hook");
    visit(trader);
    const rope = goods("Rope"), paid = pieces.filter(p => !p.trader && !isHammock(p) && !isSupply(p));
    paid.forEach(unstow);
    stow(rope);
    setSail();
    return phase === "choose" && pieces.includes(rope) && !rope.trader && !paid.some(p => pieces.includes(p));
  });
  check("Goods can't be used before they are paid for", () => {
    sailWith();
    visit(trader);
    const planks = goods("Planks");
    const free = outerSquares().find(([c, r]) => !pieceAt(c, r));
    broken = [free];
    dragTo(planks, ...free);
    stow(planks);
    return broken.length === 1 && pieces.includes(planks) && !aboard("Planks");
  });
}

// A wreck with three things on the same side: two close together, and one far away.
function plainWreck(special = {}) {
  visit({ name: "Test wreck", text: "", dive: { risk: 1, loot: ["Rope"] } });
  const kind = WRECK_BOXES[0];
  dive.water = makeSea();
  dive.finds = [[[6, 4], "Rope"], [[8, 4], "Planks"], [[0, 8], "Pump"]].map(([hex, item]) => ({ hex, item, kind, opened: false, ...special }));
  dive.plan = [];
  dive.selected = crew[0];
}

function checkDives() {
  section = "Dives";
  check("Dive settings are sensible", () => noneOf(EVENTS.filter(event => event.dive).filter(({ dive: { risk, loot, timbers = 0, empties = 0 } }) =>
    !(risk >= 0 && risk <= 10) || !loot.length || timbers > 8 || loot.length + empties > 8).map(event => event.name)));
  check("Everything on a wreck can be brought up in one breath without a Hook", () => {
    for (const event of EVENTS.filter(e => e.dive)) {
      for (let i = 0; i < 60; i++) {
        const look = Object.keys(WRECK_SPOTS)[i % 5], extra = ["Relic", "Relic", "Food"].slice(0, i % 4);     // bonus finds need room too
        const { water, finds } = makeWreck({ ...event.dive, look, loot: [...event.dive.loot, ...extra] });
        if (finds.length !== event.dive.loot.length + extra.length + (event.dive.empties || 0) + (event.dive.lying || []).length + (event.dive.hidden ? 1 : 0) + (event.dive.strange ? 1 : 0)) return "something is missing";
        if (repeated(finds.map(find => hexKey(find.hex))).length) return "two things are in the same place";
        for (const { hex } of finds) {
          const route = findRoute(water, DIVE_START, hex, {});
          if (!route || breathFor(route) > BREATH || water.get(hexKey(hex)).rock) return `nobody could reach ${hexKey(hex)}`;
        }
      }
    }
    return true;
  });
  check("Every kind of wreck has its own picture, and things only lie where that wreck is", () => {
    sailWith();
    plainWreck();
    if (WRECKS.kinds.slice().sort().join() !== Object.keys(WRECK_SPOTS).sort().join()) return "the pictures and the places don't match";
    for (const look of WRECKS.kinds) {
      const picture = WRECKS.paint(look, 1).getContext("2d"), water = makeSea(look);
      if (!Object.keys(WRECK_ROWS).every(place => spotsOf(look, place).every(hex => water.has(hexKey(hex))))) return `${look}: something would lie outside the water`;
      for (const place of Object.keys(WRECK_ROWS)) for (const hex of spotsOf(look, place)) {
        // At least a little of the picture has to be behind or right under it.
        const [x, y] = hexCentre(hex).map(v => Math.round(v / 2)), dots = picture.getImageData(x - 12, y - 12, 24, 27).data;
        let filled = 0;
        for (let i = 3; i < dots.length; i += 4) if (dots[i]) filled++;
        if (filled < 24 * 27 * 0.2) return `${look}: ${place} ${hex} floats in open water`;
      }
    }
    return true;
  });
  check("The black warship is only in the storm, and the same wreck never comes twice in a row", () => {
    sailWith();
    const looks = where => { area = where; return Array.from({ length: 40 }, pickLook); }, calm = looks(0), storm = looks(3);
    area = 0;
    if (storm.some(look => look !== "warship") || calm.includes("warship")) return "the warship is in the wrong place";
    if (new Set(calm).size !== 4) return "some wrecks never come up";
    return calm.every((look, i) => look !== calm[i - 1]) || "the same one came twice in a row";
  });
  check("Clicking things plans a dive, but only as far as the diver's breath", () => {
    sailWith();
    plainWreck();
    const [near, beside, far] = dive.finds, click = find => { pointer("pointerdown", ...hexCentre(find.hex)); pointer("pointerup", ...hexCentre(find.hex)); };
    click(near);
    click(beside);
    if (dive.plan.join() !== [near, beside].join() || breathFor(diveRoute(), 2) !== 4 + 2 + 4 + CARRYING) return `the dive takes ${breathFor(diveRoute(), 2)} breath`;
    click(far);
    if (dive.plan.length !== 2 || !message().includes("come up for air")) return "it let them go too far";
    click(near);
    if (dive.plan.length !== 1) return "clicking the first one again should go back to it";
    pointer("pointerdown", ...hexCentre([13, 2]));
    pointer("pointerup", ...hexCentre([13, 2]));
    return !dive.plan.length && phase === "dive" || "clicking open water should clear the plan";
  });
  check("Deeper is riskier, and Rope makes the deepest part safer", () => {
    sailWith();
    plainWreck();
    const shallow = depthRisk([6, 1]), deep = depthRisk([6, 7]);
    carry("Rope");
    return deep > shallow && depthRisk([6, 1]) === shallow && Math.abs(depthRisk([6, 7]) - deep * ROPE_RISK) < 0.001;
  });
  check("A good dive brings everything up, and tires the diver", () => {
    sailWith();
    plainWreck();
    const person = crew[0], fresh = breathOf(person);
    dive.plan = dive.finds.slice(0, 2);
    withRoll(0.999, () => press("send"));
    if (dive.loot.join() !== "Rope,Planks" || person.hurt) return `found ${dive.loot.join()}`;
    if (breathOf(person) !== fresh - TIRING || dive.selected === person) return "someone fresher should be next";
    press("sail");
    return phase === "stow" && !dive && ["Rope", "Planks"].every(name => pieces.some(p => p.item.name === name && p.col === null)) || "the finds should be waiting to be stowed";
  });
  check("A bad dive hurts, finds nothing, and kills someone who was already hurt", () => {
    sailWith();
    plainWreck();
    const person = crew[0], many = crew.length;
    const drown = () => { dive.selected = person; dive.plan = [dive.finds[0]]; withRoll(0, sendDiver); };
    drown();
    if (!person.hurt || dive.loot.length || dive.finds[0].opened) return "they should be hurt, with nothing to show for it";
    drown();
    if (crew.includes(person) || crew.length !== many - 1 || phase !== "dive") return "they should be lost";
    crew = [crew[0]];
    crew[0].hurt = 1;
    dive.selected = crew[0];
    dive.plan = [dive.finds[0]];
    withRoll(0, sendDiver);
    return phase === "over" && !dive && thisRun.ending.startsWith("Lost beneath the waves") || "the voyage should end";
  });
  check("A Lamp shows what is hidden, and a Hook gets past timbers", () => {
    sailWith();
    plainWreck();
    dive.finds[0].hidden = true;
    const before = findsSeen().length;
    carry("Lamp");
    if (before !== 2 || findsSeen().length !== 3) return "the Lamp made no difference";
    neighbours(dive.finds[0].hex).forEach(hex => { dive.water.get(hexKey(hex)).rock = true; });
    if (diveRoute([dive.finds[0]])) return "the timbers did nothing";
    carry("Hook");
    return Boolean(diveRoute([dive.finds[0]])) || "the Hook did nothing";
  });
  check("The button doesn't give away what is empty", () => {
    sailWith();
    plainWreck();
    dive.plan = [dive.finds[0]];
    draw();
    const full = document.getElementById("send").textContent;
    dive.finds[0].item = null;
    draw();
    return document.getElementById("send").textContent === full;
  });
}

// Drag an item to a point on the board, holding it by its first square.
function dragToPoint(piece, x, y) {
  const from = pointOn(piece);
  pointer("pointerdown", ...from);
  pointer("pointermove", x, y);
  pointer("pointerup", x, y);
}

function click(piece) {
  pointer("pointerdown", ...pointOn(piece));
  pointer("pointerup", ...pointOn(piece));
}

const named = name => pieces.find(p => p.item.name === name);

function checkBoxes() {
  section = "Boxes, weapons and Nails";
  const boxes = ITEMS.filter(item => item.holds);
  check("Every box holds real things that fit in it, and more than it takes up", () => noneOf(boxes.filter(({ shape, holds, grid }) =>
    !holds.length || grid[0] * grid[1] <= cells(shape).length || holds.filter(name => name !== "Anything").flatMap(name => KINDS[name] || ITEMS.filter(item => item.name === name)).some(item => item.shape[0].length > grid[0] || item.shape.length > grid[1])
    || holds.some(name => name !== "Anything" && !KINDS[name] && !ITEMS.some(item => item.name === name)) || grid[0] * CELL > BOARD_W - DOCK_X).map(item => item.name)));
  check("Boxes are only ever sold by traders", () => {
    const shops = EVENTS.filter(event => event.trade && [...event.trade.oneOf, ...event.trade.always].includes("Storage box"));
    const others = JSON.stringify([CHEST_LOOT, CRATES, BONUS_LOOT, CACHE, STARTING_CARGO, EVENTS.map(event => [event.outcomes, event.island, event.dive])]);
    return shops.length > 0 && noneOf(["Storage box", ...KINDS["Storage box"].map(item => item.name)].filter(name => others.includes(`"${name}"`)));
  });
  check("Clicking a box opens it over the choices, and clicking it again or anywhere else closes it", () => {
    sailWith("Ammo Box");
    const box = named("Ammo Box"), choices = document.getElementById("choices");
    click(box);
    if (openBox !== box || !choices.hidden) return "it did not open";
    click(box);
    if (openBox || choices.hidden) return "it did not close";
    click(box);
    pointer("pointerdown", 1190, 5);
    pointer("pointerup", 1190, 5);
    return !openBox || "clicking somewhere else should close it";
  });
  check("Things can be dropped on a shut box, moved around inside it, and taken out again", () => {
    sailWith("Ammo Box", "Cannonballs");
    const box = named("Ammo Box"), shot = named("Cannonballs"), was = [shot.col, shot.row];
    dragToPoint(shot, ...pointOn(box));
    if (shot.box !== box || pieceAt(...was) || !aboard("Cannonballs") || !holdIsLegal()) return "it did not go in";
    click(box);
    const [x, y] = pointOn(shot);
    dragToPoint(shot, x + CELL, y + CELL);
    if (shot.box !== box || shot.col !== 1 || shot.row !== 1) return "it did not move";
    dragTo(shot, ...was);
    return !shot.box && shot.col === was[0] && shot.row === was[1] && holdIsLegal() || "it did not come out";
  });
  check("A Wicker Basket only lies on islands in the deep mist, out in the open, and is never sold", () => {
    const name = "Wicker Basket", places = EVENTS.filter(event => JSON.stringify(event).includes(name));
    if (KINDS["Storage box"].some(item => item.name === name) || JSON.stringify([CHEST_LOOT, CRATES, BONUS_LOOT, CACHE, STARTING_CARGO]).includes(name)) return "it should only be found lying around";
    if (places.join() !== EVENTS.filter(event => event.island && event.areas.includes(3)).join()) return "it should be on every island in the deep mist";
    for (const event of places) for (const number of event.areas) {
      let seen = 0;
      for (let i = 0; i < 80; i++) {
        if (!(i % 40)) sailWith();
        area = number - 1;
        openIsland(event, "");
        if (island.chests.some(chest => chest.items.includes(name) && chest.pickup !== name)) return "it was in a chest";
        seen += island.chests.filter(chest => chest.pickup === name).length;
      }
      if (number === 3 ? seen < 20 || seen > 60 : seen) return `${event.name} had ${seen} in 80 visits to area ${number}`;
      if (mightHold(event).includes(name) !== (number === 3)) return `a Spyglass gets it wrong in area ${number}`;
    }
    return true;
  });
  check("A Wicker Basket can be picked up, stowed and packed with nearly anything", () => {
    sailWith("Rope", "Lamp");
    area = 2;
    const temple = EVENTS.find(event => event.name === "Nameless Temple");
    visit({ ...temple, island: { ...temple.island, risk: 0, sometimes: { "Wicker Basket": 100 } } });
    roomyPacks();
    const lying = island.chests.find(chest => chest.pickup === "Wicker Basket"), item = ITEMS.find(({ name }) => name === "Wicker Basket");
    const drawn = [], [x, y] = hexCentre(lying.hex);
    ctx.drawImage = (...all) => { if (all[0] === crates && Math.abs(all[5] + 24 - x) < 1 && Math.abs(all[6] + 26 - y) < 1) drawn.push(all[2] / 48 * 4 + all[1] / 48); };
    try { draw(); } finally { delete ctx.drawImage; }
    if (ready(crates) && drawn.join() !== String(item.picture)) return `the island shows ${drawn.join() || "nothing"}`;
    island.places.set(crew[0], island.start);
    send(crew[0], lying.hex, 0.999);
    if (!lying.open) return "it was not picked up";
    withRoll(0.999, leaveIsland);
    const basket = named("Wicker Basket"), rope = named("Rope"), lamp = named("Lamp");
    if (!basket) return "it was not brought aboard";
    if (basket.shape.join() !== "##,##" || item.grid.join() !== "3,3") return "it is the wrong size";
    if (roomInside(basket, rope)) putInside(basket, rope, roomInside(basket, rope));
    if (rope.box !== basket || aboard("Rope")) return "the Rope should be inside, but not aboard until the basket is";
    pieces = pieces.filter(p => isHammock(p) || p === basket || p === rope || p === lamp);
    const spot = cells(hold).find(([c, r]) => fits(basket, c, r));
    basket.box = null;
    [basket.col, basket.row] = spot;
    if (!aboard("Rope") || !holdIsLegal()) return "the Rope should work from inside";
    click(basket);
    if (openBox !== basket || !message().includes("except Hammocks")) return "it did not open";
    return true;
  });
  check("A box's picture comes from the right sheet", () => {
    const pen = CanvasRenderingContext2D.prototype, real = pen.drawImage, used = [];
    pen.drawImage = (...all) => { used.push(all); };     // nothing is really drawn, so it doesn't matter if they have loaded
    try {
      cutouts.clear();
      ["Wicker Basket", "Ammo Box"].forEach(name => { const item = ITEMS.find(i => i.name === name); pictureOf(looksOf({ item }), item.shape, item.shape); });
    } finally { pen.drawImage = real; cutouts.clear(); }
    return used[0][0] === crates && used[0].slice(1, 5).join() === "48,96,48,48" && used[1][0] === sheet || "it is the wrong picture";
  });
  check("A box only takes its own kind of thing, and only while there is room", () => {
    for (const item of boxes) for (const other of ITEMS) {
      sailWith();
      addCargo(item.name);
      const box = pieces[pieces.length - 1];
      if (other.counts === "Relic") relicsFound = relicsFound.filter(name => name !== other.name);
      addCargo(other.name);
      const piece = pieces[pieces.length - 1], should = item.holds[0] === "Anything"
        ? !other.grid && other.name !== "Hammock" && other.shape.length <= item.grid[1] && other.shape[0].length <= item.grid[0]
        : item.holds.some(name => countsAs(piece, name));
      if (Boolean(roomInside(box, piece)) !== should) return `${item.name} ${should ? "refused" : "took"} ${other.name}`;
    }
    sailWith("Food Sack");
    const sack = named("Food Sack");
    let packed = 0;
    for (; packed < 20; packed++) {
      addCargo("Hardtack");
      const piece = pieces[pieces.length - 1], spot = roomInside(sack, piece);
      if (!spot) break;
      putInside(sack, piece, spot);
    }
    return packed === 4 && holdIsLegal() || `it held ${packed} lots of Hardtack`;
  });
  check("A Grain Sack is 2 by 2, holds four lots of Hops, and they can be brewed in there", () => {
    sailWith("Grain Sack", "Cask");
    const sack = named("Grain Sack");
    if (sack.shape.join() !== "##,##" || sack.item.grid.join() !== "4,4") return "it is the wrong size";
    let packed = 0;
    for (; packed < 20; packed++) {
      addCargo("Hops");
      const piece = pieces[pieces.length - 1], spot = roomInside(sack, piece);
      if (!spot) { pieces.pop(); break; }
      putInside(sack, piece, spot);
    }
    if (packed !== 4) return `it held ${packed} lots of Hops`;
    brewGrog();
    visit(quietStop);
    const grog = named("Grog");
    if (!grog || grog.box !== sack || !aboard("Grog") || !holdIsLegal()) return "the Grog should be in the sack";
    addCargo("Grog");
    if (takes(sack, pieces[pieces.length - 1])) return "other Grog should not go in";
    drinkGrog();
    if (pieces.filter(p => p.item.name === "Hops").length !== 3) return "the other Hops should still be there";
    visit(quietStop);
    phase = "stow";
    unstow(sack);
    return !canBrew() || "Hops in a sack that isn't stowed should not count";
  });
  check("What is in a box can be used, but doesn't take up the hold or cook", () => {
    sailWith("Food Sack", "Stove");
    const sack = named("Food Sack"), food = supply("Food");
    addCargo("Raw Goat");
    const goat = named("Raw Goat");
    putInside(sack, goat, [0, 0]);
    if (supply("Food") !== food + cells(goat.shape).length || !inHold(goat) || onDeck(goat)) return "it should count as aboard";
    if (cells(HOLD).some(([c, r]) => pieceAt(c, r) === goat) || besideStove(goat)) return "it should not be on the deck";
    while (supply("Food")) consume("Food");
    return !pieces.includes(goat) || "it could not be eaten";
  });
  check("Losing a box loses what is in it, and knocking it loose doesn't", () => {
    const pack = () => {
      sailWith("Wood Crate");
      addCargo("Nails");
      putInside(named("Wood Crate"), named("Nails"), [0, 0]);
    };
    pack();
    phase = "stow";
    unstow(named("Wood Crate"));
    if (!named("Nails").box || inHold(named("Nails"))) return "it should stay in the box, but not count as aboard";
    setSail();
    if (named("Nails") || named("Wood Crate")) return "both should be left behind";
    pack();
    pieces = pieces.filter(p => isHammock(p) || p.box || p.item.holds);
    if (!grabItem().includes("everything in it")) return "it should say so";
    return !named("Nails") && !named("Wood Crate") || "both should be taken";
  });
  check("Boxes can't be opened or filled until the trader is paid", () => {
    sailWith("Cannonballs");
    visit({ name: "Test trader", text: "", trade: { oneOf: ["Ammo Box"], always: ["Cutlass"] } });
    const box = named("Ammo Box"), mine = named("Cannonballs");
    click(box);
    if (openBox) return "it opened";
    dragToPoint(mine, ...pointOn(box));
    return !mine.box && !takes(box, named("Cutlass")) || "something went in";
  });
  check("Planks and Nails both mend the hull, straight from a crate", () => {
    sailWith("Wood Crate");
    const crate = named("Wood Crate");
    addCargo("Nails");
    const nails = named("Nails"), holes = cells(hold).filter(([c, r]) => !pieceAt(c, r)).slice(0, 2);
    putInside(crate, nails, [0, 0]);
    broken = [holes[0]];
    click(crate);
    dragTo(nails, ...holes[0]);
    return !broken.length && cells(nails.shape).length === 1 && nails.box === crate || "the Nails did nothing";
  });
  check("Each weapon makes islands and dives safer, but a second of the same kind doesn't", () => {
    const weapons = KINDS.Weapon;
    const risks = (...names) => {
      sailWith(...names);
      plainWreck();
      const below = depthRisk([6, 4]);
      sailWith(...names);
      visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [["Rope"]] } });
      straightIsland();
      return [hexRisk([2, 4]), below];
    };
    const plain = risks();
    const near = (a, b) => Math.abs(a - b) < 0.001;
    const wrong = weapons.filter(({ name, ashore, below }) => {
      const one = risks(name), two = risks(name, name);
      return !(ashore < 1 && below < 1) || !near(one[0], plain[0] * ashore) || !near(one[1], plain[1] * below) || !near(two[0], one[0]) || !near(two[1], one[1]);
    });
    if (wrong.length) return wrong.map(item => item.name).join(", ");
    const all = risks(...weapons.map(item => item.name));
    return near(all[0], weapons.reduce((risk, item) => risk * item.ashore, plain[0])) || "different ones should add up";
  });
}

function checkStorm() {
  section = "The storm";
  const storm = AREAS.findIndex(one => one.name === "The storm");
  const wreck = EVENTS.find(event => event.dive && event.dive.sharks);
  const enter = (...names) => { sailWith(...names); area = storm; };
  check("There is nobody to trade with, and hardly any land", () => {
    enter();
    const seen = {};
    for (let i = 0; i < 1500; i++) {
      threat = null;
      nextLeg();
      offers.forEach(event => { const kind = event.trade ? "trade" : event.island ? "island" : "other"; seen[kind] = (seen[kind] || 0) + 1; });
    }
    return !seen.trade && seen.island > 100 && seen.island < 700 || JSON.stringify(seen);
  });
  check("There is an altar in the storm, for the Relics found on the way", () => {
    enter("Lamp", "Spyglass", "Relic");
    const temple = EVENTS.find(event => event.name === "Nameless Temple");
    if (!temple.areas.includes(storm + 1)) return "the temple is not in the storm";
    visit(temple);
    return phase === "island" && Boolean(island.altar) || "there is no altar";
  });
  check("There is Food and Water to be found in the storm without going ashore", () => {
    const places = EVENTS.filter(event => event.areas.includes(storm + 1) && !event.island && !event.threat);
    return places.length >= 3 && places.every(event => ["Food", "Water"].every(name => JSON.stringify([event.outcomes, event.dive]).includes(`"${name}"`)));
  });
  check("Sharks keep off the finds and out of each other's way, and move after every dive", () => {
    let moved = 0;
    for (let i = 0; i < 60; i++) {
      enter();
      visit(wreck);
      for (let n = 0; n < 4; n++) {
        const now = sharks(), where = now.map(spot => hexKey(spot.hex));
        if (now.length !== wreck.dive.sharks) return `there were ${now.length} sharks`;
        if (now.some(({ hex, rock }) => rock || hex[1] < 3 || dive.finds.some(find => hexKey(find.hex) === hexKey(hex)))) return "one is somewhere it should not be";
        const find = findsSeen().find(one => diveRoute([one]));
        if (!find) break;
        crew.forEach(person => { person.hurt = 0; });
        dive.dives.clear();
        dive.selected = crew[0];
        if (diveRoute([find]).some(hex => dive.water.get(hexKey(hex)).shark)) return "someone swam through one";
        dive.plan = [find];
        withRoll(0.999, sendDiver);
        moved += sharks().filter(spot => !where.includes(hexKey(spot.hex))).length;
      }
    }
    return moved > 400 || `they only moved ${moved} times`;
  });
  check("It is riskier beside a shark, less so with a Harpoon, and never blocks a find for good", () => {
    enter();
    plainWreck();
    const calm = depthRisk([6, 4]), find = dive.finds[0];
    dive.water.get("7,4").shark = true;
    if (Math.abs(depthRisk([6, 4]) - calm * SHARK_RISK) > 0.001) return "the risk is wrong";
    carry("Harpoon");
    const harpoon = ITEMS.find(item => item.name === "Harpoon");
    if (Math.abs(depthRisk([6, 4]) - calm * SHARK_RISK * HARPOON_HELPS * harpoon.below) > 0.001) return "the Harpoon did nothing";
    neighbours(find.hex).forEach(hex => { dive.water.get(hexKey(hex)).shark = true; });
    chooseFind(find);
    return !dive.plan.length && message().includes("shark is in the way") || "it should say a shark is in the way";
  });
  check("The lone survivor joins, leaves something behind, or was bait", () => {
    const raft = EVENTS.find(event => event.name === "Lone Survivor"), seen = new Set();
    for (const roll of [0, 0.6, 0.95]) {
      enter("Rope", "Planks");
      visit({ ...raft, roll });
      if (newcomer || crew.length > CREW_SIZE) seen.add("joins");
      else if (broken.length === 1 && message().includes("It takes your")) seen.add("trap");
      else if (!broken.length && pieces.some(p => !inHold(p))) seen.add("supplies");
    }
    return seen.size === 3 || [...seen].join(", ");
  });
}

function checkIslands() {
  section = "Islands";
  EVENTS.filter(event => event.island).forEach(({ name, island: settings }) => {
    check(`${name}: every chest can be reached on 150 random maps`, () => {
      for (let i = 0; i < 150; i++) {
        const { land, start, chests } = makeIsland({ ...settings, cache: CACHE });
        if (repeated(chests.map(chest => hexKey(chest.hex))).length) return "two chests share a hex";
        for (const [n, chest] of chests.entries()) {
          const beyond = Boolean(settings.ravine) && n === settings.chests.length - 1;
          const route = findRoute(land, start, chest.hex, { planks: beyond });
          if (!route) return "a chest can't be reached";
          if (beyond && findRoute(land, start, chest.hex, { hook: true })) return "the far chest doesn't need a bridge";
          if (route.filter(hex => land.get(hexKey(hex)).ravine).length !== (beyond ? 1 : 0)) return "wrong number of bridges";
          if (route.some(hex => land.get(hexKey(hex)).rock)) return "a route goes through a rock";
          if (route.some((hex, step) => !neighbours(step ? route[step - 1] : start).some(n => hexKey(n) === hexKey(hex)))) return "a route jumps";
        }
      }
      return true;
    });
  });
  check("One or two heaps of broken planks wash up on the beach of every island", () => {
    for (const event of EVENTS.filter(e => e.island)) for (const number of event.areas) {
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        if (!(i % 20)) sailWith();
        area = number - 1;
        openIsland(event, "");
        const lying = island.chests.filter(chest => chest.pickup === "Loose Planks");
        seen.add(lying.length);
        if (!lying.every(({ hex }) => isShore(hex) && !fieldAt(hex) && groundOf({ hex }) === "sand" && findRoute(island.land, island.start, hex, {}))) return `${event.name} has some in the wrong place`;
      }
      if ([...seen].sort().join() !== "1,2") return `${event.name} had ${[...seen].join(" or ")}`;
      if (!mightHold(event).includes("Loose Planks")) return "a Spyglass should mention them";
    }
    return true;
  });
  check("Loose Planks can be picked up, stowed and used to mend, but not to cross a ravine", () => {
    sailWith();
    const quiet = EVENTS.find(event => event.name === "Quiet Island");
    visit({ ...quiet, island: { ...quiet.island, risk: 0, washedUp: [1, 1] } });
    roomyPacks();
    const lying = island.chests.find(chest => chest.pickup === "Loose Planks");
    const drawn = [], [x, y] = hexCentre(lying.hex);
    ctx.drawImage = (...all) => { if (all[0] === crates && Math.abs(all[5] + 24 - x) < 1 && Math.abs(all[6] + 26 - y) < 1) drawn.push(all[2] / 48 * 4 + all[1] / 48); };
    try { draw(); } finally { delete ctx.drawImage; }
    if (ready(crates) && drawn.join() !== String(ITEMS.find(item => item.name === "Loose Planks").ashorePicture)) return `the beach shows ${drawn.join() || "nothing"}`;
    send(crew[0], lying.hex, 0.999);
    if (!lying.open || !foundAshore().includes("Loose Planks")) return "they were not picked up";
    withRoll(0.999, leaveIsland);
    const wood = pieces.find(p => p.item.name === "Loose Planks");
    stow(wood);
    const hole = cells(hold).find(([c, r]) => !pieceAt(c, r));
    broken = [hole];
    dragTo(wood, ...hole);
    if (broken.length || squaresIn(wood) !== 3) return "they should mend one square each";
    landWith();
    carry("Loose Planks");
    straightIsland({ 9: { ravine: true } });
    return routeTo([12, 4]) === null;
  });
  check("Fields are in the open, apart from each other, and within reach", () => {
    for (const event of EVENTS.filter(e => e.island)) {
      for (let i = 0; i < 60; i++) {
        const { land, start, chests, fields } = makeIsland(event.island);
        const all = fields.flatMap(field => field.hexes.map(hexKey));
        if (fields.length !== (event.island.fields || 0) || repeated(fields.map(field => field.kind.name)).length) return `${event.name} has the wrong fields`;
        if (repeated([...all, ...chests.map(chest => hexKey(chest.hex))]).length) return "something is on top of a field";
        if (all.some(key => land.get(key).rock || land.get(key).ravine)) return "a field is on a rock or a ravine";
        if (fields.some(field => !findRoute(land, start, field.hexes[0], {}))) return "a field is out of reach";
      }
    }
    return true;
  });
  check("Crossing a field gives its item once, and only on a safe trip", () => {
    landWith();
    straightIsland();
    island.fields = [{ kind: { ...FIELDS[0], gives: FIELDS[0].gives.slice(0, 1) }, hexes: [[3, 4], [4, 4]], crossed: false }];
    send(crew[0], [6, 4], 0);
    if (foundAshore().length || island.fields[0].crossed) return "someone who got hurt still brought it back";
    send(crew[1], [6, 4], 0.999);
    if (foundAshore().join() !== FIELDS[0].gives[0].finds.join()) return `found ${foundAshore().join()}`;
    send(crew[1], [1, 4], 0.999);
    return foundAshore().length === 1 || "it was given twice";
  });
  check("Animal fields give the usual meat or legs, and only a Chicken Run ever gives a pair", () => {
    const legs = ["Raw Chicken Leg", "Raw Pork Leg", "Raw Goat Leg"], expected = {
      "Chicken Run": { "Raw Chicken": 45, "Raw Chicken Leg,Raw Chicken Leg": 45, "Raw Chicken Leg": 10 },
      "Pig Wallow": { "Raw Pork": 50, "Raw Pork Leg": 50 }, "Goat Hill": { "Raw Goat": 50, "Raw Goat Leg": 50 }, "Hop Field": { Hops: 70, "Single Hop,Single Hop": 30 } };
    if (JSON.stringify([CHEST_LOOT, BONUS_LOOT, CACHE, STARTING_CARGO, EVENTS, FOODS]).match(/(Chicken|Pork|Goat) Leg/)) return "legs should only come from fields";
    for (const kind of FIELDS) {
      if (kind.gives.reduce((sum, { chance }) => sum + chance, 0) !== 100) return `the chances for ${kind.name} do not add up to 100`;
      const seen = {};
      for (let i = 0; i < 4000; i++) { const found = fieldFinds(kind).join(); seen[found] = (seen[found] || 0) + 1; }
      const want = expected[kind.name];
      if (Object.keys(seen).length !== Object.keys(want).length || Object.keys(want).some(name => !(Math.abs((seen[name] || 0) / 40 - want[name]) < 5))) return `${kind.name} gave ${JSON.stringify(seen)}`;
    }
    if (legs.map(name => cells(ITEMS.find(item => item.name === name).shape).length).join() !== "2,3,3") return "they are the wrong size";
    landWith();
    straightIsland();
    island.fields = [{ kind: { ...FIELDS.find(kind => kind.name === "Chicken Run"), gives: [{ chance: 100, finds: [legs[0], legs[0]] }] }, hexes: [[3, 4], [4, 4]], crossed: false }];
    send(crew[1], [6, 4], 0.999);
    if (foundAshore().join() !== `${legs[0]},${legs[0]}` || !message().includes("Raw Chicken Leg x2")) return `found ${foundAshore().join()}: ${message()}`;
    withRoll(0.999, leaveIsland);
    return pieces.filter(p => p.item.name === legs[0]).length === 2 || "both should come back to the boat";
  });
  check("Island scenery uses pictures that exist", () => {
    const { rocks, shrubs, animals, beach, logs, palms, trees } = SCENERY;
    if (FIELDS.some(field => !GROUND.includes(field.ground) || !field.pictures.length)) return "a field has no ground or pictures";
    if ([palms, trees].flat().some(n => !(n >= 0 && n < 8))) return "there is no such tree";
    return [rocks, shrubs, animals, beach, logs, ...FIELDS.map(field => field.pictures)].flat().every(n => n >= 0 && n < 64) || "there is no such picture";
  });
  check("Scenery stays put, only rocks have boulders, and trees never hide anything that matters", () => {
    const realProp = drawProp, realTree = drawTree;
    let drawn = [];
    drawProp = (number, x, y) => { drawn.push(["prop", number, x, y]); };
    drawTree = (number, x, y) => { drawn.push(["tree", number, x, y]); };
    try {
      for (const event of EVENTS.filter(e => e.island)) {
        for (let i = 0; i < 12; i++) {
          landWith();
          openIsland(giveName(event), "");
          drawn = [];
          draw();
          const once = drawn;
          drawn = [];
          draw();
          if (once.join() !== drawn.join()) return "it moved between drawings";
          for (const spot of island.land.values()) {
            const [x, y] = hexCentre(spot.hex), boulder = drawn.some(([kind, number, px, py]) => kind === "prop" && SCENERY.rocks.includes(number) && Math.hypot(px - x, py - y) < 20);
            if (!spot.unseen && spot.rock !== boulder) return spot.rock ? "a rock has no boulder" : "a boulder is somewhere you can walk";
            const matters = !spot.unseen && (spot.rock || spot.ravine) || island.chests.some(chest => !chest.hidden && hexKey(chest.hex) === hexKey(spot.hex));
            if (matters && drawn.some(([kind, , px, py]) => kind === "tree" && Math.abs(px - x) < 60 && py - y > 25 && py - y < 110)) return "a tree hides something";
          }
        }
      }
    } finally { drawProp = realProp; drawTree = realTree; }
    return true;
  });
  check("A field of animals has just one animal, and it goes when the field is crossed", () => {
    const realProp = drawProp;
    let drawn = [];
    drawProp = number => { drawn.push(number); };
    try {
      for (const kind of FIELDS) {
        landWith();
        straightIsland();
        const field = { kind, hexes: [[3, 4], [4, 4], [5, 4]], crossed: false }, seen = () => { drawn = []; draw(); return drawn.filter(number => kind.pictures.includes(number)).length; };
        island.fields = [field];
        if (seen() !== (kind.animals ? 1 : 3)) return `${kind.name} has ${seen()}`;
        field.crossed = true;
        if (seen()) return `${kind.name} should be empty`;
      }
    } finally { drawProp = realProp; }
    return FIELDS.filter(kind => kind.animals).length === FIELDS.length - 1;
  });
  check("Clicking a hex picks that hex", () => {
    landWith();
    draw();
    return [...island.land.values()].every(({ hex }) => hexKey(hexAt(...hexCentre(hex))) === hexKey(hex));
  });
  check("The Hook crosses rocks, at extra risk, and is kept", () => {
    landWith("Hook");
    straightIsland({ 3: { rock: true } });
    const extra = Math.abs(hexRisk([3, 4]) - hexRisk([2, 4]) * ROCK_RISK) < 0.001;
    send(crew[0], [5, 4], 0.999);
    const crossed = hexKey(island.places.get(crew[0])) === "5,4" && aboard("Hook");
    remove("Hook");
    return extra && crossed && !findRoute(island.land, island.start, [5, 4], {});
  });
  check("A Steel Grapple makes rocks safe, and only a Wraith Hook hops ravines", () => {
    for (const level of [2, 3]) {
      landWith();
      area = level - 1;
      carry("Hook");
      straightIsland({ 3: { rock: true }, 9: { ravine: true } });
      if (hexRisk([3, 4]) !== hexRisk([2, 4])) return "rocks are still risky";
      if ((routeTo([12, 4]) !== null) !== (level === 3)) return `level ${level} was wrong about the ravine`;
      if (routeTo([9, 4]) !== null) return "someone could stop over the ravine";
    }
    send(crew[0], [12, 4], 0.999);
    return island.chests[0].open;
  });
  check("The Rope only makes far hexes safer", () => {
    landWith("Rope");
    straightIsland();
    const near = [FAR_HEXES - 1, 4], far = [FAR_HEXES, 4];
    return hexRisk(near) === 2 && hexRisk(far) === 2 * ROPE_RISK;
  });
  check("Planks bridge a ravine once, and the bridge stays", () => {
    landWith("Planks");
    straightIsland({ 9: { ravine: true } });
    send(crew[0], [12, 4], 0.999);
    const crossed = island.chests[0].open && !aboard("Planks");
    island.selected = crew[1];
    return crossed && routeTo([12, 4]) !== null;
  });
  check("Hidden chests only show with a Lamp, and can't be opened without one", () => {
    landWith();
    straightIsland();
    island.chests[0].hidden = true;
    send(crew[0], [12, 4], 0.999);
    const missedIt = chestsSeen().length === 0 && !island.chests[0].open;
    landWith("Lamp");
    straightIsland();
    island.chests[0].hidden = true;
    send(crew[0], [12, 4], 0.999);
    return missedIt && island.chests[0].open;
  });
  check("There is no way over a ravine without Planks", () => {
    landWith("Hook");
    straightIsland({ 9: { ravine: true } });
    return routeTo([12, 4]) === null;
  });
  check("The risk shown is the real risk", () => {
    landWith();
    straightIsland();
    let hurt = 0;
    const tries = 4000;
    for (let i = 0; i < tries; i++) {
      const [person] = crew;
      person.hurt = 0;
      cheer = CHEER.start;
      island.places.set(person, island.start);
      island.selected = person;
      island.route = routeTo([12, 4]);
      unseen(sendCrew);
      if (person.hurt) hurt++;
    }
    const expected = 100 * (1 - 0.98 ** 12), actual = 100 * hurt / tries;
    return Math.abs(expected - actual) < 3 || `expected about ${expected.toFixed(1)}%, got ${actual.toFixed(1)}%`;
  });
  check("Healthy crew get hurt, and stay hurt until they rest", () => {
    landWith();
    straightIsland();
    const [person] = crew;
    send(person, [12, 4], 0);
    if (!crew.includes(person) || !person.hurt || island.chests[0].open) return false;
    leaveIsland();
    pieces = pieces.filter(isHammock);
    drift(6);
    if (!person.hurt) return "they healed without a rest";
    rest();
    return person.hurt === 0 || "a rest should heal them";
  });
  check("Crew who are already hurt can die, and losing everyone ends the run", () => {
    landWith();
    straightIsland();
    const everyone = [...crew];
    for (const [i, person] of everyone.entries()) {
      send(person, [12, 4], 0);
      if (!crew.includes(person)) return "a healthy crew member died";
      if (i === everyone.length - 1) {     // with nobody left who can go on, the trip is over, so it takes another one to lose them
        if (island || crew.length !== 1) return "the trip should end when everyone is hurt";
        visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [[SUPPLIES[0]]] } });
        straightIsland();
      }
      send(person, [12, 4], 0);
      if (crew.includes(person)) return "a hurt crew member survived bad luck";
      if ((phase === "over") !== (i === everyone.length - 1)) return "the run ended at the wrong time";
    }
    return true;
  });
  check("What the crew find is brought back to the boat", () => {
    landWith();
    straightIsland();
    send(crew[0], [12, 4], 0.999);
    withRoll(0.999, leaveIsland);
    return phase === "stow" && pieces.filter(isWaiting).length === 1 && isNamed(pieces.find(isWaiting), SUPPLIES[0]);
  });
}

// What each person ashore carries, and getting it home.
function checkPacks() {
  section = "Packs on islands";
  const packName = name => pieces.find(p => p.item.name === name && p.box && p.box.rows);
  const cellOf = (box, piece, col, row) => { const [x, y] = boxCorner(box), [c, r] = cells(piece.shape)[0]; return [x + (col + c + 0.5) * CELL, y + (row + r + 0.5) * CELL]; };
  const into = (piece, box, col, row) => dragOnto(piece, cellOf(box, piece, col, row));
  const ashore = (...aboardNow) => { landWith(...aboardNow); straightIsland(); draw(); };
  const everyone = [...CREW, ...PORT_CREW], size = person => cells(person.pack).length;

  check("Everyone has a pack that can be drawn, with room for a Chest or a barrel, and Rook has the biggest", () => noneOf(everyone.filter(({ name, pack }) => {
    const has = (c, r) => pack[r]?.[c] === "#", room = (w, h) => cells(pack.map(row => row.replace(/\./g, "#"))).some(([c, r]) => Array.from({ length: w * h }, (_, i) => has(c + i % w, r + Math.floor(i / w))).every(Boolean));
    return pack.some(row => row.length !== pack[0].length) || pack.length > 3 || pack[0].length > 5 || !room(3, 2) || !room(2, 3) || name !== "Rook" && size({ pack }) >= size(everyone.find(p => p.name === "Rook"));
  }).map(({ name }) => name)));
  check("At most three go ashore, picked at random from the healthy ones", () => {
    sailWith();
    crew = CREW.slice(0, 5).map(person => ({ ...person, ...noLuck, hurt: 0 }));
    crew[2].hurt = 1;
    const went = new Map();
    for (let i = 0; i < 600; i++) {
      const party = pickParty();
      if (party.length !== PARTY_SIZE || new Set(party).size !== PARTY_SIZE) return `${party.length} went`;
      party.forEach(person => went.set(person, (went.get(person) || 0) + 1));
    }
    if (went.has(crew[2])) return "someone hurt went";
    if (went.size !== 4 || [...went.values()].some(times => times < 390 || times > 510)) return `they went ${[...went.values()]} times`;
    crew[0].hurt = crew[1].hurt = 1;
    return pickParty().length === 2 || "only the two healthy ones should go";
  });
  check("If nobody is healthy, one person still goes: whoever has the most hearts left", () => {
    sailWith();
    crew[1] = { ...PORT_CREW[0], hurt: 1 };
    crew[0].hurt = crew[2].hurt = 1;
    visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [[SUPPLIES[0]]] } });
    return island.party.length === 1 && island.party[0] === crew[1] && island.selected === crew[1] && packs.length === 1 && message().includes("Everyone is hurt") || "the wrong people went";
  });
  check("Whoever finds something carries it, and it doesn't count as aboard until it is stowed", () => {
    ashore();
    island.chests[0].items = ["Nails", "Lockpick"];
    send(crew[1], [12, 4], 0.999);
    if (packName("Nails").box !== packOf(crew[1]) || packName("Lockpick").box !== packOf(crew[1])) return "it went to somebody else";
    if (aboard("Nails") || aboard("Lockpick") || inHold(packName("Nails"))) return "it counts as aboard already";
    return holdIsLegal() || "it doesn't fit in the pack";
  });
  check("What there is no room for is left on the ground, where it can be swapped for something else", () => {
    ashore();
    const [person] = crew, pack = packOf(person);
    pack.rows = ["###", "###", "###"];
    island.chests[0].items = ["Water", "Water"];
    send(person, [12, 4], 0.999);
    const [one, two] = pieces.filter(p => p.item.name === "Water" && p.box), pile = pileAt([12, 4]);
    if (!pile || one.box !== pack || two.box !== pile || openBox !== pile || !message().includes("No room for: Water")) return "the second one should be on the ground, and showing";
    into(two, pack, 1, 0);
    if (two.box !== pile || !message().includes("won't fit")) return "it went in on top of the other one";
    into(one, pile, 4, 0);
    into(two, pack, 1, 0);
    if (one.box !== pile || two.box !== pack || two.col !== 1) return "they should have swapped";
    pack.rows = ["###", "###", "##."];
    into(two, pack, 0, 0);
    into(two, pack, 1, 0);
    if (two.col !== 0) return "it went where there is no square";
    withRoll(0.999, leaveIsland);
    return pieces.includes(two) && !pieces.includes(one) || "only what is in a pack should come home";
  });
  check("The pile opens when you come back to it or click it, and closes when you click anywhere else", () => {
    ashore();
    packOf(crew[0]).rows = ["###", "###", "###"];
    island.chests[0].items = ["Water", "Water"];
    send(crew[0], [12, 4], 0.999);
    const pile = openBox, click = hex => withoutCapture(() => { const at = hexCentre(hex); pointer("pointerdown", ...at); pointer("pointerup", ...at); });
    click([2, 4]);
    if (!pile || openBox) return "it should close";
    click([12, 4]);
    if (overPanel(...hexCentre([12, 4])) === false && openBox !== pile) return "a click should open it again";
    selectCrew(crew[1]);
    if (openBox) return "it shouldn't show for someone who isn't there";
    selectCrew(crew[0]);
    return openBox === pile || "it should show for someone who is";
  });
  check("Nothing can be dragged from a pack into the hold while ashore, or thrown overboard", () => {
    ashore();
    island.chests[0].items = ["Lockpick"];
    send(crew[0], [12, 4], 0.999);
    const piece = packName("Lockpick"), was = JSON.stringify([piece.col, piece.row]), [c, r] = cells(hold).find(([c, r]) => !pieceAt(c, r));
    for (const at of [[HOLD_X + (c + 0.5) * CELL, HOLD_Y + (r + 0.5) * CELL], [SIDE_X + 9 * CELL, SIDE_Y + 20], [DOCK_X + 200, 550]]) {
      if (packUnder(...at)) continue;
      dragOnto(piece, at);
      if (!pieces.includes(piece) || piece.box !== packOf(crew[0]) || JSON.stringify([piece.col, piece.row]) !== was) return "it moved";
    }
    return phase === "island" && !drag;
  });
  check("Things can only be handed to someone in the same place", () => {
    ashore();
    island.chests[0].items = ["Lockpick"];
    send(crew[0], [12, 4], 0.999);
    const piece = packName("Lockpick");
    into(piece, packOf(crew[1]), 0, 0);
    if (piece.box !== packOf(crew[0]) || !message().includes("too far away")) return "it was thrown across the island";
    island.chests = [];

    openBox = makePile([12, 4]);
    island.piles.push(openBox);
    into(piece, openBox, 0, 0);
    if (piece.box !== openBox) return "they should be able to put it down";
    into(piece, packOf(crew[0]), 0, 0);
    openBox = makePile([3, 4]);
    island.piles.push(openBox);
    into(piece, openBox, 0, 0);
    if (piece.box !== packOf(crew[0]) || drag || !message().includes("too far away")) return "it can't go in a pile somewhere else";
    openBox = null;

    send(crew[1], [12, 4], 0.999);
    const [c, r] = cells(crew[1].pack)[0];
    into(piece, packOf(crew[1]), c, r);
    return piece.box === packOf(crew[1]) || "it should change hands";
  });
  check("Clicking a card picks who to send, and the tiles below are put away until you are back", () => {
    ashore();
    const [x, y] = packCard(packOf(crew[2]));
    withoutCapture(() => { pointer("pointerdown", x + 120, y + 20); pointer("pointerup", x + 120, y + 20); });
    if (island.selected !== crew[2]) return "the card did nothing";
    if (!document.getElementById("party").hidden) return "the tiles are still there";
    selectCrew({ ...CREW[5], hurt: 0 });
    if (island.selected !== crew[2]) return "someone who stayed aboard can't be sent";
    leaveIsland();
    return !document.getElementById("party").hidden || "the tiles should come back";
  });
  check("Someone who gets hurt keeps what they have, and the trip ends once everyone is hurt", () => {
    ashore();
    island.chests[0].items = ["Lockpick"];
    send(crew[0], [12, 4], 0.999);
    send(crew[0], [3, 4], 0);
    if (!island || crew[0].hurt !== 1 || packName("Lockpick")?.box !== packOf(crew[0]) || hexKey(island.places.get(crew[0])) !== hexKey(island.start)) return "they should be back at the boat with it";
    send(crew[1], [3, 4], 0);
    if (!island || island.selected !== crew[2]) return "the last one should carry on";
    send(crew[2], [3, 4], 0);
    return !island && phase === "stow" && Boolean(packName("Lockpick")) && message().includes(`${crew[2].name} gets hurt`) && message().includes("Brought back: Lockpick") || "the trip should be over";
  });
  check("A campfire gets everyone going again", () => {
    ashore();
    send(crew[0], [3, 4], 0);
    send(crew[1], [3, 4], 0);
    island.fire = [6, 4];
    send(crew[2], [6, 4], 0.999);
    send(crew[2], [8, 4], 0);
    return Boolean(island) && island.out.length === 1 || "the two who were healed can still go";
  });
  check("Someone who dies loses what they were carrying", () => {
    ashore();
    island.chests[0].items = ["Lockpick"];
    const [person] = crew;
    send(person, [12, 4], 0.999);
    person.hurt = LIVES - 1;
    send(person, [3, 4], 0);
    return !crew.includes(person) && !pieces.some(p => p.item.name === "Lockpick") && packs.length === 2 && !island.party.includes(person) && message().includes("Lost with them: Lockpick") || "it should be gone";
  });
  check("The walk back to the boat is as risky as the walk there, and the button says so", () => {
    ashore();
    const button = () => document.getElementById("sail").textContent;
    if (returnRisk() !== 0 || button() !== "Back to the boat") return "there is no risk if nobody has left";
    island.route = routeTo([9, 4]);
    const there = routeRisk();
    send(crew[0], [9, 4], 0.999);
    if (Math.abs(returnRisk() - there) > 0.001 || !button().includes(`${Math.round(there)}%`)) return `${there} there and ${returnRisk()} back: ${button()}`;
    send(crew[1], [9, 4], 0.999);
    if (Math.abs(returnRisk() - 100 * (1 - (1 - there / 100) ** 2)) > 0.001) return "two people should be at risk";
    withRoll(there / 100 - 0.001, leaveIsland);
    return !island && crew[0].hurt === 1 && crew[1].hurt === 1 && crew[2].hurt === 0 && message().includes("on the way back") || "the two who were away should be hurt";
  });
  check("The way back never fails, even after the fog, a bridge or moving rocks", () => {
    for (let i = 0; i < 150; i++) {
      sailWith("Planks", "Planks");
      area = 2;
      visit(giveName(EVENTS.find(event => event.name === "Shifting Island")));
      island.risk = 0;
      for (const chest of island.chests) { island.route = routeTo(chest.hex); if (island.route) sendCrew(); if (Math.random() < 0.3) selectCrew(pickRandom(island.party)); }
      if (away().some(person => !wayBack(person).length || !(returnRisk() >= 0))) return "somebody is stuck";
      if (away().some(person => [island.places.get(person), ...wayBack(person)].some((hex, n, all) => n && !neighbours(hex).some(next => hexKey(next) === hexKey(all[n - 1]))))) return "the way back should be one step at a time";
      if (away().some(person => wayBack(person).some(hex => island.land.get(hexKey(hex)).rock))) return "they can't climb over rocks without a Hook";
      leaveIsland();
      if (island || packs.length && phase !== "stow") return "they never got back";
    }
    return true;
  });
  check("Losing the last person on the way back ends the voyage", () => {
    ashore();
    crew = [crew[0]];
    island.party = [...crew];
    packs = packs.slice(0, 1);
    island.chests = [{ hex: [9, 4], items: ["Lockpick"], open: false }];
    send(crew[0], [9, 4], 0.999);
    if (!packName("Lockpick")) return "they should be carrying something";
    crew[0].hurt = LIVES - 1;
    withRoll(0, leaveIsland);
    return phase === "over" && !island && !packs.length && !pieces.some(p => p.box && p.box.rows) || `the phase is ${phase}`;
  });
  check("Back at the boat, things are dragged from the packs into the hold, and the rest is left behind", () => {
    ashore();
    island.chests[0].items = ["Lockpick", "Nails"];
    send(crew[0], [12, 4], 0.999);
    withRoll(0.999, leaveIsland);
    const pick = packName("Lockpick"), spot = cells(hold).find(([c, r]) => fits(pick, c, r));
    withoutCapture(() => dragTo(pick, ...spot));
    if (pick.box || !aboard("Lockpick") || pick.col !== spot[0]) return "it should be aboard";
    setSail();
    return phase === "choose" && aboard("Lockpick") && !pieces.some(p => p.item.name === "Nails") && !packs.length && message().includes("Left behind: Nails") || "only what was stowed should come along";
  });
  check("Nothing of the ship's own can go in a pack", () => {
    ashore("Rope", "Lockpick");
    island.chests[0].items = ["Nails"];
    send(crew[2], [12, 4], 0.999);
    withRoll(0.999, leaveIsland);
    const piece = named("Lockpick"), [c, r] = cells(crew[0].pack)[0];
    into(piece, packOf(crew[0]), c, r);
    return !piece.box && aboard("Lockpick") && message().includes("found ashore") || "it went in";
  });
  check("A Chest opens straight out of a pack, with Quill or with a Lockpick", () => {
    for (const quill of [true, false]) {
      ashore("Lockpick");
      crew.forEach(person => { person.picksLocks = false; });
      crew[0].picksLocks = quill;
      island.chests[0].items = ["Chest"];
      send(crew[1], [12, 4], 0.999);
      const chest = packName("Chest");
      tap(chest);
      if (chest.unlocked) return "it was opened on the island";
      withRoll(0.999, leaveIsland);
      withLoot("Rope", () => quill ? tap(chest) : dragOnto(named("Lockpick"), pointOn(chest)));
      if (!chest.unlocked || chest.box || openBox !== chest) return `it stayed shut ${quill ? "for Quill" : "with a Lockpick"}`;
      if (Boolean(named("Lockpick")) !== quill) return "the Lockpick is only used up when it is needed";
    }
    return true;
  });
  check("Loose cargo is never put down under the packs", () => {
    for (let i = 0; i < 20; i++) {
      ashore("Rope", "Planks", "Cannonballs");
      island.chests[0].items = ["Lockpick"];
      island.loot = ["Raw Fish"];
      send(crew[0], [12, 4], 0.999);
      laps = 1;
      withRoll(0.999, () => { const wear = wearOut; wearOut = () => ["cannonball", "cannonball", "collision"]; try { leaveIsland(); } finally { wearOut = wear; } });
      const loose = pieces.filter(p => p.col === null);
      if (!loose.some(p => p.item.name === "Raw Fish")) return "the cat's fish should be there";
      const under = packs.map(packCard).some(([x, y]) => loose.some(({ dock: [c, r], shape }) => DOCK_X + c * CELL < x + PACK_WIDE && DOCK_X + (c + shape[0].length) * CELL > x && DOCK_Y + r * CELL < y + PACK_HIGH && DOCK_Y + (r + shape.length) * CELL > y));
      if (under || loose.some(p => p.dock[1] < PACK_ROW) || DOCK_Y + PACK_ROW * CELL < PACK_Y + PACK_HIGH) return "something is under a card";
    }
    return true;
  });
  check("Landing on an island uses no Food or Water, and nobody gets any hungrier, but the Stove still cooks", () => {
    const amounts = () => SUPPLIES.map(supply).join();
    for (const name of EVENTS.filter(event => event.island).map(event => event.name)) {
      sailWith("Parrot");
      const before = amounts();
      stops = 11;
      missed.Food = 2;
      lessThirsty = 2;
      visit(giveName(EVENTS.find(event => event.name === name)));
      if (amounts() !== before || missed.Food !== 2 || missed.Water !== 0 || lessThirsty !== 2) return `${name} used some`;
    }
    sailWith("Stove", "Raw Goat");
    const [stove, goat] = [named("Stove"), named("Raw Goat")];
    goat.cooked = false;
    const [c, r] = cells(hold).find(([c, r]) => { [goat.col, goat.row] = [c, r]; return fits(goat, c, r) && besideStove(goat); });
    [goat.col, goat.row] = [c, r];
    visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [[SUPPLIES[0]]] } });
    if (!goat.cooked || !stove) return "the Stove should still cook";
    sailWith();
    const before = amounts();
    visit(quietStop);
    if (amounts() === before) return "other stops should still use some";
    offers = ["Quiet Island", "Trade Post"].map(name => giveName(EVENTS.find(event => event.name === name)));
    draw();
    const [isle, shop] = [...document.querySelectorAll("#choices button")].map(card => card.textContent);
    return isle.includes("No Food or Water used") && !shop.includes("No Food or Water used") || "the card should say so";
  });
  check("The cards fit on the board, side by side, and the sea and land stay clear of them", () => {
    for (const people of [[PORT_CREW[0], CREW[0], CREW[1]], CREW.slice(0, 3), [PORT_CREW[0], PORT_CREW[1], PORT_CREW[2]]]) {
      ashore();
      packs = people.map(makePack);
      const boxes = () => packs.map(packCard);
      if (boxes().some(([x, y]) => x < 0 || y + PACK_HIGH > BOARD_H)) return "one goes off the board ashore";
      if (hexCentre([0, 4])[0] - HEX < PACK_X + PACK_WIDE) return "the island is under them";
      const was = island;
      island = null;
      const back = boxes(), bad = back.some(([x, y, wide], i) => x + wide > BOARD_W || back.slice(0, i).some(([left, top]) => x < left + wide && left < x + wide && y < top + PACK_HIGH && top < y + PACK_HIGH));
      island = was;
      if (bad) return `they don't fit at the boat: ${JSON.stringify(back)}`;
    }
    for (let i = 0; i < 30; i++) { const { land } = makeIsland({ rocks: 0, chests: ["Chest"] }); if ([...land.values()].some(({ hex }) => hexCentre(hex)[0] + HEX * 0.87 > BOARD_W)) return "land goes off the board"; }
    return true;
  });
}

// Play one whole voyage with a random crew. A careful player rests hurt crew and mends the hull; a reckless one does neither.
function playVoyage(careful) {
  reset();
  while (crew.length < CREW_SIZE) toggleCrew(pickRandom(CREW.filter(person => !crew.includes(person))));
  startLoading();
  stowAll();
  setSail();
  if (phase === "dock") setSail();
  while (phase !== "over" && stops < 300) {
    if (Math.random() < 0.5) travel();     // does nothing if the way isn't open
    visit(pickRandom(offers));
    if (phase === "island") exploreIsland(careful);
    if (phase === "dive") exploreWreck(careful);
    if (phase === "trade") buySupplies();
    if (phase === "stow") {
      for (let i = 0; port && port.people.length && i < 3; i++) if (Math.random() < 0.5) { choosePort(pickRandom(port.people)); swapCrew(pickRandom(crew)); }
      adrift.forEach(openContainer);
      pieces.filter(p => p.item.name === "Chest" && !p.unlocked).forEach(chest => {
        const pick = lockpicker() ? null : pieces.find(p => p.item.name === "Lockpick");
        if (lockpicker() || pick) unlock(chest, pick);
      });
      pieces.filter(p => !isFixed(p)).forEach(unstow);
      pieces.filter(p => p.unlocked).forEach(throwOver);
      stowAll();
      if (careful) mendHull();
      for (let i = 0; i < 3 && phase === "stow"; i++) setSail();   // sail on after any warnings
    }
    if (careful && phase === "choose") mendHull();
    if (careful && phase === "choose" && crew.some(person => person.hurt)) rest();
    if (!["choose", "over"].includes(phase)) return `stuck at stop ${stops}: ${message()}`;
    if (!holdIsLegal()) return `the hold went wrong at stop ${stops}`;
  }
  return phase === "over" || "the voyage never ended";
}

function exploreIsland(careful) {
  while (phase === "island") {
    if (!island.selected && !careful) island.selected = pickRandom(island.party);
    const routes = !island.selected ? [] : [...chestsSeen().filter(chest => !chest.open), ...(island.rooms || []).filter(room => !room.entered)].map(chest => routeTo(chest.hex)).filter(Boolean);
    if (!routes.length) { leaveIsland(); return; }
    island.route = routes.sort((a, b) => a.length - b.length)[0];
    const person = island.selected;
    sendCrew();
    // Take whatever there is room for from inside a building.
    if (island && island.isle && openBox?.room) inside(openBox).forEach(piece => { const spot = roomInside(packOf(person), piece); if (spot) putInside(packOf(person), piece, spot); });
  }
}

function exploreWreck(careful) {
  for (let turn = 0; phase === "dive" && turn < 40; turn++) {
    if (!dive.selected && !careful) dive.selected = pickRandom(crew);
    const reach = plan => { const route = diveRoute(plan); return route && breathFor(route, plan.length) <= breathOf(dive.selected); };
    while (dive.selected) {
      const next = findsSeen().find(find => !find.opened && !dive.plan.includes(find) && reach([...dive.plan, find]));
      if (!next) break;
      chooseFind(next);
    }
    if (!dive.plan.length) leaveDive();
    else sendDiver();
  }
}

function buySupplies() {
  const wanted = pieces.find(p => p.trader && isSupply(p));
  const spare = pieces.filter(p => !p.trader && !isFixed(p) && !isSupply(p) && !NEVER_SOLD.includes(p.item.name));
  if (wanted) {
    const before = pieces.filter(p => !p.trader).map(p => ({ p, col: p.col, row: p.row, box: p.box, locked: p.locked }));
    while (spare.length && deal().paid < squaresIn(wanted)) unstow(spare.pop());
    stow(wanted);
    if (wanted.col === null || deal().paid < deal().cost) {
      unstow(wanted);
      before.forEach(({ p, ...place }) => Object.assign(p, place));   // put everything back as it was
    }
  }
  setSail();
  if (phase === "trade") setSail();      // sail on after a warning about supplies
}

function checkLate() {
  section = "Things that only turn up late";
  const SIX = ["Ship's Cat", "Concertina", "Hourglass", "Figurehead", "Voodoo Doll", "Medicine"];
  const named = name => pieces.find(p => p.item.name === name);
  const really = run => { lateFind = realLate; try { return run(); } finally { lateFind = () => []; } };
  const change = run => { cheer = 50; cheerNews = []; run(); return Object.fromEntries(cheerNews); };
  const shore = EVENTS.find(event => event.island), dock = EVENTS.find(event => event.port), red = EVENTS.find(event => event.threat);
  check("They are in the storm and the silent night, and nowhere else", () => really(() => {
    const seen = new Set();
    for (let where = 0; where < AREAS.length; where++) for (const place of Object.keys(LATE_FINDS)) for (let i = 0; i < 60; i++) {
      sailWith();
      area = where;
      const found = lateFind(place);
      if (found.length && !["The storm", "The silent night"].includes(AREAS[where].name)) return `${found} in ${AREAS[where].name}`;
      if (found.some(name => !LATE_FINDS[place].items.includes(name))) return `${found} in the wrong place`;
      found.forEach(name => seen.add(name));
    }
    const elsewhere = JSON.stringify([EVENTS, CHEST_LOOT, CRATES, FIELDS, BONUS_LOOT, STARTING_CARGO, CACHE, KINDS]);
    return [...seen].sort().join() === [...SIX].sort().join() && !SIX.some(name => elsewhere.includes(`"${name}"`)) || [...seen].join();
  }));
  check("You never find a second one of anything but Medicine", () => really(() => {
    for (let i = 0; i < 300; i++) {
      sailWith(...(i % 2 ? SIX : SIX.slice(0, 3)));
      area = 3;
      for (const place of Object.keys(LATE_FINDS)) if (lateFind(place).some(name => name !== "Medicine" && named(name))) return `a second ${place}`;
    }
    return true;
  }));
  check("They really do turn up in Chests, crates, wrecks, battles, temples and shops", () => really(() => {
    const has = (tries, run) => { for (let i = 0; i < tries; i++) { sailWith(); area = 3; stops = 15; const got = run(); if (got && got.some(name => SIX.includes(name))) return true; } return false; };
    const at = name => EVENTS.find(event => event.name === name), only = (event, test) => ({ ...event, outcomes: [{ ...event.outcomes.find(test), chance: 100, boosted: 100, unarmed: 100, recruit: 0, damage: undefined }] });
    const places = {
      Chest: () => chestFinds(),
      wreck: () => { visit(at("Storm Wreck")); return dive.finds.map(find => find.item); },
      battle: () => { visit(only(at("Storm Battle"), o => o.finds)); return pieces.map(p => p.item.name); },
      crates: () => { visit(only(at("Wreckage"), o => o.adrift)); return adrift.map(box => box.item); },
      temple: () => { visit(at("Nameless Temple")); return island.chests.flatMap(chest => chest.items || []); },
      shop: () => { visit(at("Ghost Ship")); return pieces.filter(p => p.trader).map(p => p.item.name); },
    };
    const empty = Object.keys(places).find(name => !has(40, places[name]));
    return !empty || `nothing in the ${empty}`;
  }));
  check("The cat cheers the crew up, and eats one more Food at every third stop", () => {
    sailWith();
    const before = [3, 4, 5, 6].map(stop => neededOf("Food", stop)), calm = change(passTime);
    sailWith("Ship's Cat");
    const after = [3, 4, 5, 6].map(stop => neededOf("Food", stop)), happy = change(passTime);
    return after.map((n, i) => n - before[i]).join() === "1,0,0,1" && !calm["The Ship's Cat"] && happy["The Ship's Cat"] === CHEER.cat;
  });
  check("The cat keeps Crabs away, and chases off one that is already aboard", () => {
    sailWith("Ship's Cat", "Crab");
    const words = catAboard();
    if (named("Crab") || !words.includes("Crab")) return "the Crab stayed";
    withRoll(0, realCrab);
    return !named("Crab");
  });
  check("A cat and a Parrot can't both stay for long, and either one might go", () => {
    const gone = { "Ship's Cat": 0, Parrot: 0 };
    let none = 0;
    for (let i = 0; i < 400; i++) {
      sailWith("Ship's Cat", "Parrot");
      const words = catAboard(), missing = ["Ship's Cat", "Parrot"].filter(name => !named(name));
      if (missing.length > 1 || Boolean(missing.length) !== Boolean(words)) return "it doesn't say so";
      if (missing.length) gone[missing[0]]++; else none++;
    }
    return Object.values(gone).every(n => n > 8) && none > 280 || JSON.stringify(gone);
  });
  check("The cat now and then brings back a chicken or a fish from an island", () => {
    const caught = {};
    for (let i = 0; i < 300; i++) {
      sailWith("Ship's Cat");
      visit(shore);
      const loot = island.loot;
      if (loot.length > 1 || Boolean(loot.length) !== message().includes("The Ship's Cat is off")) return "it doesn't say so";
      loot.forEach(name => { caught[name] = (caught[name] || 0) + 1; });
      if (loot.length && i % 5 === 0) { leaveIsland(); if (!named(loot[0])) return "it was left behind"; }
    }
    const many = Object.values(caught).reduce((a, b) => a + b, 0);
    if (Object.keys(caught).sort().join() !== "Raw Chicken,Raw Fish" || many < 30 || many > 95) return `${JSON.stringify(caught)}`;
    sailWith();
    for (let i = 0; i < 20; i++) { visit(shore); if (island.loot.length) return "without a cat"; sailWith(); }
    return true;
  });
  check("The Concertina makes a rest happier and keeps seasickness away for longer", () => {
    sailWith();
    const plain = change(rest);
    atSea = LAND_STOPS + 1;
    if (plain["The Concertina"] || !isSeasick()) return "without it";
    sailWith("Concertina");
    const merry = change(rest);
    atSea = LAND_STOPS + MUSIC_STOPS;
    if (merry["The Concertina"] !== CHEER.music || isSeasick()) return "with it";
    atSea++;
    return isSeasick();
  });
  check("The Concertina earns one Doubloon of any kind at every port", () => {
    strayCoin = realCoin;
    try {
      const coins = () => pieces.filter(p => p.item.counts === "Doubloon"), seen = new Set();
      for (let i = 0; i < 150; i++) {
        sailWith("Concertina");
        area = i % 3;
        visit(dock);
        if (coins().length !== 1 || coins()[0].col !== null || !message().includes("Concertina") || !message().includes(coins()[0].item.name)) return `${coins().length} coins`;
        seen.add(coins()[0].item.name);
      }
      sailWith();
      visit(dock);
      return seen.size === 3 && !coins().length;
    } finally { strayCoin = () => []; }
  });
  check("The Hourglass swaps both places for new ones, once", () => {
    const button = document.getElementById("turn");
    for (let i = 0; i < 60; i++) {
      sailWith("Hourglass");
      area = i % AREAS.length;
      threat = twin = null;
      offers = EVENTS.filter(event => !event.threat && event.areas.includes(area + 1)).slice(i % 3, i % 3 + 2).map(event => ({ ...event, roll: 0.5 }));
      phase = "choose";
      draw();
      const old = offers.map(event => event.name);
      if (button.hidden) return "there is no button";
      button.click();
      if (offers.length !== 2 || offers.some(event => !event || old.includes(event.name) || event.threat || !(event.roll >= 0) || !event.areas.includes(area + 1)) || offers[0].name === offers[1].name) return `${old} became ${offers.map(event => event?.name)}`;
      if (named("Hourglass") || !button.hidden) return "it can be used again";
    }
    return true;
  });
  check("The Hourglass can't get rid of a red stop", () => {
    sailWith("Hourglass");
    threat = { ...red, roll: 0.5 };
    offers = [{ ...EVENTS[0], roll: 0.5 }, threat];
    phase = "choose";
    turnHourglass();
    if (offers[1] !== threat || offers[0].name === EVENTS[0].name) return "the red one went";
    sailWith("Hourglass");
    threat = { ...red, roll: 0.5 };
    twin = { ...red, roll: 0.4 };
    offers = [threat, twin];
    phase = "choose";
    draw();
    return document.getElementById("turn").hidden && !canTurn();
  });
  check("A Figurehead takes one hit for the hull and is gone, but only from the deck", () => {
    const smash = { ...quietStop, outcomes: [{ text: "Bang.", chance: 100, damage: ["collision"] }] };
    sailWith("Figurehead");
    visit(smash);
    if (broken.length || named("Figurehead") || !message().includes("Figurehead takes a blow")) return "the first hit";
    visit(smash);
    if (!broken.length) return "the second hit";
    sailWith("Figurehead");
    const two = ["collision", "cannonball"];
    takeBlow(two);
    if (two.join() !== "cannonball") return "it should only take one";
    sailWith("Figurehead");
    if (takeBlow([]) || !named("Figurehead")) return "nothing hit it";
    unstow(named("Figurehead"));
    return takeBlow(["collision"]) === "";
  });
  check("Traders count a Figurehead as 8 squares", () => {
    sailWith("Figurehead");
    visit(EVENTS.find(event => event.trade));
    unstow(named("Figurehead"));
    return deal().offered === 8;
  });
  check("The Voodoo Doll dies instead of someone, once, at a red stop and ashore", () => {
    const mild = { ...red, threat: true, outcomes: [{ text: "", chance: 100 }] };
    sailWith("Voodoo Doll");
    crew.forEach(person => { person.hurt = (person.lives || LIVES) - 1; });
    withRoll(0, () => visit(mild));
    if (crew.length !== 1 || named("Voodoo Doll") || !message().includes("Voodoo Doll")) return `${crew.length} left at a red stop`;
    sailWith("Voodoo Doll");
    const last = crew[0];
    last.hurt = (last.lives || LIVES) - 1;
    withRoll(0, () => visit(mild));
    if (crew.length !== CREW_SIZE || !crew.includes(last)) return "only one was in danger";
    sailWith("Voodoo Doll");
    visit(shore);
    const person = crew[0];
    person.hurt = (person.lives || LIVES) - 1;
    if (!harm(person, "falls") || !crew.includes(person) || named("Voodoo Doll")) return "ashore";
    cheer = 50;
    harm(person, "falls");
    return !crew.includes(person);
  });
  check("The Voodoo Doll isn't used up by an ordinary injury, and makes everyone a little unhappier", () => {
    sailWith("Voodoo Doll");
    const sad = change(passTime);
    harm(crew[0], "falls");
    return crew[0].hurt === 1 && Boolean(named("Voodoo Doll")) && sad["The Voodoo Doll"] === CHEER.doll;
  });
  check("Medicine dragged onto someone who is hurt gives them one heart, and is wasted on nobody", () => {
    sailWith("Medicine");
    phase = "stow";
    draw();
    const give = i => { const box = document.getElementById("party").children[i].getBoundingClientRect(), [x, y] = mouse({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }); withoutCapture(() => dragToPoint(named("Medicine"), x, y)); };
    give(1);
    if (!named("Medicine") || !message().includes("isn't hurt")) return "someone healthy took it";
    crew[1].hurt = 1;
    give(0);
    if (!named("Medicine")) return "the wrong person took it";
    give(1);
    return !named("Medicine") && crew[1].hurt === 0 && document.getElementById("carried").hidden && !document.querySelector("#party .needs");
  });
  check("While Medicine is being dragged, it can be seen off the board and the hurt are picked out", () => {
    sailWith("Medicine");
    phase = "stow";
    crew[1].hurt = 1;
    draw();
    const box = document.getElementById("party").children[1].getBoundingClientRect(), [x, y] = mouse({ clientX: box.left + 5, clientY: box.top + 5 }), [px, py] = position(named("Medicine"));
    let right = false;
    withoutCapture(() => {
      pointer("pointerdown", px + CELL / 2, py + CELL / 2);
      pointer("pointermove", x, y);
      const tiles = [...document.getElementById("party").children];
      right = tiles.map(tile => `${tile.classList.contains("needs")} ${tile.classList.contains("over")}`).join() === "false false,true true,false false" && (!ready(sheet) || !document.getElementById("carried").hidden);
      canvas.dispatchEvent(new PointerEvent("pointercancel"));
    });
    return right && document.getElementById("carried").hidden && Boolean(named("Medicine"));
  });
  check("Goods you haven't paid for do none of these things", () => {
    sailWith();
    SIX.forEach(name => { addCargo(name, true); const piece = pieces[pieces.length - 1], spot = cells(hold).find(([c, r]) => fits(piece, c, r)); if (spot) Object.assign(piece, { col: spot[0], row: spot[1] }); });
    phase = "choose";
    return catAboard() === "" && landStops() === LAND_STOPS && !canTurn() && takeBlow(["collision"]) === "" && !dollDies() && !change(passTime)["The Ship's Cat"];
  });
}

function checkEffects() {
  section = "Splashes and dust";
  // What was set off while something happened, as [kind, x, y] with the place on the board.
  const during = action => {
    const usual = effects.burst, seen = [];
    effects.burst = (kind, x, y) => seen.push([kind, ...mouse({ clientX: x, clientY: y }).map(Math.round)]);
    try { action(); } finally { effects.burst = usual; }
    return seen;
  };
  const at = (x, y, target = canvas) => { const box = canvas.getBoundingClientRect(); return effects.burstAt(target, box.left + x * box.width / BOARD_W, box.top + y * box.height / BOARD_H); };
  const square = (col, row) => [HOLD_X + (col + 0.5) * CELL, HOLD_Y + (row + 0.5) * CELL], SEA = [300, 510], SKY = [900, 60];
  const bare = () => cells(hold).find(([c, r]) => !pieceAt(c, r));
  check("Putting down a Water barrel splashes out of its top, and nothing else does", () => {
    sailWith("Rope");
    phase = "stow";
    const move = name => { const piece = pieces.find(p => p.item.name === name); unstow(piece); const [col, row] = cells(hold).find(([c, r]) => fits(piece, c, r)); return [during(() => dragTo(piece, col, row)), piece]; };
    const [wet, barrel] = move("Water"), [dry] = move("Rope");
    if (wet.length !== 1 || wet[0][0] !== "barrel" || dry.length) return `${wet.length} and ${dry.length} splashes`;
    const [, x, y] = wet[0], [left, top] = position(barrel);
    return x > left && x < left + 2 * CELL && Math.abs(y - top) < 12;
  });
  check("Throwing something over the side makes a splash there, but a Parrot flies off", () => {
    sailWith("Rope", "Parrot");
    const over = name => during(() => dragOnto(pieces.find(p => p.item.name === name), [SIDE_X + 120, SIDE_Y + 20]));
    const [splash, ...more] = over("Rope");
    if (!splash || more.length || splash[0] !== "overboard" || Math.abs(splash[1] - SIDE_X - 120) > 2 || splash[2] < SIDE_Y) return "no splash";
    return !over("Parrot").length && !pieces.some(p => ["Rope", "Parrot"].includes(p.item.name));
  });
  check("Clicking the sea splashes, and bare deck gives off dust, but cargo, the sky and buttons do nothing", () => {
    sailWith("Rope");
    const rope = pieces.find(p => p.item.name === "Rope"), [c, r] = cells(rope.shape)[0], got = [at(...SEA), at(...square(...bare())), at(...square(rope.col + c, rope.row + r)), at(...SKY), at(...SEA, document.getElementById("sail")), at(...SEA, document.body)];
    return got.join() === "sea,dust,,,,sea" || got.join();
  });
  check("A hole or a flooded part of the hold splashes instead", () => {
    sailWith();
    const [col, row] = bare();
    broken = [[col, row]];
    return at(...square(col, row)) === "sea";
  });
  check("A crate on the dock, a quay and land don't splash, but the sea round an island does, and there are bubbles on a dive", () => {
    loadedDock();
    pieces.filter(p => p.col === null).forEach(p => { p.dock = [0, 0]; });
    if (at(DOCK_X + 480, DOCK_Y + 380) !== null) return "the dock";
    sailWith();
    visit(EVENTS.find(event => event.port));
    pieces = pieces.filter(inHold);
    if (at(DOCK_X + 480, DOCK_Y + 480) !== null) return "the quay";
    sailWith();
    visit(EVENTS.find(event => event.island));
    const [x, y] = hexCentre(island.start);
    if (at(x, y) !== null || at(PACK_X + PACK_WIDE + 8, 572) !== "sea") return "the island";
    if (at(PACK_X + 120, PACK_Y + 20) !== null) return "the cards of whoever is ashore";
    sailWith();
    visit(EVENTS.find(event => event.dive));
    return at(5, 300) === "bubbles";
  });
  check("They change nothing in the game, and never get in the way of a click", () => {
    sailWith("Rope");
    const before = JSON.stringify([phase, score(), cheer, pieces.map(p => [p.item.name, p.col, p.row]), message()]), [x, y] = square(...bare());
    withoutCapture(() => { pointer("pointerdown", ...SEA); pointer("pointerup", ...SEA); pointer("pointerdown", x, y); pointer("pointerup", x, y); });
    return before === JSON.stringify([phase, score(), cheer, pieces.map(p => [p.item.name, p.col, p.row]), message()]) && getComputedStyle(document.getElementById("effects")).pointerEvents === "none";
  });
  check("They are small", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;     // there aren't any
    return ["barrel", "sea", "dust", "overboard"].every((kind, i) => { const before = effects.busy(); effects.burst(kind, -100, -100); const many = effects.busy() - before; return many > 1 && many <= [6, 6, 5, 15][i]; });
  });
}

function checkShine() {
  section = "Shining coins and logo";
  const during = action => {
    const usual = effects.shineItem, seen = [];
    effects.shineItem = (...args) => seen.push(args);
    try { action(); } finally { effects.shineItem = usual; }
    return seen;
  };
  const named = name => pieces.find(p => p.item.name === name);
  const move = name => { const piece = named(name); return during(() => dragTo(piece, ...cells(hold).find(([c, r]) => (c !== piece.col || r !== piece.row) && fits(piece, c, r)))); };
  check("Every kind of Doubloon flashes where it is put down, and nothing else does", () => {
    for (const kind of ["Bronze", "Silver", "Gold"]) {
      sailWith(`${kind} Doubloon`, "Rope");
      phase = "stow";
      const seen = move(`${kind} Doubloon`), [x, y] = position(named(`${kind} Doubloon`)), box = canvas.getBoundingClientRect();
      if (seen.length !== 1) return `${seen.length} flashes for ${kind}`;
      const [left, top] = mouse({ clientX: seen[0][1], clientY: seen[0][2] });
      if (Math.abs(left + CELL / 2 - x) > 1 || Math.abs(top + CELL / 2 - y) > 1 || Math.abs(seen[0][3] - 2 * CELL * box.width / BOARD_W) > 1) return "in the wrong place";
      if (move("Rope").length) return "the Rope flashed";
    }
    return true;
  });
  check("A Doubloon that is sold or only tapped doesn't flash", () => {
    sailWith("Gold Doubloon");
    const coin = named("Gold Doubloon"), [x, y] = position(coin).map(n => n + CELL / 2);
    if (during(() => withoutCapture(() => { pointer("pointerdown", x, y); pointer("pointerup", x, y); })).length) return "tapped";
    return !during(() => dragOnto(coin, [SIDE_X + 120, SIDE_Y + 20])).length && !pieces.includes(coin);
  });
  check("The light crosses the picture, turns gold bright, and never goes outside it or lights its dark edge", () => {
    const picture = Object.assign(document.createElement("canvas"), { width: 60, height: 30 }), from = picture.getContext("2d"), pen = document.createElement("canvas").getContext("2d");
    from.fillStyle = "#0c171d"; from.fillRect(5, 5, 50, 20);
    from.fillStyle = "#efb935"; from.fillRect(7, 7, 46, 16);
    pen.canvas.height = 30;
    const lit = [0, 0.25, 0.5, 0.75, 1].map(part => {
      effects.light(pen, picture, 1, part);
      const { data } = pen.getImageData(0, 0, 60, 30), xs = [];
      for (let i = 0; i < 1800; i++) if (data[i * 4 + 3]) {
        const x = i % 60, y = Math.floor(i / 60), edge = x < 7 || y < 7 || x > 52 || y > 22;
        if (x < 5 || y < 5 || x > 54 || y > 24 || (edge ? data[i * 4 + 2] > 50 : data[i * 4 + 2] < 190)) return null;
        xs.push(x);
      }
      return xs.length && xs.reduce((a, b) => a + b) / xs.length;
    });
    return lit[0] === 0 && lit[4] === 0 && lit[1] > 0 && lit[1] < lit[2] && lit[2] < lit[3] || lit.join();
  });
  check("The flash lies on top without getting in the way, and the next click clears it", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;     // there isn't one
    const picture = Object.assign(document.createElement("canvas"), { width: 20, height: 20 }), on = () => document.querySelectorAll(".coin.shine");
    effects.shineItem(picture, 0, 0, 20, 20, 1);
    effects.shineItem(picture, 0, 0, 20, 20, 1);
    if (on().length !== 1 || getComputedStyle(on()[0]).pointerEvents !== "none") return `${on().length} of them`;
    sailWith();
    withoutCapture(() => { pointer("pointerdown", 300, 510); pointer("pointerup", 300, 510); });
    return on().length === 0;
  });
}

function checkTouches() {
  section = "Little touches";
  // Everything set off while something happened: [kind, x, y], "glint" for an item or "glow" for a Lamp.
  const during = action => {
    const usual = { ...effects }, seen = [], note = kind => (...args) => { const [x, y] = typeof args[0] === "object" ? args.slice(1) : args; seen.push([kind, ...mouse({ clientX: x, clientY: y }), args]); };
    effects.burst = (kind, x, y) => seen.push([kind, ...mouse({ clientX: x, clientY: y })]);
    effects.shineItem = note("glint");
    effects.glowAt = note("glow");
    try { action(); } finally { Object.assign(effects, usual); }
    return seen;
  };
  const named = name => pieces.find(p => p.item.name === name), kinds = seen => seen.map(([kind]) => kind).join();
  const over = ([, x, y], piece, slack = 6) => { const [left, top] = position(piece); return x >= left - slack && x <= left + piece.shape[0].length * CELL + slack && y >= top - slack && y <= top + piece.shape.length * CELL + slack; };
  const clear = (...names) => { sailWith(); pieces = pieces.filter(p => p.item.name === "Hammock"); names.forEach(name => { addCargo(name); const piece = pieces[pieces.length - 1], [col, row] = cells(hold).find(([c, r]) => fits(piece, c, r)); Object.assign(piece, { col, row }); }); };
  check("The Stove sparks, Grog foams and sacks puff when they are put down", () => {
    for (const [name, kind] of Object.entries({ Stove: "sparks", Grog: "foam", "Half Pint": "foam", "Food Sack": "flour", "Grain Sack": "flour", Rope: "" })) {
      clear(name);
      phase = "stow";
      const piece = named(name), [col, row] = cells(hold).find(([c, r]) => (c !== piece.col || r !== piece.row) && fits(piece, c, r)), seen = during(() => dragTo(piece, col, row));
      if (piece.col !== col || kinds(seen) !== kind || kind && !over(seen[0], piece)) return `${name}: ${kinds(seen) || "nothing"}`;
    }
    return true;
  });
  check("The Stove smokes when it has cooked something, and waits for the boat to be in view", () => {
    for (const wait of [false, true]) {
      clear("Stove");
      const raw = makePiece(ITEMS.find(item => item.raw).name), spot = cells(hold).find(([c, r]) => { Object.assign(raw, { col: c, row: r }); return fits(raw, c, r) && besideStove(raw); });
      if (!spot) return "no room beside it";
      pieces.push(raw);
      const first = during(() => visit(wait ? EVENTS.find(event => event.island) : quietStop)).filter(([kind]) => kind === "smoke");
      if (!raw.cooked) return "it isn't cooked";
      const seen = wait ? during(() => { island = null; phase = "stow"; draw(); }).filter(([kind]) => kind === "smoke") : first;
      if (wait && first.length || seen.length !== 1 || !over(seen[0], named("Stove"))) return `${first.length} then ${seen.length}`;
    }
    clear("Stove");
    return !kinds(during(() => visit(quietStop))).includes("smoke");
  });
  check("The Cannon smokes at its mouth when it is fired, and only then", () => {
    const event = { ...EVENTS.find(e => e.boost && e.boost.needs.includes("Cannon")), threat: false, outcomes: [{ text: "", chance: 100, boosted: 100 }] };
    clear("Cannon", "Cannonballs");
    const cannon = named("Cannon"), [x, y] = position(cannon), fired = during(() => visit(event)).filter(([kind]) => kind === "cannon");
    if (fired.length !== 1 || Math.abs(fired[0][1] - x - 4 * CELL) > 6 || Math.abs(fired[0][2] - y) > 10) return `${fired.length} puffs`;
    clear("Cannon");
    return !kinds(during(() => visit(event))).includes("cannon");
  });
  check("Brewing foams over the Cask, and so does a finished Grog, and one that is shared", () => {
    clear("Cask", "Hops", "Water", "Water");
    phase = "choose";
    const started = during(brewGrog);
    if (kinds(started) !== "foam" || !over(started[0], named("Cask"))) return `starting: ${kinds(started)}`;
    const hops = named("Hops"), ready = during(() => visit(quietStop)).filter(([kind]) => kind === "foam");
    if (hops.item.name !== "Grog" || ready.length !== 1 || !over(ready[0], hops)) return `ready: ${kinds(ready)}`;
    phase = "choose";
    const shared = during(drinkGrog);
    return kinds(shared) === "foam" && !pieces.includes(hops) || `shared: ${kinds(shared)}`;
  });
  check("A repair throws up sawdust from every square that is mended", () => {
    clear("Planks");
    const planks = named("Planks"), holes = cells(hold).filter(([c, r]) => !pieceAt(c, r)).slice(-2);
    broken = holes;
    const seen = during(() => repair(planks, holes));
    return kinds(seen) === "sawdust,sawdust" && holes.every(([c, r], i) => Math.floor((seen[i][1] - HOLD_X) / CELL) === c && Math.floor((seen[i][2] - HOLD_Y) / CELL) === r) || `thrown up: ${kinds(seen)}`;
  });
  check("A Chest sparkles when it is unlocked", () => {
    clear("Chest", "Lockpick");
    const seen = during(() => unlock(named("Chest"), named("Lockpick"))).filter(([kind]) => kind === "sparkle");
    return seen.length === 1 && overPanel(seen[0][1], seen[0][2]);
  });
  check("The Parrot drops one feather each time it squawks", () => {
    clear("Parrot");
    squawk = null; nextSquawk = 0;
    const seen = during(() => { parrotTalk(5000); parrotTalk(5001); parrotTalk(5002); });
    squawk = null;
    return kinds(seen) === "feather" && over(seen[0], named("Parrot"), CELL) || `dropped: ${kinds(seen)}`;
  });
  check("Relics glint, Crabs bubble, Lamps flicker and holes drip by themselves, but not often", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    let now = performance.now() + 1e7;
    const minutes = (n, ...names) => during(() => { for (let i = 0; i < n * 240; i++) effects.idle(now += 250); }), relic = RELICS[1].name;
    clear("Rope");
    if (minutes(5).length) return "with nothing aboard";
    for (const [name, kind, fewest, most] of [[relic, "glint", 2, 6], ["Crab", "bubbles", 3, 8], ["Lamp", "glow", 4, 11]]) {
      clear(name);
      const seen = minutes(5), rate = seen.length / 5;
      if (seen.some(one => one[0] !== kind) || rate < fewest || rate > most) return `${name}: ${rate} a minute`;
      if (kind !== "glint" && !over(seen[0], named(name))) return `${name}: in the wrong place`;
    }
    const calm = minutes(5).length;
    area = 4;
    const night = minutes(5).length;
    if (night < calm * 1.7) return `${calm} then ${night} at night`;
    clear();
    broken = [cells(hold)[9]];
    const drips = minutes(5);
    if (drips.some(([kind]) => kind !== "drip") || drips.length < 50 || drips.length > 125) return `${drips.length} drips`;
    leakAge = { [broken[0]]: floodStops() };
    return minutes(2).every(([kind]) => kind === "bubbles") || "a flooded hole drips";
  });
  check("None of that happens on an island, or once the voyage is over", () => {
    let now = performance.now() + 5e7;
    const quiet = () => !during(() => { for (let i = 0; i < 400; i++) effects.idle(now += 250); }).length;
    clear("Crab", "Lamp");
    visit(EVENTS.find(event => event.island));
    if (!quiet()) return "on an island";
    clear("Crab", "Lamp");
    phase = "over";
    return quiet();
  });
  check("A clicked card or box of words gives off bits of its own colours, but its buttons don't", () => {
    sailWith();
    const box = (html, parent) => { const made = Object.assign(document.createElement("div"), { innerHTML: html }); parent.append(made); return made.firstElementChild; };
    const list = document.getElementById("choices"), best = document.getElementById("best"), same = (got, look) => got && got.join() === [look.edge, look.line, look.shine].join();
    visit(quietStop);
    const card = [...list.children].find(button => !button.matches(".rest, .threat, .area")), rest = list.querySelector(".rest");
    if (!card || !same(effects.paperAt(card.querySelector("strong")), CARD_LOOKS.stop)) return "a stop";
    if (rest && !same(effects.paperAt(rest), CARD_LOOKS.blue)) return "the rest card";
    const row = box("<table><tr><td>1</td></tr></table>", best), button = box("<button>x</button>", best);
    const right = same(effects.paperAt(row.querySelector("td")), CARD_LOOKS.blue) && effects.paperAt(button) === null && effects.paperAt(canvas) === null;
    row.parentElement.remove(); button.parentElement.remove();
    return right || "the leaderboard";
  });
  check("They are all small", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    return ["paper", "sparks", "smoke", "cannon", "foam", "sawdust", "sparkle", "flour", "feather", "drip"].every(kind => { const before = effects.busy(); effects.burst(kind, -100, -100); const many = effects.busy() - before; return many > 0 && many < 10; });
  });
}

function checkCrab() {
  section = "The Crab";
  const crab = () => pieces.filter(p => p.item.name === "Crab"), always = run => withRoll(0, run);
  const quietly = run => { crabAboard = realCrab; try { return run(); } finally { crabAboard = () => ""; } };
  check("Now and then a Crab climbs into an empty 2 by 2 in the hold", () => quietly(() => {
    let seen = 0;
    const places = new Set();
    for (let i = 0; i < 400; i++) {
      sailWith();
      const words = crabAboard();
      if (crab().length !== (words ? 1 : 0) || !holdIsLegal()) return "it doesn't fit";
      if (words) { seen++; places.add(`${crab()[0].col},${crab()[0].row}`); if (!words.includes("Crab") || crab()[0].shape.join() !== "##,##") return "wrong Crab"; }
    }
    return seen > 400 * CRAB_CHANCE / 200 && seen < 400 * CRAB_CHANCE / 50 && places.size > 5 || `${seen} in 400`;
  }));
  check("It happens when you arrive at a stop, and the message says so", () => quietly(() => {
    for (let i = 0; i < 300; i++) { sailWith(); visit(quietStop); if (crab().length) return message().includes("Crab") && phase === "choose"; }
    return "it never came";
  }));
  check("There is only ever one Crab, and none without an empty 2 by 2", () => quietly(() => {
    sailWith();
    always(crabAboard);
    always(crabAboard);
    if (crab().length !== 1) return `${crab().length} of them`;
    sailWith();
    // Fill every other column, so that no space is two wide.
    cells(hold).filter(([c, r]) => c % 2 && !pieceAt(c, r)).forEach(([col, row]) => pieces.push({ ...makePiece("Lockpick"), col, row }));
    always(crabAboard);
    return !crab().length;
  }));
  check("A Crab does nothing: no food, no trade, no points, no happiness", () => quietly(() => {
    sailWith();
    const before = [supply("Food"), supply("Water"), score(), cheer].join();
    always(crabAboard);
    if ([supply("Food"), supply("Water"), score(), cheer].join() !== before) return "it changed something";
    visit({ name: "Test trader", text: "", trade: { oneOf: ["Nails"], always: ["Planks"] } });
    unstow(crab()[0]);
    return deal().offered === 0 && deal().paid === 0;
  }));
  check("A Crab can be thrown over the side", () => quietly(() => {
    sailWith();
    always(crabAboard);
    dragOnto(crab()[0], [SIDE_X + 60, SIDE_Y + 20]);
    return !crab().length && message().includes("Crab");
  }));
  check("A Crab is never found or sold", () => !JSON.stringify([EVENTS, CHEST_LOOT, CRATES, FIELDS, BONUS_LOOT, STARTING_CARGO, CACHE]).includes("Crab"));
}

function checkParrot() {
  section = "The Parrot";
  const squawkBox = document.getElementById("squawk"), chirp = () => pieces.find(p => p.item.name === "Parrot");
  check("A Parrot in the hold squawks in a bubble of its own, and then is quiet for a long while", () => {
    sailWith("Parrot");
    draw();
    parrotTalk(1000);
    if (squawkBox.hidden || squawkBox.textContent !== "SQUAWK!!" || getComputedStyle(squawkBox).pointerEvents !== "none") return "it should squawk";
    if (speech || !document.getElementById("bubble").hidden) return "it should be the Parrot's own bubble";
    // Not where it is drawn, as it is still popping up.
    const u = canvas.offsetHeight / BOARD_H, [x, y] = position(chirp()).map(n => n * u), left = parseFloat(squawkBox.style.left), bottom = parseFloat(squawkBox.style.top) + squawkBox.offsetHeight;
    if (x + CELL * u / 2 < left || x + CELL * u / 2 > left + squawkBox.offsetWidth || bottom > y || bottom < y - 40 * u) return "it should be just above the Parrot";
    parrotTalk(1000 + 1000 * SQUAWK.stays + 1);
    if (!squawkBox.hidden) return "it should stop";
    parrotTalk(1000 + 1000 * (SQUAWK.stays + SQUAWK.fewest) - 1);
    if (!squawkBox.hidden || SQUAWK.fewest < 60) return "it should be rare";
    parrotTalk(2000 + 1000 * (SQUAWK.stays + SQUAWK.most));
    return !squawkBox.hidden;
  });
  check("Nothing squawks without a Parrot in the hold, on an island, or when the voyage is over", () => {
    const silent = () => { squawk = null; nextSquawk = 0; draw(); parrotTalk(5000); return squawkBox.hidden; };
    sailWith();
    if (!silent()) return "without one";
    sailWith("Parrot");
    visit(EVENTS.find(event => event.island));
    if (!silent()) return "on an island";
    sailWith("Parrot");
    nextSquawk = 0;
    parrotTalk(5000);
    throwOver(chirp());
    draw();
    if (!squawkBox.hidden) return "after it has gone";
    sailWith("Parrot");
    nextSquawk = 0;
    parrotTalk(5000);
    endVoyage("Sank");
    draw();
    return squawkBox.hidden;
  });
  // Land on islands until there is a parrot that can be walked to.
  const findParrot = () => {
    for (let i = 0; i < 400; i++) {
      landWith();
      unseen(() => visit(EVENTS.find(event => event.name === "Overgrown Island")));
      const [hex] = parrotsOn([...island.land.values()].map(spot => spot.hex).filter(routeTo));
      if (!hex) continue;
      island.route = routeTo(hex);
      if (parrotsOn(island.route).length === 1) return hex;
    }
    return null;
  };
  const shown = () => { const seen = [], real = drawProp; drawProp = number => { seen.push(number); }; try { drawIsland(); } finally { drawProp = real; } return seen.filter(number => number === PARROT).length; };
  check("Every island has one parrot that can be reached and seen, unless there is one aboard", () => {
    for (let i = 0; i < 150; i++) {
      landWith();
      const event = EVENTS.filter(one => one.island)[i % 5], { name } = event;
      if (i % 3 === 0) { addCargo("Parrot"); stow(pieces[pieces.length - 1]); }
      if (i % 3 === 1) addCargo("Parrot");     // one that was left on the dock doesn't count
      area = event.areas[0] - 1;
      unseen(() => visit(event));
      island.land.forEach(spot => { spot.unseen = false; });
      const at = island.perch && hexKey(island.perch);
      if (Boolean(at) !== (i % 3 > 0)) return `${name} ${at ? "had one" : "had none"}`;
      if (!at) { if (shown()) return "one was drawn that isn't there"; continue; }
      if (island.chests.some(chest => hexKey(chest.hex) === at) || fieldAt(island.perch) || isFire(island.perch) || isAltar(island.perch) || island.land.get(at).rock) return `it was in the way on ${name}`;
      for (let n = 0; n < (event.island.shifts ? 4 : 1); n++) { if (!findRoute(island.land, island.start, island.perch, {})) return `there was no way to it on ${name}`; if (event.island.shifts) shiftRocks(); }
      const there = parrotsOn([...island.land.values()].map(spot => spot.hex)).length;
      if (shown() !== there) return `${shown()} were drawn, but the game knew of ${there}`;
      if (parrotsOn([...island.land.values()].map(spot => spot.hex)).some(hex => treeHides(...hexCentre(hex), []) || [...island.land.values()].some(spot => hasTree(spot.hex, mustShow()) && !spot.unseen && !spot.rock && Math.abs(hexCentre(spot.hex)[0] - hexCentre(hex)[0]) < 40 && hexCentre(spot.hex)[1] + 22 - hexCentre(hex)[1] >= 20 && hexCentre(spot.hex)[1] + 22 - hexCentre(hex)[1] <= 120))) return "a tree hides one";
      if (there !== 1) return `there were ${there} on ${name}`;
    }
    return true;
  });
  check("The parrot and the campfire are never on the same hex", () => {
    const { island: settings } = EVENTS.find(event => event.name === "Quiet Island");
    for (let i = 0; i < 600; i++) { const { fire, perch } = makeIsland({ ...settings, campfire: 100, parrot: true }); if (!perch || hexKey(fire) === hexKey(perch)) return "they were"; }
    return true;
  });
  check("Walking up to a parrot tames it 1 time in 10, and otherwise it flies away", () => {
    for (const [roll, tame] of [[0.99, false], [0.05, true], [0.11, false]]) {
      const hex = findParrot();
      if (!hex) return "there were no parrots";
      crew.forEach(person => { person.hurt = 0; });
      island.risk = 0;
      draw();
      if (!document.getElementById("send").textContent.includes("might tame the parrot")) return "the button should say so";
      const before = shown();
      withRoll(roll, sendCrew);
      if (foundAshore().includes("Parrot") !== tame) return `with a roll of ${roll} it was ${tame ? "not " : ""}tamed`;
      if (!message().includes(tame ? "tamed a Parrot" : "flies away")) return "the message should say what happened";
      if (shown() !== before - 1 || parrotsOn([hex]).length) return "it should be gone afterwards";
      if (tame) { leaveIsland(); if (phase !== "stow" || !pieces.some(p => p.item.name === "Parrot" && isWaiting(p))) return "it should be waiting to be stowed"; }
    }
    return TAME_CHANCE === 10;
  });
  check("A Parrot aboard adds 2 happiness and eats 1 Food at every stop, and one that isn't stowed does nothing", () => {
    const stopWithParrot = stowed => {
      sailWith();
      crew.forEach(person => { Object.assign(person, { hurt: 0, savesFood: 0 }); });
      cheer = 50;
      atSea = 0;
      for (let i = 0; i < 4; i++) { addCargo("Hardtack"); stow(pieces[pieces.length - 1]); }
      if (stowed) { addCargo("Parrot"); stow(pieces[pieces.length - 1]); }
      const food = supply("Food"), water = neededOf("Water"), rest = restNeeds();
      visit(quietStop);
      return { ate: food - supply("Food"), cheer, water, rest };
    };
    const without = stopWithParrot(false), with1 = stopWithParrot(true);
    if (with1.ate !== without.ate + 1) return `the crew ate ${without.ate}, and ${with1.ate} with a Parrot`;
    if (with1.cheer !== without.cheer + 2) return `happiness was ${without.cheer}, and ${with1.cheer} with a Parrot`;
    if (with1.water !== without.water || with1.rest !== without.rest) return "it should change nothing else";
    sailWith();
    addCargo("Parrot");
    return parrotsAboard() === 0 && ITEMS.find(item => item.name === "Parrot").shape.join() === "#,#";
  });
}

function checkCampfire() {
  section = "The campfire";
  const withFire = (settings = {}) => {
    sailWith();
    const event = EVENTS.find(one => one.name === (settings.name || "Quiet Island"));
    visit({ ...event, island: { ...event.island, campfire: 100, ...settings } });
  };
  check("About 1 island in 5 has a campfire, which can always be reached and never shares its hex", () => {
    let fires = 0;
    for (const event of EVENTS.filter(one => one.island)) {
      for (let i = 0; i < 120; i++) {
        sailWith();
        area = event.areas[0] - 1;
        unseen(() => visit(event));
        if (!island.fire) continue;
        fires++;
        island.land.forEach(spot => { spot.unseen = false; });
        const spot = island.land.get(hexKey(island.fire));
        if (!spot || spot.rock || spot.ravine || spot.paved || island.chests.some(chest => hexKey(chest.hex) === hexKey(island.fire)) || fieldAt(island.fire)) return `it was in the way on ${event.name}`;
        if (!findRoute(island.land, island.start, island.fire, {})) return `there was no way to it on ${event.name}`;
        for (let n = 0; event.island.shifts && n < 5; n++) { shiftRocks(); if (!findRoute(island.land, island.start, island.fire, {})) return "the rocks cut it off"; }
      }
    }
    const share = fires / 120 / EVENTS.filter(one => one.island).length;
    return Math.abs(share - 0.2) < 0.1 || `${Math.round(100 * share)}% had one`;
  });
  check("Walking to the campfire heals everyone and cheers them up like a rest, once, and uses no supplies", () => {
    withFire();
    crew.forEach((person, i) => { person.hurt = i ? 1 : 0; });
    cheer = 50;
    island.risk = 0;
    island.selected = crew[0];
    island.route = routeTo(island.fire);
    draw();
    if (!document.getElementById("send").textContent.includes("rest by the campfire")) return "the button should say so";
    const had = SUPPLIES.map(supply).join();
    withRoll(0.999, sendCrew);
    if (crew.some(person => person.hurt) || cheer !== 50 + CHEER.rest || SUPPLIES.map(supply).join() !== had || !message().includes("campfire")) return `happiness was ${cheer}, and ${crew.filter(person => person.hurt).length} were hurt`;
    crew[1].hurt = 1;
    island.route = routeTo(island.start);
    withRoll(0.999, sendCrew);
    island.route = routeTo(island.fire);
    if (fireOn(island.route)) return "it should have burnt out";
    withRoll(0.999, sendCrew);
    return crew[1].hurt === 1 && cheer === 50 + CHEER.rest;
  });
  check("Someone who gets hurt on the way never reaches the campfire, and fog hides it until they are close", () => {
    withFire();
    crew.forEach(person => { person.hurt = 0; });
    island.risk = 50;
    island.selected = crew[0];
    island.route = routeTo(island.fire);
    withRoll(0, sendCrew);
    if (island.fireOut || !crew[0].hurt) return "the fire should still be burning";
    withFire({ name: "Fogbound Island" });
    const spot = island.land.get(hexKey(island.fire));
    spot.unseen = true;
    crew.forEach(person => { person.hurt = 0; });
    island.risk = 0;
    island.selected = crew[0];
    spot.rock = false;
    island.route = routeTo(island.fire);
    const drawn = () => { const seen = [], real = drawProp; drawProp = number => { seen.push(number); }; try { drawIsland(); } finally { drawProp = real; } return seen.includes(CAMPFIRE); };
    if (fireOn(island.route) || drawn()) return "the fog should hide it";
    spot.unseen = false;
    return drawn() && fireOn(island.route);
  });
}

function checkCards() {
  section = "The cards";
  const solid = canvas => { const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height); return (x, y) => data[(y * canvas.width + x) * 4 + 3] > 0; };
  check("Red cards are torn round the edges, and the rest are whole", () => {
    for (const [name, look] of Object.entries(CARD_LOOKS)) for (const [w, h] of [[290, 105], [290, 33], [130, 70]]) {
      const canvas = drawCard(w, h, look, "Test", look.ring && [w - 40, 30, 16]), there = solid(canvas);
      if (canvas.width !== w || canvas.height !== h) return `${name} is the wrong size`;
      let gaps = 0;
      for (let x = 10; x < w - 20; x++) for (const y of [0, h - 1]) if (!there(x, y)) gaps++;
      if (look.torn ? gaps < w / 4 : gaps) return `${name} has ${gaps} gaps in its edges`;
      for (let x = 20; x < w - 20; x++) for (let y = 12; y < h - 12; y++) if (!there(x, y)) return `${name} has a hole behind its words`;
    }
    return CARD_LOOKS.threat.torn === true;
  });
  check("A card keeps the same tears, and other cards have different ones", () => {
    const [first, again, other] = ["The Drain", "The Drain", "Long Meg"].map(words => drawCard(200, 80, CARD_LOOKS.threat, words).toDataURL());
    return first === again && first !== other;
  });
  check("Each kind of card has its own look", () => {
    const looks = () => [...document.getElementById("choices").children].map(button => Object.keys(CARD_LOOKS).find(name => CARD_LOOKS[name] === cardLook(button))).join();
    reset();
    toggleCrew(CREW[1]);
    if (looks() !== "crew,picked,crew,crew,crew,crew") return `choosing the crew shows ${looks()}`;
    sailWith();
    areaStops = 99;
    offers = [EVENTS.find(event => !event.threat), EVENTS.find(event => event.threat)];
    draw();
    return looks() === "stop,threat,blue,blue" || `the choices show ${looks()}`;
  });
  check("The logo fits its space, with every letter in one piece", () => {
    for (const [tall, w, h] of [[18, 95, 22], [40, 201, 46]]) {
      const canvas = drawLogo(tall), there = solid(canvas);
      if (canvas.width !== w || canvas.height !== h) return `it is ${canvas.width} by ${canvas.height}, and style.css expects ${w} by ${h}`;
      for (const [x, y] of [[1, h / 2], [w / 2, 1], [w / 2, h - 1]].map(at => at.map(Math.floor))) {
        if (![...Array(x < 5 ? h : w).keys()].some(i => x < 5 ? there(x, i) : there(i, y))) return "it should reach every edge";
      }
    }
    return noneOf([..."INTOTHE"].filter(letter => new Set(LOGO_SMALL[letter].map(row => row.length)).size !== 1 || LOGO_SMALL[letter].length !== 7));
  });
  check("The top bar has a picture for each supply, and only mentions the hold when it is flooding", () => {
    const wonky = Object.keys(BADGES).filter(name => new Set(BADGES[name][0].map(row => row.length)).size !== 1 || BADGES[name][0].some(row => [...row].some(mark => mark !== "." && mark !== "#" && !BADGES[name][1][mark])));
    if (wonky.length) return `the picture for ${wonky} is broken`;
    sailWith();
    draw();
    const count = id => document.querySelectorAll(`#${id} .icon`).length;
    if (count("supplies") !== SUPPLIES.length || count("hull")) return `it shows ${count("supplies")} supplies and ${count("hull")} warnings`;
    broken.push(cells(hold)[0]);
    draw();
    return count("hull") === 1 || "a hole should be mentioned";
  });
  check("The crew member you pick on an island has a gold card", () => {
    sailWith();
    visit(EVENTS.find(event => event.island));
    selectCrew(crew[1]);
    const looks = [...document.getElementById("party").children].map(tile => Object.keys(PANEL_LOOKS).find(name => PANEL_LOOKS[name] === panelLook(tile))).join();
    return looks === crew.map((person, i) => i === 1 ? "chosen" : "crew").join() || `they look ${looks}`;
  });
}

function checkNight() {
  section = "The silent night";
  const night = AREAS.findIndex(one => one.night), place = AREAS[night];
  const enter = (...names) => { sailWith(...names); area = night; areaStops = 0; };
  const dark = (...names) => { enter(...names); visit({ name: "Test island", text: "", island: { risk: 2, rocks: 0, chests: [["Rope"]] } }); };
  const seen = () => [...island.land.values()].filter(spot => !spot.unseen).map(spot => hexKey(spot.hex)).sort().join(" ");
  const around = (...hexes) => hexes.map(hexKey).sort().join(" ");
  check("The storm clears by itself after 10 stops, and there is no button for it", () => {
    sailWith("Food");
    area = night - 1;
    areaStops = 0;
    for (let i = 1; i <= 10; i++) {
      areaStops++;
      if (nextArea()) return "there should be no button for it";
      areaStops--;
      if (area !== night - 1) return `it changed after ${i - 1} stops`;
      drift(1);
    }
    if (area !== night || areaStops !== 0 || !message().includes(place.clears) || !offers.every(event => event.areas.includes(night + 1) || event === threat)) return "the night should fall after the 10th stop";
    draw();
    return document.body.dataset.area === String(night) && !document.querySelector("#choices button.area");
  });
  check("After 10 stops of night the sun comes up over calm waters, and the areas start again", () => {
    sailWith("Food", "Rope");
    area = night;
    areaStops = 0;
    distance = 5;
    drift(DAWN.after - 1);
    if (area !== night || laps) return "it was too soon";
    const before = multiplier(), cargo = pieces.length;
    drift(1);
    if (area !== 0 || laps !== 1 || areaStops !== 0 || !message().includes(DAWN.text)) return "the sun should come up";
    if (multiplier() <= before || pieces.length > cargo || !aboard("Rope")) return "you should keep your score and your cargo";
    broken = [];     // the second lap is hard on the ship, but that is not what this is about
    phase = "choose";
    carry("Lamp");
    areaStops = AREAS[1].after;
    travel();
    if (area !== 1) return "the mist should come next, as before";
    area = night;
    areaStops = DAWN.after;
    nextLeg();
    if (laps !== 2 || area !== 0) return "it should go round as often as you like";
    visit(stopWith({ finds: ["Lamp"] }));
    if (looksOf(pieces[pieces.length - 1]).name !== ITEMS.find(item => item.name === "Lamp").qualities.slice(-1)[0].name) return "what you find should not get worse again";
    reset();
    return laps === 0;
  });
  check("The second lap is far harder in every way, and the first is not touched", () => {
    const measure = on => {
      sailWith();
      laps = on;
      atSea = 0;
      const answer = { hunger: neededOf("Food", 9), ashore: islandRisk({ island: { risk: 2 } }), wear: 0, joins: 0, hit: 0 };
      cheer = 60;
      crew.forEach(person => { person.hurt = 0; });
      passTime();
      answer.sad = 60 - cheer;
      for (let i = 0; i < 1000; i++) { answer.wear += wearOut().length; if (findRecruit(50)) answer.joins++; }
      for (let i = 0; i < 200; i++) { broken = []; answer.hit += pickSection("collision").length; }
      return answer;
    };
    const one = measure(0), two = measure(1), three = measure(2);
    if (one.wear || two.wear < 540 || two.wear > 660) return `the hull gave way ${one.wear} and ${two.wear} times`;
    if (two.hunger !== one.hunger + LAP.hunger || two.ashore !== one.ashore * LAP.risk || two.sad !== one.sad - LAP.cheer) return "hunger, risk or happiness is wrong";
    if (two.joins > one.joins / 2 || two.hit < one.hit * 1.3) return `${one.joins} and ${two.joins} joined, ${one.hit} and ${two.hit} squares were smashed`;
    return three.hunger > two.hunger && three.ashore > two.ashore && three.sad > two.sad || "the third lap should be worse still";
  });
  check("The hull can give way while the crew are ashore, and nothing is lost without a chance to stow it", () => {
    let fell = 0;
    for (let i = 0; i < 40; i++) {
      landWith("Rope", "Planks", "Cannonballs", "Food", "Water");
      laps = 1;
      island.loot = [];
      const before = pieces.length;
      withRoll(0.01, leaveIsland);
      if (broken.length !== 1 || !message().includes("tired hull")) return "the hull should give way";
      if (pieces.length !== before) return "something was lost";
      const loose = pieces.some(p => p.col === null);
      if (loose) fell++;
      if ((phase === "stow") !== loose) return `the ship was in ${phase} with ${loose ? "something" : "nothing"} loose`;
    }
    reset();
    return true;
  });
  check("On an island at night, only the hex that your explorer is on can be seen", () => {
    dark();
    straightIsland();
    lookAround();
    if (seen() !== around([0, 4]) || chestsSeen().length) return `you could see ${seen()}`;
    island.route = routeTo([3, 4]);
    withRoll(0.999, sendCrew);
    return seen() === around([3, 4]) || `after walking you could see ${seen()}`;
  });
  check("With a Lamp, the hexes touching your explorer can be seen too, and it gets dark again behind them", () => {
    dark("Lamp");
    straightIsland();
    lookAround();
    if (seen() !== around([0, 4], [1, 4])) return `you could see ${seen()}`;
    island.route = routeTo([11, 4]);
    if (chestsOn(island.route).length) return "the chest should not be given away yet";
    withRoll(0.999, sendCrew);
    if (seen() !== around([10, 4], [11, 4], [12, 4]) || chestsSeen().length !== 1) return `after walking you could see ${seen()}`;
    selectCrew(crew[1]);
    return seen() === around([0, 4], [1, 4]) || "it should be lit around whoever is picked";
  });
  check("In the dark, people find things they walk over, stop at what they bump into, and never end up in a ravine", () => {
    dark();
    straightIsland({ 1: { rock: true } });
    lookAround();
    island.route = routeTo([5, 4]);
    withRoll(0.999, sendCrew);
    if (hexKey(island.places.get(crew[0])) !== "0,4" || !message().includes("blocked in the dark")) return "the first step was onto a rock";
    straightIsland();
    lookAround();
    island.route = routeTo([14, 4]);
    withRoll(0.999, sendCrew);
    if (!pieces.some(p => p.box && isNamed(p, SUPPLIES[0]))) return "they should pick up what they walk over";
    dark("Hook");
    pieces.find(p => p.item.name === "Hook").quality = 2;
    straightIsland({ 3: { ravine: true } });
    lookAround();
    island.route = routeTo([3, 4]);
    withRoll(0.999, sendCrew);
    return hexKey(island.places.get(crew[0])) === "2,4" || `they ended up at ${island.places.get(crew[0])}`;
  });
  check("Cards warn about dark islands only at night and only without a Lamp", () => {
    const warns = () => { offers = [EVENTS.find(event => event.name === "Quiet Island"), quietStop]; draw(); return document.querySelector("#choices").textContent.includes("Pitch dark"); };
    enter();
    const without = warns();
    enter("Lamp");
    const withLamp = warns();
    sailWith();
    return without && !withLamp && !warns();
  });
  check("Both choices are red now and then at night, and never anywhere else", () => {
    const share = at => {
      let reds = 0, both = 0;
      for (let i = 0; i < 2500; i++) {
        sailWithout(at);
        nextLeg();
        if (threat) reds++;
        if (offers.every(event => event.threat)) { both++; if (offers[0].name === offers[1].name) return "the same one twice"; }
      }
      return 100 * both / reds;
    };
    const sailWithout = at => { phase = "choose"; offers = []; threat = twin = null; area = at; areaStops = areaThreats = 0; stops = 9; threatsFrom = 1; cheer = 50; keptOffers = null; missed = { Food: 0, Water: 0 }; };
    enter();
    const often = AREAS.map((_, at) => share(at));
    return often.every((answer, at) => at === night ? answer > place.twins / 2 && answer < place.twins * 2 : answer === 0) || often.join(", ");
  });
  check("After two reds at once, the one you left still waits, next to something else", () => {
    for (const pick of [0, 1]) {
      enter();
      const [one, other] = EVENTS.filter(event => event.threat && event.areas.includes(night + 1) && nuisanceOf(event)).map(giveName);
      crew.forEach(person => { person.hurt = 0; });
      threat = one; twin = other; offers = [one, other]; stops = 9;
      const faced = offers[pick], left = offers[1 - pick];
      visit(faced);
      if (threat !== left || twin) return "the other one should be waiting";
      if (phase === "stow") { warned = true; setSail(); }
      if (phase === "choose" && (offers.filter(event => event.threat).length !== 1 || offers[1 - pick] !== left)) return "it should stay where it was, with something else beside it";
    }
    reset();
    return threat === null && twin === null;
  });
  check("The night wears the crew down, but there is land to be found again", () => {
    const loss = at => { sailWith(); area = at; areaStops = 0; atSea = 0; cheer = 60; crew.forEach(person => { person.hurt = 0; }); passTime(); return 60 - cheer; };
    if (loss(night) - loss(night - 1) !== -place.cheer || !(place.cheer < 0)) return "happiness should fall faster";
    const land = EVENTS.filter(event => event.island && event.areas.includes(night + 1));
    return land.length >= 3 && place.risk === Math.max(...AREAS.map(one => one.risk)) && place.extraHit === Math.max(...AREAS.map(one => one.extraHit));
  });
}

// Play with the new islands for a while. Painting them is slow, so only the checks that look at them do it.
function onNewIslands(action, painted = false) {
  const paint = ISLES.paint;
  newIslands = skipWalks = true;
  if (!painted) ISLES.paint = () => {};
  try { return action(); } finally { newIslands = skipWalks = false; ISLES.paint = paint; }
}

function landOn(name, ...cargo) {
  sailWith(...cargo);
  const { area: place } = ISLES.list.find(isle => isle.name === name);
  area = ISLE_AREAS.indexOf(place);
  visit(giveIsle(EVENTS.find(event => event.island && event.areas.includes(area + 1)), name));
  island.risk = 0;
}

function checkIsles() {
  section = "The new islands";
  const every = (test, times = 1) => onNewIslands(() => unseen(() => noneOf(ISLES.list.flatMap(({ name }) => { for (let i = 0; i < times; i++) { landOn(name); const problem = test(name); if (problem) return [`${name}: ${problem}`]; } return []; }))));
  const go = hex => { island.route = routeTo(hex); if (!island.route) return false; sendCrew(); return true; };
  check("There are islands for every area, each with its own name", () => ISLE_AREAS.every(place => ISLES.list.filter(isle => isle.area === place).length > 5) && noneOf(repeated(ISLES.list.map(isle => isle.name))));
  check("Every building can be walked to, and has a room with a picture and a floor inside it", () => every(() => {
    const buildings = island.isle.things.filter(({ k }) => ROOM_OF[k]).length;
    if (island.rooms.length !== buildings) return `${buildings} buildings but ${island.rooms.length} rooms`;
    const bad = island.rooms.find(room => !routeTo(room.hex));
    return bad && `no way to the ${bad.item.name}`;
  }));
  check("Every room is a floor that fits on its picture, with real finds", () => noneOf(Object.entries(ROOMS).filter(([key, { at: [x, y], floor: [c, r], finds, rare = {} }]) =>
    2 * x + c * CELL > ROOM_SIZE[0] || 2 * y + r * CELL > ROOM_SIZE[1] || !roomPictures[key] || [...Object.keys(finds), ...Object.keys(rare)].some(name => name !== "Food" && !ITEMS.some(item => item.name === name))).map(([key]) => key)));
  check("Everything there is to find can be walked to, and is on a hex of its own", () => every(() => {
    const places = [...island.chests, ...island.rooms];
    if (repeated(places.map(({ hex }) => hexKey(hex))).length) return "two things are on one hex";
    if (places.some(({ hex }) => hexKey(hex) === hexKey(island.start))) return "something is where they land";
    return places.some(({ hex }) => !routeTo(hex)) ? "something is out of reach" : "";
  }, 3));
  check("Driftwood is Loose Planks, barrels are food or water, and each can only be taken once", () => every(() => {
    const [person] = island.party;
    for (const chest of island.chests.filter(one => one.labels)) {
      if (chest.labels.every(label => label === "Driftwood") && chest.items.some(name => name !== "Loose Planks")) return "the driftwood was something else";
      if (chest.labels.every(label => /^Barrel/.test(label)) && !chest.items.every(name => name === "Water" || FOODS.some(food => food.name === name) || BONUS_LOOT.includes(name) || LATE_AREAS.includes(area + 1))) return `a barrel held ${chest.items}`;
    }
    const chest = island.chests.find(one => one.labels);
    if (!chest) return "";
    island.selected = person;
    const before = pieces.length, count = chest.items.length;
    go(chest.hex);
    const gained = pieces.length - before;
    if (gained < count) return "nothing was picked up";
    if (island.isle.things.some(thing => chest.things.includes(thing))) return "it is still in the picture";
    go(island.start);
    const after = pieces.length;
    go(chest.hex);
    return pieces.length > after + 3 ? "it could be taken twice" : "";
  }));
  check("A locked Chest in the open is part of the island, whether it was put there or not, and comes away whole", () => onNewIslands(() => unseen(() => {
    const spots = ISLES.list.filter(({ has }) => has.includes("chest")).map(({ name }) => name);
    if (spots.length !== 8) return `${spots.length} islands have a place for one`;
    return noneOf(spots.flatMap(name => {
      let times = 0;
      const [x, y] = (({ x, y }) => [x, y])(ISLES.open(name).things.find(({ k }) => k === "chest"));
      for (let i = 0; i < 40; i++) {
        landOn(name);
        const found = island.chests.filter(isChest), painted = island.isle.things.filter(({ k }) => k === "chest");
        if (found.length > 1 || found.length !== painted.length) return [`${name}: ${found.length} found and ${painted.length} painted`];
        if (!found.length) continue;
        times++;
        if (found[0].things[0] !== painted[0] || painted[0].x !== x || painted[0].y !== y) return [`${name}: it is not where it was put`];
        if (found[0].items.length !== 1 || !routeTo(found[0].hex)) return [`${name}: it can't be fetched`];
        if (times > 1) continue;
        go(found[0].hex);
        if (!inside(packOf(island.selected)).some(piece => isNamed(piece, "Chest")) || island.isle.things.some(({ k }) => k === "chest")) return [`${name}: it was not carried off`];
      }
      return times < 8 || times > 32 ? [`${name}: ${times} of 40 had one`] : [];
    }));
  })));
  check("Going to a building opens its room with everything in it, and what is left behind is lost", () => every(() => {
    for (const room of island.rooms) {
      if (!go(room.hex)) return "there is no way there";
      if (hexKey(island.places.get(island.selected)) !== hexKey(room.hex)) return "they went somewhere else";
      if (openBox !== room) return `the ${room.item.name} did not open`;
      if (inside(room).length + (pileAt(room.hex) ? inside(pileAt(room.hex)).length : 0) < room.finds.length || !inside(room).length) return `some of the ${room.item.name} is missing`;
      if (inside(room).some(piece => !fitsInside(room, piece, piece.col, piece.row))) return "something is off the floor";
      const prize = inside(room)[0], pack = packOf(island.selected);
      pieces = pieces.filter(piece => piece.box !== pack);
      const spot = roomInside(pack, prize);
      if (!spot) return `nobody could pick up the ${prize.item.name}`;
      putInside(pack, prize, spot);
      const other = island.party.find(person => person !== island.selected);
      if (inReach(packOf(other), inside(room)[0] || prize)) return "someone far away could reach in";
    }
    const rooms = island.rooms;
    withRoll(0.999, leaveIsland);
    return pieces.some(piece => rooms.includes(piece.box)) ? "the rooms followed them home" : "";
  }));
  check("Cliffs are only climbed by the steps, and the way back is the same as the way there", () => every(() => {
    for (const { hex } of island.land.values()) for (const next of neighbours(hex)) {
      const [a, b] = [hex, next].map(one => island.land.get(hexKey(one)));
      if (!b) continue;
      if (canStep(a, b) !== canStep(b, a)) return `one way only between ${hex} and ${next}`;
      if (canStep(a, b) && isleLevel(a) !== isleLevel(b) && a.tile[0] !== "u" && b.tile[0] !== "u") return "someone climbed a cliff";
    }
    return "";
  }));
  check("Planks cross a river and stay there, and nobody goes through jungle", () => onNewIslands(() => unseen(() => {
    landOn("Turtleback", "Planks");
    const far = [...island.land.values()].find(({ hex, wild, rock, ravine }) => !wild && !rock && !ravine && routeTo(hex) && bridgesNeeded(routeTo(hex)).length === 1);
    if (!far) return "no river needed a bridge";
    const before = pieces.filter(piece => isNamed(piece, "Planks")).length, wet = bridgesNeeded(routeTo(far.hex))[0];
    if (!go(far.hex)) return "nobody went";
    if (!wet.bridged || !island.isle.tiles[wet.hex[1]][wet.hex[0]].endsWith("=") || pieces.filter(piece => isNamed(piece, "Planks")).length !== before - 1) return "there is no bridge";
    return ![...island.land.values()].some(({ hex, wild }) => wild && routeTo(hex)) || "someone walked into the jungle";
  })));
  check("Farms and animals give food or hops once, and then are gone", () => onNewIslands(() => unseen(() => {
    for (const [name, kind] of [["The Forgotten Isle", "Pig Wallow"], ["The Forgotten Isle", "Hop Field"], ["Broken Crown", "Chicken Run"], ["Hollow Bay", "Goat Hill"]]) {
      landOn(name);
      const field = island.fields.find(one => one.kind.name === kind);
      if (!field || !field.things.length) return `${name} has no ${kind}`;
      go(field.hexes[0]);
      if (!field.crossed || !field.found.length || island.isle.things.some(thing => field.things.includes(thing))) return `${kind} went wrong`;
    }
    return true;
  })));
  check("The crew are drawn, every hex can be pointed at, and clicking twice walks there", () => onNewIslands(() => {
    for (const name of ["Governor\x27s Folly", "The Green Maw", "Old Smoky", "Moonlit Crates"]) {
      landOn(name);
      const open = [...island.land.values()].filter(({ hex }) => routeTo(hex)), missed = open.filter(({ hex }) => { const at = hexAt(...hexCentre(hex)); return !at || hexKey(at) !== hexKey(hex); });
      if (missed.length > open.length * 0.3) return `${name}: ${missed.length} of ${open.length} hexes are hidden`;
      if (open.some(({ hex }) => { const [x, y] = hexCentre(hex); return x < PACK_X + PACK_WIDE + 20 || x > BOARD_W - 10 || y < 10 || y > BOARD_H - 10; })) return `${name} goes off the board`;
      const pointable = []; for (let x = 200; x < BOARD_W; x += 6) for (let y = 4; y < BOARD_H; y += 6) { const at = hexAt(x, y); if (at) pointable.push(hexKey(at)); }
      const lost = [...island.chests, ...island.rooms].filter(({ hex }) => !pointable.includes(hexKey(hex)));
      if (lost.length) return `${name}: nobody could click on ${lost.map(({ item, labels }) => item ? item.name : labels)}`;
      const target = island.chests.find(one => one.labels), [x, y] = hexCentre(target.hex);
      if (hexKey(hexAt(x, y)) !== hexKey(target.hex)) continue;
      pointer("pointerdown", x, y); pointer("pointerup", x, y);
      if (!island.route) return `${name}: the first click showed no way`;
      pointer("pointerdown", x, y); pointer("pointerup", x, y);
      if (!target.open) return `${name}: the second click did nothing`;
    }
    return true;
  }, true));
  check("Islands come up in their own areas, and not again until the rest have", () => onNewIslands(() => unseen(() => {
    sailWith();
    for (const number of AREAS.keys()) {
      area = number;
      islesSeen = [];
      const seen = [], events = EVENTS.filter(event => event.island && event.areas.includes(number + 1));
      for (let i = 0; i < 5; i++) { const event = giveName(pickRandom(events)); seen.push(event.title); if (ISLES.list.find(isle => isle.name === event.title).area !== ISLE_AREAS[number]) return `${event.title} is in the wrong area`; }
      if (repeated(seen).length) return `${repeated(seen)} came up twice`;
    }
    return true;
  })));
  check("In the silent night only the ground by your feet can be seen, or a hex further for each quality of Lamp, and nothing out of sight is named", () => onNewIslands(() => unseen(() => noneOf(ISLES.list.filter(isle => isle.area === "night").flatMap(({ name }) => [0, 1, 2, 3].flatMap(far => {
    landOn(name, ...(far ? ["Lamp"] : []));
    pieces.filter(piece => isNamed(piece, "Lamp")).forEach(lamp => { lamp.quality = far - 1; });
    lookAround();
    const wrong = [...island.land.values()].filter(({ hex, unseen }) => unseen !== (hexDistance(hex, island.places.get(island.selected)) > far && !isLit(hex)));
    if (wrong.length) return [`${name}: ${wrong.length} hexes are wrong with a Lamp of quality ${far}`];
    const told = [...island.land.values()].filter(spot => spot.unseen && isleLabel(spot.hex) !== "Too dark to see");
    return told.length || chestsSeen().some(chest => hexDistance(chest.hex, island.places.get(island.selected)) > far && !isLit(chest.hex)) ? [`${name}: something in the dark is named`] : [];
  }))))));
  check("At night, crates, chests, driftwood, hops, animals and parrots can only be seen where light falls on them", () => onNewIslands(() => {
    const { width, height } = ISLES.sheet, dots = pen => pen.getImageData(0, 0, width, height).data;
    return noneOf(ISLES.list.filter(isle => isle.area === "night").flatMap(({ name }) => {
      landOn(name);
      drawUnlit(0);
      const { lights } = lightsNow(0), lit = dots(litPen), bare = dots(barePen), hidden = island.isle.things.filter(thing => UNLIT.includes(thing.k));
      const shows = hidden.filter(({ x, y }) => { const top = ISLES.top(x, y) - 4; return lights.every(([a, b, far]) => Math.hypot(x - a, (top - b) / 0.62) > far + 2) && lit[4 * (Math.round(top) * width + Math.round(x)) + 3]; });
      if (shows.length) return [`${name}: the ${shows[0].k} is lit with no light near it`];
      // Without a light, the island has to look the same as if they weren't there.
      island.isle.things = island.isle.things.filter(thing => !hidden.includes(thing));
      paintIsle(island.isle, false);
      return dots(barePen).some((n, i) => n !== bare[i]) ? [`${name}: something shows in the dark`] : [];
    }));
  }, true));
  check("Nobody walks through anything in the dark", () => onNewIslands(() => unseen(() => noneOf(ISLES.list.filter(isle => isle.area === "night").flatMap(({ name }) => {
    landOn(name);
    for (let i = 0; i < 25 && island; i++) {
      island.risk = 0;
      const ways = [...island.land.values()].map(spot => routeTo(spot.hex)).filter(Boolean);
      if (!ways.length) break;
      island.route = pickRandom(ways);
      sendCrew();
      const spot = island && island.land.get(hexKey(island.places.get(island.selected)));
      if (spot && (spot.wild || spot.rock || spot.ravine && !spot.bridged)) return [`${name}: someone is standing on ${spot.tile}`];
    }
    return [];
  })))));
  check("The sea, the beach, the rivers and the weather move, and the land doesn't", () => onNewIslands(() => {
    const look = t => { const picture = ISLES.life(t); return picture.getContext("2d").getImageData(0, 0, picture.width, picture.height).data; };
    return noneOf([["Turtleback", "sea", "sand"], ["Gull Bones", "sea", "sand"], ["Broken Teeth", "sea", "sand"]].flatMap(([name, ...moves]) => {
      landOn(name);
      const a = look(3).slice(), b = look(4.5).slice(), again = look(3), moved = {};
      if (again.some((n, i) => n !== a[i])) return [`${name}: a moment doesn't look the same twice`];
      for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 3] !== b[i + 3]) { const { what } = ISLES.under(i / 4 % 600, Math.floor(i / 2400)); moved[what] = (moved[what] || 0) + 1; }
      const still = moves.filter(what => !moved[what]);
      if (still.length) return [`${name}: no movement on the ${still}`];
      return name === "Turtleback" && (moved.grass || moved.rock || moved.sawdust) ? [`${name}: the land moves`] : [];
    }));
  }, true));
  check("Tapping sand, grass, rocks, leaves, wood and water each gives off its own kind of bits", () => onNewIslands(() => {
    landOn("Turtleback");
    openBox = null;
    const box = canvas.getBoundingClientRect(), found = {};
    for (let y = 30; y < 560; y += 6) for (let x = 330; x < 1100; x += 6) {
      const { what, colors } = ISLES.under(x / 2, y / 2);
      if (effects.burstAt(canvas, box.left + x * box.width / BOARD_W, box.top + y * box.height / BOARD_H) !== what) return `${what} at ${x}, ${y} gives the wrong thing`;
      if (colors && (!colors.length || colors.some(color => !/^#[0-9a-f]{6}$/.test(color)))) return `${what} has the colours ${colors}`;
      found[what] = true;
    }
    return noneOf(["sand", "grass", "rock", "leaf", "sawdust", "sea"].filter(what => !found[what]));
  }, true));
  check("There are bits for everything that can be tapped on an island", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;     // there aren't any
    return noneOf(["sand", "grass", "rock", "leaf", "sawdust", "sea", "feathers", "sparks", "smoke", "step"].filter(kind => { const before = effects.busy(); effects.burst(kind, -100, -100, ["#ffffff"]); return effects.busy() - before < 2; }));
  });
  check("30 careful and 30 reckless voyages with the new islands play through to the end", () => onNewIslands(() => unseen(() => {
    for (let i = 0; i < 60; i++) { const answer = playVoyage(i % 2 === 0); if (answer !== true) return answer; }
    return true;
  })));
}

// ---------- SOUNDS ----------
function checkSounds() {
  section = "Sounds";
  // The sounds asked for while something happened, in order.
  const during = action => { const usual = sounds.play, seen = []; sounds.play = kind => { if (kind) seen.push(kind); }; try { action(); } finally { sounds.play = usual; } return seen; };
  const named = name => pieces.find(p => p.item.name === name), free = piece => cells(hold).find(([c, r]) => fits(piece, c, r));
  const middleOf = (piece, [c, r]) => { const [a, b] = cells(piece.shape)[0]; return [HOLD_X + (c + a + 0.5) * CELL, HOLD_Y + (r + b + 0.5) * CELL]; };
  const has = (seen, ...kinds) => kinds.every(kind => seen.includes(kind)) || `heard ${seen.join() || "nothing"}`;
  check("Every sound that can be asked for has a recording", () => noneOf(Object.entries(sounds.kinds).filter(([, [ids, loud]]) => !ids.length || !(loud > 0 && loud <= 1) || ids.some(id => !window.SOUND_FILES[id] && !sounds.ready[id])).map(([kind]) => kind)));
  check("Every item has a sound for picking it up and one for putting it down", () => noneOf(ITEMS.filter(({ name }) => { const piece = makePiece(name); return !sounds.kinds[sounds.liftOf(piece)] || !sounds.kinds[`put ${sounds.madeOf(piece)}`]; }).map(({ name }) => name)));
  check("Moving cargo is heard: picking it up, putting it down, and when it won't fit", () => {
    loadedDock();
    const rope = named("Rope"), spot = free(rope);
    const good = during(() => dragOnto(rope, middleOf(rope, spot)));
    if (good.join() !== "lift cloth,put cloth") return good.join();
    const other = pieces.find(p => p.item.name !== "Rope" && !onDeck(p)), bad = during(() => dragOnto(other, middleOf(other, spot)));
    return bad[bad.length - 1] === "nope" && !bad.some(kind => kind.startsWith("put")) || bad.join();
  });
  check("A tap makes no moving sounds", () => { sailWith("Rope"); const seen = during(() => tap(named("Rope"))); return !seen.length || seen.join(); });
  check("Throwing something away splashes, but a Doubloon jingles and the Parrot just leaves", () => {
    const last = name => { sailWith(name); const seen = during(() => dragOnto(named(name), [SIDE_X + 100, SIDE_Y + 20])); return seen.filter(kind => ["splash", "put coin"].includes(kind)).pop(); };
    return last("Rope") === "splash" && last("Gold Doubloon") === "put coin" && last("Parrot") === undefined;
  });
  check("Boxes open and shut, and a lock clicks", () => {
    sailWith("Food Sack");
    draw();
    const seen = during(() => { tap(named("Food Sack")); tap(named("Food Sack")); });
    if (seen.join() !== "open,close") return seen.join();
    sailWith("Chest", "Lockpick");
    draw();
    return has(during(() => dragOnto(named("Lockpick"), pointOn(named("Chest")))), "lock", "open");
  });
  check("Breaking the hull, mending it, cards and setting off are heard", () => {
    sailWith("Planks");
    const small = during(() => damageHull(["cannonball"])), big = during(() => damageHull(["collision"]));
    if (!small.includes("small break") || !big.includes("big break")) return `${small} and ${big}`;
    const mended = during(() => repair(named("Planks"), broken.slice(0, 1)));
    if (!mended.includes("hammer")) return "no hammer";
    sailWith();
    return has(during(() => visit(quietStop)), "creak", "cards");
  });
  check("The cards are only heard when they are new", () => {
    sailWith("Food Sack");
    draw();
    return !during(() => { tap(named("Food Sack")); tap(named("Food Sack")); draw(); }).includes("cards");
  });
  check("A sea monster roars, and our Cannon is heard when it fires", () => {
    sailWith("Cannon", "Cannonballs");
    return has(during(() => visit(giveName(EVENTS.find(event => event.name === "Sea Creature")))), "roar", "cannon");
  });
  check("Footsteps follow the ground, and sand is silent", () => {
    const usual = ISLES.under, heard = what => { ISLES.under = () => ({ what, colors: [] }); try { return during(() => footstep([300, 300])).join(); } finally { ISLES.under = usual; } };
    const got = ["grass", "rock", "sawdust", "sea", "sand"].map(heard).join("/");
    return got === "grass/rock/wood/wet/" || got;
  });
  check("The volume slider is remembered, goes from silent to loud, and turns the sound back on", () => {
    const keys = ["into-the-mist-sound", "into-the-mist-volume"], kept = keys.map(key => localStorage.getItem(key)), was = [sounds.volume, sounds.muted];
    const loud = [0, 30, 65, 100].map(level => { sounds.turnTo(level); return sounds.loudness(); }), saved = localStorage.getItem(keys[1]);
    sounds.mute(true);
    const quiet = sounds.loudness();
    sounds.turnTo(50);
    const on = !sounds.muted;
    sounds.turnTo(was[0]);
    sounds.mute(was[1]);
    keys.forEach((key, i) => kept[i] === null ? localStorage.removeItem(key) : localStorage.setItem(key, kept[i]));
    return loud[0] === 0 && loud.every((level, i) => !i || level > loud[i - 1]) && loud[3] <= 1 && loud[2] < 0.45 && saved === "100" && quiet === 0 && on || loud.join();
  });
  check("Turning the sound off is remembered, and it makes no noise until it is turned on again", () => {
    const was = sounds.muted, key = "into-the-mist-sound", kept = localStorage.getItem(key);
    sounds.mute(true);
    const off = sounds.muted && localStorage.getItem(key) === "off";
    sounds.mute(false);
    const on = !sounds.muted && localStorage.getItem(key) === "on";
    sounds.mute(was);
    kept === null ? localStorage.removeItem(key) : localStorage.setItem(key, kept);
    return off && on;
  });
}

function checkVoyages() {
  section = "Whole voyages";
  const playMany = careful => {
    for (let i = 0; i < 60; i++) {
      const answer = playVoyage(careful);
      if (answer !== true) return answer;
      // These are the limits in leaderboard-setup.sql.
      const { score, stops, crew, ending } = thisRun;
      if (stops > 500 || score < 0 || score > (stops + 1) * 400 * (1 + 0.4 * stops) || !/^[A-Za-z, ]{1,100}$/.test(crew) || !/^[A-Za-z ]{1,80}$/.test(ending)) return `the online leaderboard would refuse ${JSON.stringify(thisRun)}`;
    }
    return true;
  };
  strayCoin = realCoin;
  crabAboard = realCrab;
  check("60 careful voyages play through to the end", () => playMany(true));
  check("60 reckless voyages play through to the end", () => playMany(false));
}

// ---------- RUN THEM AND SHOW THE RESULTS ----------

function runChecks() {
  section = "Loading the game";
  check("data.js and game.js load without errors", () => !loadErrors ||
    `There is a mistake in ${dataErrors ? "data.js" : "game.js"}, such as a missing comma, bracket or quote mark. ` +
    "To find the line, press F12 on this page and look at the Console tab");
  if (loadErrors) return "The other checks were skipped, because the game can't start.";
  restartRandom();
  canvas.setPointerCapture = () => {};   // the real one only works for a real mouse
  checkData();
  if (results.some(result => result.problem)) return "The game's rules weren't checked, because the lists need fixing first.";
  [checkHold, checkDamage, checkCrew, checkAbilities, checkRecruits, checkScore, checkOnline, checkAreas, checkStrangeThings, checkRelics, checkSailing, checkAdrift, checkTrading, checkPorts, checkIslands, checkPacks, checkDives, checkBoxes, checkStorm, checkParrot, checkCrab, checkLate, checkEffects, checkShine, checkTouches, checkCampfire, checkCards, checkNight, checkIsles, checkSounds, checkVoyages].forEach(run => run());
  reset();
  return "";
}

function showResults(note) {
  const failed = results.filter(result => result.problem).length;
  const summary = document.getElementById("summary");
  summary.textContent = (failed ? `${failed} of ${results.length} checks failed. ` : `All ${results.length} checks passed. `) + note;
  summary.className = failed ? "fail" : "pass";
  const add = (tag, text, className = "") =>
    Object.assign(document.getElementById("results").appendChild(document.createElement(tag)), { textContent: text, className });
  results.forEach((result, i) => {
    if (!i || results[i - 1].section !== result.section) add("h2", result.section);
    add("div", result.problem ? `FAILED: ${result.name}. ${result.problem}` : `Passed: ${result.name}`, result.problem ? "fail" : "pass");
  });
}

showResults(runChecks());
Math.random = realRandom;
