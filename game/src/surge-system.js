// The surge is the scoring system's dare: every so often the well's pull multiplies, a bright
// ring opens around it, and every kill made inside that ring pays 5x and builds a combo. Staying
// out is safe and poor. Riding the ring is rich and lethal. The meter always shows the next one.

import { SURGE, SURGE_RING_RADIUS, WELL, WELL_CENTER } from './config.js';

export const SURGE_STARTED = 1;
export const SURGE_ENDED = 2;

const TAU = Math.PI * 2;

export function createSurge() {
  return {
    active: false,
    timer: WELL.surgeGapSeconds,
    remaining: 0,
    combo: 1,
    comboTimer: 0,
    flash: 0,
    total: 0,
  };
}

export function resetSurge(surge) {
  surge.active = false;
  surge.timer = WELL.surgeGapSeconds;
  surge.remaining = 0;
  surge.combo = 1;
  surge.comboTimer = 0;
  surge.flash = 0;
}

export function surgeScale(surge) {
  return surge.active ? WELL.surgePullScale : 1;
}

export function updateSurge(surge, dt) {
  let events = 0;
  surge.flash = Math.max(0, surge.flash - dt);
  if (surge.active) {
    surge.remaining -= dt;
    surge.comboTimer -= dt;
    if (surge.comboTimer <= 0 && surge.combo > 1) surge.combo = 1;
    if (surge.remaining <= 0) {
      surge.active = false;
      surge.remaining = 0;
      surge.timer = WELL.surgeGapSeconds;
      surge.combo = 1;
      surge.comboTimer = 0;
      events |= SURGE_ENDED;
    }
  } else {
    surge.timer -= dt;
    if (surge.timer <= 0) {
      surge.active = true;
      surge.remaining = WELL.surgeSeconds;
      surge.timer = 0;
      surge.flash = 1;
      surge.total += 1;
      events |= SURGE_STARTED;
    }
  }
  return events;
}

/** A kill inside the ring while surging: the combo climbs and its clock is refreshed. */
export function registerSurgeKill(surge) {
  surge.combo = Math.min(SURGE.comboMax, surge.combo + 1);
  surge.comboTimer = SURGE.comboLifetime;
}

/** Points a kill pays, and whether it counted as a surge kill. */
export function scoreKill(surge, base, insideRing) {
  if (surge.active && insideRing) {
    const gain = base * SURGE.scoreScale * surge.combo;
    return { gain, surgeKill: true, multiplier: SURGE.scoreScale * surge.combo };
  }
  return { gain: base, surgeKill: false, multiplier: 1 };
}

export function drawSurgeRing(context, surge, time) {
  const cx = WELL_CENTER.x;
  const cy = WELL_CENTER.y;
  const active = surge.active;
  context.save();

  if (active) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    const wash = context.createRadialGradient(cx, cy, 40, cx, cy, SURGE_RING_RADIUS);
    wash.addColorStop(0, `rgba(255, 150, 40, ${0.05 + pulse * 0.05})`);
    wash.addColorStop(0.82, `rgba(255, 150, 40, ${0.03 + pulse * 0.04})`);
    wash.addColorStop(1, `rgba(255, 190, 80, ${0.2 + pulse * 0.12})`);
    context.fillStyle = wash;
    context.beginPath();
    context.arc(cx, cy, SURGE_RING_RADIUS, 0, TAU);
    context.fill();

    context.strokeStyle = `rgba(255, ${184 + Math.round(pulse * 40)}, 70, ${0.72 + pulse * 0.2})`;
    context.lineWidth = 3;
    context.setLineDash([18, 12]);
    context.lineDashOffset = -time * 40;
    context.beginPath();
    context.arc(cx, cy, SURGE_RING_RADIUS, 0, TAU);
    context.stroke();
    context.setLineDash([]);

    // Wedge ticks at the ring, a gauge for the dare.
    for (let index = 0; index < 24; index += 1) {
      const angle = (index / 24) * TAU + time * 0.12;
      const inner = SURGE_RING_RADIUS - (index % 4 === 0 ? 12 : 6);
      context.strokeStyle = `rgba(255, 205, 120, ${index % 4 === 0 ? 0.85 : 0.35})`;
      context.lineWidth = index % 4 === 0 ? 2.4 : 1.2;
      context.beginPath();
      context.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      context.lineTo(cx + Math.cos(angle) * SURGE_RING_RADIUS, cy + Math.sin(angle) * SURGE_RING_RADIUS);
      context.stroke();
    }
  } else {
    context.strokeStyle = 'rgba(122, 104, 170, 0.2)';
    context.lineWidth = 1.4;
    context.setLineDash([5, 17]);
    context.beginPath();
    context.arc(cx, cy, SURGE_RING_RADIUS, 0, TAU);
    context.stroke();
    context.setLineDash([]);
  }

  context.restore();
}
