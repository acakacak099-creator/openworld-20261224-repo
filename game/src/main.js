// main.js — Lantern Vale: you are the lantern keeper of a small open world.
// Cross it on foot or by horse cart, follow the road or leave it, and carry
// five errands from Emberwick Village to Lantern Point before dusk settles.

import { Renderer } from './render.js';
import { Player, makeCart } from './player.js';
import { QuestLog, PICKUPS } from './quests.js';
import { drawHud, drawMap } from './hud.js';
import { ValeAudio } from './audio.js';
import { groundHeight, SEA } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const renderer = new Renderer(canvas);
const player = new Player();
const cart = makeCart();
const quests = new QuestLog();
const audio = new ValeAudio();

const input = { keys: new Set(), lookDX: 0 };
let screen = 'title';            // title | play | won
let mapOpen = false;
let clock = 0.34;                // morning; a full day takes ~7 minutes
let time = 0;
let lastStepPhase = 0;
let wonAt = 0;

addEventListener('keydown', (e) => {
  audio.ensure();
  if (e.code === 'KeyM') mapOpen = !mapOpen;
  if (e.code === 'KeyN') audio.toggleMute();
  if (e.code === 'KeyE' && screen === 'play') toggleCart();
  if ((e.code === 'Enter' || e.code === 'Space') && screen !== 'play') startPlay();
  input.keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => input.keys.delete(e.code));
let dragging = false, lastMX = 0;
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  if (screen !== 'play') { startPlay(); return; }
  dragging = true; lastMX = e.clientX;
});
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  input.lookDX += e.clientX - lastMX;
  lastMX = e.clientX;
});
addEventListener('pointerup', () => { dragging = false; });

function startPlay() {
  if (screen === 'won') { location.reload(); return; }
  screen = 'play';
}
function toggleCart() {
  if (player.riding) {
    player.riding = false;
    player.x += Math.cos(player.yaw) * 3;
    player.z -= Math.sin(player.yaw) * 3;
  } else if (Math.hypot(player.x - cart.x, player.z - cart.z) < 6.5) {
    player.riding = true;
    player.x = cart.x; player.z = cart.z;
  }
}

