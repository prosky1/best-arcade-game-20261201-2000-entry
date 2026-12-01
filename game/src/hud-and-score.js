// Every word and number the player sees is painted here: the always-on HUD (score top centre,
// wave left, three hulls right, surge meter bottom), the title screen with the one rule, the pause
// card, the final-score card with its grade, hit popups and the aim crosshair. No DOM, all canvas.

import { FIELD, FONT, GRADES, PALETTE, SURGE, WELL } from './config.js';
import { formatScore } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function font(size, weight = 'bold') {
  return `${weight} ${size}px ${FONT}`;
}

function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

export function gradeFor(score) {
  for (const grade of GRADES) if (score >= grade.at) return grade.letter;
  return 'C';
}

export function gradeColor(letter) {
  if (letter === 'S') return PALETTE.wellHot;
  if (letter === 'A') return PALETTE.player;
  if (letter === 'B') return PALETTE.orbiter;
  return PALETTE.muted;
}

export function addPopup(hud, text, x, y, color = PALETTE.text, size = 18) {
  hud.popups.push({ text, x, y, color, size, life: 1.15, max: 1.15 });
}

export function updatePopups(hud, dt) {
  for (let index = hud.popups.length - 1; index >= 0; index -= 1) {
    const popup = hud.popups[index];
    popup.life -= dt;
    popup.y -= 30 * dt;
    if (popup.life <= 0) hud.popups.splice(index, 1);
  }
}

export function drawPopups(context, hud) {
  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const popup of hud.popups) {
    const fade = Math.min(1, popup.life / (popup.max * 0.55));
    context.globalAlpha = fade;
    context.font = font(popup.size, 'bold');
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(4, 6, 18, 0.85)';
    context.strokeText(popup.text, popup.x, popup.y);
    context.fillStyle = popup.color;
    context.fillText(popup.text, popup.x, popup.y);
  }
  context.restore();
}

function drawHullIcon(context, x, y, filled) {
  context.save();
  context.translate(x, y);
  context.beginPath();
  context.moveTo(12, 0);
  context.lineTo(-7, -8);
  context.lineTo(-3, 0);
  context.lineTo(-7, 8);
  context.closePath();
  if (filled) {
    context.fillStyle = PALETTE.player;
    context.fill();
  }
  context.strokeStyle = filled ? PALETTE.playerHot : 'rgba(84, 100, 160, 0.55)';
  context.lineWidth = 1.4;
  context.stroke();
  context.restore();
}

function drawComboLine(context, view, time) {
  const surge = view.surge;
  if (!surge.active) return;
  const pieces = [`SURGE ×${SURGE.scoreScale}`, `${surge.remaining.toFixed(1)}s`];
  if (surge.combo > 1) pieces.push(`COMBO ×${surge.combo}`);
  const text = pieces.join('   ·   ');
  context.save();
  context.textAlign = 'center';
  context.font = font(18, 'bold');
  const width = context.measureText(text).width + 46;
  const x = FIELD.width / 2 - width / 2;
  const y = 78;
  const pulse = 0.6 + 0.4 * Math.sin(time * 7);
  context.fillStyle = `rgba(255, 138, 30, ${0.16 + pulse * 0.1})`;
  roundRect(context, x, y, width, 28, 14);
  context.fill();
  context.strokeStyle = `rgba(255, 190, 90, ${0.55 + pulse * 0.3})`;
  context.lineWidth = 1.2;
  context.stroke();
  context.fillStyle = surge.combo > 1 ? PALETTE.rapid : PALETTE.wellHot;
  context.textBaseline = 'middle';
  context.fillText(text, FIELD.width / 2, y + 15);
  context.restore();
}

