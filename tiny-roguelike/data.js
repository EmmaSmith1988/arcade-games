// Tiny Roguelike: The Ember Delve - game data (cards, heroes, enemies, relics, tonics, events).
// Card text uses {key} placeholders filled from the card's values. Keys starting with "dmg" show damage after Might/Shaken.
window.TRData = (() => {
  "use strict";

  // ---------------------------------------------------------------- keywords (shown in pop-ups)
  const KW = {
    guard:   { n: "Guard", i: "checked-shield", t: "Blocks damage. Wears off at the start of your next turn." },
    might:   { n: "Might", i: "biceps", t: "Each hit of an attack deals this much extra damage." },
    exposed: { n: "Exposed", i: "broken-shield", t: "Takes 50% more damage from attacks. Goes down by 1 each turn." },
    shaken:  { n: "Shaken", i: "tornado", t: "Deals 25% less damage with attacks. Goes down by 1 each turn." },
    bleed:   { n: "Bleed", i: "blood", t: "Every time it is hit by an attack, it loses this much extra HP. Goes down by 1 each turn." },
    mark:    { n: "Mark", i: "crosshair", t: "The next attack that hits it deals this much extra damage, then the Mark is used up." },
    thorns:  { n: "Thorns", i: "thorny-vine", t: "Whenever an enemy attacks you, it takes this much damage back." },
    fortify: { n: "Fortify", i: "stone-wall", t: "Your Guard no longer wears off between turns." },
    powder:  { n: "Powder", i: "powder", t: "Captain Brine's gunpowder. Cannon cards use it all up for big damage." },
    parrot:  { n: "Polly", i: "parrot-head", t: "At the end of your turn, Polly pecks a random enemy for 3 damage per level." },
    fleeting:{ n: "Fleeting", i: "sands-of-time", t: "After you play it, this card is gone for the rest of the fight." },
    combo:   { n: "Combo", i: "claw-slashes", t: "Bonus effect if you have already played 2 or more cards this turn." },
    unplayable: { n: "Unplayable", i: "death-skull", t: "Can't be played. Just clogs up your hand." },
    regen:   { n: "Regrowth", i: "heart-plus", t: "Heals this much at the start of its turn, then goes down by 1." },
    rage:    { n: "Rage", i: "muscle-up", t: "Gains this much Might at the end of every turn." },
  };

  // ---------------------------------------------------------------- cards
  // r: 0 common, 1 rare, 2 mythic. t: attack | skill | power | curse. tg: enemy | all | self | random
  // v: values, up: values after upgrading, fx(b, v, target): what it does (b = battle helpers)
  const C = {};
  const card = (id, o) => { C[id] = Object.assign({ id, r: 0, cost: 1, t: "attack", tg: "enemy", hero: null, v: {}, up: {}, kw: [] }, o); };

  // ---- shared cards (any hero can find them)
  card("lantern", { name: "Lantern Swing", art: "lantern-flame", v: { dmg: 9 }, up: { dmg: 12 }, txt: "Deal {dmg} damage.", fx: (b, v, t) => b.attack(t, v.dmg) });
  card("whirl", { name: "Whirling Steel", art: "spinning-sword", tg: "all", v: { dmg: 5 }, up: { dmg: 8 }, txt: "Deal {dmg} damage to ALL enemies.", fx: (b, v) => b.attackAll(v.dmg) });
  card("brace", { name: "Brace", art: "armor-vest", t: "skill", tg: "self", v: { g: 8 }, up: { g: 11 }, txt: "Gain {g} Guard.", kw: ["guard"], fx: (b, v) => b.guard(v.g) });
  card("secondwind", { name: "Second Wind", art: "sprint", t: "skill", tg: "self", v: { g: 6, n: 1 }, up: { g: 9 }, txt: "Gain {g} Guard. Draw {n} card.", kw: ["guard"], fx: (b, v) => { b.guard(v.g); b.draw(v.n); } });
  card("cheapshot", { name: "Cheap Shot", art: "punch", cost: 0, v: { dmg: 4, s: 1 }, up: { dmg: 6, s: 2 }, txt: "Deal {dmg} damage. Apply {s} Shaken.", kw: ["shaken"], fx: (b, v, t) => { b.attack(t, v.dmg); b.apply(t, "shaken", v.s); } });
  card("sight", { name: "Second Sight", art: "crystal-ball", t: "skill", tg: "self", v: { n: 2 }, up: { n: 3 }, txt: "Draw {n} cards.", fx: (b, v) => b.draw(v.n) });
  card("gambit", { name: "Desperate Gambit", art: "perspective-dice-six", r: 1, t: "skill", tg: "self", cost: 0, v: { e: 2, hp: 4 }, up: { e: 3 }, txt: "Lose {hp} HP. Gain {e} energy. Fleeting.", kw: ["fleeting"], fleeting: true, fx: (b, v) => { b.loseHP(v.hp); b.energy(v.e); } });
  card("hymn", { name: "Battle Hymn", art: "drum", r: 1, t: "power", tg: "self", v: { m: 1 }, up: { cost: 0 }, txt: "At the start of each turn, gain {m} Might.", kw: ["might"], fx: (b, v) => b.addPower("hymn", v.m) });
  card("ironwill", { name: "Iron Will", art: "checked-shield", r: 1, t: "skill", tg: "self", cost: 2, v: { g: 14, m: 1 }, up: { g: 18 }, txt: "Gain {g} Guard and {m} Might.", kw: ["guard", "might"], fx: (b, v) => { b.guard(v.g); b.apply(b.P, "might", v.m); } });
  card("smoke", { name: "Smoke Screen", art: "smoke-bomb", r: 1, t: "skill", tg: "all", v: { g: 7, s: 1 }, up: { g: 10 }, txt: "Gain {g} Guard. Apply {s} Shaken to ALL enemies.", kw: ["guard", "shaken"], fx: (b, v) => { b.guard(v.g); b.applyAll("shaken", v.s); } });
  card("borrowed", { name: "Borrowed Time", art: "sands-of-time", r: 2, t: "skill", tg: "self", v: { n: 4 }, up: { cost: 0 }, txt: "Draw {n} cards. Fleeting.", kw: ["fleeting"], fleeting: true, fx: (b, v) => b.draw(v.n) });
  card("meteor", { name: "Meteor Hammer", art: "hammer-drop", r: 2, cost: 3, v: { dmg: 30, x: 2 }, up: { dmg: 40 }, txt: "Deal {dmg} damage. Apply {x} Exposed.", kw: ["exposed"], fx: (b, v, t) => { b.attack(t, v.dmg); b.apply(t, "exposed", v.x); } });

  // ---- Sir Rattlebones: Guard, Thorns, trading bones (HP) for power
  card("boneslash", { hero: "knight", name: "Bone Slash", art: "broadsword", starter: true, v: { dmg: 6 }, up: { dmg: 9 }, txt: "Deal {dmg} damage.", fx: (b, v, t) => b.attack(t, v.dmg) });
  card("bonewall", { hero: "knight", name: "Bone Wall", art: "stone-wall", t: "skill", tg: "self", starter: true, v: { g: 5 }, up: { g: 8 }, txt: "Gain {g} Guard.", kw: ["guard"], fx: (b, v) => b.guard(v.g) });
  card("skullbash", { hero: "knight", name: "Skull Bash", art: "shield-bash", cost: 2, starter: true, v: { dmg: 8, x: 2 }, up: { dmg: 11, x: 3 }, txt: "Deal {dmg} damage. Apply {x} Exposed.", kw: ["exposed"], fx: (b, v, t) => { b.attack(t, v.dmg); b.apply(t, "exposed", v.x); } });
  card("ribcage", { hero: "knight", name: "Rib Cage", art: "ribcage", t: "skill", tg: "self", v: { g: 6, th: 2 }, up: { g: 9, th: 3 }, txt: "Gain {g} Guard and {th} Thorns.", kw: ["guard", "thorns"], fx: (b, v) => { b.guard(v.g); b.apply(b.P, "thorns", v.th); } });
  card("rattle", { hero: "knight", name: "Rattle", art: "skeleton", t: "skill", tg: "all", cost: 0, v: { s: 1 }, up: { s: 2 }, txt: "Apply {s} Shaken to ALL enemies. Fleeting.", kw: ["shaken", "fleeting"], fleeting: true, fx: (b, v) => b.applyAll("shaken", v.s) });
  card("gravestrike", { hero: "knight", name: "Grave Strike", art: "scythe", v: { dmg: 6, per: 2 }, up: { dmg: 8, per: 3 }, txt: "Deal {dmg} damage, plus {per} more for each Thorns you have.", kw: ["thorns"],
    fx: (b, v, t) => b.attack(t, v.dmg + v.per * (b.P.thorns || 0)) });
  card("bonetoss", { hero: "knight", name: "Bone Toss", art: "broken-bone", v: { dmg: 4, h: 2 }, up: { dmg: 6 }, txt: "Deal {dmg} damage {h} times.", fx: (b, v, t) => b.attack(t, v.dmg, v.h) });
  card("marrow", { hero: "knight", name: "Marrow Feast", art: "bone-gnawer", r: 1, t: "skill", tg: "self", v: { h: 6, g: 6 }, up: { h: 9 }, txt: "Heal {h} HP. Gain {g} Guard. Fleeting.", kw: ["guard", "fleeting"], fleeting: true, fx: (b, v) => { b.heal(v.h); b.guard(v.g); } });
  card("bulwark", { hero: "knight", name: "Spiked Bulwark", art: "spiked-shell", r: 1, t: "power", tg: "self", cost: 2, v: {}, up: { cost: 1 }, txt: "Fortify: your Guard no longer wears off between turns.", kw: ["fortify", "guard"], fx: (b) => b.addPower("fortify", 1) });
  card("crash", { hero: "knight", name: "Bulwark Crash", art: "shield-impact", r: 1, tg: "all", v: { pct: 50 }, up: { pct: 75 }, txt: "Deal damage equal to {pct}% of your Guard to ALL enemies.", kw: ["guard"], fx: (b, v) => b.attackAll(Math.floor((b.P.guard * v.pct) / 100), 1, true) });
  card("deathrattle", { hero: "knight", name: "Death Rattle", art: "death-skull", r: 1, cost: 2, v: { dmg: 14 }, up: { dmg: 19 }, txt: "Deal {dmg} damage. If it kills, gain 1 energy and draw 1 card.",
    fx: (b, v, t) => { b.attack(t, v.dmg); if (t.hp <= 0) { b.energy(1); b.draw(1); } } });
  card("gravewall", { hero: "knight", name: "Grave Ward", art: "tombstone", t: "skill", tg: "self", cost: 2, v: { g: 12 }, up: { g: 16 }, txt: "Gain {g} Guard.", kw: ["guard"], fx: (b, v) => b.guard(v.g) });
  card("sacrifice", { hero: "knight", name: "Sacrificial Rib", art: "bone-mace", t: "skill", tg: "self", cost: 0, v: { hp: 3, e: 1, n: 1 }, up: { hp: 2, n: 2 }, txt: "Lose {hp} HP. Gain {e} energy. Draw {n}.", fx: (b, v) => { b.loseHP(v.hp); b.energy(v.e); b.draw(v.n); } });
  card("unholy", { hero: "knight", name: "Unholy Resolve", art: "haunting", r: 2, t: "power", tg: "self", cost: 2, v: { d: 3 }, up: { d: 5 }, txt: "Whenever you gain Guard, deal {d} damage to a random enemy.", kw: ["guard"], fx: (b, v) => b.addPower("unholy", v.d) });
  card("necro", { hero: "knight", name: "Necrotic Surge", art: "grim-reaper", r: 2, cost: 2, tg: "all", v: { dmg: 10, h: 3 }, up: { dmg: 14 }, txt: "Deal {dmg} damage to ALL enemies. Heal {h} HP for each enemy hit.",
    fx: (b, v) => { const n = b.living().length; b.attackAll(v.dmg); b.heal(v.h * n); } });

  // ---- Vex the Shadow: Mark, Bleed and Combo
  card("quickcut", { hero: "ninja", name: "Quick Cut", art: "stiletto", starter: true, v: { dmg: 6 }, up: { dmg: 9 }, txt: "Deal {dmg} damage.", fx: (b, v, t) => b.attack(t, v.dmg) });
  card("vanish", { hero: "ninja", name: "Vanish", art: "invisible", t: "skill", tg: "self", starter: true, v: { g: 5 }, up: { g: 8 }, txt: "Gain {g} Guard.", kw: ["guard"], fx: (b, v) => b.guard(v.g) });
  card("markprey", { hero: "ninja", name: "Mark Prey", art: "crosshair", t: "skill", cost: 0, starter: true, v: { mk: 5, n: 1 }, up: { mk: 8 }, txt: "Apply {mk} Mark. Draw {n} card.", kw: ["mark"], fx: (b, v, t) => { b.apply(t, "mark", v.mk); b.draw(v.n); } });
  card("twinfang", { hero: "ninja", name: "Twin Fangs", art: "daggers", starter: true, v: { dmg: 4, h: 2, bl: 1 }, up: { dmg: 5, bl: 2 }, txt: "Deal {dmg} damage {h} times. Apply {bl} Bleed.", kw: ["bleed"], fx: (b, v, t) => { b.apply(t, "bleed", v.bl); b.attack(t, v.dmg, v.h); } });
  card("stars", { hero: "ninja", name: "Throwing Stars", art: "ninja-star", tg: "random", v: { dmg: 3, h: 3 }, up: { dmg: 4 }, txt: "Deal {dmg} damage to a random enemy {h} times.", fx: (b, v) => { for (let i = 0; i < v.h; i++) b.attack(b.randomEnemy(), v.dmg); } });
  card("openvein", { hero: "ninja", name: "Open Vein", art: "bleeding-wound", v: { dmg: 5, bl: 3 }, up: { dmg: 7, bl: 4 }, txt: "Apply {bl} Bleed. Deal {dmg} damage.", kw: ["bleed"], fx: (b, v, t) => { b.apply(t, "bleed", v.bl); b.attack(t, v.dmg); } });
  card("shadowstep", { hero: "ninja", name: "Shadowstep", art: "shadow-follower", t: "skill", tg: "self", cost: 0, v: { g: 4, n: 1 }, up: { g: 6 }, txt: "Gain {g} Guard. Draw {n} card.", kw: ["guard"], fx: (b, v) => { b.guard(v.g); b.draw(v.n); } });
  card("flurry", { hero: "ninja", name: "Flurry", art: "claw-slashes", cost: 0, v: { dmg: 3, cb: 5 }, up: { dmg: 4, cb: 7 }, txt: "Deal {dmg} damage. Combo: deal {cb} more.", kw: ["combo"], fx: (b, v, t) => b.attack(t, v.dmg + (b.combo() ? v.cb : 0)) });
  card("expose", { hero: "ninja", name: "Expose Weakness", art: "eye-target", t: "skill", v: { x: 2, mk: 4 }, up: { x: 3 }, txt: "Apply {x} Exposed and {mk} Mark.", kw: ["exposed", "mark"], fx: (b, v, t) => { b.apply(t, "exposed", v.x); b.apply(t, "mark", v.mk); } });
  card("feint", { hero: "ninja", name: "Feint", art: "cloak-dagger", t: "skill", tg: "self", v: { g: 6, n: 2 }, up: { g: 9 }, txt: "Gain {g} Guard. Combo: draw {n} cards.", kw: ["guard", "combo"], fx: (b, v) => { const c = b.combo(); b.guard(v.g); if (c) b.draw(v.n); } });
  card("deathmark", { hero: "ninja", name: "Death Mark", art: "target-arrows", r: 1, t: "skill", v: { mk: 12 }, up: { mk: 18 }, txt: "Apply {mk} Mark. Fleeting.", kw: ["mark", "fleeting"], fleeting: true, fx: (b, v, t) => b.apply(t, "mark", v.mk) });
  card("hemorrhage", { hero: "ninja", name: "Hemorrhage", art: "blood", r: 1, t: "skill", v: {}, up: { cost: 0 }, txt: "Double an enemy's Bleed.", kw: ["bleed"], fx: (b, v, t) => b.apply(t, "bleed", t.bleed || 0) });
  card("caltrops", { hero: "ninja", name: "Caltrops", art: "caltrops", r: 1, t: "power", tg: "self", v: { bl: 2 }, up: { bl: 3 }, txt: "Whenever an enemy attacks you, it gains {bl} Bleed.", kw: ["bleed"], fx: (b, v) => b.addPower("caltrops", v.bl) });
  card("bladedance", { hero: "ninja", name: "Blade Dance", art: "sword-spin", r: 1, cost: 2, v: { dmg: 4, h: 4 }, up: { dmg: 5 }, txt: "Deal {dmg} damage {h} times.", fx: (b, v, t) => b.attack(t, v.dmg, v.h) });
  card("assassinate", { hero: "ninja", name: "Assassinate", art: "backstab", r: 2, cost: 2, v: { dmg: 18 }, up: { dmg: 24 }, txt: "Deal {dmg} damage. Its Mark counts three times.", kw: ["mark"], fx: (b, v, t) => { t.mark = (t.mark || 0) * 3; b.attack(t, v.dmg); } });
  card("razorwind", { hero: "ninja", name: "Razor Wind", art: "whirlwind", r: 2, t: "power", tg: "self", v: { bl: 1 }, up: { bl: 2 }, txt: "Whenever you play an attack, apply {bl} Bleed to ALL enemies.", kw: ["bleed"], fx: (b, v) => b.addPower("razor", v.bl) });

  // ---- Captain Brine: Powder & cannons, Polly the parrot, plunder
  card("cutlass", { hero: "pirate", name: "Cutlass Slash", art: "sabers-choc", starter: true, v: { dmg: 6 }, up: { dmg: 9 }, txt: "Deal {dmg} damage.", fx: (b, v, t) => b.attack(t, v.dmg) });
  card("duck", { hero: "pirate", name: "Duck & Cover", art: "anchor", t: "skill", tg: "self", starter: true, v: { g: 5 }, up: { g: 8 }, txt: "Gain {g} Guard.", kw: ["guard"], fx: (b, v) => b.guard(v.g) });
  card("loadpowder", { hero: "pirate", name: "Load Powder", art: "powder", t: "skill", tg: "self", starter: true, v: { pw: 2, g: 3 }, up: { pw: 3 }, txt: "Gain {pw} Powder and {g} Guard.", kw: ["powder", "guard"], fx: (b, v) => { b.apply(b.P, "powder", v.pw); b.guard(v.g); } });
  card("broadside", { hero: "pirate", name: "Broadside", art: "cannon", cost: 2, starter: true, v: { dmg: 5, per: 5 }, up: { dmg: 8, per: 6 }, txt: "Deal {dmg} damage, plus {per} for each Powder. Uses all Powder.", kw: ["powder"],
    fx: (b, v, t) => { const p = b.P.powder || 0; b.P.powder = 0; b.attack(t, v.dmg + v.per * p); } });
  card("squawk", { hero: "pirate", name: "Squawk!", art: "parrot-head", t: "skill", tg: "self", v: { p: 1, n: 1 }, up: { cost: 0 }, txt: "Polly levels up by {p}. Draw {n} card.", kw: ["parrot"], fx: (b, v) => { b.apply(b.P, "parrot", v.p); b.draw(v.n); } });
  card("plunder", { hero: "pirate", name: "Plunder", art: "two-coins", v: { dmg: 7, gold: 3 }, up: { dmg: 10, gold: 5 }, txt: "Deal {dmg} damage. Gain {gold} gold.", fx: (b, v, t) => { b.attack(t, v.dmg); b.gold(v.gold); } });
  card("swab", { hero: "pirate", name: "Swab the Deck", art: "ship-wheel", t: "skill", tg: "self", v: { g: 7, pw: 1 }, up: { g: 10 }, txt: "Gain {g} Guard and {pw} Powder.", kw: ["guard", "powder"], fx: (b, v) => { b.guard(v.g); b.apply(b.P, "powder", v.pw); } });
  card("grog", { hero: "pirate", name: "Grog", art: "beer-stein", t: "skill", tg: "self", cost: 0, v: { e: 2 }, up: { e: 3 }, txt: "Gain {e} energy. Add a Hangover to your discard pile.", fx: (b, v) => { b.energy(v.e); b.addCard("hangover", "discard"); } });
  card("keg", { hero: "pirate", name: "Powder Keg", art: "powder-bag", t: "skill", tg: "self", v: { pw: 3 }, up: { pw: 4 }, txt: "Gain {pw} Powder.", kw: ["powder"], fx: (b, v) => b.apply(b.P, "powder", v.pw) });
  card("hook", { hero: "pirate", name: "Hook Hand", art: "hook", v: { dmg: 5, n: 1 }, up: { dmg: 8 }, txt: "Deal {dmg} damage. Draw {n} card.", fx: (b, v, t) => { b.attack(t, v.dmg); b.draw(v.n); } });
  card("barrage", { hero: "pirate", name: "Cannon Barrage", art: "cannon-ball", r: 1, tg: "all", cost: 2, v: { dmg: 4, per: 4 }, up: { dmg: 7 }, txt: "Deal {dmg} damage, plus {per} per Powder, to ALL enemies. Uses all Powder.", kw: ["powder"],
    fx: (b, v) => { const p = b.P.powder || 0; b.P.powder = 0; b.attackAll(v.dmg + v.per * p); } });
  card("trained", { hero: "pirate", name: "Trained Parrot", art: "feather", r: 1, t: "power", tg: "self", v: {}, up: { cost: 0 }, txt: "Polly pecks twice at the end of each turn.", kw: ["parrot"], fx: (b) => b.addPower("trained", 1) });
  card("map", { hero: "pirate", name: "Treasure Map", art: "treasure-map", r: 1, t: "skill", tg: "self", v: { n: 2, gold: 10 }, up: { gold: 18 }, txt: "Draw {n} cards. Gain {gold} gold. Fleeting.", kw: ["fleeting"], fleeting: true, fx: (b, v) => { b.draw(v.n); b.gold(v.gold); } });
  card("keelhaul", { hero: "pirate", name: "Keelhaul", art: "kraken-tentacle", r: 1, cost: 2, v: { dmg: 15, x: 2 }, up: { dmg: 20 }, txt: "Deal {dmg} damage. Apply {x} Exposed.", kw: ["exposed"], fx: (b, v, t) => { b.attack(t, v.dmg); b.apply(t, "exposed", v.x); } });
  card("chest", { hero: "pirate", name: "Dead Man's Chest", art: "open-treasure-chest", r: 2, t: "skill", tg: "self", cost: 2, v: { per: 8 }, up: { cost: 1 }, txt: "Gain 1 Guard for every {per} gold you carry (max 40).", kw: ["guard"], fx: (b, v) => b.guard(Math.min(40, Math.floor(b.goldNow() / v.per))) });
  card("kraken", { hero: "pirate", name: "Kraken's Call", art: "trident", r: 2, tg: "all", cost: 3, v: { dmg: 8, h: 3 }, up: { dmg: 11 }, txt: "Deal {dmg} damage to ALL enemies {h} times.", fx: (b, v) => b.attackAll(v.dmg, v.h) });

  // ---- curses / statuses that enemies add
  card("hangover", { name: "Hangover", art: "beer-stein", t: "curse", tg: "self", unplayable: true, cost: -1, txt: "Unplayable. Fleeting at the end of turn.", kw: ["unplayable"], endFleeting: true, fx: () => {} });
  card("rot", { name: "Rot", art: "poison-bottle", t: "curse", tg: "self", unplayable: true, cost: -1, txt: "Unplayable. If it's in your hand at the end of your turn, lose 2 HP.", kw: ["unplayable"], endHurt: 2, fx: () => {} });
  card("scorch", { name: "Scorch", art: "flame", t: "curse", tg: "self", unplayable: true, cost: -1, txt: "Unplayable. If it's in your hand at the end of your turn, take 3 damage.", kw: ["unplayable"], endHurt: 3, endFleeting: true, fx: () => {} });

  // ---------------------------------------------------------------- heroes
  const HEROES = {
    knight: { name: "Sir Rattlebones", title: "The Undying Knight", hp: 80, sprite: "knight", color: 0xe8d6a8, relic: "phylactery",
      deck: { boneslash: 4, bonewall: 4, skullbash: 1, ribcage: 1 },
      blurb: "A loyal skeleton knight who simply refuses to stay dead. Stacks Guard and Thorns, and trades bones for power." },
    ninja: { name: "Vex", title: "The Shadow", hp: 68, sprite: "ninja", color: 0x9aa3ff, relic: "smokepouch",
      deck: { quickcut: 4, vanish: 4, markprey: 1, twinfang: 1 },
      blurb: "Fast and deadly. Marks a target, opens wounds that bleed on every hit, and chains cheap cards into Combos." },
    pirate: { name: "Captain Brine", title: "The Salt-Soaked", hp: 74, sprite: "pirate", color: 0xff9a7a, relic: "polly",
      deck: { cutlass: 4, duck: 4, loadpowder: 1, broadside: 1 },
      blurb: "Loads gunpowder for huge cannon blasts, plunders gold mid-fight, and never travels without Polly the parrot." },
  };

  // ---------------------------------------------------------------- relics
  const RELICS = {
    phylactery: { hero: true, name: "Phylactery", art: "skull-crossed-bones", txt: "The first time you would die this run, you rise again with 30% HP." },
    smokepouch: { hero: true, name: "Smoke Pouch", art: "smoke-bomb", txt: "Draw 2 extra cards on the first turn of every fight." },
    polly:      { hero: true, name: "Polly", art: "parrot-head", txt: "Start every fight with Polly at level 1." },
    ember:     { name: "Ember Charm", art: "fire-ring", txt: "At the start of your turn, deal 3 damage to a random enemy." },
    locket:    { name: "Rusty Locket", art: "pendant-key", txt: "+10 max HP." },
    whetstone: { name: "Whetstone", art: "relic-blade", txt: "Start every fight with 1 Might." },
    totem:     { name: "Iron Totem", art: "totem", txt: "Start every fight with 8 Guard." },
    ring:      { name: "Merchant's Ring", art: "ring", txt: "Gain 25% more gold." },
    horseshoe: { name: "Lucky Horseshoe", art: "horseshoe", txt: "Card rewards show 4 cards instead of 3." },
    herbs:     { name: "Healing Herbs", art: "heart-plus", txt: "Heal 6 HP after every fight." },
    feather:   { name: "Black Feather", art: "quill", txt: "The first card you play each fight costs 0." },
    hourglass: { name: "Cracked Hourglass", art: "hourglass", txt: "Draw 1 extra card every turn." },
    bracer:    { name: "Thorn Bracer", art: "thorny-vine", txt: "Start every fight with 3 Thorns." },
    drum:      { name: "War Drum", art: "drum", txt: "Every 3rd turn, gain 1 extra energy." },
    lantern:   { name: "Old Lantern", art: "lantern-flame", txt: "Gain 1 extra energy on the first turn of every fight." },
    bandolier: { name: "Bandolier", art: "swap-bag", txt: "You can carry 1 more tonic." },
    crown:     { name: "Ember Crown", art: "jewel-crown", boss: true, txt: "Gain 1 extra energy every turn. Card rewards show 1 fewer card." },
    eye:       { name: "Seer's Eye", art: "crystal-ball", boss: true, txt: "Draw 2 extra cards every turn." },
  };

  // ---------------------------------------------------------------- tonics (one-use potions)
  const TONICS = {
    heal:   { name: "Healing Tonic", art: "health-potion", col: 0xff5a6a, txt: "Heal 15 HP.", fx: (b) => b.heal(15) },
    fire:   { name: "Fire Flask", art: "fizzing-flask", col: 0xff9a3a, tg: "all", txt: "Deal 12 damage to ALL enemies.", fx: (b) => b.attackAll(12, 1, true) },
    iron:   { name: "Ironskin Draught", art: "round-potion", col: 0x9ab0c8, txt: "Gain 12 Guard.", fx: (b) => b.guard(12) },
    rage:   { name: "Rage Brew", art: "bubbling-flask", col: 0xd04040, txt: "Gain 3 Might.", fx: (b) => b.apply(b.P, "might", 3) },
    swift:  { name: "Swift Elixir", art: "drink-me", col: 0x5ad0ff, txt: "Draw 3 cards.", fx: (b) => b.draw(3) },
    bolt:   { name: "Bottled Lightning", art: "bottled-bolt", col: 0xffe050, txt: "Gain 2 energy.", fx: (b) => b.energy(2) },
  };

  // ---------------------------------------------------------------- enemies
  // moves: a = attack dmg, h = hits, g = guard, m = might, x/s = Exposed/Shaken on you, add = curse card, heal, bl = Bleed on you
  const E = {
    slime:    { name: "Bog Slime", hp: [14, 18], scale: 0.62, moves: [{ a: 6 }, { a: 3, s: 1 }, { g: 6 }, { a: 8 }] },
    bat:      { name: "Crypt Bat", hp: [10, 13], scale: 0.62, fly: true, moves: [{ a: 3, h: 2 }, { g: 5 }, { a: 5 }] },
    skull:    { name: "Skull Hopper", hp: [17, 21], scale: 0.6, moves: [{ a: 7 }, { m: 2 }, { a: 5 }] },
    skeleton: { name: "Rattler", hp: [20, 24], scale: 0.78, moves: [{ a: 8 }, { g: 7, a: 4 }, { a: 10 }] },
    zombie:   { name: "Shambler", hp: [28, 32], scale: 0.72, moves: [{ add: "rot" }, { a: 11 }, { a: 7, g: 5 }] },
    ghost:    { name: "Wisp", hp: [18, 22], scale: 0.7, fly: true, moves: [{ g: 8 }, { a: 5, x: 1 }, { a: 9 }] },
    wailer:   { name: "The Wailing Skull", elite: true, hp: [62, 66], scale: 0.95, fly: true, moves: [{ s: 2, x: 1 }, { a: 13 }, { a: 6, h: 2 }, { g: 12, m: 2 }] },
    gravemaw: { name: "Gravemaw, Crypt Fiend", boss: true, hp: [112, 112], scale: 1.25, moves: [{ a: 12 }, { m: 2, g: 10 }, { a: 5, h: 3 }, { x: 1, s: 1, add: "rot" }, { a: 18 }] },
    sporeling:{ name: "Sporeling", hp: [24, 28], scale: 0.72, moves: [{ s: 1, a: 4 }, { a: 8 }, { heal: 6, g: 4 }] },
    toad:     { name: "Bog Toad", hp: [28, 32], scale: 0.62, moves: [{ a: 9 }, { g: 9 }, { a: 5, h: 2 }] },
    spikeslime: { name: "Thornback Slime", hp: [34, 38], scale: 0.7, thorns: 3, moves: [{ a: 10 }, { g: 10 }, { a: 7, x: 1 }] },
    crab:     { name: "Mire Crab", hp: [30, 34], scale: 0.68, moves: [{ g: 12 }, { a: 7, h: 2 }, { a: 12 }] },
    fungalking: { name: "The Fungal King", elite: true, hp: [96, 102], scale: 1.0, moves: [{ s: 1, x: 1, a: 6 }, { a: 18 }, { heal: 12, m: 2 }, { a: 7, h: 2 }] },
    warlord:  { name: "Gutsnarl, Bog Warlord", boss: true, hp: [150, 150], scale: 1.25, moves: [{ m: 2, g: 12 }, { a: 7, h: 3 }, { a: 20 }, { x: 2, s: 1 }, { a: 10, h: 2 }] },
    imp:      { name: "Hex Imp", hp: [26, 30], scale: 0.7, fly: true, moves: [{ x: 2 }, { a: 10 }, { a: 6, h: 2 }] },
    hornslime:{ name: "Horned Magma Slime", hp: [40, 44], scale: 0.66, moves: [{ a: 14 }, { g: 14 }, { a: 9, m: 1 }] },
    whelp:    { name: "Ember Whelp", hp: [34, 38], scale: 0.72, fly: true, moves: [{ add: "scorch", a: 6 }, { a: 12 }, { g: 8, m: 1 }] },
    duke:     { name: "Infernal Duke", elite: true, hp: [140, 146], scale: 1.0, moves: [{ m: 3, g: 14 }, { a: 9, h: 2 }, { a: 22 }, { x: 2, s: 2, add: "scorch" }] },
    cinderwing: { name: "Cinderwing, the Ember Wyrm", boss: true, hp: [220, 220], scale: 1.45, fly: true, moves: [{ a: 10, h: 2, add: "scorch" }, { m: 2, g: 16 }, { a: 28 }, { s: 2, x: 1 }, { a: 7, h: 4 }] },
  };
  // encounter pools per act
  const ACTS = [
    { name: "The Sunken Crypt", bg: "bg_crypt", tint: 0x7a8aff,
      easy: [["slime", "bat"], ["skull"], ["bat", "bat", "slime"]], mid: [["skeleton", "slime"], ["zombie"], ["ghost", "bat"], ["skull", "skull"]],
      hard: [["skeleton", "ghost", "bat"], ["zombie", "skull"], ["skeleton", "skeleton"]], elite: [["wailer"]], boss: ["gravemaw"] },
    { name: "The Witchwood Mire", bg: "bg_swamp", tint: 0x6affc8,
      easy: [["sporeling", "slime"], ["toad"], ["crab"]], mid: [["toad", "sporeling"], ["spikeslime"], ["crab", "sporeling"]],
      hard: [["spikeslime", "toad"], ["crab", "crab"], ["sporeling", "sporeling", "toad"]], elite: [["fungalking"]], boss: ["warlord"] },
    { name: "Ember Peak", bg: "bg_ember", tint: 0xff8a4a,
      easy: [["imp", "imp"], ["hornslime"], ["whelp"]], mid: [["whelp", "imp"], ["hornslime", "imp"], ["whelp", "whelp"]],
      hard: [["hornslime", "whelp"], ["imp", "imp", "whelp"], ["hornslime", "hornslime"]], elite: [["duke"]], boss: ["cinderwing"] },
  ];

  // ---------------------------------------------------------------- events
  const EVENTS = [
    { id: "statue", art: "angel-outfit", title: "The Weeping Statue", text: "A stone angel weeps silver tears into a basin. Something glints at the bottom.",
      opts: [{ t: "Pray (heal 20 HP)", fx: (R) => { R.heal(20); return "Warmth fills you. You feel much better."; } },
             { t: "Take the trinket (lose 6 max HP)", fx: (R) => { R.maxHp(-6); const r = R.giveRelic(); return "The statue's tears stop. You pocket the " + r + "."; } }] },
    { id: "gambler", art: "perspective-dice-six", title: "The Goblin Gambler", text: "A goblin in a far-too-big hat shakes a cup of bone dice. \"Double or nothing, friend?\"",
      opts: [{ t: "Bet 30 gold (50/50)", need: (R) => R.gold >= 30, fx: (R) => { if (Math.random() < 0.5) { R.addGold(30); return "Sixes! You win 30 gold."; } R.addGold(-30); return "Snake eyes. The goblin cackles and runs off with your gold."; } },
             { t: "Walk away", fx: () => "You keep your gold. The goblin sulks." }] },
    { id: "fountain", art: "drink-me", title: "Glowing Fountain", text: "Pale blue water bubbles from a cracked fountain. It hums softly.",
      opts: [{ t: "Drink (upgrade 2 random cards)", fx: (R) => R.upgradeRandom(2) },
             { t: "Wash away a card (remove one)", fx: (R) => { R.chooseRemove(); return null; } }] },
    { id: "armory", art: "crossed-swords", title: "Abandoned Armoury", text: "Racks of old weapons line the walls. Most are rusty. One looks... special.",
      opts: [{ t: "Take a rare card", fx: (R) => R.giveCard(1) }, { t: "Take 2 common cards", fx: (R) => R.giveCard(0) + " " + R.giveCard(0) }] },
    { id: "cursedchest", art: "locked-chest", title: "The Cursed Chest", text: "A chest wrapped in black chains. The lock is shaped like a screaming face.",
      opts: [{ t: "Open it (gain a relic, add a Rot curse)", fx: (R) => { const r = R.giveRelic(); R.addCurse("rot"); return "You found the " + r + "! But something rotten crawls into your pack."; } },
             { t: "Leave it alone", fx: () => "Probably wise." }] },
    { id: "bard", art: "lyre", title: "The Lost Bard", text: "A bard sits on a rock, strumming sadly. \"Spare a coin for a song? I'll share my supplies.\"",
      opts: [{ t: "Pay 20 gold (random tonic + heal 10)", need: (R) => R.gold >= 20, fx: (R) => { R.addGold(-20); R.heal(10); const t = R.giveTonic(); return "The song lifts your spirits. You got a " + t + "."; } },
             { t: "Sing along (heal 6)", fx: (R) => { R.heal(6); return "Off-key, but heart-warming."; } }] },
    { id: "bones", art: "skull-crossed-bones", title: "A Pile of Bones", text: "Old adventurers' bones, picked clean. Their packs are still here.",
      opts: [{ t: "Search the packs (lose 6 HP)", fx: (R) => { R.hurt(6); R.addGold(45); return "A rat bites you, but you find 45 gold."; } },
             { t: "Pay respects (upgrade a random card)", fx: (R) => R.upgradeRandom(1) }] },
    { id: "shrine", art: "candle-light", title: "Forgotten Shrine", text: "Candles still burn at a tiny shrine. A voice whispers: \"Offer blood, gain strength.\"",
      opts: [{ t: "Offer blood (lose 8 HP, gain a mythic card)", fx: (R) => { R.hurt(8); return R.giveCard(2); } }, { t: "Light a candle (heal 8)", fx: (R) => { R.heal(8); return "The flame flickers kindly."; } }] },
  ];

  return { KW, C, HEROES, RELICS, TONICS, E, ACTS, EVENTS };
})();
