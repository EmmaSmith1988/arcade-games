// Gravity Golf - plain JS + canvas, no dependencies.
(() => {
  const W = 800, H = 500;
  const BALL_R = 7, HOLE_R = 15;
  const DT = 1 / 120;          // fixed physics step (seconds)
  const DRAG = 0.25;           // slows the ball over time so it comes to rest
  const MAX_PULL = 140;        // max drag distance in px
  const POWER = 4.2;           // launch speed = pull * POWER
  const G = 3e6;               // gravity strength (a planet with r=30 has mass 1)
  const MAX_FLIGHT = 10;       // seconds before the ball is returned

  // Each planet: x, y, r, optional m (mass multiplier, default 1)
  const levels = [
    { par: 1, hint: "Drag back anywhere, release to fire.",
      start: [100, 400], hole: [700, 100], planets: [] },
    { par: 2, hint: "Gravity bends your shot. Use it.",
      start: [100, 250], hole: [700, 250], planets: [{ x: 400, y: 250, r: 32 }] },
    { par: 2, hint: "Slingshot round the planets.",
      start: [100, 420], hole: [700, 80],
      planets: [{ x: 300, y: 300, r: 28 }, { x: 520, y: 190, r: 34 }] },
    { par: 3, hint: "Thread the gap.",
      start: [100, 250], hole: [710, 250],
      planets: [{ x: 400, y: 140, r: 42 }, { x: 400, y: 360, r: 42 }] },
    { par: 3, hint: "Heavy world. Try an orbit.",
      start: [90, 440], hole: [450, 70],
      planets: [{ x: 450, y: 270, r: 50, m: 1.4 }, { x: 720, y: 400, r: 22 }] },
  ];

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);

  // Deterministic starfield
  const stars = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) stars.push({ x: rnd() * W, y: rnd() * H, s: rnd() * 1.6 + 0.3, a: rnd() * 0.6 + 0.2 });

  const palette = [["#ff9a8b", "#c2415d"], ["#8be9fd", "#2b6fb3"], ["#f1fa8c", "#c78b18"], ["#bd93f9", "#5b3fa6"]];

  let levelIdx = 0, strokes = 0, totalStrokes = 0;
  let ball, rest, moving, flightT, aim, trail, particles, won;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };

  function loadLevel(i) {
    levelIdx = i;
    const L = levels[i];
    strokes = 0;
    ball = { x: L.start[0], y: L.start[1], vx: 0, vy: 0 };
    rest = { x: ball.x, y: ball.y };
    moving = false; flightT = 0; aim = null; trail = []; particles = []; won = false;
    $("overlay").hidden = true;
    updateHud();
  }

  function updateHud() {
    const L = levels[levelIdx];
    $("lvl").textContent = "Level " + (levelIdx + 1) + "/" + levels.length;
    $("strokes").textContent = "Shots " + strokes + " · Par " + L.par;
    const b = store.get("gg-best-" + levelIdx);
    $("best").textContent = b ? "Best " + b : "";
    $("hint").textContent = L.hint;
  }

  // Advance a ball one step. Returns "ok" | "crash" | "hole".
  function step(b, L, withDrag) {
    for (const p of L.planets) {
      const dx = p.x - b.x, dy = p.y - b.y;
      const d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      if (d < p.r + BALL_R) return "crash";
      const m = (p.m || 1) * (p.r / 30) * (p.r / 30);
      const a = (G * m) / (d2 + 400);
      b.vx += (a * dx / d) * DT;
      b.vy += (a * dy / d) * DT;
    }
    if (withDrag) { const f = 1 - DRAG * DT; b.vx *= f; b.vy *= f; }
    b.x += b.vx * DT; b.y += b.vy * DT;
    // Bounce off the edges
    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * 0.8; }
    if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) * 0.8; }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.8; }
    if (b.y > H - BALL_R) { b.y = H - BALL_R; b.vy = -Math.abs(b.vy) * 0.8; }
    const hx = L.hole[0] - b.x, hy = L.hole[1] - b.y;
    if (hx * hx + hy * hy < (HOLE_R - 3) * (HOLE_R - 3)) return "hole";
    return "ok";
  }

  function burst(x, y, color) {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, color });
    }
  }

  function returnToRest() {
    ball.x = rest.x; ball.y = rest.y; ball.vx = ball.vy = 0;
    moving = false; flightT = 0; trail = [];
  }

  function update(dt) {
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    particles = particles.filter((p) => p.life > 0);
    if (!moving || won) return;
    const L = levels[levelIdx];
    const res = step(ball, L, true);
    flightT += dt;
    if (trail.length === 0 || flightT * 60 % 1 < dt * 60) trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 70) trail.shift();
    if (res === "crash") { burst(ball.x, ball.y, "#ff6b6b"); returnToRest(); }
    else if (res === "hole") { win(); }
    else if (flightT > MAX_FLIGHT) { returnToRest(); }
    else if (flightT > 0.5 && Math.hypot(ball.vx, ball.vy) < 10) {
      ball.vx = ball.vy = 0; moving = false; rest = { x: ball.x, y: ball.y }; trail = [];
    }
  }

  function win() {
    won = true; moving = false;
    const L = levels[levelIdx];
    burst(L.hole[0], L.hole[1], "#f1fa8c");
    totalStrokes += strokes;
    const key = "gg-best-" + levelIdx, prev = parseInt(store.get(key) || "0", 10);
    if (!prev || strokes < prev) store.set(key, String(strokes));
    const diff = strokes - L.par;
    const label = strokes === 1 ? "Hole in one!" : diff < 0 ? "Under par!" : diff === 0 ? "Par" : "+" + diff + " over par";
    const last = levelIdx === levels.length - 1;
    $("ot").textContent = last ? "All levels done!" : label;
    $("om").textContent = last
      ? "You finished in " + totalStrokes + " shots in total. Last hole: " + label + "."
      : strokes + (strokes === 1 ? " shot" : " shots") + " · Par " + L.par;
    $("next").textContent = last ? "Play again" : "Next level";
    updateHud();
    setTimeout(() => { $("overlay").hidden = false; }, 700);
  }

  function launchVector() {
    if (!aim) return null;
    let dx = aim.ax - aim.cx, dy = aim.ay - aim.cy;
    const len = Math.hypot(dx, dy);
    if (len < 6) return null;
    const pull = Math.min(len, MAX_PULL);
    dx = (dx / len) * pull * POWER; dy = (dy / len) * pull * POWER;
    return { vx: dx, vy: dy, pull };
  }

  function draw() {
    const L = levels[levelIdx];
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b0d2a"); bg.addColorStop(1, "#1a1040");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    for (const s of stars) { ctx.globalAlpha = s.a; ctx.fillStyle = "#fff"; ctx.fillRect(s.x, s.y, s.s, s.s); }
    ctx.globalAlpha = 1;

    // Planets
    L.planets.forEach((p, i) => {
      const [c1, c2] = palette[i % palette.length];
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 38 * (p.m || 1), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.setLineDash([4, 6]); ctx.stroke(); ctx.setLineDash([]);
      const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    });

    // Hole + flag
    const [hx, hy] = L.hole;
    ctx.beginPath(); ctx.arc(hx, hy, HOLE_R, 0, Math.PI * 2);
    ctx.fillStyle = "#000"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#f1fa8c"; ctx.stroke(); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy - 34); ctx.strokeStyle = "#ddd"; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx, hy - 34); ctx.lineTo(hx + 18, hy - 28); ctx.lineTo(hx, hy - 22); ctx.fillStyle = "#ff5555"; ctx.fill();

    // Trail
    trail.forEach((t, i) => {
      ctx.globalAlpha = (i / trail.length) * 0.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, BALL_R * 0.6, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Aim preview
    const v = !moving && !won ? launchVector() : null;
    if (v) {
      const sim = { x: ball.x, y: ball.y, vx: v.vx, vy: v.vy };
      for (let i = 0; i < 100; i++) {
        const r = step(sim, L, true);
        if (r !== "ok") break;
        if (i % 6 === 0) {
          ctx.globalAlpha = 1 - i / 110;
          ctx.beginPath(); ctx.arc(sim.x, sim.y, 2.5, 0, Math.PI * 2); ctx.fillStyle = "#8be9fd"; ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // power bar next to the ball
      ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillRect(ball.x - 20, ball.y + 16, 40, 4);
      ctx.fillStyle = "#8be9fd"; ctx.fillRect(ball.x - 20, ball.y + 16, 40 * (v.pull / MAX_PULL), 4);
    }

    // Ball
    if (!won) {
      const bg2 = ctx.createRadialGradient(ball.x - 2, ball.y - 2, 1, ball.x, ball.y, BALL_R);
      bg2.addColorStop(0, "#fff"); bg2.addColorStop(1, "#bbb");
      ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2); ctx.fillStyle = bg2; ctx.fill();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(p.life / 0.7, 0);
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  // Input (mouse + touch via pointer events)
  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (moving || won) return;
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e); aim = { ax: p.x, ay: p.y, cx: p.x, cy: p.y };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!aim) return;
    const p = pos(e); aim.cx = p.x; aim.cy = p.y;
  });
  function release() {
    if (!aim) return;
    const v = launchVector();
    aim = null;
    if (!v || moving || won) return;
    ball.vx = v.vx; ball.vy = v.vy;
    moving = true; flightT = 0; trail = [];
    strokes++; updateHud();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", () => { aim = null; });

  $("restart").addEventListener("click", () => { totalStrokes -= 0; loadLevel(levelIdx); });
  $("next").addEventListener("click", () => {
    if (levelIdx === levels.length - 1) { totalStrokes = 0; loadLevel(0); }
    else loadLevel(levelIdx + 1);
  });

  // Main loop with a fixed physics step
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min((now - last) / 1000, 0.05); last = now;
    while (acc >= DT) { update(DT); acc -= DT; }
    draw();
    requestAnimationFrame(frame);
  }
  loadLevel(0);
  requestAnimationFrame(frame);
})();
