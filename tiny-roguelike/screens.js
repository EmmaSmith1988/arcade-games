// Tiny Roguelike: The Ember Delve - rewards, campfire, merchant, events, deck viewer, end screen, game start
"use strict";

// ------------------------------------------------------------------ deck viewer overlay (also used to pick a card)
function openDeck(scene, cards, title, o = {}) {
  if (scene.scene.isActive("DeckView")) return;
  scene.scene.launch("DeckView", Object.assign({ cards, title, parent: scene.scene.key }, o));
  scene.scene.pause();
}
class DeckView extends Base {
  constructor() { super("DeckView"); }
  build(d) {
    const W = this.W;
    this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
    this.add.rectangle(W / 2, H / 2, W, H, 0x080506, 0.93).setInteractive();
    const cards = d.cards.map((c, i) => ({ c, i }));
    const cols = Math.max(3, Math.floor((W - 60) / (CARD_W + 22))), sx = CARD_W + 22, sy = CARD_H + 24;
    const x0 = W / 2 - ((cols - 1) * sx) / 2;
    const list = this.add.container(0, 0);
    cards.forEach(({ c, i }, n) => {
      const shown = d.preview === "upgrade" ? Object.assign({}, c, { up: true }) : c;
      const cv = makeCard(this, shown, x0 + (n % cols) * sx, 150 + CARD_H / 2 - 20 + Math.floor(n / cols) * sy);
      list.add(cv);
      cv.setInteractive({ useHandCursor: true });
      cardInfo(this, cv);
      cv.on("pointerup", () => {
        if (this.moved || cv._held) { cv._held = false; return; }
        hideHover(this);
        if (!d.onPick) { cardConfirm(this, c, {}); return; }
        if (d.confirm) cardConfirm(this, c, Object.assign({}, d.confirm, { onYes: () => this.pickCard(i, cv) }));
        else this.pickCard(i, cv);
      });
    });
    const rows = Math.ceil(cards.length / cols), contentH = 150 + rows * sy;
    // header drawn on top of the scrolling list
    const head = this.add.graphics(); head.fillStyle(0x080506, 1).fillRect(0, 0, W, 110); head.lineStyle(2, 0xc8a060, 1).lineBetween(40, 108, W - 40, 108);
    txt(this, W / 2, 44, d.title, 34, GOLD, { title: true });
    txt(this, W / 2, 84, d.onPick ? (d.hint || "Tap a card to choose it") : cards.length + " cards  -  tap a card for a closer look", 18, "#d8c0a0");
    if (!cards.length) txt(this, W / 2, H / 2, "Nothing here yet.", 22, "#b0a090");
    button(this, W - 110, 48, 170, 56, d.onPick && d.cancelable === false ? "Skip" : "Close", () => this.close(), { color: 0x3a4a5a });
    // drag / wheel scrolling
    const minY = Math.min(0, H - contentH - 30);
    let start = null; this.moved = false;
    this.input.on("pointerdown", (p) => { start = { y: p.worldY, ly: list.y }; this.moved = false; });
    this.input.on("pointermove", (p) => { if (!start || !p.isDown) return; const dy = p.worldY - start.y; if (Math.abs(dy) > 10) this.moved = true; list.y = clamp(start.ly + dy, minY, 0); });
    this.input.on("pointerup", () => { start = null; this.time.delayedCall(10, () => (this.moved = false)); });
    this.input.on("wheel", (p, o, dx, dy) => { list.y = clamp(list.y - dy, minY, 0); });
    this.cameras.main.fadeIn(1);
  }
  pickCard(i, cv) {
    const d = this.data0;
    if (this.picked) return; this.picked = true;
    this.tweens.add({ targets: cv, scale: 1.2, duration: 150, yoyo: true, onComplete: () => { this.close(); d.onPick(i); } });
  }
  close() {
    const d = this.data0;
    this.scene.resume(d.parent);
    if (d.onClose) d.onClose();
    this.scene.stop();
  }
}

