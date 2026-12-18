// Gravity Golf physics + hint solver. Shared by the game (browser) and the level checker (Node).
(function (root) {
  "use strict";

  const C = {
    W: 800, H: 500, BALL_R: 7, HOLE_R: 15,
    DT: 1 / 120, DRAG: 0.5, MAX_PULL: 140, POWER: 4.2, GRAV: 2e6, MAX_FLIGHT: 7,
    PLANET_REACH: 100,          // planet gravity fades out this far (px) beyond the surface, times the planet's mass
    HOLE_PULL: 2800, HOLE_PULL_R: 110, HOLE_DAMP: 4,   // the hole pulls a nearby ball in
    SETTLE_SPEED: 150, SETTLE_DRAG: 2.6, STOP_SPEED: 20, // a slow ball brakes hard instead of drifting
    BOUNCE: 0.75,               // how much speed asteroids and beams give back
    BEAM_R: 4,                  // half the thickness of a beam
  };

  // Mass and gravity reach of a planet or black hole.
  function body(p) {
    const mass = p.mass != null ? p.mass : (p.m || 1) * (p.r / 30) * (p.r / 30);
    const reach = p.r + (p.reach != null ? p.reach : C.PLANET_REACH * (p.m || 1));
    return { mass, reach };
  }

  function bounceOff(b, nx, ny) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + C.BOUNCE) * vn * nx; b.vy -= (1 + C.BOUNCE) * vn * ny; b.bounced = true; }
  }

  // One physics step. Returns "ok" | "crash" | "hole"; sets b.bounced when the ball hits something.
  function step(b, L) {
    const DT = C.DT, R = C.BALL_R;
    b.bounced = false;
    // planets and black holes: gravity, and touching one is a crash
    for (const p of L.planets) {
      const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      if (d < p.r + R) return "crash";
      const { mass, reach } = p._b || (p._b = body(p));
      let a = (C.GRAV * mass) / (d2 + 400);
      const t = Math.min(1, Math.max(0, (d - reach * 0.55) / (reach * 0.45)));
      a *= 1 - t * t * (3 - 2 * t);   // smooth fade to zero at the edge of the reach
      b.vx += (a * dx / d) * DT; b.vy += (a * dy / d) * DT;
    }
    // the hole's pull
    const hx0 = L.hole[0] - b.x, hy0 = L.hole[1] - b.y, hd = Math.hypot(hx0, hy0);
    if (hd < C.HOLE_PULL_R && hd > 0.01) {
      const k = 1 - hd / C.HOLE_PULL_R, damp = 1 - C.HOLE_DAMP * k * DT;
      b.vx += (C.HOLE_PULL * k * hx0 / hd) * DT; b.vy += (C.HOLE_PULL * k * hy0 / hd) * DT;
      b.vx *= damp; b.vy *= damp;
    }
    const f = 1 - (Math.hypot(b.vx, b.vy) < C.SETTLE_SPEED ? C.SETTLE_DRAG : C.DRAG) * DT; b.vx *= f; b.vy *= f;
    b.x += b.vx * DT; b.y += b.vy * DT;
    // asteroids: solid circles that bounce the ball
    for (const r of L.rocks || []) {
      const dx = b.x - r.x, dy = b.y - r.y, d = Math.hypot(dx, dy), min = r.r + R;
      if (d < min && d > 0.001) { const nx = dx / d, ny = dy / d; b.x = r.x + nx * min; b.y = r.y + ny * min; bounceOff(b, nx, ny); }
    }
    // beams: solid line segments that bounce the ball
    for (const w of L.walls || []) {
      const ex = w[2] - w[0], ey = w[3] - w[1], len2 = ex * ex + ey * ey;
      const t = Math.max(0, Math.min(1, ((b.x - w[0]) * ex + (b.y - w[1]) * ey) / len2));
      const cx = w[0] + ex * t, cy = w[1] + ey * t, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), min = C.BEAM_R + R;
      if (d < min && d > 0.001) { const nx = dx / d, ny = dy / d; b.x = cx + nx * min; b.y = cy + ny * min; bounceOff(b, nx, ny); }
    }
    // edges of the screen
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.8; b.bounced = true; }
    if (b.x > C.W - R) { b.x = C.W - R; b.vx = -Math.abs(b.vx) * 0.8; b.bounced = true; }
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.8; b.bounced = true; }
    if (b.y > C.H - R) { b.y = C.H - R; b.vy = -Math.abs(b.vy) * 0.8; b.bounced = true; }
    const hx = L.hole[0] - b.x, hy = L.hole[1] - b.y;
    if (hx * hx + hy * hy < (C.HOLE_R - 3) * (C.HOLE_R - 3)) return "hole";
    return "ok";
  }

  function simulate(L, x, y, vx, vy, keepPath) {
    const b = { x, y, vx, vy }, path = keepPath ? [[x, y]] : null;
    let t = 0, res = "ok";
    while (t < C.MAX_FLIGHT) {
      res = step(b, L); t += C.DT;
      if (keepPath && Math.round(t / C.DT) % 3 === 0) path.push([b.x, b.y]);
      if (res !== "ok") break;
      if (t > 0.5 && Math.hypot(b.vx, b.vy) < C.STOP_SPEED) { res = "stop"; break; }
    }
    if (res === "ok") res = "timeout";
    if (keepPath) path.push([b.x, b.y]);
    return { res, t, x: b.x, y: b.y, path };
  }

  // Hint solver: try lots of shots from (x, y) and pick the most forgiving one that sinks the ball.
  // If nothing goes in from here, pick the shot that leaves the ball closest to the hole (by a rough path distance).
  function solve(L, x, y, opts) {
    const A = (opts && opts.A) || 180, P = (opts && opts.P) || 18, grid = [];
    const pullAt = (j) => 12 + (C.MAX_PULL - 12) * j / (P - 1);
    let sinksN = 0, crashN = 0; const df = distField(L);
    for (let i = 0; i < A; i++) {
      const ang = (i / A) * Math.PI * 2, row = [];
      for (let j = 0; j < P; j++) {
        const pull = pullAt(j), r = simulate(L, x, y, Math.cos(ang) * pull * C.POWER, Math.sin(ang) * pull * C.POWER);
        if (r.res === "hole") sinksN++; else if (r.res === "crash") crashN++;
        row.push({ ang, pull, res: r.res, t: r.t, x: r.x, y: r.y,
          miss: r.res === "crash" || r.res === "timeout" ? 1e9 : df(r.x, r.y) });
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
      let core = 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const c = grid[(i + di + A) % A][j + dj]; if (c && c.res === "hole") core++; }
      const score = core * 100 + n * 10 - grid[i][j].t;
      if (score > bestScore) { bestScore = score; best = grid[i][j]; }
    }
    const sinks = !!best;
    if (best) best = refine(L, x, y, best);
    if (!best) {
      // no hole-in-one: prefer a resting spot from which a hole-in-one exists (checked on the closest few)
      const cands = [];
      const here = df(x, y);
      for (const row of grid) for (const c of row) if (c.miss < here - 20) cands.push(c);
      if (!cands.length) for (const row of grid) for (const c of row) if (c.miss < 1e9 && Math.hypot(c.x - x, c.y - y) > 20) cands.push(c);
      cands.sort((a, b) => a.miss - b.miss);
      const quick = { A: 72, P: 10 };
      for (const c of cands.slice(0, (opts && opts.lookahead) || 12)) {
        const s = quickSinks(L, c.x, c.y, quick);
        if (s > (best ? best.next : 0)) { best = c; best.next = s; }
      }
      if (!best) best = cands[0];
      if (!best) return null;
    }
    const path = simulate(L, x, y, Math.cos(best.ang) * best.pull * C.POWER, Math.sin(best.ang) * best.pull * C.POWER, true).path;
    return { ang: best.ang, pull: best.pull, sinks, path, end: [best.x, best.y], sinkRate: sinksN / (A * P), crashRate: crashN / (A * P) };
  }

  // Fine search around a sinking shot: move to the spot furthest from any miss, so small aiming errors still go in.
  function refine(L, x, y, c) {
    const pts = [];
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
      const ang = c.ang + i * 0.25 * Math.PI / 180, pull = Math.max(12, Math.min(C.MAX_PULL, c.pull + j));
      const r = simulate(L, x, y, Math.cos(ang) * pull * C.POWER, Math.sin(ang) * pull * C.POWER);
      pts.push({ i, j, ang, pull, ok: r.res === "hole", t: r.t, x: r.x, y: r.y, res: r.res });
    }
    const fails = pts.filter((p) => !p.ok);
    let best = null, bestD = -1;
    for (const p of pts) {
      if (!p.ok) continue;
      let d = 99;   // distance to the nearest miss: 1 degree of aim ~ 4 units of pull
      for (const f of fails) d = Math.min(d, Math.hypot((p.i - f.i) * 0.25, (p.j - f.j) / 4));
      if (d > bestD) { bestD = d; best = p; }
    }
    return best ? { ang: best.ang, pull: best.pull, res: "hole", t: best.t, x: best.x, y: best.y } : c;
  }

  // Route distance to the hole around obstacles, on a 10px grid (flood fill from the hole). Cached per level.
  function distField(L) {
    if (L._df) return L._df;
    const S = 10, gw = Math.ceil(C.W / S), gh = Math.ceil(C.H / S), d = new Float32Array(gw * gh).fill(Infinity);
    const blocked = new Uint8Array(gw * gh), R = C.BALL_R + 2;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const x = gx * S + S / 2, y = gy * S + S / 2;
      let bl = false;
      for (const p of L.planets) if (Math.hypot(p.x - x, p.y - y) < p.r + R + (p.bh ? 14 : 0)) bl = true;
      for (const r of L.rocks || []) if (Math.hypot(r.x - x, r.y - y) < r.r + R) bl = true;
      for (const w of L.walls || []) {
        const ex = w[2] - w[0], ey = w[3] - w[1], t = Math.max(0, Math.min(1, ((x - w[0]) * ex + (y - w[1]) * ey) / (ex * ex + ey * ey)));
        if (Math.hypot(x - w[0] - ex * t, y - w[1] - ey * t) < C.BEAM_R + R) bl = true;
      }
      blocked[gy * gw + gx] = bl ? 1 : 0;
    }
    const q = [], hx = Math.min(gw - 1, Math.floor(L.hole[0] / S)), hy = Math.min(gh - 1, Math.floor(L.hole[1] / S));
    d[hy * gw + hx] = 0; q.push(hy * gw + hx);
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    // Dijkstra-lite: few cells, so a simple sorted queue is fine
    while (q.length) {
      let bi = 0; for (let k = 1; k < q.length; k++) if (d[q[k]] < d[q[bi]]) bi = k;
      const c = q[bi]; q[bi] = q[q.length - 1]; q.pop();
      const cx = c % gw, cy = (c - cx) / gw;
      for (const [ox, oy, w] of nb) {
        const nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const n = ny * gw + nx; if (blocked[n]) continue;
        const nd = d[c] + w * S; if (nd < d[n]) { if (d[n] === Infinity) q.push(n); d[n] = nd; }
      }
    }
    L._df = (x, y) => { const v = d[Math.min(gh - 1, Math.max(0, Math.floor(y / S))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(x / S)))]; return v === Infinity ? 1e6 : v; };
    return L._df;
  }

  // how many shots from (x, y) go in, on a coarse grid
  function quickSinks(L, x, y, o) {
    let n = 0;
    for (let i = 0; i < o.A; i++) {
      const ang = (i / o.A) * Math.PI * 2;
      for (let j = 0; j < o.P; j++) {
        const pull = 12 + (C.MAX_PULL - 12) * j / (o.P - 1);
        if (simulate(L, x, y, Math.cos(ang) * pull * C.POWER, Math.sin(ang) * pull * C.POWER).res === "hole") n++;
      }
    }
    return n;
  }

  const api = { C, step, simulate, solve, body };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GGPhysics = api;
})(this);
