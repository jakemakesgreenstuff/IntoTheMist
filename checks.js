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

// Use the same "random" numbers every time, so a check doesn't pass one day and fail the next.
const realRandom = Math.random;
function restartRandom() {
  let seed = 12345;
  Math.random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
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
const isSupply = piece => SUPPLIES.includes(piece.item.name);
const squaresIn = piece => cells(piece.shape).length;

// Made-up stops, so these checks don't depend on what is in EVENTS.
const stopWith = outcome => ({ name: "Test stop", text: "", outcomes: [{ chance: 100, text: "Done.", ...outcome }] });
const quietStop = stopWith({});

// Put a loose item in the first place it fits.
function stow(piece) {
  for (let row = 0; row < HOLD.length && piece.col === null; row++) {
    for (let col = 0; col < HOLD[row].length && piece.col === null; col++) {
      if (fits(piece, col, row)) { piece.col = col; piece.row = row; }
    }
  }
}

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
    addCargo(name);
    const piece = pieces[pieces.length - 1];
    stow(piece);
    if (piece.col === null) throw new Error(`no room in the hold for ${name}`);
  });
}

// Set sail with hammocks, one of each supply and the named items. The crew have no favourite item.
function sailWith(...names) {
  loadedDock();
  pieces = pieces.filter(isHammock);
  stowAll();
  carry(...SUPPLIES, ...names);
  crew.forEach(person => { person.likes = "nothing"; });
  setSail();
}

function remove(name) {
  pieces = pieces.filter(p => p.item.name !== name);
}

function pointer(type, x, y) {
  const box = canvas.getBoundingClientRect();
  canvas.dispatchEvent(new PointerEvent(type, { button: 0, pointerId: 1,
    clientX: box.left + x * box.width / canvas.width, clientY: box.top + y * box.height / canvas.height }));
}


