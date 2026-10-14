/**
 * Revue du 2026-10-14, zone 1 m-3 : un chemin fourni par l'interface qui désigne une FIFO (sans écrivain) ne doit
 * jamais bloquer le processus principal. Chaque point d'entrée qui ouvre un chemin de l'utilisateur est joué dans un
 * processus enfant borné à quelques secondes : un `openSync` bloquant y devient un dépassement, jamais un essai figé.
 * POSIX seulement (`mkfifo`) ; sous Windows (périphériques, canaux nommés) : non vérifié, point ouvert de la revue.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const POSIX = process.platform !== 'win32';
const dir = mkdtempSync(join(tmpdir(), 'pos-fifo-'));
const script = join(dir, 'essai.cjs');
const fifo = join(dir, 'tube');

beforeAll(() => {
  if (!POSIX) return;
  expect(spawnSync('mkfifo', [fifo]).status).toBe(0);
  const entry = join(dir, 'entree.ts');
  const src = (p: string) => JSON.stringify(resolve(p));
  writeFileSync(
    entry,
    `import { peekPosencHeader, PosencReader } from ${src('src/backend/modules/backup/crypto.ts')};
import { StreamZipReader } from ${src('src/backend/modules/backup/stream-zip.ts')};
import { ZipReader } from ${src('src/backend/util/zip.ts')};
import { readBoundedFile } from ${src('src/backend/util/bounded-file.ts')};
import { VaultManager } from ${src('src/backend/app/vault.ts')};
import { MemorySecretStore } from ${src('src/backend/app/secrets.ts')};
const [which, path, settings] = process.argv.slice(2);
const outcome = (f: () => unknown) => { try { const r = f(); return { ok: true, value: r ?? null }; } catch (e) { return { ok: false, code: (e as { code?: string }).code ?? null }; } };
const run = async () => {
  switch (which) {
    case 'peek': return outcome(() => peekPosencHeader(path));
    case 'posenc-sync': return outcome(() => PosencReader.openSync(path, { password: 'mot-de-passe' }));
    case 'posenc': try { await PosencReader.open(path, { password: 'mot-de-passe' }); return { ok: true }; } catch (e) { return { ok: false, code: (e as { code?: string }).code ?? null }; }
    case 'stream-zip': return outcome(() => StreamZipReader.open(path));
    case 'zip': return outcome(() => ZipReader.open(path));
    case 'bounded': return outcome(() => readBoundedFile(path, 1024));
    case 'vault-declare': return outcome(() => new VaultManager({ settingsDir: settings, osStore: new MemorySecretStore() }).declare({ path }));
  }
  return { ok: false, code: 'essai inconnu' };
};
void run().then((r) => { process.stdout.write(JSON.stringify(r)); process.exit(0); });
`,
  );
  buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error', external: ['electron'] });
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Joue un point d'entrée sur la FIFO ; `null` si le processus a dû être arrêté (ouverture bloquée). */
function play(which: string): { ok: boolean; code?: string | null; value?: unknown } | null {
  const r = spawnSync(process.execPath, [script, which, fifo, join(dir, `reglages-${which}`)], { encoding: 'utf8', timeout: 8_000, killSignal: 'SIGKILL' });
  if (r.error || r.signal) return null;
  return JSON.parse(r.stdout) as { ok: boolean; code?: string | null };
}

describe.skipIf(!POSIX)('chemin de l’interface désignant une FIFO : refus immédiat, jamais une attente (revue zone 1 m-3)', () => {
  it('détection d’en-tête POSENC (vault.declare) : rien de lu, « pas un coffre »', () => {
    expect(play('peek')).toEqual({ ok: true, value: null });
    expect(play('vault-declare')).toEqual({ ok: false, code: 'VALIDATION' });
  });

  it('lecteurs POSENC (synchrone et asynchrone) : « pas un fichier de sauvegarde »', () => {
    expect(play('posenc-sync')).toEqual({ ok: false, code: 'VALIDATION' });
    expect(play('posenc')).toEqual({ ok: false, code: 'VALIDATION' });
  });

  it('archives ZIP (en flux et en mémoire) et lecture bornée : refus', () => {
    expect(play('stream-zip')).toEqual({ ok: false, code: 'VALIDATION' });
    expect(play('zip')).toEqual({ ok: false, code: 'VALIDATION' });
    expect(play('bounded')).toEqual({ ok: false, code: 'UNSUPPORTED' });
  });
});
