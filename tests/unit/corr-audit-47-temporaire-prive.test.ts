/**
 * CORR-AUDIT-47, point 4 — le fichier temporaire de réception d'un contenu (`ManagedFiles.getToStore`) n'est lisible que par
 * le compte du poste : dossier privé (0700) et fichier en 0600, retirés en fin de réception comme en cas d'échec. Les modes
 * sont lus par `statSync` : essai sauté, et dit, sous Windows. Session et magasin réels, requête au point simulée.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ManagedFiles, type ContentCycle, type ContentResponse } from '../../src/backend/modules/sync/contents';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import type { FileRef } from '../../src/core/contracts/capture';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const windows = process.platform === 'win32';
if (windows) console.warn('corr-audit-47-temporaire-prive : modes POSIX non vérifiables sous Windows, essai sauté.');

const contexts = new Map<string, ModuleContext>();
const withContexts = (): BackendModule[] => BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
const cycle = (): ContentCycle => ({ notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set() });

/** Éléments temporaires de réception présents maintenant : dans les temporaires du système et dans le magasin de l'espace. */
function receptionTemps(wsDir: string): string[] {
  const out: string[] = [];
  const scan = (dir: string, starts: string) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir)) if (name.startsWith(starts)) out.push(join(dir, name));
  };
  scan(tmpdir(), 'pos-managed-');
  scan(join(wsDir, 'files', '.contents'), '.pos-tmp-');
  return out;
}

async function run(respond: (during: () => string[]) => Promise<ContentResponse>) {
  env = testEnv();
  const app = env.makeApp({ settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', modules: withContexts() });
  const wsDir = join(env.root, 'espaces', 'A');
  await app.call('workspace.create', { directory: wsDir, name: 'Équipe' });
  // Magasin existant : un premier contenu rangé.
  const seed = join(env.root, 'graine.txt');
  writeFileSync(seed, 'graine');
  await contexts.get('meetings')!.files.stage(seed);
  const bytes = Buffer.from('contenu reçu du point');
  const ref: FileRef = { sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, fileName: 'piece.txt' };
  const seen: { path: string; mode: number; dir: boolean }[] = [];
  const before = new Set(receptionTemps(wsDir));
  const m = new ManagedFiles(
    app.requireSession(),
    BACKEND_MODULES,
    async (_method, _sha, _project, _body, sink) => {
      await sink?.(bytes);
      const found = receptionTemps(wsDir).filter((p) => !before.has(p));
      for (const top of found) {
        const walk = (p: string) => {
          const st = lstatSync(p);
          seen.push({ path: p, mode: st.mode & 0o777, dir: st.isDirectory() });
          if (st.isDirectory()) for (const n of readdirSync(p)) walk(join(p, n));
        };
        walk(top);
      }
      return respond(() => found);
    },
    contexts.get('meetings')!.files,
  );
  const ok = await m.ensureForOp({ fileRef: ref, projectId: 'projet-1' }, cycle(), 'cardfile.add');
  return { ok, seen, left: receptionTemps(wsDir).filter((p) => !before.has(p)) };
}

describe('CORR-AUDIT-47 point 4 — temporaire de réception privé', () => {
  // Modes POSIX (0700/0600) : non vérifiables sous Windows (ACL) ; les essais de reliquat, eux, y sont joués (D228-PORT-5).
  it.skipIf(windows)('pendant la réception : dossier en 0700 et fichier en 0600, aucun élément lisible par le groupe ou les autres comptes', async () => {
    const r = await run(async () => ({ status: 200, headers: new Headers(), body: new Uint8Array() }));
    expect(r.ok).toBe(true);
    const files = r.seen.filter((s) => !s.dir);
    expect(files.length, 'un fichier temporaire a été vu pendant la réception').toBeGreaterThan(0);
    for (const s of r.seen) expect(s.mode & 0o077, `${s.path} (${s.mode.toString(8)})`).toBe(0);
    for (const s of r.seen.filter((x) => x.dir)) expect(s.mode).toBe(0o700);
    // Le fichier est dans un dossier privé, jamais à la racine des temporaires du système ni du magasin.
    for (const f of files) expect(r.seen.some((d) => d.dir && d.path === dirname(f.path))).toBe(true);
  }, 60_000);

  it('fin de réception : plus aucun reliquat', async () => {
    const r = await run(async () => ({ status: 200, headers: new Headers(), body: new Uint8Array() }));
    expect(r.seen.filter((x) => !x.dir).length, 'un fichier temporaire a été vu pendant la réception').toBeGreaterThan(0);
    expect(r.left).toEqual([]);
  }, 60_000);

  it('échec du point (erreur de transport) : plus aucun reliquat', async () => {
    const r = await run(() => Promise.reject(new Error('point injoignable')));
    expect(r.ok).toBe(false);
    expect(r.seen.filter((x) => !x.dir).length, 'un fichier temporaire a été vu pendant la réception').toBeGreaterThan(0);
    expect(r.left).toEqual([]);
  }, 60_000);
});
