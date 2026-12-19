// Tiny Roguelike: The Ember Delve - core: layout, helpers, card rendering, run state, title / hero select / map scenes.
"use strict";
const D = window.TRData;
const H = 720;
const VIEW = { w: 1280, h: H };
let ZOOM = 1.5;
const FONT_T = "'New Rocker', Georgia, serif";     // titles, card names, headings, buttons
const FONT_B = "Alegreya, Georgia, serif";            // card text, pop-up text, labels
const FONT_N = /[?&]num=rocker\b/.test(location.search) ? FONT_T : "'Lilita One', system-ui, sans-serif";   // costs, energy, big numbers
const T_W = "normal", B_W = "bold";
const GOLD = "#ffd98a", CREAM = "#f3e3c0";
const SAVE_KEY = "tiny-roguelike-ember-v1";
const CARD_W = 168, CARD_H = 236;

function computeView() {
  const el = document.getElementById("game");
  const cw = el.clientWidth || innerWidth, ch = el.clientHeight || innerHeight;
  const asp = cw / Math.max(1, ch);
  VIEW.w = Math.round(Math.max(1060, Math.min(2200, H * asp)));
  const dpr = window.devicePixelRatio || 1;
  ZOOM = Math.max(1, Math.min(2, Math.round(((Math.min(ch, cw / (VIEW.w / H)) * dpr) / H) * 4) / 4));
}

// ------------------------------------------------------------------ random
let RNG_SEED = (Date.now() % 2147483646) + 1;
const rnd = () => Math.random();
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ persistence
const STORE = {
  load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } },
  save(o) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) {} },
};
const META = Object.assign({ runs: 0, wins: 0, best: 0, mute: false }, STORE.load().meta || {});
let RUN = null;
function saveAll() { STORE.save({ meta: META, run: RUN && !RUN.over ? Object.assign({}, RUN, { battle: null }) : null }); }
function loadRun() { const s = STORE.load(); return s.run || null; }

// ------------------------------------------------------------------ card helpers
let UID = 1;
const mkCard = (id, up = false) => ({ id, up, uid: UID++ });
function cardVals(inst) { const c = D.C[inst.id]; return inst.up ? Object.assign({}, c.v, c.up) : Object.assign({}, c.v); }
function cardCost(inst) { const c = D.C[inst.id]; if (inst.up && c.up && c.up.cost !== undefined) return c.up.cost; return c.cost; }
function cardName(inst) { return D.C[inst.id].name + (inst.up ? "+" : ""); }
function canUpgrade(inst) { const c = D.C[inst.id]; return !inst.up && c.t !== "curse" && Object.keys(c.up || {}).length > 0; }
function cardText(inst, dmgFn) {
  const v = cardVals(inst);
  return D.C[inst.id].txt.replace(/\{(\w+)\}/g, (m, k) => {
    if (k.startsWith("dmg") && dmgFn) return dmgFn(v[k]);
    return v[k] !== undefined ? v[k] : m;
  });
}
const RARITY = ["Common", "Rare", "Mythic"];
const RIM = [["#b49a74", "#5a4630"], ["#9cc8ff", "#2a4a8a"], ["#ffe08a", "#a0620a"]];
const BODY = { knight: ["#1d3b36", "#3d7a6a"], ninja: ["#271646", "#5c3aa0"], pirate: ["#10304c", "#2f6c9c"], shared: ["#3a2512", "#8a5a26"], curse: ["#16200e", "#3e5a22"] };

function frameKey(c) { return "frame_" + (c.t === "curse" ? "curse" : c.hero || "shared") + "_" + c.t + "_" + c.r; }
function ensureFrame(scene, c) {
  const key = frameKey(c);
  if (scene.textures.exists(key)) return key;
  const S = 2, w = CARD_W * S, h = CARD_H * S;
  const tex = scene.textures.createCanvas(key, w, h), ctx = tex.getContext();
  const rim = RIM[c.r] || RIM[0], body = BODY[c.t === "curse" ? "curse" : c.hero || "shared"];
  const rr = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath(); };
  // shadow + rim
  ctx.fillStyle = "rgba(0,0,0,0.5)"; rr(6, 10, w - 10, h - 12, 26); ctx.fill();
  let g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, rim[0]); g.addColorStop(0.5, rim[1]); g.addColorStop(1, rim[0]);
  ctx.fillStyle = g; rr(2, 2, w - 8, h - 10, 24); ctx.fill();
  ctx.strokeStyle = "#140c08"; ctx.lineWidth = 4; ctx.stroke();
  // body
  g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, body[1]); g.addColorStop(1, body[0]);
  ctx.fillStyle = g; rr(12, 12, w - 28, h - 30, 18); ctx.fill();
  // filigree dots
  ctx.fillStyle = "rgba(255,255,255,0.08)"; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc(20 + Math.random() * (w - 40), 20 + Math.random() * (h - 40), 1 + Math.random() * 3, 0, 7); ctx.fill(); }
  // art window, shape by type
  const ax = 22, ay = 58, aw = w - 52, ah = 200;
  ctx.save(); ctx.strokeStyle = rim[0]; ctx.lineWidth = 6;
  if (c.t === "attack") { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + aw, ay); ctx.lineTo(ax + aw, ay + ah - 26); ctx.lineTo(ax + aw / 2, ay + ah + 6); ctx.lineTo(ax, ay + ah - 26); ctx.closePath(); }
  else if (c.t === "power") { ctx.beginPath(); ctx.moveTo(ax, ay + ah); ctx.lineTo(ax, ay + 60); ctx.quadraticCurveTo(ax, ay - 8, ax + aw / 2, ay - 8); ctx.quadraticCurveTo(ax + aw, ay - 8, ax + aw, ay + 60); ctx.lineTo(ax + aw, ay + ah); ctx.closePath(); }
  else rr(ax, ay, aw, ah, 14);
  ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = "#000"; ctx.fill(); ctx.globalCompositeOperation = "source-over";
  ctx.lineWidth = 10; ctx.strokeStyle = "#140c08"; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = rim[0]; ctx.stroke(); ctx.restore();
  // name banner
  g = ctx.createLinearGradient(0, 14, 0, 58); g.addColorStop(0, "#3a2a1c"); g.addColorStop(1, "#1a110b");
  ctx.fillStyle = g; rr(58, 14, w - 86, 42, 10); ctx.fill(); ctx.strokeStyle = rim[0]; ctx.lineWidth = 3; ctx.stroke();
  // text box (parchment)
  const ty = 286;
  g = ctx.createLinearGradient(0, ty, 0, h - 24); g.addColorStop(0, "#efe0bf"); g.addColorStop(1, "#cdb68c");
  ctx.fillStyle = g; rr(24, ty, w - 56, h - ty - 30, 12); ctx.fill(); ctx.strokeStyle = "#5a4024"; ctx.lineWidth = 3; ctx.stroke();
  // type plate
  ctx.fillStyle = "#1a110b"; rr(w / 2 - 70, ty - 22, 140, 32, 10); ctx.fill(); ctx.strokeStyle = rim[0]; ctx.lineWidth = 3; ctx.stroke();
  // cost gem
  if (!c.unplayable) {
    g = ctx.createRadialGradient(36, 34, 4, 40, 40, 34); g.addColorStop(0, "#fff3b0"); g.addColorStop(0.45, "#ffae2a"); g.addColorStop(1, "#9a3a06");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(40, 40, 32, 0, 7); ctx.fill(); ctx.strokeStyle = "#140c08"; ctx.lineWidth = 5; ctx.stroke();
  }
  if (c.r === 2) { ctx.strokeStyle = "rgba(255,220,120,0.9)"; ctx.lineWidth = 3; rr(6, 6, w - 16, h - 18, 22); ctx.stroke(); }
  tex.refresh();
  return key;
}

