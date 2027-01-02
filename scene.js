// ---------- THE SEA AND SKY BEHIND THE GAME ----------
// Only for looks: the game works the same without this file. Everything is drawn in big pixels on a small
// canvas, which style.css stretches over the whole window. The picture changes with the area you are in.
{
  const back = document.getElementById("scene"), pen = back.getContext("2d");
  const board = document.getElementById("game");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Colours for calm waters, the mist, the deep mist, the storm and the silent night. Sky and sea both go from top to bottom.
  const LOOKS = [
    { sky: ["#3f87a6", "#86c5c4", "#f6dfa4"], sea: ["#3a9a9c", "#1f6480", "#123c5a"], far: "#4f8f8c", near: "#23566a", cloud: "#fbf1d0", shade: "#cfe0cf", foam: "#d9f2e4", weed: "#154a63" },
    { sky: ["#53676d", "#93a59f", "#c6cbb8"], sea: ["#5b8583", "#355b62", "#1d3843"], far: "#7f9490", near: "#3d5960", cloud: "#d6dacb", shade: "#aab6ab", foam: "#c4d3c8", weed: "#26474f" },
    { sky: ["#120d28", "#35204f", "#84446a"], sea: ["#3a2c60", "#1b1840", "#0a0a20"], far: "#3b2550", near: "#1a1433", cloud: "#6a3f6b", shade: "#4a2c57", foam: "#a583b5", weed: "#120f2e" },
    { sky: ["#0c131d", "#223040", "#506269"], sea: ["#2d4f59", "#17323f", "#08141e"], far: "#2f424b", near: "#0e1c26", cloud: "#2b3946", shade: "#19242f", foam: "#b9cdd0", weed: "#0b1c24" },
    { sky: ["#03060f", "#0a1834", "#1f4266"], sea: ["#16345a", "#0a1a36", "#040a18"], far: "#0c1c34", near: "#071226", cloud: "#1a3050", shade: "#11223c", foam: "#7fa6cc", weed: "#050d1c" },
  ];
  const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let wide, high, horizon, painted = "", backdrop;

  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const chance = seed => { const n = Math.sin(seed * 127.1) * 43758.5453; return n - Math.floor(n); };    // the same "random" number every time
  const box = (on, x, y, w, h, color) => { on.fillStyle = color; on.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // Draw a small picture from rows of letters. Each letter is a colour in "inks", and a dot is nothing.
  const stamp = (on, rows, x, y, inks, size = 1) => rows.forEach((row, r) => [...row].forEach((letter, c) => {
    if (inks[letter]) box(on, x + c * size, y + r * size, size, size, inks[letter]);
  }));

  // A gradient made of a few flat colours, with a checkered edge between them.
  function gradient(on, from, to, colors) {
    const picture = on.createImageData(wide, to - from), steps = 9, stops = colors.map(rgb);
    for (let y = 0; y < to - from; y++) for (let x = 0; x < wide; x++) {
      const exact = y / (to - from) * steps, step = Math.min(steps, Math.floor(exact) + (exact % 1 > (DITHER[y % 4 * 4 + x % 4] + 0.5) / 16 ? 1 : 0));
      const place = step / steps * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(place)), at = 4 * (y * wide + x);
      for (let k = 0; k < 3; k++) picture.data[at + k] = stops[i][k] + (stops[i + 1][k] - stops[i][k]) * (place - i);
      picture.data[at + 3] = 255;
    }
    on.putImageData(picture, 0, from);
  }

  function cloud(on, x, y, size, look) {
    [[0, 3, 9, 1], [1, 2, 6, 1], [2, 1, 3, 1], [5, 1, 2, 1]].forEach(([a, b, w, h]) => box(on, x + a * size, y + b * size, w * size, h * size, look.cloud));
    box(on, x + size, y + 4 * size, 6 * size, Math.max(1, size / 2), look.shade);
  }

  // A low island with palm trees, sitting on the horizon.
  function palmIsland(on, x, size, look) {
    const color = look.far;
    [[0, 14], [2, 10], [5, 5]].forEach(([inset, w], i) => box(on, x + inset * size, horizon - (i + 1) * size, w * size * 1.6, size, color));
    [[6, 9], [12, 6]].forEach(([at, tall]) => {
      for (let i = 0; i < tall; i++) box(on, x + (at + i * i / 40) * size, horizon - (3 + i) * size, size, size, color);
      const tx = x + (at + tall * tall / 40) * size, ty = horizon - (3 + tall) * size;
      [[-3, 1], [-2, 0], [-1, -1], [0, 0], [1, -1], [2, 0], [3, 1], [-1, 1], [1, 1]].forEach(([a, b]) => box(on, tx + a * size, ty + b * size, size, size, color));
    });
  }

  // Everything that never moves, painted once.
  function paintBackdrop(area) {
    const look = LOOKS[area];
    backdrop = document.createElement("canvas");
    backdrop.width = wide; backdrop.height = high;
    const on = backdrop.getContext("2d");
    gradient(on, 0, horizon, look.sky);
    gradient(on, horizon, high, look.sea);
    if (area === 0) {
      const x = wide * 0.44, r = 13;
      for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y)); box(on, x - half, horizon - 12 + y, half * 2, 1, y < -3 ? "#fffbe3" : "#ffeebb"); }
      gradientBelow(on, look);
    }
    if (area === 2) {
      for (let i = 0; i < 90; i++) box(on, chance(i) * wide, chance(i + 200) * horizon * 0.8, 1, 1, i % 4 ? "#8f78a8" : "#f3e3f7");
      const x = wide * 0.46, y = horizon * 0.52, r = Math.min(26, horizon * 0.36);
      for (let row = -r; row <= r; row++) { const half = Math.round(Math.sqrt(r * r - row * row)); box(on, x - half, y + row, half * 2, 1, "#e6cdb4"); box(on, x + half * 0.45, y + row, half * 0.55, 1, "#c7a29d"); }
      [[-9, -8, 6], [3, 4, 8], [-12, 7, 4], [6, -13, 4]].forEach(([a, b, w]) => box(on, x + a * r / 26, y + b * r / 26, w * r / 26, w * r / 34, "#c7a29d"));
    }
    if (area === 4) nightSky(on);
    if (area !== 3) {     // there is no land in the storm
      palmIsland(on, wide * 0.03, 2, look);
      palmIsland(on, wide * 0.87, 3, look);
    }
    if (area === 1) stamp(on, ["......m......m....", "...sssm...ssmm....", "...sssms.sssmss...", "..ssssms.sssmsss..", "...ss.ms..ssms....", "......m.....m.....", "hhh...m.....m...hh", ".hhhhhhhhhhhhhhhh.", "..hhhhhhhhhhhhhh.."], wide * 0.62, horizon - 27, { m: "#74877f", s: "#a7b4a8", h: "#74877f" }, 3);
    for (let i = 0; i < 260; i++) {       // glints, wider and sparser with depth
      const depth = chance(i + 40) ** 2, y = horizon + 2 + depth * (high - horizon) * 0.8;
      on.globalAlpha = 0.35 * (1 - depth);
      box(on, chance(i) * wide, y, 3 + depth * 14, 1, look.foam);
    }
    on.globalAlpha = 0.09;                // light reaching down into the water
    if (area < 2) for (let i = 0; i < 6; i++) for (let y = horizon; y < high; y += 2) box(on, (0.05 + i * 0.18) * wide + (y - horizon) * 0.35, y, 9 + i % 3 * 6, 2, look.foam);
    on.globalAlpha = 1;
    for (let x = -4; x < wide; x += 4) {  // the sea bed
      const top = 6 + 7 * Math.sin(x / 47) + 5 * Math.sin(x / 19) + chance(x + 9) * 3;
      box(on, x, high - top, 4, top, look.weed);
    }
  }
  // A thin moon, a river of stars, and a sea so flat that it all shows twice.
  function nightSky(on) {
    const star = (x, y, color, big) => {
      box(on, x, y, 1, 1, color);
      if (big) { box(on, x - 1, y, 3, 1, color); box(on, x, y - 1, 1, 3, color); }
      const under = horizon + (horizon - y) * 0.9;     // its reflection, longer and fainter
      if (under > horizon + 3 && under < high - 20) { on.globalAlpha = 0.4; box(on, x - 1, under, 3, 1, color); on.globalAlpha = 1; }
    };
    for (let i = 0; i < 900; i++) {       // the river of stars, from the bottom left to the top right
      const along = chance(i + 1000), off = (chance(i + 2000) + chance(i + 3000) + chance(i + 4000) - 1.5) * horizon * 0.42;
      const y = horizon * (0.95 - along * 1.05) + off;
      if (y < 0 || y >= horizon - 2) continue;
      on.globalAlpha = 0.2 + 0.35 * chance(i + 5000);
      box(on, along * wide, y, 1, 1, ["#8fb0dd", "#b9a6dc", "#e8f0ff"][i % 3]);
    }
    on.globalAlpha = 1;
    for (let i = 0; i < 170; i++) star(Math.round(chance(i) * wide), Math.round(chance(i + 200) * horizon * 0.92), i % 5 ? "#9db8dc" : "#fdfbe8", i % 23 === 0);
    const x = Math.round(wide * 0.487), y = Math.round(horizon * 0.52), r = Math.max(7, Math.min(17, Math.round(horizon * 0.24)));
    for (let row = -r; row <= r; row++) {
      const half = Math.round(Math.sqrt(r * r - row * row)), bite = Math.sqrt(Math.max(0, r * r * 0.86 - (row + r * 0.12) ** 2)) + r * 0.42;      // what is left after a dark circle is taken out of it
      for (let at = -half; at <= half; at++) if (Math.abs(at - r * 0.42) >= bite - r * 0.42 && at < r * 0.42) box(on, x + at, y + row, 1, 1, row < 0 ? "#fdf8dc" : "#e9e2bf");
    }
    for (let down = 2; down < 46; down += 2) box(on, x - 9 + chance(down) * 8, horizon + down, 4 + chance(down + 5) * 9, 1, "#cfd8d0");
  }
  // The path of light under the sun.
  function gradientBelow(on, look) {
    for (let y = 1; y < 34; y += 2) box(on, wide * 0.44 - 12 + chance(y) * 12, horizon + y, 6 + chance(y + 5) * 16, 1, "#f9ecb8");
  }

  const GULL = [["w...w", ".w.w.", "..w.."], [".....", "wwwww", "..w.."]];
  const FISH = [["f..ff.", "ffffef", "f..ff."], [".f.ff.", "ffffef", ".f.ff."]];
  const RAY = ["....r....", "..rrrrr..", "rrrrrrrrr", "..rrrrr..", "....r....", "....r...."];
  const BOAT = ["...m...", "..sms..", ".ssms..", ".ssmss.", "...m...", "hhhhhhh", ".hhhhh."];

  const SHARK = ["......s.......", ".....ss.......", "s...sssssss...", "ss.sssssssssss", ".ssssssssssss.", "ss....sss.....", "s......s......"];

  // A bolt of lightning lights up the clouds every so often. It fades slowly and never flickers.
  const BOLT_EVERY = 11, BOLT_LASTS = 0.9;
  let heard = null;
  function lightning(time) {
    const strike = Math.floor(time / BOLT_EVERY), age = time - strike * BOLT_EVERY;
    if (still || age > BOLT_LASTS) return;
    if (strike !== heard) {     // the thunder comes a little after it
      heard = strike;
      window.sounds?.play("thunder", { after: 0.7 });
    }
    pen.globalAlpha = 0.22 * (1 - age / BOLT_LASTS);
    box(pen, 0, 0, wide, horizon, "#cfdcf2");
    pen.globalAlpha = 1 - age / BOLT_LASTS;
    let x = (0.03 + 0.5 * chance(strike)) * wide;     // on the left, clear of the cards
    for (let y = 0, i = 0; y < horizon; y += 3, i++) {
      const next = x + Math.round((chance(strike * 31 + i) - 0.5) * 9);
      box(pen, Math.min(x, next), y, Math.abs(next - x) + 2, 3, "#f4f7ff");
      if (i % 5 === 3) box(pen, next + (i % 2 ? 3 : -7), y + 3, 6, 1, "#a9bfe6");
      x = next;
    }
    pen.globalAlpha = 1;
  }

  // Every so often, a star falls.
  function fallingStar(time) {
    const every = 17, lasts = 1.3, fall = Math.floor(time / every), age = (time - fall * every) / lasts;
    if (still || age > 1) return;
    const x = (0.1 + 0.6 * chance(fall)) * wide, y = (0.05 + 0.3 * chance(fall + 50)) * horizon;
    for (let k = 0; k < 14; k++) {
      pen.globalAlpha = (1 - age) * (1 - k / 14);
      box(pen, x + age * 60 - k * 2, y + age * 24 - k * 0.8, 2, 1, "#fdfbe8");
    }
    pen.globalAlpha = 1;
  }

  function rain(time) {
    pen.globalAlpha = 0.42;
    for (let i = 0; i < wide / 3; i++) {
      const fall = ((chance(i + 5) * horizon + time * (120 + 50 * chance(i + 300))) % (horizon + 8)), x = chance(i + 600) * (wide + 40) - fall * 0.35;
      for (let k = 0; k < 3; k++) box(pen, x - k, fall - 8 + k * 2, 1, 2, "#a8bdc6");
    }
    for (let i = 0; i < wide / 14; i++) box(pen, chance(i + Math.floor(time * 5)) * wide, horizon + 3 + chance(i + 800 + Math.floor(time * 5)) * 7, 3, 1, "#cfe0e2");     // splashes
    pen.globalAlpha = 1;
  }

  // The sandy sea floor under a wreck, from one side of the page to the other.
  function seabed(floor, look) {
    for (let x = 0; x < wide; x += 2) {
      const top = floor + Math.round(2 * Math.sin(x / 19) + 1.5 * Math.sin(x / 7 + 1));
      box(pen, x, top, 2, high - top, "#8f8a6a");
      box(pen, x, top, 2, 1, "#d9cf9a");
      box(pen, x, top + 1, 2, 2, "#b3aa7c");
      if (chance(x) < 0.25) box(pen, x, top + 5 + Math.floor(chance(x + 7) * 30), 3, 1, "#756f55");
    }
  }

  function paint(time) {
    const area = +(document.body.dataset.area || 0), look = LOOKS[area];
    const size = Math.max(2, Math.round(innerWidth / 640));
    const view = document.body.dataset.view;
    const edge = board.getBoundingClientRect();
    const line = waterline();
    const key = [area, innerWidth, innerHeight, Math.round(line)].join();
    if (key !== painted) {
      painted = key;
      back.width = wide = Math.ceil(innerWidth / size);
      back.height = high = Math.ceil(innerHeight / size);
      horizon = Math.max(12, Math.min(high - 20, Math.round(line / size)));
      paintBackdrop(area);
    }
    pen.drawImage(backdrop, 0, 0);
    if (view === "dive") seabed(Math.round((edge.top + edge.height * 0.93) / size), look);
    const drift = (speed, start, span) => ((start * span + time * speed) % span + span) % span;

    if (area === 3) {
      for (let i = 0; i < 11; i++) cloud(pen, drift(5 + i % 3 * 3, chance(i + 3), wide + 120) - 100, horizon * (chance(i + 11) * 0.45 - 0.12), 6 + i % 4, look);
      lightning(time);
      rain(time);
    } else if (area === 4) fallingStar(time);
    else for (let i = 0; i < 5; i++) cloud(pen, drift(1.2 + i % 3 * 0.7, chance(i + 3), wide + 60) - 50, horizon * (0.08 + chance(i + 11) * 0.5), 2 + i % 2, look);
    if (area === 0) {
      for (let i = 0; i < 5; i++) stamp(pen, GULL[Math.floor(time * 2.5 + i * 0.7) % 2], drift(5, 0.2, wide + 80) - 40 + i * 9 - i % 2 * 4, horizon * 0.42 + Math.abs(i - 2) * 5, { w: "#2f4d5c" });
      stamp(pen, BOAT, drift(1.5, 0.75, wide + 40) - 20, horizon - 12, { m: "#5b3a2c", s: "#fff5d8", h: "#5b3a2c" }, 2);
    }
    // Waves along the top of the water.
    for (let x = 0; x < wide; x += 3) {
      const lift = area === 3 ? 2.6 * Math.sin(x / 13 + time * 2.2) + 2.4 * Math.sin(x / 29 - time * 1.5) : area === 4 ? 0.6 * Math.sin(x / 31 + time * 0.3) : Math.sin(x / 11 + time * 1.4) + Math.sin(x / 23 - time);
      if (area === 3) box(pen, x, horizon + Math.round(lift) + 1, 3, 7, look.sea[0]);     // water under the crests
      box(pen, x, horizon + Math.round(lift), 3, 1, look.foam);
      if (lift > 1) box(pen, x, horizon + 2, 2, 1, look.foam);
    }
    if (area < 2) {
      for (let i = 0; i < 9; i++) {
        const left = i % 2, x = drift((left ? -1 : 1) * (4 + chance(i) * 6), chance(i + 21), wide + 30) - 15, y = horizon + ((view === "dive" ? Math.round((edge.top + edge.height * 0.9) / size) : high) - horizon) * (0.25 + chance(i + 31) * 0.6);
        const rows = FISH[Math.floor(time * 3 + i) % 2];
        stamp(pen, left ? rows.map(row => [...row].reverse().join("")) : rows, x, y + 2 * Math.sin(time + i), { f: area ? "#7fa39c" : ["#f2b25c", "#ef7f6b", "#f7e08a"][i % 3], e: "#16222b" }, 1 + i % 2);
      }
      stamp(pen, RAY, drift(2.5, 0.1, wide + 60) - 30, horizon + (high - horizon) * 0.8 + 3 * Math.sin(time * 0.7), { r: look.near }, 3);
    } else if (area === 3) {     // not during a dive, where they would look like the real ones
      if (view !== "dive") for (let i = 0; i < 4; i++) {     // shadows with fins
        const left = i % 2;
        stamp(pen, left ? SHARK.map(row => [...row].reverse().join("")) : SHARK, drift((left ? -1 : 1) * (5 + 2 * i), chance(i + 21), wide + 90) - 50, horizon + (high - horizon) * (0.3 + 0.17 * i) + 3 * Math.sin(time * 0.6 + i), { s: "#0f2632" }, 2 + i % 3);
      }
    } else if (area === 4) {     // jellyfish, glowing in the dark water
      for (let i = 0; i < 9; i++) {
        const x = drift(0.8 + chance(i), chance(i + 21), wide + 40) - 20, y = horizon + (high - horizon) * (0.28 + 0.6 * chance(i + 31)) + 4 * Math.sin(time * 0.5 + i * 2), size = 1 + i % 3, glow = ["#7fd8e8", "#a99be8", "#8fe8c0"][i % 3];
        pen.globalAlpha = 0.45 + 0.25 * Math.sin(time * 0.8 + i);
        stamp(pen, ["..ggg..", ".ggggg.", "ggggggg", "g.g.g.g"], x, y, { g: glow }, size);
        for (let k = 0; k < 5; k++) for (const leg of [1, 3, 5]) box(pen, x + leg * size + Math.sin(time + k + leg + i) * size * 0.7, y + (4 + k) * size, 1, size, glow);
        pen.globalAlpha = 1;
      }
    } else {
      // Something in the deep, which opens its eye now and then.
      const open = Math.max(0, Math.min(1, 3 * Math.sin(time * 0.35))), x = wide * 0.27, y = horizon + (high - horizon) * 0.66;
      for (let row = -9; row <= 9; row++) {
        const half = Math.round(30 * Math.sqrt(1 - (row / 10) ** 2));
        if (Math.abs(row) > 9 * open) continue;
        box(pen, x - half, y + row, half * 2, 1, "#c9b25f");
        box(pen, x - 3, y + row, 6, 1, "#0a0a20");
      }
      box(pen, x - 32, y - 10 * open, 64, 1, "#4b3a78"); box(pen, x - 32, y + 10 * open, 64, 1, "#4b3a78");
      [0.03, 0.12, 0.88, 0.96].forEach((at, i) => {
        for (let k = 0; k < 34; k++) {
          const sway = Math.sin(time * 0.8 + i * 2 + k / 7) * k / 3, w = Math.max(2, 13 - k / 3);
          box(pen, wide * at + sway - w / 2, high - 4 * k, w, 4, "#2b2056");
          if (k % 3 === 0) box(pen, wide * at + sway - w / 2, high - 4 * k, 2, 2, "#7a5a9c");
        }
      });
    }
    for (let i = 0; i < wide / 13; i++) { // weed, swaying
      const x = i * 13 + chance(i) * 9, tall = 5 + Math.floor(chance(i + 77) * 13);
      for (let k = 0; k < tall; k++) box(pen, x + Math.round(Math.sin(time * 0.9 + i + k / 4) * k / 7), high - 6 - k * 3, 2, 3, look.weed);
    }
    for (let i = 0; i < 26; i++) {        // bubbles
      const y = high - drift(6 + chance(i) * 8, chance(i + 51), high - horizon);
      box(pen, chance(i + 61) * wide + 2 * Math.sin(time + i), y, 1 + i % 2, 1 + i % 2, look.foam);
    }
    if (area === 1 || area === 2) for (let i = 0; i < 7; i++) {   // banks of mist
      const x = drift(3 + i % 3 * 2, chance(i + 91), wide + 260) - 240, y = horizon - 16 + i * 6 - (i % 2) * 14;
      pen.globalAlpha = area === 1 ? 0.3 : 0.16;
      box(pen, x, y, 240, 5, look.cloud); box(pen, x + 24, y - 4, 170, 4, look.cloud); box(pen, x + 40, y + 5, 150, 3, look.cloud);
      pen.globalAlpha = 1;
    }
  }

  paint(20);
  if (!still) setInterval(() => { if (!document.hidden) paint(20 + performance.now() / 1000); }, 110);
  addEventListener("resize", () => paint(20 + performance.now() / 1000));
  // The game's own canvas can't use the pixel lettering until it has loaded.
  Promise.all(["Pixelify Sans", "VT323"].map(font => document.fonts.load(`20px "${font}"`))).then(draw);
}
