/**
 * Insertion guidée du bloc `modules.quality` dans un brouillon de méthode (Studio, emplacement `studioInserts` « Recette et
 * qualité », chantier BAO-14 étape 1). Fonction pure : rend un brouillon COMPLET modifié, jugé par `validateMethodDraft`, ou
 * les problèmes qui l'empêchent ; rien n'est enregistré avant « Enregistrer le brouillon ».
 *
 * La personne choisit les types existants qui jouent chaque rôle. Pour la campagne, l'exécution et la réserve, elle peut
 * demander un type d'EXEMPLE, ajouté seulement s'il manque et marqué « exemple, à valider » : ce n'est pas une règle.
 * La réserve d'exemple reprend la forme du type « Réserve » du pack SCR-P (ouverte, bloquante, levée) pour qu'une réserve
 * saisie en réunion et une réserve de recette soient la même chose (question 2 de la fiche ; point 15 ouvert).
 * Un champ de lien manquant (champ `reference`) est ajouté au type choisi et l'ajout est expliqué dans `notes`. Les autres
 * blocs de modules sont conservés ; un bloc `modules.quality` existant est remplacé, et la note le dit.
 */
import type { Issue } from '../contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { findWorkflow } from '../domain/method-model';
import { validateMethodDraft } from '../domain/method-validation';
import { uniqueFieldKey, uniqueKey, uniqueRefPrefix } from '../studio/editing';
import { setModuleBlock } from '../studio/module-blocks';
import { QUALITY_MODULE_ID, validateQualityConfig, type QualityConfig } from './config';

/** Choix d'un rôle « avec états » (cas de test, exécution existante). */
export interface StatesChoice {
  typeKey: string;
  passedStates: string[];
  failedStates: string[];
}

export interface QualityInsertChoices {
  requirements?: { typeKey: string } | null;
  tests?: StatesChoice | null;
  campaigns?: 'example' | { typeKey: string } | null;
  executions?: 'example' | StatesChoice | null;
  anomalies?: { typeKey: string; severityField?: string } | null;
  reserves?: 'example' | { typeKey: string } | null;
}

export interface QualityInsertResult {
  definition: MethodDefinition | null;
  issues: Issue[];
  notes: string[];
}

/** Marque des éléments d'exemple : visibles dans le Studio, à valider par une personne. */
export const EXAMPLE_MARK = 'exemple, à valider';
const EXAMPLE_DESCRIPTION = 'Élément d’exemple ajouté par « Recette et qualité » : à relire, adapter et valider avant publication.';

/** Champ d'énumération proposé par défaut pour la gravité : celui du rôle « priorité » s'il est une liste, sinon le premier. */
export function defaultSeverityField(type: ObjectTypeDef | undefined): string | undefined {
  if (!type) return undefined;
  const byRole = type.roles?.priority ? type.fields.find((f) => f.key === type.roles!.priority && f.type === 'enum') : undefined;
  return (byRole ?? type.fields.find((f) => f.type === 'enum'))?.key;
}

/** États proposés par défaut pour « réussi » : ceux de catégorie « terminé » ; « en échec » : aucun (la personne coche). */
export function defaultStates(def: MethodDefinition, typeKey: string): { passedStates: string[]; failedStates: string[] } {
  const wf = findWorkflow(def, typeKey);
  return { passedStates: (wf?.states ?? []).filter((s) => s.category === 'done').map((s) => s.key), failedStates: [] };
}

class Builder {
  readonly notes: string[] = [];
  readonly issues: Issue[] = [];
  constructor(public def: MethodDefinition) {}

  type(key: string): ObjectTypeDef | undefined {
    return this.def.objectTypes.find((t) => t.key === key);
  }

  private replaceType(next: ObjectTypeDef): void {
    this.def = { ...this.def, objectTypes: this.def.objectTypes.map((t) => (t.key === next.key ? next : t)) };
  }

