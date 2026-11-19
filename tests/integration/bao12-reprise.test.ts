/**
 * BAO-12, étape 4 — reprise de parties prenantes d'un autre projet par l'API réelle : les éléments choisis sont créés par
 * `items.create` dans le projet courant, un par un, visibles à l'historique ; par défaut le titre et la personne seulement ;
 * les appréciations sur choix explicite ; aucun lien RACI ni ligne du plan copié ; un compte ne voit ni la liste ni les éléments
 * d'un projet qu'il ne lit pas. Le projet d'origine n'est jamais modifié.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { cinqTemps_2_0_0 } from '../../src/core/methods/library/cinq-temps-2.0.0';
import { RACI_KINDS, buildReuseCreations, planStakeholderReuse, resolveStakeholdersConfig, withRecommendedStakeholders } from '../../src/core/stakeholders';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';

let env: TestEnv;
let app: BackendApp;
let origine: string;
let courant: string;
let claire: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeEssai() });
  origine = (await app.call('projects.create', { name: 'Projet d’origine', methodKey: 'test.parties' })).id;
  courant = (await app.call('projects.create', { name: 'Projet courant', methodKey: 'test.parties' })).id;
  const pp = (title: string, fields: Record<string, string>) => app.call('items.create', { projectId: origine, typeKey: 'partie_prenante', title, fields });
  claire = (await pp(NOMS.claire, { personne: NOMS.claire, influence: 'forte', interet: 'fort', attentes: 'Valider chaque jalon' })).id;
  await pp('Riverains du chantier', { influence: 'faible', interet: 'fort' });
  await pp(NOMS.octave, { personne: NOMS.octave, influence: 'moyenne' });
  // Le projet d'origine a aussi une lettre RACI et une ligne du plan : rien de cela ne doit suivre.
  const action = (await app.call('items.create', { projectId: origine, typeKey: 'action', title: 'Valider le budget' })).id;
  await app.call('links.create', { projectId: origine, fromId: claire, toId: action, kind: RACI_KINDS.A });
  await app.call('items.create', { projectId: origine, typeKey: 'communication_prevue', title: 'Point mensuel', fields: { destinataire: claire, echeance: '2026-12-01' } });
});
afterEach(() => env.cleanup());

/** Le parcours de l'écran, par l'API : lire les deux projets, calculer le plan, créer un élément par partie prenante choisie. */
async function reprendre(from: string, to: string, choix: { titres?: string[]; champs?: string[] } = {}) {
  const side = async (projectId: string) => {
    const definition = (await app.call('projects.get', { id: projectId })).method.definition;
    return { definition, config: resolveStakeholdersConfig(definition).config!.types[0]!, items: await app.call('items.list', { projectId }) };
  };
  const plan = planStakeholderReuse(await side(from), await side(to));
  const itemIds = plan.candidates.filter((c) => (choix.titres ? choix.titres.includes(c.title) : !c.alreadyThere)).map((c) => c.id);
  const fieldKeys = choix.champs ?? plan.fields.filter((f) => f.byDefault).map((f) => f.key);
  const { creations, dropped } = buildReuseCreations(plan, { itemIds, fieldKeys });
  const created = [];
  for (const c of creations) created.push(await app.call('items.create', { projectId: to, typeKey: c.typeKey, title: c.title, fields: c.fields }));
  return { plan, created, dropped };
}
const parties = async (projectId: string) => (await app.call('items.list', { projectId, typeKeys: ['partie_prenante'] })).map((i) => ({ title: i.title, fields: i.fields, state: i.state }));