// builds a card container (origin at centre). opts.battle enables live damage numbers
function makeCard(scene, inst, x = 0, y = 0, opts = {}) {
  const c = D.C[inst.id];
  const cont = scene.add.container(x, y);
  const fr = scene.add.image(0, 0, ensureFrame(scene, c)).setScale(0.5);
  const art = scene.add.image(-2, -39, "cardart", inst.id).setDisplaySize(146, 110);   // shows through the frame's window
  const R = ZOOM * 1.6;
  const name = scene.add.text(8, -100, cardName(inst), { fontFamily: FONT_T, fontStyle: T_W, fontSize: "14px", color: inst.up ? "#9dff8a" : CREAM, resolution: R }).setOrigin(0.5);
  if (name.width > 114) name.setScale(114 / name.width);
  const type = scene.add.text(-2, 22, c.t === "curse" ? "Curse" : (RARITY[c.r] + " " + c.t[0].toUpperCase() + c.t.slice(1)), { fontFamily: FONT_B, fontStyle: B_W, fontSize: "11px", color: RIM[c.r][0], resolution: R }).setOrigin(0.5);
  const body = scene.add.text(-2, 66, "", { fontFamily: FONT_B, fontStyle: B_W, fontSize: "14px", color: "#2a1a0c", align: "center", wordWrap: { width: CARD_W - 36 }, lineSpacing: -3, resolution: R }).setOrigin(0.5);
  const cost = scene.add.text(-64, -98, "", { fontFamily: FONT_N, fontStyle: "normal", fontSize: "24px", color: "#ffffff", stroke: "#3a1400", strokeThickness: 4, resolution: R }).setOrigin(0.5);
  cont.add([art, fr, name, type, body, cost]);
  cont.setSize(CARD_W, CARD_H);
  cont.inst = inst; cont.parts = { body, cost, name, fr, art };
  cont.refresh = (dmgFn, costNow) => {
    body.setText(cardText(inst, dmgFn));
    const fit = 70; body.setScale(1); if (body.height > fit) body.setScale(Math.max(0.72, fit / body.height));
    const cc = costNow !== undefined ? costNow : cardCost(inst);
    cost.setText(c.unplayable ? "" : String(cc));
    cost.setColor(costNow !== undefined && costNow < cardCost(inst) ? "#9dff8a" : "#ffffff");
  };
  cont.refresh(opts.dmgFn);
  return cont;
}

