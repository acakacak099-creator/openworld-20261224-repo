// world.js — the vale itself: heightfield, sea, road, landmarks, props.
// Everything is generated from one seed so the map, the minimap and the
// ground under your feet always agree.

export const WORLD = 420;            // metres, square, centred on 0,0
export const SEA = 0.0;              // water level

function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function smoothNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  return smoothNoise(x, y) * 0.55 + smoothNoise(x * 2.1, y * 2.1) * 0.3
       + smoothNoise(x * 4.3, y * 4.3) * 0.15;
}

// The road: a Catmull-Rom spline through the vale's places, village to
// lighthouse. flattenRoad() presses the ground down to it and the renderer
// paints it, so the route you see on the map is the route underfoot.
export const ROAD_POINTS = [
  [-150, 150], [-118, 112], [-92, 96], [-58, 74], [-30, 46], [-6, 18],
  [14, -8], [34, -38], [58, -64], [86, -88], [112, -112], [138, -136],
  [158, -158],
];
const roadSamples = [];
for (let i = 0; i < ROAD_POINTS.length - 1; i++) {
  const p0 = ROAD_POINTS[Math.max(0, i - 1)], p1 = ROAD_POINTS[i];
  const p2 = ROAD_POINTS[i + 1], p3 = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 2)];
  for (let t = 0; t < 1; t += 0.04) {
    const t2 = t * t, t3 = t2 * t;
    roadSamples.push([
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ]);
  }
}
export function roadDistance(x, z) {
  let best = 1e9;
  for (const [rx, rz] of roadSamples) {
    const d = (x - rx) * (x - rx) + (z - rz) * (z - rz);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
export { roadSamples };

function rawHeight(x, z) {
  const d = Math.hypot(x, z) / (WORLD * 0.5);
  let h = (fbm(x * 0.011 + 7, z * 0.011 + 3) - 0.42) * 46;
  h += Math.max(0, fbm(x * 0.004 + 21, z * 0.004 + 9) - 0.62) * 130;   // the high fell
  h -= Math.pow(Math.max(0, d - 0.55), 2) * 90;                        // fall to the sea
  // village shelf and lighthouse point stay gentle
  const shelf = Math.exp(-((x + 92) ** 2 + (z - 96) ** 2) / 2600);
  h = h * (1 - shelf * 0.75) + 3.2 * shelf;
  const point = Math.exp(-((x - 162) ** 2 + (z + 162) ** 2) / 1500);
  h = h * (1 - point * 0.8) + 5.5 * point;
  return h;
}

const GRID = 169, CELL = WORLD / (GRID - 1);
const heights = new Float32Array(GRID * GRID);
for (let j = 0; j < GRID; j++) {
  for (let i = 0; i < GRID; i++) {
    const x = -WORLD / 2 + i * CELL, z = -WORLD / 2 + j * CELL;
    let h = rawHeight(x, z);
    const rd = roadDistance(x, z);
    if (rd < 9 && h > SEA + 0.4) {           // press a causeway along the road
      const t = Math.max(0, 1 - rd / 9);
      h = h * (1 - t * 0.85) + Math.max(h * 0.35, 1.6) * t * 0.85;
    }
    heights[j * GRID + i] = h;
  }
}
export function groundHeight(x, z) {
  const gx = Math.min(GRID - 1.001, Math.max(0, (x + WORLD / 2) / CELL));
  const gz = Math.min(GRID - 1.001, Math.max(0, (z + WORLD / 2) / CELL));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const a = heights[j * GRID + i], b = heights[j * GRID + i + 1];
  const c = heights[(j + 1) * GRID + i], d = heights[(j + 1) * GRID + i + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
export function slopeAt(x, z) {
  const e = 2.2;
  return Math.hypot(groundHeight(x + e, z) - groundHeight(x - e, z),
                    groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e);
}

// Places the route is made of. `kind` picks the drawn landmark.
export const PLACES = [
  { id: 'village',   name: 'Emberwick Village', x: -92,  z: 96,   kind: 'village' },
  { id: 'mill',      name: 'Tallow Windmill',   x: -34,  z: 30,   kind: 'windmill' },
  { id: 'shrine',    name: 'Moth Shrine',       x: 22,   z: -22,  kind: 'shrine' },
  { id: 'harbour',   name: 'Gull Harbour',      x: 92,   z: -96,  kind: 'harbour' },
  { id: 'lighthouse',name: 'Lantern Point',     x: 162,  z: -162, kind: 'lighthouse' },
  { id: 'fell',      name: 'The High Fell',     x: -120, z: -110, kind: 'peak' },
  { id: 'stones',    name: 'Standing Stones',   x: 60,   z: 96,   kind: 'stones' },
  { id: 'falls',     name: 'Wren Falls',        x: -158, z: 8,    kind: 'falls' },
];

// Deterministic scatter: pines on the slopes, rocks, lantern posts by the
// road, cottages in the village, boats in the harbour.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
export const PROPS = [];
{
  const rand = rng(20261224);
  for (let n = 0; n < 900; n++) {
    const x = (rand() - 0.5) * WORLD * 0.94, z = (rand() - 0.5) * WORLD * 0.94;
    const h = groundHeight(x, z);
    if (h < 1.2 || h > 34 || slopeAt(x, z) > 0.85 || roadDistance(x, z) < 5) continue;
    PROPS.push({ kind: rand() < 0.82 ? 'pine' : 'rock', x, z, s: 0.75 + rand() * 0.9, r: rand() * 6.28 });
  }
  for (let i = 4; i < roadSamples.length - 4; i += 14) {
    const [x, z] = roadSamples[i];
    PROPS.push({ kind: 'lamp', x: x + 3.4, z: z + 1.2, s: 1, r: 0 });
  }
  const cottageSpots = [[-104, 88], [-98, 104], [-86, 84], [-80, 100], [-94, 112], [-108, 100], [-76, 90]];
  cottageSpots.forEach(([x, z], i) => PROPS.push({ kind: 'cottage', x, z, s: 1, r: i * 0.9, hue: i }));
  [[104, -104], [116, -92], [98, -116]].forEach(([x, z], i) =>
    PROPS.push({ kind: 'boat', x, z, s: 1, r: i * 1.7 }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    PROPS.push({ kind: 'standing', x: 60 + Math.cos(a) * 9, z: 96 + Math.sin(a) * 9, s: 1, r: a });
  }
  PROPS.push({ kind: 'windmill', x: -34, z: 30, s: 1, r: 0.6 });
  PROPS.push({ kind: 'lighthouse', x: 162, z: -162, s: 1, r: 0 });
  PROPS.push({ kind: 'shrine', x: 22, z: -22, s: 1, r: 0 });
  PROPS.push({ kind: 'cart', x: -84, z: 92, s: 1, r: 2.4 });
}
export const CART_HOME = { x: -84, z: 92 };
