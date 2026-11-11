/**
 * SM-22 — obligation née après coup (critère (5) du plan ; D-139 Q-RETROACTIF, ARB-I-26) : le passé est gardé, l’élément devenu
 * obligatoire s’ajoute au PROCHAIN point, « manquant, devenu obligatoire le ‹date› ». Fonctions pures : la date se calcule depuis
 * l’historique daté des réponses ; rien n’est stocké.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import {
  deliverableObligations,
  deliverablesCheck,
  deliverableStatuses,
  meetingObligations,
  meetingsCheck,
  meetingStatuses,
  resolveRules,
  statusesAt,
  type RuleContext,
} from '../../src/core/domain/obligations';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const CREATION = '2026-11-01T08:00:00.000Z';
const ETUDE_VALIDEE = '2026-11-10T09:00:00.000Z';
const CRITIQUE_LE = '2026-11-12T09:00:00.000Z';

/** L’Atelier, plus la règle « Criticité critique : la fiche de risques devient obligatoire » ; l’Étude est validée, le projet est en Réalisation. */
function methode(modif: (d: Souple) => void = () => undefined): MethodDefinition {
  const d: Souple = atelier();
  d.expectedMeetings.push({ id: 'reu_revue', label: 'Revue de conception', phase: 'etude', obligation: 'optional' });
  d.conditionalRules.push({ id: 'regle_critique', label: 'Criticité critique', when: { op: 'at_least', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }, { do: 'require', target: { kind: 'meeting', id: 'reu_revue' } }, { do: 'require', target: { kind: 'meeting', id: 'reu_bilan' } }] });
  modif(d);
  return d as MethodDefinition;
}
const contexte = (def: MethodDefinition, over: Partial<RuleContext> = {}): RuleContext => ({
  fieldDefs: def.projectFields,
  fields: { criticite: 'critique' },
  decisions: [{ phaseKey: 'etude', pointKey: null, kind: 'approved', decidedAt: ETUDE_VALIDEE }],
  currentPhaseKey: 'realisation',
  createdAt: CREATION,
  fieldChanges: [{ at: CRITIQUE_LE, field: 'criticite', before: 'standard', after: 'critique' }],
  ...over,
});
const etat = (def: MethodDefinition, over: Partial<RuleContext> = {}) => {
  const m = interpretMethod(def);
  const r = resolveRules(m, contexte(def, over));
  return { m, r, docs: deliverableObligations(m, r), reus: meetingObligations(m, r) };
};
const risques = (docs: ReturnType<typeof deliverableObligations>) => docs.find((o) => o.deliverable.id === 'doc_risques')!;

