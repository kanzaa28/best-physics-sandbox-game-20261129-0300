// input.js — mouse and keyboard for DAWN SPAN. Drag between two points to
// place a part; the drag snaps to joints, anchors and a 20px grid so a
// player can place precisely. Right-click removes a part.

import { buildPart, partCost, removePart, PART_DEFS } from './parts.js';

const GRID = 20;
const SNAP_RADIUS = 26;

export function attachInput(game) {
  const canvas = game.canvas;
  let drag = null; // {ax, ay}

  const toWorld = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('mousedown', (e) => {
    const p = toWorld(e);
    if (e.button === 2) {
      game.eraseAt(p.x, p.y);
      return;
    }
    if (e.button !== 0) return;
    const s = game.snapTarget(p.x, p.y);
    drag = { ax: s ? s.particle.x : p.x, ay: s ? s.particle.y : p.y };
    game.ghost = { visible: false, type: game.selectedPart, ax: drag.ax, ay: drag.ay, bx: p.x, by: p.y, cost: 0 };
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = toWorld(e);
    game.mouse = p;
    if (!drag) return;
    const s = game.snapTarget(p.x, p.y);
    const bx = s ? s.particle.x : p.x;
    const by = s ? s.particle.y : p.y;
    const type = game.selectedPart;
    game.ghost = {
      visible: true, type,
      ax: drag.ax, ay: drag.ay, bx, by,
      cost: partCost(type, drag.ax, drag.ay, bx, by),
    };
  });

  canvas.addEventListener('mouseup', (e) => {
    if (!drag) return;
    const p = toWorld(e);
    const s = game.snapTarget(p.x, p.y);
    const bx = s ? s.particle.x : p.x;
    const by = s ? s.particle.y : p.y;
    const type = game.selectedPart;
    game.tryPlace(type, drag.ax, drag.ay, bx, by);
    drag = null;
    game.ghost = { visible: false, type, ax: 0, ay: 0, bx: 0, by: 0, cost: 0 };
  });

  canvas.addEventListener('mouseleave', () => {
    drag = null;
    game.ghost.visible = false;
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); game.togglePause(); }
    else if (e.key === 'g' || e.key === 'G') game.callGust();
    else if (e.key === 't' || e.key === 'T') game.testCart();
    else if (e.key === 'z' || e.key === 'Z') game.undo();
    else if (e.key === 'Escape') game.clearBuild();
    else if (e.key >= '1' && e.key <= '6') {
      const types = Object.keys(PART_DEFS);
      game.selectPart(types[Number(e.key) - 1]);
    }
  });
}

export function snapPoint(game, x, y) {
  // nearest joint / anchor / cart node inside SNAP_RADIUS, else grid point
  let best = null, bestD = SNAP_RADIUS;
  const consider = (p, label) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = { particle: p, label }; }
  };
  for (const p of game.engine.particles) {
    if (p.kind === 'joint' || p.kind === 'anchor' || p.kind === 'cart') consider(p, p.kind);
  }
  for (const a of game.anchors) consider(a.particle, 'anchor');
  if (best) return best;
  return null;
}

export function gridPoint(x, y) {
  return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
}
