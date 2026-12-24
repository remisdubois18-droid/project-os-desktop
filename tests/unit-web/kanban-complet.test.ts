/** Kanban complété (D-550 à D-554) : grille en lignes, changements d'une case à l'autre, affichage gardé, raccourcis et menu d'une carte. */
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { Item } from '../../src/core/contracts/entities';
import type { AxisContext } from '../../src/core/domain/board-axes';
import { DEFAULT_DISPLAY } from '../../src/core/domain/board-display';
import { EMPTY_FILTER, cardShortcut } from '../../src/renderer/features/projects/views/kanban-filter';
import { buildGrid, cellKey, cellLabel, changesBetween, startCell, writeChanges } from '../../src/renderer/features/projects/views/kanban-grid';
import type { ShownColumn } from '../../src/renderer/features/projects/views/kanban-scope';
import { configOf, filterOf, isCurrentView } from '../../src/renderer/features/projects/views/kanban-view-config';
import { cardMenuKeys } from '../../src/renderer/features/projects/views/KanbanCardMenu';

const def = {
  objectTypes: [
    {
      key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: [],
      fields: [
        { key: 'resp', label: 'Responsable', type: 'person' },
        { key: 'prio', label: 'Priorité', type: 'enum', options: [{ key: 'haute', label: 'Haute' }, { key: 'basse', label: 'Basse' }] },
      ],
      roles: { assignee: 'resp', priority: 'prio' },
    },
  ],
  phases: [],
} as unknown as MethodDefinition;
const card = (id: string, resp: string | null, prio: string | null = null) => ({ id, ref: `A-${id}`, rev: 1, typeKey: 'action', title: id, phase: null, fields: { resp, prio } }) as unknown as Item;
const [a, b, c] = [card('1', 'Nadia', 'haute'), card('2', 'Thomas'), card('3', null, 'basse')];
const column = (key: string, label: string, cards: Item[], shown = cards) => ({ key, label, cards, shown }) as unknown as ShownColumn;
const columns = [column('todo', 'À faire', [a, b]), column('doing', 'En cours', [c])];
const ctx: AxisContext = { def, typeKeys: ['action'], cards: [a, b, c], labels: [], labelIdsOf: () => [], late: new Set(), today: '2026-12-24' };
const grid = (more: Partial<Parameters<typeof buildGrid>[0]> = {}) => buildGrid({ shownColumns: columns, lanes: 'person', columns: null, hideEmpty: false, ctx, ...more });
const cellsOf = (g: ReturnType<typeof grid>) => g.lanes.map((l) => [l.label, ...l.cells.map((x) => x.shown.map((i) => i.id).join(''))]);

describe('grille', () => {
  it('chaque carte est dans la case de sa ligne et de sa colonne', () => {
    expect(cellsOf(grid())).toEqual([['Nadia', '1', ''], ['Thomas', '2', ''], ['Sans responsable', '', '3']]);
  });
  it('d’autres colonnes que celles du tableau : une seule ligne sans nom, ou deux axes croisés', () => {
    expect(cellsOf(grid({ lanes: null, columns: 'priority' }))).toEqual([['', '1', '3', '2']]);
    expect(cellsOf(grid({ columns: 'priority' }))).toEqual([['Nadia', '1', '', ''], ['Thomas', '', '', '2'], ['Sans responsable', '', '3', '']]);
  });
  it('une carte cachée par le filtre garde sa place dans la suite, et un groupe vide se cache à la demande', () => {
    const g = grid({ shownColumns: [column('todo', 'À faire', [a, b], [a]), columns[1]!], hideEmpty: true });
    expect(cellsOf(g)).toEqual([['Nadia', '1', ''], ['Sans responsable', '', '3']]);
    expect(g.lanes[0]!.cells[0]!.full.map((i) => i.id)).toEqual(['1', '2']);
  });
});

