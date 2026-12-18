// Gravity Golf - built with Phaser 3 and image/sound assets (sprites, particles, tweens and audio).
(() => {
  "use strict";

  // ---------------------------------------------------------------- rules, levels and physics live in physics.js and levels.js
  const { C, step, solve } = window.GGPhysics;
  const { levels, SECTORS } = window.GGLevels;
  const { W, H, BALL_R, HOLE_R, DT, MAX_PULL, POWER, MAX_FLIGHT, STOP_SPEED, PLANET_REACH } = C;
  const HUD = 60;          // a 60px HUD strip sits above the 800x500 play field
  const ZOOM = 2;          // render at 2x so art stays sharp on phones and retina screens
  const PLANET_GLOW = [0xff6a4a, 0x4ab8ff, 0xffc870, 0xb070ff];
  const SECTOR_TINT = [0x8be9fd, 0x5ff0d0, 0xffa25a];   // accent colour per sector
  const FONT = "Michroma, system-ui, sans-serif";
  const OVERLAY = 1000;    // depth of the level-complete panel and level picker: above everything in the level

  // ---------------------------------------------------------------- screen layout
  // The view grows to match the screen's shape so the game always fills it. On wide landscape phones the
  // HUD moves into side columns so the course can use the full screen height.
  const SIDE_MIN = 120;
  const VIEW = { w: W, h: H + HUD, mode: "top", cx: W / 2, cy: (H - HUD) / 2 };
  function computeView() {
    const el = document.getElementById("game");
    const vw = (el && el.clientWidth) || window.innerWidth, vh = (el && el.clientHeight) || window.innerHeight, a = vw / Math.max(1, vh);
    if (a >= (W + SIDE_MIN * 2) / (H + 20)) Object.assign(VIEW, { mode: "side", h: H + 20, w: Math.min(1500, (H + 20) * a), cx: W / 2, cy: H / 2 });
    else if (a >= W / (H + HUD)) Object.assign(VIEW, { mode: "top", h: H + HUD, w: (H + HUD) * a, cx: W / 2, cy: (H - HUD) / 2 });
    else Object.assign(VIEW, { mode: "top", w: W, h: Math.min(1600, W / a), cx: W / 2, cy: (H - HUD) / 2 });
    VIEW.w = Math.round(VIEW.w); VIEW.h = Math.round(VIEW.h);
    return VIEW;
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };
  // progress: stars per level (0-3), highest unlocked level, last level played
  const progress = {
    stars(i) { return parseInt(store.get("gghd-stars-" + i) || "0", 10); },
    unlocked() {
      let u = parseInt(store.get("gghd-unlocked") || "0", 10);
      for (let i = 0; i < levels.length; i++) if (store.get("gghd-best-" + i)) u = Math.max(u, i + 1);   // earlier saves
      return Math.min(levels.length - 1, u);
    },
    totalStars() { let n = 0; for (let i = 0; i < levels.length; i++) n += this.stars(i); return n; },
  };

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
      ["bg", "bg2", "bg3"].forEach((k) => this.load.image(k, k + ".jpg"));
      for (let i = 0; i < 3; i++) this.load.image("rock" + i, "rock" + i + ".png");
      ["beam", "cap", "bh_disk", "bh_core"].forEach((k) => this.load.image(k, k + ".png"));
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
      const last = parseInt(store.get("gghd-current") || "0", 10);
      this.scene.start("play", { level: Math.min(progress.unlocked(), Math.max(0, last)) });
    }
  }

  // ================================================================ Play scene
  class Play extends Phaser.Scene {
    constructor() { super("play"); }

    init(data) { this.levelIdx = data.level || 0; store.set("gghd-current", String(this.levelIdx)); }

    txt(x, y, s, size, color, extra) {
      return this.add.text(x, y, s, Object.assign({ fontFamily: FONT, fontSize: Math.max(11, Math.round(size * 0.78)) + "px", fontStyle: "normal", color: color || "#ffffff",
        stroke: "#0b0a24", strokeThickness: Math.max(2, size / 6) }, extra || {}))
        // sharper text on WebGL; the canvas fallback renderer draws resolution-scaled text at the wrong size, so skip it there
        .setResolution(this.game.renderer.type === Phaser.WEBGL ? ZOOM * 1.5 : 1);
    }

    create() {
      const L = this.L = levels[this.levelIdx];
      this.levelsOpen = false; this.bannerText = null; this.hintK = null;   // the scene object is reused between levels
      const cam = this.cameras.main;
      cam.setZoom(ZOOM).centerOn(VIEW.cx, VIEW.cy);
      cam.fadeIn(350, 6, 7, 26);

      // --- background: painted nebula + twinkling stars + the odd shooting star
      const sector = SECTORS[L.sector];
      this.bgImg = this.add.image(W / 2, (H - HUD) / 2, sector.bg).setDisplaySize(W, H + HUD);
      for (let i = 0; i < 40; i++) {
        const s = this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(-HUD, H), "sparkle")
          .setScale(Phaser.Math.FloatBetween(0.12, 0.3)).setAlpha(0.2).setBlendMode("ADD");
        this.tweens.add({ targets: s, alpha: { from: 0.15, to: 0.9 }, scale: s.scale * 1.4, duration: Phaser.Math.Between(900, 2600),
          yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 3000), ease: "Sine.easeInOut" });
      }
      this.time.addEvent({ delay: 4500, loop: true, callback: () => this.shootingStar() });

      // --- planets: glow, gravity ripples, rotating surface, fixed lighting, optional ring
      L.planets.filter((p) => p.bh).forEach((p, i) => this.drawBlackHole(p, i));
      L.planets.filter((p) => !p.bh).forEach((p, i) => {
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
          if (this.won || this.levelsOpen) return;
          const rp = this.add.image(p.x, p.y, "ripple").setTint(glowCol).setAlpha(0).setScale((outer * 2) / 120).setBlendMode("ADD");
          this.tweens.add({ targets: rp, scale: (p.r * 2) / 120, duration: 1900, ease: "Quad.easeIn",
            onUpdate: (tw) => rp.setAlpha(Math.sin(tw.progress * Math.PI) * 0.35), onComplete: () => rp.destroy() });
        } });
      });

      // --- asteroids and beams
      L.rocks.forEach((r, i) => {
        const rock = this.add.image(r.x, r.y, "rock" + (i % 3)).setScale((r.r * 2) / 128).setAngle(i * 67);
        this.tweens.add({ targets: rock, angle: rock.angle + (i % 2 ? 360 : -360), duration: 40000 + i * 7000, repeat: -1 });
        rock.setScale(0); this.tweens.add({ targets: rock, scale: (r.r * 2) / 128, duration: 500, delay: 100 + i * 60, ease: "Back.easeOut" });
      });
      L.walls.forEach((w, i) => {
        const len = Math.hypot(w[2] - w[0], w[3] - w[1]), ang = Math.atan2(w[3] - w[1], w[2] - w[0]);
        const beam = this.add.tileSprite((w[0] + w[2]) / 2, (w[1] + w[3]) / 2, len * 2, 16, "beam").setScale(0.5).setRotation(ang);
        const caps = [[w[0], w[1]], [w[2], w[3]]].map(([x, y]) => this.add.image(x, y, "cap").setScale(0.36));
        const lights = [[w[0], w[1]], [w[2], w[3]]].map(([x, y]) => this.add.image(x, y, "spark").setTint(SECTOR_TINT[L.sector]).setBlendMode("ADD").setScale(0.5));
        this.tweens.add({ targets: lights, alpha: { from: 1, to: 0.3 }, duration: 900, yoyo: true, repeat: -1, delay: i * 200 });
        beam.setAlpha(0); this.tweens.add({ targets: [beam], alpha: 1, duration: 400, delay: 100 + i * 80 });
      });

      // --- hole: spinning portal + waving flag
      const [hx, hy] = L.hole;
      this.portalGlow = this.add.image(hx, hy, "glow").setScale(0.4).setTint(0x9b6bff).setBlendMode("ADD").setAlpha(0.8);
      this.portal = this.add.image(hx, hy, "portal").setScale((HOLE_R * 2 * 2.2) / 128);
      this.tweens.add({ targets: this.portal, angle: -360, duration: 4000, repeat: -1 });
      this.tweens.add({ targets: this.portalGlow, scale: 0.5, alpha: 0.5, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.flag = this.add.sprite(hx + HOLE_R - 3, hy - 4, "flag").setOrigin(8 / 64, 94 / 96).setScale(0.5).play("wave");

      // --- particles
      this.trail = this.add.particles(0, 0, "spark", { lifespan: 450, speed: 8, scale: { start: 0.55, end: 0 }, alpha: { start: 0.8, end: 0 },
        tint: [0x8be9fd, 0xb38bff, 0xffffff], blendMode: "ADD", frequency: 12, emitting: false });
      this.burst = this.add.particles(0, 0, "spark", { lifespan: { min: 400, max: 900 }, speed: { min: 60, max: 260 }, scale: { start: 0.7, end: 0 },
        alpha: { start: 1, end: 0 }, blendMode: "ADD", emitting: false });
      this.sparkles = this.add.particles(0, 0, "sparkle", { lifespan: 900, speed: { min: 40, max: 180 }, scale: { start: 0.6, end: 0 },
        rotate: { min: 0, max: 360 }, blendMode: "ADD", gravityY: 120, emitting: false }).setDepth(OVERLAY + 3);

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
      this.hudBg = this.add.rectangle(W / 2, -HUD / 2, W, HUD, 0x070620, 0.55);
      this.hudBg2 = this.add.rectangle(0, 0, 10, 10, 0x070620, 0.55).setVisible(false);
      this.hudLine = this.add.rectangle(W / 2, -1, W, 2, 0x8be9fd, 0.25);
      const back = this.backTxt = this.txt(14, -HUD / 2, "‹ Arcade", 17, "#8be9fd").setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      this.levelsBtn = this.button(170, -HUD / 2, "Levels", "btn2", 0.36, () => this.showLevels());
      back.on("pointerdown", () => { window.location.href = "../index.html"; });
      this.lvlText = this.txt(W / 2, -HUD / 2 - 10, "", 20, "#ffffff").setOrigin(0.5);
      this.shotText = this.txt(W / 2, -HUD / 2 + 13, "", 14, "#c9cdf5").setOrigin(0.5);
      this.muteBtn = this.txt(W - 150, -HUD / 2, "", 22).setOrigin(0.5).setInteractive({ useHandCursor: true });
      this.muteBtn.on("pointerdown", () => { this.sound.mute = !this.sound.mute; store.set("gghd-mute", this.sound.mute ? "1" : ""); this.updateHud(); });
      this.hintBtn = this.button(W - 232, -HUD / 2, "Hint", "btn", 0.36, () => this.showHint());
      this.hintLayer = this.add.container(0, 0);
      this.hint = null; this.onTarget = false;
      this.restartBtn = this.button(W - 62, -HUD / 2, "Restart", "btn2", 0.36, () => this.scene.restart({ level: this.levelIdx }));
      this.layoutHud();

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
      if (this.levelIdx % 10 === 0) this.sectorIntro(sector);
      this.banner(L.hint);

      // --- input: drag back anywhere, release to fire
      this.input.on("pointerdown", (p, over) => {
        if (over.length || this.moving || this.won || this.levelsOpen || p.worldY < 0) return;
        this.aim = { ax: p.worldX, ay: p.worldY, cx: p.worldX, cy: p.worldY };
      });
      this.input.on("pointermove", (p) => { if (this.aim) { this.aim.cx = p.worldX; this.aim.cy = p.worldY; } });
      this.input.on("pointerup", () => this.release());
      this.input.on("gameout", () => this.release());
    }

    // positions the HUD for the current screen shape (top strip, or two side columns on wide landscape phones)
    layoutHud() {
      const cam = this.cameras.main;
      cam.setSize(this.scale.width, this.scale.height).setZoom(ZOOM).centerOn(VIEW.cx, VIEW.cy);
      if (this.bgImg) { const src = this.bgImg.texture.getSourceImage(), k = Math.max(VIEW.w / src.width, VIEW.h / src.height, W / src.width, (H + HUD) / src.height);
        this.bgImg.setPosition(VIEW.cx, VIEW.cy).setDisplaySize(src.width * k, src.height * k); }
      if (VIEW.mode === "side") {
        const sw = (VIEW.w - W) / 2, L = -sw / 2, R = W + sw / 2, top = VIEW.cy - VIEW.h / 2;
        this.hudBg.setPosition(L, VIEW.cy).setSize(sw, VIEW.h); this.hudBg.setDisplaySize(sw, VIEW.h);
        this.hudBg2.setVisible(true).setPosition(R, VIEW.cy).setSize(sw, VIEW.h); this.hudBg2.setDisplaySize(sw, VIEW.h);
        this.hudLine.setVisible(false);
        this.backTxt.setOrigin(0.5).setPosition(L, top + 32);
        this.levelsBtn.setPosition(L, top + 92);
        this.lvlText.setPosition(L, VIEW.cy - 6).setWordWrapWidth(sw - 12).setAlign("center");
        this.shotText.setPosition(L, VIEW.cy + 34).setWordWrapWidth(sw - 12).setAlign("center");
        this.shotText.setText(this.shotText.text.replace(/  ·  /g, "\n"));
        this.hintBtn.setPosition(R, top + 60); this.restartBtn.setPosition(R, top + 128); this.muteBtn.setPosition(R, VIEW.cy + VIEW.h / 2 - 40);
      } else {
        this.hudBg.setPosition(VIEW.cx, -HUD / 2).setSize(VIEW.w, HUD); this.hudBg.setDisplaySize(VIEW.w, HUD); this.hudBg2.setVisible(false);
        this.hudLine.setVisible(true).setPosition(VIEW.cx, -1).setSize(VIEW.w, 2); this.hudLine.setDisplaySize(VIEW.w, 2);
        this.backTxt.setOrigin(0, 0.5).setPosition(14, -HUD / 2); this.levelsBtn.setPosition(170, -HUD / 2);
        this.lvlText.setPosition(W / 2, -HUD / 2 - 10).setWordWrapWidth(null); this.shotText.setPosition(W / 2, -HUD / 2 + 13).setWordWrapWidth(null);
        this.hintBtn.setPosition(W - 232, -HUD / 2); this.restartBtn.setPosition(W - 62, -HUD / 2); this.muteBtn.setPosition(W - 150, -HUD / 2);
      }
      if (this.updateHud && this.lvlText) this.updateHud();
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
      this.shotText.setText(["Shots " + this.strokes, "Par " + this.L.par].concat(best ? ["Best " + best] : []).join(VIEW.mode === "side" ? "\n" : "  ·  "));
      this.muteBtn.setText(this.sound.mute ? "🔇" : "🔊");
    }

    placeBall() {
      this.ball.setPosition(this.b.x, this.b.y); this.ballGlow.setPosition(this.b.x, this.b.y);
      this.idleRing.setPosition(this.b.x, this.b.y).setVisible(!this.moving && !this.won && !this.aim);
    }

    starsFor(strokes) { const d = strokes - this.L.par; return strokes === 1 || d < 0 ? 3 : d === 0 ? 2 : 1; }

    drawBlackHole(p, i) {
      const sz = p.r * 2 / 0.3 / 256 * 1.05;   // the disk art's core is 30% of its radius
      const glow = this.add.image(p.x, p.y, "glow").setTint(0xff7a3a).setBlendMode("ADD").setAlpha(0.45).setScale((p.r * 9) / 256);
      const disk = this.add.image(p.x, p.y, "bh_disk").setScale(sz).setBlendMode("ADD");
      const disk2 = this.add.image(p.x, p.y, "bh_disk").setScale(sz * 0.82).setAlpha(0.6).setAngle(90).setBlendMode("ADD");
      const core = this.add.image(p.x, p.y, "bh_core").setScale(sz);
      this.tweens.add({ targets: disk, angle: 360, duration: 5000, repeat: -1 });
      this.tweens.add({ targets: disk2, angle: 450, duration: 3200, repeat: -1 });
      this.tweens.add({ targets: glow, alpha: 0.7, scale: glow.scale * 1.15, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      [glow, disk, disk2, core].forEach((o) => { const s0 = o.scale; o.setScale(0); this.tweens.add({ targets: o, scale: s0, duration: 700, delay: 200 + i * 150, ease: "Back.easeOut" }); });
      // dark ripples falling in show how far it reaches
      const outer = p.r + (p.reach || PLANET_REACH) * 0.7;
      this.time.addEvent({ delay: 1000, loop: true, startAt: i * 300, callback: () => {
        if (this.won || this.levelsOpen) return;
        const rp = this.add.image(p.x, p.y, "ripple").setTint(0xff8a4a).setAlpha(0).setScale((outer * 2) / 120).setBlendMode("ADD");
        this.tweens.add({ targets: rp, scale: (p.r * 2) / 120, duration: 1500, ease: "Cubic.easeIn",
          onUpdate: (tw) => rp.setAlpha(Math.sin(tw.progress * Math.PI) * 0.3), onComplete: () => rp.destroy() });
      } });
    }

    sectorIntro(sector) {
      const n = Math.floor(this.levelIdx / 10) + 1;
      const t1 = this.txt(W / 2, (H - HUD) / 2 - 18, "SECTOR " + n, 18, "#ffffff").setOrigin(0.5).setAlpha(0);
      const t2 = this.txt(W / 2, (H - HUD) / 2 + 14, sector.name.toUpperCase(), 34, Phaser.Display.Color.IntegerToColor(SECTOR_TINT[this.L.sector]).rgba).setOrigin(0.5).setAlpha(0);
      t2.setLetterSpacing && t2.setLetterSpacing(4);
      this.tweens.chain({ targets: [t1, t2], tweens: [
        { alpha: 1, duration: 600, delay: 300 }, { alpha: 1, duration: 1400 }, { alpha: 0, duration: 700 },
      ], onComplete: () => { t1.destroy(); t2.destroy(); } });
    }

    showLevels() {
      if (this.levelsOpen) return;
      this.levelsOpen = true; this.aim = null; this.clearHint();
      const layer = this.add.container(0, VIEW.mode === "side" ? 34 : 0).setDepth(OVERLAY);   // no HUD strip above the course in side layout
      const dim = this.add.rectangle(W / 2, (H - HUD) / 2, W * 4, (H + HUD) * 4, 0x05061a, 0.82).setInteractive();
      layer.add(dim);
      layer.add(this.txt(W / 2, -26, "CHOOSE A LEVEL", 22, "#ffffff").setOrigin(0.5));
      layer.add(this.txt(W / 2, -4, "Stars " + progress.totalStars() + " / " + levels.length * 3, 13, "#c9cdf5").setOrigin(0.5));
      const unlocked = progress.unlocked();
      SECTORS.forEach((sec, si) => {
        const y0 = 40 + si * 150, tint = SECTOR_TINT[si];
        layer.add(this.txt(60, y0, "SECTOR " + (si + 1) + " · " + sec.name.toUpperCase(), 13, Phaser.Display.Color.IntegerToColor(tint).rgba).setOrigin(0, 0.5));
        for (let k = 0; k < 10; k++) {
          const i = si * 10 + k; if (i >= levels.length) break;
          const x = 100 + k * 66, y = y0 + 56, open = i <= unlocked, cur = i === this.levelIdx;
          const tile = this.add.container(x, y);
          const bgR = this.add.rectangle(0, 0, 54, 64, open ? 0x1b1a4a : 0x0e0d24, 0.95).setStrokeStyle(cur ? 3 : 1.5, open ? tint : 0x3a3866, open ? 1 : 0.6);
          tile.add(bgR);
          tile.add(this.txt(0, -9, open ? String(i + 1) : "🔒", open ? 20 : 14, open ? "#ffffff" : "#555").setOrigin(0.5));
          const st = progress.stars(i);
          for (let j = 0; j < 3; j++) tile.add(this.add.image(-13 + j * 13, 18, "star").setScale(0.09).setTint(j < st ? 0xffd84a : 0x2a2860));
          if (open) {
            tile.setSize(54, 64).setInteractive({ useHandCursor: true });
            tile.on("pointerover", () => this.tweens.add({ targets: tile, scale: 1.08, duration: 100 }));
            tile.on("pointerout", () => this.tweens.add({ targets: tile, scale: 1, duration: 100 }));
            tile.on("pointerdown", () => { this.sound.play("click", { volume: 0.6 }); this.scene.restart({ level: i }); });
          }
          layer.add(tile);
        }
      });
      const close = this.button(W - 70, -26, "Close", "btn2", 0.34, () => { layer.destroy(); this.levelsOpen = false; });
      layer.add(close);
      layer.setAlpha(0); this.tweens.add({ targets: layer, alpha: 1, duration: 200 });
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

      const nStars = this.starsFor(this.strokes);
      if (nStars > progress.stars(this.levelIdx)) store.set("gghd-stars-" + this.levelIdx, String(nStars));
      if (this.levelIdx + 1 > progress.unlocked()) store.set("gghd-unlocked", String(Math.min(levels.length - 1, this.levelIdx + 1)));
      const key = "gghd-best-" + this.levelIdx, prev = parseInt(store.get(key) || "0", 10);
      const newBest = !prev || this.strokes < prev;
      if (newBest) store.set(key, String(this.strokes));
      this.updateHud();
      this.time.delayedCall(900, () => this.showResult(newBest));
    }

    showResult(newBest) {
      const L = this.L, s = this.strokes, diff = s - L.par, last = this.levelIdx === levels.length - 1;
      const label = s === 1 ? "Hole in one!" : diff < 0 ? "Under par!" : diff === 0 ? "Par!" : "+" + diff + " over par";
      const nStars = this.starsFor(s);
      const cx = W / 2, cy = (H - HUD) / 2 - 10;

      const dim = this.add.rectangle(W / 2, (H - HUD) / 2, W * 4, (H + HUD) * 4, 0x05061a, 0).setInteractive().setDepth(OVERLAY);
      this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 300 });
      const box = this.add.container(cx, cy).setScale(0.6).setAlpha(0).setDepth(OVERLAY + 1);
      box.add(this.add.image(0, 0, "panel").setScale(0.5, 0.62));
      box.add(this.txt(0, -88, last ? "All " + levels.length + " holes done!" : label, 30, "#ffe37a").setOrigin(0.5));
      const sub = last ? "Stars: " + progress.totalStars() + " / " + levels.length * 3 + " · last hole " + label.toLowerCase()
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
        if (last) { this.showLevels(); return; }
        this.cameras.main.fadeOut(300, 6, 7, 26);
        this.cameras.main.once("camerafadeoutcomplete", () => {
          this.scene.restart({ level: this.levelIdx + 1 });
        });
      };
      const b1 = this.button(cx + 66, cy + 80, last ? "All levels" : "Next level", "btn", 0.5, go);
      const b2 = this.button(cx - 92, cy + 80, "Retry", "btn2", 0.38, () => this.scene.restart({ level: this.levelIdx }));
      [b1, b2].forEach((b, i) => { b.setDepth(OVERLAY + 2); b.setAlpha(0).y += 20; this.tweens.add({ targets: b, alpha: 1, y: b.y - 20, duration: 350, delay: 300 + i * 80, ease: "Back.easeOut" }); });
      this.tweens.add({ targets: b1, scale: 1.05, duration: 600, yoyo: true, repeat: -1, delay: 1400, ease: "Sine.easeInOut" });
    }

    update(time, delta) {
      // fixed-step physics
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
  function relayout() {
    const game = window.__GGHD; if (!game) return;
    computeView();
    game.scale.setGameSize(VIEW.w * ZOOM, VIEW.h * ZOOM);
    game.scale.refresh();
    const play = game.scene.getScene("play");
    if (play && play.sys.isActive() && play.hudBg) play.layoutHud();
  }
  let rt = 0;
  const queueLayout = () => { clearTimeout(rt); rt = setTimeout(relayout, 80); setTimeout(relayout, 450); };   // iOS reports the new size a moment after rotating
  window.addEventListener("resize", queueLayout);
  window.addEventListener("orientationchange", queueLayout);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", queueLayout);

  const start = () => (computeView(), window.__GGHD = new Phaser.Game({
    type: Phaser.AUTO, parent: "game", backgroundColor: "#06071a",
    width: VIEW.w * ZOOM, height: VIEW.h * ZOOM,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false },
    scene: [Preload, Play],
  }));
  if (document.fonts && document.fonts.load) document.fonts.load("20px Michroma").then(start, start);
  else start();
})();
