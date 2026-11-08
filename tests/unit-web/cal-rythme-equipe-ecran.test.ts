/**
 * CAL-k (D-172, D-136 Q3 et Q8) — écran des jours de l'équipe : « à partir du » au changement de rythme (jour local du poste, envoyé par l'écran),
 * liste des rythmes datés (retirer, rétablir), rythme de base montré comme « avant le ‹première date› », brouillon ↔ valeurs absolues. Markup statique,
 * dates écrites en dur, aucune horloge.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WorkcalRhythm, WorkcalState, WorkcalTeam, WorkcalWithdrawn } from '../../src/core/contracts/api/workcal';
import type { WorkcalView } from '../../src/renderer/api/workcal';
import { WorkDaysView, type WorkDaysViewProps } from '../../src/renderer/features/workdays/WorkDaysPage';
import {
  PAST_NOTE_PREFIX,
  REMOVED_STARTED_NOTE,
  RHYTHM_FROM_LABEL,
  pastNote,
  removeRhythm,
  removedRhythms,
  restoreRhythm,
  rhythmEdited,
  rhythmLines,
  rhythmProblem,
  rhythmText,
} from '../../src/renderer/features/workdays/team-rhythm-messages';
import { draftOfTeam, paramsOfTeamDraft, teamDirty, type TeamDraft } from '../../src/renderer/features/workdays/workdays-messages';

const rh = (days: number[]): WorkcalRhythm => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const MON_FRI = rh([1, 2, 3, 4, 5]);
const MON_THU = rh([1, 2, 3, 4]);
const MON_WED = rh([1, 2, 3]);
const baseTeam: WorkcalTeam = { source: 'team', rhythm: MON_FRI, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const dated: WorkcalTeam = { ...baseTeam, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] };
const TODAY = '2031-09-15';
const stateOf = (team: WorkcalTeam, withdrawn: WorkcalWithdrawn[] = []): WorkcalState => ({ team, people: [], project: null, withdrawn, holidaysConfirmed: true, self: { accountId: 'adm', name: 'Camille', team: true, admin: true } });
function view(team: WorkcalTeam, admin = true, withdrawn: WorkcalWithdrawn[] = []): WorkcalView {
  const d = { permission: admin ? ('yes' as const) : ('no' as const), account: null };
  return { state: stateOf(team, withdrawn), canEditTeam: admin, decision: d, personDecision: d, calendarOf: () => { throw new Error('non lu'); } };
}
const props = (v: WorkcalView, over: Partial<WorkDaysViewProps> = {}): WorkDaysViewProps => ({
  view: v, draft: draftOfTeam(v.state.team, TODAY), today: TODAY, year: 2031, busy: false, error: null, problem: null, saved: false, onDraft: () => undefined, onYear: () => undefined, onSave: () => undefined, ...over,
});
const html = (p: WorkDaysViewProps) => renderToStaticMarkup(createElement(WorkDaysView, p));
const days = (d: TeamDraft, on: number[]): TeamDraft => ({ ...d, weekdays: [1, 2, 3, 4, 5, 6, 7].map((n) => on.includes(n)) });
const withdrawnRhythm = (from: string, rhythm: WorkcalRhythm | null): WorkcalWithdrawn => ({ scope: 'team', person: null, account: null, kind: 'rhythm', from, to: from, part: 'day', key: '', removedAt: '2031-09-01T00:00:00.000Z', removedBy: 'Camille', rhythm });

describe('CAL-k : brouillon et valeurs absolues', () => {
  it('sans changement : le rythme de base reste, la liste est celle de l’équipe, rien à enregistrer', () => {
    const d = draftOfTeam(dated, TODAY);
    expect(d.from).toBe(TODAY);
    expect(rhythmEdited(d)).toBe(false);
    expect(paramsOfTeamDraft(d)).toMatchObject({ rhythm: MON_FRI });
    // D-174 : liste inchangée → `rhythms` n'est pas envoyé (un autre poste a pu la changer entre-temps).
    expect('rhythms' in paramsOfTeamDraft(d)).toBe(false);
    expect(teamDirty(d, dated)).toBe(false);
  });
  it('les cases montrent le dernier rythme en vigueur (celui de la dernière date), pas la base', () => {
    expect(draftOfTeam(dated, TODAY).weekdays).toEqual([true, true, true, true, false, false, false]);
    expect(draftOfTeam(baseTeam, TODAY).weekdays).toEqual([true, true, true, true, true, false, false]);
  });
  it('changer les cases ajoute un rythme daté à la date choisie : la base ne change pas, le passé garde l’ancien (Q3)', () => {
    const d = days(draftOfTeam(baseTeam, '2031-09-08'), [1, 2, 3, 4]);
    expect(rhythmEdited(d)).toBe(true);
    expect(paramsOfTeamDraft(d)).toMatchObject({ rhythm: MON_FRI, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] });
    expect(teamDirty(d, baseTeam)).toBe(true);
  });
  it('équipe jamais réglée : la base reste lundi à vendredi (`null`), le premier rythme est daté', () => {
    const team: WorkcalTeam = { ...baseTeam, source: 'default', rhythm: null };
    const p = paramsOfTeamDraft(days(draftOfTeam(team, '2031-09-08'), [1, 2, 3]));
    expect(p.rhythm).toBeNull();
    expect(p.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_WED }]);
  });
  it('revenir à lundi-vendredi à une date : la période vaut `null` (comme le départ)', () => {
    const p = paramsOfTeamDraft(days(draftOfTeam(dated, '2031-10-06'), [1, 2, 3, 4, 5]));
    expect(p.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_THU }, { from: '2031-10-06', rhythm: null }]);
  });
  it('même date qu’un rythme existant : il est remplacé, pas doublé', () => {
    const p = paramsOfTeamDraft(days(draftOfTeam(dated, '2031-09-08'), [1, 2, 3]));
    expect(p.rhythms).toEqual([{ from: '2031-09-08', rhythm: MON_WED }]);
  });
  it('sans date (brouillon d’avant) : l’ancien sens, aucun `rhythms` envoyé, le rythme de base change', () => {
    const p = paramsOfTeamDraft(days(draftOfTeam(baseTeam), [1, 2, 3, 4]));
    expect('rhythms' in p).toBe(false);
    expect(p.rhythm).toEqual(MON_THU);
  });
  it('un rythme particulier (demi-journées, deux semaines) est gardé tel quel : non modifiable, jamais « changé »', () => {
    const half: WorkcalRhythm = { weeks: [[{ day: 1, part: 'am' }]], anchor: null };
    const d = draftOfTeam({ ...baseTeam, rhythms: [{ from: '2031-09-08', rhythm: half }] }, TODAY);
    expect(d.weekdays).toBeNull();
    expect(rhythmEdited(d)).toBe(false);
    expect('rhythms' in paramsOfTeamDraft(d)).toBe(false); // D-174 : liste inchangée, rien n'est envoyé
  });
  it('retirer un rythme daté puis le rétablir', () => {
    const d = removeRhythm(draftOfTeam(dated, TODAY), '2031-09-08');
    expect(paramsOfTeamDraft(d).rhythms).toEqual([]);
    expect(teamDirty(d, dated)).toBe(true);
    expect(removedRhythms(dated, [], d)).toEqual([{ from: '2031-09-08', rhythm: MON_THU }]);
    const back = restoreRhythm(d, { from: '2031-09-08', rhythm: MON_THU });
    expect('rhythms' in paramsOfTeamDraft(back)).toBe(false); // D-174 : revenu à la liste chargée, rien n'est envoyé
    expect(teamDirty(back, dated)).toBe(false);
  });
  it('un rythme retiré et enregistré se rétablit d’après le serveur ; pas deux fois la même date', () => {
    const w = withdrawnRhythm('2031-09-08', MON_THU);
    const d = draftOfTeam(baseTeam, TODAY);
    expect(removedRhythms(baseTeam, [w, { ...w, scope: 'person', person: 'Paul' }, { ...w, kind: 'closed' }], d)).toEqual([{ from: '2031-09-08', rhythm: MON_THU }]);
    expect(removedRhythms(baseTeam, [w], restoreRhythm(d, { from: '2031-09-08', rhythm: MON_THU }))).toEqual([]);
  });
});

describe('CAL-k : phrases et refus', () => {
  it('rythme d’une date : jours dits en toutes lettres ; `null` = lundi au vendredi', () => {
    expect(rhythmText(MON_THU)).toBe('lundi, mardi, mercredi, jeudi');
    expect(rhythmText(null)).toBe('lundi au vendredi');
    expect(rhythmText({ weeks: [[{ day: 1, part: 'am' }, { day: 2, part: 'day' }]], anchor: null })).toBe('lundi (matin), mardi');
  });
  it('lignes : la base est « avant le ‹première date› », puis chaque date ; un changement en attente est dit', () => {
    expect(rhythmLines(dated, draftOfTeam(dated, TODAY)).map((l) => l.text)).toEqual(['Avant le 8 septembre 2031 : lundi, mardi, mercredi, jeudi, vendredi', 'À partir du 8 septembre 2031 : lundi, mardi, mercredi, jeudi']);
    expect(rhythmLines(baseTeam, draftOfTeam(baseTeam, TODAY))).toEqual([]);
    const pending = rhythmLines(baseTeam, days(draftOfTeam(baseTeam, '2031-09-22'), [1, 2, 3]));
    expect(pending.map((l) => l.text)).toEqual(['Avant le 22 septembre 2031 : lundi, mardi, mercredi, jeudi, vendredi', 'À partir du 22 septembre 2031 : lundi, mardi, mercredi (pas encore enregistré)']);
  });
  it('un changement exige une date valable, dans les bornes', () => {
    const edited = days(draftOfTeam(baseTeam, ''), [1, 2, 3]);
    expect(rhythmProblem({ ...edited, from: '' })).toMatch(/date/);
    expect(rhythmProblem({ ...edited, from: '2031-02-30' })).toMatch(/date/);
    expect(rhythmProblem({ ...edited, from: '1999-12-31' })).toMatch(/2000/);
    expect(rhythmProblem({ ...edited, from: '2031-09-08' })).toBeNull();
    expect(rhythmProblem(draftOfTeam(baseTeam, ''))).toBeNull(); // rien de changé : pas de date à exiger
  });
  it('une date déjà passée est dite : les jours écoulés seront comptés avec ce rythme (Q3)', () => {
    expect(pastNote('2031-09-08', TODAY)).toMatch(new RegExp(`^${PAST_NOTE_PREFIX}`));
    expect(pastNote('2031-09-15', TODAY)).toBeNull();
    expect(pastNote('2031-09-22', TODAY)).toBeNull();
    expect(pastNote('', TODAY)).toBeNull();
  });
});

describe('CAL-k : écran', () => {
  it('liste des rythmes datés, base « avant le … », date « à partir du » proposée (aujourd’hui) ; aucune clé technique', () => {
    const out = html(props(view(dated)));
    expect(out).toContain('Avant le 8 septembre 2031 : lundi, mardi, mercredi, jeudi, vendredi');
    expect(out).toContain('À partir du 8 septembre 2031 : lundi, mardi, mercredi, jeudi');
    expect(out).toContain(`aria-label="${RHYTHM_FROM_LABEL}"`);
    expect(out).toContain(`value="${TODAY}"`);
    expect(out).toContain('aria-label="Retirer le rythme à partir du 8 septembre 2031"');
    for (const tech of ['rhythms', 'from_day', 'workcal', 'undefined', 'null', '(s)']) expect(out, tech).not.toContain(tech);
  });
  it('rythme retiré : montré « retiré » avec « Rétablir »', () => {
    const w = withdrawnRhythm('2031-09-08', MON_THU);
    const out = html(props(view(baseTeam, true, [w])));
    expect(out).toContain('À partir du 8 septembre 2031 : lundi, mardi, mercredi, jeudi — retiré');
    expect(out).toContain('aria-label="Rétablir le rythme à partir du 8 septembre 2031"');
  });
  it('date passée : la phrase est affichée ; date d’aujourd’hui : non', () => {
    const edited = days(draftOfTeam(baseTeam, '2031-09-08'), [1, 2, 3]);
    expect(html(props(view(baseTeam), { draft: edited }))).toContain(PAST_NOTE_PREFIX);
    expect(html(props(view(baseTeam)))).not.toContain(PAST_NOTE_PREFIX);
    // D-174 : retirer un rythme déjà commencé (2031-09-08 < TODAY) est dit à l'écran ; un rythme futur retiré ne l'est pas.
    expect(html(props(view(dated), { draft: removeRhythm(draftOfTeam(dated, TODAY), '2031-09-08') }))).toContain(REMOVED_STARTED_NOTE);
    expect(html(props(view(dated), { draft: removeRhythm(draftOfTeam(dated, TODAY), '2031-09-08'), today: '2031-09-01' }))).not.toContain(REMOVED_STARTED_NOTE);
    expect(html(props(view(dated)))).not.toContain(REMOVED_STARTED_NOTE);
    // D-174 : un compte qui ne peut pas changer le rythme ne lit pas « cochez d’autres jours ».
    expect(html(props(view(baseTeam, false)))).toContain('Le rythme de l’équipe est le même pour tous les jours.');
    expect(html(props(view(baseTeam, false)))).not.toContain('cochez d’autres jours');
    expect(html(props(view(baseTeam)))).toContain('cochez d’autres jours');
  });
  it('qui n’est pas Administrateur voit la liste sans pouvoir rien changer', () => {
    const out = html(props(view(dated, false)));
    expect(out).toContain('À partir du 8 septembre 2031');
    expect(out).not.toContain('Retirer le rythme');
    expect(out).not.toMatch(/<input(?![^>]*disabled)[^>]*type="(checkbox|date)"/);
  });
});
