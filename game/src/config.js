// Every number that shapes GRAVWELL lives here: the fixed 1280x720 arena, the well's pull,
// the ship's thrust, wave pacing, scoring and the indigo/amber/cyan palette.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const WELL_CENTER = { x: FIELD.width / 2, y: FIELD.height / 2 };

/** The well: everything in the arena is pulled toward its centre, all the time. */
export const WELL = {
  coreRadius: 26,
  eventRadius: 44,
  ringRadius: 96,
  pull: 78000,
  maxPull: 3400,
  minPullDistance: 60,
  surgePullScale: 2.6,
  surgeSeconds: 7,
  surgeGapSeconds: 10.5,
};

/** Kills made within this radius of the well while it surges pay 5x and build the combo. */
export const SURGE_RING_RADIUS = 265;

export const SURGE = {
  scoreScale: 5,
  comboMax: 9,
  comboLifetime: 3.4,
};

export const SHIP = {
  radius: 15,
  thrust: 640,
  drag: 1.15,
  maxSpeed: 430,
  fireDelay: 0.17,
  rapidFireDelay: 0.068,
  bulletSpeed: 840,
  bulletLife: 1.3,
  dashSpeed: 900,
  dashSeconds: 0.14,
  dashCooldown: 1.05,
  invulnerableSeconds: 1.7,
  shieldSeconds: 6.5,
  rapidSeconds: 7.5,
  startX: FIELD.width / 2,
  startY: FIELD.height - 62,
};

export const LIVES = 3;

export const WAVE = {
  betweenSeconds: 2.2,
  spawnGap: 0.55,
  spawnGapMin: 0.28,
  maxAlive: 13,
  spawnRadius: 500,
  spawnRadiusJitter: 80,
};

export const PICKUP = {
  radius: 13,
  every: 6.2,
  jitter: 3.2,
  pullScale: 0.58,
  maxAlive: 2,
  spawnRadius: 480,
  eatRadius: 30,
};

/** Base value of a kill; the surge ring multiplies it by 5 and then by the combo. */
export const SCORE = {
  chaser: 120,
  orbiter: 160,
  splitter: 220,
  shard: 80,
  dreadnought: 1500,
  waveClear: 250,
};

/** Final-score grades, best first. */
export const GRADES = [
  { letter: 'S', at: 45000 },
  { letter: 'A', at: 22000 },
  { letter: 'B', at: 9000 },
  { letter: 'C', at: 0 },
];

export const PALETTE = {
  backdrop: '#060818',
  indigoDeep: '#0a0e2c',
  indigo: '#121941',
  indigoLight: '#1d2758',
  grid: '#28336e',
  star: '#9aa8e6',
  wellCore: '#fff1c9',
  wellHot: '#ffb43c',
  wellAmber: '#ff8a1e',
  wellDeep: '#5c1d05',
  player: '#5ef4ff',
  playerDeep: '#0b7f95',
  playerHot: '#ecffff',
  chaser: '#ff4257',
  orbiter: '#ff9a3c',
  splitter: '#ff64c8',
  shard: '#ffa6e2',
  dreadnought: '#aebcff',
  shield: '#4ff0c4',
  rapid: '#ffd457',
  text: '#eef3ff',
  muted: '#8492c9',
  danger: '#ff3550',
  surge: '#ffb02e',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const MONO = '"Courier New", "Consolas", monospace';
export const BEST_KEY = 'gravwell.best.v1';
