import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { open } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { root } from './runtime.mjs';
import { duration } from './edit.mjs';

const videoFile = resolve(process.argv[2] || join(root, 'bloom-commercial.mp4'));
const fps = process.argv[3] && Number(process.argv[3]);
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
