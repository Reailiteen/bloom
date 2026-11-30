import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { here, root, launch, serve } from './runtime.mjs';
import { installFixture } from './fixture.mjs';

const args = process.argv.slice(2);
const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const expo = option('--expo');
const siteAddress = option('--site');
const only = option('--only');
const diagnostics = args.includes('--diagnose');
const destination = join(here, 'assets');
const asset = file => join(destination, file);
const reviewDir = '.design/bloom-superapp-redesign/screenshots';
const reviewed = name => `${reviewDir}/review-${name}-mobile-iphone17pro.png`;
const manifestFile = join(here, 'assets.json');
const manifest = await readFile(manifestFile, 'utf8').then(JSON.parse).catch(() => ({
  images: {
    mark: { file: 'assets/mark.png', source: 'assets/images/bloom-v3-assets/bloom-logo-trimmed.png' },
  },
  actions: {},
  site: {},
}));
await mkdir(destination, { recursive: true });

function record(id, file, source, extra) {
  manifest.images[id] = { file: 'assets/' + file, source, ...extra };
}
function crop(id, source, filter, extra) {
  const file = id + '.png';
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', join(root, source),
    '-vf', filter, '-frames:v', '1', '-update', '1', asset(file)]);
  record(id, file, source, extra);
}
if (!only || only === 'reviewed') {
  crop('focus', reviewed('focus'), 'crop=1206:2184:0:157', { notes: 'iPhone simulator. Focus blocking is off.' });
  crop('home', reviewed('home'), 'crop=1206:2288:0:155', { notes: 'iPhone simulator. Reviewed Personal Mode, 0 min available.' });
}
if (siteAddress || expo) {
  const browser = await launch();
  try {
    if (siteAddress) {
      const site = new URL(siteAddress);
      if (site.origin !== siteAddress.replace(/\/$/, '') || !['127.0.0.1', 'localhost'].includes(site.hostname)) {
        throw new Error('Use the loopback origin of the local website production server.');
      }
      const page = await browser.newPage({ viewport: { width: 1600, height: 940 }, reducedMotion: 'reduce' });
      await page.route('**/*', route => new URL(route.request().url()).origin === site.origin ? route.continue() : route.abort());
      const response = await page.goto(site.href, { waitUntil: 'networkidle' });
      if (response?.status() !== 200) throw new Error('Website production server did not return HTTP 200.');
      await page.locator('#home-title').waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.querySelectorAll('.home-hero img, .home-problem img')].map(image => image.decode()));
      });
      const bounds = await page.locator('.home-problem').boundingBox();
      const scroll = Math.round(bounds.y - 38);
      const full = await page.screenshot({ fullPage: true, animations: 'disabled' });
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-i', 'pipe:0',
        '-vf', `crop=1600:${scroll + 854}:0:0`, '-frames:v', '1', '-update', '1', asset('site.png')], { input: full });
      record('site', 'site.png', 'website/ production build served with next start', { notes: 'Hero and first following section. Canvas pans down the capture.' });
      manifest.site.scroll = scroll;
      console.log('Captured local production homepage and first section.');
      await page.close();
    }
    if (expo) {
      const app = await serve(resolve(expo), { fallback: 'index.html' });
      try {
        const source = 'Current Expo web export with an isolated Personal Mode fixture';
        const wide = await browser.newContext({ viewport: { width: 1440, height: 778 }, reducedMotion: 'reduce' });
        await installFixture(wide, app.url);
        const widePage = await wide.newPage();
        if (diagnostics) widePage.on('pageerror', error => console.log('App page error:', error.message));
        await widePage.goto(app.url);
        await widePage.getByText('A more balanced day.', { exact: true }).first().waitFor({ timeout: diagnostics ? 3000 : 12000 }).catch(error => { if (!diagnostics) throw error; });
        await settle(widePage);
        if (diagnostics) console.log('wide', (await widePage.locator('body').innerText()).split('\n').filter(Boolean).slice(0, 38).join(' | '));
        await widePage.screenshot({ path: asset('wide.png'), animations: 'disabled' });
        record('wide', 'wide.png', source, { notes: 'Wide layout fallback. No native macOS enforcement shown.' });
        await wide.close();
        const mobile = await browser.newContext({ viewport: { width: 430, height: 935 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
        await installFixture(mobile, app.url);
        const mobilePage = await mobile.newPage();
        await mobilePage.goto(app.url);
        await mobilePage.getByText('A more balanced day.', { exact: true }).waitFor({ timeout: 12000 });
        await settle(mobilePage);
        await mobilePage.screenshot({ path: asset('mobile.png'), animations: 'disabled' });
        record('mobile', 'mobile.png', source, { notes: 'Mobile-width Expo layout with the same synthetic balance as wide.' });
        await mobile.close();

        const paths = {
          exercise: { path: '/exercise', control: 'Plans', next: 'Morning mobility' },
          study: { path: '/study', control: 'Courses', next: 'Add course' },
          read: { path: '/read', control: 'Library', next: 'My Library' },
          tasks: { path: '/tasks', control: 'Today', next: 'Plan next week' },
        };
        const context = await browser.newContext({ viewport: { width: 820, height: 740 }, reducedMotion: 'reduce' });
        await installFixture(context, app.url);
        await Promise.all(Object.entries(paths).filter(([id]) => !only || only === id).map(async ([id, shot]) => {
          const page = await context.newPage();
          try {
            await page.goto(app.url + shot.path);
            await page.getByText(shot.control, { exact: true }).first().waitFor({ timeout: 14000 }).catch(error => {
              if (!diagnostics) throw error;
            });
            await settle(page);
            if (diagnostics) {
              console.log(id, (await page.locator('body').innerText()).split('\n').filter(Boolean).slice(0, 36).join(' | '));
              await page.screenshot({ path: `/tmp/bloom-spot-${id}.png` });
              return;
            }
            const control = page.getByText(shot.control, { exact: true }).first();
            await control.scrollIntoViewIfNeeded();
            await settle(page);
            const hit = await control.boundingBox();
            if (!hit || hit.y > 660 || hit.y < 0) throw new Error('Pillar control is outside the shot.');
            await page.screenshot({ path: asset(id + '.png'), animations: 'disabled' });
            record(id, id + '.png', source);
            const priorText = await page.locator('body').innerText();
            await control.click();
            await page.getByText(shot.next, { exact: true }).first().waitFor({ timeout: 5000 });
            await settle(page);
            if (priorText === await page.locator('body').innerText()) throw new Error('Click produced no captured state change.');
            const after = id + 'After';
            await page.screenshot({ path: asset(after + '.png'), animations: 'disabled' });
            record(after, after + '.png', source);
            manifest.actions[id] = { after, x: (hit.x + hit.width / 2) / 820, y: (hit.y + hit.height / 2) / 820, control: shot.control };
            console.log(`Captured ${id} → ${shot.control}.`);
          } catch (error) {
            console.log(`${id}: ${error.message.split('\n')[0]}`);
            if (!manifest.images[id] && id !== 'exercise') {
              crop(id, reviewed('apps-' + id), 'crop=1206:790:0:160', { notes: 'Reviewed iPhone header crop. No simulated interaction.' });
            }
          } finally {
            await page.close();
          }
        }));
        await context.close();
      } finally {
        app.close();
      }
    }
  } finally {
    await browser.close();
  }
}
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForTimeout(550);
}
