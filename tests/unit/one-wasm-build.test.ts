/** Outils de construction de la voie WebAssembly : correctif sans outil externe, corpus déterministe, épinglage de la chaîne. */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const root = join(__dirname, '../..');
const load = (name: string) => import(pathToFileURL(join(root, 'scripts/one', name)).href);
const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe('apply-patch : contexte exact et empreintes avant/après', () => {
  const before = 'a\nb\nc\nd\n', after = 'a\nB\nc\nd\n';
  const patch = '--- a/dir/file.rs\n+++ b/dir/file.rs\n@@ -1,4 +1,4 @@\n a\n-b\n+B\n c\n d\n';
  const entry = (overrides = {}) => ({ files: [{ sourcePath: 'dir/file.rs', beforeSha256: sha(before), afterSha256: sha(after), ...overrides }] });
  const tree = (content: string) => { const dir = mkdtempSync(join(tmpdir(), 'one-patch-')); dirs.push(dir); mkdirSync(join(dir, 'dir')); writeFileSync(join(dir, 'dir/file.rs'), content); return dir; };

  it('applique un correctif conforme', async () => {
    const { applyPatchFile } = await load('apply-patch.mjs');
    const dir = tree(before);
    applyPatchFile(patch, entry(), dir);
    expect(readFileSync(join(dir, 'dir/file.rs'), 'utf8')).toBe(after);
  });
  it('refuse une source différente, un contexte décalé, une empreinte finale fausse et un fichier non déclaré', async () => {
    const { applyPatchFile } = await load('apply-patch.mjs');
    expect(() => applyPatchFile(patch, entry(), tree('a\nb\nc\nd\ne\n'))).toThrow(/avant correctif/);
    expect(() => applyPatchFile(patch, entry({ beforeSha256: sha('x\nb\nc\nd\n') }), tree('x\nb\nc\nd\n'))).toThrow(/Contexte/);
    expect(() => applyPatchFile(patch, entry({ afterSha256: 'f'.repeat(64) }), tree(before))).toThrow(/après correctif/);
    expect(() => applyPatchFile(patch, { files: [{ ...entry().files[0], sourcePath: 'dir/autre.rs' }] }, tree(before))).toThrow(/déclarés/);
  });
  it('le correctif de parité publié ne touche que des fichiers déclarés dans le manifeste source', async () => {
    const { parseUnifiedPatch } = await load('apply-patch.mjs');
    const manifest = JSON.parse(readFileSync(join(root, 'scripts/components/one/manifest-source.json'), 'utf8'));
    const entryOf = manifest.patches.find((p: { path: string }) => p.path === 'patches/pointer-width-conversions.patch');
    const text = readFileSync(join(root, 'scripts/components/one/patches/pointer-width-conversions.patch'), 'utf8');
    expect(entryOf.stage).toBe('build');
    expect(sha(text)).toBe(entryOf.sha256);
    expect(parseUnifiedPatch(text).map((f: { path: string }) => f.path)).toEqual(entryOf.files.map((f: { sourcePath: string }) => f.sourcePath));
  });
});

describe('corpus de mutants déterministe', () => {
  it('même graine, mêmes octets ; graines différentes, octets différents', async () => {
    const { mutants, FUZZ_SEEDS } = await load('fuzz-corpus.mjs');
    const sources = [{ name: 'probe', bytes: readFileSync(join(root, 'tests/fixtures/formats/one/probe.one')) }];
    const digest = (seed: number) => sha([...mutants(seed, sources, 200)].map((m: { bytes: Buffer }) => m.bytes.toString('hex')).join('|'));
    expect(digest(FUZZ_SEEDS[0])).toBe(digest(FUZZ_SEEDS[0]));
    expect(digest(FUZZ_SEEDS[0])).not.toBe(digest(FUZZ_SEEDS[1]));
    expect([...mutants(FUZZ_SEEDS[0], sources, 200)]).toHaveLength(200);
  });
});

describe('épinglage de la chaîne WebAssembly', () => {
  it('une seule archive officielle rust-std de wasm32-unknown-unknown 1.90.0, taille et SHA-256 fixées', () => {
    const pins = JSON.parse(readFileSync(join(root, 'scripts/one/wasm-toolchain.json'), 'utf8'));
    expect(pins.schema).toBe('project-os-one-wasm-toolchain/1');
    expect(pins.archives).toHaveLength(1);
    const [archive] = pins.archives;
    expect(archive.url).toBe(`https://static.rust-lang.org/dist/${pins.date}/rust-std-1.90.0-wasm32-unknown-unknown.tar.gz`);
    expect(archive.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(archive.bytes).toBeGreaterThan(1_000_000);
    expect(pins.channelSha256).toBe(JSON.parse(readFileSync(join(root, 'scripts/one/windows-toolchain.json'), 'utf8')).channelSha256);
  });
});
