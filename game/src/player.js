// player.js — the keeper and the lantern cart: walking with weight, running
// on stamina, wading the shallows, and driving the horse cart along (or off)
// the road. The camera trails behind and frames the distance.

import { groundHeight, roadDistance, slopeAt, SEA, WORLD } from './world.js';

export class Player {
  constructor() {
    this.x = -92; this.z = 104;          // Emberwick green
    this.yaw = Math.atan2(58, -30);      // facing up the road
    this.speed = 0;
    this.step = 0;
    this.moving = false;
    this.stamina = 1;
    this.riding = false;
  }
  update(dt, input, cart) {
    const fwd = (input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0)
              - (input.keys.has('KeyS') || input.keys.has('ArrowDown') ? 1 : 0);
    const side = (input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0)
               - (input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0);
    if (input.keys.has('KeyQ')) this.yaw -= dt * 1.7;
    if (input.keys.has('KeyE') && !this.riding) { /* handled by main */ }
    if (input.keys.has('KeyR')) this.yaw += dt * 1.7;
    this.yaw += input.lookDX * 0.0042;
    input.lookDX = 0;

    const inWater = groundHeight(this.x, this.z) < SEA + 0.3;
    const onRoad = roadDistance(this.x, this.z) < 3.4;
    const wantRun = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    let top = this.riding ? (onRoad ? 15.5 : 9.5) : 5.2;
    if (wantRun && this.stamina > 0.02) top *= this.riding ? 1.45 : 1.85;
    if (inWater && !this.riding) top *= 0.45;
    const slope = slopeAt(this.x, this.z);
    if (!this.riding) top *= Math.max(0.35, 1 - slope * 0.55);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let mx = sin * fwd + cos * side;
    let mz = cos * fwd - sin * side;
    const len = Math.hypot(mx, mz);
    this.moving = len > 0.01;
    if (this.moving) { mx /= len; mz /= len; }
    const accel = this.riding ? 7 : 16;
    this.speed += ((this.moving ? top : 0) - this.speed) * Math.min(1, dt * (this.moving ? accel / top : 6));
    if (this.moving) {
      const nx = this.x + mx * this.speed * dt;
      const nz = this.z + mz * this.speed * dt;
      const lim = WORLD * 0.47;
      // the sea and the steep fell turn you back; everything else is open
      if (Math.abs(nx) < lim && Math.abs(nz) < lim
          && groundHeight(nx, nz) > SEA - 1.6
          && slopeAt(nx, nz) < (this.riding ? 0.55 : 1.25)) {
        this.x = nx; this.z = nz;
      } else {
        this.speed *= 0.4;
      }
      this.step += dt * this.speed * (this.riding ? 0.9 : 1.9);
    }
    if (wantRun && this.moving) this.stamina = Math.max(0, this.stamina - dt * 0.16);
    else this.stamina = Math.min(1, this.stamina + dt * 0.11);

    if (this.riding) {
      cart.x = this.x; cart.z = this.z;
      cart.moving = this.moving && this.speed > 0.6;
      cart.wheel += this.speed * dt / 0.72;
    }
  }
  camera() {
    const back = this.riding ? 15 : 11.5;
    const cx = this.x - Math.sin(this.yaw) * back;
    const cz = this.z - Math.cos(this.yaw) * back;
    const ground = Math.max(groundHeight(this.x, this.z), SEA);
    const camGround = Math.max(groundHeight(cx, cz), SEA);
    return {
      x: cx, z: cz, yaw: this.yaw,
      height: Math.max(ground + (this.riding ? 6.4 : 5.4), camGround + 2.6),
    };
  }
}

export function makeCart() {
  return { x: -84, z: 92, moving: false, wheel: 0 };
}