describe('d’une case à l’autre', () => {
  const at = (g: ReturnType<typeof grid>, lane: string, col: string) => {
    const l = g.lanes.find((x) => x.label === lane)!;
    const k = g.columns.find((x) => x.label === col)!;
    return l.cells.find((x) => x.key === cellKey(l.key, k.key))!;
  };
  it('changer de ligne écrit le responsable ; changer de colonne seulement n’écrit rien ici', () => {
    const g = grid();
    expect(changesBetween(g, a, at(g, 'Nadia', 'À faire'), at(g, 'Thomas', 'En cours'), ctx)).toEqual({ ok: true, changes: [{ fields: { resp: 'Thomas' } }] });
    expect(changesBetween(g, a, at(g, 'Nadia', 'À faire'), at(g, 'Sans responsable', 'À faire'), ctx)).toEqual({ ok: true, changes: [{ fields: { resp: null } }] });
    expect(changesBetween(g, a, at(g, 'Nadia', 'À faire'), at(g, 'Nadia', 'En cours'), ctx)).toEqual({ ok: true, changes: [] });
    expect(cellLabel(g, at(g, 'Nadia', 'En cours'))).toBe('En cours, Nadia');
  });
  it('deux axes à la fois : une seule écriture pour les deux champs', () => {
    const g = grid({ columns: 'priority' });
    const r = changesBetween(g, a, at(g, 'Nadia', 'Haute'), at(g, 'Thomas', 'Basse'), ctx);
    expect(r).toEqual({ ok: true, changes: [{ fields: { resp: 'Thomas', prio: 'basse' } }] });
    expect(startCell(g, 'action')).toEqual({ lane: '', column: '' });
  });
  it('les écritures se suivent avec la révision rendue', async () => {
    const call = vi.fn(async (_method: string, _params: unknown) => ({ rev: 7 }));
    await writeChanges(call as never, a, [{ fields: { resp: 'Thomas' } }, { phase: 'etude' }, { detach: 'l1', attach: 'l2' }]);
    expect(call.mock.calls).toEqual([
      ['items.update', { id: '1', rev: 1, fields: { resp: 'Thomas' } }],
      ['items.update', { id: '1', rev: 7, phase: 'etude' }],
      ['label.detach', { itemId: '1', labelId: 'l1' }],
      ['label.attach', { itemId: '1', labelId: 'l2' }],
    ]);
  });
});

describe('affichage gardé', () => {
  const filter = { ...EMPTY_FILTER, text: ' annuaire ', people: ['Nadia', 'Thomas'], due: ['late' as const], overdue: true, hideDone: true, mine: true };
  it('le filtre revient tel qu’il était', () => {
    const config = configOf({ ...DEFAULT_DISPLAY, lanes: 'person' }, filter);
    expect(config.filter).toMatchObject({ text: 'annuaire', due: ['late'], done: 'hide', mine: true });
    expect(configOf(config.display, filterOf(config))).toEqual(config);
    expect(configOf(DEFAULT_DISPLAY, EMPTY_FILTER).filter).toBeNull();
    expect(filterOf({ display: DEFAULT_DISPLAY, filter: null })).toBe(EMPTY_FILTER);
  });
  it('reconnaît l’affichage à l’écran, sans tenir compte de l’ordre des choix', () => {
    const config = configOf(DEFAULT_DISPLAY, filter);
    expect(isCurrentView(config, DEFAULT_DISPLAY, { ...filter, people: ['Thomas', 'Nadia'] })).toBe(true);
    expect(isCurrentView(config, DEFAULT_DISPLAY, EMPTY_FILTER)).toBe(false);
    expect(isCurrentView(config, { ...DEFAULT_DISPLAY, compact: true }, filter)).toBe(false);
  });
});

describe('gestes rapides d’une carte', () => {
  const key = (k: string, more: object = {}) => ({ key: k, ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false, target: null, ...more }) as never;
  it('e, d et l ; jamais dans une saisie, avec une autre touche ou sous une fenêtre', () => {
    expect(['e', 'D', 'l', 'x'].map((k) => cardShortcut(key(k), true, false))).toEqual(['edit', 'move', 'labels', null]);
    expect(cardShortcut(key('e', { ctrlKey: true }), true, false)).toBeNull();
    expect(cardShortcut(key('e', { target: { tagName: 'input' } }), true, false)).toBeNull();
    expect(cardShortcut(key('e'), false, false)).toBeNull();
    expect(cardShortcut(key('e'), true, true)).toBeNull();
  });
  it('le menu ne propose que ce qui est possible', () => {
    expect(cardMenuKeys({ write: false, labels: true, cover: true, archive: true })).toEqual([]);
    expect(cardMenuKeys({ write: true, labels: false, cover: false, archive: false })).toEqual(['open', 'edit', 'move', 'copy']);
    expect(cardMenuKeys({ write: true, labels: true, cover: true, archive: true })).toEqual(['open', 'edit', 'move', 'labels', 'cover', 'copy', 'archive']);
  });
});
