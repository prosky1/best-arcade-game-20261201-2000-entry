// The cyan ship: four-way thrust against the pull, mouse aim, a same-frame muzzle flash, a short
// dash on Shift, and an engine trail that records where the thrust has been. The ship draws its
// own body and bullets; the arena decides what they hit.

import { FIELD, PALETTE, SHIP } from './config.js';
import { wellPull } from './gravity-well.js';
import { sfx } from './sound-effects.js';

const TAU = Math.PI * 2;

export function createShip() {
  return {
    x: SHIP.startX,
    y: SHIP.startY,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: SHIP.radius,
    fireTimer: 0,
    muzzle: 0,
    muzzleAngle: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashX: 1,
    dashY: 0,
    invuln: 0,
    shield: 0,
    rapid: 0,
    thrusting: false,
    thrustX: 0,
    thrustY: 0,
    trail: [],
    bullets: [],
    hidden: false,
  };
}

export function resetShip(ship) {
  ship.x = SHIP.startX;
  ship.y = SHIP.startY;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = -Math.PI / 2;
  ship.fireTimer = 0;
  ship.muzzle = 0;
  ship.dashTimer = 0;
  ship.dashCooldown = 0;
  ship.invuln = 1.6;
  ship.shield = 0;
  ship.rapid = 0;
  ship.thrusting = false;
  ship.trail.length = 0;
  ship.bullets.length = 0;
  ship.hidden = false;
}

