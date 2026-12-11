/**
 * Tranche id-mono (mandat D-288) : Claire crée une carte depuis un modèle de 20 cases ; avec une horloge figée (toutes les cases
 * tirées dans la même milliseconde), les cases gardent l'ordre du modèle, 20 fois de suite. Les cases sont rangées par
 * `position, id` avec une position constante : l'ordre tient à l'identifiant.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { runTemplateCard, type CopyCall } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
const ENTRIES = Array.from({ length: 20 }, (_, i) => `Étape ${String(i + 1).padStart(2, '0')} de Claire`);

describe('id-mono : cases d’une carte faite d’un modèle, horloge figée', () => {
  it('20 cartes de 20 cases, même milliseconde : l’ordre des cases est toujours celui du modèle', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe de Marie Martin' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    // Horloge figée en avant de l'heure réelle (les identifiants déjà tirés sont plus anciens) : toutes les cases tombent dans la même
    // milliseconde, branche « compteur ». Seul `Date` est simulé (les minuteries restent réelles). L'aide `testEnv` n'a pas d'horloge.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
    const frozen = Date.now();
    for (let run = 0; run < 20; run++) {
      const made = await runTemplateCard(callOf(app), project.id, { typeKey: 'action', fields: {}, labelNames: [], entries: ENTRIES }, `Carte ${run + 1}`, null, {
        readLabels: true,
        attachLabels: true,
        addEntries: true,
        placeCard: true,
      });
      expect(made.failures).toEqual([]);
      expect(made.entriesDone).toBe(20);
      const list = await app.call('checklist.list', { itemId: made.item!.id });
      expect(list.lists.map((l) => l.title)).toEqual(['Liste à cocher']);
      expect(list.lists[0]!.entries.map((e) => e.text), `carte ${run + 1}`).toEqual(ENTRIES);
    }
    expect(Date.now()).toBe(frozen);
  });

  it('panne : un ajout refusé au milieu arrête la suite, les cases écrites restent dans l’ordre du modèle', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
    let n = 0;
    const flaky: CopyCall = async (m, p) => {
      if (m === 'checklist.add' && (n += 1) === 13) throw Object.assign(new Error('Refus simulé'), { code: 'FORBIDDEN' });
      return callOf(app)(m, p);
    };
    const made = await runTemplateCard(flaky, project.id, { typeKey: 'action', fields: {}, labelNames: [], entries: ENTRIES }, 'Carte coupée', null, {
      readLabels: true,
      attachLabels: true,
      addEntries: true,
      placeCard: true,
    });
    expect(made.failures.map((f) => f.stage)).toEqual(['entries']);
    expect(made.entriesDone).toBe(12);
    const list = await app.call('checklist.list', { itemId: made.item!.id });
    expect(list.entries.map((e) => e.text)).toEqual(ENTRIES.slice(0, 12));
  });
});
