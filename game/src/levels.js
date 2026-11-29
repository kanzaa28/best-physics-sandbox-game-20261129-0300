// levels.js — the place: Gullfoss Strait at dawn, and the three contracts
// the harbourmaster offers. Terrain is a list of collision segments plus
// the cliff polygons the renderer draws; anchors are fixed joints the
// player may build from.

import { Particle } from './physics.js';

export const WORLD = {
  width: 1280,
  height: 720,
  waterY: 640,
  leftDeckY: 300,   // road height on the left cliff
  rightDeckY: 300,  // road height on the right cliff
  gapLeft: 330,      // strait starts here
  gapRight: 950,     // strait ends here
};

// Deterministic speckles for the rock faces (seeded so every run looks same).
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildTerrain(engine) {
  const W = WORLD;
  const segs = [];
  const add = (x1, y1, x2, y2) => {
    const s = { x1, y1, x2, y2 };
    segs.push(s);
    engine.segments.push(s);
  };
  // left cliff top road, then the cliff face down to the water
  add(0, W.leftDeckY, W.gapLeft, W.leftDeckY);
  add(W.gapLeft, W.leftDeckY, W.gapLeft + 26, 430);
  add(W.gapLeft + 26, 430, W.gapLeft + 8, 560);
  add(W.gapLeft + 8, 560, W.gapLeft + 40, 720);
  // right cliff, mirrored
  add(W.gapRight, W.rightDeckY, 1280, W.rightDeckY);
  add(W.gapRight, W.rightDeckY, W.gapRight - 26, 430);
  add(W.gapRight - 26, 430, W.gapRight - 8, 560);
  add(W.gapRight - 8, 560, W.gapRight - 40, 720);
  return segs;
}

// Anchor bolts set into the cliffs: fixed joints a beam can start from.
export function buildAnchors(engine) {
  const W = WORLD;
  const spots = [
    { x: W.gapLeft - 6, y: W.leftDeckY, label: 'L1' },
    { x: W.gapLeft - 6, y: W.leftDeckY + 64, label: 'L2' },
    { x: W.gapLeft - 6, y: W.leftDeckY + 128, label: 'L3' },
    { x: W.gapRight + 6, y: W.rightDeckY, label: 'R1' },
    { x: W.gapRight + 6, y: W.rightDeckY + 64, label: 'R2' },
    { x: W.gapRight + 6, y: W.rightDeckY + 128, label: 'R3' },
  ];
  return spots.map((s) => {
    const p = new Particle(s.x, s.y, { fixed: true, radius: 6, kind: 'anchor' });
    engine.addParticle(p);
    return { ...s, particle: p };
  });
}

export const MISSIONS = [
  {
    id: 'crossing',
    title: '1 · First Crossing',
    desc: 'Span the strait and get the test cart to the far cliff. A bridge that holds a cart holds anything.',
    goal: 'Cart reaches the right cliff road.',
    winText: 'FIRST CROSSING — the cart made it over!',
    failText: 'The cart went in the drink. Strengthen the span and try again.',
  },
  {
    id: 'storm',
    title: '2 · Storm Hold',
    desc: 'Three gusts are coming off the strait. Build a bridge that still stands after the third one hits.',
    goal: 'Survive 3 gusts with the bridge intact.',
    winText: 'STORM HOLD — still standing after all three gusts!',
    failText: 'The storm took the bridge. Brace it — triangles, not squares.',
  },
  {
    id: 'haul',
    title: '3 · Heavy Haul',
    desc: 'The ferry needs its cargo crate on the far side. Haul the crate across on the cart — it weighs four times a cart.',
    goal: 'Crate crosses to the right cliff.',
    winText: 'HEAVY HAUL — crate delivered, ferry can sail!',
    failText: 'The crate is at the bottom of the strait. Build stronger.',
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}
