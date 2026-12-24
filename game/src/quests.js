// quests.js — the keeper's errands: a chain of deliveries across the vale,
// plus lantern-oil jars and lost moths to gather along the way.

import { PLACES } from './world.js';

const place = (id) => PLACES.find((p) => p.id === id);

export const ERRANDS = [
  { from: 'village', to: 'mill',       item: 'a sack of emberwheat',
    say: 'Take the emberwheat up to Tallow Windmill, keeper.' },
  { from: 'mill', to: 'shrine',        item: 'a bag of fresh flour',
    say: 'Flour for the Moth Shrine, before the moths wake.' },
  { from: 'shrine', to: 'harbour',     item: 'a blessed lantern',
    say: 'Carry the blessed lantern down to Gull Harbour.' },
  { from: 'harbour', to: 'lighthouse', item: 'a cask of lantern oil',
    say: 'Lantern oil for Lantern Point — mind the causeway.' },
  { from: 'lighthouse', to: 'village', item: 'the keeper’s logbook',
    say: 'Bring the logbook home to Emberwick, and the vale is lit.' },
];

export class QuestLog {
  constructor() {
    this.stage = 0;              // index into ERRANDS
    this.carrying = true;        // start holding the first parcel
    this.done = false;
    this.coins = 0;
    this.jars = 0;
    this.moths = 0;
    this.toast = '';
    this.toastUntil = 0;
  }
  target() {
    if (this.done) return null;
    const e = ERRANDS[this.stage];
    return place(this.carrying ? e.to : e.from);
  }
  headline() {
    if (this.done) return 'The vale is lit — roam as you please';
    const e = ERRANDS[this.stage];
    return this.carrying
      ? `Deliver ${e.item} to ${place(e.to).name}`
      : `Collect ${e.item} at ${place(e.from).name}`;
  }
  // Called every frame; returns true when an errand step completes.
  check(player, now) {
    if (this.done) return false;
    const t = this.target();
    if (Math.hypot(player.x - t.x, player.z - t.z) > 7) return false;
    const e = ERRANDS[this.stage];
    if (this.carrying) {
      this.coins += 12;
      this.toast = `Delivered to ${t.name}  ·  +12 coins`;
      this.stage++;
      if (this.stage >= ERRANDS.length) {
        this.done = true;
        this.toast = 'Every lantern in the vale is lit. Thank you, keeper.';
      } else {
        this.carrying = false;
      }
    } else {
      this.carrying = true;
      this.toast = e.say;
    }
    this.toastUntil = now + 4.2;
    return true;
  }
}

// Collectibles scattered off the road: oil jars worth coins, moths worth joy.
export const PICKUPS = [
  [-70, 60], [-18, 58], [8, -2], [44, -52], [74, -76], [126, -126],
  [-120, 40], [36, 40], [88, 30], [-52, -30], [150, -140], [-140, 130],
].map(([x, z], i) => ({ x, z, kind: i % 3 === 2 ? 'moth' : 'jar', taken: false, bob: i * 1.37 }));
