/**
 * T6a (UC-16, UC-42) : règles pures de l'insertion, du déplacement et du glisser des colonnes, et de la colonne des cartes nouvelles
 * quand la première colonne visible change. Le rang se calcule sur TOUS les rangs (archivées comprises) ; aucune heure, aucun jour.
 */
import { describe, expect, it } from 'vitest';
import { BOARD_MAX_COLUMNS, COLUMN_RANK_OVERFLOW_MESSAGE, compareFreeColumns, type FreeColumn } from '../../src/core/domain/board';
import {
  COLUMN_DRAG_TYPE,
  columnDropIndex,
  dragCarriesColumn,
  firstColumnChange,
  intakeAfterSteps,
  planArrangement,
  runArrangement,
  CREATED,
  neighbourPlacement,
  placeAmongVisible,
  rankBeside,
  validateInsertion,
} from '../../src/core/domain/board-arrange';
import { rankFromIndex } from '../../src/core/domain/rank';

const col = (id: string, rank: string, label = id): FreeColumn => ({ id, label, rank });
const base = (): FreeColumn[] => [col('a', 'b'), col('b', 'n'), col('c', 'y')];
const order = (cols: FreeColumn[]) => [...cols].sort(compareFreeColumns).map((c) => c.id);

describe('T6a : rang d’une colonne placée à côté d’une autre', () => {
  it('avant la première : un rang plus petit que tous', () => {
    const r = rankBeside(base(), 'a', 'before', null);
    expect(r.ok && r.rank < 'b').toBe(true);
  });
  it('au milieu : entre les deux voisines', () => {
    const r = rankBeside(base(), 'a', 'after', null);
    expect(r.ok && r.rank > 'b' && r.rank < 'n').toBe(true);
  });
  it('après la dernière : un rang plus grand que tous', () => {
    const r = rankBeside(base(), 'c', 'after', null);
    expect(r.ok && r.rank > 'y').toBe(true);
  });
  it('une colonne archivée intercalée compte : la nouvelle ne passe pas de l’autre côté', () => {
    // a (b), archivée z (g), b (n) : après a, le rang est avant z.
    const all = [col('a', 'b'), col('z', 'g'), col('b', 'n')];
    const r = rankBeside(all, 'a', 'after', null);
    expect(r.ok && r.rank > 'b' && r.rank < 'g').toBe(true);
    const r2 = rankBeside(all, 'b', 'before', null);
    expect(r2.ok && r2.rank > 'g' && r2.rank < 'n').toBe(true);
  });
  it('voisines de rang égal : la colonne se place après le groupe égal, l’ordre est celui de l’identifiant', () => {
    const all = [col('a', 'm'), col('b', 'm'), col('c', 'z')];
    const r = rankBeside(all, 'a', 'after', null);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.rank > 'm' && r.rank < 'z').toBe(true);
  });
  it('la colonne qui bouge n’est pas comptée parmi les autres', () => {
    const r = rankBeside(base(), 'c', 'before', 'a');
    expect(r.ok && r.rank > 'n' && r.rank < 'y').toBe(true);
  });
  it('dépassement de longueur : la phrase est rendue, rien n’est à envoyer', () => {
    // Deux rangs voisins de 128 signes : aucun rang ne tient entre eux.
    const long = 'n'.repeat(127);
    const all = [col('a', long + 'a'), col('b', long + 'b')];
    const r = rankBeside(all, 'a', 'after', null);
    expect(r).toEqual({ ok: false, message: COLUMN_RANK_OVERFLOW_MESSAGE });
  });
  it('colonne d’ancrage inconnue : refus dit', () => {
    const r = rankBeside(base(), 'inconnue', 'after', null);
    expect(r.ok).toBe(false);
  });
});

describe('T6a : placer parmi les colonnes visibles', () => {
  const all = [col('a', 'b'), col('z', 'g'), col('b', 'n'), col('c', 'y')];
  const visible = all.filter((c) => c.id !== 'z');
  it('à l’index 0 : avant la première visible', () => {
    const r = placeAmongVisible(all, visible, 'c', 0);
    expect(r.ok && r.rank < 'b').toBe(true);
  });
  it('à l’index de fin : après la dernière visible', () => {
    const r = placeAmongVisible(all, visible, 'a', 2);
    expect(r.ok && r.rank > 'y').toBe(true);
  });
  it('au milieu : avant la colonne visible qui suit', () => {
    const r = placeAmongVisible(all, visible, 'c', 1);
    expect(r.ok && r.rank > 'g' && r.rank < 'n').toBe(true);
  });
});

