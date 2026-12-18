// Code Heist - hack your way through 8 heists. Each heist is 3 puzzles against a rising alarm.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ic = (n) => '<img class="ic" src="art/' + n + '.svg" alt="">';
  const KEY = "code-heist-v1";

  // ---------------------------------------------------------------- data
  const HEISTS = [
    { name: "Corner Shop", art: "convenience-store", pay: 40, brief: "The till at Big Sal's Corner Shop still runs on a firewall from 1998. Perfect for your first job." },
    { name: "Retro Arcade", art: "joystick", pay: 70, brief: "The arcade's prize vault is locked behind a high-score server. Time to insert coin." },
    { name: "City Bank", art: "bank", pay: 120, brief: "The City Bank just upgraded their security. Their IT guy still uses 'password123', though." },
    { name: "Art Gallery", art: "framed-picture", pay: 200, brief: "A priceless painting, a laser grid, and a guard who's very into sudoku." },
    { name: "Royal Casino", art: "slot-machine", pay: 320, brief: "The house always wins. Unless the house's security system loses to you." },
    { name: "Diamond Vault", art: "gem-stone", pay: 500, brief: "Three floors underground, protected by the toughest cipher in the city." },
    { name: "Space Agency", art: "rocket", pay: 750, brief: "Mission control has the best code in the world. And a moon rock worth millions." },
    { name: "Federal Reserve", art: "classical-building", pay: 1100, brief: "The big one. Every system, every alarm, every guard. Pull this off and you're a legend." },
  ];
  const GADGETS = {
    jammer:  { name: "Signal Jammer", art: "satellite-antenna", max: 3, cost: [60, 160, 360], desc: "The alarm rises 20% slower per level." },
    decoder: { name: "Decoder Ring", art: "ring", max: 2, cost: [80, 240], desc: "Each heist: reveal one symbol in a code puzzle (+1 per level)." },
    scanner: { name: "Circuit Scanner", art: "magnifying-glass-tilted-right", max: 3, cost: [50, 140, 320], desc: "Each heist: fix one wrong circuit tile (+1 per level)." },
    smoke:   { name: "Smoke Bomb", art: "dashing-away", max: 2, cost: [120, 320], desc: "Each heist: knock the alarm down by 30% (+1 per level)." },
  };
  const PUZ = { circuit: { name: "Power Circuit", art: "electric-plug", how: "Tap tiles to rotate them. Connect the power to the lock." },
    code: { name: "Codebreaker", art: "locked", how: "Guess the secret code. Green = right symbol, right place. Yellow = right symbol, wrong place." },
    signal: { name: "Signal Memory", art: "satellite-antenna", how: "Watch the signal, then repeat it in the same order." } };
  const SYMS = [["◆", "#ef4444"], ["●", "#22c55e"], ["▲", "#3b82f6"], ["■", "#eab308"], ["★", "#a855f7"], ["✚", "#f97316"]];
  const PADS = [["#22f5b5", "high-voltage"], ["#ff4d6d", "fire"], ["#38bdf8", "droplet"], ["#fbbf24", "star"]];

  // ---------------------------------------------------------------- save
  const fresh = () => ({ money: 0, stars: HEISTS.map(() => 0), gad: { jammer: 0, decoder: 0, scanner: 0, smoke: 0 }, total: 0 });
  let P = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.stars) return Object.assign(fresh(), s); } catch (e) { /* ignore */ } return fresh(); })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* ignore */ } };
  const unlockedUpTo = () => { const i = P.stars.findIndex((s) => s === 0); return i < 0 ? HEISTS.length - 1 : i; };

  // ---------------------------------------------------------------- sound
  let AC = null;
  function beep(freq, dur, type, vol) {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
      o.type = type || "square"; o.frequency.value = freq; g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.12));
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + (dur || 0.12) + 0.02);
    } catch (e) { /* no audio */ }
  }
  const PAD_HZ = [523, 392, 330, 659];

  // ---------------------------------------------------------------- state
  const S = { screen: "title", hi: 0, run: null };
  // run: { hi, alarm, stage, order:[types], puz, charges:{decoder,scanner,smoke}, t }
  const d = () => S.run.hi;           // difficulty 0..7

  // ---- circuit puzzle: a random spanning tree over the grid, then every tile is spun.
  const N = 1, E = 2, Sb = 4, Wb = 8;
  const rot = (m) => ((m << 1) | (m >> 3)) & 15;
  function makeCircuit(n) {
    const sol = Array.from({ length: n * n }, () => 0), seen = new Set();
    const nb = (i) => { const r = Math.floor(i / n), c = i % n, o = []; if (r > 0) o.push([i - n, N, Sb]); if (c < n - 1) o.push([i + 1, E, Wb]); if (r < n - 1) o.push([i + n, Sb, N]); if (c > 0) o.push([i - 1, Wb, E]); return o; };
    const r0 = rand(n), r1 = rand(n), start = r0 * n, stack = [start];
    seen.add(start);
    while (stack.length) {
      const i = stack[stack.length - 1], opts = shuffle(nb(i).filter(([j]) => !seen.has(j)));
      if (!opts.length) { stack.pop(); continue; }
      const [j, a, b] = opts[0]; sol[i] |= a; sol[j] |= b; seen.add(j); stack.push(j);
    }
    sol[start] |= Wb; sol[r1 * n + n - 1] |= E;
    const tiles = sol.map((m) => { let k = rand(4), cur = m; for (let q = 0; q < k; q++) cur = rot(cur); return { base: cur, r: 0, sol: m }; });
    const pz = { type: "circuit", n, r0, r1, tiles };
    for (let k = 0; k < 50 && circuitSolved(pz); k++) { const t = pz.tiles[rand(pz.tiles.length)]; if (rot(t.base) !== t.base) t.base = rot(t.base); }   // never start already solved
    return pz;
  }
  const curMask = (t) => { let m = t.base; for (let q = 0; q < t.r % 4; q++) m = rot(m); return m; };
  function powered(pz) {
    const n = pz.n, on = new Set(), start = pz.r0 * n;
    if (!(curMask(pz.tiles[start]) & Wb)) return on;
    const q = [start]; on.add(start);
    while (q.length) {
      const i = q.shift(), m = curMask(pz.tiles[i]), r = Math.floor(i / n), c = i % n;
      const go = (j, out, inn) => { if (j < 0 || on.has(j)) return; if ((m & out) && (curMask(pz.tiles[j]) & inn)) { on.add(j); q.push(j); } };
      if (r > 0) go(i - n, N, Sb); if (c < n - 1) go(i + 1, E, Wb); if (r < n - 1) go(i + n, Sb, N); if (c > 0) go(i - 1, Wb, E);
    }
    return on;
  }
  const circuitSolved = (pz) => { const end = pz.r1 * pz.n + pz.n - 1; return powered(pz).has(end) && !!(curMask(pz.tiles[end]) & E); };

  // ---- codebreaker
  function makeCode() {
    const len = 3 + (d() >= 3 ? 1 : 0) + (d() >= 6 ? 1 : 0), rep = d() >= 4;
    let code = [];
    if (rep) code = Array.from({ length: len }, () => rand(6)); else code = shuffle([0, 1, 2, 3, 4, 5]).slice(0, len);
    return { type: "code", len, code, rep, guesses: [], cur: [], max: 8, revealed: {} };
  }
  function score(code, g) {
    let x = 0, p = 0; const a = [], b = [];
    code.forEach((c, i) => { if (g[i] === c) x++; else { a.push(c); b.push(g[i]); } });
    b.forEach((v) => { const k = a.indexOf(v); if (k >= 0) { p++; a.splice(k, 1); } });
    return { x, p };
  }

  // ---- signal memory
  function makeSignal() { const len = Math.min(9, 4 + d()); return { type: "signal", seq: Array.from({ length: len }, () => rand(4)), pos: 0, showing: true, speed: 520 - Math.min(220, d() * 30) }; }

  const MAKERS = { circuit: () => makeCircuit([4, 4, 5, 5, 5, 6, 6, 6][d()]), code: makeCode, signal: makeSignal };

  // ---------------------------------------------------------------- run flow
  function startHeist(hi) {
    S.hi = hi;
    S.run = { hi, alarm: 0, stage: 0, order: shuffle(["circuit", "code", "signal"]), puz: null, charges: { decoder: P.gad.decoder, scanner: P.gad.scanner, smoke: P.gad.smoke }, t: performance.now(), over: false };
    nextPuzzle();
  }
  function nextPuzzle() {
    const R = S.run;
    R.puz = MAKERS[R.order[R.stage]]();
    S.screen = "play"; render();
    if (R.puz.type === "signal") playSignal();
  }
  function stageDone() {
    const R = S.run;
    beep(880, 0.1, "triangle", 0.08); setTimeout(() => beep(1320, 0.15, "triangle", 0.08), 90);
    R.stage++;
    if (R.stage >= 3) { heistWon(); return; }
    toast(ic("check-mark-button") + " System cracked! " + (3 - R.stage) + " to go.");
    setTimeout(() => { if (S.run === R && !R.over) nextPuzzle(); }, 650);
  }
  function addAlarm(x) {
    const R = S.run; if (!R || R.over) return;
    R.alarm = Math.min(100, R.alarm + x);
    paintAlarm();
    if (R.alarm >= 100) busted();
  }
  function heistWon() {
    const R = S.run; R.over = true;
    const H = HEISTS[R.hi], stars = R.alarm < 40 ? 3 : R.alarm < 70 ? 2 : 1, loot = Math.round(H.pay * (1 + (100 - R.alarm) / 100));
    const first = P.stars[R.hi] === 0;
    P.money += loot; P.total += loot; P.stars[R.hi] = Math.max(P.stars[R.hi], stars); save();
    document.body.classList.remove("alarm");
    const last = R.hi === HEISTS.length - 1 && first;
    modal('<div class="art">' + ic("money-bag") + "</div><h3>Heist complete!</h3><div class=\"bigstars\">" + starHtml(stars) + '</div><div class="loot">+$' + loot + "</div><p>Alarm level: " + Math.round(R.alarm) + "%. " +
      (stars < 3 ? "Finish with the alarm under 40% for 3 stars." : "Ghost mode. Nobody even noticed.") + "</p>" +
      (last ? "<p><b>You robbed the Federal Reserve. You are officially a legend.</b></p>" : "") +
      '<div class="mbtns"><button class="btn" data-act="board">Back to the hideout</button></div>');
    beep(660, 0.15, "triangle", 0.1); setTimeout(() => beep(990, 0.25, "triangle", 0.1), 150);
  }
  function busted() {
    const R = S.run; R.over = true;
    document.body.classList.remove("alarm");
    for (let k = 0; k < 4; k++) setTimeout(() => beep(k % 2 ? 600 : 800, 0.2, "sawtooth", 0.05), k * 220);
    modal('<div class="art">' + ic("police-car-light") + "</div><h3>Busted!</h3><p>The alarm went off at " + HEISTS[R.hi].name + ". You got out, but without the loot.</p>" +
      '<div class="mbtns"><button class="btn ghost" data-act="board">Hideout</button><button class="btn" data-act="retry">Try again</button></div>', true);
  }

  // ---------------------------------------------------------------- puzzle input
  function rotateTile(i) {
    const R = S.run, pz = R.puz; if (R.over || pz.type !== "circuit" || pz.solved) return;
    pz.tiles[i].r++; beep(300 + rand(80), 0.04, "square", 0.03);
    paintCircuit();
    if (circuitSolved(pz)) { pz.solved = true; const g = document.querySelector(".grid"); if (g) g.classList.add("solvedpulse"); stageDone(); }
  }
  function useScanner() {
    const R = S.run, pz = R.puz; if (pz.type !== "circuit" || R.charges.scanner < 1 || pz.solved) return;
    // fix a tile on the solution path that isn't oriented like the solution
    const wrong = pz.tiles.map((t, i) => i).filter((i) => curMask(pz.tiles[i]) !== pz.tiles[i].sol);
    if (!wrong.length) return;
    const i = wrong[rand(wrong.length)], t = pz.tiles[i];
    while (curMask(t) !== t.sol) t.r++;
    R.charges.scanner--; toast(ic("magnifying-glass-tilted-right") + " Scanner fixed a tile!");
    render();
    if (circuitSolved(pz)) { pz.solved = true; stageDone(); }
  }
  function codeKey(k) {
    const R = S.run, pz = R.puz; if (R.over || pz.type !== "code" || pz.done) return;
    if (k === "del") { pz.cur.pop(); render(); return; }
    if (k === "go") {
      if (pz.cur.length < pz.len) { toast("Fill in all " + pz.len + " symbols first."); return; }
      const fb = score(pz.code, pz.cur); pz.guesses.push({ g: pz.cur.slice(), fb }); pz.cur = [];
      if (fb.x === pz.len) { pz.done = true; render(); stageDone(); return; }
      beep(200, 0.12, "sawtooth", 0.04);
      addAlarm(5);
      if (pz.guesses.length >= pz.max) { toast(ic("warning") + " Too many guesses! The lock reset with a new code."); addAlarm(15); const np = makeCode(); Object.assign(pz, np); }
      render(); return;
    }
    if (pz.cur.length >= pz.len) return;
    pz.cur.push(+k); beep(440 + +k * 60, 0.05, "square", 0.03); render();
  }
  function useDecoder() {
    const R = S.run, pz = R.puz; if (pz.type !== "code" || R.charges.decoder < 1) return;
    const hidden = pz.code.map((c, i) => i).filter((i) => !(i in pz.revealed));
    if (!hidden.length) return;
    const i = hidden[rand(hidden.length)]; pz.revealed[i] = pz.code[i]; R.charges.decoder--;
    toast(ic("ring") + " Decoded position " + (i + 1) + "!"); render();
  }
  async function playSignal() {
    const R = S.run, pz = R.puz;
    pz.showing = true; pz.pos = 0; render();
    await sleep(500);
    for (const k of pz.seq) {
      if (S.run !== R || R.puz !== pz) return;
      lightPad(k, pz.speed * 0.7); await sleep(pz.speed);
    }
    if (S.run !== R || R.puz !== pz) return;
    pz.showing = false; render();
  }
  function lightPad(k, ms) {
    const el = document.querySelector('.pad[data-k="' + k + '"]');
    beep(PAD_HZ[k], ms / 1000, "triangle", 0.08);
    if (!el) return;
    el.classList.add("lit"); setTimeout(() => el.classList.remove("lit"), ms);
  }
  function padTap(k) {
    const R = S.run, pz = R.puz; if (R.over || pz.type !== "signal" || pz.showing || pz.done) return;
    lightPad(k, 220);
    if (pz.seq[pz.pos] === k) {
      pz.pos++; paintDots();
      if (pz.pos >= pz.seq.length) { pz.done = true; stageDone(); }
    } else {
      addAlarm(15); toast(ic("warning") + " Wrong signal! Watch again...");
      const el = document.querySelector(".pads"); if (el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
      if (!R.over) setTimeout(playSignal, 700);
    }
  }
  function useSmoke() {
    const R = S.run; if (R.charges.smoke < 1 || R.over) return;
    R.charges.smoke--; R.alarm = Math.max(0, R.alarm - 30); toast(ic("dashing-away") + " Smoke bomb! The guards lost track of you."); render();
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------------------------------------------------------- shop
  function buyGadget(id) {
    const G = GADGETS[id], l = P.gad[id];
    if (l >= G.max || P.money < G.cost[l]) return;
    P.money -= G.cost[l]; P.gad[id]++; save(); toast(ic(G.art) + " " + G.name + " upgraded!"); render();
  }

  // ---------------------------------------------------------------- rendering
  let toastT = 0;
  function toast(m) { const t = $("toast"); t.innerHTML = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400); }
  function modal(html, bad) { $("mbox").className = "mbox" + (bad ? " bad" : ""); $("mbox").innerHTML = html; $("modal").classList.add("show"); }
  function closeModal() { $("modal").classList.remove("show"); }
  const starHtml = (n) => [0, 1, 2].map((k) => (k < n ? "★" : "<i>★</i>")).join("");

  function titleHtml() {
    return '<div class="top"><a class="pill" href="../">← Arcade</a></div><div class="center title"><div class="art">' + ic("old-key") + "</div><h1>CODE<span>HEIST</span></h1>" +
      '<div class="term mono">&gt; connecting to hideout...<br>&gt; crew: <b>you</b> + one very old laptop<br>&gt; targets found: <b>8</b><br>&gt; objective: crack every system before the alarm goes off_</div>' +
      '<button class="btn" data-act="board">Enter the hideout ' + ic("door") + '</button><a class="link" href="../">← Back to Arcade</a></div>';
  }
  function boardHtml() {
    const up = unlockedUpTo();
    const heists = HEISTS.map((H, i) => {
      const lock = i > up, next = i === up && P.stars[i] === 0;
      return '<div class="heist' + (lock ? " locked" : "") + (next ? " next" : "") + '"><div class="av">' + ic(lock ? "locked" : H.art) + '</div><div class="info"><b>' + (i + 1) + ". " + (lock ? "???" : H.name) + "</b><small>" +
        (lock ? "Complete the previous heist to unlock." : "Loot up to $" + H.pay * 2 + ' · <span class="stars">' + starHtml(P.stars[i]) + "</span>") + "</small></div>" +
        (lock ? "" : '<button class="btn sm' + (next ? "" : " ghost") + '" data-act="brief" data-i="' + i + '">' + (P.stars[i] ? "Replay" : "Plan") + "</button>") + "</div>";
    }).join("");
    const gad = Object.keys(GADGETS).map((id) => {
      const G = GADGETS[id], l = P.gad[id], maxed = l >= G.max;
      return '<div class="gad">' + ic(G.art) + "<b>" + G.name + '</b><span class="lvl">Level ' + l + "/" + G.max + "</span><small>" + G.desc + '</small><button class="btn sm alt" data-act="gadget" data-id="' + id + '"' + (maxed || P.money < G.cost[l] ? " disabled" : "") + ">" + (maxed ? "Maxed" : "Buy $" + G.cost[l]) + "</button></div>";
    }).join("");
    return '<div class="top"><a class="pill" href="../">← Arcade</a><span class="sp"></span><h1 style="font-size:22px">THE HIDEOUT</h1><span class="sp"></span><span class="pill gold">' + ic("money-bag") + " $" + P.money + "</span></div>" +
      '<div class="sec">TARGETS</div><div class="heists">' + heists + '</div><div class="sec">GADGETS</div><div class="gadgets">' + gad + "</div>";
  }
  function briefHtml() {
    const H = HEISTS[S.hi];
    return '<div class="top"><button class="pill" data-act="board">← Hideout</button></div><div class="center"><div class="art" style="font-size:0">' + ic(H.art).replace('class="ic"', 'class="ic" style="width:96px;height:96px"') + "</div><h2>" + H.name + "</h2>" +
      '<div class="term mono">&gt; ' + H.brief + "<br><br>&gt; security layers: <b>3</b><br>&gt; payout: <b>$" + H.pay + "–$" + H.pay * 2 + "</b> (more if the alarm stays low)</div>" +
      '<p style="font-size:13px;opacity:.8">The alarm creeps up while you work, and mistakes make it jump. If it hits 100%, you\'re busted.</p><button class="btn" data-act="go">Start the heist ' + ic("old-key") + "</button></div>";
  }
  function hudHtml() {
    const R = S.run, H = HEISTS[R.hi], pz = R.puz;
    return '<div class="hud"><div class="r tgt">' + ic(H.art) + "<b>" + H.name + '</b><span style="flex:1"></span><div class="stage">' + [0, 1, 2].map((k) => '<i class="' + (k < R.stage ? "done" : k === R.stage ? "cur" : "") + '"></i>').join("") + "</div></div>" +
      '<div class="ameter"><i id="alarmBar" style="width:' + R.alarm + '%"></i><span id="alarmTxt">' + ic("police-car-light") + " ALARM " + Math.round(R.alarm) + "%</span></div></div>" +
      '<div class="ptitle"><h2>' + ic(PUZ[pz.type].art) + " " + PUZ[pz.type].name + "</h2><small>" + PUZ[pz.type].how + "</small></div>";
  }
  function toolsHtml() {
    const R = S.run, pz = R.puz, t = [];
    if (pz.type === "circuit" && P.gad.scanner) t.push('<button class="btn sm alt" data-act="scanner"' + (R.charges.scanner < 1 ? " disabled" : "") + ">" + ic("magnifying-glass-tilted-right") + " Scanner ×" + R.charges.scanner + "</button>");
    if (pz.type === "code" && P.gad.decoder) t.push('<button class="btn sm alt" data-act="decoder"' + (R.charges.decoder < 1 ? " disabled" : "") + ">" + ic("ring") + " Decoder ×" + R.charges.decoder + "</button>");
    if (P.gad.smoke) t.push('<button class="btn sm red" data-act="smoke"' + (R.charges.smoke < 1 ? " disabled" : "") + ">" + ic("dashing-away") + " Smoke ×" + R.charges.smoke + "</button>");
    return t.length ? '<div class="tools">' + t.join("") + "</div>" : "";
  }
  const PIPE = (m) => '<svg viewBox="0 0 100 100">' + [[N, "50,50 50,0"], [E, "50,50 100,50"], [Sb, "50,50 50,100"], [Wb, "50,50 0,50"]].filter(([b]) => m & b)
    .map(([, p]) => '<polyline points="' + p + '" stroke="currentColor" stroke-width="20" stroke-linecap="square" fill="none"/>').join("") + '<circle cx="50" cy="50" r="15" fill="currentColor"/></svg>';
  function circuitHtml() {
    const pz = S.run.puz, n = pz.n, s = "min(64px, calc((min(100vw, 560px) - 110px - " + 3 * (n - 1) + "px) / " + n + "))";   // tile size fits any screen
    const side = (row, art) => '<div class="term-side" style="--s:' + s + '">' + Array.from({ length: n }, (_, r) => "<div>" + (r === row ? ic(art) : "") + "</div>").join("") + "</div>";
    return '<div class="circ" style="--s:' + s + '">' + side(pz.r0, "high-voltage") + '<div class="grid" style="grid-template-columns:repeat(' + n + ', var(--s))">' +
      pz.tiles.map((t, i) => '<button class="cell" data-act="tile" data-i="' + i + '"><span style="display:block;width:100%;height:100%;transform:rotate(' + t.r * 90 + 'deg);transition:transform .16s">' + PIPE(t.base) + "</span></button>").join("") +
      "</div>" + side(pz.r1, "unlocked") + "</div>";
  }
  function paintCircuit() {
    const pz = S.run.puz, on = powered(pz);
    document.querySelectorAll(".cell").forEach((el) => {
      const i = +el.dataset.i; el.classList.toggle("on", on.has(i));
      el.firstChild.style.transform = "rotate(" + pz.tiles[i].r * 90 + "deg)";
    });
  }
  function codeHtml() {
    const pz = S.run.puz;
    const slot = (v, cls) => '<div class="slot' + (cls || "") + '"' + (v != null ? ' style="color:' + SYMS[v][1] + '"' : "") + ">" + (v != null ? SYMS[v][0] : "") + "</div>";
    const fb = (f) => '<div class="fb">' + Array.from({ length: pz.len }, (_, k) => '<i class="' + (k < f.x ? "x" : k < f.x + f.p ? "p" : "") + '"></i>').join("") + "</div>";
    const rows = pz.guesses.slice(-5).map((g) => '<div class="grow">' + g.g.map((v) => slot(v)).join("") + fb(g.fb) + "</div>").join("");
    const cur = '<div class="grow">' + Array.from({ length: pz.len }, (_, k) => (k in pz.revealed && pz.cur[k] == null ? '<div class="slot cur" style="color:' + SYMS[pz.revealed[k]][1] + ';opacity:.5">' + SYMS[pz.revealed[k]][0] + "</div>" : slot(pz.cur[k], k === pz.cur.length ? " cur" : ""))).join("") + '<div class="fb"></div></div>';
    return '<div class="guesses">' + rows + cur + '</div><div class="legend"><span><i style="background:#22f5b5"></i>right place</span><span><i style="background:#fbbf24"></i>wrong place</span><span>Guess ' + (pz.guesses.length + 1) + "/" + pz.max + "</span></div>" +
      (pz.rep ? '<div class="legend">Symbols can repeat in this code.</div>' : "") +
      '<div class="keys" style="margin:0 auto">' + SYMS.map(([s, c], k) => '<button class="sym" style="background:' + c + '" data-act="sym" data-k="' + k + '">' + s + "</button>").join("") + "</div>" +
      '<div class="tools"><button class="btn sm ghost" data-act="sym" data-k="del">⌫ Delete</button><button class="btn sm" data-act="sym" data-k="go">Try code ' + ic("old-key") + "</button></div>";
  }
  function signalHtml() {
    const pz = S.run.puz;
    return '<p style="text-align:center;font-weight:900;color:' + (pz.showing ? "var(--cyan)" : "var(--neon)") + '">' + (pz.showing ? "Watch the signal..." : "Your turn! Repeat it.") + "</p>" +
      '<div class="pads" style="margin:0 auto">' + PADS.map(([c, art], k) => '<button class="pad" style="background:' + c + ";color:" + c + '" data-act="pad" data-k="' + k + '"' + (pz.showing ? " disabled" : "") + ">" + ic(art) + "</button>").join("") + "</div>" +
      '<div class="dots" id="dots"></div>';
  }
  function paintDots() { const pz = S.run.puz, el = $("dots"); if (el) el.innerHTML = pz.seq.map((_, k) => '<i class="' + (k < pz.pos ? "d" : "") + '"></i>').join(""); }
  function playHtml() {
    const pz = S.run.puz;
    return hudHtml() + (pz.type === "circuit" ? circuitHtml() : pz.type === "code" ? codeHtml() : signalHtml()) + toolsHtml() +
      '<div style="text-align:center"><button class="pill" data-act="abort">Abort heist</button></div>';
  }
  function render() {
    const s = S.screen;
    $("app").innerHTML = s === "title" ? titleHtml() : s === "board" ? boardHtml() : s === "brief" ? briefHtml() : playHtml();
    if (s === "play") { if (S.run.puz.type === "circuit") paintCircuit(); if (S.run.puz.type === "signal") paintDots(); }
  }
  function paintAlarm() {
    const R = S.run; if (!R) return;
    const b = $("alarmBar"), t = $("alarmTxt");
    if (b) b.style.width = R.alarm + "%";
    if (t) t.innerHTML = ic("police-car-light") + " ALARM " + Math.round(R.alarm) + "%";
    document.body.classList.toggle("alarm", S.screen === "play" && !R.over && R.alarm >= 70);
  }

  // ---------------------------------------------------------------- input & loop
  function act(a, el) {
    switch (a) {
      case "board": closeModal(); S.screen = "board"; S.run = null; document.body.classList.remove("alarm"); render(); break;
      case "brief": S.hi = +el.dataset.i; S.screen = "brief"; render(); break;
      case "go": startHeist(S.hi); break;
      case "retry": closeModal(); startHeist(S.hi); break;
      case "tile": rotateTile(+el.dataset.i); break;
      case "scanner": useScanner(); break;
      case "decoder": useDecoder(); break;
      case "smoke": useSmoke(); break;
      case "sym": codeKey(el.dataset.k); break;
      case "pad": padTap(+el.dataset.k); break;
      case "gadget": buyGadget(el.dataset.id); break;
      case "abort": modal("<h3>Abort the heist?</h3><p>You'll leave empty-handed.</p><div class=\"mbtns\"><button class=\"btn ghost\" data-act=\"close\">Keep going</button><button class=\"btn red\" data-act=\"board\">Abort</button></div>", true); break;
      case "close": closeModal(); break;
    }
  }
  document.addEventListener("click", (e) => { const el = e.target.closest("[data-act]"); if (el && !el.disabled) act(el.dataset.act, el); });
  let last = performance.now();
  function tick() {
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now;
    const R = S.run;
    if (R && S.screen === "play" && !R.over && !$("modal").classList.contains("show")) {
      const rate = (0.55 + d() * 0.1) * Math.pow(0.8, P.gad.jammer);   // % per second
      addAlarm(rate * dt);
    }
  }
  setInterval(tick, 100);
  render();
  window.__CH = { S, P: () => P, act, makeCircuit, circuitSolved, curMask, score, startHeist, rotateTile, codeKey, padTap, HEISTS, setP: (x) => { P = x; } };
})();