// ------------------------------------------------------------------ rewards after a fight / treasure
class Reward extends Base {
  constructor() { super("Reward"); }
  build(d) {
    const W = this.W, kind = d.kind;
    if (!RUN.reward) {
      const R = { kind, items: [] };
      if (kind === "treasure") { R.items.push({ t: "relic", k: pick(relicPool(false)) || null }); R.items.push({ t: "gold", n: ri(25, 45) }); }
      else {
        R.items.push({ t: "gold", n: kind === "boss" ? ri(70, 90) : kind === "elite" ? ri(28, 38) : ri(12, 22) });
        const w = kind === "boss" ? [0, 0.7, 0.3] : kind === "elite" ? [0.45, 0.43, 0.12] : [0.64, 0.31, 0.05];
        const n = 3 + (hasRelic("horseshoe") ? 1 : 0) - (hasRelic("crown") ? 1 : 0);
        R.items.push({ t: "card", ids: rollCards(n, w) });
        if (kind === "elite") { const k = pick(relicPool(false)); if (k) R.items.push({ t: "relic", k }); }
        if (kind === "boss") R.items.push({ t: "bossrelic", ks: shuffle(relicPool(true)).slice(0, 2) });
        if (rnd() < (kind === "fight" ? 0.35 : 0.6)) R.items.push({ t: "tonic", k: pick(Object.keys(D.TONICS)) });
      }
      R.items = R.items.filter((it) => it.t !== "relic" || it.k);
      RUN.reward = R; saveAll();
    }
    const R = RUN.reward;
    bgImage(this, D.ACTS[RUN.act].bg, 0.6);
    this.bar = topBar(this);
    txt(this, W / 2, 100, kind === "treasure" ? "Treasure!" : kind === "boss" ? "The Boss Falls!" : "Victory!", 44, GOLD, { title: true });
    const pw = 520, x = W / 2 - pw / 2;
    const left = R.items.filter((it) => !it.done);
    if (left.length) panelG(this, x, 140, pw, 50 + left.length * 78);
    else txt(this, W / 2, 220, "All collected!", 26, CREAM, { title: true });
    left.forEach((it, i) => {
      const y = 190 + i * 78;
      let label, ic;
      if (it.t === "gold") { label = "+" + it.n + " gold"; ic = "coin"; }
      else if (it.t === "card") { label = "Choose a card for your deck"; ic = "deck"; }
      else if (it.t === "relic") { label = D.RELICS[it.k].name; ic = "relic_" + it.k; }
      else if (it.t === "bossrelic") { label = "Choose a Boss Relic"; ic = "relic_crown"; }
      else { label = D.TONICS[it.k].name; ic = "tonic_" + it.k; }
      const b = button(this, W / 2, y, pw - 60, 64, "", () => this.take(it, b), { color: 0x4a3424 });
      b.add(icon(this, -(pw - 60) / 2 + 40, 0, ic, 44));
      b.add(txt(this, -(pw - 60) / 2 + 76, 0, label, 21, it.done ? "#8a8070" : CREAM, { ox: 0 }));
      if (it.done) b.setEnabled(false);
      if (it.t === "tonic" && RUN.tonics.length >= RUN.maxTonics && !it.done) b.add(txt(this, (pw - 60) / 2 - 16, 0, "bag full", 15, "#ff9a7a", { ox: 1 }));
    });
    button(this, W / 2, H - 70, 300, 64, kind === "boss" ? "Onward!" : "Continue", () => this.leave(), { color: 0x2a6a3a });
  }
  take(it, b) {
    if (it.done) return;
    if (it.t === "gold") { addGold(it.n); sfx(this, "coin"); this.finish(it); }
    else if (it.t === "relic") { addRelic(it.k); sfx(this, "gem"); toast(this, D.RELICS[it.k].name + ": " + D.RELICS[it.k].txt, GOLD, H / 2 + 220); this.finish(it); }
    else if (it.t === "tonic") { if (RUN.tonics.length >= RUN.maxTonics) { toast(this, "Your tonic bag is full", "#ff9a7a"); return; } RUN.tonics.push(it.k); sfx(this, "gem"); this.finish(it); }
    else if (it.t === "card") this.chooseCards(it.ids, (id) => { RUN.deck.push(mkCard(id)); this.finish(it); });
    else if (it.t === "bossrelic") this.chooseRelic(it.ks, (k) => { addRelic(k); sfx(this, "gem"); this.finish(it); });
  }
  finish(it) { it.done = true; saveAll(); this.scene.restart(this.data0); }
  chooseCards(ids, cb) {
    const W = this.W, c = this.add.container(0, 0).setDepth(700);
    c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.8).setInteractive());
    c.add(txt(this, W / 2, 110, "Choose a Card", 38, GOLD, { title: true }));
    const n = ids.length, sx = CARD_W * 1.3 + 30;
    ids.forEach((id, i) => {
      const cv = makeCard(this, mkCard(id), W / 2 + (i - (n - 1) / 2) * sx, 380).setScale(0);
      this.tweens.add({ targets: cv, scale: 1.3, delay: i * 90, duration: 260, ease: "Back.Out" });
      cv.setInteractive({ useHandCursor: true });
      cardInfo(this, cv);
      cv.on("pointerup", () => { if (cv._held) { cv._held = false; return; } hideHover(this); cardConfirm(this, cv.inst, { title: "Add this card to your deck?", yes: "Take Card", onYes: () => { sfx(this, "confirm"); c.destroy(); cb(id); } }); });
      c.add(cv);
    });
    c.add(button(this, W / 2, H - 70, 220, 58, "Skip", () => c.destroy(), { color: 0x3a4a5a }));
  }
  chooseRelic(ks, cb) {
    const W = this.W, c = this.add.container(0, 0).setDepth(700);
    c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.8).setInteractive());
    c.add(txt(this, W / 2, 120, "Choose a Boss Relic", 38, GOLD, { title: true }));
    ks.forEach((k, i) => {
      const x = W / 2 + (i - (ks.length - 1) / 2) * 360, r = D.RELICS[k];
      c.add(panelG(this, x - 160, 200, 320, 330));
      c.add(icon(this, x, 290, "relic_" + k, 110));
      c.add(txt(this, x, 380, r.name, 26, GOLD, { title: true }));
      c.add(txt(this, x, 440, r.txt, 18, CREAM, { wrap: 280, stroke: false }));
      c.add(button(this, x, 500, 200, 50, "Take", () => { c.destroy(); cb(k); }, { color: 0x8a5a1a }));
    });
  }
  leave() {
    const kind = RUN.reward.kind;
    RUN.reward = null;
    if (kind === "boss") {
      RUN.act++; RUN.map = genMap(RUN.act); RUN.pos = null;
      healRun(Math.ceil((RUN.maxHp - RUN.hp) * 0.6));
      saveAll(); fadeTo(this, "Map", { newAct: true }); return;
    }
    saveAll(); fadeTo(this, "Map");
  }
}