describe('T6a : voisine d’un déplacement par menu ou clavier', () => {
  const ids = ['a', 'b', 'c'];
  it('à gauche : avant la voisine de gauche', () => expect(neighbourPlacement(ids, 'b', -1)).toEqual({ anchorId: 'a', side: 'before' }));
  it('à droite : après la voisine de droite', () => expect(neighbourPlacement(ids, 'b', 1)).toEqual({ anchorId: 'c', side: 'after' }));
  it('rien à gauche de la première, rien à droite de la dernière', () => {
    expect(neighbourPlacement(ids, 'a', -1)).toBeNull();
    expect(neighbourPlacement(ids, 'c', 1)).toBeNull();
    expect(neighbourPlacement(ids, 'x', 1)).toBeNull();
  });
});

describe('T6a : index d’insertion d’un glisser de colonne', () => {
  const boxes = [
    { id: 'a', left: 0, right: 100 },
    { id: 'b', left: 110, right: 210 },
    { id: 'c', left: 220, right: 320 },
  ];
  it('compte les colonnes dont le milieu est à gauche du pointeur, sans la colonne glissée', () => {
    expect(columnDropIndex(10, boxes, 'c')).toBe(0);
    expect(columnDropIndex(150, boxes, 'c')).toBe(1);
    expect(columnDropIndex(400, boxes, 'c')).toBe(2);
    expect(columnDropIndex(400, boxes, null)).toBe(3);
  });
  it('un glisser de colonne porte son propre type, jamais celui d’une carte', () => {
    expect(COLUMN_DRAG_TYPE).not.toBe('text/plain');
    expect(dragCarriesColumn([COLUMN_DRAG_TYPE])).toBe(true);
    expect(dragCarriesColumn(['text/plain'])).toBe(false);
    expect(dragCarriesColumn(['Files'])).toBe(false);
    expect(dragCarriesColumn([])).toBe(false);
  });
});

describe('T6a : la première colonne visible change (point 4)', () => {
  it('insertion à gauche de la première, sans choix : l’ancienne première est gardée', () => {
    expect(firstColumnChange(['a', 'b'], ['n', 'a', 'b'], null)).toEqual({ keep: 'a' });
  });
  it('glisser une colonne en tête, déplacer à gauche une colonne qui devient première', () => {
    expect(firstColumnChange(['a', 'b', 'c'], ['c', 'a', 'b'], null)).toEqual({ keep: 'a' });
    expect(firstColumnChange(['a', 'b'], ['b', 'a'], null)).toEqual({ keep: 'a' });
  });
  it('déplacer à droite la première, ou la glisser ailleurs', () => {
    expect(firstColumnChange(['a', 'b', 'c'], ['b', 'a', 'c'], null)).toEqual({ keep: 'a' });
    expect(firstColumnChange(['a', 'b', 'c'], ['b', 'c', 'a'], null)).toEqual({ keep: 'a' });
  });
  it('la première ne change pas : rien à faire', () => {
    expect(firstColumnChange(['a', 'b'], ['a', 'n', 'b'], null)).toBeNull();
    expect(firstColumnChange(['a', 'b', 'c'], ['a', 'c', 'b'], null)).toBeNull();
  });
  it('un choix préalable (colonne visible) n’est pas touché', () => {
    expect(firstColumnChange(['a', 'b'], ['n', 'a', 'b'], 'b')).toBeNull();
    expect(firstColumnChange(['a', 'b'], ['b', 'a'], 'a')).toBeNull();
  });
  it('un choix qui ne désigne plus une colonne visible équivaut à aucun choix', () => {
    expect(firstColumnChange(['a', 'b'], ['b', 'a'], 'disparue')).toEqual({ keep: 'a' });
  });
  it('tableau sans colonne : rien à garder', () => {
    expect(firstColumnChange([], ['n'], null)).toBeNull();
  });
});

describe('T6a : plafond et nom d’une colonne insérée', () => {
  it('30 colonnes, archivées comprises', () => {
    expect(validateInsertion(BOARD_MAX_COLUMNS - 1, 'Revue')).toEqual({ ok: true, label: 'Revue' });
    const full = validateInsertion(BOARD_MAX_COLUMNS, 'Revue');
    expect(full.ok).toBe(false);
  });
  it('nom invalide : vide, trop long, saut de ligne', () => {
    expect(validateInsertion(3, '   ').ok).toBe(false);
    expect(validateInsertion(3, 'x'.repeat(61)).ok).toBe(false);
    expect(validateInsertion(3, 'a\nb').ok).toBe(false);
  });
  it('le nom est rogné des espaces', () => {
    expect(validateInsertion(3, '  Revue  ')).toEqual({ ok: true, label: 'Revue' });
  });
});

