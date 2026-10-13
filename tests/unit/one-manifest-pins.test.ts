import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { inspectOneComponent, oneManifestPins } from '../../scripts/one-manifest-pins.mjs';
import { ONE_ENGINE_REVISION, ONE_PROTOCOL } from '../../src/core/documents/one';

const roots: string[] = [];
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'pos-one-pin-')); roots.push(root);
  const dir = join(root, 'build', 'one', 'linux-x64'); mkdirSync(dir, { recursive: true });
  const files = ['binary', 'probe', 'probe-expected', 'license', 'source'].map((role) => {
    const path = `${role}.bin`, bytes = `fixture:${role}`; writeFileSync(join(dir, path), bytes);
    return { path, role, bytes: Buffer.byteLength(bytes), sha256: hash(bytes) };
  });
  // Use the actual covered source archive, not a fictitious self-attested MPL identity.
  for (const path of ['sources/onenote-parser-fa4d7a0-patched.tar.gz', 'licenses/MPL-2.0.txt']) {
    const bytes = readFileSync(new URL(`../../scripts/components/one/${path}`, import.meta.url));
    mkdirSync(join(dir, path.split('/')[0]!), { recursive: true });
    writeFileSync(join(dir, path), bytes);
    files.push({ path, role: path.startsWith('sources/') ? 'source' : 'license', bytes: bytes.length, sha256: hash(bytes) });
  }
  const graph = { schema: 'project-os-one-dependencies/1', packages: ['onenote_parser', 'onenote_parser-macros'].map((name) => ({
    name, version: '2.0.0', license: 'MPL-2.0', source: 'pinned MPL source archive',
    sha256: hash(readFileSync(join(dir, 'sources/onenote-parser-fa4d7a0-patched.tar.gz'))),
    revision: ONE_ENGINE_REVISION, archive: 'sources/onenote-parser-fa4d7a0-patched.tar.gz', notices: ['licenses/MPL-2.0.txt'],
  })) };
  const graphBytes = JSON.stringify(graph); writeFileSync(join(dir, 'sources/cargo-dependencies.json'), graphBytes);
  files.push({ path: 'sources/cargo-dependencies.json', role: 'source', bytes: Buffer.byteLength(graphBytes), sha256: hash(graphBytes) });
  const manifest = { schema: 'project-os-one-component/1', protocol: ONE_PROTOCOL,
    engine: { name: 'onenote_parser', version: '2.0.0', revision: ONE_ENGINE_REVISION },
    target: { platform: 'linux', arch: 'x64', triple: 'x86_64-unknown-linux-gnu', qualified: true }, files };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  return { root, dir, manifest };
}
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

it('fige un composant complet et représente le composant absent comme indisponible', async () => {
  const { root, dir } = fixture();
  const pin = hash(readFileSync(join(dir, 'manifest.json')));
  expect(await oneManifestPins(root)).toEqual({ 'linux-x64': pin });
  expect((await inspectOneComponent(dir, pin)).manifestSha256).toBe(pin);
  rmSync(join(root, 'build'), { recursive: true });
  expect(await oneManifestPins(root)).toEqual({});
});

it('un manifeste auto-réécrit ne remplace pas la pin construite', async () => {
  const { dir, manifest } = fixture(); const pin = hash(readFileSync(join(dir, 'manifest.json')));
  const changed = 'binaire remplacé'; writeFileSync(join(dir, 'binary.bin'), changed);
  Object.assign(manifest.files[0]!, { sha256: hash(changed), bytes: Buffer.byteLength(changed) });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  await expect(inspectOneComponent(dir, pin)).rejects.toThrow('identité construite');
});

it('sources et notices absentes ou altérées refusent la construction', async () => {
  for (const role of ['source', 'license']) {
    const { root, dir } = fixture();
    writeFileSync(join(dir, `${role}.bin`), 'altéré');
    await expect(oneManifestPins(root)).rejects.toThrow('altérée');
    rmSync(join(dir, `${role}.bin`));
    await expect(oneManifestPins(root)).rejects.toThrow('absente');
  }
});

it('refuse les ressources imprévues, liens et cibles mensongères', async () => {
  const { root, dir, manifest } = fixture();
  writeFileSync(join(dir, 'corpus-prive.one'), 'interdit');
  await expect(oneManifestPins(root)).rejects.toThrow('inattendue');
  rmSync(join(dir, 'corpus-prive.one')); symlinkSync(join(dir, 'source.bin'), join(dir, 'lien'));
  await expect(oneManifestPins(root)).rejects.toThrow('symbolique');
  rmSync(join(dir, 'lien')); manifest.target.platform = 'win32';
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  await expect(oneManifestPins(root)).rejects.toThrow('cible');
});
