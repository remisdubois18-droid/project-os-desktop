/**
 * planning-15 (relecture d'ensemble) — modèle du Gantt : un lien vers un élément supprimé ne passait pas pour ce qu'il est (« d'un autre projet »), et un
 * prédécesseur du projet sans ligne (archivé, masqué, sans dates) disparaissait. Valeurs écrites à la main ; l'écran : `relecture-planning-15.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { criticalPath } from '../../src/core/domain/critical-path';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel, type GanttModelInput } from '../../src/renderer/features/projects/gantt/gantt-model';
import { rowDaysOf } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { shiftText, successorWrites } from '../../src/renderer/features/projects/gantt/gantt-shift';

const type = (key: string) => ({ key, label: key, traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' });
const def = { objectTypes: [type('carte'), type('risque')], workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }] }], phases: [] } as unknown as MethodDefinition;
const item = (id: string, debut: string | null, echeance: string | null, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: id, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 3, deletedAt: null, ...extra }) as unknown as Item;
const link = (id: string, fromId: string, toId: string, extra: Partial<Link> = {}): Link => ({ id, projectId: 'p', fromId, toId, kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;
const end = (itemId: string, more: Partial<DependencyEnd>): [string, DependencyEnd] => [itemId, { itemId, ref: `R-${itemId}`, projectId: 'p', projectName: 'Atelier', deleted: false, nature: 'real', ...more } as DependencyEnd];

const a = item('a', '2031-10-13', '2031-10-17');
const b = item('b', '2031-10-20', '2031-10-24');
const model = (more: Partial<GanttModelInput>) => buildGanttModel({ def, viewItems: [a, b], kept: [a, b], projectItems: [a, b], links: [], phases: null, ...more });

describe('lien vers un élément absent du projet', () => {
  const links = [link('l1', 'b', 'jete'), link('l2', 'b', 'ailleurs')];
  it('supprimé ou dans un autre projet, selon la lecture des dépendances ; tant qu’elle n’est pas là, rien n’est affirmé', () => {
    const ends = new Map([end('jete', { deleted: true }), end('ailleurs', { projectId: 'q', projectName: 'Beta', projectCode: 'BETA' })]);
    expect(model({ links, ends }).external.map((x) => [x.why, x.otherRef])).toEqual([
      ['deleted', 'R-jete'],
      ['other_project', 'BETA\u00a0·\u00a0R-ailleurs'],
    ]);
    expect(model({ links }).external.map((x) => [x.why, x.otherRef])).toEqual([
      [null, null],
      [null, null],
    ]);
    expect(M.externalPred('R-b', { why: null, otherRef: null })).toBe('R-b dépend d’un élément supprimé ou d’un autre projet.');
  });

  it('un successeur supprimé se reconnaît sans lecture : un lien appartient au projet de son successeur', () => {
    const [mine, other] = model({ links: [link('l1', 'jete', 'a'), link('l2', 'ailleurs', 'a', { projectId: 'q' })] }).external;
    expect([mine!.why, other!.why]).toEqual(['deleted', null]);
  });

  it('un élément supprimé ailleurs, hors de ce poste, est dit supprimé, pas « non consultable ici »', () => {
    const away = (deleted: boolean) => ({ itemId: 'loin', projectId: 'r', ref: 'Z-5', title: '', stateLabel: null, category: null, deleted }) as never;
    expect(model({ links: [link('l1', 'b', 'loin', { toEnd: away(true) }), link('l2', 'a', 'loin', { toEnd: away(false) })] }).external.map((x) => x.why)).toEqual(['deleted', 'unreadable']);
  });

  it('supprimé : hors du calcul, et un geste n’en parle pas comme d’un successeur « dans un autre projet »', () => {
    const deleted = [link('l1', 'jete', 'a'), link('l2', 'b', 'jete2')];
    const ends = new Map([end('jete2', { deleted: true, projectId: 'p' })]);
    const m = model({ links: deleted, ends });
    expect(m.cpmLinks).toEqual([]);
    const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
    const without = criticalPath({ tasks: m.cpmTasks, links: [], calendar: week });
    expect(criticalPath({ tasks: m.cpmTasks, links: m.cpmTreeLinks, calendar: week })).toEqual(without);
    const rowDays = new Map(['a', 'b'].map((id) => [id, rowDaysOf(null, null, { calendar: week, origin: 'team' as never })]));
    const w = successorWrites({ def, model: m, rowDays, team: week, projectItemIds: new Set(['a', 'b']), currentItem: (id) => (id === 'a' ? a : b), refOf: (id) => `R-${id}` }, { id: 'a', start: '2031-10-14', end: '2031-10-20' });
    if (!w.ok) throw new Error(w.why);
    expect(shiftText('R-a déplacé.', w, [])).toBe('R-a déplacé.');
  });
});

describe('prédécesseur du projet sans ligne : la raison, jamais « aucun »', () => {
  it('archivé, hors de cette vue, sans dates, masqué par le filtre', () => {
    const others = [item('arch', '2031-10-13', '2031-10-14'), item('risque', '2031-10-13', '2031-10-14', { typeKey: 'risque' }), item('nu', null, null), item('filtre', '2031-10-13', '2031-10-14')];
    const m = model({
      viewItems: [a, b, others[0]!, others[2]!, others[3]!],
      kept: [a, b, others[2]!],
      projectItems: [a, b, ...others],
      archived: new Set(['arch']),
      links: others.map((o, i) => link(`l${i}`, 'b', o.id, i === 0 ? { dependencyType: 'ss', lagDays: 2 } : {})),
    });
    expect(m.unseen).toEqual([
      { id: 'l0', pred: 'arch', succ: 'b', type: 'ss', lag: 2, why: 'archived' },
      { id: 'l1', pred: 'risque', succ: 'b', why: 'outside_view' },
      { id: 'l2', pred: 'nu', succ: 'b', why: 'no_dates' },
      { id: 'l3', pred: 'filtre', succ: 'b', why: 'hidden' },
    ]);
    expect(M.unseenPred('R-1', m.unseen[0]!)).toBe('R-1 (début → début, + 2 j) (archivé)');
    // Le calcul ne change pas : un archivé datable y reste, comme avant.
    expect(m.cpmLinks.map((l) => l.pred)).toEqual(['arch', 'risque', 'nu', 'filtre']);
  });

  it('le nombre d’éléments critiques dit combien sont archivés, donc absents du diagramme', () => {
    expect(M.planFinishText('2031-10-24', 3, 1)).toBe('Fin du planning : 24/10/2031 ; 3 éléments critiques, dont 1 archivé.');
    expect(M.planFinishText('2031-10-24', 3, 2)).toBe('Fin du planning : 24/10/2031 ; 3 éléments critiques, dont 2 archivés.');
    expect(M.planFinishText('2031-10-24', 1, 1)).toBe('Fin du planning : 24/10/2031 ; 1 élément critique, archivé.');
    expect(M.planFinishText('2031-10-24', 1)).toBe('Fin du planning : 24/10/2031 ; 1 élément critique.');
  });
});
