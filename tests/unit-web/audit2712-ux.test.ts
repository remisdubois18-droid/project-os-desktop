/**
 * Audit du 27/12/2026, thème UX (D-640 à D-644) : règles pures derrière les corrections — gestes des derniers projets,
 * « Ma journée », rappels de la personne, listes à prolonger, responsable proposé, présences d'un seul geste.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { REMINDER_GROUP_ORDER, type Reminders } from '../../src/core/reminders/compute';
import { splitReminders } from '../../src/core/reminders/mine';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { ownRole } from '../../src/renderer/features/projects/NewProjectWizard';
import { findGestures } from '../../src/renderer/features/search/gestures';
import { pickRecent } from '../../src/renderer/features/projects/recent-projects';
import { spaceRoute } from '../../src/renderer/shell/menu/model';
import type { Route } from '../../src/renderer/shell/navigation';

const sent: [string, unknown][] = [];
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  withBatch: async (run: (c: (m: string, p: unknown) => Promise<void>) => Promise<unknown>) => run(async (m, p) => void sent.push([m, p])),
}));

const nav = (projectId: string, projectName: string): CurrentProjectNav => ({
  projectId,
  projectName,
  openTab: () => undefined,
  groups: [{ key: 'risques', label: 'Risques et décisions', tabs: [{ key: 'tab:raid', label: 'RAID' }] }],
});
const routeOf = (key: string): Route => ({ kind: 'section', key });
const summary = (id: string, over: Partial<ProjectSummary> = {}) => ({ id, name: id, status: 'active', ...over }) as ProjectSummary;

describe('D-640 — recherche hors d’un projet et « Ma journée »', () => {
  it('le geste est proposé dans chacun des derniers projets, nommé', () => {
    const r = findGestures('ajouter un risque', { entries: [], project: null, recents: [nav('p1', 'Alpha'), nav('p2', 'Bêta')], routeOf });
    expect(r.slice(0, 2).map((g) => [g.label, g.route, g.where])).toEqual([
      ['Ajouter un risque', { kind: 'project', projectId: 'p1', tab: 'tab:raid' }, 'Projet « Alpha » › Risques et décisions › RAID'],
      ['Ajouter un risque', { kind: 'project', projectId: 'p2', tab: 'tab:raid' }, 'Projet « Bêta » › Risques et décisions › RAID'],
    ]);
    expect(new Set(r.map((g) => g.id)).size).toBe(r.length);
  });
  it('derniers projets ouverts encore actifs ; sans aucun, les premiers de la liste', () => {
    const active = [summary('a'), summary('b'), summary('c')];
    expect(pickRecent(['c', 'parti', 'a', 'b'], active).map((p) => p.id)).toEqual(['c', 'a']);
    expect(pickRecent([], active).map((p) => p.id)).toEqual(['a', 'b']);
    expect(pickRecent(['a'], [summary('a', { status: 'closed' }), summary('b')]).map((p) => p.id)).toEqual(['b']);
    // Un projet rendu ne se modifie plus : ses gestes n'aboutiraient pas.
    expect(pickRecent(['a'], [summary('a', { handedBack: {} as never }), summary('b')]).map((p) => p.id)).toEqual(['b']);
  });
  it('« Ma journée » ouvre toujours Mon travail ; une autre partie reprend là où on l’a laissée', () => {
    const last: Route = { kind: 'meetings' };
    expect(spaceRoute('journee', last, 'shell:my-work')).toEqual({ kind: 'my-work' });
    expect(spaceRoute('projet', { kind: 'project', projectId: 'p1' }, undefined)).toEqual({ kind: 'project', projectId: 'p1' });
    expect(spaceRoute('projet', undefined, undefined)).toEqual({ kind: 'project-choice' });
  });
});

describe('D-643 — rappels de la personne', () => {
  it('aucune ligne perdue, l’ordre et les nombres suivent', () => {
    const line = (itemId: string) => ({ itemId }) as never;
    const all = {
      groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: key === 'overdue' ? [line('a'), line('b'), line('c')] : key === 'soon' ? [line('d')] : [] })),
      counts: {},
      total: 4,
    } as unknown as Reminders;
    const { mine, others } = splitReminders(all, (l) => ['a', 'c'].includes((l as unknown as { itemId: string }).itemId));
    expect([mine.total, mine.counts.overdue, others.total, others.counts.overdue, others.counts.soon]).toEqual([2, 2, 2, 1, 1]);
    expect(mine.groups.find((g) => g.key === 'overdue')!.lines).toEqual([{ itemId: 'a' }, { itemId: 'c' }]);
  });
});

describe('D-642 — présences', () => {
  it('« Tous présents » ne touche pas une absence déjà notée', async () => {
    const { markAllPresent } = await import('../../src/renderer/features/meetings/common');
    const n = await markAllPresent([{ id: '1', attendance: 'unknown' }, { id: '2', attendance: 'absent' }, { id: '3', attendance: 'unknown' }] as never);
    expect(n).toBe(2);
    expect(sent.map(([, p]) => p)).toEqual([{ id: '1', attendance: 'present' }, { id: '3', attendance: 'present' }]);
  });
});

describe('D-644 — responsable proposé à la création', () => {
  const defs = [
    { key: 'commanditaire', label: 'Commanditaire', type: 'person' },
    { key: 'chef', label: 'Chef de projet', type: 'person' },
  ] as FieldDef[];
  it('seulement quand la personne est seule, et seulement pour qui mène le projet', () => {
    expect(ownRole(defs, [{ name: 'Ana Roy', self: true }])).toEqual({ chef: 'Ana Roy' });
    expect(ownRole(defs, [{ name: 'Ana Roy', self: true }, { name: 'Bo Lambert' }])).toEqual({});
    // « Chef de projet » passe avant un autre responsable, quel que soit leur ordre.
    expect(ownRole([{ key: 'service', label: 'Responsable du service', type: 'person' } as FieldDef, ...defs], [{ name: 'Ana Roy', self: true }])).toEqual({ chef: 'Ana Roy' });
    expect(ownRole(defs.slice(0, 1), [{ name: 'Ana Roy', self: true }])).toEqual({});
    expect(ownRole(defs, null)).toEqual({});
  });
});
