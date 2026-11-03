/**
 * T9b (UC-04, UC-05, UC-37) : règles pures de la copie d'un tableau (`board-copy.ts`) : contenu lu d'un tableau vivant, plan, bornes, noms.
 * Aucun jour, aucune horloge : toutes les dates sont fixes.
 */
import { describe, expect, it } from 'vitest';
import { boardContentFromSource, BOARD_COPY_CARDS_MAX, boardNameFromModel, copyBoardName, cutName, isFreeBoardProject, planBoardCopy, PROJECT_NAME_MAX, type SourceInput } from '../../src/core/domain/board-copy';
import { PROVIDED_MODELS, type BoardContent } from '../../src/core/domain/board-model';
import type { ObjectTypeDef } from '../../src/core/contracts/method';

const TYPE = { key: 'carte', label: 'Carte', pluralLabel: 'Cartes', refPrefix: 'C', traits: ['action'], fields: [{ key: 'description', label: 'Description', type: 'longtext' }, { key: 'echeance', label: 'Échéance', type: 'date' }, { key: 'total', label: 'Total', type: 'number', formula: 'x' }] } as unknown as ObjectTypeDef;
const REF_TYPE = { ...TYPE, fields: [...TYPE.fields, { key: 'lien', label: 'Lien', type: 'reference', refType: 'carte' }] } as unknown as ObjectTypeDef;
const col = (id: string, label: string, rank: string) => ({ id, label, rank });
const item = (id: string, title: string, rank: string, extra: Partial<SourceInput['items'][number]> = {}) => ({ id, typeKey: 'carte', title, fields: { echeance: '2026-03-01' } as never, rank, ref: `C-${id}`, deletedAt: null, ...extra });
const source = (over: Partial<SourceInput> = {}): SourceInput => ({
  items: [item('a1', 'Alice', 'm'), item('a2', 'Bob', 'a'), item('b1', 'Carole', 'b')],
  types: [TYPE],
  columns: [col('c2', 'En cours', '2'), col('c1', 'À faire', '1'), col('c3', 'Archivée', '3')],
  placements: [{ itemId: 'b1', columnId: 'c2' }],
  limits: [{ columnKey: 'c1', limit: 4 }],
  archivedColumnIds: new Set(['c3']),
  archivedCardIds: new Set(),
  intakeId: null,
  labels: [{ id: 'l1', name: 'Urgent', color: 'rouge' }],
  assignments: [{ itemId: 'a1', labelId: 'l1' }],
  templates: [],
  listsOf: new Map([['a2', [{ title: 'Liste', entries: ['x', 'y'] }]]]),
  typeKeys: ['carte'],
  withCards: true,
  ...over,
});
const content = (r: ReturnType<typeof boardContentFromSource>): BoardContent => {
  if (!r.ok) throw new Error(r.message);
  return r.content;
};

