// Tiny Roguelike: The Ember Delve - battle scene
"use strict";
const STATUS_ORDER = ["might", "thorns", "powder", "parrot", "mark", "bleed", "exposed", "shaken", "regen", "rage"];
let GY = 404;                 // ground line for every fighter (set per backdrop)
const HAND_SIDE = 205;        // space kept clear left/right of the hand

function spriteMeta(scene, key) { return scene.cache.json.get("sprites")[key]; }

class Battle extends Base {
  constructor() { super("Battle"); }

  // ---------------------------------------------------------------- setup
  build(data) {
    const W = this.W, act = D.ACTS[RUN.act];
    this._ended = false; this._counted = false;
    if (!RUN.battle) this.setup(data);
    const S = (this.S = RUN.battle);
    const bg = bgImage(this, act.bg, 0);
    GY = bg.seamY !== undefined ? Math.round(clamp(bg.seamY + 62, 395, 428)) : 404;
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.75, 0.75).fillRect(0, H - 300, W, 300);
    music(this, true);
    this.bar = topBar(this, { music: true, onTonic: (i, k) => this.askTonic(i, k) });
    this.views = new Map();
    this.makeUnitView(S.P);
    S.enemies.forEach((e) => this.makeUnitView(e));
    this.buildHud();
    this.handViews = [];
    this.selected = null; this.press = null; this.dragging = null;
    S.hand.forEach((inst) => this.addHandView(inst, false));
    this.layoutHand(true);
    this.setupInput();
    this.refresh();
    if (S.phase === "start") { S.phase = "player"; this.introBanner(); this.time.delayedCall(S.kind === "boss" ? 1600 : 1050, () => this.startTurn()); }
    else if (S.phase === "enemy") this.time.delayedCall(300, () => this.enemyPhase(S.ei || 0));
    else if (S.phase === "won") this.time.delayedCall(300, () => this.win());
    else if (S.phase === "lost") this.time.delayedCall(300, () => this.lose());
  }
  setup(data) {
    const act = D.ACTS[RUN.act], kind = data.kind || "fight", col = data.col || 0;
    let ids;
    if (kind === "boss") ids = [act.boss[0]];
    else if (kind === "elite") ids = pick(act.elite);
    else ids = pick(col <= 1 ? act.easy : col <= 3 ? act.mid : act.hard);
    const h = D.HEROES[RUN.hero];
    const P = { id: "P", hero: true, key: h.sprite, name: h.name, hp: RUN.hp, maxHp: RUN.maxHp, guard: 0, powers: {} };
    const enemies = ids.map((k, i) => {
      const d = D.E[k];
      return { id: "E" + i, key: k, name: d.name, hp: 0, maxHp: 0, guard: 0, powers: {}, moves: d.moves, mi: -1, boss: !!d.boss, elite: !!d.elite, fly: !!d.fly, scale: d.scale, thorns: d.thorns || 0, dead: false, slot: i, n: ids.length };
    });
    enemies.forEach((e) => { const d = D.E[e.key]; e.maxHp = e.hp = ri(d.hp[0], d.hp[1]); });
    const draw = shuffle(RUN.deck.map((c) => Object.assign({}, c)));
    RUN.battle = { kind, col, turn: 0, energy: 0, draw, discard: [], exhaust: [], hand: [], P, enemies, played: 0, phase: "start", firstFree: hasRelic("feather") };
    // relics that act at the start of the fight
    if (hasRelic("whetstone")) P.might = 1;
    if (hasRelic("totem")) P.guard = 8;
    if (hasRelic("bracer")) P.thorns = 3;
    if (hasRelic("polly")) P.parrot = 1;
    enemies.forEach((e) => this.chooseIntent(e));
  }
  introBanner() {
    const S = this.S, W = this.W;
    const name = S.kind === "boss" ? S.enemies[0].name : S.kind === "elite" ? "Elite: " + S.enemies[0].name : "Battle!";
    if (S.kind === "boss") sfx(this, "boss", 0.7);
    const t = txt(this, W / 2, 230, name, S.kind === "fight" ? 46 : 40, S.kind === "fight" ? GOLD : "#ff8a6a", { title: true }).setDepth(800).setAlpha(0).setScale(1.4);
    this.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 300, ease: "Back.Out" });
    this.tweens.add({ targets: t, alpha: 0, delay: S.kind === "boss" ? 1100 : 600, duration: 300, onComplete: () => t.destroy() });
  }

  // ---------------------------------------------------------------- unit visuals
  // fighters stand on a stage at most 1750 wide, centred, so very wide screens don't push them to the edges
  stageX(f) { const SW = Math.min(this.W, 1750); return (this.W - SW) / 2 + SW * f; }
  enemyX(e) {
    const n = e.n;
    if (n === 1) return this.stageX(0.72);
    if (n === 2) return this.stageX(0.62 + e.slot * 0.2);
    return this.stageX(0.54 + e.slot * 0.155);
  }
  makeUnitView(u) {
    const art = !!ART[u.key];
    let bb, s;
    if (art) { const t = this.textures.get("art_" + u.key).getSourceImage(); bb = [0, 0, t.width, t.height]; s = artScale(this, u.key, u.hero ? 245 : clamp(215 * u.scale, 120, 320)); }
    else {
      bb = spriteMeta(this, u.key).bb;
      const size = Math.max(bb[2] - bb[0], (bb[3] - bb[1]) * 1.05);
      s = (u.hero ? 232 : clamp(200 * u.scale, 110, 310)) / size;
    }
    const x = u.hero ? this.stageX(0.2) : this.enemyX(u);
    const lift = u.fly ? 36 : 0;
    const v = { u, x, s, art, top: GY - lift - (bb[3] - bb[1]) * s, cont: this.add.container(x, GY) };
    v.shadow = this.add.ellipse(0, 2, Math.min(200, (bb[2] - bb[0]) * s * 0.72), 20, 0x000000, 0.5);
    if (art) {
      v.sprite = this.add.image(0, -lift, "art_" + u.key).setOrigin(0.5, 1).setScale(s);
      this.tweens.add({ targets: v.sprite, scaleY: s * 1.025, scaleX: s * 0.992, yoyo: true, repeat: -1, duration: 1100 + rnd() * 300, ease: "Sine.InOut" });
    } else {
      v.sprite = this.add.sprite(0, -lift, u.key + "_idle").setOrigin(0.5 + ((bb[0] + bb[2]) / 2 - 128) / 256, bb[3] / 256).setScale(s);
      v.sprite.play(u.key + "_idle"); v.sprite.anims.setProgress(rnd());
    }
    if (u.fly) this.tweens.add({ targets: v.sprite, y: -lift - 12, yoyo: true, repeat: -1, duration: 1300 + rnd() * 400, ease: "Sine.InOut" });
    v.cont.add([v.shadow, v.sprite]);
    // hp bar
    const bw = u.boss ? 210 : u.hero ? 170 : 140; v.bw = bw;
    v.bar = this.add.graphics(); v.cont.add(v.bar);
    v.hpT = txt(this, 0, 21, "", 15, "#ffffff"); v.cont.add(v.hpT);
    v.guardC = this.add.container(-bw / 2 - 4, 21); v.guardC.add(icon(this, 0, 0, "kw_guard", 34)); v.guardT = txt(this, 0, 1, "", 15, "#ffffff"); v.guardC.add(v.guardT); v.cont.add(v.guardC);
    v.stat = this.add.container(0, 50); v.cont.add(v.stat);
    infoTarget(this, v.guardC.setSize(36, 36), x - bw / 2 - 4, GY - 150, () => ["Guard " + u.guard, D.KW.guard.t]);
    // intent
    if (!u.hero) {
      v.intent = this.add.container(0, v.top - GY - 30); v.cont.add(v.intent);
      this.tweens.add({ targets: v.intent, y: v.intent.y - 6, yoyo: true, repeat: -1, duration: 900, ease: "Sine.InOut" });
    }
    // hit zone (for targeting and info)
    const zw = Math.max(110, (bb[2] - bb[0]) * s), zh = Math.max(120, GY - v.top + 40);
    v.zone = new Phaser.Geom.Rectangle(x - zw / 2, v.top - 20, zw, zh);
    v.glow = this.add.ellipse(0, 4, zw * 1.05, 34, 0xffd24a, 0).setBlendMode("ADD"); v.cont.addAt(v.glow, 0);
    if (u.dead) v.cont.setVisible(false);
    this.views.set(u.id, v);
    return v;
  }
  drawUnit(u) {
    const v = this.views.get(u.id); if (!v) return;
    const bw = v.bw, g = v.bar;
    g.clear();
    g.fillStyle(0x000000, 0.7).fillRoundedRect(-bw / 2 - 2, 12, bw + 4, 18, 6);
    const f = clamp(u.hp / u.maxHp, 0, 1);
    const col = u.guard > 0 ? 0x4aa8ff : u.hero ? 0x3ad060 : 0xd8322a;
    g.fillStyle(Phaser.Display.Color.IntegerToColor(col).darken(30).color, 1).fillRoundedRect(-bw / 2, 14, bw, 14, 5);
    if (f > 0) g.fillStyle(col, 1).fillRoundedRect(-bw / 2, 14, Math.max(8, bw * f), 14, 5);
    g.fillStyle(0xffffff, 0.25).fillRect(-bw / 2 + 4, 16, Math.max(0, bw * f - 8), 3);
    if (u.bleed > 0) g.fillStyle(0xff2030, 0.55).fillRect(-bw / 2 + bw * Math.max(0, (u.hp - u.bleed) / u.maxHp), 14, bw * Math.min(f, u.bleed / u.maxHp), 14);
    v.hpT.setText(Math.max(0, u.hp) + " / " + u.maxHp);
    v.guardC.setVisible(u.guard > 0); v.guardT.setText(String(u.guard));
    // statuses
    v.stat.removeAll(true);
    const list = STATUS_ORDER.filter((k) => (u[k] || 0) > 0).map((k) => [k, u[k]]);
    for (const [k, n] of Object.entries(u.powers || {})) if (n) list.push(["p_" + k, n]);
    list.forEach(([k, n], i) => {
      const x = (i - (list.length - 1) / 2) * 32;
      const key = k.startsWith("p_") ? POWER_ICON[k.slice(2)] : "kw_" + k;
      const im = icon(this, x, 0, key, 28);
      infoTarget(this, im, v.x + x, GY - 150, () => k.startsWith("p_") ? [POWER_NAME[k.slice(2)], POWER_TXT[k.slice(2)](n)] : [D.KW[k].n + " " + n, D.KW[k].t]);
      v.stat.add(im);
      if (!(k === "p_fortify" || k === "p_trained")) v.stat.add(txt(this, x + 10, 9, String(n), 13, "#ffffff"));
    });
    if (v.intent) this.drawIntent(u, v);
  }
  drawIntent(u, v) {
    v.intent.removeAll(true);
    if (u.dead || !u.intent) return;
    const m = u.intent, parts = [];
    if (m.a) parts.push([m.h > 1 ? "i_multi" : "i_attack", this.enemyDmg(u, m.a) + (m.h > 1 ? "x" + m.h : "")]);
    if (m.g) parts.push(["i_guard", ""]);
    if (m.m) parts.push(["i_buff", ""]);
    if (m.x || m.s || m.bl) parts.push(["i_debuff", ""]);
    if (m.add) parts.push(["i_curse", ""]);
    if (m.heal) parts.push(["i_heal", ""]);
    let x = -(parts.length - 1) * 22;
    parts.forEach(([k, n], i) => {
      const big = i === 0;
      const im = icon(this, x, 0, k, big ? 44 : 32);
      infoTarget(this, im, v.x, Math.max(60, v.top - 20), () => (this.selected ? null : [u.name, this.intentText(u)]), { w: 340 });
      v.intent.add(im);
      if (n) v.intent.add(txt(this, x + 2, 16, n, 20, "#ffffff", { title: true }));
      x += 44;
    });
  }
  intentText(u) {
    const m = u.intent; if (!m) return "";
    const s = [];
    if (m.a) s.push("Attack for " + this.enemyDmg(u, m.a) + (m.h > 1 ? " x" + m.h : ""));
    if (m.g) s.push("Gain " + m.g + " Guard");
    if (m.m) s.push("Gain " + m.m + " Might");
    if (m.x) s.push("Make you Exposed (" + m.x + ")");
    if (m.s) s.push("Make you Shaken (" + m.s + ")");
    if (m.add) s.push("Add a " + D.C[m.add].name + " card to your discard pile");
    if (m.heal) s.push("Heal " + m.heal + " HP");
    return "Intends to: " + s.join(", ") + ".";
  }
  unitInfo(u, hover) {
    const v = this.views.get(u.id), lines = [];
    if (!u.hero) lines.push(this.intentText(u));
    for (const k of STATUS_ORDER) if (u[k] > 0) lines.push(D.KW[k].n + " " + u[k] + ": " + D.KW[k].t);
    for (const [k, n] of Object.entries(u.powers || {})) if (n) lines.push(POWER_TXT[k](n));
    if (u.guard > 0) lines.push("Guard " + u.guard + ": " + D.KW.guard.t);
    showTip(this, v.x + (u.hero ? 1 : -1) * (v.bw / 2 + 200), Math.max(60, v.top), u.name + "  (" + u.hp + "/" + u.maxHp + ")", lines.join("\n") || "No special effects.", { w: 360, hover });
  }

  // ---------------------------------------------------------------- HUD: energy, piles, end turn
  buildHud() {
    const W = this.W;
    const orb = this.add.container(96, H - 172).setDepth(300);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.5).fillCircle(4, 6, 50);
    g.fillGradientStyle(0xffe680, 0xffb030, 0xc0400a, 0x701c04, 1).fillCircle(0, 0, 48);
    g.lineStyle(5, 0x2a1206, 1).strokeCircle(0, 0, 48); g.lineStyle(3, 0xffd98a, 1).strokeCircle(0, 0, 44);
    g.fillStyle(0xffffff, 0.35).fillEllipse(-14, -20, 34, 18);
    const ring = this.add.image(0, 0, "spark").setScale(4.6).setTint(0xffa040).setBlendMode("ADD").setAlpha(0.6);
    this.tweens.add({ targets: ring, alpha: 0.25, scale: 4.2, yoyo: true, repeat: -1, duration: 900 });
    this.energyT = txt(this, 0, 2, "", 36, "#ffffff", { title: true });
    orb.add([ring, g, this.energyT]);
    orb.setSize(100, 100).setInteractive().on("pointerup", () => showTip(this, 96, H - 300, "Energy", "Playing a card costs energy (the number in its corner). You get 3 energy at the start of each turn."));
    const pile = (x, label, ic, list, title) => {
      const c = this.add.container(x, H - 52).setDepth(300);
      const gg = this.add.graphics(); gg.fillStyle(0x000000, 0.55).fillRoundedRect(-38, -30, 76, 60, 12); gg.lineStyle(2, 0xc8a060, 1).strokeRoundedRect(-38, -30, 76, 60, 12);
      const t = txt(this, 14, 12, "", 20, "#ffffff", { title: true });
      c.add([gg, icon(this, -8, -2, ic, 44), t, txt(this, 0, -40, label, 14, "#d8c0a0")]);
      c.setSize(80, 64).setInteractive({ useHandCursor: true }).on("pointerup", () => { if (!this.busyUI()) openDeck(this, list(), title); });
      c.countT = t; return c;
    };
    this.drawPile = pile(58, "Draw", "deck", () => [...this.S.draw].sort((a, b) => (a.id > b.id ? 1 : -1)), "Draw Pile (random order)");
    this.discPile = pile(W - 58, "Discard", "discard", () => this.S.discard, "Discard Pile");
    this.exhT = txt(this, W - 58, H - 116, "", 14, "#b0a090").setDepth(300).setInteractive({ useHandCursor: true }).on("pointerup", () => openDeck(this, this.S.exhaust, "Gone (Fleeting & Powers)"));
    this.endBtn = button(this, W - 108, H - 172, 178, 64, "End Turn", () => this.endTurn(), { color: 0x2a6a3a, size: 24 }).setDepth(300);
    this.hint = txt(this, W / 2, H - CARD_H - 36, "", 20, GOLD, { title: true }).setDepth(400);
    this.kwPanel = this.add.container(0, 0).setDepth(600);
  }
  busyUI() { return this.S.phase !== "player" || !!this._tip; }
  refresh() {
    const S = this.S;
    RUN.hp = Math.max(0, S.P.hp); RUN.maxHp = S.P.maxHp;
    this.drawUnit(S.P); S.enemies.forEach((e) => this.drawUnit(e));
    this.energyT.setText(S.energy + "/" + this.maxEnergy());
    this.drawPile.countT.setText(String(S.draw.length)); this.discPile.countT.setText(String(S.discard.length));
    this.exhT.setText(S.exhaust.length ? S.exhaust.length + " gone" : "");
    this.endBtn.setEnabled(S.phase === "player");
    this.bar.refresh();
    for (const cv of this.handViews) this.refreshCard(cv);
  }
  maxEnergy() { return 3 + (hasRelic("crown") ? 1 : 0); }
  previewDmg(base) {
    const P = this.S.P; let d = base + (P.might || 0); if (P.shaken > 0) d = Math.floor(d * 0.75); return Math.max(0, d);
  }
  enemyDmg(e, base) { let d = base + (e.might || 0); if (e.shaken > 0) d = Math.floor(d * 0.75); if (this.S.P.exposed > 0) d = Math.floor(d * 1.5); return Math.max(0, d); }
  costOf(inst) { const c = D.C[inst.id]; if (c.unplayable) return 99; return this.S.firstFree ? 0 : cardCost(inst); }
  refreshCard(cv) {
    const S = this.S, inst = cv.inst, c = D.C[inst.id];
    cv.refresh((n) => String(this.previewDmg(n)), c.unplayable ? undefined : this.costOf(inst));
    const ok = S.phase === "player" && !c.unplayable && this.costOf(inst) <= S.energy;
    cv.list[1].setTint(ok ? 0xffffff : 0x8a8080); cv.list[0].setTint(ok ? 0xffffff : 0x8a8080);
    cv.playable = ok;
  }

  // ---------------------------------------------------------------- hand
  addHandView(inst, fromPile = true) {
    const cv = makeCard(this, inst, 58, H - 52);
    cv.setDepth(400 + this.handViews.length);
    if (fromPile) cv.setScale(0.25).setAlpha(0);
    cv.setInteractive({ useHandCursor: true });
    cv.on("pointerdown", (p) => { hideHover(this); if (this.S.phase !== "player" || this._tip) return; this.press = { cv, x: p.worldX, y: p.worldY }; });
    cardInfo(this, cv);
    this.handViews.push(cv);
    this.refreshCard(cv);
    return cv;
  }
  handSlots(n) {
    const avail = this.W - HAND_SIDE * 2, gap = 12;
    let step = CARD_W + gap;
    if (n > 1 && n * CARD_W + (n - 1) * gap > avail) step = (avail - CARD_W) / (n - 1);
    return Array.from({ length: n }, (_, i) => this.W / 2 + (i - (n - 1) / 2) * step);
  }
  // cards always keep the same gap between them; removing one slides the rest together
  layoutHand(instant) {
    const xs = this.handSlots(this.handViews.length);
    this.handViews.forEach((cv, i) => {
      if (cv === this.dragging) return;
      const sel = cv === this.selected;
      const tx = xs[i], ty = sel ? H - CARD_H * 0.66 - 24 : H - CARD_H / 2 - 10, sc = sel ? 1.42 : 1;
      cv.setDepth(sel ? 700 : 400 + i);
      this.tweens.killTweensOf(cv);
      if (instant) cv.setPosition(tx, ty).setScale(sc).setAlpha(1);
      else this.tweens.add({ targets: cv, x: tx, y: ty, scale: sc, alpha: 1, duration: 200, ease: "Cubic.Out" });
    });
  }
  select(cv) {
    this.selected = cv;
    this.layoutHand();
    this.kwPanel.removeAll(true); this.hint.setText("");
    if (!cv) { this.views.forEach((v) => v.glow.setFillStyle(0xffd24a, 0)); return; }
    sfx(this, "step", 0.4);
    const c = D.C[cv.inst.id];
    if (!cv.playable) this.hint.setText(c.unplayable ? "This card can't be played" : "Not enough energy");
    else if (c.tg === "enemy") this.hint.setText("Tap an enemy - or drag the card onto one");
    else this.hint.setText("Tap the card again to play it");
    this.hint.setY(84);
    this.views.forEach((v) => v.glow.setFillStyle(0xffd24a, c.tg === "enemy" && !v.u.hero && !v.u.dead && cv.playable ? 0.35 : 0));
    // keyword explanations next to the raised card
    const kws = c.kw || []; if (!kws.length) return;
    const pw = 270; let y = Math.round(H - CARD_H * 0.66 - 24 - CARD_H * 0.71); const x = cv.x + CARD_W * 0.71 + 10 + pw > this.W - 8 ? cv.x - CARD_W * 0.71 - 10 - pw : cv.x + CARD_W * 0.71 + 10;
    for (const k of kws) {
      const d = D.KW[k];
      const t = txt(this, 0, 0, d.t, 15, CREAM, { ox: 0, oy: 0, wrap: pw - 54, align: "left", stroke: false });
      const h = Math.max(52, t.height + 36);
      this.kwPanel.add(panelG(this, x, y, pw, h, { r: 10, lw: 2 }));
      this.kwPanel.add(icon(this, x + 24, y + 26, "kw_" + k, 30));
      this.kwPanel.add(txt(this, x + 46, y + 14, d.n, 16, GOLD, { title: true, ox: 0 }));
      t.setPosition(x + 46, y + 28); this.kwPanel.add(t);
      y += h + 6;
    }
  }
  hoverUnits(p) {
    let u = this.enemyAt(p.worldX, p.worldY);
    if (!u) { const pv = this.views.get("P"); if (pv && Phaser.Geom.Rectangle.Contains(pv.zone, p.worldX, p.worldY)) u = this.S.P; }
    if (u === this._hovU) return;
    if (this._hovU) hideHover(this);
    this._hovU = u;
    if (u && !this._tip) this.unitInfo(u, true);
  }
  enemyAt(x, y) {
    for (const e of this.S.enemies) { if (e.dead) continue; const v = this.views.get(e.id); if (Phaser.Geom.Rectangle.Contains(v.zone, x, y)) return e; }
    return null;
  }
  setupInput() {
    this.input.on("pointermove", (p) => {
      if (!this.press && !IS_TOUCH && !this.dragging) this.hoverUnits(p);
      if (!this.press || this.S.phase !== "player") return;
      const { cv } = this.press;
      if (!this.dragging && Phaser.Math.Distance.Between(p.worldX, p.worldY, this.press.x, this.press.y) > 14) {
        if (this._holdT) { this._holdT.remove(); this._holdT = null; }
        if (cv._held) return;
        this.dragging = cv; hideHover(this); if (this.selected !== cv) this.select(cv);
        this.tweens.killTweensOf(cv); cv.setScale(1.08).setDepth(800);
      }
      if (this.dragging) {
        cv.setPosition(p.worldX, p.worldY - 40);
        const c = D.C[cv.inst.id];
        if (c.tg === "enemy") { const e = this.enemyAt(p.worldX, p.worldY); this.views.forEach((v) => v.glow.setFillStyle(0xffd24a, !v.u.hero && !v.u.dead ? (v.u === e ? 0.9 : 0.3) : 0)); }
      }
    });
    this.input.on("pointerup", (p) => {
      const S = this.S;
      if (S.phase !== "player") { this.press = null; this.dragging = null; return; }
      const press = this.press; this.press = null;
      if (press && press.cv._held) { press.cv._held = false; return; }
      if (this.dragging) {
        const cv = this.dragging; this.dragging = null;
        const c = D.C[cv.inst.id];
        if (c.tg === "enemy") { const e = this.enemyAt(p.worldX, p.worldY); if (e && this.tryPlay(cv, e)) return; }
        else if (p.worldY < H - CARD_H - 30 && this.tryPlay(cv, null)) return;
        this.layoutHand(); return;
      }
      if (press) {
        const cv = press.cv, c = D.C[cv.inst.id];
        if (this.selected === cv) { if (c.tg !== "enemy") { if (!this.tryPlay(cv, null)) this.select(null); } else this.select(null); }
        else this.select(cv);
        return;
      }
      // tap on the battlefield
      const e = this.enemyAt(p.worldX, p.worldY);
      if (this.selected && D.C[this.selected.inst.id].tg === "enemy" && e) { this.tryPlay(this.selected, e); return; }
      if (this.selected) { this.select(null); return; }
      if (this._tip) return;
      if (e) { this.unitInfo(e); return; }
      const pv = this.views.get("P"); if (Phaser.Geom.Rectangle.Contains(pv.zone, p.worldX, p.worldY)) this.unitInfo(S.P);
    });
  }

  // ---------------------------------------------------------------- card api used by data.js effects
  get api() {
    const sc = this, S = this.S;
    return {
      get P() { return S.P; },
      attack: (t, dmg, hits = 1) => { for (let i = 0; i < hits; i++) { let tt = t && !t.dead ? t : sc.randomEnemy(); if (!tt) return; sc.hit(S.P, tt, dmg, false, i * 120); } },
      attackAll: (dmg, hits = 1, raw = false) => { for (let i = 0; i < hits; i++) for (const e of sc.living()) sc.hit(S.P, e, dmg, raw, i * 140); },
      guard: (n) => sc.gainGuard(S.P, n),
      apply: (t, k, n) => sc.applyStatus(t, k, n),
      applyAll: (k, n) => sc.living().forEach((e) => sc.applyStatus(e, k, n)),
      draw: (n) => sc.drawCards(n),
      energy: (n) => { S.energy += n; sc.floatText(S.P, "+" + n + " Energy", "#ffd24a"); },
      loseHP: (n) => sc.loseHP(S.P, n),
      heal: (n) => sc.healUnit(S.P, n),
      addPower: (k, n) => { S.P.powers[k] = k === "fortify" || k === "trained" ? 1 : (S.P.powers[k] || 0) + n; sc.floatText(S.P, POWER_NAME[k], "#ffd24a"); },
      living: () => sc.living(),
      randomEnemy: () => sc.randomEnemy(),
      combo: () => S.played >= 2,
      gold: (n) => { const g = addGold(n); sc.floatText(S.P, "+" + g + " gold", GOLD); sfx(sc, "coin", 0.5); },
      goldNow: () => RUN.gold,
      addCard: (id) => { S.discard.push(mkCard(id)); },
    };
  }
  living() { return this.S.enemies.filter((e) => !e.dead); }
  randomEnemy() { const l = this.living(); return l.length ? pick(l) : null; }

  // ---------------------------------------------------------------- combat maths
  hit(src, tgt, base, raw, delay = 0) {
    if (!tgt || tgt.dead || tgt.hp <= 0) return 0;
    let d = base + (raw ? 0 : src.might || 0);
    if (src.shaken > 0) d = Math.floor(d * 0.75);
    if (tgt.exposed > 0) d = Math.floor(d * 1.5);
    let marked = 0;
    if (src.hero && tgt.mark > 0) { marked = tgt.mark; d += tgt.mark; tgt.mark = 0; }
    d = Math.max(0, d);
    const blocked = Math.min(tgt.guard, d); tgt.guard -= blocked;
    let loss = d - blocked;
    const bleed = tgt.bleed > 0 ? tgt.bleed : 0;
    tgt.hp -= loss + bleed;
    // thorns hurt the attacker
    if (tgt.thorns > 0 && src !== tgt && !src.dead) this.time.delayedCall(delay + 120, () => this.directDamage(src, tgt.thorns, "#9aff7a"));
    if (tgt.hero && src !== tgt && tgt.powers.caltrops) src.bleed = (src.bleed || 0) + tgt.powers.caltrops;
    const v = this.views.get(tgt.id);
    this.time.delayedCall(delay, () => {
      if (blocked && !loss) { this.floatText(tgt, "Blocked", "#8ad0ff"); sfx(this, "land", 0.5); }
      else { this.floatNum(tgt, loss, d >= 15); sfx(this, d >= 15 ? "impact" : "hit", 0.55); }
      if (bleed) this.time.delayedCall(90, () => this.floatNum(tgt, bleed, false, "#ff3a4a"));
      if (marked) this.floatText(tgt, "Marked! +" + marked, "#ffa030");
      this.hurtAnim(tgt, d >= 15);
      this.sparks(v.x, (v.top + GY) / 2, tgt.hero ? 0xff6a4a : 0xffd27a);
      this.drawUnit(tgt);
    });
    if (tgt.hp <= 0) this.onDeath(tgt, delay);
    return loss;
  }
  directDamage(u, n, col = "#ffb0b0") {
    if (u.dead || u.hp <= 0) return;
    const blocked = Math.min(u.guard, n); u.guard -= blocked; u.hp -= n - blocked;
    this.floatNum(u, n - blocked, false, col); this.hurtAnim(u, false); this.drawUnit(u);
    if (u.hp <= 0) this.onDeath(u, 0);
    this.refresh();
  }
  loseHP(u, n) { u.hp -= n; this.floatNum(u, n, false, "#ff6a6a"); this.drawUnit(u); if (u.hp <= 0) this.onDeath(u, 0); }
  healUnit(u, n) { const b = u.hp; u.hp = Math.min(u.maxHp, u.hp + n); if (u.hp > b) { this.floatText(u, "+" + (u.hp - b), "#7dff8a"); sfx(this, "revive", 0.35); } this.drawUnit(u); }
  gainGuard(u, n) {
    if (n <= 0) return;
    u.guard += n; this.floatText(u, "+" + n + " Guard", "#8ad0ff"); sfx(this, "land", 0.45);
    const v = this.views.get(u.id); this.tweens.add({ targets: v.guardC, scale: 1.4, yoyo: true, duration: 140 });
    if (u.hero && u.powers.unholy) { const e = this.randomEnemy(); if (e) this.time.delayedCall(160, () => this.directDamage(e, u.powers.unholy, "#c0a0ff")); }
    this.drawUnit(u);
  }
  applyStatus(u, k, n) {
    if (!u || u.dead || !n) return;
    u[k] = (u[k] || 0) + n;
    const good = ["might", "thorns", "powder", "parrot", "regen", "rage"].includes(k);
    this.floatText(u, (n > 0 ? "+" : "") + n + " " + D.KW[k].n, good ? "#ffd24a" : "#d090ff");
    this.drawUnit(u);
  }
  onDeath(u, delay) {
    if (u.dying) return; u.dying = true;
    if (u.hero) {
      if (hasRelic("phylactery") && !RUN.phyUsed) {
        RUN.phyUsed = true; u.hp = Math.ceil(u.maxHp * 0.3); u.dying = false;
        this.time.delayedCall(delay + 300, () => { toast(this, "The Phylactery pulls you back from death!", "#9dff8a"); sfx(this, "revive", 0.8); this.bar.flashRelic("phylactery"); this.drawUnit(u); this.refresh(); });
        return;
      }
      this.S.phase = "lost";
      this.time.delayedCall(delay + 200, () => this.lose());
      return;
    }
    u.dead = true; RUN.stats.kills++;
    const v = this.views.get(u.id);
    this.time.delayedCall(delay + 120, () => {
      sfx(this, u.boss || u.elite ? "big_kill" : "kill", 0.6);
      v.intent && v.intent.removeAll(true);
      if (v.art) this.tweens.add({ targets: v.sprite, angle: 75, y: v.sprite.y + 10, duration: 450, ease: "Quad.In" });
      else { v.sprite.stop(); v.sprite.play(u.key + "_death"); }
      this.tweens.add({ targets: [v.bar, v.hpT, v.guardC, v.stat, v.shadow], alpha: 0, duration: 300 });
      this.tweens.add({ targets: v.sprite, alpha: 0, delay: 650, duration: 450 });
      this.sparks(v.x, (v.top + GY) / 2, 0xffffff, 26);
      v.glow.setFillStyle(0xffd24a, 0);
    });
    if (this.living().length === 0 && this.S.phase !== "lost") { this.S.phase = "won"; this.time.delayedCall(delay + 1100, () => this.win()); }
  }

  // ---------------------------------------------------------------- animation helpers
  floatNum(u, n, big, col = "#ffffff") {
    const v = this.views.get(u.id);
    const t = txt(this, v.x + (rnd() - 0.5) * 50, v.top + 30, String(n), big ? 54 : 40, col, { title: true }).setDepth(850);
    t.setStroke("#2a0606", 8);
    this.tweens.add({ targets: t, y: t.y - 70, duration: 800, ease: "Cubic.Out" });
    this.tweens.add({ targets: t, alpha: 0, delay: 500, duration: 400, onComplete: () => t.destroy() });
    if (big) this.cameras.main.shake(160, 0.006);
  }
  floatText(u, s, col) {
    const v = this.views.get(u.id);
    const t = txt(this, v.x, v.top + 10, s, 22, col, { title: true }).setDepth(840);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: { from: 1, to: 0 }, delay: 300, duration: 900, onComplete: () => t.destroy() });
  }
  sparks(x, y, tint, n = 14) {
    const e = this.add.particles(x, y, "spark", { speed: { min: 120, max: 360 }, lifespan: 420, scale: { start: 0.7, end: 0 }, tint, blendMode: "ADD", emitting: false }).setDepth(830);
    e.explode(n); this.time.delayedCall(600, () => e.destroy());
  }
  hurtAnim(u) {
    const v = this.views.get(u.id); if (u.dead && u.hp <= 0 && !u.hero) return;
    v.sprite.setTintFill(0xffffff); this.time.delayedCall(70, () => v.sprite.clearTint());
    const k = u.key + "_hit";
    if (v.art) this.tweens.add({ targets: v.sprite, angle: u.hero ? -6 : 6, yoyo: true, duration: 90 });
    else if (this.anims.exists(k)) { v.sprite.play(k); v.sprite.once("animationcomplete", () => { if (!u.dead) v.sprite.play(u.key + "_idle"); }); }
    const dir = u.hero ? -1 : 1;
    this.tweens.add({ targets: v.cont, x: v.x + 16 * dir, yoyo: true, duration: 70 });
  }
  attackAnim(u, cb) {
    const v = this.views.get(u.id), dir = u.hero ? 1 : -1;
    if (v.art) this.tweens.add({ targets: v.sprite, angle: 9 * dir, duration: 130, yoyo: true, hold: 120, ease: "Quad.Out" });
    else { v.sprite.play(u.key + "_attack"); v.sprite.once("animationcomplete", () => { if (!u.dead) v.sprite.play(u.key + "_idle"); }); }
    this.tweens.add({ targets: v.cont, x: v.x + 70 * dir, duration: 150, ease: "Quad.Out", yoyo: true, hold: 120 });
    this.time.delayedCall(180, cb);
  }

  // ---------------------------------------------------------------- turn flow
  drawCards(n) {
    const S = this.S;
    let i = 0;
    for (; i < n; i++) {
      if (!S.draw.length) { if (!S.discard.length) break; S.draw = shuffle(S.discard); S.discard = []; this.floatText(S.P, "Reshuffle", "#d8c0a0"); }
      if (S.hand.length >= 10) { this.floatText(S.P, "Hand full", "#ff9a7a"); break; }
      const inst = S.draw.pop(); S.hand.push(inst);
      const cv = this.addHandView(inst, true);
      cv.setPosition(58, H - 52);
    }
    if (i) sfx(this, "dash", 0.25);
    this.layoutHand(); this.refresh();
  }
  startTurn() {
    const S = this.S, P = S.P;
    if (S.phase === "won" || S.phase === "lost") return;
    S.phase = "player"; S.turn++; S.played = 0;
    if (!P.powers.fortify) P.guard = 0;
    S.energy = this.maxEnergy() + (hasRelic("drum") && S.turn % 3 === 0 ? 1 : 0) + (hasRelic("lantern") && S.turn === 1 ? 1 : 0);
    if (P.powers.hymn) this.applyStatus(P, "might", P.powers.hymn);
    if (hasRelic("ember")) { const e = this.randomEnemy(); if (e) { this.bar.flashRelic("ember"); this.time.delayedCall(250, () => this.directDamage(e, 3, "#ffb050")); } }
    const n = 5 + (hasRelic("hourglass") ? 1 : 0) + (hasRelic("eye") ? 2 : 0) + (hasRelic("smokepouch") && S.turn === 1 ? 2 : 0);
    const turnT = txt(this, this.W / 2, 240, "Your Turn", 40, GOLD, { title: true }).setDepth(800).setAlpha(0);
    this.tweens.add({ targets: turnT, alpha: 1, yoyo: true, hold: 350, duration: 220, onComplete: () => turnT.destroy() });
    let k = 0;
    const one = () => { if (k++ < n && S.phase === "player") { this.drawCards(1); this.time.delayedCall(90, one); } else this.refresh(); };
    one();
  }
  tryPlay(cv, target) {
    const S = this.S, inst = cv.inst, c = D.C[inst.id];
    if (S.phase !== "player") return false;
    if (c.unplayable) { toast(this, "Can't be played", "#ff9a7a", H - 330); return false; }
    const cost = this.costOf(inst);
    if (cost > S.energy) { toast(this, "Not enough energy", "#ff9a7a", H - 330); this.tweens.add({ targets: this.energyT, scale: 1.5, yoyo: true, duration: 120 }); return false; }
    if (c.tg === "enemy" && (!target || target.dead)) return false;
    S.energy -= cost; S.firstFree = false;
    const idx = S.hand.indexOf(inst); S.hand.splice(idx, 1);
    this.handViews.splice(this.handViews.indexOf(cv), 1);
    this.selected = null; this.select(null);
    const vals = cardVals(inst);
    const doFx = () => {
      c.fx(this.api, vals, target);
      if (c.t === "attack" && S.P.powers.razor) this.api.applyAll("bleed", S.P.powers.razor);
      S.played++; RUN.stats.cards++;
      this.refresh();
    };
    if (c.t === "attack") this.attackAnim(S.P, doFx); else { sfx(this, c.t === "power" ? "level_up" : "confirm", 0.45); doFx(); }
    // card flies off
    const dest = c.t === "power" || c.fleeting ? "exhaust" : "discard";
    S[dest].push(inst);
    this.tweens.killTweensOf(cv);
    const tv = target ? this.views.get(target.id) : null;
    this.tweens.add({ targets: cv, x: tv ? tv.x : this.W / 2, y: tv ? (tv.top + GY) / 2 : H * 0.42, scale: 0.75, duration: 160, ease: "Cubic.Out", onComplete: () => {
      this.tweens.add({ targets: cv, x: dest === "discard" ? this.W - 58 : this.W / 2, y: dest === "discard" ? H - 52 : H * 0.3, scale: 0.15, alpha: 0, angle: 20, delay: 60, duration: 260, onComplete: () => cv.destroy() });
    } });
    this.layoutHand(); this.refresh();
    return true;
  }
  endTurn() {
    const S = this.S, P = S.P;
    if (S.phase !== "player") return;
    this.select(null);
    S.phase = "enemy"; S.ei = 0;
    // cards left in hand
    const keep = [];
    for (const inst of S.hand) {
      const c = D.C[inst.id];
      if (c.endHurt) this.directDamage(P, c.endHurt, "#a0ff60");
      if (c.endFleeting) S.exhaust.push(inst); else S.discard.push(inst);
    }
    S.hand = keep;
    this.handViews.forEach((cv, i) => { this.tweens.killTweensOf(cv); this.tweens.add({ targets: cv, x: this.W - 58, y: H - 52, scale: 0.15, alpha: 0, delay: i * 30, duration: 240, onComplete: () => cv.destroy() }); });
    this.handViews = [];
    this.refresh();
    if (S.phase !== "enemy") return;
    // Polly pecks
    let wait = 300;
    if (P.parrot > 0) {
      const times = P.powers.trained ? 2 : 1;
      for (let i = 0; i < times; i++) this.time.delayedCall(wait + i * 380, () => { const e = this.randomEnemy(); if (e && S.phase === "enemy") { sfx(this, "shoot", 0.4); this.hit(P, e, 3 * P.parrot, true); this.refresh(); } });
      wait += times * 380 + 200;
    }
    this.time.delayedCall(wait, () => this.enemyPhase(0));
  }
  enemyPhase(i) {
    const S = this.S;
    if (S.phase !== "enemy") return;
    S.ei = i;
    if (i >= S.enemies.length) return this.endRound();
    const e = S.enemies[i];
    if (e.dead) return this.enemyPhase(i + 1);
    e.guard = 0;
    if (e.regen > 0) this.healUnit(e, e.regen);
    const m = e.intent || {};
    const after = () => {
      if (m.g) this.gainGuard(e, m.g);
      if (m.m) this.applyStatus(e, "might", m.m);
      if (m.x) this.applyStatus(S.P, "exposed", m.x);
      if (m.s) this.applyStatus(S.P, "shaken", m.s);
      if (m.bl) this.applyStatus(S.P, "bleed", m.bl);
      if (m.heal) this.healUnit(e, m.heal);
      if (m.add) { S.discard.push(mkCard(m.add)); this.floatText(S.P, "+1 " + D.C[m.add].name, "#a0ff60"); }
      if (e.rage) this.applyStatus(e, "might", e.rage);
      this.chooseIntent(e);
      this.refresh();
      this.time.delayedCall(m.a ? 520 : 420, () => this.enemyPhase(i + 1));
    };
    if (m.a) {
      const hits = m.h || 1;
      this.attackAnim(e, () => {
        for (let h = 0; h < hits; h++) this.time.delayedCall(h * 170, () => { if (S.phase === "enemy" || S.phase === "lost") { if (!e.dead && S.phase !== "lost") this.hit(e, S.P, m.a, false); this.refresh(); } });
        this.time.delayedCall(hits * 170 + 60, () => { if (S.phase === "enemy") after(); });
      });
    } else { const v = this.views.get(e.id); this.tweens.add({ targets: v.cont, scaleY: 1.07, yoyo: true, duration: 160 }); this.time.delayedCall(200, after); }
  }
  endRound() {
    const S = this.S;
    for (const u of [S.P, ...S.enemies]) {
      if (u.dead) continue;
      for (const k of ["exposed", "shaken", "bleed", "regen"]) if (u[k] > 0) u[k]--;
    }
    this.refresh();
    this.startTurn();
  }
  chooseIntent(e) {
    const n = e.moves.length;
    if (e.boss) e.mi = (e.mi + 1) % n;
    else if (e.mi < 0) e.mi = Math.floor(rnd() * n);
    else { let j = Math.floor(rnd() * (n - 1)); if (j >= e.mi) j++; e.mi = j; }
    e.intent = e.moves[e.mi];
  }

  // ---------------------------------------------------------------- tonics
  askTonic(i, k) {
    if (this.S.phase !== "player") return;
    const t = D.TONICS[k];
    confirmBox(this, t.name, t.txt, () => {
      RUN.tonics.splice(i, 1);
      sfx(this, "gem", 0.5);
      t.fx(this.api);
      this.refresh();
    }, { yes: "Drink", no: "Keep" });
  }

  // ---------------------------------------------------------------- end of battle
  win() {
    const S = this.S;
    if (this._ended) return; this._ended = true;
    RUN.hp = Math.max(1, S.P.hp);
    if (hasRelic("herbs")) healRun(6);
    const kind = S.kind;
    RUN.battle = null; RUN.pending = null;
    music(this, false);
    toast(this, "Victory!", GOLD, 240);
    this.time.delayedCall(900, () => {
      if (kind === "boss" && RUN.act === 2) { fadeTo(this, "End", { win: true }); return; }
      saveAll(); fadeTo(this, "Reward", { kind });
    });
  }
  lose() {
    if (this._ended) return; this._ended = true;
    const v = this.views.get("P");
    sfx(this, "downed", 0.8); music(this, false);
    if (v.art) { this.tweens.killTweensOf(v.sprite); this.tweens.add({ targets: v.sprite, angle: -85, alpha: 0.7, duration: 600, ease: "Bounce.Out" }); v.sprite.setTint(0x806868); }
    else v.sprite.play(this.S.P.key + "_death");
    this.cameras.main.shake(300, 0.01);
    RUN.hp = 0; RUN.battle = null;
    this.time.delayedCall(1600, () => fadeTo(this, "End", { win: false }));
  }
}
const POWER_ICON = { hymn: "kw_might", fortify: "kw_fortify", unholy: "kw_guard", caltrops: "kw_bleed", trained: "kw_parrot", razor: "kw_bleed" };
const POWER_NAME = { hymn: "Battle Hymn", fortify: "Fortify", unholy: "Unholy Resolve", caltrops: "Caltrops", trained: "Trained Parrot", razor: "Razor Wind" };
const POWER_TXT = {
  hymn: (n) => "Battle Hymn: gain " + n + " Might at the start of each turn.",
  fortify: () => "Fortify: your Guard doesn't wear off between turns.",
  unholy: (n) => "Unholy Resolve: gaining Guard deals " + n + " damage to a random enemy.",
  caltrops: (n) => "Caltrops: enemies that attack you gain " + n + " Bleed.",
  trained: () => "Trained Parrot: Polly pecks twice each turn.",
  razor: (n) => "Razor Wind: your attacks apply " + n + " Bleed to ALL enemies.",
};
