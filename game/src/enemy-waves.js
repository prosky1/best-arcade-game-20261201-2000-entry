// The four threats and the wave ledger. Every enemy is subject to the same pull, with its own
// mass and its own way of fighting back: chasers dive at the ship, orbiters hold a circle around
// the well, splitters crack into two shards and every fifth wave brings a dreadnought that
// barely feels the pull at all. Each enemy drags a faint trail, so "spiralling inward" is visible.

import { PALETTE, SCORE, WELL_CENTER } from './config.js';
import { range } from './random.js';
import { wellPull } from './gravity-well.js';

const TAU = Math.PI * 2;

export const TYPE = {
  CHASER: 'chaser',
  ORBITER: 'orbiter',
  SPLITTER: 'splitter',
  SHARD: 'shard',
  DREADNOUGHT: 'dreadnought',
};

const SPEC = {
  [TYPE.CHASER]: { radius: 17, hp: 2, mass: 1, speed: 245, rate: 2.6, base: SCORE.chaser, color: PALETTE.chaser, label: 'CHASER' },
  [TYPE.ORBITER]: { radius: 21, hp: 3, mass: 1.15, speed: 195, rate: 2.1, base: SCORE.orbiter, color: PALETTE.orbiter, label: 'ORBITER' },
  [TYPE.SPLITTER]: { radius: 29, hp: 4, mass: 1.4, speed: 115, rate: 0.9, base: SCORE.splitter, color: PALETTE.splitter, label: 'SPLITTER' },
  [TYPE.SHARD]: { radius: 12, hp: 1, mass: 0.85, speed: 255, rate: 3.6, base: SCORE.shard, color: PALETTE.shard, label: 'SHARD' },
  [TYPE.DREADNOUGHT]: { radius: 44, hp: 16, mass: 5.6, speed: 72, rate: 0.55, base: SCORE.dreadnought, color: PALETTE.dreadnought, label: 'DREADNOUGHT' },
};

/** The composition of one wave: readable escalation, a dreadnought every fifth. */
export function planWave(wave) {
  const plan = [];
  const chasers = 2 + Math.ceil(wave * 0.85);
  for (let index = 0; index < chasers; index += 1) plan.push(TYPE.CHASER);
  if (wave >= 2) for (let index = 0; index < Math.floor(wave / 2); index += 1) plan.push(TYPE.ORBITER);
  if (wave >= 3) for (let index = 0; index < Math.floor(wave / 3); index += 1) plan.push(TYPE.SPLITTER);
  if (wave % 5 === 0) plan.push(TYPE.DREADNOUGHT);
  return plan;
}

export function enemySpec(type) {
  return SPEC[type];
}

export function createEnemy(type, x, y, random) {
  const spec = SPEC[type];
  const dx = x - WELL_CENTER.x;
  const dy = y - WELL_CENTER.y;
  const dist = Math.hypot(dx, dy) || 1;
  const tangent = random() < 0.5 ? -1 : 1;
  const swirl = type === TYPE.ORBITER || type === TYPE.SPLITTER ? 90 : 55;
  return {
    type,
    x,
    y,
    vx: (-dy / dist) * swirl * tangent,
    vy: (dx / dist) * swirl * tangent,
    radius: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    mass: spec.mass,
    speed: spec.speed,
    rate: spec.rate,
    base: spec.base,
    color: spec.color,
    label: spec.label,
    angle: Math.atan2(-dy, -dx),
    spin: range(random, -2.2, 2.2),
    orbitDir: tangent,
    orbitRadius: range(random, 195, 272),
    phase: random() * TAU,
    hitFlash: 0,
    trail: [],
    age: 0,
  };
}

/** One fixed step of enemy motion; returns true when the well has swallowed it. */
export function updateEnemy(enemy, dt, ship, surgeScale) {
  const pull = wellPull(enemy.x, enemy.y, surgeScale);
  enemy.age += dt;
  enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 5);

  enemy.vx += (pull.ax / enemy.mass) * dt;
  enemy.vy += (pull.ay / enemy.mass) * dt;

  if (enemy.type === TYPE.ORBITER) {
    // An orbiter fights the pull with a tangential velocity and corrects its radius.
    const nx = -pull.nx;
    const ny = -pull.ny;
    const error = enemy.orbitRadius - pull.dist;
    const wx = -ny * enemy.orbitDir * enemy.speed + nx * error * 2.3;
    const wy = nx * enemy.orbitDir * enemy.speed + ny * error * 2.3;
    const blend = Math.min(1, enemy.rate * dt);
    enemy.vx += (wx - enemy.vx) * blend;
    enemy.vy += (wy - enemy.vy) * blend;
  } else {
    const dx = ship.x - enemy.x;
    const dy = ship.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const lead = enemy.type === TYPE.DREADNOUGHT ? 0.25 : 0;
    const wx = ((dx + ship.vx * lead * dist * 0.004) / dist) * enemy.speed;
    const wy = ((dy + ship.vy * lead * dist * 0.004) / dist) * enemy.speed;
    const blend = Math.min(1, enemy.rate * dt);
    enemy.vx += (wx - enemy.vx) * blend;
    enemy.vy += (wy - enemy.vy) * blend;
  }

  // Cap the speed the enemy's own drive gives it, not the pull's contribution.
  const speed = Math.hypot(enemy.vx, enemy.vy);
  const cap = enemy.speed * 1.9 + 150;
  if (speed > cap) {
    enemy.vx = (enemy.vx / speed) * cap;
    enemy.vy = (enemy.vy / speed) * cap;
  }

  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  enemy.angle = Math.atan2(enemy.vy, enemy.vx);
  enemy.trail.push({ x: enemy.x, y: enemy.y, life: 0.55 });
  if (enemy.trail.length > 18) enemy.trail.shift();
  for (let index = enemy.trail.length - 1; index >= 0; index -= 1) {
    enemy.trail[index].life -= dt;
    if (enemy.trail[index].life <= 0) enemy.trail.splice(index, 1);
  }

  return pull.dist < 44 + enemy.radius * 0.25;
}

