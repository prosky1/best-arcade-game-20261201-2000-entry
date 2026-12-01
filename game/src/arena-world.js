// The arena is the authority: it advances the well, the ship, enemies, bullets, pickups and
// sparks in fixed steps, decides every kill and every death, and paints the lot. It returns event
// flags to the loop (over, hit, surge, wave) so screens and audio stay out of the rules.

import { LIVES, PALETTE, SCORE, SHIP, SURGE_RING_RADIUS, WAVE, WELL_CENTER } from './config.js';
import { range } from './random.js';
import { createWell, wellDistance } from './gravity-well.js';
import { createShip, resetShip, updateShip, updateBullets, drawShip, drawBullets } from './player-ship.js';
import { TYPE, createEnemy, drawEnemy, planWave, updateEnemy } from './enemy-waves.js';
import {
  SURGE_ENDED,
  SURGE_STARTED,
  createSurge,
  drawSurgeRing,
  registerSurgeKill,
  resetSurge,
  scoreKill,
  surgeScale,
  updateSurge,
} from './surge-system.js';
import { PICKUP_RAPID, PICKUP_SHIELD, createPickups, drawPickups, resetPickups, spawnPickup, updatePickups } from './pickups.js';
import { addPopup, updatePopups, drawPopups } from './hud-and-score.js';
import { createBackdrop } from './arena-backdrop.js';
import { sfx } from './sound-effects.js';

export const EVENT_OVER = 1;
export const EVENT_HIT = 2;
export const EVENT_SURGE = 4;
export const EVENT_SURGE_END = 8;
export const EVENT_WAVE = 16;

const TAU = Math.PI * 2;

