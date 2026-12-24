// render.js — draws the vale in third person: sky and sun, a perspective
// heightfield with the road painted on it, billboarded landmarks and props,
// the cart, and the keeper you play. No library, just canvas paths.

import { groundHeight, roadDistance, PROPS, SEA } from './world.js';

const FOCAL = 620;

function mix(a, b, t) { return a + (b - a) * t; }
function rgb(r, g, b) { return `rgb(${r | 0},${g | 0},${b | 0})`; }

// Palette keyed by time of day (0..1, 0.3 = morning, 0.72 = dusk).
export function skyAt(t) {
  const day = Math.max(0, Math.sin((t - 0.22) / 0.56 * Math.PI));
  const dusk = Math.max(0, 1 - Math.abs(t - 0.74) * 9) + Math.max(0, 1 - Math.abs(t - 0.24) * 9);
  return {
    day, dusk: Math.min(1, dusk),
    top: [mix(13, 74, day) + dusk * day * 46, mix(18, 140, day), mix(44, 205, day) - dusk * day * 60],
    low: [mix(24, 186, day) + dusk * (day + 0.12) * 78, mix(30, 216, day) - dusk * day * 44,
          mix(58, 232, day) - dusk * day * 92],
    light: 0.34 + day * 0.66,
  };
}

function groundColour(x, z, h, light, time) {
  if (h < SEA + 0.25) {                       // shallows and shore
    const w = 0.5 + 0.5 * Math.sin(x * 0.35 + z * 0.3 + time * 1.6);
    return rgb(mix(38, 64, w) * light + 12, mix(96, 140, w) * light + 14, mix(140, 175, w) * light + 16);
  }
  if (h < 1.5) return rgb(214 * light, 192 * light, 138 * light);        // sand
  if (roadDistance(x, z) < 3.1) return rgb(168 * light, 138 * light, 102 * light); // the road
  if (h > 30) return rgb(226 * light, 232 * light, 240 * light);          // snow cap
  if (h > 19) return rgb(122 * light, 118 * light, 116 * light);          // rock
  const g = 0.94 + 0.1 * Math.sin(x * 0.23 + z * 0.19) + 0.05 * Math.sin(x * 0.9 - z * 0.7);
  return rgb(84 * g * light, 140 * g * light, 76 * g * light);            // meadow
}