// ------------------------------------------------------------------ UI helpers
function txt(scene, x, y, s, size, color = CREAM, o = {}) {
  const t = scene.add.text(x, y, s, Object.assign({ fontFamily: o.num ? FONT_N : o.title ? FONT_T : FONT_B, fontStyle: o.num ? "normal" : o.title ? T_W : B_W, fontSize: size + "px", color,
    stroke: o.stroke === false ? undefined : "#120a06", strokeThickness: o.stroke === false ? 0 : Math.max(2, Math.round(size / 6)), align: o.align || "center",
    resolution: ZOOM * (o.res || 1.25) }, o.wrap ? { wordWrap: { width: o.wrap } } : {}));
  t.setOrigin(o.ox !== undefined ? o.ox : 0.5, o.oy !== undefined ? o.oy : 0.5);
  return t;
}
function panelG(scene, x, y, w, h, o = {}) {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.45).fillRoundedRect(x + 4, y + 6, w, h, o.r || 14);
  g.fillGradientStyle(o.c1 || 0x2e2016, o.c1 || 0x2e2016, o.c2 || 0x160e09, o.c2 || 0x160e09, o.a || 0.96).fillRoundedRect(x, y, w, h, o.r || 14);
  g.lineStyle(o.lw || 3, o.border || 0xc8a060, 1).strokeRoundedRect(x, y, w, h, o.r || 14);
  g.lineStyle(1, 0x000000, 0.6).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(2, (o.r || 14) - 4));
  return g;
}
function button(scene, x, y, w, h, label, cb, o = {}) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const col = o.color || 0x8a3a1a;
  const draw = (on, press) => {
    g.clear();
    g.fillStyle(0x000000, 0.5).fillRoundedRect(-w / 2 + 3, -h / 2 + 5, w, h, 12);
    const top = on ? Phaser.Display.Color.IntegerToColor(col).lighten(press ? 0 : 12).color : 0x4a4440, bot = on ? Phaser.Display.Color.IntegerToColor(col).darken(25).color : 0x2a2624;
    g.fillGradientStyle(top, top, bot, bot, 1).fillRoundedRect(-w / 2, -h / 2 + (press ? 2 : 0), w, h, 12);
    g.lineStyle(3, on ? 0xffd98a : 0x77706a, 1).strokeRoundedRect(-w / 2, -h / 2 + (press ? 2 : 0), w, h, 12);
    g.lineStyle(2, 0xffffff, on ? 0.18 : 0.05).lineBetween(-w / 2 + 10, -h / 2 + 5 + (press ? 2 : 0), w / 2 - 10, -h / 2 + 5 + (press ? 2 : 0));
  };
  const t = txt(scene, 0, 0, label, o.size || Math.min(24, h * 0.42), "#fff6e0", { title: true });
  if (t.width > w - 16) t.setScale((w - 16) / t.width);
  c.add([g, t]); c.setSize(w, h);
  c.enabled = o.enabled !== false; draw(c.enabled);
  c.setInteractive({ useHandCursor: true });
  c.on("pointerdown", () => { if (c.enabled) { draw(true, true); t.y = 2; } });
  c.on("pointerout", () => { draw(c.enabled); t.y = 0; });
  c.on("pointerup", (p, lx, ly, ev) => { draw(c.enabled); t.y = 0; if (c.enabled) { sfx(scene, "ui"); ev && ev.stopPropagation && ev.stopPropagation(); cb(); } });
  c.setEnabled = (v) => { c.enabled = v; draw(v); t.setColor(v ? "#fff6e0" : "#a09890"); return c; };
  c.setEnabled(c.enabled);
  c.label = t;
  return c;
}
function icon(scene, x, y, key, size = 32) { return scene.add.image(x, y, "icons", key).setDisplaySize(size, size); }
function sfx(scene, k, vol = 0.6) { if (META.mute) return; try { scene.sound.play(k, { volume: vol }); } catch (e) {} }
function music(scene, on) {
  let m = scene.sound.get("battle");
  if (!m) { try { m = scene.sound.add("battle", { loop: true, volume: 0.32 }); } catch (e) { return; } }
  if (on && !META.mute) { if (!m.isPlaying) m.play(); } else if (m.isPlaying) m.stop();
}
// painted art: hero/enemy keys that have a hand-painted still image, and where each painted backdrop's floor begins
const ART = { knight: "hero_knight", ninja: "hero_ninja", pirate: "hero_pirate", slime: "slime", bat: "bat", skull: "skull", skeleton: "skeleton", zombie: "zombie", ghost: "ghost", wailer: "wailer", gravemaw: "gravemaw" };
const BG_SEAM = { bg_crypt: 474 / 941 };
const SEAM_Y = 340;   // where a painted floor's back edge sits on screen (when the crop allows)
function bgImage(scene, key, dim = 0) {
  const img = scene.add.image(VIEW.w / 2, H / 2, key);
  const s = Math.max(VIEW.w / img.width, H / img.height); img.setScale(s);
  if (BG_SEAM[key] !== undefined) {
    const h = img.height * s, seam = BG_SEAM[key] * h;
    const top = clamp(SEAM_Y - seam, H - h, 0);
    img.setOrigin(0.5, 0).setY(top);
    img.seamY = top + seam;
  }
  if (dim) scene.add.rectangle(VIEW.w / 2, H / 2, VIEW.w, H, 0x000000, dim);
  return img;
}
// a fighter standing with its feet at (x, y). Painted stills get a gentle breathing idle; 3D sprites play their idle loop.
function artScale(scene, key, target) { const t = scene.textures.get("art_" + key).getSourceImage(); return target / Math.sqrt(t.width * t.height); }
function fighter(scene, key, x, y, target = 240) {
  if (ART[key]) {
    const s = artScale(scene, key, target);
    const im = scene.add.image(x, y, "art_" + key).setOrigin(0.5, 1).setScale(s);
    scene.tweens.add({ targets: im, scaleY: s * 1.025, scaleX: s * 0.992, yoyo: true, repeat: -1, duration: 1100 + rnd() * 300, ease: "Sine.InOut" });
    return im;
  }
  const bb = scene.cache.json.get("sprites")[key].bb;
  const sp = scene.add.sprite(x, y, key + "_idle").setOrigin(0.5 + ((bb[0] + bb[2]) / 2 - 128) / 256, bb[3] / 256).setScale(target / Math.max(bb[2] - bb[0], bb[3] - bb[1]));
  sp.play(key + "_idle"); sp.anims.setProgress(rnd());
  return sp;
}

