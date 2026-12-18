// Dino Dice: Escape from Amber Isle - a dinosaur dice roguelike with a story mode. Plain JS, no dependencies.
// Art: Fluent Emoji (MIT, Microsoft) in art/*.svg and game-icons.net silhouettes (CC BY 3.0) in art.js.
(() => {
  "use strict";
  const FAST = !!window.__DD_FAST;                       // test hook: no animation delays
  const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? 0 : ms));
  const $ = (id) => document.getElementById(id);
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rand(a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SAVE = "dinodice-save", CKPT = "dinodice-ckpt", BEST = "dinodice-best";
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  // ---------------------------------------------------------------- art helpers
  const ic = (n, cls) => '<img class="ic' + (cls ? " " + cls : "") + '" src="art/' + n + '.svg" alt="" draggable="false">';
  const GI = window.GI || {};
  const sil = (n, cls) => { const g = GI[n]; return g ? '<svg class="sil' + (cls ? " " + cls : "") + '" viewBox="0 0 ' + g.w + " " + g.h + '" xmlns="http://www.w3.org/2000/svg">' + g.b + "</svg>" : ""; };
  const COIN = ic("coin", "coin");
  const cash = (n) => COIN + n;

  // ---------------------------------------------------------------- hands
  const HAND_ORDER = ["five", "four", "bigstraight", "fullhouse", "straight", "three", "twopair", "pair", "high"];
  const HANDS = {
    high:        { name: "High Die",        c: 5,   m: 1,  lc: 10, lm: 1, ex: "Just one die" },
    pair:        { name: "Pair",            c: 10,  m: 2,  lc: 15, lm: 1, ex: "2 of the same number" },
    twopair:     { name: "Two Pair",        c: 20,  m: 2,  lc: 20, lm: 1, ex: "Two different pairs" },
    three:       { name: "Three of a Kind", c: 30,  m: 3,  lc: 20, lm: 2, ex: "3 of the same number" },
    straight:    { name: "Straight",        c: 30,  m: 4,  lc: 30, lm: 3, ex: "4 in a row, like 2-3-4-5" },
    fullhouse:   { name: "Full House",      c: 40,  m: 4,  lc: 25, lm: 2, ex: "3 of one + 2 of another" },
    bigstraight: { name: "Big Straight",    c: 45,  m: 5,  lc: 30, lm: 3, ex: "5 in a row, like 1-2-3-4-5" },
    four:        { name: "Four of a Kind",  c: 60,  m: 7,  lc: 30, lm: 3, ex: "4 of the same number" },
    five:        { name: "Five of a Kind",  c: 100, m: 10, lc: 40, lm: 4, ex: "5 of the same number" },
  };
  // "contains": a Full House also counts as containing a Three of a Kind and a Pair, and so on.
  const CONTAINS = {
    high: ["high"], pair: ["pair"], twopair: ["twopair", "pair"], three: ["three", "pair"], straight: ["straight"],
    fullhouse: ["fullhouse", "three", "twopair", "pair"], bigstraight: ["bigstraight", "straight"], four: ["four", "three", "pair"], five: ["five", "four", "three", "pair"],
  };
  const contains = (type, want) => CONTAINS[type].includes(want);

  function classify(vals) {
    const by = {};
    vals.forEach((v, i) => (by[v] = by[v] || []).push(i));
    const keys = Object.keys(by).map(Number).sort((a, b) => b - a);
    const ofCount = (n) => keys.find((k) => by[k].length >= n);
    const run = (len) => {
      for (let s = 7 - len; s >= 1; s--) {
        let ok = true;
        for (let j = 0; j < len; j++) if (!by[s + j]) { ok = false; break; }
        if (ok) return Array.from({ length: len }, (_, j) => by[s + j][0]);
      }
      return null;
    };
    let k = ofCount(5);
    if (k !== undefined) return { type: "five", idx: by[k].slice(0, 5) };
    k = ofCount(4);
    if (k !== undefined) return { type: "four", idx: by[k].slice(0, 4) };
    let r = run(5);
    if (r) return { type: "bigstraight", idx: r };
    const t = ofCount(3);
    if (t !== undefined) {
      const p = keys.find((x) => x !== t && by[x].length >= 2);
      if (p !== undefined) return { type: "fullhouse", idx: by[t].slice(0, 3).concat(by[p].slice(0, 2)) };
    }
    r = run(4);
    if (r) return { type: "straight", idx: r };
    if (t !== undefined) return { type: "three", idx: by[t].slice(0, 3) };
    const pairs = keys.filter((x) => by[x].length >= 2);
    if (pairs.length >= 2) return { type: "twopair", idx: by[pairs[0]].slice(0, 2).concat(by[pairs[1]].slice(0, 2)) };
    if (pairs.length === 1) return { type: "pair", idx: by[pairs[0]].slice(0, 2) };
    return { type: "high", idx: [by[keys[0]][0]] };
  }

  // ---------------------------------------------------------------- dice kinds
  // col: [light, dark, pip colour]. fx(die, value) runs when the die is part of a scoring combo.
  const KINDS = {
    plain:     { name: "Bone Die", art: "bone", r: 0, col: ["#fffdf5", "#e6d9b8", "#2b2116"], desc: "A plain fossil-bone die." },
    amber:     { name: "Amber Die", art: "coin", r: 0, col: ["#fde68a", "#d97706", "#4a1d00"], desc: "+2 coins every time it scores.", fx: () => ({ g: 2 }) },
    lava:      { name: "Lava Die", art: "fire", r: 0, col: ["#fdba74", "#dc2626", "#fff7ed"], desc: "+4 Mult every time it scores.", fx: () => ({ m: 4 }) },
    glacier:   { name: "Glacier Die", art: "ice", r: 0, col: ["#f0f9ff", "#7dd3fc", "#0c4a6e"], desc: "+30 Chips every time it scores.", fx: () => ({ c: 30 }) },
    fern:      { name: "Fern Die", art: "herb", r: 1, col: ["#dcfce7", "#22c55e", "#14532d"], desc: "1 in 3 chance of +15 Mult when it scores.", fx: () => (Math.random() < 1 / 3 ? { m: 15 } : null) },
    chameleon: { name: "Chameleon Die", art: "lizard", r: 2, col: ["#f9a8d4", "#a78bfa", "#ffffff"], wild: true, desc: "Wild! Counts as whichever number makes your best hand." },
    boulder:   { name: "Boulder Die", art: "rock", r: 1, col: ["#d6d3d1", "#78716c", "#1c1917"], faces: [3, 4, 5, 6, 5, 6], desc: "Heavy. Its faces are 3, 4, 5, 6, 5, 6." },
    claw:      { name: "Raptor Claw Die", art: "dagger", r: 2, col: ["#fecaca", "#991b1b", "#fff1f2"], desc: "×1.5 Mult every time it scores.", fx: () => ({ x: 1.5 }) },
    egg:       { name: "Dino Egg Die", art: "egg", r: 1, col: ["#fefce8", "#bef264", "#365314"], desc: "Grows! +1 Mult the first time it scores, +2 the next, and so on forever.", fx: (d) => { d.n = (d.n || 0) + 1; return { m: d.n }; } },
    fossil:    { name: "Fossil Die", art: "spiral-shell", r: 1, col: ["#fef3c7", "#a16207", "#3b1d06"], desc: "+5 extra Chips per pip (a 6 gives +30).", fx: (d, v) => ({ c: 5 * v }) },
    sauropod:  { name: "Sleepy Sauropod Die", art: "sauropod", r: 2, col: ["#d1fae5", "#059669", "#022c22"], desc: "If it stays in your hand (not picked) when you score: ×1.5 Mult.", held: () => ({ x: 1.5 }) },
    crystal:   { name: "Crystal Die", art: "gem-stone", r: 2, col: ["#e0f2fe", "#818cf8", "#1e1b4b"], desc: "×2 Mult when it scores, but a 1 in 4 chance to shatter afterwards.", fx: () => ({ x: 2 }) },
    feather:   { name: "Feather Die", art: "feather", r: 1, col: ["#ecfeff", "#06b6d4", "#083344"], desc: "+1 reroll for this encounter whenever it is drawn into your hand." },
    tooth:     { name: "Sharp Tooth Die", art: "tooth", r: 0, col: ["#ffffff", "#cbd5e1", "#7f1d1d"], desc: "+6 Mult if it shows an even number.", fx: (d, v) => (v % 2 === 0 ? { m: 6 } : null) },
    spike:     { name: "Stego Spike Die", art: "cactus", r: 0, col: ["#bbf7d0", "#ea580c", "#1f2937"], desc: "+40 Chips if it shows a 5 or 6.", fx: (d, v) => (v >= 5 ? { c: 40 } : null) },
    compy:     { name: "Compy Die", art: "paw-prints", r: 0, col: ["#ecfccb", "#65a30d", "#1a2e05"], desc: "+8 Mult if it shows a 1 or 2.", fx: (d, v) => (v <= 2 ? { m: 8 } : null) },
    dung:      { name: "Coprolite Die", art: "pile-of-poo", r: 0, col: ["#d6b48a", "#7c4a1e", "#fff7ed"], desc: "+10 Chips and +1 coin when it scores. (It's fossilised dino poo.)", fx: () => ({ c: 10, g: 1 }) },
    obsidian:  { name: "Obsidian Die", art: "volcano", r: 2, col: ["#4b5563", "#111827", "#f97316"], desc: "+10 Chips and ×1.25 Mult when it scores.", fx: () => ({ c: 10, x: 1.25 }) },
    ptero:     { name: "Pterodactyl Die", art: "eagle", r: 2, col: ["#fed7aa", "#c2410c", "#431407"], desc: "Scores twice!", retrigger: true },
    ammonite:  { name: "Ammonite Die", art: "oyster", r: 1, col: ["#fbcfe8", "#be185d", "#500724"], desc: "If it stays in your hand (not picked) when you score: +1 coin.", held: () => ({ g: 1 }) },
    brachio:   { name: "Brachio Die", art: "palm-tree", r: 1, col: ["#bae6fd", "#15803d", "#052e16"], desc: "+3 Chips for every die in your bag.", fx: () => ({ c: 3 * S.G.bag.length }) },
    trike:     { name: "Trike Die", art: "shield", r: 1, col: ["#fde68a", "#65a30d", "#1a2e05"], desc: "+Mult equal to the number it shows.", fx: (d, v) => ({ m: v }) },
    mosquito:  { name: "Amber Mosquito Die", art: "mosquito", r: 2, col: ["#fcd34d", "#b45309", "#1c1917"], desc: "1 in 4 chance of ×2 Mult when it scores.", fx: () => (Math.random() < 0.25 ? { x: 2 } : null) },
  };
  const SPECIAL = Object.keys(KINDS).filter((k) => k !== "plain");
  const shortName = (k) => KINDS[k].name.replace(/ Die$/, "");
  const PRICE_R = [4, 6, 8];

  let uid = 1;
  function newDie(kind) {
    const d = { id: uid++, kind: kind || "plain", faces: (KINDS[kind || "plain"].faces || [1, 2, 3, 4, 5, 6]).slice(), v: 1 };
    return d;
  }
  const rollValue = (d) => d.faces[rand(6)];

  // ---------------------------------------------------------------- upgrades for an existing die
  const UPGRADES = {};
  SPECIAL.forEach((k) => {
    UPGRADES["inf_" + k] = { name: shortName(k) + " Essence", art: KINDS[k].art, r: KINDS[k].r, desc: "Turn one of your dice into a " + KINDS[k].name + ". " + KINDS[k].desc,
      can: (d) => d.kind !== k, apply: (d) => { d.kind = k; if (KINDS[k].faces) d.faces = KINDS[k].faces.slice(); } };
  });
  const faceUp = (name, art, r, desc, can, apply) => ({ name, art, r, desc, can, apply });
  Object.assign(UPGRADES, {
    chisel:  faceUp("Chisel", "hammer", 0, "Every 1 face on a die becomes a 2.", (d) => d.faces.includes(1), (d) => { d.faces = d.faces.map((f) => (f === 1 ? 2 : f)); }),
    polish:  faceUp("Field Polish", "sponge", 0, "A die's lowest face becomes a 6.", (d) => Math.min(...d.faces) < 6, (d) => { d.faces[d.faces.indexOf(Math.min(...d.faces))] = 6; }),
    etch:    faceUp("Bone Etching", "pick", 1, "A die's lowest face copies its highest face.", (d) => Math.min(...d.faces) < Math.max(...d.faces), (d) => { d.faces[d.faces.indexOf(Math.min(...d.faces))] = Math.max(...d.faces); }),
    sixer:   faceUp("Lucky Carving", "sparkles", 0, "A random face that isn't a 6 becomes a 6.", (d) => d.faces.some((f) => f !== 6), (d) => { const o = d.faces.map((f, i) => (f !== 6 ? i : -1)).filter((i) => i >= 0); d.faces[pick(o)] = 6; }),
    evens:   faceUp("Even Grind", "gear", 0, "Every odd face goes up by 1 (1→2, 3→4, 5→6).", (d) => d.faces.some((f) => f % 2), (d) => { d.faces = d.faces.map((f) => (f % 2 ? f + 1 : f)); }),
    odds:    faceUp("Odd Grind", "nut-and-bolt", 0, "Every even face goes down by 1 (2→1, 4→3, 6→5).", (d) => d.faces.some((f) => f % 2 === 0), (d) => { d.faces = d.faces.map((f) => (f % 2 ? f : f - 1)); }),
    snake:   faceUp("Snake Bones", "snake", 1, "All faces become 1. Brilliant with 1-loving trinkets!", (d) => d.faces.some((f) => f !== 1), (d) => { d.faces = [1, 1, 1, 1, 1, 1]; }),
    fossilize: faceUp("Fossilize", "rock", 2, "All of a die's faces become its highest face.", (d) => d.faces.some((f) => f !== Math.max(...d.faces)), (d) => { const m = Math.max(...d.faces); d.faces = d.faces.map(() => m); }),
    mutate:  faceUp("Wild Mutation", "dna", 0, "Re-roll all six faces of a die to random numbers. Risky!", () => true, (d) => { d.faces = d.faces.map(() => 1 + rand(6)); }),
    meal:    faceUp("Bone Meal", "seedling", 0, "A die gives +10 extra Chips whenever it scores.", () => true, (d) => { d.bc = (d.bc || 0) + 10; }),
    meal2:   faceUp("Super Bone Meal", "sheaf-of-rice", 1, "A die gives +25 extra Chips whenever it scores.", () => true, (d) => { d.bc = (d.bc || 0) + 25; }),
    steak:   faceUp("Raw Steak", "cut-of-meat", 0, "A die gives +2 extra Mult whenever it scores.", () => true, (d) => { d.bm = (d.bm || 0) + 2; }),
    steak2:  faceUp("Prime Steak", "meat-on-bone", 1, "A die gives +5 extra Mult whenever it scores.", () => true, (d) => { d.bm = (d.bm || 0) + 5; }),
    gild:    faceUp("Amber Polish", "money-bag", 0, "A die gives +1 coin whenever it scores.", () => true, (d) => { d.bg = (d.bg || 0) + 1; }),
    clone:   faceUp("Clone Lab", "test-tube", 2, "Add an exact copy of one of your dice to your bag.", () => true, (d) => { const c = JSON.parse(JSON.stringify(d)); c.id = uid++; S.G.bag.push(c); }),
    snack:   faceUp("Snack for Pip", "green-salad", 0, "Feed a die to Pip and remove it from your bag. Fewer dice = you draw your best ones more often.", () => S.G.bag.length > S.G.handSize, (d) => { S.G.bag.splice(S.G.bag.indexOf(d), 1); }),
  });
  const UP_IDS = Object.keys(UPGRADES);

  // ---------------------------------------------------------------- trinkets (about 140, partly generated)
  // fx(ctx, t) returns {c, m, x, g} or null. p = passive bonuses. desc can be a function of the owned trinket.
  const TR = {};
  const T = (id, o) => { o.price = o.price || [4, 6, 9][o.r] + (o.extra || 0); TR[id] = o; };
  const HT = {
    high: ["Lone Footprint", "footprints", 6, 40, 1.6], pair: ["Matching Eggs", "egg", 8, 50, 1.8], twopair: ["Twin Nests", "nest-with-eggs", 10, 70, 2],
    three: ["Three Palms", "palm-tree", 12, 80, 2.2], straight: ["Fossil Trail", "paw-prints", 12, 90, 2.2], fullhouse: ["Family Hut", "hut", 14, 100, 2.5],
    bigstraight: ["Long Neck", "sauropod", 16, 120, 2.8], four: ["Raptor Squad", "t-rex", 18, 130, 3], five: ["Great Eruption", "volcano", 22, 160, 3.5],
  };
  Object.keys(HT).forEach((h) => {
    const [nm, art, m, c, x] = HT[h], hn = HANDS[h].name;
    T("tot_" + h, { name: nm + " Totem", art, tag: "+M", r: 0, desc: "+" + m + " Mult if your hand contains a " + hn + ".", fx: (q) => (contains(q.type, h) ? { m } : null) });
    T("map_" + h, { name: nm + " Map", art, tag: "+C", r: 0, desc: "+" + c + " Chips if your hand contains a " + hn + ".", fx: (q) => (contains(q.type, h) ? { c } : null) });
    T("idol_" + h, { name: nm + " Idol", art, tag: "×", r: 2, desc: "×" + x + " Mult if your hand contains a " + hn + ".", fx: (q) => (contains(q.type, h) ? { x } : null) });
    T("hatch_" + h, { name: nm + " Hatchling", art, tag: "🌱", r: 1, desc: (t) => "Gains +1 Mult every time you score a hand containing a " + hn + ". (Now +" + ((t && t.n) || 0) + " Mult)",
      fx: (q, t) => { if (!contains(q.type, h)) return t.n ? { m: t.n } : null; t.n = (t.n || 0) + 1; return { m: t.n }; } });
  });
  const FACE_N = ["", "Single", "Two-Toe", "Three-Toe", "Four-Toe", "Five-Toe", "Six-Toe"];
  for (let v = 1; v <= 6; v++) {
    T("track" + v, { name: FACE_N[v] + " Track", art: "footprints", tag: String(v), r: 0, desc: "Each scoring " + v + " gives +15 Chips.", fx: (q) => { const n = q.sc.filter((d) => d.v === v).length; return n ? { c: 15 * n } : null; } });
    T("charm" + v, { name: "Lucky " + v + " Charm", art: "four-leaf-clover", tag: String(v), r: 0, desc: "Each scoring " + v + " gives +3 Mult.", fx: (q) => { const n = q.sc.filter((d) => d.v === v).length; return n ? { m: 3 * n } : null; } });
  }
  const GRP = { odd: ["Odd", "spiral-shell", (v) => v % 2 === 1, "odd"], even: ["Even", "balance-scale", (v) => v % 2 === 0, "even"], high: ["Mountain", "mountain", (v) => v >= 4, "4, 5 or 6"], low: ["Seedling", "seedling", (v) => v <= 3, "1, 2 or 3"] };
  Object.keys(GRP).forEach((g) => {
    const [nm, art, f, what] = GRP[g];
    T("gc_" + g, { name: nm + " Sketchbook", art, tag: "+C", r: 0, desc: "Each scoring " + what + " gives +10 Chips.", fx: (q) => { const n = q.sc.filter((d) => f(d.v)).length; return n ? { c: 10 * n } : null; } });
    T("gm_" + g, { name: nm + " Mask", art, tag: "+M", r: 0, desc: "Each scoring " + what + " gives +2 Mult.", fx: (q) => { const n = q.sc.filter((d) => f(d.v)).length; return n ? { m: 2 * n } : null; } });
  });
  SPECIAL.forEach((k) => {
    const nm = shortName(k), kn = KINDS[k].name;
    T("kk_" + k, { name: nm + " Keeper", art: KINDS[k].art, tag: "+M", r: 0, desc: "Each scoring " + kn + " gives +5 Mult.", fx: (q) => { const n = q.sc.filter((d) => d.kind === k).length; return n ? { m: 5 * n } : null; } });
    T("kn_" + k, { name: nm + " Nursery", art: KINDS[k].art, tag: "+C", r: 0, desc: "+15 Chips for every " + kn + " in your bag.", fx: () => { const n = S.G.bag.filter((d) => d.kind === k).length; return n ? { c: 15 * n } : null; } });
  });
  [["Lone Hunter", "bow-and-arrow", 20], ["Buddy System", "link", 12], ["Pack of Three", "paw-prints", 8], ["Herd of Four", "sauropod", 6], ["Full Stampede", "cyclone", 5]].forEach(([nm, art, m], i) => {
    const n = i + 1;
    T("play" + n, { name: nm, art, tag: n + "🎲", r: 0, desc: "+" + m + " Mult if you play exactly " + n + " " + (n > 1 ? "dice" : "die") + ".", fx: (q) => (q.played === n ? { m } : null) });
  });
  Object.entries({
    claw:      { name: "Sharp Claw", art: "dagger", tag: "+M", r: 0, desc: "+4 Mult.", fx: () => ({ m: 4 }) },
    bigclaw:   { name: "Big Claw", art: "axe", tag: "+M", r: 1, desc: "+9 Mult.", fx: () => ({ m: 9 }) },
    roar:      { name: "Mighty Roar", art: "high-voltage", tag: "+M", r: 2, desc: "+15 Mult.", fx: () => ({ m: 15 }) },
    coconut:   { name: "Coconut Stash", art: "coconut", r: 0, desc: "+3 Mult for every reroll you have left this encounter.", fx: (q) => (q.rerollsLeft ? { m: 3 * q.rerollsLeft } : null) },
    hoard:     { name: "Amber Hoard", art: "money-bag", r: 1, desc: "+1 Mult for every 4 coins you hold.", fx: (q) => (q.money >= 4 ? { m: Math.floor(q.money / 4) } : null) },
    pebble:    { name: "Shiny Pebble", art: "rock", r: 0, desc: "+1 coin every time you score a hand.", fx: () => ({ g: 1 }) },
    binoc:     { name: "Binoculars", art: "telescope", tag: "×", r: 1, desc: "×2 Mult on the first hand of each encounter.", fx: (q) => (q.handNo === 1 ? { x: 2 } : null) },
    last:      { name: "Last Stand", art: "hourglass-done", tag: "×", r: 2, desc: "×3 Mult on your final hand of an encounter.", fx: (q) => (q.last ? { x: 3 } : null) },
    crown:     { name: "Rex Crown", art: "crown", tag: "×", r: 2, desc: "×1.4 Mult. Always.", fx: () => ({ x: 1.4 }) },
    parkmap:   { name: "Park Map", art: "world-map", r: 1, desc: "+1 hand every encounter.", p: { hands: 1 } },
    lookout:   { name: "Pterodactyl Lookout", art: "eagle", r: 1, desc: "+2 rerolls every encounter.", p: { rerolls: 2 } },
    goldtooth: { name: "Gold Tooth", art: "tooth", r: 0, desc: "+3 coins at the end of every encounter.", p: { endRound: 3 } },
    patient:   { name: "Patient Hunter", art: "alarm-clock", tag: "×", r: 1, desc: "×2 Mult if you didn't reroll this hand.", fx: (q) => (q.rerollsUsed === 0 ? { x: 2 } : null) },
    rally:     { name: "Boomerang", art: "boomerang", r: 0, desc: "+8 Chips for every reroll used this encounter.", fx: (q) => (q.roundRerolls ? { c: 8 * q.roundRerolls } : null) },
    bigbag:    { name: "Big Backpack", art: "backpack", r: 0, desc: "+4 Chips for every die in your bag.", fx: () => ({ c: 4 * S.G.bag.length }) },
    collector: { name: "Collector's Cabinet", art: "trophy", r: 1, desc: "+3 Mult for every trinket you own.", fx: () => ({ m: 3 * S.G.trinkets.length }) },
    detective: { name: "Dino Detective", art: "magnifying-glass-tilted-left", r: 1, desc: "+2 Mult for every special die in your bag.", fx: () => { const n = S.G.bag.filter((d) => d.kind !== "plain").length; return n ? { m: 2 * n } : null; } },
    sleeping:  { name: "Sleeping Giant", art: "crescent-moon", tag: "×", r: 1, desc: "×1.6 Mult if you play 3 or fewer dice.", fx: (q) => (q.played <= 3 ? { x: 1.6 } : null) },
    evensteve: { name: "Even Steven", art: "balance-scale", tag: "×", r: 1, desc: "×1.5 Mult if every die you played is even.", fx: (q) => (q.playedVals.every((v) => v % 2 === 0) ? { x: 1.5 } : null) },
    oddsquad:  { name: "Odd Squad", art: "spiral-shell", tag: "×", r: 1, desc: "×1.5 Mult if every die you played is odd.", fx: (q) => (q.playedVals.every((v) => v % 2 === 1) ? { x: 1.5 } : null) },
    midnight:  { name: "Midnight Snack", art: "fortune-cookie", r: 0, desc: "+10 Mult while your score is under half the target.", fx: (q) => (q.roundScore * 2 < q.target ? { m: 10 } : null) },
    eggtimer:  { name: "Egg Timer", art: "bell", r: 0, desc: "+3 Mult for every hand already played this encounter.", fx: (q) => (q.handNo > 1 ? { m: 3 * (q.handNo - 1) } : null) },
    digsite:   { name: "Dig Site", art: "pick", r: 0, desc: "+1 coin for every scoring 1.", fx: (q) => { const n = q.sc.filter((d) => d.v === 1).length; return n ? { g: n } : null; } },
    nestegg:   { name: "Nest Egg", art: "basket", r: 1, desc: "Interest limit raised from 5 to 10 coins.", p: { interest: 5 } },
    badge:     { name: "Ranger Badge", art: "sports-medal", r: 0, desc: "+6 coins every time you calm a boss.", p: { bossCash: 6 } },
    echo:      { name: "Echo Fossil", art: "dizzy", r: 2, desc: "The first scoring die scores one extra time.", echo: true },
    thunder:   { name: "Thunder Egg", art: "cloud-with-lightning", r: 0, desc: "+30 Chips and +3 Mult.", fx: () => ({ c: 30, m: 3 }) },
    sunrise:   { name: "Morning Sun", art: "sun", r: 0, desc: "+50 Chips on the first hand of each encounter.", fx: (q) => (q.handNo === 1 ? { c: 50 } : null) },
    moai:      { name: "Stone Head", art: "moai", tag: "×", r: 2, desc: (t) => "×1 Mult, plus ×0.25 for every boss you have calmed. (Now ×" + (1 + 0.25 * ((S.G && S.G.bosses) || 0)) + ")", fx: () => (S.G.bosses ? { x: 1 + 0.25 * S.G.bosses } : null) },
    chopper:   { name: "Escape Chopper", art: "helicopter", r: 0, desc: "+20 Mult on your final hand of an encounter.", fx: (q) => (q.last ? { m: 20 } : null) },
    dnalab:    { name: "DNA Lab", art: "dna", r: 0, desc: "Each scoring special die gives +12 Chips.", fx: (q) => { const n = q.sc.filter((d) => d.kind !== "plain").length; return n ? { c: 12 * n } : null; } },
    microscope:{ name: "Microscope", art: "microscope", r: 0, desc: "+2 Mult for every scoring die.", fx: (q) => ({ m: 2 * q.sc.length }) },
    mutagen:   { name: "Mutagen", art: "test-tube", r: 0, desc: "+Mult equal to your highest scoring die.", fx: (q) => ({ m: Math.max(...q.sc.map((d) => d.v)) }) },
    bulb:      { name: "Bright Idea", art: "light-bulb", tag: "×", r: 2, desc: "×1.15 Mult for every different number among your scoring dice.", fx: (q) => ({ x: Math.round(Math.pow(1.15, new Set(q.sc.map((d) => d.v)).size) * 100) / 100 }) },
    pineapple: { name: "Tropical Treat", art: "pineapple", r: 0, desc: "+1 extra coin for every hand left at the end of an encounter.", p: { perHand: 1 } },
    compass:   { name: "Brass Compass", art: "compass", r: 2, desc: "Draw 1 extra die every hand.", p: { handSize: 1 }, extra: 2 },
  }).forEach(([id, o]) => T(id, o));
  const TR_IDS = Object.keys(TR);
  const trDesc = (id, t) => (typeof TR[id].desc === "function" ? TR[id].desc(t) : TR[id].desc);
  const KIND_IDS_NEW = SPECIAL;

  // ---------------------------------------------------------------- story
  const CAST = {
    mara:  { name: "Dr. Mara Quill", art: "woman-scientist", col: "#34d399" },
    boone: { name: "Ranger Boone", art: "cowboy-hat-face", col: "#fbbf24" },
    pip:   { name: "Pip", art: "sauropod", col: "#86efac" },
    vane:  { name: "Cornelius Vane", art: "man-in-tuxedo", col: "#f87171" },
    narr:  { name: "", art: "national-park", col: "#e7e5e4" },
  };
  // boss effects
  const BOSSFX = {
    mutiny: { desc: "Sickle has snatched your first trinket. It won't trigger.", mutiny: true },
    honk:   { desc: "Her deafening honk costs you 1 hand.", h: -1 },
    stubborn: { desc: "Only hands of 3 or more dice impress him. Smaller hands score 0.", minPlay: 3 },
    storm:  { desc: "Her shrieks shake your aim: 1 fewer reroll this encounter.", rr: -1 },
    tyrant: { desc: "Base Mult of every hand is halved, and 1 fewer reroll this encounter.", halve: true, rr: -1 },
  };
  const CHAPTERS = [
    { area: "Welcome to Prehistoria", place: "Visitor Centre Ruins", pal: 0,
      foes: [{ name: "Curious Compys", sil: "velociraptor", col: "#a3e635", small: true }, { name: "Gallimimus Stampede", sil: "parasaurolophus", col: "#fbbf24" }, { name: "Sickle, the Raptor Alpha", sil: "velociraptor", col: "#f87171", fx: "mutiny" }],
      intro: [["narr", "The supply boat drops you on Amber Isle at dawn. The great gates of Prehistoria Park hang wide open. Something has gone very wrong."],
        ["mara", "{name}! Thank goodness you came. I'm Dr. Mara Quill. The dinosaurs have broken out of every paddock."],
        ["mara", "These are the Fossil Dice. For thousands of years the island's dinosaurs have listened to their rattle. Roll well, and even a raptor will calm right down."],
        ["boone", "Ranger Boone. The park's founder, Cornelius Vane, stole the Heartstone that kept this island peaceful. It shattered into five shards, and each alpha dinosaur grabbed one."],
        ["pip", "Mweep!"],
        ["mara", "Oh! A baby brachiosaurus. Looks like you've got a fan. Let's call her Pip."],
        ["mara", "Pick the dice that make a combo, then score them. Reach each dinosaur's Calm target before you run out of hands. Ready?"]],
      preboss: [["boone", "Watch yourself. That's Sickle, the raptor alpha. Smart, fast, and she loves shiny things."], ["narr", "Sickle darts past and snatches the first trinket from your belt!"]],
      outro: [["mara", "You did it! Sickle is purring like a kitten. And look: the first Heartstone shard!"], ["pip", "Mweep mweep!"], ["boone", "Next stop, the Whispering River. Stay sharp, {name}."]] },
    { area: "The Whispering River", place: "Giant Fern Valley", pal: 1,
      foes: [{ name: "Dimorphodon Divebombers", sil: "pterodactylus", col: "#7dd3fc", small: true }, { name: "Sauropod Crossing", sil: "sauropod-head", col: "#86efac" }, { name: "Honk, the Herd Matriarch", sil: "parasaurolophus", col: "#f472b6", fx: "honk" }],
      intro: [["narr", "The river winds through ferns taller than houses. Somewhere upstream, something is honking."],
        ["mara", "Parasaurolophus! They can honk loud enough to rattle your teeth. Their matriarch, Honk, has the second shard."],
        ["vane", "*crackle* Whoever you are, stop meddling. Those shards are MY property. *crackle*"],
        ["boone", "Vane. So he's still on the island. Keep moving."]],
      preboss: [["mara", "Here she comes! Cover your ears!"], ["narr", "HOOOOONK! The noise rattles you so much you lose a whole hand."]],
      outro: [["boone", "Two shards. Vane isn't going to like that."], ["pip", "Mweep!"], ["narr", "Pip has learned to carry dice in her mouth. Mostly she just drools on them."]] },
    { area: "The Old Paddocks", place: "Herbivore Fields", pal: 2,
      foes: [{ name: "Raptor Scouts", sil: "velociraptor", col: "#fb923c", small: true }, { name: "The Restless Bone Yard", sil: "dinosaur-bones", col: "#e7e5e4" }, { name: "Old Three-Horn", sil: "triceratops-head", col: "#a78bfa", fx: "stubborn" }],
      intro: [["narr", "The sun sinks low over the herbivore paddocks. Broken fences, abandoned jeeps, and very big footprints."],
        ["boone", "Old Three-Horn has lived here longer than the park itself. Stubborn as a mule and twice as grumpy."],
        ["mara", "He won't even look at small hands, {name}. You'll need to play at least three dice to impress him."],
        ["pip", "Mweep?"], ["mara", "Yes Pip, he's big. You'll be bigger one day."]],
      preboss: [["narr", "The ground shakes. Old Three-Horn lowers his horns and snorts."], ["boone", "Three dice or more, {name}. Don't be shy."]],
      outro: [["mara", "Three shards! The Heartstone is starting to glow again."], ["vane", "*crackle* Enjoy it while it lasts. I have a helicopter and a very big net. *crackle*"], ["boone", "We need to get to the Smoking Ridge before he does."]] },
    { area: "Smoking Ridge", place: "Volcano Aviary", pal: 3,
      foes: [{ name: "Ash Gliders", sil: "pterodactylus", col: "#fdba74", small: true }, { name: "Lava Herd", sil: "parasaurolophus", col: "#f97316" }, { name: "Skyshriek, Pteranodon Queen", sil: "pterodactylus", col: "#fde047", fx: "storm" }],
      intro: [["narr", "Hot ash drifts across the sky. The old aviary dome sits cracked open on the volcano's edge."],
        ["mara", "The pteranodons nest up here. Their queen, Skyshriek, guards the fourth shard."],
        ["pip", "Mweep! Mweep!"], ["boone", "Pip's grown a whole metre since we met. She can see over the jeep now."],
        ["vane", "*crackle* My helicopter is already circling, {name}. You'll never reach her first. *crackle*"]],
      preboss: [["narr", "A shriek splits the air. Skyshriek dives, and your hands start shaking."], ["mara", "Steady, {name}. Fewer rerolls, so make them count."]],
      outro: [["narr", "Skyshriek settles onto her nest, calm at last. Vane's helicopter peels away empty-handed."], ["boone", "Four shards. Only one left, and we all know who has it."], ["mara", "Thunderjaw. The Queen of Amber Isle."]] },
    { area: "Thunderjaw's Kingdom", place: "The Ancient Crater", pal: 4,
      foes: [{ name: "Raptor Honour Guard", sil: "velociraptor", col: "#c4b5fd", small: true }, { name: "Guardians of the Bone Throne", sil: "t-rex-skull", col: "#e7e5e4" }, { name: "Thunderjaw, Queen of Amber Isle", sil: "dinosaur-rex", col: "#ef4444", fx: "tyrant" }],
      intro: [["narr", "A storm rolls over the ancient crater at the heart of the island. Lightning shows a huge shape pacing in the dark."],
        ["vane", "Ha! There you are. Hand over the four shards, and I'll let you leave on my helicopter."],
        ["pip", "MWEEEP!"], ["narr", "Pip stomps on Vane's foot. He hops away howling, straight into a muddy swamp."],
        ["boone", "Good girl, Pip. Now, {name}... the big one."], ["mara", "Every roll you've made has led to this. Let's finish it."]],
      preboss: [["narr", "The earth trembles. Thunderjaw steps out of the storm, the last shard glowing in her jaws."], ["mara", "She's the strongest dinosaur on the island. Every hand's Mult is halved. Give it everything!"]],
      outro: [["narr", "Thunderjaw lowers her great head and gently drops the last shard at your feet."],
        ["mara", "The Heartstone is whole again! Listen... the whole island has gone quiet."],
        ["boone", "Vane's been arrested by his own security team. Turns out they didn't like being chased by raptors either."],
        ["pip", "Mweep!"], ["narr", "Pip, now taller than the gate, nuzzles you goodbye. Amber Isle is safe, thanks to you, {name}."]] },
  ];
  const ENC_NAME = ["Encounter", "Big Encounter", "Boss"];
  const BASE = [210, 560, 1500, 3700, 8000];
  const ENC_MUL = [1, 1.5, 2], ENC_PAY = [3, 4, 5];
  const target = (ch, b) => Math.round((BASE[ch] * ENC_MUL[b]) / 5) * 5;
  const STEPS = ["e0", "event", "e1", "e2"];       // per chapter: encounter, event, big encounter, boss

  // ---------------------------------------------------------------- events (choices between fights)
  function giveTrinket(r) {
    if (S.G.trinkets.length >= 5) { S.G.money += 4; return "Your trinket belt is full, so you sell it straight away for 4 coins."; }
    const pool = TR_IDS.filter((id) => !owns(id) && TR[id].r >= r);
    const id = pick(pool); S.G.trinkets.push({ id });
    return "You got the <b>" + TR[id].name + "</b>: " + trDesc(id) ;
  }
  const levelRandom = () => { const h = pick(Object.keys(HANDS)); S.G.levels[h] = lvl(h) + 1; return "<b>" + HANDS[h].name + "</b> levelled up to level " + (lvl(h) + 1) + "!"; };
  const EVENTS = {
    trike: { art: "adhesive-bandage", title: "A Tangled Triceratops", text: "A baby triceratops is caught in old fence wire. It squeaks at you hopefully.",
      opts: [["Free it (costs 3 coins for wire cutters)", (G) => G.money >= 3, (G) => { G.money -= 3; return "The little trike bounds off, then comes back with something shiny in its beak. " + giveTrinket(1); }],
        ["Walk on by", null, () => "Pip gives you a very disappointed look."]] },
    jeep: { art: "pickup-truck", title: "Abandoned Jeep", text: "A park jeep lies on its side, covered in claw marks. The glovebox is still shut.",
      opts: [["Search the glovebox", null, (G) => { G.money += 6; return "Six coins and a half-eaten sandwich. You keep the coins."; }],
        ["Fix the radio", null, () => "You tune in to a park training tape about dinosaur behaviour. " + levelRandom()]] },
    nest: { art: "nest-with-eggs", title: "A Mysterious Nest", text: "Three speckled eggs sit in a nest of ferns. One of them is wobbling.",
      opts: [["Take the wobbly egg", null, (G) => { G.bag.push(newDie("egg")); return "You add a <b>Dino Egg Die</b> to your bag. It grows stronger every time it scores!"; }],
        ["Leave the nest alone", null, (G) => { G.money += 3; return "Mara is proud of you. She slips you 3 coins from the research budget."; }]] },
    mine: { art: "pick", title: "Amber Mine", text: "An old amber mine glitters in the cliff. The tunnel looks... a bit wobbly.",
      opts: [["Dig deep (50/50)", null, (G) => { if (Math.random() < 0.5) { G.money += 12; return "Jackpot! You find 12 coins' worth of amber."; } return "Just rocks. And a very cross beetle."; }],
        ["Leave it", null, () => "Boone nods. \"Smart. Those tunnels collapse.\""]] },
    trader: { art: "lizard", title: "The Compy Trader", text: "A compsognathus in a tiny waistcoat has laid out a blanket of trinkets. It chirps a price: 4 coins.",
      opts: [["Buy a mystery trinket (4 coins)", (G) => G.money >= 4, (G) => { G.money -= 4; return giveTrinket(0); }],
        ["Shoo it away", null, () => "The compy steals your bootlace on its way out."]] },
    shrine: { art: "moai", title: "The Ancient Shrine", text: "A stone head watches over an offering bowl. Fossil dice lie scattered at its base.",
      opts: [["Offer a plain Bone Die", (G) => G.bag.some((d) => d.kind === "plain") && G.bag.length > G.handSize, (G) => {
        G.bag.splice(G.bag.findIndex((d) => d.kind === "plain"), 1);
        const d = pick(G.bag), k = pick(SPECIAL.filter((x) => KINDS[x].r >= 1)); d.kind = k; if (KINDS[k].faces) d.faces = KINDS[k].faces.slice();
        return "The stone eyes glow. One of your dice becomes a <b>" + KINDS[k].name + "</b>!"; }],
        ["Say a quick prayer", null, (G) => { G.money += 2; return "You find 2 coins in the offering bowl. Probably fine to keep."; }]] },
    spring: { art: "droplet", title: "Hot Spring", text: "Steam rises from a warm volcanic pool. Pip is already wading in.",
      opts: [["Rest and study your notes", null, () => levelRandom()], ["Give Pip a bath", null, (G) => { G.bag.forEach((d) => (d.bc = (d.bc || 0) + 3)); return "Pip shakes herself dry all over your dice. Weirdly, they all now give <b>+3 Chips</b> when they score."; }]] },
    lab: { art: "test-tube", title: "Vane's Secret Lab", text: "A hidden lab full of humming machines. One is labelled CLONER (DO NOT TOUCH).",
      opts: [["Touch it", null, (G) => { const d = pick(G.bag), c = JSON.parse(JSON.stringify(d)); c.id = uid++; G.bag.push(c); return "Bzzzt! Your <b>" + KINDS[d.kind].name + "</b> was cloned into your bag."; }],
        ["Smash it", null, (G) => { G.money += 5; return "You sell the spare parts to Boone for 5 coins."; }]] },
    tourist: { art: "camera", title: "A Lost Tourist", text: "A tourist in a very small hat is hiding up a tree, clutching a camera.",
      opts: [["Guide them to safety", null, (G) => { G.money += 5; return "They tip you 5 coins and take a selfie with Pip."; }],
        ["Sell them a map (8 coins)", null, (G) => { G.money += 8; return "They pay 8 coins for a map you drew on a napkin. Boone frowns at you."; }]] },
    grove: { art: "pineapple", title: "Fruit Grove", text: "Wild pineapples and coconuts grow everywhere. Pip's tummy rumbles.",
      opts: [["Feed Pip", null, (G) => { G.bag.push(newDie("brachio")); return "Pip munches happily, then coughs up a <b>Brachio Die</b>. Gross, but useful!"; }],
        ["Pick fruit to sell", null, (G) => { G.money += 4; return "You sell a basket of fruit for 4 coins."; }]] },
  };
  const EVENT_IDS = Object.keys(EVENTS);

  // ---------------------------------------------------------------- state
  const S = { screen: "title", G: null, R: null, shop: null, talk: null, ev: null, packOpen: null, pending: null, best: +store.get(BEST) || 0 };
  const owns = (id) => S.G.trinkets.some((t) => t.id === id);
  const lvl = (type) => S.G.levels[type] || 0;
  const pass = (k) => S.G.trinkets.reduce((s, t) => s + ((TR[t.id].p && TR[t.id].p[k]) || 0), 0);
  const ch = () => CHAPTERS[S.G.ch];
  const foe = () => ch().foes[S.G.enc];
  const bossFx = () => (S.R && S.R.boss ? BOSSFX[S.R.boss] : {});
  const handsMax = () => 4 + pass("hands") + (bossFx().h || 0);
  // Rerolls are a pool shared by every hand in an encounter (they do not reset after scoring).
  const rerollsMax = () => Math.max(0, 3 + pass("rerolls") + (bossFx().rr || 0));
  const handSize = () => Math.min(8, S.G.handSize + pass("handSize"));
  function saveBest(n) { if (n > S.best) { S.best = n; store.set(BEST, n); } }

  function newRun(mode, name) {
    uid = 1;
    S.G = { mode, name: name || "Ranger", ch: 0, step: 0, enc: 0, money: 4, bag: Array.from({ length: 8 }, () => newDie("plain")), handSize: 5, trinkets: [], levels: {}, bosses: 0, seen: [], uid: 0 };
    S.R = null; S.shop = null; S.packOpen = null; S.pending = null;
    checkpoint();
  }
  function snapshot() { S.G.uid = uid; return JSON.parse(JSON.stringify(S.G)); }
  function autosave() { if (!S.G) return; store.set(SAVE, { G: snapshot(), screen: S.screen === "shop" ? "shop" : "map", shop: S.screen === "shop" ? S.shop : null, packOpen: S.screen === "shop" ? S.packOpen : null }); }
  function checkpoint() { store.set(CKPT, snapshot()); autosave(); }
  function loadGame(sv) { S.G = sv.G; uid = sv.G.uid || 1000; S.shop = sv.shop; S.packOpen = sv.packOpen; S.screen = sv.screen; S.R = null; render(); if (S.packOpen) showPack(); }

  // ---------------------------------------------------------------- hand resolving & scoring
  function resolve(dice) {
    const vals = dice.map((d) => d.v);
    const wilds = dice.map((d, i) => (KINDS[d.kind].wild ? i : -1)).filter((i) => i >= 0).slice(0, 3);
    if (!wilds.length) return Object.assign(classify(vals), { vals });
    let best = null;
    const total = Math.pow(6, wilds.length);
    for (let n = 0; n < total; n++) {
      const v = vals.slice();
      let x = n;
      wilds.forEach((wi) => { v[wi] = 1 + (x % 6); x = Math.floor(x / 6); });
      const cls = classify(v);
      const key = (9 - HAND_ORDER.indexOf(cls.type)) * 1000 + cls.idx.reduce((s, i) => s + v[i], 0);
      if (!best || key > best.key) best = { key, cls, v };
    }
    return Object.assign({}, best.cls, { vals: best.v });
  }
  const baseOf = (type) => {
    const H = HANDS[type], l = lvl(type);
    let m = H.m + H.lm * l;
    if (bossFx().halve) m = Math.max(1, Math.floor(m / 2));
    return { c: H.c + H.lc * l, m };
  };
  const pipChips = (v) => v;

  // Picked dice (indexes into the hand) form the hand; only dice in the combo score.
  function selRes() {
    const R = S.R, ids = [...R.held].sort((a, b) => a - b);
    if (!ids.length) return null;
    const res = resolve(ids.map((i) => R.hand[i]));
    return { ids, res, combo: res.idx.slice().sort((a, b) => a - b).map((k) => ids[k]) };
  }
  function computeScore() {
    const g = S.G, R = S.R, sr = selRes(), res = sr.res, b = baseOf(res.type);
    const events = [{ src: "hand", c: b.c, m: b.m }];
    const sc = sr.combo.map((i) => ({ i, v: res.vals[sr.ids.indexOf(i)], kind: R.hand[i].kind, die: R.hand[i] }));
    const shatter = [];
    sc.forEach((d, n) => {
      let times = KINDS[d.kind].retrigger ? 2 : 1;
      if (n === 0 && g.trinkets.some((t) => TR[t.id].echo)) times++;
      for (let k = 0; k < times; k++) {
        const ev = { src: { die: d.i }, c: pipChips(d.v) + (d.die.bc || 0), m: d.die.bm || 0, g: d.die.bg || 0 };
        const kf = KINDS[d.kind].fx && KINDS[d.kind].fx(d.die, d.v);
        if (kf) { ev.c += kf.c || 0; ev.m += kf.m || 0; ev.g += kf.g || 0; if (kf.x) ev.x = kf.x; }
        events.push(ev);
      }
      if (d.kind === "crystal" && Math.random() < 0.25) shatter.push(d.die);
    });
    R.hand.forEach((d, i) => { if (!R.held.has(i) && KINDS[d.kind].held) events.push(Object.assign({ src: { die: i } }, KINDS[d.kind].held())); });
    const ctx = { type: res.type, sc, played: sr.ids.length, playedVals: sr.ids.map((i) => res.vals[sr.ids.indexOf(i)]), handNo: R.handNo, last: R.hands === 1,
      rerollsLeft: R.rerolls, rerollsUsed: R.usedThisHand, roundRerolls: R.usedRound, money: g.money, roundScore: R.score, target: R.target };
    g.trinkets.forEach((t, j) => {
      if (!TR[t.id].fx || (bossFx().mutiny && j === 0)) return;
      const e = TR[t.id].fx(ctx, t);
      if (e) events.push(Object.assign({ src: { tr: j } }, e));
    });
    let chips = 0, mult = 0, money = 0;
    for (const e of events) { chips += e.c || 0; mult += e.m || 0; if (e.x) mult *= e.x; money += e.g || 0; }
    let total = Math.floor(chips * mult);
    const snub = bossFx().minPlay && sr.ids.length < bossFx().minPlay;
    if (snub) total = 0;
    return { type: res.type, sc, events, total, money, shatter, snub };
  }

  // ---------------------------------------------------------------- DOM helpers
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const faceHtml = (v) => { let h = ""; for (let i = 0; i < 9; i++) h += PIPS[v].includes(i) ? '<i class="pip"></i>' : "<i></i>"; return h; };
  const dieStyle = (d) => { const c = KINDS[d.kind].col; return "--d1:" + c[0] + ";--d2:" + c[1] + ";--pip:" + c[2]; };
  const dieBadge = (d) => (d.kind !== "plain" ? '<span class="kb">' + ic(KINDS[d.kind].art) + "</span>" : "") + (d.bc || d.bm || d.bg ? '<span class="plus">+</span>' : "");
  const dieMini = (d, v) => '<span class="die mini" style="' + dieStyle(d) + '"><span class="face">' + faceHtml(v || Math.max(...d.faces)) + "</span>" + dieBadge(d) + "</span>";
  const facesHtml = (d) => '<span class="faces">' + d.faces.map((f) => "<i>" + f + "</i>").join("") + "</span>";
  const dieInfo = (d) => {
    const extra = [d.bc ? "+" + d.bc + " Chips" : "", d.bm ? "+" + d.bm + " Mult" : "", d.bg ? "+" + d.bg + " coin" : "", d.n ? "grown +" + d.n : ""].filter(Boolean).join(", ");
    return "<b>" + KINDS[d.kind].name + "</b>" + facesHtml(d) + "<small>" + KINDS[d.kind].desc + (extra ? ' <span class="ex">Bonus: ' + extra + " when it scores.</span>" : "") + "</small>";
  };
  const dieEl = (i) => document.querySelector('.tray [data-i="' + i + '"]');
  let toastT = 0;
  function toast(msg, ms) { const t = $("toast"); t.innerHTML = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms || 2600); }
  function modal(html) { $("mbox").innerHTML = html; $("modal").classList.add("show"); }
  function closeModal() { $("modal").classList.remove("show"); }
  let fstack = 0;
  function floatAt(el, text, cls) {
    if (!el) return;
    const r = el.getBoundingClientRect(), d = document.createElement("div");
    d.className = "float " + cls; d.textContent = text;
    d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height / 2 - 10 - (fstack++ % 3) * 22) + "px";
    document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
  }
  const bump = (el) => { if (!el) return; el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); };
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? (n / 1e3).toFixed(1) + "K" : String(n));
  const say = (s) => String(s).replace(/\{name\}/g, esc(S.G ? S.G.name : "Ranger"));


  // ---------------------------------------------------------------- title lettering & mascot (original art)
  // Letters use the Luckiest Guy font (Apache 2.0), dressed up with spikes, spots and footprints.
  const ADV = { D: 58.3, I: 29.8, N: 70.4, O: 63.8, C: 51.5, E: 47.9 };
  const FOOT = "M0 14C-7 14-9 7-6 2L-14-10C-16-14-12-17-9-14L-3-5-3-16C-3-21 3-21 3-16L3-5 9-14C12-17 16-14 14-10L6 2C9 7 7 14 0 14Z";
  function dinoLogo() {
    const CAP = 70, rows = [
      [["D", "#5a3412", { foot: 1 }], ["I", "#8f6d16", { top: 3, left: 1, spots: 1 }], ["N", "#1f5a17", { left: 1, spots: 1, top: 2 }], ["O", "#2f9a22", { round: 1, foot: 1 }]],
      [["D", "#2f9a22", { top: 4, foot: 1 }], ["I", "#5a3412", { left: 1, spots: 1, top: 3 }], ["C", "#8f6d16", { round: 1, spots: 1 }], ["E", "#1f5a17", { left: 1, top: 3, spots: 1 }]],
    ];
    const GAP = 12, W = 300;
    let defs = "", body = "", n = 0;
    rows.forEach((row, ri) => {
      const total = row.reduce((s, [c]) => s + ADV[c], 0) + GAP * (row.length - 1);
      let x = (W - total) / 2;
      const base = 100 + ri * 112;
      row.forEach(([c, col, o]) => {
        const w = ADV[c], top = base - CAP, id = "lc" + n++;
        let back = "";
        if (o.top) for (let k = 0; k < o.top; k++) { const cx = x + w * (0.22 + (0.56 * k) / Math.max(1, o.top - 1)) * (o.top === 1 ? 1 : 1), h = 13 + ((k * 7) % 3) * 4; back += '<path d="M' + (cx - 6).toFixed(1) + " " + (top + 4) + " L" + cx.toFixed(1) + " " + (top - h) + " L" + (cx + 6).toFixed(1) + " " + (top + 4) + 'Z"/>'; }
        if (o.left) for (let k = 0; k < 5; k++) { const cy = top + 8 + k * 13; back += '<path d="M' + (x + 4) + " " + (cy - 5) + " L" + (x - 11) + " " + (cy + 1) + " L" + (x + 4) + " " + (cy + 7) + 'Z"/>'; }
        if (o.round) { const cx = x + w / 2, cy = base - CAP / 2, rr = CAP / 2 + 3; for (let a = (c === "C" ? 75 : 30); a <= 210; a += 30) { const t = (a * Math.PI) / 180, t1 = t - 0.2, t2 = t + 0.2;
          back += '<path d="M' + (cx + Math.cos(t1) * rr).toFixed(1) + " " + (cy - Math.sin(t1) * rr).toFixed(1) + " L" + (cx + Math.cos(t) * (rr + 13)).toFixed(1) + " " + (cy - Math.sin(t) * (rr + 13)).toFixed(1) + " L" + (cx + Math.cos(t2) * rr).toFixed(1) + " " + (cy - Math.sin(t2) * rr).toFixed(1) + 'Z"/>'; } }
        const txt = '<text x="' + x.toFixed(1) + '" y="' + base + '">' + c + "</text>";
        defs += '<clipPath id="' + id + '">' + txt + "</clipPath>";
        let deco = "", fill = "";
        if (o.foot) fill = '<ellipse cx="' + (x + w / 2).toFixed(1) + '" cy="' + (base - CAP / 2) + '" rx="' + (w * 0.3).toFixed(1) + '" ry="' + (CAP * 0.33).toFixed(1) + '" fill="' + col + '"/>';   // fill the letter's hole so the footprint sits on solid colour
        let foot = "";
        if (o.foot) foot = '<path fill="#fbf3dc" transform="translate(' + (x + w / 2).toFixed(1) + " " + (base - CAP / 2 + 2) + ') rotate(-15) scale(1.05)" d="' + FOOT + '"/>';
        if (o.spots) [[0.35, 0.22, 4, 5.5], [0.6, 0.45, 3.5, 4.5], [0.3, 0.68, 5, 4], [0.62, 0.82, 3, 3.5], [0.45, 0.58, 2.5, 3]].forEach(([fx, fy, rx, ry]) => { deco += '<ellipse cx="' + (x + w * fx).toFixed(1) + '" cy="' + (top + CAP * fy).toFixed(1) + '" rx="' + rx + '" ry="' + ry + '"/>'; });
        body += '<g fill="' + col + '">' + back + '</g><text x="' + x.toFixed(1) + '" y="' + base + '" fill="' + col + '" stroke="#fbf3dc" stroke-width="6" paint-order="stroke" stroke-linejoin="round">' + c + "</text>" + fill + foot +
          '<g fill="#fbf3dc" clip-path="url(#' + id + ')">' + deco + "</g>";
        x += w + GAP;
      });
    });
    return '<svg class="dlogo" viewBox="0 0 ' + W + ' 222" xmlns="http://www.w3.org/2000/svg" font-family="Luckiest Guy" font-size="100"><defs>' + defs + "</defs>" + body + "</svg>";
  }
  // A friendly cartoon T-rex (original drawing).
  function cartoonRex() {
    const O = 'stroke="#1d2b12" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
    const spikes = [[118, 66, 28], [128, 88, 35], [138, 110, 40], [149, 132, 45], [162, 152, 52], [177, 168, 60], [192, 180, 68]].map(([x, y, a]) =>
      '<path transform="translate(' + x + " " + y + ") rotate(" + a + ')" d="M-9 4 L0 -16 L9 4Z" fill="#5fa8e0" ' + O + "/>").join("");
    return '<svg class="rex" viewBox="0 0 230 240" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="120" cy="232" rx="78" ry="7" fill="rgba(0,0,0,.25)"/>' + spikes +
      '<path d="M135 128 C170 150 200 172 224 196 C200 200 168 200 140 200Z" fill="#8bc34a" ' + O + "/>" +
      '<path d="M150 185 C160 205 168 218 176 226 L144 228 C140 214 136 200 138 190Z" fill="#6fa83a" ' + O + "/>" +
      '<path d="M96 78 C124 80 146 112 156 146 C164 172 160 196 140 206 L96 210 C72 204 66 170 70 136 C73 110 80 88 96 78Z" fill="#8bc34a" ' + O + "/>" +
      '<path d="M92 104 C80 130 80 172 100 206 L124 206 C104 176 98 140 106 110Z" fill="#fbf6e2"/>' +
      '<path d="M96 166 C80 178 84 206 92 228 L136 228 C140 214 154 192 148 174 C140 160 110 156 96 166Z" fill="#8bc34a" ' + O + "/>" +
      '<path d="M104 184 C112 180 122 182 128 190" fill="none" ' + O + ' stroke-width="3"/>' +
      '<path d="M94 228 l7 -8 6 8 6 -8 6 8Z" fill="#fff" ' + O + ' stroke-width="2.5"/>' +
      [[126, 104, 6, 4], [138, 124, 4, 3], [118, 92, 3, 2.5], [146, 140, 5, 3.5]].map(([x, y, rx, ry]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#4caf50"/>').join("") +
      '<path d="M8 58 C2 34 20 12 52 10 C82 8 106 18 116 40 C124 58 118 80 104 90 C88 100 58 100 36 94 C18 88 12 76 8 58Z" fill="#8bc34a" ' + O + "/>" +
      '<path d="M18 70 C40 86 80 84 108 70" fill="none" ' + O + ' stroke-width="3.5"/>' +
      '<path d="M30 76 l4 8 4 -7Z M62 82 l4 8 4 -8Z M88 78 l4 8 3 -9Z" fill="#fff" ' + O + ' stroke-width="2"/>' +
      '<ellipse cx="26" cy="40" rx="5" ry="6.5" fill="#1d2b12" transform="rotate(-20 26 40)"/>' +
      '<ellipse cx="88" cy="32" rx="13" ry="14" fill="#fff" ' + O + '/><circle cx="84" cy="34" r="5.5" fill="#1d2b12"/><circle cx="82" cy="32" r="2" fill="#fff"/>' +
      '<path d="M74 18 C82 12 96 12 102 20" fill="none" ' + O + ' stroke-width="3.5"/>' +
      '<path d="M74 112 C62 112 56 122 60 130 C64 136 72 132 74 126" fill="#8bc34a" ' + O + ' stroke-width="3.5"/><path d="M56 126 l-5 4 6 2Z M60 132 l-3 6 6 -1Z" fill="#fff" ' + O + ' stroke-width="2"/>' +
      '<path d="M96 118 C86 116 80 126 84 134 C88 140 96 136 98 130" fill="#8bc34a" ' + O + ' stroke-width="3.5"/><path d="M80 130 l-5 4 6 2Z M84 136 l-3 6 6 -1Z" fill="#fff" ' + O + ' stroke-width="2"/>' +
      "</svg>";
  }
  // ---------------------------------------------------------------- background art
  const PAL = [
    { sky: ["#8ed9cf", "#f8e7b4"], far: "#5c9a7f", mid: "#2f6b4f", near: "#173e2c", sun: "#fff3c4", mist: "#ffffff" },
    { sky: ["#7cc6ef", "#d9f5d0"], far: "#4f9468", mid: "#2b6a44", near: "#123623", sun: "#fffbe6", mist: "#e0fbe4" },
    { sky: ["#fb9f5d", "#7c2d54"], far: "#8a4a4a", mid: "#4a2a32", near: "#1f1420", sun: "#ffd58a", mist: "#ffd2b0" },
    { sky: ["#3b0d0d", "#f97316"], far: "#5a1f12", mid: "#30120c", near: "#150806", sun: "#ffb347", mist: "#ff9a5a", volcano: true },
    { sky: ["#080c22", "#3b2a6b"], far: "#232a52", mid: "#151a38", near: "#090b1c", sun: "#e9e6ff", mist: "#a5b4fc", storm: true },
  ];
  function leaves(y, col, n, seed, scale) {
    let s = "", sd = seed;
    const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const x = (i / n) * 460 - 30 + r() * 30, a = -50 + r() * 100, sz = (40 + r() * 50) * scale;
      s += '<path class="sway" style="animation-delay:-' + (r() * 5).toFixed(1) + 's;transform-origin:' + x.toFixed(0) + "px " + y + 'px" d="M' + x.toFixed(0) + " " + y + " q" + (sz * 0.35).toFixed(0) + " " + (-sz * 0.6).toFixed(0) + " " + (sz * Math.sin(a / 57)).toFixed(0) + " " + (-sz).toFixed(0) + " q" + (-sz * 0.5).toFixed(0) + " " + (sz * 0.25).toFixed(0) + " " + (-sz * Math.sin(a / 57)).toFixed(0) + ' ' + sz.toFixed(0) + 'z" fill="' + col + '"/>';
    }
    return s;
  }
  function palm(x, y, h, col) {
    return '<g fill="' + col + '"><path d="M' + x + " " + y + " q8 " + (-h / 2) + " 2 " + (-h) + ' l6 0 q4 ' + h / 2 + " -2 " + h + 'z"/>' +
      [[-60, -10], [-40, -34], [0, -46], [40, -34], [60, -10]].map(([dx, dy]) => '<path d="M' + (x + 4) + " " + (y - h) + " q" + dx / 2 + " " + (dy - 20) + " " + dx + " " + (dy + 14) + " q" + (-dx / 2) + " -14 " + (-dx) + ' ' + (-dy - 14) + 'z"/>').join("") + "</g>";
  }
  function bgSvg(pi) {
    const P = PAL[pi];
    let stars = "";
    if (P.storm) { let sd = 7; for (let i = 0; i < 60; i++) { sd = (sd * 16807) % 2147483647; const x = sd % 400; sd = (sd * 16807) % 2147483647; stars += '<circle cx="' + x + '" cy="' + (sd % 320) + '" r="' + (0.6 + (i % 3) * 0.5) + '" fill="#fff" opacity=".7"/>'; } }
    return '<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.sky[0] + '"/><stop offset="1" stop-color="' + P.sky[1] + '"/></linearGradient>' +
      '<radialGradient id="sn"><stop offset="0" stop-color="' + P.sun + '" stop-opacity=".95"/><stop offset="1" stop-color="' + P.sun + '" stop-opacity="0"/></radialGradient><filter id="bl"><feGaussianBlur stdDeviation="9"/></filter></defs>' +
      '<rect width="400" height="800" fill="url(#sk)"/>' + stars + '<circle cx="290" cy="200" r="120" fill="url(#sn)"/><circle cx="290" cy="200" r="34" fill="' + P.sun + '"/>' +
      (P.volcano ? '<path d="M90 470 L180 300 L215 300 L330 470Z" fill="#2a0d08"/><path d="M180 300 L215 300 L205 330 L190 322Z" fill="#f97316"/><ellipse class="smoke" cx="198" cy="260" rx="40" ry="26" fill="#57534e" opacity=".7"/><ellipse class="smoke" style="animation-delay:-3s" cx="210" cy="220" rx="52" ry="30" fill="#44403c" opacity=".55"/>' : "") +
      (P.storm ? '<path class="bolt" d="M90 0 L70 110 L95 110 L60 240 L130 90 L100 90 L120 0Z" fill="#e0e7ff"/><rect class="bolt" width="400" height="800" fill="#c7d2fe" opacity="0"/>' : "") +
      '<path d="M0 470 Q60 380 120 430 T240 400 T400 420 V800 H0Z" fill="' + P.far + '"/>' +
      '<g class="neck" fill="' + P.far + '" opacity=".95"><path d="M250 440 q10 -120 40 -150 q14 -10 22 0 q4 8 -10 10 q-22 20 -24 140z"/><ellipse cx="262" cy="452" rx="44" ry="20"/></g>' +
      '<ellipse class="mist" cx="200" cy="470" rx="260" ry="30" fill="' + P.mist + '" opacity=".25" filter="url(#bl)"/>' +
      palm(40, 560, 150, P.mid) + palm(350, 570, 170, P.mid) + '<path d="M0 560 Q100 500 200 540 T400 530 V800 H0Z" fill="' + P.mid + '"/>' + leaves(570, P.mid, 14, 3, 1) +
      '<path d="M0 680 Q120 630 220 670 T400 650 V800 H0Z" fill="' + P.near + '"/>' + leaves(700, P.near, 18, 11, 1.3) + leaves(800, P.near, 14, 29, 1.7) +
      '<ellipse class="mist" style="animation-direction:alternate-reverse" cx="200" cy="640" rx="280" ry="28" fill="' + P.mist + '" opacity=".15" filter="url(#bl)"/>';
  }
  let curBg = -1;
  function setBg(pi) { if (pi === curBg) return; curBg = pi; $("bg").innerHTML = bgSvg(pi); }

  // ---------------------------------------------------------------- encounter logic
  // Fills the hand up to the hand size from the bag. `keep` = dice that stay on the table from the last hand.
  function drawHand(keep) {
    const R = S.R, n = handSize(), hand = (keep || []).slice();
    while (hand.length < n) {
      if (!R.pile.length) R.pile = shuffle(S.G.bag.filter((d) => !hand.includes(d)));
      if (!R.pile.length) break;
      hand.push(R.pile.pop());
    }
    R.hand = hand; R.held.clear(); R.rolled = false; R.usedThisHand = 0;
    const feathers = hand.slice((keep || []).length).filter((d) => d.kind === "feather").length;
    R.rerolls += feathers;
    if (feathers) toast(ic("feather") + " Feather Die: +" + feathers + " reroll" + (feathers > 1 ? "s" : ""));
  }
  function startEncounter() {
    const g = S.G, b = g.enc, f = foe();
    S.R = { target: target(g.ch, b), score: 0, boss: f.fx || null, handNo: 1, held: new Set(), hand: [], pile: shuffle(g.bag.slice()), rolled: false, busy: false, over: false, hands: 0, rerolls: 0, usedThisHand: 0, usedRound: 0 };
    S.R.hands = handsMax(); S.R.rerolls = rerollsMax();
    drawHand();
    S.screen = "play"; render();
    rollDice(S.R.hand.map((_, i) => i));
  }
  async function rollDice(idxs) {
    const R = S.R;
    R.busy = true; paintBtns();
    idxs.forEach((i) => { const e = dieEl(i); if (e) e.classList.add("rolling"); R.hand[i].v = rollValue(R.hand[i]); });
    const steps = FAST ? 1 : 7;
    for (let s = 0; s < steps; s++) {
      await wait(80);
      idxs.forEach((i) => { const e = dieEl(i); if (e) e.querySelector(".face").innerHTML = faceHtml(1 + rand(6)); });
    }
    R.rolled = true; R.busy = false;
    drawDice(); paintBtns(); paintPreview();
  }
  function hold(i) {
    const R = S.R;
    if (!R || R.busy || !R.rolled || R.over || !R.hand[i]) return;
    if (R.held.has(i)) R.held.delete(i);
    else if (R.held.size >= 5) { toast("You can pick up to 5 dice for a hand"); return; }
    else R.held.add(i);
    drawDice(); paintBtns(); paintPreview();
  }
  function reroll() {
    const R = S.R;
    if (!R || R.busy || R.over || R.rerolls < 1) return;
    const idxs = R.hand.map((_, i) => i).filter((i) => !R.held.has(i));
    if (!idxs.length) return;
    R.rerolls--; R.usedThisHand++; R.usedRound++; paintHud();
    rollDice(idxs);
  }
  async function scoreHand() {
    const g = S.G, R = S.R;
    if (!R || R.busy || !R.rolled || R.over || !R.held.size) return;
    R.busy = true; paintBtns();
    const r = computeScore();
    const inSc = new Set(r.sc.map((d) => d.i));
    document.querySelectorAll(".tray .die").forEach((e) => {
      const i = +e.dataset.i;
      if (!R.held.has(i)) { e.classList.remove("held"); e.classList.add("dim"); }
      else if (!inSc.has(i)) { e.classList.remove("held"); e.classList.add("nos"); }
    });
    $("hname").textContent = HANDS[r.type].name + (lvl(r.type) ? " · Lv " + (lvl(r.type) + 1) : "");
    let chips = 0, mult = 0;
    const cEl = $("cch"), mEl = $("cml");
    for (const e of r.events) {
      await wait(e.src === "hand" ? 450 : 380);
      let srcEl = null;
      if (e.src === "hand") srcEl = $("hname");
      else if (e.src.die !== undefined) srcEl = dieEl(e.src.die);
      else srcEl = document.querySelector('.trinkets [data-j="' + e.src.tr + '"]');
      if (srcEl && e.src !== "hand") { srcEl.classList.remove("score", "pulse"); void srcEl.offsetWidth; srcEl.classList.add(e.src.die !== undefined ? "score" : "pulse"); }
      if (e.c) { chips += e.c; cEl.textContent = chips; bump(cEl); if (e.src !== "hand") floatAt(srcEl, "+" + e.c, "c"); }
      if (e.m) { mult += e.m; mEl.textContent = mult; bump(mEl); if (e.src !== "hand") floatAt(srcEl, "+" + e.m + " Mult", "m"); }
      if (e.x) { mult = Math.round(mult * e.x * 100) / 100; mEl.textContent = mult; bump(mEl); floatAt(srcEl, "×" + e.x, "x"); }
      if (e.g) { g.money += e.g; floatAt(srcEl, "+" + e.g + " coin", "g"); paintHud(); }
      if (e.src === "hand") { cEl.textContent = chips; mEl.textContent = mult; }
    }
    await wait(450);
    if (r.snub) toast(ic("shield") + " Old Three-Horn ignores hands of fewer than 3 dice!", 3000);
    R.score += r.total;
    floatAt($("cch"), "+" + fmt(r.total), "x");
    paintTarget();
    r.shatter.forEach((d) => { const k = g.bag.indexOf(d); if (k >= 0) g.bag.splice(k, 1); toast(ic("gem-stone") + " Your Crystal Die shattered!"); });
    await wait(650);
    R.hands--;
    if (R.score >= R.target) { R.over = true; return encounterWon(); }
    if (R.hands <= 0) { R.over = true; return runLost(); }
    R.handNo++;
    $("hname").textContent = "Rolling..."; $("cch").textContent = "0"; $("cml").textContent = "0";
    // Dice you didn't pick stay on the table showing the same number. Picked dice are used up and replaced.
    const keep = R.hand.filter((_, i) => !R.held.has(i));
    drawHand(keep); drawDice(); paintHud();
    rollDice(R.hand.map((_, i) => i).slice(keep.length));
  }

  function encounterWon() {
    const g = S.G, R = S.R, isBoss = g.enc === 2;
    const pay = ENC_PAY[g.enc], handBonus = R.hands * (1 + pass("perHand")), cap = 5 + pass("interest"), interest = Math.min(cap, Math.floor(g.money / 5));
    const extra = pass("endRound") + (isBoss ? pass("bossCash") : 0), total = pay + handBonus + interest + extra;
    g.money += total;
    if (isBoss) g.bosses++;
    const f = foe();
    modal('<div class="calmart" style="color:' + f.col + '">' + sil(f.sil) + '</div><h3>' + (isBoss ? f.name + " is calm!" : "Calmed!") + '</h3><div class="cashout">' +
      "<div><span>Reward</span><b>" + cash(pay) + "</b></div><div><span>Hands left (" + R.hands + ")</span><b>" + cash(handBonus) + "</b></div>" +
      "<div><span>Interest (1 per 5 coins, max " + cap + ")</span><b>" + cash(interest) + "</b></div>" + (extra ? "<div><span>Trinket bonuses</span><b>" + cash(extra) + "</b></div>" : "") +
      '<div class="tot"><span>Total</span><b>' + cash(total) + "</b></div></div>" +
      (isBoss ? '<p class="shard">' + ic("gem-stone") + " Heartstone shard " + (g.ch + 1) + " of 5 recovered!</p>" : "") +
      '<div class="mbtns"><button class="btn" data-act="cashout">' + (isBoss && g.ch === 4 ? "Restore the Heartstone " : "To the Supply Jeep ") + ic("pickup-truck") + "</button></div>");
    paintHud();
  }
  function runLost() {
    saveBest(S.G.ch + S.G.step / 4);
    store.del(SAVE);
    S.screen = "over"; render();
  }
  function afterCashout() {
    const g = S.G;
    closeModal();
    if (g.enc === 2 && g.ch === 4) { saveBest(5); store.del(SAVE); store.del(CKPT); playTalk(CHAPTERS[4].outro, "win"); return; }
    g.step++;
    openShop();
  }

  // ---------------------------------------------------------------- map / story flow
  function goMap() {
    const g = S.G;
    if (g.step >= 4) {                                   // chapter finished
      const done = g.ch;
      g.ch++; g.step = 0;
      checkpoint();
      if (g.mode === "story") { playTalk(CHAPTERS[done].outro, "chapter"); return; }
    }
    S.screen = "map"; autosave(); render();
    if (g.mode === "story" && g.step === 0 && !g.seen.includes("intro" + g.ch)) { g.seen.push("intro" + g.ch); autosave(); playTalk(CHAPTERS[g.ch].intro, "map"); }
  }
  function playTalk(lines, then) { S.talk = { lines, i: 0, then }; S.screen = "talk"; render(); }
  function talkNext() {
    const t = S.talk; if (!t) return;
    t.i++;
    if (t.i < t.lines.length) { render(); return; }
    S.talk = null;
    if (t.then === "map") { S.screen = "map"; render(); }
    else if (t.then === "chapter") goMap();
    else if (t.then === "boss") startEncounter();
    else if (t.then === "win") { S.screen = "win"; render(); }
  }
  function goNode() {
    const g = S.G, st = STEPS[g.step];
    if (st === "event") { startEvent(); return; }
    g.enc = st === "e0" ? 0 : st === "e1" ? 1 : 2;
    if (g.enc === 2 && g.mode === "story") { playTalk(CHAPTERS[g.ch].preboss, "boss"); return; }
    startEncounter();
  }
  function startEvent() {
    const g = S.G;
    let pool = EVENT_IDS.filter((id) => !g.seen.includes(id));
    if (!pool.length) pool = EVENT_IDS.slice();
    const id = pick(pool); g.seen.push(id);
    S.ev = { id, result: null }; S.screen = "event"; render();
  }
  function chooseEvent(k) {
    const E = EVENTS[S.ev.id], o = E.opts[k];
    if (!o || S.ev.result) return;
    if (o[1] && !o[1](S.G)) { toast("You can't do that right now."); return; }
    S.ev.result = o[2](S.G);
    render();
  }
  function eventDone() { S.ev = null; S.G.step++; goMap(); }

  // ---------------------------------------------------------------- shop
  const PACKS = {
    eggs:    { name: "Egg Clutch", art: "nest-with-eggs", price: 4, desc: "Pick 1 of 3 new dice to add to your bag." },
    amber:   { name: "Amber Kit", art: "toolbox", price: 4, desc: "Pick 1 of 3 upgrades for a die you already own." },
    fossils: { name: "Fossil Crate", art: "package", price: 5, desc: "Pick 1 of 3 trinkets." },
  };
  const RW = [60, 30, 10];
  function pickByRarity(ids, getR) {
    const want = (() => { const x = Math.random() * 100; return x < RW[0] ? 0 : x < RW[0] + RW[1] ? 1 : 2; })();
    let pool = ids.filter((id) => getR(id) === want);
    if (!pool.length) pool = ids;
    return pick(pool);
  }
  const pickTrinket = (excl) => pickByRarity(TR_IDS.filter((id) => !owns(id) && !excl.has(id)), (id) => TR[id].r);
  const pickKind = (excl) => pickByRarity(SPECIAL.filter((k) => !excl.has(k)), (k) => KINDS[k].r);
  const pickUp = (excl) => pickByRarity(UP_IDS.filter((u) => u !== "snack" && !excl.has(u)), (u) => UPGRADES[u].r);
  const CHART_POOL = ["high", "pair", "pair", "twopair", "three", "three", "straight", "fullhouse", "bigstraight", "four", "five"];
  function genShop() {
    const g = S.G, items = [], used = new Set();
    // Slot 1 is always a new die for your bag, slot 2 always a trinket, slot 3 is random.
    const types = ["trinket", "trinket", "newdie", "upgrade", "upgrade", "guide"];
    if (g.handSize < 7) types.push("basket");
    for (let k = 0; k < 3; k++) {
      let ty = k === 0 ? "newdie" : k === 1 ? "trinket" : pick(types);
      if (ty === "basket" && items.some((i) => i.type === "basket")) ty = "upgrade";
      if (ty === "trinket") { const id = pickTrinket(used); used.add(id); items.push({ type: ty, id, price: TR[id].price }); }
      else if (ty === "newdie") { const id = pickKind(used); used.add(id); items.push({ type: ty, id, price: PRICE_R[KINDS[id].r] }); }
      else if (ty === "upgrade") { const id = pickUp(used); used.add(id); items.push({ type: ty, id, price: PRICE_R[UPGRADES[id].r] - 1 }); }
      else if (ty === "guide") { const id = pick(CHART_POOL); items.push({ type: ty, id, price: 4 }); }
      else items.push({ type: "basket", id: "basket", price: 10 });
    }
    shuffle(["eggs", "amber", "fossils"]).slice(0, 2).forEach((id) => items.push({ type: "pack", id, price: PACKS[id].price }));   // two different packs
    return items;
  }
  function openShop() { S.shop = { items: genShop(), rerolls: 0 }; S.packOpen = null; S.screen = "shop"; autosave(); render(); }

  // choose one of your dice for an upgrade
  function chooseDie(upId, onDone, cancelTo) {
    const U = UPGRADES[upId], g = S.G;
    S.pending = { upId, onDone, cancelTo };
    modal('<div class="bigart">' + ic(U.art) + "</div><h3>" + U.name + "</h3><p>" + U.desc + '</p><p class="hint">Choose a die:</p><div class="popts">' +
      g.bag.map((d, k) => '<button class="popt" data-act="target" data-i="' + k + '"' + (U.can(d) ? "" : " disabled") + ">" + dieMini(d) + '<span class="pt">' + dieInfo(d) + "</span></button>").join("") +
      '</div><div class="mbtns"><button class="btn ghost" data-act="tcancel">Cancel</button></div>');
  }
  function applyTarget(k) {
    const p = S.pending, d = S.G.bag[k];
    if (!p || !d || !UPGRADES[p.upId].can(d)) return;
    const U = UPGRADES[p.upId];
    U.apply(d); S.pending = null; p.onDone(); closeModal();
    toast(ic(U.art) + " " + U.name + " used!"); autosave(); render();
  }
  function cancelTarget() { const p = S.pending; S.pending = null; if (p && p.cancelTo === "pack" && S.packOpen) showPack(); else closeModal(); }
  function buy(i) {
    const g = S.G, it = S.shop.items[i];
    if (!it || it.sold) return;
    if (g.money < it.price) { toast("Not enough coins!"); return; }
    const paid = () => { g.money -= it.price; it.sold = true; };
    if (it.type === "trinket") {
      if (g.trinkets.length >= 5) { toast("Trinket belt is full. Tap a trinket to sell it first!"); return; }
      paid(); g.trinkets.push({ id: it.id });
    } else if (it.type === "guide") {
      paid(); g.levels[it.id] = lvl(it.id) + 1; toast(HANDS[it.id].name + " is now level " + (lvl(it.id) + 1) + "!");
    } else if (it.type === "basket") {
      if (g.handSize >= 7) return;
      paid(); g.handSize++; toast("You now draw " + g.handSize + " dice every hand!");
    } else if (it.type === "newdie") {
      paid(); g.bag.push(newDie(it.id)); toast(ic(KINDS[it.id].art) + " " + KINDS[it.id].name + " added to your bag!");
    } else if (it.type === "upgrade") {
      if (!g.bag.some((d) => UPGRADES[it.id].can(d))) { toast("None of your dice can use that right now."); return; }
      chooseDie(it.id, paid, "shop"); return;
    } else if (it.type === "pack") {
      if (it.id === "fossils" && g.trinkets.length >= 5) { toast("Trinket belt is full. Tap a trinket to sell it first!"); return; }
      paid();
      const ex = new Set(), opts = [];
      for (let k = 0; k < 3; k++) { const id = it.id === "eggs" ? pickKind(ex) : it.id === "amber" ? pickUp(ex) : pickTrinket(ex); ex.add(id); opts.push(id); }
      S.packOpen = { kind: it.id, opts };
      autosave(); render(); showPack(); return;
    }
    autosave(); render();
  }
  function showPack() {
    const P = S.packOpen, K = PACKS[P.kind];
    modal('<div class="bigart">' + ic(K.art) + "</div><h3>" + K.name + "</h3><p>Pick one to keep:</p><div class=\"popts\">" + P.opts.map((id, k) => {
      let art, name, desc;
      if (P.kind === "eggs") { art = dieMini(newDie(id)); name = KINDS[id].name; desc = KINDS[id].desc + " Added to your bag."; }
      else if (P.kind === "amber") { const U = UPGRADES[id]; art = '<span class="pa">' + ic(U.art) + "</span>"; name = U.name; desc = U.desc; }
      else { const t = TR[id]; art = '<span class="pa">' + ic(t.art) + (t.tag ? '<span class="tag">' + t.tag + "</span>" : "") + "</span>"; name = t.name; desc = trDesc(id); }
      const r = P.kind === "eggs" ? KINDS[id].r : P.kind === "amber" ? UPGRADES[id].r : TR[id].r;
      return '<button class="popt r' + r + '" data-act="packpick" data-k="' + k + '">' + art + '<span class="pt"><b>' + name + rarBadge(r) + "</b><small>" + desc + "</small></span></button>";
    }).join("") + '</div><div class="mbtns"><button class="btn ghost" data-act="packskip">Skip</button></div>');
  }
  const rarBadge = (r) => ' <span class="rar r' + r + '">' + ["Common", "Uncommon", "Rare"][r] + "</span>";
  function packPick(k) {
    const P = S.packOpen; if (!P) return;
    const id = P.opts[k]; if (!id) return;
    const done = () => { S.packOpen = null; autosave(); };
    if (P.kind === "fossils") {
      if (S.G.trinkets.length >= 5) { toast("Trinket belt is full!"); return; }
      S.G.trinkets.push({ id }); done(); closeModal(); toast(ic(TR[id].art) + " " + TR[id].name + " added to your belt!"); render();
    } else if (P.kind === "eggs") {
      S.G.bag.push(newDie(id)); done(); closeModal(); toast(ic(KINDS[id].art) + " " + KINDS[id].name + " added to your bag!"); render();
    } else {
      if (!S.G.bag.some((d) => UPGRADES[id].can(d))) { toast("None of your dice can use that one."); return; }
      chooseDie(id, done, "pack");
    }
  }
  // Permanent shop service: remove a die. Costs 2, then 1 more every time you use it for the rest of the run.
  const removeCost = () => 2 + (S.G.removals || 0);
  function removeDie() {
    const g = S.G, cost = removeCost();
    if (g.money < cost) { toast("Not enough coins!"); return; }
    if (g.bag.length <= g.handSize) { toast("You need more than " + g.handSize + " dice in your bag to remove one."); return; }
    chooseDie("snack", () => { g.money -= cost; g.removals = (g.removals || 0) + 1; }, "shop");
  }
  function packSkip() { S.packOpen = null; closeModal(); autosave(); }
  function shopReroll() {
    const cost = 2 + S.shop.rerolls;
    if (S.G.money < cost) { toast("Not enough coins!"); return; }
    S.G.money -= cost; S.shop.rerolls++; S.shop.items = genShop(); autosave(); render();
  }
  function trinketInfo(j) {
    const t = S.G.trinkets[j]; if (!t) return;
    const T0 = TR[t.id], sell = Math.floor(T0.price / 2);
    modal('<div class="bigart">' + ic(T0.art) + "</div><h3>" + T0.name + rarBadge(T0.r) + "</h3><p>" + trDesc(t.id, t) + '</p><p class="hint">Trinkets trigger from left to right. Drag them to change the order.</p><div class="mbtns"><button class="btn ghost" data-act="close">Close</button>' +
      (S.screen === "shop" || S.screen === "map" ? '<button class="btn red" data-act="sell" data-j="' + j + '">Sell for ' + cash(sell) + "</button>" : "") + "</div>");
  }
  function sell(j) {
    const t = S.G.trinkets[j]; if (!t) return;
    S.G.money += Math.floor(TR[t.id].price / 2); S.G.trinkets.splice(j, 1); closeModal(); autosave(); render();
  }
  function bagModal() {
    const g = S.G;
    modal("<h3>" + ic("backpack") + " Your dice bag (" + g.bag.length + ")</h3><p class=\"hint\">You draw " + handSize() + " dice from your bag each hand.</p><div class=\"popts\">" +
      g.bag.map((d) => '<div class="popt">' + dieMini(d) + '<span class="pt">' + dieInfo(d) + "</span></div>").join("") + '</div><div class="mbtns"><button class="btn" data-act="close">Close</button></div>');
  }
  function handsModal() {
    modal("<h3>" + ic("scroll") + " Hands</h3><p class=\"hint\">Buy Field Guides at the Supply Jeep to level up a hand.</p><table class=\"hl\">" +
      HAND_ORDER.slice().reverse().map((t) => { const b = baseOf(t); return "<tr><td><b>" + HANDS[t].name + (lvl(t) ? ' <span class="lv">Lv ' + (lvl(t) + 1) + "</span>" : "") + "</b><br><small>" + HANDS[t].ex + '</small></td><td class="n"><span class="cc">' + b.c + '</span> × <span class="mm">' + b.m + "</span></td></tr>"; }).join("") +
      '</table><div class="mbtns"><button class="btn" data-act="close">Close</button></div>');
  }
  function credits() {
    modal("<h3>Credits</h3><p>Game by you and Claude.</p><p>Item and character art: <b>Fluent Emoji</b> by Microsoft (MIT licence).</p><p>Dinosaur silhouettes: <b>game-icons.net</b> by Delapouite, Lorc and others (CC BY 3.0).</p><p>Title font: <b>Luckiest Guy</b> by Astigmatic (Apache 2.0). Title lettering and the T-rex mascot are original drawings.</p><div class=\"mbtns\"><button class=\"btn\" data-act=\"close\">Close</button></div>");
  }

  // ---------------------------------------------------------------- rendering
  function trinketBar() {
    const g = S.G;
    let h = g.trinkets.map((t, j) => '<div class="tr r' + TR[t.id].r + (S.R && S.screen === "play" && bossFx().mutiny && j === 0 ? " off" : "") + '" data-j="' + j + '"><span class="no">' + (j + 1) + "</span>" + ic(TR[t.id].art) + (TR[t.id].tag ? '<span class="tag">' + TR[t.id].tag + "</span>" : "") + "</div>").join("");
    for (let k = g.trinkets.length; k < 5; k++) h += '<div class="tr empty"></div>';
    return h;
  }
  const trinketsHtml = () => '<div class="trinkets" id="trs">' + trinketBar() + '</div><div class="trhint">Trinkets trigger left → right · drag to reorder · tap for info</div>';
  function hudHtml() {
    const g = S.G;
    return '<div class="hud"><a href="../" class="pill back" title="Back to the arcade">← Arcade</a><span class="pill chpill">Ch ' + (g.ch + 1) + '/5</span><span class="pill shards">' +
      [0, 1, 2, 3, 4].map((k) => '<i class="' + (k < g.bosses ? "got" : "") + '">' + ic("gem-stone") + "</i>").join("") + '</span><span class="sp"></span><button class="pill pb" data-act="bag">' + ic("backpack") + '</button><button class="pill pb" data-act="hands">' + ic("scroll") + '</button><span class="pill gold" id="mon">' + cash(g.money) + "</span></div>";
  }
  function paintHud() {
    if ($("mon")) $("mon").innerHTML = cash(S.G.money);
    if (S.R && $("hl")) { $("hl").innerHTML = ic("raised-hand") + " Hands " + S.R.hands; $("rl").innerHTML = ic("game-die") + " Rerolls left " + S.R.rerolls; }
  }
  function paintTarget() {
    const R = S.R;
    $("rs").textContent = fmt(R.score);
    $("bar").style.width = Math.min(100, (R.score / R.target) * 100) + "%";
  }
  function drawDice() {
    const R = S.R, sr = R.rolled ? selRes() : null, shown = {};
    if (sr) sr.ids.forEach((i, k) => (shown[i] = sr.res.vals[k]));
    const tray = $("tray"); if (!tray) return;
    tray.style.setProperty("--n", R.hand.length);
    tray.innerHTML = R.hand.map((d, i) => '<button class="die' + (R.held.has(i) ? " held" : "") + '" style="' + dieStyle(d) + '" data-act="die" data-i="' + i + '"><span class="face">' + faceHtml(shown[i] || d.v) +
      "</span>" + dieBadge(d) + '<span class="lock">✔</span></button>').join("");
  }
  function paintBtns() {
    const R = S.R; if (!R || !$("rr")) return;
    $("rr").disabled = R.busy || R.over || R.rerolls < 1 || R.held.size >= R.hand.length || !R.rolled;
    $("rr").textContent = "Reroll others (" + R.rerolls + " left)";
    $("sc").disabled = R.busy || R.over || !R.rolled || !R.held.size;
    paintHud();
  }
  function paintPreview() {
    const R = S.R; if (!R || !R.rolled || R.busy) return;
    const sr = selRes();
    if (!sr) { document.querySelectorAll(".tray .die.nos").forEach((e) => e.classList.remove("nos")); $("hname").textContent = "Tap dice to pick your hand"; $("cch").textContent = "0"; $("cml").textContent = "0"; return; }
    const res = sr.res, b = baseOf(res.type);
    const pips = res.idx.reduce((s, k) => s + pipChips(res.vals[k]), 0), inC = new Set(sr.combo);
    document.querySelectorAll(".tray .die").forEach((e) => e.classList.toggle("nos", R.held.has(+e.dataset.i) && !inC.has(+e.dataset.i)));
    $("hname").textContent = HANDS[res.type].name + (lvl(res.type) ? " · Lv " + (lvl(res.type) + 1) : "");
    $("cch").textContent = b.c + pips; $("cml").textContent = b.m;
  }

  function playHtml() {
    const R = S.R, f = foe(), bf = R.boss ? BOSSFX[R.boss] : null;
    return hudHtml() +
      '<div class="foe' + (S.G.enc === 2 ? " boss" : "") + '"><div class="fart' + (f.small ? " small" : "") + '" style="color:' + f.col + '">' + sil(f.sil) + '</div><div class="finfo"><div class="fname">' + f.name +
      '</div><div class="row"><span>Calm target <b>' + fmt(R.target) + '</b></span><span>Calm <b id="rs">0</b></span></div><div class="bar"><i id="bar"></i></div>' + (bf ? '<div class="beff">' + ic("warning") + " " + bf.desc + "</div>" : "") + "</div></div>" +
      '<div class="calc"><div class="hname" id="hname">Rolling...</div><div class="cm"><span class="chips" id="cch">0</span><span class="x">×</span><span class="mult" id="cml">0</span></div></div>' +
      '<div class="tray" id="tray"></div><div class="infoline"><span class="pill" id="hl"></span><span class="pill" id="rl"></span><span class="pill">' + ic("backpack") + " Bag " + S.G.bag.length + "</span></div>" +
      '<div class="btns"><button class="btn blue" id="rr" data-act="reroll">Reroll</button><button class="btn" id="sc" data-act="score">Score picked</button></div>' + trinketsHtml();
  }
  function titleHtml() {
    const sv = store.get(SAVE);
    return '<a href="../" class="pill back arcade">← Back to Arcade</a><div class="center title"><div class="mascot">' + cartoonRex() + '<span class="ld">' + ic("game-die") + "</span></div>" + dinoLogo() +
      "<div class=\"subt\">Escape from Amber Isle</div><p>The dinosaurs of Prehistoria Park have broken loose! Roll the ancient Fossil Dice to calm them and recover the five Heartstone shards.</p>" +
      (sv ? '<button class="btn" data-act="continue">Continue (' + (sv.G.mode === "story" ? "Story" : "Quick Run") + ", Chapter " + (sv.G.ch + 1) + ")</button>" : "") +
      '<button class="btn' + (sv ? " ghost" : "") + '" data-act="newstory">' + ic("open-book") + ' New Story</button><button class="btn blue" data-act="quick">' + ic("high-voltage") + " Quick Run (no story)</button>" +
      (S.best ? '<p class="small">Best: chapter ' + Math.min(5, Math.floor(S.best) + (S.best >= 5 ? 0 : 1)) + (S.best >= 5 ? " cleared!" : " reached") + "</p>" : "") +
      '<button class="linkbtn" data-act="rules">How to play</button><button class="linkbtn" data-act="credits">Credits</button></div>';
  }
  function nameHtml() {
    return '<div class="center"><div class="portrait big">' + ic("woman-scientist") + '</div><p>"Welcome to Amber Isle! I\'m Dr. Mara Quill. What should we call you?"</p>' +
      '<input id="pname" maxlength="16" placeholder="Your name" autocomplete="off"><button class="btn" data-act="begin">Begin the adventure ' + ic("footprints") + '</button><button class="linkbtn" data-act="title">Back</button></div>';
  }
  function rulesHtml() {
    return '<ul class="rules"><li>Each hand you draw ' + 5 + " dice from your bag (it starts with 8) and roll them.</li><li><b>Tap up to 5 dice</b> to pick them. Reroll the others, or score the ones you picked.</li><li>Dice you don't pick stay on the table, showing the same number, for your next hand. Picked dice are used up, so you can pick bad dice alongside your combo to get rid of them.</li>" +
      '<li>Your combo sets <b class="cc">Chips</b> × <b class="mm">Mult</b>. Dice in the combo add their pips as chips. Picked dice outside the combo are played but score nothing.</li>' +
      "<li>Reach each dinosaur's Calm target before you run out of hands. Your rerolls are shared across every hand of an encounter, so spend them wisely!</li><li>At the Supply Jeep, buy trinkets, new dice, upgrades for dice you own, and packs.</li><li>Trinkets trigger left to right. Drag them to reorder.</li></ul>";
  }
  function mapHtml() {
    const g = S.G, C = ch();
    const nodes = STEPS.map((st, k) => {
      const state = k < g.step ? "done" : k === g.step ? "cur" : "next";
      let art, name, sub;
      if (st === "event") { art = '<span class="nart">' + ic("compass") + "</span>"; name = "Explore"; sub = "Something interesting lies ahead..."; }
      else {
        const e = st === "e0" ? 0 : st === "e1" ? 1 : 2, f = C.foes[e];
        art = '<span class="nart sil-wrap' + (e === 2 ? " bossn" : "") + '" style="color:' + f.col + '">' + sil(f.sil) + "</span>"; name = f.name;
        sub = ENC_NAME[e] + " · Calm " + fmt(target(g.ch, e)) + " · " + cash(ENC_PAY[e]) + (f.fx ? '<br><span class="beff2">' + ic("warning") + " " + BOSSFX[f.fx].desc + "</span>" : "");
      }
      return '<div class="node ' + state + '">' + (state === "done" ? '<span class="nart">' + ic("check-mark-button") + "</span>" : art) + '<div class="ntxt"><b>' + name + "</b><small>" + sub + "</small></div>" +
        (state === "cur" ? '<button class="btn sm" data-act="go">' + (st === "event" ? "Explore" : "Go!") + "</button>" : "") + "</div>";
    }).join('<div class="trail"></div>');
    return hudHtml() + '<div class="chap"><small>Chapter ' + (g.ch + 1) + " · " + C.place + "</small><h2>" + C.area + "</h2></div>" +
      '<div class="pipbox">' + ic("sauropod", "pip" + Math.min(4, g.bosses)) + "<span>" + (g.mode === "story" ? "Pip follows close behind you." : "Quick Run") + "</span></div>" +
      '<div class="nodes">' + nodes + "</div>" + trinketsHtml();
  }
  function talkHtml() {
    const t = S.talk, [who, text] = t.lines[t.i], P = CAST[who];
    return '<div class="talk" data-act="talk"><div class="tscene">' + ic(CHAPTERS[S.G.ch].foes[2] ? "national-park" : "national-park", "tscene-art") + "</div>" +
      '<div class="tbox' + (who === "narr" ? " narr" : "") + '">' + (who !== "narr" ? '<div class="portrait" style="--pc:' + P.col + '">' + ic(P.art) + '</div><div class="tname" style="color:' + P.col + '">' + P.name + "</div>" : "") +
      '<p class="ttext">' + say(text) + '</p><div class="tnext">' + (t.i + 1) + "/" + t.lines.length + ' · tap to continue ▶</div></div><button class="linkbtn skip" data-act="skiptalk">Skip ⏭</button></div>';
  }
  function eventHtml() {
    const E = EVENTS[S.ev.id];
    return hudHtml() + '<div class="event"><div class="bigart">' + ic(E.art) + "</div><h2>" + E.title + "</h2><p>" + E.text + "</p>" +
      (S.ev.result ? '<div class="result">' + S.ev.result + '</div><button class="btn" data-act="evdone">Continue</button>'
        : E.opts.map((o, k) => '<button class="btn ' + (k ? "ghost" : "") + '" data-act="evpick" data-k="' + k + '"' + (o[1] && !o[1](S.G) ? " disabled" : "") + ">" + o[0] + "</button>").join("")) + "</div>" + trinketsHtml();
  }
  function shopHtml() {
    const g = S.G, cost = 2 + S.shop.rerolls;
    const card = (it, i) => {
      let art, name, desc, tag, r = 0;
      if (it.type === "trinket") { const t = TR[it.id]; art = ic(t.art) + (t.tag ? '<span class="tag">' + t.tag + "</span>" : ""); name = t.name; desc = trDesc(it.id); tag = "TRINKET"; r = t.r; }
      else if (it.type === "newdie") { const K = KINDS[it.id]; art = dieMini(newDie(it.id)); name = K.name; desc = "Adds a new die to your bag. " + K.desc; tag = "NEW DIE"; r = K.r; }
      else if (it.type === "upgrade") { const U = UPGRADES[it.id]; art = ic(U.art); name = U.name; desc = U.desc; tag = "DIE UPGRADE"; r = U.r; }
      else if (it.type === "guide") { const H = HANDS[it.id]; art = ic("open-book"); name = "Field Guide: " + H.name; desc = "Level up " + H.name + ": +" + H.lc + " Chips and +" + H.lm + " Mult."; tag = "FIELD GUIDE"; }
      else if (it.type === "pack") { const P = PACKS[it.id]; art = ic(P.art); name = P.name; desc = P.desc; tag = "PACK"; }
      else { art = ic("basket"); name = "Bigger Basket"; desc = "Draw 1 more die every hand (max 7)."; tag = "UPGRADE"; r = 2; }
      return '<div class="item r' + r + (it.type === "pack" ? " pack" : "") + (it.sold ? " sold" : "") + '"><div class="tagk">' + tag + '</div><div class="art">' + art + "</div><b>" + name + "</b><p>" + desc + '</p><button class="btn sm" data-act="buy" data-i="' + i + '"' + (it.sold || g.money < it.price ? " disabled" : "") + ">" + (it.sold ? "Sold" : (it.type === "pack" ? "Open " : "Buy ") + cash(it.price)) + "</button></div>";
    };
    const items = S.shop.items.map((it, i) => (it.type === "pack" ? "" : card(it, i))).join("");
    const packs = S.shop.items.map((it, i) => (it.type === "pack" ? card(it, i) : "")).join("");
    return hudHtml() + '<div class="shophead"><h2>' + ic("pickup-truck") + ' Supply Jeep</h2><button class="btn blue sm" data-act="shopreroll"' + (g.money < cost ? " disabled" : "") + ">Restock " + cash(cost) + '</button></div><div class="items three">' + items + '</div><h3 class="sub">' + ic("package") + ' Packs</h3><div class="items">' + packs +
      "</div>" +
      '<div class="service">' + ic("green-salad") + '<div><b>Feed a die to Pip</b><small>Remove a die from your bag (' + g.bag.length + ' dice). Costs 1 more every time you use it.</small></div><button class="btn sm red" data-act="remove"' +
      (g.money < removeCost() || g.bag.length <= g.handSize ? " disabled" : "") + ">Remove " + cash(removeCost()) + "</button></div>" +
      trinketsHtml() + '<button class="btn" data-act="leave">Continue the journey ▶</button>';
  }
  function overHtml() {
    const g = S.G, ck = g.mode === "story" && store.get(CKPT);
    return '<div class="center"><div class="bigart">' + ic("skull") + "</div><h1 class=\"h1s\">Overwhelmed!</h1><p>" + esc(g.name) + ", the dinosaurs got the better of you in <b>Chapter " + (g.ch + 1) + "</b>, against " + foe().name + ".</p>" +
      (ck ? '<button class="btn" data-act="retry">Try Chapter ' + (ck.ch + 1) + " again</button>" : "") + '<button class="btn ' + (ck ? "ghost" : "") + '" data-act="title">Back to title</button><a href="../" class="linkbtn">← Back to Arcade</a></div>';
  }
  function winHtml() {
    return '<div class="center"><div class="logo">' + ic("sauropod", "pipwin") + ic("gem-stone", "gemwin") + '</div><h1 class="h1s">Amber Isle is safe!</h1><p>All five Heartstone shards are home and every dinosaur is calm. Thank you, <b>' + esc(S.G.name) + "</b>!</p><p class=\"small\">Final dice bag: " + S.G.bag.length + " dice, " + S.G.trinkets.length + " trinkets.</p>" +
      '<button class="btn" data-act="title">Back to title</button><a href="../" class="linkbtn">← Back to Arcade</a></div>';
  }

  function render() {
    let h = "";
    if (S.G) setBg(CHAPTERS[Math.min(4, S.G.ch)].pal); else setBg(0);
    switch (S.screen) {
      case "title": h = titleHtml(); break;
      case "name": h = nameHtml(); break;
      case "map": h = mapHtml(); break;
      case "talk": h = talkHtml(); break;
      case "event": h = eventHtml(); break;
      case "play": h = playHtml(); break;
      case "shop": h = shopHtml(); break;
      case "over": h = overHtml(); break;
      case "win": h = winHtml(); break;
    }
    $("app").innerHTML = h;
    $("app").className = "s-" + S.screen;
    if (S.screen === "play") { drawDice(); paintBtns(); paintTarget(); paintHud(); }
    if (S.screen === "name") { const n = $("pname"); if (n && n.focus) n.focus(); }
  }

  // ---------------------------------------------------------------- input
  function act(a, d) {
    d = d || {};
    switch (a) {
      case "newstory": S.screen = "name"; render(); break;
      case "begin": { const n = ($("pname") && $("pname").value || "").trim() || "Ranger"; newRun("story", n.slice(0, 16)); goMap(); break; }
      case "quick": newRun("quick", "Ranger"); goMap(); break;
      case "continue": { const sv = store.get(SAVE); if (sv) loadGame(sv); break; }
      case "retry": { const ck = store.get(CKPT); if (ck) { S.G = ck; uid = ck.uid || 1000; goMap(); } break; }
      case "title": S.screen = "title"; S.G = null; render(); break;
      case "rules": modal("<h3>How to play</h3>" + rulesHtml() + '<div class="mbtns"><button class="btn" data-act="close">Got it</button></div>'); break;
      case "credits": credits(); break;
      case "talk": talkNext(); break;
      case "skiptalk": if (S.talk) { S.talk.i = S.talk.lines.length - 1; talkNext(); } break;
      case "go": goNode(); break;
      case "evpick": chooseEvent(+d.k); break;
      case "evdone": eventDone(); break;
      case "die": hold(+d.i); break;
      case "reroll": reroll(); break;
      case "score": scoreHand(); break;
      case "bag": bagModal(); break;
      case "hands": handsModal(); break;
      case "close": closeModal(); break;
      case "cashout": afterCashout(); break;
      case "leave": goMap(); break;
      case "buy": buy(+d.i); break;
      case "target": applyTarget(+d.i); break;
      case "tcancel": cancelTarget(); break;
      case "packpick": packPick(+d.k); break;
      case "packskip": packSkip(); break;
      case "shopreroll": shopReroll(); break;
      case "remove": removeDie(); break;
      case "sell": sell(+d.j); break;
    }
  }
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    if (el.dataset.act === "talk" && e.target.closest(".skip")) return;
    act(el.dataset.act, el.dataset);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && S.screen === "name") act("begin"); else if ((e.key === " " || e.key === "Enter") && S.screen === "talk") { e.preventDefault(); talkNext(); } });

  // ---- drag trinkets to reorder (pointer events: mouse and touch); a plain tap opens info
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".tr[data-j]");
    if (!el || e.button > 0) return;
    drag = { el, j: +el.dataset.j, x: e.clientX, y: e.clientY, moved: false, ghost: null };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
      if (S.screen === "play" && S.R && S.R.busy) { drag = null; return; }
      drag.moved = true;
      const r = drag.el.getBoundingClientRect(), gh = drag.el.cloneNode(true);
      gh.classList.add("ghost"); gh.style.width = r.width + "px"; gh.style.height = r.height + "px";
      document.body.appendChild(gh); drag.ghost = gh; drag.w = r.width; drag.h = r.height;
      drag.el.classList.add("ph");
    }
    e.preventDefault();
    drag.ghost.style.left = (e.clientX - drag.w / 2) + "px"; drag.ghost.style.top = (e.clientY - drag.h / 2) + "px";
    const box = $("trs"); if (!box) return;
    const tiles = [...box.querySelectorAll(".tr[data-j]")].filter((t) => t !== drag.el);
    const before = tiles.find((t) => { const r = t.getBoundingClientRect(); return e.clientY < r.bottom && e.clientX < r.left + r.width / 2; });
    if (before) { if (drag.el.nextSibling !== before) box.insertBefore(drag.el, before); }
    else { const last = tiles[tiles.length - 1]; if (last && last.nextSibling !== drag.el) box.insertBefore(drag.el, last.nextSibling); }
  });
  document.addEventListener("pointerup", () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) { trinketInfo(d.j); return; }
    d.ghost.remove();
    const old = S.G.trinkets.slice(), order = [...$("trs").querySelectorAll(".tr[data-j]")].map((t) => +t.dataset.j);
    S.G.trinkets = order.map((j) => old[j]);
    $("trs").innerHTML = trinketBar(); autosave();
  });
  document.addEventListener("pointercancel", () => { if (drag && drag.ghost) drag.ghost.remove(); drag = null; const t = $("trs"); if (t && S.G) t.innerHTML = trinketBar(); });

  window.__DD = { S, act, computeScore, classify, resolve, selRes, HANDS, TR, KINDS, UPGRADES, EVENTS, CHAPTERS, target, genShop, handsMax, rerollsMax, newDie, render };
  render();
})();
