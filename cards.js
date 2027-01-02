// ---------- CARDS: draws the paper, frames and torn edges of the cards you choose from ----------
// Nothing here changes the rules. Each card is drawn on a canvas behind its words, one dot for every 2 units of the board, like the symbols.

// How each kind of card looks. "paper" is the main colour, then a darker and a lighter speck.
const CARD_LOOKS = {
  stop:   { frame: "swirls", paper: ["#ecd7a8", "#e5cd98", "#f3e2b9"], edge: "#c19a62", ink: "#14212b", line: "#b07a2c", shine: "#e0b04a", ring: "#8fb9b4", round: 7 },
  threat: { frame: "swirls", paper: ["#a5382f", "#9a312a", "#b04438"], edge: "#6e1f1d", ink: "#1e0f12", line: "#d98a3a", shine: "#f0b95a", ring: "#35151d", torn: true },
  blue:   { frame: "stars", paper: ["#22404f", "#1d3846", "#294b5b"], edge: "#142a36", ink: "#0c171d", line: "#c48a2b", shine: "#efc95f", ring: "#356a7d", round: 4 },
  crew:   { frame: "band", paper: ["#f3e6c8", "#eddcb7", "#f8efd9"], edge: "#cdb58a", ink: "#14212b", line: "#2d5f73", shine: "#b5c9c2", round: 8 },
  picked: { frame: "band", paper: ["#f5c55a", "#ecb848", "#fad47c"], edge: "#c48a2b", ink: "#14212b", line: "#6d3f16", shine: "#e0a038", round: 8 },
};
// What goes in the corners, drawn for the top left one and flipped for the others. # is the main line colour, and o the shiny one.
const CARD_SWIRL = ["..##########.....", ".#..........##...", "#...#####.....#..", "#..#.....#.....#.", "#.#..###..#......", "#.#.#...#.#......", "#.#.#.#.#.#......", "#.#.#..##.#......", "#.#..#....#......",
  "#..#..####.......", "#...#............", "#....#...........", ".#...............", ".#...............", "..#..............", "...#............."];
const CARD_STAR = ["......o......", "......o......", ".....#o......", "..o..#o...o..", "...o.#o..o...", "....##oo.....", "######ooooooo", "ooooooo######", ".....oo##....", "...o..o#.o...", "..o...o#..o..", "......o#.....", "......o......"];
const CARD_CURL = ["..####..", ".#....#.", "#..##..#", "#.#..#.#", "#.#.##.#", "#..#..#.", ".#......", "..#....."];
const CARD_TIP = [".#.", "#o#", ".#."];
const CARD_SPARK = ["..o..", "..o..", "oo#oo", "..o..", "..o.."];
const CARD_ANCHOR = ["...###...", "...#.#...", "...###...", ".#######.", "....#....", "#...#...#", "##..#..##", ".#######.", "...###..."];

