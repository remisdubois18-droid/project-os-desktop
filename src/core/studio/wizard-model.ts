/**
 * Assistant « Créer ma méthode » en 7 pages (SM-25, §15, parcours E03) : réponses → définition de méthode. Fonctions pures, sans
 * React ni client d'API : l'écran (`WizardPages.tsx`) et la création (`wizard-flow.ts`) ne font que les appeler.
 *
 * Rien n'est réécrit : la définition part de `buildGuidedDraft` (sortes « Action », « Document », « Réunion » selon les réponses),
 * puis passe par les fonctions d'édition du Studio déjà livrées (`addStep`, `addPoint`, `addDeliverable`/`updateDeliverable`,
 * `addMeeting`/`updateMeeting`, `setCriticality`, `ruleFromTemplate`/`addRule`). `minimalForm` rend la plus ancienne forme : une méthode
 * sans objet neuf (ni point, ni document, ni réunion, ni niveau, ni règle de la méthode) sort d'ici au format 1 ; le service enregistre
 * tout brouillon au format 2 (`toFormat2`, STU-05).
 *
 * Propositions réversibles (fiche SM-25) : les points de validation de l'assistant sont tous « obligatoires » ; un document ou une
 * réunion rattaché à une étape qui a une validation est demandé pour ce point, sinon pour la sortie de l'étape ; seuls les modèles
 * de règles dont la méthode a déjà la matière sont offerts, et l'élément visé comme l'effet sont toujours choisis par la personne.
 */
import type { Issue } from '../contracts/errors';
import { METHOD_APPLIES_TO_MAX } from '../contracts/api/core';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { ObligationEffectKind } from '../contracts/method-v2';
import { minimalForm } from '../domain/method-reader';
import { foldText } from '../domain/text';
import { addDeliverable, updateDeliverable } from './deliverable-editing';
import { addStep, uniqueKey } from './editing';
import { buildGuidedDraft, emptyAnswers, type GuidedGenre } from './guided';
import { setCriticality } from './criticality';
import { addMeeting, updateMeeting } from './meeting-editing';
import { addPoint } from './milestone-editing';
import { startFromRecommended } from './module-blocks';
import { addRule } from './rule-editing';
import { RULE_TEMPLATES, ruleFromTemplate } from './rule-templates';

/** Un document attendu ou une réunion attendue (pages 4 et 5). */
export interface WizardItem {
  label: string;
  /** Position de l'étape dans la liste de la page 2 ; `null` : à la fin du projet. */
  step: number | null;
  required: boolean;
}
/** Ce que les projets suivent en plus des actions (page 1) : chaque réponse ajoute sa sorte d'élément et ses réglages. */
export const WIZARD_FOLLOWS = [
  { key: 'risque', label: 'Les risques' },
  { key: 'decision', label: 'Les décisions' },
  { key: 'reunion', label: 'Les réunions' },
  { key: 'document', label: 'Les documents' },
  { key: 'budget', label: 'Le budget' },
] as const;
export type WizardFollow = (typeof WIZARD_FOLLOWS)[number]['key'];
export type WizardTemplateKey = 'criticite' | 'type' | 'budget' | 'fournisseur' | 'donnees_personnelles' | 'point';
/** Une règle de la méthode tirée d'un modèle (page 7) : le modèle remplit la condition, la personne choisit l'élément visé et l'effet. */
export interface WizardRule {
  template: WizardTemplateKey;
  /** `deliverable:‹position›` ou `meeting:‹position›` (positions des pages 4 et 5) ; vide : pas encore choisi. */
  target: string;
  effect: ObligationEffectKind;
  /** Modèle « Criticité » : nom du niveau à partir duquel la règle joue ; absent ou retiré : le deuxième. */
  level?: string;
}
export interface WizardAnswers {
  /** Page 1. */
  name: string;
  appliesTo: string;
  follows: WizardFollow[];
  /** Page 2 : une étape par ligne, dans l'ordre. */
  stepsText: string;
  /** Page 2 : ce que le dernier changement des étapes a retiré avec elles (dit à l'écran) ; vide : rien. */
  stepNotice?: string;
  /** Page 3 : position de l'étape → nom de son point de validation (présent = case cochée). */
  validations: Record<number, string>;
  /** Pages 4 et 5. */
  documents: WizardItem[];
  meetings: WizardItem[];
  /** Page 6 : un niveau par ligne, du plus bas au plus haut. */
  levelsText: string;
  /** Page 7. */
  rules: WizardRule[];
}
export interface WizardTemplateOffer {
  key: WizardTemplateKey;
  label: string;
  help: string;
  available: boolean;
  /** Pourquoi le modèle n'est pas offert. */
  why?: string;
}

