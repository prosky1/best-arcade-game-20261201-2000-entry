// The well owns the one rule: a radial pull whose strength grows as you fall toward the middle.
// It also draws its own body — a hot amber core, a dark event horizon and an accretion ring of
// motes that spiral in and are reborn at the rim. During a surge the whole thing brightens.

import { WELL, WELL_CENTER, PALETTE } from './config.js';
import { range } from './random.js';

const TAU = Math.PI * 2;

export function wellDistance(x, y) {
  return Math.hypot(x - WELL_CENTER.x, y - WELL_CENTER.y);
}

/** Acceleration toward the well at (x, y), in px/s^2, for the current surge scale. */
export function wellPull(x, y, surgeScale) {
  const dx = WELL_CENTER.x - x;
  const dy = WELL_CENTER.y - y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const strength = Math.min(WELL.maxPull, (WELL.pull * surgeScale) / Math.max(dist, WELL.minPullDistance));
  return { ax: (dx / dist) * strength, ay: (dy / dist) * strength, dist, strength, nx: dx / dist, ny: dy / dist };
}

export function createWell(random) {
  const motes = [];
  for (let index = 0; index < 76; index += 1) {
    motes.push({
      angle: random() * TAU,
      radius: range(random, WELL.eventRadius + 16, WELL.eventRadius + 150),
      orbit: range(random, -1.6, 1.6),
      fall: range(random, 5, 17),
      size: range(random, 0.8, 2.3),
      alpha: range(random, 0.25, 0.85),
      warm: random(),
    });
  }
  const arcs = [];
  for (let index = 0; index < 3; index += 1) {
    arcs.push({
      radius: WELL.ringRadius + index * 22,
      speed: range(random, 0.18, 0.5) * (index % 2 === 0 ? 1 : -1),
      start: random() * TAU,
      length: range(random, 0.7, 1.9),
      width: range(random, 1.2, 2.8),
    });
  }
  return {
    time: 0,
    intensity: 0,
    motes,
    arcs,
    random,
    update(dt, surgeActive) {
      this.time += dt;
      const target = surgeActive ? 1 : 0;
      this.intensity += (target - this.intensity) * Math.min(1, dt * 3.2);
      for (const mote of this.motes) {
        mote.angle += mote.orbit * dt * (1 + this.intensity * 1.9);
        mote.radius -= mote.fall * dt * (1 + this.intensity * 2.6);
        if (mote.radius < WELL.eventRadius + 5) {
          mote.radius = range(this.random, 150, 205);
          mote.angle = this.random() * TAU;
        }
      }
      for (const arc of this.arcs) arc.start += arc.speed * dt * (1 + this.intensity);
    },
    draw(context) {
      const cx = WELL_CENTER.x;
      const cy = WELL_CENTER.y;
      const heat = this.intensity;
      const t = this.time;
      context.save();

      // The pull's light, widening and warming as the well surges.
      const aura = context.createRadialGradient(cx, cy, 8, cx, cy, 292 + heat * 34);
      aura.addColorStop(0, `rgba(255, 236, 190, ${0.46 + heat * 0.24})`);
      aura.addColorStop(0.2, `rgba(255, 176, 60, ${0.28 + heat * 0.24})`);
      aura.addColorStop(0.5, `rgba(255, 120, 25, ${0.1 + heat * 0.12})`);
      aura.addColorStop(1, 'rgba(20, 10, 45, 0)');
      context.fillStyle = aura;
      context.fillRect(cx - 340, cy - 340, 680, 680);

      // A dark lane just outside the horizon, so the accretion ring reads as a ring.
      const lane = context.createRadialGradient(cx, cy, WELL.eventRadius, cx, cy, WELL.ringRadius + 14);
      lane.addColorStop(0, 'rgba(34, 10, 2, 0.86)');
      lane.addColorStop(0.55, 'rgba(64, 20, 4, 0.5)');
      lane.addColorStop(1, 'rgba(64, 20, 4, 0)');
      context.fillStyle = lane;
      context.beginPath();
      context.arc(cx, cy, WELL.ringRadius + 14, 0, TAU);
      context.fill();

      // Accretion arcs, thin rings of rock and gas spinning around the horizon.
      context.lineCap = 'round';
      context.strokeStyle = `rgba(255, ${200 + Math.round(heat * 40)}, 110, ${0.5 + heat * 0.3})`;
      context.lineWidth = 2.2;
      context.beginPath();
      context.arc(cx, cy, WELL.ringRadius, 0, TAU);
      context.stroke();
      for (const arc of this.arcs) {
        context.beginPath();
        context.strokeStyle = `rgba(255, ${170 + Math.round(heat * 50)}, ${70 + Math.round(heat * 40)}, ${0.16 + heat * 0.34 + arc.radius * 0.0004})`;
        context.lineWidth = arc.width;
        context.arc(cx, cy, arc.radius, arc.start, arc.start + arc.length);
        context.stroke();
      }

      // The motes: dust and stone caught in the spiral.
      for (const mote of this.motes) {
        const x = cx + Math.cos(mote.angle) * mote.radius;
        const y = cy + Math.sin(mote.angle) * mote.radius * 0.96;
        const brightness = 0.55 + heat * 0.45;
        context.fillStyle = mote.warm > 0.35
          ? `rgba(255, ${190 + Math.round(mote.alpha * 40)}, 120, ${mote.alpha * brightness})`
          : `rgba(255, 255, 235, ${mote.alpha * brightness * 0.8})`;
        context.beginPath();
        context.arc(x, y, mote.size * (1 + heat * 0.4), 0, TAU);
        context.fill();
      }

      // The event horizon: a black disc ringed with light that nothing leaves.
      const horizon = context.createRadialGradient(cx, cy, 6, cx, cy, WELL.eventRadius + 12);
      horizon.addColorStop(0, '#000000');
      horizon.addColorStop(0.55, '#0a0308');
      horizon.addColorStop(0.92, '#4d1604');
      horizon.addColorStop(1, 'rgba(255, 150, 40, 0)');
      context.fillStyle = horizon;
      context.beginPath();
      context.arc(cx, cy, WELL.eventRadius + 12, 0, TAU);
      context.fill();

      context.beginPath();
      context.strokeStyle = `rgba(255, ${190 + Math.round(heat * 50)}, 90, ${0.75 + heat * 0.25})`;
      context.lineWidth = 2.6 + heat * 1.8;
      context.arc(cx, cy, WELL.eventRadius + 3, 0, TAU);
      context.stroke();

      // The core: a small unbearable brightness, breathing with the pull.
      const breathe = 1 + Math.sin(t * 2.4) * 0.08 + heat * 0.25;
      const core = context.createRadialGradient(cx, cy, 1, cx, cy, WELL.coreRadius * breathe);
      core.addColorStop(0, PALETTE.wellCore);
      core.addColorStop(0.5, PALETTE.wellHot);
      core.addColorStop(1, 'rgba(255, 110, 20, 0)');
      context.fillStyle = core;
      context.beginPath();
      context.arc(cx, cy, WELL.coreRadius * breathe, 0, TAU);
      context.fill();

      // During a surge, a jagged corona licks out past the horizon.
      if (heat > 0.02) {
        context.beginPath();
        context.strokeStyle = `rgba(255, 205, 110, ${heat * 0.8})`;
        context.lineWidth = 2;
        for (let index = 0; index < 28; index += 1) {
          const angle = (index / 28) * TAU + t * 0.7;
          const inner = WELL.eventRadius + 16;
          const outer = inner + 8 + Math.sin(t * 9 + index * 2.1) * (5 + heat * 13);
          context.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
          context.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        }
        context.stroke();
      }

      context.restore();
    },
  };
}
