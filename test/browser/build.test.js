import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { test } from 'node:test';

const output = new URL('../../dist/browser/', import.meta.url);
const read = (path) => readFile(new URL(path, output), 'utf8');

test('Vite preserves the root entry, OAuth callback and browser worker paths', async () => {
    const index = await read('index.html');
    assert.match(index, /<base href="\/"\s*\/?>/);
    const { 'index.html': entry } = JSON.parse(await read('.vite/manifest.json'));
    assert.ok(entry.isEntry);
    assert.ok(index.includes('/' + entry.file));
    assert.ok(entry.css.length > 0);
    const [worker, callback] = await Promise.all([read('ngsw-worker.js'), read('assets/callback.html')]);
    assert.match(callback, /opener\.postMessage/);
    const embedded = worker.match(/^const manifest = (.+);$/m);
    assert.ok(embedded, 'offline worker must embed its own manifest');
    const manifest = JSON.parse(embedded[1]);
    assert.match(manifest.version, /^[0-9a-f]{64}$/);
    assert.equal(manifest.index, '/index.html');
    for (const asset of [
        'index.html',
        'assets/callback.html',
        'assets/loading.gif',
        'favicon.svg',
        'favicon.ico',
        entry.file,
        ...entry.css,
    ]) {
        assert.ok(manifest.assets.includes('/' + asset), 'offline asset missing: ' + asset);
    }
    const database = manifest.assets.find((path) => /^\/assets\/database\.worker-.+\.js$/.test(path));
    assert.ok(database, 'must ship a standalone database web worker');
    for (const path of manifest.assets) await access(new URL(path.slice(1), output));

    const js = await read(entry.file);
    assert.match(js, /react\.element|react\.transitional\.element/);
    assert.ok(js.includes(database));
    for (const asset of [js, await read(database.slice(1))]) {
        assert.doesNotMatch(asset, /@angular\/|ZoneAwarePromise|ipb_pass_hash|EH_COOKIE/);
    }
    const template = await readFile(new URL('../../src/browser/offline-worker.js', import.meta.url), 'utf8');
    assert.equal(
        worker,
        template.replace('__ASSET_MANIFEST__', () => embedded[1]),
    );
});