export const WIZARD_MAX_STEPS = 100;
const LABEL_MAX = 120;

export function emptyWizardAnswers(): WizardAnswers {
  // Tout sauf le budget (D-674) : une méthode qui ne suit que des actions laissait des volets vides et aucun document à créer.
  return { name: '', appliesTo: '', follows: ['risque', 'decision', 'reunion', 'document'], stepsText: '', validations: {}, documents: [], meetings: [], levelsText: '', rules: [] };
}

const linesOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');

/** Étapes écrites à la page 2, dans l'ordre (lignes vides ignorées). */
export const wizardSteps = (a: WizardAnswers): string[] => linesOf(a.stepsText);
/** Niveaux écrits à la page 6, du plus bas au plus haut. */
export const wizardLevels = (a: WizardAnswers): string[] => linesOf(a.levelsText);

/** Rang du niveau de criticité qui déclenche la règle : celui choisi, sinon le deuxième. Jamais le plus bas : la règle jouerait toujours. */
export function wizardRuleLevel(a: WizardAnswers, rule: Pick<WizardRule, 'level'>): number {
  const at = rule.level === undefined ? -1 : wizardLevels(a).findIndex((l) => foldText(l) === foldText(rule.level!));
  return Math.max(at, 1);
}

const firstDuplicate = (labels: readonly string[]): string | null => {
  const seen = new Set<string>();
  for (const l of labels) {
    const k = foldText(l);
    if (seen.has(k)) return labels.find((x) => foldText(x) === k) ?? l;
    seen.add(k);
  }
  return null;
};

/* --------------------------------------------------------------------------------------------------- Modèles de règles */

const NEEDS_QUESTION = 'Ce modèle lit une question de la fiche du projet que l’assistant ne crée pas : ajoutez-la ensuite dans l’éditeur.';

/** Modèles de la page 7 : seuls sont offerts ceux dont la méthode a déjà la matière (niveaux de la page 6, validation de la page 3). */
export function availableRuleTemplates(a: WizardAnswers): WizardTemplateOffer[] {
  const hasLevels = wizardLevels(a).length >= 2;
  const hasPoint = Object.keys(a.validations).length > 0;
  return RULE_TEMPLATES.map((t): WizardTemplateOffer => {
    const base = { key: t.key, label: t.label, help: t.help };
    if (t.key === 'criticite') return hasLevels ? { ...base, available: true } : { ...base, available: false, why: 'Écrivez d’abord des niveaux à la page 6.' };
    if (t.key === 'point') return hasPoint ? { ...base, available: true } : { ...base, available: false, why: 'Cochez d’abord une validation à la page 3.' };
    return { ...base, available: false, why: NEEDS_QUESTION };
  });
}

/** Éléments que la règle de la méthode peut viser : les documents et les réunions écrits aux pages 4 et 5. */
export function ruleTargetChoices(a: WizardAnswers): { value: string; label: string }[] {
  const steps = wizardSteps(a);
  // Le même nom à deux étapes : l'étape les distingue.
  const named = (list: WizardItem[], it: WizardItem): string => {
    const label = it.label.trim() || 'sans nom';
    const twin = list.some((x) => x !== it && foldText(x.label.trim()) === foldText(it.label.trim()));
    return twin ? `${label} (${it.step === null ? 'à la fin du projet' : (steps[it.step] ?? 'étape retirée')})` : label;
  };
  return [
    ...a.documents.map((d, i) => ({ value: `deliverable:${i}`, label: `Document : ${named(a.documents, d)}` })),
    ...a.meetings.map((m, i) => ({ value: `meeting:${i}`, label: `Réunion : ${named(a.meetings, m)}` })),
  ];
}

/* ------------------------------------------------------------------------------------------------------------ Contrôle */

