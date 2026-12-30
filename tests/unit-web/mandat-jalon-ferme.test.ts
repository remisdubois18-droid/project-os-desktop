/**
 * Mandat D-288, tranche jalon-ferme (CH-390, vague 11 ; écart 2 de x-t-essais, S07-c). Un jalon ponctuel posé un jour non travaillé est
 * signalé sur la frise, avec la même règle que « Mon travail » (`reminderWork(...).off`, c'est-à-dire `!isWorkday`) :
 *  - nom accessible et infobulle du point : « …, jalon le 3 mars 2027, jour non travaillé » ; mot visible « Jour non travaillé » devant le titre ;
 *  - le jour vient de la seule réponse de la partie locale (`planning.workdays`, jours de la personne responsable, sinon de l'équipe) : l'écran
 *    ne calcule aucun jour ; équivalence prouvée ici avec la règle de « Mon travail » sur les mêmes jours (fermeture, demi-journée, week-end) ;
 *  - jours non lus (droit refusé, échec, lecture en cours) : rien n'est dit, rien n'est deviné ;
 *  - échelle « par semaine » : les jours sont lus pour le jalon, sans aucune hachure ni phrase des jours (rendu d'avant inchangé).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { calendarFor, type TeamCalendarData, type WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { barDays, planningDays } from '../../src/core/domain/workday-spans';
import { reminderWork } from '../../src/core/reminders/work';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { addMilestoneType, milestoneViewChoices } from '../../src/core/studio-extras/milestone-type';
import { milestoneOffDay, milestoneTimelineName, milestoneTimelineTitle, MILESTONE_OFF_WORD } from '../../src/renderer/features/projects/milestones/milestone-marks';
import { withoutTags } from '../helpers/texte-html';

let planState: unknown = null;
const planArgs: { enabled: boolean; from: string; to: string }[] = [];
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({
  ...(await orig<object>()),
  usePlanDays: (a: { enabled: boolean; from: string; to: string }) => {
    planArgs.push(a);
    return a.enabled ? planState : null;
  },
}));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, allowed: [], viewEmpties: () => false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/board-columns-view', () => ({
  columnsSource: () => ({ ok: false, reason: 'none' }),
  useBoardColumnsView: () => ({ ready: true, available: false, mode: 'mixed', columns: [], items: [], columnsRead: false }),
}));
let display = { scale: 'day', groupBy: 'none' };
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [display, () => undefined] }));

const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 2, 1, 10, 0, 0));
  planState = null;
  planArgs.length = 0;
  display = { scale: 'day', groupBy: 'none' };
});
afterEach(() => vi.useRealTimers());

/* ------------------------------------------------------------------------------------------------ données fictives */
function method(): MethodDefinition {
  const base = structuredClone(simpleMethod) as MethodDefinition;
  const picked = milestoneViewChoices(base).filter((c) => c.suggested).map((c) => c.key);
  return addMilestoneType(base, picked).definition!;
}
const def = method();
const jalon = (id: string, ref: string, date: string, title = 'Livraison du fournisseur'): Item =>
  ({ id, projectId: 'p1', typeKey: 'jalon', ref, title, state: 'prevu', deletedAt: null, fields: { date } }) as unknown as Item;