// ------------------------------------------------------------------ campfire
class Rest extends Base {
  constructor() { super("Rest"); }
  build() {
    const W = this.W;
    bgImage(this, "bg_camp", 0.25);
    this.bar = topBar(this);
    const h = D.HEROES[RUN.hero];
    this.add.ellipse(W * 0.24, 612, 180, 30, 0x000000, 0.45);
    fighter(this, h.sprite, W * 0.24, 620, 270);
    this.add.particles(W / 2, 560, "spark", { speedY: { min: -120, max: -60 }, speedX: { min: -20, max: 20 }, lifespan: 1400, scale: { start: 0.45, end: 0 }, tint: [0xffa040, 0xffd070], blendMode: "ADD", frequency: 90 });
    txt(this, W / 2, 110, "A Quiet Campfire", 42, GOLD, { title: true });
    const done = RUN.restDone;
    const heal = Math.ceil(RUN.maxHp * 0.3);
    const ox = W * 0.62;
    if (!done) {
      const opt = (y, ic, title, sub, cb, ok = true) => {
        const b = button(this, ox, y, 420, 110, "", cb, { color: 0x4a3424, enabled: ok });
        b.add(icon(this, -160, 0, ic, 70)); b.add(txt(this, -110, -18, title, 28, ok ? GOLD : "#8a8070", { title: true, ox: 0 })); b.add(txt(this, -110, 20, sub, 17, CREAM, { ox: 0 }));
      };
      opt(280, "heart", "Rest", "Heal " + heal + " HP", () => { healRun(heal); sfx(this, "revive"); this.done("You feel rested."); });
      const up = RUN.deck.filter(canUpgrade);
      opt(420, "upgrade", "Smith", "Upgrade a card", () => {
        const list = RUN.deck.filter(canUpgrade);
        openDeck(this, list, "Upgrade a Card", { hint: "Tap a card to compare it with its upgrade", confirm: { title: "Upgrade this card?", compareUp: true, yes: "Upgrade" }, onPick: (i) => { list[i].up = true; sfx(this, "level_up"); this.done(cardName(list[i]) + " upgraded!"); } });
      }, up.length > 0);
    } else {
      txt(this, ox, 300, RUN.restDone, 26, CREAM, { title: true });
    }
    button(this, ox, H - 80, 260, 62, "Continue", () => { RUN.restDone = null; RUN.atRest = false; saveAll(); fadeTo(this, "Map"); }, { color: 0x2a6a3a });
  }
  done(msg) { RUN.restDone = msg; saveAll(); this.scene.restart(); }
}