/** Ce qui empêche de créer la méthode, avec la page concernée (`path`) ; vide : les réponses sont bonnes. */
export function validateWizard(a: WizardAnswers): Issue[] {
  const issues: Issue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const name = a.name.trim();
  if (name === '') add('name', 'Donnez un nom à votre méthode.');
  else if (name.length > LABEL_MAX) add('name', `Le nom de la méthode compte ${LABEL_MAX} signes au plus.`);
  if (a.appliesTo.trim().length > METHOD_APPLIES_TO_MAX) add('appliesTo', `« À quels projets » compte ${METHOD_APPLIES_TO_MAX} signes au plus.`);

  const steps = wizardSteps(a);
  if (steps.length > WIZARD_MAX_STEPS) add('steps', `${WIZARD_MAX_STEPS} étapes au plus.`);
  const dupStep = firstDuplicate(steps);
  if (dupStep !== null) add('steps', `Deux étapes portent le même nom : « ${dupStep} ».`);
  const longStep = steps.find((s) => s.length > LABEL_MAX);
  if (longStep !== undefined) add('steps', `Un nom d’étape compte ${LABEL_MAX} signes au plus.`);

  for (const [key, label] of Object.entries(a.validations)) {
    const i = Number(key);
    if (!Number.isInteger(i) || i < 0 || i >= steps.length) add('validations', 'Une validation est rattachée à une étape qui n’existe plus.');
    else if (label.trim() === '') add('validations', `Donnez un nom au point de validation de l’étape « ${steps[i]} ».`);
    else if (label.trim().length > LABEL_MAX) add('validations', `Un nom de point de validation compte ${LABEL_MAX} signes au plus.`);
  }

  const items = (list: WizardItem[], path: 'documents' | 'meetings', noun: string, nounFeminine: boolean) => {
    for (const it of list) {
      const label = it.label.trim();
      if (label === '') add(path, `Donnez un nom à chaque ${noun}.`);
      else if (label.length > LABEL_MAX) add(path, `Un nom de ${noun} compte ${LABEL_MAX} signes au plus.`);
      else if (it.step !== null && (!Number.isInteger(it.step) || it.step < 0 || it.step >= steps.length)) {
        add(path, `${nounFeminine ? 'La' : 'Le'} ${noun} « ${label} » est rattaché${nounFeminine ? 'e' : ''} à une étape qui n’existe plus.`);
      }
    }
  };
  // Deux éléments du même nom dans la même étape (D-877) ; à deux étapes différentes, l'étape les distingue.
  const twins = (list: WizardItem[], path: 'documents' | 'meetings', two: string) => {
    for (const step of new Set(list.map((it) => it.step))) {
      const dup = firstDuplicate(list.filter((it) => it.step === step).map((it) => it.label.trim()).filter((l) => l !== ''));
      if (dup !== null) add(path, `${two} portent le même nom ${step === null ? 'à la fin du projet' : 'dans la même étape'} : « ${dup} ».`);
    }
  };
  twins(a.documents, 'documents', 'Deux documents attendus');
  twins(a.meetings, 'meetings', 'Deux réunions attendues');
  items(a.documents, 'documents', 'document attendu', false);
  items(a.meetings, 'meetings', 'réunion attendue', true);

  const levels = wizardLevels(a);
  if (levels.length === 1) add('levels', 'Écrivez au moins deux niveaux, ou aucun.');
  const dupLevel = firstDuplicate(levels);
  if (dupLevel !== null) add('levels', `Deux niveaux portent le même nom : « ${dupLevel} ».`);
  if (levels.some((l) => l.length > LABEL_MAX)) add('levels', `Un nom de niveau compte ${LABEL_MAX} signes au plus.`);

  const offers = availableRuleTemplates(a);
  const targets = new Set(ruleTargetChoices(a).map((t) => t.value));
  const chosen = new Set<string>();
  for (const r of a.rules) {
    const offer = offers.find((o) => o.key === r.template);
    if (!offer) {
      add('rules', 'Ce modèle de règle de la méthode n’existe pas.');
      continue;
    }
    if (!offer.available) add('rules', `Le modèle « ${offer.label} » n’est pas offert : ${offer.why ?? ''}`.trim());
    if (chosen.has(r.template)) add('rules', `Le modèle « ${offer.label} » est choisi deux fois.`);
    chosen.add(r.template);
    if (!targets.has(r.target)) add('rules', `Choisissez l’élément visé par le modèle « ${offer.label} ».`);
  }
  return issues;
}

/* ---------------------------------------------------------------------------------------------------------- Construction */

