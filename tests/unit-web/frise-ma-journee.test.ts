/** « Mon travail » et le Portefeuille de l'apparence « Frise » (D-516) : blocages en tête, sept jours, projets, prénom. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { MyWork, MyWorkRow, ProjectWork } from '../../src/renderer/features/my-work/data';

const TODAY = '2026-12-23';
let events: HistoryEvent[] | undefined;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: events, loading: false, error: null }) }));

const { TodaySection } = await import('../../src/renderer/features/my-work/MyWorkToday');
const { BlockedSection } = await import('../../src/renderer/features/my-work/MyWorkBlocked');
const { weekOf, WeekStrip } = await import('../../src/renderer/features/my-work/MyWorkWeek');
const { MyProjects, projectsBySeverity } = await import('../../src/renderer/features/my-work/MyWorkProjects');
const { firstNameOf } = await import('../../src/renderer/features/my-work/MyWorkPage');
const { hasMine, scopeWork, withoutBlocked, workRows } = await import('../../src/renderer/features/my-work/data');
const { bySeverity } = await import('../../src/renderer/features/portfolio/IndicatorsPanel');

const e = (id: string, date: string | null) => ({ id, ref: id, title: `Tâche ${id}`, typeLabel: 'Action', stateLabel: 'En cours', date, assignee: null });
const projet = (id: string, over: Partial<ProjectWork> = {}) =>
  ({ project: { id, name: `Projet ${id}`, code: id.toUpperCase(), counts: { total: 4, todo: 1, active: 1, done: 2, cancelled: 0, none: 0 } }, overdue: [], decisions: [], meetings: [], proposals: [], failed: [], ...over }) as unknown as ProjectWork;
const work = (projects: ProjectWork[], over: Partial<MyWork> = {}): MyWork => ({ today: TODAY, weekEnd: '2026-12-29', projects, activeCount: projects.length, ...over });
const lignes = (p: ProjectWork, l: ReturnType<typeof e>[]): MyWorkRow[] => l.map((x) => ({ p, e: x }));
const passage = (seq: number, entityId: string, after: string, at: string, comment?: string) =>
  ({ seq, id: `e${seq}`, at, entityId, entityKind: 'item', action: 'transitioned', changes: [{ field: 'state', before: null, after }], data: comment ? { comment } : null }) as unknown as HistoryEvent;

describe('« À faire aujourd’hui »', () => {
  const bloquee = e('A-2', '2026-12-11');
  const w = work([projet('p', { blocked: [bloquee], overdue: [e('A-3', '2026-12-22'), bloquee, e('A-1', '2026-12-10')], week: [e('A-5', '2026-12-28'), e('A-4', '2026-12-25')] })]);
  const rendu = (x: MyWork, over = {}) => renderToStaticMarkup(createElement(TodaySection, { today: TODAY, overdue: workRows(x, 'overdue'), week: workRows(x, 'week'), mineTail: '', onOpen: () => undefined, onFull: () => undefined, ...over }));
  it('ne répète pas ce qui est montré bloqué ; le retard le plus récent d’abord (D-1505), écrit en jours ; la suite par date', () => {
    const h = rendu(withoutBlocked(w));
    expect([...h.matchAll(/data-item-ref="([^"]+)"/g)].map((m) => m[1])).toEqual(['A-3', 'A-1', 'A-4', 'A-5']);
    expect(h).toContain('13 jours de retard');
    expect(h).toContain('1 jour de retard');
    expect(h).toContain('En retard · ');
    expect(rendu(w)).toContain('data-item-ref="A-2"');
  });
  it('retards masqués : la phrase vide n’affirme pas qu’il n’y en a aucun', () => {
    const vide = work([projet('p')]);
    expect(rendu(vide)).toContain('Aucun élément en retard');
    expect(rendu(vide, { lateShown: false })).not.toContain('retard');
  });
});

describe('ce qui est bloqué', () => {
  const rendu1 = (state: string) => renderToStaticMarkup(createElement(BlockedSection, { rows: [{ p: projet('p'), e: { ...e('a', null), state } }], today: TODAY, onOpen: () => undefined, onFull: () => undefined }));
  it('dit le motif et la durée du passage dans le statut actuel, jamais ceux d’un autre passage', () => {
    events = [passage(1, 'a', 'bloquee', '2026-12-01T10:00:00.000Z', 'Ancien.'), passage(3, 'a', 'bloquee', '2026-12-11T10:00:00.000Z', 'Attend la direction.')];
    expect(rendu1('bloquee')).toContain('Attend la direction.');
    expect(rendu1('bloquee')).toContain('bloqué depuis 12 jours');
    expect(rendu1('suspendue')).not.toContain('Attend la direction.');
    expect(rendu1('suspendue')).not.toContain('bloqué depuis');
  });
  it('trois lignes, puis l’accès à la liste entière ; un blocage sans échéance paraît aussi', () => {
    events = undefined;
    const p = projet('p');
    const rendu = (n: number) => renderToStaticMarkup(createElement(BlockedSection, { rows: lignes(p, Array.from({ length: n }, (_, i) => e(`A-${i + 1}`, null))), today: TODAY, onOpen: () => undefined, onFull: () => undefined }));
    expect(rendu(0)).toBe('');
    expect(rendu(1)).toContain('1 élément bloqué');
    expect(rendu(1)).not.toContain('bloqué depuis');
    expect(rendu(5).match(/data-item-ref=/g)).toHaveLength(3);
    expect(rendu(5)).toContain('Voir les 5 éléments');
  });
  it('« Ce qui me concerne » ne garde que mes blocages, et un blocage suffit à me concerner', () => {
    const w = work([projet('p', { blocked: [e('A-1', null), e('A-2', null)], mine: { itemIds: ['A-1'], meetingIds: [] } })]);
    expect(scopeWork(w, 'mine').projects[0]!.blocked!.map((x) => x.id)).toEqual(['A-1']);
    expect(hasMine(w)).toBe(true);
  });
});

describe('les sept jours', () => {
  const w = work([projet('p', { week: [e('A-1', TODAY), e('A-2', '2026-12-27')] })], { daysOff: ['2026-12-26', '2026-12-27'] });
  it('sept cases à partir d’aujourd’hui ; seul un jour rempli s’ouvre', () => {
    const jours = weekOf(w, { due: true, meetings: true });
    expect(jours.map((d) => d.date.slice(8))).toEqual(['23', '24', '25', '26', '27', '28', '29']);
    const h = renderToStaticMarkup(createElement(WeekStrip, { days: jours, onOpen: () => undefined, onMeeting: () => undefined }));
    expect(h.match(/<button/g)).toHaveLength(2);
    expect(h.match(/Non travaillé/g)).toHaveLength(2);
    expect(h).toContain('1 échéance');
  });
  it('rien dans la semaine, ou encarts masqués : aucune bande', () => {
    expect(renderToStaticMarkup(createElement(WeekStrip, { days: weekOf(w, { due: false, meetings: false }), onOpen: () => undefined, onMeeting: () => undefined }))).toBe('');
  });
});

describe('les projets, le plus grave d’abord', () => {
  it('« Mes projets » : blocages, puis retards ; un projet non lu ne montre pas de nombre', () => {
    const w = work([projet('a'), projet('b', { overdue: [e('1', '2026-12-01'), e('2', '2026-12-01')] }), projet('c', { blocked: [e('3', '2026-12-01')], overdue: [e('3', '2026-12-01')] }), projet('d', { overdue: [e('4', '2026-12-01')], failed: ['items.list'] })]);
    expect(projectsBySeverity(w).map((p) => p.project.id)).toEqual(['c', 'b', 'd', 'a']);
    const h = renderToStaticMarkup(createElement(MyProjects, { work: w, onOpen: () => undefined, onAll: () => undefined }));
    expect(h).toContain('1 bloqué');
    expect(h).toContain('2 en retard');
    expect(h).not.toContain('1 en retard'); // « c » est déjà compté bloqué, « d » n'est pas lu
    expect(h).toContain('Blocages et retards non lus');
  });
  it('Portefeuille : même ordre, sans changer la liste reçue', () => {
    const n = (value: number) => ({ applicable: true, value: Array.from({ length: value }) });
    const rows = [['a', 0, 5], ['b', 1, 0], ['c', 1, 2], ['d', 0, 0]].map(([id, b, o]) => ({ id, blocked: n(b as number), overdue: n(o as number) })) as unknown as (PortfolioProjectRow & { id: string })[];
    expect(bySeverity(rows).map((r) => (r as unknown as { id: string }).id)).toEqual(['c', 'b', 'a', 'd']);
    expect(rows[0]!.id).toBe('a');
  });
});

describe('prénom salué', () => {
  it('saute un nom de famille en majuscules ; sans nom, rien', () => {
    expect(['Camille Martin', 'MARTIN Camille', 'CAMILLE', '', undefined].map(firstNameOf)).toEqual(['Camille', 'Camille', 'CAMILLE', '', '']);
  });
});
