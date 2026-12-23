/**
 * Mandat D-288, tranche s36a1, relance 1 (S3) — panne de la **destination** pendant l'écriture du dossier d'un projet (disque
 * plein, clé retirée) : le message dit la destination, jamais « la pièce a changé » ; rien de partiel ne reste ; aucune trace.
 * Une panne de **lecture** d'une pièce garde le message de la pièce.
 *
 * Destination simulée : `writeSync` de `node:fs` refuse l'écriture (`ENOSPC` ou `EIO`) le temps de l'appel, seulement quand
 * l'essai l'arme ; `readSync` refuse la lecture d'une pièce de la même façon. Fichier d'essai à part : la simulation ne touche
 * aucun autre essai.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { poste, sql, testEnv, type TestEnv } from './f1a-montage';

const fault = vi.hoisted(() => ({ write: null as string | null, read: null as string | null }));

vi.mock('node:fs', async (orig) => {
  const real = await orig<typeof import('node:fs')>();
  const errno = (code: string, syscall: string) => Object.assign(new Error(`${code}: simulé, ${syscall}`), { code, syscall });
  const mocked = {
    ...real,
    writeSync: (...args: Parameters<typeof real.writeSync>) => {
      if (fault.write) throw errno(fault.write, 'write');
      return (real.writeSync as (...a: unknown[]) => number)(...args);
    },
    readSync: (...args: Parameters<typeof real.readSync>) => {
      if (fault.read) throw errno(fault.read, 'read');
      return (real.readSync as (...a: unknown[]) => number)(...args);
    },
  };
  return { ...mocked, default: mocked };
});

let env: TestEnv;
afterEach(() => {
  fault.write = null;
  fault.read = null;
  env?.cleanup();
});

const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû échouer.');
};

async function setup() {
  env = testEnv();
  const { app } = await poste(env, 'Claire');
  const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
  const project = await call('projects.create', { name: 'Intranet', methodKey: 'exemple.demenagement' });
  const src = join(env.root, 'src');
  mkdirSync(src, { recursive: true });
  const f = join(src, 'cahier.txt');
  writeFileSync(f, 'Cahier des charges\n');
  await call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: f, title: 'Cahier des charges' });
  const out = join(env.root, 'sorties');
  mkdirSync(out, { recursive: true });
  return { app, call, projectId: project.id as string, out };
}

describe('s36a1 : panne de la destination ou d’une pièce pendant l’écriture', () => {
  for (const [code, words] of [
    ['ENOSPC', 'Espace disque insuffisant à l’emplacement choisi'],
    ['EIO', 'clé USB retirée'],
  ] as const) {
    for (const plain of [true, false]) {
      it(`${code}, ${plain ? 'en clair' : 'chiffré'} : message sur la destination, rien de partiel, aucune trace`, async () => {
        const { app, call, projectId, out } = await setup();
        fault.write = code;
        const e = await failure(call('backup.exportProjectDossier', { projectId, destination: join(out, plain ? 'd.zip' : 'd.posdossier'), ...(plain ? { plain: true } : { password: 'Claire-dossier-2026' }) }));
        fault.write = null;
        expect(e.code).toBe('VALIDATION');
        expect(e.message).toContain('L’archive du projet n’a pas pu être écrite.');
        expect(e.message).toContain(words);
        expect(e.message).not.toContain('La pièce');
        expect(readdirSync(out)).toEqual([]);
        expect(sql(app, "SELECT 1 FROM events WHERE action = 'dossier.exported'")).toEqual([]);
      }, 120_000);
    }
  }

  it('lecture d’une pièce en panne pendant sa copie : message de la pièce, rien de partiel', async () => {
    const { call, projectId, out } = await setup();
    fault.read = 'EIO';
    const e = await failure(call('backup.exportProjectDossier', { projectId, destination: join(out, 'd.zip'), plain: true }));
    fault.read = null;
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/^La pièce « [^»]*Cahier des charges[^»]* » \(version 1\) a changé ou est devenue illisible pendant l’écriture de l’archive/);
    expect(e.message).not.toContain('Espace disque');
    expect(readdirSync(out)).toEqual([]);
  }, 120_000);
});
