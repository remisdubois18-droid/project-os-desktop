/** Gestes d'écran d'un projet partagé (D-535) : ce que les droits de la personne ne permettent pas est grisé avec sa raison, ou absent. Rendu statique. */
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Project, ProjectTeamRights } from '../../src/core/contracts/entities';
import type { DecisionEntry } from '../../src/core/decisions';
import { findWorkflow } from '../../src/core/domain/method-model';
import { canLinkTypes, teamRightNote } from '../../src/core/domain/project-writable';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { iterationsCourtes_2_6_0 as scrum } from '../../src/core/methods/library/iterations-courtes-2.6.0';
import { TEAM_RUBRICS, type TeamCellRight, type TeamRubric } from '../../src/core/team/profiles';
import { ToastProvider } from '../../src/renderer/components/toast';
import { SprintsTab } from '../../src/renderer/features/agile/SprintsTab';
import { ChangeAction } from '../../src/renderer/features/changes/ChangeFollow';
import { DecisionDetails } from '../../src/renderer/features/decisions/DecisionFollow';
import { DeliverablesTab } from '../../src/renderer/features/deliverables/DeliverablesTab';
import { CalendarView } from '../../src/renderer/features/projects/views/CalendarView';
import { AutomationsDialog } from '../../src/renderer/features/projects/views/AutomationsDialog';
import { KanbanCopyColumnDialog } from '../../src/renderer/features/projects/views/KanbanCopyColumnDialog';
import { ArchivePanel } from '../../src/renderer/features/projects/views/KanbanArchivePanel';
import { KanbanLabelsDialog } from '../../src/renderer/features/projects/views/KanbanLabelsDialog';
import { KanbanBoardsDialog } from '../../src/renderer/features/projects/views/KanbanBoardsDialog';
import { KanbanDisplayDialog } from '../../src/renderer/features/projects/views/KanbanDisplayDialog';
import { KanbanQuickAdd } from '../../src/renderer/features/projects/views/KanbanQuickAdd';
import type { ProjectContext } from '../../src/renderer/features/types';

const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases')!;
const typeWith = (trait: string) => def.objectTypes.find((t) => (t.traits as string[]).includes(trait))!;
const [task, milestone, decision, change] = [typeWith('action'), typeWith('milestone'), typeWith('decision'), typeWith('change')];