// Numbers from 0 to 1 that look random, but are always the same for the same words, so a card keeps its tears.
function cardRandom(words) {
  let seed = [...words].reduce((n, letter) => Math.imul(n, 31) + letter.charCodeAt(0) | 0, 7);
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let n = Math.imul(seed ^ seed >>> 15, seed | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

// How deep one edge of a card is torn, for every dot along it: ragged all the way, with a few longer rips.
function tornEdge(length, random) {
  const depths = [];
  for (let i = 0, deep = 1; i < length; i++) {
    if (random() < 0.45) deep = Math.max(0, Math.min(3, deep + (random() < 0.5 ? -1 : 1)));
    depths.push(deep);
  }
  for (let rips = Math.round(length / 45) + 1; rips > 0; rips--) {
    const middle = 10 + Math.floor(random() * (length - 20)), deep = 5 + random() * 5, half = 2 + Math.floor(random() * 3);
    for (let i = -half; i <= half; i++) if (depths[middle + i] !== undefined) depths[middle + i] = Math.max(depths[middle + i], Math.round(deep * (1 - Math.abs(i) / (half + 0.6))));
  }
  return depths;
}

// Draw a card of this size in dots. "ring" is the middle and size of the round frame for its symbol, as [across, down, radius], if it has one.
function drawCard(w, h, look, words, ring) {
  const { frame, paper, edge, ink, line, shine, round, torn } = look, random = cardRandom(words);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), pen = canvas.getContext("2d");
  const image = pen.createImageData(w, h), dots = new Uint32Array(image.data.buffer);
  const colours = {}, paint = (x, y, colour) => { dots[y * w + x] = colours[colour] ??= 0xff000000 | parseInt(colour.slice(5, 7) + colour.slice(3, 5) + colour.slice(1, 3), 16); };
  const [top, bottom, left, right] = torn ? [w, w, h, h].map(length => tornEdge(length, random)) : [];
  const bite = [12 + random() * 6, 9 + random() * 5];      // the corner that is missing from a torn card
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    if (torn) return y >= top[x] && h - 1 - y >= bottom[x] && x >= left[y] && w - 1 - x >= right[y] && (w - 1 - x) / bite[0] + (h - 1 - y) / bite[1] > 1 + (x * 7 + y * 3) % 5 * 0.04;
    return Math.hypot(Math.max(round - x - 0.5, x + 0.5 - w + round, 0), Math.max(round - y - 0.5, y + 0.5 - h + round, 0)) <= round;
  };
  // How many dots in from the edge, up to 4.
  const depth = (x, y) => {
    for (let d = 1; d < 4; d++) if (!inside(x + d, y) || !inside(x - d, y) || !inside(x, y + d) || !inside(x, y - d)) return d;
    return 4;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inside(x, y)) continue;
    const deep = depth(x, y), speck = random();
    paint(x, y, deep === 1 ? ink : torn && deep === 2 ? (speck < 0.75 ? "#e9b79a" : "#cf8a72") : torn && deep === 3 && speck < 0.5 || !torn && !inside(x, y + 4) ? edge : paper[speck < 0.05 ? 1 : speck > 0.95 ? 2 : 0]);
  }
  const put = (x, y, colour) => { if (inside(x, y) && depth(x, y) > (torn ? 2 : 1)) paint(x, y, colour); };
  const box = (inset, gap, colour) => {
    for (let x = inset + gap; x < w - inset - gap; x++) { put(x, inset, colour); put(x, h - 1 - inset, colour); }
    for (let y = inset + gap; y < h - inset - gap; y++) { put(inset, y, colour); put(w - 1 - inset, y, colour); }
  };
  const art = (rows, x, y, flipX, flipY) => rows.forEach((row, r) => [...row].forEach((dot, c) => {
    if (dot !== ".") put(flipX ? x + row.length - 1 - c : x + c, flipY ? y + rows.length - 1 - r : y + r, dot === "#" ? line : shine);
  }));
  const corners = (rows, inset) => [0, 1].forEach(flipX => [0, 1].forEach(flipY =>
    art(rows, flipX ? w - inset - rows[0].length : inset, flipY ? h - inset - rows.length : inset, flipX, flipY)));

  if (frame === "trim") { box(2, 4, line); corners(CARD_TIP, 1); }
  else if (frame === "curls") { box(2, 9, line); corners(CARD_CURL, 1); }
  else if (h < 64) { box(4, 6, line); corners(CARD_SPARK, 2); }     // a thin card only has room for a little one
  else if (frame === "swirls") { box(4, 12, line); box(6, 18, shine); corners(CARD_SWIRL, 4); }
  else if (frame === "stars") { const near = look.near || 0; box(5 - near, 13, shine); box(7 - near, 10, line); corners(CARD_STAR, 2 - near); }     // "near" puts it closer to the edge
  else {
    for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
      const [across, down] = [Math.min(x, w - 1 - x) - 4, Math.min(y, h - 1 - y) - 4], deep = Math.min(across, down);
      if (deep < 5) put(x, y, Math.abs((down < 5 ? across : down) % 8 - 4) + Math.abs(deep - 2) <= 1 ? line : shine);
    }
    box(3, 0, line);
    box(9, 0, line);
    if (w > 120) art(CARD_ANCHOR, w - 23, 13);     // on a narrow card it would run into the name
  }
  if (ring) {
    const [x, y, size] = ring;
    for (let b = -size; b <= size; b++) for (let a = -size; a <= size; a++) {
      const far = Math.hypot(a, b);
      if (far <= size + 0.3) put(x + a, y + b, far > size - 1 ? ink : far > size - 3 ? shine : far > size - 4 ? line : look.ring);
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

function cardLook(button) {
  return CARD_LOOKS[button.parentElement.matches(".crew, .port") ? (button.getAttribute("aria-pressed") === "true" ? "picked" : "crew")
    : button.classList.contains("threat") ? "threat" : button.matches(".area, .rest") ? "blue" : "stop"];
}

// Put a freshly drawn card behind a button's words, to fit the size it is now.
function paintCard(button) {
  const dot = document.getElementById("board").clientHeight / 580 * 2, { offsetWidth, offsetHeight } = button;
  if (!offsetWidth || !dot) return;
  const symbol = button.classList.contains("rest") ? null : button.querySelector(".symbol i"), place = symbol && symbol.parentElement;
  const ring = symbol && [(place.offsetLeft + symbol.offsetLeft + symbol.offsetWidth / 2) / dot, (place.offsetTop + symbol.offsetTop + symbol.offsetHeight / 2) / dot, symbol.offsetWidth / dot / 2 + 4].map(Math.round);
  const canvas = drawCard(Math.round(offsetWidth / dot), Math.round(offsetHeight / dot), cardLook(button), button.querySelector("strong").textContent, ring);
  const old = button.querySelector("canvas");
  if (old) old.replaceWith(canvas); else button.append(canvas);
}

// Draw the cards whenever there are new ones, their size changes, or someone is picked.
const cardSizes = new ResizeObserver(changes => changes.forEach(({ target }) => paintCard(target)));
const cardChanges = new MutationObserver(changes => {
  if (changes.some(change => change.type === "childList" && change.target.id === "choices")) {
    cardSizes.disconnect();
    [...document.getElementById("choices").children].forEach(button => cardSizes.observe(button));
  }
  new Set(changes.filter(change => change.type === "attributes").map(change => change.target)).forEach(paintCard);
});
cardChanges.observe(document.getElementById("choices"), { childList: true, subtree: true, attributeFilter: ["aria-pressed"] });
[...document.getElementById("choices").children].forEach(button => cardSizes.observe(button));     // the crew were put there before this file was loaded

// ---------- THE LOGO: big gold letters ----------
// The big letters are shapes, with 1 as their full height. Their widths come first.
const LOGO_LETTERS = {
  M: [1.06, [[0, 0], [0.3, 0], [0.53, 0.46], [0.76, 0], [1.06, 0], [1.06, 0.11], [0.97, 0.16], [0.97, 0.84], [1.06, 0.89], [1.06, 1], [0.66, 1], [0.66, 0.89], [0.74, 0.84], [0.74, 0.4], [0.53, 0.8], [0.32, 0.4], [0.32, 0.84], [0.4, 0.89], [0.4, 1], [0, 1], [0, 0.89], [0.09, 0.84], [0.09, 0.16], [0, 0.11]]],
  I: [0.5, [[0, 0], [0.5, 0], [0.5, 0.11], [0.38, 0.17], [0.38, 0.43], [0.46, 0.5], [0.38, 0.57], [0.38, 0.83], [0.5, 0.89], [0.5, 1], [0, 1], [0, 0.89], [0.12, 0.83], [0.12, 0.57], [0.04, 0.5], [0.12, 0.43], [0.12, 0.17], [0, 0.11]]],
  S: [0.72, [[0.58, 0], [0.7, 0], [0.7, 0.34], [0.58, 0.34], [0.5, 0.2], [0.38, 0.15], [0.28, 0.18], [0.26, 0.26], [0.32, 0.34], [0.56, 0.46], [0.7, 0.58], [0.72, 0.76], [0.64, 0.92], [0.48, 1], [0.3, 1], [0.16, 0.94], [0.13, 1], [0.01, 1], [0.01, 0.64], [0.13, 0.64], [0.21, 0.79], [0.34, 0.86], [0.45, 0.83], [0.48, 0.74], [0.42, 0.66], [0.18, 0.54], [0.04, 0.42], [0.01, 0.25], [0.08, 0.08], [0.22, 0], [0.38, 0], [0.54, 0.06]]],
  T: [0.84, [[0, 0], [0.84, 0], [0.84, 0.34], [0.74, 0.34], [0.68, 0.17], [0.55, 0.17], [0.55, 0.83], [0.67, 0.89], [0.67, 1], [0.17, 1], [0.17, 0.89], [0.29, 0.83], [0.29, 0.17], [0.16, 0.17], [0.1, 0.34], [0, 0.34]]],
};
const LOGO_SMALL = {
  I: ["####", ".##.", ".##.", ".##.", ".##.", ".##.", "####"], N: ["##..##", "###.##", "######", "##.###", "##..##", "##..##", "##..##"],
  T: ["######", "#.##.#", "..##..", "..##..", "..##..", "..##..", ".####."], O: [".####.", "##..##", "##..##", "##..##", "##..##", "##..##", ".####."],
  H: ["##..##", "##..##", "##..##", "######", "##..##", "##..##", "##..##"], E: ["######", "##...#", "##.#..", "####..", "##.#..", "##...#", "######"],
};

let logoPicture = null;     // the logo as it is now, for effects.js to shine a light across

// Draw the logo with its big letters this many dots high. The little ones are twice the size on the title screen.
function drawLogo(tall) {
  const grow = tall > 30 ? 2 : 1, gap = Math.round(tall / 9), edge = grow + 1, small = 7 * grow;
  const wide = [..."MIST"].reduce((n, letter) => n + Math.round(LOGO_LETTERS[letter][0] * tall) + gap, -gap), side = 25 * grow, w = edge * 2 + side + gap * 2 + wide, h = tall + edge * 2;
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), pen = canvas.getContext("2d");
  const left = edge, top = edge;
  pen.fillStyle = "#fff";
  const little = (word, x, y) => [...word].forEach(letter => {
    LOGO_SMALL[letter].forEach((row, r) => [...row].forEach((dot, c) => { if (dot === "#") pen.fillRect(x + c * grow, y + r * grow, grow, grow); }));
    x += (LOGO_SMALL[letter][0].length + 1) * grow;
  });
  const gapDown = Math.floor((tall - small * 2) / 3);
  little("INTO", left, top + gapDown);
  little("THE", left + Math.round(2.5 * grow), top + tall - small - gapDown);
  let x = left + side + gap * 2;
  for (const letter of "MIST") {
    const [width, points] = LOGO_LETTERS[letter];
    pen.beginPath();
    points.forEach(([a, b]) => pen.lineTo(x + a * tall, top + b * tall));
    pen.fill();
    x += Math.round(width * tall) + gap;
  }
  // Only whole dots, then an outline, and bands of gold.
  const image = pen.getImageData(0, 0, w, h), { data } = image, solid = Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] > 120);
  const is = (a, b) => a >= 0 && b >= 0 && a < w && b < h && solid[b * w + a];
  const bands = ["#fff6d6", "#ffe9a8", "#f9d06a", "#eeb23f", "#cf8a2c", "#a8642a"];
  const put = (a, b, colour) => { const i = (b * w + a) * 4; [1, 3, 5].forEach((at, n) => { data[i + n] = parseInt(colour.slice(at, at + 2), 16); }); data[i + 3] = 255; };
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    data[(b * w + a) * 4 + 3] = 0;
    if (is(a, b)) {
      const far = (b - top) / tall * bands.length, step = Math.floor(far), mix = far - step > 0.6 && (a + b) % 2 ? 1 : 0;
      put(a, b, !is(a, b - 1) || !is(a - 1, b) ? "#fffbe8" : !is(a + 1, b) || !is(a, b + 1) ? "#8a4a22" : bands[Math.min(bands.length - 1, step + mix)]);
      continue;
    }
    let near = false;
    for (let d = -edge; d <= edge && !near; d++) for (let c = -edge; c <= edge && !near; c++) near = Math.hypot(c, d) <= edge + 0.3 && is(a + c, b + d);
    if (near) put(a, b, "#0c171d");
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

