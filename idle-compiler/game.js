// Idle Compiler - an idle coding tycoon. Tap to type, hire a team, ship it all, then IPO for a permanent bonus.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const KEY = "idle-compiler-v1";
  const ic = (n) => '<img class="ic" src="art/' + n + '.svg" alt="">';

  // ---------------------------------------------------------------- the team (generators)
  const GENS = [
    { id: "intern", name: "Intern", art: "student", cost: 15, lps: 0.1, desc: "Mostly fixes typos. Sometimes makes new ones." },
    { id: "junior", name: "Junior Dev", art: "man-technologist", cost: 100, lps: 1, desc: "Copies from Stack Overflow at lightning speed." },
    { id: "senior", name: "Senior Dev", art: "woman-technologist", cost: 1100, lps: 8, desc: "Writes less code, but it actually works." },
    { id: "duck", name: "Rubber Duck", art: "duck", cost: 12000, lps: 47, desc: "Listens patiently. Somehow fixes everything." },
    { id: "bot", name: "Code Bot", art: "robot", cost: 130000, lps: 260, desc: "Never sleeps, never complains, never stops committing." },
    { id: "startup", name: "Startup Team", art: "rocket", cost: 1.4e6, lps: 1400, desc: "Moves fast and breaks things (in a good way)." },
    { id: "dc", name: "Data Centre", art: "office-building", cost: 2e7, lps: 7800, desc: "Compiles the code before you've finished thinking it." },
    { id: "quantum", name: "Quantum Computer", art: "atom-symbol", cost: 3.3e8, lps: 44000, desc: "Writes every possible program at once." },
    { id: "ai", name: "Singularity AI", art: "brain", cost: 5.1e9, lps: 260000, desc: "The code writes itself. Then writes poetry about it." },
  ];
  const GROW = 1.15;
  const UPNAMES = {
    intern: ["Free Pizza", "Mentorship Program", "A Real Desk Chair", "Paid Internships", "Intern Hackathon"],
    junior: ["Stack Overflow Tab", "Code Reviews", "Dual Monitors", "Pair Programming", "Career Ladder"],
    senior: ["Noise-Cancelling Headphones", "Architecture Diagrams", "Standing Desk", "10x Mindset", "Tech Lead Title"],
    duck: ["Squeaky Duck", "Golden Duck", "Duck Army", "Duck Whisperer", "Quantum Duck"],
    bot: ["Autocomplete", "Test Generator", "Self-Healing Code", "Bot Swarm", "Bot Union"],
    startup: ["Free Snacks", "Ping Pong Table", "Seed Funding", "Series A", "Unicorn Status"],
    dc: ["Faster Fans", "Liquid Cooling", "Edge Servers", "Solar Farm", "Orbital Servers"],
    quantum: ["Qubit Stabiliser", "Superposition Commits", "Entangled Branches", "Schrödinger Tests", "Many-Worlds Merge"],
    ai: ["Prompt Engineering", "Self-Improvement Loop", "Infinite Context", "Dream Coding", "It Writes Itself"],
  };
  const UNLOCK_AT = [1, 5, 25, 50, 100], PRICE_X = [10, 50, 500, 5000, 50000];
  // upgrades: gen ×2, click upgrades, and global boosts
  const UPS = [];
  GENS.forEach((G, gi) => UNLOCK_AT.forEach((n, k) => UPS.push({ id: G.id + k, name: UPNAMES[G.id][k], art: G.art, cost: G.cost * PRICE_X[k], kind: "gen", gen: gi, need: n,
    desc: G.name + "s are twice as fast." })));
  [["Mechanical Keyboard", "keyboard", 100, 2], ["RGB Lighting", "high-voltage", 5000, 2], ["Split Ergo Keyboard", "keyboard", 2.5e5, 2], ["Typing Gloves", "gloves", 2e7, 2], ["Neural Interface", "brain", 2e9, 2]]
    .forEach(([name, art, cost, x], k) => UPS.push({ id: "click" + k, name, art, cost, kind: "click", x, desc: "Each tap types twice as many lines." }));
  [["Vim Mastery", "keyboard", 1e6, 0.02], ["Emacs Mastery", "laptop", 1e8, 0.03], ["Flow State Playlist", "headphone", 1e10, 0.05]]
    .forEach(([name, art, cost, p], k) => UPS.push({ id: "pct" + k, name, art, cost, kind: "pct", p, desc: "Each tap also types " + p * 100 + "% of your lines per second." }));
  [["Coffee Machine", "hot-beverage", 5e4, 0.1], ["Office Plants", "potted-plant", 5e5, 0.1], ["Dark Mode", "crescent-moon", 5e6, 0.15], ["Four-Day Week", "calendar", 5e7, 0.2], ["Remote Island Office", "desert-island", 5e8, 0.25]]
    .forEach(([name, art, cost, p], k) => UPS.push({ id: "all" + k, name, art, cost, kind: "all", p, desc: "Your whole team codes " + p * 100 + "% faster." }));
  UPS.sort((a, b) => a.cost - b.cost);
  const UPMAP = Object.fromEntries(UPS.map((u) => [u.id, u]));

  // ---------------------------------------------------------------- state
  const fresh = () => ({ lines: 0, run: 0, total: 0, owned: GENS.map(() => 0), ups: [], shares: 0, clicks: 0, bugs: 0, ipos: 0, mode: "1", t: Date.now(), started: Date.now(), helped: false });
  let G = load();
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.owned) { const f = fresh(); Object.assign(f, s); while (f.owned.length < GENS.length) f.owned.push(0); return f; } } catch (e) { /* ignore */ }
    return fresh();
  }
  function save() { G.t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) { /* ignore */ } }
  const has = (id) => G.ups.includes(id);
  let buff = { mult: 1, until: 0, name: "" };

  // ---------------------------------------------------------------- maths
  const genMult = (gi) => UPS.reduce((m, u) => (u.kind === "gen" && u.gen === gi && has(u.id) ? m * 2 : m), 1);
  const allMult = () => UPS.reduce((m, u) => (u.kind === "all" && has(u.id) ? m * (1 + u.p) : m), 1) * (1 + 0.1 * G.shares);
  const buffMult = () => (Date.now() < buff.until ? buff.mult : 1);
  const genLps = (gi) => GENS[gi].lps * 2.5 * genMult(gi) * allMult();
  const lps = () => GENS.reduce((s, _, gi) => s + genLps(gi) * G.owned[gi], 0) * buffMult();
  const clickVal = () => {
    const base = UPS.reduce((m, u) => (u.kind === "click" && has(u.id) ? m * u.x : m), 1) * (1 + 0.1 * G.shares);
    const pct = UPS.reduce((s, u) => (u.kind === "pct" && has(u.id) ? s + u.p : s), 0);
    return (base + pct * lps()) * (Date.now() < buff.until && buff.click ? buff.click : 1);
  };
  const costN = (gi, n) => GENS[gi].cost * Math.pow(GROW, G.owned[gi]) * (Math.pow(GROW, n) - 1) / (GROW - 1);
  const maxN = (gi) => { const c = GENS[gi].cost * Math.pow(GROW, G.owned[gi]); return Math.max(0, Math.floor(Math.log(G.lines * (GROW - 1) / c + 1) / Math.log(GROW))); };
  const buyCount = (gi) => (G.mode === "max" ? Math.max(1, maxN(gi)) : +G.mode);
  const IPO_AT = 1e8;
  const pendingShares = () => Math.floor(Math.cbrt(G.run / IPO_AT) * 2);
  const unlocked = (gi) => gi === 0 || G.owned[gi - 1] > 0 || G.owned[gi] > 0;
  const upAvail = (u) => !has(u.id) && (u.kind !== "gen" || G.owned[u.gen] >= u.need) && (u.kind === "gen" || G.total >= u.cost * 0.2 || G.lines >= u.cost * 0.5);

  const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  function fmt(n) {
    if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
    const e = Math.min(SUF.length - 1, Math.floor(Math.log10(n) / 3));
    return (n / Math.pow(1000, e)).toFixed(2).replace(/\.?0+$/, "") + SUF[e];
  }
  function earn(n) { G.lines += n; G.run += n; G.total += n; }

  // ---------------------------------------------------------------- code monitor (cosmetic)
  const SNIPPETS = [
    "// TODO: make the coffee machine async", "function shipIt(feature) {", "  if (!feature.tested) return panic();", "  const users = await fetch('/api/users');",
    "  deploy(feature, { force: true });", "}", "class RubberDuck extends Debugger {", "  listen(problem) { return problem.solve(); }", "}",
    "for (let i = 0; i < 1000000; i++) {", "  linesOfCode += productivity * coffee;", "}", "// it works on my machine", "export const answer = 42;",
    "const bugs = backlog.filter(b => b.legs > 6);", "while (deadline > now) { code(); }", "if (build.passes) celebrate('🎉');", "let motivation = Infinity;",
    "/* please do not touch this function */", "async function standUp() { return 'still working on it'; }", "const vibes = 'immaculate';", "git commit -m \"fix: fixed the fix\"",
  ];
  const codeLines = [""];
  let snip = 0, chr = 0, lineNo = 1;
  function typeChars(n) {
    for (let k = 0; k < n; k++) {
      const s = SNIPPETS[snip % SNIPPETS.length];
      if (chr >= s.length) { snip = (snip + 1 + Math.floor(Math.random() * 3)) % SNIPPETS.length; chr = 0; codeLines.push(""); lineNo++; if (codeLines.length > 12) codeLines.shift(); continue; }
      codeLines[codeLines.length - 1] += s[chr++];
    }
  }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function hl(s) {
    if (/^\s*(\/\/|\/\*)/.test(s)) return '<span class="c">' + esc(s) + "</span>";
    return esc(s).replace(/('[^']*'?|"[^"]*"?)|\b(function|return|const|let|if|for|while|class|extends|export|async|await|new)\b|\b(\d+)\b|(\w+)(?=\()/g,
      (m, str, kw, num, fn) => (str ? '<span class="s">' + str + "</span>" : kw ? '<span class="k">' + kw + "</span>" : num ? '<span class="n">' + num + "</span>" : '<span class="f">' + fn + "</span>"));
  }
  function paintCode() {
    const start = lineNo - codeLines.length + 1;
    $("code").innerHTML = codeLines.map((l, i) => '<span class="ln">' + (start + i) + "</span>" + hl(l) + (i === codeLines.length - 1 ? '<span class="cursor"></span>' : "")).join("\n");
  }

  // ---------------------------------------------------------------- UI
  let tab = "team", toastT = 0;
  function toast(msg) { const t = $("toast"); t.innerHTML = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
  function modal(html) { $("mbox").innerHTML = html; $("modal").classList.add("show"); }
  function closeModal() { $("modal").classList.remove("show"); }
  function floatAt(x, y, text) { const d = document.createElement("div"); d.className = "float"; d.textContent = text; d.style.left = x + "px"; d.style.top = y + "px"; document.body.appendChild(d); setTimeout(() => d.remove(), 1000); }

  function teamHtml() {
    return '<div class="bulk">Buy: ' + ["1", "10", "max"].map((m) => '<button data-mode="' + m + '"' + (G.mode === m ? ' class="on"' : "") + ">" + (m === "max" ? "Max" : "×" + m) + "</button>").join("") + '</div><div class="list">' +
      GENS.map((g, gi) => {
        if (!unlocked(gi)) return '<div class="row locked"><div class="av">' + ic("locked") + '</div><div class="info"><b>???</b><small>Hire a ' + GENS[gi - 1].name + " to unlock.</small></div></div>";
        const n = buyCount(gi), c = costN(gi, n), each = genLps(gi) * buffMult();
        return '<div class="row"><div class="av">' + ic(g.art) + (G.owned[gi] ? '<span class="cnt">' + G.owned[gi] + "</span>" : "") + '</div><div class="info"><b>' + g.name + "</b><small>+" + fmt(each) + " lines/s each" +
          (G.owned[gi] ? " · team makes " + fmt(each * G.owned[gi]) + "/s" : "") + "</small><small>" + g.desc + '</small></div><button class="buy" data-gen="' + gi + '" data-cost="' + c + '"' + (G.lines < c ? " disabled" : "") + ">Hire ×" + n + "<small>" + fmt(c) + " lines</small></button></div>";
      }).join("") + "</div>";
  }
  function upHtml() {
    const av = UPS.filter(upAvail).slice(0, 14);
    if (!av.length) return '<div class="list"><div class="row"><div class="info"><b>No upgrades right now</b><small>Hire more of your team to unlock new upgrades.</small></div></div></div>';
    return '<div class="list">' + av.map((u) => '<div class="row"><div class="av">' + ic(u.art) + '</div><div class="info"><b>' + u.name + "</b><small>" + u.desc + '</small></div><button class="buy" data-up="' + u.id + '"' + (G.lines < u.cost ? " disabled" : "") + ">Buy<small>" + fmt(u.cost) + " lines</small></button></div>").join("") + "</div>";
  }
  function ipoHtml() {
    const p = pendingShares();
    return '<div class="ipo"><div>' + ic("chart-increasing") + ' <b>Go public!</b></div><div class="big">' + ic("money-bag") + " " + G.shares + " shares</div><p>Each share makes your team and your taps <b>+10%</b> faster, forever.</p>" +
      "<p>An IPO resets your lines, team and upgrades, but you keep your shares.</p><p>" + (p > 0 ? "Going public now gives you <b>+" + p + " shares</b>." : "You need " + fmt(IPO_AT / 8) + " lines this run for your first share (this run: " + fmt(G.run) + ").") + "</p>" +
      '<button class="gobtn" data-act="ipo"' + (p < 1 ? " disabled" : "") + ">Ring the bell " + ic("bell") + "</button></div>";
  }
  function render() {
    $("panel").innerHTML = tab === "team" ? teamHtml() : tab === "up" ? upHtml() : ipoHtml();
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.toggle("on", t.dataset.tab === tab);
      const dot = t.dataset.tab === "up" && UPS.some((u) => upAvail(u) && G.lines >= u.cost) && tab !== "up";
      t.innerHTML = t.textContent.replace(/\s*$/, "") + (dot ? '<span class="dot"></span>' : "");
    });
  }
  function paint() {
    $("lines").innerHTML = fmt(G.lines) + " <small>lines</small>";
    $("lps").textContent = fmt(lps()) + " lines per second";
    $("perClick").textContent = "+" + fmt(clickVal()) + " lines per tap";
    $("buff").innerHTML = Date.now() < buff.until ? '<span class="buff">' + buff.name + " " + Math.ceil((buff.until - Date.now()) / 1000) + "s</span>" : "";
    // cheap refresh of buy buttons
    document.querySelectorAll(".buy").forEach((b) => { const c = b.dataset.cost ? +b.dataset.cost : b.dataset.up ? UPMAP[b.dataset.up].cost : 0; b.disabled = G.lines < c; });
    $("stats").innerHTML = "Lines written in total: " + fmt(G.total) + " · Taps: " + fmt(G.clicks) + " · Bugs squashed: " + G.bugs + (G.ipos ? " · IPOs: " + G.ipos : "");
  }

  // ---------------------------------------------------------------- actions
  function tap(e) {
    const v = clickVal(); earn(v); G.clicks++;
    typeChars(5 + Math.floor(Math.random() * 4)); paintCode();
    const r = $("key").getBoundingClientRect();
    floatAt(e && e.clientX ? e.clientX : r.left + r.width / 2, (e && e.clientY ? e.clientY : r.top) - 20, "+" + fmt(v));
    paint();
  }
  function buyGen(gi) {
    const n = buyCount(gi), c = costN(gi, n);
    if (G.lines < c) return;
    G.lines -= c; G.owned[gi] += n;
    if (G.owned[gi] === n && n > 0) toast(ic(GENS[gi].art) + " " + GENS[gi].name + " joined the team!");
    render(); paint();
  }
  function buyUp(id) {
    const u = UPMAP[id]; if (!u || has(id) || G.lines < u.cost) return;
    G.lines -= u.cost; G.ups.push(id); toast(ic(u.art) + " " + u.name + "!"); render(); paint();
  }
  function ipo() {
    const p = pendingShares(); if (p < 1) return;
    modal('<div class="art">' + ic("bell") + "</div><h3>Go public?</h3><p>You'll get <b>+" + p + " shares</b> (+" + p * 10 + "% speed forever), but your lines, team and upgrades reset to zero.</p>" +
      '<div class="mbtns"><button class="ghost" data-act="close">Not yet</button><button class="gobtn" data-act="ipoyes">Ring the bell!</button></div>');
  }
  function doIpo() {
    const p = pendingShares(); if (p < 1) return;
    const keep = { shares: G.shares + p, total: G.total, clicks: G.clicks, bugs: G.bugs, ipos: G.ipos + 1, mode: G.mode, started: G.started, helped: true };
    G = Object.assign(fresh(), keep); closeModal(); tab = "team"; render(); paint(); save();
    toast(ic("bell") + " Your company is public! +" + p + " shares.");
  }

  // bugs: tap them for a bonus
  let bugT = 25 + Math.random() * 20, bugEl = null;
  function spawnBug() {
    if (bugEl) return;
    const desk = $("desk"), w = desk.clientWidth, h = desk.clientHeight;
    bugEl = document.createElement("div"); bugEl.className = "bug";
    bugEl.innerHTML = ic(Math.random() < 0.5 ? "lady-beetle" : "bug");
    bugEl.style.left = "-50px"; bugEl.style.top = (20 + Math.random() * (h - 90)) + "px";
    desk.appendChild(bugEl);
    requestAnimationFrame(() => requestAnimationFrame(() => { if (bugEl) { bugEl.style.left = (w + 10) + "px"; bugEl.style.top = (20 + Math.random() * (h - 90)) + "px"; } }));
    const me = bugEl;
    me.addEventListener("click", (e) => { e.stopPropagation(); squash(e); });
    setTimeout(() => { if (bugEl === me) { me.remove(); bugEl = null; } }, 10500);
  }
  function squash(e) {
    if (!bugEl) return;
    bugEl.remove(); bugEl = null; G.bugs++;
    const roll = Math.random();
    if (roll < 0.45) { const v = Math.max(15, lps() * 60, G.lines * 0.1); earn(v); toast(ic("bug") + " Bug bounty! +" + fmt(v) + " lines"); floatAt(e.clientX, e.clientY, "+" + fmt(v)); }
    else if (roll < 0.8) { buff = { mult: 7, until: Date.now() + 30000, name: "⚡ Flow state ×7" }; toast(ic("high-voltage") + " Flow state! Your team codes 7× faster for 30 seconds."); }
    else { buff = { mult: 1, click: 10, until: Date.now() + 20000, name: "⌨️ Turbo typing ×10" }; toast(ic("keyboard") + " Turbo typing! Taps are worth 10× for 20 seconds."); }
    render(); paint();
  }
  function help() {
    modal('<h3>How to play</h3><div class="help"><div>' + ic("keyboard") + "<span>Tap the big <b>TYPE!</b> key to write lines of code.</span></div><div>" + ic("man-technologist") + "<span>Spend lines to <b>hire your team</b>. They write code for you, even while you're away.</span></div>" +
      "<div>" + ic("gear") + "<span><b>Upgrades</b> unlock as your team grows. Each one doubles a team member's speed or boosts your taps.</span></div><div>" + ic("lady-beetle") +
      "<span>Bugs crawl across your desk now and then. <b>Tap them</b> for bonus lines or a speed boost!</span></div><div>" + ic("bell") +
      "<span>When you've written enough, <b>IPO</b>: start again with shares that make everything faster forever.</span></div></div><div class=\"mbtns\"><button class=\"gobtn\" data-act=\"close\">Let's code!</button></div>");
  }

  // ---------------------------------------------------------------- input & loop
  $("key").addEventListener("pointerdown", (e) => { e.preventDefault(); $("key").classList.add("press"); tap(e); });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => $("key").addEventListener(ev, () => $("key").classList.remove("press")));
  window.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat && !$("modal").classList.contains("show")) { e.preventDefault(); tap(); } });
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".tab"); if (t) { tab = t.dataset.tab; render(); return; }
    const m = e.target.closest("[data-mode]"); if (m) { G.mode = m.dataset.mode; render(); return; }
    const b = e.target.closest(".buy"); if (b && !b.disabled) { if (b.dataset.gen) buyGen(+b.dataset.gen); else buyUp(b.dataset.up); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "ipo") ipo(); else if (a.dataset.act === "ipoyes") doIpo(); else if (a.dataset.act === "close") closeModal();
  });
  $("helpBtn").onclick = help;
  $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) closeModal(); });

  // offline earnings (50%, up to 8 hours)
  const away = Math.min(8 * 3600, (Date.now() - G.t) / 1000);
  if (away > 60 && lps() > 0) {
    const v = lps() * away * 0.5; earn(v);
    setTimeout(() => modal('<div class="art">' + ic("sleeping-face") + "</div><h3>Welcome back!</h3><p>Your team kept coding while you were away for " + Math.round(away / 60) + " minutes.</p><p><b>+" + fmt(v) + " lines</b></p><div class=\"mbtns\"><button class=\"gobtn\" data-act=\"close\">Nice!</button></div>"), 300);
  } else if (!G.helped) { G.helped = true; setTimeout(help, 400); }

  let last = performance.now(), saveT = 0, uiT = 0, typeAcc = 0;
  function loop(now) {
    const dt = Math.min(1, (now - last) / 1000); last = now;
    step(dt);
    uiT += dt; if (uiT > 0.25) { uiT = 0; paint(); if (Math.random() < 0.2) render(); }
    requestAnimationFrame(loop);
  }
  function step(dt) {
    earn(lps() * dt);
    typeAcc += dt * Math.min(30, Math.log10(1 + lps()) * 4); if (typeAcc >= 1) { typeChars(Math.floor(typeAcc)); typeAcc %= 1; paintCode(); }
    bugT -= dt; if (bugT <= 0) { bugT = 30 + Math.random() * 40; spawnBug(); }
    saveT += dt; if (saveT > 5) { saveT = 0; save(); }
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); else { const gap = Math.min(8 * 3600, (Date.now() - G.t) / 1000); if (gap > 5) earn(lps() * gap * 0.5); G.t = Date.now(); } });
  window.addEventListener("pagehide", save);
  typeChars(140); paintCode(); render(); paint();
  requestAnimationFrame(loop);
  window.__IC = { get G() { return G; }, GENS, UPS, lps, clickVal, costN, buyGen, buyUp, upAvail, pendingShares, doIpo, step, tap, setMode: (m) => (G.mode = m), fmt };
})();
