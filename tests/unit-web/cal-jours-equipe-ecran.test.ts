/**
 * CAL-d (D-136 Q1, Q3, Q7, Q8, D-158) — partie « Jours de travail de l'équipe » : phrase exigée, lecture seule pour qui n'est pas Administrateur, jours
 * de la semaine, fermetures, fériés gardés ou retirés, brouillon ↔ valeurs absolues. Markup statique, dates écrites en dur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import type { WorkcalView } from '../../src/renderer/api/workcal';
import { WorkDaysView, type WorkDaysViewProps } from '../../src/renderer/features/workdays/WorkDaysPage';
import {
  TEAM_PHRASE,
  TEAM_READ_ONLY,
  draftOfTeam,
  holidayKept,
  paramsOfTeamDraft,
  teamDirty,
  teamProblem,
  toggleHoliday,
} from '../../src/renderer/features/workdays/workdays-messages';
import guide04File from '../../docs/guide/04-projets-vues.md?raw';
import guide13File from '../../docs/guide/13-comptes-equipe.md?raw';

const guide04 = guide04File.replace(/\r\n/g, '\n');
const guide13 = guide13File.replace(/\r\n/g, '\n');

const baseTeam: WorkcalTeam = { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const stateOf = (team: WorkcalTeam, admin: boolean): WorkcalState => ({ team, people: [], project: null, withdrawn: [], holidaysConfirmed: true, self: { accountId: admin ? 'adm' : 'lou', name: admin ? 'Camille' : 'Lou', team: true, admin } });
function view(team: WorkcalTeam, admin: boolean): WorkcalView {
  const d = { permission: admin ? ('yes' as const) : ('no' as const), account: null };
  return { state: stateOf(team, admin), canEditTeam: admin, decision: d, personDecision: d, calendarOf: () => { throw new Error('non lu'); } };
}
const props = (v: WorkcalView, over: Partial<WorkDaysViewProps> = {}): WorkDaysViewProps => ({
  view: v, draft: draftOfTeam(v.state.team), year: 2031, busy: false, error: null, problem: null, saved: false, onDraft: () => undefined, onYear: () => undefined, onSave: () => undefined, ...over,
});
const html = (p: WorkDaysViewProps) => renderToStaticMarkup(createElement(WorkDaysView, p));

describe('CAL-d : écran des jours de l’équipe', () => {
  it('la phrase de D-158 est écrite, et dit que les autres nombres suivront', () => {
    expect(TEAM_PHRASE).toBe('Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, la charge et le planning comptent ces jours ; les autres nombres suivront.');
    expect(html(props(view(baseTeam, true)))).toContain(TEAM_PHRASE);
  });
  it('CAL-h, à l’intégration : le guide 13 recopie la phrase de l’équipe et sa « Limite actuelle » dit que le planning compte ces jours', () => {
    expect(guide13).toContain(`**${TEAM_PHRASE}**`);
    expect(guide13).not.toContain('le planning ne\nles utilise pas encore');
    expect(guide13).toMatch(/la \*\*charge\*\*, le \*\*planning\*\* et les \*\*écarts des références\*\* comptent ces jours/);
  });
  it('CAL-h, à l’intégration : le guide 04 dit que, sans réglage, le samedi et le dimanche sont grisés, et que le planning compte ces jours', () => {
    expect(guide04).not.toContain('plus de samedi ni de dimanche d\'office');
    expect(guide04).toContain('sans réglage, l\'équipe travaille du lundi au vendredi : le samedi et le dimanche sont donc grisés');
    expect(guide04).not.toContain('le planning et les autres nombres restent comptés en jours du calendrier');
    expect(guide04).toContain('la charge, le planning et les écarts des références comptent aussi ces jours ; les autres nombres ne les comptent pas encore');
  });
  it('jours de départ dits (rien de réglé) ; lundi à vendredi cochés, samedi et dimanche non', () => {
    const out = html(props(view(baseTeam, true)));
    expect(out).toContain('lundi au vendredi');
    for (const d of ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']) expect(out).toMatch(new RegExp(`aria-label="Jour travaillé de l’équipe : ${d}"[^>]*checked`));
    for (const d of ['samedi', 'dimanche']) expect(out).not.toMatch(new RegExp(`aria-label="Jour travaillé de l’équipe : ${d}"[^>]*checked`));
  });
  it('tout le monde voit ; qui n’est pas Administrateur ne peut rien changer (cases désactivées, pas de bouton d’enregistrement)', () => {
    const out = html(props(view({ ...baseTeam, source: 'team', closed: [{ from: '2031-08-04', to: '2031-08-15', part: 'day' }] }, false)));
    expect(out).toContain(TEAM_READ_ONLY);
    expect(out).toContain('value="2031-08-04"');
    expect(out).not.toContain('Enregistrer pour l’équipe');
    expect(out).not.toMatch(/<input(?![^>]*disabled)[^>]*type="checkbox"/);
  });
  it('l’Administrateur a le bouton ; les fériés de l’année affichée sont gardés d’office ; Alsace-Moselle ajoute le Vendredi saint', () => {
    const out = html(props(view(baseTeam, true)));
    expect(out).toContain('Enregistrer pour l’équipe');
    expect(out).toContain('Férié gardé : Noël 2031');
    expect(out).not.toContain('Férié gardé : Vendredi saint');
    const alsace = html(props(view({ ...baseTeam, alsaceMoselle: true }, true), { draft: draftOfTeam({ ...baseTeam, alsaceMoselle: true }) }));
    expect(alsace).toContain('Férié gardé : Vendredi saint 2031');
    expect(alsace).toContain('Férié gardé : Saint-Étienne (26 décembre) 2031');
  });
  it('un férié retiré pour l’année est décoché ; un autre millésime reste gardé', () => {
    const team = { ...baseTeam, source: 'team' as const, holidaysOff: [{ year: 2031, key: 'lundi-de-pentecote' }] };
    const d = draftOfTeam(team);
    expect(holidayKept(d, 2031, 'lundi-de-pentecote')).toBe(false);
    expect(holidayKept(d, 2032, 'lundi-de-pentecote')).toBe(true);
    expect(html(props(view(team, true), { draft: d }))).toMatch(/aria-label="Férié gardé : Lundi de Pentecôte 2031"(?![^>]*checked)/);
  });
  it('brouillon ↔ valeurs absolues : rythme de départ = aucun rythme ; samedi coché = sept cases ; fermetures rangées ; rien changé = pas de brouillon en attente', () => {
    const team = { ...baseTeam, source: 'team' as const };
    const d = draftOfTeam(team);
    expect(paramsOfTeamDraft(d)).toEqual({ rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    expect(teamDirty(d, team)).toBe(false);
    const withSaturday = { ...d, weekdays: [true, true, true, true, true, true, false] };
    expect(paramsOfTeamDraft(withSaturday).rhythm).toEqual({ weeks: [[1, 2, 3, 4, 5, 6].map((day) => ({ day, part: 'day' }))], anchor: null });
    expect(teamDirty(withSaturday, team)).toBe(true);
    const closed = { ...d, closed: [{ from: '2031-12-22', to: '2031-12-26', part: 'day' as const }, { from: '2031-08-04', to: '2031-08-15', part: 'day' as const }] };
    expect(paramsOfTeamDraft(closed).closed.map((s) => s.from)).toEqual(['2031-08-04', '2031-12-22']);
    expect(paramsOfTeamDraft(toggleHoliday(d, 2031, 'noel', false)).holidaysOff).toEqual([{ year: 2031, key: 'noel' }]);
  });
  it('refus avant l’appel : aucun jour travaillé, fermeture à l’envers ou sans date', () => {
    const d = draftOfTeam(baseTeam);
    expect(teamProblem({ ...d, weekdays: [false, false, false, false, false, false, false] })).toContain('au moins un jour');
    expect(teamProblem({ ...d, closed: [{ from: '2031-08-15', to: '2031-08-04', part: 'day' }] })).toContain('Une fermeture');
    expect(teamProblem({ ...d, closed: [{ from: '', to: '', part: 'day' }] })).toContain('Une fermeture');
    expect(teamProblem(d)).toBeNull();
  });
  it('un rythme particulier (demi-journées) est gardé tel quel et dit', () => {
    const half = { weeks: [[{ day: 1, part: 'am' as const }, { day: 2, part: 'day' as const }]], anchor: null };
    const team = { ...baseTeam, source: 'team' as const, rhythm: half };
    const d = draftOfTeam(team);
    expect(d.weekdays).toBeNull();
    expect(paramsOfTeamDraft(d).rhythm).toEqual(half);
    expect(html(props(view(team, true), { draft: d }))).toContain('particulier');
  });
});
