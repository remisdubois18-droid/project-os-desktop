/**
 * Droits simples, tranche S2a : noyau pur (D-275, D-276 ; conception `docs/conception/droits-simples-2026-12-01.md`
 * § 2.1 à 2.6). Trois droits — Lecture, Modification, Suppression ; la Lecture porte sur le projet entier ; Modification et
 * Suppression se donnent rubrique par rubrique ; un profil est un réglage nommé (contrat : `AccessProfile`).
 *
 * Ce fichier dit ce que les neuf rubriques **veulent dire** (libellés, lignes de G0 regroupées, place de chaque capacité du
 * catalogue), nomme les méthodes qui demandent la Suppression, et calcule les permissions d'un profil. Logique pure :
 * **rien n'est branché** au service, à l'écran ni à la synchronisation (tranches S3a et suivantes). Le classement des
 * méthodes est celui de G1a (`GRID_CAPABILITY_PLACES`, `domains.ts`), lu et jamais modifié : la procédure G1a-D1 (toute
 * méthode nouvelle reçoit sa place) protège donc aussi les rubriques.
 *
 * Règle de prudence (D-267) : ce que la conception ne tranche pas n'est accordé par aucun profil (`a-confirmer`).
 */
import type { AccessGridLineKey, AccessRight, AccessRubricKey } from '../contracts/api/access';
import { ACCESS_RUBRICS } from '../contracts/api/access';
import type { CapabilityPrecision } from './catalog';
import { GRID_OWN_TIME_WRITES, gridLineOfTraits, gridPlaceOf, parseGridPlace } from './domains';
import { gridTargetTyping } from './grid';

/* ------------------------------------------------------------------------------------------------ Point 1 : rubriques */

/** Mots montrés à l'écran pour les trois droits (D-275). */
export const PROFILE_RIGHT_LABELS: Readonly<Record<AccessRight, string>> = { read: 'Lecture', edit: 'Modification', delete: 'Suppression' };

export interface ProfileRubricLabel {
  label: string;
  /** Ce qu'il y a dedans, en une phrase montrée sous le libellé (conception § 0). */
  summary: string;
}

export const PROFILE_RUBRIC_LABELS: Readonly<Record<AccessRubricKey, ProfileRubricLabel>> = {
  pilotage: { label: 'Projet et étapes', summary: 'La fiche du projet, les étapes et les jalons, la météo, les sondages, les colonnes du tableau.' },
  taches: { label: 'Tâches', summary: 'Les tâches et les actions.' },
  risques: { label: 'Risques', summary: 'Les risques.' },
  decisions: { label: 'Décisions', summary: 'Les décisions et les demandes de changement.' },
  budget: { label: 'Budget', summary: 'Les lignes du budget et les achats.' },
  temps: { label: 'Temps', summary: 'Les heures des autres, les affectations, le visa des heures.' },
  reunions: { label: 'Réunions', summary: 'Les réunions, leurs comptes rendus, leurs enregistrements.' },
  documents: { label: 'Documents', summary: 'Les documents, les livrables, le visa d’un document.' },
  autres: { label: 'Autres éléments', summary: 'Ce que votre méthode ajoute et qui n’entre dans aucune autre rubrique.' },
};

/**
 * Lignes de G0 regroupées (§ 2.1). Trois lignes n'ont pas de case : `historique` (une lecture, comprise dans la Lecture),
 * `import` et `ia` (toutes les rubriques d'éléments, ou la rubrique de l'élément : § 2.1 règle 4, § 2.6 i).
 */
export const PROFILE_RUBRIC_OF_GRID_LINE: Readonly<Partial<Record<AccessGridLineKey, AccessRubricKey>>> = {
  projet: 'pilotage',
  phases: 'pilotage',
  actions: 'taches',
  risques: 'risques',
  decisions: 'decisions',
  changements: 'decisions',
  budget: 'budget',
  temps: 'temps',
  reunions: 'reunions',
  enregistrements: 'reunions',
  documents: 'documents',
  livrables: 'documents',
  autres: 'autres',
};

