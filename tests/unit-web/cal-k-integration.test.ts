/**
 * Intégration de CAL-k (D-174), relecture adverse : l'écran des jours de l'équipe ne recompte jamais le passé par mégarde (Q3).
 * (a) vider la date « à partir du » n'écrase pas le rythme de base ; (b) les cases montrent le rythme EN VIGUEUR à la date choisie, jamais un
 * rythme futur ni un rythme qu'on vient de retirer ; (c) un enregistrement qui ne touche pas aux rythmes n'envoie pas la liste (un poste qui n'a
 * pas encore reçu un rythme ne le retire pas chez tous) ; (d) retirer un rythme déjà commencé est dit.
 */
import { describe, expect, it } from 'vitest';
import type { WorkcalRhythm, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import { removeRhythm, removedStartedNote, restoreRhythm, withFrom } from '../../src/renderer/features/workdays/team-rhythm-messages';
import { draftOfTeam, paramsOfTeamDraft, teamDirty } from '../../src/renderer/features/workdays/workdays-messages';

const rh = (days: number[]): WorkcalRhythm => ({ weeks: [days.map((day) => ({ day, part: 'day' as const }))], anchor: null });
const MON_FRI = rh([1, 2, 3, 4, 5]);
const MON_THU = rh([1, 2, 3, 4]);
const MON_SAT = rh([1, 2, 3, 4, 5, 6]);
const baseTeam: WorkcalTeam = { source: 'team', rhythm: MON_FRI, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: null, updatedBy: null };
const on = (days: number[]) => [1, 2, 3, 4, 5, 6, 7].map((d) => days.includes(d));

describe('intégration de CAL-k : l’écran ne recompte pas le passé par mégarde', () => {
  it('(a) date vidée, fermeture ajoutée : le rythme de base reste celui de la base, la liste n’est pas envoyée', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] };
    const d = { ...draftOfTeam(team, '2031-09-10'), from: '', closed: [{ from: '2031-12-24', to: '2031-12-24', part: 'day' as const }] };
    const p = paramsOfTeamDraft(d);
    expect(p.rhythm).toEqual(MON_FRI);
    expect('rhythms' in p).toBe(false);
    expect(teamDirty({ ...draftOfTeam(team, '2031-09-10'), from: '' }, team)).toBe(false);
  });
  it('(b) un rythme futur n’est pas montré à la date d’aujourd’hui : les cases montrent le rythme en vigueur', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2032-01-05', rhythm: MON_THU }] };
    expect(draftOfTeam(team, '2031-11-10').weekdays).toEqual(on([1, 2, 3, 4, 5]));
    expect(draftOfTeam(team, '2032-01-06').weekdays).toEqual(on([1, 2, 3, 4]));
  });
  it('(b) changer la date sans toucher aux cases montre le rythme en vigueur à la nouvelle date', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2032-01-05', rhythm: MON_THU }] };
    expect(withFrom(draftOfTeam(team, '2031-11-10'), '2032-02-02').weekdays).toEqual(on([1, 2, 3, 4]));
  });
  it('(b) retirer le rythme en vigueur sans toucher aux cases : les cases montrent le rythme d’avant ; rétablir le remet', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2026-11-02', rhythm: MON_SAT }] };
    const d = draftOfTeam(team, '2026-11-09');
    expect(d.weekdays).toEqual(on([1, 2, 3, 4, 5, 6]));
    const removed = removeRhythm(d, '2026-11-02');
    expect(removed.weekdays).toEqual(on([1, 2, 3, 4, 5]));
    expect(restoreRhythm(removed, { from: '2026-11-02', rhythm: MON_SAT }).weekdays).toEqual(on([1, 2, 3, 4, 5, 6]));
  });
  it('(c) n’ajouter qu’une fermeture n’envoie pas la liste des rythmes', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] };
    const d = { ...draftOfTeam(team, '2031-09-10'), closed: [{ from: '2031-12-24', to: '2031-12-24', part: 'day' as const }] };
    const p = paramsOfTeamDraft(d);
    expect('rhythms' in p).toBe(false);
    expect(p.rhythm).toEqual(MON_FRI);
  });
  it('(c) retirer un rythme envoie la liste sans lui', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }] };
    expect(paramsOfTeamDraft(removeRhythm(draftOfTeam(team, '2031-09-10'), '2031-09-08')).rhythms).toEqual([]);
  });
  it('(d) retirer un rythme déjà commencé est dit ; un rythme à venir, non', () => {
    const team = { ...baseTeam, rhythms: [{ from: '2026-11-02', rhythm: MON_SAT }, { from: '2027-01-04', rhythm: MON_THU }] };
    const d = draftOfTeam(team, '2026-11-09');
    expect(removedStartedNote(removeRhythm(d, '2026-11-02'), '2026-11-09')).toMatch(/déjà commencé/);
    expect(removedStartedNote(removeRhythm(d, '2027-01-04'), '2026-11-09')).toBeNull();
  });
});
