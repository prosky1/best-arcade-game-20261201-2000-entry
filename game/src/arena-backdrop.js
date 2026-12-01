// The arena's cold background: an indigo gradient, a seeded starfield, faint range rings around
// the well and the walls that keep the fight inside the field. The camera carries the only
// screen shake in the game, and it is kicked only on a surge and on a death.

import { FIELD, PALETTE, WELL_CENTER } from './config.js';

const TAU = Math.PI * 2;

export function createBackdrop(random) {
  const stars = [];
  for (let index = 0; index < 190; index += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      size: 0.5 + random() * 1.6,
      phase: random() * TAU,
      speed: 0.3 + random() * 1.5,
      depth: 0.25 + random() * 0.75,
    });
  }
  return {
    stars,
    draw(context, time, surge) {
      const sky = context.createLinearGradient(0, 0, FIELD.width, FIELD.height);
      sky.addColorStop(0, PALETTE.backdrop);
      sky.addColorStop(0.55, PALETTE.indigoDeep);
      sky.addColorStop(1, '#080b24');
      context.fillStyle = sky;
      context.fillRect(0, 0, FIELD.width, FIELD.height);

      for (const star of stars) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
        context.fillStyle = `rgba(154, 168, 230, ${0.12 + twinkle * star.depth * 0.5})`;
        context.beginPath();
        context.arc(star.x, star.y, star.size, 0, TAU);
        context.fill();
      }

      // Faint range rings: the well's pull is legible even where it is weakest.
      context.strokeStyle = 'rgba(40, 51, 110, 0.42)';
      context.lineWidth = 1;
      for (let ring = 1; ring <= 3; ring += 1) {
        context.beginPath();
        context.arc(WELL_CENTER.x, WELL_CENTER.y, ring * 190 + (surge ? 5 : 0), 0, TAU);
        context.stroke();
      }

      // Arena walls, drawn as a hard bright frame so leaving is never a mystery.
      context.strokeStyle = 'rgba(72, 90, 168, 0.55)';
      context.lineWidth = 2;
      context.strokeRect(1, 1, FIELD.width - 2, FIELD.height - 2);
      context.strokeStyle = 'rgba(29, 39, 88, 0.9)';
      context.lineWidth = 10;
      context.strokeRect(-5, -5, FIELD.width + 10, FIELD.height + 10);

      // Corner brackets: a cold, deliberate arcade frame.
      context.strokeStyle = 'rgba(94, 244, 255, 0.35)';
      context.lineWidth = 2;
      const arm = 26;
      const inset = 10;
      const corners = [
        [inset, inset, 1, 1],
        [FIELD.width - inset, inset, -1, 1],
        [inset, FIELD.height - inset, 1, -1],
        [FIELD.width - inset, FIELD.height - inset, -1, -1],
      ];
      for (const [x, y, sx, sy] of corners) {
        context.beginPath();
        context.moveTo(x + sx * arm, y);
        context.lineTo(x, y);
        context.lineTo(x, y + sy * arm);
        context.stroke();
      }

      const vignette = context.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 240, FIELD.width / 2, FIELD.height / 2, 760);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(0.72, 'rgba(2, 3, 12, 0.18)');
      vignette.addColorStop(1, 'rgba(2, 3, 12, 0.62)');
      context.fillStyle = vignette;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    },
  };
}

export function createCamera() {
  let magnitude = 0;
  let time = 0;
  let offsetX = 0;
  let offsetY = 0;
  return {
    kick(amount) {
      magnitude = Math.max(magnitude, amount);
    },
    update(dt) {
      time += dt;
      magnitude = Math.max(0, magnitude - dt * 26);
      if (magnitude > 0.05) {
        offsetX = Math.sin(time * 71) * magnitude;
        offsetY = Math.cos(time * 93) * magnitude * 0.8;
      } else {
        offsetX = 0;
        offsetY = 0;
      }
    },
    apply(context) {
      if (offsetX !== 0 || offsetY !== 0) context.translate(offsetX, offsetY);
    },
  };
}