function drawSurgeMeter(context, surge, time) {
  const width = 360;
  const height = 12;
  const x = FIELD.width / 2 - width / 2;
  const y = FIELD.height - 44;
  const fill = surge.active ? surge.remaining / WELL.surgeSeconds : 1 - surge.timer / WELL.surgeGapSeconds;
  const label = surge.active
    ? `SURGE ACTIVE · ${surge.remaining.toFixed(1)}s LEFT`
    : `SURGE IN ${Math.max(0, Math.ceil(surge.timer))}s`;

  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = font(12, 'bold');
  context.fillStyle = surge.active ? PALETTE.wellHot : PALETTE.muted;
  context.fillText(label, FIELD.width / 2, y - 9);

  context.fillStyle = 'rgba(13, 18, 48, 0.92)';
  roundRect(context, x, y, width, height, height / 2);
  context.fill();
  context.strokeStyle = surge.active ? 'rgba(255, 176, 60, 0.9)' : 'rgba(70, 86, 150, 0.7)';
  context.lineWidth = 1.4;
  context.stroke();

  if (fill > 0) {
    const pulse = surge.active ? 0.72 + 0.28 * Math.sin(time * 8) : 1;
    context.save();
    roundRect(context, x + 2, y + 2, Math.max(2, (width - 4) * Math.min(1, fill)), height - 4, (height - 4) / 2);
    context.clip();
    const gradient = context.createLinearGradient(x, 0, x + width, 0);
    gradient.addColorStop(0, `rgba(255, 138, 30, ${pulse})`);
    gradient.addColorStop(0.6, `rgba(255, 196, 80, ${pulse})`);
    gradient.addColorStop(1, `rgba(255, 236, 170, ${pulse})`);
    context.fillStyle = gradient;
    context.fillRect(x, y, width, height);
    context.restore();
  }

  // Tick marks: each surge has a countable rhythm.
  for (let index = 1; index < 6; index += 1) {
    context.fillStyle = 'rgba(6, 8, 24, 0.55)';
    context.fillRect(x + (width * index) / 6, y + 2, 2, height - 4);
  }
  context.restore();
}

