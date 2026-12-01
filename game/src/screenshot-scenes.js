// The screenshot stages behind ?shot=start|play|surge|end. Each scene sets a real world, puts the
// arena in a safe state (so a render can never lose a hull mid-take), then runs the actual rules
// with a small autopilot. The frames are real simulations: the well pulls, enemies spiral, the
// ship thrusts, and its trail is where the ship really was.

import { FIELD, STEP, WELL_CENTER } from './config.js';
import { TYPE } from './enemy-waves.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './hud-and-score.js';
import { PICKUP_SHIELD, placePickup } from './pickups.js';

const NEUTRAL = { thrustX: 0, thrustY: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false };

function nearestEnemy(state) {
  let nearest = null;
  let best = Infinity;
  for (const enemy of state.enemies) {
    const dist = Math.hypot(enemy.x - state.ship.x, enemy.y - state.ship.y);
    if (dist < best) {
      best = dist;
      nearest = enemy;
    }
  }
  return nearest;
}

function placeShipAt(state, angle, dist) {
  state.ship.x = WELL_CENTER.x + Math.cos(angle) * dist;
  state.ship.y = WELL_CENTER.y + Math.sin(angle) * dist;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.invuln = 0;
  state.ship.shield = 0;
  state.ship.trail.length = 0;
}

/**
 * Fly the scene: coast for `coast` seconds under the well's pull, then thrust outward along a
 * spiral for `burn` seconds while aiming at the nearest threat. Firing only starts near the end so
 * the final frame has a live muzzle flash and a bullet in flight rather than a field of corpses.
 */
function fly(world, coast, burn, tangent, fireFrom = 0.55) {
  const ship = world.state.ship;
  const dx = ship.x - WELL_CENTER.x;
  const dy = ship.y - WELL_CENTER.y;
  const dist = Math.hypot(dx, dy) || 1;
  const outX = dx / dist;
  const outY = dy / dist;
  const target = nearestEnemy(world.state);
  const spin = {
    thrustX: outX - outY * tangent,
    thrustY: outY + outX * tangent,
    aimX: target ? target.x : WELL_CENTER.x,
    aimY: target ? target.y : WELL_CENTER.y,
    firing: true,
    dash: false,
  };
  const still = {
    thrustX: 0,
    thrustY: 0,
    aimX: target ? target.x : WELL_CENTER.x,
    aimY: target ? target.y : WELL_CENTER.y,
    firing: false,
    dash: false,
  };
  const coastSteps = Math.round(coast / STEP);
  const burnSteps = Math.round(burn / STEP);
  for (let index = 0; index < coastSteps; index += 1) world.update(STEP, still, false);
  for (let index = 0; index < burnSteps; index += 1) {
    const firing = index >= Math.floor(burnSteps * fireFrom);
    world.update(STEP, { ...spin, firing }, false);
  }
}

export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  state.safe = true;
  state.banner.life = 0;
  state.hud.popups.length = 0;
  state.ship.hidden = false;

  if (name === 'play') {
    state.queue.length = 0;
    state.enemies.length = 0;
    state.wave = 2;
    state.score = 2140;
    state.kills = 6;
    state.surge.timer = 7.4;
    state.pickups.items.length = 0;
    placeShipAt(state, 0.35, 340);

    const chaser = world.spawnEnemyAt(TYPE.CHASER, 2.5, 280);
    chaser.hp = 12;
    chaser.maxHp = 12;
    world.spawnEnemyAt(TYPE.ORBITER, -1.2, 260);
    const far = world.spawnEnemyAt(TYPE.CHASER, -2.6, 390);
    far.hp = 8;
    far.maxHp = 8;
    placePickup(
      state.pickups,
      PICKUP_SHIELD,
      WELL_CENTER.x + Math.cos(-2.0) * 300,
      WELL_CENTER.y + Math.sin(-2.0) * 300,
    );

    fly(world, 0.35, 0.42, 0.7, 0.86);
    state.banner.life = 0;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'surge') {
    state.queue.length = 0;
    state.enemies.length = 0;
    state.wave = 4;
    state.score = 24850;
    state.kills = 23;
    state.pickups.items.length = 0;
    state.surge.active = true;
    state.surge.remaining = 6.4;
    state.surge.combo = 3;
    state.surge.comboTimer = 3.4;
    state.surge.flash = 0;
    state.well.intensity = 1;
    placeShipAt(state, 0.55, 315);

    const ring = [
      [TYPE.CHASER, -2.5, 300],
      [TYPE.CHASER, -1.9, 255],
      [TYPE.CHASER, 2.7, 275],
      [TYPE.ORBITER, -0.5, 240],
      [TYPE.ORBITER, 1.3, 250],
      [TYPE.SPLITTER, 2.2, 330],
      [TYPE.SPLITTER, -2.95, 300],
      [TYPE.CHASER, 0.4, 400],
      [TYPE.CHASER, 2.9, 415],
      [TYPE.ORBITER, 1.9, 350],
      [TYPE.CHASER, -1.15, 380],
    ];
    for (const [type, angle, dist] of ring) {
      const enemy = world.spawnEnemyAt(type, angle, dist);
      enemy.hp = Math.max(enemy.hp, 10);
      enemy.maxHp = Math.max(enemy.maxHp, 10);
    }

    fly(world, 0.14, 0.46, 0.5, 0.88);
    state.surge.active = true;
    state.surge.remaining = Math.max(3.4, state.surge.remaining);
    state.banner.life = 0;
    state.well.intensity = 1;
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'end') {
    state.queue.length = 0;
    state.enemies.length = 0;
    state.wave = 5;
    state.score = 26480;
    state.kills = 31;
    state.lives = 0;
    state.ship.hidden = true;
    state.surge.active = false;
    state.surge.timer = 4.2;
    state.pickups.items.length = 0;
    placePickup(state.pickups, PICKUP_SHIELD, WELL_CENTER.x + 155, WELL_CENTER.y + 180);
    world.spawnEnemyAt(TYPE.CHASER, -2.3, 340);
    world.spawnEnemyAt(TYPE.ORBITER, 2.2, 300);
    world.spawnEnemyAt(TYPE.SPLITTER, 0.4, 420);
    world.spawnEnemyAt(TYPE.CHASER, -0.9, 450);
    for (let index = 0; index < 70; index += 1) world.update(STEP, NEUTRAL, true);
    state.over = true;
    state.cause = 'SWALLOWED BY THE WELL';
    state.banner.life = 0;
    state.hud.popups.length = 0;
    return { screen: SCREEN_OVER, best: 31840 };
  }

  // Title: ambient traffic around the well, no ship, no hulls at risk.
  state.ship.hidden = true;
  state.pickups.items.length = 0;
  state.enemies.length = 0;
  for (let index = 0; index < 140; index += 1) world.update(STEP, NEUTRAL, true);
  state.banner.life = 0;
  return { screen: SCREEN_TITLE, best: 31840 };
}

export const SHOT_NAMES = ['start', 'play', 'surge', 'end'];
