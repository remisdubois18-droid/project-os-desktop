import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const source = new URL('../../scripts/dist-win.mjs', import.meta.url);
register(new URL('./package-gate-loader.mjs', import.meta.url), { data: { orchestrator: source.href } });
const { distWin, UNPACKED } = await import(source.href);
const setup = 'release/Project-OS-Setup-0.8.0.exe';
const map = setup + '.blockmap';

// Only temporary files made by this test are removed. Build/inspection outcomes are
// injected through the module's existing effect boundary; these are not real EXEs.
function scene(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pos-installer-test-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const calls = [], messages = [], deleted = [], envs = [];
  let builderStarted = false;
  const write = (p, value) => { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), value); };
  const sentinel = 'release/Project-OS-Setup-0.7.9.exe';
  write(sentinel, 'PRIOR_APPROVED_VERSION');
  write('user-data/meeting.wav', 'USER_DATA_SENTINEL');
  write(UNPACKED + '/old.txt', 'STALE');
  write(setup, 'STALE_SETUP'); write(map, 'STALE_MAP');
  const effects = {
    run(cmd, args, env) {
      calls.push([cmd, ...args].join(' '));
      if (args.includes('scripts/build.mjs')) {
        if (options.buildThrows) throw new Error('SENSITIVE_BUILD_DETAIL');
        return options.build ?? { status: 0 };
      }
      if (args.includes('electron-builder')) {
        builderStarted = true; envs.push(env);
        assert.equal(existsSync(join(root, UNPACKED)), false);
        assert.equal(existsSync(join(root, setup)), false);
        assert.equal(existsSync(join(root, map)), false);
        write(UNPACKED + '/resources/app.asar', 'SYNTHETIC_NOT_ASAR');
        write(setup, 'UNINSPECTED_NOT_EXE'); write(map, 'UNINSPECTED_NOT_BLOCKMAP');
        if (options.builderThrows === 'native-argument') return spawnSync(process.execPath, [], { timeout: NaN });
        if (options.builderThrows) throw new Error('SENSITIVE_BUILDER_DETAIL');
        return Object.hasOwn(options, 'builder') ? options.builder : { status: 0 };
      }
      if (args.includes('scripts/check-package.mjs')) {
        if (options.inspectionThrows) throw new Error('SENSITIVE_INSPECTOR_DETAIL');
        return Object.hasOwn(options, 'inspection') ? options.inspection : { status: 0 };
      }
      throw new Error('UNEXPECTED_COMMAND');
    },
    probe(cmd, args) {
      calls.push([cmd, ...args].join(' '));
      if (options.probeThrows) throw new Error('SENSITIVE_PROBE_DETAIL');
      return options.probe ?? { status: 0 };
    },
    rm(p, flags) {
      deleted.push(p);
      if (options.rmFailure?.(p, builderStarted)) throw Object.assign(new Error('SENSITIVE_FS_DETAIL'), { code: 'EACCES' });
      return rmSync(join(root, p), flags);
    },
    readFile: () => options.metadata ?? JSON.stringify({ version: '0.8.0' }),
    error: (s) => messages.push(s),
    platform: options.platform ?? 'win32', env: options.env ?? { PRESERVE: 'yes' },
  };
  const execute = () => distWin(effects);
  const preserved = () => {
    assert.equal(readFileSync(join(root, sentinel), 'utf8'), 'PRIOR_APPROVED_VERSION');
    assert.equal(readFileSync(join(root, 'user-data/meeting.wav'), 'utf8'), 'USER_DATA_SENTINEL');
    assert.ok(!messages.some(s => s.includes('SENSITIVE_')));
  };
  const clean = () => { assert.equal(existsSync(join(root, setup)), false); assert.equal(existsSync(join(root, map)), false); preserved(); };
  return { root, execute, effects, calls, deleted, messages, clean, preserved, envs };
}

