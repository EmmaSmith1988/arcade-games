// Dicebeard's Gambit - a pirate dice roguelike in the spirit of Balatro. Plain JS, no dependencies.
(() => {
  "use strict";
  const FAST = !!window.__DB_FAST;                       // test hook: no animation delays
  const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? 0 : ms));
  const $ = (id) => document.getElementById(id);
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rand(a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const KEY = "dicebeard-best";

  // ---------------------------------------------------------------- hands
  const HAND_ORDER = ["five", "four", "bigstraight", "fullhouse", "straight", "three", "twopair", "pair", "high"];
  const HANDS = {
    high:        { name: "High Die",        c: 5,   m: 1,  lc: 10, lm: 1, ex: "Just your best die" },
    pair:        { name: "Pair",            c: 10,  m: 2,  lc: 15, lm: 1, ex: "2 of the same number" },
    twopair:     { name: "Two Pair",        c: 20,  m: 2,  lc: 20, lm: 1, ex: "Two different pairs" },
    three:       { name: "Three of a Kind", c: 30,  m: 3,  lc: 20, lm: 2, ex: "3 of the same number" },
    straight:    { name: "Straight",        c: 30,  m: 4,  lc: 30, lm: 3, ex: "4 in a row, like 2-3-4-5" },
    fullhouse:   { name: "Full House",      c: 40,  m: 4,  lc: 25, lm: 2, ex: "3 of one + 2 of another" },
    bigstraight: { name: "Big Straight",    c: 45,  m: 5,  lc: 30, lm: 3, ex: "5 in a row, like 1-2-3-4-5" },
    four:        { name: "Four of a Kind",  c: 60,  m: 7,  lc: 30, lm: 3, ex: "4 of the same number" },
    five:        { name: "Five of a Kind",  c: 100, m: 10, lc: 40, lm: 4, ex: "5 of the same number" },
  };

  // Works out the best hand in a list of die values. Returns the hand type and which dice score.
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
  const KINDS = {
    plain:  { name: "Bone Die",    art: "🎲", badge: "",   price: 0, desc: "A plain old die." },
    loaded: { name: "Loaded Die",  art: "⚓", badge: "⚓", price: 5, desc: "Never rolls a 1 or a 2. Higher numbers, more chips!" },
    golden: { name: "Golden Die",  art: "💰", badge: "💰", price: 5, desc: "Earn $2 every time it scores." },
    fire:   { name: "Fire Die",    art: "🔥", badge: "🔥", price: 6, desc: "+4 Mult every time it scores." },
    frost:  { name: "Frost Die",   art: "❄️", badge: "❄️", price: 5, desc: "+30 Chips every time it scores." },
    lucky:  { name: "Lucky Die",   art: "🍀", badge: "🍀", price: 6, desc: "1 in 3 chance of +15 Mult when it scores." },
    wild:   { name: "Wild Die",    art: "🌈", badge: "★",  price: 7, desc: "Counts as whichever number makes your best hand." },
  };
  const rollValue = (d) => (d.kind === "loaded" ? 3 + rand(4) : 1 + rand(6));

  // ---------------------------------------------------------------- trinkets (like jokers)
  // fx(ctx) returns {c: chips, m: +mult, x: xmult, g: money} or null.
  const has = (ctx, ...t) => t.includes(ctx.type);
  const TR = {
    cutlass: { name: "Rusty Cutlass", art: "🗡️", price: 4, desc: "+4 Mult.", fx: () => ({ m: 4 }) },
    pistols: { name: "Pair of Pistols", art: "🔫", price: 5, desc: "Pair or Two Pair: +12 Mult.", fx: (c) => has(c, "pair", "twopair") ? { m: 12 } : null },
    anchor:  { name: "Heavy Anchor", art: "⚓", price: 5, desc: "Straight or Big Straight: +60 Chips.", fx: (c) => has(c, "straight", "bigstraight") ? { c: 60 } : null },
    sails:   { name: "Sixes Sails", art: "⛵", price: 5, desc: "Each scoring 6: +20 Chips.", fx: (c) => { const n = c.sc.filter((d) => d.v === 6).length; return n ? { c: 20 * n } : null; } },
    snake:   { name: "Snake Eyes Charm", art: "🐍", price: 5, desc: "Each scoring 1: +4 Mult.", fx: (c) => { const n = c.sc.filter((d) => d.v === 1).length; return n ? { m: 4 * n } : null; } },
    odd:     { name: "Odd Fellow", art: "🥃", price: 5, desc: "Each scoring odd die: +8 Chips.", fx: (c) => { const n = c.sc.filter((d) => d.v % 2 === 1).length; return n ? { c: 8 * n } : null; } },
    even:    { name: "Even Keel", art: "⚖️", price: 6, desc: "Each scoring even die: +3 Mult.", fx: (c) => { const n = c.sc.filter((d) => d.v % 2 === 0).length; return n ? { m: 3 * n } : null; } },
    barrel:  { name: "Rum Barrel", art: "🛢️", price: 6, desc: "+3 Mult for every reroll you did not use this hand.", fx: (c) => c.rerolls > 0 ? { m: 3 * c.rerolls } : null },
    piggy:   { name: "Piggy Purse", art: "🐷", price: 6, desc: "+1 Mult for every $4 you are holding.", fx: (c) => c.money >= 4 ? { m: Math.floor(c.money / 4) } : null },
    pocket:  { name: "Pocket Change", art: "🪙", price: 5, desc: "Earn $1 every time you score a hand.", fx: () => ({ g: 1 }) },
    spyglass:{ name: "Spyglass", art: "🔭", price: 7, desc: "×2 Mult on the first hand of each round.", fx: (c) => c.handNo === 1 ? { x: 2 } : null },
    chest:   { name: "Dead Man's Chest", art: "☠️", price: 8, desc: "×3 Mult on the very last hand of a round.", fx: (c) => c.last ? { x: 3 } : null },
    kraken:  { name: "Baby Kraken", art: "🐙", price: 8, desc: "Three of a Kind or better: ×1.5 Mult.", fx: (c) => has(c, "three", "fullhouse", "four", "five", "straight", "bigstraight") ? { x: 1.5 } : null },
    crown:   { name: "Captain's Crown", art: "👑", price: 9, desc: "×1.4 Mult. Always.", fx: () => ({ x: 1.4 }) },
    compass: { name: "Brass Compass", art: "🧭", price: 6, desc: "+1 hand every round.", fx: null },
    parrot:  { name: "Chatty Parrot", art: "🦜", price: 6, desc: "+1 reroll every hand.", fx: null },
    tooth:   { name: "Gold Tooth", art: "🦷", price: 5, desc: "Earn $3 at the end of every round.", fx: null },
  };
  const TR_IDS = Object.keys(TR);
  const DIE_KINDS = ["loaded", "golden", "fire", "frost", "lucky", "wild"];
  const CHART_POOL = ["high", "pair", "pair", "twopair", "three", "three", "straight", "fullhouse", "four"];
  const PACKS = {
    dice:    { name: "Dice Crate", art: "📦", price: 4, desc: "Open it and pick 1 of 3 special dice." },
    trinket: { name: "Treasure Chest", art: "🧰", price: 5, desc: "Open it and pick 1 of 3 trinkets." },
  };

  // ---------------------------------------------------------------- blinds & bosses
  const BASE = [225, 700, 1800, 4400, 9500];            // score needed per ante (small blind)
  const BLIND_MUL = [1, 1.5, 2], BLIND_PAY = [3, 4, 5], BLIND_NAME = ["Small Blind", "Big Blind", "Boss Blind"], BLIND_ART = ["⛵", "🚢", "🏴‍☠️"];
  const target = (ante, b) => Math.round((BASE[ante - 1] * BLIND_MUL[b]) / 5) * 5;
  const BOSSES = {
    storm:   { name: "The Storm", desc: "1 fewer reroll each hand.", rr: -1 },
    seas:    { name: "Rough Seas", desc: "1 fewer hand this round.", h: -1 },
    curse:   { name: "Cursed Sixes", desc: "Scoring 6s give 0 chips.", cursed: true },
    kraken:  { name: "The Kraken", desc: "Base Mult of every hand is halved.", halve: true },
    mutiny:  { name: "Mutiny!", desc: "Your first trinket is disabled.", mutiny: true },
    tax:     { name: "Pirate Tax", desc: "Lose $2 every time you score a hand.", tax: 2 },
    davy:    { name: "Davy Jones", desc: "1 fewer reroll each hand AND 6s give 0 chips.", rr: -1, cursed: true },
  };

  // ---------------------------------------------------------------- state
  const S = { screen: "title", G: null, R: null, shop: null, best: loadBest() };
  function loadBest() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
  function saveBest(n) { if (n > S.best) { S.best = n; try { localStorage.setItem(KEY, String(n)); } catch (e) { /* ignore */ } } }

  function newRun() {
    const bosses = shuffle(["storm", "seas", "curse", "kraken", "mutiny", "tax"]).slice(0, 4).concat(["davy"]);
    S.G = { ante: 1, blind: 0, money: 4, dice: Array.from({ length: 5 }, () => ({ kind: "plain", v: 1 })), trinkets: [], levels: {}, bosses };
    S.R = null; S.shop = null;
  }
  const G = () => S.G;
  const owns = (id) => S.G.trinkets.some((t) => t.id === id);
  const bossFx = () => (S.R && S.R.boss ? BOSSES[S.R.boss] : {});
  const handsMax = () => 4 + (owns("compass") ? 1 : 0) + (bossFx().h || 0);
  const rerollsMax = () => 2 + (owns("parrot") ? 1 : 0) + (bossFx().rr || 0);

  // ---------------------------------------------------------------- hand resolving & scoring
  // Wild dice are set to whatever value makes the best hand.
  function resolve(dice) {
    const vals = dice.map((d) => d.v);
    const wilds = dice.map((d, i) => (d.kind === "wild" ? i : -1)).filter((i) => i >= 0).slice(0, 3);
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
  const lvl = (type) => S.G.levels[type] || 0;
  const baseOf = (type) => {
    const H = HANDS[type], l = lvl(type);
    let m = H.m + H.lm * l;
    if (bossFx().halve) m = Math.max(1, Math.floor(m / 2));
    return { c: H.c + H.lc * l, m };
  };
  const pipChips = (v) => (bossFx().cursed && v === 6 ? 0 : v);

  // Builds the list of scoring events (animated one by one) and the final total.
  // The dice the player picked (max 5) form the hand, and every picked die scores.
  function selRes() {
    const ids = [...S.R.held].sort((a, b) => a - b);
    if (!ids.length) return null;
    const res = resolve(ids.map((i) => S.G.dice[i]));
    return { ids, res, combo: res.idx.slice().sort((a, b) => a - b).map((k) => ids[k]) };   // combo = dice that actually score
  }
  function computeScore() {
    const g = S.G, R = S.R, sr = selRes(), res = sr.res, b = baseOf(res.type);
    const events = [{ src: "hand", c: b.c, m: b.m }];
    const sc = sr.combo.map((i) => ({ i, v: res.vals[sr.ids.indexOf(i)], kind: g.dice[i].kind }));
    for (const d of sc) {
      const ev = { src: { die: d.i }, c: pipChips(d.v) };
      if (d.kind === "frost") ev.c += 30;
      if (d.kind === "fire") ev.m = 4;
      if (d.kind === "lucky" && Math.random() < 1 / 3) ev.m = 15;
      if (d.kind === "golden") ev.g = 2;
      events.push(ev);
    }
    const ctx = { type: res.type, sc, handNo: R.handNo, last: R.hands === 1, rerolls: R.rerolls, money: g.money };
    g.trinkets.forEach((t, j) => {
      if (!TR[t.id].fx || (bossFx().mutiny && j === 0)) return;
      const e = TR[t.id].fx(ctx);
      if (e) events.push(Object.assign({ src: { tr: j } }, e));
    });
    let chips = 0, mult = 0, money = 0;
    for (const e of events) { chips += e.c || 0; mult += e.m || 0; if (e.x) mult *= e.x; money += e.g || 0; }
    return { type: res.type, sc, events, total: Math.floor(chips * mult), money };
  }

  // ---------------------------------------------------------------- DOM helpers
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const faceHtml = (v) => { let h = ""; for (let i = 0; i < 9; i++) h += PIPS[v].includes(i) ? '<i class="pip"></i>' : "<i></i>"; return h; };
  const dieEl = (i) => document.querySelector('.tray [data-i="' + i + '"]');
  let toastT = 0;
  function toast(msg, ms) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms || 2400); }
  function modal(html) { $("mbox").innerHTML = html; $("modal").classList.add("show"); }
  function closeModal() { $("modal").classList.remove("show"); }
  function floatAt(el, text, cls) {
    if (!el) return;
    const r = el.getBoundingClientRect(), d = document.createElement("div");
    d.className = "float " + cls; d.textContent = text;
    d.style.left = (r.left + r.width / 2) + "px"; d.style.top = (r.top + r.height / 2 - 10) + "px";
    document.body.appendChild(d); setTimeout(() => d.remove(), 1000);
  }
  const bump = (el) => { if (!el) return; el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); };
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? (n / 1e3).toFixed(1) + "K" : String(n));

  // ---------------------------------------------------------------- round logic
  function startRound() {
    const g = S.G, boss = g.blind === 2 ? g.bosses[g.ante - 1] : null;
    S.R = { target: target(g.ante, g.blind), score: 0, boss, handNo: 1, held: new Set(), rolled: false, busy: false, over: false, hands: 0, rerolls: 0 };
    S.R.hands = handsMax(); S.R.rerolls = rerollsMax();
    S.screen = "play"; render();
    rollDice(g.dice.map((_, i) => i));
  }

  async function rollDice(idxs) {
    const g = S.G, R = S.R;
    R.busy = true; paintBtns();
    idxs.forEach((i) => { const e = dieEl(i); if (e) e.classList.add("rolling"); g.dice[i].v = rollValue(g.dice[i]); });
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
    if (!R || R.busy || !R.rolled || R.over) return;
    if (R.held.has(i)) R.held.delete(i);
    else if (R.held.size >= 5) { toast("You can pick up to 5 dice for a hand"); return; }
    else R.held.add(i);
    drawDice(); paintBtns(); paintPreview();
  }
  function reroll() {
    const R = S.R;
    if (!R || R.busy || R.over || R.rerolls < 1) return;
    const idxs = S.G.dice.map((_, i) => i).filter((i) => !R.held.has(i));
    if (!idxs.length) return;
    R.rerolls--; paintHud();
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
      if (!R.held.has(i)) { e.classList.remove("held"); e.classList.add("dim"); }       // not played
      else if (!inSc.has(i)) { e.classList.remove("held"); e.classList.add("nos"); }    // played, but not part of the combo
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
      if (srcEl && e.src !== "hand") srcEl.classList.add(e.src.die !== undefined ? "score" : "pulse");
      if (e.c) { chips += e.c; cEl.textContent = chips; bump(cEl); if (e.src !== "hand") floatAt(srcEl, "+" + e.c, "c"); }
      if (e.m) { mult += e.m; mEl.textContent = mult; bump(mEl); if (e.src !== "hand") floatAt(srcEl, "+" + e.m + " Mult", "m"); }
      if (e.x) { mult = Math.round(mult * e.x * 100) / 100; mEl.textContent = mult; bump(mEl); floatAt(srcEl, "×" + e.x, "x"); }
      if (e.g) { g.money += e.g; floatAt(srcEl, "+$" + e.g, "g"); paintHud(); }
      if (e.src === "hand") { cEl.textContent = chips; mEl.textContent = mult; }
    }
    await wait(450);
    R.score += r.total;
    floatAt($("cch"), "+" + fmt(r.total), "x");
    paintTarget();
    await wait(650);
    if (bossFx().tax) { g.money = Math.max(0, g.money - bossFx().tax); paintHud(); toast("Pirate Tax! -$" + bossFx().tax); }
    R.hands--;
    if (R.score >= R.target) { R.over = true; return roundWon(); }
    if (R.hands <= 0) { R.over = true; return runLost(); }
    R.handNo++; R.rerolls = rerollsMax(); R.held.clear(); R.rolled = false;
    $("hname").textContent = "Roll!"; $("cch").textContent = "0"; $("cml").textContent = "0";
    drawDice(); paintHud();
    rollDice(g.dice.map((_, i) => i));
  }

  function roundWon() {
    const g = S.G, R = S.R, isBoss = g.blind === 2;
    const pay = BLIND_PAY[g.blind], handBonus = R.hands, interest = Math.min(5, Math.floor(g.money / 5)), tooth = owns("tooth") ? 3 : 0;
    const total = pay + handBonus + interest + tooth;
    g.money += total;
    const final = isBoss && g.ante >= 5;
    modal('<div style="font-size:54px">🏴‍☠️</div><h3>' + (isBoss ? "Boss defeated!" : "Blind beaten!") + '</h3><div class="cash">' +
      "<div><span>Reward</span><b>$" + pay + "</b></div><div><span>Hands left (" + handBonus + " × $1)</span><b>$" + handBonus + "</b></div>" +
      "<div><span>Interest ($1 per $5)</span><b>$" + interest + "</b></div>" + (tooth ? "<div><span>🦷 Gold Tooth</span><b>$3</b></div>" : "") +
      '<div class="tot"><span>Total</span><b>$' + total + "</b></div></div>" +
      '<div class="mbtns"><button class="btn" data-act="' + (final ? "win" : "shop") + '">' + (final ? "Claim the treasure! 💎" : "To the shop 🛒") + "</button></div>");
    paintHud();
  }
  function runLost() {
    saveBest(S.G.ante);
    S.screen = "over"; render();
  }
  function afterBlind() {
    const g = S.G;
    if (g.blind === 2) { g.blind = 0; g.ante++; saveBest(g.ante); } else g.blind++;
  }

  // ---------------------------------------------------------------- shop
  function genShop() {
    const g = S.G, items = [], used = new Set(g.trinkets.map((t) => t.id));
    const types = ["trinket", "trinket", "die", "chart"];
    if (g.dice.length < 7) types.push("slot");
    let slotUsed = false;
    for (let k = 0; k < 3; k++) {
      let ty = pick(types);
      if (ty === "slot") { if (slotUsed) ty = "chart"; slotUsed = true; }
      if (ty === "trinket") {
        const c = TR_IDS.filter((id) => !used.has(id));
        if (c.length) { const id = pick(c); used.add(id); items.push({ type: "trinket", id, price: TR[id].price }); continue; }
        ty = "chart";
      }
      if (ty === "die") { const kind = pick(DIE_KINDS); items.push({ type: "die", id: kind, price: KINDS[kind].price }); }
      else if (ty === "chart") { const hid = pick(CHART_POOL); items.push({ type: "chart", id: hid, price: 4 }); }
      else items.push({ type: "slot", id: "slot", price: 10 });
    }
    for (let k = 0; k < 2; k++) { const id = pick(["dice", "trinket"]); items.push({ type: "pack", id, price: PACKS[id].price }); }
    return items;
  }
  function openShop() {
    S.shop = { items: genShop(), rerolls: 0 };
    S.screen = "shop"; render();
  }
  // Adds a special die: replaces a plain die, or asks which die to replace. onDone runs once it is placed.
  function addDie(kind, onDone) {
    const g = S.G, plain = g.dice.findIndex((d) => d.kind === "plain");
    if (plain >= 0) { g.dice[plain].kind = kind; onDone(); closeModal(); toast(KINDS[kind].name + " added to your dice!"); render(); return; }
    S.pending = { kind, onDone };
    modal("<h3>Replace which die?</h3><p>All your dice are special already. Pick one to swap for the " + KINDS[kind].name + ".</p><div class=\"pick\">" +
      g.dice.map((d, k) => '<button class="die k-' + d.kind + '" data-act="replace" data-i="' + k + '"><span class="face">' + faceHtml(3) + '</span><span class="kb">' + KINDS[d.kind].badge + "</span></button>").join("") +
      '</div><div class="mbtns"><button class="btn ghost" data-act="repcancel">Cancel</button></div>');
  }
  function replaceDie(k) {
    const g = S.G, p = S.pending;
    if (!p || !g.dice[k]) return;
    g.dice[k].kind = p.kind; S.pending = null; p.onDone(); closeModal(); toast(KINDS[p.kind].name + " added to your dice!"); render();
  }
  function repCancel() { S.pending = null; if (S.packOpen) showPack(); else closeModal(); }
  function buy(i) {
    const g = S.G, it = S.shop.items[i];
    if (!it || it.sold) return;
    if (g.money < it.price) { toast("Not enough gold!"); return; }
    const paid = () => { g.money -= it.price; it.sold = true; };
    if (it.type === "trinket") {
      if (g.trinkets.length >= 5) { toast("Trinket slots are full. Tap one to sell it first!"); return; }
      paid(); g.trinkets.push({ id: it.id });
    } else if (it.type === "chart") {
      paid(); g.levels[it.id] = lvl(it.id) + 1; toast(HANDS[it.id].name + " is now level " + (lvl(it.id) + 1) + "!");
    } else if (it.type === "slot") {
      if (g.dice.length >= 7) return;
      paid(); g.dice.push({ kind: "plain", v: 1 }); toast("You gained an extra die! 🎲");
    } else if (it.type === "die") {
      addDie(it.id, paid); return;
    } else if (it.type === "pack") {
      if (it.id === "trinket" && g.trinkets.length >= 5) { toast("Trinket slots are full. Tap one to sell it first!"); return; }
      paid();
      const opts = it.id === "dice" ? shuffle(DIE_KINDS.slice()).slice(0, 3) : shuffle(TR_IDS.filter((id) => !owns(id))).slice(0, 3);
      S.packOpen = { kind: it.id, opts };
      render(); showPack(); return;
    }
    render();
  }
  const dieMini = (kind) => '<span class="die mini k-' + kind + '"><span class="face">' + faceHtml(5) + '</span><span class="kb">' + KINDS[kind].badge + "</span></span>";
  function showPack() {
    const P = S.packOpen, K = PACKS[P.kind];
    modal('<div style="font-size:50px">' + K.art + "</div><h3>" + K.name + "</h3><p>Pick one to keep:</p><div class=\"popts\">" + P.opts.map((id, k) => {
      const o = P.kind === "dice" ? KINDS[id] : TR[id];
      return '<button class="popt" data-act="packpick" data-k="' + k + '">' + (P.kind === "dice" ? dieMini(id) : '<span class="pa">' + o.art + "</span>") +
        '<span class="pt"><b>' + o.name + "</b><small>" + o.desc + "</small></span></button>";
    }).join("") + '</div><div class="mbtns"><button class="btn ghost" data-act="packskip">Skip</button></div>');
  }
  function packPick(k) {
    const P = S.packOpen; if (!P) return;
    const id = P.opts[k]; if (!id) return;
    if (P.kind === "trinket") {
      if (S.G.trinkets.length >= 5) { toast("Trinket slots are full!"); return; }
      S.G.trinkets.push({ id }); S.packOpen = null; closeModal(); toast(TR[id].name + " joins your crew!"); render();
    } else addDie(id, () => { S.packOpen = null; });
  }
  function packSkip() { S.packOpen = null; closeModal(); }
  function shopReroll() {
    const cost = 2 + S.shop.rerolls;
    if (S.G.money < cost) { toast("Not enough gold!"); return; }
    S.G.money -= cost; S.shop.rerolls++; S.shop.items = genShop(); render();
  }
  function sellInfo(j) {
    const t = S.G.trinkets[j]; if (!t) return;
    const T = TR[t.id], sell = Math.floor(T.price / 2);
    modal('<div style="font-size:54px">' + T.art + "</div><h3>" + T.name + "</h3><p>" + T.desc + '</p><div class="mbtns"><button class="btn ghost" data-act="close">Close</button>' +
      (S.screen === "shop" ? '<button class="btn red" data-act="sell" data-j="' + j + '">Sell $' + sell + "</button>" : "") + "</div>");
  }
  function sell(j) {
    const t = S.G.trinkets[j]; if (!t) return;
    S.G.money += Math.floor(TR[t.id].price / 2); S.G.trinkets.splice(j, 1); closeModal(); render();
  }
  function deckModal() {
    const g = S.G;
    modal("<h3>Your dice (" + g.dice.length + ")</h3><div class=\"popts\">" + g.dice.map((d) => '<div class="popt">' + dieMini(d.kind) + '<span class="pt"><b>' + KINDS[d.kind].name +
      "</b><small>" + KINDS[d.kind].desc + "</small></span></div>").join("") + '</div><div class="mbtns"><button class="btn" data-act="close">Close</button></div>');
  }
  function handsModal() {
    modal("<h3>Your hands</h3><p style=\"opacity:.75\">Buy Sea Charts in the shop to level up a hand.</p><table class=\"hl\">" +
      HAND_ORDER.slice().reverse().map((t) => { const b = baseOf(t); return "<tr><td><b>" + HANDS[t].name + (lvl(t) ? " <span style=\"color:var(--gold)\">Lv " + (lvl(t) + 1) + "</span>" : "") + "</b><br><small style=\"opacity:.7\">" + HANDS[t].ex + "</small></td><td class=\"n\"><span style=\"color:#7dd3fc\">" + b.c + "</span> × <span style=\"color:#fca5a5\">" + b.m + "</span></td></tr>"; }).join("") +
      '</table><div class="mbtns"><button class="btn" data-act="close">Close</button></div>');
  }

  // ---------------------------------------------------------------- rendering
  function trinketBar() {
    const g = S.G;
    let h = g.trinkets.map((t, j) => '<div class="tr' + (S.R && bossFx().mutiny && j === 0 && S.screen === "play" ? " off" : "") + '" data-j="' + j + '"><span class="no">' + (j + 1) + "</span>" + TR[t.id].art + "</div>").join("");
    for (let k = g.trinkets.length; k < 5; k++) h += '<div class="tr empty">trinket</div>';
    return h;
  }
  function trinketsHtml() {
    return '<div class="trinkets" id="trs">' + trinketBar() + '</div><div class="trhint">Trinkets trigger left → right. Drag to reorder, tap for info.</div>';
  }
  function hudHtml() {
    const g = S.G;
    return '<div class="hud"><a href="../" title="Back to arcade">← 🕹️</a><span class="pill">Port ' + g.ante + "/5</span><span class=\"pill\" id=\"bl\">" + BLIND_NAME[g.blind] + '</span><span class="sp"></span><button class="pill pb" data-act="deck">🎲</button><button class="pill pb" data-act="hands">📜</button><span class="pill gold" id="mon">$' + g.money + "</span></div>";
  }
  function paintHud() {
    if ($("mon")) $("mon").textContent = "$" + S.G.money;
    if ($("hl")) $("hl").textContent = "🖐 Hands " + S.R.hands;
    if ($("rl")) $("rl").textContent = "🔁 Rerolls " + S.R.rerolls;
  }
  function paintTarget() {
    const R = S.R;
    $("rs").textContent = fmt(R.score);
    $("bar").style.width = Math.min(100, (R.score / R.target) * 100) + "%";
  }
  function drawDice() {
    const g = S.G, R = S.R, sr = R.rolled ? selRes() : null, shown = {};
    if (sr) sr.ids.forEach((i, k) => (shown[i] = sr.res.vals[k]));
    const tray = $("tray"); if (!tray) return;
    tray.style.setProperty("--n", g.dice.length);
    tray.innerHTML = g.dice.map((d, i) => '<button class="die k-' + d.kind + (R.held.has(i) ? " held" : "") + '" data-act="die" data-i="' + i + '"><span class="face">' + faceHtml(shown[i] || d.v) +
      '</span><span class="kb">' + KINDS[d.kind].badge + '</span><span class="lock">✔</span></button>').join("");
  }
  function paintBtns() {
    const R = S.R; if (!R || !$("rr")) return;
    const allHeld = R.held.size >= S.G.dice.length;
    $("rr").disabled = R.busy || R.over || R.rerolls < 1 || allHeld || !R.rolled;
    $("rr").textContent = "Reroll others (" + R.rerolls + ")";
    $("sc").disabled = R.busy || R.over || !R.rolled || !R.held.size;
    paintHud();
  }
  function paintPreview() {
    const R = S.R, g = S.G; if (!R || !R.rolled || R.busy) return;
    const sr = selRes();
    if (!sr) { document.querySelectorAll(".tray .die.nos").forEach((e) => e.classList.remove("nos")); $("hname").textContent = "Tap dice to pick your hand"; $("cch").textContent = "0"; $("cml").textContent = "0"; return; }
    const res = sr.res, b = baseOf(res.type);
    const pips = res.idx.reduce((s, k) => s + pipChips(res.vals[k]), 0), inC = new Set(sr.combo);
    document.querySelectorAll(".tray .die").forEach((e) => e.classList.toggle("nos", S.R.held.has(+e.dataset.i) && !inC.has(+e.dataset.i)));
    $("hname").textContent = HANDS[res.type].name + (lvl(res.type) ? " · Lv " + (lvl(res.type) + 1) : "");
    $("cch").textContent = b.c + pips; $("cml").textContent = b.m;
  }

  function playHtml() {
    const R = S.R, bf = R.boss ? BOSSES[R.boss] : null;
    return hudHtml() +
      '<div class="target"><div class="row"><span>Score at least <b>' + fmt(R.target) + '</b></span><span>Round score <b id="rs">0</b></span></div><div class="bar"><i id="bar"></i></div></div>' +
      '<div class="boss' + (bf ? "" : " none") + '">' + (bf ? "⚠️ <b>" + bf.name + ":</b> " + bf.desc : "·") + "</div>" +
      '<div class="calc"><div class="hname" id="hname">Rolling...</div><div class="cm"><span class="chips" id="cch">0</span><span class="x">×</span><span class="mult" id="cml">0</span></div></div>' +
      '<div class="tray" id="tray"></div><div class="infoline"><span class="pill" id="hl"></span><span class="pill" id="rl"></span></div>' +
      '<div class="btns"><button class="btn blue" id="rr" data-act="reroll">Reroll</button><button class="btn" id="sc" data-act="score">Score picked</button></div>' +
      trinketsHtml();
  }

  function titleHtml() {
    const shipArt = '<svg viewBox="0 0 200 150" width="210" class="ship" xmlns="http://www.w3.org/2000/svg"><path d="M20 100 h160 l-26 34 h-108z" fill="#5b3a1e" stroke="#2a1a0c" stroke-width="3"/><rect x="96" y="14" width="6" height="90" fill="#3b2412"/>' +
      '<path d="M102 20 q48 22 0 70z" fill="#f4efe2" stroke="#b9ad8c" stroke-width="2"/><path d="M96 28 q-42 20 0 56z" fill="#e8dfc6" stroke="#b9ad8c" stroke-width="2"/><rect x="118" y="44" width="22" height="22" rx="5" fill="#fff" stroke="#1c1c2e" stroke-width="2"/><circle cx="125" cy="51" r="2.6" fill="#1c1c2e"/><circle cx="133" cy="59" r="2.6" fill="#1c1c2e"/><circle cx="129" cy="55" r="2.6" fill="#1c1c2e"/>' +
      '<path d="M102 14 l22 8 -22 8z" fill="#ef4444"/></svg>';
    return '<div class="center">' + shipArt + "<h1>Dicebeard's<br>Gambit</h1><p>Roll the bones, beat the blinds and sail through 5 ports to claim Davy Jones' treasure!</p>" +
      '<ul class="rules"><li>Each hand: your dice roll. <b>Tap up to 5 dice to pick them</b>. Reroll the others, or score the ones you picked.</li><li>The combo your picked dice make sets your <b style="color:#7dd3fc">Chips</b> × <b style="color:#fca5a5">Mult</b>. Dice in the combo add their pips as chips. Picked dice outside the combo are played but score nothing.</li><li>Trinkets trigger from left to right. Drag them to change the order.</li>' +
      "<li>Beat the target score before you run out of hands.</li><li>Spend gold on trinkets, special dice and Sea Charts that level up your hands.</li></ul>" +
      (S.best ? "<p>Best: reached port " + S.best + "</p>" : "") +
      '<button class="btn" data-act="start">Set sail! ⛵</button></div>';
  }
  function blindHtml() {
    const g = S.G;
    const cards = [0, 1, 2].map((b) => {
      const st = b < g.blind ? "done" : b === g.blind ? "cur" : "locked", boss = b === 2 ? BOSSES[g.bosses[g.ante - 1]] : null;
      return '<div class="blind ' + st + '"><div class="ic">' + (st === "done" ? "✅" : BLIND_ART[b]) + "</div><h3>" + (b === 2 ? boss.name : BLIND_NAME[b]) + '</h3><div style="grid-row:span 2">' +
        (st === "cur" ? '<button class="btn sm" data-act="play">Play</button>' : "") + '</div><div class="tg">Score at least <b>' + fmt(target(g.ante, b)) + "</b> · Reward $" + BLIND_PAY[b] + "</div>" +
        (boss ? '<div class="eff">⚠️ ' + boss.desc + "</div>" : "") + "</div>";
    }).join("");
    return hudHtml() + '<h2 style="text-align:center;margin-top:4px">Port ' + g.ante + (g.ante === 5 ? " · Davy Jones' Lair" : "") + '</h2><div class="blinds">' + cards + "</div>" + trinketsHtml();
  }
  function shopHtml() {
    const g = S.G, cost = 2 + S.shop.rerolls;
    const card = (it, i) => {
      let art, name, desc, tag;
      if (it.type === "trinket") { const T = TR[it.id]; art = T.art; name = T.name; desc = T.desc; tag = "TRINKET"; }
      else if (it.type === "die") { const K = KINDS[it.id]; art = K.art; name = K.name; desc = K.desc; tag = "SPECIAL DIE"; }
      else if (it.type === "chart") { const H = HANDS[it.id]; art = "🗺️"; name = "Sea Chart: " + H.name; desc = "Level up " + H.name + ": +" + H.lc + " Chips and +" + H.lm + " Mult. (Now level " + (lvl(it.id) + 1) + ")"; tag = "SEA CHART"; }
      else if (it.type === "pack") { const P = PACKS[it.id]; art = P.art; name = P.name; desc = P.desc; tag = "PACK"; }
      else { art = "🎲"; name = "Extra Die"; desc = "Add another die to your hand (max 7). More dice, bigger combos!"; tag = "UPGRADE"; }
      return '<div class="item' + (it.type === "pack" ? " pack" : "") + (it.sold ? " sold" : "") + '"><div class="tagk">' + tag + '</div><div class="art">' + art + "</div><b>" + name + "</b><p>" + desc + '</p><button class="btn sm" data-act="buy" data-i="' + i + '"' + (it.sold || g.money < it.price ? " disabled" : "") + ">" + (it.sold ? "Sold" : (it.type === "pack" ? "Open $" : "Buy $") + it.price) + "</button></div>";
    };
    const items = S.shop.items.map((it, i) => (it.type === "pack" ? "" : card(it, i))).join("");
    const packs = S.shop.items.map((it, i) => (it.type === "pack" ? card(it, i) : "")).join("");
    return hudHtml() + '<div class="shophead"><h2>🛒 Port Market</h2><button class="btn blue sm" data-act="shopreroll"' + (g.money < cost ? " disabled" : "") + ">Reroll $" + cost + '</button></div><div class="items three">' + items + '</div><h3 class="sub">📦 Packs</h3><div class="items">' + packs +
      '</div>' + trinketsHtml() + '<button class="btn" data-act="next">Next blind ▶</button>';
  }
  function overHtml() {
    const g = S.G;
    return '<div class="center"><div style="font-size:70px">🦈</div><h1 style="font-size:2.4rem">Sunk!</h1><p>You went down at <b>port ' + g.ante + "</b> (" + BLIND_NAME[g.blind] + "). Your crew had " + g.trinkets.length + " trinkets and " + g.dice.length + " dice.</p>" +
      (S.best ? "<p>Best: port " + S.best + "</p>" : "") + '<button class="btn" data-act="start">Sail again</button><a href="../" style="color:#7dd3fc">← Back to arcade</a></div>';
  }
  function winHtml() {
    return '<div class="center"><div style="font-size:70px">💎</div><h1 style="font-size:2.4rem">Treasure won!</h1><p>You beat Davy Jones and claimed the treasure with <b>$' + S.G.money + "</b> in your pocket. Legendary!</p>" +
      '<button class="btn" data-act="start">Sail again</button><a href="../" style="color:#7dd3fc">← Back to arcade</a></div>';
  }

  function render() {
    let h = "";
    switch (S.screen) {
      case "title": h = titleHtml(); break;
      case "blind": h = blindHtml(); break;
      case "play": h = playHtml(); break;
      case "shop": h = shopHtml(); break;
      case "over": h = overHtml(); break;
      case "win": h = winHtml(); break;
    }
    $("app").innerHTML = h;
    if (S.screen === "play") { drawDice(); paintBtns(); paintTarget(); paintHud(); }
  }

  // ---------------------------------------------------------------- input
  function act(a, d) {
    d = d || {};
    switch (a) {
      case "start": newRun(); S.screen = "blind"; render(); break;
      case "play": startRound(); break;
      case "die": hold(+d.i); break;
      case "reroll": reroll(); break;
      case "score": scoreHand(); break;
      case "hands": handsModal(); break;
      case "close": closeModal(); break;
      case "shop": closeModal(); afterBlind(); openShop(); break;
      case "win": closeModal(); saveBest(5); S.screen = "win"; render(); break;
      case "next": S.screen = "blind"; render(); break;
      case "buy": buy(+d.i); break;
      case "replace": replaceDie(+d.i); break;
      case "repcancel": repCancel(); break;
      case "packpick": packPick(+d.k); break;
      case "packskip": packSkip(); break;
      case "deck": deckModal(); break;
      case "shopreroll": shopReroll(); break;
      case "sell": sell(+d.j); break;
    }
  }
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el) act(el.dataset.act, el.dataset);
  });
  // ---- drag trinkets to reorder (pointer events work for mouse and touch); a plain tap opens info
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
  function endDrag() {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) { sellInfo(d.j); return; }
    d.ghost.remove();
    const old = S.G.trinkets.slice(), order = [...$("trs").querySelectorAll(".tr[data-j]")].map((t) => +t.dataset.j);
    S.G.trinkets = order.map((j) => old[j]);
    $("trs").innerHTML = trinketBar();
  }
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", () => { if (drag && drag.ghost) drag.ghost.remove(); drag = null; const t = $("trs"); if (t) t.innerHTML = trinketBar(); });
  window.__DB = { S, act, computeScore, classify, resolve, HANDS, TR, KINDS, BOSSES, target, genShop, handsMax, rerollsMax, selRes };
  render();
})();