describe('T6a : ordre obtenu', () => {
  it('insérer à gauche puis à droite donne l’ordre attendu', () => {
    let cols = base();
    const left = rankBeside(cols, 'a', 'before', null);
    if (!left.ok) throw new Error('rang');
    cols = [...cols, col('n1', left.rank)];
    const right = rankBeside(cols, 'c', 'after', null);
    if (!right.ok) throw new Error('rang');
    cols = [...cols, col('n2', right.rank)];
    expect(order(cols)).toEqual(['n1', 'a', 'b', 'c', 'n2']);
  });
  it('rangs de départ de rank.ts', () => {
    const cols = [col('a', rankFromIndex(1)), col('b', rankFromIndex(2))];
    const r = rankBeside(cols, 'a', 'after', null);
    expect(r.ok).toBe(true);
  });
});

describe('T6a : plan d’écritures d’un déplacement ou d’une insertion', () => {
  const all = [col('a', 'b'), col('b', 'n'), col('c', 'y')];
  const plan = (action: Parameters<typeof planArrangement>[0]['action'], over: Partial<Parameters<typeof planArrangement>[0]> = {}) => planArrangement({ all, visible: all, chosen: null, unplaced: ['x2', 'x1'], action, ...over });
  it('la première ne change pas : une seule écriture', () => {
    const p = plan({ kind: 'move', id: 'c', anchorId: 'a', side: 'after' });
    expect(p.ok && p.steps.map((s) => s.kind)).toEqual(['rank']);
  });
  it('la première change : réglage par une autre colonne, retour sur l’ancienne première, puis le geste', () => {
    const p = plan({ kind: 'move', id: 'c', anchorId: 'a', side: 'before' });
    if (!p.ok) throw new Error(p.message);
    expect(p.keep).toBe('a');
    expect(p.steps[0]).toEqual({ kind: 'intake', columnId: 'b', previousId: 'a', cardIds: ['x2', 'x1'] });
    expect(p.steps[1]).toEqual({ kind: 'intake', columnId: 'a', previousId: 'b', cardIds: [] });
    expect(p.steps[2]).toMatchObject({ kind: 'rank', id: 'c' });
    expect(p.after).toEqual(['c', 'a', 'b']);
  });
  it('une seule colonne visible : la colonne créée sert de relais puis passe à gauche', () => {
    const one = [col('a', 'b')];
    const p = planArrangement({ all: one, visible: one, chosen: null, unplaced: ['x1'], action: { kind: 'insert', label: 'Avant', anchorId: 'a', side: 'before' } });
    if (!p.ok) throw new Error(p.message);
    expect(p.steps.map((s) => s.kind)).toEqual(['create', 'intake', 'intake', 'rank']);
    expect(p.steps[1]).toMatchObject({ columnId: CREATED, previousId: 'a' });
    expect(p.steps[3]).toMatchObject({ id: CREATED });
  });
  it('refus dits : plus de 500 cartes sans colonne, ancre inconnue, 30 colonnes, nom invalide ; rien n’est à écrire', () => {
    expect(plan({ kind: 'move', id: 'c', anchorId: 'a', side: 'before' }, { unplaced: Array.from({ length: 501 }, (_, i) => `u${i}`) }).ok).toBe(false);
    expect(plan({ kind: 'move', id: 'c', anchorId: 'inconnue', side: 'before' }).ok).toBe(false);
    expect(plan({ kind: 'insert', label: '', anchorId: 'a', side: 'after' }).ok).toBe(false);
    const many = Array.from({ length: BOARD_MAX_COLUMNS }, (_, i) => col(`k${i}`, `m${String(i).padStart(2, '0')}`));
    expect(planArrangement({ all: many, visible: many, chosen: 'k0', unplaced: [], action: { kind: 'insert', label: 'N', anchorId: 'k0', side: 'after' } }).ok).toBe(false);
  });
  it('un échec au milieu : l’exécution s’arrête, la phrase sait quelle colonne reçoit les cartes nouvelles', async () => {
    const p = plan({ kind: 'move', id: 'c', anchorId: 'a', side: 'before' });
    if (!p.ok) throw new Error('plan');
    const seen: string[] = [];
    const api = {
      intake: async (c: string) => void seen.push(`intake:${c}`),
      rank: async () => {
        throw new Error('refusé');
      },
      create: async () => 'neuf',
    };
    const ran = await runArrangement(api, p.steps);
    expect(ran).toMatchObject({ ok: false, done: 2 });
    expect(seen).toEqual(['intake:b', 'intake:a']);
    expect(intakeAfterSteps(p.steps, 0, null)).toBeNull();
    expect(intakeAfterSteps(p.steps, 1, null)).toBe('b');
    expect(intakeAfterSteps(p.steps, 2, null)).toBe('a');
  });
});
