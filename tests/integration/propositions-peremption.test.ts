/**
 * Péremption d'une proposition jugée sur ce qu'elle change (D-584) : une proposition de modification ou de changement de statut ne se
 * périme que si la valeur qu'elle remplace a changé depuis, ou si l'élément est supprimé. L'acceptation écrit avec la révision du moment,
 * dans la même transaction, et passe par les services ordinaires (règles, statuts, droits du projet).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues, Item, Proposal } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';
import { echanger, fermerPostes, memeEtat, partage, type Poste } from '../helpers/postes';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let item: Item;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' })).id;
  item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire', fields: { echeance: '2026-12-28', priorite: 'normale' } });
});
afterEach(() => env.cleanup());

const src = { sourceKind: 'ai', sourceExcerpt: 'Conversation' };
const get = (id = item.id) => app.call('items.get', { id });
const read = async (id: string): Promise<Proposal> => (await app.call('proposals.list', { projectId })).find((p) => p.id === id)!;
const proposeFields = async (fields: FieldValues, title?: string) => {
  const now = await get();
  return app.call('proposals.create', { projectId, ...src, kind: 'update', itemId: item.id, baseRev: now.rev, payload: { ...(title ? { title } : {}), fields } });
};
const proposeState = async (to: string, id = item.id) => {
  const now = await get(id);
  return app.call('proposals.create', { projectId, ...src, kind: 'transition', itemId: id, baseRev: now.rev, to });
};
const edit = async (patch: { title?: string; fields?: FieldValues }) => app.call('items.update', { id: item.id, rev: (await get()).rev, ...patch });
const refused = (id: string) => expect(app.call('proposals.accept', { id })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('périmée') });

describe('un changement étranger à la proposition ne la périme pas', () => {
  it('statut accepté d’abord : l’échéance proposée en même temps reste acceptable, et rien d’autre n’est écrasé', async () => {
    const due = await proposeFields({ echeance: '2027-01-08' });
    const state = await proposeState('en_cours');
    await app.call('proposals.accept', { id: state.id });
    await edit({ title: 'Relancer le prestataire (deuxième fois)', fields: { priorite: 'haute' } });

    expect((await read(due.id)).stale).toBe(false);
    const r = await app.call('proposals.accept', { id: due.id });
    expect(r.item).toMatchObject({ state: 'en_cours', title: 'Relancer le prestataire (deuxième fois)', fields: expect.objectContaining({ echeance: '2027-01-08', priorite: 'haute' }) });
  });

  it('un changement de statut proposé reste acceptable après une saisie dans la fiche, même quand cette saisie le débloquait', async () => {
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergement', fields: { decideur: 'Camille' } });
    const p = await proposeState('prise', decision.id);
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    await app.call('items.update', { id: decision.id, rev: decision.rev, fields: { date_decision: '2026-12-24' } });
    expect((await read(p.id)).stale).toBe(false);
    expect((await app.call('proposals.accept', { id: p.id })).item.state).toBe('prise');
  });

  it('valeur changée puis remise comme avant : la proposition vaut de nouveau', async () => {
    const p = await proposeFields({ echeance: '2027-01-08' });
    await edit({ fields: { echeance: '2027-02-01' } });
    expect((await read(p.id)).stale).toBe(true);
    await edit({ fields: { echeance: '2026-12-28' } });
    expect((await read(p.id)).stale).toBe(false);
  });

  it('champ vide à la proposition et toujours vide : pas périmée', async () => {
    const p = await proposeFields({ responsable: 'Camille' });
    await edit({ fields: { priorite: 'basse' } });
    expect((await read(p.id)).stale).toBe(false);
    expect((await app.call('proposals.accept', { id: p.id })).item.fields).toMatchObject({ responsable: 'Camille', priorite: 'basse' });
  });
});

describe('ce que la proposition change a changé : périmée, rien n’est écrasé', () => {
  it('valeur du champ, titre, ou un seul des champs proposés', async () => {
    const due = await proposeFields({ echeance: '2027-01-08' });
    const title = await proposeFields({}, 'Relancer le prestataire par écrit');
    const both = await proposeFields({ echeance: '2027-01-08', priorite: 'haute' });
    await edit({ title: 'Appeler le prestataire', fields: { echeance: '2026-12-30' } });
    for (const p of [due, title, both]) {
      expect((await read(p.id)).stale).toBe(true);
      await refused(p.id);
    }
    expect(await get()).toMatchObject({ title: 'Appeler le prestataire', fields: expect.objectContaining({ echeance: '2026-12-30', priorite: 'normale' }) });
  });

  it('valeur proposée déjà saisie à la main, ou statut déjà atteint : plus rien à accepter', async () => {
    const due = await proposeFields({ echeance: '2027-01-08' });
    const state = await proposeState('en_cours');
    await edit({ fields: { echeance: '2027-01-08' } });
    await app.call('items.transition', { id: item.id, rev: (await get()).rev, to: 'en_cours' });
    await refused(due.id);
    await refused(state.id);
  });

  it('élément supprimé', async () => {
    const p = await proposeFields({ echeance: '2027-01-08' });
    await app.call('items.delete', { id: item.id, rev: (await get()).rev });
    expect((await read(p.id)).stale).toBe(true);
    await refused(p.id);
  });

  it('valeurs d’avant absentes, incomplètes ou d’une autre forme : périmée par prudence', async () => {
    const p = await proposeFields({ echeance: '2027-01-08' });
    const state = await proposeState('en_cours');
    for (const expected of [null, '[]', '"texte"', '{}', '{"fields":{}}', '{"fields":[]}', '{"fields":{"priorite":"normale"}}', '{"title":3,"fields":{"echeance":"2026-12-28"}}']) {
      app.requireSession().db.run('UPDATE proposals SET expected = ? WHERE id IN (?, ?)', expected, p.id, state.id);
      expect((await read(p.id)).stale, String(expected)).toBe(true);
      expect((await read(state.id)).stale, String(expected)).toBe(true);
    }
    await refused(p.id);
    await refused(state.id);
  });
});

describe('acceptations concurrentes et contrôles rejoués', () => {
  it('deux acceptations en même temps : la même ne passe qu’une fois, deux propositions du même champ non plus', async () => {
    const a = await proposeFields({ echeance: '2027-01-08' });
    const b = await proposeFields({ echeance: '2027-03-01' });
    const outcomes = await Promise.allSettled([app.call('proposals.accept', { id: a.id }), app.call('proposals.accept', { id: a.id }), app.call('proposals.accept', { id: b.id })]);
    expect(outcomes.map((o) => o.status)).toEqual(['fulfilled', 'rejected', 'rejected']);
    expect((await get()).fields.echeance).toBe('2027-01-08');
    expect((await read(b.id)).status).toBe('pending');
  });

  it('projet clôturé depuis : refusé comme toute écriture, même si la valeur n’a pas bougé', async () => {
    const p = await proposeFields({ echeance: '2027-01-08' });
    await edit({ fields: { priorite: 'haute' } });
    app.requireSession().db.run("UPDATE projects SET status = 'closed' WHERE id = ?", projectId);
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await get()).fields.echeance).toBe('2026-12-28');
  });

  it('une politique, que personne ne relit, n’applique que sur la révision lue ; la proposition reste à une personne', async () => {
    const s = app.requireSession();
    const operation = { kind: 'extension' as const, operationId: 'exec-1', accountId: 'compte', accountName: 'Camille', label: 'Extension « essai »' };
    const now = await get();
    const p = await app.call('proposals.create', { projectId, sourceKind: 'extension', kind: 'update', itemId: item.id, baseRev: now.rev, payload: { fields: { echeance: '2027-01-08' } } });
    await edit({ fields: { priorite: 'haute' } });
    expect(() => s.runServiceOperation(operation, () => s.proposals.applyByPolicy({ id: p.id, policyRef: 'Politique A' }))).toThrow(/validation par une personne/);
    expect(await read(p.id)).toMatchObject({ status: 'pending', stale: false });
    expect((await app.call('proposals.accept', { id: p.id })).item.fields).toMatchObject({ echeance: '2027-01-08', priorite: 'haute' });
  });
});

describe('mode équipe : chaque ordinateur juge sur les valeurs, pas sur sa révision', () => {
  afterEach(fermerPostes);

  it('une valeur changée ailleurs périme la proposition partout ; un autre changement ne la périme nulle part', async () => {
    const { postes: liste, scope, projet, fiche } = await partage('Ana', 'Bao');
    const [a, b] = liste as [Poste, Poste];
    const lire = (p: Poste) => p.app.call('items.get', { id: fiche });
    const proposer = async (fields: FieldValues) =>
      a.app.call('proposals.create', { projectId: projet, sourceKind: 'meeting', kind: 'update', itemId: fiche, baseRev: (await lire(a)).rev, payload: { fields } });
    const vue = async (p: Poste, id: string) => (await p.app.call('proposals.list', { projectId: projet })).find((x) => x.id === id)!;

    // Au même moment : Ana propose une échéance, Bao en écrit une autre et change le titre.
    const due = await proposer({ echeance: '2027-01-08' });
    const priorite = await proposer({ priorite: 'haute' });
    await b.app.call('items.update', { id: fiche, rev: (await lire(b)).rev, title: 'Écrire le cahier', fields: { echeance: '2026-12-30' } });
    echanger(liste);

    for (const p of [a, b]) {
      expect((await vue(p, due.id)).stale, p.nom).toBe(true);
      expect((await vue(p, priorite.id)).stale, p.nom).toBe(false);
      await expect(p.app.call('proposals.accept', { id: due.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    }
    await b.app.call('proposals.accept', { id: priorite.id });
    echanger(liste);
    memeEtat(liste, scope);
    expect(await lire(a)).toMatchObject({ title: 'Écrire le cahier', fields: expect.objectContaining({ echeance: '2026-12-30', priorite: 'haute' }) });
  }, 60_000);
});