/** Droits d'un membre : lecture partout, sauf ce qui est donné. */
const rights = (given: Partial<Record<TeamRubric, TeamCellRight>>): ProjectTeamRights => ({ owner: false, rights: { ...Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read'])), ...given } }) as unknown as ProjectTeamRights;
const context = (teamRights: ProjectTeamRights | undefined, items: Item[] = [], more: object = {}): ProjectContext =>
  ({ project: { id: 'p1', status: 'active', teamRights } as unknown as Project, method: { definition: def }, items, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined, ...more }) as unknown as ProjectContext;
const draw = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));
/** Balise du bouton qui porte ce nom. */
const button = (html: string, name: string): string => (html.match(/<button[^>]*>/g) ?? []).find((b) => b.includes(name)) ?? 'ABSENT';
const noop = () => undefined;

describe('Suivi des sprints', () => {
  const el = (id: string, typeKey: string, state: string, data: object = {}) => ({ id, ref: id, title: id, typeKey, state, fields: data, deletedAt: null, projectId: 'p1', priority: null, createdAt: '2026-12-01T08:00:00.000Z' }) as unknown as Item;
  const sprint = el('S1', 'sprint', findWorkflow(scrum, 'sprint')!.states.find((s) => s.category === 'active')!.key);
  const first = (type: string) => findWorkflow(scrum, type)!.states[0]!.key;
  const items = [sprint, el('H1', 'histoire', first('histoire'), { sprint: 'S1' }), el('B1', 'anomalie', first('anomalie'), { sprint: 'S1' })];
  const tab = (given: Partial<Record<TeamRubric, TeamCellRight>>, list = items) => draw(createElement(SprintsTab, { ctx: context(rights(given), list, { method: { definition: scrum } }) }));

  it('« Clore… » demande le droit sur tout ce qui reste ouvert : carnet et anomalies', () => {
    expect(tab({ documents: 'edit', autres: 'edit' })).toContain('Clore…');
    expect(tab({ autres: 'edit' })).not.toContain('Clore…');
    expect(tab({ autres: 'edit' }, [sprint, items[2]!])).toContain('Clore…');
  });
});

describe('Kanban', () => {
  const view = def.views.find((v) => v.kind === 'kanban')!;
  const boards = (team: ProjectTeamRights) =>
    draw(
      createElement(KanbanBoardsDialog, {
        ctx: context(team, [], {
          method: { definition: { ...def, views: [{ ...view, key: 'tableau:b1', label: 'Achats', own: { id: 'b1', labelId: null } }] } },
          boards: [
            { id: 'b1', viewKey: 'tableau:b1', name: 'Achats', typeKeys: view.typeKeys, labelId: null, retiredAt: null },
            { id: 'b2', viewKey: 'tableau:b2', name: 'Ancien', typeKeys: view.typeKeys, labelId: null, retiredAt: '2026-12-01T00:00:00.000Z' },
          ],
        }),
        viewKey: 'autre', labels: [], onClose: noop,
      }),
    );
  it('retirer ou remettre un tableau demande la Suppression du Pilotage', () => {
    const edit = rights({ pilotage: 'edit' });
    const note = teamRightNote({ teamRights: edit }, 'pilotage', 'delete')!;
    const [html, open] = [boards(edit), boards(rights({ pilotage: 'delete' }))];
    expect(button(html, 'Remettre')).toMatch(/disabled/);
    expect(button(html, 'Remettre')).toContain(note);
    expect(button(open, 'Remettre')).not.toMatch(/disabled/);
    expect(button(html, 'Retirer')).toMatch(/disabled/);
    expect(button(open, 'Retirer')).not.toMatch(/disabled/);
  });
  it('supprimer un affichage gardé est grisé avec sa raison, le renommer reste offert', () => {
    const props = { projectId: 'p1', viewKey: view.key, display: { hidden: [], fields: [], lanes: null, columns: null }, onChange: noop, axes: [], fields: [], sums: [], hasStates: false, views: [{ id: 'v1', name: 'Mien', isDefault: false, config: {} }], config: {}, canSave: true, onApply: noop, onClose: noop } as unknown as ComponentProps<typeof KanbanDisplayDialog>;
    const html = draw(createElement(KanbanDisplayDialog, { ...props, removeNote: 'Il manque un droit.' }));
    expect(button(html, 'Supprimer « Mien »')).toMatch(/disabled.*Il manque un droit|Il manque un droit.*disabled/);
    expect(button(html, 'Renommer « Mien »')).not.toMatch(/disabled/);
    expect(button(draw(createElement(KanbanDisplayDialog, props)), 'Supprimer « Mien »')).not.toMatch(/disabled/);
  });
  it('étiquettes : en poser ou en créer demande une Modification, les régler demande le Pilotage', () => {
    const state = { labels: [{ id: 'l1', name: 'Urgent', color: 'bleu' }], assignments: [] };
    const dialog = (teamRights?: ProjectTeamRights) => draw(createElement(KanbanLabelsDialog, { item: { id: 'i', ref: 'A-1' }, projectId: 'p1', state, canEdit: true, project: { teamRights }, onClose: noop, onState: noop } as unknown as ComponentProps<typeof KanbanLabelsDialog>));
    expect(button(dialog(), 'label-remove')).not.toMatch(/disabled/);
    expect(button(dialog(rights({ taches: 'edit' })), 'label-create')).not.toBe('ABSENT');
    expect(button(dialog(rights({ taches: 'edit' })), 'label-remove')).toBe('ABSENT');
    expect(button(dialog(rights({ pilotage: 'edit' })), 'label-remove')).toMatch(/disabled/);
  });
  it('boutons du tableau : appuyer sans pouvoir les régler', () => {
    const b = { id: 'b1', viewKey: 'k', scope: 'board', title: 'Tout finir', spec: { target: { kind: 'column', column: 'c1', doneOnly: false }, steps: [{ kind: 'move', column: 'c2' }] }, paused: false, archivedAt: null };
    const ui = { ready: true, hidden: false, state: { projectId: 'p1', paused: false, buttons: [b], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [] }, writable: true, me: 'Moi', today: () => '2026-12-01', templateTitle: () => '', columnLabel: () => null };
    const dialog = (more: object) => draw(createElement(AutomationsDialog, { ui, onClose: noop, editorBoard: noop, ...more } as unknown as ComponentProps<typeof AutomationsDialog>));
    expect(button(dialog({}), 'automation-new-board')).not.toBe('ABSENT');
    expect(button(dialog({ canManage: false }), 'automation-new-board')).toBe('ABSENT');
    expect(button(dialog({ canManage: false }), 'automation-press')).not.toMatch(/disabled/);
  });
  it('copier une colonne avec ses cartes est grisé si un type de carte manque', () => {
    const html = draw(createElement(KanbanCopyColumnDialog, { label: 'À faire', cardCount: 2, cardsNote: 'Il manque un droit.', filtering: false, busy: false, onConfirm: noop, onClose: noop }));
    expect(html).toContain('Il manque un droit.');
    expect(html).toMatch(/<input[^>]*disabled/);
  });
  it('restaurer une carte archivée est grisé selon son type', () => {
    const cards = [{ itemId: 'i1', columnId: null, archivedBy: 'Nadia', archivedAt: '2026-12-01T00:00:00.000Z' }];
    const panel = (note: string | null) => draw(createElement(ArchivePanel, { cards, items: [{ id: 'i1', ref: 'A-1', title: 'Une', typeKey: task.key }], columns: [], ready: true, failed: false, readOnly: false, restoreNote: () => note, onRestore: noop, onClose: noop } as unknown as ComponentProps<typeof ArchivePanel>));
    expect(button(panel(null), 'archive-restore')).not.toMatch(/disabled/);
    expect(button(panel('Il manque un droit.'), 'archive-restore')).toMatch(/disabled/);
  });
  it('ajouter une carte ne propose que les types permis', () => {
    const add = (team: ProjectTeamRights | undefined) =>
      draw(createElement(KanbanQuickAdd, { ctx: context(team), view: { ...view, typeKeys: [task.key, milestone.key] }, state: 'c', stateLabel: 'À faire', readOnly: false, defaultOpen: true } as ComponentProps<typeof KanbanQuickAdd>));
    expect(add(undefined)).toContain(`value="${milestone.key}"`);
    expect(add(rights({ taches: 'edit' }))).not.toContain(`value="${milestone.key}"`);
    expect(add(rights({ taches: 'edit' }))).toContain('<form');
    expect(add(rights({ budget: 'edit' }))).not.toContain('<form');
  });
});

describe('calendrier', () => {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-15`;
  const dated = (id: string, t: typeof task) => ({ id, ref: id, rev: 1, typeKey: t.key, title: id, state: null, phase: null, parentId: null, fields: { [(t.roles?.date ?? t.roles?.due)!]: iso } }) as unknown as Item;
  const view = { ...def.views.find((v) => v.kind === 'calendar')!, typeKeys: [task.key, milestone.key] };
  const chips = (team: ProjectTeamRights | undefined) => {
    const html = draw(createElement(CalendarView, { view, ctx: context(team, [dated('T-1', task), dated('J-1', milestone)]) }));
    return ['T-1', 'J-1'].map((ref) => /draggable="(\w+)"/.exec(html.slice(html.indexOf(`data-item-ref="${ref}"`)))?.[1]);
  };
  it('une tâche se déplace, un jalon non, quand seule la rubrique Tâches est donnée', () => {
    expect(chips(undefined)).toEqual(['true', 'true']);
    expect(chips(rights({ taches: 'edit' }))).toEqual(['true', 'false']);
    expect(chips(rights({ budget: 'edit' }))).toEqual(['false', 'false']);
  });
});

describe('livrables, décisions et changements', () => {
  it('un lien demande les deux éléments, ou un seul avec une réunion', () => {
    const meeting = typeWith('meeting').key;
    const may = (team: ProjectTeamRights | undefined, other: string) => canLinkTypes({ teamRights: team }, def, decision.key, other);
    const only = rights({ decisions: 'edit' });
    expect([may(undefined, task.key), may(only, task.key), may(only, meeting), may(rights({}), meeting)]).toEqual([true, false, true, false]);
  });
  it('créer un livrable demande sa rubrique', () => {
    const tab = (team: ProjectTeamRights | undefined) => draw(createElement(DeliverablesTab, { ctx: context(team) }));
    expect(tab(undefined)).toContain('Créer un livrable');
    expect(tab(rights({ taches: 'delete' }))).not.toContain('Créer un livrable');
  });
  it('créer une action depuis une décision ou un changement demande la rubrique Tâches', () => {
    const entry = { ref: 'D-1', title: 'Choix', source: 'item', sourceLabel: decision.label, outcome: 'taken', target: { kind: 'item', itemId: 'd1' }, projectIds: ['p1'] } as unknown as DecisionEntry;
    const row = { id: 'c1', ref: 'C-1', title: 'Ajout', typeKey: change.key, status: 'approved' } as unknown as ComponentProps<typeof ChangeAction>['row'];
    const both = (team: ProjectTeamRights) => [
      draw(createElement(DecisionDetails, { entry, onOpenItem: noop, project: { id: 'p1', method: def, teamRights: team } })),
      draw(createElement(ChangeAction, { project: { id: 'p1', teamRights: team }, def, row, offered: true, onOpenItem: noop })),
    ];
    for (const html of both(rights({ decisions: 'edit' }))) expect(html).not.toContain('Créer une action');
    for (const html of both(rights({ decisions: 'edit', taches: 'edit' }))) expect(html).toContain('Créer une action');
    expect(both(rights({ decisions: 'edit' }))[0]).toContain('Remplacer cette décision');
  });
});
