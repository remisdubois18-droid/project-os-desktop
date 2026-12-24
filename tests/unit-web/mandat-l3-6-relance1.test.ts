/**
 * Tranche l3-6, relance 1 (moment C) : `readColumn` applique la règle d'affichage en « Oui » (une seule lecture de colonne, passage 7),
 * fenêtre « Colonnes… » sur les rangements affichés, annonce juste d'un geste groupé vers une colonne-statut, une seule phrase quand le
 * rangement échoue après le changement de statut, libellés communs à la fiche et au Kanban (N5). Sans jsdom : faux client pour `readColumn`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';

const S = vi.hoisted(() => ({ board: null as unknown, items: [] as unknown[], calls: [] as string[] }));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    call: async (method: string) => {
      S.calls.push(method);
      if (method === 'board.get') return S.board;
      if (method === 'items.list') return S.items;
      throw new Error(`appel inattendu : ${method}`);
    },
  };
});

const { readColumn } = await import('../../src/renderer/features/projects/views/use-sort-state');
const { dropOutcome, groupedMoveSplit, shownPlacements } = await import('../../src/renderer/features/projects/views/use-status-follow');
const T = await import('../../src/renderer/features/projects/views/kanban-status-messages');
const TEXTS = await import('../../src/renderer/features/projects/status-texts');
const editorSource = (await import('../../src/renderer/features/projects/ItemEditor.tsx?raw')).default as string;
const dialogSource = (await import('../../src/renderer/features/projects/views/KanbanTransitionDialog.tsx?raw')).default as string;
const viewSource = (await import('../../src/renderer/features/projects/views/KanbanView.tsx?raw')).default as string;
const gesturesSource = (await import('../../src/renderer/features/projects/views/kanban-column-gestures.ts?raw')).default as string;
const columnDialogsSource = (await import('../../src/renderer/features/projects/views/KanbanColumnDialogs.tsx?raw')).default as string;
const followSource = (await import('../../src/renderer/features/projects/views/use-status-follow.ts?raw')).default as string;

const def = { objectTypes: [{ key: 'tache', label: 'Tâche', fields: [] }], workflows: [], views: [] } as unknown as MethodDefinition;
const item = (id: string, state: string) => ({ id, ref: id.toUpperCase(), typeKey: 'tache', title: id, state, rank: id, createdAt: '2026-12-01', fields: {}, deletedAt: null });
const board = (follows: boolean | null) => ({
  projectId: 'p', viewKey: 'k', mode: 'free', display: [], limits: [],
  columns: [{ id: 'k1', label: 'À faire', rank: '1' }, { id: 'k2', label: 'En cours', rank: '2' }, { id: 'k3', label: 'Revue', rank: '3' }],
  placements: [{ itemId: 't3', columnId: 'k3' }],
  statusChoice: follows === null ? null : { followsStatus: follows, setAt: 'x', setBy: 'Claire' },
  statusColumns: [{ columnId: 'k1', stateKey: 'a_faire' }, { columnId: 'k2', stateKey: 'en_cours' }],
});
const archive = { archivedColumns: new Set<string>(), archivedCards: new Set<string>(), intakeId: null };

beforeEach(() => {
  S.items = [item('t1', 'en_cours'), item('t2', 'a_faire'), item('t3', 'en_cours')];
  S.calls = [];
});

describe('passage 7 : une seule lecture de colonne, la règle d’affichage en « Oui »', () => {
  it('« Oui » : la carte sans rangement passée « En cours » est lue dans « En cours » ; la colonne libre l’emporte', async () => {
    S.board = board(true);
    expect((await readColumn('p', 'k', 'k2', def, (c) => c.typeKey === 'tache', archive)).map((c) => c.id)).toEqual(['t1']);
    expect((await readColumn('p', 'k', 'k1', def, (c) => c.typeKey === 'tache', archive)).map((c) => c.id)).toEqual(['t2']);
    expect((await readColumn('p', 'k', 'k3', def, (c) => c.typeKey === 'tache', archive)).map((c) => c.id)).toEqual(['t3']);
  });
  it('sans réponse, comme « Oui » (audit US-029) : la carte passée « En cours » est lue dans « En cours »', async () => {
    S.board = board(null);
    expect((await readColumn('p', 'k', 'k2', def, (c) => c.typeKey === 'tache', archive)).map((c) => c.id)).toEqual(['t1']);
  });
  it('« Non » : les rangements lus, une lecture de `board.get` et une de `items.list`', async () => {
    for (const follows of [false]) {
      S.board = board(follows);
      S.calls = [];
      expect((await readColumn('p', 'k', 'k1', def, (c) => c.typeKey === 'tache', archive)).map((c) => c.id)).toEqual(['t1', 't2']);
      expect(S.calls.sort()).toEqual(['board.get', 'items.list']);
    }
  });
  it('`readColumnShown` n’existe plus ; la vue appelle `readColumn`', () => {
    expect(followSource).not.toContain('readColumnShown');
    expect(viewSource + gesturesSource).not.toContain('readColumnShown');
    expect(gesturesSource.match(/await readColumn\(/g)).toHaveLength(2);
  });
});

describe('fenêtre « Colonnes… » : les rangements affichés', () => {
  const layout = { follows: true, statusColumns: [{ columnId: 'k1', stateKey: 'a_faire' }, { columnId: 'k2', stateKey: 'en_cours' }], archivedStatusColumns: [], initialState: 'a_faire', visibleIds: new Set(['k1', 'k2', 'k3']), knownIds: new Set(['k1', 'k2', 'k3']) };
  it('« Oui » : rangements effectifs ; « Non » : les rangements lus', () => {
    const items = [item('t1', 'en_cours'), item('t3', 'en_cours')];
    expect(shownPlacements(items, [{ itemId: 't3', columnId: 'k3' }], layout)).toEqual([{ itemId: 't1', columnId: 'k2' }, { itemId: 't3', columnId: 'k3' }]);
    expect(shownPlacements(items, [{ itemId: 't3', columnId: 'k3' }], { ...layout, follows: false })).toEqual([{ itemId: 't3', columnId: 'k3' }]);
    expect(shownPlacements(items, [{ itemId: 't3', columnId: 'k3' }], null)).toEqual([{ itemId: 't3', columnId: 'k3' }]);
  });
  it('la vue passe ces rangements à la fenêtre', () => {
    expect(columnDialogsSource).toContain('placements={shownPlacements(items, visibleBoard?.placements ?? [], statusLayout)}');
  });
  it('geste groupé vers une colonne-statut en « Oui » : les cartes d’un autre statut sont dites rangées, pas déplacées', () => {
    const cards = [{ state: 'a_faire' }, { state: 'en_cours' }, { state: 'a_faire' }];
    expect(groupedMoveSplit(cards, 'k2', layout)).toEqual({ moved: 1, kept: 2 });
    expect(groupedMoveSplit(cards, 'k3', layout)).toEqual({ moved: 3, kept: 0 });
    expect(groupedMoveSplit(cards, 'k2', { ...layout, follows: false })).toEqual({ moved: 3, kept: 0 });
    expect(T.groupedKept(2, 'Bloquée')).toBe('2 cartes rangées dans « Bloquée » ; elles gardent leur statut et restent dans la colonne de leur statut.');
    expect(T.groupedKept(1, 'Bloquée')).toBe('1 carte rangée dans « Bloquée » ; elle garde son statut et reste dans la colonne de son statut.');
  });
});

describe('rangement échoué après le changement de statut : une seule phrase qui dit les deux', () => {
  const req = { item: { ref: 'T-1' }, column: { key: 'k2', label: 'En cours' }, position: 1, total: 2, note: null } as never;
  it('échec : la phrase dit le statut changé et le rangement manqué, en annonce et en message d’erreur', () => {
    const o = dropOutcome(req, 'En cours', 'Cette colonne est archivée : restaurez-la d’abord.');
    expect(o.say).toBe('T-1 passe à « En cours » ; statut changé, mais la carte n’a pas pu être rangée : Cette colonne est archivée : restaurez-la d’abord.');
    expect(o.error).toBe(o.say);
  });
  it('réussite : l’annonce de la position, aucune erreur', () => {
    expect(dropOutcome(req, 'En cours', null)).toEqual({ say: 'T-1 passe à « En cours » ; position 1 sur 2 dans « En cours ».', error: null });
  });
});

describe('N5 : libellés communs à la fiche et au Kanban', () => {
  it('la fiche et la fenêtre du Kanban importent `status-texts.ts` ; aucun libellé recopié', () => {
    for (const src of [editorSource, dialogSource]) {
      expect(src).toMatch(/from '\.\.?\/(\.\.\/)?status-texts'/);
      for (const raw of ['Motif de l’exception justifiée', 'Passer avec une exception justifiée', 'seront tracées dans l’historique']) expect(src).not.toContain(raw);
    }
    expect(TEXTS.derogationLabel('Terminer')).toBe('Motif de l’exception justifiée (« Terminer »)');
    expect(TEXTS.commentLabel('Annuler')).toBe('Commentaire pour « Annuler »');
    expect(T.DEROGATE_BUTTON).toBe(TEXTS.DEROGATE_BUTTON);
  });
});