// floating tooltip: closes on next tap anywhere
// PCs get hover pop-ups; phones (no hover) get tap pop-ups and press-and-hold on cards
const IS_TOUCH = !!(window.matchMedia && matchMedia("(hover: none)").matches) && !/[?&]pc\b/.test(location.search);
function showTip(scene, x, y, title, body, o = {}) {
  if (scene._tip) scene._tip.destroy();
  if (scene._hoverTip) { scene._hoverTip.destroy(); scene._hoverTip = null; }
  const w = o.w || 300;
  const c = scene.add.container(0, 0).setDepth(900);
  const t1 = txt(scene, 0, 0, title, 19, GOLD, { title: true, ox: 0, oy: 0 });
  const t2 = txt(scene, 0, 0, body, 16, CREAM, { ox: 0, oy: 0, wrap: w - 28, align: "left", stroke: false });
  const h = 22 + t1.height + 6 + t2.height + 8;
  const px = clamp(x - w / 2, 8, VIEW.w - w - 8), py = clamp(y, 8, H - h - 8);
  c.add(panelG(scene, px, py, w, h, { r: 10 })); t1.setPosition(px + 14, py + 10); t2.setPosition(px + 14, py + 14 + t1.height); c.add([t1, t2]);
  if (o.hover) { scene._tip = null; scene._hoverTip = c; return c; }
  scene._tip = c;
  scene.time.delayedCall(30, () => scene.input.once("pointerdown", () => { if (scene._tip === c) { c.destroy(); scene._tip = null; } }));
  return c;
}
function hideHover(scene) { if (scene._hoverTip) { scene._hoverTip.destroy(); scene._hoverTip = null; } }
// make any object show a pop-up: hover on PC, tap on phone. getTip() returns [title, body] (or null)
function infoTarget(scene, obj, x, y, getTip, o = {}) {
  obj.setInteractive({ useHandCursor: !!o.cursor });
  if (IS_TOUCH) {
    if (!o.noTap) obj.on("pointerup", (p, lx, ly, ev) => { const t = getTip(); if (t) { showTip(scene, x, y, t[0], t[1], { w: o.w }); ev && ev.stopPropagation && ev.stopPropagation(); scene._tipTapped = scene.time.now; } });
  } else {
    obj.on("pointerover", () => { const t = getTip(); if (t) showTip(scene, x, y, t[0], t[1], { w: o.w, hover: true }); });
    obj.on("pointerout", () => hideHover(scene));
  }
  return obj;
}
function kwText(inst) { return (D.C[inst.id].kw || []).map((k) => D.KW[k].n + ": " + D.KW[k].t).join("\n"); }
// keyword explanations panel, top-left at (x, y)
function kwPanel(scene, kws, x, y, pw = 280) {
  const c = scene.add.container(0, 0);
  for (const k of kws) {
    const d = D.KW[k];
    const t = txt(scene, 0, 0, d.t, 15, CREAM, { ox: 0, oy: 0, wrap: pw - 54, align: "left", stroke: false });
    const h = Math.max(52, t.height + 36);
    c.add(panelG(scene, x, y, pw, h, { r: 10, lw: 2 }));
    c.add(icon(scene, x + 24, y + 26, "kw_" + k, 30));
    c.add(txt(scene, x + 46, y + 14, d.n, 16, GOLD, { title: true, ox: 0 }));
    t.setPosition(x + 46, y + 28); c.add(t);
    y += h + 6;
  }
  c.bottom = y;
  return c;
}
// big card view with optional before/after upgrade comparison and Confirm / Cancel buttons
function cardConfirm(scene, inst, o = {}) {
  const W = VIEW.w, c = scene.add.container(0, 0).setDepth(985);
  c.add(scene.add.rectangle(W / 2, H / 2, W, H, 0x050304, 0.9).setInteractive());
  if (o.title) c.add(txt(scene, W / 2, 56, o.title, 30, GOLD, { title: true }));
  const up = o.compareUp ? Object.assign({}, inst, { up: true }) : null;
  const kws = [...new Set([...(D.C[inst.id].kw || [])])];
  const sc = 1.55, cy = H / 2 - 20;
  const panelW = 280, hasKw = kws.length > 0;
  if (up) {
    const gap = 70, total = CARD_W * sc * 2 + gap + (hasKw ? panelW + 30 : 0);
    const x0 = W / 2 - total / 2 + (CARD_W * sc) / 2;
    c.add(makeCard(scene, inst, x0, cy).setScale(sc));
    c.add(txt(scene, x0, cy - (CARD_H * sc) / 2 - 22, "Now", 20, CREAM, { title: true }));
    c.add(txt(scene, x0 + (CARD_W * sc) / 2 + gap / 2, cy, "\u2192", 54, GOLD, { title: true }));
    const x1 = x0 + CARD_W * sc + gap;
    c.add(makeCard(scene, up, x1, cy).setScale(sc));
    c.add(txt(scene, x1, cy - (CARD_H * sc) / 2 - 22, "Upgraded", 20, "#9dff8a", { title: true }));
    if (hasKw) c.add(kwPanel(scene, kws, x1 + (CARD_W * sc) / 2 + 30, cy - (CARD_H * sc) / 2, panelW));
  } else {
    const total = CARD_W * sc + (hasKw ? panelW + 30 : 0), x0 = W / 2 - total / 2 + (CARD_W * sc) / 2;
    c.add(makeCard(scene, inst, x0, cy).setScale(sc));
    if (hasKw) c.add(kwPanel(scene, kws, x0 + (CARD_W * sc) / 2 + 30, cy - (CARD_H * sc) / 2, panelW));
  }
  const close = () => { c.destroy(); if (o.onCancel) o.onCancel(); };
  const by = H - 52;
  if (o.yes) {
    const ok = o.enabled !== false;
    c.add(button(scene, W / 2 - 130, by, 230, 60, o.yes, () => { c.destroy(); o.onYes(); }, { color: 0x2a6a3a, enabled: ok }));
    c.add(button(scene, W / 2 + 130, by, 230, 60, "Cancel", close, { color: 0x4a4440 }));
  } else c.add(button(scene, W / 2, by, 230, 60, "Close", close, { color: 0x4a4440 }));
  return c;
}
// press-and-hold (phone) or hover (PC) on a card shows its keyword help / a big view
function cardInfo(scene, cv) {
  const inst = cv.inst;
  if (!IS_TOUCH) {
    cv.on("pointerover", () => { if (scene.dragging || scene.selected === cv) return; const k = kwText(inst); if (k) showTip(scene, cv.x, Math.max(60, cv.y - (CARD_H * cv.scale) / 2 - 120), cardName(inst), k, { w: 340, hover: true }); });
    cv.on("pointerout", () => hideHover(scene));
    return;
  }
  if (!scene._holdHooked) {
    scene._holdHooked = true;
    scene.input.on("pointerup", () => { if (scene._holdT) { scene._holdT.remove(); scene._holdT = null; } if (scene._inspect) { scene._inspect.destroy(); scene._inspect = null; } });
  }
  cv.on("pointerdown", (p) => {
    cv._held = false;
    const sx = p.x, sy = p.y;
    if (scene._holdT) scene._holdT.remove();
    scene._holdT = scene.time.delayedCall(420, () => {
      scene._holdT = null;
      if (!p.isDown || Math.hypot(p.x - sx, p.y - sy) > 14 * ZOOM || scene.dragging) return;
      cv._held = true;
      const c = cardConfirm(scene, inst, {});
      c.list[c.list.length - 1].setVisible(false);   // no Close button while holding
      c.add(txt(scene, VIEW.w / 2, H - 50, "Let go to close", 18, "#d8c0a0"));
      scene._inspect = c;
    });
  });
}

function toast(scene, s, col = GOLD, y = H * 0.36) {
  const t = txt(scene, VIEW.w / 2, y, s, 30, col, { title: true }).setDepth(950).setAlpha(0).setScale(0.8);
  scene.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 220, ease: "Back.Out" });
  scene.tweens.add({ targets: t, alpha: 0, y: y - 30, delay: 1200, duration: 400, onComplete: () => t.destroy() });
}
function fadeTo(scene, key, data) {
  if (scene._leaving) return; scene._leaving = true;
  scene.cameras.main.fadeOut(220, 0, 0, 0);
  scene.cameras.main.once("camerafadeoutcomplete", () => scene.scene.start(key, data));
}

