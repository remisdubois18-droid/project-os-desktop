/**
 * T6c (UC-16, UC-37, UC-42) : `board.copyColumn` (la colonne seule) et la copie « avec ses cartes » par le moteur de copie d'une carte de T5
 * (`runCardCopy`, appelé carte par carte comme l'écran) sur l'API réelle. Colonne neuve (identifiant créé à l'origine, nom, rang à droite de la
 * source, limite copiée), ni archivée ni colonne des cartes nouvelles ; source archivée refusée ; plafond de 30 colonnes ; droits par rôle ;
 * projet clos ; ligne de Journal sans nombre ni titre ; cartes archivées non copiées ; ordre conservé ; aucune règle de copie de carte propre à T6.
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { compareFreeColumns } from '../../src/core/domain/board';
import { ALL_RIGHTS, callOf, columnCards, copyLikeTheScreen, setupSort, VIEW } from './t6-tri-montage';
import type { TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import type { Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { displayOrder } from '../../src/core/domain/board-sort';
import { copyColumnName, rankAfterSource } from '../../src/core/domain/board-arrange';
import type { CopyCall } from '../../src/renderer/features/projects/views/card-copy-run';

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
const labels = async (app: BackendApp, projectId: string) => (await app.call('board.get', { projectId, viewKey: VIEW })).columns.sort(compareFreeColumns).map((c) => c.label);
const events = async (app: BackendApp, projectId: string, re: RegExp) => (await app.call('history.list', { projectId, limit: 600 })).filter((e) => re.test(e.action));
const titlesIn = async (app: BackendApp, projectId: string, columnId: string) => (await columnCards(app, projectId, columnId)).sort((a, b) => ((a.rank ?? '') < (b.rank ?? '') ? -1 : (a.rank ?? '') > (b.rank ?? '') ? 1 : 0)).map((c) => c.title);

describe('T6c : copier la colonne seule', () => {
  it('colonne neuve à droite de la source, « Copie de … », limite copiée, ni archivée ni colonne des cartes nouvelles ; les cartes ne bougent pas', async () => {
    const { app, one } = await make();
    await app.call('board.setLimit', { projectId: one.project.id, viewKey: VIEW, columnKey: one.a.id, limit: 7 });
    const itemsBefore = JSON.stringify(await app.call('items.list', { projectId: one.project.id }));
    const { id } = await copyLikeTheScreen(app, one.project.id, one.a.id, false);
    expect(await labels(app, one.project.id)).toEqual(['À faire', 'Copie de À faire', 'En cours', 'Fait']);
    const board = await app.call('board.get', { projectId: one.project.id, viewKey: VIEW });
    expect(board.limits).toEqual(expect.arrayContaining([{ columnKey: one.a.id, limit: 7 }, { columnKey: id, limit: 7 }]));
    const archive = await app.call('board.getArchive', { projectId: one.project.id, viewKey: VIEW });
    expect(archive.columns.map((c) => c.columnId)).not.toContain(id);
    expect(archive.intakeColumnId).not.toBe(id);
    expect(await columnCards(app, one.project.id, id)).toEqual([]);
    expect(JSON.stringify(await app.call('items.list', { projectId: one.project.id }))).toBe(itemsBefore);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
  it('une ligne de Journal du tableau, rattachée au projet, qui cite les deux noms sans nombre ni titre', async () => {
    const { app, one } = await make();
    await copyLikeTheScreen(app, one.project.id, one.a.id, false);
    const lines = await events(app, one.project.id, /^board\.columnCopied$/);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.entityKind).toBe('board');
    expect(lines[0]!.entityId).toBe(one.project.id);
    expect((lines[0]!.data as { summary: string }).summary).toBe('Colonne « À faire » copiée sous le nom « Copie de À faire »');
    expect(JSON.stringify(lines[0]!.data)).not.toMatch(/Alice|Bob|Charlie|\d+ cartes?/);
  });
  it('source archivée refusée (restaurez-la d’abord) ; source inconnue ou d’un autre projet refusée ; nom invalide refusé ; rien d’écrit', async () => {
    const { app, one, two } = await make();
    const params = (sourceId: string, label = 'Copie') => ({ projectId: one.project.id, viewKey: VIEW, sourceId, label, rank: '00000009V' });
    await app.call('board.archiveColumn', { projectId: one.project.id, viewKey: VIEW, id: one.c.id });
    expect((await rejected(app.call('board.copyColumn', params(one.c.id)), 'IMMUTABLE')).message).toBe('Cette colonne est archivée : restaurez-la d’abord.');
    await rejected(app.call('board.copyColumn', params('11111111-1111-4111-8111-111111111111')), 'NOT_FOUND');
    await rejected(app.call('board.copyColumn', params(two.a.id)), 'NOT_FOUND');
    await rejected(app.call('board.copyColumn', params(one.a.id, '   ')), 'VALIDATION');
    await rejected(app.call('board.copyColumn', params(one.a.id, 'Deux\nlignes')), 'VALIDATION');
    await rejected(app.call('board.copyColumn', params(one.a.id, 'x'.repeat(61))), 'VALIDATION');
    expect(await labels(app, one.project.id)).toEqual(['À faire', 'En cours', 'Fait']);
    expect(await events(app, one.project.id, /^board\.columnCopied$/)).toHaveLength(0);
  });
  it('plafond de 30 colonnes, archivées comprises : la 31e est refusée avec la phrase des colonnes archivées', async () => {
    const { app, one } = await make();
    const extra = Array.from({ length: 10 }, (_, i) => ({ label: `E${i}`, rank: `0000001${i}V` }));
    await app.call('board.createColumns', { projectId: one.project.id, viewKey: VIEW, columns: extra });
    await app.call('board.createColumns', { projectId: one.project.id, viewKey: VIEW, columns: extra.map((c) => ({ label: `F${c.label}`, rank: `0000002${c.label.slice(1)}V` })) });
    await app.call('board.createColumns', { projectId: one.project.id, viewKey: VIEW, columns: extra.slice(0, 3).map((c) => ({ label: `G${c.label}`, rank: `0000003${c.label.slice(1)}V` })) });
    expect((await app.call('board.get', { projectId: one.project.id, viewKey: VIEW })).columns).toHaveLength(26);
    await app.call('board.createColumns', { projectId: one.project.id, viewKey: VIEW, columns: [0, 1, 2, 3].map((i) => ({ label: `H${i}`, rank: `0000004${i}V` })) });
    const all = (await app.call('board.get', { projectId: one.project.id, viewKey: VIEW })).columns;
    expect(all).toHaveLength(30);
    await app.call('board.archiveColumn', { projectId: one.project.id, viewKey: VIEW, id: all.find((c) => c.label === 'H0')!.id });
    const err = await rejected(app.call('board.copyColumn', { projectId: one.project.id, viewKey: VIEW, sourceId: one.a.id, label: 'Trop', rank: '00000099V' }), 'VALIDATION');
    expect(err.message).toBe('Un tableau compte 30 colonnes au plus. Les colonnes archivées comptent.');
  }, 120_000);
  it('projet clos : refusé ; lire reste possible', async () => {
    const { app, one } = await make();
    const p = (await app.call('projects.get', { id: one.project.id })).project;
    await app.call('projects.close', { id: one.project.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(app.call('board.copyColumn', { projectId: one.project.id, viewKey: VIEW, sourceId: one.a.id, label: 'Copie', rank: '00000009V' }), 'FORBIDDEN');
    expect(await labels(app, one.project.id)).toEqual(['À faire', 'En cours', 'Fait']);
  });
});

describe('T6c : copier la colonne avec ses cartes (moteur de copie d’une carte de T5, carte par carte)', () => {
  it('les cartes sont copiées dans la colonne neuve, dans le même ordre ; les originaux et les cartes archivées ne bougent pas', async () => {
    const { app, one, charlie, alice, bob } = await make();
    await app.call('board.archiveCards', { projectId: one.project.id, viewKey: VIEW, itemIds: [bob.id] });
    const originals = await titlesIn(app, one.project.id, one.a.id);
    expect(originals).toEqual(['Charlie', 'Alice']);
    const before = JSON.stringify(await Promise.all([charlie, alice, bob].map((c) => app.call('items.get', { id: c.id }))));
    const { id, results } = await copyLikeTheScreen(app, one.project.id, one.a.id, true);
    expect(results.every((r) => r.item && r.failures.length === 0 && r.placed)).toBe(true);
    expect(await titlesIn(app, one.project.id, id)).toEqual(['Charlie', 'Alice']);
    expect(await titlesIn(app, one.project.id, one.a.id)).toEqual(originals);
    expect(JSON.stringify(await Promise.all([charlie, alice, bob].map((c) => app.call('items.get', { id: c.id }))))).toBe(before);
    // La carte archivée n'est pas copiée : le projet compte 3 cartes de plus qu'avant seulement pour les deux copiées.
    const all = (await app.call('items.list', { projectId: one.project.id })).filter((i) => i.typeKey === 'action' && !i.deletedAt);
    expect(all.filter((i) => i.title === 'Bob')).toHaveLength(1);
    expect(all.filter((i) => i.title === 'Charlie')).toHaveLength(2);
    // Les copies ont de nouveaux identifiants et de nouvelles références ; l'étape ne change pas (D-66).
    const copies = (await columnCards(app, one.project.id, id));
    for (const c of copies) expect([charlie.id, alice.id, bob.id]).not.toContain(c.id);
  });
  it('les bornes et la non-atomicité sont celles de T5 : un refus au milieu laisse une copie partielle, dite, sans « tout ou rien » propre à T6', async () => {
    const { app, one } = await make();
    const { id } = await copyLikeTheScreen(app, one.project.id, one.a.id, false);
    let created = 0;
    const flaky = (m: string, p: unknown) => {
      if (m === 'items.create' && ++created > 2) return Promise.reject(Object.assign(new Error('Refus simulé de la création'), { code: 'FORBIDDEN' }));
      return callOf(app)(m, p);
    };
    const { runCardCopy } = await import('../../src/renderer/features/projects/views/card-copy-run');
    const detail = await app.call('projects.get', { id: one.project.id });
    const type = detail.method.definition.objectTypes.find((t) => t.key === 'action')!;
    const items = (await app.call('items.list', { projectId: one.project.id })).filter((i) => ['Charlie', 'Alice', 'Bob'].includes(i.title));
    const results = [];
    for (const [i, item] of items.entries()) {
      const r = await runCardCopy(flaky, item, type, { viewKey: VIEW, columnId: id, rank: `W${i}` }, ALL_RIGHTS);
      results.push(r);
      if (!r.item) break;
    }
    expect(results.map((r) => !!r.item)).toEqual([true, true, false]);
    expect(await columnCards(app, one.project.id, id)).toHaveLength(2);
  });
});

describe('copier la colonne avec ses cartes, en un seul lot (DATA-01, D-351)', () => {
  const RUNTIME = { run: '../../src/renderer/features/projects/views/column-copy-run' };
  type CopyColumnFn = (call: CopyCall, atomic: unknown, a: unknown) => Promise<{ id: string; results: unknown[] }>;
  const screenCopy = async (app: BackendApp, projectId: string, sourceId: string, lot: unknown) => {
    const { copyColumn } = (await import(RUNTIME.run)) as { copyColumn: CopyColumnFn };
    const board = await app.call('board.get', { projectId, viewKey: VIEW });
    const rank = rankAfterSource(board.columns, sourceId);
    if (!rank.ok) throw new Error(rank.message);
    const detail = await app.call('projects.get', { id: projectId });
    const types = detail.method.definition.objectTypes as ObjectTypeDef[];
    const items = (await app.call('items.list', { projectId })) as Item[];
    const cards = displayOrder(await columnCards(app, projectId, sourceId)).map((c) => {
      const item = items.find((i) => i.id === c.id)!;
      return { item, type: types.find((t) => t.key === item.typeKey)!, rank: c.rank };
    });
    const source = board.columns.find((c) => c.id === sourceId)!;
    return copyColumn(callOf(app), lot, { projectId, viewKey: VIEW, sourceId, label: copyColumnName(source.label), rank: rank.rank, cards, rights: ALL_RIGHTS });
  };
  const count = (app: BackendApp, sql: string) => app.requireSession().db.get<{ n: number }>(sql)!.n;

  it('une carte refusée au milieu : ni la colonne ni aucune carte ne sont créées, et la phrase nomme la carte', async () => {
    const { app, one } = await make();
    const before = { items: count(app, 'SELECT COUNT(*) AS n FROM items'), columns: await labels(app, one.project.id), events: count(app, 'SELECT COUNT(*) AS n FROM events') };
    let creates = 0;
    const lot = await lotOf<CopyCall>(app, { fail: (m) => m === 'items.create' && ++creates === 2 });
    const failed = await screenCopy(app, one.project.id, one.a.id, lot).catch((e: Error) => e);
    expect(failed).toBeInstanceOf(Error);
    expect((failed as Error).message).toMatch(/^la carte .+ n’a pas pu être copiée \(Refus simulé\)\. Rien n’a été créé\.$/);
    expect(count(app, 'SELECT COUNT(*) AS n FROM items')).toBe(before.items);
    expect(await labels(app, one.project.id)).toEqual(before.columns);
    expect(count(app, 'SELECT COUNT(*) AS n FROM events')).toBe(before.events);
  });

  it('coupure avant la validation : rien ; lot validé : la colonne et toutes ses cartes', async () => {
    const { app, one } = await make();
    const items = count(app, 'SELECT COUNT(*) AS n FROM items');
    const cut = await screenCopy(app, one.project.id, one.a.id, await lotOf<CopyCall>(app, { cut: true })).catch((e: Error) => e);
    expect((cut as Error).message).toBe('L’enregistrement n’a pas abouti (Coupure simulée avant la validation) : rien n’a été écrit. Recommencez.');
    expect(count(app, 'SELECT COUNT(*) AS n FROM items')).toBe(items);
    const done = await screenCopy(app, one.project.id, one.a.id, await lotOf<CopyCall>(app));
    // « À faire » porte trois cartes (Charlie, Alice, Bob) ; la note n'est pas une carte du tableau.
    expect(await titlesIn(app, one.project.id, done.id)).toEqual(await titlesIn(app, one.project.id, one.a.id));
    expect(done.results).toHaveLength(3);
    expect(await labels(app, one.project.id)).toEqual(['À faire', 'Copie de À faire', 'En cours', 'Fait']);
  });
});
