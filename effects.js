// ---------- LITTLE SPLASHES, PUFFS OF DUST AND FLASHES OF LIGHT ----------
// Only for looks, like scene.js: the game works the same without this file. A few big pixels fly off whatever was clicked, and
// are gone in about half a second. They are drawn on a see-through canvas over the whole window, which never gets in the way.
// Nothing in here is a "function name()", as those would get out of these brackets and could replace one of the same name in game.js.
{
  const top = Object.assign(document.createElement("canvas"), { id: "effects" }), pen = top.getContext("2d");
  top.setAttribute("aria-hidden", "true");
  document.body.append(top);
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  // How many pixels there are, how fast they go up and out, how fast they fall, how long they last in seconds, and their colours.
  // The speeds are in big pixels a second. They start within "spread" pixels of the middle, "drift" blows them all to the right, and
  // "sway" swings them from side to side. "dot" is the size of each one, if it isn't a single pixel. "ring" is for a ripple on the water, this many pixels wide at the end.
  const KINDS_OF_BURST = {
    barrel:    { many: 5, up: [20, 36], out: 11, fall: 130, lasts: 0.55, colors: ["#8fd6f2", "#4f9ed0", "#d9f4ff"] },
    overboard: { many: 13, up: [22, 48], out: 18, fall: 150, lasts: 0.75, ring: 12, colors: ["#d9f2e4", "#8fd6e0", "#ffffff"] },
    sea:       { many: 5, up: [12, 30], out: 10, fall: 120, lasts: 0.5, ring: 8, colors: ["#d9f2e4", "#a9e2e8", "#ffffff"] },
    bubbles:   { many: 4, up: [12, 24], out: 4, fall: -6, lasts: 0.8, colors: ["#bfeefa", "#8fd6e0"] },
    dust:      { many: 4, up: [6, 13], out: 9, fall: 26, lasts: 0.5, colors: ["#2b1b14", "#3a261c", "#4a3123"] },
    paper:     { many: 5, up: [8, 18], out: 12, fall: 50, lasts: 0.5, colors: ["#c19a62", "#b07a2c", "#e0b04a"] },     // off a card, which has its own colours
    sparks:    { many: 3, up: [16, 30], out: 10, fall: 60, lasts: 0.5, colors: ["#ffb347", "#ff7a2a", "#ffe08a"] },
    smoke:     { many: 4, up: [8, 15], out: 3, fall: -2, lasts: 1.1, dot: [2, 2], colors: ["#c9ced0", "#a3abaf", "#e1e4e4"] },
    cannon:    { many: 9, up: [1, 9], out: 6, drift: 16, fall: -5, lasts: 1, spread: 3, dot: [2, 2], colors: ["#d5d9da", "#aab1b5", "#f0f1ee"] },
    foam:      { many: 3, up: [8, 16], out: 4, fall: 8, lasts: 0.7, colors: ["#fff6dc", "#f3e0b0", "#ffffff"] },
    sawdust:   { many: 3, up: [10, 24], out: 12, fall: 90, lasts: 0.55, spread: 5, colors: ["#e2b87a", "#c9955a", "#f0d3a0"] },
    sparkle:   { many: 9, up: [10, 34], out: 24, fall: 40, lasts: 0.9, spread: 12, colors: ["#ffe08a", "#f5c55a", "#fff6d6"] },
    flour:     { many: 6, up: [4, 10], out: 16, fall: 14, lasts: 0.5, spread: 6, colors: ["#e9dcc0", "#cdb891", "#f7efdc"] },
    feather:   { many: 1, up: [-9, -7], out: 1, fall: 0, sway: 6, lasts: 3, dot: [3, 1], colors: ["#e0433a"] },
    sand:      { many: 9, up: [13, 30], out: 14, fall: 110, lasts: 0.55, spread: 3, colors: ["#fbf0cf", "#c9a566"] },
    grass:     { many: 8, up: [16, 32], out: 13, fall: 52, sway: 3, lasts: 0.85, spread: 4, dot: [1, 2], colors: ["#7cc552", "#2f7d3a"] },
    leaf:      { many: 7, up: [6, 18], out: 10, fall: 20, sway: 5, lasts: 1.2, spread: 5, dot: [2, 1], colors: ["#7cc552", "#2f7d3a"] },
    rock:      { many: 6, up: [14, 30], out: 14, fall: 140, lasts: 0.55, spread: 3, dot: [2, 1], colors: ["#b9b4ac", "#5f5a58"] },
    feathers:  { many: 4, up: [5, 12], out: 7, fall: 7, sway: 5, lasts: 1.5, spread: 3, dot: [2, 1], colors: ["#ffffff", "#e8ddc8"] },
    step:      { many: 3, up: [6, 13], out: 9, fall: 60, lasts: 0.4, spread: 3, colors: ["#fbf0cf", "#c9a566"] },
    drip:      { many: 3, up: [8, 17], out: 6, fall: 70, lasts: 0.5, colors: ["#8fd6f2", "#4f9ed0", "#d9f4ff"] },
  };
  let bits = [], rings = [], before = 0, size = 2;

  // Start one of them at a point in the window.
  const fling = (kind, x, y, tint) => {
    if (still.matches) return;
    const { many, up: [low, high], out, fall, lasts, ring, spread = 2, drift = 0, sway = 0, dot = [1, 1], colors: usual } = KINDS_OF_BURST[kind], colors = tint || usual, between = (a, b) => a + Math.random() * (b - a);
    size = Math.max(2, Math.round(canvas.offsetHeight / BOARD_H * 3.6));     // about as big as the pixels of the items
    if (!bits.length && !rings.length) { before = performance.now(); requestAnimationFrame(move); }
    for (let i = 0; i < many; i++) {
      bits.push({ x: x / size + between(-spread, spread), y: y / size, dot, sway, age: 0, across: drift + between(-out, out), down: -between(low, high), fall, left: lasts * between(0.6, 1), color: colors[i % colors.length] });
    }
    if (ring) rings.push({ x: x / size, y: y / size, wide: ring, age: 0, lasts, color: colors[0] });
  };

  const move = now => {
    const passed = Math.min(0.05, Math.max(0, now - before) / 1000);
    before = now;
    top.width = Math.ceil(innerWidth / size);     // this wipes it too
    top.height = Math.ceil(innerHeight / size);
    bits = bits.filter(bit => (bit.left -= passed) > 0);
    bits.forEach(bit => {
      bit.down += bit.fall * passed;
      bit.x += bit.across * passed;
      bit.y += bit.down * passed;
      pen.fillStyle = bit.color;
      pen.fillRect(Math.round(bit.x + bit.sway * Math.sin((bit.age += passed) * 4)), Math.round(bit.y), ...bit.dot);
    });
    rings = rings.filter(ring => (ring.age += passed) < ring.lasts);
    rings.forEach(({ x, y, wide, age, lasts, color }) => {
      const half = wide / 2 * (0.3 + 0.7 * age / lasts), dash = Math.max(1, Math.round(half / 2));
      pen.globalAlpha = 1 - age / lasts;
      pen.fillStyle = color;
      [-half - dash, half].forEach(at => pen.fillRect(Math.round(x + at), Math.round(y), dash, 1));
      pen.fillRect(Math.round(x - dash / 2), Math.round(y + 1), dash, 1);
      pen.globalAlpha = 1;
    });
    if (bits.length || rings.length) requestAnimationFrame(move);
  };

  // What comes off the place that was clicked, if it was open water or bare deck. Null for anything else.
  const burstAt = (target, clientX, clientY) => {
    const open = target === canvas || [document.documentElement, document.body].includes(target) || target.matches("main, #board, #deck, #choices, #party");
    if (!open || drag || held) return null;
    const [x, y] = mouse({ clientX, clientY }), wet = clientY > waterline();
    if (dive) return wet && !(target === canvas && findAt(x, y)) ? "bubbles" : null;
    if (target === canvas) {
      if (packUnder(x, y)) return null;
      if (island?.isle) {
        if (openBox && overPanel(x, y) || pieceUnder(x, y)) return null;
        return ISLES.under(x / 2, y / 2)?.what || null;
      }
      if (island) {
        const hex = hexAt(x, y);
        if (hex && island.land.has(hexKey(hex))) return null;
      } else if (!["crew", "over"].includes(phase)) {
        const col = Math.floor((x - HOLD_X) / CELL), row = Math.floor((y - HOLD_Y) / CELL);
        if (openBox && overPanel(x, y) || pieceUnder(x, y)) return null;
        if (inHull(col, row)) return isBroken(col, row) || floodedSquares().some(([c, r]) => c === col && r === row) ? "sea" : "dust";
        if (cells(hold).some(([c, r]) => Math.abs(x - HOLD_X - (c + 0.5) * CELL) < CELL / 2 + 14 && Math.abs(y - HOLD_Y - (r + 0.5) * CELL) < CELL / 2 + 14)) return null;     // the side of the ship
        if ((port || ["dock", "trade"].includes(phase)) && x > SHOP.x && x < SHOP.x + SHOP.w && y > SHOP.y) return null;     // a crate or a quay
      }
    }
    return wet ? "sea" : null;
  };

  // ---------- A FLASH OF LIGHT ACROSS THE COINS AND THE LOGO ----------
  // The light is a slanted band that brightens the picture under it, so gold turns white and dark outlines stay dark. It lies on a
  // little canvas of its own, just over the real picture, which is taken away afterwards. Times are in seconds.
  const COIN_SHINE = 0.5, RELIC_SHINE = 1.3, LAMP_GLOW = 1.6, LOGO_SHINE = 1, LOGO_WAIT = { first: 1.5, title: 7, game: 20 };

  // One moment of it, from 0 for just before the left edge to 1 for just past the right. "dot" is how big the picture's pixels are.
  const light = (pen, picture, dot, part) => {
    const { width, height } = picture, rows = Math.ceil(height / dot), broad = Math.max(4, Math.round(rows / 6)), lean = rows / 2;
    const head = part * (width / dot + lean + broad * 2);
    pen.canvas.width = width;     // this wipes it too
    pen.beginPath();
    for (let row = 0; row < rows; row++) {
      const right = Math.round(head - row / 2), bar = (from, wide) => pen.rect(Math.round(from * dot), Math.round(row * dot), Math.round(wide * dot), Math.ceil(dot));
      bar(right - broad, broad);
      bar(right - broad * 2, Math.ceil(broad / 3));     // a thin one follows it
    }
    pen.clip();
    pen.drawImage(picture, 0, 0);
    // Take the colour out, make the dark parts black, then the rest nearly white. "lighten" puts back anything that got darker.
    [["saturation", "#808080"], ["color-burn", "#cccccc"], ["color-dodge", "#b4b4b4"]].forEach(([how, color]) => {
      pen.globalCompositeOperation = how;
      pen.fillStyle = color;
      pen.fillRect(0, 0, width, height);
    });
    pen.globalCompositeOperation = "lighten";
    pen.drawImage(picture, 0, 0);
    pen.globalCompositeOperation = "destination-in";
    pen.drawImage(picture, 0, 0);
  };

  // Put a canvas over something for a while. "paint" is called with how far through it is, from 0 to 1.
  const lay = (width, height, lasts, parent, className, paint) => {
    if (still.matches) return null;
    const cover = Object.assign(document.createElement("canvas"), { width, height, className }), pen = cover.getContext("2d");
    cover.setAttribute("aria-hidden", "true");
    parent.append(cover);
    let began = null;
    const step = now => {
      began ??= now;
      const part = (now - began) / 1000 / lasts;
      if (part >= 1 || !cover.isConnected) { cover.remove(); return; }
      paint(pen, Math.max(0, part));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return cover;
  };
  const shine = (picture, dot, lasts, parent, className) => lay(picture.width, picture.height, lasts, parent, className, (pen, part) => light(pen, picture, dot, part));

  // An item's picture, where it is in the window, and how big its pixels are. A faint one is slower too.
  let coin = null, glow = null;
  const place = (cover, left, top, wide, high) => { if (cover) Object.assign(cover.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${high}px` }); };
  const shineItem = (picture, left, top, wide, high, dot, faint) => {
    if (!picture) return;     // it hasn't loaded yet
    coin?.remove();
    coin = shine(picture, dot, faint ? RELIC_SHINE : COIN_SHINE, document.body, "coin shine");
    place(coin, left, top, wide, high);
    if (coin && faint) coin.style.opacity = 0.45;
  };
  ["pointerdown", "keydown", "resize"].forEach(type => window.addEventListener(type, () => { coin?.remove(); glow?.remove(); }, true));     // it may be about to move

  // Warm light round a Lamp, in rings of big pixels, that wavers and dies down again. "x" and "y" are the middle, in the window.
  const glowAt = (x, y, strength) => {
    const wide = 30, px = canvas.offsetHeight / BOARD_H * 3.6;
    glow?.remove();
    glow = lay(wide, wide, LAMP_GLOW, document.body, "coin shine glow", (pen, part) => {
      pen.canvas.width = wide;     // this wipes it too
      const waver = [1, 0.8, 1, 0.65, 0.95, 0.75, 1][Math.floor(part * 14) % 7] * Math.sin(part * Math.PI) * strength;
      for (let a = 0; a < wide; a++) for (let b = 0; b < wide; b++) {
        const far = Math.hypot(a - 14.5, b - 14.5) / 15, ring = Math.ceil((1 - far) * 4);
        if (ring < 1) continue;
        pen.fillStyle = `rgba(255, 176, 74, ${waver * ring / 9})`;
        pen.fillRect(a, b, 1, 1);
      }
    });
    place(glow, x - wide * px / 2, y - wide * px / 2, wide * px, wide * px);
  };

  // ---------- THINGS THAT HAPPEN BY THEMSELVES ON THE BOAT ----------
  // How long between them, in seconds: the fewest and the most. Lamps flicker more often in the silent night.
  const EVERY = { relic: [12, 25], crab: [8, 20], lamp: [6, 12], hole: [2.5, 6] }, NIGHT = 4, due = {};
  const middle = (piece, across, down) => { const [x, y] = position(piece); return [x + across * piece.shape[0].length * CELL, y + down * piece.shape.length * CELL]; };
  const ALONE = {
    relic: () => { const relics = aboardNow(p => p.item.counts === "Relic"); if (relics.length) glint(pickRandom(relics), true); },
    crab: () => aboardNow(p => p.item.name === "Crab").forEach(crab => burst("bubbles", ...middle(crab, 0.5, 0.3))),
    lamp: () => {
      const lamps = aboardNow(p => p.item.name === "Lamp"), box = canvas.getBoundingClientRect();
      if (!lamps.length) return;
      const [x, y] = middle(pickRandom(lamps), 0.5, 0.55);
      window.effects.glowAt(box.left + x * box.width / BOARD_W, box.top + y * box.height / BOARD_H, area === NIGHT ? 1 : 0.7);
    },
    hole: () => {
      if (!broken.length) return;
      const [c, r] = pickRandom(broken), under = floodedSquares().some(([a, b]) => a === c && b === r);
      burst(under ? "bubbles" : "drip", HOLD_X + (c + 0.5) * CELL, HOLD_Y + (r + 0.5) * CELL);
    },
  };
  const aboardNow = test => pieces.filter(p => onDeck(p) && !p.trader && test(p));
  const idle = now => {
    if (still.matches || document.hidden || island || dive || drag || ["crew", "over"].includes(phase)) return;
    for (const [name, [fewest, most]] of Object.entries(EVERY)) {
      const wait = 1000 * (fewest + Math.random() * (most - fewest)) * (name === "lamp" && area === NIGHT ? 0.4 : 1);
      due[name] ??= now + wait;
      if (now < due[name]) continue;
      due[name] = now + wait;
      ALONE[name]();
    }
  };
  setInterval(() => idle(performance.now()), 250);

  // The logo does it now and then, more often on the title screen.
  const shineLogo = () => {
    const logo = document.querySelector("header h1");
    if (!logo?.offsetWidth || !logoPicture || document.hidden) return;
    logo.querySelector(".shine")?.remove();
    shine(logoPicture, 1, LOGO_SHINE, logo, "shine");
  };
  let wait = LOGO_WAIT.first;
  setInterval(() => {
    wait -= 0.5;
    if (wait > 0) return;
    shineLogo();
    wait = phase === "crew" ? LOGO_WAIT.title : LOGO_WAIT.game;
  }, 500);

  // The colours of the paper and trim that were clicked, for a card, the leaderboard or another box of words. Null for anything else.
  const paperAt = target => {
    const card = target.closest("#choices button"), panel = target.closest("#best, #result, #log");
    if (!card && (!panel || target.closest("button, input, a"))) return null;
    const { edge, line, shine } = card ? cardLook(card) : panelLook(panel);
    return [edge, line, shine];
  };

  // The game hears about a click first, so by now it has picked up whatever was there.
  document.addEventListener("pointerdown", e => {
    const kind = e.button === 0 && burstAt(e.target, e.clientX, e.clientY);
    if (kind === "sea" || kind === "bubbles") sound(kind === "sea" ? "splash" : "leak", { loud: 0.6 });
    if (kind) { const [x, y] = mouse(e); fling(kind, e.clientX, e.clientY, e.target === canvas && island?.isle && ISLES.under(x / 2, y / 2)?.colors); return; }
    const colors = e.button === 0 && e.target.closest && paperAt(e.target);
    if (colors) fling("paper", e.clientX, e.clientY, colors);
  });

  window.effects = { burst: fling, burstAt, paperAt, light, shineItem, shineLogo, glowAt, idle, busy: () => bits.length + rings.length };
}
