import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { test } from 'node:test';

const output = new URL('../../dist/browser/', import.meta.url);

test('production entry, OAuth callback and offline assets share the root deployment path', async () => {
    const index = await readFile(new URL('index.html', output), 'utf8');
    assert.match(index, /<base href="\/">/);
    const manifest = JSON.parse(await readFile(new URL('ngsw.json', output), 'utf8'));
    assert.equal(manifest.index, '/index.html');
    const files = manifest.assetGroups.flatMap((group) => group.urls);
    assert.ok(files.includes('/assets/callback.html'));
    assert.ok(files.some((path) => /^\/worker-.*\.js$/.test(path)));
    for (const path of [...files, '/ngsw-worker.js']) {
        await access(new URL(path.slice(1), output));
    }
});

test('production JavaScript has React and no Angular runtime or Zone.js', async () => {
    const stats = JSON.parse(await readFile(new URL('../stats.json', output), 'utf8'));
    const bundled = Object.entries(stats.outputs)
        .filter(([name]) => name.endsWith('.js'))
        .flatMap(([, chunk]) => Object.keys(chunk.inputs));
    assert.ok(
        bundled.some((input) => input.includes('/react-dom/')),
        'missing React DOM',
    );
    assert.deepEqual(
        bundled.filter((input) => /(?:^|\/)node_modules\/(?:@angular\/|zone\.js\/)/.test(input)),
        [],
    );
    const worker = await readFile(new URL('ngsw-worker.js', output), 'utf8');
    const template = await readFile(new URL('../../src/browser/offline-worker.js', import.meta.url), 'utf8');
    const manifest = await readFile(new URL('ngsw.json', output), 'utf8');
    assert.equal(
        worker,
        template.replace('__ASSET_MANIFEST__', () => manifest),
    );
});
