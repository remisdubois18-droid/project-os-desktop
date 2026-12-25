/**
 * Fiches de personnes uniques (audit 2026-12-11, DATA-02, D-319) contre le vrai serveur :
 * - un champ « personne » porte le nom exact d'une fiche : un nom inconnu inscrit une fiche, une autre écriture confirmée est remplacée par
 *   le nom de sa personne, un nom qui ne diffère que par la casse ou les accents est refusé (rien n'est deviné) ;
 * - renommer une fiche réécrit ses champs dans tous les projets (un événement « modifié » par élément), une fusion aussi ;
 * - une fiche citée ne se retire pas ;
 * - « Mon travail » (vrai code de l'écran, `loadMyWork` + `currentPerson`) suit la fiche « moi » renommée : aucune action ne disparaît.
 * Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: (method: string, params: unknown, options?: unknown) => current!.invoke(method, params, options as never),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
type Me = { name: string; accountId: string | null };
let loadMyWork: (resolveMe?: () => Promise<Me | null>) => Promise<{ projects: { project: { name: string }; mine?: { itemIds: string[] } }[] }>;
let currentPerson: () => Promise<Me | null>;
/** Ici on écrit au serveur sans passer par l'écran, qui oublierait ses lectures communes (RCI-06). */
let forgetSharedReads: () => void;
const MY_WORK = '../../src/renderer/features/my-work/data';
const SHARED_READS = '../../src/renderer/api/shared-reads';
beforeAll(async () => {
  ({ loadMyWork, currentPerson } = (await import(MY_WORK)) as never);
  ({ forgetSharedReads } = (await import(SHARED_READS)) as never);
});

let env: TestEnv | undefined;
beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 14, 10, 0, 0) }));
afterEach(() => {
  current = null;
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const METHOD = pilotageSimpleMethod();
const listed = async (a: BackendApp) => (await a.call('people.list')).people.map((p) => [p.name, p.me]);

async function world() {
  env = testEnv();
  const a = env.makeApp();
  current = a;
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: METHOD.key, fields: {} });
  const action = (projectId: string, title: string, responsable?: string) => a.call('items.create', { projectId, typeKey: 'action', title, fields: responsable ? { responsable } : {} });
  return { a, alpha, beta, action };
}

