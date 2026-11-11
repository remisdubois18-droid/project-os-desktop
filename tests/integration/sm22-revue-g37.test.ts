/**
 * Revue adverse SM-22 : chaque essai rouge est un défaut confirmé (à déplacer par le coordinateur).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { resolveRules, deliverableObligations } from '../../src/core/domain/obligations';
import { addRule, duplicateRule, newFlatCondition, ruleProblems, fromFlat, updateRule } from '../../src/core/studio/rule-editing';
import { ruleFromTemplate } from '../../src/core/studio/rule-templates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const JOUR = 86_400_000;
const horloge = { at: Date.parse('2026-11-02T08:00:00.000Z') };
const aujourdhui = (jour: number) => { horloge.at = Date.parse('2026-11-02T08:00:00.000Z') + (jour - 2) * JOUR; };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  aujourdhui(2);
  env = testEnv();
  app = env.makeApp({ clock: () => new Date(horloge.at) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const DOCS = 'Documents obligatoires fournis';
const projet_ = async (id: string) => (await app.call('projects.get', { id })).project as Json;
const reglages = async (id: string, fields: Json) => app.call('projects.update', { id, rev: (await projet_(id)).rev, fields });
const decider = async (id: string, phaseKey: string, params: Json): Promise<Json> =>
  (await app.call('phases.decide', { projectId: id, rev: (await projet_(id)).rev, phaseKey, ...params } as never)) as Json;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const check = (checks: Json[], nom = DOCS): Json | undefined => checks.find((c) => c.message === nom);
async function fournir(id: string, methodElement: string, titre = 'Pièce'): Promise<Json> {
  const it = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: titre, methodElement } as never)) as Json;
  return (await app.call('items.transition', { id: it.id, rev: it.rev, to: 'valide' })) as Json;
}

describe('revue — obligation née d’un changement de version du projet (événement « migrated » ignoré de l’historique)', () => {
  it('Étude validée, la version 1.1 ajoute la règle « données personnelles » et la réponse est déjà Oui : la fiche DP doit être demandée « après coup », pas perdue', async () => {
    const v10: Souple = atelier('user.zr_mig');
    v10.conditionalRules = [];
    await app.call('methods.importDefinition', { definition: v10 });
    const id = (await app.call('projects.create', { name: 'P', methodKey: 'user.zr_mig', fields: { criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' } })).id;
    aujourdhui(3);
    await fournir(id, 'doc_demande');
    aujourdhui(4);
    await decider(id, 'demande', { kind: 'approved' });
    aujourdhui(9);
    await fournir(id, 'doc_etude');
    aujourdhui(10);
    await decider(id, 'etude', { kind: 'approved' });
    // version 1.1 : la règle apparaît
    const v11: Souple = atelier('user.zr_mig');
    v11.version = '1.1.0';
    await app.call('methods.importDefinition', { definition: v11 });
    aujourdhui(12);
    await app.call('projects.migrate', { id, rev: (await projet_(id)).rev, toVersion: '1.1.0' });
    expect((await projet_(id)).methodVersion).toBe('1.1.0');
    // témoin : un projet neuf en 1.1, réponse Oui, encore en Étude : la fiche DP est bien exigée par la règle
    const ctl = (await app.call('projects.create', { name: 'T', methodKey: 'user.zr_mig', fields: { criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' } })).id;
    aujourdhui(13);
    await fournir(ctl, 'doc_demande');
    await decider(ctl, 'demande', { kind: 'approved' });
    expect(check((await vue(ctl)).checks)?.detail).toContain('Analyse des données personnelles');
    const c = check((await vue(id)).checks);
    // l'analyse DP est obligatoire (règle vraie), son point d'origine est décidé : elle doit apparaître au prochain point
    expect(c?.detail ?? '').toContain('Analyse des données personnelles');
  });
});

describe('revue — document « ajouté » après coup par include', () => {
  it('document obligation required + appliesByDefault false, ajouté par une règle APRÈS la sortie de son étape : il doit être demandé au prochain point', async () => {
    const d: Souple = atelier('user.zr_inc');
    d.deliverables.find((x: Souple) => x.id === 'doc_dp').obligation = 'required';
    d.deliverables.find((x: Souple) => x.id === 'doc_dp').appliesByDefault = false;
    d.conditionalRules = [{ id: 'regle_dp', label: 'DP', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'deliverable', id: 'doc_dp' } }] }];
    await app.call('methods.importDefinition', { definition: d });
    const id = (await app.call('projects.create', { name: 'P', methodKey: 'user.zr_inc', fields: { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' } })).id;
    aujourdhui(3);
    await fournir(id, 'doc_demande');
    aujourdhui(4);
    await decider(id, 'demande', { kind: 'approved' });
    aujourdhui(9);
    await fournir(id, 'doc_etude');
    aujourdhui(10);
    await decider(id, 'etude', { kind: 'approved' });
    aujourdhui(12);
    await reglages(id, { donnees_perso: 'oui' });
    const ctl = (await app.call('projects.create', { name: 'T', methodKey: 'user.zr_inc', fields: { criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' } })).id;
    await fournir(ctl, 'doc_demande');
    await decider(ctl, 'demande', { kind: 'approved' });
    expect(check((await vue(ctl)).checks)?.detail).toContain('Analyse des données personnelles');
    const c = check((await vue(id)).checks);
    expect(c?.detail ?? '').toContain('Analyse des données personnelles');
  });
});

describe('revue — date « devenu obligatoire le » au jour local', () => {
  it('une réponse changée à 23 h 30 UTC (00 h 30 à Paris) : la date affichée est le lendemain, jour local', async () => {
    const ancien = process.env.TZ;
    process.env.TZ = 'Europe/Paris';
    try {
      const d: Souple = atelier('user.zr_tz');
      d.deliverables.find((x: Souple) => x.id === 'doc_dp').obligation = 'required';
      d.deliverables.find((x: Souple) => x.id === 'doc_dp').appliesByDefault = false;
      d.conditionalRules = [{ id: 'regle_dp', label: 'DP', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'deliverable', id: 'doc_dp' } }] }];
      await app.call('methods.importDefinition', { definition: d });
      const id = (await app.call('projects.create', { name: 'P', methodKey: 'user.zr_tz', fields: { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' } })).id;
      aujourdhui(3);
      await fournir(id, 'doc_demande');
      await decider(id, 'demande', { kind: 'approved' });
      aujourdhui(9);
      await fournir(id, 'doc_etude');
      await decider(id, 'etude', { kind: 'approved' });
      horloge.at = Date.parse('2026-11-13T23:30:00.000Z');
      await reglages(id, { donnees_perso: 'oui' });
      expect(check((await vue(id)).checks)?.detail ?? '').toContain('devenu obligatoire le 14/11/2026');
    } finally {
      if (ancien === undefined) delete process.env.TZ;
      else process.env.TZ = ancien;
    }
  });
});

describe('revue — éditeur', () => {
  it('« Choisir un modèle » (décision d’un point) peut lire un point déjà ajouté par une autre règle : ARB-I-07 contourné, l’effet de l’autre règle est alors ignoré par le moteur', () => {
    const d: Souple = atelier('user.zr_ed');
    d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si DP', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
    // Relance 1 : le modèle ne propose plus un point déjà visé par une autre règle ; la voie « from » reste refusée si on lui en donne un.
    const tpl = ruleFromTemplate(d, 'point', 'regle_modele')!;
    expect(tpl.when).not.toMatchObject({ op: 'point', point: 'pt_revue' });
    const r = addRule(d, 'Modèle point', { when: { op: 'point', point: 'pt_revue', is: 'refused' }, then: [] });
    expect(r).toHaveProperty('refused');
    const dup = d.conditionalRules.length;
    d.conditionalRules.push({ id: 'regle_lit', label: 'Lit', when: { op: 'point', point: 'pt_revue', is: 'refused' }, then: [] });
    expect(dup).toBeGreaterThan(0);
    expect(duplicateRule(d, 'regle_lit')).toHaveProperty('refused');
  });
  it('« Ajouter une condition » ne produit jamais une règle vraie pour tout projet : sans question ni point, refusé', () => {
    const d: Souple = atelier('user.zr_vide');
    d.projectFields = [];
    d.phases = d.phases.map((p: Souple) => ({ ...p, points: [], exit: undefined }));
    d.closure = undefined;
    expect(newFlatCondition(d)).toBeNull();
    expect(addRule(d, 'Vide')).toHaveProperty('refused');
    const e: Souple = atelier('user.zr_texte');
    e.projectFields = [{ key: 'note', label: 'Note', type: 'text' }];
    expect(newFlatCondition(e)).toMatchObject({ kind: 'answer', field: 'note' });
  });
  it('une valeur saisie pour un nombre ou une case est enregistrée au type de la question quand on donne la méthode ; une valeur de mauvais type est signalée', () => {
    const d: Souple = atelier('user.zr_typ');
    d.projectFields.push({ key: 'budget', label: 'Budget', type: 'number' }, { key: 'urgent', label: 'Urgent', type: 'boolean' });
    expect(fromFlat({ combinator: 'all', conditions: [{ kind: 'answer', field: 'budget', op: 'eq', value: '5000' }] }, d)).toEqual({ op: 'eq', field: 'budget', value: 5000 });
    expect(fromFlat({ combinator: 'all', conditions: [{ kind: 'answer', field: 'urgent', op: 'eq', value: 'true' }] }, d)).toEqual({ op: 'eq', field: 'urgent', value: true });
    const mauvais = { id: 'r', label: 'R', when: { op: 'eq', field: 'budget', value: 'beaucoup' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] };
    expect(ruleProblems(d, mauvais as Souple).join(' ')).toContain('est un nombre');
    const bool = { id: 'r2', label: 'R2', when: { op: 'eq', field: 'urgent', value: 'peut-être' }, then: mauvais.then };
    expect(ruleProblems(d, bool as Souple).join(' ')).toContain('case à cocher');
  });
  it('une valeur saisie pour une question nombre est enregistrée en texte : la règle ne s’applique jamais et aucun avertissement', () => {
    const d: Souple = atelier('user.zr_num');
    d.projectFields.push({ key: 'budget', label: 'Budget', type: 'number' });
    const when = fromFlat({ combinator: 'all', conditions: [{ kind: 'answer', field: 'budget', op: 'eq', value: '5000' }] });
    d.conditionalRules = [{ id: 'regle_b', label: 'Budget 5000', when, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] }];
    const m = interpretMethod(d);
    const r = resolveRules(m, { fieldDefs: d.projectFields, fields: { budget: 5000 }, decisions: [], currentPhaseKey: 'etude' });
    expect(ruleProblems(d, d.conditionalRules[0])).toEqual([]);
    expect(r.of('deliverable', 'doc_risques')).not.toBeNull();
    void deliverableObligations;
    void updateRule;
  });
});

const gel = <T,>(o: T): T => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Record<string, unknown>)) gel(v);
  }
  return o;
};

describe('revue — éditeur : la définition (version publiée) n’est jamais modifiée sur place', () => {
  it('toutes les écritures du Studio sur une définition gelée', async () => {
    const ed = await import('../../src/core/studio/rule-editing');
    const d: Souple = atelier('user.zr_gel');
    d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si DP', when: { op: 'all', conditions: [{ op: 'eq', field: 'donnees_perso', value: 'oui' }, { op: 'point', point: 'sortie_etude', is: 'approved' }] }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
    gel(d);
    const a = ed.addRule(d, 'Neuve');
    expect(a).toHaveProperty('def');
    const dup = ed.duplicateRule(d, 'regle_dp');
    expect(dup).toHaveProperty('def');
    const up = ed.updateRule(d, 'regle_revue', { label: 'Autre', then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_revue' } }] });
    expect(up).toHaveProperty('def');
    ed.removeRule(d, 'regle_dp');
    ed.possibleContradictions(d);
    ed.targetChoices(d);
    for (const r of ed.rulesOf(d)) { ed.ruleSentence(d, r); ed.ruleProblems(d, r); }
  });
});

describe('revue — moteur : cas limites de lecture', () => {
  it('une règle lue deux fois (all/any/not imbriqués avec point lu) ne vise jamais le point lu, même visé par une autre règle', () => {
    const d: Souple = atelier('user.zr_pt');
    d.conditionalRules = [
      { id: 'r_vise', label: 'Vise', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] },
      { id: 'r_lit', label: 'Lit', when: { op: 'not', condition: { op: 'any', conditions: [{ op: 'point', point: 'pt_revue', is: 'refused' }] } }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] },
    ];
    const m = interpretMethod(d);
    const r = resolveRules(m, { fieldDefs: d.projectFields, fields: { donnees_perso: 'oui' }, decisions: [], currentPhaseKey: 'etude' });
    expect(r.pointApplies('pt_revue', false)).toBe(false);
  });
  it('décision d’ORCH : une condition « n’est pas » (neq) sur une réponse absente est vraie (même évaluation que les conditions de transition)', () => {
    const d: Souple = atelier('user.zr_neq');
    d.conditionalRules = [{ id: 'r', label: 'R', when: { op: 'neq', field: 'fournisseur', value: 'non' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] }];
    const m = interpretMethod(d);
    const r = resolveRules(m, { fieldDefs: d.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude' });
    expect(r.of('deliverable', 'doc_risques')?.required).toBe(true);
    const repondu = resolveRules(m, { fieldDefs: d.projectFields, fields: { fournisseur: 'non' }, decisions: [], currentPhaseKey: 'etude' });
    expect(repondu.of('deliverable', 'doc_risques')).toBeNull();
  });
  it('une comparaison « au moins » sur une réponse absente ne déclenche pas la règle', () => {
    const d: Souple = atelier('user.zr_al');
    const m = interpretMethod(d);
    const r = resolveRules(m, { fieldDefs: d.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude' });
    expect(r.of('meeting', 'reu_bilan')).toBeNull();
  });
  it('« pas (renseigné) » sur le titre : le titre n’est pas lu, la règle ne se déclenche pas à tort', () => {
    const d: Souple = atelier('user.zr_titre');
    d.conditionalRules = [{ id: 'r', label: 'R', when: { op: 'not', condition: { op: 'filled', field: 'title' } }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] }];
    const m = interpretMethod(d);
    // Le titre n'est pas donné : la règle est impossible à évaluer (aucun effet), jamais vraie à tort ; avec un titre, « pas renseigné » est faux.
    const sans = resolveRules(m, { fieldDefs: d.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude' });
    expect(sans.of('deliverable', 'doc_risques')).toBeNull();
    const avec = resolveRules(m, { fieldDefs: d.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude', title: 'Projet nommé' });
    expect(avec.of('deliverable', 'doc_risques')).toBeNull();
    const vide = resolveRules(m, { fieldDefs: d.projectFields, fields: {}, decisions: [], currentPhaseKey: 'etude', title: '' });
    expect(vide.of('deliverable', 'doc_risques')?.required).toBe(true);
  });
});

describe('revue — moteur : une règle qui lit le titre du projet (« title » est admis par la vérification et par l’éditeur)', () => {
  it('« Si le titre est renseigné alors la fiche de risques devient obligatoire » : le projet a un titre, la règle doit se déclencher', async () => {
    const d: Souple = atelier('user.zr_title');
    d.conditionalRules = [{ id: 'r_titre', label: 'Titre', when: { op: 'filled', field: 'title' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] }];
    await app.call('methods.importDefinition', { definition: d });
    const id = (await app.call('projects.create', { name: 'Projet nommé', methodKey: 'user.zr_title', fields: { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' } })).id;
    aujourdhui(3);
    await fournir(id, 'doc_demande');
    aujourdhui(4);
    await decider(id, 'demande', { kind: 'approved' });
    expect(check((await vue(id)).checks)?.detail ?? '').toContain('Fiche de risques');
  });
});
