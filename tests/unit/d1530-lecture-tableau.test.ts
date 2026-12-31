/** Lecture d'un export de Trello ou de Planner et ce que devient chaque carte (D-1530 à D-1533), fonctions pures. */
import { describe, expect, it } from 'vitest';
import { isPlannerHeader, readPlannerBoard } from '../../src/core/imports/board-planner';
import { matchPriority, planCard, suggestState, type CardFields } from '../../src/core/imports/board-plan';
import { parseTrelloText, readTrelloBoard } from '../../src/core/imports/board-trello';
import type { SourceBoard } from '../../src/core/imports/board-source';
import type { FieldDef, WorkflowDef } from '../../src/core/contracts/method';

const sheet = (...rows: string[][]) => [{ name: 'Tasks', records: rows.map((cells, i) => ({ line: i + 1, cells })) }];
const EN = ['Task ID', 'Task Name', 'Bucket Name', 'Progress', 'Priority', 'Due date'];
const FR = ['ID de tâche', 'Nom de la tâche', 'Nom du compartiment', 'Progression', 'Priorité', 'Date d’échéance'];
const row = (due: string) => ['1', 'Trier', 'Bureau', 'In progress', 'Urgent', due];

describe('Planner', () => {
  it('reconnaît les colonnes en anglais et en français, où que commence le tableau', () => {
    expect(isPlannerHeader(EN) && isPlannerHeader(FR)).toBe(true);
    expect(isPlannerHeader(['Titre', 'Statut', 'Échéance', 'Responsable'])).toBe(false);
    const board = readPlannerBoard(sheet(['Nom du plan', 'Déménagement'], [''], FR, ['1', 'Trier', '', 'En cours', 'Faible', '05/02/2027']), 'fichier')!;
    expect(board).toMatchObject({ name: 'Déménagement', cards: [{ title: 'Trier', progress: 'doing', due: '2027-02-05', priority: 'Faible' }] });
    expect(board.columns.map((c) => c.name)).toEqual(['Sans compartiment']);
  });

  it.each([
    [EN, ['01/20/2027', '02/05/2027'], 'mdy', true, '2027-02-05'],
    [EN, ['20/01/2027', '02/05/2027'], 'dmy', true, '2027-05-02'],
    [EN, ['02/05/2027'], 'mdy', false, '2027-02-05'],
    [FR, ['02/05/2027'], 'dmy', false, '2027-05-02'],
  ])('ordre des dates %#', (header, dues, order, certain, last) => {
    const board = readPlannerBoard(sheet(header, ...dues.map(row)), 'f')!;
    expect(board.dateOrder).toMatchObject({ order, certain });
    expect(board.cards.at(-1)!.due).toBe(last);
  });

  it('une date ISO ou choisie par la personne ne laisse aucun doute', () => {
    expect(readPlannerBoard(sheet(EN, row('2027-02-05')), 'f')!.dateOrder).toBeNull();
    expect(readPlannerBoard(sheet(EN, row('02/05/2027')), 'f', 'dmy')!.cards[0]!.due).toBe('2027-05-02');
  });
});

it('Planner : dates dans les deux ordres, priorité inconnue', () => {
  const board = readPlannerBoard(sheet(EN, row('31/01/2027'), row('02/28/2027'), ['3', 'Peser', 'Bureau', '', 'constructor', '03/28/2027']), 'f')!;
  expect(board.dateOrder).toEqual({ order: 'mdy', certain: false, example: '02/28/2027' });
  expect(board.warnings.join()).toContain('1 date ne se lit pas');
  expect(board.cards.at(-1)!.priority).toBe('constructor');
});

describe('Trello', () => {
  it('ne prend pas un autre JSON, et supporte un export abîmé', () => {
    expect(parseTrelloText('{"a":1}')).toBeNull();
    expect(parseTrelloText('{"lists":[],"cards"')).toBeNull();
    const board = readTrelloBoard({ lists: [null, { id: 'l', name: 3 }], cards: [{ id: 'c', name: null, idList: 'x', due: 'demain', labels: 'non' }, 4], members: {}, actions: [{ type: 'commentCard' }] }, 'UTC', 'Repli');
    expect(board).toMatchObject({ name: 'Repli', cards: [{ title: '', column: 'l', due: null, labels: [] }] });
    expect(board.warnings).toHaveLength(1);
  });

  it('réunit deux étiquettes de même nom et dit les commentaires absents de l’export', () => {
    const board = readTrelloBoard({ lists: [{ id: 'l', name: 'A' }], labels: [{ id: '1', name: 'Vu', color: 'red' }, { id: '2', name: 'VU', color: 'blue' }], cards: [{ id: 'c', name: 'C', idList: 'l', idLabels: ['1', '2'], badges: { comments: 3 } }] }, 'UTC', 'x');
    expect(board.labels).toHaveLength(1);
    expect(board.cards[0]!.labels).toEqual(['1']);
    expect(board.cards[0]!.extras[0]).toContain('3 commentaires');
  });
});

const workflow = { initial: 'a', states: [
  { key: 'a', label: 'À faire', category: 'todo' }, { key: 'b', label: 'En cours', category: 'active' },
  { key: 'c', label: 'Bloquée', category: 'active', blocked: true }, { key: 'd', label: 'Terminée', category: 'done' },
] } as unknown as WorkflowDef;

describe('Ce que devient une carte', () => {
  it.each([['To Do', 'a'], ['Doing', 'b'], ['En attente', 'c'], ['Done', 'd'], ['Chez le traiteur', '']])('colonne « %s » : statut « %s »', (name, state) => {
    expect(suggestState(workflow, name)).toBe(state);
  });

  it('écrit dans un commentaire ce qui n’a pas de champ, et ne garde pas un début après l’échéance', () => {
    const date = (key: string) => ({ key, label: key, type: 'date' }) as FieldDef;
    const fields: CardFields = { due: date('fin'), start: date('debut'), assignee: { key: 'qui', label: 'Qui', type: 'person' } as FieldDef, others: null, description: null, priority: null };
    const board = { tool: 'trello', labels: [{ key: 'e', name: 'Budget', color: 'vert' }] } as unknown as SourceBoard;
    const plan = planCard(
      { key: 'c', line: 1, title: 'T', description: 'Long', column: 'l', progress: 'l', done: false, archived: false, labels: ['e'], people: ['Camille Martin', 'Alex Petit'], start: '2027-03-01', due: '2027-02-01', priority: null, checklists: [], comments: [], missingComments: 0, extras: [] },
      { board, fields, people: new Map([['Camille Martin', 'Camille Martin'], ['Alex Petit', '']]), labelRoom: 0, labels: new Set(['e']), timeZone: 'UTC' },
    );
    expect(plan.fields).toEqual({ fin: '2027-02-01', qui: 'Camille Martin' });
    expect(plan.comments).toHaveLength(1);
    for (const said of ['Description : Long', 'Début : 01/03/2027', 'Alex Petit', 'Budget']) expect(plan.comments[0]).toContain(said);
  });

  it('dit quand la priorité change de sens', () => {
    const field = { key: 'p', label: 'P', type: 'enum', options: [{ key: 'h', label: 'Haute' }, { key: 'n', label: 'Normale' }] } as unknown as FieldDef;
    expect(matchPriority(field, 'Urgente')).toEqual({ key: 'h', same: false });
    expect(matchPriority(field, 'Moyenne')).toEqual({ key: 'n', same: true });
    expect(matchPriority(field, 'Faible')).toBeNull();
  });
});
