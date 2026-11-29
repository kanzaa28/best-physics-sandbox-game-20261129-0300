// shots.js — staged scenes for the entry's screenshots. Each shot builds a
// real structure with the same buildPart calls a player makes, runs the
// simulation a fixed number of steps, then freezes it so the screenshot is
// deterministic. ?shot=cover | collapse | build | storm

import { buildPart, spawnCart } from './parts.js';
import { WORLD } from './levels.js';

// A sturdy-looking truss bridge across the strait, built from anchors.
export function buildTrussBridge(game) {
  const L = WORLD.gapLeft - 6, R = WORLD.gapRight + 6, Y = WORLD.leftDeckY;
  const span = (x1, y1, x2, y2, type) => buildPart(game, type, x1, y1, x2, y2);
  // deck: planks across the gap in 8 bays
  const bays = 8;
  const step = (R - L) / bays;
  let prev = null;
  for (let i = 0; i <= bays; i++) {
    const x = L + step * i;
    const top = i === 0 || i === bays ? Y : Y - 6;
    if (prev) span(prev.x, prev.y, x, top, 'plank');
    prev = { x, y: top };
  }
  // top chord + diagonals: a proper truss
  const topY = Y - 64;
  let prevTop = null;
  for (let i = 0; i <= bays; i++) {
    const x = L + step * i;
    const y = i === 0 || i === bays ? Y : topY;
    if (prevTop) span(prevTop.x, prevTop.y, x, y, 'beam-wood');
    if (i > 0 && i < bays) {
      span(L + step * (i - 1), Y - 6, x, y, 'beam-wood');
      span(L + step * i, Y - 6, prevTop.x, prevTop.y, 'beam-wood');
    }
    prevTop = { x, y };
  }
  // suspension ropes from the top chord down to the deck
  for (let i = 1; i < bays; i++) {
    const x = L + step * i;
    span(x, topY, x, Y - 6, 'rope');
  }
  // a steel spine under the middle bays
  span(L + step * 3, Y - 6, L + step * 5, Y - 6, 'beam-steel');
}

export function stageShot(game, name) {
  game.clearBuild();
  game.selectMission('crossing');
  game.paused = false;
  if (name === 'cover') {
    buildTrussBridge(game);
    spawnCart(game, false);
    game.cartDrive = true;
    // run until the cart is mid-span, then freeze (deterministic)
    let guard = 0;
    while (game.cart.wheels[1].x < 620 && guard++ < 90) game.runSteps(10);
    game.testRunning = true;
    game.budget = 412; // the truss cost ~588 timber
    game.banner(null);
    return { steps: 0, note: 'cover: truss bridge, cart mid-crossing, toolbar visible' };
  }
  if (name === 'collapse') {
    // a flimsy single-beam deck, then a heavy cart: it must fail
    const L = WORLD.gapLeft - 6, R = WORLD.gapRight + 6, Y = WORLD.leftDeckY;
    const bays = 6;
    const step = (R - L) / bays;
    let prev = null;
    for (let i = 0; i <= bays; i++) {
      const x = L + step * i;
      if (prev) buildPart(game, 'beam-wood', prev.x, prev.y, x, Y);
      prev = { x, y: Y };
    }
    spawnCart(game, true, 560); // heavy crate, starting mid-span: overload
    game.cartDrive = true;
    game.testRunning = true;
    // fixed short run: the deck has sagged deep under the crate and the
    // beams are glowing with strain, but the chain has not snapped yet
    game.runSteps(70);
    game.budget = 905;
    game.banner('THE BRIDGE GAVE WAY', 'The crate was too heavy for a single wood deck — brace it with triangles.', 'fail');
    // drop the banner to the waterline so the sagging deck stays visible
    const bannerEl = document.getElementById('banner');
    bannerEl.style.top = 'auto';
    bannerEl.style.bottom = '10px';
    return { steps: 0, note: 'collapse: wood deck sagging under the heavy haul cart' };
  }
  if (name === 'build') {
    // half a bridge in build mode: ghost beam preview + toolbar in action
    const L = WORLD.gapLeft - 6, Y = WORLD.leftDeckY;
    buildPart(game, 'beam-wood', L, Y, L + 90, Y);
    buildPart(game, 'beam-wood', L + 90, Y, L + 180, Y - 4);
    buildPart(game, 'beam-wood', L, Y, L + 90, Y - 56);
    buildPart(game, 'beam-wood', L + 90, Y - 56, L + 180, Y - 4);
    buildPart(game, 'rope', L + 90, Y - 56, L + 90, Y);
    game.ghost = { visible: true, type: 'beam-wood', ax: L + 180, ay: Y - 4, bx: L + 270, by: Y - 8, cost: 12 };
    game.runSteps(4);
    game.paused = true;
    game.budget = 952;
    game.banner(null);
    return { steps: 0, note: 'build: half a truss, ghost beam preview, toolbar' };
  }
  if (name === 'storm') {
    buildTrussBridge(game);
    // a balloon-tethered mast on the far cliff, clear of the cart's path,
    // swaying in the gust
    buildPart(game, 'balloon', 1120, 180);
    buildPart(game, 'rope', 1120, 206, 1080, 260);
    buildPart(game, 'beam-wood', 1080, 260, 1080, 300);
    spawnCart(game, false); // cart waits on the left cliff road, safe
    game.cartDrive = false;
    game.testRunning = false;
    game.engine.windTarget = 850;
    game.runSteps(120); // let the gust bend the bridge and tug the balloon
    game.budget = 388;
    game.banner(null);
    return { steps: 0, note: 'storm: gust bending the bridge, balloon tugging its tether' };
  }
  return { steps: 0, note: 'unknown shot' };
}