/** Les rubriques d'éléments : les huit sauf Temps (§ 2.1 règle 3). « Toutes les rubriques d'éléments » se juge sur elles. */
export const PROFILE_ELEMENT_RUBRICS: readonly AccessRubricKey[] = ACCESS_RUBRICS.filter((r) => r !== 'temps');

/** Un type, une rubrique : celle de sa ligne G0 (`gridLineOfTraits`, ordre inchangé) ; sans trait connu, « Autres éléments ». */
export function profileRubricOfTraits(traits: readonly string[]): AccessRubricKey {
  return PROFILE_RUBRIC_OF_GRID_LINE[gridLineOfTraits(traits)] ?? 'autres';
}

/**
 * Les neuf gestes sur le **projet entier** (§ 2.2) : propriétaire du projet et administrateur seulement ; aucun profil ne
 * les donne, « Suppression » partout comprise (le geste touche toutes les rubriques à la fois).
 */
export const PROFILE_WHOLE_PROJECT_METHODS = [
  'projects.delete', 'projects.restore', 'projects.archive', 'projects.unarchive', 'projects.close', 'projects.reopen', 'projects.migrate', 'projects.revertMigration',
  'projects.resolveLeftBehind',
] as const;

/** Tenir la liste des personnes sans en retirer personne (§ 2.3) : Modification sur **toutes** les rubriques d'un projet. */
export const PROFILE_PEOPLE_LIST_WRITES = ['people.add', 'people.markDistinct', 'people.merge', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge'] as const;

/**
 * Hors des projets, en Modification (§ 2.3, « Sur tout l'espace ») : méthodes en brouillon, modèles de documents, modèles
 * de tableau, critères et capacités du portefeuille, packs. Ouvertes seulement à un profil qui a **toutes** les rubriques en
 * Modification **sur tout l'espace** ; un profil partiel n'ouvre rien hors des projets. Liste fermée, relue sur les
 * écritures à cible espace du catalogue : une écriture d'espace qui n'y figure pas n'est accordée par aucun profil.
 */
export const PROFILE_WORKSPACE_EDIT_METHODS = [
  'methods.createDraft', 'methods.updateDraft',
  'documents.addFromLibrary', 'documents.associateTemplate', 'documents.copyTemplate', 'documents.dissociateTemplate', 'documents.importTemplate',
  'documents.importTemplateVersion', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'documents.setBindings', 'documents.setDeliverableTemplate',
  'documents.updateTemplate',
  'boardmodel.save',
  'portfolio.saveCriterion', 'portfolio.setCapacity',
  'packs.create', 'packs.import', 'packs.record',
] as const;

/**
 * Hors des projets, cas 20 du § 7.2 (*choix de la coordination, à confirmer*) : archiver, mettre de côté, abandonner ou
 * retirer une chose qui n'appartient à aucun projet demande la **Suppression sur toutes les rubriques sur tout l'espace**,
 * ou l'administrateur. Aucun profil donné sur un seul projet ne les ouvre.
 *
 * Limite écrite : `boardmodel.archive` est « permise à tout compte actif » au catalogue (`anyAccount`) ; `decide`
 * l'accorde donc quoi que calcule un profil. La garde est à poser en S3a (au service, ou par un passage sur le catalogue).
 */
export const PROFILE_OUTSIDE_PROJECT_DELETE_METHODS = ['methods.archiveDraft', 'boardmodel.archive', 'portfolio.archiveCriterion', 'documents.discardTemplateDraft', 'people.remove'] as const;

/**
 * Sœurs du cas 20, trouvées à la relecture du catalogue (*choix à confirmer par la coordination*, au plus prudent) :
 * `methods.deleteDraft` est l'ancien nom de `methods.archiveDraft` (« Archiver un brouillon de méthode (ancien appel) ») ;
 * `methods.restoreDraft` et `boardmodel.restore` font revenir ce qui est archivé (même main qu'archiver, § 2.2).
 * `boardmodel.restore` a la même limite que `boardmodel.archive` (`anyAccount`).
 */
export const PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS = ['methods.deleteDraft', 'methods.restoreDraft', 'boardmodel.restore'] as const;

/**
 * Lectures de l'assistant qui ne sont pas des aperçus : historique des demandes et des questions, liste des champs remplis,
 * réglage des données envoyées à l'IA. Retirées de la Lecture (cas 1 du § 7.2). La conception ne dit pas qu'une Modification
 * les rend (§ 2.6 i ne nomme que les demandes « et leurs aperçus ») : aucun profil ne les donne — *choix à confirmer par la
 * coordination*.
 */
export const PROFILE_ASSISTANT_HISTORY_READS = ['providers.runs', 'providers.askRuns', 'assistantFill.marks', 'assistantSettings.dataClasses'] as const;

/** Aperçus de l'assistant (§ 2.6 i) : accordés avec l'écriture qu'ils préparent, jamais avec la Lecture seule. */
const ASSISTANT_PROJECT_PREVIEWS: ReadonlySet<string> = new Set(['providers.preview', 'providers.askPreview']);
const ASSISTANT_ELEMENT_PREVIEWS: ReadonlySet<string> = new Set(['assistantFill.preview']);
/** Les quatre lectures des fournisseurs que l'Observateur garde (`presets.ts`) : elles restent dans la Lecture. */
const PROVIDER_READS_KEPT: ReadonlySet<string> = new Set(['providers.catalog', 'providers.list', 'providers.get', 'providers.localEngine']);

const WHOLE_PROJECT: ReadonlySet<string> = new Set(PROFILE_WHOLE_PROJECT_METHODS);
const OWN_TIME: ReadonlySet<string> = new Set(GRID_OWN_TIME_WRITES);
const PEOPLE_LIST_WRITES: ReadonlySet<string> = new Set(PROFILE_PEOPLE_LIST_WRITES);
const ASSISTANT_HISTORY: ReadonlySet<string> = new Set(PROFILE_ASSISTANT_HISTORY_READS);
const WORKSPACE_METHODS: ReadonlySet<string> = new Set([...PROFILE_WORKSPACE_EDIT_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]);

/** Pourquoi une capacité n'est donnée par aucun profil. */
export type ProfileOutsideReason =
  /** Méthode d'administration (dont la liste des accès d'un projet, les comptes, les profils). */
  | 'administration'
  /** Toujours permise : aucun profil n'y change rien. */
  | 'toujours-permise'
  /** Permise à tout compte actif par le catalogue (`anyAccount`) : aucun profil n'y change rien. */
  | 'tout-compte'
  /** Geste sur le projet entier : propriétaire du projet et administrateur seulement. */
  | 'projet-entier'
  /** Non tranché par la conception : refusé, choix à confirmer par la coordination. */
  | 'a-confirmer';

/**
 * Place d'une capacité dans les droits simples :
 * - `read` : comprise dans la Lecture du projet (ce que lit l'Observateur d'aujourd'hui) ;
 * - `people-names` : lire la liste des personnes — dès qu'une rubrique d'éléments est en Modification (§ 2.3) ;
 * - `rubric` : méthode de module d'une rubrique (`line` : sa ligne G0, qui dit comment sa cible se compile) ;
 * - `element` : geste sur un élément — le droit est exigé sur la rubrique du type de l'élément (§ 2.1 règle 2) ;
 * - `all-elements` : geste qui peut toucher n'importe quel élément — le droit est exigé sur **toutes** les rubriques
 *   d'éléments (§ 2.1 règles 3 et 4, § 2.6) ;
 * - `own-time` : ses propres heures — dès qu'une rubrique est en Modification sur le projet (§ 2.3) ;
 * - `people-list` : tenir la liste des personnes — Modification sur toutes les rubriques d'un projet (§ 2.3) ;
 * - `workspace` : hors des projets — toutes les rubriques sur tout l'espace (§ 2.3 ; cas 20) ;
 * - `outside` : hors rubriques, donnée par aucun profil ;
 * - `unclassified` : écriture sans place dans G1a — accordée par aucun profil ; l'essai d'exhaustivité la nomme.
 *
 * Le droit exigé (Modification ou Suppression) est dit à part par `profileRightOf`.
 */
export type ProfilePlace =
  | { kind: 'read' }
  | { kind: 'people-names' }
  | { kind: 'rubric'; rubric: AccessRubricKey; line: AccessGridLineKey }
  | { kind: 'element' }
  | { kind: 'all-elements' }
  | { kind: 'own-time' }
  | { kind: 'people-list' }
  | { kind: 'workspace' }
  | { kind: 'outside'; reason: ProfileOutsideReason }
  | { kind: 'unclassified' };

type PlacedPrecision = Pick<CapabilityPrecision, 'nature' | 'group' | 'target' | 'always' | 'anyScope' | 'anyAccount'>;

const A_CONFIRMER: ProfilePlace = { kind: 'outside', reason: 'a-confirmer' };

/**
 * Place d'une capacité. `precision` : sa précision au catalogue ; `undefined` (méthode inconnue ou sous la règle par
 * défaut) : hors rubriques.
 */
export function profilePlaceOf(method: string, precision: PlacedPrecision | undefined): ProfilePlace {
  if (!precision || precision.group === 'default') return A_CONFIRMER;
  if (precision.always !== undefined) return { kind: 'outside', reason: 'toujours-permise' };
  if (precision.nature === 'admin') return { kind: 'outside', reason: 'administration' };
  if (WHOLE_PROJECT.has(method)) return { kind: 'outside', reason: 'projet-entier' };
  if (method === 'people.list') return { kind: 'people-names' };
  if (OWN_TIME.has(method)) return { kind: 'own-time' };
  if (PEOPLE_LIST_WRITES.has(method)) return { kind: 'people-list' };
  if (WORKSPACE_METHODS.has(method)) return { kind: 'workspace' };
  if (ASSISTANT_HISTORY.has(method)) return A_CONFIRMER;
  if (ASSISTANT_PROJECT_PREVIEWS.has(method)) return { kind: 'all-elements' };
  if (ASSISTANT_ELEMENT_PREVIEWS.has(method)) return { kind: 'element' };
  if (precision.nature === 'read') {
    // La Lecture est celle de l'Observateur : chaque groupe en lecture, sauf l'assistant, dont quatre lectures restent.
    return precision.group !== 'providers' || PROVIDER_READS_KEPT.has(method) ? { kind: 'read' } : A_CONFIRMER;
  }
  const key = gridPlaceOf(method, precision);
  if (key === undefined) return { kind: 'unclassified' };
  const untyped = gridTargetTyping(precision.target) === 'untyped';
  const place = parseGridPlace(key);
  switch (place.kind) {
    case 'element':
      // Règle 3 : un geste dont la cible ne porte pas de type peut toucher n'importe quel élément.
      return untyped ? { kind: 'all-elements' } : { kind: 'element' };
    case 'links':
      // Règle provisoire du § 2.6 (ii), tant que le service des liens ne juge pas les deux bouts (tranche S5).
      return { kind: 'all-elements' };
    case 'line': {
      // Import et connecteurs (réponse 17) ; assistant sur le projet (§ 2.6 i) — remplir un champ vise un élément.
      if (place.line === 'import') return { kind: 'all-elements' };
      if (place.line === 'ia') return untyped || gridTargetTyping(precision.target) === 'mixed' ? { kind: 'all-elements' } : { kind: 'element' };
      const rubric = PROFILE_RUBRIC_OF_GRID_LINE[place.line];
      return rubric ? { kind: 'rubric', rubric, line: place.line } : A_CONFIRMER;
    }
    case 'outside':
      return precision.anyAccount ? { kind: 'outside', reason: 'tout-compte' } : A_CONFIRMER;
    case 'list':
    case 'socle':
      // Aucune écriture n'y est rangée, hors ses propres heures (traitées plus haut) : une écriture qui y viendrait n'accorde rien.
      return A_CONFIRMER;
  }
}

/* ------------------------------------------------------------------------------------- Point 2 : méthodes de Suppression */

/**
 * Méthodes qui demandent la **Suppression** dans un projet (§ 2.2 ; réponse 3 de D-276 : archiver, et faire revenir ce qui
 * est archivé, c'est la Suppression). Règle : faire disparaître **une chose entière** d'une rubrique demande la Suppression
 * sur cette rubrique ; retirer un détail à l'intérieur d'une chose reste une Modification (`PROFILE_KEPT_EDIT_METHODS`).
 *
 * C'est une **liste du noyau**, pas une quatrième nature : au catalogue ces méthodes restent des écritures (une nature
 * nouvelle changerait le sens des rôles enregistrés sur tous les postes). La rubrique de chacune vient de sa place
 * (`profilePlaceOf`) : un élément, toutes les rubriques d'éléments, « Projet et étapes », Temps, Réunions, Documents.
 */
export const PROFILE_DELETE_METHODS = [
  // Toutes les rubriques d'éléments : supprimer, restaurer depuis la corbeille, un fichier joint qui disparaît, un lien.
  'items.delete', 'items.restore', 'cardfile.remove', 'links.delete',
  // Archiver des cartes ou un modèle de carte, et les faire revenir.
  'board.archiveCards', 'board.archiveColumnCards', 'board.restoreCards', 'board.archiveTemplate', 'board.restoreTemplate',
  // Projet et étapes.
  'report.remove', 'survey.remove', 'survey.removeResponse', 'board.removeColumn', 'label.remove',
  'analysis.archive', 'analysis.restore', 'communications.archive', 'board.archiveColumn', 'board.restoreColumn', 'rule.archive', 'rule.restore',
  'automation.archiveButton', 'automation.archiveRepeat', 'automation.restoreButton', 'automation.restoreRepeat',
  // Temps, Réunions, Documents.
  'timesheets.erasePerson',
  'meetings.removeAttachment',
  'docReview.withdraw', 'documents.setArchived',
  // Imports et connecteurs (sans case) : Suppression sur toutes les rubriques d'éléments.
  'imports.revert', 'connectors.archive',
] as const;

/**
 * Liste fermée « reste une Modification » (§ 2.2, colonne « détail ») : écritures dont le libellé parle de retirer,
 * supprimer, annuler, abandonner ou rétablir, et qui ne font pas disparaître une chose entière — une case, une liste à
 * cocher, son propre commentaire, une étiquette sur une carte, un visa, un point d'ordre du jour, un participant, sa propre
 * capture ou son propre partage (jamais bloqué : protection des personnes), un réglage d'import, une fusion de noms.
 * `assistantFill.fill` y figure pour son libellé (« annulable »).
 */
export const PROFILE_KEPT_EDIT_METHODS = [
  'checklist.remove', 'checklist.removeList', 'comment.remove', 'label.detach', 'automation.markUndone', 'assistantFill.undo', 'assistantFill.fill',
  'timesheets.unapprove',
  'meetings.removeAgendaPoint', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'recordings.abortCapture', 'recordingShares.stop', 'recordingShares.purge',
  'imports.mappings.delete',
  'people.unmerge',
] as const;

const DELETE_METHODS: ReadonlySet<string> = new Set([...PROFILE_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]);

/**
 * Droit qu'une capacité exige **là où elle est placée** : Suppression pour les méthodes des trois listes, Modification
 * sinon. Ne dit rien de la place : une capacité hors rubriques n'est donnée par aucun droit (`profilePlaceOf`).
 */
export function profileRightOf(method: string): Exclude<AccessRight, 'read'> {
  return DELETE_METHODS.has(method) ? 'delete' : 'edit';
}
