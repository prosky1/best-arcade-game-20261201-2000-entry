// Boot and the one loop. GRAVWELL moves between four screens — title, play, paused, game over —
// and runs the arena in fixed 1/60 s steps so the pull behaves the same on every display. Input is
// read every frame, and the pointer is mapped into the fixed 1280x720 field, so the ship answers
// the mouse and the keys in the same frame.
//
// ?seed=N fixes the arena. ?shot=start|play|surge|end stages a screenshot scene, paints it twice
// and sets window.__shotReady.

import { BEST_KEY, FIELD, LIVES, PALETTE, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_HIT, EVENT_OVER, EVENT_SURGE, createWorld } from './arena-world.js';
import { createCamera } from './arena-backdrop.js';
import { initAudio, isMuted, toggleMute, sfx } from './sound-effects.js';
import {
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  drawCrosshair,
  drawGameOver,
  drawHud,
  drawPaused,
  drawTitle,
  drawWaveBanner,
  gradeFor,
} from './hud-and-score.js';
import { SHOT_NAMES, stageShot } from './screenshot-scenes.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedValue = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedValue) ? seedValue : Math.floor(Math.random() * 2147483647);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const context = canvas.getContext('2d');
const world = createWorld(createRandom(seed));
// A read-only handle for the screenshot and play-test tooling; gameplay never reads it.
if (shotName || params.get('debug') === '1') window.__shotWorld = world;
const camera = createCamera();
const view = { scale: 1, x: 0, y: 0 };

let screen = SCREEN_TITLE;
let best = readBest();
let newBest = false;
let accumulator = 0;
let lastFrame = performance.now();
let offsetX = 0;
let offsetY = 0;
let dashQueued = false;
let startRequested = false;
let restartRequested = false;
let pauseRequested = false;
let thrusting = false;
const keys = new Set();
const pointer = { x: FIELD.width / 2, y: FIELD.height / 2, down: false };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be disabled; the best then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(window.innerWidth * ratio));
  canvas.height = Math.max(1, Math.round(window.innerHeight * ratio));
  view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  view.x = (canvas.width - FIELD.width * view.scale) / 2;
  view.y = (canvas.height - FIELD.height * view.scale) / 2;
}

function pointerToField(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
}

function setThrust(on) {
  if (on === thrusting) return;
  thrusting = on;
  sfx.thrust(on);
}

function startGame() {
  world.reset();
  screen = SCREEN_PLAY;
  accumulator = 0;
  dashQueued = false;
  newBest = false;
  setThrust(false);
  announce(`Wave 1. ${LIVES} hulls. The well pulls everything.`);
  sfx.start();
}

function endGame() {
  screen = SCREEN_OVER;
  setThrust(false);
  if (world.state.score > best) {
    best = world.state.score;
    newBest = true;
    saveBest(best);
  }
  camera.kick(11);
  const survived = world.state.wave - 1;
  announce(
    `Game over. Final score ${world.state.score}. ${survived} wave${survived === 1 ? '' : 's'} survived. ` +
      `Grade ${gradeFor(world.state.score)}. Press R to retry.`,
  );
}

function handleActions() {
  if (restartRequested) {
    restartRequested = false;
    startRequested = false;
    pauseRequested = false;
    startGame();
    return;
  }
  if (startRequested) {
    startRequested = false;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
  }
  if (pauseRequested) {
    pauseRequested = false;
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      setThrust(false);
      announce('Paused. Press P to resume.');
    } else if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }
}

function controlsNow() {
  const controls = {
    thrustX: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    thrustY: (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0),
    aimX: pointer.x,
    aimY: pointer.y,
    firing: pointer.down || keys.has('Space'),
    dash: dashQueued,
  };
  dashQueued = false;
  return controls;
}

function stepPlay() {
  const controls = controlsNow();
  setThrust(controls.thrustX !== 0 || controls.thrustY !== 0);
  const events = world.update(STEP, controls, false);

  if (events & EVENT_SURGE) {
    camera.kick(6);
    announce('Surge. The pull multiplies. Kills inside the amber ring pay five times.');
  }
  if (events & EVENT_HIT) {
    if (world.state.lives > 0) announce(`Hull hit. ${world.state.lives} hull${world.state.lives === 1 ? '' : 's'} left.`);
  }
  if (events & EVENT_OVER) endGame();
}