// ---------- THE REST OF THE PAGE: the top bar, the text box, the crew and the buttons, drawn to match the cards ----------
const PANEL_LOOKS = {
  bar:    { ...CARD_LOOKS.blue, frame: "trim", round: 3 },
  text:   { ...CARD_LOOKS.blue, near: 3 },
  plaque: { ...CARD_LOOKS.stop, frame: "trim", round: 3 },
  button: { ...CARD_LOOKS.blue, frame: "trim", round: 3, paper: ["#2f5768", "#294e5e", "#376478"], edge: "#1a3542" },
  gold:   { ...CARD_LOOKS.picked, frame: "trim", round: 3, line: "#a8682a" },
  crew:   { ...CARD_LOOKS.stop, frame: "curls", round: 5 },
  chosen: { ...CARD_LOOKS.picked, frame: "curls", round: 5, line: "#8d5320" },
};
const panelLook = panel => PANEL_LOOKS[panel.matches("header") ? "bar" : panel.matches("#log, #best, #result") ? "text" : panel.id === "score" ? "plaque"
  : panel.matches("header *") ? "button" : panel.matches("#actions *") ? "gold" : panel.getAttribute("aria-pressed") === "true" ? "chosen" : "crew"];

// These keep their words as they are, so the picture goes in their background.
function paintPanel(panel) {
  const dot = document.getElementById("board").clientHeight / 580 * 2, { offsetWidth, offsetHeight } = panel;
  if (!offsetWidth || !dot) return;
  const [w, h] = [offsetWidth, offsetHeight].map(size => Math.round(size / dot));
  const look = panelLook(panel), small = panel.id === "log" ? w < 200 : h < 64;      // on a phone there is only room for a simple frame
  const canvas = panel.matches("h1") ? drawLogo(document.body.dataset.phase === "crew" ? 40 : 18) : drawCard(w, h, small ? { ...look, frame: "trim" } : look, panel.id || panel.textContent.slice(0, 6));
  if (panel.matches("h1")) logoPicture = canvas;
  panel.style.backgroundImage = `url(${canvas.toDataURL()})`;
}
const panelSizes = new ResizeObserver(changes => changes.forEach(({ target }) => paintPanel(target)));
document.querySelectorAll("header, header h1, #score, header button, summary, #log, #actions button, #best, #result").forEach(panel => panelSizes.observe(panel));
new MutationObserver(changes => {
  changes.forEach(({ type, target, addedNodes }) => type === "childList" ? addedNodes.forEach(tile => tile.nodeType === 1 && tile.matches("#party > *") && panelSizes.observe(tile)) : paintPanel(target));
}).observe(document.getElementById("party"), { childList: true, subtree: true, attributeFilter: ["aria-pressed"] });