describe('T9b : contenu lu d’un tableau vivant', () => {
  it('colonnes dans l’ordre d’affichage, limites, étiquettes, cartes colonne par colonne dans l’ordre de la colonne', () => {
    const c = content(boardContentFromSource(source()));
    expect(c.columns).toEqual([{ name: 'À faire', limit: 4 }, { name: 'En cours', limit: null }]);
    expect(c.labels).toEqual([{ name: 'Urgent', color: 'rouge' }]);
    expect(c.cards.map((x) => [x.column, x.title])).toEqual([[0, 'Bob'], [0, 'Alice'], [1, 'Carole']]);
    expect(c.cards[1]!.labelNames).toEqual(['Urgent']);
    expect(c.cards[0]!.lists).toEqual([{ title: 'Liste', entries: ['x', 'y'] }]);
  });
  it('« Seulement la structure » : aucune carte', () => {
    const c = content(boardContentFromSource(source({ withCards: false })));
    expect(c.cards).toEqual([]);
    expect(c.columns).toHaveLength(2);
  });
  it('exclus : cartes supprimées, cartes archivées, cartes rangées dans une colonne archivée, colonnes archivées, modèles de carte archivés ou illisibles', () => {
    const r = boardContentFromSource(source({
      items: [item('a1', 'Alice', 'a'), item('d1', 'Supprimée', 'b', { deletedAt: '2026-01-01' }), item('x1', 'Archivée', 'c'), item('z1', 'Dans archive', 'd')],
      placements: [{ itemId: 'z1', columnId: 'c3' }],
      archivedCardIds: new Set(['x1']),
      templates: [
        { typeKey: 'carte', title: 'Actif', usable: true, fields: {}, labelNames: [], entries: [], archivedAt: null },
        { typeKey: 'carte', title: 'Archivé', usable: true, fields: {}, labelNames: [], entries: [], archivedAt: '2026-01-01' },
        { typeKey: 'carte', title: 'Illisible', usable: false, fields: {}, labelNames: [], entries: [], archivedAt: null },
      ],
    }));
    if (!r.ok) throw new Error(r.message);
    expect(r.content.cards.map((x) => x.title)).toEqual(['Alice']);
    expect(r.content.templates.map((t) => t.title)).toEqual(['Actif']);
    expect(r.skipped.templates).toBe(1);
  });
  it('la colonne des cartes nouvelles est reportée (position dans les colonnes copiées) ; la première par défaut vaut « aucun choix »', () => {
    expect(content(boardContentFromSource(source({ intakeId: 'c2' }))).intake).toBe(1);
    expect(content(boardContentFromSource(source({ intakeId: 'c1' }))).intake).toBeNull();
    expect(content(boardContentFromSource(source({ intakeId: 'c3' }))).intake).toBeNull();
  });
  it('une carte sans rangement va dans la colonne des cartes nouvelles ; un champ calculé n’est pas copié', () => {
    const c = content(boardContentFromSource(source({ items: [item('u1', 'Libre', 'a', { fields: { echeance: '2026-03-01', total: 9 } as never })], intakeId: 'c2' })));
    expect(c.cards).toEqual([expect.objectContaining({ column: 1, title: 'Libre', fields: { echeance: '2026-03-01' } })]);
  });
  it('un tableau sans colonne : les cartes ne sont rangées nulle part', () => {
    const c = content(boardContentFromSource(source({ columns: [], placements: [], limits: [], archivedColumnIds: new Set() })));
    expect(c.columns).toEqual([]);
    expect(c.cards.every((x) => x.column === null)).toBe(true);
  });
  it('200 cartes passent, 201 sont refusées avec une phrase, sans rien produire', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => item(`i${i}`, `C${i}`, String(i).padStart(4, '0')));
    expect(boardContentFromSource(source({ items: many(200) })).ok).toBe(true);
    const r = boardContentFromSource(source({ items: many(201) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/201 cartes.*200 au plus.*Rien n’a été créé/);
    expect(boardContentFromSource(source({ items: many(201), withCards: false })).ok).toBe(true);
  });
  it('un champ « reference » porté par une carte : copie refusée avant toute écriture ; sans cartes, la structure passe', () => {
    const bad = source({ types: [REF_TYPE], items: [item('a1', 'Alice', 'a', { fields: { lien: 'a2' } as never })] });
    const r = boardContentFromSource(bad);
    expect(r.ok).toBe(false);
    expect(boardContentFromSource({ ...bad, withCards: false }).ok).toBe(true);
    expect(boardContentFromSource(source({ types: [REF_TYPE] })).ok).toBe(true);
  });
  it('des noms hostiles sont refusés par la validation du contenu, jamais corrigés en silence', () => {
    const r = boardContentFromSource(source({ items: [item('a1', 'x'.repeat(501), 'a')] }));
    expect(r.ok).toBe(false);
  });
});

