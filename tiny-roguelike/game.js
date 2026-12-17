// Tiny Roguelike - a small deck-building card battler. Plain JS, no dependencies.
(() => {
  "use strict";
  const FAST = !!window.__TR_FAST;           // test hook: skip animation delays
  const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? 0 : ms));
  const $ = (id) => document.getElementById(id);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[rand(a.length)];
  const nowS = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
  // Negative delay keeps looping animations in phase even though the DOM is rebuilt on every render.
  const phase = (period, off) => "animation-delay:-" + (((nowS() + (off || 0)) % period)).toFixed(2) + "s";

  // ---------------------------------------------------------------- art (inline SVG, 100x100)
  const eye = (x, y, r, look) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff"/><circle cx="' + (x + (look || 0)) + '" cy="' + (y + 1) + '" r="' + (r * 0.55) +
    '" fill="#1a1030"/><circle cx="' + (x + (look || 0) - 1) + '" cy="' + (y - 1) + '" r="' + (r * 0.22) + '" fill="#fff"/>';
  const SH = '<ellipse cx="50" cy="93" rx="30" ry="6" fill="rgba(0,0,0,.4)"/>';
  const svg = (inner) => '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' + SH + inner + "</svg>";
  const SPR = {
    hero: svg('<path d="M26 90 Q22 54 50 48 Q78 54 74 90Z" fill="#7c3aed"/><path d="M38 90 Q38 62 50 58 Q62 62 62 90Z" fill="#a78bfa" opacity=".5"/>' +
      '<circle cx="50" cy="36" r="17" fill="#fcd5b0"/><path d="M30 38 Q28 12 50 12 Q72 12 70 38 Q62 24 50 26 Q38 24 30 38Z" fill="#4c1d95"/>' +
      eye(43, 38, 4.2, 1.2) + eye(57, 38, 4.2, 1.2) + '<path d="M45 47 Q50 51 55 47" stroke="#8a4b2a" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<g transform="rotate(25 78 62)"><rect x="75" y="26" width="6" height="42" rx="2" fill="#e2e8f0"/><rect x="76.5" y="26" width="1.6" height="42" fill="#fff" opacity=".8"/>' +
      '<rect x="70" y="66" width="16" height="5" rx="2" fill="#fbbf24"/><rect x="76" y="71" width="4" height="9" fill="#92400e"/></g>' +
      '<circle cx="26" cy="68" r="13" fill="#22d3ee"/><circle cx="26" cy="68" r="13" fill="none" stroke="#0e7490" stroke-width="3"/><path d="M26 58 L30 68 L26 78 L22 68Z" fill="#fff" opacity=".6"/>'),
    slime: svg('<path d="M10 86 Q4 52 30 42 Q50 30 70 42 Q96 52 90 86 Q50 96 10 86Z" fill="#4ade80"/><path d="M18 80 Q14 58 32 50" stroke="#bbf7d0" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>' +
      '<circle cx="76" cy="48" r="4" fill="#86efac"/>' + eye(37, 62, 8, 1.5) + eye(63, 62, 8, 1.5) + '<path d="M42 77 Q50 84 58 77" stroke="#14532d" stroke-width="3" fill="none" stroke-linecap="round"/>'),
    louse: svg('<g stroke="#5b3a1e" stroke-width="3.5" stroke-linecap="round"><path d="M26 70 L12 82"/><path d="M33 78 L23 92"/><path d="M74 70 L88 82"/><path d="M67 78 L77 92"/></g>' +
      '<path d="M42 44 Q36 30 26 28" stroke="#5b3a1e" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M58 44 Q64 30 74 28" stroke="#5b3a1e" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="26" cy="28" r="3.5" fill="#f472b6"/><circle cx="74" cy="28" r="3.5" fill="#f472b6"/>' +
      '<ellipse cx="50" cy="64" rx="31" ry="25" fill="#b45309"/><path d="M30 56 Q50 46 70 56" stroke="#78350f" stroke-width="4" fill="none"/><path d="M26 68 Q50 60 74 68" stroke="#78350f" stroke-width="4" fill="none"/>' +
      '<ellipse cx="42" cy="52" rx="10" ry="5" fill="#fbbf24" opacity=".45"/>' + eye(39, 60, 7, 1) + eye(61, 60, 7, 1) + '<path d="M44 76 L47 84 L50 76 L53 84 L56 76Z" fill="#fff"/>'),
    bat: svg('<path d="M50 52 Q20 16 3 44 Q15 44 19 57 Q27 50 33 63 Q42 57 50 65Z" fill="#6d28d9"/><path d="M50 52 Q80 16 97 44 Q85 44 81 57 Q73 50 67 63 Q58 57 50 65Z" fill="#6d28d9"/>' +
      '<path d="M50 52 Q28 28 12 44" stroke="#a78bfa" stroke-width="2" fill="none" opacity=".6"/><path d="M50 52 Q72 28 88 44" stroke="#a78bfa" stroke-width="2" fill="none" opacity=".6"/>' +
      '<ellipse cx="50" cy="62" rx="15" ry="20" fill="#4c1d95"/><circle cx="50" cy="46" r="15" fill="#5b21b6"/><path d="M37 38 L39 20 L48 33Z" fill="#5b21b6"/><path d="M63 38 L61 20 L52 33Z" fill="#5b21b6"/>' +
      '<circle cx="44" cy="46" r="4.5" fill="#fff"/><circle cx="56" cy="46" r="4.5" fill="#fff"/><circle cx="44" cy="47" r="2.4" fill="#dc2626"/><circle cx="56" cy="47" r="2.4" fill="#dc2626"/>' +
      '<path d="M44 55 L46 62 L48 55Z M52 55 L54 62 L56 55Z" fill="#fff"/>'),
    chomper: svg('<path d="M14 42 L22 8 L38 34Z" fill="#fde68a"/><path d="M86 42 L78 8 L62 34Z" fill="#fde68a"/><ellipse cx="50" cy="56" rx="37" ry="35" fill="#ef4444"/>' +
      '<ellipse cx="38" cy="36" rx="14" ry="7" fill="#fca5a5" opacity=".5"/><path d="M22 44 L44 53 M78 44 L56 53" stroke="#7f1d1d" stroke-width="6" stroke-linecap="round"/>' +
      eye(37, 56, 6.5, 1) + eye(63, 56, 6.5, -1) + '<path d="M24 70 Q50 98 76 70Z" fill="#450a0a"/><path d="M30 71 L36 82 L42 72Z M44 73 L50 85 L56 73Z M58 72 L64 82 L70 71Z" fill="#fff"/>'),
    hexer: svg('<path d="M24 92 Q28 48 50 40 Q72 48 76 92Z" fill="#6d28d9"/><path d="M36 92 Q38 60 50 56 Q62 60 64 92Z" fill="#8b5cf6" opacity=".5"/><rect x="34" y="70" width="32" height="5" fill="#fbbf24"/>' +
      '<rect x="77" y="22" width="5" height="70" rx="2" fill="#92400e"/><circle cx="79.5" cy="20" r="10" fill="#f472b6"/><circle cx="76" cy="16" r="3.5" fill="#fff" opacity=".75"/>' +
      '<path d="M30 46 Q30 12 50 12 Q70 12 70 46 Q60 34 50 36 Q40 34 30 46Z" fill="#4c1d95"/><ellipse cx="50" cy="42" rx="14" ry="13" fill="#0f0a1e"/>' +
      '<circle cx="44" cy="42" r="3.4" fill="#fde047"/><circle cx="56" cy="42" r="3.4" fill="#fde047"/><circle cx="44" cy="42" r="6" fill="#fde047" opacity=".25"/><circle cx="56" cy="42" r="6" fill="#fde047" opacity=".25"/>'),
    golem: svg('<rect x="8" y="38" width="22" height="36" rx="9" fill="#7b8aa0"/><rect x="70" y="38" width="22" height="36" rx="9" fill="#7b8aa0"/><rect x="28" y="76" width="18" height="16" rx="4" fill="#64748b"/><rect x="54" y="76" width="18" height="16" rx="4" fill="#64748b"/>' +
      '<rect x="24" y="34" width="52" height="46" rx="9" fill="#94a3b8"/><rect x="33" y="12" width="34" height="28" rx="7" fill="#a8b5c6"/>' +
      '<rect x="39" y="22" width="8" height="6" rx="2" fill="#22d3ee"/><rect x="53" y="22" width="8" height="6" rx="2" fill="#22d3ee"/><rect x="38" y="21" width="10" height="8" rx="3" fill="#22d3ee" opacity=".3"/><rect x="52" y="21" width="10" height="8" rx="3" fill="#22d3ee" opacity=".3"/>' +
      '<path d="M44 46 L51 56 L46 66" stroke="#475569" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M62 40 L58 48" stroke="#475569" stroke-width="2.5" fill="none"/><ellipse cx="38" cy="36" rx="9" ry="3.5" fill="#4ade80" opacity=".85"/><ellipse cx="14" cy="40" rx="6" ry="3" fill="#4ade80" opacity=".85"/>'),
    dancer: svg('<g transform="rotate(-32 20 62)"><rect x="17" y="30" width="6" height="38" rx="2" fill="#e2e8f0"/><rect x="12" y="66" width="16" height="5" rx="2" fill="#ef4444"/></g>' +
      '<g transform="rotate(32 80 62)"><rect x="77" y="30" width="6" height="38" rx="2" fill="#e2e8f0"/><rect x="72" y="66" width="16" height="5" rx="2" fill="#ef4444"/></g>' +
      '<path d="M30 92 Q30 54 50 50 Q70 54 70 92Z" fill="#1e293b"/><path d="M40 92 Q40 64 50 60 Q60 64 60 92Z" fill="#334155" opacity=".7"/><circle cx="50" cy="34" r="17" fill="#1e293b"/>' +
      '<rect x="34" y="29" width="32" height="12" rx="5" fill="#fcd5b0"/>' + eye(43, 35, 3.6, 1) + eye(57, 35, 3.6, 1) +
      '<path d="M66 28 Q84 22 92 32 Q80 30 68 34Z" fill="#ef4444"/><path d="M36 50 Q50 58 64 50 L66 58 Q50 66 34 58Z" fill="#ef4444"/><path d="M64 52 Q82 52 90 64 Q78 60 66 60Z" fill="#dc2626"/>'),
    boss: svg('<path d="M12 94 Q14 46 50 40 Q86 46 88 94Z" fill="#3b2468"/><path d="M12 94 Q50 84 88 94" stroke="#fbbf24" stroke-width="3" fill="none"/><path d="M32 94 Q50 62 68 94" fill="#5b3a9a" opacity=".8"/>' +
      '<path d="M16 58 L6 38 L30 50Z" fill="#fbbf24"/><path d="M84 58 L94 38 L70 50Z" fill="#fbbf24"/><circle cx="50" cy="35" r="17" fill="#2a1b4a" stroke="#6d4bb5" stroke-width="2"/>' +
      '<path d="M30 24 L33 6 L42 18 L50 3 L58 18 L67 6 L70 24Z" fill="#fbbf24" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="15" r="3.2" fill="#ef4444"/>' +
      '<ellipse cx="43" cy="37" rx="4.5" ry="3.2" fill="#ef4444"/><ellipse cx="57" cy="37" rx="4.5" ry="3.2" fill="#ef4444"/><ellipse cx="43" cy="37" rx="8" ry="6" fill="#ef4444" opacity=".25"/><ellipse cx="57" cy="37" rx="8" ry="6" fill="#ef4444" opacity=".25"/>' +
      '<path d="M41 46 Q50 52 59 46" stroke="#ef4444" stroke-width="2.4" fill="none" stroke-linecap="round"/>'),
  };

  // ---------------------------------------------------------------- keywords (shown in hover popups)
  const STATUS = {
    block:   { i: "🛡️", n: "Block", t: "Absorbs incoming damage. It wears off at the start of its owner's next turn." },
    str:     { i: "💪", n: "Strength", t: "Adds extra damage to every attack." },
    vuln:    { i: "🎯", n: "Vulnerable", t: "Takes 50% more damage from attacks. Goes down by 1 each turn." },
    weak:    { i: "🥀", n: "Weak", t: "Deals 25% less damage with attacks. Goes down by 1 each turn." },
    poison:  { i: "☠️", n: "Poison", t: "At the start of its turn it loses HP equal to Poison (ignores Block), then Poison goes down by 1." },
    exhaust: { i: "🔥", n: "Exhaust", t: "This card is removed for the rest of the fight after you play it." },
    energy:  { i: "⚡", n: "Energy", t: "Spent to play cards. You get 3 at the start of every turn." },
  };

  // ---------------------------------------------------------------- cards
  const CARDS = {
    strike:   { name: "Strike", cost: 1, type: "attack", target: "enemy", art: "🗡️", dmg: 6, up: { dmg: 9 } },
    defend:   { name: "Defend", cost: 1, type: "skill", target: "self", art: "🛡️", block: 5, up: { block: 8 } },
    bash:     { name: "Bash", cost: 2, type: "attack", target: "enemy", art: "🔨", dmg: 8, vuln: 2, up: { dmg: 10, vuln: 3 } },
    cleave:   { name: "Cleave", cost: 1, type: "attack", target: "all", art: "🌪️", dmg: 8, up: { dmg: 11 } },
    ironwave: { name: "Iron Wave", cost: 1, type: "attack", target: "enemy", art: "🌊", dmg: 5, block: 5, up: { dmg: 7, block: 7 } },
    pommel:   { name: "Pommel Strike", cost: 1, type: "attack", target: "enemy", art: "🔱", dmg: 9, draw: 1, up: { dmg: 10, draw: 2 } },
    twin:     { name: "Twin Strike", cost: 1, type: "attack", target: "enemy", art: "⚔️", dmg: 5, hits: 2, up: { dmg: 7 } },
    shrug:    { name: "Shrug Off", cost: 1, type: "skill", target: "self", art: "😤", block: 8, draw: 1, up: { block: 11 } },
    inflame:  { name: "Inflame", cost: 1, type: "power", target: "self", art: "🔥", strength: 2, up: { strength: 3 } },
    heavy:    { name: "Heavy Blow", cost: 2, type: "attack", target: "enemy", art: "🪓", dmg: 14, up: { dmg: 19 } },
    trance:   { name: "Battle Trance", cost: 0, type: "skill", target: "self", art: "🌀", draw: 3, exhaust: true, up: { draw: 4 } },
    adrenal:  { name: "Adrenaline", cost: 0, type: "skill", target: "self", art: "💉", energy: 1, draw: 2, exhaust: true, up: { energy: 2 } },
    venom:    { name: "Venom Dart", cost: 1, type: "attack", target: "enemy", art: "🐍", dmg: 3, poison: 5, up: { dmg: 4, poison: 8 } },
    scare:    { name: "Intimidate", cost: 0, type: "skill", target: "all", art: "👻", weak: 1, exhaust: true, up: { weak: 2 } },
    slam:     { name: "Body Slam", cost: 1, type: "attack", target: "enemy", art: "🧱", dmgFromBlock: true, up: { cost: 0 } },
    quick:    { name: "Quick Slash", cost: 0, type: "attack", target: "enemy", art: "💨", dmg: 4, draw: 1, up: { dmg: 6 } },
  };
  const REWARD_POOL = Object.keys(CARDS).filter((k) => k !== "strike" && k !== "defend");

  let uid = 0;
  const mkCard = (id, up) => ({ id, up: !!up, uid: ++uid });
  const vals = (c) => Object.assign({}, CARDS[c.id], c.up ? CARDS[c.id].up : {});
  const cardName = (c) => CARDS[c.id].name + (c.up ? "+" : "");

  function descLines(v) {
    const p = [], all = v.target === "all";
    if (v.dmgFromBlock) p.push("Deal damage equal to your Block.");
    else if (v.dmg != null) p.push("Deal " + v.dmg + " damage" + (v.hits > 1 ? " " + v.hits + " times" : "") + (all ? " to ALL enemies" : "") + ".");
    if (v.block) p.push("Gain " + v.block + " Block.");
    if (v.vuln) p.push("Apply " + v.vuln + " Vulnerable.");
    if (v.weak) p.push("Apply " + v.weak + " Weak" + (all ? " to ALL enemies" : "") + ".");
    if (v.poison) p.push("Apply " + v.poison + " Poison.");
    if (v.strength) p.push("Gain " + v.strength + " Strength.");
    if (v.energy) p.push("Gain " + v.energy + " Energy.");
    if (v.draw) p.push("Draw " + v.draw + " card" + (v.draw > 1 ? "s" : "") + ".");
    if (v.type === "power") p.push("Lasts the whole fight.");
    else if (v.exhaust) p.push("Exhaust.");
    return p;
  }
  function kwOf(v) {
    const k = [];
    if (v.block) k.push("block"); if (v.vuln) k.push("vuln"); if (v.weak) k.push("weak"); if (v.poison) k.push("poison");
    if (v.strength) k.push("str"); if (v.energy) k.push("energy"); if (v.exhaust) k.push("exhaust");
    return k;
  }

  // ---------------------------------------------------------------- enemies
  // moves: atk (damage), hits, block, str (gain Strength), weak / vuln (applied to player; 2 = lasts one player turn)
  const ENEMIES = {
    slime:   { name: "Green Slime", hp: [22, 26], moves: [{ atk: 7 }, { atk: 4, weak: 2 }, { block: 7 }, { atk: 9 }] },
    louse:   { name: "Louse", hp: [10, 14], moves: [{ atk: 5 }, { atk: 3, str: 1 }] },
    bat:     { name: "Cave Bat", hp: [18, 22], moves: [{ atk: 4, hits: 2 }, { atk: 6, vuln: 2 }] },
    chomper: { name: "Chomper", hp: [38, 42], moves: [{ atk: 11 }, { atk: 6, block: 6 }, { str: 3, block: 6 }] },
    hexer:   { name: "Hexer", hp: [42, 46], loop: 1, moves: [{ str: 2 }, { atk: 5, str: 2 }] },
    golem:   { name: "Stone Golem", hp: [70, 70], big: true, moves: [{ block: 14 }, { atk: 18 }, { atk: 8, weak: 2 }, { atk: 12, block: 8 }] },
    dancer:  { name: "Blade Dancer", hp: [58, 58], big: true, moves: [{ atk: 4, hits: 3 }, { str: 2, block: 10 }, { atk: 8, hits: 2 }] },
    boss:    { name: "Spire Lord", hp: [130, 130], big: true, moves: [{ str: 2, block: 10 }, { atk: 12 }, { atk: 5, hits: 2, vuln: 2 }, { atk: 18 }, { block: 14, weak: 2 }] },
  };
  const GROUPS = {
    easy: [["slime"], ["louse", "louse"], ["bat"]],
    mid: [["chomper"], ["slime", "bat"], ["hexer"], ["louse", "louse", "bat"]],
    elite: [["golem"], ["dancer"]],
    boss: [["boss"]],
  };
  const PLAN = [["easy", "easy"], ["easy", "mid"], ["mid", "rest", "elite"], ["mid", "mid"], ["rest", "elite", "mid"], ["mid", "elite"], ["rest"], ["boss"]];
  const TOTAL_FLOORS = PLAN.length;

  const RELICS = {
    charm: { name: "Iron Charm", art: "🧿", desc: "Start each fight with 6 Block." },
    stone: { name: "Sharp Stone", art: "💎", desc: "Start each fight with +1 Strength." },
    coin:  { name: "Lucky Coin", art: "🪙", desc: "Draw 1 extra card each turn." },
    scarf: { name: "Warm Scarf", art: "🧣", desc: "Heal 6 HP after each fight." },
    vial:  { name: "Vial of Vigor", art: "🧪", desc: "+12 max HP." },
  };

  // ---------------------------------------------------------------- state
  const S = { screen: "title", run: null, b: null, showDeck: false, best: loadBest(), reward: null, note: "" };
  function loadBest() { try { return +localStorage.getItem("tr-best") || 0; } catch (e) { return 0; } }
  function saveBest(n) { if (n > S.best) { S.best = n; try { localStorage.setItem("tr-best", String(n)); } catch (e) { /* ignore */ } } }
  const has = (id) => S.run.relics.includes(id);

  function newRun() {
    const deck = [];
    for (let i = 0; i < 5; i++) deck.push(mkCard("strike"));
    for (let i = 0; i < 4; i++) deck.push(mkCard("defend"));
    deck.push(mkCard("bash"));
    const plan = PLAN.map((floor) => floor.map((t) => {
      if (t === "rest") return { type: "rest" };
      return { type: t === "elite" ? "elite" : t === "boss" ? "boss" : "fight", group: pick(GROUPS[t]) };
    }));
    S.run = { hp: 70, maxHp: 70, deck, relics: [], floor: 0, plan };
    S.b = null; S.reward = null; S.note = "";
  }

  // ---------------------------------------------------------------- combat helpers
  function calcDmg(base, atk, def) {
    let d = base + (atk.str || 0);
    if (atk.weak > 0) d = Math.floor(d * 0.75);
    if (def.vuln > 0) d = Math.floor(d * 1.5);
    return Math.max(0, d);
  }
  function hit(t, dmg) {
    const blocked = Math.min(t.block, dmg);
    t.block -= blocked;
    t.hp -= dmg - blocked;
    return dmg - blocked;
  }
  function float(unit, text, cls) {
    const el = document.querySelector('[data-unit="' + unit + '"]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const d = document.createElement("div");
    d.className = "float " + cls;
    d.textContent = text;
    d.style.left = (r.left + r.width / 2 + (Math.random() - 0.5) * 36) + "px";
    d.style.top = (r.top + 10 + Math.random() * 20) + "px";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1000);
  }
  function ghost(i) {
    const el = document.querySelector('[data-act="card"][data-i="' + i + '"]');
    if (!el || !el.cloneNode) return;
    const r = el.getBoundingClientRect();
    const g = el.cloneNode(true);
    g.className += " ghost"; g.removeAttribute("data-act");
    g.style.left = r.left + "px"; g.style.top = r.top + "px"; g.style.width = r.width + "px"; g.style.height = r.height + "px";
    document.body.appendChild(g);
    setTimeout(() => g.remove(), 460);
  }
  function killCheck(e, id) {
    if (e.hp <= 0 && !e.dead) { e.dead = true; S.b.fx.add(id + ":dying"); }
  }

  function mkEnemy(key) {
    const d = ENEMIES[key];
    const hp = d.hp[0] + rand(d.hp[1] - d.hp[0] + 1);
    return { key, name: d.name, big: !!d.big, hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, turn: 0, intent: null, dead: false };
  }
  function pickIntent(e) {
    const d = ENEMIES[e.key], m = d.moves, loop = d.loop || 0;
    const i = e.turn < m.length ? e.turn : loop + ((e.turn - m.length) % (m.length - loop));
    return m[i];
  }

  function startBattle(opt) {
    const r = S.run;
    const b = {
      enemies: opt.group.map(mkEnemy),
      draw: shuffle(r.deck.slice()), discard: [], exhaust: [], hand: [],
      energy: 3, p: { hp: r.hp, block: 0, str: 0, vuln: 0, weak: 0 },
      turn: 0, sel: null, over: false, busy: false, msg: "", fx: new Set(), fresh: new Set(),
      elite: opt.type === "elite", boss: opt.type === "boss",
    };
    S.b = b; S.screen = "battle";
    if (has("stone")) b.p.str += 1;
    startPlayerTurn();
  }

  function drawCards(n) {
    const b = S.b;
    for (let i = 0; i < n; i++) {
      if (b.hand.length >= 10) break;
      if (!b.draw.length) {
        if (!b.discard.length) break;
        b.draw = shuffle(b.discard); b.discard = [];
      }
      const c = b.draw.pop();
      b.hand.push(c); b.fresh.add(c.uid);
    }
  }

  function startPlayerTurn() {
    const b = S.b;
    b.turn++; b.energy = 3; b.p.block = 0; b.sel = null; b.msg = "";
    if (b.turn === 1 && has("charm")) { b.p.block += 6; b.fx.add("me:guard"); }
    b.enemies.forEach((e) => { if (e.hp > 0) e.intent = pickIntent(e); });
    drawCards(5 + (has("coin") ? 1 : 0));
    render();
  }

  function clickCard(i) {
    const b = S.b;
    if (!b || b.over || b.busy) return;
    const c = b.hand[i]; if (!c) return;
    const v = vals(c);
    if (v.cost > b.energy) { b.msg = "Not enough energy!"; render(); return; }
    if (v.target === "enemy") {
      const living = b.enemies.filter((e) => e.hp > 0);
      if (living.length > 1) { b.sel = b.sel === i ? null : i; b.msg = b.sel != null ? "Tap an enemy to target it" : ""; render(); return; }
      playCard(i, b.enemies.indexOf(living[0]));
    } else playCard(i, 0);
  }

  function playCard(i, ti) {
    const b = S.b;
    if (!b || b.over || b.busy) return;
    const card = b.hand[i]; if (!card) return;
    const v = vals(card);
    if (v.cost > b.energy) return;
    let targets = [];
    if (v.target === "all") targets = b.enemies.filter((e) => e.hp > 0);
    else if (v.target === "enemy") {
      const t = b.enemies[ti];
      if (!t || t.hp <= 0) return;
      targets = [t];
    }
    ghost(i);
    b.energy -= v.cost; b.hand.splice(i, 1); b.sel = null; b.msg = "";
    if (v.block) { b.p.block += v.block; float("me", "+" + v.block + " 🛡️", "blk"); b.fx.add("me:guard"); }
    if (v.strength) { b.p.str += v.strength; float("me", "+" + v.strength + " 💪", "buff"); }
    if (v.dmg != null || v.dmgFromBlock) {
      b.fx.add("me:lunge");
      let total = 0;
      for (const t of targets) {
        const id = "e" + b.enemies.indexOf(t);
        for (let h = 0; h < (v.hits || 1); h++) {
          if (t.hp <= 0) break;
          const d = v.dmgFromBlock ? calcDmg(b.p.block, { str: 0, weak: b.p.weak }, t) : calcDmg(v.dmg, b.p, t);
          const lost = hit(t, d); total += lost;
          float(id, lost > 0 ? "-" + lost : "🛡️", lost > 0 ? "dmg" : "blk");
          b.fx.add(id + ":hit");
        }
        killCheck(t, id);
      }
      if (total >= 14) b.fx.add("arena:shake");
    }
    for (const t of targets) {
      if (t.hp <= 0) continue;
      if (v.vuln) t.vuln += v.vuln;
      if (v.weak) t.weak += v.weak;
      if (v.poison) t.poison += v.poison;
    }
    if (v.energy) b.energy += v.energy;
    if (v.draw) drawCards(v.draw);
    (v.exhaust || v.type === "power" ? b.exhaust : b.discard).push(card);
    render();
    checkEnd();
  }

  function checkEnd() {
    const b = S.b;
    if (b.over) return true;
    if (b.p.hp <= 0) {
      b.over = true; S.run.hp = 0; saveBest(S.run.floor);
      setTimeout(() => { S.screen = "lose"; render(); }, FAST ? 0 : 600);
      return true;
    }
    if (b.enemies.every((e) => e.hp <= 0)) {
      b.over = true;
      setTimeout(winFight, FAST ? 0 : 900);
      return true;
    }
    return false;
  }

  function enemyAct(e) {
    const b = S.b, m = e.intent, id = "e" + b.enemies.indexOf(e);
    e.block = 0;
    if (e.poison > 0) {
      e.hp -= e.poison; float(id, "-" + e.poison + " ☠️", "dmg"); b.fx.add(id + ":hit");
      e.poison--;
      if (e.hp <= 0) { killCheck(e, id); return; }
    }
    if (m.str) { e.str += m.str; float(id, "+" + m.str + " 💪", "buff"); }
    if (m.block) { e.block += m.block; float(id, "+" + m.block + " 🛡️", "blk"); b.fx.add(id + ":guard"); }
    if (m.atk != null) {
      b.fx.add(id + ":lunge");
      for (let h = 0; h < (m.hits || 1); h++) {
        const lost = hit(b.p, calcDmg(m.atk, e, b.p));
        float("me", lost > 0 ? "-" + lost : "🛡️", lost > 0 ? "dmg" : "blk");
        b.fx.add("me:hit");
        if (lost >= 8) b.fx.add("arena:shake");
      }
    }
    if (m.weak) b.p.weak += m.weak;
    if (m.vuln) b.p.vuln += m.vuln;
    e.weak = Math.max(0, e.weak - 1);
    e.vuln = Math.max(0, e.vuln - 1);
    e.turn++;
  }

  async function endTurn() {
    const b = S.b;
    if (!b || b.over || b.busy) return;
    b.busy = true; b.sel = null; b.msg = "";
    b.discard.push(...b.hand); b.hand = [];
    render();
    await wait(400);
    for (const e of b.enemies) {
      if (b.over) return;
      if (e.hp <= 0) continue;
      enemyAct(e);
      render();
      if (checkEnd()) return;
      await wait(700);
    }
    if (b.over) return;
    b.p.weak = Math.max(0, b.p.weak - 1);
    b.p.vuln = Math.max(0, b.p.vuln - 1);
    b.busy = false;
    startPlayerTurn();
  }

  function winFight() {
    const b = S.b, r = S.run;
    r.hp = Math.min(r.maxHp, b.p.hp + (has("scarf") ? 6 : 0));
    if (b.boss) { saveBest(TOTAL_FLOORS); S.screen = "win"; render(); return; }
    let relic = null;
    if (b.elite) {
      const pool = Object.keys(RELICS).filter((k) => !has(k));
      if (pool.length) {
        relic = pick(pool); r.relics.push(relic);
        if (relic === "vial") { r.maxHp += 12; r.hp += 12; }
      }
    }
    S.reward = { cards: shuffle(REWARD_POOL.slice()).slice(0, 3), relic };
    S.screen = "reward"; render();
  }

  function advance() {
    S.run.floor++;
    saveBest(S.run.floor);
    S.screen = "map"; S.b = null; S.reward = null;
  }

  // ---------------------------------------------------------------- tooltips
  function statusLines(u, isEnemy) {
    const out = [];
    const add = (k, val, extra) => out.push('<div class="ln">' + STATUS[k].i + " <b>" + STATUS[k].n + (val != null ? " " + val : "") + "</b><br><span class=\"gl\">" + (extra || STATUS[k].t) + "</span></div>");
    if (u.block > 0) add("block", u.block);
    if (u.str) add("str", u.str, "Attacks deal " + u.str + " extra damage.");
    if (u.vuln > 0) add("vuln", u.vuln);
    if (u.weak > 0) add("weak", u.weak);
    if (u.poison > 0) add("poison", u.poison, isEnemy ? "Will lose " + u.poison + " HP at the start of its next turn, then Poison drops by 1." : null);
    return out.join("");
  }
  function intentLines(e, b) {
    const m = e.intent; if (!m) return "";
    const l = [];
    if (m.atk != null) { const d = calcDmg(m.atk, e, b.p); l.push("⚔️ Attacks for <b>" + d + " damage</b>" + (m.hits > 1 ? " × " + m.hits + " hits (" + d * m.hits + " total)" : "")); }
    if (m.block) l.push("🛡️ Gains <b>" + m.block + " Block</b>");
    if (m.str) l.push("💪 Gains <b>" + m.str + " Strength</b> (hits harder from now on)");
    if (m.weak) l.push("🥀 Makes you <b>Weak</b> (you deal 25% less damage next turn)");
    if (m.vuln) l.push("🎯 Makes you <b>Vulnerable</b> (you take 50% more damage this round)");
    return l.map((x) => '<div class="ln">' + x + "</div>").join("");
  }
  function unitTip(id) {
    const b = S.b; if (!b) return "";
    if (id === "me") {
      const st = statusLines(b.p, false);
      return "<h4>You</h4><div>❤️ " + Math.max(0, b.p.hp) + "/" + S.run.maxHp + " HP</div>" + (st ? "<hr>" + st : '<div class="gl">No status effects.</div>') +
        '<hr><div class="gl">Draw pile ' + b.draw.length + " · Discard " + b.discard.length + " · Exhausted " + b.exhaust.length + "</div>";
    }
    const e = b.enemies[+id.slice(1)]; if (!e || e.hp <= 0) return "";
    const st = statusLines(e, true);
    return "<h4>" + e.name + "</h4><div>❤️ " + e.hp + "/" + e.maxHp + " HP</div><hr><div class=\"gl\"><b>Next move</b></div>" + intentLines(e, b) +
      (st ? "<hr>" + st : "");
  }
  function kwTip(kws) {
    return kws.split(",").filter(Boolean).map((k) => '<div class="ln">' + STATUS[k].i + " <b>" + STATUS[k].n + '</b><br><span class="gl">' + STATUS[k].t + "</span></div>").join("");
  }
  let hover = null, pinT = 0;
  function showTip(el, html, above) {
    const tip = $("tip");
    if (!html) { hideTip(); return; }
    tip.innerHTML = html; tip.style.display = "block";
    const r = el.getBoundingClientRect(), vw = window.innerWidth || 400;
    tip.style.left = Math.max(135, Math.min(vw - 135, r.left + r.width / 2)) + "px";
    tip.style.transform = above ? "translate(-50%,-100%)" : "translateX(-50%)";
    tip.style.top = (above ? r.top - 10 : r.bottom + 8) + "px";
  }
  function hideTip() { hover = null; clearTimeout(pinT); $("tip").style.display = "none"; }
  function hoverShow(el) {
    if (el.dataset.unit) { hover = { unit: el.dataset.unit }; showTip(el, unitTip(el.dataset.unit), false); }
    else if (el.dataset.kw) { hover = { kw: 1 }; showTip(el, kwTip(el.dataset.kw), true); }
    else hideTip();
  }
  function refreshTip() {
    if (!hover) return;
    if (hover.unit) {
      const el = document.querySelector('[data-unit="' + hover.unit + '"]');
      if (!el) { hideTip(); return; }
      showTip(el, unitTip(hover.unit), false);
    } else hideTip();
  }

  // ---------------------------------------------------------------- rendering
  const chipsHtml = (u) => [u.str ? '<span class="chip">💪' + u.str + "</span>" : "", u.vuln > 0 ? '<span class="chip">🎯' + u.vuln + "</span>" : "",
    u.weak > 0 ? '<span class="chip">🥀' + u.weak + "</span>" : "", u.poison > 0 ? '<span class="chip">☠️' + u.poison + "</span>" : ""].join("");

  function hpBar(hp, max, block, me) {
    return '<div class="hp' + (me ? " me" : "") + '"><div class="fill" style="width:' + Math.max(0, Math.min(100, (hp / max) * 100)) + '%"></div>' +
      (block > 0 ? '<div class="blk">' + block + "</div>" : "") + '<span class="num">' + Math.max(0, hp) + " / " + max + "</span></div>";
  }
  function intentHtml(e, b) {
    const m = e.intent; if (!m) return "";
    const parts = [];
    if (m.atk != null) parts.push("⚔️ " + calcDmg(m.atk, e, b.p) + (m.hits > 1 ? "×" + m.hits : ""));
    if (m.block) parts.push("🛡️ " + m.block);
    if (m.str) parts.push("💪 +" + m.str);
    if (m.weak) parts.push("🥀");
    if (m.vuln) parts.push("🎯");
    const cls = m.atk != null ? "atk" : m.block ? "def" : "buf";
    return '<div class="intent ' + cls + '" style="' + phase(1.6, e.turn * 0.3) + '">' + parts.join(" ") + "</div>";
  }
  function cardHtml(c, o) {
    o = o || {};
    const v = vals(c);
    const cls = "card " + v.type + (o.dim ? " dim" : "") + (o.sel ? " sel" : "") + (o.stat ? " static" : "") + (o.deal != null ? " deal" : "");
    const attrs = (o.act ? ' data-act="' + o.act + '" data-i="' + o.i + '"' : "") + ' data-kw="' + kwOf(v).join(",") + '"' + (o.deal != null ? ' style="animation-delay:' + o.deal * 70 + 'ms"' : "");
    return '<button class="' + cls + '"' + attrs + '><span class="cost">' + v.cost + '</span><span class="nm">' + cardName(c) + '</span><span class="cart">' + v.art +
      '</span><span class="ct">' + v.type + '</span><span class="cd">' + descLines(v).map((l) => "<span>" + l + "</span>").join("") + "</span></button>";
  }

  function hdr() {
    const r = S.run, hp = S.b && S.screen === "battle" ? S.b.p.hp : r.hp;
    return '<div class="hdr"><a href="../">← Arcade</a><b>❤️ ' + Math.max(0, hp) + "/" + r.maxHp + "</b><span>Floor " +
      Math.min(r.floor + 1, TOTAL_FLOORS) + "/" + TOTAL_FLOORS + "</span><span>" + r.relics.map((k) => RELICS[k].art).join(" ") +
      '</span><span class="sp"></span><button class="btn sm" data-act="deck">🃏 Deck ' + r.deck.length + "</button></div>";
  }

  function titleHtml() {
    return '<div class="center"><div class="hero-big unit me-unit"><div class="bob" style="' + phase(3.1) + '">' + SPR.hero + "</div></div><h1>Tiny Roguelike</h1>" +
      "<p>Climb the spire. Build a deck, beat the monsters, defeat the Spire Lord.</p>" +
      '<ul class="rules"><li>Each turn you get 3 ⚡ energy and 5 cards.</li><li>Enemies show their next move above their head. <b>Hover or tap an enemy</b> to see exactly what it will do.</li>' +
      "<li>Win fights to add cards. Elites drop relics. Rest sites heal or upgrade.</li></ul>" +
      (S.best ? "<p>Best: " + S.best + "/" + TOTAL_FLOORS + " floors cleared</p>" : "") +
      '<button class="btn" data-act="start">Start run</button><a href="../" style="color:#22d3ee">← Back to arcade</a></div>';
  }

  function mapHtml() {
    const r = S.run, opts = r.plan[r.floor];
    const dots = r.plan.map((_, i) => '<i class="' + (i < r.floor ? "done" : i === r.floor ? "now" : "") + '"></i>').join("");
    const icon = { fight: "⚔️", elite: "💀", rest: "🔥", boss: "👑" }, label = { fight: "Fight", elite: "Elite", rest: "Rest site", boss: "Boss" };
    const nodes = opts.map((o, i) => '<button class="node ' + o.type + '" data-act="node" data-i="' + i + '"><span class="ni">' + icon[o.type] +
      "</span><b>" + label[o.type] + '</b><span class="prev">' + (o.group ? o.group.map((k) => SPR[k]).join("") : "💤") + "</span></button>").join("");
    return '<div class="center"><div class="dots">' + dots + '</div><h2 style="margin:0">Choose your path</h2><div class="nodes">' + nodes + "</div></div>";
  }

  function unitHtml(e, i, b) {
    const id = "e" + i, tgt = b.sel != null && e.hp > 0;
    const fxc = ["hit", "lunge", "dying", "guard"].filter((k) => b.fx.has(id + ":" + k)).join(" ");
    const cls = "unit" + (e.big ? " big" : "") + (e.dead && !b.fx.has(id + ":dying") ? " dead" : "") + (tgt ? " tgt" : "") + (fxc ? " " + fxc : "");
    return '<div class="' + cls + '" data-unit="' + id + '" data-act="enemy" data-i="' + i + '">' + (e.hp > 0 ? intentHtml(e, b) : "") +
      '<div class="mv"><div class="bob" style="' + phase(2.6, i * 0.7) + '">' + SPR[e.key] + "</div></div>" + hpBar(e.hp, e.maxHp, e.block, false) +
      '<div class="chips">' + chipsHtml(e) + '</div><div class="nm">' + e.name + "</div></div>";
  }

  function battleHtml() {
    const b = S.b;
    const fxMe = ["hit", "lunge", "guard"].filter((k) => b.fx.has("me:" + k)).join(" ");
    let k = 0;
    const hand = b.hand.map((c, i) => cardHtml(c, { act: "card", i, dim: vals(c).cost > b.energy, sel: b.sel === i, deal: b.fresh.has(c.uid) ? k++ : null })).join("");
    return '<div class="arena' + (b.fx.has("arena:shake") ? " shake" : "") + '"><div class="glow"></div><div class="torch l">🔥</div><div class="torch r">🔥</div><div class="vig"></div>' +
      '<div class="field"><div class="foes">' + b.enemies.map((e, i) => unitHtml(e, i, b)).join("") + "</div>" +
      '<div class="heroside"><div class="unit me-unit' + (fxMe ? " " + fxMe : "") + '" data-unit="me"><div class="mv"><div class="bob" style="' + phase(3.1) + '">' + SPR.hero + "</div></div>" +
      hpBar(b.p.hp, S.run.maxHp, b.p.block, true) + '<div class="chips">' + chipsHtml(b.p) + '</div><div class="nm">You</div></div></div></div></div>' +
      '<div class="msg">' + (b.msg || "") + '</div><div class="bar"><div class="orb">' + b.energy + "/3<small>ENERGY</small></div>" +
      '<div class="piles">📚 Draw pile: ' + b.draw.length + "<br>🗑️ Discard: " + b.discard.length + "</div>" +
      '<button class="btn endbtn" data-act="end"' + (b.busy ? " disabled" : "") + ">End turn</button></div>" +
      '<div class="hand">' + hand + '</div><div class="legend">Hover (or tap) enemies and cards for details · 🛡️ Block · 💪 Strength · 🎯 Vulnerable · 🥀 Weak · ☠️ Poison</div>';
  }

  function rewardHtml() {
    const rw = S.reward;
    const cards = rw.cards.map((id, i) => cardHtml(mkCard(id), { act: "pick", i })).join("");
    return '<div class="center"><h2 style="margin:0">Victory! 🎉</h2>' +
      (rw.relic ? "<p>Relic found: " + RELICS[rw.relic].art + " <b>" + RELICS[rw.relic].name + "</b> – " + RELICS[rw.relic].desc + "</p>" : "") +
      '<p>Pick a card to add to your deck:</p><div class="cards">' + cards + '</div><button class="btn alt" data-act="skip">Skip</button></div>';
  }

  function restHtml() {
    const r = S.run, heal = Math.min(r.maxHp - r.hp, Math.ceil(r.maxHp * 0.3));
    return '<div class="center"><div style="font-size:70px;filter:drop-shadow(0 0 20px #fb923c)">🔥</div><h2 style="margin:0">Rest site</h2><p>' + (S.note || "Take a breather by the fire.") +
      '</p><button class="btn" data-act="heal">Rest: heal ' + heal + ' HP</button><button class="btn alt" data-act="upgradeMenu">Upgrade a card</button></div>';
  }

  function upgradeHtml() {
    const cards = S.run.deck.map((c, i) => c.up ? "" : cardHtml(c, { act: "upg", i })).join("");
    return '<div class="center"><h2 style="margin:0">Upgrade which card?</h2><div class="cards">' + cards + '</div><button class="btn alt" data-act="back">Back</button></div>';
  }

  function endHtml(win) {
    const r = S.run;
    return '<div class="center"><div style="font-size:70px">' + (win ? "🏆" : "💀") + "</div><h1>" + (win ? "You won!" : "Defeated") + "</h1><p>" +
      (win ? "You cleared the whole spire. Deck size: " + r.deck.length + "." : "You fell on floor " + (r.floor + 1) + " of " + TOTAL_FLOORS + ".") +
      '</p><button class="btn" data-act="start">Play again</button><a href="../" style="color:#22d3ee">← Back to arcade</a></div>';
  }

  function deckHtml() {
    const r = S.run, counts = {};
    r.deck.forEach((c) => { const k = c.id + (c.up ? "+" : ""); counts[k] = counts[k] || { c, n: 0 }; counts[k].n++; });
    const cards = Object.values(counts).map((x) => '<div style="text-align:center">' + cardHtml(x.c, { stat: true }) + "<div>×" + x.n + "</div></div>").join("");
    const rel = r.relics.length ? r.relics.map((k) => '<div class="relic">' + RELICS[k].art + " <b>" + RELICS[k].name + "</b> – " + RELICS[k].desc + "</div>").join("") : '<div class="relic">No relics yet.</div>';
    return '<div class="overlay"><div class="in"><div class="hdr"><h2 style="margin:0">Your deck</h2><span class="sp"></span><button class="btn sm" data-act="deck">Close</button></div><div class="cards">' +
      cards + "</div><h3>Relics</h3>" + rel + "</div></div>";
  }

  function render() {
    let h = "";
    switch (S.screen) {
      case "title": h = titleHtml(); break;
      case "map": h = hdr() + mapHtml(); break;
      case "battle": h = hdr() + battleHtml(); break;
      case "reward": h = hdr() + rewardHtml(); break;
      case "rest": h = hdr() + restHtml(); break;
      case "upgrade": h = hdr() + upgradeHtml(); break;
      case "win": h = endHtml(true); break;
      case "lose": h = endHtml(false); break;
    }
    if (S.showDeck && S.run) h += deckHtml();
    $("app").innerHTML = h;
    $("app").className = S.screen === "battle" ? "battle" : "";
    if (S.b) { S.b.fx.clear(); S.b.fresh.clear(); }
    refreshTip();
  }

  // ---------------------------------------------------------------- input
  function act(a, d) {
    d = d || {};
    const r = S.run;
    hideTip();
    switch (a) {
      case "start": newRun(); S.screen = "map"; S.showDeck = false; break;
      case "deck": S.showDeck = !S.showDeck; break;
      case "node": {
        const o = r.plan[r.floor][+d.i]; if (!o) return;
        if (o.type === "rest") { S.screen = "rest"; S.note = ""; } else { startBattle(o); return; }
        break;
      }
      case "card": clickCard(+d.i); return;
      case "enemy": if (S.b && S.b.sel != null) playCard(S.b.sel, +d.i); return;
      case "end": endTurn(); return;
      case "pick": r.deck.push(mkCard(S.reward.cards[+d.i])); advance(); break;
      case "skip": advance(); break;
      case "heal": r.hp = Math.min(r.maxHp, r.hp + Math.ceil(r.maxHp * 0.3)); advance(); break;
      case "upgradeMenu": S.screen = "upgrade"; break;
      case "upg": { const c = r.deck[+d.i]; if (c) { c.up = true; advance(); } break; }
      case "back": S.screen = "rest"; break;
    }
    render();
  }

  const app = $("app");
  app.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[data-unit],[data-kw]");
    if (el) hoverShow(el); else hideTip();
  });
  app.addEventListener("mouseleave", hideTip);
  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) {
      const u = e.target.closest("[data-unit]");
      if (u) { hoverShow(u); clearTimeout(pinT); pinT = setTimeout(hideTip, 3500); }
      return;
    }
    // tapping an enemy with no card selected shows its info popup (handy on touch screens)
    if (el.dataset.act === "enemy" && S.b && S.b.sel == null) {
      hoverShow(el); clearTimeout(pinT); pinT = setTimeout(hideTip, 3500); return;
    }
    act(el.dataset.act, el.dataset);
  });
  window.__TR = { S, act, CARDS, ENEMIES, unitTip, kwTip, SPR };   // handy for debugging in the console
  render();
})();
