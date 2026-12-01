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
 */
export const PROFILE_EDIT_METHODS: Readonly<Record<string, string | null>> = {
  // Un élément (le droit est exigé sur la rubrique du type de l’élément).
  'assistantFill.fill': null,
  'assistantFill.undo': null,
  'automation.setDueRepeat': null,
  'board.placeCard': null,
  'board.saveTemplate': null,
  'board.setDone': null,
  'cardfile.add': null,
  'checklist.add': null,
  'checklist.addList': null,
  'checklist.markConverted': null,
  'checklist.move': null,
  'checklist.moveList': null,
  'checklist.remove': null,
  'checklist.removeList': null,
  'checklist.rename': null,
  'checklist.renameList': null,
  'checklist.setDetails': null,
  'checklist.toggle': null,
  'comment.add': null,
  'comment.edit': null,
  'comment.remove': null,
  'items.create': null,
  'items.reorder': null,
  'items.setParent': null,
  'items.transition': null,
  'items.update': null,
  'label.attach': null,
  'label.detach': null,
  'proposals.accept': null,
  'proposals.create': null,
  'proposals.reject': null,
  // Toutes les rubriques d’éléments.
  'automation.beginRun': null,
  'automation.finishRun': null,
  'automation.markUndone': null,
  'board.moveAllCards': null,
  'board.moveCards': null,
  'board.sortColumn': null,
  'connectors.apply': null,
  'connectors.create': null,
  'connectors.m365Agenda': null,
  'connectors.m365InvitePreview': null,
  'connectors.m365InviteSend': null,
  'connectors.m365MailPreview': null,
  'connectors.m365MailSend': null,
  'connectors.run': null,
  'connectors.testRemote': null,
  'connectors.update': null,
  'imports.apply': null,
  'imports.execute': null,
  'imports.mappings.delete': null,
  'imports.mappings.save': null,
  'imports.recordDocuments': null,
  'label.create': null,
  'label.setOnCards': null,
  'links.create': null,
  'links.update': null,
  'providers.ask': null,
  'providers.run': null,
  'recordingShares.publishProposals': null,
  'recordings.extractActions': null,
  'rule.begin': null,
  'rule.claimFired': null,
  'rule.finish': null,
  'rule.skip': null,
  // Projet et étapes.
  'analysis.create': null,
  'analysis.update': null,
  'automation.saveButton': null,
  'automation.saveRepeat': null,
  'automation.setPaused': null,
  'baselines.apply': null,
  'baselines.capture': null,
  'board.copyColumn': null,
  'board.createColumn': null,
  'board.createColumns': null,
  'board.resetDisplay': null,
  'board.setDisplay': null,
  'board.setIntakeColumn': null,
  'board.setLimit': null,
  'board.updateColumn': null,
  'communications.copyStandard': null,
  'communications.create': null,
  'communications.update': null,
  'label.update': null,
  'mailsend.setProjectPhrase': null,
  'phases.assignRole': null,
  'phases.decide': null,
  'phases.plan': null,
  'projects.update': null,
  'report.create': null,
  'report.record': null,
  'report.update': null,
  'rule.create': null,
  'rule.setCap': null,
  'rule.update': null,
  'survey.answer': null,
  'survey.castBallot': null,
  'survey.checkUrn': null,
  'survey.close': null,
  'survey.copy': null,
  'survey.create': null,
  'survey.exportForm': null,
  'survey.exportResponses': null,
  'survey.importResponse': null,
  'survey.open': null,
  'survey.recordClosing': null,
  'survey.responses': null,
  'survey.update': null,
  // Réunions (S2c-2).
  'meetings.acceptProposal': null,
  'meetings.addAgendaPoint': null,
  'meetings.addAttachment': null,
  'meetings.addParticipant': null,
  'meetings.createProposal': null,
  'meetings.generateMinutes': null,
  'meetings.moveAgendaPoint': null,
  'meetings.publishMinutes': null,
  'meetings.rejectProposal': null,
  'meetings.removeAgendaPoint': null,
  'meetings.removeParticipant': null,
  'meetings.restoreAttachmentFile': null,
  'meetings.saveMinutesDraft': null,
  'meetings.schedule': null,
  'meetings.setMeetingType': null,
  'meetings.setMinutesMode': null,
  'meetings.setSpokenMark': null,
  'meetings.updateAgendaPoint': null,
  'meetings.updateNotes': null,
  'meetings.updateParticipant': null,
  'recordingShares.preview': null,
  'recordingShares.publish': null,
  'recordingShares.purge': null,
  'recordingShares.requestGrant': null,
  'recordingShares.stop': null,
  'recordings.abortCapture': null,
  'recordings.appendCapture': null,
  'recordings.correctTranscript': null,
  'recordings.importAudio': null,
  'recordings.pauseCapture': null,
  'recordings.recordConsent': null,
  'recordings.recoverCapture': null,
  'recordings.resumeCapture': null,
  'recordings.startCapture': null,
  'recordings.stopCapture': null,
  'recordings.transcribe': null,
  // Documents (S2c-2).
  'docReview.changeVisa': null,
  'docReview.close': null,
  'docReview.giveVisa': null,
  'docReview.inscribeVisa': null,
  'docReview.open': null,
  'documents.applyDivergence': null,
  'documents.createDiagram': null,
  'documents.generate': null,
  'documents.importFile': null,
  'documents.importVersion': null,
  'documents.recordCreation': null,
  'documents.recordVersion': null,
  'documents.saveDiagramVersion': null,
  'documents.syncExternal': null,
  // Temps (S2c-2).
  'finance.setCapacity': null,
  'resources.assign': null,
  'timesheets.approve': null,
  'timesheets.refuse': null,
  'timesheets.setFor': null,
  'timesheets.setReviewSettings': null,
  'timesheets.unapprove': null,
  // Hors des projets (S2c-2).
  'boardmodel.save': null,
  'documents.addFromLibrary': null,
  'documents.associateTemplate': null,
  'documents.copyTemplate': null,
  'documents.dissociateTemplate': null,
  'documents.importTemplate': null,
  'documents.importTemplateVersion': null,
  'documents.recordTemplate': null,
  'documents.recordTemplateVersion': null,
  'documents.setBindings': null,
  'documents.setDeliverableTemplate': null,
  'documents.updateTemplate': null,
  'methods.createDraft': null,
  'methods.updateDraft': null,
  'packs.create': null,
  'packs.import': null,
  'packs.record': null,
  'portfolio.saveCriterion': null,
  'portfolio.setCapacity': null,
  // Tenir la liste des personnes (S2c-2).
  'people.add': null,
  'people.markDistinct': null,
  'people.rename': null,
  'people.setAccount': null,
  'people.unmarkDistinct': null,
  'people.unmerge': null,
  // Ses propres heures (S2c-2).
  'timesheets.set': null,
  'timesheets.setRemaining': null,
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