export function updateShip(ship, dt, controls, surgeScale) {
  if (ship.hidden) return;
  const aiming = controls.aimX !== undefined && controls.aimY !== undefined;
  if (aiming) ship.angle = Math.atan2(controls.aimY - ship.y, controls.aimX - ship.x);

  const tx = controls.thrustX || 0;
  const ty = controls.thrustY || 0;
  const thrustLength = Math.hypot(tx, ty);
  ship.thrusting = thrustLength > 0.01;
  ship.thrustX = ship.thrusting ? tx / thrustLength : 0;
  ship.thrustY = ship.thrusting ? ty / thrustLength : 0;

  // Dash: a short authoritative burst, so it answers on the frame it is pressed.
  if (controls.dash && ship.dashCooldown <= 0) {
    const dx = ship.thrusting ? ship.thrustX : Math.cos(ship.angle);
    const dy = ship.thrusting ? ship.thrustY : Math.sin(ship.angle);
    const length = Math.hypot(dx, dy) || 1;
    ship.dashX = dx / length;
    ship.dashY = dy / length;
    ship.dashTimer = SHIP.dashSeconds;
    ship.dashCooldown = SHIP.dashCooldown;
    ship.vx = ship.dashX * SHIP.dashSpeed;
    ship.vy = ship.dashY * SHIP.dashSpeed;
    ship.invuln = Math.max(ship.invuln, 0.2);
    sfx.dash();
  }

  if (ship.dashTimer > 0) {
    ship.dashTimer = Math.max(0, ship.dashTimer - dt);
    const power = 0.55 + 0.45 * (ship.dashTimer / SHIP.dashSeconds);
    ship.vx = ship.dashX * SHIP.dashSpeed * power;
    ship.vy = ship.dashY * SHIP.dashSpeed * power;
  } else {
    const pull = wellPull(ship.x, ship.y, surgeScale);
    let ax = pull.ax;
    let ay = pull.ay;
    if (ship.thrusting) {
      ax += ship.thrustX * SHIP.thrust;
      ay += ship.thrustY * SHIP.thrust;
    }
    ship.vx += ax * dt;
    ship.vy += ay * dt;
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The arena walls stop the ship; they never kill it. Only the well and the enemies do.
  const r = ship.radius;
  if (ship.x < r) {
    ship.x = r;
    ship.vx = Math.abs(ship.vx) * 0.3;
  } else if (ship.x > FIELD.width - r) {
    ship.x = FIELD.width - r;
    ship.vx = -Math.abs(ship.vx) * 0.3;
  }
  if (ship.y < r) {
    ship.y = r;
    ship.vy = Math.abs(ship.vy) * 0.3;
  } else if (ship.y > FIELD.height - r) {
    ship.y = FIELD.height - r;
    ship.vy = -Math.abs(ship.vy) * 0.3;
  }

  ship.fireTimer = Math.max(0, ship.fireTimer - dt);
  ship.muzzle = Math.max(0, ship.muzzle - dt);
  ship.invuln = Math.max(0, ship.invuln - dt);
  ship.shield = Math.max(0, ship.shield - dt);
  ship.rapid = Math.max(0, ship.rapid - dt);
  ship.dashCooldown = Math.max(0, ship.dashCooldown - dt);

  // The engine trail follows the hull, newest at the front of the list.
  if (ship.thrusting || ship.dashTimer > 0) {
    const backX = ship.x - Math.cos(ship.angle) * 13;
    const backY = ship.y - Math.sin(ship.angle) * 13;
    ship.trail.push({ x: backX, y: backY, life: 0.72, max: 0.72, width: ship.dashTimer > 0 ? 6.5 : 5 });
    if (ship.trail.length > 46) ship.trail.shift();
  }
  for (let index = ship.trail.length - 1; index >= 0; index -= 1) {
    const point = ship.trail[index];
    point.life -= dt;
    if (point.life <= 0) ship.trail.splice(index, 1);
  }

  if (controls.firing && ship.fireTimer <= 0) {
    fireShot(ship);
  }
}

function fireShot(ship) {
  const rapid = ship.rapid > 0;
  ship.fireTimer = rapid ? SHIP.rapidFireDelay : SHIP.fireDelay;
  ship.muzzle = 0.07;
  ship.muzzleAngle = ship.angle;
  const noseX = ship.x + Math.cos(ship.angle) * 18 - Math.sin(ship.angle) * 3;
  const noseY = ship.y + Math.sin(ship.angle) * 18 + Math.cos(ship.angle) * 3;
  const spread = rapid ? [-0.05, 0.05] : [0];
  for (const offset of spread) {
    const angle = ship.angle + offset;
    ship.bullets.push({
      x: noseX,
      y: noseY,
      vx: Math.cos(angle) * SHIP.bulletSpeed + ship.vx * 0.25,
      vy: Math.sin(angle) * SHIP.bulletSpeed + ship.vy * 0.25,
      life: SHIP.bulletLife,
    });
  }
  ship.vx -= Math.cos(ship.angle) * 16;
  ship.vy -= Math.sin(ship.angle) * 16;
  sfx.fire();
}

/** Advance every bullet; the arena reads the list for hits. */
export function updateBullets(ship, dt) {
  for (let index = ship.bullets.length - 1; index >= 0; index -= 1) {
    const bullet = ship.bullets[index];
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (
      bullet.life <= 0 ||
      bullet.x < -20 ||
      bullet.x > FIELD.width + 20 ||
      bullet.y < -20 ||
      bullet.y > FIELD.height + 20
    ) {
      ship.bullets.splice(index, 1);
    }
  }
}

export function drawBullets(context, ship) {
  context.save();
  context.lineCap = 'round';
  for (const bullet of ship.bullets) {
    context.strokeStyle = 'rgba(190, 255, 255, 0.9)';
    context.lineWidth = 3.4;
    context.beginPath();
    context.moveTo(bullet.x, bullet.y);
    context.lineTo(bullet.x - bullet.vx * 0.018, bullet.y - bullet.vy * 0.018);
    context.stroke();
    context.fillStyle = PALETTE.playerHot;
    context.beginPath();
    context.arc(bullet.x, bullet.y, 2.1, 0, TAU);
    context.fill();
  }
  context.restore();
}

export function drawShip(context, ship, time) {
  if (ship.hidden) return;

  // Trail: a cool wake, oldest and dimmest first.
  if (ship.trail.length > 1) {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.globalCompositeOperation = 'lighter';
    for (let index = 1; index < ship.trail.length; index += 1) {
      const a = ship.trail[index - 1];
      const b = ship.trail[index];
      const fade = b.life / b.max;
      context.strokeStyle = `rgba(40, 190, 255, ${fade * 0.16})`;
      context.lineWidth = Math.max(2, b.width * fade * 2.6);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.strokeStyle = `rgba(94, 244, 255, ${fade * 0.55})`;
      context.lineWidth = Math.max(0.8, b.width * fade);
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    const newest = ship.trail[ship.trail.length - 1];
    context.fillStyle = 'rgba(255, 196, 100, 0.9)';
    context.beginPath();
    context.arc(newest.x, newest.y, 3.8, 0, TAU);
    context.fill();
    context.restore();
  }

  // The well's light catches the hull even before it touches it.
  const glow = context.createRadialGradient(ship.x, ship.y, 2, ship.x, ship.y, 40);
  glow.addColorStop(0, 'rgba(94, 244, 255, 0.28)');
  glow.addColorStop(1, 'rgba(94, 244, 255, 0)');
  context.fillStyle = glow;
  context.fillRect(ship.x - 40, ship.y - 40, 80, 80);

  if (ship.invuln > 0 && ship.shield <= 0 && Math.floor(ship.invuln * 12) % 2 === 0) return;

  context.save();
  context.translate(ship.x, ship.y);
  context.rotate(ship.angle);
  context.scale(1.4, 1.4);

  // Engine flame, answering the thrust in this frame.
  if (ship.thrusting || ship.dashTimer > 0) {
    const flicker = 0.85 + Math.sin(time * 47) * 0.15 + Math.random() * 0.05;
    const length = (ship.dashTimer > 0 ? 46 : 34) * flicker;
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = 'rgba(40, 180, 255, 0.22)';
    context.beginPath();
    context.moveTo(-8, -9);
    context.lineTo(-9 - length * 1.15, 0);
    context.lineTo(-8, 9);
    context.closePath();
    context.fill();
    const flame = context.createLinearGradient(-9, 0, -9 - length, 0);
    flame.addColorStop(0, 'rgba(236, 255, 255, 0.95)');
    flame.addColorStop(0.35, 'rgba(94, 244, 255, 0.85)');
    flame.addColorStop(1, 'rgba(32, 92, 255, 0)');
    context.fillStyle = flame;
    context.beginPath();
    context.moveTo(-8, -6.5);
    context.lineTo(-9 - length, 0);
    context.lineTo(-8, 6.5);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(255, 176, 58, 0.9)';
    context.beginPath();
    context.moveTo(-8, -3.2);
    context.lineTo(-9 - length * 0.46, 0);
    context.lineTo(-8, 3.2);
    context.closePath();
    context.fill();
    context.globalCompositeOperation = 'source-over';
  }

  // Hull: a hard cyan chevron with a white cockpit slit.
  context.beginPath();
  context.moveTo(18, 0);
  context.lineTo(-8, -11);
  context.lineTo(-4, -3.5);
  context.lineTo(-11, 0);
  context.lineTo(-4, 3.5);
  context.lineTo(-8, 11);
  context.closePath();
  context.fillStyle = PALETTE.playerDeep;
  context.fill();
  context.strokeStyle = PALETTE.player;
  context.lineWidth = 2;
  context.stroke();

  context.beginPath();
  context.moveTo(11, 0);
  context.lineTo(-2, -4.4);
  context.lineTo(-5, 0);
  context.lineTo(-2, 4.4);
  context.closePath();
  context.fillStyle = PALETTE.player;
  context.fill();

  context.fillStyle = PALETTE.playerHot;
  context.beginPath();
  context.arc(2, 0, 2.6, 0, TAU);
  context.fill();
  context.restore();

  // Muzzle flash sits on the nose for a few frames, bright enough to read in a still.
  if (ship.muzzle > 0) {
    const strength = ship.muzzle / 0.07;
    const mx = ship.x + Math.cos(ship.muzzleAngle) * 30;
    const my = ship.y + Math.sin(ship.muzzleAngle) * 30;
    context.save();
    context.globalAlpha = strength;
    context.globalCompositeOperation = 'lighter';
    const halo = context.createRadialGradient(mx, my, 1, mx, my, 26);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    halo.addColorStop(0.4, 'rgba(94, 244, 255, 0.5)');
    halo.addColorStop(1, 'rgba(94, 244, 255, 0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(mx, my, 26, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(236, 255, 255, 0.9)';
    context.lineWidth = 2.2;
    for (let index = 0; index < 4; index += 1) {
      const angle = ship.muzzleAngle + (index - 1.5) * 0.28;
      context.beginPath();
      context.moveTo(mx + Math.cos(angle) * 4, my + Math.sin(angle) * 4);
      context.lineTo(mx + Math.cos(angle) * (14 + index * 2), my + Math.sin(angle) * (14 + index * 2));
      context.stroke();
    }
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(mx, my, 7, 0, TAU);
    context.fill();
    context.restore();
  }

  // Shield cell: a held bubble, visibly not a hull.
  if (ship.shield > 0) {
    const pulse = 0.55 + 0.45 * Math.sin(time * 8);
    context.strokeStyle = `rgba(79, 240, 196, ${0.4 + pulse * 0.4})`;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(ship.x, ship.y, 25 + pulse * 2, 0, TAU);
    context.stroke();
    context.strokeStyle = 'rgba(79, 240, 196, 0.18)';
    context.beginPath();
    context.arc(ship.x, ship.y, 30, 0, TAU);
    context.stroke();
  }

  // Rapid core: three amber ticks orbiting the nose.
  if (ship.rapid > 0) {
    context.save();
    context.strokeStyle = 'rgba(255, 212, 87, 0.85)';
    context.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      const angle = time * 5 + (index / 3) * TAU;
      context.beginPath();
      context.arc(ship.x + Math.cos(angle) * 22, ship.y + Math.sin(angle) * 22, 2.4, 0, TAU);
      context.stroke();
    }
    context.restore();
  }
}
