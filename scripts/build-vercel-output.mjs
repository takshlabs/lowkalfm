import { cp, mkdir, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createStaticRoutes } from './vercel-static-routes.mjs';

const source = 'dist/client';
const output = '.vercel/output';
const { compatibilityId } = JSON.parse(await readFile(join(source, 'lowkal-rsc-compatibility.json'), 'utf8'));
async function collect(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(entry => entry.isDirectory()
    ? collect(join(directory, entry.name), `${prefix}${entry.name}/`)
    : [`${prefix}${entry.name}`]));
  return files.flat();
}
const files = await collect(source);
if (!files.includes('listen.rsc') || !files.includes('listen/archive.rsc')) throw new Error('Static Soundroom payloads are missing');
for (const file of ['sw.js', 'manifest.webmanifest', 'offline.html', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png']) {
  if (!files.includes(file)) throw new Error(`Required PWA output is missing: ${file}`);
}
await mkdir(output, { recursive: true });
await rm(join(output, 'static'), { recursive: true, force: true });
await cp(source, join(output, 'static'), { recursive: true });
await writeFile(join(output, 'config.json'), JSON.stringify({ version: 3, routes: createStaticRoutes(files, compatibilityId) }, null, 2));
console.log('Vercel static output includes RSC routing and build compatibility headers.');

const chatFunction = join(output, 'functions/api/chat.func');
await mkdir(chatFunction, { recursive: true });
await cp('server/chat', chatFunction, { recursive: true });
await writeFile(join(chatFunction, '.vc-config.json'), JSON.stringify({
  runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 30
}));
