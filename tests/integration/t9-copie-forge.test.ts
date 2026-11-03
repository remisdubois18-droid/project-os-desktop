/**
 * T9b, leçon 2 de l'audit croisé (D-60 (14)) : le plan de copie reçoit des données lues, jamais des identifiants : formes hostiles refusées avant
 * toute écriture ; et les appels directs aux services existants (ceux que la suite de copie emploie) avec des identifiants de **la source**
 * n'écrivent rien au nom d'un autre projet, ni au point (l'API) ni chez un second poste (opérations forgées reçues).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { boardContentFromSource, planBoardCopy } from '../../src/core/domain/board-copy';
import type { BoardContent } from '../../src/core/domain/board-model';
import { copyLikeTheScreen, setupCopy, snapshot, VIEW } from './t9-copie-montage';
import { forge, noConflict, opsOf, settle, state, world, failedHere, refusedHere } from './t5-modeles-postes';
import type { TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
async function refused(p: Promise<unknown>): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect(['VALIDATION', 'NOT_FOUND', 'IMMUTABLE', 'FORBIDDEN']).toContain((e as PosError).code);
    return;
  }
  throw new Error('Refus attendu');
}

describe('T9b : plan forgé — refusé avant toute écriture', () => {
  it('formes hostiles : 10 000 signes, sauts de ligne, 201 cartes, 31 colonnes, couleur hors palette, identifiants glissés', async () => {
    const w = await setupCopy();
    env = w.env;
    const good = JSON.parse(JSON.stringify({ columns: [{ name: 'A', limit: null }], intake: null, labels: [{ name: 'U', color: 'rouge' }], templates: [], cards: [{ column: 0, typeKey: 'carte', title: 'T', fields: {}, labelNames: ['U'], lists: [] }] })) as BoardContent;
    const card = good.cards[0]!;
    const bad: unknown[] = [
      { ...good, columns: [{ name: 'x'.repeat(10_000), limit: null }] },
      { ...good, columns: [{ name: 'a\nb', limit: null }] },
      { ...good, cards: Array.from({ length: 201 }, () => card) },
      { ...good, columns: Array.from({ length: 31 }, (_, i) => ({ name: `C${i}`, limit: null })), cards: [] },
      { ...good, labels: [{ name: 'U', color: 'fluo' }] },
      { ...good, cards: [{ ...card, id: w.cards.a1.id }] },
      { ...good, cards: [w.cards.a1.id] },
      { ...good, columns: [{ name: 'A', limit: null, id: w.columns.todo.id }] },
    ];
    const projectsBefore = (await w.app.call('projects.list', {})).length;
    for (const b of bad) expect(planBoardCopy(b).ok, JSON.stringify(b).slice(0, 60)).toBe(false);
    // Un contenu lu avec des identifiants d'un autre projet dans la liste de cartes : le contenu ne les reprend pas.
    const read = { items: [{ id: w.cards.a1.id, typeKey: 'carte', title: 'T', fields: {}, rank: 'a', ref: 'C-1', deletedAt: null }], types: [], columns: [], placements: [], limits: [], archivedColumnIds: new Set<string>(), archivedCardIds: new Set<string>(), intakeId: null, labels: [], assignments: [], templates: [], listsOf: new Map(), typeKeys: ['carte'], withCards: true };
    expect(boardContentFromSource(read).ok).toBe(false); // type inconnu : refus, rien n'est lu au hasard
    expect((await w.app.call('projects.list', {})).length).toBe(projectsBefore);
  });
});

describe('T9b : appels directs avec des identifiants de la source — au point', () => {
  it('aucune écriture au nom d’un autre projet : la source reste identique, les refus sont nets', async () => {
    const w = await setupCopy();
    env = w.env;
    const { app, project, columns, cards, urgent } = w;
    const { result } = await copyLikeTheScreen(app, project.id, { withCards: true });
    const copy = result.project!;
    const copyBoard = await app.call('board.get', { projectId: copy.id, viewKey: VIEW });
    const copyColumn = copyBoard.columns[0]!;
    const copyCard = (await app.call('items.list', { projectId: copy.id }))[0]!;
    const before = await snapshot(app, project.id);
    // Une carte de la source rangée dans une colonne de la copie, une carte de la copie dans une colonne de la source.
    await refused(app.call('board.placeCard', { itemId: cards.a1.id, viewKey: VIEW, columnId: copyColumn.id }));
    await refused(app.call('board.placeCard', { itemId: copyCard.id, viewKey: VIEW, columnId: columns.todo.id }));
    // Une étiquette de la source posée sur une carte de la copie, et l'inverse.
    await refused(app.call('label.attach', { itemId: copyCard.id, labelId: urgent.id }));
    const copyLabel = (await app.call('label.get', { projectId: copy.id })).labels[0]!;
    await refused(app.call('label.attach', { itemId: cards.a1.id, labelId: copyLabel.id }));
    // La colonne des cartes nouvelles de la copie désignant une colonne de la source ; une colonne archivée de la source.
    await refused(app.call('board.setIntakeColumn', { projectId: copy.id, viewKey: VIEW, columnId: columns.todo.id, previousId: copyColumn.id, cardIds: [] }));
    // Une liste à cocher posée sur une carte avec l'identifiant de liste d'une carte de la source.
    const sourceList = (await app.call('checklist.list', { itemId: cards.a1.id })).lists[0]!;
    await refused(app.call('checklist.add', { itemId: copyCard.id, text: 'Intrus', listId: sourceList.id }));
    expect(await snapshot(app, project.id)).toBe(before);
    expect((await app.call('checklist.list', { itemId: cards.a1.id })).entries.map((e) => e.text)).toEqual(['Première case', 'Seconde case']);
  });
});

describe('T9b : opérations forgées reçues chez un second poste', () => {
  it('une copie rangée par un poste, puis des rangements et des étiquettes forgés avec des identifiants de la source : refusés, rien d’appliqué, la file continue', async () => {
    const w = await world();
    env = state.env!;
    const source = await w.a.call('projects.create', { name: 'Origine', methodKey: 'builtin.board' });
    await w.a.call('access.shareProject', { projectId: source.id, accountId: w.nina.id, level: 'write' });
    const cols = (await w.a.call('board.createColumns', { projectId: source.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }] })).columns;
    const sourceCard = await w.a.call('items.create', { projectId: source.id, typeKey: 'carte', title: 'Carte d’origine' });
    await w.a.call('label.create', { projectId: source.id, name: 'Étiquette d’origine', color: 'rouge' });
    await w.a.call('board.placeCard', { itemId: sourceCard.id, viewKey: VIEW, columnId: cols[0]!.id, rank: 'a' });
    await settle(w);
    const { result } = await copyLikeTheScreen(w.a, source.id, { withCards: true });
    const copy = result.project!;
    await settle(w);
    await noConflict(w);
    const placed = opsOf(w.a, 'board.placeCard').at(-1)!;
    const attach = opsOf(w.a, 'label.attach');
    const copyColumn = (await w.a.call('board.get', { projectId: copy.id, viewKey: VIEW })).columns[0]!;
    const copyCard = (await w.a.call('items.list', { projectId: copy.id }))[0]!;
    const sourceLabel = (await w.a.call('label.get', { projectId: source.id })).labels[0]!;
    const PLACED = (x: typeof w.a) => x.requireSession().db.all<{ item_id: string; column_id: string }>('SELECT item_id, column_id FROM board_placements ORDER BY item_id, column_id');
    const ASSIGNED = (x: typeof w.a) => x.requireSession().db.all<{ item_id: string; label_id: string }>('SELECT item_id, label_id FROM label_assignments ORDER BY item_id, label_id');
    const placedBefore = PLACED(w.p);
    forge(w.a, placed, 'op-copie-place-croise-1', { itemId: sourceCard.id, viewKey: VIEW, columnId: copyColumn.id, rank: 'z' });
    forge(w.a, placed, 'op-copie-place-croise-2', { itemId: copyCard.id, viewKey: VIEW, columnId: cols[0]!.id, rank: 'z' });
    forge(w.a, placed, 'op-copie-place-chemin', { itemId: copyCard.id, viewKey: VIEW, columnId: '../x', rank: 'z' });
    if (attach.length > 0) forge(w.a, attach.at(-1)!, 'op-copie-etiquette-croisee', { itemId: copyCard.id, labelId: sourceLabel.id });
    await w.a.call('items.create', { projectId: copy.id, typeKey: 'carte', title: 'Créée après les forgeries' });
    await settle(w);
    for (const x of [w.a, w.p]) {
      expect(PLACED(x).filter((p) => p.item_id === sourceCard.id)).toEqual(placedBefore.filter((p) => p.item_id === sourceCard.id));
      expect(PLACED(x).some((p) => p.item_id === copyCard.id && p.column_id === cols[0]!.id)).toBe(false);
      expect(ASSIGNED(x).some((a) => a.item_id === copyCard.id && a.label_id === sourceLabel.id)).toBe(false);
    }
    expect(w.p.requireSession().db.all('SELECT 1 FROM items WHERE title = ?', 'Créée après les forgeries')).toHaveLength(1);
    const traced = [...failedHere(w.a), ...failedHere(w.p), ...refusedHere(w.a)];
    expect(traced.length).toBeGreaterThan(0);
  }, 300_000);
});
