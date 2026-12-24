// hud.js — what the keeper reads while crossing: the quest banner, a compass
// ribbon, stamina and coins, and a parchment map of the whole vale with the
// road, the places, the route marker and you.

import { WORLD, PLACES, roadSamples, groundHeight } from './world.js';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(18,24,36,0.66)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,222,160,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawHud(ctx, W, H, state) {
  const { player, quests, clock, time, nearCart } = state;
  ctx.save();
  ctx.textBaseline = 'middle';

  // quest banner, top centre
  const head = quests.headline();
  ctx.font = '600 21px Georgia, serif';
  const tw = ctx.measureText(head).width;
  panel(ctx, W / 2 - tw / 2 - 46, 16, tw + 92, 44);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(W / 2 - tw / 2 - 24, 38, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4ecd9';
  ctx.textAlign = 'center';
  ctx.fillText(head, W / 2 + 8, 39);
  const target = quests.target();
  if (target) {
    const dist = Math.round(Math.hypot(player.x - target.x, player.z - target.z));
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = 'rgba(244,236,217,0.85)';
    ctx.fillText(`${dist} m`, W / 2 + tw / 2 + 30, 39);
  }

  // compass ribbon under the banner
  const cw = 340, cx = W / 2 - cw / 2, cy = 72;
  panel(ctx, cx, cy, cw, 26, 13);
  const dirs = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
  ctx.font = '600 14px Georgia, serif';
  const heading = ((Math.atan2(Math.sin(player.yaw), -Math.cos(player.yaw)) * 180 / Math.PI) % 360 + 360) % 360;
  for (const [label, deg] of dirs) {
    let rel = ((deg - heading + 540) % 360) - 180;
    if (Math.abs(rel) > 62) continue;
    ctx.fillStyle = label === 'N' ? '#ffd98a' : 'rgba(244,236,217,0.9)';
    ctx.fillText(label, W / 2 + rel * 2.6, cy + 14);
  }
  if (target) {
    const bearing = Math.atan2(target.x - player.x, -(target.z - player.z)) * 180 / Math.PI;
    let rel = ((bearing - heading + 540) % 360) - 180;
    rel = Math.max(-62, Math.min(62, rel));
    ctx.fillStyle = '#ffca7a';
    ctx.beginPath();
    const mx = W / 2 + rel * 2.6;
    ctx.moveTo(mx, cy + 5); ctx.lineTo(mx - 6, cy + 17); ctx.lineTo(mx + 6, cy + 17);
    ctx.closePath(); ctx.fill();
  }

  // coins, jars, moths — top left
  panel(ctx, 18, 16, 196, 96);
  ctx.textAlign = 'left';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`◉ ${quests.coins} coins`, 36, 42);
  ctx.fillStyle = '#f4ecd9';
  ctx.fillText(`⚱ ${quests.jars} oil jars`, 36, 70);
  ctx.fillText(`🦋 ${quests.moths} moths`, 36, 98);

  // stamina — bottom left
  panel(ctx, 18, H - 62, 240, 44);
  ctx.font = '600 14px Georgia, serif';
  ctx.fillStyle = 'rgba(244,236,217,0.9)';
  ctx.fillText(player.riding ? 'HORSE' : 'STAMINA', 34, H - 40);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(112, H - 47, 128, 14, 7); ctx.fill();
  ctx.fillStyle = player.stamina > 0.25 ? '#9fd67a' : '#e08a5a';
  ctx.beginPath(); ctx.roundRect(112, H - 47, 128 * player.stamina, 14, 7); ctx.fill();

  // controls hint — bottom centre
  ctx.textAlign = 'center';
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = 'rgba(244,236,217,0.88)';
  const hint = player.riding
    ? 'W A S D drive · Shift gallop · E step down · drag mouse to look · M map'
    : nearCart
      ? 'Press E to climb onto the lantern cart'
      : 'W A S D walk · Shift run · drag mouse to look · E cart · M map';
  const hw = ctx.measureText(hint).width;
  panel(ctx, W / 2 - hw / 2 - 20, H - 54, hw + 40, 36, 18);
  ctx.fillStyle = 'rgba(244,236,217,0.92)';
  ctx.fillText(hint, W / 2, H - 35);

  // toast
  if (quests.toast && time < quests.toastUntil) {
    ctx.font = '600 22px Georgia, serif';
    const ttw = ctx.measureText(quests.toast).width;
    panel(ctx, W / 2 - ttw / 2 - 28, H - 128, ttw + 56, 48);
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(quests.toast, W / 2, H - 103);
  }
  ctx.restore();
}

// The parchment map: terrain tint, sea, the road as a route line, named
// places, the quest marker and the keeper. Drawn small as a minimap and
// large when M is held open.
export function drawMap(ctx, x, y, size, state, big) {
  const { player, quests } = state;
  const toMap = (wx, wz) => [
    x + (wx / WORLD + 0.5) * size,
    y + (wz / WORLD + 0.5) * size,
  ];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x - 6, y - 6, size + 12, size + 12, 14);
  ctx.fillStyle = 'rgba(24,30,44,0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,222,160,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 10); ctx.clip();

  const cells = big ? 56 : 34;
  const cell = size / cells;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const wx = (i / cells - 0.5) * WORLD, wz = (j / cells - 0.5) * WORLD;
      const h = groundHeight(wx, wz);
      ctx.fillStyle = h < 0.2 ? '#3d6f96'
        : h < 1.5 ? '#d8c08c'
        : h > 26 ? '#e6ebf2'
        : h > 17 ? '#8a8d8c'
        : h > 9 ? '#6d9a5e' : '#7fae6b';
      ctx.fillRect(x + i * cell, y + j * cell, cell + 1, cell + 1);
    }
  }
  // the route
  ctx.strokeStyle = '#e8d9ae';
  ctx.lineWidth = big ? 5 : 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  roadSamples.forEach(([rx, rz], i) => {
    const [mx, my] = toMap(rx, rz);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,110,64,0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  for (const p of PLACES) {
    const [mx, my] = toMap(p.x, p.z);
    ctx.fillStyle = '#fff6dd';
    ctx.strokeStyle = '#7a5c2e';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(mx, my, big ? 6 : 4, 0, 7); ctx.fill(); ctx.stroke();
    if (big) {
      ctx.font = '600 17px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2c2416';
      ctx.fillText(p.name, mx + 1, my - 13);
      ctx.fillStyle = '#fff6dd';
      ctx.fillText(p.name, mx, my - 14);
    }
  }
  const target = quests.target();
  if (target) {
    const [mx, my] = toMap(target.x, target.z);
    const pulse = 1 + 0.25 * Math.sin(state.time * 4);
    ctx.fillStyle = '#ffb84d';
    ctx.strokeStyle = '#8a5410';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, (big ? 11 : 8) * pulse, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c3808';
    ctx.font = `700 ${big ? 15 : 11}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', mx, my + 1);
  }
  // the keeper, as an arrow
  const [px, py] = toMap(player.x, player.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(Math.atan2(Math.sin(player.yaw), -Math.cos(player.yaw)) + Math.PI);
  ctx.fillStyle = '#1d6f78';
  ctx.strokeStyle = '#eaf6f4';
  ctx.lineWidth = 1.6;
  const s = big ? 13 : 9;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.62, s * 0.8); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.62, s * 0.8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  ctx.font = `600 ${big ? 20 : 13}px Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,246,221,0.95)';
  ctx.fillText('LANTERN VALE', x + 12, y + (big ? 26 : 18));
  ctx.restore();
}
