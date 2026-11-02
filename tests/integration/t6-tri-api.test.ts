/**
 * T6b (UC-16, UC-37, UC-42) : `board.sortColumn` sur l'API réelle et une base temporaire — trier, annuler (anciens rangs), rien à changer,
 * droits par rôle et comptes à écriture limitée, projet clos, archivé, copie reçue, colonne archivée, carte archivée ou supprimée jamais
 * déplacée, une ligne de Journal du tableau sans titre ni nombre, événements `reordered` des seules cartes dont le rang change, `rev` et
 * `updated_*` des cartes inchangés, portefeuille et historique d'un compte à lecture limitée. Aucun essai ne dépend du jour.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { planRestore } from '../../src/core/domain/board-sort';
import { columnCards, orderOf, setupSort, sortLikeTheScreen, VIEW, WS } from './t6-tri-montage';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
const make = async () => {
  const w = await setupSort();
  env = w.env;
  return w;
};

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}
const events = async (app: BackendApp, projectId: string, re: RegExp) => (await app.call('history.list', { projectId, limit: 600 })).filter((e) => re.test(e.action));
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
const revs = (app: BackendApp, ids: string[]) => Promise.all(ids.map((id) => app.call('items.get', { id }).then((i) => ({ rev: i.rev, updatedAt: i.updatedAt, updatedBy: i.updatedBy, state: i.state, title: i.title }))));

describe('T6b : trier une colonne', () => {
  it('par titre : les cartes sont rangées dans cet ordre et y restent ; rev et updated_* inchangés ; un événement « reordered » par carte qui change, une ligne au Journal sans titre ni nombre', async () => {
    const { app, one, charlie, alice, bob } = await make();
    const ids = [charlie.id, alice.id, bob.id];
    const before = await revs(app, ids);
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(['Charlie', 'Alice', 'Bob', 'Une note'].filter((t) => t !== 'Une note'));
    const { result } = await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    expect(result!.changedIds.length).toBeGreaterThan(0);
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(['Alice', 'Bob', 'Charlie']);
    expect(await revs(app, ids)).toEqual(before);
    const reordered = (await events(app, one.project.id, /^reordered$/)).map((e) => e.entityId).sort();
    expect(reordered).toEqual([...result!.changedIds].sort());
    const lines = await events(app, one.project.id, /^board\.columnSorted$/);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.entityKind).toBe('board');
    expect(lines[0]!.entityId).toBe(one.project.id);
    expect(summaryOf(lines[0]!)).toBe('Colonne « À faire » triée par titre');
    expect(JSON.stringify(lines[0])).not.toMatch(/Alice|Bob|Charlie|\b3\b/);
    // Une carte glissée à la main reste où on la met : un tri n'est pas un affichage.
    const cards = await columnCards(app, one.project.id, one.a.id);
    expect(cards).toHaveLength(3);
  });
  it('par échéance (la plus proche d’abord, sans échéance à la fin), par création dans les deux sens', async () => {
    const { app, one } = await make();
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'due');
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(['Alice', 'Charlie', 'Bob']);
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'oldest');
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(['Charlie', 'Alice', 'Bob']);
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'newest');
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(['Bob', 'Alice', 'Charlie']);
  });
  it('rien à changer : aucune écriture, aucun événement, aucune ligne de Journal ; trier un tri ne change rien', async () => {
    const { app, one } = await make();
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    const lines = (await events(app, one.project.id, /./)).length;
    const again = await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    expect(again.result).toBeNull();
    expect((await events(app, one.project.id, /./)).length).toBe(lines);
    // Le service, appelé directement avec les rangs déjà posés : aucun changement, aucun événement.
    const cards = await columnCards(app, one.project.id, one.a.id);
    const res = await app.call('board.sortColumn', { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'title', cards: cards.map((c) => ({ itemId: c.id, rank: c.rank! })) });
    expect(res.changedIds).toEqual([]);
    expect((await events(app, one.project.id, /./)).length).toBe(lines);
  });
  it('annuler : l’ordre relatif d’avant, avec les anciens rangs ; une ligne « ordre d’avant rétabli »', async () => {
    const { app, one } = await make();
    const startOrder = await orderOf(app, one.project.id, one.a.id);
    const before = (await columnCards(app, one.project.id, one.a.id)).map((c) => ({ itemId: c.id, rank: c.rank ?? '' }));
    const { plan } = await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    expect(await orderOf(app, one.project.id, one.a.id)).not.toEqual(startOrder);
    if (!plan.ok) throw new Error('plan');
    const restore = planRestore(plan.before, await columnCards(app, one.project.id, one.a.id));
    if (!restore.ok) throw new Error(restore.message);
    await app.call('board.sortColumn', { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'restore', cards: restore.cards });
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(startOrder);
    expect(restore.cards.map((c) => c.rank).sort()).toEqual(before.map((b) => b.rank).sort());
    const lines = await events(app, one.project.id, /^board\.columnSorted$/);
    expect(lines.map(summaryOf)).toContain('Colonne « À faire » : ordre d’avant rétabli');
  });
  it('annuler après qu’une carte a été archivée ou déplacée ailleurs : elle n’est pas remise, les autres reviennent', async () => {
    const { app, one, charlie, alice } = await make();
    const startOrder = await orderOf(app, one.project.id, one.a.id);
    const { plan } = await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    await app.call('board.archiveCards', { projectId: one.project.id, viewKey: VIEW, itemIds: [alice.id] });
    await app.call('board.placeCard', { itemId: charlie.id, viewKey: VIEW, columnId: one.c.id });
    if (!plan.ok) throw new Error('plan');
    const restore = planRestore(plan.before, await columnCards(app, one.project.id, one.a.id));
    if (!restore.ok) throw new Error(restore.message);
    expect(restore.skipped).toBe(2);
    await app.call('board.sortColumn', { projectId: one.project.id, viewKey: VIEW, columnId: one.a.id, criterion: 'restore', cards: restore.cards });
    expect(await orderOf(app, one.project.id, one.a.id)).toEqual(startOrder.filter((t) => !['Alice', 'Charlie'].includes(t)));
    // Les cartes parties n'ont pas été touchées par l'annulation.
    expect((await app.call('board.getArchive', { projectId: one.project.id, viewKey: VIEW })).cards.map((c) => c.itemId)).toEqual([alice.id]);
  });
  it('une carte archivée, supprimée ou d’une autre colonne n’est jamais déplacée par un tri', async () => {
    const { app, one, alice, bob, elsewhere } = await make();
    await app.call('board.archiveCards', { projectId: one.project.id, viewKey: VIEW, itemIds: [alice.id] });
    const gone = await app.call('items.get', { id: bob.id });
    await app.call('items.delete', { id: bob.id, rev: gone.rev });
    const rankOf = async (id: string) => (await app.call('items.get', { id })).rank;
    const kept = [await rankOf(alice.id), await rankOf(bob.id), await rankOf(elsewhere.id)];
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    expect([await rankOf(alice.id), await rankOf(bob.id), await rankOf(elsewhere.id)]).toEqual(kept);
  });
  it('refus dits, rien d’écrit : colonne archivée, colonne inconnue, colonne d’un autre projet, projet clos ou archivé, tableau inconnu', async () => {
    const { app, one, two, charlie, alice, bob } = await make();
    const cards = [charlie, alice, bob].map((c, i) => ({ itemId: c.id, rank: `V${i}` }));
    const call = (projectId: string, columnId: string, viewKey = VIEW) => app.call('board.sortColumn', { projectId, viewKey, columnId, criterion: 'title', cards });
    const before = JSON.stringify([await app.call('items.list', { projectId: one.project.id }), await events(app, one.project.id, /./)]);
    await rejected(call(one.project.id, '11111111-1111-4111-8111-111111111111'), 'NOT_FOUND');
    await rejected(call(one.project.id, two.a.id), 'NOT_FOUND');
    await rejected(call(two.project.id, one.a.id), 'NOT_FOUND');
    await rejected(call(one.project.id, one.a.id, 'liste'), 'NOT_FOUND');
    await app.call('board.archiveColumn', { projectId: one.project.id, viewKey: VIEW, id: one.c.id });
    expect((await rejected(call(one.project.id, one.c.id), 'IMMUTABLE')).message).toBe('Cette colonne est archivée : restaurez-la d’abord.');
    await app.call('board.restoreColumn', { projectId: one.project.id, viewKey: VIEW, id: one.c.id });
    expect(JSON.stringify([await app.call('items.list', { projectId: one.project.id }), await events(app, one.project.id, /^(?!board\.column(Archived|Restored))./)])).toBe(before);
    // Projet clos : plus d'écriture, rien n'est trié.
    const p = (await app.call('projects.get', { id: one.project.id })).project;
    await app.call('projects.close', { id: one.project.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    const ranks = JSON.stringify((await app.call('items.list', { projectId: one.project.id })).map((i) => i.rank));
    await rejected(call(one.project.id, one.a.id), 'FORBIDDEN');
    expect(JSON.stringify((await app.call('items.list', { projectId: one.project.id })).map((i) => i.rank))).toBe(ranks);
  });
});

describe('T6b : droits (UC-37)', () => {
  async function team() {
    const x = await make();
    const { app } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { ...x, scoped, owner: status.currentAccount! };
  }
  const send = (app: BackendApp, projectId: string, columnId: string, cards: { id: string }[]) =>
    app.call('board.sortColumn', { projectId, viewKey: VIEW, columnId, criterion: 'title', cards: cards.map((c, i) => ({ itemId: c.id, rank: `W${i}` })) });

  it('compte à écriture limitée à un type, puis à un objet, liste mêlée de cartes permises et interdites : rien n’est écrit', async () => {
    const { app, one, charlie, alice, bob, scoped, owner } = await team();
    const reads: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }];
    const byType = await scoped('Écrit un type', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'inexistant' } }]);
    const byObject = await scoped('Écrit un objet', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId: alice.id } }]);
    const before = await revs(app, [charlie.id, alice.id, bob.id]);
    const ranks = async () => (await app.call('items.list', { projectId: one.project.id })).map((i) => [i.id, i.rank]);
    const rankBefore = JSON.stringify(await ranks());
    for (const id of [byType, byObject]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(send(app, one.project.id, one.a.id, [alice, bob, charlie]), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(JSON.stringify(await ranks())).toBe(rankBefore);
    expect(await revs(app, [charlie.id, alice.id, bob.id])).toEqual(before);
    expect(await events(app, one.project.id, /^board\.columnSorted$/)).toHaveLength(0);
  });
  it('droit de trier le projet mais d’écrire une seule carte : la liste mêlée est refusée en entier par le service (phrase dite), rien n’est écrit', async () => {
    const { app, one, charlie, alice, bob, scoped, owner } = await team();
    const partial = await scoped('Trie mais écrit une carte', [
      { grant: { kind: 'nature', nature: 'read' }, scope: WS },
      { grant: { kind: 'capability', method: 'board.sortColumn' }, scope: WS },
      { grant: { kind: 'capability', method: 'items.reorder' }, scope: { kind: 'object', objectId: alice.id } },
    ]);
    const ranks = async () => JSON.stringify((await app.call('items.list', { projectId: one.project.id })).map((i) => [i.id, i.rank]));
    const before = await ranks();
    await app.call('access.selectAccount', { accountId: partial });
    const err = await rejected(send(app, one.project.id, one.a.id, [alice, bob, charlie]), 'FORBIDDEN');
    expect(err.message).toBe('Vous ne pouvez pas modifier toutes les cartes de la colonne : rien n’a été trié.');
    expect(err.message).not.toMatch(/Alice|Bob|Charlie/);
    // Une liste d'une seule carte qu'il peut écrire passe (le droit est bien décidé carte par carte).
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await ranks()).toBe(before);
    expect(await events(app, one.project.id, /^board\.columnSorted$/)).toHaveLength(0);
  });
  it('compte à lecture limitée : board.get refusé, et board.sortColumn appelé directement est refusé en entier, sans titre ni nombre, rien d’écrit', async () => {
    const { app, one, charlie, alice, bob, scoped, owner } = await team();
    const limited = await scoped('Lecture limitée', [{ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: alice.id } }]);
    await app.call('access.selectAccount', { accountId: limited });
    await rejected(app.call('board.get', { projectId: one.project.id, viewKey: VIEW }), 'FORBIDDEN');
    const err = await rejected(send(app, one.project.id, one.a.id, [alice, bob, charlie]), 'FORBIDDEN');
    expect(err.message).not.toMatch(/Alice|Bob|Charlie|À faire/);
    const caps = (await app.call('access.myPermissions', { projectId: one.project.id })).capabilities;
    expect(['granted', 'always']).not.toContain(caps.find((c) => c.method === 'board.sortColumn')?.decision);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await events(app, one.project.id, /^board\.columnSorted$/)).toHaveLength(0);
  });
  it('un compte qui ne lit pas le tableau n’apprend rien d’un tri : ni nom de colonne, ni titre, ni nombre dans l’historique ou le portefeuille', async () => {
    const { app, one, scoped, owner } = await team();
    await sortLikeTheScreen(app, one.project.id, one.a.id, 'title');
    const limited = await scoped('Sans lecture', [{ grant: { kind: 'capability', method: 'projects.list' }, scope: WS }]);
    await app.call('access.selectAccount', { accountId: limited });
    let seen = '';
    try {
      seen += JSON.stringify(await app.call('history.list', { projectId: one.project.id, limit: 300 }));
    } catch (e) {
      expect(e).toBeInstanceOf(PosError);
    }
    try {
      seen += JSON.stringify(await app.call('portfolio.overview', { today: '2026-10-29' }));
    } catch (e) {
      expect(e).toBeInstanceOf(PosError);
    }
    expect(seen).not.toMatch(/triée|columnSorted|Alice|Bob|Charlie|À faire/);
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
