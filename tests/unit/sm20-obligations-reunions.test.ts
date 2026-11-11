/**
 * SM-20 — réunions attendues : fonctions pures de `domain/obligations.ts` (UC-20, UC-22 ; critères (1) et (2) du plan ; D-139 Q-FOURNI,
 * ARB-I-09 : « tenue » seulement). Aucun module d'écran, aucun accès réseau : définitions et éléments construits ici.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { checkCoverage, INCOMPLETE_CHECK, isItemCheckDetail, partialCheckDetail } from '../../src/core/domain/phases';
import {
  deliverableObligations,
  deliverableStatuses,
  heldMeeting,
  meetingObligations,
  MEETINGS_CHECK_MESSAGE,
  meetingsCheck,
  meetingStatuses,
  statusesAt,
} from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Méthode v2 : « cadrage » (un point et sa sortie), « realisation » (sortie seule), « cloture » (ni sortie ni point). */
function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm20_unit';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] }, points: [{ id: 'pt_lancement', label: 'Lancement', level: 'required', checks: [] }] },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
    { key: 'cloture', label: 'Clôture' },
  ];
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.deliverables = [{ id: 'doc_pv', label: 'Procès-verbal', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  d.expectedMeetings = [
    { id: 'reu_lancement', label: 'Réunion de lancement', objective: 'Lancer le projet', phase: 'cadrage', point: 'pt_lancement', roles: ['sponsor'], obligation: 'required' },
    { id: 'reu_copil', label: 'Comité de pilotage', phase: 'cadrage', obligation: 'required' },
    { id: 'reu_point', label: 'Point d’équipe', phase: 'cadrage', obligation: 'optional' },
    { id: 'reu_real', label: 'Revue de réalisation', phase: 'realisation', point: 'sortie_real', obligation: 'required' },
    { id: 'reu_cloture', label: 'Réunion de cloture', phase: 'cloture', obligation: 'required' },
    { id: 'reu_bilan', label: 'Bilan de projet', phase: null, obligation: 'required' },
    { id: 'reu_off', label: 'Réunion hors application', phase: 'cadrage', obligation: 'required', appliesByDefault: false },
  ];
  return d as MethodDefinition;
}
const DEF = methode();
const MODEL = interpretMethod(DEF);

let n = 0;
/** Réunion : `tenue` (done), `annulee` (cancelled), `planifiee` (todo). */
const reunion = (over: Souple = {}): Souple => ({
  id: `it_${++n}`, projectId: 'p1', typeKey: 'reunion', ref: `R-${n}`, title: `Réunion ${n}`, state: 'tenue', fields: {}, phase: 'cadrage', origin: { kind: 'manual' }, deletedAt: null, methodElement: 'reu_lancement', ...over,
});
const meet = (id: string) => DEF.expectedMeetings!.find((m: Souple) => m.id === id)!;
const at = (id: string) => meetingObligations(MODEL).find((o) => o.meeting.id === id)!;

describe('SM-20 — où chaque réunion attendue est contrôlée (même forme que les documents)', () => {
  it('point cité : ce point ; sans point : la sortie ; sortie citée : la sortie ; fin de projet : la clôture ; étape sans point : un rappel', () => {
    expect(at('reu_lancement').checkpoint).toEqual({ kind: 'point', phaseKey: 'cadrage', pointId: 'pt_lancement' });
    expect(at('reu_copil').checkpoint).toEqual({ kind: 'exit', phaseKey: 'cadrage', pointId: null });
    expect(at('reu_real').checkpoint).toEqual({ kind: 'exit', phaseKey: 'realisation', pointId: null });
    expect(at('reu_cloture').checkpoint).toEqual({ kind: 'reminder', phaseKey: 'cloture', pointId: null });
    expect(at('reu_bilan').checkpoint).toEqual({ kind: 'closure', phaseKey: null, pointId: null });
  });
  it('obligatoire ou facultative ; « appliesByDefault: false » est ignorée ; une méthode du format 1 n’en a aucune', () => {
    expect(at('reu_lancement').required).toBe(true);
    expect(at('reu_point').required).toBe(false);
    expect(meetingObligations(MODEL).map((o) => o.meeting.id)).not.toContain('reu_off');
    expect(meetingObligations(interpretMethod(phasesMethod))).toEqual([]);
  });
  it('la fonction des documents ne voit aucune réunion, et inversement (une seule fonction de point de contrôle, deux genres)', () => {
    expect(deliverableObligations(MODEL).map((o) => o.deliverable.id)).toEqual(['doc_pv']);
    expect(meetingObligations(MODEL).every((o) => o.meeting.id.startsWith('reu_'))).toBe(true);
  });
});

describe('SM-20 (1) — « tenue » : seul l’état de catégorie « fait » compte', () => {
  it('tenue : oui ; planifiée, annulée, sans état, supprimée, autre identifiant, autre sorte : non', () => {
    const m = meet('reu_lancement');
    expect(heldMeeting(DEF, m, reunion())).toBe(true);
    expect(heldMeeting(DEF, m, reunion({ state: 'planifiee' }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ state: 'annulee' }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ state: null }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ deletedAt: '2026-11-01T00:00:00Z' }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ methodElement: 'reu_copil' }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ methodElement: undefined }))).toBe(false);
    expect(heldMeeting(DEF, m, reunion({ typeKey: 'livrable', state: 'valide' }))).toBe(false); // une sorte sans trait « réunion »
  });
  it('un état « Terminé » ou l’archivage d’une carte ne comptent pas : rien d’autre que l’état n’est lu', () => {
    expect(heldMeeting(DEF, meet('reu_lancement'), reunion({ state: 'planifiee', done: true, archived: true }))).toBe(false);
  });
  it('statut : porteuses, tenues et porteuses en cours (une annulée n’empêche pas de planifier de nouveau)', () => {
    const items = [reunion({ state: 'annulee' }), reunion({ state: 'planifiee' }), reunion({ state: 'tenue' }), reunion({ state: 'tenue', methodElement: 'reu_copil' })];
    const s = meetingStatuses(MODEL, items).find((x) => x.obligation.meeting.id === 'reu_lancement')!;
    expect(s.held).toBe(true);
    expect(s.carrierIds).toHaveLength(3);
    expect(s.heldIds).toHaveLength(1);
    expect(s.openCarrierIds).toHaveLength(2);
    const seule = meetingStatuses(MODEL, [reunion({ state: 'annulee' })]).find((x) => x.obligation.meeting.id === 'reu_lancement')!;
    expect(seule).toMatchObject({ held: false, openCarrierIds: [] });
  });
  it('statusesAt lit les réunions comme les documents', () => {
    const all = meetingStatuses(MODEL, []);
    expect(statusesAt(all, { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_lancement' }).map((s) => s.obligation.meeting.id)).toEqual(['reu_lancement']);
    expect(statusesAt(all, { kind: 'exit', phaseKey: 'cadrage' }).map((s) => s.obligation.meeting.id)).toEqual(['reu_copil', 'reu_point']);
    expect(statusesAt(all, { kind: 'closure' }).map((s) => s.obligation.meeting.id)).toEqual(['reu_bilan']);
    expect(statusesAt(deliverableStatuses(MODEL, []), { kind: 'exit', phaseKey: 'cadrage' }).map((s) => s.obligation.deliverable.id)).toEqual(['doc_pv']);
  });
});

describe('SM-20 (1) — le prérequis « Réunions obligatoires tenues »', () => {
  const check = (items: Souple[], sel: Parameters<typeof statusesAt>[1]) => meetingsCheck(statusesAt(meetingStatuses(MODEL, items), sel));
  it('aucune réunion obligatoire au point de contrôle : aucun prérequis (une facultative ne bloque jamais)', () => {
    expect(check([], { kind: 'point', phaseKey: 'realisation', pointId: 'x' })).toBeNull();
    const seuleFacultative = interpretMethod({ ...DEF, expectedMeetings: [DEF.expectedMeetings![2]!] } as MethodDefinition);
    expect(meetingsCheck(statusesAt(meetingStatuses(seuleFacultative, []), { kind: 'exit', phaseKey: 'cadrage' }))).toBeNull();
  });
  it('non remplie : texte au singulier, avec le nom de la réunion', () => {
    expect(check([], { kind: 'point', phaseKey: 'cadrage', pointId: 'pt_lancement' })).toMatchObject({
      message: MEETINGS_CHECK_MESSAGE,
      ok: false,
      detail: '0 sur 1 tenue. Manquante : « Réunion de lancement ».',
      failing: [],
    });
    expect(MEETINGS_CHECK_MESSAGE).toBe('Réunions obligatoires tenues');
  });
  it('plusieurs réunions : pluriel ; remplie quand toutes sont tenues ; une annulée ne compte pas', () => {
    const def = interpretMethod({ ...DEF, expectedMeetings: [DEF.expectedMeetings![1]!, { id: 'reu_b', label: 'Revue B', phase: 'cadrage', obligation: 'required' }] } as MethodDefinition);
    const sel = { kind: 'exit', phaseKey: 'cadrage' } as const;
    const at0 = (items: Souple[]) => meetingsCheck(statusesAt(meetingStatuses(def, items), sel))!;
    expect(at0([]).detail).toBe('0 sur 2 tenues. Manquantes : « Comité de pilotage », « Revue B ».');
    expect(at0([reunion({ methodElement: 'reu_copil' })]).detail).toBe('1 sur 2 tenues. Manquante : « Revue B ».');
    const complete = at0([reunion({ methodElement: 'reu_copil' }), reunion({ methodElement: 'reu_b' })]);
    expect(complete).toMatchObject({ ok: true, detail: '2 sur 2 tenues.' });
    expect(at0([reunion({ methodElement: 'reu_copil' }), reunion({ methodElement: 'reu_b', state: 'annulee' })]).ok).toBe(false);
  });
  it('lecture partielle : couverture déclarée, nombres des seules réunions lues, phrase unique, aucun nom', () => {
    const def = interpretMethod({ ...DEF, expectedMeetings: [DEF.expectedMeetings![1]!, { id: 'reu_b', label: 'Revue secrète', phase: 'cadrage', obligation: 'required' }] } as MethodDefinition);
    const a = reunion({ methodElement: 'reu_copil' });
    const b = reunion({ methodElement: 'reu_b' });
    const c = meetingsCheck(statusesAt(meetingStatuses(def, [a, b]), { kind: 'exit', phaseKey: 'cadrage' }))!;
    const cov = checkCoverage(c)!;
    expect(cov).toBeDefined();
    expect(cov.kind).toBe('meetings');
    expect(partialCheckDetail(cov, new Set([a.id]))).toBe(`1 sur 2 tenues. ${INCOMPLETE_CHECK}`);
    expect(partialCheckDetail(cov, new Set())).toBe(INCOMPLETE_CHECK);
    expect(partialCheckDetail(cov, new Set([a.id]))).not.toContain('secrète');
  });
  it('texte enregistré avec une décision : reconnu comme texte d’éléments (recompté pour un compte à lecture partielle)', () => {
    expect(isItemCheckDetail('1 sur 2 tenues. Manquante : « A ».')).toBe(true);
    expect(isItemCheckDetail('0 sur 1 tenue. Manquante : « A ».')).toBe(true);
    expect(isItemCheckDetail('2 sur 2 tenues.')).toBe(true);
    expect(isItemCheckDetail('1 sur 2 fournis. Manquant : « A ».')).toBe(true);
    expect(isItemCheckDetail('Le comité s’est tenu.')).toBe(false);
  });
});

describe('SM-20 (2) — mesure', () => {
  it('200 réunions attendues, 5 000 éléments : moins de 100 ms', () => {
    const def: Souple = { ...DEF, expectedMeetings: Array.from({ length: 200 }, (_, i) => ({ id: `reu_${i}`, label: `R${i}`, phase: 'cadrage', obligation: 'required' })) };
    const model = interpretMethod(def as MethodDefinition);
    const items = Array.from({ length: 5000 }, (_, i) => reunion({ id: `x${i}`, methodElement: `reu_${i % 250}` }));
    const t = performance.now();
    const statuses = meetingStatuses(model, items);
    meetingsCheck(statusesAt(statuses, { kind: 'exit', phaseKey: 'cadrage' }));
    expect(performance.now() - t).toBeLessThan(100);
  });
});
