// parts.js — every buildable part in DAWN SPAN: what it costs, what it is
// made of in the physics engine, and how it behaves. One factory per part
// so the toolbar, the undo stack and the staged screenshots all build the
// same way.

import { Particle, Constraint } from './physics.js';

export const PART_DEFS = {
  'beam-wood': {
    name: 'Wood Beam', baseCost: 10, kind: 'beam',
    desc: 'Cheap pine beam. Bends and snaps under heavy load.',
    breakStrain: 0.16, stiffness: 0.9, mass: 1.0,
  },
  'beam-steel': {
    name: 'Steel Beam', baseCost: 28, kind: 'steel',
    desc: 'Riveted steel. Holds three times the strain of wood, but heavy.',
    breakStrain: 0.07, stiffness: 1.0, mass: 2.2,
  },
  rope: {
    name: 'Rope', baseCost: 6, kind: 'rope',
    desc: 'Hemp rope. Pulls only — it goes slack, never pushes.',
    breakStrain: 0.30, stiffness: 0.8, mass: 0.3,
  },
  plank: {
    name: 'Plank Deck', baseCost: 12, kind: 'plank',
    desc: 'A flat road deck carts can roll across. Needs support below.',
    breakStrain: 0.12, stiffness: 1.0, mass: 1.4,
  },
  wheel: {
    name: 'Wheel', baseCost: 25, kind: 'wheel',
    desc: 'A cart wheel. Rolls on decks and cliffs, carries loads.',
    breakStrain: 1, stiffness: 1, mass: 1.6,
  },
  balloon: {
    name: 'Balloon', baseCost: 30, kind: 'balloon',
    desc: 'A hot-air balloon. Lifts whatever it is tied to; drifts in wind.',
    breakStrain: 1, stiffness: 1, mass: 0.4,
  },
};

export function partCost(type, ax, ay, bx, by) {
  const def = PART_DEFS[type];
  if (!def) return 0;
  if (type === 'wheel' || type === 'balloon') return def.baseCost;
  const len = Math.hypot(bx - ax, by - ay);
  return Math.max(def.baseCost, Math.round(def.baseCost * (len / 80)));
}

function findOrMakeJoint(game, x, y) {
  // Snap to an existing joint or anchor within reach, else create a joint.
  const snap = game.snapTarget(x, y);
  if (snap) return snap.particle;
  const p = new Particle(x, y, { invMass: 1, radius: 4, kind: 'joint' });
  game.engine.addParticle(p);
  return p;
}

function link(game, a, b, type) {
  const def = PART_DEFS[type];
  const c = new Constraint(a, b, {
    type: type === 'rope' ? 'rope' : type === 'beam-steel' ? 'steel' : type,
    stiffness: def.stiffness,
    breakStrain: def.breakStrain,
  });
  game.engine.addConstraint(c);
  return c;
}

// Build one part between two points. Returns {particles, constraints, cost}
// or null when the placement is illegal (too short, off the build field).
export function buildPart(game, type, ax, ay, bx, by) {
  const len = Math.hypot(bx - ax, by - ay);
  if (type === 'wheel') {
    if (ax < 40 || ax > 1240 || ay < 60 || ay > 700) return null;
    const hub = new Particle(ax, ay, { invMass: 0.6, radius: 16, kind: 'wheel' });
    const rim = new Particle(ax + 14, ay, { invMass: 0.6, radius: 5, kind: 'wheel-rim' });
    game.engine.addParticle(hub);
    game.engine.addParticle(rim);
    const strut = new Constraint(hub, rim, { type: 'strut', stiffness: 1, breakStrain: 99 });
    game.engine.addConstraint(strut);
    const part = { type, particles: [hub, rim], constraints: [strut], cost: partCost(type) };
    game.undoStack.push(part);
    return part;
  }
  if (type === 'balloon') {
    if (ax < 40 || ax > 1240 || ay < 60 || ay > 700) return null;
    const envelope = new Particle(ax, ay - 26, { invMass: 0.5, radius: 18, kind: 'balloon', lift: 1900, windArea: 3.2 });
    const basket = new Particle(ax, ay, { invMass: 0.8, radius: 6, kind: 'joint' });
    game.engine.addParticle(envelope);
    game.engine.addParticle(basket);
    const tether = new Constraint(envelope, basket, { type: 'rope', stiffness: 0.9, breakStrain: 0.5 });
    game.engine.addConstraint(tether);
    const part = { type, particles: [envelope, basket], constraints: [tether], cost: partCost(type) };
    game.undoStack.push(part);
    return part;
  }
  // beam / steel / rope / plank: a link between two joints
  if (len < 18) return null;
  if (len > 260) return null;
  const a = findOrMakeJoint(game, ax, ay);
  const b = findOrMakeJoint(game, bx, by);
  if (a === b) return null;
  // never double-link the same pair with the same kind
  for (const c of game.engine.constraints) {
    if ((c.a === a && c.b === b) || (c.a === b && c.b === a)) return null;
  }
  const c = link(game, a, b, type);
  const part = { type, particles: [a, b], constraints: [c], cost: partCost(type, ax, ay, bx, by) };
  game.undoStack.push(part);
  return part;
}