  /** Champ `reference` du type vers l'une des cibles ; ajouté (et noté) s'il manque. */
  referenceField(typeKey: string, targets: string[], label: string): string {
    const type = this.type(typeKey)!;
    const found = type.fields.find((f) => f.type === 'reference' && f.refType !== undefined && targets.includes(f.refType));
    if (found) return found.key;
    const field: FieldDef = { key: uniqueFieldKey(label, type.fields), label, type: 'reference', refType: targets[0]! };
    this.replaceType({ ...type, fields: [...type.fields, field] });
    this.notes.push(`Champ « ${label} » (${field.key}) ajouté au type « ${type.label} ».`);
    return field.key;
  }

  addWorkflow(label: string, keyBase: string, initial: string, states: WorkflowDef['states']): string {
    const key = uniqueKey(keyBase, this.def.workflows.map((w) => w.key));
    this.def = { ...this.def, workflows: [...this.def.workflows, { key, label, initial, states }] };
    return key;
  }

  addType(keyBase: string, label: string, plural: string, workflow: string, fields: FieldDef[], roles?: ObjectTypeDef['roles']): string {
    const type: ObjectTypeDef = {
      key: uniqueKey(keyBase, this.def.objectTypes.map((t) => t.key)),
      label,
      pluralLabel: plural,
      refPrefix: uniqueRefPrefix(keyBase, this.def.objectTypes.map((t) => t.refPrefix)),
      description: EXAMPLE_DESCRIPTION,
      traits: [],
      workflow,
      fields,
    };
    if (roles) type.roles = roles;
    this.def = { ...this.def, objectTypes: [...this.def.objectTypes, type] };
    this.notes.push(`Type d’exemple « ${label} » (${type.key}) ajouté, avec ses statuts.`);
    return type.key;
  }

  /** Un type existant choisi pour un rôle ; problème s'il est inconnu. */
  existing(role: string, typeKey: string): string | null {
    if (this.type(typeKey)) return typeKey;
    this.issues.push({ message: `${role} : type d’élément inconnu « ${typeKey} ».` });
    return null;
  }
}

