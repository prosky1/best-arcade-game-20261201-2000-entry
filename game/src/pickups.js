// Pickups obey the one rule too: they fall toward the well like everything else, so a shield cell
// is never simply yours. It drifts inward from the rim, and if it reaches the well it is gone.
// Shield cells take one hit for you; rapid cores turn the gun into a short, bright stream.

import { PALETTE, PICKUP, WELL, WELL_CENTER } from './config.js';
import { range } from './random.js';

const TAU = Math.PI * 2;

export const PICKUP_SHIELD = 'shield';
export const PICKUP_RAPID = 'rapid';

export function createPickups(random) {
  return { items: [], timer: 3.6, random };
}

export function resetPickups(field) {
  field.items.length = 0;
  field.timer = 3.6;
}

export function pickupColor(type) {
  return type === PICKUP_SHIELD ? PALETTE.shield : PALETTE.rapid;
}

export function placePickup(field, type, x, y) {
  field.items.push({
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: PICKUP.radius,
    age: 0,
    spin: type === PICKUP_SHIELD ? 1 : -1,
    pulse: Math.random() * TAU,
  });
}

/** A pickup at the arena rim, drifting in. */
export function spawnPickup(field, type) {
  if (field.items.length >= PICKUP.maxAlive) return null;
  const angle = field.random() * TAU;
  const dist = range(field.random, PICKUP.spawnRadius, 610);
  const x = WELL_CENTER.x + Math.cos(angle) * dist;
  const y = WELL_CENTER.y + Math.sin(angle) * dist;
  placePickup(field, type ?? (field.random() < 0.5 ? PICKUP_SHIELD : PICKUP_RAPID), x, y);
  const item = field.items[field.items.length - 1];
  const swirl = field.random() < 0.5 ? -1 : 1;
  item.vx = -Math.sin(angle) * 46 * swirl;
  item.vy = Math.cos(angle) * 46 * swirl;
  return item;
}

/**
 * Advance the pickups. `onCollect` is called with the pickup when the ship touches it; the
 * return value is how many the well ate, so the arena can flash a warning.
 */
export function updatePickups(field, dt, surgeScale, ship, onCollect) {
  let eaten = 0;
  for (let index = field.items.length - 1; index >= 0; index -= 1) {
    const item = field.items[index];
    item.age += dt;
    const dx = WELL_CENTER.x - item.x;
    const dy = WELL_CENTER.y - item.y;
    const dist = Math.hypot(dx, dy) || 1;
    const pull = Math.min(WELL.maxPull, (WELL.pull * surgeScale * PICKUP.pullScale) / Math.max(dist, 60));
    item.vx += (dx / dist) * pull * dt;
    item.vy += (dy / dist) * pull * dt;
    const drag = Math.exp(-0.65 * dt);
    item.vx *= drag;
    item.vy *= drag;
    item.x += item.vx * dt;
    item.y += item.vy * dt;

    if (dist < PICKUP.eatRadius) {
      field.items.splice(index, 1);
      eaten += 1;
      continue;
    }
    if (!ship.hidden) {
      const reach = item.radius + ship.radius + 7;
      if (Math.hypot(item.x - ship.x, item.y - ship.y) < reach) {
        field.items.splice(index, 1);
        onCollect(item.type);
      }
    }
  }

  field.timer -= dt;
  if (field.timer <= 0) {
    field.timer = PICKUP.every + field.random() * PICKUP.jitter;
    spawnPickup(field);
  }
  return eaten;
}

export function drawPickups(context, field, time) {
  for (const item of field.items) {
    const color = pickupColor(item.type);
    const pulse = 0.7 + 0.3 * Math.sin(time * 5 + item.pulse);
    const r = item.radius;

    const glow = context.createRadialGradient(item.x, item.y, 2, item.x, item.y, r * 3.1);
    glow.addColorStop(0, color.startsWith('#4f') ? `rgba(79, 240, 196, ${0.34 * pulse})` : `rgba(255, 212, 87, ${0.34 * pulse})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = glow;
    context.fillRect(item.x - r * 3.1, item.y - r * 3.1, r * 6.2, r * 6.2);

    context.save();
    context.translate(item.x, item.y);
    context.rotate(time * item.spin * 1.6);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, r, 0, TAU);
    context.stroke();
    for (let index = 0; index < 4; index += 1) {
      const angle = (index / 4) * TAU;
      context.beginPath();
      context.moveTo(Math.cos(angle) * (r + 3), Math.sin(angle) * (r + 3));
      context.lineTo(Math.cos(angle) * (r + 7), Math.sin(angle) * (r + 7));
      context.stroke();
    }
    context.restore();

    context.save();
    context.translate(item.x, item.y);
    if (item.type === PICKUP_SHIELD) {
      context.fillStyle = `rgba(79, 240, 196, ${0.18 + pulse * 0.2})`;
      context.beginPath();
      context.arc(0, 0, r - 3, 0, TAU);
      context.fill();
      context.strokeStyle = '#d8fff4';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 5.5, 0, TAU);
      context.stroke();
    } else {
      context.fillStyle = `rgba(255, 212, 87, ${0.18 + pulse * 0.2})`;
      context.beginPath();
      context.arc(0, 0, r - 3, 0, TAU);
      context.fill();
      context.fillStyle = '#fff6d6';
      context.beginPath();
      context.moveTo(0, -7);
      context.lineTo(4, -1);
      context.lineTo(1, -1);
      context.lineTo(4, 7);
      context.lineTo(-3, 0);
      context.lineTo(0, 0);
      context.closePath();
      context.fill();
    }
    context.restore();
  }
}