// ------------------------------------------------------------------ run state
function newRun(heroKey) {
  const h = D.HEROES[heroKey];
  const deck = [];
  for (const [id, n] of Object.entries(h.deck)) for (let i = 0; i < n; i++) deck.push(mkCard(id));
  RUN = { hero: heroKey, hp: h.hp, maxHp: h.hp, gold: 99, deck, relics: [h.relic], tonics: ["heal"], maxTonics: 2, act: 0,
    map: genMap(0), pos: null, removeCost: 75, phyUsed: false, stats: { kills: 0, floors: 0, cards: 0, start: Date.now() }, over: false, seenEvents: [] };
  META.runs++; saveAll();
}
const hasRelic = (k) => RUN && RUN.relics.includes(k);
function addGold(n) { if (n > 0 && hasRelic("ring")) n = Math.round(n * 1.25); RUN.gold = Math.max(0, RUN.gold + n); return n; }
function healRun(n) { const before = RUN.hp; RUN.hp = Math.min(RUN.maxHp, RUN.hp + n); return RUN.hp - before; }
function addRelic(k) { if (!RUN.relics.includes(k)) RUN.relics.push(k); if (k === "locket") { RUN.maxHp += 10; RUN.hp += 10; } if (k === "bandolier") RUN.maxTonics++; }
function relicPool(boss) { return Object.keys(D.RELICS).filter((k) => !D.RELICS[k].hero && !!D.RELICS[k].boss === !!boss && !RUN.relics.includes(k)); }
function cardPool(r) { return Object.values(D.C).filter((c) => c.r === r && c.t !== "curse" && !c.starter && (c.hero === null || c.hero === RUN.hero)).map((c) => c.id); }
function rollCards(n, weights) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const x = rnd(); const r = x < weights[0] ? 0 : x < weights[0] + weights[1] ? 1 : 2;
    const id = pick(cardPool(r)); if (!out.includes(id)) out.push(id);
  }
  return out;
}

// map: columns of nodes, travelled left to right
function genMap(act) {
  const cols = [];
  const types = [];
  for (let c = 0; c < 8; c++) {
    let n = c === 0 ? 2 : c >= 6 ? 1 : ri(2, 3);
    const col = [];
    for (let r = 0; r < n; r++) {
      let t;
      if (c === 0) t = "fight"; else if (c === 6) t = "rest"; else if (c === 7) t = "boss";
      else if (c === 1) t = rnd() < 0.6 ? "fight" : "event";
      else { const x = rnd(); t = x < 0.4 ? "fight" : x < 0.62 ? "event" : x < 0.76 ? (c >= 3 ? "elite" : "fight") : x < 0.89 ? "shop" : x < 0.95 && c >= 3 ? "rest" : "event"; }
      col.push({ c, r, type: t, next: [], done: false });
    }
    cols.push(col);
  }
  // guarantee a shop, an elite and a treasure
  const put = (type, c0, c1) => { if (cols.slice(c0, c1 + 1).some((col) => col.some((n) => n.type === type))) return; const col = cols[ri(c0, c1)]; pick(col).type = type; };
  put("shop", 2, 4); put("elite", 3, 5); put("treasure", 3, 4);
  for (let c = 0; c < 7; c++) {
    const a = cols[c], b = cols[c + 1];
    a.forEach((n, i) => {
      const j = a.length === 1 ? 0 : Math.round((i * (b.length - 1)) / (a.length - 1));
      n.next.push(j);
      if (b.length > 1 && rnd() < 0.45) { const k = clamp(j + (rnd() < 0.5 ? -1 : 1), 0, b.length - 1); if (!n.next.includes(k)) n.next.push(k); }
    });
    b.forEach((n, j) => { if (!a.some((m) => m.next.includes(j))) { let best = 0, bd = 99; a.forEach((m, i) => { const d = Math.abs(i / Math.max(1, a.length - 1) - j / Math.max(1, b.length - 1)); if (d < bd) { bd = d; best = i; } }); a[best].next.push(j); } });
  }
  return cols;
}
function reachable(map, pos) {
  if (!pos) return map[0].map((n) => n);
  return map[pos.c][pos.r].next.map((j) => map[pos.c + 1][j]);
}
const NODE_ICON = { fight: "m_fight", elite: "m_elite", boss: "m_boss", rest: "m_rest", shop: "m_shop", event: "m_event", treasure: "m_treasure" };
const NODE_NAME = { fight: "Battle", elite: "Elite Battle", boss: "Boss", rest: "Campfire", shop: "Merchant", event: "Mystery", treasure: "Treasure" };

function resumeRun(scene) {
  if (RUN.pending) fadeTo(scene, "Battle", RUN.pending);
  else if (RUN.reward) fadeTo(scene, "Reward", { kind: RUN.reward.kind });
  else if (RUN.shop) fadeTo(scene, "Shop");
  else if (RUN.event) fadeTo(scene, "Event");
  else if (RUN.atRest) fadeTo(scene, "Rest");
  else fadeTo(scene, "Map");
}