export function removePart(game, part) {
  for (const c of part.constraints) game.engine.removeConstraint(c);
  for (const p of part.particles) {
    // a joint stays if another part still uses it
    const stillUsed = game.engine.constraints.some((c) => c.a === p || c.b === p);
    const isAnchor = game.anchors.some((a) => a.particle === p);
    if (!stillUsed && !isAnchor && p.kind !== 'wheel' && p.kind !== 'balloon') {
      game.engine.removeParticle(p);
    } else if (!stillUsed && !isAnchor && (p.kind === 'wheel' || p.kind === 'balloon' || p.kind === 'wheel-rim')) {
      game.engine.removeParticle(p);
    }
  }
  const i = game.undoStack.indexOf(part);
  if (i >= 0) game.undoStack.splice(i, 1);
}

// The test cart: two wheels, a chassis and a driver cab, spawned on the
// left cliff and driven right by a small motor force while testing.
export function spawnCart(game, withCrate, startX = 150) {
  const e = game.engine;
  const y = game.leftDeckY - 18;
  const mk = (x, yy, kind) => {
    const p = new Particle(x, yy, { invMass: 0.7, radius: kind === 'wheel' ? 13 : 5, kind });
    e.addParticle(p);
    return p;
  };
  const w1 = mk(startX, y, 'wheel');
  const w2 = mk(startX + 46, y, 'wheel');
  const c1 = mk(startX, y - 22, 'cart');
  const c2 = mk(startX + 46, y - 22, 'cart');
  const cab = mk(startX + 23, y - 40, 'cart');
  const cons = [];
  const add = (a, b, type = 'strut') => {
    const c = new Constraint(a, b, { type, stiffness: 1, breakStrain: 99 });
    e.addConstraint(c); cons.push(c);
  };
  add(w1, c1); add(w2, c2); add(c1, c2); add(c1, cab); add(c2, cab); add(w1, w2);
  let crate = null;
  if (withCrate) {
    const cx = startX + 23, cy = y - 78;
    const k1 = mk(cx - 16, cy - 14, 'crate');
    const k2 = mk(cx + 16, cy - 14, 'crate');
    const k3 = mk(cx - 16, cy + 14, 'crate');
    const k4 = mk(cx + 16, cy + 14, 'crate');
    k1.invMass = 0.25; k2.invMass = 0.25; k3.invMass = 0.25; k4.invMass = 0.25;
    k1.radius = 7; k2.radius = 7; k3.radius = 7; k4.radius = 7;
    add(k1, k2); add(k2, k4); add(k4, k3); add(k3, k1); add(k1, k4); add(k2, k3);
    add(k3, c1); add(k4, c2);
    crate = [k1, k2, k3, k4];
  }
  const cart = { wheels: [w1, w2], body: [c1, c2, cab], constraints: cons, crate, motor: true };
  game.cart = cart;
  return cart;
}

export function removeCart(game) {
  if (!game.cart) return;
  for (const c of game.cart.constraints) game.engine.removeConstraint(c);
  const all = [...game.cart.wheels, ...game.cart.body, ...(game.cart.crate || [])];
  for (const p of all) game.engine.removeParticle(p);
  game.cart = null;
}