describe('reprise depuis un autre projet', () => {
  it('par défaut : le titre et la personne seulement ; état initial ; origine inchangée', async () => {
    const avant = await app.call('items.list', { projectId: origine });
    const { created } = await reprendre(origine, courant);
    expect(created.map((i) => i.ref)).toEqual(['PP-1', 'PP-2', 'PP-3']);
    expect(await parties(courant)).toEqual([
      { title: NOMS.claire, fields: { personne: NOMS.claire }, state: 'identifiee' },
      { title: 'Riverains du chantier', fields: {}, state: 'identifiee' },
      { title: NOMS.octave, fields: { personne: NOMS.octave }, state: 'identifiee' },
    ]);
    expect(await app.call('items.list', { projectId: origine })).toEqual(avant);
  });

  it('aucun lien RACI, aucune ligne du plan, aucune action n’est copié', async () => {
    await reprendre(origine, courant);
    expect(await app.call('links.list', { projectId: courant })).toEqual([]);
    expect((await app.call('items.list', { projectId: courant })).map((i) => i.typeKey)).toEqual(['partie_prenante', 'partie_prenante', 'partie_prenante']);
    expect((await app.call('projects.get', { id: courant })).moduleData.stakeholders).toBe(false);
  });

  it('appréciations reprises sur choix explicite seulement', async () => {
    await reprendre(origine, courant, { titres: [NOMS.claire], champs: ['personne', 'influence', 'interet', 'attentes'] });
    expect(await parties(courant)).toEqual([{ title: NOMS.claire, fields: { personne: NOMS.claire, influence: 'forte', interet: 'fort', attentes: 'Valider chaque jalon' }, state: 'identifiee' }]);
  });

  it('chaque création est visible à l’historique du projet courant', async () => {
    const { created } = await reprendre(origine, courant, { titres: [NOMS.claire, NOMS.octave] });
    const events = await app.call('history.list', { projectId: courant });
    for (const item of created) expect(events.some((e) => JSON.stringify(e).includes(item.id))).toBe(true);
  });

  it('seconde reprise : les parties prenantes déjà présentes sont signalées et ne sont pas recréées par défaut', async () => {
    await reprendre(origine, courant);
    const { plan, created } = await reprendre(origine, courant);
    expect(plan.candidates.map((c) => c.alreadyThere)).toEqual([true, true, true]);
    expect(created).toEqual([]);
    expect(await parties(courant)).toHaveLength(3);
  });

  it('méthode d’origine différente (« Cinq temps » complétée par l’exemple) : champs de même clé et de même sorte repris', async () => {
    await app.call('methods.importDefinition', { definition: withRecommendedStakeholders({ ...structuredClone(cinqTemps_2_0_0), key: 'test.cinq', version: '1.0.0', name: 'Cinq temps d’essai' }) });
    const autre = (await app.call('projects.create', { name: 'Autre méthode', methodKey: 'test.cinq' })).id;
    await app.call('items.create', { projectId: autre, typeKey: 'partie_prenante', title: NOMS.ines, fields: { personne: NOMS.ines, influence: 'forte', interet: 'moyen' } });
    const { dropped } = await reprendre(autre, courant, { champs: ['personne', 'influence', 'interet'] });
    expect(dropped).toEqual([]);
    expect(await parties(courant)).toEqual([{ title: NOMS.ines, fields: { personne: NOMS.ines, influence: 'forte', interet: 'moyen' }, state: 'identifiee' }]);
  });
});

describe('droits', () => {
  it('un compte ne voit ni dans la liste des projets ni par ses éléments un projet qu’il ne lit pas ; il reprend d’un projet qu’il lit', async () => {
    const lisible = (await app.call('projects.create', { name: 'Projet lisible', methodKey: 'test.parties' })).id;
    await app.call('items.create', { projectId: lisible, typeKey: 'partie_prenante', title: NOMS.ines, fields: { personne: NOMS.ines, influence: 'forte' } });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const scope = (projectId: string) => ({ kind: 'project', projectId }) as const;
    const permissions: AccessPermission[] = [
      { grant: { kind: 'nature', nature: 'read' }, scope: scope(lisible) },
      { grant: { kind: 'nature', nature: 'read' }, scope: scope(courant) },
      { grant: { kind: 'nature', nature: 'write' }, scope: scope(courant) },
    ];
    const role = await app.call('access.createRole', { name: 'Rôle de Lou', permissions });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lou.id });

    expect((await app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Projet courant', 'Projet lisible']);
    const droit = (await app.call('access.myPermissions', { projectId: origine })).capabilities.find((c) => c.method === 'items.list')?.decision;
    expect(['partial', 'denied', 'none', 'no']).toContain(droit ?? 'none');
    expect(['always', 'granted']).not.toContain(droit); // l'écran s'abstient donc d'appeler (`callIfAllowed`)
    await expect(app.call('items.list', { projectId: origine })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const { created } = await reprendre(lisible, courant);
    expect(created.map((i) => [i.title, i.fields, i.createdBy])).toEqual([[NOMS.ines, { personne: NOMS.ines }, 'Lou']]);
  });

  it('lecture seule sur le projet courant : rien n’est créé', async () => {
    await app.call('access.enableTeam', { confirm: true });
    const lise = await app.call('access.createAccount', { name: 'Lise' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lise.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lise.id });
    await expect(reprendre(origine, courant)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await parties(courant)).toEqual([]);
  });
});
