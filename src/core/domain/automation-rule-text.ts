/**
 * Mots des règles automatiques (T12a, UC-37) : phrases « Quand… alors… » et listes fermées des résumés du Journal et des raisons de saut.
 * **Aucun résumé du Journal ne contient de titre, de nom (carte, colonne, étiquette, règle) ni de nombre** (leçon 1 : le résumé est cité par
 * le portefeuille et l'historique à des comptes qui ne lisent pas l'objet). Le nom d'une colonne ou d'une étiquette ne paraît que dans la
 * phrase de la règle, lue dans la fenêtre « Règles automatiques » par qui lit les règles. Les noms passent par la coupe du noyau
 * (`cutColumnName`) — jamais un second découpage.
 * Mots simples : pas « déclencheur », « événement », « workflow ».
 */
import { cutColumnName } from './board';
import type { RuleAction, RuleCondition, RuleSpec, RuleTrigger, SkipReason } from './automation-rules';

/** Résumés du Journal : liste fermée de phrases fixes. */
export const RULE_SUMMARY = {
  created: 'Règle automatique créée',
  changed: 'Règle automatique modifiée',
  enabled: 'Règle automatique activée',
  disabled: 'Règle automatique désactivée',
  archived: 'Règle automatique mise de côté',
  restored: 'Règle automatique remise en service',
  fired: 'Une règle automatique a agi sur cette carte',
  /** Ligne de la règle (lue par qui lit le projet entier) : le nom de la règle est dans la clé lisible `Règle` de `data`. */
  applied: 'Une règle automatique a été appliquée',
  skippedRule: 'Une règle automatique n’a pas pu être appliquée',
  cap: 'Plafond de règles atteint',
  capSet: 'Plafond des règles réglé',
} as const;

/** Raisons de saut : liste fermée. */
export const SKIP_TEXT: Record<SkipReason, string> = {
  rights: 'vos droits ne le permettent pas',
  cardGone: 'la carte n’existe plus',
  columnGone: 'la colonne n’existe plus',
  labelGone: 'l’étiquette n’existe plus',
  steps: 'la carte a des statuts',
  cap: 'le plafond est atteint',
  lent: 'le projet est prêté (confirmez d’abord)',
};

export const skippedSummary = (reason: SkipReason): string => `Une règle automatique n’a pas pu agir : ${SKIP_TEXT[reason]}`;

/** Phrase unique affichée (et écrite une fois par heure au Journal) quand le plafond coupe les règles. */
export const CAP_SENTENCE = 'Plafond de règles atteint : les règles reprennent dans l’heure qui suit.';

/** Noms connus du projet, fournis par l'appelant (jamais lus ici). `null` : introuvable. */
export interface NameLookup {
  column(id: string): string | null;
  label(id: string): string | null;
}

const q = (name: string | null, fallback: string): string => (name === null ? fallback : `« ${cutColumnName(name)} »`);
const col = (n: NameLookup, id: string): string => q(n.column(id), 'une colonne disparue');
const lab = (n: NameLookup, id: string): string => q(n.label(id), 'une étiquette disparue');

export function triggerText(t: RuleTrigger, n: NameLookup): string {
  switch (t.kind) {
    case 'arrives':
      return `une carte arrive dans ${col(n, t.column)}`;
    case 'labelAdded':
      return `l’étiquette ${lab(n, t.label)} est posée sur une carte`;
    case 'done':
      return 'une carte est cochée « Terminé »';
    case 'dueIn':
      return `l’échéance d’une carte est dans ${t.days} jour${t.days > 1 ? 's' : ''} de travail ou moins`;
    case 'dueToday':
      return 'l’échéance d’une carte est aujourd’hui';
    case 'overdue':
      return 'l’échéance d’une carte est dépassée';
  }
}

export function conditionText(c: RuleCondition, n: NameLookup): string {
  switch (c.kind) {
    case 'column':
      return c.is ? `elle est dans ${col(n, c.column)}` : `elle n’est pas dans ${col(n, c.column)}`;
    case 'label':
      return c.has ? `elle a l’étiquette ${lab(n, c.label)}` : `elle n’a pas l’étiquette ${lab(n, c.label)}`;
    case 'notDone':
      return 'elle n’est pas terminée';
  }
}

export function actionText(a: RuleAction, n: NameLookup): string {
  switch (a.kind) {
    case 'move':
      return `la ranger dans ${col(n, a.column)}`;
    case 'label':
      return a.mode === 'add' ? `poser l’étiquette ${lab(n, a.label)}` : `enlever l’étiquette ${lab(n, a.label)}`;
    case 'done':
      return a.done ? 'la cocher « Terminé »' : 'la décocher « Terminé »';
    case 'comment':
      return 'ajouter un commentaire';
    case 'archive':
      return 'l’archiver';
  }
}

const join = (parts: readonly string[]): string => (parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} puis ${parts[parts.length - 1]}`);

/** « Quand une carte arrive dans « À faire », seulement si elle n’a pas l’étiquette « Urgent », alors la ranger dans « Fait » ». */
export function ruleSentence(spec: RuleSpec, n: NameLookup): string {
  const only = spec.only.length > 0 ? `, seulement si ${join(spec.only.map((c) => conditionText(c, n)))}` : '';
  return `Quand ${triggerText(spec.when, n)}${only}, alors ${join(spec.then.map((a) => actionText(a, n)))}`;
}

/** Les choix de l'éditeur, en mots simples. */
export const WHEN_CHOICES = [
  { kind: 'arrives', label: 'Une carte arrive dans une colonne' },
  { kind: 'labelAdded', label: 'Une étiquette est posée sur une carte' },
  { kind: 'done', label: 'Une carte est cochée « Terminé »' },
  { kind: 'dueIn', label: 'L’échéance d’une carte est dans N jours de travail ou moins' },
  { kind: 'dueToday', label: 'L’échéance d’une carte est aujourd’hui' },
  { kind: 'overdue', label: 'L’échéance d’une carte est dépassée' },
] as const;
export const ONLY_CHOICES = [
  { kind: 'column-is', label: 'La carte est dans la colonne' },
  { kind: 'column-not', label: 'La carte n’est pas dans la colonne' },
  { kind: 'label-has', label: 'La carte a l’étiquette' },
  { kind: 'label-not', label: 'La carte n’a pas l’étiquette' },
  { kind: 'notDone', label: 'La carte n’est pas terminée' },
] as const;
export const THEN_CHOICES = [
  { kind: 'move', label: 'La ranger dans une colonne' },
  { kind: 'label-add', label: 'Poser une étiquette' },
  { kind: 'label-remove', label: 'Enlever une étiquette' },
  { kind: 'done-on', label: 'La cocher « Terminé »' },
  { kind: 'done-off', label: 'La décocher « Terminé »' },
  { kind: 'comment', label: 'Ajouter un commentaire' },
  { kind: 'archive', label: 'L’archiver' },
] as const;
