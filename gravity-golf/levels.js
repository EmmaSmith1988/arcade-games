// Gravity Golf levels. The play field is 800 x 500 (x right, y down).
//   start / hole : [x, y]
//   planets      : { x, y, r, m }  gravity + crash. m = mass multiplier (heavier = stronger, longer reach)
//                  { x, y, r, bh: true, mass, reach }  a black hole: tiny, very strong pull
//   rocks        : { x, y, r }      asteroids: solid, the ball bounces off them
//   walls        : [x1, y1, x2, y2] metal beams: solid, the ball bounces off them
// Every 10 levels is a new sector with its own background.
(function (root) {
  "use strict";

  const SECTORS = [
    { name: "Violet Nebula", bg: "bg" },
    { name: "Teal Expanse", bg: "bg2" },
    { name: "Ember Reach", bg: "bg3" },
  ];

  const L = [
    // ---------------------------------------------------------------- Sector 1: Violet Nebula (planets, then asteroids)
    { par: 1, hint: "Drag back anywhere, release to fire.", start: [100, 400], hole: [700, 100], planets: [] },
    { par: 2, hint: "Gravity bends your shot. Use it.", start: [100, 250], hole: [700, 250], planets: [{ x: 400, y: 250, r: 32 }] },
    { par: 2, hint: "Slingshot round the planets.", start: [100, 420], hole: [700, 80],
      planets: [{ x: 300, y: 300, r: 28 }, { x: 520, y: 190, r: 34 }] },
    { par: 3, hint: "Thread the gap.", start: [100, 250], hole: [710, 250],
      planets: [{ x: 400, y: 140, r: 42 }, { x: 400, y: 360, r: 42 }] },
    { par: 3, hint: "Heavy world. Try an orbit.", start: [90, 440], hole: [450, 70],
      planets: [{ x: 450, y: 270, r: 50, m: 1.4 }, { x: 720, y: 400, r: 22 }] },
    { par: 2, hint: "Asteroids are solid. Bounce off them.", start: [100, 250], hole: [700, 250], planets: [],
      rocks: [{ x: 400, y: 250, r: 40 }, { x: 400, y: 150, r: 26 }, { x: 400, y: 350, r: 26 }] },
    { par: 3, hint: "A wall of rock. Find the way round.", start: [100, 400], hole: [690, 110], planets: [],
      rocks: [{ x: 430, y: 60, r: 24 }, { x: 430, y: 115, r: 24 }, { x: 430, y: 170, r: 24 }, { x: 430, y: 225, r: 24 },
              { x: 430, y: 280, r: 24 }, { x: 430, y: 335, r: 24 }] },
    { par: 2, hint: "Bank it off the asteroid.", start: [110, 110], hole: [110, 390], planets: [{ x: 560, y: 250, r: 30 }],
      rocks: [{ x: 220, y: 250, r: 22 }, { x: 160, y: 250, r: 22 }, { x: 100, y: 250, r: 22 }, { x: 40, y: 250, r: 22 }, { x: 280, y: 250, r: 22 }] },
    { par: 3, hint: "Asteroid field. Pick your line.", start: [80, 250], hole: [720, 250], planets: [],
      rocks: [{ x: 240, y: 180, r: 20 }, { x: 250, y: 330, r: 24 }, { x: 340, y: 250, r: 18 }, { x: 420, y: 140, r: 26 }, { x: 430, y: 370, r: 20 },
              { x: 510, y: 250, r: 24 }, { x: 590, y: 160, r: 18 }, { x: 600, y: 340, r: 22 }, { x: 660, y: 250, r: 14 }] },
    { par: 3, hint: "Ride the planet past the belt.", start: [90, 420], hole: [700, 90], planets: [{ x: 400, y: 280, r: 46, m: 1.3 }],
      rocks: [{ x: 560, y: 120, r: 18 }, { x: 600, y: 180, r: 18 }, { x: 640, y: 240, r: 18 }, { x: 680, y: 300, r: 18 }, { x: 470, y: 90, r: 16 }] },

    // ---------------------------------------------------------------- Sector 2: Teal Expanse (metal beams)
    { par: 2, hint: "Beams are solid too. Find the gap.", start: [100, 250], hole: [700, 250], planets: [],
      walls: [[400, 0, 400, 200], [400, 300, 400, 500]] },
    { par: 3, hint: "Two gates. Line them up.", start: [90, 420], hole: [710, 80], planets: [],
      walls: [[280, 0, 280, 270], [280, 350, 280, 500], [520, 0, 520, 150], [520, 230, 520, 500]] },
    { par: 3, hint: "Round the bend.", start: [100, 400], hole: [100, 100], planets: [],
      walls: [[0, 250, 560, 250]] },
    { par: 3, hint: "The planet guards the gap.", start: [90, 250], hole: [720, 250], planets: [{ x: 430, y: 250, r: 30 }],
      walls: [[560, 0, 560, 190], [560, 310, 560, 500]] },
    { par: 3, hint: "Bank shot off the beam.", start: [100, 400], hole: [700, 400], planets: [],
      walls: [[400, 180, 400, 500], [250, 60, 550, 60]] },
    { par: 3, hint: "Zig, then zag.", start: [80, 80], hole: [720, 420], planets: [],
      walls: [[250, 0, 250, 330], [500, 170, 500, 500], [640, 0, 640, 300]] },
    { par: 2, hint: "Box with a door.", start: [100, 250], hole: [600, 250], planets: [{ x: 300, y: 110, r: 26 }],
      walls: [[520, 170, 680, 170], [680, 170, 680, 330], [520, 330, 680, 330], [520, 170, 520, 215]] },
    { par: 2, hint: "Pinball.", start: [80, 420], hole: [720, 80], planets: [],
      walls: [[200, 300, 330, 200], [470, 300, 600, 200], [300, 80, 450, 80]],
      rocks: [{ x: 400, y: 330, r: 22 }, { x: 560, y: 380, r: 18 }, { x: 650, y: 200, r: 18 }] },
    { par: 3, hint: "Two worlds, one channel.", start: [80, 250], hole: [720, 250],
      planets: [{ x: 330, y: 120, r: 36 }, { x: 470, y: 380, r: 36 }],
      walls: [[200, 250, 330, 250], [470, 250, 600, 250]] },
    { par: 3, hint: "Sector finale. Orbit the giant.", start: [80, 440], hole: [720, 60],
      planets: [{ x: 400, y: 250, r: 52, m: 1.4 }],
      walls: [[560, 0, 560, 130], [560, 200, 800, 200]],
      rocks: [{ x: 220, y: 120, r: 22 }, { x: 600, y: 400, r: 24 }] },

    // ---------------------------------------------------------------- Sector 3: Ember Reach (black holes)
    { par: 2, hint: "Black hole. Don't get too close.", start: [100, 250], hole: [700, 250],
      planets: [{ x: 400, y: 250, r: 12, bh: true, mass: 2.2, reach: 160 }] },
    { par: 2, hint: "Between two black holes.", start: [100, 250], hole: [700, 250],
      planets: [{ x: 400, y: 120, r: 12, bh: true, mass: 2, reach: 150 }, { x: 400, y: 380, r: 12, bh: true, mass: 2, reach: 150 }] },
    { par: 2, hint: "It lurks behind the goal.", start: [100, 400], hole: [620, 160],
      planets: [{ x: 720, y: 80, r: 12, bh: true, mass: 2, reach: 160 }, { x: 330, y: 260, r: 28 }] },
    { par: 4, hint: "Slingshot the black hole round the beam.", start: [100, 400], hole: [100, 100],
      planets: [{ x: 640, y: 250, r: 12, bh: true, mass: 2.4, reach: 200 }],
      walls: [[0, 250, 470, 250]] },
    { par: 3, hint: "Asteroids drift near the void.", start: [80, 250], hole: [720, 250],
      planets: [{ x: 400, y: 250, r: 12, bh: true, mass: 2, reach: 150 }],
      rocks: [{ x: 300, y: 130, r: 22 }, { x: 300, y: 370, r: 22 }, { x: 520, y: 140, r: 20 }, { x: 520, y: 360, r: 20 }, { x: 610, y: 250, r: 18 }] },
    { par: 3, hint: "Planets and a black hole.", start: [80, 420], hole: [720, 80],
      planets: [{ x: 280, y: 180, r: 34 }, { x: 520, y: 330, r: 34 }, { x: 420, y: 70, r: 12, bh: true, mass: 1.8, reach: 140 }] },
    { par: 3, hint: "Corridor of the void.", start: [80, 80], hole: [720, 420],
      planets: [{ x: 400, y: 250, r: 12, bh: true, mass: 2.2, reach: 170 }],
      walls: [[220, 0, 220, 300], [580, 200, 580, 500]] },
    { par: 3, hint: "Gatekeeper.", start: [90, 250], hole: [710, 250],
      planets: [{ x: 560, y: 250, r: 12, bh: true, mass: 1.8, reach: 130 }],
      walls: [[420, 0, 420, 190], [420, 310, 420, 500]],
      rocks: [{ x: 250, y: 160, r: 20 }, { x: 250, y: 340, r: 20 }] },
    { par: 3, hint: "Everything at once.", start: [80, 440], hole: [720, 70],
      planets: [{ x: 300, y: 300, r: 30 }, { x: 600, y: 300, r: 12, bh: true, mass: 1.8, reach: 140 }],
      walls: [[450, 0, 450, 200], [620, 140, 800, 140]],
      rocks: [{ x: 180, y: 150, r: 22 }, { x: 450, y: 420, r: 22 }] },
    { par: 3, hint: "The last hole. Good luck, pilot.", start: [80, 250], hole: [730, 250],
      planets: [{ x: 300, y: 250, r: 40, m: 1.2 }, { x: 560, y: 120, r: 12, bh: true, mass: 2, reach: 150 },
                { x: 560, y: 380, r: 12, bh: true, mass: 2, reach: 150 }],
      walls: [[650, 150, 650, 210], [650, 290, 650, 350]],
      rocks: [{ x: 450, y: 250, r: 18 }] },
  ];

  L.forEach((lv, i) => { lv.sector = Math.floor(i / 10); lv.rocks = lv.rocks || []; lv.walls = lv.walls || []; });

  const api = { levels: L, SECTORS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GGLevels = api;
})(this);