// Little pictures for the top bar, each in a round gold frame like the ones on the cards.
const BADGES = {
  Food: [["...####......", "..#mmmm#.....", ".#mllmmm#....", "#mllmmmmm#...", "#mlmmmmmm#...", "#mmmmmmmd#...", "#mmmmmmdd#...", ".#mmmmdd#....", "..##ddd##.##.", "....###bb#bb#", "......#bbbbb#", ".......##bb#.", "........#bbb#", ".........###."], { m: "#b5533a", l: "#e08a5c", d: "#7c3128", b: "#f7ecd2" }],
  Water: [[".....#.....", "....#m#....", "....#m#....", "...#mmm#...", "..#lmmmm#..", ".#lmmmmmm#.", ".#lmmmmmd#.", ".#llmmmmd#.", ".#mlmmmdd#.", "..#mmddd#..", "...#####..."], { m: "#3f9fd0", l: "#c9f0fb", d: "#24679a" }],
  Flood: [["...###......", "..#lll##....", ".#llmmml#...", "#lmm##mml#..", "#mm#..#mm#..", "#mmm##mmmm##", "#mmmmmmmddd#", ".##########."], { m: "#3f9fd0", l: "#e6fafd", d: "#24679a" }],
};
function badge(name) {
  const size = 21, canvas = Object.assign(document.createElement("canvas"), { width: size, height: size, className: "icon" }), pen = canvas.getContext("2d"), [rows, colours] = BADGES[name];
  const dot = (x, y, colour) => { pen.fillStyle = colour; pen.fillRect(x, y, 1, 1); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const far = Math.hypot(x - 10, y - 10);
    if (far <= 10.3) dot(x, y, far > 9.3 ? "#0c171d" : far > 7.9 ? (x + y < 18 ? "#ffe08a" : "#c48a2b") : name === "Food" ? "#8fb9b4" : "#ecd7a8");
  }
  const [left, top] = [Math.round((size - rows[0].length) / 2), Math.round((size - rows.length) / 2)];
  rows.forEach((row, y) => [...row].forEach((mark, x) => { if (mark !== ".") dot(left + x, top + y, mark === "#" ? "#14212b" : colours[mark]); }));
  return canvas;
}