const action = { id: 'a', projectId: 'p1', typeKey: 'action', ref: 'A-1', title: 'Préparer les salles', state: 'a_faire', deletedAt: null, fields: { debut: '2027-03-01', echeance: '2027-03-05' } } as unknown as Item;
const ctx = (items: Item[]) =>
  ({ project: { id: 'p1', name: 'Équipement des écoles', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0' }, method: { definition: def }, items, openItem: () => undefined, openTab: () => undefined }) as never;
const view = def.views.find((v) => v.kind === 'timeline')!;
const render = (items: Item[]) => renderToStaticMarkup(createElement(TimelineView, { view, ctx: ctx(items) }));
/** Ligne de la frise de référence `ref` (colonne du titre et piste). */
const row = (html: string, ref: string) => html.split(`data-item-ref="${ref}"`)[1]!.split('class="timeline-row"')[0]!;
const pointOf = (html: string, ref: string) => /<button type="button" class="timeline-bar[^"]*is-milestone[^"]*"[^>]*title="([^"]*)"[^>]*aria-label="([^"]*)"/.exec(row(html, ref));

/** Jours de l'équipe : lundi à vendredi ; mercredi 3 mars 2027 fermé ; jeudi 4 mars fermé l'après-midi seulement ; Claire ne travaille pas le vendredi. */
const team: TeamCalendarData = {
  rhythm: { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' as const }))], anchor: null },
  rhythms: [],
  closed: [
    { from: '2027-03-03', to: '2027-03-03', part: 'day' },
    { from: '2027-03-04', to: '2027-03-04', part: 'pm' },
  ],
  worked: [],
  alsaceMoselle: false,
  holidaysOff: [],
};
const calendars = {
  team,
  people: [{ name: 'Claire', rhythm: { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' as const }))], anchor: null }, rhythms: [], off: [], worked: [] }],
  project: null,
} as unknown as WorkcalCalendars;

/** Réponse de la partie locale pour les éléments donnés (fonction même du serveur), fenêtre de mars 2027. */
const answer = (items: Item[]) => ({ projectId: 'p1', ...planningDays({ calendars, def, items, typeKeys: view.typeKeys, from: '2027-02-26', to: '2027-03-31' }) });
const ready = (items: Item[]) => ({ team: calendarFor(null, calendars), persons: 'ready', response: answer(items) });

/* ------------------------------------------------------------------------------------------------ mots */
describe('jalon-ferme — mots du point', () => {
  it('nom accessible et infobulle : « jour non travaillé » après la date, avant « en retard »', () => {
    expect(milestoneTimelineName('J-1', 'Livraison du fournisseur', '2027-03-03', false, true)).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé');
    expect(milestoneTimelineName('J-1', 'Livraison du fournisseur', '2027-03-03', true, true)).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé, en retard');
    expect(milestoneTimelineName('J-1', 'Livraison du fournisseur', '2027-03-02')).toBe('J-1 Livraison du fournisseur, jalon le 2 mars 2027');
    expect(milestoneTimelineTitle('J-1', 'Livraison du fournisseur', '2027-03-03', true)).toBe('J-1 — Livraison du fournisseur : jalon le 3 mars 2027, jour non travaillé');
    expect(milestoneTimelineTitle('J-1', 'Livraison du fournisseur', '2027-03-02')).toBe('J-1 — Livraison du fournisseur : jalon le 2 mars 2027');
    expect(MILESTONE_OFF_WORD).toBe('Jour non travaillé');
  });
});

/* ------------------------------------------------------------------------------------------------ même règle que « Mon travail » */
describe('jalon-ferme — même règle que « Mon travail »', () => {
  it('pour chaque jour de mars 2027, équipe et Claire : signal de la frise = « tombe un jour non travaillé » de « Mon travail »', () => {
    const roles = def.objectTypes.find((t) => t.key === 'jalon')!.roles!;
    let checked = 0;
    for (let d = '2027-03-01'; d <= '2027-03-31'; d = addDays(d, 1)) {
      for (const who of [null, 'Claire'] as const) {
        const item = { ...jalon('j', 'J-1', d), fields: { [roles.date!]: d, ...(who && roles.assignee ? { [roles.assignee]: who } : {}) } } as unknown as Item;
        const bar = barDays(answer([item]), 'j');
        // « Mon travail » : `reminderWork` sur le calendrier de la personne responsable (sinon de l'équipe), lu comme `calendarOfDay`.
        const monTravail = reminderWork(calendarFor(who && roles.assignee ? who : null, calendars, { asOf: '2027-02-26' }).calendar, '2027-02-26', d)!.off;
        expect(milestoneOffDay(bar, d), `${d} ${who ?? 'équipe'}`).toBe(monTravail);
        checked += 1;
      }
    }
    expect(checked).toBe(62);
    // Témoins : mercredi fermé oui ; jeudi fermé l'après-midi seulement non (une demi-journée se travaille) ; samedi oui.
    expect(milestoneOffDay(barDays(answer([jalon('j', 'J-1', '2027-03-03')]), 'j'), '2027-03-03')).toBe(true);
    expect(milestoneOffDay(barDays(answer([jalon('j', 'J-1', '2027-03-04')]), 'j'), '2027-03-04')).toBe(false);
    expect(milestoneOffDay(barDays(answer([jalon('j', 'J-1', '2027-03-06')]), 'j'), '2027-03-06')).toBe(true);
  });

  it('jours non lus ou jalon hors de la réponse : rien n’est dit', () => {
    expect(milestoneOffDay(null, '2027-03-03')).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------------------ frise */
describe('jalon-ferme — frise', () => {
  const items = [jalon('j', 'J-1', '2027-03-03'), jalon('k', 'J-2', '2027-03-02', 'Réunion de chantier'), action];

  it('jalon posé le mercredi fermé : mot visible devant le titre, nom accessible et infobulle le disent ; le jalon d’un jour travaillé non', () => {
    planState = ready(items);
    const html = render(items);
    const j = pointOf(html, 'J-1')!;
    expect(j[2]).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé');
    expect(j[1]).toBe('J-1 — Livraison du fournisseur : jalon le 3 mars 2027, jour non travaillé');
    const label = row(html, 'J-1').split('timeline-track')[0]!;
    expect(label).toContain('data-milestone-off="true"');
    expect(withoutTags(label.replace(/^[^>]*>/, ''))).toMatch(/^Jour non travaillé\s*J-1 Livraison du fournisseur/);
    const k = pointOf(html, 'J-2')!;
    expect(k[2]).toBe('J-2 Réunion de chantier, jalon le 2 mars 2027');
    expect(row(html, 'J-2')).not.toContain('data-milestone-off');
    // Une barre ordinaire garde ses mots d'avant (« jours non travaillés : … »), sans le mot du jalon.
    expect(row(html, 'A-1')).not.toContain('data-milestone-off');
    expect(row(html, 'A-1')).toContain('jours non travaillés : ');
  });

  it('jours des responsables en échec ou pas encore lus : rien n’est dit (l’écran ne devine jamais)', () => {
    for (const s of [
      { ...ready(items), persons: 'failed', response: null },
      null,
    ]) {
      planState = s;
      const html = render(items);
      expect(pointOf(html, 'J-1')![2]).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027');
      expect(html).not.toContain('data-milestone-off');
    }
  });

  it('échelle « par semaine » : les jours sont lus pour le jalon et le signal est dit ; aucune hachure, aucune colonne grisée, aucune phrase des jours', () => {
    display = { scale: 'week', groupBy: 'none' };
    planState = ready(items);
    const html = render(items);
    expect(planArgs.at(-1)!.enabled).toBe(true);
    expect(pointOf(html, 'J-1')![2]).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé');
    expect(html).toContain('data-milestone-off="true"');
    expect(html).not.toContain('timeline-bar-off');
    expect(html).not.toContain('data-off');
    expect(html).not.toContain('timeline-off-band');
    expect(html).not.toContain('Jours non travaillés');
    expect(row(html, 'A-1')).not.toContain('jours non travaillés');
  });

  it('échelle « par mois », frise de plus de 1 200 jours : la lecture se borne aux jalons dessinés, le signal reste dit', () => {
    display = { scale: 'month', groupBy: 'none' };
    const loin = { ...action, id: 'b', ref: 'A-2', fields: { debut: '2027-03-01', echeance: '2031-06-30' } } as unknown as Item;
    const all = [jalon('j', 'J-1', '2027-03-03'), jalon('k', 'J-2', '2027-03-09', 'Réunion de chantier'), loin];
    planState = ready(all);
    const html = render(all);
    expect(planArgs.at(-1)).toMatchObject({ enabled: true, from: '2027-03-03', to: '2027-03-09' });
    expect(pointOf(html, 'J-1')![2]).toBe('J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé');
    expect(html).not.toContain('timeline-bar-off');
  });

  it('jalon de Claire (jours d’une personne) : le vendredi où elle ne travaille pas est signalé, celui de l’équipe non', () => {
    const roles = def.objectTypes.find((t) => t.key === 'jalon')!.roles!;
    expect(roles.assignee).toBeTruthy();
    const claire = { ...jalon('c', 'J-3', '2027-03-05', 'Visite de Claire'), fields: { [roles.date!]: '2027-03-05', [roles.assignee!]: 'Claire' } } as unknown as Item;
    const equipe = jalon('e', 'J-4', '2027-03-05', 'Visite de l’équipe');
    planState = ready([claire, equipe]);
    const html = render([claire, equipe]);
    expect(pointOf(html, 'J-3')![2]).toBe('J-3 Visite de Claire, jalon le 5 mars 2027, jour non travaillé');
    expect(pointOf(html, 'J-4')![2]).toBe('J-4 Visite de l’équipe, jalon le 5 mars 2027');
  });

  it('échelle « par semaine » sans jalon ponctuel : aucune lecture (comportement d’avant)', () => {
    display = { scale: 'week', groupBy: 'none' };
    render([action]);
    expect(planArgs.at(-1)!.enabled).toBe(false);
  });
});