for (const [platform, env, expected] of [
  ['win32', { PRESERVE: 'yes' }, 'npx electron-builder'],
  ['linux', { PRESERVE: 'yes' }, 'xvfb-run -a npx electron-builder'],
  ['linux', { DISPLAY: ':42' }, 'npx electron-builder'],
]) test(`accepted result and historic command ordering: ${platform} ${env.DISPLAY ?? 'no-display'}`, t => {
  const s = scene(t, { platform, env }); assert.equal(s.execute(), 0);
  assert.equal(s.calls[0], 'node scripts/build.mjs');
  assert.ok(s.calls.some(c => c.startsWith(expected)));
  assert.equal(s.calls.at(-1), 'node scripts/check-package.mjs release/win-unpacked');
  assert.equal(readFileSync(join(s.root, setup), 'utf8'), 'UNINSPECTED_NOT_EXE');
  assert.deepEqual(s.effects.env, env); s.preserved();
});
test('build failure keeps prior artifacts, does not inspect or delete', t => {
  const s = scene(t, { build: { status: 7 } }); assert.equal(s.execute(), 7);
  assert.equal(s.calls.length, 1); assert.deepEqual(s.deleted, []); s.preserved();
});
for (const point of ['builder', 'inspection']) for (const status of [1, 7, null]) {
  test(`${point} status ${status}: purge current artifacts only`, t => {
    const s = scene(t, { [point]: { status } }); assert.equal(s.execute(), status ?? 1); s.clean();
    if (point === 'builder') assert.ok(!s.calls.some(c => c.includes('check-package')));
  });
}
for (const key of ['builderThrows', 'inspectionThrows']) test(`${key}: exception cannot leave an uninspected installer`, t => {
  const s = scene(t, { [key]: true }); assert.equal(s.execute(), 1); s.clean();
  assert.ok(s.messages.some(m => /exception|interrompue/.test(m)));
});
test('real spawnSync argument exception is closed and current artifacts removed', t => {
  const s = scene(t, { builderThrows: 'native-argument' }); assert.equal(s.execute(), 1); s.clean();
});
test('a locked installer does not prevent attempting blockmap cleanup or claim removal', t => {
  const s = scene(t, { inspection: { status: 8 }, rmFailure: (p, started) => started && p === setup });
  assert.equal(s.execute(), 1);
  assert.equal(existsSync(join(s.root, setup)), true); assert.equal(existsSync(join(s.root, map)), false);
  assert.deepEqual(s.deleted.slice(-2), [setup, map]);
  assert.ok(s.messages.some(m => /nettoyage incomplet/i.test(m)));
  assert.ok(!s.messages.some(m => /Installateur retiré/.test(m))); s.preserved();
});
test('initial cleanup failure prevents builder but tries both current artifacts', t => {
  const s = scene(t, { rmFailure: p => p === setup }); assert.equal(s.execute(), 1);
  assert.ok(!s.calls.some(c => c.includes('electron-builder')));
  assert.equal(existsSync(join(s.root, map)), false); s.preserved();
});
test('locked unpacked directory also invalidates stale setup and blockmap', t => {
  const s = scene(t, { rmFailure: p => p === UNPACKED }); assert.equal(s.execute(), 1);
  assert.ok(!s.calls.some(c => c.includes('electron-builder'))); s.clean();
});
for (const metadata of ['{}', '{"version":42}', '{"version":null}', '{bad json', '{"version":"../../user-data/meeting.wav"}', '{"version":"0.8.0\u005cnx"}', '{"version":"0.8.0/other"}', '{"version":"0.8.0 "}']) {
  test(`invalid metadata refused before deletion: ${JSON.stringify(metadata)}`, t => {
    const s = scene(t, { metadata }); assert.equal(s.execute(), 1);
    assert.deepEqual(s.deleted, []); assert.equal(s.calls.length, 1); s.preserved();
  });
}
for (const point of ['builder', 'inspection']) for (const value of [undefined, { status: 0, error: new Error('SENSITIVE_RUNNER_DETAIL') }, { status: 0, signal: 'SIGTERM' }]) {
  test(`${point} malformed/error/signal result cannot be accepted: ${String(value?.signal ?? value?.status)}`, t => {
    const s = scene(t, { [point]: value }); assert.equal(s.execute(), 1); s.clean();
  });
}
test('build exception does not delete old data or begin packaging', t => {
  const s = scene(t, { buildThrows: true }); assert.equal(s.execute(), 1); assert.deepEqual(s.deleted, []); s.preserved();
});
test('probe exception returns failure without starting builder', t => {
  const s = scene(t, { platform: 'linux', probeThrows: true }); assert.equal(s.execute(), 1); s.clean();
});
test('missing Wine keeps failure and no new packaging', t => {
  const s = scene(t, { platform: 'linux', probe: { status: null } }); assert.equal(s.execute(), 1); s.clean();
});