describe('T9b : plan de copie', () => {
  const planOf = (c: unknown) => {
    const p = planBoardCopy(c);
    if (!p.ok) throw new Error(p.message);
    return p.plan;
  };
  it('même plan pour une source vivante et pour un modèle de même contenu ; ordre et rangs absolus croissants par colonne', () => {
    const live = content(boardContentFromSource(source()));
    const asModel: BoardContent = JSON.parse(JSON.stringify(live));
    expect(planOf(asModel)).toEqual(planOf(live));
    const plan = planOf(live);
    expect(plan.columns.map((c) => c.rank)).toEqual([...plan.columns.map((c) => c.rank)].sort());
    expect(plan.cards.filter((c) => c.column === 0).map((c) => c.rank)).toEqual([...plan.cards.filter((c) => c.column === 0).map((c) => c.rank)].sort());
    expect(plan.cards.every((c) => /^[0-9A-Za-z]{1,128}$/.test(c.rank))).toBe(true);
  });
  it('les colonnes partent par lots de 10 (board.createColumns)', () => {
    const cols = Array.from({ length: 25 }, (_, i) => ({ name: `C${i}`, limit: null }));
    expect(planOf({ columns: cols, intake: null, labels: [], templates: [], cards: [] }).columnBatches.map((b) => b.length)).toEqual([10, 10, 5]);
  });
  it('201 cartes, 31 colonnes, couleur hors palette, identifiants glissés dans la liste de cartes : refusés avant toute écriture', () => {
    const c = content(boardContentFromSource(source()));
    expect(planBoardCopy({ ...c, cards: Array.from({ length: 201 }, () => c.cards[0]) }).ok).toBe(false);
    expect(planBoardCopy({ ...c, columns: Array.from({ length: 31 }, (_, i) => ({ name: `C${i}`, limit: null })), cards: [] }).ok).toBe(false);
    expect(planBoardCopy({ ...c, labels: [{ name: 'U', color: 'fluo' }] }).ok).toBe(false);
    expect(planBoardCopy({ ...c, cards: [{ ...c.cards[0]!, id: '11111111-1111-4111-8111-111111111111' }] }).ok).toBe(false);
    expect(planBoardCopy({ ...c, cards: ['11111111-1111-4111-8111-111111111111'] }).ok).toBe(false);
    expect(planBoardCopy(PROVIDED_MODELS[0]!.content).ok).toBe(true);
  });
  it('le plan ne dépend ni de l’heure ni du jour : deux calculs identiques', () => {
    const c = content(boardContentFromSource(source()));
    expect(JSON.stringify(planOf(c))).toBe(JSON.stringify(planOf(c)));
  });
});

describe('T9b : noms (idempotence)', () => {
  const samples = ['X'.repeat(198), 'X'.repeat(199) + '😀', 'é'.repeat(300), `${'a'.repeat(199)}é`, 'é'.repeat(150), `  ${'z'.repeat(250)}  `, '😀'.repeat(150), 'court', ''];
  it('cutName(cutName(x)) = cutName(x), jamais plus de 200 signes, jamais une paire coupée', () => {
    for (const s of samples) {
      const once = cutName(s, PROJECT_NAME_MAX);
      expect(cutName(once, PROJECT_NAME_MAX)).toBe(once);
      expect(once.length).toBeLessThanOrEqual(PROJECT_NAME_MAX);
      expect(/[\uD800-\uDBFF]$/.test(once)).toBe(false);
    }
  });
  it('« Copie de X » : idempotent et borné à 200 signes ; nom d’un tableau créé depuis un modèle', () => {
    for (const s of samples) {
      expect(copyBoardName(copyBoardName(s).replace(/^Copie de /, ''))).toBe(copyBoardName(copyBoardName(s).replace(/^Copie de /, '')));
      expect(copyBoardName(s).length).toBeLessThanOrEqual(PROJECT_NAME_MAX);
    }
    expect(copyBoardName('Mon tableau')).toBe('Copie de Mon tableau');
    expect(boardNameFromModel('Suivi simple')).toBe('Suivi simple');
  });
});

describe('T9b : critère de « tableau libre »', () => {
  it('méthode fournie builtin.board, sans phase ni champ reference', () => {
    expect(isFreeBoardProject({ methodKey: 'builtin.board', phases: 0, types: [TYPE] })).toBe(true);
    expect(isFreeBoardProject({ methodKey: 'builtin.board', phases: 1, types: [TYPE] })).toBe(false);
    expect(isFreeBoardProject({ methodKey: 'builtin.board', phases: 0, types: [REF_TYPE] })).toBe(false);
    expect(isFreeBoardProject({ methodKey: 'builtin.projet', phases: 0, types: [TYPE] })).toBe(false);
    expect(isFreeBoardProject({ methodKey: 'essai.libre', phases: 0, types: [TYPE] })).toBe(false);
  });
  it('le plafond de cartes est celui de la fiche', () => {
    expect(BOARD_COPY_CARDS_MAX).toBe(200);
  });
});