export function drawEnemy(context, enemy, nearest, time) {
  // A faint orbital wake: the spiral, painted.
  if (enemy.trail.length > 2) {
    context.save();
    context.lineCap = 'round';
    for (let index = 1; index < enemy.trail.length; index += 1) {
      const a = enemy.trail[index - 1];
      const b = enemy.trail[index];
      context.strokeStyle = hexToRgba(enemy.color, (b.life / 0.55) * (nearest ? 0.3 : 0.16));
      context.lineWidth = 1.4 + (b.life / 0.55) * 1.6;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    context.restore();
  }

  if (nearest) {
    const glow = context.createRadialGradient(enemy.x, enemy.y, 2, enemy.x, enemy.y, enemy.radius * 3.4);
    glow.addColorStop(0, hexToRgba(enemy.color, 0.34));
    glow.addColorStop(1, hexToRgba(enemy.color, 0));
    context.fillStyle = glow;
    context.fillRect(enemy.x - enemy.radius * 3.4, enemy.y - enemy.radius * 3.4, enemy.radius * 6.8, enemy.radius * 6.8);
  }

  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle);
  const flash = enemy.hitFlash > 0;
  const body = flash ? '#ffffff' : enemy.color;
  context.lineJoin = 'round';

  if (enemy.type === TYPE.CHASER) {
    context.beginPath();
    context.moveTo(enemy.radius + 5, 0);
    context.lineTo(-enemy.radius, -enemy.radius * 0.8);
    context.lineTo(-enemy.radius * 0.45, 0);
    context.lineTo(-enemy.radius, enemy.radius * 0.8);
    context.closePath();
    context.fillStyle = body;
    context.fill();
    context.strokeStyle = 'rgba(255, 235, 240, 0.9)';
    context.lineWidth = 1.2;
    context.stroke();
    context.fillStyle = '#28030a';
    context.beginPath();
    context.arc(0, 0, 3.6, 0, TAU);
    context.fill();
    context.fillStyle = '#ffd6dc';
    context.beginPath();
    context.arc(0, 0, 1.6, 0, TAU);
    context.fill();
  } else if (enemy.type === TYPE.ORBITER) {
    const r = enemy.radius;
    context.beginPath();
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * TAU;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fillStyle = 'rgba(60, 22, 4, 0.9)';
    context.fill();
    context.strokeStyle = body;
    context.lineWidth = 2.4;
    context.stroke();
    context.strokeStyle = hexToRgba(PALETTE.orbiter, 0.65);
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, r + 6, time * 3 + enemy.phase, time * 3 + enemy.phase + 2.4);
    context.stroke();
    context.fillStyle = body;
    context.beginPath();
    context.arc(0, 0, 3.2, 0, TAU);
    context.fill();
  } else if (enemy.type === TYPE.SPLITTER) {
    const r = enemy.radius;
    context.beginPath();
    context.moveTo(0, -r);
    context.lineTo(r, 0);
    context.lineTo(0, r);
    context.lineTo(-r, 0);
    context.closePath();
    context.fillStyle = 'rgba(58, 8, 47, 0.92)';
    context.fill();
    context.strokeStyle = body;
    context.lineWidth = 2.6;
    context.stroke();
    context.strokeStyle = hexToRgba(PALETTE.shard, 0.9);
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(0, -r);
    context.lineTo(0, r);
    context.moveTo(-r, 0);
    context.lineTo(r, 0);
    context.stroke();
  } else if (enemy.type === TYPE.SHARD) {
    context.beginPath();
    context.moveTo(enemy.radius + 4, 0);
    context.lineTo(-enemy.radius, -enemy.radius);
    context.lineTo(-enemy.radius * 0.2, 0);
    context.lineTo(-enemy.radius, enemy.radius);
    context.closePath();
    context.fillStyle = body;
    context.fill();
  } else {
    // Dreadnought: layered plating, heavy enough that the spiral is slow.
    const r = enemy.radius;
    context.beginPath();
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * TAU;
      const radius = index % 2 === 0 ? r : r * 0.84;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fillStyle = 'rgba(17, 24, 62, 0.96)';
    context.fill();
    context.strokeStyle = body;
    context.lineWidth = 3;
    context.stroke();
    context.strokeStyle = 'rgba(174, 188, 255, 0.42)';
    context.lineWidth = 1.4;
    for (let ring = 1; ring <= 2; ring += 1) {
      context.beginPath();
      context.arc(0, 0, r * (0.34 + ring * 0.24), 0, TAU);
      context.stroke();
    }
    context.fillStyle = body;
    context.beginPath();
    context.arc(0, 0, 5.5, 0, TAU);
    context.fill();
    // Armour pips: how much heavy hull is left.
    const pips = Math.ceil((enemy.hp / enemy.maxHp) * 8);
    for (let index = 0; index < 8; index += 1) {
      context.fillStyle = index < pips ? PALETTE.dreadnought : 'rgba(90, 104, 170, 0.35)';
      context.fillRect(-r + 6 + index * 8.4, r + 6, 6, 3);
    }
  }

  context.restore();
}

function hexToRgba(hex, alpha) {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