describe('D-319 : un champ « personne » porte le nom exact d’une fiche', () => {
  it('nom inconnu : une fiche est inscrite ; nom de la liste : gardé ; autre écriture confirmée : remplacée par le nom de la personne', async () => {
    const { a, alpha, action } = await world();
    const one = await action(alpha.id, 'Câblage', ' Camille Auditrice ');
    expect(one.fields.responsable).toBe('Camille Auditrice');
    expect(await listed(a)).toEqual([['Camille Auditrice', false]]);
    await action(alpha.id, 'Recette', 'Camille Auditrice');
    expect((await a.call('people.list')).people).toHaveLength(1);
    await a.call('people.merge', { keep: 'Camille Auditrice', absorb: 'C. Auditrice', confirmed: true });
    const viaAlias = await action(alpha.id, 'Plan', 'C. Auditrice');
    expect(viaAlias.fields.responsable).toBe('Camille Auditrice');
    // Modifier un autre champ ne touche pas au responsable.
    const upd = await a.call('items.update', { id: viaAlias.id, rev: viaAlias.rev, fields: { charge: 2 } });
    expect(upd.fields.responsable).toBe('Camille Auditrice');
  });

  it('nom voisin (casse, accents) : refusé avec la personne de la liste ; inscrire d’abord l’autre personne le permet', async () => {
    const { a, alpha, action } = await world();
    await a.call('people.add', { name: 'Camille Auditrice' });
    await expect(action(alpha.id, 'Câblage', 'camille auditrice')).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [{ path: 'fields.responsable', message: expect.stringContaining('« camille auditrice » ressemble à « Camille Auditrice »') }],
    });
    expect((await a.call('people.list')).people).toHaveLength(1);
    await a.call('people.add', { name: 'camille auditrice' });
    expect((await action(alpha.id, 'Câblage', 'camille auditrice')).fields.responsable).toBe('camille auditrice');
  });

  it('renommer une fiche réécrit ses champs dans tous les projets, avec un événement par élément ; les autres restent intacts', async () => {
    const { a, alpha, beta, action } = await world();
    const i1 = await action(alpha.id, 'Câblage', 'Paul');
    const i2 = await action(beta.id, 'Fibre', 'Paul');
    const i3 = await action(beta.id, 'Baies', 'Claire');
    const paul = (await a.call('people.list')).people.find((p) => p.name === 'Paul')!;
    const before = a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'updated'")!.n;
    await a.call('people.rename', { id: paul.id, name: 'Paul Durand' });
    expect((await a.call('items.get', { id: i1.id })).fields.responsable).toBe('Paul Durand');
    expect((await a.call('items.get', { id: i2.id })).fields.responsable).toBe('Paul Durand');
    const kept = await a.call('items.get', { id: i3.id });
    expect({ who: kept.fields.responsable, rev: kept.rev }).toEqual({ who: 'Claire', rev: i3.rev });
    const after = a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item' AND action = 'updated'")!.n;
    expect(after - before).toBe(2);
    expect(await listed(a)).toEqual([['Claire', false], ['Paul Durand', false]]);
  });

  it('fusion de deux fiches : les champs de la fiche absorbée prennent le nom de la fiche gardée', async () => {
    const { a, alpha, action } = await world();
    await a.call('people.add', { name: 'Jean Martin' });
    const item = await action(alpha.id, 'Serveurs', 'J. Martin');
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect((await a.call('items.get', { id: item.id })).fields.responsable).toBe('Jean Martin');
    expect((await a.call('people.list')).people.map((p) => [p.name, p.aliases.map((x) => x.name)])).toEqual([['Jean Martin', ['J. Martin']]]);
  });

  it('fusion d’un nom hors liste (valeur ancienne) : les champs qui le portent prennent le nom de la fiche gardée', async () => {
    const { a, alpha, action } = await world();
    await a.call('people.add', { name: 'Camille Auditrice' });
    const item = await action(alpha.id, 'Audit');
    a.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ responsable: 'C. Auditrice' }), item.id);
    await a.call('people.merge', { keep: 'Camille Auditrice', absorb: 'C. Auditrice', confirmed: true });
    expect((await a.call('items.get', { id: item.id })).fields.responsable).toBe('Camille Auditrice');
  });

  it('renommer une fiche au plafond d’autres écritures est refusé (l’ancien nom ne serait pas gardé)', async () => {
    const { a } = await world();
    await a.call('people.add', { name: 'Paul' });
    for (let i = 0; i < 50; i += 1) await a.call('people.merge', { keep: 'Paul', absorb: `P${i}`, confirmed: true });
    const paul = (await a.call('people.list')).people[0]!;
    await expect(a.call('people.rename', { id: paul.id, name: 'Paul Durand' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('une fiche citée ne se retire pas ; libérée, elle se retire', async () => {
    const { a, alpha, action } = await world();
    const item = await action(alpha.id, 'Câblage', 'Paul');
    const paul = (await a.call('people.list')).people[0]!;
    await expect(a.call('people.remove', { id: paul.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('« Paul » est citée dans 1 élément') });
    await a.call('items.update', { id: item.id, rev: item.rev, fields: { responsable: null } });
    expect(await a.call('people.remove', { id: paul.id })).toMatchObject({ people: [] });
  });

  it('« Mon travail » suit la fiche « moi » renommée : ses actions restent listées', async () => {
    const { a, alpha, beta, action } = await world();
    const me = (await a.call('profile.get')).name;
    const mine1 = await action(alpha.id, 'Câblage', me);
    const mine2 = await action(beta.id, 'Fibre', me);
    await action(beta.id, 'Baies', 'Claire');
    // Sans marque enregistrée, « moi » est la fiche qui porte le nom du profil.
    expect(await listed(a)).toEqual(expect.arrayContaining([[me, true], ['Claire', false]]));
    const ids = async () => (await loadMyWork(currentPerson)).projects.flatMap((p) => p.mine?.itemIds ?? []).sort();
    expect(await ids()).toEqual([mine1.id, mine2.id].sort());
    const fiche = (await a.call('people.list')).people.find((p) => p.me)!;
    await a.call('people.rename', { id: fiche.id, name: 'Rémi Nouveau Nom' });
    forgetSharedReads();
    expect(await listed(a)).toEqual(expect.arrayContaining([['Rémi Nouveau Nom', true]]));
    expect(await currentPerson()).toEqual({ name: 'Rémi Nouveau Nom', otherNames: [me] });
    expect(await ids()).toEqual([mine1.id, mine2.id].sort());
    // Choisir une autre fiche « moi » : la marque la suit.
    const claire = (await a.call('people.list')).people.find((p) => p.name === 'Claire')!;
    expect((await a.call('people.setMe', { id: claire.id })).people.filter((p) => p.me).map((p) => p.name)).toEqual(['Claire']);
    forgetSharedReads();
    expect((await ids()).length).toBe(1);
  });
});
