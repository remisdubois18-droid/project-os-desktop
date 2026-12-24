/**
 * planning-15 (relecture d'ensemble) — le Gantt disait « d'un autre projet » d'un prédécesseur supprimé, et ne disait rien d'un élément archivé. La
 * vraie `GanttView` est rendue dans un petit document (`helpers/petit-dom.ts`) ; l'application est un faux pont qui répond aux lectures.
 */
import { createElement } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { dependencyEnd, replacementEnd } from '../../src/core/portfolio/dependencies';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { installPetitDocument, settle, type PetitElement } from '../helpers/petit-dom';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }] }],
  phases: [],
  views: [],
} as unknown as MethodDefinition;
const item = (n: number, debut: string, echeance: string, more: Partial<Item> = {}): Item =>
  ({ id: `i${n}`, projectId: 'p', typeKey: 'carte', ref: `A-${n}`, title: `Tâche ${n}`, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 1, deletedAt: null, ...more }) as unknown as Item;
const project = (id: string, name: string) => ({ id, name, code: null, status: 'active' }) as never;

const [shown, archived, last] = [item(1, '2027-02-01', '2027-02-02'), item(2, '2027-02-03', '2027-02-04'), item(3, '2027-02-05', '2027-02-09')];
const deleted = item(4, '2027-02-01', '2027-02-02', { deletedAt: '2027-01-05T08:00:00Z' });
const elsewhere = item(9, '2027-02-01', '2027-02-02', { projectId: 'q', ref: 'Q-9' });
const away = { itemId: 'loin', projectId: 'r', ref: 'Z-5', title: 'Ailleurs', stateLabel: null, category: null, deleted: false };
const link = (id: string, fromId: string, toId: string, more: Partial<Link> = {}) => ({ id, projectId: 'p', fromId, toId, kind: 'depends_on', createdAt: '', createdBy: '', ...more }) as Link;
const links = [link('l1', 'i2', 'i1'), link('l2', 'i3', 'i2'), link('l3', 'i3', 'i4'), link('l4', 'i4', 'i1'), link('l5', 'i3', 'i9'), link('l6', 'i9', 'i1', { projectId: 'q' }), link('l7', 'i3', 'loin', { toEnd: away as never })];
const ends = new Map([[shown, 'p'], [archived, 'p'], [last, 'p'], [deleted, 'p'], [elsewhere, 'q']].map(([i, p]) => [(i as Item).id, dependencyEnd(i as Item, def, project(p as string, p === 'p' ? 'Atelier' : 'Beta'))]));
const edges = links.map((l) => ({ linkId: l.id, linkProjectId: l.projectId, downstream: ends.get(l.fromId)!, upstream: ends.get(l.toId) ?? replacementEnd(away as never), crossProject: false, conflicts: [], createdAt: '', createdBy: '' }));

const doc = installPetitDocument();
const asked: string[] = [];
const answers: Record<string, unknown> = {
  'links.list': links,
  'portfolio.dependencies': { edges },
  'board.getArchive': { cards: [{ itemId: 'i2', columnId: null }], columns: [] },
  'workcal.resolve': null,
};
Object.assign(globalThis, {
  projectOs: {
    invoke: async (method: string) => {
      asked.push(method);
      return method in answers ? { ok: true, data: answers[method] } : { ok: false, error: { code: 'UNSUPPORTED', message: `Sans réponse dans l’essai : ${method}` } };
    },
    on: () => () => undefined,
  },
});
const { createRoot } = await import('react-dom/client');
const { GanttView } = await import('../../src/renderer/features/projects/gantt/GanttView');

const ctx = { project: { id: 'p', name: 'Atelier', status: 'active', fields: {} }, method: { definition: def }, items: [shown, archived, last], moduleData: {}, openItem: () => undefined } as never;
const view = { key: 'planning', kind: 'timeline', label: 'Planning', typeKeys: ['carte'] } as never;
let root: ReturnType<typeof createRoot>;
const part = (testId: string): PetitElement | null => doc.body.querySelector(`[data-testid="${testId}"]`);
const lines = (el: PetitElement | null | undefined) => (el?.querySelectorAll('li') ?? []).map((li) => li.textContent);

beforeAll(async () => {
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  root = createRoot(host as unknown as Element);
  root.render(createElement(GanttView, { view, ctx }));
  for (let i = 0; i < 10; i++) await settle();
});
afterAll(() => root.unmount());

describe('le Gantt dit ce qui manque', () => {
  it('les éléments archivés sont comptés, comme dans la Frise et la Liste', () => {
    expect(part('view-archive-mention')?.textContent).toMatch(/^1 élément archivé masqué\./);
  });

  it('chaque prédécesseur absent dit pourquoi : archivé, supprimé, dans un autre projet, non consultable ici', () => {
    const row = doc.body.querySelector('tr[data-row-id="i3"]')!;
    expect(lines(row)).toEqual(['A-2 (archivé)', 'A-4 (supprimé)', 'Beta\u00a0·\u00a0Q-9 (dans un autre projet)', 'Z-5 (non consultable ici)']);
  });

  it('la liste sous le tableau dit la même chose, dans les deux sens', () => {
    expect(lines(part('gantt-external'))).toEqual([
      'A-3 dépend de A-4, supprimé.',
      'A-4, supprimé, dépend de A-1.',
      'A-3 dépend de Beta\u00a0·\u00a0Q-9, dans un autre projet.',
      'Beta\u00a0·\u00a0Q-9, dans un autre projet, dépend de A-1.',
      'A-3 dépend de Z-5, non consultable ici.',
    ]);
  });
});

describe('report d’une demande de changement : un élément concerné absent du projet n’est pas « dans un autre projet »', () => {
  it('l’aperçu et la trace le disent supprimé ou non consultable ici (un lien « concerne » ne sort jamais du projet)', async () => {
    const { buildPreview, planText, REPORT_ALREADY } = await import('../../src/renderer/features/changes/ReportSection');
    const { ABSENT_END, keptSentence } = await import('../../src/renderer/features/projects/gantt/gantt-messages');
    const change = { id: 'c', ref: 'C-1', status: 'approved', delay: { kind: 'value', value: 2 } } as never;
    const affects = ['i1', 'jete'].map((to, i) => link(`c${i}`, 'c', to, { kind: 'changes.affects' }));
    const team = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }), origin: 'team' as never };
    const p = buildPreview({ def, items: [shown], dependencies: [], team, dueDays: undefined }, change, affects);
    const sentence = '1 élément non déplacé : un élément est supprimé ou non consultable ici.';
    expect([p.writes.map((w) => w.ref), keptSentence(p.kept)]).toEqual([['A-1'], sentence]);
    expect(planText({ plan: p.plan } as never, (id) => (id === 'i1' ? 'A-1' : 'élément d’un autre projet'))).toBe(`1 élément repoussé : A-1 (+ 2 j). ${sentence}`);
    expect(REPORT_ALREADY([ABSENT_END])).toMatch(/^Déjà reportée \(élément supprimé ou non consultable ici\)/);
  });
});
