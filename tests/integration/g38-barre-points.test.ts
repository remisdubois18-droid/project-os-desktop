// Intégration g38 (Demande DB de SM-24) : un point de validation OBLIGATOIRE dont un prérequis ne peut jamais être rempli
// (« point inaccessible ») bloque la publication et l'import, comme la sortie d'une étape ; un point « pour information » n'arrête rien.
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isPublicationBar } from '../../src/core/studio/issue-text';
import { simulateMethod } from '../../src/core/studio/simulation';
import { testEnv, type TestEnv } from '../helpers/backend';
import { base, type Souple } from '../helpers/sm24-methodes';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ clock: () => new Date('2026-11-02T08:00:00.000Z') });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const inaccessible = (level: 'required' | 'info'): Souple => {
  const d = base();
  d.phases[0].points[0].level = level;
  if (level === 'info') d.deliverables[0].point = undefined;
  d.phases[0].points[0].checks.push({ kind: 'project', condition: { op: 'eq', field: 'criticite', value: 'inconnue' }, message: 'La criticité est connue.' });
  return d;
};
const bars = (d: Souple) => simulateMethod(d as MethodDefinition).findings.filter((f) => isPublicationBar(f, d as MethodDefinition)).map((f) => f.path);
const importRefused = async (d: Souple): Promise<string | null> => {
  try {
    await app.call('methods.importDefinition', { definition: d });
    return null;
  } catch (e: any) {
    return JSON.stringify(e.details ?? e.message);
  }
};

describe('g38 — point inaccessible bloquant à la publication (DB de SM-24)', () => {
  it('témoin : la méthode sans prérequis impossible s’importe', async () => {
    expect(await importRefused(base())).toBeNull();
  });
  it('point obligatoire inaccessible : barre de l’écran et import refusés', async () => {
    expect(bars(inaccessible('required'))).toEqual(['phases[0].points[0].checks[0]']);
    expect(await importRefused(inaccessible('required'))).toMatch(/ne peut jamais être rempli/);
  });
  it('point « pour information » inaccessible : signalé, jamais bloquant', async () => {
    expect(bars(inaccessible('info'))).toEqual([]);
    expect(await importRefused(inaccessible('info'))).toBeNull();
  });
});
