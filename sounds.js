// ---------- SOUNDS: plays the recordings in the sounds folder ----------
// Nothing here changes the rules, and the game works the same without it. game.js says what has happened with sound("splash"), and so on,
// and this picks a recording for it. Browsers only allow sound after the first click or tap, so everything waits for that.
{
  // What to play for each thing that happens, and how loud, from 0 to 1. With more than one recording it takes turns.
  const KINDS = {
    // Picking things up, by what they are made of, and putting them down again.
    "lift wood": [["buckle", "belt1"], 0.5], "lift metal": [["belt2", "belt1"], 0.5], "lift cloth": [["cloth2"], 0.5], "lift small": [["leather"], 0.5], "lift blade": [["knife"], 0.45],
    "put wood": [["wood1", "wood2", "wood3"], 0.6], "put lamp": [["lamp"], 0.55], "put metal": [["metal"], 0.55], "put tiny": [["tiny"], 0.14], "put heavy": [["heavy1", "heavy2", "heavy3"], 0.6],
    "put cloth": [["cloth3", "cloth4", "drop"], 0.55], "put food": [["plop1", "leather2", "plop2", "drop"], 0.5], "put wet": [["slime1", "slime5"], 0.5], "put coin": [["coins1", "coins2", "coins3"], 0.5],
    shuffle: [["plank1", "plank4", "plank2", "plank5", "plank3", "plank6"], 0.16],     // dragging something across the deck
    nope: [["bong"], 0.4], splash: [["splash2", "splash5", "splash7"], 0.5],
    open: [["open1", "open2"], 0.5], close: [["close1", "close2"], 0.45], lock: [["lock", "metal"], 0.55], smash: [["smash1", "smash2", "smash3"], 0.5],
    door: [["door1", "door2", "door3", "door4", "door5"], 0.45],
    // Trouble, and putting it right.
    cannon: [["cannon"], 0.7], struck: [["struck"], 0.6], "small break": [["break3", "break4"], 0.55], "big break": [["ram"], 0.55], hammer: [["hammer1", "hammer2"], 0.5],
    leak: [["bubble"], 0.3], flooded: [["bubbles"], 0.12], roar: [["roar"], 0.6],
    // Walking about. They picked nothing for sand, so that is silent.
    grass: [["leaves1", "leaves2"], 0.35], rock: [["stone", "gravel"], 0.35], wood: [["plank1", "plank4", "plank2", "plank5", "plank3", "plank6"], 0.35], wet: [["mud"], 0.35],
    // Cards, buttons and money.
    cards: [["slide4", "slide1", "slide7"], 0.5], card: [["book"], 0.5], page: [["book"], 0.22], click: [["click"], 0.35], trade: [["trade"], 0.55],
    // The sea and the weather.
    creak: [["creak1", "creak2"], 0.22], wave: [["wave1", "wave2", "wave3", "wave4"], 0.4], gull: [["gull1", "gull2"], 0.22], thunder: [["thunder1", "thunder2"], 0.4],
  };
  const MADE_OF = {
    lamp: ["Lamp", "Medicine", "Hourglass"], metal: ["Flintlock", "Hook", "Spyglass", "Cutlass", "Plain Cutlass", "Harpoon", "Pump"], tiny: ["Lockpick", "Nails"],
    heavy: ["Cannon", "Stove", "Cannonballs", "Water", "Cask", "Chest", "Ammo Box"], cloth: ["Hammock", "Rope", "Food Sack", "Grain Sack", "Voodoo Doll", "Parrot", "Ship's Cat"], wet: ["Crab"],
  };
  const WET_FOOD = /^(Raw|Pickled|Sausages)/, BLADES = ["Cutlass", "Plain Cutlass"];
  // "cooked" only matters for what was wet when it was raw.
  const madeOf = ({ item, cooked }) => item.counts === "Doubloon" ? "coin" : item.counts === "Relic" ? "heavy" : item.counts === "Food" ? (WET_FOOD.test(item.name) && !cooked ? "wet" : "food")
    : ["Hops", "Single Hop"].includes(item.name) ? "food" : Object.keys(MADE_OF).find(kind => MADE_OF[kind].includes(item.name)) || "wood";
  const liftOf = piece => BLADES.includes(piece.item.name) ? "lift blade" : { wood: "lift wood", heavy: "lift wood", metal: "lift metal", tiny: "lift metal", lamp: "lift metal", cloth: "lift cloth" }[madeOf(piece)] || (madeOf(piece) === "coin" ? "put coin" : "lift small");

  // ---------- PLAYING THEM ----------
  const SAVED = "into-the-mist-sound", SAVED_VOLUME = "into-the-mist-volume", ready = {}, turns = {}, button = document.getElementById("sound");
  const LOUDEST = 0.9, USUAL = 65;     // how loud the top of the slider is, and where the slider starts, from 0 to 100
  let air = null, out = null, muted = false, volume = USUAL;
  try {
    muted = localStorage.getItem(SAVED) === "off";
    const kept = parseInt(localStorage.getItem(SAVED_VOLUME), 10);
    if (kept >= 0 && kept <= 100) volume = kept;
  } catch { /* it just won't be remembered */ }
  // Ears hear the quiet end far better than the loud end, so the slider isn't a straight line.
  const loudness = () => muted ? 0 : LOUDEST * (volume / 100) ** 2;

  const fetched = {};
  const fetchFile = name => fetched[name] ??= new Promise(done => { const tag = document.createElement("script"); tag.src = `sounds/${name}.js`; tag.onload = tag.onerror = done; document.head.append(tag); });
  const FAR = /^(wave|rain|thunder|gull|fire|ram|roar|cannon|struck|bubbles)/;     // the bigger ones, which are in a file of their own
  // Unpack a recording. Some browsers leave a moment of silence at the start, so note where it really begins.
  const unpack = id => ready[id] ??= fetchFile(FAR.test(id) ? "far" : "near").then(async () => {
    const text = window.SOUND_FILES?.[id];
    if (!text) return null;
    const sound = await air.decodeAudioData(Uint8Array.from(atob(text), letter => letter.charCodeAt(0)).buffer), dots = sound.getChannelData(0);
    delete window.SOUND_FILES[id];
    let start = 0, end = dots.length - 1;
    while (start < end && Math.abs(dots[start]) < 0.004) start++;
    while (end > start && Math.abs(dots[end]) < 0.0005) end--;
    return { sound, from: Math.max(0, start / sound.sampleRate - 0.002), to: end / sound.sampleRate };
  }).catch(() => null);

  // Play one recording. It is skipped if it took so long to arrive that it would make no sense any more.
  const start = async (id, loud, { after = 0, loop = false, late = 600 } = {}) => {
    if (!air || muted || document.hidden) return null;
    const asked = performance.now(), found = await unpack(id);
    if (!found || muted || performance.now() - asked > late) return null;
    const from = air.createBufferSource(), level = air.createGain();
    from.buffer = found.sound;
    level.gain.value = loud;
    from.connect(level).connect(out);
    if (loop) Object.assign(from, { loop, loopStart: found.from, loopEnd: found.to });
    from.start(air.currentTime + after, found.from);
    return { from, level };
  };
  const lately = {};
  function play(kind, { loud = 1, after = 0 } = {}) {
    const [ids, level] = KINDS[kind] || [], now = performance.now();
    if (!ids || now - (lately[kind] ?? -Infinity) < 60) return;     // never the same thing twice at once
    lately[kind] = now;
    turns[kind] = ((turns[kind] ?? Math.floor(Math.random() * ids.length)) + 1) % ids.length;
    start(ids[turns[kind]], level * loud, { after, late: FAR.test(ids[0]) ? 2500 : 600 });
  }

  // ---------- THE WEATHER, and other things that go on by themselves ----------
  // How long between them, in seconds: the fewest and the most. Rain comes and goes, slowly.
  const EVERY = { wave: [10, 40], gull: [25, 70], flooded: [15, 35], dry: [15, 40], rain: [20, 40] }, RAIN = ["rain2", "rain3", "rain4"], RAIN_LOUD = 0.5, FADE = 7;
  const between = ([fewest, most]) => 1000 * (fewest + Math.random() * (most - fewest)), due = {}, loops = {};
  const sometimes = (kind, now, wanted, loud) => {
    if (!wanted) { delete due[kind]; return; }
    due[kind] ??= now + between(EVERY[kind]) * (kind === "flooded" ? 1 : Math.random());     // not too long before the first
    if (now < due[kind]) return;
    due[kind] = now + between(EVERY[kind]);
    play(kind, { loud });
  };
  // Keep something going for as long as it is wanted, fading in and out.
  const keep = (name, id, loud, fade) => {
    const going = loops[name];
    if (going && going.id !== id) {
      going.stop = true;
      going.made.then(made => { if (!made) return; const at = air.currentTime; made.level.gain.cancelScheduledValues(at); made.level.gain.setTargetAtTime(0, at, fade / 3); made.from.stop(at + fade * 2); });
      delete loops[name];
    }
    if (id && !loops[name]) {
      const mine = loops[name] = { id, stop: false };
      mine.made = start(id, 0, { loop: true, late: 15000 });
      mine.made.then(made => { if (made && !mine.stop) made.level.gain.setTargetAtTime(loud, air.currentTime, fade / 3); else if (!made && loops[name] === mine) delete loops[name]; });
    }
  };
  let raining = null, rainChanges = 0, wasFlooded = 0;
  const nearFire = () => Boolean(island?.isle && !island.fireOut && [...island.land.values()].some(({ hex, unseen }) => !unseen && isFire(hex) && [...island.places.values()].some(at => hexDistance(at, hex) <= 1)));
  function goOn(now = performance.now()) {
    if (!air || document.hidden) return;
    const sailing = !["crew", "over"].includes(phase), storm = sailing && AREAS[area].name === "The storm";
    if (!storm) { raining = null; rainChanges = 0; }
    else if (now > rainChanges) {
      raining = raining || !rainChanges && Math.random() < 0.3 ? null : pickRandom(RAIN);
      rainChanges = now + between(raining ? EVERY.rain : EVERY.dry);
    }
    keep("rain", muted ? null : raining, RAIN_LOUD, FADE);
    keep("fire", !muted && nearFire() ? "fire" : null, 0.45, 1.5);
    sometimes("wave", now, sailing && !dive, island ? 1 : 0.6);
    sometimes("gull", now, sailing && !dive && area === 0 && !AREAS[area].night);
    const flooded = sailing && !island && !dive ? floodedSquares().length : wasFlooded;
    if (flooded > wasFlooded) play("leak");
    wasFlooded = flooded;
    sometimes("flooded", now, sailing && !island && !dive && flooded);
  }
  setInterval(goOn, 500);

  // ---------- TURNING IT ON AND OFF ----------
  const panel = document.getElementById("volume"), slider = panel?.querySelector("input"), toggle = panel?.querySelector("button");
  const SPEAKER = ["....#......", "...##...#..", "####.#...#.", "####..#..#.", "####..#..#.", "####..#..#.", "####.#...#.", "...##...#..", "....#......"], QUIET = ["....#......", "...##......", "####.#...#.", "####..#.#..", "####...#...", "####..#.#..", "####.#...#.", "...##......", "....#......"];
  function showButton() {
    if (!button) return;
    const icon = button.querySelector("canvas"), pen = icon.getContext("2d"), off = muted || !volume;
    pen.clearRect(0, 0, icon.width, icon.height);
    pen.fillStyle = off ? "#ff9c86" : "#f4e4bd";
    (off ? QUIET : SPEAKER).forEach((row, y) => [...row].forEach((dot, x) => { if (dot === "#") pen.fillRect(x, y, 1, 1); }));
    slider.value = volume;
    slider.style.setProperty("--full", `${volume}%`);
    panel.classList.toggle("off", muted);
    toggle.textContent = muted ? "Turn on" : "Turn off";
  }
  function mute(quiet) {
    muted = quiet;
    try { localStorage.setItem(SAVED, muted ? "off" : "on"); } catch { /* it just won't be remembered */ }
    if (out) out.gain.setTargetAtTime(loudness(), air.currentTime, 0.03);
    showButton();
  }
  // Moving the slider turns the sound back on too.
  function turnTo(level) {
    volume = Math.max(0, Math.min(100, Math.round(level)));
    try { localStorage.setItem(SAVED_VOLUME, volume); } catch { /* it just won't be remembered */ }
    mute(false);
  }
  function wake() {
    const Air = window.AudioContext || window.webkitAudioContext;
    if (!Air) return;
    if (!air) {
      air = new Air();
      out = air.createGain();
      out.gain.value = loudness();
      out.connect(air.destination);
      fetchFile("near").then(() => { new Set(Object.values(KINDS).flatMap(([ids]) => ids)).forEach(id => { if (!FAR.test(id)) unpack(id); }); return fetchFile("far"); });
    }
    if (air.state !== "running" && !document.hidden) air.resume().catch(() => {});
  }
  ["pointerdown", "pointerup", "keydown"].forEach(kind => document.addEventListener(kind, wake, true));     // an iPhone only counts lifting the finger
  document.addEventListener("visibilitychange", () => { if (air) document.hidden ? air.suspend() : air.resume().catch(() => {}); });
  if (button) {
    const show = open => { panel.hidden = !open; button.setAttribute("aria-expanded", open); };
    button.addEventListener("click", () => show(panel.hidden));
    toggle.addEventListener("click", () => { mute(!muted); if (!muted) play("put wood"); });
    slider.addEventListener("input", () => turnTo(+slider.value));
    slider.addEventListener("change", () => play("put wood"));     // to hear how loud that is
    document.addEventListener("pointerdown", e => { if (!panel.hidden && !button.contains(e.target) && !panel.contains(e.target)) show(false); }, true);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { show(false); button.focus(); } });
  }
  showButton();

  // Buttons and cards, and a tap on one of the boxes of words.
  document.addEventListener("click", e => {
    const pressed = e.target.closest?.("button, summary");
    if (pressed && pressed !== toggle) play(pressed.closest("#choices") ? "card" : "click");
  }, true);
  document.addEventListener("pointerdown", e => { if (e.target.closest?.("#log, #best, #result") && !e.target.closest("button, input, a")) play("page"); });
  window.addEventListener("load", () => fetchFile("near"));

  window.sounds = { play, madeOf, liftOf, goOn, mute, turnTo, loudness, get volume() { return volume; }, kinds: KINDS, get muted() { return muted; }, get air() { return air; }, loops, ready };
}