function exampleCampaign(b: Builder): string {
  const wf = b.addWorkflow(`Campagne (${EXAMPLE_MARK})`, 'Campagne', 'preparee', [
    { key: 'preparee', label: 'Préparée', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ]);
  return b.addType(
    'Campagne',
    `Campagne (${EXAMPLE_MARK})`,
    'Campagnes',
    wf,
    [
      { key: 'debut', label: 'Début', type: 'date' },
      { key: 'fin', label: 'Fin', type: 'date' },
      { key: 'perimetre', label: 'Périmètre', type: 'longtext' },
    ],
    { start: 'debut', due: 'fin', description: 'perimetre' },
  );
}

function exampleExecution(b: Builder, testType: string, campaignType: string): { typeKey: string; passed: string; failed: string } {
  const wf = b.addWorkflow(`Exécution (${EXAMPLE_MARK})`, 'Exécution', 'a_executer', [
    { key: 'a_executer', label: 'À exécuter', category: 'todo' },
    { key: 'en_echec', label: 'En échec', category: 'active', color: '#b91c1c' },
    { key: 'reussie', label: 'Réussie', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ]);
  const typeKey = b.addType('Exécution', `Exécution (${EXAMPLE_MARK})`, 'Exécutions', wf, [
    { key: 'cas_de_test', label: 'Cas de test', type: 'reference', refType: testType },
    { key: 'campagne', label: 'Campagne', type: 'reference', refType: campaignType },
    { key: 'resultat_obtenu', label: 'Résultat obtenu', type: 'longtext' },
  ]);
  return { typeKey, passed: 'reussie', failed: 'en_echec' };
}

/** Réserve d'exemple : mêmes clés et catégories d'états que le type « Réserve » du pack SCR-P. */
function exampleReserve(b: Builder, campaignType: string | null): string {
  const wf = b.addWorkflow(`États d’une réserve (${EXAMPLE_MARK})`, 'Réserve', 'ouverte', [
    { key: 'ouverte', label: 'Ouverte', category: 'active' },
    { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
    { key: 'levee', label: 'Levée', category: 'done' },
  ]);
  const fields: FieldDef[] = [{ key: 'description', label: 'Description', type: 'longtext' }];
  if (campaignType) fields.push({ key: 'campagne', label: 'Campagne', type: 'reference', refType: campaignType });
  return b.addType('Réserve', `Réserve (${EXAMPLE_MARK})`, 'Réserves', wf, fields, { description: 'description' });
}

/** Construit le brouillon avec le bloc `modules.quality` demandé. */
export function insertQuality(draft: MethodDefinition, choices: QualityInsertChoices): QualityInsertResult {
  const b = new Builder(structuredClone(draft));
  const block: QualityConfig = {};

  const req = choices.requirements ? b.existing('Exigences', choices.requirements.typeKey) : null;
  if (req) block.requirements = { typeKey: req };

  let tests: string | null = null;
  if (choices.tests) {
    tests = b.existing('Cas de test', choices.tests.typeKey);
    if (tests) {
      block.tests = { typeKey: tests, passedStates: [...choices.tests.passedStates], failedStates: [...choices.tests.failedStates] };
      if (req) block.tests = { typeKey: tests, requirementField: b.referenceField(tests, [req], 'Exigence vérifiée'), passedStates: block.tests.passedStates, failedStates: block.tests.failedStates };
    }
  }

  let campaigns: string | null = null;
  if (choices.campaigns === 'example') campaigns = exampleCampaign(b);
  else if (choices.campaigns) campaigns = b.existing('Campagnes', choices.campaigns.typeKey);
  if (campaigns) block.campaigns = { typeKey: campaigns };

  let executions: string | null = null;
  if (choices.executions) {
    if (!tests || !campaigns) {
      b.issues.push({ message: 'Exécutions : choisissez d’abord le type des cas de test et celui des campagnes.' });
    } else if (choices.executions === 'example') {
      const ex = exampleExecution(b, tests, campaigns);
      executions = ex.typeKey;
      block.executions = { typeKey: ex.typeKey, testField: 'cas_de_test', campaignField: 'campagne', passedStates: [ex.passed], failedStates: [ex.failed] };
    } else {
      executions = b.existing('Exécutions', choices.executions.typeKey);
      if (executions) {
        block.executions = {
          typeKey: executions,
          testField: b.referenceField(executions, [tests], 'Cas de test'),
          campaignField: b.referenceField(executions, [campaigns], 'Campagne'),
          passedStates: [...choices.executions.passedStates],
          failedStates: [...choices.executions.failedStates],
        };
      }
    }
  }

  if (choices.anomalies) {
    const targets = [...(tests ? [tests] : []), ...(executions ? [executions] : [])];
    const anomalies = b.existing('Anomalies', choices.anomalies.typeKey);
    if (anomalies && targets.length === 0) b.issues.push({ message: 'Anomalies : choisissez d’abord le type des cas de test ou des exécutions.' });
    else if (anomalies) {
      block.anomalies = { typeKey: anomalies, linkField: b.referenceField(anomalies, targets, tests ? 'Cas de test' : 'Exécution') };
      if (choices.anomalies.severityField) block.anomalies.severityField = choices.anomalies.severityField;
    }
  }

  if (choices.reserves) {
    const reserves = choices.reserves === 'example' ? exampleReserve(b, campaigns) : b.existing('Réserves', choices.reserves.typeKey);
    if (reserves) {
      block.reserves = { typeKey: reserves };
      if (campaigns) block.reserves.campaignField = b.referenceField(reserves, [campaigns], 'Campagne');
    }
  }

  if (b.issues.length) return { definition: null, issues: b.issues, notes: b.notes };
  if (Object.keys(block).length === 0) return { definition: null, issues: [{ message: 'Choisissez au moins un rôle.' }], notes: b.notes };
  if (draft.modules?.[QUALITY_MODULE_ID] !== undefined) b.notes.push('Le bloc « Recette et qualité » existant de la méthode est remplacé.');
  const next = setModuleBlock(b.def, QUALITY_MODULE_ID, block);
  const v = validateMethodDraft(next);
  if (!v.ok || !v.definition) return { definition: null, issues: v.issues, notes: b.notes };
  const own = validateQualityConfig(block, v.definition).issues;
  if (own.length) return { definition: null, issues: own, notes: b.notes };
  return { definition: next, issues: [], notes: b.notes };
}