export class Renderer {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
  }

  // World point -> screen. cam = {x,z,yaw,height}; returns null behind us.
  project(cam, x, y, z) {
    const dx = x - cam.x, dz = z - cam.z;
    const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
    const depth = dx * sin + dz * cos;
    if (depth < 0.6) return null;
    const right = dx * cos - dz * sin;
    return {
      x: this.W / 2 + (right / depth) * FOCAL,
      y: this.H * 0.46 - ((y - cam.height) / depth) * FOCAL,
      depth, scale: FOCAL / depth,
    };
  }

  drawSky(sky, time) {
    const { ctx, W, H } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    grad.addColorStop(0, rgb(...sky.top));
    grad.addColorStop(1, rgb(...sky.low));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // sun (or moon) riding the day arc
    const ang = (time - 0.22) / 0.56 * Math.PI;
    const sx = W * (0.5 - Math.cos(ang) * 0.42), sy = H * 0.46 - Math.sin(ang) * H * 0.34;
    if (sky.day > 0.03) {
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
      glow.addColorStop(0, 'rgba(255,236,180,0.95)');
      glow.addColorStop(0.25, 'rgba(255,205,120,0.45)');
      glow.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 140, sy - 140, 280, 280);
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#e8ecf6';
      ctx.beginPath(); ctx.arc(W * 0.78, H * 0.16, 20, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 110; i++) {
        const px = ((Math.sin(i * 127.1) * 43758.5) % 1 + 1) % 1 * W;
        const py = ((Math.sin(i * 311.7) * 12543.2) % 1 + 1) % 1 * H * 0.44;
        ctx.fillRect(px, py, 2, 2);
      }
    }
    // drifting cloud banks
    ctx.fillStyle = `rgba(255,255,255,${0.1 + sky.day * 0.26})`;
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 331 + time * 9000) % (W + 420)) - 210;
      const cy = 40 + (i % 3) * 38, s = 30 + (i % 4) * 14;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 1.9, s * 0.42, 0, 0, 7);
      ctx.ellipse(cx + s * 0.7, cy - s * 0.22, s * 1.1, s * 0.36, 0, 0, 7);
      ctx.fill();
    }
  }

  drawTerrain(cam, sky, time) {
    const { ctx } = this;
    const ROWS = 44, COLS = 52;
    const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
    // camera-space grid, far rows first so nearer ground paints over
    const pts = [];
    for (let r = 0; r <= ROWS; r++) {
      const depth = 2.2 * Math.pow(1.135, r);            // 2.2 m .. ~620 m
      const row = [];
      for (let c = 0; c <= COLS; c++) {
        const right = (c / COLS - 0.5) * depth * 2.5;
        const x = cam.x + sin * depth + cos * right;
        const z = cam.z + cos * depth - sin * right;
        const h = Math.max(groundHeight(x, z), SEA - 0.15);
        row.push({ x, z, h, sx: this.W / 2 + (right / depth) * FOCAL,
                   sy: this.H * 0.46 - ((h - cam.height) / depth) * FOCAL });
      }
      pts.push(row);
    }
    for (let r = ROWS - 1; r >= 0; r--) {
      for (let c = 0; c < COLS; c++) {
        const a = pts[r][c], b = pts[r][c + 1], d = pts[r + 1][c + 1], e = pts[r + 1][c];
        const fog = Math.min(0.72, Math.pow(r / ROWS, 2.2) * 0.85);
        ctx.fillStyle = groundColour((a.x + d.x) / 2, (a.z + d.z) / 2, (a.h + d.h) / 2,
                                     sky.light * (1 - fog * 0.45) + fog * 0.22, time);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(d.sx, d.sy); ctx.lineTo(e.sx, e.sy);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  }

  drawProp(p, cam, sky, time, cartState) {
    const gy = Math.max(groundHeight(p.x, p.z), SEA);
    const base = this.project(cam, p.x, gy, p.z);
    if (!base || base.depth > 330) return;
    const { ctx } = this;
    const u = base.scale * p.s;                 // pixels per metre here
    const L = sky.light;
    const fogA = Math.max(0.25, 1 - base.depth / 420);
    ctx.save();
    ctx.globalAlpha = fogA;
    ctx.translate(base.x, base.y);
    const shadow = (w) => {
      ctx.fillStyle = 'rgba(20,30,20,0.28)';
      ctx.beginPath(); ctx.ellipse(0, 0, w * u, w * u * 0.22, 0, 0, 7); ctx.fill();
    };
    if (p.kind === 'pine') {
      shadow(1.6);
      ctx.fillStyle = rgb(92 * L, 64 * L, 42 * L);
      ctx.fillRect(-0.14 * u, -1.4 * u, 0.28 * u, 1.4 * u);
      for (let i = 0; i < 3; i++) {
        const w = (2.1 - i * 0.55) * u, y = -(1.1 + i * 1.35) * u;
        ctx.fillStyle = rgb((34 + i * 9) * L, (92 + i * 12) * L, (52 + i * 7) * L);
        ctx.beginPath();
        ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.lineTo(0, y - 1.9 * u);
        ctx.closePath(); ctx.fill();
      }
    } else if (p.kind === 'rock') {
      shadow(1.3);
      ctx.fillStyle = rgb(128 * L, 126 * L, 124 * L);
      ctx.beginPath();
      ctx.moveTo(-1.1 * u, 0); ctx.lineTo(-0.5 * u, -1.2 * u);
      ctx.lineTo(0.5 * u, -1.5 * u); ctx.lineTo(1.2 * u, 0);
      ctx.closePath(); ctx.fill();
    } else if (p.kind === 'lamp') {
      ctx.strokeStyle = rgb(70 * L, 58 * L, 48 * L);
      ctx.lineWidth = Math.max(1, 0.09 * u);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -3.1 * u); ctx.stroke();
      const lit = sky.day < 0.55;
      if (lit) {
        const g = ctx.createRadialGradient(0, -3.3 * u, 1, 0, -3.3 * u, 2.6 * u);
        g.addColorStop(0, 'rgba(255,205,110,0.85)');
        g.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-2.6 * u, -5.9 * u, 5.2 * u, 5.2 * u);
      }
      ctx.fillStyle = lit ? '#ffd98a' : rgb(200 * L, 190 * L, 160 * L);
      ctx.fillRect(-0.22 * u, -3.55 * u, 0.44 * u, 0.55 * u);
    } else if (p.kind === 'cottage') {
      shadow(4.6);
      const walls = [[238, 226, 196], [232, 204, 178], [220, 228, 214], [240, 214, 190]][p.hue % 4];
      ctx.fillStyle = rgb(walls[0] * L, walls[1] * L, walls[2] * L);
      ctx.fillRect(-3.4 * u, -3.2 * u, 6.8 * u, 3.2 * u);
      ctx.fillStyle = rgb(158 * L, 74 * L, 56 * L);
      ctx.beginPath();
      ctx.moveTo(-4 * u, -3.2 * u); ctx.lineTo(4 * u, -3.2 * u); ctx.lineTo(0, -6 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgb(96 * L, 66 * L, 44 * L);
      ctx.fillRect(-0.55 * u, -2.1 * u, 1.1 * u, 2.1 * u);
      ctx.fillStyle = sky.day < 0.5 ? '#ffca7a' : rgb(120 * L, 150 * L, 170 * L);
      ctx.fillRect(-2.6 * u, -2.5 * u, 1.1 * u, 1.1 * u);
      ctx.fillRect(1.5 * u, -2.5 * u, 1.1 * u, 1.1 * u);
      ctx.fillStyle = rgb(150 * L, 140 * L, 132 * L);
      ctx.fillRect(1.9 * u, -5.6 * u, 0.65 * u, 1.5 * u);
    } else if (p.kind === 'boat') {
      const bob = Math.sin(time * 2.2 + p.r * 4) * 0.12 * u;
      ctx.translate(0, bob);
      ctx.fillStyle = rgb(120 * L, 78 * L, 50 * L);
      ctx.beginPath();
      ctx.moveTo(-3 * u, -0.4 * u); ctx.lineTo(3 * u, -0.4 * u);
      ctx.lineTo(2.2 * u, 0.7 * u); ctx.lineTo(-2.2 * u, 0.7 * u);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgb(80 * L, 60 * L, 44 * L);
      ctx.lineWidth = Math.max(1, 0.1 * u);
      ctx.beginPath(); ctx.moveTo(0, -0.4 * u); ctx.lineTo(0, -6.4 * u); ctx.stroke();
      ctx.fillStyle = `rgba(246,242,230,${0.55 + L * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(0.15 * u, -6.2 * u); ctx.lineTo(0.15 * u, -0.8 * u); ctx.lineTo(2.5 * u, -0.8 * u);
      ctx.closePath(); ctx.fill();
    } else if (p.kind === 'standing') {
      shadow(1.4);
      ctx.fillStyle = rgb(138 * L, 136 * L, 130 * L);
      ctx.fillRect(-0.75 * u, -4.6 * u, 1.5 * u, 4.6 * u);
      ctx.fillStyle = rgb(112 * L, 110 * L, 106 * L);
      ctx.fillRect(0.1 * u, -4.6 * u, 0.65 * u, 4.6 * u);
    } else if (p.kind === 'windmill') {
      shadow(4);
      ctx.fillStyle = rgb(232 * L, 220 * L, 196 * L);
      ctx.beginPath();
      ctx.moveTo(-2.6 * u, 0); ctx.lineTo(-1.7 * u, -10 * u);
      ctx.lineTo(1.7 * u, -10 * u); ctx.lineTo(2.6 * u, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgb(120 * L, 84 * L, 58 * L);
      ctx.beginPath();
      ctx.moveTo(-2.2 * u, -10 * u); ctx.lineTo(2.2 * u, -10 * u); ctx.lineTo(0, -13 * u);
      ctx.closePath(); ctx.fill();
      ctx.save();
      ctx.translate(0, -10.6 * u);
      ctx.rotate(time * 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = `rgba(248,244,232,${0.5 + L * 0.5})`;
        ctx.fillRect(0.3 * u, -0.55 * u, 6.4 * u, 1.1 * u);
        ctx.fillStyle = rgb(110 * L, 82 * L, 56 * L);
        ctx.fillRect(0, -0.09 * u, 6.9 * u, 0.18 * u);
      }
      ctx.restore();
    } else if (p.kind === 'lighthouse') {
      shadow(4.4);
      for (let i = 0; i < 5; i++) {
        const w0 = (3.4 - i * 0.34) * u, w1 = (3.4 - (i + 1) * 0.34) * u;
        ctx.fillStyle = i % 2 ? rgb(196 * L, 62 * L, 54 * L) : rgb(244 * L, 240 * L, 230 * L);
        ctx.beginPath();
        ctx.moveTo(-w0 / 2, -i * 3.4 * u); ctx.lineTo(w0 / 2, -i * 3.4 * u);
        ctx.lineTo(w1 / 2, -(i + 1) * 3.4 * u); ctx.lineTo(-w1 / 2, -(i + 1) * 3.4 * u);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = rgb(52 * L, 56 * L, 66 * L);
      ctx.fillRect(-1.15 * u, -19.2 * u, 2.3 * u, 2.2 * u);
      const beam = sky.day < 0.6;
      ctx.fillStyle = beam ? '#ffe9a8' : rgb(150 * L, 170 * L, 190 * L);
      ctx.fillRect(-0.8 * u, -18.9 * u, 1.6 * u, 1.6 * u);
      if (beam) {
        const a = time * 0.7;
        ctx.save();
        ctx.translate(0, -18.1 * u);
        ctx.rotate(Math.sin(a) * 0.5);
        const g = ctx.createLinearGradient(0, 0, 46 * u, 0);
        g.addColorStop(0, 'rgba(255,232,160,0.5)');
        g.addColorStop(1, 'rgba(255,232,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(46 * u, -4.5 * u); ctx.lineTo(46 * u, 4.5 * u);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    } else if (p.kind === 'shrine') {
      shadow(3.4);
      ctx.fillStyle = rgb(150 * L, 146 * L, 140 * L);
      for (const dx of [-2.6, 2.6]) ctx.fillRect((dx - 0.45) * u, -5.4 * u, 0.9 * u, 5.4 * u);
      ctx.fillRect(-3.6 * u, -6.1 * u, 7.2 * u, 0.8 * u);
      ctx.fillStyle = rgb(196 * L, 84 * L, 64 * L);
      ctx.beginPath();
      ctx.moveTo(-4.3 * u, -6.1 * u); ctx.lineTo(4.3 * u, -6.1 * u); ctx.lineTo(0, -8.6 * u);
      ctx.closePath(); ctx.fill();
      const glow = 0.6 + 0.4 * Math.sin(time * 3.1);
      ctx.fillStyle = `rgba(255,${190 + glow * 40 | 0},110,0.95)`;
      ctx.beginPath(); ctx.arc(0, -2.6 * u, 0.55 * u, 0, 7); ctx.fill();
    } else if (p.kind === 'cart') {
      this.drawCart(u, L, cartState, time);
    }
    ctx.restore();
  }

  drawCart(u, L, state, time) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(20,30,20,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 0, 3.4 * u, 0.7 * u, 0, 0, 7); ctx.fill();
    // horse
    const trot = state && state.moving ? Math.sin(time * 11) * 0.16 * u : 0;
    ctx.fillStyle = rgb(122 * L, 84 * L, 58 * L);
    ctx.beginPath(); ctx.ellipse(2.6 * u, -1.85 * u, 1.35 * u, 0.72 * u, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.15 * u, -2.5 * u, 0.62 * u, 0.34 * u, -0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = rgb(100 * L, 68 * L, 46 * L);
    ctx.lineWidth = Math.max(1.4, 0.22 * u);
    for (const [lx, ph] of [[1.7, 0], [2.2, 3.1], [3.3, 3.1], [3.8, 0]]) {
      ctx.beginPath();
      ctx.moveTo(lx * u, -1.3 * u);
      ctx.lineTo((lx + Math.sin(time * 11 + ph) * (state && state.moving ? 0.4 : 0)) * u, trot * Math.cos(ph));
      ctx.stroke();
    }
    ctx.strokeStyle = rgb(66 * L, 46 * L, 34 * L);
    ctx.beginPath(); ctx.moveTo(1.35 * u, -2.2 * u); ctx.quadraticCurveTo(0.9 * u, -1.2 * u, 1.1 * u, -0.5 * u); ctx.stroke();
    // cart bed, canopy, lantern cargo, wheels
    ctx.fillStyle = rgb(146 * L, 104 * L, 66 * L);
    ctx.fillRect(-2.5 * u, -1.7 * u, 3.4 * u, 1.15 * u);
    ctx.fillStyle = rgb(88 * L, 116 * L, 132 * L);
    ctx.beginPath();
    ctx.moveTo(-2.7 * u, -1.7 * u);
    ctx.quadraticCurveTo(-0.8 * u, -3.6 * u, 1.1 * u, -1.7 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(-1.7 * u, -1.95 * u, 0.34 * u, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.7 * u, -2.05 * u, 0.3 * u, 0, 7); ctx.fill();
    for (const wx of [-1.9, 0.2]) {
      ctx.strokeStyle = rgb(84 * L, 60 * L, 40 * L);
      ctx.lineWidth = Math.max(1.6, 0.16 * u);
      ctx.beginPath(); ctx.arc(wx * u, -0.72 * u, 0.72 * u, 0, 7); ctx.stroke();
      ctx.beginPath();
      const a = state ? state.wheel : 0;
      ctx.moveTo(wx * u, -0.72 * u);
      ctx.lineTo((wx + Math.cos(a) * 0.72) * u, (-0.72 + Math.sin(a) * 0.72) * u);
      ctx.stroke();
    }
  }

  drawKeeper(cam, player, sky, time) {
    const gy = Math.max(groundHeight(player.x, player.z), SEA);
    const base = this.project(cam, player.x, gy, player.z);
    if (!base) return;
    const { ctx } = this;
    const u = base.scale, L = sky.light;
    const bob = player.moving ? Math.abs(Math.sin(player.step)) * 0.09 * u : 0;
    ctx.save();
    ctx.translate(base.x, base.y - bob);
    ctx.fillStyle = 'rgba(20,30,20,0.32)';
    ctx.beginPath(); ctx.ellipse(0, bob, 0.62 * u, 0.16 * u, 0, 0, 7); ctx.fill();
    const swing = player.moving ? Math.sin(player.step) * 0.34 * u : 0;
    ctx.strokeStyle = rgb(70 * L, 58 * L, 74 * L);
    ctx.lineWidth = Math.max(2, 0.21 * u);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -0.92 * u); ctx.lineTo(swing, -0.04 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -0.92 * u); ctx.lineTo(-swing, -0.04 * u); ctx.stroke();
    // teal keeper's coat with a cream scarf
    ctx.fillStyle = rgb(38 * L + 8, 116 * L + 10, 122 * L + 12);
    ctx.beginPath();
    ctx.moveTo(-0.42 * u, -0.78 * u); ctx.lineTo(0.42 * u, -0.78 * u);
    ctx.lineTo(0.3 * u, -1.62 * u); ctx.lineTo(-0.3 * u, -1.62 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgb(34 * L + 6, 102 * L + 8, 108 * L + 10);
    ctx.lineWidth = Math.max(2, 0.17 * u);
    ctx.beginPath(); ctx.moveTo(-0.3 * u, -1.5 * u); ctx.lineTo(-0.52 * u, -0.95 * u - swing * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.3 * u, -1.5 * u); ctx.lineTo(0.56 * u, -1.02 * u + swing * 0.5); ctx.stroke();
    ctx.fillStyle = rgb(240 * L, 226 * L, 188 * L);
    ctx.fillRect(-0.3 * u, -1.72 * u, 0.6 * u, 0.2 * u);
    ctx.fillStyle = rgb(232 * L, 186 * L, 152 * L);
    ctx.beginPath(); ctx.arc(0, -1.92 * u, 0.27 * u, 0, 7); ctx.fill();
    ctx.fillStyle = rgb(176 * L, 84 * L, 52 * L);          // russet cap
    ctx.beginPath(); ctx.arc(0, -2.02 * u, 0.29 * u, Math.PI, 0); ctx.fill();
    ctx.fillRect(-0.34 * u, -2.06 * u, 0.68 * u, 0.09 * u);
    // the lantern in hand, lit when the vale dims
    const lx = 0.62 * u, ly = -1.0 * u + swing * 0.5;
    if (sky.day < 0.62) {
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 2.4 * u);
      g.addColorStop(0, 'rgba(255,214,130,0.8)');
      g.addColorStop(1, 'rgba(255,196,100,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 2.4 * u, ly - 2.4 * u, 4.8 * u, 4.8 * u);
    }
    ctx.fillStyle = '#ffdf9e';
    ctx.fillRect(lx - 0.14 * u, ly - 0.2 * u, 0.28 * u, 0.4 * u);
    ctx.strokeStyle = rgb(60 * L, 50 * L, 44 * L);
    ctx.lineWidth = Math.max(1, 0.05 * u);
    ctx.strokeRect(lx - 0.14 * u, ly - 0.2 * u, 0.28 * u, 0.4 * u);
    ctx.restore();
  }

  drawBeacon(cam, target, time) {
    if (!target) return;
    const gy = Math.max(groundHeight(target.x, target.z), SEA);
    const base = this.project(cam, target.x, gy, target.z);
    if (!base) return;
    const { ctx } = this;
    const pulse = 0.75 + 0.25 * Math.sin(time * 3.4);
    const top = this.project(cam, target.x, gy + 26, target.z);
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    grad.addColorStop(0, 'rgba(255,214,120,0)');
    grad.addColorStop(1, `rgba(255,214,120,${0.5 * pulse})`);
    ctx.fillStyle = grad;
    const w = Math.max(3, base.scale * 1.1);
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = `rgba(255,224,150,${0.85 * pulse})`;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, Math.max(6, base.scale * 2.4), Math.max(2, base.scale * 0.55), 0, 0, 7);
    ctx.fill();
  }

  drawBirds(cam, time, sky) {
    const { ctx } = this;
    ctx.strokeStyle = `rgba(40,48,64,${0.35 + sky.day * 0.5})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 211 + time * 26) % (this.W + 160)) - 80;
      const by = 90 + (i % 3) * 36 + Math.sin(time * 1.3 + i) * 7;
      const flap = Math.sin(time * 7 + i * 2) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap);
      ctx.quadraticCurveTo(bx, by - 4, bx + 11, by + flap);
      ctx.stroke();
    }
  }

  render(state) {
    const { cam, player, cart, target, time, clock } = state;
    const sky = skyAt(clock);
    this.drawSky(sky, clock);
    this.drawTerrain(cam, sky, time);
    this.drawBeacon(cam, target, time);
    const sorted = PROPS
      .map((p) => ({ p, d: (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 }))
      .filter((e) => e.d < 330 * 330)
      .sort((a, b) => b.d - a.d);
    for (const { p } of sorted) {
      if (p.kind === 'cart') {
        this.drawProp({ ...p, x: cart.x, z: cart.z }, cam, sky, time, cart);
      } else {
        this.drawProp(p, cam, sky, time, null);
      }
    }
    if (!player.riding) this.drawKeeper(cam, player, sky, time);
    this.drawBirds(cam, time, sky);
    if (sky.day < 0.35) {                        // night settles over the vale
      this.ctx.fillStyle = `rgba(10,16,38,${(0.35 - sky.day) * 0.55})`;
      this.ctx.fillRect(0, 0, this.W, this.H);
    }
  }
}
