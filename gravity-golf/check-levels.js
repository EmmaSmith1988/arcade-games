// Run: node check-levels.js        (or: node check-levels.js 12,13 for just those levels)
// Level checker: for every level, how forgiving it is and how many strokes the hint path needs.
const P = require("./physics.js");
const { levels } = require("./levels.js");
const only = process.argv[2] ? process.argv[2].split(",").map(Number) : null;
levels.forEach((L, i) => {
  if (only && !only.includes(i + 1)) return;
  // sanity: start/hole clear of obstacles
  const clear = ([x, y], pad) => L.planets.every(p => Math.hypot(p.x - x, p.y - y) > p.r + pad) && L.rocks.every(r => Math.hypot(r.x - x, r.y - y) > r.r + pad);
  const warn = [];
  if (!clear(L.start, 12)) warn.push("START BLOCKED"); if (!clear(L.hole, 18)) warn.push("HOLE BLOCKED");
  const t0 = Date.now();
  let x = L.start[0], y = L.start[1], strokes = 0, first = null, ok = false;
  for (let s = 0; s < 5; s++) {
    const h = P.solve(L, x, y); strokes++;
    if (!h) { warn.push("no shot"); break; }
    if (!first) first = h;
    if (h.sinks) { ok = true; break; }
    x = h.end[0]; y = h.end[1];
  }
  console.log(`L${String(i + 1).padStart(2)} par ${L.par ?? "-"} | sink ${(first.sinkRate * 100).toFixed(1).padStart(4)}% crash ${(first.crashRate * 100).toFixed(0).padStart(2)}% | hint strokes ${ok ? strokes : "FAIL"} ${warn.join(" ")} (${Date.now() - t0}ms)`);
});
