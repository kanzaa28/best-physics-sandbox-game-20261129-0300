// physics.js — a small deterministic verlet physics engine for DAWN SPAN.
// Particles move by verlet integration; beams/ropes/planks are distance
// constraints solved by relaxation; circles collide with terrain segments
// and with each other. No dependencies, no randomness inside the step.

export const GRAVITY = 1500; // px / s^2, tuned so a 60px beam feels weighty

let nextParticleId = 1;
let nextConstraintId = 1;

export class Particle {
  constructor(x, y, opts = {}) {
    this.id = nextParticleId++;
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.invMass = opts.fixed ? 0 : (opts.invMass ?? 1);
    this.radius = opts.radius ?? 4;
    this.fixed = !!opts.fixed;
    this.kind = opts.kind ?? 'joint';
    this.lift = opts.lift ?? 0;      // upward accel (balloons)
    this.windArea = opts.windArea ?? 1;
    this.wet = false;
  }
  get vx() { return this.x - this.px; }
  get vy() { return this.y - this.py; }
}

export class Constraint {
  constructor(a, b, opts = {}) {
    this.id = nextConstraintId++;
    this.a = a; this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.type = opts.type ?? 'beam'; // beam | steel | rope | plank | strut
    this.stiffness = opts.stiffness ?? 1;
    this.breakStrain = opts.breakStrain ?? 0.22; // |len-rest|/rest past this snaps
    this.broken = false;
    this.strain = 0;
  }
  currentLength() { return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); }
  updateStrain() {
    this.strain = this.rest > 0 ? Math.abs(this.currentLength() - this.rest) / this.rest : 0;
    return this.strain;
  }
}

export class Engine {
  constructor() {
    this.particles = [];
    this.constraints = [];
    this.segments = []; // terrain: {x1,y1,x2,y2, ground:boolean}
    this.waterY = 640;
    this.wind = 0;      // px/s^2 lateral accel, eased toward windTarget
    this.windTarget = 0;
    this.time = 0;
    this.events = [];   // {type:'splash'|'break'|'thud', x, y, strength}
    this.substeps = 2;
    this.iterations = 14;
  }

  addParticle(p) { this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }
  removeConstraint(c) { this.constraints.splice(this.constraints.indexOf(c), 1); }

  removeParticle(p) {
    this.constraints = this.constraints.filter((c) => c.a !== p && c.b !== p);
    this.particles.splice(this.particles.indexOf(p), 1);
  }

  step(dt) {
    this.time += dt;
    this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 1.5);
    const h = dt / this.substeps;
    for (let s = 0; s < this.substeps; s++) this.substep(h);
  }

  substep(h) {
    const g = GRAVITY * h * h;
    for (const p of this.particles) {
      if (p.fixed) continue;
      const nx = p.x + (p.x - p.px) * 0.995 + this.wind * p.windArea * h * h;
      let ny = p.y + (p.y - p.py) * 0.995 + g;
      if (p.lift > 0) ny -= p.lift * h * h;
      // water drag + buoyancy: wet particles slow down and float a little
      if (p.y > this.waterY) {
        const drag = 0.90;
        p.wet = true;
        const vx = (nx - p.x) * drag;
        const vy = (ny - p.y) * drag - 260 * h * h;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy;
        if (p.y > this.waterY + 46) { p.y = this.waterY + 46; }
        continue;
      }
      p.wet = false;
      p.px = p.x; p.py = p.y;
      p.x = nx; p.y = ny;
    }
    for (let i = 0; i < this.iterations; i++) this.solveConstraints();
    this.collideSegments();
    this.collideParticles();
    this.checkBreaks();
  }

  solveConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      // ropes only pull: slack ropes do nothing
      if (c.type === 'rope' && dist <= c.rest) continue;
      const diff = (dist - c.rest) / dist;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      // mass-weighted correction, split across both ends
      const ox = dx * diff * c.stiffness, oy = dy * diff * c.stiffness;
      if (!a.fixed) { a.x += ox * (a.invMass / w); a.y += oy * (a.invMass / w); }
      if (!b.fixed) { b.x -= ox * (b.invMass / w); b.y -= oy * (b.invMass / w); }
    }
  }

  collideSegments() {
    for (const p of this.particles) {
      if (p.fixed) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
        const ddx = p.x - cx, ddy = p.y - cy;
        const d = Math.hypot(ddx, ddy);
        const min = p.radius;
        if (d < min && d > 0.0001) {
          const push = (min - d) / d;
          p.x += ddx * push; p.y += ddy * push;
        } else if (d <= 0.0001) {
          p.y -= min;
        }
      }
      // world walls
      if (p.x < p.radius) p.x = p.radius;
      if (p.x > 1280 - p.radius) p.x = 1280 - p.radius;
      if (p.y < p.radius) p.y = p.radius;
    }
    // decks and beams are solid road: wheels and crates roll on them, not
    // just on their joints. Endpoints skip their own constraint.
    for (const p of this.particles) {
      if (p.fixed) continue;
      for (const c of this.constraints) {
        if (c.broken || c.type === 'rope') continue;
        if (c.a === p || c.b === p) continue;
        const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t, cy = c.a.y + dy * t;
        const ddx = p.x - cx, ddy = p.y - cy;
        const d = Math.hypot(ddx, ddy);
        const min = p.radius + 3; // beam half-thickness
        if (d < min && d > 0.0001) {
          const push = (min - d) / d;
          p.x += ddx * push; p.y += ddy * push;
        }
      }
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (a.fixed && b.fixed) continue;
        // anchor bolts are visual: they must never block a wheel on the road
        if (a.kind === 'anchor' || b.kind === 'anchor') continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius;
        if (d < min && d > 0.0001) {
          const push = (min - d) / d * 0.5;
          const w = a.invMass + b.invMass || 1;
          if (!a.fixed) { a.x -= dx * push * (a.invMass / w) * 2; a.y -= dy * push * (a.invMass / w) * 2; }
          if (!b.fixed) { b.x += dx * push * (b.invMass / w) * 2; b.y += dy * push * (b.invMass / w) * 2; }
        }
      }
    }
  }

  checkBreaks() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const strain = c.updateStrain();
      if (strain > c.breakStrain) {
        c.broken = true;
        const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
        this.events.push({ type: 'break', x: mx, y: my, strength: Math.min(1, strain) });
      }
    }
    // prune broken constraints lazily so render can show the snap flash
    if (this.constraints.some((c) => c.broken)) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }
  }

  drainEvents() { const e = this.events; this.events = []; return e; }

  maxStrain() {
    let m = 0;
    for (const c of this.constraints) m = Math.max(m, c.updateStrain());
    return m;
  }

  kineticEnergy() {
    let e = 0;
    for (const p of this.particles) {
      if (p.fixed) continue;
      e += (p.vx * p.vx + p.vy * p.vy) * (1 / (p.invMass || 1));
    }
    return e;
  }
}
