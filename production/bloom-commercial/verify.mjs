import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { open, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { root } from './runtime.mjs';
import { duration, effects, studioEffects } from './edit.mjs';
import { soundWav } from './sound.mjs';

const args = process.argv.slice(2);
const studio = args.includes('--studio');
const [input, frameRate] = args.filter(arg => arg !== '--studio');
const videoFile = resolve(input || join(root, studio ? 'bloom-commercial-studio.mp4' : 'bloom-commercial.mp4'));
const fps = frameRate && Number(frameRate);
const probe = JSON.parse(execFileSync('ffprobe', [
  '-v', 'error', '-show_format', '-show_streams', '-of', 'json', videoFile,
], { encoding: 'utf8' }));
const [video, audio] = probe.streams;
assert.equal(probe.streams.length, 2);
assert.equal(video.codec_type, 'video');
assert.equal(video.codec_name, 'h264');
assert.deepEqual([video.width, video.height], [1920, 1080]);
assert.ok(['30/1', '60/1'].includes(video.avg_frame_rate), video.avg_frame_rate);
if (fps) assert.equal(video.avg_frame_rate, fps + '/1');
assert.equal(Number(video.nb_frames), duration * parseInt(video.avg_frame_rate, 10));
assert.equal(Number(video.duration), duration);
assert.equal(audio.codec_type, 'audio');
assert.equal(audio.codec_name, 'aac');
assert.equal(Number(audio.duration), duration);
assert.equal(Number(audio.sample_rate), 48000);
assert.equal(audio.channels, 2);
assert.equal(Number(probe.format.duration), duration);

const file = await open(videoFile);
try {
  const header = Buffer.alloc(8);
  let position = 0;
  for (;;) {
    const { bytesRead } = await file.read(header, 0, 8, position);
    assert.equal(bytesRead, 8, 'Missing MP4 metadata atom.');
    const size = header.readUInt32BE(0);
    const name = header.toString('ascii', 4);
    if (name === 'moov') break;
    assert.notEqual(name, 'mdat', 'Expected fast-start metadata before media data.');
    assert.ok(size >= 8, 'Invalid MP4 atom size.');
    position += size;
  }
} finally {
  await file.close();
}

execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-xerror', '-i', videoFile,
  '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-'], { stdio: 'inherit' });
console.log(`Verified ${duration}s, 1920×1080, ${parseInt(video.avg_frame_rate, 10)} FPS, H.264, stereo AAC and fast start. Both streams decoded end to end.`);

const manifest = JSON.parse(await readFile(new URL('./assets.json', import.meta.url), 'utf8'));
const expected = soundWav(manifest.actions, studio).subarray(44);
const decoded = execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-i', videoFile, '-map', '0:a:0',
  '-f', 's16le', '-c:a', 'pcm_s16le', '-'], { maxBuffer: 15_000_000 });
assert.ok(decoded.length >= expected.length, 'Decoded audio is shorter than the cue sheet.');
const cues = studio ? studioEffects : effects;
for (const cue of cues) {
  const start = Math.round(48_000 * cue.time) * 4;
  const end = Math.min(start + 35_200, expected.length);
  let refEnergy = 0, decodedEnergy = 0, dot = 0;
  for (let offset = start; offset + 1 < end; offset += 8) {
    const a = expected.readInt16LE(offset);
    const b = decoded.readInt16LE(offset);
    refEnergy += a * a;
    decodedEnergy += b * b;
    dot += a * b;
  }
  const alignment = dot / Math.sqrt(refEnergy * decodedEnergy);
  assert.ok(alignment >= .80, `Sound cue at ${cue.time}s is missing or shifted (correlation ${alignment.toFixed(3)}).`);
}
console.log(`Verified the timing of all ${cues.length} effects against the shared cue sheet.`);
