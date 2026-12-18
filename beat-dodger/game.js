// Beat Dodger - a rhythm lane-dodger. The music is generated live with the Web Audio API,
// and every wall and gem is placed so it reaches you exactly on a beat.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const cv = $("c"), g = cv.getContext("2d");
  const rand = Math.random, irand = (n) => Math.floor(rand() * n);
  const KEY = "beat-dodger-best";
  const best = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const saveBest = () => { try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) { /* ignore */ } };
  const img = (n) => { const i = new Image(); i.src = "art/" + n + ".svg"; return i; };
  const IM = { gem: img("gem-stone"), heart: img("red-heart"), star: img("glowing-star") };

  // ---------------------------------------------------------------- songs
  const SONGS = [
    { id: "neon", name: "Neon Drive", bpm: 100, art: "sunset", col: "#f472b6", sky: ["#1a0536", "#6b1a6e", "#f97316"], sun: ["#fde047", "#f43f5e"], grid: "#f472b6",
      root: 57, minor: true, chords: [[0, "m"], [-4, "M"], [3, "M"], [-2, "M"]], kick: [0, 8, 10], snare: [4, 12], hat: 2, arp: 2, blurb: "Chill · 100 BPM" },
    { id: "pixel", name: "Pixel Rush", bpm: 120, art: "joystick", col: "#22d3ee", sky: ["#020c2b", "#0f3a7a", "#22d3ee"], sun: ["#a5f3fc", "#6366f1"], grid: "#22d3ee",
      root: 60, chords: [[0, "M"], [-3, "m"], [5, "M"], [7, "M"]], kick: [0, 6, 8], snare: [4, 12], hat: 2, arp: 1, blurb: "Bouncy · 120 BPM" },
    { id: "hyper", name: "Hyperdrive", bpm: 140, art: "rocket", col: "#facc15", sky: ["#140303", "#5b0f12", "#f97316"], sun: ["#fef08a", "#ef4444"], grid: "#facc15",
      root: 52, minor: true, chords: [[0, "m"], [-4, "M"], [3, "M"], [-2, "M"]], kick: [0, 4, 8, 12], snare: [4, 12], hat: 1, arp: 1, blurb: "Intense · 140 BPM" },
  ];

  // ---------------------------------------------------------------- audio engine
  let AC = null, master = null, delayIn = null, noiseBuf = null, muted = false;
  function initAudio() {
    if (AC) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    AC = new C();
    const comp = AC.createDynamicsCompressor(); comp.connect(AC.destination);
    master = AC.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
    const dl = AC.createDelay(); dl.delayTime.value = 0.28; const fb = AC.createGain(); fb.gain.value = 0.32; const wet = AC.createGain(); wet.gain.value = 0.35;
    dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master); delayIn = dl;
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function env(node, t, peak, a, dcy) { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
  function kick(t) { const o = AC.createOscillator(), v = AC.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); env(v, t, 1, 0.003, 0.3); o.connect(v); v.connect(master); o.start(t); o.stop(t + 0.35); }
  function noise(t, hp, peak, dcy) { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), v = AC.createGain(); s.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = hp; env(v, t, peak, 0.002, dcy); s.connect(f); f.connect(v); v.connect(master); s.start(t); s.stop(t + dcy + 0.05); }
  function snare(t) { noise(t, 1200, 0.45, 0.16); const o = AC.createOscillator(), v = AC.createGain(); o.frequency.value = 190; env(v, t, 0.25, 0.002, 0.08); o.connect(v); v.connect(master); o.start(t); o.stop(t + 0.12); }
  function tone(t, m, type, peak, dcy, cutoff, toDelay) {
    const o = AC.createOscillator(), f = AC.createBiquadFilter(), v = AC.createGain();
    o.type = type; o.frequency.value = mtof(m); f.type = "lowpass"; f.frequency.value = cutoff; env(v, t, peak, 0.005, dcy);
    o.connect(f); f.connect(v); v.connect(master); if (toDelay) v.connect(delayIn); o.start(t); o.stop(t + dcy + 0.05);
  }
  function pad(t, notes, len) {
    notes.forEach((m) => [-6, 6].forEach((det) => {
      const o = AC.createOscillator(), f = AC.createBiquadFilter(), v = AC.createGain();
      o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det; f.type = "lowpass"; f.frequency.value = 900;
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.03, t + 0.3); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(f); f.connect(v); v.connect(master); o.start(t); o.stop(t + len + 0.05);
    }));
  }
  // one sixteenth-note step of the current song
  function playStep(song, step, t) {
    const s16 = step % 16, bar = Math.floor(step / 16), ch = song.chords[bar % song.chords.length];
    const root = song.root + ch[0], tones = ch[1] === "M" ? [0, 4, 7] : [0, 3, 7], lvl = Math.min(3, Math.floor(bar / 8));
    const dur = 60 / song.bpm / 4;
    if (song.kick.includes(s16)) kick(t);
    if (bar >= 1 && song.snare.includes(s16)) snare(t);
    if (bar >= 1 && s16 % song.hat === 0) noise(t, 7000, s16 % 4 === 2 ? 0.16 : 0.09, 0.04);
    if ([0, 3, 6, 8, 11, 14].includes(s16)) tone(t, root - 12, "sawtooth", 0.28, dur * 1.8, 600 + lvl * 150);
    if (bar >= 2 && s16 % song.arp === 0) { const k = (s16 / song.arp) % 4, m = root + 12 + (k === 3 ? 12 : tones[k]); tone(t, m, "square", 0.07, dur * 1.4, 2400, true); }
    if (s16 === 0) pad(t, tones.map((x) => root + x), dur * 16);
  }

  // ---------------------------------------------------------------- game state
  const S = { screen: "title", song: SONGS[0], t0: 0, paused: false, pauseAt: 0, lane: 1, laneX: 1, obs: [], parts: [], genBar: 0, step: 0, nextStep: 0,
    score: 0, combo: 0, maxCombo: 0, lives: 3, gems: 0, dodged: 0, inv: -1, shake: 0, flash: 0, over: false, lastBeat: 0 };
  let fallback0 = 0, fallbackPause = 0;
  // Game time follows the audio clock so walls land exactly on the beat. If the audio clock is frozen
  // (blocked audio, some browsers), we switch seamlessly to the system clock.
  let acStuck = false, acSeen = -1, acSeenAt = 0;
  const useAC = () => AC && AC.state === "running" && !acStuck;
  const clock = () => (useAC() ? AC.currentTime : performance.now() / 1000 - fallbackPause);
  function watchClock() {
    if (!AC || AC.state !== "running" || acStuck) return;
    const p = performance.now() / 1000;
    if (AC.currentTime !== acSeen) { acSeen = AC.currentTime; acSeenAt = p; return; }
    if (p - acSeenAt > 0.6) { acStuck = true; fallbackPause = p - AC.currentTime; }
  }
  const spb = () => 60 / S.song.bpm;
  const beatNow = () => (clock() - S.t0) / spb();
  const level = (beat) => Math.min(6, Math.floor(Math.max(0, beat) / 32));             // every 8 bars
  const travelBeats = (beat) => Math.max(1.0, 1.7 - level(beat) * 0.1) / spb();       // seconds of travel → beats

  // Builds the walls and gems for one bar. Walls never block all three lanes.
  function genBar(b) {
    const B = b * 4, L = level(B);
    if (b < 2) { for (let q = 0; q < 4; q += 2) S.obs.push({ beat: B + q + 0.5, type: "gem", lane: irand(3) }); return; }
    const pWall = Math.min(0.85, 0.42 + L * 0.08), pDouble = L >= 1 ? Math.min(0.5, 0.12 + L * 0.07) : 0;
    let prevFree = null;
    for (let q = 0; q < 4; q++) {
      if (rand() < pWall && !(L < 2 && q % 2 === 1 && rand() < 0.5)) {
        let blocked;
        if (rand() < pDouble) { const free = prevFree !== null && rand() < 0.5 ? prevFree : irand(3); blocked = [0, 1, 2].filter((x) => x !== free); prevFree = free; }
        else { blocked = [irand(3)]; prevFree = [0, 1, 2].filter((x) => !blocked.includes(x))[irand(2)]; }
        S.obs.push({ beat: B + q, type: "wall", lanes: blocked });
        if (rand() < 0.6) S.obs.push({ beat: B + q, type: "gem", lane: prevFree });
      } else if (rand() < 0.5) S.obs.push({ beat: B + q, type: "gem", lane: irand(3) });
      if (L >= 2 && rand() < 0.25) S.obs.push({ beat: B + q + 0.5, type: "gem", lane: irand(3) });
    }
  }

  function start(song) {
    S.song = song || S.song;
    initAudio();
    if (AC && AC.state !== "running") AC.resume();
    Object.assign(S, { screen: "play", paused: false, lane: 1, laneX: 1, obs: [], parts: [], genBar: 0, step: 0, score: 0, combo: 0, maxCombo: 0, lives: 3, gems: 0, dodged: 0, inv: -1, shake: 0, flash: 0, over: false, lastBeat: 0 });
    if (master) { master.gain.cancelScheduledValues(AC.currentTime); master.gain.setValueAtTime(muted ? 0 : 0.8, AC.currentTime); }
    S.t0 = clock() + 0.25; S.nextStep = S.t0;
    showScreen(null); $("hud").style.display = "flex"; $("tap").style.opacity = ".75"; setTimeout(() => ($("tap").style.opacity = "0"), 3500);
    paintHud();
  }
  function hit() {
    S.lives--; S.combo = 0; S.shake = 0.35; S.flash = 0.5; S.inv = beatNow() + 1.5; paintHud();
    burst(laneScreenX(S.laneX, 1), hitY(), "#f43f5e", 28);
    if (navigator.vibrate) try { navigator.vibrate(120); } catch (e) { /* ignore */ }
    if (S.lives <= 0) gameOver();
  }
  function gameOver() {
    S.over = true; S.screen = "over";
    if (master) master.gain.setTargetAtTime(0, AC.currentTime, 0.4);
    const b = best[S.song.id] || 0, nb = S.score > b;
    if (nb) { best[S.song.id] = S.score; saveBest(); }
    $("overT").textContent = "Game Over";
    $("stats").innerHTML = "<span>Score</span><b>" + S.score + "</b><span>Gems</span><b>" + S.gems + "</b><span>Walls dodged</span><b>" + S.dodged + "</b><span>Best combo</span><b>" + S.maxCombo + "</b><span>Reached level</span><b>" + (level(S.lastBeat) + 1) + "</b>";
    $("nb").innerHTML = nb ? '<div class="newbest">★ New best for ' + S.song.name + "! ★</div>" : "<div>Best: " + b + "</div>";
    setTimeout(() => showScreen("over"), 700);
    $("hud").style.display = "none";
  }
  const mult = () => Math.min(8, 1 + Math.floor(S.combo / 8));

  // ---------------------------------------------------------------- update
  function update(dt) {
    if (S.screen !== "play" || S.paused) return;
    watchClock();
    const now = clock(), beat = beatNow();
    S.lastBeat = beat;
    if (useAC()) {                                                                // schedule music slightly ahead
      while (S.nextStep < now + 0.15) { if (S.nextStep >= now - 0.05) playStep(S.song, S.step, S.nextStep); S.nextStep += spb() / 4; S.step++; }
    }
    while (S.genBar * 4 < beat + travelBeats(beat) + 4) genBar(S.genBar++);       // spawn bars before they are visible
    if (window.__BD_AUTO) autoPilot(beat);
    S.laneX += (S.lane - S.laneX) * Math.min(1, dt * 22);
    for (const o of S.obs) {
      if (o.done || beat < o.beat) continue;
      o.done = true;
      if (S.over) continue;
      if (o.type === "wall") {
        if (o.lanes.includes(S.lane) && beat > S.inv) hit();
        else { S.dodged++; S.combo++; S.score += 5 * mult(); S.maxCombo = Math.max(S.maxCombo, S.combo); paintHud(); }
      } else if (o.lane === S.lane) {
        S.gems++; S.combo++; S.score += 20 * mult(); S.maxCombo = Math.max(S.maxCombo, S.combo); burst(laneScreenX(o.lane, 1), hitY(), "#67e8f9", 14); popText("+" + 20 * mult(), laneScreenX(o.lane, 1), hitY() - 40);
        if (useAC()) tone(AC.currentTime, S.song.root + 24 + [0, 4, 7, 12][S.gems % 4], "triangle", 0.12, 0.18, 5000);
        paintHud();
      }
    }
    S.obs = S.obs.filter((o) => beat - o.beat < 1);
    S.parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.life -= dt; });
    S.parts = S.parts.filter((p) => p.life > 0);
    S.shake = Math.max(0, S.shake - dt); S.flash = Math.max(0, S.flash - dt);
  }
  // test helper: steer to the safest lane (prefers gems)
  function autoPilot(beat) {
    const upcoming = S.obs.filter((o) => !o.done && o.beat - beat < 1.2).sort((a, b) => a.beat - b.beat);
    const w = upcoming.find((o) => o.type === "wall");
    let safe = [0, 1, 2].filter((l) => !w || !w.lanes.includes(l));
    const gem = upcoming.find((o) => o.type === "gem" && safe.includes(o.lane) && (!w || o.beat <= w.beat));
    const target = gem ? gem.lane : safe.includes(S.lane) ? S.lane : safe[0];
    if (target !== S.lane) S.lane = target;
  }
  function move(d) { if (S.screen !== "play" || S.paused) return; S.lane = Math.max(0, Math.min(2, S.lane + d)); }

  // ---------------------------------------------------------------- drawing
  let W = 0, H = 0, DPR = 1;
  function resize() { DPR = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight; cv.width = W * DPR; cv.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); }
  window.addEventListener("resize", resize); resize();
  const vpY = () => H * 0.36, hitY = () => H * 0.8, spacing = () => Math.min(W * 0.27, 140);
  const scaleAt = (t) => 1 / (1 + 4 * (1 - Math.min(t, 1.18)));
  const laneScreenX = (lane, s) => W / 2 + (lane - 1) * spacing() * s;
  const yAt = (s) => vpY() + (hitY() - vpY()) * s;
  function burst(x, y, col, n) { for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, v = 80 + rand() * 260; S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 380, life: 0.5 + rand() * 0.4, col }); } }
  function popText(t, x, y) { S.parts.push({ x, y, vx: 0, vy: -70, life: 0.8, text: t, col: "#fde047" }); }

  function draw() {
    const song = S.song, beat = S.screen === "play" || S.screen === "over" ? beatNow() : performance.now() / 1000 * song.bpm / 60;
    const ph = ((beat % 1) + 1) % 1, pulse = Math.exp(-ph * 5);
    g.save();
    if (S.shake > 0) g.translate((rand() - 0.5) * 16 * S.shake, (rand() - 0.5) * 16 * S.shake);
    // sky
    const sky = g.createLinearGradient(0, 0, 0, vpY());
    sky.addColorStop(0, song.sky[0]); sky.addColorStop(0.6, song.sky[1]); sky.addColorStop(1, song.sky[2]);
    g.fillStyle = sky; g.fillRect(-20, -20, W + 40, vpY() + 20);
    g.fillStyle = "rgba(255,255,255,.6)";
    for (let i = 0; i < 40; i++) { const x = (i * 97.3) % W, y = (i * 53.7) % (vpY() * 0.7); g.globalAlpha = 0.3 + ((i * 13) % 7) / 10 * (0.6 + 0.4 * pulse); g.fillRect(x, y, 2, 2); }
    g.globalAlpha = 1;
    // sun
    const sr = Math.min(W, H) * 0.2 * (1 + pulse * 0.05), sx = W / 2, sy = vpY() - sr * 0.35;
    const sg = g.createLinearGradient(0, sy - sr, 0, sy + sr); sg.addColorStop(0, song.sun[0]); sg.addColorStop(1, song.sun[1]);
    g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.clip(); g.fillStyle = sg; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    g.fillStyle = song.sky[1]; for (let i = 0; i < 6; i++) { const yy = sy + sr * (0.1 + i * 0.16), hh = 2 + i * 2.2; g.fillRect(sx - sr, yy, sr * 2, hh); }
    g.restore();
    g.globalAlpha = 0.25 + pulse * 0.2; const glow = g.createRadialGradient(sx, sy, sr * 0.8, sx, sy, sr * 2.2); glow.addColorStop(0, song.sun[1]); glow.addColorStop(1, "transparent");
    g.fillStyle = glow; g.fillRect(0, 0, W, vpY()); g.globalAlpha = 1;
    // mountains
    g.fillStyle = "#12041f"; g.beginPath(); g.moveTo(0, vpY());
    for (let i = 0; i <= 12; i++) { const x = (i / 12) * W, h = (Math.sin(i * 1.7) * 0.5 + 0.5) * H * 0.07 + (i % 3) * 6; g.lineTo(x, vpY() - h); }
    g.lineTo(W, vpY()); g.fill();
    // floor
    const fl = g.createLinearGradient(0, vpY(), 0, H); fl.addColorStop(0, "#14062b"); fl.addColorStop(1, "#05010d");
    g.fillStyle = fl; g.fillRect(-20, vpY(), W + 40, H - vpY() + 20);
    g.strokeStyle = song.grid; g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const t = ((i + (beat * 2) % 1) / 14) * 1.18, s = scaleAt(t), y = yAt(s);
      if (y < vpY()) continue;
      g.globalAlpha = Math.min(1, s * 1.2) * (0.35 + pulse * 0.4); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    for (let k = -6; k <= 6; k++) {
      const x0 = W / 2 + k * spacing() * 0.2 * 0.5, x1 = W / 2 + k * spacing() * 2.6 * 0.5;
      g.globalAlpha = 0.3; g.beginPath(); g.moveTo(x0, vpY()); g.lineTo(x1, H * 1.2); g.stroke();
    }
    g.globalAlpha = 1;
    // lanes
    for (let l = 0; l < 3; l++) {
      g.fillStyle = l === S.lane ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.025)";
      const s0 = scaleAt(0), s1 = scaleAt(1.18), hw = spacing() * 0.48;
      g.beginPath(); g.moveTo(laneScreenX(l, s0) - hw * s0, yAt(s0)); g.lineTo(laneScreenX(l, s0) + hw * s0, yAt(s0)); g.lineTo(laneScreenX(l, s1) + hw * s1, yAt(s1)); g.lineTo(laneScreenX(l, s1) - hw * s1, yAt(s1)); g.fill();
    }
    // hit line
    g.strokeStyle = song.col; g.lineWidth = 3; g.globalAlpha = 0.5 + pulse * 0.5; g.shadowColor = song.col; g.shadowBlur = 14;
    g.beginPath(); g.moveTo(laneScreenX(0, 1) - spacing() * 0.6, hitY() + 22); g.lineTo(laneScreenX(2, 1) + spacing() * 0.6, hitY() + 22); g.stroke();
    g.shadowBlur = 0; g.globalAlpha = 1;
    // obstacles (far first)
    if (S.screen === "play" || S.screen === "over") {
      const tb = travelBeats(beat);
      const list = S.obs.filter((o) => o.beat - beat < tb).map((o) => ({ o, t: 1 - (o.beat - beat) / tb })).sort((a, b) => a.t - b.t);
      for (const { o, t } of list) {
        if (t < 0 || t > 1.18 || (o.type === "gem" && o.done && o.lane === S.lane)) continue;
        const s = scaleAt(t), y = yAt(s), fade = Math.min(1, t * 3);
        g.globalAlpha = fade * (t > 1 ? Math.max(0, 1 - (t - 1) * 6) : 1);
        if (o.type === "wall") {
          for (const l of o.lanes) {
            const x = laneScreenX(l, s), w = spacing() * 0.88 * s, h = 46 * s;
            g.fillStyle = song.col; g.globalAlpha *= 0.35; g.fillRect(x - w / 2 - 6 * s, y - h - 6 * s, w + 12 * s, h + 12 * s); g.globalAlpha /= 0.35;
            const wg = g.createLinearGradient(0, y - h, 0, y); wg.addColorStop(0, "#fff"); wg.addColorStop(0.25, song.col); wg.addColorStop(1, "#3b0764");
            g.fillStyle = wg; g.fillRect(x - w / 2, y - h, w, h);
            g.fillStyle = "rgba(0,0,0,.25)"; for (let k = 0; k < 4; k++) g.fillRect(x - w / 2 + (k + 0.5) * w / 4 - 1.5 * s, y - h, 3 * s, h);
          }
        } else if (!o.done) {
          const x = laneScreenX(o.lane, s), sz = 44 * s, bob = Math.sin(beat * Math.PI) * 4 * s;
          if (IM.gem.complete && IM.gem.naturalWidth) g.drawImage(IM.gem, x - sz / 2, y - sz - 6 * s + bob, sz, sz);
          else { g.fillStyle = "#67e8f9"; g.beginPath(); g.arc(x, y - sz / 2, sz / 3, 0, 7); g.fill(); }
        }
        g.globalAlpha = 1;
      }
      // player
      const px = laneScreenX(S.laneX, 1), py = hitY(), blink = beat < S.inv && Math.floor(beat * 8) % 2 === 0;
      if (!blink && !S.over) {
        g.save(); g.translate(px, py);
        g.fillStyle = song.col; g.globalAlpha = 0.25; for (let k = 1; k <= 4; k++) { g.beginPath(); g.ellipse(0, 10 + k * 9, 16 - k * 3, 6, 0, 0, 7); g.fill(); }
        g.globalAlpha = 1; g.shadowColor = song.col; g.shadowBlur = 22;
        g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -30); g.lineTo(22, 14); g.lineTo(0, 6); g.lineTo(-22, 14); g.closePath(); g.fill();
        g.shadowBlur = 0; g.fillStyle = song.col; g.beginPath(); g.moveTo(0, -18); g.lineTo(10, 6); g.lineTo(0, 2); g.lineTo(-10, 6); g.closePath(); g.fill();
        g.restore();
      }
    }
    // particles
    for (const p of S.parts) {
      g.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      if (p.text) { g.fillStyle = p.col; g.font = "900 22px system-ui"; g.textAlign = "center"; g.fillText(p.text, p.x, p.y); }
      else { g.fillStyle = p.col; g.fillRect(p.x - 3, p.y - 3, 6, 6); }
    }
    g.globalAlpha = 1;
    if (S.flash > 0) { g.fillStyle = "rgba(244,63,94," + S.flash * 0.6 + ")"; g.fillRect(-20, -20, W + 40, H + 40); }
    g.restore();
  }

  function paintHud() {
    $("score").textContent = S.score;
    $("combo").textContent = S.combo >= 2 ? "Combo " + S.combo + " · ×" + mult() : "";
    $("lives").innerHTML = [0, 1, 2].map((i) => '<img src="art/red-heart.svg" alt=""' + (i >= S.lives ? ' class="lost"' : "") + ">").join("");
  }
  function showScreen(id) { ["title", "paused", "over"].forEach((s) => $(s).classList.toggle("show", s === id)); }
  function songList() {
    $("songs").innerHTML = SONGS.map((s, i) => '<button class="song" style="--c:' + s.col + '" data-i="' + i + '"><img src="art/' + s.art + '.svg" alt=""><span><b>' + s.name + "</b><small>" + s.blurb + '</small></span><span class="best">' + (best[s.id] ? "Best<br>" + best[s.id] : "New!") + "</span></button>").join("");
  }
  function pause(on) {
    if (S.screen !== "play" || S.over) return;
    S.paused = on;
    if (AC) { if (on) AC.suspend(); else AC.resume(); }
    if (!useAC()) { if (on) S.pauseAt = performance.now() / 1000; else fallbackPause += performance.now() / 1000 - S.pauseAt; }
    showScreen(on ? "paused" : null);
  }

  // ---------------------------------------------------------------- input
  songList();
  $("songs").addEventListener("click", (e) => { const b = e.target.closest(".song"); if (b) start(SONGS[+b.dataset.i]); });
  $("again").onclick = () => start(S.song);
  $("menu").onclick = () => { S.screen = "title"; songList(); showScreen("title"); };
  $("pause").onclick = (e) => { e.stopPropagation(); pause(true); };
  $("resume").onclick = () => pause(false);
  $("quit").onclick = () => { S.paused = false; if (AC) AC.resume(); S.over = true; if (master) master.gain.setValueAtTime(0, AC.currentTime); S.screen = "title"; $("hud").style.display = "none"; songList(); showScreen("title"); };
  $("mute").onclick = () => {
    muted = !muted;
    if (master) master.gain.setValueAtTime(muted ? 0 : 0.8, AC.currentTime);
    $("mute").innerHTML = '<img src="art/' + (muted ? "muted-speaker" : "speaker-high-volume") + '.svg" alt="">' + (muted ? "Sound off" : "Sound on");
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") move(-1);
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") move(1);
    else if (e.key === "Escape" || e.key === "p") pause(!S.paused);
  });
  let sx = null;
  cv.addEventListener("pointerdown", (e) => { sx = e.clientX; });
  cv.addEventListener("pointerup", (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 30) move(dx > 0 ? 1 : -1); else move(e.clientX < W / 2 ? -1 : 1);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(true); });

  let last = performance.now();
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    update(dt); draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__BD = { S, start, SONGS, genBar, level, tick: (dt) => update(dt) };   // test hooks
})();
