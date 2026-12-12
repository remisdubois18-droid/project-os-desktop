/**
 * BAO-12, étape 2 — matrice RACI par des liens réels du noyau (API réelle, SQLite temporaire) : une lettre = un lien ;
 * recharger rend la même matrice ; le projet garde
 * son onglet tant qu'il a des lettres (`hasProjectData`). Aucune méthode d'API nouvelle : `links.*` tel quel.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { RACI_KINDS, isRaciKind } from '../../src/core/stakeholders';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';
import { lettres, matriceDe, poser } from '../fixtures/bao12/raci';

const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let claire: string;
let octave: string;
let action: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeEssai() });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'test.parties' })).id;
  const item = (typeKey: string, title: string, fields = {}) => app.call('items.create', { projectId, typeKey, title, fields });
  claire = (await item('partie_prenante', NOMS.claire, { personne: NOMS.claire })).id;
  octave = (await item('partie_prenante', NOMS.octave, { personne: NOMS.octave })).id;
  action = (await item('action', 'Rédiger le cahier des charges')).id;
});
afterEach(() => env.cleanup());

const raciLinks = async () => (await app.call('links.list', { projectId })).filter((l) => isRaciKind(l.kind));
describe('lettres = liens', () => {
  it('poser, recharger, changer, retirer : un lien par lettre, de la partie prenante vers l’activité', async () => {
    expect(await poser(app, projectId, action, claire, 'A')).toBe(1);
    expect(await raciLinks()).toMatchObject([{ fromId: claire, toId: action, kind: RACI_KINDS.A, projectId }]);
    expect(lettres(await matriceDe(app, projectId), action, claire)).toBe('A');
    // Recharger (espace fermé puis rouvert par une autre instance de l'application) : mêmes liens, même matrice.
    const avant = await matriceDe(app, projectId);
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect(await matriceDe(app, projectId)).toEqual(avant);
    // Poser deux fois la même lettre : rien à faire, toujours un seul lien.
    expect(await poser(app, projectId, action, claire, 'A')).toBe(0);
    await app.call('links.create', { projectId, fromId: claire, toId: action, kind: RACI_KINDS.A });
    expect(await raciLinks()).toHaveLength(1);
    // Changer : la nouvelle lettre, puis le retrait de l'ancienne.
    expect(await poser(app, projectId, action, claire, 'C')).toBe(2);
    expect((await raciLinks()).map((l) => l.kind)).toEqual([RACI_KINDS.C]);
    await poser(app, projectId, action, octave, 'R');
    const m = await matriceDe(app, projectId);
    expect([lettres(m, action, claire), lettres(m, action, octave)]).toEqual(['C', 'R']);
    expect(m.rows[0]!.warning).toBe('Aucun « A »');
    // Retirer.
    expect(await poser(app, projectId, action, claire, null)).toBe(1);
    expect((await raciLinks()).map((l) => [l.fromId, l.kind])).toEqual([[octave, RACI_KINDS.R]]);
  });

  it('une lettre n’est pas une dépendance : les liens `depends_on` du projet ne changent pas', async () => {
    await poser(app, projectId, action, claire, 'I');
    expect(await app.call('links.list', { projectId, kind: 'depends_on' })).toEqual([]);
  });

  it('partie prenante supprimée : sa colonne et ses lettres ne sont plus montrées ; restaurée : elles reviennent', async () => {
    await poser(app, projectId, action, claire, 'A');
    const item = await app.call('items.get', { id: claire });
    const deleted = await app.call('items.delete', { id: claire, rev: item.rev });
    const sans = await matriceDe(app, projectId);
    expect(sans.columns.map((c) => c.id)).toEqual([octave]);
    expect(sans.rows[0]!.empty).toBe(true);
    await app.call('items.restore', { id: claire, rev: deleted.rev });
    expect(lettres(await matriceDe(app, projectId), action, claire)).toBe('A');
  });

  it('l’onglet reste dû au projet tant qu’il a des lettres (hasProjectData)', async () => {
    expect((await app.call('projects.get', { id: projectId })).moduleData.stakeholders).toBe(false);
    await app.call('links.create', { projectId, fromId: action, toId: claire, kind: 'relates' });
    expect((await app.call('projects.get', { id: projectId })).moduleData.stakeholders).toBe(false);
    await poser(app, projectId, action, claire, 'I');
    expect((await app.call('projects.get', { id: projectId })).moduleData.stakeholders).toBe(true);
    await poser(app, projectId, action, claire, null);
    expect((await app.call('projects.get', { id: projectId })).moduleData.stakeholders).toBe(false);
  });
});
