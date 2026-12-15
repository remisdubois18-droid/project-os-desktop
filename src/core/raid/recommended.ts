/**
 * EXEMPLE de registre des problèmes (BAO-11), non validé : il n'est dans aucune méthode fournie (question 1 de la fiche
 * BAO-11, en attente du propriétaire) et s'ajoute seulement sur demande, au brouillon d'une méthode dans le Studio
 * (« Ajouter un registre des problèmes (exemple à valider) »). Générique, comme `src/core/risks/recommended.ts` :
 * description, personne en charge, échéance, résolution ; workflow ouvert → en cours → résolu, et annulé. Sans trait.
 * Rien n'est remplacé : si une clé existe déjà, l'ajout est refusé avec une phrase.
 */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { validateMethodDraft } from '../domain/method-validation';
import { uniqueRefPrefix } from '../studio/editing';
import { RAID_MODULE_ID, type RaidConfig } from './config';

export const RECOMMENDED_PROBLEM_TYPE: ObjectTypeDef = {
  key: 'probleme',
  label: 'Problème',
  pluralLabel: 'Problèmes',
  refPrefix: 'PB',
  description: 'Difficulté déjà présente qui gêne le projet (par exemple, un matériau livré non conforme). Exemple à valider, modifiable dans Méthodes.',
  traits: [],
  workflow: 'probleme',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext', description: 'Ce qui se passe et sa conséquence. Exemple : « matériau livré non conforme, la pose est arrêtée ».' },
    { key: 'responsable', label: 'Personne en charge', type: 'person', description: 'Personne qui suit la résolution. Exemple : « Alex Durand ».' },
    { key: 'echeance', label: 'Échéance', type: 'date', description: 'Date à laquelle le problème devrait être résolu.' },
    { key: 'resolution', label: 'Résolution', type: 'longtext', description: 'Ce qui a été fait pour le résoudre.' },
  ],
  roles: { assignee: 'responsable', due: 'echeance', description: 'description' },
};

export const RECOMMENDED_PROBLEM_WORKFLOW: WorkflowDef = {
  key: 'probleme',
  label: 'Suivi des problèmes',
  initial: 'ouvert',
  states: [
    { key: 'ouvert', label: 'Ouvert', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'resolu', label: 'Résolu', category: 'done' },
    { key: 'annule', label: 'Annulé', category: 'cancelled' },
  ],
  transitions: [
    { from: ['ouvert'], to: 'en_cours', label: 'Prendre en charge' },
    { from: ['ouvert', 'en_cours'], to: 'resolu', label: 'Résoudre' },
    { from: ['ouvert', 'en_cours'], to: 'annule', label: 'Annuler', commentRequired: true },
    { from: ['resolu', 'annule'], to: 'ouvert', label: 'Rouvrir', commentRequired: true },
  ],
};

export interface ProblemExampleResult {
  /** Brouillon complet modifié ; `null` : refus (voir `refusal`). */
  definition: MethodDefinition | null;
  /** Ce que l'ajout fera (libellés lisibles). */
  additions: string[];
  refusal: string | null;
}

/**
 * Ajoute au brouillon le type « Problème », son workflow et sa ligne dans le bloc `modules.raid` (les autres réglages
 * du bloc sont gardés). Refus écrit si une clé existe déjà, si le bloc n'est pas un objet ou si le brouillon deviendrait
 * invalide. Fonction pure : rien n'est enregistré.
 */
export function withProblemExample(def: MethodDefinition): ProblemExampleResult {
  const refuse = (refusal: string): ProblemExampleResult => ({ definition: null, additions: [], refusal });
  const t = RECOMMENDED_PROBLEM_TYPE;
  const w = RECOMMENDED_PROBLEM_WORKFLOW;
  if (def.objectTypes.some((x) => x.key === t.key)) return refuse(`Un type d’élément de clé « ${t.key} » existe déjà : rien n’est remplacé. Réglez-le comme problème ci-dessous, ou renommez-le d’abord.`);
  if (def.workflows.some((x) => x.key === w.key)) return refuse(`Des statuts de clé « ${w.key} » existent déjà : rien n’est remplacé.`);
  const block = def.modules?.[RAID_MODULE_ID];
  if (block !== undefined && (typeof block !== 'object' || block === null || Array.isArray(block))) return refuse('Le bloc « modules.raid » du brouillon n’est pas un objet : corrigez-le d’abord.');
  const prefix = uniqueRefPrefix(t.label, def.objectTypes.map((x) => x.refPrefix));
  const type: ObjectTypeDef = { ...structuredClone(t), refPrefix: def.objectTypes.some((x) => x.refPrefix === t.refPrefix) ? prefix : t.refPrefix };
  const current = (block ?? {}) as RaidConfig;
  const raid: RaidConfig = { ...current, problems: [...(current.problems ?? []), { typeKey: t.key }] };
  const next: MethodDefinition = {
    ...def,
    objectTypes: [...def.objectTypes, type],
    workflows: [...def.workflows, structuredClone(w)],
    modules: { ...(def.modules ?? {}), [RAID_MODULE_ID]: raid },
  };
  const checked = validateMethodDraft(next);
  if (!checked.ok) return refuse(`Le brouillon deviendrait invalide : ${checked.issues.map((i) => i.message).join(' ; ')}`);
  return {
    definition: next,
    additions: [`type d’élément « ${type.label} » (références ${type.refPrefix}-…)`, `statuts « ${w.label} »`, 'registre des problèmes (bloc « modules.raid »)'],
    refusal: null,
  };
}