// ------------------------------------------------------------------ merchant
class Shop extends Base {
  constructor() { super("Shop"); }
  build() {
    const W = this.W;
    if (!RUN.shop) {
      const ids = [...rollCards(3, [1, 0, 0]), ...rollCards(2, [0, 0.75, 0.25])];
      const price = (r) => (r === 0 ? ri(45, 58) : r === 1 ? ri(72, 88) : ri(130, 155));
      RUN.shop = {
        cards: [...new Set(ids)].map((id) => ({ id, p: price(D.C[id].r), sold: false })),
        relics: shuffle(relicPool(false)).slice(0, 2).map((k) => ({ k, p: ri(140, 170), sold: false })),
        tonics: shuffle(Object.keys(D.TONICS)).slice(0, 2).map((k) => ({ k, p: ri(45, 60), sold: false })),
        removed: false,
      };
      if (hasRelic("ring")) [...RUN.shop.cards, ...RUN.shop.relics, ...RUN.shop.tonics].forEach((it) => (it.p = Math.round(it.p * 0.85)));
      saveAll();
    }
    const S = RUN.shop;
    bgImage(this, D.ACTS[RUN.act].bg, 0.72);
    this.bar = topBar(this);
    txt(this, W / 2, 86, "The Wandering Merchant", 32, GOLD, { title: true });
    const n = S.cards.length, sx = Math.min(CARD_W * 0.92 + 26, (W - 80) / n);
    S.cards.forEach((it, i) => {
      const x = W / 2 + (i - (n - 1) / 2) * sx, y = 250;
      const cv = makeCard(this, mkCard(it.id), x, y).setScale(0.92);
      if (it.sold) { cv.setAlpha(0.25); txt(this, x, y, "SOLD", 30, "#ff9a7a", { title: true }); return; }
      this.priceTag(x, y + CARD_H * 0.46 + 18, it.p);
      cv.setInteractive({ useHandCursor: true });
      cardInfo(this, cv);
      cv.on("pointerup", () => {
        if (cv._held) { cv._held = false; return; }
        hideHover(this);
        const ok = RUN.gold >= it.p;
        cardConfirm(this, cv.inst, { title: ok ? "Buy " + cardName(cv.inst) + " for " + it.p + " gold?" : "You need " + it.p + " gold for this card", yes: ok ? "Buy" : "Not enough gold", enabled: ok, onYes: () => this.buy(it, () => RUN.deck.push(mkCard(it.id)), cardName({ id: it.id })) });
      });
    });
    // relics + tonics + removal
    const row = 560, items = [...S.relics.map((r) => ["relic", r]), ...S.tonics.map((t) => ["tonic", t]), ["remove", null]];
    const step = Math.min(200, (W - 80) / items.length);
    items.forEach(([t, it], i) => {
      const x = W / 2 + (i - (items.length - 1) / 2) * step;
      const g = this.add.graphics(); g.fillStyle(0x000000, 0.5).fillCircle(x, row, 52); g.lineStyle(3, 0xc8a060, 1).strokeCircle(x, row, 52);
      let ic, name, desc, price, sold;
      if (t === "relic") { ic = "relic_" + it.k; name = D.RELICS[it.k].name; desc = D.RELICS[it.k].txt; price = it.p; sold = it.sold; }
      else if (t === "tonic") { ic = "tonic_" + it.k; name = D.TONICS[it.k].name; desc = D.TONICS[it.k].txt; price = it.p; sold = it.sold; }
      else { ic = "trash"; name = "Remove a Card"; desc = "Take one card out of your deck for good."; price = RUN.removeCost; sold = S.removed; }
      const im = icon(this, x, row, ic, 72).setAlpha(sold ? 0.25 : 1);
      txt(this, x, row - 72, name, 15, CREAM).setAlpha(sold ? 0.4 : 1);
      if (sold) { txt(this, x, row, "SOLD", 24, "#ff9a7a", { title: true }); return; }
      this.priceTag(x, row + 70, price);
      im.setInteractive({ useHandCursor: true }).on("pointerup", () => {
        confirmBox(this, name + "  (" + price + " gold)", desc, () => {
          if (t === "relic") this.buy(it, () => addRelic(it.k), name);
          else if (t === "tonic") { if (RUN.tonics.length >= RUN.maxTonics) { toast(this, "Your tonic bag is full", "#ff9a7a"); return; } this.buy(it, () => RUN.tonics.push(it.k), name); }
          else {
            if (RUN.gold < price) { toast(this, "Not enough gold", "#ff9a7a"); return; }
            openDeck(this, RUN.deck, "Remove a Card", { hint: "Tap the card you want to remove", confirm: { title: "Remove this card forever for " + price + " gold?", yes: "Remove" }, onPick: (k) => { RUN.gold -= price; RUN.removeCost += 25; RUN.deck.splice(k, 1); S.removed = true; sfx(this, "coin"); saveAll(); this.scene.restart(); } });
          }
        }, { yes: "Buy", no: "Not now" });
      });
    });
    button(this, W - 130, H - 50, 210, 58, "Leave", () => { RUN.shop = null; saveAll(); fadeTo(this, "Map"); }, { color: 0x2a6a3a });
  }
  priceTag(x, y, p) {
    const ok = RUN.gold >= p;
    icon(this, x - 24, y, "coin", 26); txt(this, x - 6, y + 1, String(p), 20, ok ? GOLD : "#ff7a6a", { ox: 0 });
  }
  buy(it, give, name) {
    if (RUN.gold < it.p) { toast(this, "Not enough gold", "#ff9a7a"); return; }
    RUN.gold -= it.p; it.sold = true; give(); sfx(this, "coin"); saveAll();
    toast(this, "Bought " + name, GOLD);
    this.time.delayedCall(500, () => this.scene.restart());
  }
}