function hudView(now) {
  return {
    score: world.state.score,
    wave: world.state.wave,
    lives: world.state.lives,
    maxLives: LIVES,
    enemiesLeft: world.state.enemies.length + world.state.queue.length,
    surge: world.state.surge,
    time: now,
    muted: isMuted(),
    shield: world.state.ship.shield,
    rapid: world.state.ship.rapid,
  };
}

function render(now) {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = PALETTE.backdrop;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  context.save();
  camera.apply(context);
  world.draw(context);
  context.restore();

  const ui = now / 1000;
  if (screen === SCREEN_TITLE) {
    drawTitle(context, { best, time: ui });
    return;
  }

  drawHud(context, hudView(ui));
  if (world.state.banner.life > 0 && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
    drawWaveBanner(context, world.state.banner, ui);
  }
  if (screen === SCREEN_PLAY) drawCrosshair(context, pointer.x, pointer.y, ui, pointer.down);

  if (screen === SCREEN_PAUSED) {
    drawPaused(context, {
      score: world.state.score,
      wave: world.state.wave,
      lives: world.state.lives,
      surge: world.state.surge,
      time: ui,
      muted: isMuted(),
      maxLives: LIVES,
    });
  } else if (screen === SCREEN_OVER) {
    drawGameOver(context, {
      score: world.state.score,
      wave: world.state.wave,
      kills: world.state.kills,
      best,
      grade: gradeFor(world.state.score),
      cause: world.state.cause,
      newBest,
      time: ui,
    });
  }
}

// ---- input ----

window.addEventListener('keydown', (event) => {
  initAudio();
  const code = event.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) event.preventDefault();
  if (event.repeat) {
    keys.add(code);
    return;
  }
  keys.add(code);
  if (code === 'Space' || code === 'Enter') {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRequested = true;
    else if (screen === SCREEN_PAUSED) pauseRequested = true;
  } else if (code === 'KeyR') {
    restartRequested = true;
  } else if (code === 'KeyP' || code === 'Escape') {
    pauseRequested = true;
  } else if (code === 'KeyM') {
    const muted = toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
    dashQueued = true;
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashQueued = false;
});

window.addEventListener('blur', () => {
  keys.clear();
  pointer.down = false;
  dashQueued = false;
  setThrust(false);
});

canvas.addEventListener('pointermove', (event) => {
  const point = pointerToField(event);
  pointer.x = point.x;
  pointer.y = point.y;
});

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  event.preventDefault();
  const point = pointerToField(event);
  pointer.x = point.x;
  pointer.y = point.y;
  if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRequested = true;
  else if (screen === SCREEN_PLAY) pointer.down = true;
});

window.addEventListener('pointerup', () => {
  pointer.down = false;
});

window.addEventListener('pointercancel', () => {
  pointer.down = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_PLAY) {
    screen = SCREEN_PAUSED;
    setThrust(false);
    announce('Paused. Press P to resume.');
  }
});

// ---- shot staging and the loop ----

function runShot() {
  const scene = stageShot(shotName, world);
  screen = scene.screen;
  best = scene.best || best;
  newBest = false;
  let painted = 0;
  function paint(now) {
    render(now);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  camera.update(dt);
  handleActions();

  if (screen === SCREEN_TITLE) {
    accumulator = Math.min(accumulator + dt, STEP * 4);
    while (accumulator >= STEP) {
      world.update(STEP, { thrustX: 0, thrustY: 0, firing: false, dash: false }, true);
      accumulator -= STEP;
    }
  } else if (screen === SCREEN_PLAY) {
    accumulator = Math.min(accumulator + dt, STEP * 4);
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      stepPlay();
      accumulator -= STEP;
    }
  } else {
    accumulator = 0;
  }

  render(now);
}

resize();
window.addEventListener('resize', resize);
announce('GRAVWELL. The well pulls everything. Press Space or click to start.');

if (shotName && SHOT_NAMES.includes(shotName)) runShot();
else {
  world.reset();
  world.state.ship.hidden = true;
  requestAnimationFrame(frame);
}
