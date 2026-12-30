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
  draftOfTeam,
  holidayKept,
  paramsOfTeamDraft,
  teamDirty,
  teamProblem,
  toggleHoliday,
} from '../../src/renderer/features/workdays/workdays-messages';
import guide13File from '../../docs/guide/13-jours-de-travail.md?raw';
import guide20File from '../../docs/guide/20-planning-calendrier.md?raw';

const guide13 = guide13File.replace(/\r\n/g, '\n');
const guide20 = guide20File.replace(/\s+/g, ' ');

const baseTeam: WorkcalTeam = { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const stateOf = (team: WorkcalTeam): WorkcalState => ({ team, people: [], project: null, withdrawn: [], holidaysConfirmed: true, self: { name: 'Camille' } });
function view(team: WorkcalTeam): WorkcalView {
  return { state: stateOf(team), calendarOf: () => { throw new Error('non lu'); } };
}
const props = (v: WorkcalView, over: Partial<WorkDaysViewProps> = {}): WorkDaysViewProps => ({
  view: v, draft: draftOfTeam(v.state.team), year: 2031, busy: false, error: null, problem: null, saved: false, onDraft: () => undefined, onYear: () => undefined, onSave: () => undefined, ...over,
});
const html = (p: WorkDaysViewProps) => renderToStaticMarkup(createElement(WorkDaysView, p));

describe('CAL-d : écran des jours de l’équipe', () => {
  it('la phrase de D-158 est écrite : ce qui compte ces jours (l’échéance des prêts comprise, CAL-j) et ce qui reste en jours du calendrier', () => {
    expect(TEAM_PHRASE).toBe(
      'Ces jours comptent pour les règles et les boutons d’échéance, les rappels, les messages, le planning et les répétitions « tous les N jours de travail ». Ils comptent aussi pour la charge, les écarts des références, la revue des risques, le préavis des marchés, les jalons à surveiller et les prêts. Les autres répétitions restent en jours du calendrier : tous les N jours, semaines, mois ou années, jours de la semaine choisis, rang dans le mois.',
    );
    expect(TEAM_PHRASE).not.toContain('suivront');
    expect(html(props(view(baseTeam)))).toContain(TEAM_PHRASE);
  });
  it('chapitre 13 : le planning, la charge et l’échéance d’un prêt comptent ces jours ; les autres répétitions restent en jours du calendrier', () => {
    const debut = guide13.indexOf('## Où ces jours comptent');
    const passage = debut < 0 ? '' : guide13.slice(debut, guide13.indexOf('\n## ', debut + 1)).replace(/\s+/g, ' ');
    expect(passage).toContain('le planning : durées, marges et jours hachurés sur les barres');
    expect(passage).toContain('la charge et les temps passés, avec les jours de la personne qui fait le travail');
    expect(passage).toContain('prennent toujours les jours de l’**équipe** : - les écarts de la rubrique **Références du planning** (dans le Gantt, ce sont les jours de la personne en charge) ; - la courbe d’un sprint ; - l’échéance d’un projet prêté.');
    expect(passage).toContain('Les autres répétitions comptent tous les jours du calendrier');
  });
  it('chapitre 20 : sans réglage, le samedi, le dimanche et les jours fériés sont grisés', () => {
    expect(guide20).toContain('Sans réglage, ce sont le samedi, le dimanche et les jours fériés.');
  });
  it('jours de départ dits (rien de réglé) ; lundi à vendredi cochés, samedi et dimanche non', () => {
    const out = html(props(view(baseTeam)));
    expect(out).toContain('lundi au vendredi');
    for (const d of ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']) expect(out).toMatch(new RegExp(`aria-label="Jour travaillé de l’équipe : ${d}"[^>]*checked`));
    for (const d of ['samedi', 'dimanche']) expect(out).not.toMatch(new RegExp(`aria-label="Jour travaillé de l’équipe : ${d}"[^>]*checked`));
  });
  it('le bouton est là ; les fériés de l’année affichée sont gardés d’office ; Alsace-Moselle ajoute le Vendredi saint', () => {
    const out = html(props(view(baseTeam)));
    expect(out).toContain('Enregistrer pour l’équipe');
    expect(out).toContain('Férié gardé : Noël 2031');
    expect(out).not.toContain('Férié gardé : Vendredi saint');
    const alsace = html(props(view({ ...baseTeam, alsaceMoselle: true }), { draft: draftOfTeam({ ...baseTeam, alsaceMoselle: true }) }));
    expect(alsace).toContain('Férié gardé : Vendredi saint 2031');
    expect(alsace).toContain('Férié gardé : Saint-Étienne (26 décembre) 2031');
  });
  it('un férié retiré pour l’année est décoché ; un autre millésime reste gardé', () => {
    const team = { ...baseTeam, source: 'team' as const, holidaysOff: [{ year: 2031, key: 'lundi-de-pentecote' }] };
    const d = draftOfTeam(team);
    expect(holidayKept(d, 2031, 'lundi-de-pentecote')).toBe(false);
    expect(holidayKept(d, 2032, 'lundi-de-pentecote')).toBe(true);
    expect(html(props(view(team), { draft: d }))).toMatch(/aria-label="Férié gardé : Lundi de Pentecôte 2031"(?![^>]*checked)/);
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
    expect(html(props(view(team), { draft: d }))).toContain('particulier');
  });
});