// A point inside the first square of an item.
function pointOn(piece) {
  const [x, y] = position(piece);
  const [c, r] = cells(piece.shape)[0];
  return [x + (c + 0.5) * CELL, y + (r + 0.5) * CELL];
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
  const taken = pieces.filter(p => p.col !== null)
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

// ---------- THE CHECKS ----------

function checkData() {
  const itemNames = ITEMS.map(item => item.name);
  const unknown = (names, where) => names.filter(name => !itemNames.includes(name)).map(name => `${where} uses "${name}", which is not in ITEMS`);
  const total = (event, key) => event.outcomes.reduce((sum, o) => sum + o[key], 0);
  const withOutcomes = EVENTS.filter(event => event.outcomes);

  section = "Your lists in data.js";
  check("Every row of the hold is the same length", () => HOLD.every(row => row.length === HOLD[0].length));
  check("Every item has its own name, a colour and a description", () => noneOf([
    ...repeated(itemNames).map(name => `${name} is listed twice`),
    ...ITEMS.filter(item => !item.name || !item.color || !item.text).map(item => `${item.name} is missing something`)]));
  check("Every item's shape is made of equal rows of # and .", () => noneOf(ITEMS.filter(({ shape }) =>
    !shape.join("").includes("#") || shape.some(row => row.length !== shape[0].length || /[^#.]/.test(row)))
    .map(item => `${item.name} has a bad shape`)));
  check("Items with special rules in game.js still exist", () =>
    noneOf(unknown(["Hammock", "Planks", "Hook", "Rope", "Spyglass", "Lamp", "Chest"], "game.js")));
  check("Starting cargo, supplies and favourites are all real items", () => noneOf([
    ...unknown(STARTING_CARGO, "STARTING_CARGO"), ...unknown(SUPPLIES, "SUPPLIES"), ...unknown(CHEST_LOOT, "CHEST_LOOT"),
    ...CREW.flatMap(person => unknown([person.likes], person.name))]));
  check("There is some of every supply on the dock", () =>
    noneOf(SUPPLIES.filter(name => !STARTING_CARGO.includes(name)).map(name => `no ${name} in STARTING_CARGO`)));
  check("There are enough crew to choose from, each with their own name", () =>
    CREW.length >= CREW_SIZE && noneOf(repeated(CREW.map(person => person.name)).map(name => `${name} is listed twice`)));
  check("There are at least three events, each with its own name", () =>
    EVENTS.length >= 3 && noneOf(repeated(EVENTS.map(event => event.name)).map(name => `${name} is listed twice`)));
  check("Every event has outcomes, an island or a trade, and only one of them", () => noneOf(EVENTS
    .filter(event => [event.outcomes, event.island, event.trade].filter(Boolean).length !== 1).map(event => event.name)));
  check("Everything events give, sell or need is a real item", () => noneOf(EVENTS.flatMap(event => unknown([
    ...(event.outcomes || []).flatMap(o => o.finds || []), ...(event.island ? [...event.island.chests.flat(), ...(event.island.hidden || [])] : []),
    ...(event.trade ? [...event.trade.oneOf, ...event.trade.always] : []),
    ...(event.boost ? [...event.boost.needs, ...(event.boost.uses ? [event.boost.uses] : [])] : [])], event.name))));
  check("Chances add up to 100 in every event", () => noneOf([
    ...withOutcomes.filter(event => total(event, "chance") !== 100).map(event => `${event.name} adds up to ${total(event, "chance")}`),
    ...withOutcomes.filter(event => event.boost && total(event, "boosted") !== 100)
      .map(event => `${event.name} adds up to ${total(event, "boosted")} when boosted`)]));
  check("Hunger starts at stop 1 and goes in order", () => HUNGER[0].fromStop === 1 &&
    HUNGER.every((level, i) => level.uses >= 1 && (!i || level.fromStop > HUNGER[i - 1].fromStop)));
  check("Damage is always \"collision\" or \"cannonball\"", () => noneOf(withOutcomes.flatMap(event => event.outcomes
    .flatMap(o => o.damage || []).filter(kind => !["collision", "cannonball"].includes(kind)).map(kind => `${event.name} has "${kind}"`))));
  check("Island settings are sensible", () => noneOf(EVENTS.filter(event => event.island).flatMap(({ name, island: { risk, rocks, chests, ravine } }) => [
    ...(rocks >= 0 && rocks <= 0.4 ? [] : [`${name}: rocks should be from 0 to 0.4, or a map may be impossible to make`]),
    ...(risk >= 0 && risk <= 30 ? [] : [`${name}: risk should be from 0 to 30`]),
    ...(chests.length >= (ravine ? 2 : 1) ? [] : [`${name}: needs more chests`])])));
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
  check("Planks dragged onto damage mend it and are used up", () => {
    sailWith("Planks");
    const planks = pieces.find(p => p.item.name === "Planks");
    const free = outerSquares().find(([c, r]) => !pieceAt(c, r));
    broken = [free];
    dragTo(planks, ...free);
    return broken.length === 0 && !pieces.includes(planks);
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
  check("A healthy lockpicker can open a Chest, and nobody else can", () => {
    sailWith("Chest");
    crew.forEach(person => { person.picksLocks = false; });
    const nobody = lockpicker() === null;
    crew[0].picksLocks = true;
    crew[0].hurt = 1;
    const hurt = lockpicker() === null;
    crew[0].hurt = 0;
    const before = offers;
    draw();
    press("open");
    const loose = pieces.filter(p => p.col === null).length;
    const opened = phase === "stow" && !pieces.some(p => p.item.name === "Chest") && loose >= CHEST_ITEMS[0] && loose <= CHEST_ITEMS[1];
    warned = true;
    setSail();
    return nobody && hurt && opened && phase === "choose" && offers === before;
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
      visit(i < GRACE_STOPS ? quietStop : stopWith({ finds: [name] }));
    }
    stowAll();
    setSail();
    return phase === "choose";
  });
  check("Mood depends on the favourite item and on being hurt", () => {
    sailWith("Planks");
    const [person] = crew;
    const moods = [["Planks", 0], ["Planks", 1], ["nothing", 0], ["nothing", 1]].map(([likes, hurt]) => {
      Object.assign(person, { likes, hurt });
      return moodOf(person);
    });
    return moods.join() === "Happy,Content,Content,Unhappy" || moods.join();
  });
}

function checkSailing() {
  section = "Choosing where to sail";
  check("There are always two different choices, and never where you just were", () => {
    sailWith();
    for (let i = 0; i < 300; i++) {
      const last = EVENTS[i % EVENTS.length];
      SUPPLIES.forEach(name => { missed[name] = 0; });
      nextLeg(last);
      if (offers.length !== 2 || offers[0] === offers[1] || offers.includes(last)) return false;
    }
    return true;
  });
  check("Dangers only show with a Spyglass aboard", () => {
    const shown = (...items) => {
      sailWith(...items);
      return EVENTS.filter(event => !event.trade).map(event => { offers = [event, event]; draw(); return cardNotes()[0]; });
    };
    return shown().every(note => !/\d/.test(note)) && shown("Spyglass").every(note => /\d+%/.test(note));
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
      const count = () => pieces.filter(p => p.item.name === uses && !p.trader).length;
      const quietly = { ...event, outcomes: event.outcomes.map(o => ({ ...o, finds: undefined, damage: undefined })) };
      visit(quietly);
      if (uses && count() !== 0) return `${event.name} did not use up ${uses}`;
    }
    return true;
  });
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

function checkIslands() {
  section = "Islands";
  EVENTS.filter(event => event.island).forEach(({ name, island: settings }) => {
    check(`${name}: every chest can be reached on 150 random maps`, () => {
      for (let i = 0; i < 150; i++) {
        const { land, start, chests } = makeIsland(settings);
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
      island.places.set(person, island.start);
      island.selected = person;
      island.route = routeTo([12, 4]);
      sendCrew();
      if (person.hurt) hurt++;
    }
    const expected = 100 * (1 - 0.98 ** 12), actual = 100 * hurt / tries;
    return Math.abs(expected - actual) < 3 || `expected about ${expected.toFixed(1)}%, got ${actual.toFixed(1)}%`;
  });
  check("Healthy crew get hurt, and recover in time", () => {
    landWith();
    straightIsland();
    const [person] = crew;
    send(person, [12, 4], 0);
    if (!crew.includes(person) || person.hurt !== HURT_STOPS || island.chests[0].open) return false;
    leaveIsland();
    for (let i = 0; i < HURT_STOPS; i++) {
      if (!person.hurt) return `recovered after ${i} stops`;
      SUPPLIES.filter(name => !supply(name)).forEach(name => carry(name));
      visit(quietStop);
    }
    return person.hurt === 0;
  });
  check("Crew who are already hurt can die, and losing everyone ends the run", () => {
    landWith();
    straightIsland();
    const everyone = [...crew];
    for (const [i, person] of everyone.entries()) {
      send(person, [12, 4], 0);
      if (!crew.includes(person)) return "a healthy crew member died";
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
    leaveIsland();
    return phase === "stow" && pieces.filter(p => p.col === null).map(p => p.item.name).join() === SUPPLIES[0];
  });
}

// Play one whole voyage. A careful player rests hurt crew; a reckless one sends anybody.
function playVoyage(careful) {
  loadedDock();
  stowAll();
  setSail();
  if (phase === "dock") setSail();
  while (phase !== "over" && stops < 300) {
    visit(pickRandom(offers));
    if (phase === "island") exploreIsland(careful);
    if (phase === "trade") buySupplies();
    if (phase === "stow") {
      if (lockpicker()) openChest();
      pieces.filter(p => !isFixed(p)).forEach(unstow);
      stowAll();
      setSail();
      if (phase === "stow") setSail();   // sail on after a warning about supplies
    }
    if (!["choose", "over"].includes(phase)) return `stuck at stop ${stops}: ${message()}`;
    if (!holdIsLegal()) return `the hold went wrong at stop ${stops}`;
  }
  return phase === "over" || "the voyage never ended";
}

function exploreIsland(careful) {
  while (phase === "island") {
    if (!island.selected && !careful) island.selected = pickRandom(crew);
    const routes = !island.selected ? [] : chestsSeen().filter(chest => !chest.open).map(chest => routeTo(chest.hex)).filter(Boolean);
    if (!routes.length) { leaveIsland(); return; }
    island.route = routes.sort((a, b) => a.length - b.length)[0];
    sendCrew();
  }
}

function buySupplies() {
  const wanted = pieces.find(p => p.trader && isSupply(p));
  const spare = pieces.filter(p => !p.trader && !isFixed(p) && !isSupply(p));
  if (wanted) {
    while (spare.length && deal().paid < squaresIn(wanted)) unstow(spare.pop());
    stow(wanted);
    if (wanted.col === null || deal().paid < deal().cost) {
      unstow(wanted);
      pieces.filter(p => !p.trader).forEach(stow);
    }
  }
  setSail();
  if (phase === "trade") setSail();      // sail on after a warning about supplies
}

function checkVoyages() {
  section = "Whole voyages";
  const playMany = careful => {
    for (let i = 0; i < 60; i++) {
      const answer = playVoyage(careful);
      if (answer !== true) return answer;
    }
    return true;
  };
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
  [checkHold, checkDamage, checkCrew, checkSailing, checkTrading, checkIslands, checkVoyages].forEach(run => run());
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