// ------------------------------------------------------------------ mystery events
class EventScene extends Base {
  constructor() { super("Event"); }
  build() {
    const W = this.W;
    if (!RUN.event) {
      const pool = D.EVENTS.filter((e) => !RUN.seenEvents.includes(e.id));
      const ev = pick(pool.length ? pool : D.EVENTS);
      RUN.event = { id: ev.id, result: null }; RUN.seenEvents.push(ev.id); saveAll();
    }
    const ev = D.EVENTS.find((e) => e.id === RUN.event.id);
    bgImage(this, D.ACTS[RUN.act].bg, 0.62);
    this.bar = topBar(this);
    const pw = Math.min(760, W - 80), x = W / 2 - pw / 2;
    panelG(this, x, 80, pw, 600);
    const glow = this.add.image(W / 2, 200, "spark").setScale(7).setTint(0xffb34a).setBlendMode("ADD").setAlpha(0.6);
    this.tweens.add({ targets: glow, alpha: 0.3, yoyo: true, repeat: -1, duration: 1200 });
    icon(this, W / 2, 200, "ev_" + ev.id, 130);
    txt(this, W / 2, 300, ev.title, 34, GOLD, { title: true });
    const res = RUN.event.result;
    txt(this, W / 2, 370, res || ev.text, 21, CREAM, { wrap: pw - 80, stroke: false });
    if (res) { button(this, W / 2, 600, 260, 62, "Continue", () => { RUN.event = null; saveAll(); fadeTo(this, "Map"); }, { color: 0x2a6a3a }); return; }
    ev.opts.forEach((o, i) => {
      const ok = !o.need || o.need(RUN);
      button(this, W / 2, 490 + i * 82, pw - 120, 66, o.t, () => this.choose(o), { color: 0x4a3424, enabled: ok, size: 20 });
    });
  }
  choose(o) {
    const R = this.runApi();
    const msg = o.fx(R);
    if (msg === null) return;     // waiting on a card pick
    this.finish(msg);
  }
  finish(msg) { RUN.event.result = msg || "Done."; if (RUN.hp <= 0) { RUN.hp = 1; } saveAll(); sfx(this, "confirm"); this.scene.restart(); }
  runApi() {
    const sc = this;
    return {
      get gold() { return RUN.gold; },
      heal: (n) => healRun(n),
      hurt: (n) => { RUN.hp = Math.max(1, RUN.hp - n); },
      maxHp: (n) => { RUN.maxHp = Math.max(10, RUN.maxHp + n); RUN.hp = Math.min(RUN.hp, RUN.maxHp); },
      addGold: (n) => { if (n > 0) addGold(n); else RUN.gold = Math.max(0, RUN.gold + n); },
      giveRelic: () => { const k = pick(relicPool(false)); if (!k) { addGold(60); return "60 gold"; } addRelic(k); return D.RELICS[k].name; },
      giveTonic: () => { const k = pick(Object.keys(D.TONICS)); if (RUN.tonics.length < RUN.maxTonics) RUN.tonics.push(k); return D.TONICS[k].name; },
      giveCard: (r) => { const id = pick(cardPool(r)); RUN.deck.push(mkCard(id)); return "You gained " + D.C[id].name + " (" + RARITY[r] + ")."; },
      addCurse: (id) => RUN.deck.push(mkCard(id)),
      upgradeRandom: (n) => { const l = shuffle(RUN.deck.filter(canUpgrade)).slice(0, n); l.forEach((c) => (c.up = true)); return l.length ? "Upgraded: " + l.map(cardName).join(", ") + "." : "Nothing happens."; },
      chooseRemove: () => openDeck(sc, RUN.deck, "Remove a Card", { hint: "Tap a card to wash it away", confirm: { title: "Wash this card away for good?", yes: "Remove" }, onPick: (k) => { const c = RUN.deck.splice(k, 1)[0]; sc.finish(cardName(c) + " is washed away."); } }),
    };
  }
}