export function drawHud(context, view) {
  const surge = view.surge;
  context.save();
  context.textBaseline = 'alphabetic';

  // SCORE, top centre: the first thing the eye should find.
  context.textAlign = 'center';
  context.font = font(12, 'bold');
  context.fillStyle = surge.active ? PALETTE.wellHot : PALETTE.muted;
  context.fillText('SCORE', FIELD.width / 2, 24);
  context.font = font(46, 'bold');
  context.fillStyle = PALETTE.text;
  context.shadowColor = surge.active ? 'rgba(255, 160, 50, 0.75)' : 'rgba(94, 244, 255, 0.28)';
  context.shadowBlur = surge.active ? 20 : 10;
  context.fillText(formatScore(view.score), FIELD.width / 2, 64);
  context.shadowBlur = 0;

  // WAVE, top left.
  context.textAlign = 'left';
  context.font = font(12, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('WAVE', 34, 30);
  context.font = font(34, 'bold');
  context.fillStyle = PALETTE.text;
  context.fillText(String(view.wave).padStart(2, '0'), 34, 62);
  context.font = font(11, 'bold');
  context.fillStyle = 'rgba(132, 146, 201, 0.9)';
  context.fillText(view.enemiesLeft > 0 ? `${view.enemiesLeft} THREATS` : 'CLEAR', 34, 80);

  // HULLS, top right.
  context.textAlign = 'right';
  context.font = font(12, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('HULLS', FIELD.width - 34, 30);
  for (let life = 0; life < view.maxLives; life += 1) {
    drawHullIcon(context, FIELD.width - 92 + life * 26, 53, life < view.lives);
  }
  context.font = font(11, 'bold');
  context.fillStyle = view.lives === 1 ? PALETTE.danger : 'rgba(132, 146, 201, 0.9)';
  context.fillText(view.lives === 1 ? 'LAST HULL' : `${view.lives} / ${view.maxLives}`, FIELD.width - 34, 80);

  // Combo + surge banner under the score.
  drawComboLine(context, view, view.time);

  if (view.shield > 0) {
    context.textAlign = 'left';
    context.font = font(11, 'bold');
    context.fillStyle = PALETTE.shield;
    context.fillText(`SHIELD ${view.shield.toFixed(1)}s`, 34, FIELD.height - 28);
  }
  if (view.rapid > 0) {
    context.textAlign = 'right';
    context.font = font(11, 'bold');
    context.fillStyle = PALETTE.rapid;
    context.fillText(`RAPID CORE ${view.rapid.toFixed(1)}s`, FIELD.width - 34, FIELD.height - 28);
  }

  drawSurgeMeter(context, surge, view.time);

  // Quiet control strip, bottom left, and the mute state, bottom right.
  context.textAlign = 'left';
  context.font = font(11, 'bold');
  context.fillStyle = 'rgba(112, 126, 180, 0.75)';
  context.fillText('THRUST WASD   FIRE CLICK/SPACE   DASH SHIFT', 34, FIELD.height - 58);
  context.textAlign = 'right';
  context.fillStyle = 'rgba(112, 126, 180, 0.75)';
  context.fillText(view.muted ? 'M  SOUND OFF' : 'M  SOUND ON', FIELD.width - 34, FIELD.height - 58);

  if (surge.flash > 0) {
    context.globalAlpha = Math.min(0.4, surge.flash * 0.4);
    context.fillStyle = PALETTE.wellHot;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  context.restore();
}

export function drawWaveBanner(context, banner, time) {
  if (banner.life <= 0) return;
  const fade = Math.min(1, banner.life / 0.45);
  context.save();
  context.globalAlpha = fade;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = font(56, 'bold');
  context.fillStyle = 'rgba(6, 8, 24, 0.65)';
  context.fillText(banner.text, FIELD.width / 2 + 3, 171);
  context.fillStyle = banner.color ?? PALETTE.text;
  context.fillText(banner.text, FIELD.width / 2, 168);
  if (banner.sub) {
    context.font = font(14, 'bold');
    context.fillStyle = PALETTE.muted;
    context.fillText(banner.sub, FIELD.width / 2, 205);
  }
  context.restore();
}

export function drawCrosshair(context, x, y, time, firing) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  context.save();
  context.translate(x, y);
  const color = firing ? PALETTE.playerHot : PALETTE.player;
  context.strokeStyle = color;
  context.lineWidth = 1.6;
  context.beginPath();
  context.arc(0, 0, 11, 0, TAU);
  context.stroke();
  for (let index = 0; index < 4; index += 1) {
    const angle = (index / 4) * TAU + time * 1.4;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 15, Math.sin(angle) * 15);
    context.lineTo(Math.cos(angle) * 23, Math.sin(angle) * 23);
    context.stroke();
  }
  context.fillStyle = color;
  context.beginPath();
  context.arc(0, 0, 2.2, 0, TAU);
  context.fill();
  context.restore();
}

export function drawTitle(context, view) {
  const time = view.time;
  context.save();
  context.fillStyle = 'rgba(6, 8, 24, 0.5)';
  context.fillRect(0, 0, FIELD.width, FIELD.height);

  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  // Wordmark: amber heat at the bottom of the letters, white at the top.
  const wordmark = context.createLinearGradient(0, 118, 0, 212);
  wordmark.addColorStop(0, '#fff4da');
  wordmark.addColorStop(0.55, PALETTE.wellHot);
  wordmark.addColorStop(1, PALETTE.wellAmber);
  context.font = font(104, 'bold');
  context.lineWidth = 7;
  context.strokeStyle = 'rgba(20, 8, 2, 0.9)';
  context.strokeText('GRAVWELL', FIELD.width / 2, 204);
  context.fillStyle = wordmark;
  context.fillText('GRAVWELL', FIELD.width / 2, 204);

  context.font = font(17, 'bold');
  context.fillStyle = PALETTE.player;
  context.fillText('RIDE THE PULL.  DON\'T FEED IT.', FIELD.width / 2, 238);

  const panelX = 250;
  const panelY = 272;
  const panelW = 780;
  const panelH = 300;
  context.fillStyle = 'rgba(9, 13, 38, 0.82)';
  roundRect(context, panelX, panelY, panelW, panelH, 8);
  context.fill();
  context.strokeStyle = 'rgba(72, 90, 168, 0.7)';
  context.lineWidth = 1.2;
  context.stroke();

  context.font = font(21, 'bold');
  context.fillStyle = PALETTE.wellHot;
  context.fillText('THE WELL PULLS EVERYTHING.', FIELD.width / 2, panelY + 42);
  context.font = font(15, 'normal');
  context.fillStyle = PALETTE.text;
  context.fillText('You, enemies, pickups. Fall in and a hull is gone.', FIELD.width / 2, panelY + 70);
  context.fillText('Thrust against the pull. Shoot what it drags toward you.', FIELD.width / 2, panelY + 92);

  context.font = font(20, 'bold');
  context.fillStyle = PALETTE.surge;
  context.fillText('EVERY SURGE MULTIPLIES THE PULL.', FIELD.width / 2, panelY + 133);
  context.font = font(15, 'normal');
  context.fillStyle = PALETTE.text;
  context.fillText('While it lasts, kills inside the amber ring pay ×5.', FIELD.width / 2, panelY + 160);
  context.fillText('Each one builds your combo. Riding it is the whole game.', FIELD.width / 2, panelY + 182);

  context.strokeStyle = 'rgba(72, 90, 168, 0.45)';
  context.beginPath();
  context.moveTo(panelX + 90, panelY + 206);
  context.lineTo(panelX + panelW - 90, panelY + 206);
  context.stroke();

  context.font = font(14, 'bold');
  context.fillStyle = PALETTE.muted;
  const rows = [
    'WASD / ARROWS  THRUST        MOUSE  AIM        CLICK / SPACE  FIRE',
    'SHIFT  DASH        P  PAUSE        M  MUTE        R  RESTART',
  ];
  context.fillText(rows[0], FIELD.width / 2, panelY + 240);
  context.fillText(rows[1], FIELD.width / 2, panelY + 268);

  const pulse = 0.55 + 0.45 * Math.sin(time * 4);
  context.globalAlpha = pulse;
  context.font = font(25, 'bold');
  context.fillStyle = PALETTE.wellHot;
  context.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 622);
  context.globalAlpha = 1;

  context.font = font(13, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText(view.best > 0 ? `BEST  ${formatScore(view.best)}` : 'NO RUN YET — SET THE FIRST BEST', FIELD.width / 2, 660);
  context.restore();
}

export function drawPaused(context, view) {
  context.save();
  context.fillStyle = 'rgba(4, 6, 18, 0.7)';
  context.fillRect(0, 0, FIELD.width, FIELD.height);
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = font(64, 'bold');
  context.fillStyle = PALETTE.text;
  context.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 12);
  context.font = font(17, 'bold');
  context.fillStyle = PALETTE.wellHot;
  context.fillText('P OR ESC TO RESUME', FIELD.width / 2, FIELD.height / 2 + 34);
  context.font = font(13, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('R RESTARTS FROM WAVE 1', FIELD.width / 2, FIELD.height / 2 + 62);
  context.font = font(12, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText(`SCORE ${formatScore(view.score)}   ·   WAVE ${view.wave}`, FIELD.width / 2, FIELD.height / 2 + 92);
  context.restore();
}

export function drawGameOver(context, view) {
  context.save();
  context.fillStyle = 'rgba(4, 6, 18, 0.68)';
  context.fillRect(0, 0, FIELD.width, FIELD.height);

  const panelW = 700;
  const panelH = 500;
  const panelX = FIELD.width / 2 - panelW / 2;
  const panelY = FIELD.height / 2 - panelH / 2;
  context.fillStyle = 'rgba(9, 12, 34, 0.94)';
  roundRect(context, panelX, panelY, panelW, panelH, 10);
  context.fill();
  context.strokeStyle = 'rgba(255, 138, 30, 0.55)';
  context.lineWidth = 1.6;
  context.stroke();
  context.strokeStyle = 'rgba(72, 90, 168, 0.5)';
  context.beginPath();
  context.moveTo(panelX + 26, panelY + 54);
  context.lineTo(panelX + panelW - 26, panelY + 54);
  context.stroke();

  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = font(15, 'bold');
  context.fillStyle = PALETTE.danger;
  context.fillText('GAME OVER', FIELD.width / 2, panelY + 38);

  context.font = font(13, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('FINAL SCORE', FIELD.width / 2, panelY + 100);
  context.font = font(82, 'bold');
  context.fillStyle = PALETTE.text;
  context.shadowColor = 'rgba(255, 176, 60, 0.45)';
  context.shadowBlur = 22;
  context.fillText(formatScore(view.score), FIELD.width / 2, panelY + 178);
  context.shadowBlur = 0;

  if (view.newBest) {
    context.font = font(13, 'bold');
    context.fillStyle = PALETTE.wellHot;
    context.fillText('NEW BEST', FIELD.width / 2, panelY + 202);
  }

  // Three stat columns.
  const stats = [
    ['WAVES SURVIVED', String(view.wave - 1)],
    ['KILLS', String(view.kills)],
    ['BEST', formatScore(view.best)],
  ];
  const columnY = panelY + 246;
  for (let index = 0; index < stats.length; index += 1) {
    const x = FIELD.width / 2 + (index - 1) * 205;
    context.font = font(11, 'bold');
    context.fillStyle = PALETTE.muted;
    context.fillText(stats[index][0], x, columnY);
    context.font = font(28, 'bold');
    context.fillStyle = PALETTE.text;
    context.fillText(stats[index][1], x, columnY + 32);
    if (index > 0) {
      context.strokeStyle = 'rgba(72, 90, 168, 0.4)';
      context.beginPath();
      context.moveTo(x - 102, columnY - 12);
      context.lineTo(x - 102, columnY + 34);
      context.stroke();
    }
  }

  // Grade badge and cause.
  const badgeX = FIELD.width / 2 - 250;
  context.fillStyle = 'rgba(255, 176, 60, 0.08)';
  roundRect(context, badgeX, panelY + 300, 92, 92, 8);
  context.fill();
  context.strokeStyle = gradeColor(view.grade);
  context.lineWidth = 2;
  context.stroke();
  context.font = font(58, 'bold');
  context.fillStyle = gradeColor(view.grade);
  context.fillText(view.grade, badgeX + 46, panelY + 372);
  context.font = font(10, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('GRADE', badgeX + 46, panelY + 390);

  context.textAlign = 'left';
  context.font = font(11, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('CAUSE OF LOSS', badgeX + 118, panelY + 327);
  context.font = font(16, 'bold');
  context.fillStyle = PALETTE.text;
  const cause = view.cause || 'LOST TO THE WELL';
  context.fillText(cause.length > 34 ? `${cause.slice(0, 33)}…` : cause, badgeX + 118, panelY + 350);
  context.font = font(12, 'normal');
  context.fillStyle = PALETTE.muted;
  context.fillText('Every death is the pull, a hull hit, or the surge', badgeX + 118, panelY + 374);
  context.fillText('you chose to ride.', badgeX + 118, panelY + 392);

  const pulse = 0.55 + 0.45 * Math.sin(view.time * 4);
  context.textAlign = 'center';
  context.globalAlpha = pulse;
  context.font = font(26, 'bold');
  context.fillStyle = PALETTE.wellHot;
  context.fillText('R TO RETRY', FIELD.width / 2, panelY + 442);
  context.globalAlpha = 1;
  context.font = font(12, 'bold');
  context.fillStyle = PALETTE.muted;
  context.fillText('SPACE OR CLICK ALSO RETRIES — NO LOADING, NO DELAY', FIELD.width / 2, panelY + 468);
  context.restore();
}
