// Gravity Golf HD - the same game as ../gravity-golf, rebuilt with Phaser 3 and image/sound assets.
// The physics and levels are identical; everything you see and hear is now sprites, particles, tweens and audio.
(() => {
  "use strict";

  // ---------------------------------------------------------------- game rules (same numbers as the classic version)
  const W = 800, H = 500, HUD = 60;          // play field is 800x500; a 60px HUD strip sits above it
  const BALL_R = 7, HOLE_R = 15;
  const DT = 1 / 120, DRAG = 0.5, MAX_PULL = 140, POWER = 4.2, GRAV = 2e6, MAX_FLIGHT = 7;
  const PLANET_REACH = 100;   // planet gravity fades out this far (px) beyond the surface, times the planet's mass
  // Easier than the classic: the hole pulls the ball in when it's close, and a slow ball brakes hard instead of drifting.
  const HOLE_PULL = 2800, HOLE_PULL_R = 110, HOLE_DAMP = 4;   // pull strength at the hole, reach (px), extra damping near it
  const SETTLE_SPEED = 150, SETTLE_DRAG = 2.6, STOP_SPEED = 20;
  const ZOOM = 2;                             // render at 2x so art stays sharp on phones and retina screens

  const levels = [
    { par: 1, hint: "Drag back anywhere, release to fire.", start: [100, 400], hole: [700, 100], planets: [] },
    { par: 2, hint: "Gravity bends your shot. Use it.", start: [100, 250], hole: [700, 250], planets: [{ x: 400, y: 250, r: 32 }] },
    { par: 2, hint: "Slingshot round the planets.", start: [100, 420], hole: [700, 80],
      planets: [{ x: 300, y: 300, r: 28 }, { x: 520, y: 190, r: 34 }] },
    { par: 3, hint: "Thread the gap.", start: [100, 250], hole: [710, 250],
      planets: [{ x: 400, y: 140, r: 42 }, { x: 400, y: 360, r: 42 }] },
    { par: 3, hint: "Heavy world. Try an orbit.", start: [90, 440], hole: [450, 70],
      planets: [{ x: 450, y: 270, r: 50, m: 1.4 }, { x: 720, y: 400, r: 22 }] },
  ];
  const PLANET_GLOW = [0xff6a4a, 0x4ab8ff, 0xffc870, 0xb070ff];
  const FONT = "Fredoka, system-ui, sans-serif";

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };

  // Shared physics step (the classic game's maths plus the hole pull and settle braking). Returns "ok" | "crash" | "hole"; sets b.bounced.
  function step(b, L) {
    b.bounced = false;
    for (const p of L.planets) {
      const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      if (d < p.r + BALL_R) return "crash";
      const m = (p.m || 1) * (p.r / 30) * (p.r / 30);
      let a = (GRAV * m) / (d2 + 400);
      const R = p.r + PLANET_REACH * (p.m || 1), t = Math.min(1, Math.max(0, (d - R * 0.55) / (R * 0.45)));
      a *= 1 - t * t * (3 - 2 * t);   // smooth fade to zero at the edge of the reach
      b.vx += (a * dx / d) * DT; b.vy += (a * dy / d) * DT;
    }
    const hx0 = L.hole[0] - b.x, hy0 = L.hole[1] - b.y, hd = Math.hypot(hx0, hy0);
    if (hd < HOLE_PULL_R && hd > 0.01) {
      const k = 1 - hd / HOLE_PULL_R, damp = 1 - HOLE_DAMP * k * DT;
      b.vx += (HOLE_PULL * k * hx0 / hd) * DT; b.vy += (HOLE_PULL * k * hy0 / hd) * DT;
      b.vx *= damp; b.vy *= damp;
    }
    const f = 1 - (Math.hypot(b.vx, b.vy) < SETTLE_SPEED ? SETTLE_DRAG : DRAG) * DT; b.vx *= f; b.vy *= f;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * 0.8; b.bounced = true; }
    if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) * 0.8; b.bounced = true; }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.8; b.bounced = true; }
    if (b.y > H - BALL_R) { b.y = H - BALL_R; b.vy = -Math.abs(b.vy) * 0.8; b.bounced = true; }
    const hx = L.hole[0] - b.x, hy = L.hole[1] - b.y;
    if (hx * hx + hy * hy < (HOLE_R - 3) * (HOLE_R - 3)) return "hole";
    return "ok";
  }

  // Hint solver: try lots of shots from (x, y) and pick the most forgiving one that sinks the ball.
  // If nothing goes in from here, pick the shot that leaves the ball closest to the hole.
  function simulate(L, x, y, vx, vy, keepPath) {
    const b = { x, y, vx, vy }, path = keepPath ? [[x, y]] : null;
    let t = 0, res = "ok";
    while (t < MAX_FLIGHT) {
      res = step(b, L); t += DT;
      if (keepPath && Math.round(t / DT) % 3 === 0) path.push([b.x, b.y]);
      if (res !== "ok") break;
      if (t > 0.5 && Math.hypot(b.vx, b.vy) < STOP_SPEED) { res = "stop"; break; }
    }
    if (keepPath) path.push([b.x, b.y]);
    return { res, t, x: b.x, y: b.y, path };
  }
  function solve(L, x, y) {
    const A = 180, P = 18, grid = [];
    const pullAt = (j) => 12 + (MAX_PULL - 12) * j / (P - 1);
    for (let i = 0; i < A; i++) {
      const ang = (i / A) * Math.PI * 2, row = [];
      for (let j = 0; j < P; j++) {
        const pull = pullAt(j), r = simulate(L, x, y, Math.cos(ang) * pull * POWER, Math.sin(ang) * pull * POWER);
        row.push({ ang, pull, res: r.res, t: r.t, miss: r.res === "crash" || r.res === "timeout" ? 1e9 : Math.hypot(L.hole[0] - r.x, L.hole[1] - r.y) });
      }
      grid.push(row);
    }
    let best = null, bestScore = -1;
    for (let i = 0; i < A; i++) for (let j = 0; j < P; j++) {
      if (grid[i][j].res !== "hole") continue;
      let n = 0;   // how many neighbouring shots also go in = how forgiving this shot is
      for (let di = -3; di <= 3; di++) for (let dj = -2; dj <= 2; dj++) {
        const c = grid[(i + di + A) % A][j + dj]; if (c && c.res === "hole") n++;
      }
      const score = n * 10 - grid[i][j].t;
      if (score > bestScore) { bestScore = score; best = grid[i][j]; }
    }
    let sinks = !!best;
    if (!best) {
      for (const row of grid) for (const c of row) if (!best || c.miss < best.miss) best = c;
      if (!best || best.miss >= 1e9) return null;
    }
    const path = simulate(L, x, y, Math.cos(best.ang) * best.pull * POWER, Math.sin(best.ang) * best.pull * POWER, true).path;
    return { ang: best.ang, pull: best.pull, sinks, path };
  }

  // ================================================================ Preload scene: loading bar + assets
  class Preload extends Phaser.Scene {
    constructor() { super("preload"); }
    preload() {
      const cam = this.cameras.main; cam.setBackgroundColor("#06071a");
      const w = this.scale.width, h = this.scale.height;
      const bar = this.add.rectangle(w / 2 - 300, h / 2, 0, 24, 0x8be9fd).setOrigin(0, 0.5);
      this.add.rectangle(w / 2, h / 2, 604, 28).setStrokeStyle(3, 0x8be9fd, 0.6);
      this.load.on("progress", (v) => { bar.width = 600 * v; });

      this.load.setPath("assets/");
      this.load.image("bg", "bg.jpg");
      for (let i = 0; i < 4; i++) this.load.image("planet" + i, "planet" + i + ".png");
      ["shade", "glow", "ball", "spark", "sparkle", "portal", "ring", "panel", "btn", "btn2"].forEach((k) => this.load.image(k, k + ".png"));
      this.load.spritesheet("flag", "flag.png", { frameWidth: 64, frameHeight: 96 });
      ["launch", "crash", "bounce", "sink", "click", "ambient"].forEach((k) => this.load.audio(k, k + ".mp3"));
    }
    create() {
      // a few small textures are simpler to draw in code than to ship as files
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.lineStyle(4, 0xffffff, 1).strokeCircle(64, 64, 60); g.generateTexture("ripple", 128, 128); g.clear();
      const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 26 : 60; pts.push({ x: 64 + r * Math.cos(a), y: 66 + r * Math.sin(a) }); }
      g.fillStyle(0xffffff, 1).fillPoints(pts, true); g.generateTexture("star", 128, 128); g.destroy();
      this.anims.create({ key: "wave", frames: this.anims.generateFrameNumbers("flag", { start: 0, end: 7 }), frameRate: 10, repeat: -1 });
      this.scene.start("play", { level: 0, total: 0 });
    }
  }

  // ================================================================ Play scene
  class Play extends Phaser.Scene {
    constructor() { super("play"); }

    init(data) { this.levelIdx = data.level; this.totalStrokes = data.total; }

    txt(x, y, s, size, color, extra) {
      return this.add.text(x, y, s, Object.assign({ fontFamily: FONT, fontSize: size + "px", fontStyle: "700", color: color || "#ffffff",
        stroke: "#0b0a24", strokeThickness: Math.max(2, size / 6) }, extra || {})).setResolution(ZOOM * 1.5);
    }

    create() {
      const L = this.L = levels[this.levelIdx];
      const cam = this.cameras.main;
      cam.setZoom(ZOOM).centerOn(W / 2, (H - HUD) / 2);
      cam.fadeIn(350, 6, 7, 26);

      // --- background: painted nebula + twinkling stars + the odd shooting star
      this.add.image(W / 2, (H - HUD) / 2, "bg").setDisplaySize(W, H + HUD);
      for (let i = 0; i < 40; i++) {
        const s = this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(-HUD, H), "sparkle")
          .setScale(Phaser.Math.FloatBetween(0.12, 0.3)).setAlpha(0.2).setBlendMode("ADD");
        this.tweens.add({ targets: s, alpha: { from: 0.15, to: 0.9 }, scale: s.scale * 1.4, duration: Phaser.Math.Between(900, 2600),
          yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 3000), ease: "Sine.easeInOut" });
      }
      this.time.addEvent({ delay: 4500, loop: true, callback: () => this.shootingStar() });

      // --- planets: glow, gravity ripples, rotating surface, fixed lighting, optional ring
      L.planets.forEach((p, i) => {
        const kind = i % 4, glowCol = PLANET_GLOW[kind], m = p.m || 1, s = (p.r * 2) / 256;
        const holder = this.add.container(p.x, p.y);
        const glow = this.add.image(0, 0, "glow").setScale((p.r * 3.4) / 256).setTint(glowCol).setAlpha(0.55).setBlendMode("ADD");
        let ringBack = null, ringFront = null;
        if (m > 1) {
          ringBack = this.add.image(0, 0, "ring").setScale((p.r * 2.6) / 512 * 1.6).setAngle(-14).setAlpha(0.9);
          ringFront = this.add.image(0, 0, "ring").setScale((p.r * 2.6) / 512 * 1.6).setAngle(-14).setCrop(0, 80, 512, 80);
        }
        const surf = this.add.image(0, 0, "planet" + kind).setScale(s);
        const shade = this.add.image(0, 0, "shade").setScale(s);
        holder.add([glow].concat(ringBack ? [ringBack] : [], [surf, shade], ringFront ? [ringFront] : []));
        this.tweens.add({ targets: surf, angle: kind % 2 ? 360 : -360, duration: 60000 / (1 + 30 / p.r), repeat: -1 });
        this.tweens.add({ targets: glow, alpha: 0.85, scale: glow.scale * 1.08, duration: 1800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        // pop in
        holder.setScale(0);
        this.tweens.add({ targets: holder, scale: 1, duration: 650, delay: 150 + i * 140, ease: "Back.easeOut" });
        // gravity ripples flowing inward show the pull
        const outer = p.r + PLANET_REACH * m * 0.8;
        this.time.addEvent({ delay: 1400, loop: true, startAt: i * 400, callback: () => {
          const rp = this.add.image(p.x, p.y, "ripple").setTint(glowCol).setAlpha(0).setScale((outer * 2) / 120).setBlendMode("ADD");
          this.tweens.add({ targets: rp, scale: (p.r * 2) / 120, duration: 1900, ease: "Quad.easeIn",
            onUpdate: (tw) => rp.setAlpha(Math.sin(tw.progress * Math.PI) * 0.35), onComplete: () => rp.destroy() });
        } });
      });

      // --- hole: spinning portal + waving flag
      const [hx, hy] = L.hole;
      this.portalGlow = this.add.image(hx, hy, "glow").setScale(0.4).setTint(0x9b6bff).setBlendMode("ADD").setAlpha(0.8);
      this.portal = this.add.image(hx, hy, "portal").setScale((HOLE_R * 2 * 2.2) / 128);
      this.tweens.add({ targets: this.portal, angle: -360, duration: 4000, repeat: -1 });
      this.tweens.add({ targets: this.portalGlow, scale: 0.5, alpha: 0.5, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      // pull zone: purple ripples flowing into the portal show how close is "close enough"
      this.time.addEvent({ delay: 1100, loop: true, callback: () => {
        if (this.won) return;
        const rp = this.add.image(hx, hy, "ripple").setTint(0xb38bff).setAlpha(0).setScale((HOLE_PULL_R * 2) / 120).setBlendMode("ADD");
        this.tweens.add({ targets: rp, scale: (HOLE_R * 2) / 120, duration: 1600, ease: "Quad.easeIn",
          onUpdate: (tw) => rp.setAlpha(Math.sin(tw.progress * Math.PI) * 0.3), onComplete: () => rp.destroy() });
      } });
      this.flag = this.add.sprite(hx + HOLE_R - 3, hy - 4, "flag").setOrigin(8 / 64, 94 / 96).setScale(0.5).play("wave");

      // --- particles
      this.trail = this.add.particles(0, 0, "spark", { lifespan: 450, speed: 8, scale: { start: 0.55, end: 0 }, alpha: { start: 0.8, end: 0 },
        tint: [0x8be9fd, 0xb38bff, 0xffffff], blendMode: "ADD", frequency: 12, emitting: false });
      this.burst = this.add.particles(0, 0, "spark", { lifespan: { min: 400, max: 900 }, speed: { min: 60, max: 260 }, scale: { start: 0.7, end: 0 },
        alpha: { start: 1, end: 0 }, blendMode: "ADD", emitting: false });
      this.sparkles = this.add.particles(0, 0, "sparkle", { lifespan: 900, speed: { min: 40, max: 180 }, scale: { start: 0.6, end: 0 },
        rotate: { min: 0, max: 360 }, blendMode: "ADD", gravityY: 120, emitting: false });

      // --- aim preview dots and power ring
      this.dots = [];
      for (let i = 0; i < 17; i++) this.dots.push(this.add.image(0, 0, "spark").setTint(0x8be9fd).setBlendMode("ADD").setVisible(false));
      this.power = this.add.graphics();

      // --- ball
      this.ballGlow = this.add.image(0, 0, "spark").setScale(1.3).setTint(0x8be9fd).setAlpha(0.6).setBlendMode("ADD");
      this.ball = this.add.image(0, 0, "ball").setScale((BALL_R * 2.3) / 64);
      this.idleRing = this.add.image(0, 0, "ripple").setTint(0x8be9fd).setBlendMode("ADD");
      this.idlePulse = this.tweens.add({ targets: this.idleRing, scale: { from: 0.15, to: 0.42 }, alpha: { from: 0.7, to: 0 }, duration: 1200, repeat: -1 });
      this.trail.startFollow(this.ball);

      // --- HUD
      this.add.rectangle(W / 2, -HUD / 2, W, HUD, 0x070620, 0.55);
      this.add.rectangle(W / 2, -1, W, 2, 0x8be9fd, 0.25);
      const back = this.txt(14, -HUD / 2, "‹ Arcade", 17, "#8be9fd").setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      back.on("pointerdown", () => { window.location.href = "../index.html"; });
      const classic = this.txt(110, -HUD / 2, "Classic", 13, "#9aa0d8").setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      classic.on("pointerdown", () => { window.location.href = "../gravity-golf/index.html"; });
      this.lvlText = this.txt(W / 2, -HUD / 2 - 10, "", 20, "#ffffff").setOrigin(0.5);
      this.shotText = this.txt(W / 2, -HUD / 2 + 13, "", 14, "#c9cdf5").setOrigin(0.5);
      this.muteBtn = this.txt(W - 150, -HUD / 2, "", 22).setOrigin(0.5).setInteractive({ useHandCursor: true });
      this.muteBtn.on("pointerdown", () => { this.sound.mute = !this.sound.mute; store.set("gghd-mute", this.sound.mute ? "1" : ""); this.updateHud(); });
      this.hintBtn = this.button(W - 232, -HUD / 2, "Hint", "btn", 0.36, () => this.showHint());
      this.hintLayer = this.add.container(0, 0);
      this.hint = null; this.onTarget = false;
      this.button(W - 62, -HUD / 2, "Restart", "btn2", 0.36, () => this.scene.restart({ level: this.levelIdx, total: this.totalStrokes }));

      // --- sound
      this.sound.mute = !!store.get("gghd-mute");
      if (!this.sound.get("ambient")) this.sound.add("ambient", { loop: true, volume: 0.35 }).play();

      // --- state
      this.strokes = 0;
      this.b = { x: L.start[0], y: L.start[1], vx: 0, vy: 0 };
      this.rest = { x: this.b.x, y: this.b.y };
      this.moving = false; this.won = false; this.flightT = 0; this.aim = null; this.acc = 0;
      this.placeBall(); this.updateHud();
      this.ball.setScale(0); this.tweens.add({ targets: this.ball, scale: (BALL_R * 2.3) / 64, duration: 400, delay: 300, ease: "Back.easeOut" });
      this.banner(L.hint);

      // --- input: drag back anywhere, release to fire
      this.input.on("pointerdown", (p, over) => {
        if (over.length || this.moving || this.won || p.worldY < 0) return;
        this.aim = { ax: p.worldX, ay: p.worldY, cx: p.worldX, cy: p.worldY };
      });
      this.input.on("pointermove", (p) => { if (this.aim) { this.aim.cx = p.worldX; this.aim.cy = p.worldY; } });
      this.input.on("pointerup", () => this.release());
      this.input.on("gameout", () => this.release());
    }

    button(x, y, label, key, scale, cb) {
      const c = this.add.container(x, y);
      const img = this.add.image(0, 0, key).setScale(scale);
      const t = this.txt(0, -2, label, 34 * scale * 1.6, key === "btn" ? "#3a1800" : "#ffffff", { stroke: key === "btn" ? "#ffd27a" : "#151560", strokeThickness: 2 }).setOrigin(0.5);
      c.add([img, t]); c.setSize(300 * scale, 100 * scale).setInteractive({ useHandCursor: true });
      c.on("pointerover", () => this.tweens.add({ targets: c, scale: 1.06, duration: 120 }));
      c.on("pointerout", () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
      c.on("pointerdown", () => { this.sound.play("click", { volume: 0.6 }); this.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true, onComplete: cb }); });
      return c;
    }

    banner(msg) {
      if (this.bannerText) { this.tweens.killTweensOf(this.bannerText); this.bannerText.destroy(); }
      const t = this.bannerText = this.txt(W / 2, H - 40, msg, 22, "#ffffff").setOrigin(0.5).setAlpha(0);
      t.y += 30;
      this.tweens.chain({ targets: t, tweens: [
        { y: t.y - 30, alpha: 1, duration: 500, delay: 600, ease: "Back.easeOut" },
        { alpha: 0.75, duration: 3500 },
        { alpha: 0, y: t.y - 10, duration: 600 },
      ] });
    }

    shootingStar() {
      if (Math.random() < 0.4) return;
      const x = Phaser.Math.Between(100, W), y = Phaser.Math.Between(-HUD, H / 2);
      const s = this.add.image(x, y, "spark").setScale(0.5, 0.15).setAngle(150).setBlendMode("ADD").setAlpha(0);
      this.tweens.add({ targets: s, x: x - 260, y: y + 150, scaleX: 3, alpha: { from: 0.9, to: 0 }, duration: 900, ease: "Quad.easeIn", onComplete: () => s.destroy() });
    }

    updateHud() {
      const best = store.get("gghd-best-" + this.levelIdx);
      this.lvlText.setText("Level " + (this.levelIdx + 1) + " / " + levels.length);
      this.shotText.setText("Shots " + this.strokes + "  ·  Par " + this.L.par + (best ? "  ·  Best " + best : ""));
      this.muteBtn.setText(this.sound.mute ? "🔇" : "🔊");
    }

    placeBall() {
      this.ball.setPosition(this.b.x, this.b.y); this.ballGlow.setPosition(this.b.x, this.b.y);
      this.idleRing.setPosition(this.b.x, this.b.y).setVisible(!this.moving && !this.won && !this.aim);
    }

    clearHint() {
      this.hint = null; this.onTarget = false;
      this.hintLayer.each((o) => this.tweens.killTweensOf(o));
      if (this.hintK) { this.tweens.killTweensOf(this.hintK); this.hintK = null; }
      this.hintLayer.removeAll(true);
    }

    showHint() {
      if (this.moving || this.won) return;
      this.clearHint();
      const thinking = this.txt(W / 2, (H - HUD) / 2, "Finding a shot…", 22, "#ffe37a").setOrigin(0.5);
      this.hintLayer.add(thinking);
      // let the "thinking" text draw first, then run the search (about a few thousand simulated shots)
      this.time.delayedCall(60, () => {
        const h = solve(this.L, this.b.x, this.b.y);
        this.hintLayer.remove(thinking, true);
        if (!h) { this.banner("No safe shot from here. Try Restart."); return; }
        this.hint = h;
        this.hintsUsed = (this.hintsUsed || 0) + 1;
        // 1) the ball's path, as golden dots that light up from the ball outwards
        h.path.forEach((pt, i) => {
          if (i % 2) return;
          const d = this.add.image(pt[0], pt[1], "spark").setTint(0xffd84a).setBlendMode("ADD").setScale(0.32).setAlpha(0);
          this.hintLayer.add(d);
          this.tweens.add({ targets: d, alpha: 0.85, duration: 200, delay: i * 6 });
          this.tweens.add({ targets: d, scale: 0.5, duration: 500, yoyo: true, repeat: -1, delay: 600 + i * 12, ease: "Sine.easeInOut" });
        });
        // a comet that keeps running along the path
        const comet = this.add.image(h.path[0][0], h.path[0][1], "sparkle").setTint(0xfff3b0).setBlendMode("ADD").setScale(0.5);
        this.hintLayer.add(comet);
        const pts = h.path, k = this.hintK = { i: 0 };
        this.tweens.add({ targets: k, i: pts.length - 1, duration: Math.max(900, pts.length * 14), repeat: -1, repeatDelay: 300,
          onUpdate: () => { const p = pts[Math.floor(k.i)]; comet.setPosition(p[0], p[1]); } });
        // 2) how to pull: a ghost arrow from the ball, pointing the way you drag
        const g = this.add.graphics(); this.hintLayer.add(g);
        // draw it from the ball if it fits on screen, otherwise from the middle (you can start a drag anywhere)
        const fits = (x, y) => x > 30 && x < W - 30 && y > 30 && y < H - 30;
        let bx = this.b.x, by = this.b.y, ex = bx - Math.cos(h.ang) * h.pull, ey = by - Math.sin(h.ang) * h.pull;
        if (!fits(ex - Math.cos(h.ang) * 30, ey - Math.sin(h.ang) * 30)) {
          bx = W / 2 + Math.cos(h.ang) * h.pull / 2; by = H / 2 + Math.sin(h.ang) * h.pull / 2;
          ex = bx - Math.cos(h.ang) * h.pull; ey = by - Math.sin(h.ang) * h.pull;
          g.lineStyle(2, 0xffd84a, 0.9).strokeCircle(bx, by, 9);
          const start = this.txt(bx + Math.cos(h.ang) * 22, by + Math.sin(h.ang) * 22, "Press here", 12, "#ffe37a").setOrigin(0.5);
          this.hintLayer.add(start); this.tweens.add({ targets: start, alpha: { from: 1, to: 0.45 }, duration: 700, yoyo: true, repeat: -1 });
        }
        g.lineStyle(4, 0x000000, 0.35).lineBetween(bx, by, ex, ey);
        g.lineStyle(2.5, 0xffd84a, 0.95).lineBetween(bx, by, ex, ey);
        const ah = Math.atan2(ey - by, ex - bx);
        g.fillStyle(0xffd84a, 0.95).fillTriangle(ex + Math.cos(ah) * 9, ey + Math.sin(ah) * 9,
          ex + Math.cos(ah + 2.4) * 8, ey + Math.sin(ah + 2.4) * 8, ex + Math.cos(ah - 2.4) * 8, ey + Math.sin(ah - 2.4) * 8);
        const pct = Math.round((h.pull / MAX_PULL) * 100);
        const lbl = this.txt(ex - Math.cos(h.ang) * 16, ey - Math.sin(h.ang) * 16, "Pull " + pct + "%", 13, "#ffe37a").setOrigin(0.5);
        this.hintLayer.add(lbl);
        this.tweens.add({ targets: [g, lbl], alpha: { from: 1, to: 0.45 }, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.banner(h.sinks ? "Pull back along the gold arrow. The ring turns green when you're on target." : "No hole-in-one from here. This shot gets you closest.");
      });
    }

    launchVector() {
      const a = this.aim; if (!a) return null;
      let dx = a.ax - a.cx, dy = a.ay - a.cy; const len = Math.hypot(dx, dy);
      if (len < 6) return null;
      const pull = Math.min(len, MAX_PULL);
      return { vx: (dx / len) * pull * POWER, vy: (dy / len) * pull * POWER, pull };
    }

    release() {
      if (!this.aim) return;
      const v = this.launchVector(); this.aim = null;
      this.dots.forEach((d) => d.setVisible(false)); this.power.clear();
      this.tweens.add({ targets: this.ball, scaleX: (BALL_R * 2.3) / 64, scaleY: (BALL_R * 2.3) / 64, duration: 80 });
      if (!v || this.moving || this.won) return;
      this.b.vx = v.vx; this.b.vy = v.vy; this.moving = true; this.flightT = 0;
      this.clearHint();
      this.strokes++; this.updateHud();
      this.sound.play("launch", { volume: 0.5 + 0.5 * v.pull / MAX_PULL });
      this.burst.explode(10, this.b.x, this.b.y);
      this.trail.start();
      this.cameras.main.shake(90, 0.002 * v.pull / MAX_PULL);
    }

    returnToRest() {
      this.b.x = this.rest.x; this.b.y = this.rest.y; this.b.vx = this.b.vy = 0;
      this.moving = false; this.flightT = 0; this.trail.stop();
      const sc = (BALL_R * 2.3) / 64; this.ball.setScale(0);
      this.tweens.add({ targets: this.ball, scale: sc, duration: 350, delay: 250, ease: "Back.easeOut" });
    }

    crash() {
      this.burst.setParticleTint(0xff7a4a); this.burst.explode(36, this.b.x, this.b.y);
      this.sparkles.explode(10, this.b.x, this.b.y);
      this.time.delayedCall(10, () => this.burst.setParticleTint(0xffffff));
      this.cameras.main.shake(260, 0.009);
      this.sound.play("crash", { volume: 0.8 });
      this.returnToRest();
    }

    win() {
      this.won = true; this.moving = false; this.trail.stop(); this.idleRing.setVisible(false);
      const [hx, hy] = this.L.hole;
      this.sound.play("sink", { volume: 0.8 });
      this.tweens.add({ targets: this.ball, x: hx, y: hy, scale: 0, angle: 540, duration: 450, ease: "Quad.easeIn" });
      this.tweens.add({ targets: this.ballGlow, x: hx, y: hy, alpha: 0, duration: 450 });
      this.tweens.add({ targets: this.portal, scale: this.portal.scale * 1.35, duration: 220, yoyo: true, ease: "Quad.easeOut" });
      this.time.delayedCall(350, () => { this.sparkles.explode(30, hx, hy); this.burst.explode(40, hx, hy); this.cameras.main.flash(250, 180, 140, 255); });

      this.totalStrokes += this.strokes;
      const key = "gghd-best-" + this.levelIdx, prev = parseInt(store.get(key) || "0", 10);
      const newBest = !prev || this.strokes < prev;
      if (newBest) store.set(key, String(this.strokes));
      this.updateHud();
      this.time.delayedCall(900, () => this.showResult(newBest));
    }

    showResult(newBest) {
      const L = this.L, s = this.strokes, diff = s - L.par, last = this.levelIdx === levels.length - 1;
      const label = s === 1 ? "Hole in one!" : diff < 0 ? "Under par!" : diff === 0 ? "Par!" : "+" + diff + " over par";
      const nStars = diff <= -1 || s === 1 ? 3 : diff === 0 ? 2 : 1;
      const cx = W / 2, cy = (H - HUD) / 2 - 10;

      const dim = this.add.rectangle(W / 2, (H - HUD) / 2, W, H + HUD, 0x05061a, 0).setInteractive();
      this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 300 });
      const box = this.add.container(cx, cy).setScale(0.6).setAlpha(0);
      box.add(this.add.image(0, 0, "panel").setScale(0.5, 0.62));
      box.add(this.txt(0, -88, last ? "All levels done!" : label, 30, "#ffe37a").setOrigin(0.5));
      const sub = last ? "Total: " + this.totalStrokes + " shots · last hole " + label.toLowerCase()
        : s + (s === 1 ? " shot" : " shots") + " · Par " + L.par + (newBest ? " · New best!" : "");
      box.add(this.txt(0, 30, sub, 16, "#c9cdf5").setOrigin(0.5));
      const stars = [];
      for (let i = 0; i < 3; i++) {
        const st = this.add.image((i - 1) * 60, -28 - (i === 1 ? 6 : 0), "star").setScale(i === 1 ? 0.42 : 0.34).setTint(0x2a2860);
        box.add(st); stars.push(st);
      }
      this.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 420, ease: "Back.easeOut" });
      stars.slice(0, nStars).forEach((st, i) => {
        this.time.delayedCall(450 + i * 260, () => {
          st.setTint(0xffd84a);
          const sc = st.scale; st.setScale(sc * 1.8);
          this.tweens.add({ targets: st, scale: sc, duration: 300, ease: "Back.easeOut" });
          this.sparkles.explode(8, box.x + st.x, box.y + st.y);
          this.sound.play("click", { volume: 0.7, detune: i * 300 });
        });
      });
      const go = () => {
        this.cameras.main.fadeOut(300, 6, 7, 26);
        this.cameras.main.once("camerafadeoutcomplete", () => {
          if (last) this.scene.restart({ level: 0, total: 0 });
          else this.scene.restart({ level: this.levelIdx + 1, total: this.totalStrokes });
        });
      };
      const b1 = this.button(cx + 66, cy + 80, last ? "Play again" : "Next level", "btn", 0.5, go);
      const b2 = this.button(cx - 92, cy + 80, "Retry", "btn2", 0.38, () => this.scene.restart({ level: this.levelIdx, total: this.totalStrokes - this.strokes }));
      [b1, b2].forEach((b, i) => { b.setAlpha(0).y += 20; this.tweens.add({ targets: b, alpha: 1, y: b.y - 20, duration: 350, delay: 300 + i * 80, ease: "Back.easeOut" }); });
      this.tweens.add({ targets: b1, scale: 1.05, duration: 600, yoyo: true, repeat: -1, delay: 1400, ease: "Sine.easeInOut" });
    }

    update(time, delta) {
      // fixed-step physics, same as the classic version
      if (this.moving && !this.won) {
        this.acc += Math.min(delta / 1000, 0.05);
        while (this.acc >= DT && this.moving) {
          this.acc -= DT;
          const res = step(this.b, this.L);
          this.flightT += DT;
          if (this.b.bounced) { this.sound.play("bounce", { volume: 0.5 }); this.burst.explode(6, this.b.x, this.b.y); }
          if (res === "crash") { this.crash(); break; }
          if (res === "hole") { this.win(); break; }
          if (this.flightT > MAX_FLIGHT) { this.returnToRest(); break; }
          if (this.flightT > 0.5 && Math.hypot(this.b.vx, this.b.vy) < STOP_SPEED) {
            this.b.vx = this.b.vy = 0; this.moving = false; this.rest = { x: this.b.x, y: this.b.y }; this.trail.stop();
          }
        }
        if (this.moving) this.ball.angle += Math.hypot(this.b.vx, this.b.vy) * delta / 400;
      } else this.acc = 0;
      if (!this.won) this.placeBall();

      // aim preview
      const v = !this.moving && !this.won ? this.launchVector() : null;
      this.power.clear();
      if (!v) { this.dots.forEach((d) => d.setVisible(false)); return; }
      const sim = { x: this.b.x, y: this.b.y, vx: v.vx, vy: v.vy };
      let di = 0;
      for (let i = 0; i < 100 && di < this.dots.length; i++) {
        if (step(sim, this.L) !== "ok") break;
        if (i % 6 === 0) {
          const k = i / 100, pulse = 0.5 + 0.5 * Math.sin(time / 120 - i / 6);
          this.dots[di++].setVisible(true).setPosition(sim.x, sim.y).setAlpha((1 - k) * (0.6 + 0.4 * pulse)).setScale(0.42 * (1 - k * 0.6));
        }
      }
      for (; di < this.dots.length; di++) this.dots[di].setVisible(false);
      // power ring around the ball, green -> yellow -> red
      const t = v.pull / MAX_PULL;
      const col = Phaser.Display.Color.Interpolate.ColorWithColor(new Phaser.Display.Color(80, 250, 160), new Phaser.Display.Color(255, 80, 90), 100, t * 100);
      let c = Phaser.Display.Color.GetColor(col.r, col.g, col.b);
      if (this.hint) {   // matching the hint? ring goes bright green with a little tick
        let da = Math.abs(Math.atan2(v.vy, v.vx) - this.hint.ang); if (da > Math.PI) da = Math.PI * 2 - da;
        const on = da < 0.045 && Math.abs(v.pull - this.hint.pull) < 6;
        if (on && !this.onTarget) this.sound.play("click", { volume: 0.5, detune: 600 });
        this.onTarget = on;
        if (on) { c = 0x39ff88; this.power.lineStyle(9, 0x39ff88, 0.25).beginPath().arc(this.b.x, this.b.y, 17, 0, Math.PI * 2).strokePath(); }
      }
      this.power.lineStyle(5, 0x000000, 0.35).beginPath().arc(this.b.x, this.b.y, 17, 0, Math.PI * 2).strokePath();
      this.power.lineStyle(3.5, c, 1).beginPath().arc(this.b.x, this.b.y, 17, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2).strokePath();
      // squash the ball toward the pull direction
      const sc = (BALL_R * 2.3) / 64;
      this.ball.setScale(sc * (1 + 0.15 * t), sc * (1 - 0.12 * t));
      this.ball.rotation = Math.atan2(v.vy, v.vx);
    }
  }

  // ================================================================ boot (wait for the font so text never flashes)
  const start = () => window.__GGHD = new Phaser.Game({
    type: Phaser.AUTO, parent: "game", backgroundColor: "#06071a",
    width: W * ZOOM, height: (H + HUD) * ZOOM,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false },
    scene: [Preload, Play],
  });
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("700 20px Fredoka"), document.fonts.load("600 20px Fredoka")]).then(start, start);
  else start();
})();
