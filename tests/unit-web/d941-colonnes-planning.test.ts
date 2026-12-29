/** D-941 : colonnes du tableau du planning choisies par la personne : ce qui est proposé, ce qui s'écrit dans les cases, ce qui est gardé. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { documentFitsScope, planScope, uiScopeSchema, UiDocumentSchema, type UiDocument } from '../../src/core/ui/layout';
import { chosenPlanColumns, columnsFor, EDIT_COLUMNS, fieldColumns, NAME_MIN, READ_COLUMNS, widthOf } from '../../src/renderer/features/projects/views/plan-columns';
import { planTexts } from '../../src/renderer/features/projects/views/plan-texts';

const def = {
  objectTypes: [
    {
      key: 'carte',
      label: 'Carte',
      traits: [],
      roles: { start: 'debut', due: 'echeance', assignee: 'qui' },
      workflow: 'wf',
      fields: [
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'qui', label: 'Responsable', type: 'text' },
        { key: 'lot', label: 'Lot', type: 'enum', options: [{ key: 'a', label: 'Gros œuvre' }] },
        { key: 'notes', label: 'Notes', type: 'longtext' },
      ],
    },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }] }],
  phases: [],
  views: [],
} as unknown as MethodDefinition;
const view = { key: 'planning', kind: 'timeline', label: 'Planning', typeKeys: ['carte'] } as unknown as ViewDef;
const item = { id: 'a', typeKey: 'carte', state: 'afaire', fields: { debut: '2027-02-01', echeance: '2027-02-02', lot: 'a' }, deadline: '2027-02-05', constraintType: 'snet', constraintDate: '2027-02-01' } as unknown as Item;
const all = [...EDIT_COLUMNS, ...READ_COLUMNS, ...fieldColumns(def, view)];

describe('colonnes proposées', () => {
  it('celles du planning, puis les champs de la méthode qui n’y sont pas déjà', () => {
    expect(fieldColumns(def, view).map((c) => [c.key, c.title])).toEqual([['field:lot', 'Lot']]);
    expect(new Set(all.map((c) => c.key)).size).toBe(all.length);
  });
  it('un choix garde l’ordre du planning ; une colonne qui n’existe plus est ignorée ; la largeur suit', () => {
    const shown = chosenPlanColumns(all, ['field:lot', 'field:parti', 'totalFloat', 'start']);
    expect(shown.map((c) => c.key)).toEqual(['start', 'totalFloat', 'field:lot']);
    expect(widthOf(shown)).toBeGreaterThan(NAME_MIN + shown.reduce((n, c) => n + c.px, 0));
    // Sans choix, la règle d'avant (D-555) : selon la largeur.
    expect(columnsFor(430)).toEqual(['person', 'start', 'end']);
  });
});

describe('texte des cases', () => {
  const row = { def, item, phase: false, names: new Map(), scheduled: { totalFloat: 3, freeFloat: 0, critical: false } as never, preds: ['A-1', 'A-2 (début → début, + 2 j)'], actual: { actualStart: '2027-02-01', actualEnd: null }, reference: null };
  it('seulement les colonnes montrées ; une information absente laisse la case vide', () => {
    expect(planTexts(['start', 'state', 'totalFloat', 'freeFloat', 'critical', 'preds', 'deadline', 'constraint', 'actualStart', 'actualEnd', 'refEnd', 'field:lot'], row)).toEqual({
      state: 'À faire',
      totalFloat: '3 j',
      freeFloat: '0 j',
      critical: '',
      preds: 'A-1, A-2 (début → début, + 2 j)',
      deadline: '05/02/2027',
      constraint: 'Ne pas commencer avant le 01/02/2027',
      actualStart: '01/02/2027',
      actualEnd: '',
      refEnd: '',
      'field:lot': 'Gros œuvre',
    });
  });
  it('jalon d’étape : aucune de ces informations', () => {
    expect(planTexts(['state', 'preds'], { ...row, item: undefined, phase: true })).toEqual({ state: '', preds: '' });
  });
});

describe('préférences de la personne', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const doc = { format: 'project-os/ui-plan', version: 1, projectId: id, views: { planning: { columns: ['start', 'field:lot'] } } } as UiDocument;
  it('une portée par projet, le document du même projet seulement', () => {
    expect(uiScopeSchema.safeParse(planScope(id)).success).toBe(true);
    expect(uiScopeSchema.safeParse('plan:autre').success).toBe(false);
    expect(UiDocumentSchema.safeParse(doc).success).toBe(true);
    expect(documentFitsScope(planScope(id), doc)).toBe(true);
    expect(documentFitsScope(planScope('22222222-2222-4222-8222-222222222222'), doc)).toBe(false);
    expect(documentFitsScope('lists:' + id, doc)).toBe(false);
  });
});
