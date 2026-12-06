import { readFile, writeFile } from 'node:fs/promises';
const output = new URL('../dist/browser/', import.meta.url);
const manifest = await readFile(new URL('ngsw.json', output), 'utf8');
const source = await readFile(new URL('../src/browser/offline-worker.js', import.meta.url), 'utf8');
await writeFile(
    new URL('ngsw-worker.js', output),
    source.replace('__ASSET_MANIFEST__', () => manifest),
);
