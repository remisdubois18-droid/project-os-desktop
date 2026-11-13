/**
 * Mots simples des écrans de « Méthodes » (E1-METHODE-GUIDEE, précédent : `mots-modeles.ts` de B2) : texte de publication dit en
 * clair, rappel d'essai, confirmation d'abandon d'un brouillon. Un seul endroit : le catalogue, l'éditeur et l'essai reprennent
 * ces constantes, jamais une copie. Fonctions pures, sans écran. Le glossaire correspondant est `docs/ergonomie/GLOSSAIRE_METHODES.md`.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import { canonicalJson } from '../../../core/domain/canonical';

/** Le texte du dialogue de publication, en trois morceaux pour que « irréversible » reste en gras (et reste dans le texte, 14 essais le cherchent). */
export const PUBLISH_PARTS = {
  before: 'La publication est ',
  strong: 'irréversible',
  after:
    '. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.',
} as const;
export const PUBLISH_TEXT = `${PUBLISH_PARTS.before}${PUBLISH_PARTS.strong}${PUBLISH_PARTS.after}`;

export const NO_TRIAL_REMINDER = 'Vous n’avez pas encore essayé cette méthode telle qu’elle est maintenant.';
export const TRY_FIRST_LABEL = 'Essayer d’abord';
export const TRY_LABEL = 'Essayer ma méthode';

/** Message d'un refus de publier : publier est réservé aux administrateurs. */
export const PUBLISH_FORBIDDEN = 'Publier est réservé aux administrateurs : demandez à un administrateur de publier cette version.';
export function publishErrorMessage(e: { code: string; message: string }): string {
  return e.code === 'FORBIDDEN' ? PUBLISH_FORBIDDEN : e.message;
}

/** Marque d'une définition essayée : sa forme canonique, comparée à celle de la définition à publier. */
export function triedMark(def: MethodDefinition): string {
  return canonicalJson(def);
}

/**
 * Le rappel d'essai est rattaché à la définition essayée, pas à la session de l'éditeur : il reste tant que la forme canonique de
 * la définition à publier n'est pas celle de la dernière définition ouverte dans l'essai (`null` : aucun essai). Une modification
 * faite après l'essai le rappelle. Jamais bloquant.
 */
export function needsTrialReminder(def: MethodDefinition, lastTried: string | null): boolean {
  return lastTried === null || triedMark(def) !== lastTried;
}

/**
 * Archivage d'un brouillon (SM-11, ARB-I-06) : un seul libellé dans l'éditeur et l'essai, un seul geste dans le catalogue, une seule
 * confirmation. Les noms exportés gardent leur forme historique (`ABANDON_*`, lus par l'essai) ; rien n'est effacé, le brouillon se restaure.
 */
export const ABANDON_LABEL = 'Archiver ce brouillon…';
export const ABANDON_CATALOG_LABEL = 'Archiver';
export const abandonCatalogName = (name: string, version: string): string => `Archiver le brouillon « ${name} » v${version}`;
export const abandonConfirm = (name: string, version: string): string =>
  `Archiver le brouillon « ${name} » v${version} ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.`;

/** Note de version (E11, facultative) posée à la publication. */
export const RELEASE_NOTE_LABEL = 'Note de version (facultatif)';

/**
 * Mots simples des écrans existants de « Méthodes » (étape 5) : ceux qui reviennent à plusieurs endroits. Les autres textes sont
 * réécrits à leur source. La liste est celle de `docs/ergonomie/GLOSSAIRE_METHODES.md` et des mots validés d'A1.
 */
export const MOTS = {
  steps: 'Statuts',
  elementTypes: 'Types d’éléments',
  shortName: 'Nom court',
  shortNameStable: 'Nom court, ne change pas',
  methodShortName: 'Nom court de la méthode',
  methodShortNameHint: 'Sert à reconnaître la méthode quand vous l’échangez.',
  versionNumber: 'Numéro de version',
  versionNumberHint: 'Par exemple 1.0.0.',
  exception: 'exception justifiée',
  value: 'valeur',
} as const;

/**
 * L’assistant nomme ses suites de statuts « Statuts : Actions » ; un écran qui écrit « Statuts » devant le nom (ou après
 * « Statuts : ») retire ce préfixe pour ne pas le répéter. Un nom sans ce préfixe reste tel quel.
 */
export function statutsSansPrefixe(label: string): string {
  return label.startsWith('Statuts : ') && label.length > 'Statuts : '.length ? label.slice('Statuts : '.length) : label;
}

/**
 * Mots de la frise des étapes (SM-09, §16 et §17 ; textes d'E05 à E07). Une « étape » est une `phase` du contrat (SM-27 : « Étape »
 * partout à l'écran, jamais « Phase » ; les états d'une carte s'appellent « Statuts », voir `MOTS.steps`).
 */
export const FRISE = {
  title: 'Frise des étapes',
  announcementLabel: 'Annonce de la frise',
  empty: 'Aucune étape.',
  emptyEditable: 'Aucune étape : ajoutez la première.',
  add: 'Ajouter une étape',
  earlier: 'Déplacer l’étape plus tôt',
  later: 'Déplacer l’étape plus tard',
  duplicate: 'Dupliquer l’étape',
  remove: 'Retirer l’étape…',
  confirmRemove: 'Retirer l’étape',
  cancel: 'Annuler',
  undoRemove: 'Annuler le retrait',
  stepName: 'Nom de l’étape',
  moreOptions: 'Plus d’options',
  detailedSettings: 'Réglages détaillés',
  openSettings: 'Ouvrir les réglages de l’étape',
} as const;
