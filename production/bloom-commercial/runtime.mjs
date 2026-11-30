import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = fileURLToPath(new URL('.', import.meta.url));
export const root = resolve(here, '../..');

export async function launch() {
  const require = createRequire(import.meta.url);
  const cache = join(homedir(), '.npm', '_npx');
  const entries = await readdir(cache).catch(() => []);
  const candidates = [
    process.env.BLOOM_PLAYWRIGHT_PATH,
    'playwright',
    ...entries.map(entry => join(cache, entry, 'node_modules', 'playwright')),
  ];
  for (const candidate of candidates.filter(Boolean)) {
    let resolved;
    try { resolved = require.resolve(candidate); } catch { continue; }
    const { chromium } = require(resolved);
    return chromium.launch({ headless: true, executablePath: process.env.BLOOM_CHROMIUM_PATH });
  }
  throw new Error('Provide cached Playwright via BLOOM_PLAYWRIGHT_PATH or install playwright locally.');
}

const types = {
  '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

export async function serve(directory, { fallback, port = 0 } = {}) {
  const base = resolve(directory);
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      let file = resolve(base, '.' + path);
      if (!file.startsWith(base + sep) && file !== base) {
        response.writeHead(403).end();
        return;
      }
      let info = await stat(file).catch(() => null);
      if (info?.isDirectory()) {
        file = join(file, 'index.html');
        info = await stat(file).catch(() => null);
      }
      if (!info?.isFile() && fallback && !extname(path)) {
        file = join(base, fallback);
        info = await stat(file).catch(() => null);
      }
      if (!info?.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
      createReadStream(file).pipe(response);
    } catch {
      response.writeHead(400).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
