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
import type { AccessGridLineKey, AccessPermission, AccessProfile, AccessProfileCellRight, AccessRight, AccessRubricKey, AccessScope } from '../contracts/api/access';
import { ACCESS_PROFILE_FORMAT, ACCESS_PROFILE_VERSION, ACCESS_RUBRICS, accessProfileRight, accessProfileSchema, accessRightAtLeast } from '../contracts/api/access';
import { ACTION_KINDS } from '../domain/automation-rules';
import { STEP_KINDS } from '../domain/automation-steps';
import { roundAmount } from '../finance/format';
import { CAPABILITY_PRECISIONS, type CapabilityPrecision } from './catalog';
import { GRID_ELEMENT_LINES, GRID_LINE_DOMAINS, GRID_OWN_TIME_WRITES, gridLineOfTraits, gridPlaceOf, parseGridPlace } from './domains';
import { gridTargetTyping, type GridTypeDef } from './grid';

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
  documents: { label: 'Documents', summary: 'Les documents et leur visa, les livrables.' },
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

/**
 * Tenir la liste des personnes sans en retirer personne (§ 2.3) : Modification sur **toutes** les rubriques d'un projet.
 * `people.merge` n'y est plus (S2b) : fusionner deux personnes en efface une, c'est le droit de `people.remove`
 * (`PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS`). `people.unmerge` reste ici : défaire une fusion n'efface rien.
 */
