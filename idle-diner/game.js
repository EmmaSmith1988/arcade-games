// Idle Diner - an idle restaurant tycoon. Plain JS, no dependencies.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = "idle-diner-v1";
  const MILES = [10, 25, 50, 100, 200, 300, 400, 500];   // each doubles that station's income
  const CHEF_MULT = 3, CHEF_COST = 60;                    // chef cost = station base cost x 60
  const STAR_BONUS = 0.15, OFFLINE_CAP = 8 * 3600, VIP_MS = 30000;
  const PEOPLE = ["🧑", "👩", "👨", "🧒", "👵", "🧔", "👩‍🦰", "🧑‍🦱", "👴"];

  // cost = price of first level, g = cost growth per level, rev = income per cycle per level, time = cycle seconds
  const DEFS = [
    { name: "Burger Stand",    art: "🍔", cost: 10,     g: 1.10, rev: 1,     time: 1 },
    { name: "Pizza Oven",      art: "🍕", cost: 120,    g: 1.12, rev: 12,    time: 3 },
    { name: "Taco Truck",      art: "🌮", cost: 1.4e3,  g: 1.13, rev: 130,   time: 6 },
    { name: "Sushi Bar",       art: "🍣", cost: 1.6e4,  g: 1.13, rev: 1.4e3, time: 12 },
    { name: "Ramen House",     art: "🍜", cost: 1.9e5,  g: 1.14, rev: 1.5e4, time: 24 },
    { name: "Steakhouse",      art: "🥩", cost: 2.2e6,  g: 1.14, rev: 1.7e5, time: 48 },
    { name: "Dessert Parlour", art: "🍰", cost: 2.7e7,  g: 1.15, rev: 2e6,   time: 96 },
    { name: "Fancy Bistro",    art: "🍷", cost: 3.4e8,  g: 1.15, rev: 2.4e7, time: 192 },
    { name: "Sky Lounge",      art: "🍸", cost: 5e9,    g: 1.16, rev: 3e8,   time: 384 },
    { name: "Space Diner",     art: "🚀", cost: 7e10,   g: 1.16, rev: 4e9,   time: 768 },
  ];

  const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc", "Ud", "Dd"];
  function fmt(n) {
    if (!isFinite(n)) return "∞";
    if (n < 1000) return n < 10 ? (Math.floor(n * 10) / 10).toFixed(1).replace(/\.0$/, "") : String(Math.floor(n));
    const e = Math.min(Math.floor(Math.log10(n) / 3), SUF.length - 1);
    const v = n / Math.pow(1000, e);
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)) + SUF[e];
  }

  // ------------------------------------------------------------ state
  const fresh = () => ({ cash: 10, run: 0, total: 0, stars: 0, mode: "1", boostEnd: 0, last: Date.now(),
    st: DEFS.map(() => ({ lvl: 0, chef: false, prog: 0 })) });
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const s = JSON.parse(raw), f = Object.assign(fresh(), s);
      f.st = DEFS.map((_, i) => Object.assign({ lvl: 0, chef: false, prog: 0 }, (s.st || [])[i] || {}));
      if (!isFinite(f.cash)) f.cash = 10;
      return f;
    } catch (e) { return fresh(); }
  }
  let G = load();
  function save() { G.last = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) { /* ignore */ } }

  // ------------------------------------------------------------ maths
  const levelMult = (i) => { let m = 1; for (const ms of MILES) if (G.st[i].lvl >= ms) m *= 2; return m; };
  const mult = (i) => levelMult(i) * (G.st[i].chef ? CHEF_MULT : 1);
  const timeStr = (s) => (s < 60 ? s + "s" : (s / 60).toFixed(s % 60 ? 1 : 0) + " min");
  const globalMult = () => (1 + STAR_BONUS * G.stars) * (Date.now() < G.boostEnd ? 2 : 1);
  const stIps = (i) => G.st[i].lvl * DEFS[i].rev * mult(i) / DEFS[i].time;
  const ips = () => { let t = 0; for (let i = 0; i < DEFS.length; i++) t += stIps(i); return t * globalMult(); };
  const costFor = (i, n) => { const d = DEFS[i]; return d.cost * Math.pow(d.g, G.st[i].lvl) * (Math.pow(d.g, n) - 1) / (d.g - 1); };
  function maxAfford(i) {
    const d = DEFS[i], first = d.cost * Math.pow(d.g, G.st[i].lvl);
    if (G.cash < first) return 0;
    return Math.max(1, Math.floor(Math.log(1 + G.cash * (d.g - 1) / first) / Math.log(d.g) + 1e-9));
  }
  const buyCount = (i) => (G.mode === "max" ? Math.max(1, maxAfford(i)) : +G.mode);
  const chefCost = (i) => DEFS[i].cost * CHEF_COST;
  const visible = (i) => i === 0 || G.st[i - 1].lvl > 0;
  const pending = () => Math.floor(Math.sqrt(G.run / 1e7));
  function earn(x) { G.cash += x; G.run += x; G.total += x; }

  // ------------------------------------------------------------ actions
  function buy(i) {
    const n = buyCount(i), c = costFor(i, n);
    if (G.cash < c) return;
    const wasHidden = i + 1 < DEFS.length && G.st[i].lvl === 0;
    const before = levelMult(i);
    G.cash -= c; G.st[i].lvl += n;
    if (levelMult(i) > before) toast("🟣 Milestone! " + DEFS[i].name + " income is now ×" + levelMult(i) + " from levels alone");
    else if (wasHidden) toast("New station unlocked: " + DEFS[i + 1].name + " " + DEFS[i + 1].art);
    save(); refresh();
  }
  function hireChef(i) {
    const c = chefCost(i);
    if (G.st[i].chef || G.cash < c || G.st[i].lvl < 1) return;
    G.cash -= c; G.st[i].chef = true; toast("Chef hired at " + DEFS[i].name + "! Income ×" + CHEF_MULT); save(); refresh();
  }
  function branch() {
    const n = pending();
    if (n < 1) { toast("Earn $10M in one run to open a branch."); return; }
    if (!confirm("Open a new branch? You restart from scratch but gain " + n + " ⭐ (+" + Math.round(n * STAR_BONUS * 100) + "% income).")) return;
    const stars = G.stars + n, mode = G.mode;
    G = fresh(); G.stars = stars; G.mode = mode;
    build(); save(); refresh();
    toast("Welcome to branch #" + (stars + 1) + "!");
  }
  function resetAll() {
    if (!confirm("Delete ALL progress, including stars?")) return;
    G = fresh(); build(); save(); refresh();
  }

  // ------------------------------------------------------------ UI
  let toastT = 0;
  function toast(msg, ms) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms || 2600);
  }

  function build() {
    $("list").innerHTML = DEFS.map((d, i) =>
      '<div class="st" id="st' + i + '"><div class="main"><div class="icon">' + d.art + '</div><div class="mid"><div class="top2"><b>' + d.name +
      '</b><span class="lv" id="lv' + i + '"></span></div><div class="bar"><i id="bar' + i + '"></i></div><div class="earn" id="earn' + i + '"></div>' +
      '<div class="mulrow" id="mul' + i + '"></div></div><button class="buy" id="buy' + i + '" data-act="buy" data-i="' + i + '"></button></div>' +
      '<div class="msrow"><div class="mstxt" id="mt' + i + '"></div><div class="bar ms"><i id="ms' + i + '"></i></div></div>' +
      '<div class="chefrow" id="chefrow' + i + '"><div class="ctext" id="ctext' + i + '"></div><button class="chef" id="chef' + i + '" data-act="chef" data-i="' + i + '"></button></div></div>').join("");
  }

  function refresh() {
    $("cash").textContent = fmt(G.cash);
    $("ips").textContent = fmt(ips());
    $("stars").textContent = G.stars;
    const left = G.boostEnd - Date.now();
    $("boost").textContent = left > 0 ? "⚡×2 " + Math.ceil(left / 1000) + "s" : "";
    const gm = globalMult();
    for (let i = 0; i < DEFS.length; i++) {
      const el = $("st" + i), s = G.st[i], d = DEFS[i];
      el.classList.toggle("hide", !visible(i));
      if (!visible(i)) continue;
      el.classList.toggle("locked", s.lvl === 0);
      const n = buyCount(i), c = costFor(i, n);
      $("lv" + i).textContent = s.lvl > 0 ? "Level " + s.lvl : "Not open yet";
      if (s.lvl > 0) {
        $("earn" + i).innerHTML = "Earns <b>$" + fmt(d.rev * s.lvl * mult(i) * gm) + "</b> every " + timeStr(d.time) + " &middot; $" + fmt(stIps(i) * gm) + "/s";
      } else {
        $("earn" + i).innerHTML = "Open it to earn <b>$" + fmt(d.rev) + "</b> every " + timeStr(d.time) + " for each level";
      }
      const chips = [];
      const lm = levelMult(i);
      if (lm > 1) chips.push('<span class="mchip p">🟣 Milestones ×' + lm + "</span>");
      if (s.chef) chips.push('<span class="mchip g">👨‍🍳 Chef ×' + CHEF_MULT + "</span>");
      if (G.stars > 0) chips.push('<span class="mchip y">🌟 Branches ×' + (1 + STAR_BONUS * G.stars).toFixed(2) + "</span>");
      if (Date.now() < G.boostEnd) chips.push('<span class="mchip o">⚡ VIP ×2</span>');
      $("mul" + i).innerHTML = chips.length ? chips.join("") : '<span class="mchip">No bonuses yet</span>';
      const nextMs = MILES.find((m) => m > s.lvl), prevMs = MILES.filter((m) => m <= s.lvl).pop() || 0;
      $("mt" + i).innerHTML = nextMs ? "🟣 <b>Bonus at Level " + nextMs + "</b>: this station's income ×2 &nbsp;(" + s.lvl + "/" + nextMs + ")" : "🟣 All milestone bonuses unlocked!";
      $("ms" + i).style.width = nextMs ? ((s.lvl - prevMs) / (nextMs - prevMs)) * 100 + "%" : "100%";
      const b = $("buy" + i);
      b.innerHTML = (s.lvl === 0 ? "Open" : "Buy +" + n + (n > 1 ? " levels" : " level")) + "<br>$" + fmt(c);
      b.disabled = G.cash < c;
      const row = $("chefrow" + i), ch = $("chef" + i), ct = $("ctext" + i);
      row.style.display = s.lvl > 0 ? "" : "none";
      row.className = "chefrow" + (s.chef ? " done" : "");
      if (s.chef) {
        ct.innerHTML = "👨‍🍳 <b>Chef hired</b> – this station earns ×" + CHEF_MULT + " income";
        ch.style.display = "none";
      } else {
        const extra = stIps(i) * gm * (CHEF_MULT - 1);
        ct.innerHTML = "👨‍🍳 <b>Hire a Chef</b>: income of this station ×" + CHEF_MULT + " for good <span class=\"gain\">(+$" + fmt(extra) + "/s)</span>";
        ch.style.display = "";
        ch.textContent = "Hire $" + fmt(chefCost(i));
        ch.disabled = G.cash < chefCost(i);
      }
    }
    const p = pending();
    $("branchInfo").textContent = p >= 1 ? "Open a branch now for +" + p + " ⭐" : "Earn $10M this run to open your first branch (this run: $" + fmt(G.run) + ")";
    $("branchBtn").disabled = p < 1;
    $("stats").textContent = "This run: $" + fmt(G.run) + " · All time: $" + fmt(G.total);
    document.querySelectorAll(".modes button").forEach((b) => b.classList.toggle("on", b.dataset.m === G.mode));
  }

  function bars() {
    for (let i = 0; i < DEFS.length; i++) {
      if (G.st[i].lvl > 0) $("bar" + i).style.width = Math.min(100, G.st[i].prog * 100) + "%";
    }
  }

  function floatIn(id, text) {
    const p = $(id); if (!p) return;
    const s = document.createElement("span");
    s.className = "fl"; s.textContent = text; s.style.right = "112px"; s.style.top = "6px";
    p.appendChild(s); setTimeout(() => s.remove(), 900);
  }

  // ------------------------------------------------------------ simulation
  function tick(dt) {
    const gm = globalMult();
    for (let i = 0; i < DEFS.length; i++) {
      const s = G.st[i]; if (s.lvl < 1) continue;
      s.prog += dt / DEFS[i].time;
      if (s.prog >= 1) {
        const cycles = Math.floor(s.prog); s.prog -= cycles;
        const gain = DEFS[i].rev * s.lvl * mult(i) * gm * cycles;
        earn(gain);
        if (visible(i)) floatIn("st" + i, "+$" + fmt(gain));
      }
    }
  }

  // ------------------------------------------------------------ customers
  let custCount = 0, custT = 1, vipT = 40 + Math.random() * 30;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function spawnCust(vip) {
    const sc = $("scene");
    const b = document.createElement("button");
    const dur = vip ? 9 : 6 + Math.random() * 3;
    b.className = "cust" + (vip ? " vip" : "");
    b.textContent = vip ? "🤵" : pick(PEOPLE);
    b.style.animationDuration = dur + "s";
    b.style.bottom = (6 + Math.random() * 30) + "px";
    let gone = false;
    const remove = () => { if (!gone) { gone = true; custCount--; b.remove(); } };
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (vip) { G.boostEnd = Math.max(Date.now(), G.boostEnd) + VIP_MS; toast("VIP served! Income ×2 for 30s ⚡"); }
      else { const tip = Math.max(3, ips() * 6); earn(tip); pop(ev, "+$" + fmt(tip)); }
      remove(); refresh();
    });
    sc.appendChild(b); custCount++;
    setTimeout(remove, (dur + 0.4) * 1000);
  }
  function pop(ev, text) {
    const sc = $("scene"), r = sc.getBoundingClientRect();
    const s = document.createElement("span");
    s.className = "fl"; s.textContent = text;
    s.style.left = (ev.clientX - r.left - 20) + "px"; s.style.top = (ev.clientY - r.top - 20) + "px";
    sc.appendChild(s); setTimeout(() => s.remove(), 900);
  }

  // ------------------------------------------------------------ main loop
  let prev = performance.now(), txt = 0, saveT = 0;
  function frame(now) {
    let dt = (now - prev) / 1000; prev = now;
    if (dt > 2) {                                   // tab was asleep: pay offline income
      const gain = ips() * Math.min(dt, OFFLINE_CAP);
      if (gain > 0) { earn(gain); if (dt > 30) toast("Welcome back! You earned $" + fmt(gain) + " while away.", 4500); }
    } else tick(Math.min(dt, 0.25));
    custT -= dt; vipT -= dt;
    if (custT <= 0) { custT = 2 + Math.random() * 2.5; if (custCount < 5) spawnCust(false); }
    if (vipT <= 0) { vipT = 50 + Math.random() * 40; spawnCust(true); }
    bars();
    txt += dt; saveT += dt;
    if (txt > 0.1) { txt = 0; refresh(); }
    if (saveT > 5) { saveT = 0; save(); }
    requestAnimationFrame(frame);
  }

  function toggleHelp() { $("help").classList.toggle("show"); }
  // ------------------------------------------------------------ input
  $("app").addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act, i = +el.dataset.i;
    if (a === "buy") buy(i);
    else if (a === "chef") hireChef(i);
    else if (a === "mode") { G.mode = el.dataset.m; refresh(); }
    else if (a === "branch") branch();
    else if (a === "reset") resetAll();
    else if (a === "help") toggleHelp();
  });
  $("scene").addEventListener("click", (e) => {
    if (e.target !== $("scene") && !(e.target.classList && e.target.classList.contains("counter"))) return;
    const t = Math.max(1, ips() * 0.25);
    earn(t); pop(e, "+$" + fmt(t)); refresh();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  window.addEventListener("beforeunload", save);

  // offline progress from last session
  const away = (Date.now() - G.last) / 1000;
  if (away > 60) {
    const gain = ips() * Math.min(away, OFFLINE_CAP);
    if (gain > 0) { earn(gain); setTimeout(() => toast("Welcome back! Your diner earned $" + fmt(gain) + " while you were away.", 5000), 400); }
  }
  build(); refresh();
  let seen = true;
  try { seen = !!localStorage.getItem(KEY + "-help"); localStorage.setItem(KEY + "-help", "1"); } catch (e) { /* ignore */ }
  if (!seen) toggleHelp();
  window.__ID = { get G() { return G; }, DEFS, tick, buy, hireChef, ips, costFor, buyCount, chefCost, pending, earn, branch, refresh, visible };
  requestAnimationFrame(frame);
})();
