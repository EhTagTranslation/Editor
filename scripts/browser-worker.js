import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../dist/browser/', import.meta.url));
const worker = 'ngsw-worker.js'; // Keep the registration URL stable for existing installs.
const source = await readFile(new URL('../src/browser/offline-worker.js', import.meta.url), 'utf8');
const files = (await readdir(output, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(output.length).split(sep).join('/'))
    .filter((path) => !path.startsWith('.') && !path.endsWith('.map') && path !== worker)
    .sort();
const hash = createHash('sha256').update(source);
for (const path of files) {
    hash.update(path + '\0').update(
        createHash('sha256')
            .update(await readFile(join(output, path)))
            .digest(),
    );
}
const manifest = JSON.stringify({
    version: hash.digest('hex'),
    index: '/index.html',
    assets: files.map((path) => '/' + path),
});
await writeFile(
    join(output, worker),
    source.replace('__ASSET_MANIFEST__', () => manifest),
);
