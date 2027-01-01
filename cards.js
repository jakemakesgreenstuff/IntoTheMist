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

  if (h < 64) { box(4, 6, line); corners(CARD_SPARK, 2); }     // a thin card only has room for a little one
  else if (frame === "swirls") { box(4, 12, line); box(6, 18, shine); corners(CARD_SWIRL, 4); }
  else if (frame === "stars") { box(5, 13, shine); box(7, 10, line); corners(CARD_STAR, 2); }
  else {
    for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
      const [across, down] = [Math.min(x, w - 1 - x) - 4, Math.min(y, h - 1 - y) - 4], deep = Math.min(across, down);
      if (deep < 5) put(x, y, Math.abs((down < 5 ? across : down) % 8 - 4) + Math.abs(deep - 2) <= 1 ? line : shine);
    }
    box(3, 0, line);
    box(9, 0, line);
    art(CARD_ANCHOR, w - 23, 13);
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
  return CARD_LOOKS[button.parentElement.classList.contains("crew") ? (button.getAttribute("aria-pressed") === "true" ? "picked" : "crew")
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
