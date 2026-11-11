/**
 * SM-20 (1) — édition des réunions attendues : fonctions pures de `studio/meeting-editing.ts` (UC-09 ; D-133, ARB-I-12).
 * Aucun écran, aucun accès réseau.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { minimalForm } from '../../src/core/domain/method-reader';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import { addMeeting, attendanceCheckOn, meetingKinds, meetingsAt, meetingTypeChoices, removeMeeting, roleChoices, setAttendanceCheck, updateMeeting } from '../../src/core/studio/meeting-editing';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

function atelier(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm20_edition';
  d.formatVersion = 2;
  d.phases[0].exit = { ...d.phases[0].exit, id: 'sortie_cadrage' };
  d.phases[0].points = [{ id: 'pt_etude', label: 'Validation de l’étude', level: 'required', checks: [] }];
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }, { key: 'chef', label: 'Chef de projet' }];
  d.modules = { meetings: { meetingTypes: [{ key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] }] } };
  return d as MethodDefinition;
}
const ok = <T extends object>(r: T | { refused: string }): T => {
  expect(r, JSON.stringify(r)).not.toHaveProperty('refused');
  return r as T;
};
const refused = (r: object): string => {
  expect(r).toHaveProperty('refused');
  return (r as { refused: string }).refused;
};

describe('SM-20 (3) — l’option « contrôler les présences » : absente = active', () => {
  it('méthode d’avant : active ; décochée : « faux » écrit, types de réunion gardés ; recochée : option retirée, rien d’autre ne change', () => {
    const base = atelier();
    expect(attendanceCheckOn(base)).toBe(true);
    const vrai: Souple = structuredClone(base);
    vrai.modules.meetings.attendanceCheck = true;
    expect(attendanceCheckOn(vrai as MethodDefinition)).toBe(true);
    const off = setAttendanceCheck(base, false);
    expect(attendanceCheckOn(off)).toBe(false);
    expect((off.modules as Souple).meetings.attendanceCheck).toBe(false);
    expect((off.modules as Souple).meetings.meetingTypes).toEqual((base.modules as Souple).meetings.meetingTypes);
    expect(setAttendanceCheck(off, true)).toEqual(base);
  });
  it('sans bloc des réunions : le type par défaut est repris (un bloc compte au moins un type), puis la méthode revient à l’état d’avant', () => {
    const sans: Souple = atelier();
    delete sans.modules;
    const off = setAttendanceCheck(sans as MethodDefinition, false);
    expect((off.modules as Souple).meetings.meetingTypes).toHaveLength(1);
    expect(attendanceCheckOn(off)).toBe(false);
    expect(attendanceCheckOn(setAttendanceCheck(off, true))).toBe(true);
  });
});

describe('SM-20 (1) — saisir deux réunions de l’Atelier', () => {
  it('deux réunions : étape, objectif, type cité, rôles, obligation, point ; identifiants neufs ; la méthode reste valide', () => {
    let def = atelier();
    const a = ok(addMeeting(def, 'cadrage'));
    def = a.def;
    def = ok(updateMeeting(def, a.meetingId, { label: 'Réunion de lancement', objective: 'Lancer le projet', meetingType: 'copil', roles: ['sponsor', 'chef'], obligation: 'required', point: 'pt_etude' })).def;
    const b = ok(addMeeting(def, null));
    def = ok(updateMeeting(b.def, b.meetingId, { label: 'Bilan du projet', obligation: 'required' })).def;
    expect(a.meetingId).toMatch(/^reu_/);
    expect(a.meetingId).not.toBe(b.meetingId);
    expect(meetingsAt(def, 'cadrage').map((m) => m.label)).toEqual(['Réunion de lancement']);
    expect(meetingsAt(def, null).map((m) => m.label)).toEqual(['Bilan du projet']);
    expect(meetingsAt(def, 'cadrage')[0]).toMatchObject({ objective: 'Lancer le projet', meetingType: 'copil', roles: ['sponsor', 'chef'], obligation: 'required', point: 'pt_etude' });
    expect(validateMethodDraft(def).issues.map((i) => i.message)).toEqual([]);
    expect(minimalForm(def).formatVersion).toBe(2);
  });
  it('un ajout est facultatif par défaut, nommé « Réunion n », sur une sorte de réunion ; une méthode sans sorte de réunion refuse', () => {
    const r = ok(addMeeting(atelier(), 'cadrage'));
    const m = meetingsAt(r.def, 'cadrage')[0]!;
    expect(m).toMatchObject({ label: 'Réunion 1', obligation: 'optional', phase: 'cadrage' });
    expect(meetingKinds(atelier()).map((t) => t.key)).toEqual(['reunion']);
    const sans: Souple = atelier();
    sans.objectTypes = sans.objectTypes.filter((t: Souple) => !t.traits.includes('meeting'));
    expect(refused(addMeeting(sans as MethodDefinition, 'cadrage'))).toMatch(/sorte d’élément/);
  });
  it('choix proposés : types de réunion du bloc des réunions et rôles de projet, avec leurs noms', () => {
    expect(meetingTypeChoices(atelier())).toEqual([{ key: 'copil', label: 'Comité de pilotage' }]);
    expect(roleChoices(atelier())).toEqual([{ key: 'sponsor', label: 'Sponsor' }, { key: 'chef', label: 'Chef de projet' }]);
    expect(meetingTypeChoices(phasesMethod)).toEqual([]);
  });
  it('refus dits en français : étape disparue, type inconnu, rôle inconnu, point d’une autre étape, réunion disparue', () => {
    const { def, meetingId } = ok(addMeeting(atelier(), 'cadrage'));
    expect(refused(addMeeting(def, 'fantome'))).toMatch(/étape/);
    expect(refused(updateMeeting(def, meetingId, { meetingType: 'inconnu' }))).toMatch(/type de réunion/);
    expect(refused(updateMeeting(def, meetingId, { roles: ['inconnu'] }))).toMatch(/rôle/);
    expect(refused(updateMeeting(def, meetingId, { point: 'pt_absent' }))).toMatch(/point de validation/);
    expect(refused(updateMeeting(def, 'reu_absente', { label: 'x' }))).toMatch(/n’existe plus/);
  });
  it('retirer un type ou un point choisi : « aucun » ; retirer la réunion ; une règle de la méthode qui la cite en interdit le retrait', () => {
    let def = atelier();
    const r = ok(addMeeting(def, 'cadrage'));
    def = ok(updateMeeting(r.def, r.meetingId, { meetingType: 'copil', point: 'pt_etude', objective: 'x' })).def;
    def = ok(updateMeeting(def, r.meetingId, { meetingType: null, point: null, objective: null })).def;
    const m = meetingsAt(def, 'cadrage')[0]!;
    expect(m).not.toHaveProperty('meetingType');
    expect(m).not.toHaveProperty('point');
    expect(m).not.toHaveProperty('objective');
    const withRule: Souple = {
      ...def,
      conditionalRules: [{ id: 'regle_1', label: 'Si critique', when: { kind: 'all', conditions: [] }, then: [{ action: 'make_required', target: { kind: 'meeting', id: r.meetingId } }] }],
    };
    expect(refused(removeMeeting(withRule as MethodDefinition, r.meetingId))).toMatch(/règle de la méthode « Si critique »/);
    expect(meetingsAt(ok(removeMeeting(def, r.meetingId)).def, 'cadrage')).toEqual([]);
  });
  it('mots : jamais « (s) », jamais « règle » seule, jamais « terminée » dans une phrase de refus', () => {
    const { def, meetingId } = ok(addMeeting(atelier(), 'cadrage'));
    const phrases = [
      refused(addMeeting(def, 'fantome')),
      refused(updateMeeting(def, meetingId, { meetingType: 'inconnu' })),
      refused(updateMeeting(def, meetingId, { roles: ['inconnu'] })),
      refused(updateMeeting(def, 'reu_absente', {})),
    ];
    for (const p of phrases) {
      expect(p).not.toMatch(/\(s\)/);
      expect(p).not.toMatch(/terminée/i);
      expect(p).not.toMatch(/(^|[^a-zé])règle(?! de la méthode)/);
    }
  });
});
