// ---------- WRECKS: paints the sunken ships that are dived on, in the same big dots as the islands (2 units of the board each) ----------
// Nothing here changes the rules. WRECKS.paint(kind, seed) gives back a picture to go behind everything else on a dive.
const WRECKS = (() => {
  const W = 600, H = 290, FLOOR = 269, EDGE = 0x0f1c26, EMPTY = -1;
  let buf = new Int32Array(W * H), seed = 1;
  const hex = s => parseInt(s.slice(1), 16), ramp = (...list) => list.map(hex);
  const hash = (x, y = 0) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1442695041) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const noise = (x, y) => { const a = Math.floor(x), b = Math.floor(y), s = smooth(x - a), t = smooth(y - b); return (hash(a, b) * (1 - s) + hash(a + 1, b) * s) * (1 - t) + (hash(a, b + 1) * (1 - s) + hash(a + 1, b + 1) * s) * t; };
  const mix = (a, b, t) => { const f = s => Math.round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s; return f(16) | f(8) | f(0); };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  // The colour of a ramp at a brightness from 0 to 1, with a dither only close to where one colour meets the next.
  const shade = (colors, light, x, y) => { const v = clamp(light) * (colors.length - 1), i = Math.floor(v), part = v - i; return colors[Math.min(colors.length - 1, i + (part > 0.35 + dither(x, y) * 0.3 ? 1 : 0))]; };

  const layer = () => new Int32Array(W * H).fill(EMPTY);
  const put = (to, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) to[y * W + x] = c; };
  // Lay one layer over the picture, with a dark line round it.
  function lay(from, edge = EDGE) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (from[i] !== EMPTY) buf[i] = from[i];
      else if (edge !== null && (x && from[i - 1] !== EMPTY || x < W - 1 && from[i + 1] !== EMPTY || y && from[i - W] !== EMPTY || y < H - 1 && from[i + W] !== EMPTY)) buf[i] = edge;
    }
  }

  const WOOD = {
    oak: ramp("#2b1d22", "#3f2a27", "#57392c", "#724b33", "#8f623d", "#ad7f4e", "#c99d68"),
    grey: ramp("#232730", "#343b42", "#4b524f", "#656a5d", "#82846e", "#a09e82", "#bdb898"),
    black: ramp("#15151f", "#20222d", "#2e323e", "#3f4550", "#565e66", "#737c7f", "#97a09d"),
    red: ramp("#2c171d", "#461f22", "#642c29", "#843d30", "#a3543a", "#c0744c", "#d99a68"),
  };
  const INSIDE = ramp("#0f0d18", "#17131f", "#201926", "#2c222d", "#3c2d34", "#503b3c"), GOLD = ramp("#5e3c1c", "#8f6224", "#c28c2f", "#e8b94a", "#ffe79a");
  const WEED = [ramp("#12352f", "#1d5140", "#2f7450", "#4f9a5c", "#86bf6a"), ramp("#1a2f3a", "#1f4c50", "#2c6e66", "#4b9580", "#86c2a0"), ramp("#3a2a1c", "#5a4322", "#7d632c", "#a38a3c", "#c9b55c")];
  const CORAL = [ramp("#5a1f3c", "#93304f", "#cf4f63", "#f0847f", "#ffbfa6"), ramp("#5b2a1c", "#9a4420", "#d9702c", "#f5a142", "#ffd983"), ramp("#35235c", "#563a8c", "#8159ba", "#ae86d8", "#dcc0f2"), ramp("#1c4a58", "#2a7480", "#46a5a4", "#82d0bf", "#c8f0d8")];
  const SAND = ramp("#4d4a3f", "#6b6752", "#8f8a6a", "#b3aa7c", "#d9cf9a", "#eee6ba");

  // ---------- PIECES OF SHIP ----------
  // Somewhere on a ship: x along it from its middle, and y down from its deck. "turn" is how far it has tipped over, in degrees.
  const frame = ({ x, y, turn = 0 }) => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); return { out: (a, b) => [x + a * c - b * s, y + a * s + b * c], into: (X, Y) => [(X - x) * c + (Y - y) * s, -(X - x) * s + (Y - y) * c] }; };

  // A spar or a mast: round, so light on one side and dark on the other, with iron bands and a broken end.
  function spar(to, [x0, y0], [x1, y1], w0, w1, wood, { bands = 0, snapped = false } = {}) {
    const far = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / far, dy = (y1 - y0) / far, lit = Math.abs(dy) > Math.abs(dx) ? 1 : -1;
    for (let y = Math.floor(Math.min(y0, y1) - w0); y <= Math.max(y0, y1) + w0; y++) for (let x = Math.floor(Math.min(x0, x1) - w0); x <= Math.max(x0, x1) + w0; x++) {
      const a = (x - x0) * dx + (y - y0) * dy, side = ((x - x0) * -dy + (y - y0) * dx) * (Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 1 : -1) : (dx < 0 ? -1 : 1)), wide = w0 + (w1 - w0) * a / far;
      const end = snapped ? far - hash(Math.round(side * 1.3) + 40, 9) * w0 * 2.6 : far;
      if (a < 0 || a > end || Math.abs(side) > wide / 2) continue;
      const t = side / wide + 0.5, grain = noise(a / 9, side * 1.4 + 30);
      let light = 0.86 - t * 0.72 + (grain - 0.5) * 0.3;
      if (bands && Math.round(a) % bands < 2) light = light * 0.5;
      put(to, x, y, shade(wood, light, x, y));
    }
  }
  const rope = (to, [x0, y0], [x1, y1], sag = 0, color = 0x8a7a58) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) { const t = i / n; put(to, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t), i % 4 < 2 ? color : mix(color, 0, 0.28)); } };

  // A rag of sail hanging from a yard, full of holes and longer in some places than others.
  function sail(to, [x0, y0], [x1, y1], long, colors, { stripes = null, salt = 0, mark = false } = {}) {
    const wide = Math.hypot(x1 - x0, y1 - y0);
    for (let a = 0; a <= wide; a += 0.5) {
      const t = a / wide, x = x0 + (x1 - x0) * t, top = y0 + (y1 - y0) * t, tear = noise(a / 7 + salt, 3), deep = long * (0.3 + 0.95 * Math.pow(tear, 1.1)) * (0.75 + 0.25 * Math.sin(t * Math.PI));
      for (let d = 0; d < deep; d++) {
        const fold = Math.sin(a / 6.5 + d / 17 + salt) * 0.5 + 0.5, hole = noise(a / 6 + 80 + salt, d / 6) > 0.76 && d > 5;
        if (hole) continue;
        const light = 0.42 + fold * 0.5 - d / long * 0.22 + (noise(a / 2, d / 9 + salt) - 0.5) * 0.14, X = x + Math.sin(d / 11 + salt) * d / 14, Y = top + d;
        const list = stripes && Math.floor(a / 11) % 2 ? stripes : colors, skull = mark && Math.hypot((a - wide / 2) / 8, (d - long * 0.34) / 7) < 1;
        put(to, X, Y, skull ? shade(SAILCLOTH.dark, light, X, Y) : shade(list, light, X | 0, Y | 0));
      }
    }
  }
  const SAILCLOTH = { pale: ramp("#4c5d5c", "#6d8079", "#93a596", "#b9c6ad", "#dce0c4"), red: ramp("#4a1c26", "#73272d", "#9d3a35", "#c05a48", "#d98468"), dark: ramp("#14161f", "#222632", "#333a47", "#4a5360", "#66717c"), blue: ramp("#1b2c44", "#27435f", "#3a6280", "#5a879f", "#8cb2bb") };

  // The side of a ship. "top" and "low" are where it begins and ends at each place along it, and "holes" are where you can see in.
  // "from" and "to" can cut it short, which leaves the planks broken off at different lengths.
  function hull(to, ship) {
    const { at, long, top, low, wood, holes = [], decks = [], stripe, clean, ports = [], from = -Infinity, upTo = Infinity, trim, lights = [], windows = [] } = ship, half = long / 2, place = frame(at), PLANK = 5;
    const open = (x, y) => {
      const row = Math.floor((y - top(x) * 0.35) / PLANK), ragged = (hash(row, 77) - 0.5) * 20;
      return holes.some(([hx, hy, rx, ry]) => ((x + ragged - hx) / rx) ** 2 + ((Math.floor(y / PLANK) * PLANK + 2 - hy) / ry) ** 2 < 1);
    };
    const solid = (x, y) => { if (x < -half || x > half || y < top(x) || y > low(x)) return false; const row = Math.floor((y - top(x) * 0.35) / PLANK), jag = (hash(row, 5) - 0.5) * 26; return x > from + jag && x < upTo + jag; };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const [x, y] = place.into(X, Y);
      if (!solid(x, y)) continue;
      const t = top(x), b = low(x), deep = (y - t) / (b - t);
      if (open(x, y) && y > t + 7 && y < b - 6) {
        // Inside: the far side of the hull in the dark, with its ribs, and the decks.
        const rib = ((x + 400) % 21) / 21, wall = (y + 200) % 7 < 1;
        let light = 0.24 + (noise(x / 14, y / 10 + 60) - 0.5) * 0.28 - deep * 0.1;
        if (wall) light -= 0.14;
        if (rib < 0.24) light = 0.66 - rib * 1.6;
        let color = shade(INSIDE, light, X, Y);
        // Shadow under whatever is above.
        for (let k = 1; k < 7; k++) if (!open(x, y - k) || y - k <= t + 7) { color = mix(color, INSIDE[0], 0.75 - k * 0.1); break; }
        for (const [dy, x0, x1] of decks) {
          const d = y - dy, j = (hash(dy, x > (x0 + x1) / 2 ? 3 : 4) - 0.5) * 10;
          if (x < x0 + j || x > x1 + j || noise(x / 13 + dy, 7) > 0.8) continue;
          if (d >= 0 && d < 5) color = d < 1 ? shade(wood, 0.92, X, Y) : d < 3 ? shade(wood, (Math.floor(x + 300) % 17 < 1 ? 0.2 : 0.62) + (hash(Math.floor((x + 300) / 17), dy) - 0.5) * 0.22, X, Y) : shade(wood, 0.16, X, Y);
          else if (d >= 5 && d < 9) color = mix(color, INSIDE[0], 0.6 - (d - 5) * 0.12);
        }
        for (const [lx, ly, tone = 0xffc861] of lights) { const far = Math.hypot(x - lx, (y - ly) * 1.1); if (far < 30) { const g = (1 - far / 30) ** 1.5 * 0.62; color = mix(color, tone, Math.floor(g * 6 + dither(X, Y)) / 6); } }
        // A lantern hangs in the middle of each light.
        for (const [lx, ly, tone = 0xffc861] of lights) { const a = Math.abs(x - lx), d = y - ly; if (d > -5.5 && d < 5 && a < 3.5) color = d < -3 ? (a < 1.5 ? WOOD.black[5] : color) : d < -2 || d > 3 ? WOOD.black[4] : a < 1 ? 0xfff3c4 : a < 2.5 ? tone : WOOD.black[3]; }
        put(to, X, Y, color);
        continue;
      }
      // Outside: planks that follow the line of the deck, each a little different, with gaps, nails and worn patches.
      const row = Math.floor((y - t * 0.35) / PLANK), inPlank = (y - t * 0.35) - row * PLANK, length = 34 + hash(row, 1) * 22, along = x + 500 + hash(row, 2) * 60, board = Math.floor(along / length), joint = along % length;
      let light = 0.6 + (hash(board, row) - 0.5) * 0.26 - deep * 0.3 + (noise(x / 5, y * 0.9) - 0.5) * 0.16;
      if (inPlank < 1) light += 0.15;
      if (inPlank >= PLANK - 1) light -= 0.34;
      if (joint < 1) light -= 0.3;
      else if (joint < 3 && joint >= 2 && inPlank >= 2 && inPlank < 3) light -= 0.24;
      // Round at both ends.
      light -= clamp((Math.abs(x) - half * 0.72) / (half * 0.28)) ** 2 * 0.2 * (x > 0 ? 1.3 : 0.3);
      let list = wood;
      if (stripe && y - t > stripe.y && y - t < stripe.y + stripe.high) { list = stripe.colors; light += 0.1; }
      if (trim && (y - t < 4 || trim.wales.some(w => y - t >= w && y - t < w + 3))) { list = y - t < 4 && trim.gold ? GOLD : wood; light = (y - t < 1 || trim.wales.some(w => Math.floor(y - t - w) === 0)) ? 0.95 : trim.gold && y - t < 4 ? 0.5 + (Math.floor(x + 400) % 8 < 2 ? 0.25 : 0) : 0.34; }
      let color = shade(list, light, X, Y);
      // Lighter, splintered wood round a hole.
      if (open(x + 1.5, y) || open(x - 1.5, y)) color = shade(wood, 1, X, Y); else if (open(x, y + 1.5)) color = shade(wood, 0.12, X, Y);
      for (const [px, py, what] of ports) {
        const a = Math.abs(x - px), d = y - py;
        if (a < 8 && Math.abs(d) < 7) color = a < 6 && Math.abs(d) < 5 ? (d < -2 ? INSIDE[0] : INSIDE[1]) : shade(what === "red" ? SAILCLOTH.red : wood, d < -5 ? 0.9 : 0.5, X, Y);
        if (what && what !== "red" && a < 8 && d >= -12 && d < -6) color = shade(wood, d < -11 ? 0.95 : 0.7, X, Y);     // its lid, propped open
      }
      for (const [wx, wy, ww, wh, tone = 0xffd873] of windows) {
        const a = x - wx, d = y - wy;
        if (a < -2 || d < -2 || a > ww + 2 || d > wh + 2) continue;
        const bar = a < 0 || d < 0 || a > ww || d > wh || Math.floor(a) % 6 === 5 || Math.floor(d) % 7 === 6;
        color = bar ? shade(GOLD, a < 0 || d < 0 ? 0.85 : 0.35, X, Y) : hash(Math.floor(a / 6) + wx, Math.floor(d / 7)) < 0.25 ? INSIDE[1] : mix(tone, 0xfff6cf, hash(Math.floor(a / 2), Math.floor(d / 2)) > 0.7 ? 0.6 : 0);
      }
      // Green growth and barnacles, thickest low down.
      const moss = noise(x / 11 + 9, y / 8) + deep * 0.28;
      if (!clean && moss > 0.86 + dither(X, Y) * 0.12) color = shade(WEED[0], 0.25 + light * 0.7, X, Y);
      const bx = Math.floor((X + 1) / 3), by = Math.floor((Y + 1) / 3);
      if (!clean && noise(x / 9 + 50, y / 9) + deep * 0.3 > 0.94 && hash(bx, by + 900) > 0.45) color = (X + 1) % 3 === 1 && (Y + 1) % 3 === 1 ? 0x4b4f52 : hash(bx, by) > 0.5 ? 0xc9c8b2 : 0x9d9f95;
      put(to, X, Y, color);
    }
    return place;
  }

  // A rail with posts along the top of a ship, missing in places.
  function rail(to, { at, top, wood }, x0, x1, tall = 9) {
    const place = frame(at);
    for (let x = x0; x <= x1; x += 0.5) {
      const gone = noise(x / 17 + 200, 4) > 0.68;
      if (gone) continue;
      for (let d = 0; d < tall; d++) if (d > tall - 3 || Math.floor(x + 400) % 7 < 2) put(to, ...place.out(x, top(x) - d), shade(wood, d === tall - 1 ? 0.95 : Math.floor(x + 400) % 7 === 0 ? 0.75 : 0.45, x | 0, d));
    }
  }

  // ---------- LIVING THINGS, AND WHAT LIES ABOUT ----------
  function weed(to, x, y, tall, kind, salt) {
    for (let d = 0; d < tall; d++) {
      const sway = Math.sin(d / 9 + salt) * (1 + d / 12), wide = d > tall - 4 ? 1 : 2, leaf = d % 5 === 0 && d > 3 && d < tall - 3;
      for (let k = 0; k < wide; k++) put(to, x + sway + k, y - d, shade(WEED[kind], 0.25 + d / tall * 0.6 - k * 0.22, x | 0, d));
      if (leaf) { const way = d % 10 ? 1 : -1; for (let k = 1; k < 4; k++) put(to, x + sway + (way > 0 ? 1 : 0) + way * k, y - d - k * 0.6, shade(WEED[kind], 0.5 + d / tall * 0.5, x | 0, d)); }
    }
  }
  // Weed hanging down from an edge.
  function hang(to, x, y, long, kind) { for (let d = 0; d < long; d++) { const s = Math.round(Math.sin(d / 5 + x) * 1.1); put(to, x + s, y + d, shade(WEED[kind], 0.75 - d / long * 0.55, x | 0, d)); if (d < long * 0.6) put(to, x + s + 1, y + d, shade(WEED[kind], 0.4 - d / long * 0.3, x | 0, d)); } }
  function branch(to, x, y, angle, long, colors, wide) {
    for (let d = 0; d < long; d++) { const X = x + Math.cos(angle) * d, Y = y + Math.sin(angle) * d; for (let k = 0; k < wide; k++) put(to, X + k, Y, shade(colors, 0.35 + (1 - k / wide) * 0.4 + (d / long) * 0.15, X | 0, Y | 0)); }
    const X = x + Math.cos(angle) * long, Y = y + Math.sin(angle) * long;
    if (long < 5) { put(to, X, Y, colors[4]); return; }
    const n = Math.round(x * 7 + y * 3), spread = 0.35 + hash(n, 1) * 0.35;
    branch(to, X, Y, angle - spread, long * (0.62 + hash(n, 2) * 0.2), colors, Math.max(1, wide - 1));
    branch(to, X, Y, angle + spread, long * (0.62 + hash(n, 3) * 0.2), colors, Math.max(1, wide - 1));
  }
  const fan = (to, x, y, size, kind) => branch(to, x, y, -Math.PI / 2, size, CORAL[kind], 3);
  function brain(to, x, y, r, kind) { for (let a = -r; a <= r; a++) for (let b = -r; b <= 0; b++) { const far = Math.hypot(a, b * 1.25) / r; if (far > 1) continue; const groove = noise((x + a) / 2.6, (y + b) / 2.6 + Math.sin(a / 2)) > 0.56; put(to, x + a, y + b, shade(CORAL[kind], 0.85 - far * 0.35 - (a / r) * 0.22 + b / r * -0.12 - (groove ? 0.3 : 0), x + a, y + b)); } }
  function tubes(to, x, y, kind, many) { for (let i = 0; i < many; i++) { const X = x + i * 6 - many * 3, tall = 9 + hash(X, 4) * 15; for (let d = 0; d < tall; d++) for (let k = 0; k < 5; k++) put(to, X + k + Math.round(Math.sin(d / 9 + i)), y - d, shade(CORAL[kind], d > tall - 2 && k > 0 && k < 4 ? 0 : 0.8 - k * 0.16, X + k, y - d)); } }
  function star(to, x, y, kind) { ["..o..", "ooooo", ".ooo.", "oo.oo"].forEach((row, b) => [...row].forEach((c, a) => c === "o" && put(to, x + a, y + b, CORAL[kind][a + b < 4 ? 3 : 2]))); }
  function rock(to, x, y, wide, tall) { for (let a = -wide; a <= wide; a++) { const top = tall * Math.sqrt(1 - (a / wide) ** 2) * (0.72 + 0.4 * noise((x + a) / 6, 5)); for (let d = 0; d < top; d++) { const light = 0.3 + d / tall * 0.5 - a / wide * 0.24 + (noise((x + a) / 4, d / 3) - 0.5) * 0.4; put(to, x + a, y - d, d > top - 2 && noise((x + a) / 5, 8) > 0.45 ? shade(WEED[0], 0.75, x + a, d) : shade(ROCK, light, x + a, y - d)); } } }
  const ROCK = ramp("#1f2b33", "#31414a", "#475a62", "#63777b", "#879a98", "#afbdb3");
  function gun(to, x, y, turn) { const a = turn * Math.PI / 180, end = [x + Math.cos(a) * 28, y + Math.sin(a) * 28]; spar(to, [x, y], end, 9, 6, WOOD.black); spar(to, [x + Math.cos(a) * 25, y + Math.sin(a) * 25], end, 9, 9, WOOD.black); spar(to, [x, y], [x + Math.cos(a) * 3, y + Math.sin(a) * 3], 11, 11, WOOD.black); }
  function anchor(to, x, y, tall) { spar(to, [x, y], [x + 7, y - tall], 4, 3, WOOD.black); spar(to, [x - 4, y - tall + 7], [x + 17, y - tall + 11], 3, 3, WOOD.oak); for (let a = -1.25; a <= 1.25; a += 0.04) for (let k = 0; k < 3; k++) put(to, x + Math.sin(a) * (14 - k), y - 11 + Math.cos(a) * (14 - k), WOOD.black[4 - k]); for (let a = 0; a < 6.3; a += 0.3) put(to, x + 8 + Math.cos(a) * 3, y - tall - 3 + Math.sin(a) * 3, WOOD.black[5]); }
  function jar(to, x, y) { const wide = [2, 2, 3, 2, 3, 5, 6, 6, 6, 6, 5, 5, 4, 3, 2]; wide.forEach((w, d) => { for (let k = -w; k <= w; k++) put(to, x + k, y - wide.length + d, shade(WOOD.red, 0.9 - (k + w) / (2 * w) * 0.6, x + k, d)); }); }
  const coins = (to, x, y, many) => { for (let i = 0; i < many; i++) { const X = x + Math.round((hash(i, x) - 0.5) * 26), Y = y - Math.round(hash(i, x + 1) * 5 * (1 - Math.abs(X - x) / 14)); put(to, X, Y, GOLD[4]); put(to, X + 1, Y, GOLD[3]); put(to, X, Y + 1, GOLD[2]); put(to, X + 1, Y + 1, GOLD[1]); } };
  const plank = (to, x, y, long, turn, wood) => { const a = turn * Math.PI / 180; spar(to, [x, y], [x + Math.cos(a) * long, y + Math.sin(a) * long], 4, 4, wood, { snapped: true }); };

  // Sand heaped up against whatever lies in it: "heaps" are [middle, half its width, how high].
  function sand(heaps, from = 60, upTo = 540) {
    const to = layer();
    for (let x = from; x < upTo; x++) {
      const side = clamp(Math.min(x - from, upTo - x) / 40), rise = heaps.reduce((most, [m, w, h]) => Math.max(most, Math.abs(x - m) < w ? h * (0.5 + 0.5 * Math.cos((x - m) / w * Math.PI)) : 0), 0) + side * (noise(x / 15, 6) * 3);
      if (rise < 1) continue;
      const top = Math.round(FLOOR + 2 - rise);
      for (let y = top; y < H; y++) { const d = y - top, ripple = Math.sin((x + Math.sin(y / 3) * 6) / 7 + y * 1.1) > 0.72; put(to, x, y, d < 1 ? SAND[5] : d < 2 ? SAND[4] : d < 5 ? SAND[3] : y > FLOOR + 6 || d > 14 ? (hash(x, y) > 0.985 ? SAND[1] : SAND[2]) : ripple ? SAND[3] : hash(x, y) > 0.97 ? SAND[1] : SAND[2]); }
    }
    lay(to, null);
  }

  // ---------- THE WRECKS ----------
  const bowed = (half, deep, bow = 0.34, stern = 0.16) => x => { const t = x < 0 ? clamp((-x - half * (1 - bow * 2)) / (half * bow * 2)) : clamp((x - half * (1 - stern * 2)) / (half * stern * 2)); return deep * Math.sqrt(Math.max(0, 1 - t ** 2.4)) ; };
  const garden = (to, spots) => spots.forEach(([kind, x, y, size, tone]) => ({ weed: () => weed(to, x, y, size, tone, x), fan: () => fan(to, x, y, size, tone), brain: () => brain(to, x, y, size, tone), tubes: () => tubes(to, x, y, tone, size), rock: () => rock(to, x, y, size, tone), star: () => star(to, x, y, tone), jar: () => jar(to, x, y), coins: () => coins(to, x, y, size), anchor: () => anchor(to, x, y, size), gun: () => gun(to, x, y, size), plank: () => plank(to, x, y, size, tone, WOOD.oak) })[kind]());

  const KINDS = {
    // A treasure galleon that went down whole: tall at the stern, with a gilded gallery.
    galleon() {
      const top = x => x < -96 ? -10 - (-96 - x) * 0.2 : x > 104 ? -44 - (x - 104) * 0.1 : x > 58 ? -22 : 0, low = bowed(162, 92), ship = { at: { x: 300, y: 160, turn: -2 }, long: 324, top, low, wood: WOOD.oak, trim: { gold: true, wales: [22, 46] },
        holes: [[-72, 42, 66, 37], [26, 40, 54, 38], [84, 44, 34, 30]], decks: [[26, -140, 128], [53, -130, 124], [80, -110, 110]], lights: [[-98, 36], [30, 62], [88, 34]], windows: [[116, -34, 30, 13], [122, -8, 24, 13]], ports: [[-116, 14, true], [132, 26, true]] };
      const back = layer(), p = frame(ship.at);
      spar(back, p.out(-34, 20), p.out(-37, -106), 9, 6, WOOD.oak, { bands: 26 });
      spar(back, p.out(50, 0), p.out(54, -62), 8, 7, WOOD.oak, { bands: 22, snapped: true });
      spar(back, p.out(-160, 2), p.out(-196, -30), 7, 4, WOOD.oak, { snapped: true });
      spar(back, p.out(-88, -56), p.out(18, -63), 5, 4, WOOD.oak);
      const cloth = layer();
      sail(cloth, p.out(-84, -53), p.out(-42, -56), 46, SAILCLOTH.pale, { salt: 3 }); sail(cloth, p.out(-31, -57), p.out(15, -60), 40, SAILCLOTH.pale, { salt: 11 });
      lay(back); lay(cloth);
      const nest = layer(); for (let d = 0; d < 11; d++) for (let a = -13 + d * 0.3; a <= 13 - d * 0.3; a++) put(nest, ...p.out(-36 + a, -84 + d), shade(WOOD.oak, d < 2 ? 0.95 : Math.floor(a + 60) % 5 ? 0.66 - (a + 13) / 60 : 0.25, a | 0, d)); lay(nest);
      const lines = layer(); rope(lines, p.out(-37, -96), p.out(-130, -14), 6); rope(lines, p.out(-37, -96), p.out(52, -50), 9); for (let i = 0; i < 4; i++) rope(lines, p.out(-37, -72), p.out(-4 + i * 7, 0)); for (let i = 1; i < 6; i++) rope(lines, p.out(-37 + i * 6, -72 + i * 13), p.out(-37 + i * 9.6, -72 + i * 13)); lay(lines, null);
      const side = layer(); rail(side, ship, -92, 54); rail(side, ship, 60, 102); rail(side, ship, 108, 160, 7); hull(side, ship); lay(side);
      const grown = layer(); [-120, -58, 2, 44, 76, 118, 146].forEach((x, i) => { const [a, b] = p.out(x, top(x) + 5); hang(grown, a, b, 10 + hash(i, 3) * 16, i % 2); }); fan(grown, ...p.out(-110, -11), 8, 0); brain(grown, ...p.out(70, -21), 7, 1); lay(grown);
      const before = layer(); garden(before, [["rock", 92, 272, 15, 22], ["fan", 118, 270, 11, 0], ["tubes", 482, 268, 4, 2], ["brain", 514, 270, 13, 1], ["gun", 424, 262, 8]]); lay(before);
      sand([[300, 190, 21], [150, 70, 10], [450, 70, 12]], 70, 540);
      const front = layer(); garden(front, [["weed", 74, 272, 44, 0], ["weed", 82, 274, 30, 0], ["weed", 176, 268, 30, 1], ["weed", 184, 270, 20, 1], ["fan", 408, 268, 9, 2], ["weed", 498, 274, 52, 0], ["weed", 508, 276, 34, 0], ["jar", 220, 274], ["coins", 262, 274, 26], ["star", 350, 272, 0, 1], ["plank", 128, 276, 34, -12]]); lay(front);
    },
    // Broken in half, with her cargo spilled between.
    broken() {
      const back = layer(), topA = x => x < -40 ? -8 - (-40 - x) * 0.24 : 0, topB = x => x > 46 ? -38 : x > 6 ? -18 : 0;
      const fore = { at: { x: 196, y: 166, turn: 9 }, long: 236, top: topA, low: bowed(118, 84, 0.4, 0.01), upTo: 74, wood: WOOD.red, trim: { wales: [20, 42] }, stripe: { y: 5, high: 9, colors: SAILCLOTH.pale }, holes: [[44, 42, 62, 38], [-34, 44, 30, 26]], decks: [[24, -90, 100], [52, -80, 100]], lights: [[-22, 36]], ports: [[-66, 14, "red"]] };
      const aft = { at: { x: 418, y: 158, turn: -8 }, long: 190, top: topB, low: bowed(95, 90, 0.01, 0.24), from: -66, wood: WOOD.red, trim: { gold: true, wales: [20, 42] }, stripe: { y: 5, high: 9, colors: SAILCLOTH.pale }, holes: [[-38, 42, 62, 40], [44, 34, 22, 22]], decks: [[24, -100, 70], [52, -100, 60], [78, -90, 40]], lights: [[30, 32], [-30, 70]], windows: [[56, -28, 24, 13]], ports: [[78, 14, "red"]] };
      const a = frame(fore.at), b = frame(aft.at);
      spar(back, a.out(6, 10), a.out(20, -104), 8, 5, WOOD.oak, { bands: 24 }); spar(back, a.out(-28, -64), a.out(66, -50), 5, 4, WOOD.oak); spar(back, a.out(-116, -18), a.out(-150, -40), 6, 4, WOOD.oak, { snapped: true });
      spar(back, b.out(4, 0), [470, 92], 8, 7, WOOD.oak, { snapped: true }); spar(back, [470, 90], [520, 262], 7, 5, WOOD.oak, { bands: 30 });
      lay(back); const cloth = layer(); sail(cloth, a.out(-26, -62), a.out(62, -48), 46, SAILCLOTH.pale, { stripes: SAILCLOTH.red, salt: 5 }); sail(cloth, [478, 122], [506, 216], 24, SAILCLOTH.pale, { salt: 8, stripes: SAILCLOTH.red }); lay(cloth);
      const one = layer(); rail(one, fore, -36, 60); hull(one, fore); lay(one); const two = layer(); rail(two, aft, -60, 4); rail(two, aft, 50, 92, 7); hull(two, aft); lay(two);
      const grown = layer(); [-80, -30, 20, 56].forEach((x, i) => hang(grown, ...a.out(x, topA(x) + 5), 9 + hash(i, 5) * 14, 1)); [-44, 20, 60, 86].forEach((x, i) => hang(grown, ...b.out(x, topB(x) + 5), 10 + hash(i, 6) * 15, 0)); lay(grown);
      const before = layer(); garden(before, [["brain", 92, 272, 16, 2], ["fan", 548, 270, 12, 1], ["gun", 296, 268, -18], ["plank", 290, 240, 42, 24], ["plank", 326, 266, 40, -28]]); lay(before);
      sand([[190, 130, 19], [420, 120, 20], [306, 60, 12]], 60, 566);
      const front = layer(); garden(front, [["jar", 312, 272], ["jar", 326, 276], ["coins", 340, 273, 30], ["weed", 70, 276, 40, 1], ["weed", 120, 274, 24, 1], ["tubes", 244, 273, 3, 0], ["weed", 532, 276, 46, 0], ["weed", 540, 276, 28, 0], ["star", 276, 276, 0, 0], ["anchor", 150, 274, 34], ["fan", 458, 272, 8, 3]]); lay(front);
    },
    // So old that only her bones are left, and the reef has moved in.
    bones() {
      const wood = WOOD.grey, at = { x: 300, y: 172, turn: 2 }, p = frame(at), curve = (x, k) => { const t = Math.abs(x) / 166; return [x + (x < 0 ? -1 : 1) * k * 7 * t, 79 - 88 * k * (1 + 0.25 * t * t)]; };
      const ribs = (to, shift, dim, list) => { for (let x = -150 + shift; x <= 152; x += 25) { const tall = (0.66 + hash(x, 12) * 0.42) * (dim ? 1.02 : 0.92); let last = curve(x, 0); for (let k = 0.05; k <= tall; k += 0.05) { const next = curve(x, k), belly = Math.sin(Math.min(1, k) * Math.PI) * (dim ? 4 : -7); const now = [next[0] + belly, next[1]]; spar(to, p.out(...last), p.out(...now), 7 - k * 2, 7 - k * 2, list); last = now; } } };
      const far = layer(); ribs(far, 12, true, ramp("#16202a", "#1f2c35", "#2a3a42", "#364950", "#455a5e", "#566c6d")); for (const y of [4, 30, 54]) spar(far, p.out(-140, y - 4), p.out(140, y), 4, 4, ramp("#16202a", "#1f2c35", "#2a3a42", "#364950", "#455a5e")); lay(far);
      const mast = layer(); spar(mast, p.out(-24, 72), p.out(-40, -100), 10, 6, wood, { snapped: true, bands: 30 }); spar(mast, p.out(-84, -50), p.out(30, -66), 5, 4, wood, { snapped: true }); spar(mast, p.out(84, 70), p.out(92, -14), 9, 8, wood, { snapped: true }); lay(mast);
      const rag = layer(); sail(rag, p.out(-80, -47), p.out(-44, -52), 30, WEED[1], { salt: 2 }); sail(rag, p.out(-30, -55), p.out(24, -62), 26, WEED[1], { salt: 14 }); lay(rag);
      const near = layer(); for (const [x0, x1, y] of [[-150, -76, 46], [-60, 40, 52], [64, 148, 42], [-148, -96, 56], [20, 140, 62], [-130, -20, 66], [-40, 120, 72]]) spar(near, p.out(x0, y), p.out(x1, y + 1), 6, 6, wood, { snapped: true });
      spar(near, p.out(-172, 76), p.out(170, 78), 9, 9, wood, { bands: 34 }); let last = [-166, 76]; for (const q of [[-184, 56], [-194, 30], [-198, 0], [-206, -22], [-214, -30]]) { spar(near, p.out(...last), p.out(...q), 10, 8, wood); last = q; } last = [164, 78]; for (const q of [[172, 40], [176, 0], [184, -42]]) { spar(near, p.out(...last), p.out(...q), 10, 8, wood, { snapped: q[1] < -40 }); last = q; }
      lay(near); const front0 = layer(); ribs(front0, 0, false, wood); lay(front0);
      const grown = layer(); [[-198, -4, 9, 0], [-102, -6, 8, 1], [124, -2, 9, 2], [176, 6, 8, 0], [-28, 30, 7, 3]].forEach(([x, y, s, k]) => fan(grown, ...p.out(x, y), s, k)); [-150, -100, -50, 0, 50, 100, 150].forEach((x, i) => { const [a, b] = p.out(...curve(x, 0.7)); hang(grown, a, b, 12 + hash(i, 8) * 18, i % 2); }); lay(grown);
      const reef = layer(); garden(reef, [["rock", 78, 272, 20, 26], ["tubes", 110, 270, 4, 1], ["brain", 148, 268, 15, 0], ["fan", 212, 266, 11, 2], ["brain", 400, 266, 18, 3], ["tubes", 446, 268, 5, 2], ["fan", 480, 268, 13, 0], ["rock", 522, 272, 18, 18]]); lay(reef);
      sand([[300, 230, 20], [110, 70, 12], [480, 80, 13]], 50, 560);
      const front = layer(); garden(front, [["weed", 62, 274, 50, 0], ["weed", 96, 276, 30, 0], ["fan", 176, 274, 8, 1], ["weed", 250, 274, 26, 1], ["weed", 258, 275, 38, 1], ["brain", 326, 276, 8, 1], ["star", 290, 274, 0, 0], ["fan", 366, 275, 8, 0], ["weed", 424, 276, 34, 0], ["weed", 540, 276, 46, 2], ["weed", 500, 277, 28, 2], ["jar", 226, 277]]); lay(front);
    },
    // A longship from far to the north, with a dragon at her bow.
    longship() {
      const wood = WOOD.oak, top = x => -(Math.max(0, Math.abs(x) - 96) ** 1.72) / 42, low = bowed(168, 88, 0.5, 0.5), ship = { at: { x: 300, y: 172, turn: 3 }, long: 336, top: x => top(x), low: x => Math.max(low(x), top(x) + 11), wood, trim: { wales: [16] }, holes: [[-52, 44, 64, 28], [66, 44, 52, 28]], decks: [[24, -120, 120], [50, -100, 110]], lights: [[-80, 40, 0x8fe8d0], [84, 40, 0x8fe8d0]] };
      const p = frame(ship.at), back = layer();
      spar(back, p.out(0, 20), p.out(-8, -104), 9, 6, wood, { bands: 28 }); spar(back, p.out(-92, -78), p.out(76, -92), 6, 5, wood); lay(back);
      const cloth = layer(); sail(cloth, p.out(-88, -74), p.out(-14, -80), 62, SAILCLOTH.pale, { stripes: SAILCLOTH.red, salt: 21 }); sail(cloth, p.out(-2, -82), p.out(72, -88), 54, SAILCLOTH.pale, { stripes: SAILCLOTH.red, salt: 33 }); lay(cloth);
      const side = layer(); hull(side, ship);
      // The dragon at one end, and the curl of its tail at the other.
      const neck = [[-158, top(-158) + 6], [-170, -42], [-176, -60], [-176, -76]]; for (let i = 1; i < neck.length; i++) spar(side, p.out(...neck[i - 1]), p.out(...neck[i]), 13 - i, 12 - i, wood, { bands: 7 });
      const tail = []; for (let a = 0; a < 5.4; a += 0.3) tail.push([176 - Math.sin(a) * (12 - a * 1.5) + a, -60 - 12 + Math.cos(a) * (12 - a * 1.5)]); spar(side, p.out(158, top(158) + 6), p.out(...tail[0]), 11, 8, wood, { bands: 7 }); for (let i = 1; i < tail.length; i++) spar(side, p.out(...tail[i - 1]), p.out(...tail[i]), 6, 6, wood);
      lay(side);
      const head = layer(), HEAD = ["......gg.....gg.......", ".....gg....ggg........", "....ddd..ddd..........", "...ddhhdddhhdd........", "..dhhhhhhhhhhhdd......", ".dhhyyhhhhhhhhhhdd....", "dhhhykhhhhhhhhhhhhddd.", "hhhhhhhhhhhhmmmmmhhhhd", "dhhhhhhhhhhmwmwmwmwhhd", ".ddhhhhhhhm.....rr....", "..dhhhhhhhhmw.wmw.....", "...dhhhhhhhhhhhhhhd...", "....ddhhhhhhhhhhhd....", ".....dddddddddddd....."], [hx, hy] = p.out(-200, -98).map(Math.round), mane = HEAD.map(row => [...row].reverse());
      const at2 = (a, b) => (mane[b] || [])[a] || ".", tones = { g: GOLD[3], d: wood[3], h: wood[5], y: GOLD[4], k: INSIDE[0], m: wood[1], w: 0xf4ecd0, r: SAILCLOTH.red[3] };
      // Twice the size, with the corners of each dot rounded off.
      for (let b = 0; b < HEAD.length; b++) for (let a = 0; a < 22; a++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const beside = at2(a + (u ? 1 : -1), b), over = at2(a, b + (v ? 1 : -1)), letter = beside === over && at2(a + (u ? -1 : 1), b) !== beside && at2(a, b + (v ? -1 : 1)) !== over ? beside : at2(a, b);
        if (letter === ".") continue;
        put(head, hx + a * 2 + u, hy + b * 2 + v, letter === "h" ? shade(wood, 0.92 - b / 26 - (noise(a * 0.9, b * 0.9) > 0.6 ? 0.16 : 0), a * 2 + u, b * 2 + v) : tones[letter]);
      }
      lay(head);
      // Shields along her side.
      const shields = layer(); [-112, -88, -64, -40, -16, 8, 32, 56, 80, 104].forEach((x, i) => { if (hash(i, 31) < 0.16) return; const [a, b] = p.out(x, top(x) + 7 + (hash(i, 32) > 0.75 ? 4 : 0)), tones = [SAILCLOTH.red, SAILCLOTH.blue, CORAL[1]][i % 3]; for (let u = -10; u <= 10; u++) for (let v = -10; v <= 10; v++) { const r = Math.hypot(u, v); if (r > 10) continue; const quarter = (u > 0) === (v > 0); put(shields, a + u, b + v, r < 3 ? WOOD.black[u + v < 0 ? 6 : 4] : r > 8.6 ? WOOD.black[u + v < 0 ? 5 : 3] : shade(quarter ? tones : SAILCLOTH.pale, 0.78 - (u + v) / 46 - (Math.floor(u + 20) % 5 ? 0 : 0.2), a + u | 0, b + v | 0)); } }); lay(shields);
      const lines = layer(); rope(lines, p.out(-8, -100), p.out(-156, -28), 7); rope(lines, p.out(-8, -100), p.out(154, -28), 9); lay(lines, null);
      const grown = layer(); [-140, -30, 20, 92, 140].forEach((x, i) => hang(grown, ...p.out(x, top(x) + 10), 10 + hash(i, 3) * 14, 1)); lay(grown);
      const before = layer(); garden(before, [["rock", 86, 272, 18, 20], ["rock", 512, 272, 22, 30], ["fan", 480, 268, 11, 3], ["tubes", 130, 268, 4, 3]]); lay(before);
      sand([[300, 200, 19], [110, 60, 10], [478, 80, 13]], 60, 556);
      const front = layer(); [[196, 0], [420, 1]].forEach(([x, i]) => { const tones = i ? SAILCLOTH.blue : SAILCLOTH.red; for (let u = -11; u <= 11; u++) for (let v = -5; v <= 5; v++) { const r = Math.hypot(u, v * 2.2); if (r <= 11) put(front, x + u, 271 + v, r < 3 ? WOOD.black[5] : r > 9 ? WOOD.black[3] : shade((u > 0) === (v > 0) ? tones : SAILCLOTH.pale, 0.7 - u / 50, u + 50, v + 50)); } }); garden(front, [["weed", 70, 276, 42, 2], ["weed", 108, 276, 26, 2], ["weed", 536, 276, 44, 1], ["weed", 468, 276, 26, 1], ["plank", 236, 275, 40, 5], ["brain", 380, 276, 8, 0], ["star", 300, 273, 0, 1]]); lay(front);
    },
    // A black warship, lost in the storm with every gun run out and a strange light still burning.
    warship() {
      const wood = WOOD.black, top = x => x < -100 ? -12 - (-100 - x) * 0.12 : x > 86 ? -30 - (x - 86) * 0.08 : 0, low = bowed(166, 99, 0.3, 0.14), tone = 0x7df0c0, ship = { at: { x: 302, y: 158, turn: -6 }, long: 332, top, low, wood, trim: { gold: false, wales: [26, 50] }, stripe: { y: 8, high: 13, colors: SAILCLOTH.red },
        holes: [[-50, 46, 62, 36], [58, 48, 52, 34]], decks: [[28, -130, 130], [55, -124, 124], [82, -90, 100]], lights: [[-78, 42, tone], [20, 70, tone], [84, 42, tone]], windows: [[112, -20, 36, 13, tone], [120, 6, 26, 13, tone]], ports: [[-134, 15, "red"], [-112, 15, "red"], [-90, 15, "red"], [8, 15, "red"], [104, 30, "red"], [-118, 40, "red"]] };
      const p = frame(ship.at), back = layer();
      spar(back, p.out(-62, 10), p.out(-58, -84), 9, 6, wood, { bands: 24, snapped: true }); spar(back, p.out(28, 10), p.out(34, -108), 10, 6, wood, { bands: 24 }); spar(back, p.out(-162, 0), p.out(-204, -26), 7, 4, wood);
      spar(back, p.out(-16, -66), p.out(86, -76), 6, 5, wood); spar(back, p.out(-98, -48), p.out(-24, -40), 5, 4, wood); lay(back);
      const cloth = layer(); sail(cloth, p.out(-13, -63), p.out(82, -73), 50, SAILCLOTH.dark, { salt: 17 }); sail(cloth, p.out(-95, -45), p.out(-27, -37), 34, SAILCLOTH.dark, { salt: 27 }); const [fx, fy] = p.out(34, -108); for (let a = 0; a < 34; a++) for (let d = 0; d < 16 - a * 0.2; d++) if (!(a > 24 && noise(a / 3, d / 3) > 0.55)) put(cloth, fx + a + 3, fy + d + Math.sin(a / 5) * 2, shade(SAILCLOTH.red, 0.55 + Math.sin(a / 5) * 0.28, a, d)); lay(cloth);
      const SKULL = [".www.", "wwwww", "wkwkw", "wwwww", ".wkw.", "w...w", ".www.", "w...w"]; SKULL.forEach((row, b) => [...row].forEach((c, a) => c !== "." && put(buf, fx + 13 + a, fy + 4 + b, c === "w" ? 0xf1e9cf : INSIDE[0])));
      const lines = layer(); rope(lines, p.out(34, -98), p.out(-58, -74), 7, 0x59656a); rope(lines, p.out(34, -98), p.out(140, -34), 8, 0x59656a); for (let i = 0; i < 4; i++) rope(lines, p.out(33, -76), p.out(48 + i * 8, 0), 0, 0x59656a); for (let i = 1; i < 6; i++) rope(lines, p.out(33 + i * 2.4, -76 + i * 13), p.out(33 + i * 6.4, -76 + i * 13), 0, 0x59656a); lay(lines, null);
      const side = layer(); rail(side, ship, -96, 82); rail(side, ship, 90, 164, 7); hull(side, ship); lay(side);
      const guns = layer(); ship.ports.forEach(([x, y]) => { const [a, b] = p.out(x, y); for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) if (Math.hypot(u, v) < 3.4) put(guns, a + u, b + v + 1, Math.hypot(u, v) < 1.5 ? INSIDE[0] : WOOD.black[u + v < 0 ? 6 : 4]); }); lay(guns);
      const grown = layer(); [-150, -66, -8, 46, 90, 150].forEach((x, i) => hang(grown, ...p.out(x, top(x) + 5), 10 + hash(i, 3) * 20, 1)); tubes(grown, ...p.out(70, 0), 3, 3); lay(grown);
      const before = layer(); garden(before, [["rock", 84, 272, 24, 34], ["rock", 530, 272, 20, 24], ["fan", 496, 268, 12, 3], ["gun", 120, 262, 12]]); lay(before);
      sand([[310, 200, 22], [120, 70, 12], [480, 80, 12]], 50, 566);
      const front = layer(); garden(front, [["weed", 62, 276, 46, 1], ["weed", 108, 276, 30, 1], ["weed", 216, 272, 24, 1], ["tubes", 404, 273, 3, 2], ["weed", 510, 277, 50, 1], ["weed", 546, 276, 34, 1], ["anchor", 166, 276, 38], ["plank", 440, 277, 36, -8], ["coins", 352, 275, 16]]); lay(front);
    },
  };

  // Everything down there is a little blue, more so lower down, and light from the waves plays over the top of it.
  function finish(dry) {
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = canvas.getContext("2d"), image = pen.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let c = buf[i];
      if (c === EMPTY) continue;
      const bright = ((c >> 16 & 255) + (c >> 8 & 255) + (c & 255)) / 765, sandy = SAND.includes(c);
      if (!sandy && !dry) {
        c = mix(c, 0x1d5468, 0.1 + 0.1 * clamp((y - 90) / 180));
        const ripple = Math.abs(Math.sin(x / 13 + Math.sin(y / 9) * 1.7 + y / 23) + Math.sin(x / 21 - y / 11));
        if (ripple < 0.16 && bright > 0.24 && y < 250) c = mix(c, 0xbdf0e0, 0.2);
      }
      image.data.set([c >> 16 & 255, c >> 8 & 255, c & 255, 255], i * 4);
    }
    pen.putImageData(image, 0, 0);
    return canvas;
  }
  // The boat, waiting on the surface, with the sail it has in these waters.
  function boat(cloth, shadow) {
    seed = 3; buf.fill(EMPTY);
    const white = [mix(hex(shadow), 0, 0.3), hex(shadow), mix(hex(shadow), hex(cloth), 0.6), hex(cloth), mix(hex(cloth), 0xffffff, 0.5)], ship = { at: { x: 290, y: 32 }, long: 104, top: x => -((Math.abs(x) / 52) ** 3) * 6, low: bowed(52, 17, 0.32, 0.22), wood: WOOD.oak, clean: true, trim: { gold: true, wales: [8] } };
    const back = layer(); spar(back, [290, 36], [290, 0], 5, 4, WOOD.oak, { bands: 12 }); spar(back, [241, 27], [226, 17], 4, 3, WOOD.oak); lay(back);
    const canvas = layer();
    for (let y = 2; y < 21; y += 0.5) for (let x = -23 - y * 0.12; x <= 23 + y * 0.12; x++) { const puff = Math.sin((x + 24) / 48 * Math.PI) * 2.4; put(canvas, 290 + x, y + puff * (y / 21), shade(white, 0.88 - Math.abs(Math.sin(x / 7.5)) * 0.24 - (x > 12 ? 0.24 : 0) - (y > 18 ? 0.2 : 0), Math.round(290 + x), Math.round(y))); }
    lay(canvas); const yard = layer(); spar(yard, [263, 2], [317, 2], 3, 3, WOOD.oak); lay(yard);
    const lines = layer(); rope(lines, [266, 3], [240, 26]); rope(lines, [314, 3], [338, 25]); lay(lines, null);
    const side = layer(); hull(side, ship); lay(side);
    return finish(true);
  }
  // Two timbers, fallen across the way. The middle of them is at 20, 20.
  function timbers() {
    seed = 5; buf.fill(EMPTY);
    for (const [from, to] of [[[7, 28], [33, 12]], [[7, 12], [33, 28]]]) { const one = layer(); spar(one, from, to, 6, 6, ramp("#3f2a27", "#724b33", "#8f623d", "#ad7f4e", "#c99d68", "#dcb681"), { bands: 20 }); lay(one); }
    return finish();
  }
  return { boat, timbers, kinds: Object.keys(KINDS), paint(kind, number = 1) { seed = number; buf.fill(EMPTY); KINDS[kind](); return finish(); } };
})();
