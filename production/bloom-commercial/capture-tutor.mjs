import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { here, launch, serve } from './runtime.mjs';
import { installFixture, tutorQuestion, tutorReply } from './fixture.mjs';

if (!process.argv[2]) throw new Error('Provide the isolated Expo export directory.');
const app = await serve(resolve(process.argv[2]), { fallback: 'index.html' });
const browser = await launch();
const manifestFile = join(here, 'assets.json');
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));

try {
  const width = 570;
  const left = 34;
  const cropWidth = width - left * 2;
  const page = await browser.newPage({ viewport: { width, height: 1080 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await installFixture(page.context(), app.url, { tutor: true });
  await page.goto(app.url + '/apps/study/tutor');
  const field = page.getByPlaceholder('Ask for an explanation or an example');
  const send = page.getByRole('button', { name: 'Ask the Study tutor' });
  await field.waitFor({ timeout: 12000 });
  await page.evaluate(() => document.fonts.ready);
  await field.fill(tutorQuestion);
  const inputBox = await field.boundingBox();
  const buttonBox = await send.boundingBox();
  if (!inputBox || !buttonBox) throw new Error('Tutor input is outside the capture.');
  const top = Math.floor(inputBox.y) - 43;
  const region = { x: left, y: top, width: cropWidth, height: Math.ceil(buttonBox.y + buttonBox.height - top + 23) };
  await page.screenshot({ path: join(here, 'assets/tutorQuestion.png'), clip: region, animations: 'disabled' });
  await send.click();
  const answer = page.getByText(tutorReply, { exact: true });
  await answer.waitFor({ timeout: 7000 });
  await answer.scrollIntoViewIfNeeded();
  const bounds = await answer.boundingBox();
  if (!bounds) throw new Error('Tutor answer is outside the capture.');
  const reply = { x: left, y: Math.floor(bounds.y) - 38, width: cropWidth, height: Math.ceil(bounds.height + 66) };
  await page.screenshot({ path: join(here, 'assets/tutorAnswer.png'), clip: reply, animations: 'disabled' });
  const source = 'Real Bloom Study Tutor UI on the isolated Expo export';
  manifest.images.tutorQuestion = { file: 'assets/tutorQuestion.png', source, notes: 'Synthetic Personal Mode question typed into the actual Study Tutor.' };
  manifest.images.tutorAnswer = { file: 'assets/tutorAnswer.png', source, notes: 'Illustrative reply returned by the local fixture after the real Ask control was clicked.' };
  manifest.tutor = { question: tutorQuestion, x: (buttonBox.x + buttonBox.width / 2 - region.x) / region.width,
    y: (buttonBox.y + buttonBox.height / 2 - region.y) / region.width };
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log('Captured a real Study Tutor interaction with a local example response.');
} finally {
  await browser.close();
  app.close();
}
