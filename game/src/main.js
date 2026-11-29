// main.js — DAWN SPAN: the game itself. Owns the engine, the budget, the
// three contracts, the ferry clock, the toolbar wiring and the frame loop.
// Physics lives in physics.js, parts in parts.js, terrain and contracts in
// levels.js, drawing in render.js, input in input.js, sound in audio.js.

import { Engine, Particle } from './physics.js';
import { WORLD, buildTerrain, buildAnchors, MISSIONS, missionById } from './levels.js';
import { buildPart, partCost, removePart, spawnCart, removeCart, PART_DEFS } from './parts.js';
import { Renderer } from './render.js';
import { attachInput, snapPoint } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const BUDGET_START = 1000;
const FERRY_SECONDS = 300; // the ferry sails 5 minutes after the shift starts

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.engine = new Engine();
    this.engine.waterY = WORLD.waterY;
    this.renderer = new Renderer(this.canvas);
    this.sounds = new SoundBank();
    this.terrain = buildTerrain(this.engine);
    this.anchors = buildAnchors(this.engine);
    this.leftDeckY = WORLD.leftDeckY;
    this.selectedPart = 'beam-wood';
    this.budget = BUDGET_START;
    this.spent = 0;
    this.undoStack = [];
    this.partsBuilt = 0;
    this.ghost = { visible: false, type: 'beam-wood', ax: 0, ay: 0, bx: 0, by: 0, cost: 0 };
    this.mouse = { x: 0, y: 0 };
    this.cart = null;
    this.cartDrive = false;
    this.testRunning = false;
    this.paused = false;
    this.gustsDone = 0;
    this.gustsNeeded = 3;
    this.mission = MISSIONS[0];
    this.missionState = {}; // id -> 'open' | 'done' | 'failed'
    for (const m of MISSIONS) this.missionState[m.id] = 'open';
    this.ferryLeft = FERRY_SECONDS;
    this.elapsed = 0;
    this.bannerText = null;
    this.bannerKind = '';
    this.shotMode = new URLSearchParams(location.search).get('shot');
    this.buildMissionList();
    this.wireToolbar();
    attachInput(this);
    if (this.shotMode) {
      this.enterShotMode(this.shotMode);
    }
  }

  // ---- placement ----

  snapTarget(x, y) { return snapPoint(this, x, y); }

  tryPlace(type, ax, ay, bx, by) {
    const cost = partCost(type, ax, ay, bx, by);
    if (cost > this.budget) {
      this.setStatus(`Not enough timber — that ${PART_DEFS[type].name} costs ${cost}, you have ${this.budget}.`);
      this.sounds.fail();
      return false;
    }
    const before = this.engine.constraints.length + this.engine.particles.length;
    const part = buildPart(this, type, ax, ay, bx, by);
    if (!part) { this.setStatus('That placement does not work — drag further, or snap to a joint.'); return false; }
    const after = this.engine.constraints.length + this.engine.particles.length;
    if (after === before) { this.setStatus('Nothing placed — that joint is already linked.'); return false; }
    this.budget -= part.cost;
    this.spent += part.cost;
    this.partsBuilt++;
    this.sounds.place();
    this.setStatus(`${PART_DEFS[type].name} placed for ${part.cost} timber. ${this.budget} left.`);
    this.updateHud();
    return true;
  }

  eraseAt(x, y) {
    // remove the nearest constraint within 18px of the click
    let best = null, bestD = 18;
    for (const c of this.engine.constraints) {
      if (c.type === 'strut') continue;
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (!best) return;
    const part = this.undoStack.find((p) => p.constraints.includes(best));
    if (part) {
      this.budget += Math.floor(part.cost / 2);
      removePart(this, part);
      this.sounds.snap();
      this.setStatus(`Part removed — half its timber refunded (${Math.floor(part.cost / 2)}).`);
      this.updateHud();
    }
  }

  undo() {
    const part = this.undoStack.pop();
    if (!part) return;
    this.budget += part.cost;
    removePart(this, part);
    this.updateHud();
  }

  clearBuild() {
    removeCart(this);
    for (const part of [...this.undoStack]) removePart(this, part);
    this.undoStack = [];
    this.budget = BUDGET_START;
    this.spent = 0;
    this.partsBuilt = 0;
    this.cartDrive = false;
    this.testRunning = false;
    this.gustsDone = 0;
    this.engine.windTarget = 0;
    this.banner(null);
    this.updateHud();
  }

  // ---- simulation controls ----

  togglePause() {
    this.paused = !this.paused;
    document.getElementById('btn-play').textContent = this.paused ? '▶ Play' : '⏸ Pause';
    this.setStatus(this.paused ? 'Simulation paused — build in peace.' : 'Simulation running.');
  }

  callGust() {
    this.engine.windTarget = (Math.random() < 0.5 ? -1 : 1) * (650 + Math.random() * 350);
    setTimeout(() => { this.engine.windTarget = 0; }, 2600);
    this.gustsDone++;
    this.sounds.gust();
    this.setStatus(`Gust ${Math.min(this.gustsDone, this.gustsNeeded)} of ${this.gustsNeeded} — hold on to your bridge!`);
    this.updateHud();
    this.checkMissionProgress();
  }

  testCart() {
    if (this.cart) {
      removeCart(this);
      this.cartDrive = false;
      this.testRunning = false;
      this.setStatus('Test cart recalled.');
      return;
    }
    const withCrate = this.mission.id === 'haul';
    spawnCart(this, withCrate);
    this.cartDrive = true;
    this.testRunning = true;
    this.setStatus(withCrate ? 'Heavy haul cart rolling — crate aboard!' : 'Test cart rolling — watch the deck.');
    this.sounds.place();
  }

  selectPart(type) {
    this.selectedPart = type;
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('selected', b.dataset.part === type);
    });
  }

  selectMission(id) {
    this.mission = missionById(id);
    this.missionState[this.mission.id] = this.missionState[this.mission.id] === 'done' ? 'done' : 'open';
    this.buildMissionList();
    this.setStatus(`${this.mission.title}: ${this.mission.goal}`);
  }

  // ---- missions ----

  checkMissionProgress() {
    const m = this.mission;
    if (this.missionState[m.id] === 'done') return;
    if (m.id === 'crossing' || m.id === 'haul') {
      if (!this.cart) return;
      const lead = this.cart.wheels[1];
      if (lead.x > WORLD.gapRight + 30 && lead.y < WORLD.rightDeckY + 40) {
        this.completeMission(m.id);
      } else if (this.cart.wheels.some((w) => w.y > WORLD.waterY - 10)) {
        this.failMission(m.id);
      }
    }
    if (m.id === 'storm') {
      if (this.gustsDone >= this.gustsNeeded) {
        const standing = this.engine.constraints.length >= 6;
        if (standing) this.completeMission(m.id);
        else this.failMission(m.id);
      }
    }
  }

  completeMission(id) {
    this.missionState[id] = 'done';
    const m = missionById(id);
    this.banner(m.winText, 'Contract complete — the harbourmaster pays in full.', 'win');
    this.sounds.win();
    this.budget += 250;
    this.setStatus(`${m.title} complete! +250 timber bonus.`);
    this.buildMissionList();
    this.updateHud();
    if (this.cart) { this.cartDrive = false; }
  }

  failMission(id) {
    this.missionState[id] = 'failed';
    const m = missionById(id);
    this.banner(m.failText, 'The contract failed — rebuild and try again. (The ferry waits for no one.)', 'fail');
    this.sounds.fail();
    this.buildMissionList();
    if (this.cart) {
      setTimeout(() => { if (this.missionState[id] === 'failed') removeCart(this); }, 2500);
    }
  }

  banner(text, sub, kind) {
    const el = document.getElementById('banner');
    if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.className = kind || '';
    el.innerHTML = '';
    el.appendChild(document.createTextNode(text));
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      el.appendChild(s);
    }
  }

  // ---- HUD ----

  buildMissionList() {
    const list = document.getElementById('mission-list');
    list.innerHTML = '';
    for (const m of MISSIONS) {
      const state = this.missionState[m.id];
      const div = document.createElement('div');
      div.className = `mission${m.id === this.mission.id ? ' active' : ''}${state === 'done' ? ' done' : ''}${state === 'failed' ? ' failed' : ''}`;
      div.innerHTML = `<div class="mission-title">${m.title}<span class="state">${state === 'done' ? '✓ DONE' : state === 'failed' ? '✕ FAILED' : ''}</span></div><div class="mission-desc">${m.desc}</div><div class="mission-progress">${m.goal}</div>`;
      div.addEventListener('click', () => this.selectMission(m.id));
      list.appendChild(div);
    }
  }

  setStatus(text) {
    document.getElementById('mission-status').textContent = text;
  }

  updateHud() {
    document.getElementById('budget').textContent = String(this.budget);
    const strain = Math.round(this.engine.maxStrain() * 100);
    document.getElementById('status-strain').textContent = `max strain ${strain}%`;
    document.getElementById('status-parts').textContent = `${this.engine.constraints.length} links · ${this.partsBuilt} parts built`;
    document.getElementById('status-mode').textContent = this.paused ? 'PAUSED — build mode' : 'BUILD mode — simulation running';
    const w = this.engine.wind;
    document.getElementById('wind-readout').textContent =
      Math.abs(w) < 40 ? 'calm' : Math.abs(w) < 450 ? 'breeze' : 'GUSTING';
  }

  wireToolbar() {
    document.querySelectorAll('.tool').forEach((b) => {
      b.addEventListener('click', () => this.selectPart(b.dataset.part));
    });
    document.getElementById('btn-test').addEventListener('click', () => this.testCart());
    document.getElementById('btn-gust').addEventListener('click', () => this.callGust());
    document.getElementById('btn-play').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-clear').addEventListener('click', () => this.clearBuild());
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      this.sounds.enabled = !this.sounds.enabled;
      e.target.classList.toggle('active', !this.sounds.enabled);
      e.target.textContent = this.sounds.enabled ? '♪ Sound' : '♪ Muted';
    });
    this.canvas.addEventListener('pointerdown', () => this.sounds.ensure(), { once: true });
  }

  // ---- frame loop ----

  runSteps(n, dt = 1 / 60) {
    for (let i = 0; i < n; i++) {
      this.engine.step(dt);
      this.driveCart(dt);
      this.handleEvents();
    }
    this.renderer.draw(this, dt);
  }

  driveCart(dt) {
    if (!this.cart || !this.cartDrive) return;
    // motor: hold the wheels near a walking-pace target speed instead of
    // adding force every step (which would accelerate without limit)
    const target = 1.1; // px per step, ~66 px/s
    for (const w of this.cart.wheels) {
      if (w.fixed) continue;
      const vx = w.x - w.px;
      if (vx < target) w.px -= (target - vx) * 0.3;
    }
  }

  handleEvents() {
    for (const ev of this.engine.drainEvents()) {
      if (ev.type === 'break') {
        this.renderer.addFlash(ev.x, ev.y, 'break');
        this.sounds.breakWood();
      }
    }
    // splashes when a particle crosses the waterline
    for (const p of this.engine.particles) {
      if (p.wet && !p._splashed) {
        p._splashed = true;
        this.renderer.addFlash(p.x, WORLD.waterY, 'splash');
        this.sounds.splash();
      } else if (!p.wet) {
        p._splashed = false;
      }
    }
  }

  frame(dt) {
    this.elapsed += dt;
    if (!this.shotMode) {
      this.ferryLeft = Math.max(0, FERRY_SECONDS - this.elapsed);
      const mm = String(Math.floor(this.ferryLeft / 60)).padStart(2, '0');
      const ss = String(Math.floor(this.ferryLeft % 60)).padStart(2, '0');
      document.getElementById('ferry-clock').textContent = `${mm}:${ss}`;
      if (this.ferryLeft === 0 && this.missionState[this.mission.id] === 'open') {
        this.banner('THE FERRY HAS SAILED', 'Your bridge was not ready in time — the harbourmaster is not pleased.', 'fail');
        this.missionState[this.mission.id] = 'failed';
        this.buildMissionList();
      }
    }
    if (!this.paused) {
      this.engine.step(dt);
      this.driveCart(dt);
      this.handleEvents();
      this.checkMissionProgress();
    }
    this.renderer.draw(this, dt);
    this.updateHud();
  }

  enterShotMode(name) {
    const info = stageShot(this, name);
    // freeze the frame: the shot is already rendered by runSteps
    this.paused = true;
    this.updateHud(); // refresh budget / wind readout for the staged scene
    document.getElementById('btn-play').textContent = '▶ Play';
    window.__shotReady = true;
    window.__shotNote = info.note;
  }

  start() {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      if (!this.shotMode || !this.paused) this.frame(dt);
      else this.renderer.draw(this, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.__game = this;
    window.__gameReady = true;
  }
}

const game = new Game();
game.start();
