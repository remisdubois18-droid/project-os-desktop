import { expect, it } from 'vitest';
import { ONE_ENGINE_REVISION, ONE_LIMITS, ONE_PROTOCOL, oneCapabilitiesSchema, oneComponentManifestSchema, oneReadResultSchema } from '../../src/core/documents/one';

const success = () => ({ protocol: ONE_PROTOCOL, ok: true,
  pages: [{ index: 0, level: -2, blocks: [{ kind: 'paragraph', text: 'é😀' }] }],
  losses: [{ kind: 'IMAGE_NOT_RENDERED', count: 1, pageIndex: 0 }],
  stats: { inputBytes: 1024, pages: 1, blocks: 1, textBytes: 6 } });

it('les chemins du composant refusent traversées, périphériques et alias Windows', () => {
  const manifest = () => ({ schema: 'project-os-one-component/1', protocol: ONE_PROTOCOL,
    engine: { name: 'onenote_parser', version: '2.0.0', revision: ONE_ENGINE_REVISION },
    target: { platform: 'linux', arch: 'x64', triple: 'x86_64-unknown-linux-gnu', qualified: true },
    files: ['binary', 'probe', 'probe-expected', 'license', 'source'].map((role) => ({
      path: `${role}.bin`, sha256: 'a'.repeat(64), bytes: 1, role,
    })) });
  expect(oneComponentManifestSchema.safeParse(manifest()).success).toBe(true);
  for (const path of ['../x', '/x', 'sources/CON.txt', 'sources/nul', 'sources/name.',
    'sources/name ', 'sources/x:y', 'sources/a\\b', 'sources//x', 'sources/\u0000x']) {
    const value = manifest(); value.files[0]!.path = path;
    expect(oneComponentManifestSchema.safeParse(value).success, path).toBe(false);
  }
  const value = manifest(); value.files[0]!.path = 'source.BIN';
  expect(oneComponentManifestSchema.safeParse(value).success).toBe(false);
});

it('conserve texte Unicode exact, niveau i32 et pertes sur la bonne page', () => {
  expect(oneReadResultSchema.parse(success())).toEqual(success());
});

it('refuse les comptes falsifiés, indices non contigus et pertes hors pages', () => {
  for (const mutate of [
    (v: ReturnType<typeof success>) => { v.stats.textBytes = 3; },
    (v: ReturnType<typeof success>) => { v.stats.blocks = 2; },
    (v: ReturnType<typeof success>) => { v.pages[0]!.index = 1; },
    (v: ReturnType<typeof success>) => { v.losses[0]!.pageIndex = 1; },
    (v: ReturnType<typeof success>) => { v.losses.push({ ...v.losses[0]! }); },
  ]) {
    const v = success(); mutate(v);
    expect(oneReadResultSchema.safeParse(v).success).toBe(false);
  }
});

it('une erreur ou une perte bloquante ne peut pas être un succès partiel', () => {
  expect(oneReadResultSchema.safeParse({ ...success(), ok: false, error: { code: 'INPUT_LIMIT' } }).success).toBe(false);
  expect(oneReadResultSchema.safeParse({ ...success(), losses: [{ kind: 'INK_NOT_RENDERED', count: 1 }] }).success).toBe(false);
  expect(oneReadResultSchema.safeParse({ protocol: ONE_PROTOCOL, ok: false, error: { code: 'UNSUPPORTED_CONTENT' },
    losses: [{ kind: 'INK_NOT_RENDERED', count: 1 }] }).success).toBe(true);
});

it('refuse les champs libres, les types inconnus et les surrogates Unicode isolés', () => {
  expect(oneReadResultSchema.safeParse({ ...success(), sourcePath: '/privé' }).success).toBe(false);
  for (const text of ['\ud800', '\udc00']) {
    const v = success(); v.pages[0]!.blocks[0]!.text = text; v.stats.textBytes = 3;
    expect(oneReadResultSchema.safeParse(v).success).toBe(false);
  }
  expect(oneReadResultSchema.safeParse({ ...success(), losses: [{ kind: 'LOSS_UNKNOWN', count: 1 }] }).success).toBe(false);
});

it('les capacités exigent le moteur épinglé et des quotas natifs effectivement installés', () => {
  const limits = Object.fromEntries(['inputBytes', 'outputBytes', 'pages', 'blocks', 'textBytes', 'depth', 'nodes'].map((key) => [key, ONE_LIMITS[key as keyof typeof ONE_LIMITS]]));
  const capabilities = { protocol: ONE_PROTOCOL, ok: true, engine: { name: 'onenote_parser', version: '2.0.0', revision: ONE_ENGINE_REVISION },
    formats: ['one'], operations: ['read-section'], limits,
    osLimits: { installed: true, kind: 'posix-rlimit', memoryBytes: ONE_LIMITS.memoryBytes, cpuSeconds: 5 } };
  expect(oneCapabilitiesSchema.safeParse(capabilities).success).toBe(true);
  expect(oneCapabilitiesSchema.safeParse({ ...capabilities, osLimits: { ...capabilities.osLimits, installed: false } }).success).toBe(false);
  expect(oneCapabilitiesSchema.safeParse({ ...capabilities, engine: { ...capabilities.engine, revision: 'autre' } }).success).toBe(false);
  expect(oneCapabilitiesSchema.safeParse({ ...capabilities, osLimits: { ...capabilities.osLimits, memoryBytes: ONE_LIMITS.memoryBytes + 1 } }).success).toBe(false);
});
