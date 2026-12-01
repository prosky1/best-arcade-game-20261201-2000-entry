// All sound is synthesised live with WebAudio: short oscillator blips, filtered noise and a quiet
// engine hum gated by the thrust. There are no audio files and no network requests. The audio
// context is created on the first real gesture; M mutes the master gain without stopping time.

let audio = null;
let master = null;
let engineGain = null;
let noiseBuffer = null;
let muted = false;

const MASTER = 0.24;

export function initAudio() {
  if (audio !== null || typeof window === 'undefined') return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    audio = new AudioContextClass();
  } catch {
    return;
  }
  master = audio.createGain();
  master.gain.value = muted ? 0 : MASTER;
  master.connect(audio.destination);

  // The engine: two detuned saws behind a lowpass, silent until the thrust ramps them up.
  engineGain = audio.createGain();
  engineGain.gain.value = 0;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 260;
  filter.Q.value = 0.8;
  for (const [frequency, type] of [[46, 'sawtooth'], [69, 'triangle']]) {
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(filter);
    oscillator.start();
  }
  filter.connect(engineGain);
  engineGain.connect(master);

  const frames = Math.floor(audio.sampleRate * 0.4);
  noiseBuffer = audio.createBuffer(1, frames, audio.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let index = 0; index < frames; index += 1) channel[index] = Math.random() * 2 - 1;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  if (master !== null && audio !== null) master.gain.setTargetAtTime(muted ? 0 : MASTER, audio.currentTime, 0.02);
}

export function toggleMute() {
  setMuted(!muted);
  return muted;
}

function blip(from, to, duration, type = 'square', volume = 0.16, delay = 0) {
  if (audio === null || master === null) return;
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function noise(duration, volume, frequency) {
  if (audio === null || master === null || noiseBuffer === null) return;
  const start = audio.currentTime;
  const source = audio.createBufferSource();
  source.buffer = noiseBuffer;
  source.playbackRate.value = 1;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 0.9;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(start);
  source.stop(start + duration + 0.02);
}

export const sfx = {
  fire() {
    blip(680, 190, 0.075, 'square', 0.075);
  },
  dash() {
    blip(180, 820, 0.16, 'triangle', 0.1);
    noise(0.14, 0.05, 1400);
  },
  kill() {
    blip(430, 96, 0.13, 'sawtooth', 0.1);
    noise(0.09, 0.045, 900);
  },
  hit() {
    blip(150, 52, 0.32, 'sawtooth', 0.19);
    noise(0.2, 0.12, 420);
  },
  shieldBreak() {
    blip(820, 210, 0.26, 'triangle', 0.15);
    noise(0.18, 0.07, 2200);
  },
  pickup() {
    blip(660, 660, 0.09, 'square', 0.1);
    blip(990, 990, 0.14, 'square', 0.1, 0.09);
  },
  surge() {
    blip(96, 460, 0.85, 'sawtooth', 0.16);
    blip(192, 920, 0.7, 'triangle', 0.1);
    noise(0.5, 0.06, 600);
  },
  surgeEnd() {
    blip(330, 78, 0.5, 'triangle', 0.11);
  },
  waveClear() {
    blip(523, 523, 0.1, 'square', 0.09);
    blip(659, 659, 0.1, 'square', 0.09, 0.1);
    blip(880, 880, 0.2, 'square', 0.09, 0.2);
  },
  death() {
    blip(240, 34, 1.1, 'sawtooth', 0.2);
    noise(0.8, 0.14, 320);
  },
  start() {
    blip(392, 392, 0.1, 'triangle', 0.11);
    blip(523, 523, 0.1, 'triangle', 0.11, 0.1);
    blip(784, 784, 0.22, 'triangle', 0.11, 0.2);
  },
  thrust(on) {
    if (engineGain === null || audio === null) return;
    engineGain.gain.setTargetAtTime(on ? 0.055 : 0.0001, audio.currentTime, on ? 0.05 : 0.12);
  },
};
