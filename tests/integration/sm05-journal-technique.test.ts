/**
 * SM-05 — Journal technique : branché sur INTERNAL du répartiteur (critère (3)), export par l'API, droits (D-121), inventaires.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { configureTechLog } from '../../src/backend/app/tech-log';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Mêmes valeurs que l'essai d'injection de `tests/unit/sm05-journal-technique.test.ts` (réutilisable par les lots suivants). */
const INJECTION = {
  titre: 'Refonte du portail des élus',
  personne: 'Jean-Marc Dupont-Lefèvre',
  cheminPosix: '/home/jean/Documents/Espace/secret.docx',
  message: "ENOENT: no such file or directory, open '/home/jean/Documents/Espace/secret.docx'",
};
function expectNoSensitive(text: string): void {
  for (const v of Object.values(INJECTION)) expect(text).not.toContain(v);
  for (const piece of ['Dupont', 'portail', 'secret.docx', '/home/']) expect(text).not.toContain(piece);
}

let env: TestEnv;
afterEach(() => {
  configureTechLog(null);
  env?.cleanup();
});

function logLines(dir: string): Record<string, unknown>[] {
  const f = join(dir, 'tech-log.jsonl');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
}

describe('SM-05 (3) — un INTERNAL du répartiteur donne une ligne, sans les paramètres de l’appel', () => {
  it('un gestionnaire qui plante : une ligne INTERNAL avec la méthode, ni paramètre ni message', async () => {
    env = testEnv();
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const app = env.makeApp();
    app.registerHandlers(
      {
        'shell.openPath': () => {
          const e = new Error(INJECTION.message) as Error & { code: string };
          e.code = 'ENOENT';
          throw e;
        },
      },
      { override: true },
    );
    const r = await app.invoke('shell.openPath', { path: INJECTION.cheminPosix });
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    const lines = logLines(logDir);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ code: 'INTERNAL', method: 'shell.openPath', systemCode: 'ENOENT' });
    expectNoSensitive(readFileSync(join(logDir, 'tech-log.jsonl'), 'utf8'));
  });

  it('une erreur attendue (refus, validation) n’écrit aucune ligne', async () => {
    env = testEnv();
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const app = env.makeApp();
    await app.invoke('projects.list');
    await app.invoke('shell.openPath', { path: 42 });
    expect(logLines(logDir)).toEqual([]);
  });
});

describe('SM-05 — export du journal par « techlog.export »', () => {
  it('écrit un fichier de lignes JSON choisi par la personne, jamais dans l’espace ouvert ; remplacement seulement confirmé', async () => {
    env = testEnv();
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const app = env.makeApp();
    app.registerHandlers({ 'shell.openPath': () => { throw new Error(INJECTION.message); } }, { override: true });
    await app.invoke('shell.openPath', { path: INJECTION.cheminPosix });
    mkdirSync(env.workspacesDir, { recursive: true });
    const dest = join(env.root, 'export', 'journal.jsonl');
    mkdirSync(join(env.root, 'export'));
    const done = await app.call('techlog.export', { path: dest });
    expect(done).toMatchObject({ path: dest, lines: 1, replaced: false });
    expect(JSON.parse(readFileSync(dest, 'utf8').trim())).toMatchObject({ code: 'INTERNAL', method: 'shell.openPath' });
    await expect(app.call('techlog.export', { path: dest })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('techlog.export', { path: dest, overwrite: true })).toMatchObject({ replaced: true });
  });

  it('inventaires : la méthode a son schéma, son gestionnaire et sa ligne au catalogue des droits', () => {
    expect(API_PARAM_SCHEMAS['techlog.export']).toBeDefined();
    expect(BACKEND_MODULES.some((m) => m.id === 'techlog')).toBe(true);
    expect(CAPABILITY_PRECISIONS['techlog.export']).toBeDefined();
  });
});