// ------------------------------------------------------------------ end of run
class End extends Base {
  constructor() { super("End"); }
  build(d) {
    const W = this.W;
    if (!this.counted) {
      if (RUN && !RUN.over) { RUN.over = true; if (d.win) META.wins++; META.best = Math.max(META.best, RUN.stats.floors); saveAll(); }
    }
    bgImage(this, d.win ? "bg_camp" : "bg_crypt", 0.55);
    const h = D.HEROES[RUN.hero];
    if (d.win) {
      this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: -10, speedY: { min: 60, max: 160 }, lifespan: 5000, scale: { start: 0.6, end: 0.2 }, tint: [0xffd24a, 0xff8a4a, 0x9dff8a, 0x8ad0ff], blendMode: "ADD", frequency: 60 });
      fighter(this, h.sprite, W / 2, 560, 260);
      sfx(this, "level_up", 0.8);
    } else if (ART[h.sprite]) { const im = fighter(this, h.sprite, W / 2, 560, 260); this.tweens.killTweensOf(im); im.setAngle(-80).setTint(0x806868).setPosition(W / 2 - 60, 560); }
    else { const sp = this.add.sprite(W / 2, 470, h.sprite + "_death").setScale(1.1); sp.setFrame(5); }
    txt(this, W / 2, 96, d.win ? "THE EMBER PEAK IS CONQUERED!" : "YOU HAVE FALLEN", 46, d.win ? GOLD : "#ff7a6a", { title: true });
    txt(this, W / 2, 148, d.win ? h.name + " slew Cinderwing and lived to tell the tale." : h.name + " fell in " + D.ACTS[RUN.act].name + ".", 22, CREAM);
    const st = RUN.stats, mins = Math.round((Date.now() - st.start) / 60000);
    txt(this, W / 2, 600, "Stops visited " + st.floors + "    Foes slain " + st.kills + "    Cards played " + st.cards + "    Deck " + RUN.deck.length + " cards    " + mins + " min", 19, "#e8d0a0");
    button(this, W / 2 - 160, H - 56, 280, 62, "New Run", () => fadeTo(this, "HeroSelect"), { color: 0x8a3a1a });
    button(this, W / 2 + 160, H - 56, 280, 62, "Title Screen", () => fadeTo(this, "Title"), { color: 0x3a4a5a });
  }
}

