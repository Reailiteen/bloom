import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { duration, effects, studioEffects } from './edit.mjs';

const rate = 48000;
const length = duration * rate;
const tau = 2 * Math.PI;
const specs = {
  tick: [.105, 0.18, 1180, .08, 44],
  air: [.62, .18, 183, .92, 0],
  paper: [.43, .23, 264, .85, 0],
  petal: [.28, .21, 383, .34, 1.4],
  bloom: [.74, .26, 160, .27, 0],
  airyTick: [.43, .14, 655, .42, 2.1],
  flip: [.22, .19, 279, .79, .7],
  click: [.13, .25, 1040, .17, 19],
  scroll: [.88, .097, 297, .98, 0],
  impact: [.47, .34, 73, .16, 0],
};

function generate(cues) {
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  let seed = 4382;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }

  for (const cue of cues) {
    const [span, gain, pitch, grit, ring] = specs[cue.type];
    const air = grit > .65;
    const onset = Math.round(cue.time * rate);
    const frames = Math.min(Math.round(span * rate), length - onset);
    let damped = 0;
    const leftGain = Math.sqrt((1 - cue.pan) / 2);
    const rightGain = Math.sqrt((1 + cue.pan) / 2);
    for (let j = 0; j < frames; j++) {
      const elapsed = j / rate;
      const progress = elapsed / span;
      const raw = noise();
      damped += (raw - damped) * (.04 + .13 * (1 - progress));
      const breath = damped * 2.15 + raw * (air ? .08 : .4);
      const envelope = air
        ? Math.sin(Math.PI * progress) ** 1.5
        : Math.min(1, elapsed / .003) * Math.exp(-5.1 * progress) * (1 - progress);
      const phase = tau * pitch * elapsed * (1 - .38 * progress);
      const tone = Math.sin(phase) * .63 + Math.sin(phase * 1.72) * .21 + Math.sin(phase * 2.23) * .16;
      const transient = ring ? Math.sin(tau * 760 * elapsed) * Math.exp(-ring * 10 * elapsed) * .15 : 0;
      const sample = envelope * gain * (breath * grit + tone * (1 - grit) + transient);
      left[onset + j] += sample * leftGain;
      right[onset + j] += sample * rightGain;
    }
  }

  const wav = Buffer.alloc(44 + length * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(length * 4, 40);
  for (let i = 0; i < length; i++) {
    wav.writeInt16LE(Math.round(32767 * Math.tanh(left[i] * 1.24)), 44 + i * 4);
    wav.writeInt16LE(Math.round(32767 * Math.tanh(right[i] * 1.24)), 46 + i * 4);
  }
  return wav;
}

export const soundWav = (actions, studio = false) => generate((studio ? studioEffects : effects).map(cue =>
  cue.id && !actions[cue.id] ? { ...cue, type: 'airyTick' } : cue));
export const makeSound = (file, actions, studio) => writeFile(file, soundWav(actions, studio));

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const manifest = JSON.parse(await readFile(new URL('./assets.json', import.meta.url), 'utf8'));
  const args = process.argv.slice(2);
  const studio = args.includes('--studio');
  const [file] = args.filter(arg => arg !== '--studio');
  await makeSound(resolve(file || (studio ? 'bloom-studio-sfx.wav' : 'bloom-sfx.wav')), manifest.actions, studio);
}
