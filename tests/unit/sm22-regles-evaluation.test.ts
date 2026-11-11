/**
 * SM-22 — règles de la méthode « Si… alors… » : évaluation et effets (critères (2), (4), (7) du plan ; ARB-I-07, ARB-I-13, ARB-I-25).
 * Fonctions pures de `domain/obligations.ts` : aucun écran, aucun accès réseau. Les règles ne lisent que des réponses et des
 * décisions enregistrées de points ; elles changent une obligation calculée, jamais l'étape ni une décision.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import {
  conditionReads,
  deliverableObligations,
  meetingObligations,
  resolveRules,
  type RuleContext,
  type UnevaluableRule,
} from '../../src/core/domain/obligations';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const DEF = atelier();
const MODEL = interpretMethod(DEF);
const ctx = (over: Partial<RuleContext> = {}, def: MethodDefinition = DEF): RuleContext => ({ fieldDefs: def.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude', ...over });
const doc = (model = MODEL, rules?: ReturnType<typeof resolveRules>) => (id: string) => deliverableObligations(model, rules).find((o) => o.deliverable.id === id);
const reu = (model = MODEL, rules?: ReturnType<typeof resolveRules>) => (id: string) => meetingObligations(model, rules).find((o) => o.meeting.id === id);
const avec = (rules: Souple[], extra: Souple = {}): MethodDefinition => ({ ...structuredClone(DEF), conditionalRules: rules, ...extra }) as MethodDefinition;

describe('SM-22 (1) — les 3 règles de l’Atelier changent l’obligation, calculée à chaque lecture', () => {
  it('données personnelles : Oui → l’analyse devient obligatoire, avec la règle qui le demande ; Non → elle reste facultative', () => {
    const oui = resolveRules(MODEL, ctx({ fields: { donnees_perso: 'oui' } }));
    expect(doc(MODEL, oui)('doc_dp')).toMatchObject({ required: true, rule: { requiredBy: [{ ruleId: 'regle_dp', label: 'Données personnelles' }], contradiction: false } });
    const non = resolveRules(MODEL, ctx({ fields: { donnees_perso: 'non' } }));
    expect(doc(MODEL, non)('doc_dp')).toMatchObject({ required: false });
    expect(doc(MODEL, non)('doc_dp')!.rule?.requiredBy ?? []).toEqual([]);
  });
  it('criticité « au moins Élevée » (rang de l’option) : Standard non, Élevée oui, Critique oui', () => {
    const rang = (criticite: string) => reu(MODEL, resolveRules(MODEL, ctx({ fields: { criticite } })))('reu_bilan')!.required;
    expect([rang('standard'), rang('elevee'), rang('critique')]).toEqual([false, true, true]);
  });
  it('fournisseur externe Oui → la réunion de lancement devient obligatoire ; sans réponse, rien ne change', () => {
    expect(reu(MODEL, resolveRules(MODEL, ctx({ fields: { fournisseur: 'oui' } })))('reu_lancement')!.required).toBe(true);
    expect(reu(MODEL, resolveRules(MODEL, ctx({ fields: {} })))('reu_lancement')!.required).toBe(false);
  });
  it('une méthode sans règle, ou aucun contexte de règles : exactement le résultat d’avant', () => {
    const sans = interpretMethod(avec([]));
    expect(deliverableObligations(sans, resolveRules(sans, ctx({ fields: { donnees_perso: 'oui' } })))).toEqual(deliverableObligations(sans));
    expect(meetingObligations(MODEL).find((o) => o.meeting.id === 'reu_bilan')!.required).toBe(false);
    expect(deliverableObligations(MODEL).find((o) => o.deliverable.id === 'doc_dp')!.required).toBe(false);
  });
});

describe('SM-22 — conditions : ET, OU, NON, valeurs, décisions de points', () => {
  const regle = (when: Souple) => avec([{ id: 'regle_x', label: 'Essai', when, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] }]);
  const requis = (def: MethodDefinition, fields: Souple = {}, extra: Partial<RuleContext> = {}) => {
    const m = interpretMethod(def);
    return doc(m, resolveRules(m, ctx({ fields, ...extra }, def)))('doc_planning')!.required;
  };
  it('ET : toutes ; OU : une seule ; NON : la condition contraire', () => {
    const et = regle({ op: 'all', conditions: [{ op: 'eq', field: 'fournisseur', value: 'oui' }, { op: 'eq', field: 'donnees_perso', value: 'oui' }] });
    expect([requis(et, { fournisseur: 'oui' }), requis(et, { fournisseur: 'oui', donnees_perso: 'oui' })]).toEqual([false, true]);
    const ou = regle({ op: 'any', conditions: [{ op: 'eq', field: 'fournisseur', value: 'oui' }, { op: 'eq', field: 'donnees_perso', value: 'oui' }] });
    expect([requis(ou, {}), requis(ou, { donnees_perso: 'oui' })]).toEqual([false, true]);
    const non = regle({ op: 'not', condition: { op: 'eq', field: 'fournisseur', value: 'oui' } });
    expect([requis(non, { fournisseur: 'oui' }), requis(non, { fournisseur: 'non' })]).toEqual([false, true]);
  });
  it('« est renseigné » et « fait partie de »', () => {
    expect([requis(regle({ op: 'filled', field: 'fournisseur' }), {}), requis(regle({ op: 'filled', field: 'fournisseur' }), { fournisseur: 'non' })]).toEqual([false, true]);
    const dans = regle({ op: 'in', field: 'criticite', values: ['elevee', 'critique'] });
    expect([requis(dans, { criticite: 'standard' }), requis(dans, { criticite: 'critique' })]).toEqual([false, true]);
  });
  it('une décision de point : accordé (validé ou avec réserves), refusé, passé par exception, pas encore décidé', () => {
    const lit = (is: string) => regle({ op: 'point', point: 'sortie_etude', is });
    // Le point « sortie_etude » est la sortie de l’étape : la décision porte `phaseKey` ; un point d’étape porte `pointKey`.
    const par = (kind: string, is: string) => requis(lit(is), {}, { decisions: [{ phaseKey: 'etude', pointKey: null, kind: kind as never, decidedAt: '2026-11-10T09:00:00.000Z' }] });
    expect([par('approved', 'approved'), par('approved_with_reserves', 'approved'), par('rejected', 'approved')]).toEqual([true, true, false]);
    expect([par('rejected', 'refused'), par('approved', 'refused')]).toEqual([true, false]);
    expect([par('derogation', 'derogated'), par('approved', 'derogated')]).toEqual([true, false]);
    expect([requis(lit('undecided'), {}), par('approved', 'undecided')]).toEqual([true, false]);
  });
  it('un point d’étape se lit par sa propre décision ; la sortie de l’étape, par la décision de la sortie', () => {
    const def = regle({ op: 'point', point: 'pt_suivi', is: 'approved' });
    expect(requis(def, {}, { decisions: [{ phaseKey: 'etude', pointKey: 'pt_suivi', kind: 'approved', decidedAt: '2026-11-10T09:00:00.000Z' }] })).toBe(true);
    expect(requis(def, {}, { decisions: [{ phaseKey: 'etude', pointKey: null, kind: 'approved', decidedAt: '2026-11-10T09:00:00.000Z' }] })).toBe(false);
  });
  it('la dernière décision d’un point fait foi', () => {
    const def = regle({ op: 'point', point: 'sortie_etude', is: 'refused' });
    const plusRecenteRefusee = [
      { phaseKey: 'etude', pointKey: null, kind: 'rejected' as const, decidedAt: '2026-11-12T09:00:00.000Z' },
      { phaseKey: 'etude', pointKey: null, kind: 'approved' as const, decidedAt: '2026-11-10T09:00:00.000Z' },
    ];
    expect(requis(def, {}, { decisions: plusRecenteRefusee })).toBe(true);
    expect(requis(def, {}, { decisions: [...plusRecenteRefusee].reverse() })).toBe(false);
  });
});

describe('SM-22 — effets : obligatoire, facultatif, ajouté, retiré ; « obligatoire » l’emporte (ARB-I-25)', () => {
  const rule = (id: string, label: string, kind: string, target: Souple, extra: Souple = { op: 'eq', field: 'fournisseur', value: 'oui' }) => ({ id, label, when: extra, then: [{ do: kind, target }] });
  const cible = { kind: 'deliverable', id: 'doc_etude' };
  it('« devient facultatif » rend facultatif un document obligatoire', () => {
    const def = avec([rule('regle_a', 'Allègement', 'make_optional', cible)]);
    const m = interpretMethod(def);
    expect(doc(m, resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def)))('doc_etude')).toMatchObject({ required: false, rule: { optionalBy: [{ label: 'Allègement' }] } });
    expect(doc(m, resolveRules(m, ctx({ fields: {} }, def)))('doc_etude')!.required).toBe(true);
  });
  it('contradiction : « obligatoire » l’emporte, et la contradiction est dite avec le nom des deux règles', () => {
    const def = avec([rule('regle_a', 'Allègement', 'make_optional', cible), rule('regle_b', 'Renfort', 'require', cible)]);
    const m = interpretMethod(def);
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(doc(m, r)('doc_etude')).toMatchObject({ required: true, rule: { contradiction: true } });
    expect(r.contradictions).toHaveLength(1);
    expect(r.contradictions[0]!.text).toMatch(/« Allègement »/);
    expect(r.contradictions[0]!.text).toMatch(/« Renfort »/);
    expect(r.contradictions[0]!.text).toMatch(/obligatoire/);
    expect(r.contradictions[0]!.text).not.toMatch(/règle(?!s? de la méthode)/); // « règle de la méthode », jamais « règle » seul
  });
  it('« est ajouté » applique un document qui ne s’appliquait pas d’office ; « est retiré » en enlève un qui s’appliquait', () => {
    const def = avec(
      [rule('regle_a', 'Ajout', 'include', { kind: 'deliverable', id: 'doc_hors' }), rule('regle_b', 'Retrait', 'exclude', { kind: 'deliverable', id: 'doc_planning' })],
      { deliverables: [...DEF.deliverables!, { id: 'doc_hors', label: 'Document hors application', phase: 'etude', typeKey: 'livrable', obligation: 'required', appliesByDefault: false }] },
    );
    const m = interpretMethod(def);
    expect(doc(m)('doc_hors')).toBeUndefined();
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(doc(m, r)('doc_hors')).toMatchObject({ required: true });
    expect(doc(m, r)('doc_planning')).toBeUndefined();
    expect(doc(m, resolveRules(m, ctx({ fields: {} }, def)))('doc_planning')).toBeDefined();
  });
  it('[P] ajouté et retiré en même temps : ajouté ; rendu obligatoire par une règle : jamais retiré par une autre', () => {
    const def = avec([rule('regle_a', 'Ajout', 'include', cible), rule('regle_b', 'Retrait', 'exclude', cible), rule('regle_c', 'Renfort', 'require', { kind: 'deliverable', id: 'doc_planning' }), rule('regle_d', 'Retrait 2', 'exclude', { kind: 'deliverable', id: 'doc_planning' })]);
    const m = interpretMethod(def);
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(doc(m, r)('doc_etude')).toBeDefined();
    expect(doc(m, r)('doc_planning')).toMatchObject({ required: true });
    expect(r.contradictions.map((c) => c.id).sort()).toEqual(['doc_etude', 'doc_planning']);
  });
  it('réunions : mêmes effets ; une question rendue obligatoire est portée telle quelle (demandée au point suivant)', () => {
    const def = avec([rule('regle_a', 'Q', 'require', { kind: 'projectField', id: 'fournisseur' })]);
    const m = interpretMethod(def);
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(r.of('projectField', 'fournisseur')).toMatchObject({ required: true, requiredBy: [{ label: 'Q' }] });
  });
  it('les points : seuls « ajouté » et « retiré » agissent ; un point s’applique selon la règle, sinon selon la méthode', () => {
    const def = avec([rule('regle_a', 'Ajout', 'include', { kind: 'point', id: 'pt_revue' }), rule('regle_b', 'Retrait', 'exclude', { kind: 'point', id: 'pt_suivi' })]);
    const m = interpretMethod(def);
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(r.pointApplies('pt_revue', false)).toBe(true);
    expect(r.pointApplies('pt_suivi', true)).toBe(false);
    expect(r.pointApplies('sortie_real', true)).toBe(true);
    const rien = resolveRules(m, ctx({ fields: {} }, def));
    expect(rien.pointApplies('pt_revue', false)).toBe(false);
    expect(rien.pointApplies('pt_suivi', true)).toBe(true);
  });
  it('ARB-I-07 : un point lu par une condition n’est jamais visé — l’effet est sans valeur, même si le fichier le porte (aucune cascade)', () => {
    const def = avec([
      { id: 'regle_a', label: 'Lecture', when: { op: 'point', point: 'pt_suivi', is: 'refused' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] },
      rule('regle_b', 'Retrait', 'exclude', { kind: 'point', id: 'pt_suivi' }, { op: 'eq', field: 'fournisseur', value: 'oui' }),
    ]);
    const m = interpretMethod(def);
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui' } }, def));
    expect(r.pointApplies('pt_suivi', true)).toBe(true);
  });
});

describe('SM-22 (7) — (J) une règle impossible à évaluer n’a aucun effet et est signalée, sans jamais lever', () => {
  const impossibles: [string, Souple][] = [
    ['question absente de la méthode', { op: 'eq', field: 'inconnue', value: 'oui' }],
    ['« au moins » sur une question qui n’est pas une liste', { op: 'at_least', field: 'fournisseur_texte', value: 'x' }],
    ['« au moins » sur une option absente de la liste', { op: 'at_least', field: 'criticite', value: 'extreme' }],
    ['point inexistant', { op: 'point', point: 'pt_fantome', is: 'approved' }],
    ['imbriquée dans un ET', { op: 'all', conditions: [{ op: 'eq', field: 'fournisseur', value: 'oui' }, { op: 'eq', field: 'inconnue', value: 'oui' }] }],
  ];
  it.each(impossibles)('%s : aucun effet, la règle est signalée, les autres règles agissent', (_nom, when) => {
    const def = avec([{ id: 'regle_cassee', label: 'Cassée', when, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] }, ...atelier().conditionalRules!]);
    (def as Souple).projectFields.push({ key: 'fournisseur_texte', label: 'Texte', type: 'text' });
    const m = interpretMethod(def);
    const signalees: UnevaluableRule[] = [];
    const r = resolveRules(m, ctx({ fields: { fournisseur: 'oui', donnees_perso: 'oui' }, onUnevaluable: (u) => signalees.push(u) }, def));
    expect(doc(m, r)('doc_planning')!.required).toBe(false);
    expect(doc(m, r)('doc_dp')!.required).toBe(true);
    expect(signalees).toHaveLength(1);
    expect(signalees[0]).toMatchObject({ ruleId: 'regle_cassee', label: 'Cassée' });
    expect(signalees[0]!.reason).not.toMatch(/règle(?!s? de la méthode)/);
    expect(r.unevaluable).toEqual(signalees);
  });
  it('une valeur de question qui n’est plus dans la liste n’est pas une erreur : la comparaison est fausse', () => {
    const m = interpretMethod(DEF);
    const signalees: UnevaluableRule[] = [];
    const r = resolveRules(m, ctx({ fields: { criticite: 'ancienne_option' }, onUnevaluable: (u) => signalees.push(u) }));
    expect(reu(m, r)('reu_bilan')!.required).toBe(false);
    expect(signalees).toEqual([]);
  });
});

describe('SM-22 (4) — l’évaluation est pure : rien n’est écrit, rien n’est modifié', () => {
  it('le contexte, la définition et le modèle gelés ne sont pas touchés ; deux appels rendent le même résultat', () => {
    const gel = <T,>(v: T): T => {
      if (v && typeof v === 'object') for (const x of Object.values(v as object)) gel(x);
      return Object.freeze(v);
    };
    const def = gel(atelier());
    const m = interpretMethod(def);
    const c = gel(ctx({ fields: { donnees_perso: 'oui', criticite: 'critique' }, decisions: [{ phaseKey: 'etude', pointKey: null, kind: 'approved', decidedAt: '2026-11-10T09:00:00.000Z' }] }, def));
    const a = deliverableObligations(m, resolveRules(m, c));
    expect(deliverableObligations(m, resolveRules(m, c))).toEqual(a);
  });
  it('conditionReads : les questions et les points lus, une seule fois chacun', () => {
    expect(conditionReads({ op: 'all', conditions: [{ op: 'eq', field: 'a', value: 1 }, { op: 'any', conditions: [{ op: 'at_least', field: 'b', value: 'x' }, { op: 'point', point: 'pt_1', is: 'refused' }, { op: 'filled', field: 'a' }] }] })).toEqual({ fields: ['a', 'b'], points: ['pt_1'] });
    expect(conditionReads({ op: 'not', condition: { op: 'eq', field: 'a', otherField: 'c' } })).toEqual({ fields: ['a', 'c'], points: [] });
  });
});

describe('SM-22 (2) — 100 règles : une résolution en 50 ms au plus', () => {
  it('100 règles, 7 documents et 2 réunions', () => {
    const def = avec(
      Array.from({ length: 100 }, (_, i) => ({
        id: `regle_${i}`,
        label: `Règle de la méthode ${i}`,
        when: { op: 'all', conditions: [{ op: 'at_least', field: 'criticite', value: 'elevee' }, { op: 'eq', field: 'donnees_perso', value: i % 2 ? 'oui' : 'non' }, { op: 'point', point: 'sortie_etude', is: 'approved' }] },
        then: [{ do: i % 3 ? 'require' : 'make_optional', target: { kind: i % 2 ? 'deliverable' : 'meeting', id: i % 2 ? 'doc_planning' : 'reu_bilan' } }],
      })),
    );
    const m = interpretMethod(def);
    const c = ctx({ fields: { criticite: 'critique', donnees_perso: 'oui' }, decisions: [{ phaseKey: 'etude', pointKey: null, kind: 'approved', decidedAt: '2026-11-10T09:00:00.000Z' }], createdAt: '2026-11-01T08:00:00.000Z', fieldChanges: [{ at: '2026-11-12T09:00:00.000Z', field: 'criticite', before: 'standard', after: 'critique' }] }, def);
    resolveRules(m, c); // échauffement
    const debut = performance.now();
    const r = resolveRules(m, c);
    deliverableObligations(m, r);
    meetingObligations(m, r);
    expect(performance.now() - debut).toBeLessThanOrEqual(50);
  });
});