// ------------------------------------------------------------------ top bar (shared by map, shops, battles)
function topBar(scene, o = {}) {
  const W = VIEW.w;
  const c = scene.add.container(0, 0).setDepth(500);
  const g = scene.add.graphics();
  g.fillGradientStyle(0x1c120c, 0x1c120c, 0x0c0806, 0x0c0806, 0.92).fillRect(0, 0, W, 52);
  g.lineStyle(3, 0xc8a060, 1).lineBetween(0, 52, W, 52); g.lineStyle(1, 0x000000, 0.8).lineBetween(0, 55, W, 55);
  c.add(g);
  const h = D.HEROES[RUN.hero];
  c.add(txt(scene, 16, 26, h.name, 20, GOLD, { title: true, ox: 0 }));
  const nameW = 16 + c.list[c.list.length - 1].width + 18;
  c.add(icon(scene, nameW + 14, 26, "heart", 30));
  const hpT = txt(scene, nameW + 34, 27, "", 21, "#ff8a8a", { ox: 0 }); c.add(hpT);
  const gx = nameW + 140;
  c.add(icon(scene, gx, 26, "coin", 30));
  const gT = txt(scene, gx + 20, 27, "", 21, GOLD, { ox: 0 }); c.add(gT);
  // tonics
  const tonX = gx + 110;
  const tonGroup = scene.add.container(0, 0); c.add(tonGroup);
  // relics
  const relGroup = scene.add.container(0, 0); c.add(relGroup);
  // right side buttons
  const deckB = scene.add.container(W - 160, 26); deckB.add(icon(scene, 0, 0, "deck", 36)); const dT = txt(scene, 14, 12, "", 15, CREAM); deckB.add(dT);
  deckB.setSize(44, 44).setInteractive({ useHandCursor: true }).on("pointerup", () => { sfx(scene, "ui"); openDeck(scene, RUN.deck, "Your Deck"); });
  const muteB = scene.add.image(W - 100, 26, "icons", META.mute ? "mute" : "sound").setDisplaySize(32, 32).setInteractive({ useHandCursor: true });
  muteB.on("pointerup", () => { META.mute = !META.mute; muteB.setFrame(META.mute ? "mute" : "sound").setDisplaySize(32, 32); saveAll(); music(scene, !META.mute && !!o.music); });
  const exitB = scene.add.image(W - 40, 26, "icons", "back").setDisplaySize(32, 32).setInteractive({ useHandCursor: true });
  exitB.on("pointerup", () => confirmBox(scene, "Leave the delve?", "Your run is saved. You can continue it from the title screen (a battle starts over).", () => { music(scene, false); saveAll(); fadeTo(scene, "Title"); }));
  c.add([deckB, muteB, exitB]);
  c.refresh = () => {
    hpT.setText(RUN.hp + "/" + RUN.maxHp); gT.setText(String(RUN.gold)); dT.setText(String(RUN.deck.length));
    tonGroup.removeAll(true);
    for (let i = 0; i < RUN.maxTonics; i++) {
      const x = tonX + i * 40, k = RUN.tonics[i];
      const slot = scene.add.circle(x, 26, 17, 0x000000, 0.45).setStrokeStyle(2, 0x6a5038);
      tonGroup.add(slot);
      if (k) {
        const im = icon(scene, x, 26, "tonic_" + k, 30).setInteractive({ useHandCursor: true });
        if (!IS_TOUCH) { im.on("pointerover", () => showTip(scene, x, 62, D.TONICS[k].name, D.TONICS[k].txt + (o.onTonic ? "\n(Click to drink.)" : "\n(Use it during a battle.)"), { hover: true })); im.on("pointerout", () => hideHover(scene)); }
        im.on("pointerup", () => { hideHover(scene); if (o.onTonic) o.onTonic(i, k, im); else if (IS_TOUCH) showTip(scene, x, 62, D.TONICS[k].name, D.TONICS[k].txt + "\n(Use it during a battle.)"); });
        tonGroup.add(im);
      }
    }
    relGroup.removeAll(true);
    const rx0 = tonX + RUN.maxTonics * 40 + 18, maxR = Math.floor((W - 200 - rx0) / 38);
    RUN.relics.slice(0, maxR).forEach((k, i) => {
      const x = rx0 + i * 38;
      const im = icon(scene, x, 26, "relic_" + k, 32);
      infoTarget(scene, im, x, 62, () => [D.RELICS[k].name, D.RELICS[k].txt]);
      im.relic = k; relGroup.add(im);
    });
  };
  c.flashRelic = (k) => { const im = relGroup.list.find((x) => x.relic === k); if (im) scene.tweens.add({ targets: im, scale: im.scale * 1.5, yoyo: true, duration: 160 }); };
  c.refresh();
  return c;
}
function confirmBox(scene, title, body, yes, o = {}) {
  const c = scene.add.container(0, 0).setDepth(980);
  const bg = scene.add.rectangle(VIEW.w / 2, H / 2, VIEW.w, H, 0x000000, 0.6).setInteractive();
  const w = 520, h = 250, x = VIEW.w / 2 - w / 2, y = H / 2 - h / 2;
  c.add([bg, panelG(scene, x, y, w, h), txt(scene, VIEW.w / 2, y + 42, title, 26, GOLD, { title: true }), txt(scene, VIEW.w / 2, y + 108, body, 18, CREAM, { wrap: w - 60, stroke: false })]);
  c.add(button(scene, VIEW.w / 2 - 110, y + h - 46, 180, 52, o.yes || "Yes", () => { c.destroy(); yes(); }, { color: 0x8a3a1a }));
  c.add(button(scene, VIEW.w / 2 + 110, y + h - 46, 180, 52, o.no || "Cancel", () => c.destroy(), { color: 0x3a4a5a }));
  return c;
}

// ------------------------------------------------------------------ base scene with responsive camera
class Base extends Phaser.Scene {
  init(data) { this.data0 = data || {}; this._leaving = false; this._tip = null; }
  create() {
    this.W = VIEW.w;
    this.cameras.main.setZoom(ZOOM).centerOn(VIEW.w / 2, H / 2).setBackgroundColor("#0a0708");
    this.cameras.main.fadeIn(220, 0, 0, 0);
    this.build(this.data0);
  }
}

