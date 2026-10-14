/** Real Fontconfig witness for the fixture's selected directory.
 * This is not an Electron render or an ODB/sandbox qualification.
 * No system font is distributed; a temporary OpenSymbol copy is removed in finally.
 */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { makeTree, loadRuntime } from './fixture-loader.mjs';

const tree = makeTree();
const xml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const characters = [
  { name: 'japanese-day', codepoint: '65e5' },
  { name: 'chinese-test', codepoint: '6d4b' },
  { name: 'grinning-face', codepoint: '1f600' },
];
function command(file, args, env = process.env) {
  return execFileSync(file, args, { encoding: 'utf8', timeout: 30_000, maxBuffer: 8 * 1024 * 1024, env, stdio: ['ignore', 'pipe', 'pipe'] });
}
function inventory(directory) {
  const files = [], links = [];
  function walk(current) {
    for (const name of fs.readdirSync(current).sort()) {
      const path = join(current, name), stat = fs.lstatSync(path);
      // Record link text without following it, as the product inventory does.
      if (stat.isSymbolicLink()) links.push({ path, target: fs.readlinkSync(path) });
      else if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) files.push({ path, bytes: stat.size });
      else throw new Error('Only ordinary font inventory entries are measured');
    }
  }
  walk(directory);
  const bytes = files.reduce((sum, entry) => sum + entry.bytes, 0);
  assert(bytes < 2 * 1024 ** 3, 'Witness corpus exceeded 2 GiB');
  const timings = [];
  let fingerprint;
  for (let round = 0; round < 3; round++) {
    const start = performance.now(), hash = createHash('sha256');
    for (const link of links) hash.update(JSON.stringify([relative(directory, link.path), 'link', link.target]) + '\0');
    for (const entry of files) {
      const name = relative(directory, entry.path);
      assert(!isAbsolute(name) && !name.startsWith('..'));
      hash.update(name); hash.update('\0');
      const fd = fs.openSync(entry.path, 'r'), chunk = Buffer.alloc(1024 * 1024);
      let observed = 0;
      try {
        for (;;) {
          const n = fs.readSync(fd, chunk); if (n === 0) break;
          observed += n; hash.update(chunk.subarray(0, n));
        }
      } finally { fs.closeSync(fd); }
      assert.equal(observed, entry.bytes, 'Font file changed during measurement');
    }
    const current = hash.digest('hex');
    if (fingerprint) assert.equal(current, fingerprint, 'Font inventory changed across measurements');
    fingerprint = current; timings.push(Number((performance.now() - start).toFixed(3)));
  }
  return { files: files.length, symbolicLinksNotFollowed: links.length, bytes, inventorySha256: fingerprint, hashMilliseconds: timings,
    medianHashMilliseconds: median(timings) };
}
function coverage(directory, label) {
  const privateDirectory = join(tree.root, `fontconfig-${label}`); fs.mkdirSync(privateDirectory);
  const config = join(privateDirectory, 'fonts.conf');
  fs.writeFileSync(config, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><reset-dirs/><dir>${xml(directory)}</dir><cachedir>${xml(join(privateDirectory, 'cache'))}</cachedir></fontconfig>`);
  const env = { ...process.env, FONTCONFIG_FILE: config, XDG_CACHE_HOME: join(privateDirectory, 'xdg-cache') };
  delete env.FONTCONFIG_PATH; delete env.FONTCONFIG_SYSROOT;
  return characters.map(({ name, codepoint }) => ({ name, codepoint,
    matchingFaces: command('/usr/bin/fc-list', [`:charset=${codepoint}`, '--format=%{file}\n'], env).split('\n').filter(Boolean).filter((file) => {
      const target = relative(directory, fs.realpathSync(file));
      return !isAbsolute(target) && target !== '..' && !target.startsWith('../');
    }).length }));
}
try {
  assert.equal(process.platform, 'linux', 'This host witness requires Linux Fontconfig');
  const symbolSource = '/usr/share/fonts/truetype/libreoffice/opens___.ttf';
  const symbolFamily = command('/usr/bin/fc-scan', ['--format=%{family}', symbolSource]);
  assert.match(symbolFamily, /OpenSymbol/);
  fs.rmSync(join(tree.fonts, 'synthetic-data-marker'));
  fs.copyFileSync(symbolSource, join(tree.fonts, 'OpenSymbol.ttf'));
  const { namespace, config } = await loadRuntime(tree);
  const selected = [];
  for (const profile of ['data', 'desktop']) {
    const runtime = await namespace.runtimeForTest(config(), profile);
    const directory = runtime.mounts.find((mount) => mount.slot === 'fonts').sourceRealPath;
    selected.push({ profile, ...inventory(directory), coverage: coverage(directory, profile) });
  }
  assert.equal(selected[0].files, 1);
  assert(selected[1].bytes > selected[0].bytes);
  for (const character of characters) {
    assert.equal(selected[0].coverage.find((item) => item.name === character.name).matchingFaces, 0);
    assert(selected[1].coverage.find((item) => item.name === character.name).matchingFaces > 0);
  }
  console.log(JSON.stringify({ schema: 'project-os-odb-fixture-fontconfig-witness/1',
    status: 'PASSED_COMPONENT_WITNESS_ONLY', node: process.version, platform: process.platform,
    corpus: 'synthetic-prepared-runtime-containing-one-real-OpenSymbol-font', selected,
    byteRatioDesktopToData: Number((selected[1].bytes / selected[0].bytes).toFixed(2)),
    fontconfigExecuted: true, databaseEnginesExecuted: false, electronExecuted: false,
    bubblewrapExecuted: false, productNonRegressionExecuted: false, historicalTimeoutResolved: false,
    measurementScope: 'regular files and link text only, links not followed; coverage limited to targets within the selected directory; not a product validation or end-to-end timing',
    fontBytesIncludedInDelivery: false }, null, 2));
} finally { tree.cleanup(); }