// ------------------------------------------------------------------ start + responsive relayout
(function start() {
  computeView();
  const go = () => {
    window.__TR = new Phaser.Game({
      type: Phaser.AUTO, parent: "game", backgroundColor: "#0a0708",
      width: VIEW.w * ZOOM, height: H * ZOOM,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      render: { antialias: true, roundPixels: false },
      scene: [Boot, Title, HeroSelect, MapScene, Battle, Reward, Rest, Shop, EventScene, End, DeckView],
    });
  };
  const fonts = document.fonts ? Promise.all(["900 20px Cinzel", "700 20px Cinzel", "800 20px 'Alegreya Sans'", "500 20px 'Alegreya Sans'"].map((f) => document.fonts.load(f))) : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]).then(go);

  let timer = null;
  const relayout = () => {
    const g = window.__TR; if (!g) return;
    const ow = VIEW.w, oz = ZOOM;
    computeView();
    if (ow === VIEW.w && oz === ZOOM) return;
    g.scale.setGameSize(VIEW.w * ZOOM, H * ZOOM);
    const sm = g.scene;
    if (sm.isActive("DeckView")) { const dv = sm.getScene("DeckView"); sm.resume(dv.data0.parent); sm.stop("DeckView"); }
    for (const s of sm.getScenes(true)) if (s.scene.key !== "Boot") s.scene.restart(s.data0);
  };
  const queue = () => { clearTimeout(timer); timer = setTimeout(relayout, 80); setTimeout(relayout, 450); };
  window.addEventListener("resize", queue);
  window.addEventListener("orientationchange", queue);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", queue);
})();
