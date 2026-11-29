// render.js — everything the player sees: the dawn sky over Gullfoss
// Strait, the cliffs, the water, and every part drawn with a material
// texture and a stress colour so a beam about to snap reads red.

import { WORLD, seededRandom } from './levels.js';

const rockSpeckles = (() => {
  const rnd = seededRandom(20261129);
  const pts = [];
  for (let i = 0; i < 260; i++) pts.push({ x: rnd(), y: rnd(), r: 1 + rnd() * 3, a: 0.08 + rnd() * 0.22 });
  return pts;
})();

const clouds = [
  { x: 120, y: 80, s: 1.0 }, { x: 480, y: 55, s: 1.4 }, { x: 830, y: 95, s: 0.9 },
  { x: 1080, y: 60, s: 1.2 }, { x: 660, y: 130, s: 0.7 },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.flash = []; // {x, y, t, kind}
  }

  addFlash(x, y, kind) { this.flash.push({ x, y, t: 0, kind }); }

  draw(game, dt) {
    const ctx = this.ctx;
    const W = WORLD;
    const t = game.engine.time;
    this.drawSky(ctx, t);
    this.drawCliffs(ctx, t);
    this.drawWater(ctx, t);
    this.drawParts(ctx, game);
    this.drawCart(ctx, game);
    this.drawEffects(ctx, game, dt);
    this.drawWind(ctx, game, t);
    this.drawGhost(ctx, game);
    this.drawAnchors(ctx, game);
  }

  drawSky(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#2c3e63');
    g.addColorStop(0.35, '#e8906b');
    g.addColorStop(0.55, '#f7b267');
    g.addColorStop(0.75, '#f9d976');
    g.addColorStop(1, '#8a6a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    // low dawn sun over the strait
    const sg = ctx.createRadialGradient(640, 265, 8, 640, 265, 190);
    sg.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
    sg.addColorStop(0.25, 'rgba(255, 200, 110, 0.55)');
    sg.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(380, 40, 520, 450);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(640, 262, 34, 0, Math.PI * 2); ctx.fill();
    // drifting clouds
    ctx.fillStyle = 'rgba(255, 228, 200, 0.75)';
    for (const c of clouds) {
      const x = ((c.x + t * 6 * c.s) % 1400) - 60;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 52 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 34 * c.s, c.y + 4, 36 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // distant headland silhouette
    ctx.fillStyle = 'rgba(70, 60, 90, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 300); ctx.lineTo(180, 238); ctx.lineTo(330, 296); ctx.lineTo(330, 330);
    ctx.lineTo(0, 330); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1280, 300); ctx.lineTo(1120, 240); ctx.lineTo(950, 296); ctx.lineTo(950, 330);
    ctx.lineTo(1280, 330); ctx.closePath(); ctx.fill();
  }

  drawCliffs(ctx, t) {
    const W = WORLD;
    const cliff = (x0, x1, flip) => {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, '#5d4a38');
      g.addColorStop(0.5, '#7a6248');
      g.addColorStop(1, '#4a382a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(flip ? 1280 : 0, W.leftDeckY);
      ctx.lineTo(flip ? W.gapRight : W.gapLeft, W.leftDeckY);
      ctx.lineTo(flip ? W.gapRight - 26 : W.gapLeft + 26, 430);
      ctx.lineTo(flip ? W.gapRight - 8 : W.gapLeft + 8, 560);
      ctx.lineTo(flip ? W.gapRight - 40 : W.gapLeft + 40, 720);
      ctx.lineTo(flip ? 1280 : 0, 720);
      ctx.closePath(); ctx.fill();
      // rock speckles
      ctx.fillStyle = '#3a2c20';
      for (const s of rockSpeckles) {
        const x = flip ? 1280 - s.x * (1280 - W.gapRight) : s.x * W.gapLeft;
        const y = 300 + s.y * 420;
        ctx.globalAlpha = s.a;
        ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // grass lip + road
      ctx.fillStyle = '#5d7a3a';
      ctx.fillRect(flip ? W.gapRight : 0, W.leftDeckY - 6, flip ? 1280 - W.gapRight : W.gapLeft, 8);
      ctx.fillStyle = '#3d3a36';
      ctx.fillRect(flip ? W.gapRight : 0, W.leftDeckY - 2, flip ? 1280 - W.gapRight : W.gapLeft, 3);
      ctx.fillStyle = '#e8d9a0';
      for (let x = (flip ? W.gapRight + 20 : 10); x < (flip ? 1270 : W.gapLeft - 10); x += 46) {
        ctx.fillRect(x, W.leftDeckY - 1, 22, 2);
      }
    };
    cliff(0, W.gapLeft, false);
    cliff(W.gapRight, 1280, true);
    // wooden signposts at each cliff edge
    for (const x of [W.gapLeft - 26, W.gapRight + 14]) {
      ctx.fillStyle = '#6b4a26';
      ctx.fillRect(x, W.leftDeckY - 34, 5, 34);
      ctx.fillStyle = '#8a5f30';
      ctx.fillRect(x - 16, W.leftDeckY - 48, 38, 16);
      ctx.fillStyle = '#f4ead8';
      ctx.font = 'bold 9px Trebuchet MS';
      ctx.fillText('STRAIT', x - 13, W.leftDeckY - 36);
    }
    // lighthouse on the right cliff
    ctx.fillStyle = '#f4ead8';
    ctx.fillRect(1170, 210, 26, 90);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(1170, 240, 26, 14); ctx.fillRect(1170, 272, 26, 14);
    ctx.fillStyle = '#2c3e63';
    ctx.fillRect(1166, 196, 34, 16);
    const beam = ctx.createLinearGradient(1170, 204, 1000, 180);
    beam.addColorStop(0, 'rgba(255, 240, 170, 0.5)');
    beam.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(1170, 198); ctx.lineTo(1000, 150); ctx.lineTo(1000, 225); ctx.lineTo(1170, 212);
    ctx.closePath(); ctx.fill();
  }

  drawWater(ctx, t) {
    const W = WORLD;
    const g = ctx.createLinearGradient(0, W.waterY, 0, 720);
    g.addColorStop(0, '#2e6f8e');
    g.addColorStop(1, '#123a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, W.waterY, 1280, 80);
    // sun glitter + waves
    ctx.fillStyle = 'rgba(255, 220, 140, 0.35)';
    for (let i = 0; i < 26; i++) {
      const x = 560 + ((i * 37 + Math.sin(t * 1.3 + i) * 14) % 220);
      const y = W.waterY + 8 + (i % 5) * 13;
      ctx.fillRect(x, y, 26 - (i % 3) * 6, 2);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 1280; x += 16) {
      const y = W.waterY + Math.sin(x * 0.02 + t * 2.2) * 3;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  stressColor(strain, base) {
    // beams blush red as they approach their breaking strain
    if (strain < 0.25) return base;
    if (strain < 0.6) return '#e8a33d';
    return '#e84a3d';
  }

  drawParts(ctx, game) {
    const e = game.engine;
    for (const c of e.constraints) {
      if (c.type === 'strut') continue;
      const a = c.a, b = c.b;
      const strain = c.updateStrain();
      const rel = Math.min(1, strain / (c.breakStrain || 0.2));
      if (c.type === 'rope') {
        ctx.strokeStyle = rel > 0.6 ? '#e84a3d' : '#e8d9a0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + 6;
        ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
        continue;
      }
      const dx = b.x - a.x, dy = b.y - a.y;
      const ang = Math.atan2(dy, dx);
      const len = Math.hypot(dx, dy);
      const w = c.type === 'steel' ? 9 : c.type === 'plank' ? 11 : 7;
      ctx.save();
      ctx.translate(a.x, a.y); ctx.rotate(ang);
      if (c.type === 'steel') {
        ctx.fillStyle = this.stressColor(rel, '#9aa7bd');
        ctx.fillRect(0, -w / 2, len, w);
        ctx.fillStyle = '#6a7688';
        ctx.fillRect(0, -w / 2, len, 2);
        ctx.fillStyle = '#d7dee8';
        for (let x = 8; x < len - 4; x += 22) {
          ctx.beginPath(); ctx.arc(x, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (c.type === 'plank') {
        ctx.fillStyle = this.stressColor(rel, '#c98f4e');
        ctx.fillRect(0, -w / 2, len, w);
        ctx.fillStyle = 'rgba(90, 50, 15, 0.55)';
        ctx.fillRect(0, -1, len, 1.5);
        ctx.fillRect(0, w / 2 - 2, len, 1.5);
        for (let x = 6; x < len; x += 18) {
          ctx.fillRect(x, -w / 2 + 1, 1.5, w - 2);
        }
      } else {
        ctx.fillStyle = this.stressColor(rel, '#b07a3e');
        ctx.fillRect(0, -w / 2, len, w);
        ctx.fillStyle = '#8a5a28';
        ctx.fillRect(0, -w / 2, len, 1.6);
        ctx.fillStyle = '#d9a05b';
        ctx.fillRect(0, w / 2 - 2.4, len, 1.6);
        ctx.fillStyle = '#7a4d1e';
        for (let x = 10; x < len; x += 26) {
          ctx.beginPath(); ctx.arc(x, 0, 1.6, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      // joint bolts
      for (const p of [a, b]) {
        ctx.fillStyle = '#2c2c34';
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e8d9a0';
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // free particles: wheels and balloons
    for (const p of e.particles) {
      if (p.kind === 'wheel') {
        ctx.fillStyle = '#2c2c34';
        ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8a94a6';
        ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#2c2c34'; ctx.lineWidth = 2;
        const ang = Math.atan2(p.y - p.py, p.x - p.px);
        for (let i = 0; i < 3; i++) {
          const a2 = ang + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a2) * 11, p.y + Math.sin(a2) * 11);
          ctx.stroke();
        }
        ctx.fillStyle = '#e8d9a0';
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'balloon') {
        ctx.fillStyle = '#ff7a6b';
        ctx.beginPath(); ctx.arc(p.x, p.y, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e85a4b';
        ctx.beginPath(); ctx.arc(p.x - 6, p.y - 4, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(p.x - 6, p.y - 7, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6b4a26';
        ctx.fillRect(p.x - 5, p.y + 16, 10, 7);
      } else if (p.kind === 'crate') {
        ctx.fillStyle = '#8a5f30';
        ctx.fillRect(p.x - 8, p.y - 8, 16, 16);
        ctx.strokeStyle = '#5d3f1e'; ctx.lineWidth = 2;
        ctx.strokeRect(p.x - 8, p.y - 8, 16, 16);
        ctx.beginPath();
        ctx.moveTo(p.x - 8, p.y - 8); ctx.lineTo(p.x + 8, p.y + 8);
        ctx.moveTo(p.x + 8, p.y - 8); ctx.lineTo(p.x - 8, p.y + 8);
        ctx.stroke();
      }
    }
  }

  drawCart(ctx, game) {
    const cart = game.cart;
    if (!cart) return;
    const [c1, c2, cab] = cart.body;
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(c1.x - 8, c1.y + 4); ctx.lineTo(c2.x + 8, c2.y + 4);
    ctx.lineTo(cab.x + 12, cab.y - 2); ctx.lineTo(cab.x - 12, cab.y - 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead8';
    ctx.font = 'bold 10px Trebuchet MS';
    ctx.fillText('FERRY CART', c1.x - 6, c1.y - 6);
  }

  drawEffects(ctx, game, dt) {
    // splash / break flashes
    this.flash = this.flash.filter((f) => (f.t += dt) < 0.7);
    for (const f of this.flash) {
      const a = 1 - f.t / 0.7;
      if (f.kind === 'splash') {
        ctx.fillStyle = `rgba(190, 230, 255, ${a})`;
        for (let i = 0; i < 8; i++) {
          const ang = -Math.PI / 2 + (i - 3.5) * 0.35;
          const d = 12 + f.t * 90;
          ctx.beginPath();
          ctx.arc(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d - f.t * 30, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (f.kind === 'break') {
        ctx.strokeStyle = `rgba(255, 210, 120, ${a})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          ctx.moveTo(f.x + Math.cos(ang) * 4, f.y + Math.sin(ang) * 4);
          ctx.lineTo(f.x + Math.cos(ang) * (10 + f.t * 40), f.y + Math.sin(ang) * (10 + f.t * 40));
        }
        ctx.stroke();
      }
    }
    // dust motes over the cliffs
    ctx.fillStyle = 'rgba(255, 240, 200, 0.25)';
    for (let i = 0; i < 20; i++) {
      const x = (i * 173 + game.engine.time * 12) % 1280;
      const y = 180 + ((i * 97) % 300) + Math.sin(game.engine.time + i) * 6;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  drawWind(ctx, game, t) {
    const w = game.engine.wind;
    if (Math.abs(w) < 40) return;
    const dir = Math.sign(w);
    const strength = Math.min(1, Math.abs(w) / 900);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + strength * 0.45})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const y = 120 + i * 52 + Math.sin(t * 3 + i * 2) * 8;
      const x0 = ((i * 211 + t * 260 * dir) % 1400 + 1400) % 1400 - 60;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + 60 * dir * strength + 20 * dir, y + 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + 70 * dir, y + 4);
      ctx.lineTo(x0 + 84 * dir, y + 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 15px Trebuchet MS';
    ctx.fillText(dir > 0 ? 'GUST →' : '← GUST', dir > 0 ? 1120 : 60, 60);
  }

  drawGhost(ctx, game) {
    const g = game.ghost;
    if (!g || !g.visible) return;
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    if (g.type === 'wheel' || g.type === 'balloon') {
      ctx.arc(g.x, g.y, g.type === 'wheel' ? 16 : 18, 0, Math.PI * 2);
    } else {
      ctx.moveTo(g.ax, g.ay); ctx.lineTo(g.bx, g.by);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    // snap markers
    for (const s of [game.snapTarget(g.ax, g.ay), game.snapTarget(g.bx, g.by)]) {
      if (s) {
        ctx.strokeStyle = '#ffb347';
        ctx.beginPath(); ctx.arc(s.particle.x, s.particle.y, 10, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(12, 18, 32, 0.8)';
    ctx.font = 'bold 13px Trebuchet MS';
    const cost = g.cost ?? 0;
    ctx.fillText(`cost ${cost} timber · ${game.budget - cost} left`, g.bx + 12, g.by - 12);
  }

  drawAnchors(ctx, game) {
    for (const a of game.anchors) {
      ctx.fillStyle = '#2c2c34';
      ctx.beginPath(); ctx.arc(a.x, a.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4ead8';
      ctx.font = 'bold 9px Trebuchet MS';
      ctx.fillText(a.label, a.x + 9, a.y + 3);
    }
  }
}
