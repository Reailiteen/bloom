import { Buffer } from 'node:buffer';
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { here, root, launch, serve } from './runtime.mjs';
import { duration, shots } from './edit.mjs';
import { makeSound } from './sound.mjs';
const manifest = JSON.parse(await readFile(new URL('./assets.json', import.meta.url), 'utf8'));

const options = process.argv.slice(2);
const value = key => options.includes(key) ? options[options.indexOf(key) + 1] : undefined;
const studio = options.includes('--studio');
const output = resolve(value('--output') || join(root, studio ? 'bloom-commercial-studio.mp4' : 'bloom-commercial.mp4'));
const preview = value('--stills');
const pages = Number(value('--workers') || 2);
const benchmarkOnly = options.includes('--benchmark');
const requestedFps = Number(value('--fps') || 0);
if (!Number.isInteger(pages) || pages < 1 || pages > 4) throw new Error('Use 1–4 render workers.');
if (![0, 30, 60].includes(requestedFps)) throw new Error('Supported frame rates are 30 and 60.');
const file = join(dirname(output), '.bloom-commercial-render-' + process.pid + '.mp4');

const [browser, site] = await Promise.all([launch(), serve(here)]);
const work = await mkdtemp(join(tmpdir(), 'bloom-spot-render-'));
try {
  const workers = await Promise.all(Array.from({ length: pages }, async () => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', error => console.error(error.message));
    await page.goto(site.url + '/composition.html' + (studio ? '?studio' : ''));
    await page.waitForFunction(() => window.bloomReady, { timeout: 12000 });
    return page;
  }));

  if (preview) {
    await mkdir(preview, { recursive: true });
    const times = [0.32, 0.95, 1.65, 3.3, 5.65, 8.4, 13.5, 17.9, 19.3, 21.9, 22.54, 23.3, 24.6, 25.9, 27.3, 29.9, 31.3, 38, 44.1, 46.6, 49.2, 51, 52.2, 54.8];
    await Promise.all(workers.map(async (page, i) => {
      for (const time of times.filter((_, j) => j % pages === i)) {
        const [base] = await page.evaluate(t => window.renderFrames([t], 'image/png'), time);
        await writeFile(join(preview, time.toFixed(2) + '.png'), Buffer.from(base, 'base64'));
      }
    }));
  } else {
    const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
    const useHardware = process.platform === 'darwin' && encoders.includes('h264_videotoolbox');
    const h264 = useHardware
      ? ['-c:v', 'h264_videotoolbox', '-b:v', '18M', '-maxrate', '25M', '-bufsize', '36M', '-profile:v', 'high']
      : ['-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast'];
    const commonVideo = [...h264, '-g', '120', '-pix_fmt', 'yuv420p',
      '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];

    const batchSize = 8;
    async function encode(times, fps, soundFile) {
      const inputs = ['-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0'];
      if (soundFile) inputs.push('-i', soundFile);
      const destination = soundFile
        ? ['-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-y', file]
        : ['-an', '-f', 'null', '-'];
      const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...inputs, ...commonVideo, ...destination],
        { stdio: ['pipe', 'ignore', 'inherit'] });
      const encResult = once(ffmpeg, 'close');
      ffmpeg.stdin.on('error', error => { if (error.code !== 'EPIPE') console.error(error.message); });
      const started = performance.now();
      try {
        for (let i = 0; i < times.length; i += batchSize * pages) {
          const group = times.slice(i, i + batchSize * pages);
          const batches = await Promise.all(workers.map((page, j) => {
            const frames = group.slice(j * batchSize, (j + 1) * batchSize);
            return frames.length ? page.evaluate(t => window.renderFrames(t), frames) : [];
          }));
          if (ffmpeg.stdin.destroyed) throw new Error('FFmpeg stopped before the last frame.');
          const chunk = Buffer.concat(batches.flat().map(frame => Buffer.from(frame, 'base64')));
          await new Promise((resolve, reject) => ffmpeg.stdin.write(chunk, error => error ? reject(error) : resolve()));
          if (soundFile && i % (batchSize * pages * 25) === 0) {
            console.log(`Rendered ${i + group.length}/${times.length} frames`);
          }
        }
        ffmpeg.stdin.end();
        const [code] = await encResult;
        if (code !== 0) throw new Error(`FFmpeg exited with code ${code}.`);
        return times.length / ((performance.now() - started) / 1000);
      } catch (error) {
        ffmpeg.kill();
        await encResult.catch(() => {});
        throw error;
      }
    }

    const benchmarkTimes = shots.flatMap(shot => Array.from({ length: 24 }, (_, i) => shot.start + .45 + i / 12));
    const benchmark = await encode(benchmarkTimes, 60);
    const fps = requestedFps || (benchmark >= 30 ? 60 : 30);
    console.log(`Benchmark: ${benchmark.toFixed(1)} rendered and encoded frames/s. Selected ${fps} FPS.`);
    if (!benchmarkOnly) {
      const soundFile = join(work, 'sound.wav');
      await makeSound(soundFile, manifest.actions, studio);
      const throughput = await encode(Array.from({ length: duration * fps }, (_, i) => i / fps), fps, soundFile);
      await rename(file, output);
      console.log(`Exported ${output} at ${throughput.toFixed(1)} frames/s.`);
    }
  }
} finally {
  await browser.close();
  site.close();
  await rm(work, { recursive: true, force: true });
  await rm(file, { force: true });
}