/* ------------------------------------------------------------------ Audit US-035 (FUN-06) : registre des hypothèses */

/**
 * EXEMPLE de registre des hypothèses (audit US-035), générique : ce qui est tenu pour vrai sans être encore vérifié. Une hypothèse
 * invalidée se transforme en risque depuis l'onglet RAID. Même type que dans les méthodes fournies (simple 1.8.0, par phases 1.6.0).
 */
export const RECOMMENDED_ASSUMPTION_TYPE: ObjectTypeDef = {
  key: 'hypothese',
  label: 'Hypothèse',
  pluralLabel: 'Hypothèses',
  refPrefix: 'HYP',
  description: 'Ce que le projet tient pour vrai sans l’avoir encore vérifié (par exemple, « les données de l’ancien outil sont reprenables »). Invalidée, elle se transforme en risque.',
  traits: [],
  workflow: 'hypothese',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext', description: 'Ce qui est supposé, et sur quoi on s’appuie.' },
    { key: 'consequence', label: 'Conséquence si elle est fausse', type: 'longtext', description: 'Ce qui arriverait au projet si l’hypothèse se révélait fausse.' },
    { key: 'verificateur', label: 'Personne qui vérifie', type: 'person' },
    { key: 'date_verification', label: 'À vérifier avant le', type: 'date' },
  ],
  roles: { assignee: 'verificateur', due: 'date_verification', description: 'description' },
};

export const RECOMMENDED_ASSUMPTION_WORKFLOW: WorkflowDef = {
  key: 'hypothese',
  label: 'Suivi des hypothèses',
  initial: 'a_verifier',
  states: [
    { key: 'a_verifier', label: 'À vérifier', category: 'todo' },
    { key: 'confirmee', label: 'Confirmée', category: 'done' },
    { key: 'invalidee', label: 'Invalidée', category: 'active', color: '#b45309' },
    { key: 'traitee', label: 'Traitée', category: 'done' },
  ],
  transitions: [
    { from: ['a_verifier'], to: 'confirmee', label: 'Confirmer' },
    { from: ['a_verifier'], to: 'invalidee', label: 'Invalider', commentRequired: true },
    { from: ['invalidee'], to: 'traitee', label: 'Marquer traitée' },
    { from: ['confirmee', 'invalidee', 'traitee'], to: 'a_verifier', label: 'Rouvrir', commentRequired: true },
  ],
};

/** Ajoute au brouillon le type « Hypothèse », son suivi et sa ligne dans `modules.raid` (statut « invalidée » réglé). Même règle que `withProblemExample`. */
export function withAssumptionExample(def: MethodDefinition): ProblemExampleResult {
  const refuse = (refusal: string): ProblemExampleResult => ({ definition: null, additions: [], refusal });
  const t = RECOMMENDED_ASSUMPTION_TYPE;
  const w = RECOMMENDED_ASSUMPTION_WORKFLOW;
  if (def.objectTypes.some((x) => x.key === t.key)) return refuse(`Un type d’élément de clé « ${t.key} » existe déjà : rien n’est remplacé. Réglez-le comme hypothèse ci-dessous, ou renommez-le d’abord.`);
  if (def.workflows.some((x) => x.key === w.key)) return refuse(`Des statuts de clé « ${w.key} » existent déjà : rien n’est remplacé.`);
  const block = def.modules?.[RAID_MODULE_ID];
  if (block !== undefined && (typeof block !== 'object' || block === null || Array.isArray(block))) return refuse('Le bloc « modules.raid » du brouillon n’est pas un objet : corrigez-le d’abord.');
  const prefix = uniqueRefPrefix(t.label, def.objectTypes.map((x) => x.refPrefix));
  const type: ObjectTypeDef = { ...structuredClone(t), refPrefix: def.objectTypes.some((x) => x.refPrefix === t.refPrefix) ? prefix : t.refPrefix };
  const current = (block ?? {}) as RaidConfig;
  const raid: RaidConfig = { ...current, assumptions: [...(current.assumptions ?? []), { typeKey: t.key, invalidState: 'invalidee' }] };
  const next: MethodDefinition = {
    ...def,
    objectTypes: [...def.objectTypes, type],
    workflows: [...def.workflows, structuredClone(w)],
    modules: { ...(def.modules ?? {}), [RAID_MODULE_ID]: raid },
  };
  const checked = validateMethodDraft(next);
  if (!checked.ok) return refuse(`Le brouillon deviendrait invalide : ${checked.issues.map((i) => i.message).join(' ; ')}`);
  return {
    definition: next,
    additions: [`type d’élément « ${type.label} » (références ${type.refPrefix}-…)`, `statuts « ${w.label} »`, 'registre des hypothèses (bloc « modules.raid »)'],
    refusal: null,
  };
}