describe('SM-22 (5) — « Critique » après l’Étude validée : le passé est gardé, l’élément s’ajoute au prochain point', () => {
  it('la règle est datée du jour où la réponse a changé, calculé depuis l’historique', () => {
    const { r } = etat(methode());
    expect(r.of('deliverable', 'doc_risques')).toMatchObject({ required: true, since: CRITIQUE_LE });
  });
  it('l’analyse de risques était à contrôler à la sortie de l’Étude, déjà décidée : elle passe à la sortie de la Réalisation (prochain point)', () => {
    const { docs } = etat(methode());
    expect(risques(docs)).toMatchObject({ required: true, checkpoint: { kind: 'exit', phaseKey: 'realisation', pointId: null }, rule: { late: true, since: CRITIQUE_LE } });
  });
  it('la sortie de l’Étude n’est pas réécrite : plus rien ne la demande, la décision enregistrée reste', () => {
    const { m, r } = etat(methode());
    const aLaSortieEtude = statusesAt(deliverableStatuses(m, [], r), { kind: 'exit', phaseKey: 'etude' }).map((s) => s.obligation.deliverable.id);
    expect(aLaSortieEtude).not.toContain('doc_risques');
  });
  it('le texte du prérequis : « manquant, devenu obligatoire le ‹date› », nommé, avec le compte', () => {
    const { m, r } = etat(methode());
    const check = deliverablesCheck(statusesAt(deliverableStatuses(m, [], r), { kind: 'exit', phaseKey: 'realisation' }))!;
    expect(check.ok).toBe(false);
    expect(check.detail).toContain('« Fiche de risques » (manquant, devenu obligatoire le 12/11/2026)');
    expect(check.detail).toContain('« Procès-verbal de recette »'); // le document de l’étape y est toujours
    expect(check.detail).not.toMatch(/Procès-verbal de recette » \(manquant, devenu/);
  });
  it('une réunion née après coup : même règle, au féminin', () => {
    const { m, r } = etat(methode());
    const check = meetingsCheck(statusesAt(meetingStatuses(m, [], r), { kind: 'exit', phaseKey: 'realisation' }))!;
    expect(check).toBeTruthy();
    expect(check.detail).toContain('« Revue de conception » (manquante, devenue obligatoire le 12/11/2026)');
    expect(check.detail).not.toContain('Réunion de bilan'); // celle-là se contrôle à l’étape « Bilan », pas encore commencée : rien n’est en retard
  });
  it('le document fourni lève le manque ; il ne reste que la mention « devenu obligatoire » sur la ligne du document', () => {
    const { m, r } = etat(methode());
    const fourni = { id: 'it_1', projectId: 'p', typeKey: 'livrable', ref: 'D-1', title: 'Fiche', state: 'valide', fields: {}, phase: 'realisation', origin: { kind: 'manual' }, deletedAt: null, methodElement: 'doc_risques' } as Souple;
    const statuts = statusesAt(deliverableStatuses(m, [fourni], r), { kind: 'exit', phaseKey: 'realisation' });
    const s = statuts.find((x) => x.obligation.deliverable.id === 'doc_risques')!;
    expect(s.provided).toBe(true);
    expect(deliverablesCheck(statuts)!.detail).not.toContain('Fiche de risques');
  });
});

describe('SM-22 — quand une obligation n’est pas « née après coup »', () => {
  it('devenue obligatoire AVANT la décision de la sortie de l’Étude : elle y était déjà demandée, rien ne se déplace', () => {
    const { docs } = etat(methode(), { fieldChanges: [{ at: '2026-11-09T09:00:00.000Z', field: 'criticite', before: 'standard', after: 'critique' }] });
    expect(risques(docs)).toMatchObject({ required: true, checkpoint: { kind: 'exit', phaseKey: 'etude' }, rule: { late: false } });
  });
  it('vraie depuis la création du projet : datée de la création, jamais en retard', () => {
    const { r, docs } = etat(methode(), { fieldChanges: [] });
    expect(r.of('deliverable', 'doc_risques')!.since).toBe(CREATION);
    expect(risques(docs).rule!.late).toBe(false);
  });
  it('historique inconnu : aucune date affichée, et rien n’est déplacé (on ne devine pas)', () => {
    const { r, docs } = etat(methode(), { createdAt: undefined, fieldChanges: undefined });
    expect(r.of('deliverable', 'doc_risques')).toMatchObject({ required: true, since: null });
    expect(risques(docs)).toMatchObject({ checkpoint: { kind: 'exit', phaseKey: 'etude' }, rule: { late: false } });
  });
  it('la condition cesse puis redevient vraie : datée de la dernière fois', () => {
    const { r } = etat(methode(), {
      fieldChanges: [
        { at: '2026-11-05T09:00:00.000Z', field: 'criticite', before: 'standard', after: 'critique' },
        { at: '2026-11-07T09:00:00.000Z', field: 'criticite', before: 'critique', after: 'standard' },
        { at: CRITIQUE_LE, field: 'criticite', before: 'standard', after: 'critique' },
      ],
    });
    expect(r.of('deliverable', 'doc_risques')!.since).toBe(CRITIQUE_LE);
  });
  it('l’étape de contrôle d’origine n’est pas encore décidée : rien n’est en retard', () => {
    const { docs } = etat(methode(), { decisions: [], currentPhaseKey: 'etude' });
    expect(risques(docs)).toMatchObject({ checkpoint: { kind: 'exit', phaseKey: 'etude' }, rule: { late: false } });
  });
  it('une étape passée sans sortie ni point (« Demande ») : la réunion devenue obligatoire après son passage s’ajoute au prochain point', () => {
    const def = methode((d) => d.conditionalRules.push({ id: 'regle_x', label: 'Fournisseur', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_lancement' } }] }));
    const apres = etat(def, { fields: { criticite: 'critique', fournisseur: 'oui' }, fieldChanges: [{ at: CRITIQUE_LE, field: 'fournisseur', before: 'non', after: 'oui' }], phasePassedAt: { demande: '2026-11-04T09:00:00.000Z' } });
    expect(apres.reus.find((o) => o.meeting.id === 'reu_lancement')).toMatchObject({ checkpoint: { kind: 'exit', phaseKey: 'realisation' }, rule: { late: true } });
    const avant = etat(def, { fields: { criticite: 'critique', fournisseur: 'oui' }, fieldChanges: [{ at: '2026-11-03T09:00:00.000Z', field: 'fournisseur', before: 'non', after: 'oui' }], phasePassedAt: { demande: '2026-11-04T09:00:00.000Z' } });
    expect(avant.reus.find((o) => o.meeting.id === 'reu_lancement')).toMatchObject({ checkpoint: { kind: 'reminder', phaseKey: 'demande' }, rule: { late: false } });
  });
  it('déjà obligatoire par la méthode, une règle qui le redit après la décision n’y change rien : le point d’origine le demandait déjà', () => {
    const def = methode((d) => d.conditionalRules.push({ id: 'regle_redit', label: 'Redit', when: { op: 'at_least', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_etude' } }] }));
    const o = etat(def).docs.find((x) => x.deliverable.id === 'doc_etude')!;
    expect(o).toMatchObject({ required: true, checkpoint: { kind: 'exit', phaseKey: 'etude' }, rule: { late: false } });
  });
  it('une obligation de la méthode (sans règle) n’est jamais « née après coup »', () => {
    const { docs } = etat(methode());
    expect(docs.find((o) => o.deliverable.id === 'doc_pv')!.rule).toBeUndefined();
  });
});

describe('SM-22 — le « prochain point » (proposition réversible)', () => {
  const avecPoints = (d: Souple) => {
    d.phases[2].points = [
      { id: 'pt_jalon', label: 'Jalon intermédiaire', level: 'required', checks: [] },
      { id: 'pt_info', label: 'Pour information', level: 'info', checks: [] },
      { id: 'pt_revue', label: 'Revue finale', level: 'required', checks: [] },
    ];
  };
  it('le premier point obligatoire de l’étape courante qui s’applique et n’est pas décidé', () => {
    const { docs } = etat(methode(avecPoints));
    expect(risques(docs).checkpoint).toEqual({ kind: 'point', phaseKey: 'realisation', pointId: 'pt_jalon' });
  });
  it('un point déjà décidé est sauté ; un point « pour information » n’est jamais choisi', () => {
    const decisions = [
      { phaseKey: 'realisation', pointKey: 'pt_jalon', kind: 'approved' as const, decidedAt: '2026-11-13T09:00:00.000Z' },
      { phaseKey: 'etude', pointKey: null, kind: 'approved' as const, decidedAt: ETUDE_VALIDEE },
    ];
    const { docs } = etat(methode(avecPoints), { decisions });
    expect(risques(docs).checkpoint).toEqual({ kind: 'point', phaseKey: 'realisation', pointId: 'pt_revue' });
  });
  it('tous les points décidés : la sortie de l’étape courante ; une étape sans sortie ni point : la clôture', () => {
    const toutDecide = [
      { phaseKey: 'realisation', pointKey: 'pt_jalon', kind: 'approved' as const, decidedAt: '2026-11-13T09:00:00.000Z' },
      { phaseKey: 'realisation', pointKey: 'pt_revue', kind: 'approved' as const, decidedAt: '2026-11-13T10:00:00.000Z' },
      { phaseKey: 'etude', pointKey: null, kind: 'approved' as const, decidedAt: ETUDE_VALIDEE },
    ];
    expect(risques(etat(methode(avecPoints), { decisions: toutDecide }).docs).checkpoint).toEqual({ kind: 'exit', phaseKey: 'realisation', pointId: null });
    expect(risques(etat(methode(), { currentPhaseKey: 'bilan' }).docs).checkpoint).toEqual({ kind: 'closure', phaseKey: null, pointId: null });
  });
  it('un point retiré par une règle n’est pas le prochain point', () => {
    const def = methode((d) => {
      avecPoints(d);
      d.conditionalRules.push({ id: 'regle_retrait', label: 'Retrait du jalon', when: { op: 'eq', field: 'criticite', value: 'critique' }, then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_jalon' } }] });
    });
    expect(risques(etat(def).docs).checkpoint).toEqual({ kind: 'point', phaseKey: 'realisation', pointId: 'pt_revue' });
  });
});
