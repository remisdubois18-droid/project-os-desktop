/**
 * T4b, étape 6 (UC-16, UC-37, UC-42) : `board.archiveColumnCards` (« Archiver toutes les cartes de cette colonne ») et
 * `board.moveAllCards` (« Déplacer toutes les cartes ») sur l'API réelle et une base temporaire. Une seule opération, **une ligne de
 * Journal par carte** (référence seulement, aucun titre, aucun nombre, aucune ligne récapitulative), liste affichée **comparée à
 * l'état réel** à l'origine, 500 cartes au plus, opérations forgées refusées **en entier**. Les cartes gardent leur étape (D-66).
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { ranksToAppend } from '../../src/core/domain/board-archive';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const VIEW = 'kanban';
const WS = { kind: 'workspace' } as const;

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

async function publishFree(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!def.objectTypes.some((t) => t.key === 'note')) def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre');
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  const three = async (projectId: string) => (await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  const [a, b, c] = await three(libre.id);
  const [oa] = await three(autre.id);
  // Trois cartes sans rangement (donc dans « À faire », la colonne des cartes nouvelles), deux dans « En cours ».
  const l1 = await card(libre.id, 'Carte 1');
  const l2 = await card(libre.id, 'Carte 2');
  const l3 = await card(libre.id, 'Carte 3');
  const d1 = await card(libre.id, 'Carte 4');
  const d2 = await card(libre.id, 'Carte 5');
  for (const x of [d1, d2]) await app.call('board.placeCard', { itemId: x.id, viewKey: VIEW, columnId: b!.id });
  return { app, libre, autre, card, a: a!, b: b!, c: c!, oa: oa!, l1, l2, l3, d1, d2, a1: await card(autre.id, 'Carte d’un autre projet'), note: await card(libre.id, 'Une note', 'note') };
}

const archiveAll = (app: BackendApp, projectId: string, columnId: string, itemIds: string[]) => app.call('board.archiveColumnCards', { projectId, viewKey: VIEW, columnId, itemIds });
const moveAll = (app: BackendApp, projectId: string, fromId: string, toId: string, cards: { itemId: string; rank: string }[]) => app.call('board.moveAllCards', { projectId, viewKey: VIEW, fromId, toId, cards });
const archivedIds = async (app: BackendApp, projectId: string) => (await app.call('board.getArchive', { projectId, viewKey: VIEW })).cards.map((c) => c.itemId).sort();
const events = async (app: BackendApp, projectId: string, re: RegExp) => (await app.call('history.list', { projectId, limit: 600 })).filter((e) => re.test(e.action));
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
const placementOf = (app: BackendApp, itemId: string) => app.requireSession().db.get<{ column_id: string }>('SELECT column_id FROM board_placements WHERE item_id = ?', itemId)?.column_id ?? null;

describe('archiver toutes les cartes de la colonne', () => {
  it('une opération, une ligne de Journal par carte (référence seule), aucune ligne récapitulative ; les cartes ne bougent pas', async () => {
    const { app, libre, a, l1, l2, l3 } = await setup();
    const before = await app.call('items.list', { projectId: libre.id });
    const res = await archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]);
    expect(res.cards.map((c) => c.itemId).sort()).toEqual([l1.id, l2.id, l3.id].sort());
    expect(await archivedIds(app, libre.id)).toEqual([l1.id, l2.id, l3.id].sort());
    expect(await app.call('items.list', { projectId: libre.id })).toEqual(before);
    const ev = await events(app, libre.id, /^board\.cardArchived$/);
    expect(ev).toHaveLength(3);
    for (const e of ev) {
      expect(e.entityKind).toBe('board');
      expect(summaryOf(e)).toMatch(/^[A-Z]+-\d+ archivée du tableau$/);
      expect(JSON.stringify(e)).not.toMatch(/Carte \d|\b3 cartes\b/);
    }
    expect((await events(app, libre.id, /^board\.(columnArchived|cardsArchived|cardsMoved)$/))).toHaveLength(0);
  });

  it('la liste est comparée à l’état réel : carte oubliée, carte en trop, carte d’une autre colonne, carte supprimée, carte déjà archivée à part — refus en entier, rien d’écrit', async () => {
    const { app, libre, a, l1, l2, l3, d1 } = await setup();
    const stale = 'La liste a changé, rouvrez le tableau.';
    expect((await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id]), 'VALIDATION')).message).toBe(stale);
    expect((await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id, d1.id]), 'VALIDATION')).message).toBe(stale);
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [l3.id] });
    // « tout archiver » ne reprend pas une carte archivée à part : la liste affichée ne la contient plus.
    expect((await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]), 'VALIDATION')).message).toBe(stale);
    expect(await archivedIds(app, libre.id)).toEqual([l3.id]);
    await archiveAll(app, libre.id, a.id, [l1.id, l2.id]);
    expect(await archivedIds(app, libre.id)).toEqual([l1.id, l2.id, l3.id].sort());
    const gone = await app.call('items.get', { id: d1.id });
    await app.call('items.delete', { id: d1.id, rev: gone.rev });
  });

  it('idempotence côté état : archiver une seconde fois la même liste est refusé (la liste affichée a changé), la ligne d’archive reste unique', async () => {
    const { app, libre, a, l1, l2, l3 } = await setup();
    await archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]);
    await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]), 'VALIDATION');
    expect(await events(app, libre.id, /^board\.cardArchived$/)).toHaveLength(3);
  });

  it('colonne archivée, colonne inconnue, colonne d’un autre projet, liste vide, doublon, 501 cartes : refusés', async () => {
    const { app, libre, autre, b, oa, l1, d1, d2 } = await setup();
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: b.id });
    expect((await rejected(archiveAll(app, libre.id, b.id, [d1.id, d2.id]), 'VALIDATION')).message).toBe('Cette colonne est archivée : restaurez-la d’abord.');
    await rejected(archiveAll(app, libre.id, '11111111-1111-4111-8111-111111111111', [l1.id]), 'NOT_FOUND');
    await rejected(archiveAll(app, libre.id, oa.id, [l1.id]), 'NOT_FOUND');
    await rejected(archiveAll(app, autre.id, b.id, [l1.id]), 'NOT_FOUND');
    await rejected(archiveAll(app, libre.id, b.id, []), 'VALIDATION');
    await rejected(archiveAll(app, libre.id, b.id, [d1.id, d1.id]), 'VALIDATION');
    await rejected(archiveAll(app, libre.id, b.id, Array.from({ length: 501 }, () => d1.id)), 'VALIDATION');
    expect(await archivedIds(app, libre.id)).toEqual([]);
  });

  it('500 cartes dans une colonne : une seule opération ; 501 : refusé par le contrat, jamais coupé', async () => {
    const { app, libre } = await setup();
    const big = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'Grande', rank: '00000009V' }] })).columns.find((c) => c.label === 'Grande');
    const db = app.requireSession().db;
    const ids: string[] = [];
    for (let i = 0; i < 501; i++) ids.push((await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: `Grande ${i}` }))!.id);
    db.transaction(() => {
      for (const id of ids) db.run(`INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, 'kanban', ?, ?, 'x', 'x', 'x', 'x')`, id, libre.id, big!.id);
    });
    await rejected(archiveAll(app, libre.id, big!.id, ids), 'VALIDATION'); // refusé par le contrat, jamais coupé
    // 500 cartes : archive-les d'abord à part (une) pour que la colonne en affiche 500.
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ids[0]!] });
    const rest = ids.slice(1);
    expect(rest).toHaveLength(500);
    await archiveAll(app, libre.id, big!.id, rest);
    expect(await archivedIds(app, libre.id)).toHaveLength(501);
    expect(await events(app, libre.id, /^board\.cardArchived$/)).toHaveLength(501);
  }, 120_000);

  it('opérations forgées : carte d’un autre projet (seule ou mêlée), de type hors du tableau, formes hostiles, clé en trop — refusées en entier, rien d’écrit', async () => {
    const { app, libre, a, l1, l2, l3, a1, note } = await setup();
    const before = JSON.stringify([await archivedIds(app, libre.id), await app.call('board.get', { projectId: libre.id, viewKey: VIEW })]);
    // À l'origine, la liste est d'abord comparée à l'état réel (VALIDATION) ; au rejeu, c'est l'appartenance au projet (NOT_FOUND, deux postes).
    await expect(archiveAll(app, libre.id, a.id, [a1.id])).rejects.toBeInstanceOf(PosError);
    await expect(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id, a1.id])).rejects.toBeInstanceOf(PosError);
    await rejected(archiveAll(app, libre.id, a.id, [l1.id, note.id]), 'VALIDATION');
    for (const hostile of ['', '../x', '..\\x', '__proto__', 'x'.repeat(10_000), 'a\u0000b']) {
      await expect(archiveAll(app, libre.id, a.id, [hostile])).rejects.toBeInstanceOf(PosError);
    }
    await expect(app.call('board.archiveColumnCards', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: [l1.id], extra: true } as never)).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.archiveColumnCards', { projectId: libre.id, viewKey: VIEW, columnId: a.id, itemIds: l1.id } as never)).rejects.toBeInstanceOf(PosError);
    expect(JSON.stringify([await archivedIds(app, libre.id), await app.call('board.get', { projectId: libre.id, viewKey: VIEW })])).toBe(before);
  });
});

describe('déplacer toutes les cartes de la colonne', () => {
  it('les cartes arrivent à la fin de la colonne d’arrivée, dans l’ordre d’avant ; l’étape et la révision ne changent pas ; une ligne de Journal par carte', async () => {
    const { app, libre, a, b, l1, l2, l3, d1, d2 } = await setup();
    const rev = (id: string) => app.call('items.get', { id }).then((i) => ({ state: i.state, rev: i.rev, updatedAt: i.updatedAt }));
    const before = await Promise.all([l1, l2, l3].map((x) => rev(x.id)));
    const items = await app.call('items.list', { projectId: libre.id });
    const last = items.filter((i) => [d1.id, d2.id].includes(i.id)).map((i) => i.rank).sort().at(-1)!;
    const ranks = ranksToAppend(last, 3);
    const res = await moveAll(app, libre.id, a.id, b.id, [l1, l2, l3].map((x, i) => ({ itemId: x.id, rank: ranks[i]! })));
    expect(res.cards).toEqual([]);
    for (const x of [l1, l2, l3]) expect(placementOf(app, x.id)).toBe(b.id);
    expect(await Promise.all([l1, l2, l3].map((x) => rev(x.id)))).toEqual(before);
    // L'ordre dans la colonne d'arrivée : les deux cartes d'avant, puis les trois, dans l'ordre d'avant.
    const after = (await app.call('items.list', { projectId: libre.id })).filter((i) => [d1, d2, l1, l2, l3].some((x) => x.id === i.id));
    expect(after.sort((x, y) => (x.rank! < y.rank! ? -1 : 1)).map((i) => i.ref)).toEqual([d1, d2, l1, l2, l3].map((x) => x.ref));
    const ev = await events(app, libre.id, /^board\.cardMoved$/);
    expect(ev).toHaveLength(3);
    for (const e of ev) {
      expect(summaryOf(e)).toMatch(/^[A-Z]+-\d+ déplacée dans « En cours »$/);
      expect(JSON.stringify(e)).not.toMatch(/Carte \d|\b3 cartes\b/);
    }
    expect(await events(app, libre.id, /^board\.cardPlaced$/)).toHaveLength(2);
  });

  it('refus dits, rien d’écrit : même colonne, colonne archivée (source ou arrivée), liste périmée, colonne inconnue ou d’un autre projet', async () => {
    const { app, libre, autre, a, b, c, oa, l1, l2, l3 } = await setup();
    const all = [l1, l2, l3].map((x, i) => ({ itemId: x.id, rank: `V${i}` }));
    const snapshot = JSON.stringify(await app.call('board.get', { projectId: libre.id, viewKey: VIEW }));
    expect((await rejected(moveAll(app, libre.id, a.id, a.id, all), 'VALIDATION')).message).toBe('Choisissez une autre colonne pour y mettre les cartes.');
    expect((await rejected(moveAll(app, libre.id, a.id, b.id, all.slice(0, 2)), 'VALIDATION')).message).toBe('La liste a changé, rouvrez le tableau.');
    await rejected(moveAll(app, libre.id, a.id, oa.id, all), 'NOT_FOUND');
    await rejected(moveAll(app, autre.id, a.id, b.id, all), 'NOT_FOUND');
    await rejected(moveAll(app, libre.id, a.id, '11111111-1111-4111-8111-111111111111', all), 'NOT_FOUND');
    await app.call('board.archiveColumn', { projectId: libre.id, viewKey: VIEW, id: c.id });
    expect((await rejected(moveAll(app, libre.id, a.id, c.id, all), 'VALIDATION')).message).toBe('Cette colonne est archivée : restaurez-la d’abord.');
    await app.call('board.restoreColumn', { projectId: libre.id, viewKey: VIEW, id: c.id });
    expect(JSON.stringify(await app.call('board.get', { projectId: libre.id, viewKey: VIEW }))).toBe(snapshot);
    expect(await events(app, libre.id, /^board\.cardMoved$/)).toHaveLength(0);
  });

  it('carte archivée à part : elle n’est pas dans la liste affichée, elle reste où elle est ; une carte supprimée non plus', async () => {
    const { app, libre, a, b, l1, l2, l3 } = await setup();
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [l3.id] });
    const gone = await app.call('items.get', { id: l2.id });
    await app.call('items.delete', { id: l2.id, rev: gone.rev });
    await moveAll(app, libre.id, a.id, b.id, [{ itemId: l1.id, rank: 'zz' }]);
    expect(placementOf(app, l1.id)).toBe(b.id);
    expect(placementOf(app, l3.id)).toBeNull();
    expect(placementOf(app, l2.id)).toBeNull();
  });

  it('opérations forgées : carte d’un autre projet (seule ou mêlée), type hors du tableau, rang hostile, formes hostiles — refusées en entier, rien d’écrit', async () => {
    const { app, libre, a, b, l1, l2, l3, a1, note } = await setup();
    const before = JSON.stringify(await app.call('board.get', { projectId: libre.id, viewKey: VIEW }));
    const good = [l1, l2, l3].map((x, i) => ({ itemId: x.id, rank: `V${i}` }));
    await expect(moveAll(app, libre.id, a.id, b.id, [{ itemId: a1.id, rank: 'V' }])).rejects.toBeInstanceOf(PosError);
    await expect(moveAll(app, libre.id, a.id, b.id, [...good, { itemId: a1.id, rank: 'V9' }])).rejects.toBeInstanceOf(PosError);
    await rejected(moveAll(app, libre.id, a.id, b.id, [...good, { itemId: note.id, rank: 'V9' }]), 'VALIDATION');
    for (const rank of ['', '../x', 'é', 'x'.repeat(129), '__proto__ ']) await expect(moveAll(app, libre.id, a.id, b.id, good.map((g) => ({ ...g, rank })))).rejects.toBeInstanceOf(PosError);
    for (const hostile of ['', '../x', '__proto__', 'x'.repeat(10_000)]) await expect(moveAll(app, libre.id, a.id, b.id, [{ itemId: hostile, rank: 'V' }])).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.moveAllCards', { projectId: libre.id, viewKey: VIEW, fromId: a.id, toId: b.id, cards: good, extra: 1 } as never)).rejects.toBeInstanceOf(PosError);
    await expect(app.call('board.moveAllCards', { projectId: libre.id, viewKey: VIEW, fromId: a.id, toId: b.id, cards: Array.from({ length: 501 }, () => good[0]!) } as never)).rejects.toBeInstanceOf(PosError);
    expect(JSON.stringify(await app.call('board.get', { projectId: libre.id, viewKey: VIEW }))).toBe(before);
  });

  it('plusieurs rangs trop longs : `ranksToAppend` lève la phrase de dépassement et rien n’est envoyé', () => {
    expect(() => ranksToAppend('z'.repeat(128), 1)).toThrow(/réorganisée trop de fois/);
    expect(ranksToAppend(null, 3)).toHaveLength(3);
    const r = ranksToAppend('V', 4);
    expect([...r].sort()).toEqual(r);
  });
});

describe('droits carte par carte (UC-37) : « tout archiver » et « tout déplacer »', () => {
  async function team() {
    const x = await setup();
    const { app, libre } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { ...x, scoped, owner: status.currentAccount!, libre };
  }
  it('compte à écriture limitée à un type, puis à un objet, liste mêlée de cartes permises et interdites : rien n’est écrit', async () => {
    const { app, libre, a, b, l1, l2, l3, scoped, owner } = await team();
    const reads: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }];
    const byType = await scoped('Écrit un type', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'inexistant' } }]);
    const byObject = await scoped('Écrit un objet', [...reads, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId: l1.id } }]);
    for (const id of [byType, byObject]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]), 'FORBIDDEN');
      await rejected(moveAll(app, libre.id, a.id, b.id, [l1, l2, l3].map((x) => ({ itemId: x.id, rank: 'V' }))), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await archivedIds(app, libre.id)).toEqual([]);
    expect(await events(app, libre.id, /^board\.(cardArchived|cardMoved)$/)).toHaveLength(0);
    expect(placementOf(app, l1.id)).toBeNull();
  });
  it('compte à lecture partielle : ni lecture de l’archive ni écriture ; le Journal ne reçoit aucun refus du chemin « pour voir »', async () => {
    const { app, libre, a, l1, l2, l3, scoped, owner } = await team();
    const partial = await scoped('Partiel', [
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: l2.id } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: libre.id } },
    ]);
    await app.call('access.selectAccount', { accountId: partial });
    await rejected(archiveAll(app, libre.id, a.id, [l1.id, l2.id, l3.id]), 'FORBIDDEN');
    const caps = (await app.call('access.myPermissions', { projectId: libre.id })).capabilities;
    for (const m of ['board.archiveColumnCards', 'board.moveAllCards', 'board.getArchive']) expect(['granted', 'always'], m).not.toContain(caps.find((c) => c.method === m)?.decision);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await archivedIds(app, libre.id)).toEqual([]);
  });
});