// ------------------------------------------------------------------ boot / preload
class Boot extends Phaser.Scene {
  constructor() { super("Boot"); }
  preload() {
    const W = VIEW.w;
    const bar = this.add.graphics();
    this.cameras.main.setZoom(ZOOM).centerOn(W / 2, H / 2);
    this.add.text(W / 2, H / 2 - 40, "THE EMBER DELVE", { fontFamily: FONT_T, fontStyle: T_W, fontSize: "36px", color: GOLD, resolution: ZOOM }).setOrigin(0.5);
    this.load.on("progress", (p) => { bar.clear(); bar.fillStyle(0x3a2a1c, 1).fillRoundedRect(W / 2 - 200, H / 2, 400, 18, 9); bar.fillStyle(0xffb34a, 1).fillRoundedRect(W / 2 - 200, H / 2, 400 * p, 18, 9); });
    const A = "assets/";
    for (const k of ["crypt", "swamp", "ember", "camp"]) this.load.image("bg_" + k, A + "bg/bg_" + k + ".jpg");
    for (const [k, f] of Object.entries(ART)) this.load.image("art_" + k, A + "art/" + f + ".webp");
    this.load.image("cardart", A + "ui/cardart.webp"); this.load.image("icons", A + "ui/icons.webp");
    this.load.json("atlas", A + "ui/atlas.json"); this.load.json("sprites", A + "sprites/sprites.json");
    const keys = ["knight", "ninja", "pirate", ...Object.keys(D.E)];
    for (const k of keys) for (const a of ["idle", "attack", "hit", "death"]) {
      if ((k === "skeleton" || k === "toad") && a === "hit") continue;
      this.load.spritesheet(k + "_" + a, A + "sprites/" + k + "_" + a + ".webp", { frameWidth: 256, frameHeight: 256 });
    }
    for (const s of ["big_kill", "boss", "coin", "confirm", "dash", "downed", "gem", "hit", "hurt", "impact", "kill", "land", "level_up", "revive", "shoot", "step", "ui"]) this.load.audio(s, A + "audio/" + s + ".mp3");
    this.load.audio("battle", A + "audio/battle.mp3");
  }
  create() {
    const at = this.cache.json.get("atlas");
    const ca = this.textures.get("cardart");
    for (const [id, i] of Object.entries(at.card.map)) ca.add(id, 0, (i % at.card.cols) * at.card.w, Math.floor(i / at.card.cols) * at.card.h, at.card.w, at.card.h);
    const ic = this.textures.get("icons");
    for (const [k, i] of Object.entries(at.icon.map)) ic.add(k, 0, (i % at.icon.cols) * at.icon.s, Math.floor(i / at.icon.cols) * at.icon.s, at.icon.s, at.icon.s);
    const sp = this.cache.json.get("sprites");
    for (const [k, m] of Object.entries(sp)) for (const [a, n] of Object.entries(m.a)) {
      this.anims.create({ key: k + "_" + a, frames: this.anims.generateFrameNumbers(k + "_" + a, { start: 0, end: n - 1 }), frameRate: a === "idle" ? 9 : a === "death" ? 10 : 16, repeat: a === "idle" ? -1 : 0 });
    }
    // soft particle
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    for (let r = 16; r > 0; r--) { g.fillStyle(0xffffff, (1 - r / 16) * 0.35); g.fillCircle(16, 16, r); }
    g.generateTexture("spark", 32, 32); g.destroy();
    document.getElementById("loading").style.display = "none";
    this.scene.start("Title");
  }
}

// ------------------------------------------------------------------ title
class Title extends Base {
  constructor() { super("Title"); }
  build() {
    const W = this.W;
    bgImage(this, "bg_crypt", 0.35);
    // embers
    this.add.particles(0, 0, "spark", { x: { min: 0, max: W }, y: H + 10, lifespan: 6000, speedY: { min: -60, max: -25 }, speedX: { min: -12, max: 12 }, scale: { start: 0.5, end: 0.1 }, alpha: { start: 0.9, end: 0 }, tint: [0xffa040, 0xff6020, 0xffd070], frequency: 140, blendMode: "ADD" });
    const heroes = ["knight", "ninja", "pirate"];
    heroes.forEach((k, i) => {
      const x = W / 2 + (i - 1) * 310;
      this.add.ellipse(x, 572, 170, 30, 0x000000, 0.45);
      fighter(this, k, x, 580, 250);
    });
    const t1 = txt(this, W / 2, 112, "Tiny Roguelike", 84, GOLD, { title: true, res: 1.5 });
    t1.setStroke("#2a1206", 12).setShadow(0, 6, "#000", 10, true, true);
    txt(this, W / 2, 182, "~  The Ember Delve  ~", 34, "#ffb07a", { title: true });
    const save = loadRun();
    let y = 640;
    if (save) {
      button(this, W / 2 - 170, y, 300, 64, "Continue Run", () => { RUN = save; resumeRun(this); }, { color: 0x2a6a3a });
      button(this, W / 2 + 170, y, 300, 64, "New Run", () => confirmBox(this, "Start a new run?", "Your current run will be lost.", () => fadeTo(this, "HeroSelect")), { color: 0x8a3a1a });
    } else button(this, W / 2, y, 340, 68, "Begin the Delve", () => fadeTo(this, "HeroSelect"), { color: 0x8a3a1a, size: 26 });
    const back = txt(this, 24, H - 26, "< Back to Arcade", 20, CREAM, { ox: 0 }).setInteractive({ useHandCursor: true });
    back.on("pointerup", () => { window.location.href = "../"; });
    txt(this, W / 2, H - 14, "Art: Quaternius & Kenney (CC0)  -  Card icons: game-icons.net (CC BY 3.0)", 13, "#a09080", { stroke: false });
    txt(this, W - 24, H - 26, "Runs " + META.runs + "   Wins " + META.wins, 18, "#c8b090", { ox: 1 });
    const mute = this.add.image(W - 36, 34, "icons", META.mute ? "mute" : "sound").setDisplaySize(36, 36).setInteractive({ useHandCursor: true });
    mute.on("pointerup", () => { META.mute = !META.mute; mute.setFrame(META.mute ? "mute" : "sound").setDisplaySize(36, 36); saveAll(); });
  }
}

