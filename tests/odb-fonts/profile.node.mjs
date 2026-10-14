/** Regression tests for test-fixture selection. No product, database, Electron or bwrap runs here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { makeTree, loadRuntime, installationRuntimeArguments, systemFonts } from './fixture-loader.mjs';

const fontSource = (runtime) => runtime.mounts.find((mount) => mount.slot === 'fonts').sourceRealPath;
const plain = (value) => JSON.parse(JSON.stringify(value));
async function fixture(t, options) {
  const tree = makeTree(); t.after(tree.cleanup);
  return { tree, loaded: await loadRuntime(tree, options) };
}

test('default data profile retains the prepared fonts, not the host collection', async (t) => {
  const { tree, loaded } = await fixture(t);
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config())), fs.realpathSync(tree.fonts));
});
test('explicit data profile equals the backward-compatible default', async (t) => {
  const { loaded } = await fixture(t);
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config(), 'data')),
    fontSource(await loaded.namespace.runtimeForTest(loaded.config())));
});
test('desktop profile selects the system font directory even when prepared fonts exist', async (t) => {
  const { loaded } = await fixture(t);
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config(), 'desktop')), fs.realpathSync(systemFonts));
});
test('desktop then data does not retain desktop state', async (t) => {
  const { tree, loaded } = await fixture(t);
  await loaded.namespace.runtimeForTest(loaded.config(), 'desktop');
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config())), fs.realpathSync(tree.fonts));
});
test('interleaved calls keep their own font profile', async (t) => {
  const { tree, loaded } = await fixture(t);
  const profiles = ['data', 'desktop', 'data', 'desktop', 'data'];
  const results = await Promise.all(profiles.map((profile) => loaded.namespace.runtimeForTest(loaded.config(), profile)));
  results.forEach((runtime, index) => assert.equal(fontSource(runtime),
    fs.realpathSync(profiles[index] === 'desktop' ? systemFonts : tree.fonts)));
});
test('readerForTest keeps the data default for backend-only requests', async (t) => {
  const { tree, loaded } = await fixture(t);
  const options = loaded.namespace.readerForTest();
  assert.equal(options.platform, 'linux');
  assert.equal(fontSource(await options.runtime(loaded.config())), fs.realpathSync(tree.fonts));
});
test('undefined profile keeps the data default', async (t) => {
  const { tree, loaded } = await fixture(t);
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config(), undefined)), fs.realpathSync(tree.fonts));
});
for (const [name, profile] of [['empty', ''], ['case', 'Desktop'], ['unknown', 'fast'], ['null', null],
  ['boolean', true], ['object', {}], ['array', ['desktop']], ['number', 1]]) {
  test(`invalid profile ${name} fails before private configuration is created`, async (t) => {
    const { loaded } = await fixture(t);
    const configuration = loaded.config();
    await assert.rejects(loaded.namespace.runtimeForTest(configuration, profile), /font profile/);
    assert.equal(fs.existsSync(configuration), false);
    assert.equal(loaded.calls.some((call) => call.operation === 'privateConfiguration'), false);
  });
}
test('missing prepared runtime remains an error in data mode', async (t) => {
  const { loaded } = await fixture(t, { prepared: '/does-not-exist-projectos-odb-fixture' });
  await assert.rejects(loaded.namespace.runtimeForTest(loaded.config()), /runtime is missing/);
});
test('desktop does not bypass the explicit prepared runtime requirement', async (t) => {
  const { loaded } = await fixture(t, { prepared: '' });
  await assert.rejects(loaded.namespace.runtimeForTest(loaded.config(), 'desktop'), /runtime is missing/);
});
test('data fallback to host when the prepared font directory is absent remains unchanged', async (t) => {
  const { tree, loaded } = await fixture(t);
  fs.rmSync(tree.fonts, { recursive: true });
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config())), fs.realpathSync(systemFonts));
});
test('unavailable host fonts do not break the prepared data profile', async (t) => {
  const { tree, loaded } = await fixture(t, { missingSystemFonts: true });
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config())), fs.realpathSync(tree.fonts));
});
test('unavailable host fonts are not silently replaced in desktop mode', async (t) => {
  const { loaded } = await fixture(t, { missingSystemFonts: true });
  await assert.rejects(loaded.namespace.runtimeForTest(loaded.config(), 'desktop'), { code: 'ENOENT' });
});
test('prepared symlink source is still resolved before returning the mount', async (t) => {
  const { tree, loaded } = await fixture(t);
  const moved = join(tree.root, 'prepared-fonts-real');
  fs.renameSync(tree.fonts, moved); fs.symlinkSync(moved, tree.fonts);
  assert.equal(fontSource(await loaded.namespace.runtimeForTest(loaded.config())), fs.realpathSync(moved));
});
test('font selection does not read or write font bytes', async (t) => {
  const { tree, loaded } = await fixture(t);
  await loaded.namespace.runtimeForTest(loaded.config(), 'data');
  await loaded.namespace.runtimeForTest(loaded.config(), 'desktop');
  const contentCalls = loaded.calls.filter((call) => ['readFileSync', 'writeFileSync', 'unlinkSync'].includes(call.operation));
  assert.equal(contentCalls.some((call) => call.path.startsWith(tree.fonts) || call.path.startsWith(systemFonts)), false);
});
test('all non-font mounts remain identical for both profiles', async (t) => {
  const { loaded } = await fixture(t);
  const configuration = loaded.config();
  const data = await loaded.namespace.runtimeForTest(configuration, 'data');
  const desktop = await loaded.namespace.runtimeForTest(configuration, 'desktop');
  assert.deepEqual(plain(data.mounts.filter((m) => m.slot !== 'fonts')), plain(desktop.mounts.filter((m) => m.slot !== 'fonts')));
  assert.deepEqual(plain(data.mounts.map(({ slot, kind }) => ({ slot, kind }))),
    loaded.slotDefinitions.map(({ slot, kind }) => ({ slot, kind })));
});
test('runtime identity and mandatory isolation configuration are not changed by the profile', async (t) => {
  const { loaded } = await fixture(t);
  const data = await loaded.namespace.runtimeForTest(loaded.config());
  const desktop = await loaded.namespace.runtimeForTest(loaded.config(), 'desktop');
  for (const key of ['platform', 'architecture', 'profile', 'bwrapPath', 'bwrapVersion', 'runtimeFingerprint'])
    assert.equal(data[key], desktop[key]);
  assert.equal(desktop.bwrapPath, '/usr/bin/bwrap');
  assert.equal(desktop.runtimeFingerprint, '0'.repeat(64)); // synthetic, not a qualified product fingerprint
});
test('Firebird private settings keep their authored bytes and restrictive mode', async (t) => {
  const { tree, loaded } = await fixture(t);
  const configuration = loaded.config();
  await loaded.namespace.runtimeForTest(configuration, 'desktop');
  for (const name of ['plugins.conf', 'fbintl.conf']) {
    const file = join(configuration, 'firebird', name);
    assert.deepEqual(fs.readFileSync(file), fs.readFileSync(join(tree.firebird, name)));
    assert.equal(fs.statSync(file).mode & 0o777, 0o400);
  }
});
test('repeated data requests do not resolve the full host font collection', async (t) => {
  const { loaded } = await fixture(t);
  for (let index = 0; index < 12; index++) await loaded.namespace.runtimeForTest(loaded.config());
  assert.equal(loaded.calls.filter((call) => call.operation === 'realpathSync' && call.path === systemFonts).length, 0);
});
for (const unavailable of [false, true]) {
  test(`Electron installation requests the desktop profile (inner bwrap absent=${unavailable})`, async () => {
    const args = await installationRuntimeArguments('/synthetic-installation', unavailable);
    assert.deepEqual(args, ['/synthetic-installation/configuration', 'desktop']);
  });
}