export function createWorld(random) {
  const state = {
    time: 0,
    score: 0,
    lives: LIVES,
    wave: 1,
    kills: 0,
    over: false,
    cause: '',
    safe: false,
    betweenWaves: false,
    clearTimer: 0,
    spawnTimer: 0,
    queue: [],
    enemies: [],
    sparks: [],
    banner: { text: '', sub: '', life: 0, color: PALETTE.text },
    ship: createShip(),
    surge: createSurge(),
    pickups: createPickups(random),
    well: createWell(random),
    backdrop: createBackdrop(random),
    hud: { popups: [] },
    random,
  };

  function reset() {
    state.time = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.kills = 0;
    state.over = false;
    state.cause = '';
    state.safe = false;
    state.betweenWaves = false;
    state.clearTimer = 0;
    state.spawnTimer = 0;
    state.queue.length = 0;
    state.enemies.length = 0;
    state.sparks.length = 0;
    state.banner.life = 0;
    state.hud.popups.length = 0;
    resetShip(state.ship);
    resetSurge(state.surge);
    resetPickups(state.pickups);
    startWave(1);
  }

  function setBanner(text, sub, life, color = PALETTE.text) {
    state.banner.text = text;
    state.banner.sub = sub;
    state.banner.life = life;
    state.banner.color = color;
  }

  function startWave(wave) {
    state.wave = wave;
    state.betweenWaves = false;
    state.clearTimer = 0;
    state.queue = planWave(wave);
    // Interleave the plan a little so a wave never arrives as one boring block.
    for (let index = state.queue.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(state.random() * (index + 1));
      const value = state.queue[index];
      state.queue[index] = state.queue[swap];
      state.queue[swap] = value;
    }
    state.spawnTimer = 0.35;
    resetSurge(state.surge);
    setBanner(`WAVE ${wave}`, wave % 5 === 0 ? 'DREADNOUGHT INBOUND — IT RESISTS THE PULL' : 'THE PULL NEVER STOPS', 2.3);
  }

  function spawnEnemyAt(type, angle, dist) {
    const x = WELL_CENTER.x + Math.cos(angle) * dist;
    const y = WELL_CENTER.y + Math.sin(angle) * dist;
    const enemy = createEnemy(type, x, y, state.random);
    state.enemies.push(enemy);
    return enemy;
  }

  function spawnNextEnemy() {
    const type = state.queue.shift();
    if (type === undefined) return;
    const angle = state.random() * TAU;
    const dist = range(state.random, WAVE.spawnRadius, WAVE.spawnRadius + WAVE.spawnRadiusJitter);
    spawnEnemyAt(type, angle, type === TYPE.DREADNOUGHT ? dist - 40 : dist);
  }

  function forceSurge(remaining = 5.4) {
    state.surge.active = true;
    state.surge.remaining = remaining;
    state.surge.timer = 0;
    state.surge.flash = 1;
  }

  function addSparks(x, y, color, count, speed = 210) {
    for (let index = 0; index < count; index += 1) {
      const angle = state.random() * TAU;
      const power = speed * range(state.random, 0.25, 1);
      state.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: range(state.random, 0.25, 0.65),
        max: 0.65,
        size: range(state.random, 1, 2.8),
        color,
      });
    }
  }

  function killEnemy(enemy, index) {
    state.enemies.splice(index, 1);
    const insideRing = wellDistance(enemy.x, enemy.y) <= SURGE_RING_RADIUS;
    const surging = state.surge.active && insideRing;
    if (surging) registerSurgeKill(state.surge);
    const { gain, surgeKill } = scoreKill(state.surge, enemy.base, insideRing);
    state.score += gain;
    state.kills += 1;
    addPopup(
      state.hud,
      surgeKill ? `+${gain} SURGE KILL` : `+${gain}`,
      enemy.x,
      enemy.y - enemy.radius - 4,
      surgeKill ? PALETTE.wellHot : PALETTE.player,
      surgeKill ? 20 : 16,
    );
    addSparks(enemy.x, enemy.y, enemy.color, enemy.type === TYPE.DREADNOUGHT ? 42 : 14, enemy.type === TYPE.DREADNOUGHT ? 330 : 210);
    sfx.kill();

    if (enemy.type === TYPE.SPLITTER) {
      // Two shards peel off along the tangent, already caught by the pull.
      const nx = -enemy.vy;
      const ny = enemy.vx;
      const norm = Math.hypot(nx, ny) || 1;
      for (const side of [-1, 1]) {
        const shard = createEnemy(TYPE.SHARD, enemy.x + (nx / norm) * 18 * side, enemy.y + (ny / norm) * 18 * side, state.random);
        shard.vx = enemy.vx + (nx / norm) * 150 * side;
        shard.vy = enemy.vy + (ny / norm) * 150 * side;
        state.enemies.push(shard);
      }
    }
  }

  /** Put a hit ship back on the ring, at the same bearing, with its momentum cleared. */
  function rescueShip(ship) {
    const angle = Math.atan2(ship.y - WELL_CENTER.y, ship.x - WELL_CENTER.x);
    ship.x = WELL_CENTER.x + Math.cos(angle) * 340;
    ship.y = WELL_CENTER.y + Math.sin(angle) * 340;
    ship.vx = 0;
    ship.vy = 0;
    ship.trail.length = 0;
  }

  function hurtShip(cause) {
    if (state.safe || state.over) return 0;
    if (state.ship.invuln > 0) return 0;
    const ship = state.ship;
    if (ship.shield > 0) {
      ship.shield = 0;
      ship.invuln = 0.9;
      addPopup(state.hud, 'SHIELD BROKE', ship.x, ship.y - 30, PALETTE.shield);
      addSparks(ship.x, ship.y, PALETTE.shield, 18, 240);
      sfx.shieldBreak();
      if (wellDistance(ship.x, ship.y) < 130) rescueShip(ship);
      return EVENT_HIT;
    }
    state.lives -= 1;
    ship.invuln = SHIP.invulnerableSeconds;
    addPopup(state.hud, state.lives > 0 ? 'HULL HIT' : 'HULL LOST', ship.x, ship.y - 30, PALETTE.danger);
    addSparks(ship.x, ship.y, PALETTE.player, 26, 280);
    sfx.hit();
    let events = EVENT_HIT;
    if (state.lives <= 0) {
      state.lives = 0;
      state.over = true;
      state.cause = cause;
      ship.hidden = true;
      sfx.death();
      sfx.thrust(false);
      events |= EVENT_OVER;
    } else {
      // A hit returns the ship to the ring, never inside the well and never on top of a second hit.
      rescueShip(ship);
    }
    return events;
  }

  function collideBullets() {
    const bullets = state.ship.bullets;
    for (let bulletIndex = bullets.length - 1; bulletIndex >= 0; bulletIndex -= 1) {
      const bullet = bullets[bulletIndex];
      for (let enemyIndex = state.enemies.length - 1; enemyIndex >= 0; enemyIndex -= 1) {
        const enemy = state.enemies[enemyIndex];
        const reach = enemy.radius + 4;
        if ((bullet.x - enemy.x) ** 2 + (bullet.y - enemy.y) ** 2 > reach * reach) continue;
        bullets.splice(bulletIndex, 1);
        enemy.hp -= 1;
        enemy.hitFlash = 1;
        addSparks(bullet.x, bullet.y, enemy.color, 6, 150);
        if (enemy.hp <= 0) killEnemy(enemy, enemyIndex);
        break;
      }
    }
  }

  function collideShip() {
    const ship = state.ship;
    if (ship.hidden || state.safe) return 0;
    let events = 0;
    for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = state.enemies[index];
      const reach = enemy.radius + ship.radius - 2;
      if ((ship.x - enemy.x) ** 2 + (ship.y - enemy.y) ** 2 > reach * reach) continue;
      events |= hurtShip(`RAMMED BY A ${enemy.label}`);
      if (ship.invuln > 0) {
        if (enemy.type === TYPE.DREADNOUGHT) {
          const nx = ship.x - enemy.x;
          const ny = ship.y - enemy.y;
          const norm = Math.hypot(nx, ny) || 1;
          ship.vx = (nx / norm) * 380;
          ship.vy = (ny / norm) * 380;
        } else {
          addSparks(enemy.x, enemy.y, enemy.color, 10, 200);
          state.enemies.splice(index, 1);
        }
      }
    }
    return events;
  }

  function collect(type) {
    if (type === PICKUP_SHIELD) {
      state.ship.shield = SHIP.shieldSeconds;
      addPopup(state.hud, 'SHIELD CELL', state.ship.x, state.ship.y - 32, PALETTE.shield);
    } else {
      state.ship.rapid = SHIP.rapidSeconds;
      addPopup(state.hud, 'RAPID CORE', state.ship.x, state.ship.y - 32, PALETTE.rapid);
    }
    addSparks(state.ship.x, state.ship.y, type === PICKUP_SHIELD ? PALETTE.shield : PALETTE.rapid, 16, 220);
    sfx.pickup();
  }

  function updateWaves(dt) {
    if (state.betweenWaves) {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) startWave(state.wave + 1);
      return;
    }
    state.spawnTimer -= dt;
    if (state.queue.length > 0 && state.spawnTimer <= 0 && state.enemies.length < WAVE.maxAlive) {
      spawnNextEnemy();
      const gap = Math.max(WAVE.spawnGapMin, WAVE.spawnGap - state.wave * 0.02);
      state.spawnTimer = gap;
    }
    if (state.queue.length === 0 && state.enemies.length === 0) {
      state.betweenWaves = true;
      state.clearTimer = WAVE.betweenSeconds;
      state.score += SCORE.waveClear;
      setBanner(`WAVE ${state.wave} CLEARED`, `+${SCORE.waveClear}   NEXT: WAVE ${state.wave + 1}`, 2.0, PALETTE.player);
      sfx.waveClear();
    }
  }

  function updateAmbient(dt) {
    state.time += dt;
    state.well.update(dt, false);
    if (state.enemies.length < 4 && state.random() < dt * 0.9) {
      spawnEnemyAt(TYPE.CHASER, state.random() * TAU, range(state.random, 400, 570));
    }
    for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = state.enemies[index];
      if (updateEnemy(enemy, dt, state.ship, 1)) state.enemies.splice(index, 1);
    }
    updatePopups(state.hud, dt);
  }

  function update(dt, controls, ambient = false) {
    if (ambient) {
      updateAmbient(dt);
      return 0;
    }
    if (state.over) return 0;
    state.time += dt;
    let events = 0;

    const surgeEvents = updateSurge(state.surge, dt);
    if (surgeEvents & SURGE_STARTED) {
      events |= EVENT_SURGE;
      state.well.intensity = 1;
      sfx.surge();
      addSparks(WELL_CENTER.x, WELL_CENTER.y, PALETTE.wellHot, 40, 420);
    }
    if (surgeEvents & SURGE_ENDED) {
      events |= EVENT_SURGE_END;
      sfx.surgeEnd();
    }
    state.well.update(dt, state.surge.active);
    updateShip(state.ship, dt, controls, surgeScale(state.surge));
    updateBullets(state.ship, dt);

    if (wellDistance(state.ship.x, state.ship.y) < 48) {
      events |= hurtShip('SWALLOWED BY THE WELL');
    }

    for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = state.enemies[index];
      if (updateEnemy(enemy, dt, state.ship, surgeScale(state.surge))) {
        addSparks(enemy.x, enemy.y, enemy.color, 5, 130);
        state.enemies.splice(index, 1);
      }
    }

    collideBullets();
    events |= collideShip();
    updatePickups(state.pickups, dt, surgeScale(state.surge), state.ship, collect);
    updateWaves(dt);

    for (let index = state.sparks.length - 1; index >= 0; index -= 1) {
      const spark = state.sparks[index];
      spark.life -= dt;
      if (spark.life <= 0) {
        state.sparks.splice(index, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= Math.exp(-2.4 * dt);
      spark.vy *= Math.exp(-2.4 * dt);
    }
    updatePopups(state.hud, dt);
    state.banner.life = Math.max(0, state.banner.life - dt);
    return events;
  }

  function draw(context) {
    state.backdrop.draw(context, state.time, state.surge.active);
    state.well.draw(context);
    drawSurgeRing(context, state.surge, state.time);

    let nearest = null;
    let nearestDistance = Infinity;
    for (const enemy of state.enemies) {
      const dist = Math.hypot(enemy.x - state.ship.x, enemy.y - state.ship.y);
      if (dist < nearestDistance) {
        nearestDistance = dist;
        nearest = enemy;
      }
    }
    for (const enemy of state.enemies) drawEnemy(context, enemy, enemy === nearest, state.time);
    drawPickups(context, state.pickups, state.time);
    drawBullets(context, state.ship);
    drawShip(context, state.ship, state.time);

    context.save();
    for (const spark of state.sparks) {
      const alpha = Math.max(0, spark.life / spark.max);
      context.fillStyle = spark.color;
      context.globalAlpha = alpha * 0.9;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size, 0, TAU);
      context.fill();
    }
    context.restore();

    drawPopups(context, state.hud);
  }

  return { state, reset, update, draw, spawnEnemyAt, forceSurge, startWave, setBanner };
}
