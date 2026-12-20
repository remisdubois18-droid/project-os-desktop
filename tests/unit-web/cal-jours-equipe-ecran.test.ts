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
import guide13File from '../../docs/guide/13-jours-de-travail.md?raw';

const guide04 = guide04File.replace(/\r\n/g, '\n');
const guide13 = guide13File.replace(/\r\n/g, '\n');

const baseTeam: WorkcalTeam = { source: 'default', rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const stateOf = (team: WorkcalTeam, admin: boolean): WorkcalState => ({ team, people: [], project: null, withdrawn: [], holidaysConfirmed: true, self: { name: admin ? 'Camille' : 'Lou' } });
function view(team: WorkcalTeam, admin: boolean): WorkcalView {
  return { state: stateOf(team, admin), canEditTeam: admin, calendarOf: () => { throw new Error('non lu'); } };
}
const props = (v: WorkcalView, over: Partial<WorkDaysViewProps> = {}): WorkDaysViewProps => ({
  view: v, draft: draftOfTeam(v.state.team), year: 2031, busy: false, error: null, problem: null, saved: false, onDraft: () => undefined, onYear: () => undefined, onSave: () => undefined, ...over,
});
const html = (p: WorkDaysViewProps) => renderToStaticMarkup(createElement(WorkDaysView, p));

describe('CAL-d : écran des jours de l’équipe', () => {
  it('la phrase de D-158 est écrite : ce qui compte ces jours (l’échéance des prêts comprise, CAL-j) et ce qui reste en jours du calendrier', () => {
    expect(TEAM_PHRASE).toBe(
      'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.',
    );
    expect(TEAM_PHRASE).not.toContain('suivront');
    // Audit du 18/12/2026 (PAR-T13) : la phrase est dans le seul « En savoir plus » de la page, en tête de la rubrique
    // (`MyWorkDaysView`, essayé dans `c9-portefeuille-jours-aide.test.ts`) ; la partie de l'équipe ne la répète pas.
    expect(html(props(view(baseTeam, true)))).not.toContain('Ce que ces jours changent');
  });
  it('CAL-h, à l’intégration : le guide 13 recopie la phrase de l’équipe et sa « Limite actuelle » dit que le planning compte ces jours', () => {
    expect(guide13).toContain(`**${TEAM_PHRASE}**`);
    expect(guide13).not.toContain('le planning ne\nles utilise pas encore');
    expect(guide13).toMatch(/la \*\*charge\*\*, le \*\*planning\*\* et les \*\*écarts des références\*\* comptent ces jours/);
  });
  it('CAL-j, Demande J2 : la « Limite actuelle » du guide 13 ajoute l’échéance d’un prêt (jamais les jours d’une personne) et garde les répétitions en jours du calendrier', () => {
    const debut = guide13.indexOf('**Limite actuelle.**');
    const limite = debut < 0 ? '' : guide13.slice(debut, guide13.indexOf('### Jours de travail par défaut', debut)).replace(/\s+/g, ' ');
    expect(limite).toContain('l’**échéance d’un prêt** se compte aussi en jours de travail, mais jamais avec les jours d’une personne (voir le [chapitre 16](16-partage-de-projet.md))');
    expect(limite).toContain('Les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.');
    expect(limite).not.toContain('les prochaines livraisons de ce chantier les prendront en compte');
  });
  it('CAL-h, à l’intégration : le guide 04 dit que, sans réglage, le samedi et le dimanche sont grisés, et que le planning compte ces jours', () => {
    expect(guide04).not.toContain('plus de samedi ni de dimanche d\'office');
    expect(guide04).toContain('sans réglage, l\'équipe compte lundi à vendredi hors fériés, jours de départ : le samedi et le dimanche sont donc grisés');
    expect(guide04).not.toContain('le planning et les autres nombres restent comptés en jours du calendrier');
    expect(guide04).toContain('la charge, le planning et les écarts des références comptent aussi ces jours ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours');
  });
  it('CAL-j, Demande J2 : le guide 04 ne range plus l’échéance d’un prêt dans ce qui reste en jours du calendrier ; la cadence des répétitions y reste', () => {
    expect(guide04).not.toContain('l\'échéance d\'un prêt et la cadence des cartes qui se répètent restent en jours du calendrier');
    expect(guide04).toContain(
      'les rappels, les messages, les boutons d’échéance, l\'échéance d\'un prêt (jamais avec les jours d\'une personne : voir le chapitre 16), la charge, le planning et les écarts des références comptent aussi ces jours ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier.',
    );
  });
  it('jours de départ dits (rien de réglé) ; lundi à vendredi cochés, samedi et dimanche non', () => {
    const out = html(props(view(baseTeam, true)));
    expect(out).toContain('lundi au vendredi');
    for (const d of ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']) expect(out).toMatch(new RegExp(`aria-label="Jour travaillé par défaut : ${d}"[^>]*checked`));
    for (const d of ['samedi', 'dimanche']) expect(out).not.toMatch(new RegExp(`aria-label="Jour travaillé par défaut : ${d}"[^>]*checked`));
  });
  it('tout le monde voit ; qui n’est pas Administrateur ne peut rien changer (cases désactivées, pas de bouton d’enregistrement)', () => {
    const out = html(props(view({ ...baseTeam, source: 'team', closed: [{ from: '2031-08-04', to: '2031-08-15', part: 'day' }] }, false)));
    expect(out).toContain(TEAM_READ_ONLY);
    expect(out).toContain('value="2031-08-04"');
    expect(out).not.toContain('Enregistrer les jours par défaut');
    expect(out).not.toMatch(/<input(?![^>]*disabled)[^>]*type="checkbox"/);
  });
  it('l’Administrateur a le bouton ; les fériés de l’année affichée sont gardés d’office ; Alsace-Moselle ajoute le Vendredi saint', () => {
    const out = html(props(view(baseTeam, true)));
    expect(out).toContain('Enregistrer les jours par défaut');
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