// ------------------------------------------------------------------ hero select
class HeroSelect extends Base {
  constructor() { super("HeroSelect"); }
  build() {
    const W = this.W;
    bgImage(this, "bg_camp", 0.45);
    txt(this, W / 2, 50, "Choose Your Hero", 42, GOLD, { title: true });
    const keys = ["knight", "ninja", "pirate"], pw = Math.min(340, (W - 80) / 3 - 16);
    keys.forEach((k, i) => {
      const h = D.HEROES[k], cx = W / 2 + (i - 1) * (pw + 20), x = cx - pw / 2, y = 92;
      const card = this.add.container(0, 0);
      card.add(panelG(this, x, y, pw, 600, { a: 0.88 }));
      card.add(this.add.ellipse(cx, 330, 150, 24, 0x000000, 0.5)); card.add(fighter(this, k, cx, 336, 205));
      card.add(txt(this, cx, 368, h.name, 28, GOLD, { title: true }));
      card.add(txt(this, cx, 398, h.title, 17, "#d8b890", { title: true }));
      card.add(icon(this, cx - 40, 432, "heart", 26)); card.add(txt(this, cx - 22, 433, h.hp + " HP", 20, "#ff9a9a", { ox: 0 }));
      card.add(txt(this, cx, 492, h.blurb, 16.5, CREAM, { wrap: pw - 40, stroke: false }));
      const r = D.RELICS[h.relic];
      card.add(icon(this, x + 34, 572, "relic_" + h.relic, 38));
      card.add(txt(this, x + 60, 572, r.name + ": " + r.txt, 14.5, "#e8d0a0", { ox: 0, wrap: pw - 76, align: "left", stroke: false }));
      card.add(button(this, cx, 650, pw - 60, 54, "Play " + h.name.split(" ").pop(), () => { newRun(k); fadeTo(this, "Map"); }, { color: [0x2a6a5a, 0x5a3a9a, 0x2a5a8a][i] }));
    });
    const back = txt(this, 24, 50, "< Back", 22, CREAM, { ox: 0 }).setInteractive({ useHandCursor: true });
    back.on("pointerup", () => fadeTo(this, "Title"));
  }
}

// ------------------------------------------------------------------ map
class MapScene extends Base {
  constructor() { super("Map"); }
  build() {
    const W = this.W, act = D.ACTS[RUN.act];
    music(this, false);
    bgImage(this, act.bg, 0.55);
    this.bar = topBar(this);
    txt(this, W / 2, 92, "Act " + ["I", "II", "III"][RUN.act] + "  -  " + act.name, 30, GOLD, { title: true });
    txt(this, W / 2, 124, RUN.pos ? "Choose your next stop" : "Choose where to begin", 18, "#d8c0a0");
    const map = RUN.map, x0 = 110, x1 = W - 110, y0 = 200, y1 = 600;
    const posOf = (n) => { const col = map[n.c]; const x = x0 + ((x1 - x0) * n.c) / 7; const y = col.length === 1 ? (y0 + y1) / 2 : y0 + ((y1 - y0) * (n.r + 0.5)) / col.length + ((n.c * 37 + n.r * 53) % 40) - 20; return { x, y }; };
    const g = this.add.graphics();
    const reach = reachable(map, RUN.pos);
    for (const col of map) for (const n of col) for (const j of n.next) {
      const a = posOf(n), b = posOf(map[n.c + 1][j]);
      const onPath = (n.done && (map[n.c + 1][j].done || (RUN.pos && RUN.pos.c === n.c && RUN.pos.r === n.r)));
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y), steps = Math.floor(d / 14);
      for (let s = 2; s < steps - 1; s++) { const t = s / steps; g.fillStyle(onPath ? 0xffd98a : 0xc8b090, onPath ? 0.95 : 0.45).fillCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, onPath ? 3.5 : 2.6); }
    }
    for (const col of map) for (const n of col) {
      const p = posOf(n), big = n.type === "boss", r = big ? 50 : 34;
      const isReach = reach.includes(n), isCur = RUN.pos && RUN.pos.c === n.c && RUN.pos.r === n.r;
      const cont = this.add.container(p.x, p.y);
      if (isReach) { const glow = this.add.image(0, 0, "spark").setScale(r / 7).setTint(0xffb34a).setBlendMode("ADD"); cont.add(glow); this.tweens.add({ targets: glow, alpha: 0.35, yoyo: true, repeat: -1, duration: 700 }); }
      const disc = this.add.graphics();
      disc.fillStyle(0x000000, 0.5).fillCircle(3, 5, r);
      disc.fillGradientStyle(0x4a3424, 0x4a3424, 0x1a110b, 0x1a110b, 1).fillCircle(0, 0, r);
      disc.lineStyle(isReach ? 4 : 3, isReach ? 0xffd98a : n.done ? 0x8a7a66 : 0x6a5038, 1).strokeCircle(0, 0, r);
      cont.add(disc);
      const ic = icon(this, 0, 0, NODE_ICON[n.type], r * 1.25); cont.add(ic);
      if (n.done && !isCur) { ic.setAlpha(0.35); cont.add(icon(this, r * 0.5, r * 0.5, "upgrade", 22).setAlpha(0.8).setTint(0x9dff8a)); }
      if (isCur) { const ring = this.add.circle(0, 0, r + 9).setStrokeStyle(4, 0x9dff8a); cont.add(ring); this.tweens.add({ targets: ring, scale: 1.12, alpha: 0.4, yoyo: true, repeat: -1, duration: 650 }); }
      if (isReach) {
        this.tweens.add({ targets: cont, scale: 1.08, yoyo: true, repeat: -1, duration: 600, ease: "Sine.InOut" });
        cont.setSize(r * 2 + 16, r * 2 + 16).setInteractive({ useHandCursor: true });
        cont.on("pointerup", () => this.go(n));
      }
      if (big) cont.add(txt(this, 0, r + 22, "BOSS", 18, "#ff8a6a", { title: true }));
    }
    // legend
    const lg = ["fight", "elite", "event", "shop", "rest", "treasure"];
    lg.forEach((k, i) => { const x = W / 2 + (i - 2.5) * 150; this.add.image(x - 46, H - 34, "icons", NODE_ICON[k]).setDisplaySize(30, 30); txt(this, x - 26, H - 33, NODE_NAME[k], 16, "#d8c0a0", { ox: 0 }); });
    saveAll();
  }
  go(n) {
    sfx(this, "step");
    RUN.pos = { c: n.c, r: n.r }; n.done = true; RUN.stats.floors++;
    saveAll();
    if (n.type === "fight" || n.type === "elite" || n.type === "boss") { RUN.pending = { kind: n.type, col: n.c }; saveAll(); fadeTo(this, "Battle", RUN.pending); }
    else if (n.type === "rest") { RUN.atRest = true; saveAll(); fadeTo(this, "Rest"); }
    else if (n.type === "shop") fadeTo(this, "Shop");
    else if (n.type === "event") fadeTo(this, "Event");
    else if (n.type === "treasure") fadeTo(this, "Reward", { kind: "treasure" });
  }
}