const must = <T extends object>(r: T | { refused: string }): T => {
  if ('refused' in r) throw new Error(r.refused);
  return r;
};

/**
 * Définition de méthode rendue par les réponses (clé et version provisoires ; l'écran impose les siennes). Les réponses sont
 * supposées valides (`validateWizard`). Rien n'est publié : le résultat n'est qu'une définition.
 */
export function buildWizardDefinition(a: WizardAnswers): MethodDefinition {
  const steps = wizardSteps(a);
  const follows = (key: WizardFollow) => a.follows.includes(key);
  const genres: GuidedGenre[] = [
    'action',
    ...(follows('decision') ? (['decision'] as const) : []),
    ...(follows('reunion') || a.meetings.length > 0 ? (['reunion'] as const) : []),
    ...(follows('document') || a.documents.length > 0 ? (['document'] as const) : []),
    ...(follows('risque') ? (['risque'] as const) : []),
  ];
  let def = buildGuidedDraft({ ...emptyAnswers(), name: a.name.trim(), genres, views: ['list', 'kanban'] });

  if (follows('budget')) def = startFromRecommended(def, 'finance');

  for (const label of steps) def = addStep(def, label);
  const stepKey = (i: number | null): string | null => (i === null ? null : (def.phases[i]?.key ?? null));

  // Page 3 : un point de validation « obligatoire » par étape cochée.
  const pointOf = new Map<number, string>();
  for (const key of Object.keys(a.validations).map(Number).sort((x, y) => x - y)) {
    const phaseKey = stepKey(key);
    if (phaseKey === null) continue;
    const added = must(addPoint(def, phaseKey));
    const label = a.validations[key]!.trim();
    def = { ...added.def, phases: added.def.phases.map((p) => (p.key === phaseKey ? { ...p, points: (p.points ?? []).map((pt) => (pt.id === added.pointId ? { ...pt, label } : pt)) } : p)) };
    pointOf.set(key, added.pointId);
  }

  // Page 4 : documents attendus.
  for (const d of a.documents) {
    const added = must(addDeliverable(def, stepKey(d.step)));
    const point = d.step === null ? undefined : pointOf.get(d.step);
    def = must(updateDeliverable(added.def, added.deliverableId, { label: d.label.trim(), obligation: d.required ? 'required' : 'optional', ...(point ? { point } : {}) })).def;
  }
  // Page 5 : réunions attendues.
  for (const m of a.meetings) {
    const added = must(addMeeting(def, stepKey(m.step)));
    const point = m.step === null ? undefined : pointOf.get(m.step);
    def = must(updateMeeting(added.def, added.meetingId, { label: m.label.trim(), obligation: m.required ? 'required' : 'optional', ...(point ? { point } : {}) })).def;
  }

  // Page 6 : niveaux de criticité = une question « Criticité » en liste, désignée comme criticité (SM-15).
  const levels = wizardLevels(a);
  if (levels.length >= 2) {
    const optionKeys: string[] = [];
    const options = levels.map((label) => {
      const key = uniqueKey(label, optionKeys);
      optionKeys.push(key);
      return { key, label };
    });
    // SD-12 : lue par une règle, la question est obligatoire ; sans réponse, la règle ne jouerait jamais.
    const asked = a.rules.some((r) => r.template === 'criticite');
    const field: FieldDef = { key: uniqueKey('Criticité', def.projectFields.map((f) => f.key)), label: 'Criticité', type: 'enum', options, ...(asked ? { required: true } : {}) };
    def = setCriticality({ ...def, projectFields: [...def.projectFields, field] }, field.key);
  }

  // Page 7 : règles de la méthode tirées des modèles ; l'élément visé et l'effet sont ceux de la personne.
  for (const r of a.rules) {
    const [kind, position] = r.target.split(':') as ['deliverable' | 'meeting', string];
    const element = kind === 'deliverable' ? def.deliverables?.[Number(position)] : def.expectedMeetings?.[Number(position)];
    const rule = element ? ruleFromTemplate(def, r.template, 'regle_provisoire', wizardRuleLevel(a, r)) : null;
    if (!element || !rule) throw new Error('Le modèle choisi n’a pas de matière dans la méthode.');
    def = must(addRule(def, rule.label ?? '', { when: rule.when, then: [{ do: r.effect, target: { kind, id: element.id } }] })).def;
  }
  return minimalForm(def);
}