function drawPickups(cam) {
  for (const p of PICKUPS) {
    if (p.taken) continue;
    const gy = Math.max(groundHeight(p.x, p.z), SEA);
    const s = renderer.project(cam, p.x, gy + 1.1 + Math.sin(time * 2.4 + p.bob) * 0.25, p.z);
    if (!s || s.depth > 160) continue;
    const u = s.scale;
    ctx.save();
    ctx.translate(s.x, s.y);
    if (p.kind === 'jar') {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 1.5 * u);
      g.addColorStop(0, 'rgba(255,214,130,0.75)');
      g.addColorStop(1, 'rgba(255,196,100,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1.5 * u, -1.5 * u, 3 * u, 3 * u);
      ctx.fillStyle = '#c98a3d';
      ctx.beginPath(); ctx.ellipse(0, 0.2 * u, 0.34 * u, 0.44 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffdf9e';
      ctx.fillRect(-0.12 * u, -0.42 * u, 0.24 * u, 0.3 * u);
    } else {
      const flap = Math.sin(time * 14 + p.bob * 3) * 0.5;
      ctx.fillStyle = 'rgba(246,238,214,0.95)';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(dir * 0.34 * u, -flap * 0.2 * u, 0.38 * u, 0.2 * u, dir * flap * 0.7, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#8a6a44';
      ctx.beginPath(); ctx.ellipse(0, 0, 0.11 * u, 0.3 * u, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}

function checkPickups() {
  for (const p of PICKUPS) {
    if (p.taken) continue;
    if (Math.hypot(player.x - p.x, player.z - p.z) < 3.2) {
      p.taken = true;
      if (p.kind === 'jar') { quests.jars++; quests.coins += 4; }
      else quests.moths++;
      quests.toast = p.kind === 'jar' ? 'Lantern-oil jar  ·  +4 coins' : 'A lost moth joins your lantern';
      quests.toastUntil = time + 2.6;
      audio.pickup();
    }
  }
}

function titleScreen() {
  ctx.save();
  const grad = ctx.createLinearGradient(0, H * 0.55, 0, H);
  grad.addColorStop(0, 'rgba(10,16,30,0)');
  grad.addColorStop(1, 'rgba(10,16,30,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 92px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText('LANTERN VALE', W / 2, H * 0.3);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 27px Georgia, serif';
  ctx.fillStyle = '#f4ecd9';
  ctx.fillText('Five errands, one road, and a lighthouse waiting for its oil.', W / 2, H * 0.3 + 52);
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = 'rgba(244,236,217,0.92)';
  const lines = [
    'Walk with W A S D · hold Shift to run · drag the mouse to look around',
    'Press E by the cart to drive it · M opens the parchment map',
    'Follow the golden beacon — or leave the road and see what the vale hides.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H * 0.72 + i * 34));
  ctx.font = '700 26px Georgia, serif';
  ctx.fillStyle = `rgba(255,217,138,${0.7 + 0.3 * Math.sin(time * 3)})`;
  ctx.fillText('Press Enter or click to begin', W / 2, H * 0.72 + 128);
  ctx.restore();
}

function wonScreen() {
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,30,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('THE VALE IS LIT', W / 2, H * 0.34);
  ctx.font = '25px Georgia, serif';
  ctx.fillStyle = '#f4ecd9';
  ctx.fillText(`Every lantern burns, keeper.  ${quests.coins} coins · ${quests.jars} oil jars · ${quests.moths} moths`, W / 2, H * 0.34 + 56);
  ctx.fillText('Keep roaming, or press Enter to walk the road again.', W / 2, H * 0.34 + 98);
  ctx.restore();
}

// Screenshot staging (?shot=1..4): real play states, posed for the maker.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  screen = 'play';
  if (shot === '1') {           // cover: village road, windmill ahead, morning
    player.x = -58; player.z = 76; player.yaw = Math.atan2(24, -46); clock = 0.36;
  } else if (shot === '2') {    // the parchment map over the shrine road
    player.x = 2; player.z = -2; player.yaw = Math.atan2(20, -20); clock = 0.44;
    quests.stage = 2; mapOpen = true;
  } else if (shot === '3') {    // driving the cart to the harbour at dusk
    player.x = 70; player.z = -74; player.yaw = Math.atan2(22, -22); clock = 0.7;
    player.riding = true; cart.x = player.x; cart.z = player.z;
    cart.moving = true; quests.stage = 3;
  } else if (shot === '4') {    // Lantern Point at nightfall, beam sweeping
    player.x = 128; player.z = -128; player.yaw = Math.atan2(34, -34); clock = 0.8;
    quests.stage = 3;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (screen === 'play') {
    clock = (clock + dt / 420) % 1;
    player.update(dt, input, cart);
    if (quests.check(player, time)) {
      audio.chime();
      if (quests.done && !wonAt) { wonAt = time; setTimeout(() => { screen = 'won'; }, 2600); }
    }
    checkPickups();
    const phase = Math.floor(player.step / Math.PI);
    if (player.moving && phase !== lastStepPhase) { lastStepPhase = phase; audio.step(player.riding); }
  }
  const cam = player.camera();
  renderer.render({ cam, player, cart, target: quests.target(), time, clock });
  drawPickups(cam);
  if (screen === 'title') titleScreen();
  else {
    drawHud(ctx, W, H, {
      player, quests, clock, time,
      nearCart: !player.riding && Math.hypot(player.x - cart.x, player.z - cart.z) < 6.5,
    });
    if (mapOpen) drawMap(ctx, W / 2 - 250, H / 2 - 250, 500, { player, quests, time }, true);
    else drawMap(ctx, W - 232, 16, 208, { player, quests, time }, false);
    if (screen === 'won') wonScreen();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