export const PROFILE_PEOPLE_LIST_WRITES = ['people.add', 'people.markDistinct', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge'] as const;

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
 *
 * `people.merge` (S2b, décision de la coordination à l'intégration de S2a) : fusionner deux personnes en efface une
 * (`people/service.ts`, `DELETE FROM people`) — même droit que `people.remove`. Les cinq du cas 20 restent ceux du § 2.2.
 */
export const PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS = ['methods.deleteDraft', 'methods.restoreDraft', 'boardmodel.restore', 'people.merge'] as const;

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

/* --------------------------------------------------------------- S2c, point 3 : écritures « à confirmer » après relecture */

/**
 * Écritures que la relecture « corps par corps » (S2c) n'a pas pu ranger avec certitude en Modification ni en Suppression :
 * **aucun profil ne les donne** tant que la coordination n'a pas tranché (règle de prudence, D-267). Méthode et raison.
 * `profilePlaceOf` les rend « hors rubriques, à confirmer », juste après les gestes sur le projet entier.
 *
 * Vide depuis S2c-2a : `survey.answer` et `survey.importResponse`, posées ici par S2c-1 (« remplace sans retour »), ont été
 * rendues à la Modification de « Projet et étapes » par la coordination (D-276), avec `surveyAnswerNeedsDelete` et le droit
 * de `survey.removeResponse` quand elles remplacent (`PROFILE_PARAMETER_DELETE_METHODS`).
 */
export const PROFILE_PENDING_EDIT_METHODS: Readonly<Record<string, string>> = {};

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
  if (Object.hasOwn(PROFILE_PENDING_EDIT_METHODS, method)) return A_CONFIRMER;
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
 *
 * `recordings.recordConsent` et `recordings.recoverCapture` y figurent par décision de la coordination (moment C de S2c-2b,
 * décision 2, D-276 ; choix réversible, à dire au propriétaire avant la publication de S3a) : elles retirent le fichier
 * partiel d'une capture, comme `recordings.abortCapture` — aucun enregistrement n'existe encore, la ligne de capture reste.
 * Refuser un refus ou un retrait d'accord à qui n'a pas la Suppression laisserait une voix captée sans accord.
 */
export const PROFILE_KEPT_EDIT_METHODS = [
  'checklist.remove', 'checklist.removeList', 'comment.remove', 'label.detach', 'automation.markUndone', 'assistantFill.undo', 'assistantFill.fill',
  'timesheets.unapprove',
  'meetings.removeAgendaPoint', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'recordings.abortCapture', 'recordings.recordConsent', 'recordings.recoverCapture', 'recordingShares.stop', 'recordingShares.purge',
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

/* ---------------------------------------------------- S2c, point 4 : liste fermée de ce qui reste une Modification */

/**
 * **Toutes** les écritures du catalogue que la seule Modification ouvre à un profil (S2c, règle commune, point 4), chacune
 * avec le résultat de sa relecture « corps par corps » dans son service : une **raison** écrite (relue : ce qu'elle écrit,
 * et pourquoi ce n'est pas faire disparaître, archiver ni faire revenir une chose entière, § 2.2), ou `null` (**non relue**).
 *
 * Liste fermée : l'essai `equipe-droits-s2c-liste-fermee` la compare à la liste tirée du code. Une écriture ajoutée au
 * catalogue et ouverte par la Modification le fait tomber : elle est relue dans son service (procédure G1a-D1), puis
 * ajoutée ici avec sa raison — ou rangée dans `PROFILE_DELETE_METHODS`. S3a ne part pas tant qu'une ligne vaut `null`.
 *
 * Cette constante ne décide rien : le droit exigé reste dit par `profileRightOf`, la place par `profilePlaceOf`.
 *
 * Chemins des raisons : relatifs à `src/backend/modules/` (dont `core/items.ts`, `core/links.ts`, `core/projects.ts`,
 * `core/proposals.ts`, `core/baselines.ts` : le noyau du backend), sauf `core/surveys/…` et `core/connectors/…`, relatifs à
 * `src/`, et ceux écrits en entier depuis `src/`.
 */
export const PROFILE_EDIT_METHODS: Readonly<Record<string, string | null>> = {
  // Un élément (le droit est exigé sur la rubrique du type de l’élément).
  'assistantFill.fill': 'providers/fill.ts l. 251-327 : écrit un seul champ de l’élément par `items.update` (redécidé) et une marque ; la valeur d’avant reste à l’historique.',
  'assistantFill.undo': 'providers/fill.ts l. 397-410 : remet la valeur d’avant dans le champ par `items.update` et date la marque ; fait revenir une valeur, pas une chose.',
  'automation.setDueRepeat': 'SELON LE PARAMÈTRE (`dueRepeatNeedsDelete`, droit exigé : `items.delete` sur la carte ; demande S2c-1 n° 1), automations/service.ts l. 371-428 : `rule: null` met de côté la série de la carte (l. 381-386) ; une règle donnée sur une série mise de côté la fait revenir (l. 413-417) ; sinon règle une valeur.',
  'board.placeCard': 'boards/service.ts l. 310-333 : pose ou change le rangement de la carte dans une colonne et son rang ; carte archivée ou supprimée refusée à l’origine.',
  'board.saveTemplate': 'boards/templates.ts l. 100-124 : crée toujours un modèle neuf (ses étiquettes, ses cases) ; ne remplace ni ne fait revenir aucun modèle.',
  'board.setDone': 'boards/service.ts l. 450-473 : coche ou décoche la case « Terminé » d’une carte (ligne `board_done`) ; un repère, la carte n’est pas touchée.',
  'cardfile.add': 'cardfiles/service.ts l. 165-240 : ajoute une pièce (fichier posé, ligne `card_files`) ; ne retire que le fichier de l’appel en cours s’il échoue.',
  'checklist.add': 'checklists/service.ts l. 253-281 : ajoute une case (et la liste par défaut si la carte n’en a pas).',
  'checklist.addList': 'checklists/service.ts l. 343-360 : ajoute une liste à cocher à la carte.',
  'checklist.markConverted': 'checklists/service.ts l. 437-455 : note sur la case la carte créée depuis elle ; la carte désignée est lue, jamais écrite.',
  'checklist.move': 'checklists/service.ts l. 322-341 : change la position des cases d’une liste.',
  'checklist.moveList': 'checklists/service.ts l. 387-402 : change la position des listes de la carte.',
  'checklist.remove': 'checklists/service.ts l. 312-320 : efface une case (son texte reste à l’historique) ; une case est un détail de la carte (§ 2.2, déjà tranché).',
  'checklist.removeList': 'checklists/service.ts l. 375-385 : efface une liste à cocher et toutes ses cases (textes gardés à l’historique) ; détail de la carte (§ 2.2, déjà tranché).',
  'checklist.rename': 'checklists/service.ts l. 299-310 : change le texte d’une case.',
  'checklist.renameList': 'checklists/service.ts l. 362-372 : change le titre d’une liste à cocher.',
  'checklist.setDetails': 'checklists/service.ts l. 405-430 : change ou vide le responsable et l’échéance d’une case (vider une valeur, c’est changer).',
  'checklist.toggle': 'checklists/service.ts l. 283-297 : coche ou décoche une case.',
  'comment.add': 'comments/service.ts l. 144-166 : ajoute un commentaire à la carte.',
  'comment.edit': 'comments/service.ts l. 168-186 : change le texte de son propre commentaire ; un commentaire supprimé est refusé, jamais ranimé.',
  'comment.remove': 'comments/service.ts l. 188-202 : date « supprimé » et vide son propre commentaire, réservé à l’auteur (l. 192) ; texte gardé à l’historique (§ 2.2, déjà tranché : son propre commentaire).',
  'items.create': 'core/items.ts l. 215-298 : crée un élément (redécidé sur son type).',
  'items.reorder': 'core/items.ts l. 446-464 : change le rang d’une carte.',
  'items.setParent': 'core/items.ts l. 535-558 : change ou vide le parent de l’élément ; les enfants ne sont pas réécrits.',
  'items.transition': 'core/items.ts l. 373-430 : change l’état de l’élément, jamais `deleted_at` ; pour une réunion close, fait naître un brouillon de compte rendu (meetings/service.ts l. 1398-1473).',
  'items.update': 'core/items.ts l. 304-362 : change le titre, l’étape ou des champs de l’élément ; un champ à `null` est vidé (vider une valeur, c’est changer).',
  'label.attach': 'labels/service.ts l. 165-183 : pose une étiquette sur une carte.',
  'label.detach': 'labels/service.ts l. 185-196 : enlève une étiquette posée sur une carte ; l’étiquette du projet reste (§ 2.2, déjà tranché).',
  'proposals.accept': 'core/proposals.ts l. 498-508 et 572-658 : crée, modifie ou change d’état l’élément visé par `items.*` (redécidé) ; jamais de suppression ; pose un lien `produced_by` vers la source (demande S2c-1 n° 6).',
  'proposals.create': 'core/proposals.ts l. 342-455 : ajoute une proposition en attente ; aucun élément n’est écrit.',
  'proposals.reject': 'core/proposals.ts l. 660-677 : passe la proposition à « rejetée » ; la ligne reste et reste listée.',
  // Toutes les rubriques d’éléments.
  'automation.beginRun': 'automations/service.ts l. 344-368 : ouvre une ligne d’exécution (bouton, échéance, répétition) ; aucune carte n’est écrite.',
  'automation.finishRun': 'automations/service.ts l. 589-638 : note le bilan de l’exécution, avance la série d’échéance sur la carte suivante ; vide le bilan des exécutions anciennes (l. 614-617), la ligne reste.',
  'automation.markUndone': 'automations/service.ts l. 640-681 : marque l’exécution annulée et ramène la série sur la carte d’avant ; ne restaure ni ne supprime aucune carte (§ 2.2, déjà tranché).',
  'board.moveAllCards': 'boards/archive.ts l. 414-447 : range toutes les cartes d’une colonne dans une autre (rangement et rang) ; colonne archivée refusée à l’origine.',
  'board.moveCards': 'boards/archive.ts l. 456-499 : range des cartes choisies, chacune à sa colonne et à son rang ; carte archivée ou supprimée refusée à l’origine, jamais ramenée.',
  'board.sortColumn': 'boards/sort-copy.ts l. 113-154 : change le rang des cartes d’une colonne.',
  'connectors.apply': 'SELON LE PARAMÈTRE (demande S2c-1 n° 2), connectors/service.ts l. 1532-1748 : la décision `delete_item` sur une ligne disparue du fichier met l’élément à la corbeille (l. 1859, `items.delete` redécidé pour le compte, l. 1633) ; sinon crée, modifie, change d’état.',
  'connectors.create': 'connectors/service.ts l. 956-1014 : crée une connexion ; aucun élément n’est écrit.',
  'connectors.m365Agenda': 'connectors/microsoft/service.ts l. 719-798 : écrit le relevé d’agenda (remplace le relevé précédent du même chemin, écrit par Project OS) et crée au premier relevé une connexion d’agenda entrant.',
  'connectors.m365InvitePreview': 'connectors/microsoft/service.ts l. 878-881 : aperçu, n’écrit rien.',
  'connectors.m365InviteSend': 'connectors/microsoft/service.ts l. 888-891 et 902-1000 : envoie l’invitation et garde une trace d’envoi ; aucun élément n’est écrit.',
  'connectors.m365MailPreview': 'connectors/microsoft/service.ts l. 861-864 : aperçu ; n’efface que son dossier de travail temporaire.',
  'connectors.m365MailSend': 'connectors/microsoft/service.ts l. 883-886 et 902-1000 : envoie le courriel et garde une trace d’envoi ; aucun élément n’est écrit.',
  'connectors.run': 'connectors/service.ts l. 748-774 : applique sous la politique de la connexion, choix vides ; suppression d’élément, retrait de ligne et déliaison y sont refusés (core/connectors/policy.ts l. 55, revérifié l. 1617-1618).',
  'connectors.testRemote': 'connectors/service.ts l. 622-640 : interroge le serveur distant, n’écrit rien.',
  'connectors.update': 'connectors/service.ts l. 1016-1113 : change le libellé, le fichier, la configuration ; efface le secret du coffre si le serveur ou l’identifiant change (l. 1107) ; la connexion reste.',
  'imports.apply': 'REJEU, imports/service.ts l. 1371-1374 et 1205-1325 : porte des créations, des modifications et des changements d’état d’éléments, un projet neuf ; jamais d’effacement ni d’archivage.',
  'imports.execute': 'imports/service.ts l. 1000-1059 : copie le fichier source, puis crée, modifie ou change d’état des éléments (redécidé) ; ne retire que le dossier du lot de l’appel s’il échoue (l. 1055).',
  'imports.mappings.delete': 'imports/mappings.ts l. 104-120 : efface une correspondance d’import enregistrée ; un réglage d’import (§ 2.2, déjà tranché).',
  'imports.mappings.save': 'imports/mappings.ts l. 67-102 : enregistre une correspondance, ou remplace le contenu de celle du même nom (l. 79-85) ; un réglage d’import, comme `imports.mappings.delete`.',
  'imports.recordDocuments': 'imports/service.ts l. 1716-1786 : écrit le compte rendu d’un lot de documents ; aucun élément n’est créé, modifié ni supprimé.',
  'label.create': 'labels/service.ts l. 98-121 : crée une étiquette du projet.',
  'label.setOnCards': 'labels/service.ts l. 204-242 : pose ou enlève une étiquette sur des cartes choisies (redécidé carte par carte, l. 216-222) ; l’étiquette du projet et les cartes restent.',
  'links.create': 'core/links.ts l. 165-249 : pose un lien ; au rejeu seulement, la même paire posée sur deux postes converge vers un seul lien (l. 202-228), l’autre gardé en réserve.',
  'links.update': 'core/links.ts l. 397-432 : change le type ou le décalage d’une dépendance.',
  'providers.ask': 'providers/ask-service.ts l. 186-352 : envoie la question, garde la trace et la réponse ; n’efface que la réponse du même appel si sa trace échoue (l. 339).',
  'providers.run': 'providers/service.ts l. 931-1175 : envoie la demande, garde la trace, crée des propositions en attente ou des citations ; aucun élément n’est écrit.',
  'recordingShares.publishProposals': 'recordings/shares.ts l. 913-970 : crée les propositions des brouillons extraits et note l’extraction publiée ; rien n’est remplacé.',
  'recordings.extractActions': 'recordings/service.ts l. 1600-1643 : appelle `providers.run`, puis garde l’extraction ; aucun élément n’est écrit.',
  'rule.begin': 'rules/service.ts l. 281-301 : ouvre une ligne d’exécution de règle.',
  'rule.claimFired': 'rules/service.ts l. 365-401 : pose la marque « règle déjà partie » pour une carte et une échéance.',
  'rule.finish': 'rules/service.ts l. 304-318 : note l’issue d’une exécution de règle.',
  'rule.skip': 'rules/service.ts l. 324-345 : note qu’une règle n’a pas pu agir.',
  // Projet et étapes.
  'analysis.create': 'analyses/service.ts l. 167-193 : crée une analyse du projet.',
  'analysis.update': 'analyses/service.ts l. 195-230 : change le titre et le contenu d’une analyse ; l’analyse reste, ni archivée ni ramenée.',
  'automation.saveButton': 'automations/service.ts l. 276-307 : crée un bouton ou change son nom et ses étapes ; ne touche pas `archived_at` (étapes qui archivent : `ruleActionsNeedDelete`).',
  'automation.saveRepeat': 'automations/service.ts l. 479-524 : crée une carte qui se répète ou change ses réglages, pause comprise ; ne touche pas `archived_at`.',
  'automation.setPaused': 'automations/service.ts l. 323-342 : met en pause ou reprend un bouton, ou les automatisations du projet (règles comprises) ; rien ne quitte les listes.',
  'baselines.apply': 'REJEU, core/baselines.ts l. 174-193 : ajoute une référence reçue ; table en ajout seul, rien n’est effacé.',
  'baselines.capture': 'core/baselines.ts l. 116-147 : ajoute une référence (cliché des éléments, des jalons, du budget) ; rien n’est remplacé.',
  'board.copyColumn': 'boards/sort-copy.ts l. 161-191 : crée une colonne (nom, rang, limite) ; aucune carte n’est copiée.',
  'board.createColumn': 'boards/service.ts l. 195-197 : crée une colonne.',
  'board.createColumns': 'boards/service.ts l. 200-224 : crée plusieurs colonnes.',
  'board.resetDisplay': 'boards/service.ts l. 371-379 : refusée à l’origine ; au rejeu d’un poste ancien, efface des réglages d’affichage sans effet depuis le tableau libre.',
  'board.setDisplay': 'boards/service.ts l. 337-368 : refusée à l’origine ; au rejeu d’un poste ancien, garde un réglage d’affichage sans effet.',
  'board.setIntakeColumn': 'boards/archive.ts l. 307-348 : choisit la colonne des cartes nouvelles et range les cartes sans colonne dans l’ancienne (redécidé carte par carte, l. 336).',
  'board.setLimit': 'boards/service.ts l. 389-427 : règle ou retire la limite de cartes d’une colonne ; une limite est un détail.',
  'board.setStatusChoice': 'boards/status-choice.ts l. 63-84 : règle le choix du projet « déplacer une carte change son statut » (une valeur, l’ancienne reste à l’historique) ; aucun élément n’est écrit.',
  'board.updateColumn': 'boards/service.ts l. 226-246 : renomme ou déplace une colonne.',
  'communications.copyStandard': 'communications/service.ts l. 93-97 : crée une communication depuis un standard ; chaque appel ajoute une ligne.',
  'communications.create': 'communications/service.ts l. 63-91 : crée une communication du projet.',
  'communications.update': 'communications/service.ts l. 99-130 : change le titre, l’objet, le corps d’une communication ; avant et après gardés à l’historique.',
  'label.update': 'labels/service.ts l. 123-144 : renomme ou recolore une étiquette du projet ; ses poses restent.',
  'mailsend.setProjectPhrase': 'mailsend/service.ts l. 51-99 : règle ou vide la phrase d’envoi du projet (vider une valeur, c’est changer) ; l’ancienne reste à l’historique.',
  'phases.assignRole': 'noyau des jalons, l. 637-896 : attribue un rôle de projet à une personne, ou le lui retire (`person: null`), et l’absence datée du titulaire (j4a, mandat D-288), dont le titulaire et les délégataires sont calculés par le noyau au poste d’origine (jalons-suites) ; une part d’affectation, un détail.',
  'phases.decide': 'noyau des jalons, l. 570-656 : ajoute une décision de jalon et fait avancer les étapes ; table des décisions en ajout seul, aucune étape rouverte.',
  'phases.plan': 'noyau des jalons, l. 488-522 : pose ou vide la date prévue d’un jalon.',
  'projects.update': 'core/projects.ts l. 368-417 : change le nom, le code, la description, les champs du projet ; n’écrit ni `deleted_at` ni l’état du projet.',
  'report.create': 'reports/service.ts l. 462-489 : ajoute un point d’avancement.',
  'report.record': 'REJEU, reports/service.ts l. 519-559 : ajoute le point d’avancement reçu ; rien n’est effacé.',
  'report.update': 'reports/service.ts l. 562-595 : change la météo et sa note d’un point d’avancement, et ses choix du diaporama gardés (refusés à un compte qui ne lit pas tout le projet et ses totaux du budget) ; le cliché n’est pas touché.',
  'rule.create': 'rules/service.ts l. 188-214 : crée une règle (actions qui archivent : `ruleActionsNeedDelete`).',
  'rule.setCap': 'rules/service.ts l. 259-274 : règle le plafond d’actions de règles par heure.',
  'rule.update': 'rules/service.ts l. 216-242 : change le nom ou les actions d’une règle, l’active ou la désactive ; elle reste dans la liste, `archived_at` n’est pas touché.',
  'survey.answer': 'SELON LE PARAMÈTRE (`surveyAnswerNeedsDelete`, droit exigé : `survey.removeResponse` ; demande S2c-1 n° 5), surveys/service.ts l. 791-822 : pose une réponse nominative en entier ; `onDuplicate: replace` efface sans retour les réponses du même nom (l. 809) ; sinon ajoute une réponse (`keep` : garde les deux).',
  'survey.castBallot': 'surveys/service.ts l. 901-912 : dépose un bulletin anonyme, le compteur monte de un.',
  'survey.checkUrn': 'surveys/service.ts l. 891-894 : vérifie que l’urne peut s’ouvrir sur ce poste ; n’écrit rien.',
  'survey.close': 'surveys/service.ts l. 655-748 : clôt le sondage et fige la synthèse ; les bulletins bruts, jamais listés un à un, partent avec la clôture (l. 750-759) ; les réponses nominatives restent (demande S2c-1 n° 4).',
  'survey.copy': 'surveys/service.ts l. 530-544 : crée un sondage en brouillon depuis un autre ; l’original n’est pas touché.',
  'survey.create': 'surveys/service.ts l. 458-482 : crée un sondage en brouillon.',
  'survey.exportForm': 'surveys/index.ts l. 65 et surveys/files.ts l. 28-36 : écrit un fichier hors de l’espace ; n’écrit aucune table.',
  'survey.exportResponses': 'surveys/export.ts l. 59-63 : écrit un fichier hors de l’espace ; n’écrit aucune table.',
  'survey.importResponse': 'SELON LE PARAMÈTRE (`surveyAnswerNeedsDelete`, droit exigé : `survey.removeResponse` ; demande S2c-1 n° 5), surveys/service.ts l. 853-863 : lit un fichier de réponse et passe par `survey.answer` avec le même `onDuplicate` (l. 859-862) ; `replace` efface les réponses du même nom ; sinon ajoute une réponse.',
  'survey.open': 'SELON LE PARAMÈTRE (`surveyOpenNeedsDelete`, droit exigé : `survey.removeResponse` ; demande S2c-1 n° 3), surveys/service.ts l. 577-639 : `discardBallots: true` efface les bulletins anonymes non comptés d’une ouverture précédente (l. 606-608) ; sinon change l’état du sondage : ouvre un brouillon ou, à l’origine, rouvre un sondage nominatif clos (core/surveys/model.ts l. 219-225 : changement d’état, Modification ; un sondage anonyme clos ne se rouvre pas).',
  'survey.recordClosing': 'REJEU, surveys/service.ts l. 714-748 : porte la synthèse figée et l’effacement des bulletins bruts de ce poste (l. 742-743).',
  'survey.responses': 'surveys/service.ts l. 450-454 : lit les réponses nominatives ; n’écrit rien (classée écriture pour son droit seulement).',
  'survey.update': 'surveys/service.ts l. 496-527 : change un sondage en brouillon ; reçue du point, ramène au brouillon le sondage ouvert ou clos ici (l. 508-522), réponses gardées.',
  // Réunions (S2c-2b).
  'meetings.acceptProposal': 'meetings/service.ts l. 1091-1111 : crée l’élément proposé par `proposals.accept` (core/proposals.ts l. 498-658, décidé avant par `assertAcceptance`, l. 264), pose un lien `decided_in` vers la réunion (l. 1098-1100, lien de provenance, sans le droit des liens : tranché, demande S2c-1 n° 6) ; rien n’est effacé. L’élément créé est d’une autre rubrique (action, décision).',
  'meetings.addAgendaPoint': 'meetings/service.ts l. 557-631 : ajoute un point (ligne `meeting_agenda`) ; pour un élément repris, exige de le lire puis pose un lien `meetings.agenda_item` par `links.create` (l. 608), sans le droit des liens (constat, demande S2c-2b n° 5).',
  'meetings.addAttachment': 'meetings/service.ts l. 862-934 : pose un fichier neuf sous un identifiant neuf (l. 896-898) et sa ligne `meeting_attachments` ; ne retire que le fichier de l’appel en cours si la transaction échoue (l. 931).',
  'meetings.addParticipant': 'meetings/service.ts l. 749-782 : ajoute un participant (ligne `meeting_participants`), relié ou non à un compte ; nom déjà présent refusé.',
  'meetings.createProposal': 'meetings/service.ts l. 1029-1060 : crée une proposition en attente (`proposals.create`) et sa ligne `meeting_proposals` ; aucun élément créé.',
  'meetings.generateMinutes': 'meetings/service.ts, generateMinutes : crée le brouillon du compte rendu ou en refait le texte (`UPDATE` de sa ligne, `rev + 1`) ; le texte de la dernière génération est gardé avec le brouillon (`generated_sections`) et les corrections enregistrées sont fusionnées avec le nouveau texte, conflit → refus sans écriture ; brouillon ancien sans base : tout est remplacé ; contenu d’une chose qui garde son identifiant (critère borné R1) ; les versions publiées ne sont pas touchées.',
  'meetings.moveAgendaPoint': 'meetings/service.ts l. 675-692 : échange la position de deux points de l’ordre du jour.',
  'meetings.publishMinutes': 'meetings/service.ts l. 1605-1642 : ajoute une version publiée du compte rendu (`INSERT`, numéro suivant) ; les versions d’avant restent, le brouillon aussi.',
  'meetings.rejectProposal': 'meetings/service.ts l. 1113-1124 : passe la proposition à « rejetée » avec son motif (`UPDATE`, core/proposals.ts l. 660-677) ; la ligne reste. Hors opération de service, `proposals.reject` n’est pas redécidé (src/backend/workspace/session.ts l. 436-438) : Réunions seule rejette une proposition dont l’élément visé est d’une autre rubrique (demande S2c-2b n° 4).',
  'meetings.removeAgendaPoint': 'meetings/service.ts l. 694-709 : retire un point de l’ordre du jour (`DELETE` de sa ligne, l. 700 ; propositions détachées du point, l. 699) : un détail, tranché au § 2.2. Retire aussi, par `links.delete` non redécidé (l. 701-704), le lien `meetings.agenda_item` posé avec le point (demande S2c-2b n° 5).',
  'meetings.removeParticipant': 'meetings/service.ts l. 837-847 : retire un participant (`DELETE` de sa ligne, l. 842) : un détail, tranché au § 2.2 ; l’invitation du compte relié prend fin, tracée (`withdrawnAccountId`, l. 844).',
  'meetings.restoreAttachmentFile': 'meetings/service.ts l. 971-1004 : repose depuis le magasin des contenus le fichier manquant d’une pièce jointe dont la ligne existe ; refuse si un fichier est présent ou si le chemin est occupé (l. 975-980) ; rien en base. Fait revenir un fichier perdu du disque, pas une pièce retirée.',
  'meetings.saveMinutesDraft': 'meetings/service.ts l. 1487-1594 : change le texte du brouillon (`UPDATE`, `rev + 1`, l. 1566-1572), fusion à trois points ou refus `CONFLICT`, jamais d’écrasement silencieux ; vider la section « Sondages » la retire du brouillon (l. 1516, 1563 : un détail).',
  'meetings.schedule': 'meetings/service.ts l. 465-521 : crée une réunion (élément d’un type à trait « réunion » par `items.create`, compléments, points d’ordre du jour du type).',
  'meetings.savePrivateNotes': 'meetings/service.ts, `savePrivateNotes` (mandat D-288, r3-avant ; D-299) : écrit ou retire une note privée de l’animateur dans `meeting_private_notes`, propre au poste ; non captée, sans événement ; un détail de la réunion.',
  'meetings.setAccess': 'meetings/service.ts, `setAccess` (mandat D-288, r3-avant) : change la modalité et le lien d’accès de la réunion (`UPDATE meeting_details`) ; lien jugé par la règle unique `safeRichLink` ; au Journal la modalité seule, jamais le lien.',
  'meetings.setMeetingType': 'meetings/service.ts l. 523-535 : change le type de la réunion (`UPDATE meeting_details`), avant et après à l’historique.',
  'meetings.setMinutesMode': 'meetings/service.ts l. 1299-1323 : choix du mode de préparation du compte rendu, propre au poste (`ON CONFLICT … DO UPDATE` sur la ligne de réglage de la réunion, l. 1311-1313 ; l. 1310 retire la marque « habituel » des autres réunions).',
  'meetings.logSession': 'meetings/service.ts, `logSession` (mandat D-288, r2-seance) : ajoute une ligne au journal de séance de ce poste (`INSERT` dans `meeting_session_log` : heure, point, pièce de la réunion et diapositive) ; propre au poste, non captée, sans événement ; un détail de la séance.',
  'meetings.setSpokenMark': 'meetings/service.ts, `setSpokenMark` : pose, déplace ou retire (`startMs: null` : `DELETE` du repère et `INSERT OR IGNORE` du refus dans `meeting_session_mark_refusals`, la séance ne le reproposera plus) le repère du début d’un point dans un enregistrement ; données propres au poste, détail d’un point.',
  'meetings.updateAgendaPoint': 'meetings/service.ts l. 633-673 : change l’intitulé, les notes ou la marque « incertain » d’un point (`UPDATE`), avant et après à l’historique.',
  'meetings.updateNotes': 'meetings/service.ts l. 537-547 : change les notes générales de la réunion (`UPDATE`), avant et après à l’historique.',
  'meetings.updateParticipant': 'meetings/service.ts l. 790-831 : change le nom, le rôle, la présence ou le compte relié d’un participant (`UPDATE` de sa ligne) ; délier un compte (`accountId: null`) met fin à son invitation, tracé (l. 827).',
  'recordingShares.preview': 'recordings/shares.ts l. 1115-1159 : prépare l’enveloppe d’un partage ; le corps n’écrit rien (lectures, empreinte en mémoire).',
  'recordingShares.publish': 'recordings/shares.ts l. 644-742 : crée toujours un partage neuf (identifiant neuf l. 694, `INSERT` l. 700-721) et la copie publiée de son contenu ; aucun partage existant remplacé.',
  'recordingShares.purge': 'recordings/shares.ts l. 817-839 et `changeState` l. 744-807 : passe SON partage à « purgé » (`UPDATE`, la ligne reste) et retire les copies du contenu (l. 799, puis chez les autres postes) ; réservé à l’auteur du partage (l. 764) ; l’enregistrement et la transcription d’origine ne sont pas touchés. Reste une Modification (§ 2.2, son propre partage, protection des personnes) : la raison tient dans le corps.',
  'recordingShares.requestGrant': 'recordings/shares.ts l. 588-624 : ajoute une demande d’autorisation de partage (`INSERT`, état « en attente ») ; aucune demande existante remplacée.',
  'recordingShares.stop': 'recordings/shares.ts l. 809-811 et `changeState` l. 744-807 : passe SON partage à « arrêté » (`UPDATE`, la ligne reste ; copie publiée de ce poste retirée l. 799, copies reçues gardées et signalées) ; réservé à l’auteur (l. 764). Reste une Modification (§ 2.2, son propre partage) : la raison tient dans le corps.',
  'recordings.abortCapture': 'recordings/service.ts l. 968-975 et `endWithoutRecording` l. 734-746 : abandonne une capture du micro en cours ou en pause : fichier partiel retiré (l. 739-740), ligne de capture gardée « abandonnée » ; aucun enregistrement n’existe encore. Reste une Modification (§ 2.2, protection des personnes) ; « sa propre capture » ne tient pas à un contrôle de l’auteur (aucun dans le corps) mais au fait que les captures sont propres au poste (recordings/index.ts l. 107) : demande S2c-2b n° 3.',
  'recordings.appendCapture': 'recordings/service.ts l. 809-848 : ajoute un morceau en fin du fichier partiel de la capture ; si l’accord d’enregistrement de départ n’est plus en vigueur, la capture s’arrête et son partiel est retiré (l. 817-819) : suite du retrait d’accord (état, pas paramètre ; voir `recordings.recordConsent`).',
  'recordings.correctTranscript': 'recordings/service.ts l. 1515-1558 : ajoute une version corrigée de la transcription (`INSERT`, version suivante, l. 1532-1554) ; la version corrigée reste intacte.',
  'recordings.importAudio': 'recordings/service.ts l. 1123-1179 : copie un fichier audio sous un identifiant neuf et crée sa ligne `recordings` ; aucun enregistrement existant remplacé ; ne retire que la copie de l’appel en cours si la transaction échoue (l. 1175).',
  'recordings.importTranscript': 'recordings/service.ts l. 1248-1323 : lit une transcription fournie par un tiers et crée, sous un identifiant neuf, sa ligne `recordings` sans son et sa version 1 (une transaction) ; aucune copie du fichier, aucun enregistrement existant remplacé.',
  'recordings.pauseCapture': 'recordings/service.ts l. 850-863 : met la capture en pause (`UPDATE` d’état) ; le partiel reste.',
  'recordings.recordConsent': 'recordings/service.ts l. 1078-1119 : ajoute une décision d’accord (`INSERT`, les décisions s’empilent). `decision` autre que `granted` (refus, retrait) arrête toutes les captures ouvertes de la réunion et retire leurs fichiers partiels sans retour (`endCapturesOf` l. 1067-1076, l. 1117) et met en file le signalement des partages actifs (l. 1114) ; l’audio déjà enregistré est gardé. Reste une Modification : suite de R-31 (M3-M-1), un refus ou un retrait d’accord termine les captures ouvertes et retire leur partiel.',
  'recordings.recoverCapture': 'recordings/service.ts l. 978-1026 : `keep: false` retire sans retour le fichier partiel d’une capture interrompue (l. 985-992), la ligne de capture reste « non conservée » ; `keep: true` en fait un enregistrement neuf (l. 1005-1006), sauf accord retiré entre-temps (l. 1012-1022). Reste une Modification : abandon d’une capture interrompue, de même nature que `recordings.abortCapture` (§ 2.2, détail).',
  'recordings.resumeCapture': 'recordings/service.ts l. 865-882 : reprend une capture en pause (`UPDATE` d’état) ; accord de départ plus en vigueur : capture arrêtée, partiel retiré (l. 870-872), suite du retrait d’accord.',
  'recordings.startCapture': 'recordings/service.ts l. 753-807 : crée une capture (ligne `recording_captures`, fichier partiel neuf en création exclusive) ; ne retire que son propre partiel vide en cas d’échec.',
  'recordings.stopCapture': 'recordings/service.ts l. 918-966 : termine la capture : le partiel prend son nom final sans rien remplacer et devient un enregistrement (`INSERT recordings`) ; accord de départ plus en vigueur ou aucun son : rien n’est conservé (l. 925-931, 949-962), suite du retrait d’accord.',
  'recordings.testMicrophone': 'recordings/service.ts, `testMicrophone` (r3-micro ; D-304) : n’écrit rien (ni ligne, ni fichier, ni événement) ; arme le micro du poste 30 s au plus pour un test, sans renouvellement, puis le désarme ; refusé pendant une capture. Reste une Modification : même geste que `recordings.startCapture` (ouvrir le micro), protection des personnes.',
  'recordings.transcribe': 'recordings/service.ts l. 1235-1374 : ajoute une transcription (`INSERT`, version suivante, l. 1326-1349) et l’accord d’envoi ; les versions d’avant restent ; seul le fichier de travail de l’appel est retiré (l. 1358). Avec `dropAudio` (r1-sources, RD-4d), demande aussi la purge du son de CET enregistrement, seulement après la transcription réussie et enregistrée, au choix de la personne ; jamais si le texte est vide ou si le son est partagé.',
  // Documents (S2c-2b).
  'docReview.changeVisa': 'docreviews/service.ts l. 458-495 : change son visa sur la ligne du relecteur (`UPDATE`, `write` l. 412-417), avec le rôle au moment du visa et la date d’un visa reçu (j4b) ; l’ancien verdict, son motif, son relevé et sa date restent à l’historique (l. 482-492) ; un visa est un détail du circuit.',
  'docReview.close': 'docreviews/service.ts l. 508-510 et `end` l. 497-506 : passe le circuit ouvert à « clos » (`UPDATE` d’état) ; aucun visa touché, le circuit garde sa ligne ; le retrait est `docReview.withdraw` (Suppression).',
  'docReview.giveVisa': 'docreviews/service.ts l. 420-433 : pose son visa sur une ligne de relecteur encore vide (`UPDATE`, rôle au moment du visa relevé, j4b) ; un visa déjà posé est refusé (`guardGive`).',
  'docReview.inscribeVisa': 'docreviews/service.ts l. 436-455 : inscrit un visa reçu sur une ligne de relecteur encore vide (`UPDATE`, source, date déclarée et rôle au moment du visa notés, j4b) ; un visa déjà posé est refusé.',
  'docReview.open': 'docreviews/service.ts l. 301-338 : crée un circuit neuf (identifiant neuf l. 318, `INSERT`) et ses relecteurs ; ne rouvre ni ne remplace aucun circuit : un circuit déjà ouvert est refusé à l’origine (l. 313-315).',
  'documents.applyDivergence': 'documents/service.ts l. 5137-5329 : reporte une valeur lue dans le document vers la donnée de référence, par `projects.update` ou `items.update` redécidés pour le compte quand la cible n’est pas le document (l. 5298) ; une valeur vide vide le champ ; ni version ni fichier touché. Écrit hors de la rubrique (fiche du projet, autre élément), sous redécision.',
  'documents.createDiagram': 'documents/service.ts l. 3419-3443 : crée un document (élément par `items.create`, compléments, version 1, fichiers neufs) ; ne retire que les fichiers de l’appel en cours s’il échoue (l. 3440).',
  'documents.generate': 'documents/service.ts l. 3124-3297 : crée un document, ou ajoute une version générée à un document (`INSERT document_versions`, fichier `vN` neuf, jamais par-dessus un existant) ; la copie de travail est remplacée (l. 3522-3524) après que son contenu modifié a été gardé comme version (`prepareReleve` l. 3916-3981) ; les versions d’avant restent. `prepareReleve` est appelé (l. 3148) avant le contrôle du type (l. 3176) : en cas de refus il n’a posé qu’un fichier temporaire, retiré (l. 3295), rien en base.',
  'documents.importFile': 'documents/service.ts l. 3371-3411 : crée un document depuis un fichier choisi (élément, version 1, copie de travail) ; le fichier source est copié, jamais modifié ; seuls les temporaires de l’appel sont retirés (l. 3409).',
  'documents.importVersion': 'documents/service.ts l. 3820-3857 : ajoute une version importée (`INSERT`, fichier `vN` neuf) ; la copie de travail est remplacée après que son contenu modifié a été gardé comme version (l. 3830, 3842) ; les versions d’avant restent lisibles.',
  'documents.recordCreation': 'REJEU, documents/service.ts l. 4291-4307 : ne peut porter qu’une création (élément document d’identifiant imposé, compléments, lignes de versions) ; ni effacement ni archivage ; identifiant divergent refusé.',
  'documents.recordVersion': 'REJEU, documents/service.ts l. 4316-4360 : porte des versions nouvelles ; l’archivage ou le retour d’un document (`archived`, l. 4352-4355 : c’est le rejeu de `documents.setArchived`) ; et, reçu d’un autre poste, le retrait des versions locales non retenues de même numéro (`displaceLocalVersions` l. 4372-4463 : `DROP TRIGGER` puis `DELETE` l. 4440-4441, fichier gardé sous `recovered/` sauf fichier illisible ou lien). Droit du rejeu : S3b (déjà gardé [O]).',
  'documents.saveDiagramVersion': 'documents/service.ts l. 3864-3905 : ajoute une version du schéma (`INSERT`, fichier `vN` neuf ; refus si la base n’est pas la dernière version) ; les versions d’avant restent ; seule la copie de travail est remplacée.',
  'documents.saveNativeVersion': 'documents/service.ts `saveNativeVersion` : ajoute une version DOCX, PPTX ou XLSX modifiée dans Project OS (DOCX : éditeur par blocs ; PPTX et XLSX : réécriture des seules parties touchées, D-288 Doc-G ; `INSERT`, fichier `vN` neuf ; refus si la base n’est pas la dernière version) ; une copie de travail modifiée hors application est d’abord relevée par `documents.syncExternal` (opération à part, même droit « modifier les documents ») et l’enregistrement est alors refusé ; les versions d’avant restent ; seule la copie de travail est remplacée.',
  'documents.syncExternal': 'documents/service.ts l. 4052-4066 et `syncOne` l. 3994-4016 : ajoute une version « modifié hors de l’application » depuis la copie de travail changée ; fichier disparu ou illisible : rien n’est écrit ; rien n’est archivé ni supprimé.',
  // Temps (S2c-2b).
  'finance.setCapacity': 'finance/service.ts l. 127-201 : pose ou change une capacité du projet (`ON CONFLICT … DO UPDATE` sur sa ligne, l. 169-180) ; `capacity: null` retire la ligne (l. 146-148), avant et après à l’historique : une capacité est un détail (§ 2.2).',
  'resources.assign': 'resources/service.ts l. 400-445 : remplace en bloc les parts d’affectation d’un élément (`DELETE` puis `INSERT`, l. 427-430 ; une liste vide les retire), avant et après à l’historique : des parts, un détail (§ 2.2). `reconcile` (l. 321-347) reporte aussi, sur tous les projets modifiables, les parts d’une personne absorbée par une fusion de noms (constat, demande S2c-2b n° 6).',
  'timesheets.approve': 'timesheets/service.ts l. 945-1005 (`decide`) : pose un visa sur les temps d’une personne pour une période, ou change un refus en visa (`UPDATE` l. 980-988) ; ne retire que des visas sans effet que la période chevauche (l. 1001) ; un visa est un détail (§ 2.2) ; aucune heure touchée.',
  'timesheets.refuse': 'timesheets/service.ts l. 945-1005 (`decide`) : pose un refus motivé, ou en change le motif (`UPDATE` l. 980-988) ; ne retire que des visas sans effet chevauchés (l. 1001) ; aucune heure touchée.',
  'timesheets.setFor': 'SELON LE PARAMÈTRE (`timesheetEntriesNeedDelete`, droit exigé : `timesheets.erasePerson` ; demande S2c-2b n° 1), timesheets/service.ts l. 507-622 (`set` avec `personId`) : saisit les temps d’une autre personne (`ON CONFLICT … DO UPDATE` sur la case, l. 584-597). Une case envoyée à `null` ou à zéro après arrondi efface la ligne d’heures de cette personne, note comprise, sans retour ni valeur à l’historique (l. 553, 557, 580-581) ; retire aussi ses refus couvrant un jour changé (l. 603-607). `timesheets.erasePerson` (Suppression) efface en bloc les heures d’une personne hors liste (l. 677-702).',
  'timesheets.setReviewSettings': 'timesheets/service.ts l. 909-939 : change le mode de validation des temps du projet et sa période (`ON CONFLICT … DO UPDATE` sur la ligne de réglage) ; les visas posés ne sont pas touchés.',
  'timesheets.unapprove': 'timesheets/service.ts l. 945-1005 (`decide`, l. 961-965) : retire le visa ou le refus posé sur une période (`DELETE` de sa ligne, l. 963, sans trace à l’historique) ; un visa est un détail (§ 2.2) : reste une Modification, la raison tient dans le corps ; aucune heure touchée.',
  // Hors des projets (S2c-2b).
  'boardmodel.save': 'boardmodels/service.ts l. 60-74 : crée toujours un modèle de tableau neuf (identifiant neuf, `INSERT` l. 71), propre au poste et au compte ; ne remplace aucun modèle, même de même nom ; archiver et restaurer sont `boardmodel.archive` et `boardmodel.restore`.',
  'documents.addFromLibrary': 'documents/service.ts l. 1839-1857 : crée un modèle neuf depuis la bibliothèque (ligne, version 1 en brouillon, fichier sous un identifiant neuf) ; aucun modèle existant touché.',
  'documents.associateTemplate': 'documents/service.ts l. 1905-1923 : change la méthode et le type de rattachement du modèle (`UPDATE` de sa ligne, l. 1918) et retire ses liens vers des documents attendus (`DELETE document_template_links`, l. 1917 : des détails, propres au poste) ; refusé pour un modèle publié.',
  'documents.copyTemplate': 'documents/service.ts l. 1859-1903 : crée un modèle neuf par copie (identifiants et fichier neufs) ; le modèle copié n’est que lu.',
  'documents.dissociateTemplate': 'documents/service.ts l. 1926-1939 : vide le rattachement du modèle (`UPDATE`, l. 1934) et retire ses liens vers des documents attendus (`DELETE`, l. 1933 : des détails) ; le modèle, ses versions et ses correspondances restent ; refusé pour un modèle publié.',
  'documents.importTemplate': 'documents/service.ts l. 1767-1800 : crée un modèle neuf depuis un fichier choisi (ligne, version 1 en brouillon, fichier sous un identifiant neuf) ; aucun modèle existant remplacé.',
  'documents.importTemplateVersion': 'documents/service.ts l. 1941-1975 : ajoute une version en brouillon au modèle (`INSERT`, numéro suivant, fichier `vN` neuf) ; les versions d’avant gardent leur ligne et leur fichier ; modèle archivé refusé (l. 1943).',
  'documents.recordTemplate': 'REJEU, documents/service.ts l. 3781-3783 et `applyTemplateRecord` l. 3680-3733 : ne peut porter que la création d’un modèle et de sa version 1 ; même identifiant avec un autre contenu refusé ; ni archivage ni effacement.',
  'documents.recordTemplateVersion': 'REJEU, documents/service.ts l. 3786-3789 et `applyTemplateVersionRecord` l. 3749-3778 : ne peut porter que l’ajout d’une version en brouillon à un modèle ; ni effacement, ni archivage, ni remplacement d’une version.',
  'documents.setBindings': 'documents/service.ts l. 2004-2014 : remplace en bloc les correspondances d’une version de modèle en brouillon (`UPDATE` d’une colonne de sa ligne, l. 2009) ; des détails ; version publiée refusée.',
  'documents.setDeliverableTemplate': 'documents/service.ts l. 1289-1318 : pose, change ou retire (`templateId: null`, `DELETE` l. 1296) le lien entre un document attendu d’une méthode et un modèle (`ON CONFLICT … DO UPDATE`, l. 1307-1308) ; un lien propre au poste, détail ; aucun modèle touché.',
  'documents.updateTemplate': 'SELON LE PARAMÈTRE (`templateUpdateNeedsDelete`, droit exigé : `documents.discardTemplateDraft` ; demande S2c-2b n° 1), documents/service.ts l. 1981-2002 : change le nom ou la description du modèle (`UPDATE`) ; `archived: true` archive le modèle et `archived: false` le fait revenir (`archived_at`, l. 1993-1994) : aucune autre méthode n’archive un modèle de documents.',
  'methods.createDraft': 'core/methods.ts l. 385-531 : crée un brouillon de méthode (`INSERT method_versions`, l. 506-521) ; clé ou version déjà présente, ou clé d’un brouillon archivé : refus `CONFLICT` (l. 434-438, 462-464), jamais un remplacement.',
  'methods.updateDraft': 'core/methods.ts l. 533-562 : change le nom, la description et la définition d’un brouillon (`UPDATE` de sa ligne, l. 550-558 ; contenu d’une chose qui garde son identifiant, critère borné R1) ; version publiée refusée (l. 536) ; archiver un brouillon est `methods.archiveDraft`.',
  'packs.create': 'packs/service.ts l. 176-221 : ajoute une version de pack (`INSERT`, `applyRecord` l. 142-174) ; version existante refusée, jamais remplacée (l. 191-193).',
  'packs.import': 'packs/service.ts l. 307-338 : ajoute un pack lu dans un fichier (`INSERT`) ; identique : rien ; même clé et version d’un autre contenu : refus, jamais remplacé (l. 326-333) ; ne crée ni modèle ni méthode.',
  'packs.record': 'REJEU, packs/service.ts l. 132-135 et `applyRecord` l. 142-174 : ne peut porter que l’ajout d’une version de pack ; même empreinte : rien ; autre contenu : refus ; ni effacement ni remplacement.',
  'portfolio.saveCriterion': 'portfolio/priorities.ts l. 155-226 : crée un critère de priorité ou en change le nom, le poids, le sens et le rang (`UPDATE` l. 172-181, qui ne touche pas `archived_at`) ; mettre de côté est `portfolio.archiveCriterion`.',
  'portfolio.setCapacity': 'portfolio/service.ts l. 767-817 : pose ou change une capacité partagée (`ON CONFLICT … DO UPDATE`, l. 792-801) ; `capacity: null` retire la ligne (l. 773-775), avant et après à l’historique : une capacité est un détail (§ 2.2).',
  // Tenir la liste des personnes (S2c-2b).
  'people.add': 'people/service.ts l. 120-134 : inscrit une personne (`INSERT`) ; nom déjà pris refusé ; lie le compte de même nom et borne l’historique des liens à ses dernières lignes (`trimLinks` l. 84-91).',
  'people.markDistinct': 'people/service.ts l. 349-360 : note que deux noms sont deux personnes (`INSERT people_distinct`) ; ni personne ni autre écriture touchée.',
  'people.rename': 'people/service.ts l. 143-168 : change le nom d’une personne (`UPDATE`), ou l’échange avec une de ses autres écritures ; ne fusionne pas : un nom porté par une autre personne est refusé.',
  'people.setAccount': 'people/service.ts l. 190-245 : lie une personne à un compte ou la délie (`account_id = NULL`, l. 197) ; peut changer son nom et ses autres écritures (une écriture reprise comme nom cesse d’en être une, `DELETE people_aliases` l. 206 : un détail) ; la personne garde sa ligne.',
  'people.unmarkDistinct': 'people/service.ts l. 363-371 : lève la note « deux personnes différentes » d’une paire de noms (`DELETE people_distinct`, l. 368) : une marque sur la liste, pas une personne ; la fusion est de nouveau proposée.',
  'people.unmerge': 'people/service.ts l. 326-334 : retire une autre écriture d’une personne (`DELETE people_aliases`, l. 331) ; ne fait revenir aucune personne (aucune ligne `people` recréée, les temps déplacés par la fusion ne reviennent pas). Reste une Modification (§ 2.2) : la raison tient dans le corps.',
  // Ses propres heures (S2c-2b).
  'timesheets.set': 'timesheets/service.ts l. 507-622 (`set` sans `personId`) : saisit ses propres temps, pour la personne liée au compte seulement (l. 534-540) ; une case à zéro ou vide efface sa propre ligne (l. 580-581) : vider une valeur à soi, pas les heures d’une autre personne.',
  'timesheets.setRemaining': 'timesheets/service.ts l. 625-671 : pose ou change le reste à faire réestimé d’un élément (`ON CONFLICT … DO UPDATE`, l. 648-658) ; `null` retire la réestimation (l. 643-645), le reste redevient calculé ; avant et après à l’historique ; l’élément lui-même n’est pas écrit.',
};

/* ------------------------------------------------------------------- S2b, point 3 : méthodes de module à cible « entité » */

/**
 * Ce que le **service** prouve de l'élément sur lequel agit une méthode dont la cible peut se résoudre au seul projet
 * (un point d'ordre du jour, un participant, une pièce jointe, une proposition de réunion, un relecteur ou un circuit de
 * visa, un projet sans document) — `decide` ne voit alors ni l'élément ni son type :
 * - `module-rubric` : le service refuse tout élément dont le type ne porte pas le trait de la rubrique ; la rubrique de la
 *   méthode suffit donc ;
 * - `trait-rubrics` : le service n'agit que sur un type de la méthode du projet qui porte le trait de la ligne ; il faut le
 *   droit sur la rubrique de **chaque** type qui le porte (un type « réunion » et « document » est rangé en Réunions) ;
 * - `all-elements` : le service ne vérifie pas le type de l'élément (ou la permission de projet couvrirait un élément d'un
 *   autre type) ; au plus prudent (D-267), le droit est exigé sur **toutes** les rubriques d'éléments.
 */
export type ProfileEntityProof = 'module-rubric' | 'trait-rubrics' | 'all-elements';

/**
 * Les seize écritures de module à cible « entité » (conception § 2.1 ; fiche, demande G1a-D2 n° 2 : dix-neuf méthodes, dont
 * trois lectures déjà comprises dans la Lecture — `meetings.slideDeck`, `documents.reusePlan`, `documents.inspectFile`).
 * Chacune est prouvée dans son service (fichier et ligne : journal de S2b). Liste fermée : une écriture de ce genre qui n'y
 * figure pas reste refusée sur une cible résolue au seul projet. Sur un élément de la rubrique, rien ne change (S2a).
 *
 * - Réunions, huit méthodes : toutes passent par `context()` (`meetings/service.ts`), qui refuse un élément dont le type ne
 *   porte pas le trait « réunion » ; un tel type est toujours rangé en Réunions (premier de `GRID_ELEMENT_LINE_ORDER`).
 *   `meetings.acceptProposal` redécide en plus l'écriture portée, sur le type de l'élément créé ou changé.
 * - `meetings.restoreAttachmentFile` ne passe pas par `context()` : toutes les rubriques d'éléments.
 * - `documents.generate` sans document crée un élément d'un type de la méthode qui porte le trait « document ».
 * - `documents.syncExternal` sur un projet n'écrit rien lui-même (chaque document est redécidé), mais une permission de
 *   projet couvrirait aussi l'appel direct sur un document géré dont le type n'est pas en Documents : toutes les rubriques.
 * - `docReview.*`, cinq méthodes : le service ne relit pas le type du document du circuit : toutes les rubriques
 *   (*choix à confirmer par la coordination* : avec Documents seule, viser un document reste refusé).
 */
export const PROFILE_ENTITY_METHODS: Readonly<Record<string, ProfileEntityProof>> = {
  'meetings.updateAgendaPoint': 'module-rubric',
  'meetings.moveAgendaPoint': 'module-rubric',
  'meetings.removeAgendaPoint': 'module-rubric',
  'meetings.updateParticipant': 'module-rubric',
  'meetings.removeParticipant': 'module-rubric',
  'meetings.removeAttachment': 'module-rubric',
  'meetings.acceptProposal': 'module-rubric',
  'meetings.rejectProposal': 'module-rubric',
  'meetings.restoreAttachmentFile': 'all-elements',
  'documents.generate': 'trait-rubrics',
  'documents.syncExternal': 'all-elements',
  'docReview.giveVisa': 'all-elements',
  'docReview.changeVisa': 'all-elements',
  'docReview.inscribeVisa': 'all-elements',
  'docReview.close': 'all-elements',
  'docReview.withdraw': 'all-elements',
};

/* ------------------------------------------------------------------------------------------ Point 3 : calcul d'un profil */

const cellsOf = (right: AccessProfileCellRight): AccessProfile['cells'] => Object.fromEntries(ACCESS_RUBRICS.map((r) => [r, right]));

/**
 * Réglages des trois profils de base (§ 2.4) : « Lecture » (aucune case), « Modification » (`write` : neuf cases en
 * Modification, **sans** Suppression — réponse 2 de D-276), « Suppression » (neuf cases en Suppression). Les clés sont
 * celles du partage (`level: 'read'`, `level: 'write'`) ; « Suppression » se donne par `level: 'profile'` (contrat S1).
 * Le Propriétaire n'est pas un profil : ses permissions enregistrées ne changent pas.
 */
export const BASE_PROFILES: Readonly<Record<'read' | 'write' | 'delete', AccessProfile>> = {
  read: { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells: {} },
  write: { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells: cellsOf('edit') },
  delete: { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells: cellsOf('delete') },
};

/** Profil tel que le schéma du contrat l'admet, sinon `null` : ce qui n'est pas compris n'accorde rien. */
function readable(profile: AccessProfile | null): AccessProfile | null {
  if (profile === null) return null;
  const parsed = accessProfileSchema.safeParse(profile);
  return parsed.success ? parsed.data : null;
}

/**
 * Plusieurs profils sur un même compte et un même projet (§ 2.6 v) : **le plus large par rubrique**. Un profil `null`
 * (illisible) ou refusé par le schéma n'apporte rien ; aucun profil lisible : `null` (rien, pas même la Lecture).
 *
 * À appeler **avant** `compileProfile` : les règles « toutes les rubriques » se jugent sur ce maximum, toutes attributions
 * confondues. Additionner les permissions de deux profils calculés à part ne les ouvrirait pas.
 */
export function mergeProfiles(profiles: readonly (AccessProfile | null)[]): AccessProfile | null {
  let found = false;
  const cells: AccessProfile['cells'] = {};
  for (const candidate of profiles) {
    const profile = readable(candidate);
    if (!profile) continue;
    found = true;
    for (const rubric of ACCESS_RUBRICS) {
      const right = profile.cells[rubric];
      if (right !== undefined && accessRightAtLeast(right, cells[rubric] ?? 'read')) cells[rubric] = right;
    }
  }
  return found ? { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells } : null;
}

const ELEMENT_LINES: ReadonlySet<AccessGridLineKey> = new Set(GRID_ELEMENT_LINES);

/** Ce qu'un profil lisible répond aux questions du calcul. */
function reader(profile: AccessProfile) {
  const has = (rubric: AccessRubricKey, wanted: AccessRight): boolean => accessRightAtLeast(accessProfileRight(profile, rubric), wanted);
  return {
    has,
    /** Toutes les rubriques d'éléments (les huit sauf Temps) ont au moins ce droit. */
    everyElement: (wanted: AccessRight): boolean => PROFILE_ELEMENT_RUBRICS.every((r) => has(r, wanted)),
    /** Les neuf rubriques ont au moins ce droit. */
    every: (wanted: AccessRight): boolean => ACCESS_RUBRICS.every((r) => has(r, wanted)),
    /** Une Modification quelque part ; une Modification sur une rubrique d'éléments. */
    anyEdit: ACCESS_RUBRICS.some((r) => has(r, 'edit')),
    anyElementEdit: PROFILE_ELEMENT_RUBRICS.some((r) => has(r, 'edit')),
  };
}

function sorted(permissions: Iterable<AccessPermission>): AccessPermission[] {
  const scopeKey = (s: AccessScope) => (s.kind === 'type' ? `1:${s.typeKey}` : '0');
  return [...permissions].sort((a, b) => {
    const ma = (a.grant as { method: string }).method;
    const mb = (b.grant as { method: string }).method;
    return ma < mb ? -1 : ma > mb ? 1 : scopeKey(a.scope) < scopeKey(b.scope) ? -1 : scopeKey(a.scope) > scopeKey(b.scope) ? 1 : 0;
  });
}

/**
 * Permissions d'un profil **sur un projet**, pour les types de la méthode de ce projet. Fonction pure, **jamais
 * enregistrée** : la décision la rappellera à chaque lecture de l'état (S3a), comme les lectures dérivées du N+1.
 *
 * Forme de la sortie (lue par `grantsFor`, `decision.ts`) : seulement des sélecteurs `{ kind: 'capability', method }` —
 * une méthode non classée n'est donc accordée par aucun profil ; aucune `rule` ; portée `{ kind: 'project', projectId }` ou
 * `{ kind: 'type', typeKey, projectId }`, **toujours avec le projet**, jamais l'espace.
 *
 * Ce qui n'est pas compris n'accorde rien : profil `null`, refusé par `accessProfileSchema`, ou sans projet → liste vide.
 *
 * Ce qu'un profil lisible donne :
 * - la **Lecture entière** du projet : ce que lit l'Observateur d'aujourd'hui (cas 1 du § 7.2), sauf la liste des
 *   personnes (§ 2.3 : dès qu'une rubrique d'éléments est en Modification — *choix à confirmer*) ;
 * - **ses propres heures** dès qu'une rubrique est en Modification (§ 2.3) ;
 * - les **méthodes de module** d'une rubrique qui a le droit voulu : sur le projet si leur cible ne porte pas de type ;
 *   sinon, pour une ligne d'éléments (étapes, réunions, documents), sur les seuls types de la rubrique — une cible « entité »
 *   résolue au seul projet n'est ouverte que pour les seize méthodes prouvées (`PROFILE_ENTITY_METHODS`, S2b), chacune
 *   selon sa preuve ; pour les enregistrements, sur les types de la rubrique quand
 *   la cible est un élément, sur le projet quand c'est une entité du module ;
 * - les **gestes sur un élément** : sur les types dont la rubrique a le droit voulu ; sur le projet quand toutes les
 *   rubriques d'éléments l'ont (un élément dont le type est inconnu de la méthode n'est donc ouvert que là) ;
 * - les gestes qui touchent **toutes les rubriques** (sans type, liens, import, assistant sur le projet) : seulement si
 *   les huit rubriques d'éléments ont le droit voulu ;
 * - **tenir la liste des personnes** : seulement si les neuf rubriques sont en Modification.
 * Jamais : un geste sur le projet entier, la liste des accès, les profils, l'administration, rien hors des projets.
 *
 * Plusieurs profils : passer d'abord par `mergeProfiles`.
 */
export function compileProfile(profile: AccessProfile | null, projectId: string, types: readonly GridTypeDef[]): AccessPermission[] {
  const p = readable(profile);
  if (!p || typeof projectId !== 'string' || projectId === '') return [];
  const { has, every, everyElement, anyEdit, anyElementEdit } = reader(p);
  const typed = types.map((t) => ({ key: t.key, traits: t.traits, rubric: profileRubricOfTraits(t.traits) }));
  /** S2b : une méthode à cible « entité » s'ouvre sur le projet seulement là où son service le prouve. */
  const entityOnProject = (method: string, line: AccessGridLineKey, right: AccessRight): boolean => {
    if (!Object.hasOwn(PROFILE_ENTITY_METHODS, method)) return false;
    switch (PROFILE_ENTITY_METHODS[method]) {
      case 'module-rubric':
        return true;
      case 'trait-rubrics': {
        const trait = GRID_LINE_DOMAINS[line].trait;
        const carriers = trait ? typed.filter((t) => t.traits.includes(trait)) : [];
        return carriers.length > 0 && carriers.every((t) => has(t.rubric, right));
      }
      case 'all-elements':
        return everyElement(right);
      default:
        return false;
    }
  };

  const out = new Map<string, AccessPermission>();
  const onProject: AccessScope = { kind: 'project', projectId };
  const add = (method: string, scope: AccessScope) => {
    const permission: AccessPermission = { grant: { kind: 'capability', method }, scope };
    out.set(JSON.stringify(permission), permission);
  };
  const addTypes = (method: string, keys: readonly { key: string }[]) => {
    for (const t of keys) add(method, { kind: 'type', typeKey: t.key, projectId });
  };

  for (const [method, precision] of Object.entries(CAPABILITY_PRECISIONS)) {
    const place = profilePlaceOf(method, precision);
    const right = profileRightOf(method);
    switch (place.kind) {
      case 'read':
        add(method, onProject);
        break;
      case 'people-names':
        if (anyElementEdit) add(method, onProject);
        break;
      case 'own-time':
        if (anyEdit) add(method, onProject);
        break;
      case 'people-list':
        if (every(right)) add(method, onProject);
        break;
      case 'all-elements':
        if (everyElement(right)) add(method, onProject);
        break;
      case 'element':
        if (everyElement(right)) add(method, onProject);
        else addTypes(method, typed.filter((t) => has(t.rubric, right)));
        break;
      case 'rubric': {
        if (!has(place.rubric, right)) break;
        const typing = gridTargetTyping(precision.target);
        if (typing === 'untyped') add(method, onProject);
        else if (ELEMENT_LINES.has(place.line) || typing === 'typed') {
          addTypes(method, typed.filter((t) => t.rubric === place.rubric));
          if (typing === 'mixed' && entityOnProject(method, place.line, right)) add(method, onProject);
        } else add(method, onProject);
        break;
      }
      case 'workspace':
      case 'outside':
      case 'unclassified':
        break;
    }
  }
  return sorted(out.values());
}

/**
 * Permissions **hors des projets** d'un profil donné **sur tout l'espace** (§ 2.3, « Sur tout l'espace »), de portée
 * « espace ». À n'appeler que pour une attribution d'espace ; ce que le profil vaut sur chaque projet, présent et à venir,
 * se calcule à part par `compileProfile`, projet par projet.
 *
 * - la Lecture, sur tout l'espace (un profil d'espace lit chaque projet : c'est l'Observateur d'espace d'aujourd'hui) ;
 * - la liste des personnes : lue dès qu'une rubrique d'éléments est en Modification ; tenue si les neuf le sont ;
 * - méthodes en brouillon, modèles, portefeuille, packs (`PROFILE_WORKSPACE_EDIT_METHODS`) : seulement si les **neuf**
 *   rubriques sont en Modification — un profil partiel n'ouvre aucune écriture hors des projets ;
 * - archiver, mettre de côté, abandonner, retirer hors des projets (cas 20 et ses sœurs) : seulement si les neuf rubriques
 *   sont en Suppression.
 * Une écriture n'est émise que si sa cible au catalogue est l'espace : une portée « espace » ne peut donc ouvrir aucune
 * écriture dans un projet. Profil `null` ou refusé par le schéma : liste vide.
 */
export function compileProfileWorkspace(profile: AccessProfile | null): AccessPermission[] {
  const p = readable(profile);
  if (!p) return [];
  const { every, anyElementEdit } = reader(p);
  const out: AccessPermission[] = [];
  const add = (method: string) => out.push({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } });
  for (const [method, precision] of Object.entries(CAPABILITY_PRECISIONS)) {
    const place = profilePlaceOf(method, precision);
    switch (place.kind) {
      case 'read':
        add(method);
        break;
      case 'people-names':
        if (anyElementEdit) add(method);
        break;
      case 'people-list':
      case 'workspace':
        if (precision.target.kind === 'workspace' && every(profileRightOf(method))) add(method);
        break;
      default:
        break;
    }
  }
  return sorted(out);
}

/* --------------------------------------------------------------------- Point 6 : règle, bouton ou répétition qui archive */

const KNOWN_ACTION_KINDS: ReadonlySet<string> = new Set<string>([...ACTION_KINDS, ...STEP_KINDS]);

/**
 * Vrai si une suite d'actions **archive** : créer, changer et exécuter une telle règle demande alors le même droit que
 * `board.archiveCards` — la Suppression sur toutes les rubriques d'éléments (§ 2.1 règle 3 ; réponse 3 de D-276).
 *
 * `decide` ne voit pas les paramètres d'un appel : il accorde `rule.create` à toute Modification de « Projet et étapes ».
 * Le service appellera donc cette fonction (S3a) sur les actions de `rule.create` et de `rule.update` (`spec.then`,
 * `RuleAction[]`) et sur les étapes de `automation.saveButton` (`spec.steps`, même mot `archive`) ; si elle répond vrai, il
 * exigera en plus `board.archiveCards`. Exécuter passe déjà par `board.archiveCards`, que `decide` refuse.
 *
 * Au plus prudent : une valeur qui n'est pas une liste, une action sans mot ou d'un mot inconnu répond vrai.
 */
export function ruleActionsNeedDelete(then: readonly { readonly kind: string }[]): boolean {
  if (!Array.isArray(then)) return true;
  return then.some((action) => {
    const kind: unknown = action === null || typeof action !== 'object' ? undefined : (action as { kind?: unknown }).kind;
    return typeof kind !== 'string' || kind === 'archive' || !KNOWN_ACTION_KINDS.has(kind);
  });
}

/* ------------------------------------------------- S2c-2a, point A : écritures qui suppriment « selon le paramètre » */

/**
 * Écritures que la Modification ouvre, mais qui, **pour certaines valeurs de paramètre**, font disparaître ou revenir une
 * chose entière (S2c, règle commune, « selon le paramètre »). Pour chacune : la méthode **dont le droit est alors exigé**
 * en plus (décisions de la coordination après S2c-1, D-276). `decide` ne voit pas les paramètres d'un appel : le service
 * appellera la fonction pure de la méthode (S3a) et, si elle répond vrai, exigera ce droit.
 *
 * - `automation.setDueRepeat` → `items.delete` **sur la carte** (`dueRepeatNeedsDelete`) : la Suppression sur la rubrique
 *   de la carte. `automation.archiveRepeat`, méthode de projet, n'est pas la bonne référence (la série d'une carte suit la
 *   carte).
 * - `survey.open` → `survey.removeResponse` (`surveyOpenNeedsDelete`).
 * - `survey.answer`, `survey.importResponse` → `survey.removeResponse` (`surveyAnswerNeedsDelete`).
 * - `documents.updateTemplate` → `documents.discardTemplateDraft` (`templateUpdateNeedsDelete`) : la Suppression **hors des
 *   projets** (`PROFILE_OUTSIDE_PROJECT_DELETE_METHODS`), les deux méthodes étant hors des projets ; seule méthode exigée qui
 *   ne soit ni dans `PROFILE_DELETE_METHODS` ni `items.delete` (décision de la coordination après S2c-2b, demande 1).
 * - `timesheets.setFor` → `timesheets.erasePerson` (`timesheetEntriesNeedDelete`) : la Suppression de Temps, même rubrique.
 *   `timesheets.set` (ses propres heures) n'y est pas : remettre sa propre case à zéro reste une Modification.
 *
 * `connectors.apply` n'y est pas : son service redécide déjà `items.delete` pour le compte (demande 2 de S2c-1).
 * Les cinq fonctions ne valent qu'**à l'origine** : le droit du rejeu se tranche en S3b. Rien n'est branché ici.
 */
export const PROFILE_PARAMETER_DELETE_METHODS: Readonly<Record<string, string>> = {
  'automation.setDueRepeat': 'items.delete',
  'survey.open': 'survey.removeResponse',
  'survey.answer': 'survey.removeResponse',
  'survey.importResponse': 'survey.removeResponse',
  'documents.updateTemplate': 'documents.discardTemplateDraft',
  'timesheets.setFor': 'timesheets.erasePerson',
};

/**
 * Vrai si régler la répétition de l'échéance d'une carte (`automation.setDueRepeat`) **met de côté** sa série ou la **fait
 * revenir** : le service exigera alors le droit de `items.delete` sur la carte (`PROFILE_PARAMETER_DELETE_METHODS`).
 *
 * - `rule` : `null` (ne plus répéter) ou toute autre valeur (une règle donnée) ; elle n'est pas validée ici.
 * - `existing` : `'none'` aucune série pour la carte ; `'active'` série **non mise de côté**, en marche ou en pause
 *   (`archived_at` nul) ; `'aside'` série mise de côté.
 *
 * Vrai pour (`null`, `'active'`) : la série est mise de côté ; et pour (règle, `'aside'`) : elle revient. Faux pour
 * (`null`, `'none'`) et (`null`, `'aside'`) : rien ne change ; pour (règle, `'none'`) : une série est créée ; pour (règle,
 * `'active'`) : une valeur est réglée.
 *
 * Au plus prudent : tout autre `existing` répond vrai, `'paused'` et `'unreadable'` compris — le service traduit l'état
 * qu'il lit vers ces trois mots, il ne passe pas son état interne.
 */
export function dueRepeatNeedsDelete(input: { readonly rule: unknown; readonly existing: 'none' | 'active' | 'aside' }): boolean {
  if (input === null || typeof input !== 'object') return true;
  const existing: unknown = input.existing;
  if (existing === 'none') return false;
  if (existing === 'active') return input.rule === null;
  if (existing === 'aside') return input.rule !== null;
  return true;
}

/**
 * Vrai si ouvrir un sondage (`survey.open`) **jette des bulletins** anonymes non comptés d'une ouverture précédente : le
 * service exigera alors le droit de `survey.removeResponse`. Pour un objet, vrai si et seulement si `discardBallots === true` ;
 * une entrée qui n'est pas un objet répond vrai, comme les deux autres fonctions (au plus prudent). Pour toute autre valeur
 * de `discardBallots` le service ne jette rien (il refuse l'ouverture s'il tient des bulletins).
 */
export function surveyOpenNeedsDelete(input: { readonly discardBallots?: boolean | undefined }): boolean {
  if (input === null || typeof input !== 'object') return true;
  return input.discardBallots === true;
}

/**
 * Vrai si saisir ou importer une réponse nominative (`survey.answer`, `survey.importResponse`) **remplace** les réponses
 * déjà posées sous le même nom, effacées sans retour : le service exigera alors le droit de `survey.removeResponse`.
 *
 * Faux sans choix (`undefined`) et pour `'keep'` (garder les deux). Vrai pour `'replace'` — **même si aucune réponse ne
 * porte ce nom** : prudence assumée, la fonction ne voit pas les réponses (S3a peut affiner au service). Au plus prudent :
 * toute autre valeur répond vrai.
 */
export function surveyAnswerNeedsDelete(input: { readonly onDuplicate?: 'replace' | 'keep' | undefined }): boolean {
  if (input === null || typeof input !== 'object') return true;
  const onDuplicate: unknown = input.onDuplicate;
  return onDuplicate !== undefined && onDuplicate !== 'keep';
}

/**
 * Vrai si modifier un modèle de documents (`documents.updateTemplate`) peut l'**archiver** ou le **faire revenir** : le
 * service exigera alors le droit de `documents.discardTemplateDraft` (Suppression hors des projets).
 *
 * Faux sans `archived` (`undefined`) : seuls le nom ou la description changent. Vrai dès que `archived` est donné — `true`
 * archive, `false` fait revenir (src/backend/modules/documents/service.ts l. 1993-1994) — **même si le modèle est déjà dans
 * cet état** : prudence assumée, la fonction ne voit pas le modèle (le service peut affiner sur l'état courant). Au plus
 * prudent : toute autre valeur de `archived` répond vrai, `null` compris, et une entrée qui n'est pas un objet aussi.
 */
export function templateUpdateNeedsDelete(input: { readonly archived?: boolean | undefined }): boolean {
  if (input === null || typeof input !== 'object') return true;
  const archived: unknown = input.archived;
  return archived !== undefined;
}

/**
 * Vrai si saisir les temps d'une autre personne (`timesheets.setFor`) peut **effacer une ligne d'heures** : le service
 * exigera alors le droit de `timesheets.erasePerson` (Suppression de Temps).
 *
 * Le service retire la ligne d'une case dont la quantité est `null`, ou nulle ou négative **après son arrondi au centième**
 * (`roundAmount`, src/backend/modules/timesheets/service.ts l. 553, 557, 580-581) : le même arrondi est appliqué ici, par la
 * même fonction (0,004 efface, 0,005 écrit 0,01). Vrai dès qu'une case est dans ce cas — **même si aucune ligne n'existe**
 * pour elle, et même pour sa propre personne : prudence assumée, la fonction ne voit ni les lignes ni le compte (le service
 * peut affiner). Faux pour un tableau vide et quand toutes les cases portent un nombre fini strictement positif après
 * l'arrondi.
 *
 * Au plus prudent : répond vrai si l'entrée n'est pas un objet, si `entries` n'est pas un tableau, si une case n'est pas un
 * objet (`null`, texte, case absente d'un tableau à trous : parcours par indice, `some` les sauterait) ou si sa quantité
 * n'est pas un nombre fini (`undefined`, `NaN`, `Infinity`, texte, booléen).
 */
export function timesheetEntriesNeedDelete(input: { readonly entries: readonly { readonly quantity: number | null }[] }): boolean {
  if (input === null || typeof input !== 'object') return true;
  const entries: unknown = input.entries;
  if (!Array.isArray(entries)) return true;
  for (let i = 0; i < entries.length; i += 1) {
    const cell: unknown = entries[i];
    if (cell === null || typeof cell !== 'object') return true;
    const quantity: unknown = (cell as { quantity?: unknown }).quantity;
    if (typeof quantity !== 'number' || !Number.isFinite(quantity)) return true;
    if (!(roundAmount(quantity) > 0)) return true;
  }
  return false;
}

/* --------------------------------------------------------------------------------------- S2b, point 4 : mots des refus */

export interface ProfileRefusalInput {
  /** Nom du compte refusé. */
  accountName: string;
  /** Libellé de la capacité au catalogue (« Supprimer un objet ») : jamais un nom de méthode. */
  label: string;
  /** Rubrique où le droit manque ; `'toutes'` : toutes les rubriques ; `null` : la phrase du milieu est omise. */
  rubric: AccessRubricKey | 'toutes' | null;
  /** Droit qui manque. */
  right: AccessRight;
}

const RUBRIC_KEYS: ReadonlySet<unknown> = new Set(ACCESS_RUBRICS);
const RIGHT_KEYS: ReadonlySet<unknown> = new Set(Object.keys(PROFILE_RIGHT_LABELS));

/**
 * Phrase d'un refus des droits simples (conception § 2.2 ; mots complétés par la coordination, réversibles) :
 * « le compte « Paul » ne peut pas : Supprimer un objet. Il faut la Suppression sur « Tâches ». Demandez ce droit à une
 * personne qui gère les accès du projet. »
 *
 * Fonction pure, **non branchée** : `decide` garde ses mots d'aujourd'hui, le branchement est pour S3a. La phrase ne dit
 * que le nom du compte, le libellé du catalogue, le droit et le libellé de la rubrique : jamais un nom d'élément, une clé
 * de type, une clé de rubrique ni un identifiant. Une rubrique ou un droit qui n'est pas une valeur connue n'est jamais
 * recopié : la phrase du milieu est omise. La Lecture porte sur le projet entier : la rubrique reçue n'est alors pas dite
 * (*choix à confirmer par la coordination*).
 */
export function profileRefusalText(input: ProfileRefusalInput): string {
  const { accountName, label, rubric, right } = input;
  const head = `le compte « ${accountName} » ne peut pas : ${label}.`;
  const tail = 'Demandez ce droit à une personne qui gère les accès du projet.';
  let middle: string | null = null;
  if (rubric !== null && RIGHT_KEYS.has(right)) {
    if (right === 'read') middle = rubric === 'toutes' || RUBRIC_KEYS.has(rubric) ? 'Il faut la Lecture du projet.' : null;
    else if (rubric === 'toutes') middle = `Il faut la ${PROFILE_RIGHT_LABELS[right]} sur toutes les rubriques.`;
    else if (RUBRIC_KEYS.has(rubric)) middle = `Il faut la ${PROFILE_RIGHT_LABELS[right]} sur « ${PROFILE_RUBRIC_LABELS[rubric].label} ».`;
  }
  return middle === null ? `${head} ${tail}` : `${head} ${middle} ${tail}`;
}
