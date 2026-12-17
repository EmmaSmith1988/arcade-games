// Tiny Roguelike - a small deck-building card battler. Plain JS, no dependencies.
(() => {
  "use strict";
  const FAST = !!window.__TR_FAST;           // test hook: skip animation delays
  const wait = (ms) => new Promise((r) => setTimeout(r, FAST ? 0 : ms));
  const $ = (id) => document.getElementById(id);
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[rand(a.length)];

  // ---------------------------------------------------------------- cards
  // Fields: cost, type (attack|skill|power), target (enemy|all|self), dmg, hits, block, draw, energy,
  // vuln, weak, poison, strength, exhaust, dmgFromBlock. `up` overrides the upgraded version.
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

  function descOf(v) {
    const p = [];
    if (v.dmgFromBlock) p.push("Deal damage equal to your Block.");
    else if (v.dmg != null) p.push("Deal " + v.dmg + (v.hits > 1 ? "×" + v.hits : "") + (v.target === "all" ? " to ALL." : "."));
    if (v.block) p.push("Gain " + v.block + " Block.");
    if (v.vuln) p.push("Vulnerable " + v.vuln + ".");
    if (v.weak) p.push("Weak " + v.weak + (v.target === "all" ? " to ALL." : "."));
    if (v.poison) p.push("Poison " + v.poison + ".");
    if (v.strength) p.push("+" + v.strength + " Strength.");
    if (v.energy) p.push("+" + v.energy + " Energy.");
    if (v.draw) p.push("Draw " + v.draw + ".");
    if (v.type === "power") p.push("Lasts the fight.");
    else if (v.exhaust) p.push("Exhaust.");
    return p.join(" ");
  }

  // ---------------------------------------------------------------- enemies
  // moves: atk (damage), hits, block, str (gain strength), weak / vuln (applied to player; 2 = one player turn)
  const ENEMIES = {
    slime:   { name: "Green Slime", art: "🟢", hp: [22, 26], moves: [{ atk: 7 }, { atk: 4, weak: 2 }, { block: 7 }, { atk: 9 }] },
    louse:   { name: "Louse", art: "🐛", hp: [10, 14], moves: [{ atk: 5 }, { atk: 3, str: 1 }] },
    bat:     { name: "Cave Bat", art: "🦇", hp: [18, 22], moves: [{ atk: 4, hits: 2 }, { atk: 6, vuln: 2 }] },
    chomper: { name: "Chomper", art: "👹", hp: [38, 42], moves: [{ atk: 11 }, { atk: 6, block: 6 }, { str: 3, block: 6 }] },
    hexer:   { name: "Hexer", art: "🧙", hp: [42, 46], loop: 1, moves: [{ str: 2 }, { atk: 5, str: 2 }] },
    golem:   { name: "Stone Golem", art: "🗿", hp: [70, 70], moves: [{ block: 14 }, { atk: 18 }, { atk: 8, weak: 2 }, { atk: 12, block: 8 }] },
    dancer:  { name: "Blade Dancer", art: "🥷", hp: [58, 58], moves: [{ atk: 4, hits: 3 }, { str: 2, block: 10 }, { atk: 8, hits: 2 }] },
    boss:    { name: "Spire Lord", art: "👑", hp: [130, 130], moves: [{ str: 2, block: 10 }, { atk: 12 }, { atk: 5, hits: 2, vuln: 2 }, { atk: 18 }, { block: 14, weak: 2 }] },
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
      const tier = t;
      const type = tier === "elite" ? "elite" : tier === "boss" ? "boss" : "fight";
      return { type, group: pick(GROUPS[tier]) };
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
    d.style.left = (r.left + r.width / 2) + "px";
    d.style.top = (r.top + 8) + "px";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }

  function mkEnemy(key) {
    const d = ENEMIES[key];
    const hp = d.hp[0] + rand(d.hp[1] - d.hp[0] + 1);
    return { key, name: d.name, art: d.art, hp, maxHp: hp, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, turn: 0, intent: null };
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
      turn: 0, sel: null, over: false, busy: false, msg: "", flash: new Set(),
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
      b.hand.push(b.draw.pop());
    }
  }

  function startPlayerTurn() {
    const b = S.b;
    b.turn++; b.energy = 3; b.p.block = 0; b.sel = null; b.msg = "";
    if (b.turn === 1 && has("charm")) b.p.block += 6;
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
    b.energy -= v.cost; b.hand.splice(i, 1); b.sel = null; b.msg = "";
    if (v.block) { b.p.block += v.block; float("me", "+" + v.block + " 🛡️", "blk"); }
    if (v.strength) { b.p.str += v.strength; float("me", "+" + v.strength + " 💪", "buff"); }
    if (v.dmg != null || v.dmgFromBlock) {
      for (const t of targets) {
        for (let h = 0; h < (v.hits || 1); h++) {
          if (t.hp <= 0) break;
          const d = v.dmgFromBlock ? calcDmg(b.p.block, { str: 0, weak: b.p.weak }, t) : calcDmg(v.dmg, b.p, t);
          const lost = hit(t, d);
          const id = "e" + b.enemies.indexOf(t);
          float(id, lost > 0 ? "-" + lost : "🛡️", lost > 0 ? "dmg" : "blk");
          b.flash.add(id);
        }
      }
    }
    for (const t of targets) {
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
      S.screen = "lose"; render(); return true;
    }
    if (b.enemies.every((e) => e.hp <= 0)) {
      b.over = true;
      setTimeout(winFight, FAST ? 0 : 700);
      return true;
    }
    return false;
  }

  function enemyAct(e) {
    const b = S.b, m = e.intent, id = "e" + b.enemies.indexOf(e);
    e.block = 0;
    if (e.poison > 0) {
      e.hp -= e.poison; float(id, "-" + e.poison + " ☠️", "dmg"); b.flash.add(id);
      e.poison--;
      if (e.hp <= 0) return;
    }
    if (m.str) { e.str += m.str; float(id, "+" + m.str + " 💪", "buff"); }
    if (m.block) { e.block += m.block; float(id, "+" + m.block + " 🛡️", "blk"); }
    if (m.atk != null) {
      for (let h = 0; h < (m.hits || 1); h++) {
        const lost = hit(b.p, calcDmg(m.atk, e, b.p));
        float("me", lost > 0 ? "-" + lost : "🛡️", lost > 0 ? "dmg" : "blk");
        b.flash.add("me");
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
    await wait(350);
    for (const e of b.enemies) {
      if (b.over) return;
      if (e.hp <= 0) continue;
      enemyAct(e);
      render();
      if (checkEnd()) return;
      await wait(450);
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
    const pool = shuffle(REWARD_POOL.slice()).slice(0, 3);
    S.reward = { cards: pool, relic };
    S.screen = "reward"; render();
  }

  function advance() {
    S.run.floor++;
    saveBest(S.run.floor);
    S.screen = "map"; S.b = null; S.reward = null;
  }

  // ---------------------------------------------------------------- rendering
  const chips = (u) => [u.block > 0 ? "🛡️" + u.block : "", u.str ? "💪" + u.str : "", u.vuln > 0 ? "🎯" + u.vuln : "",
    u.weak > 0 ? "🥀" + u.weak : "", u.poison > 0 ? "☠️" + u.poison : ""].filter(Boolean).join(" ");

  function intentHtml(e, b) {
    const m = e.intent; if (!m) return "";
    const parts = [];
    if (m.atk != null) parts.push("⚔️" + calcDmg(m.atk, e, b.p) + (m.hits > 1 ? "×" + m.hits : ""));
    if (m.block) parts.push("🛡️");
    if (m.str) parts.push("💪");
    if (m.weak || m.vuln) parts.push("🥀");
    return parts.join(" ");
  }

  function cardHtml(c, o) {
    o = o || {};
    const v = vals(c);
    const cls = "card " + v.type + (o.dim ? " dim" : "") + (o.sel ? " sel" : "") + (o.stat ? " static" : "");
    const attrs = o.act ? ' data-act="' + o.act + '" data-i="' + o.i + '"' : "";
    return '<button class="' + cls + '"' + attrs + '><span class="cost">' + v.cost + "</span><b>" + cardName(c) +
      '</b><span class="cart">' + v.art + "</span><small>" + descOf(v) + "</small></button>";
  }

  function hdr() {
    const r = S.run, hp = S.b && S.screen === "battle" ? S.b.p.hp : r.hp;
    return '<div class="hdr"><a href="../">← Arcade</a><b>❤️ ' + Math.max(0, hp) + "/" + r.maxHp + "</b><span>Floor " +
      Math.min(r.floor + 1, TOTAL_FLOORS) + "/" + TOTAL_FLOORS + "</span><span>" + r.relics.map((k) => RELICS[k].art).join(" ") +
      '</span><span class="sp"></span><button class="btn sm" data-act="deck">🃏 Deck ' + r.deck.length + "</button></div>";
  }

  function titleHtml() {
    return '<div class="center"><h1>Tiny Roguelike</h1><p>Climb the spire. Build a deck, beat the monsters, defeat the Spire Lord.</p>' +
      '<ul class="rules"><li>Each turn you get 3 ⚡ energy and 5 cards.</li><li>Enemies show what they will do next. Block their hits!</li>' +
      "<li>Win fights to add cards. Elites drop relics. Rest sites heal or upgrade.</li></ul>" +
      (S.best ? "<p>Best: " + S.best + "/" + TOTAL_FLOORS + " floors cleared</p>" : "") +
      '<button class="btn" data-act="start">Start run</button><a href="../" style="color:#22d3ee">← Back to arcade</a></div>';
  }

  function mapHtml() {
    const r = S.run, opts = r.plan[r.floor];
    const dots = r.plan.map((_, i) => '<i class="' + (i < r.floor ? "done" : i === r.floor ? "now" : "") + '"></i>').join("");
    const icon = { fight: "⚔️", elite: "💀", rest: "🔥", boss: "👑" }, label = { fight: "Fight", elite: "Elite", rest: "Rest site", boss: "Boss" };
    const nodes = opts.map((o, i) => '<button class="node ' + o.type + '" data-act="node" data-i="' + i + '"><span class="ni">' + icon[o.type] +
      "</span><b>" + label[o.type] + "</b><small>" + (o.group ? o.group.map((k) => ENEMIES[k].art).join("") : "💤") + "</small></button>").join("");
    return '<div class="center"><div class="dots">' + dots + "</div><h2 style=\"margin:0\">Choose your path</h2><div class=\"nodes\">" + nodes + "</div></div>";
  }

  function battleHtml() {
    const b = S.b;
    const multi = b.sel != null;
    const en = b.enemies.map((e, i) => '<div class="unit' + (e.hp <= 0 ? " dead" : "") + (multi && e.hp > 0 ? " tgt" : "") +
      (b.flash.has("e" + i) ? " hit" : "") + '" data-unit="e' + i + '" data-act="enemy" data-i="' + i + '"><div class="intent">' +
      (e.hp > 0 ? intentHtml(e, b) : "") + '</div><div class="art">' + e.art + '</div><div class="nm">' + e.name + '</div><div class="hp"><i style="width:' +
      Math.max(0, (e.hp / e.maxHp) * 100) + '%"></i><span>' + Math.max(0, e.hp) + "/" + e.maxHp + '</span></div><div class="chips">' + chips(e) + "</div></div>").join("");
    const hand = b.hand.map((c, i) => cardHtml(c, { act: "card", i, dim: vals(c).cost > b.energy, sel: b.sel === i })).join("");
    return '<div class="enemies">' + en + '</div><div class="me' + (b.flash.has("me") ? " hit" : "") + '" data-unit="me"><div class="art">🧑‍🎤</div><div><div class="hp"><i style="width:' +
      Math.max(0, (b.p.hp / S.run.maxHp) * 100) + '%"></i><span>' + Math.max(0, b.p.hp) + "/" + S.run.maxHp + '</span></div><div class="chips">' + chips(b.p) + "</div></div></div>" +
      '<div class="msg">' + (b.msg || "") + '</div><div class="bar"><span class="energy">⚡ ' + b.energy + '/3</span><span>Draw ' + b.draw.length + " · Discard " + b.discard.length +
      '</span><button class="btn" data-act="end"' + (b.busy ? " disabled" : "") + ">End turn</button></div>" +
      '<div class="hand">' + hand + '</div><div class="legend">🛡️ Block · 💪 Strength · 🎯 Vulnerable (+50% damage taken) · 🥀 Weak (-25% damage dealt) · ☠️ Poison</div>';
  }

  function rewardHtml() {
    const rw = S.reward;
    const cards = rw.cards.map((id, i) => cardHtml(mkCard(id), { act: "pick", i })).join("");
    return '<div class="center"><h2 style="margin:0">Victory!</h2>' +
      (rw.relic ? '<p>Relic found: ' + RELICS[rw.relic].art + " <b>" + RELICS[rw.relic].name + "</b> – " + RELICS[rw.relic].desc + "</p>" : "") +
      "<p>Add a card to your deck:</p><div class=\"cards\">" + cards + '</div><button class="btn alt" data-act="skip">Skip</button></div>';
  }

  function restHtml() {
    const r = S.run, heal = Math.min(r.maxHp - r.hp, Math.ceil(r.maxHp * 0.3));
    return '<div class="center"><div class="ni" style="font-size:60px">🔥</div><h2 style="margin:0">Rest site</h2><p>' + (S.note || "Take a breather by the fire.") +
      '</p><button class="btn" data-act="heal">Rest: heal ' + heal + ' HP</button><button class="btn alt" data-act="upgradeMenu">Upgrade a card</button></div>';
  }

  function upgradeHtml() {
    const cards = S.run.deck.map((c, i) => c.up ? "" : cardHtml(c, { act: "upg", i })).join("");
    return '<div class="center"><h2 style="margin:0">Upgrade which card?</h2><div class="cards">' + cards + '</div><button class="btn alt" data-act="back">Back</button></div>';
  }

  function endHtml(win) {
    const r = S.run;
    return '<div class="center"><div style="font-size:64px">' + (win ? "🏆" : "💀") + "</div><h1>" + (win ? "You won!" : "Defeated") + "</h1><p>" +
      (win ? "You cleared the whole spire. Deck size: " + r.deck.length + "." : "You fell on floor " + (r.floor + 1) + " of " + TOTAL_FLOORS + ".") +
      '</p><button class="btn" data-act="start">Play again</button><a href="../" style="color:#22d3ee">← Back to arcade</a></div>';
  }

  function deckHtml() {
    const r = S.run;
    const counts = {};
    r.deck.forEach((c) => { const k = c.id + (c.up ? "+" : ""); counts[k] = counts[k] || { c, n: 0 }; counts[k].n++; });
    const cards = Object.values(counts).map((x) => '<div style="text-align:center">' + cardHtml(x.c, { stat: true }) + "<div>×" + x.n + "</div></div>").join("");
    const rel = r.relics.length ? r.relics.map((k) => '<div class="relic">' + RELICS[k].art + " <b>" + RELICS[k].name + "</b> – " + RELICS[k].desc + "</div>").join("") : "<div class=\"relic\">No relics yet.</div>";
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
    if (S.b) S.b.flash.clear();
  }

  // ---------------------------------------------------------------- input
  function act(a, d) {
    d = d || {};
    const r = S.run;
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

  $("app").addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el) act(el.dataset.act, el.dataset);
  });
  window.__TR = { S, act, CARDS, ENEMIES };   // handy for debugging in the console
  render();
})();
