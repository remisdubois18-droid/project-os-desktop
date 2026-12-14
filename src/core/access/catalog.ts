/**
 * Catalogue des capacités (chantier K, résolution RC-03). Une capacité = une méthode d'API ; le catalogue est
 * **déduit** de toutes les méthodes connues (`API_MODULE_PARAMS`) : une méthode ajoutée par un autre chantier y
 * figure sans rien modifier. Ce fichier est le **seul** emplacement des précisions (libellé, nature, groupe,
 * résolution de la portée, méthodes toujours permises). Une méthode sans précision relève de la **règle par défaut** :
 * portée « espace », traitée comme une écriture, accordée seulement par une permission explicite (son nom, le groupe
 * `default` ou « toutes les capacités ») ; jamais permise par défaut en mode équipe.
 */
import type { AccessGroup, AccessNature, CapabilityEntry } from '../contracts/api/access';
import { targetRuleText, type TargetRule } from './targets';

export interface CapabilityPrecision {
  label: string;
  nature: AccessNature;
  group: string;
  target: TargetRule;
  /**
   * Liste de l'espace utile à toute personne qui travaille dans l'espace (liste des projets, des méthodes) : accordée
   * si le compte a cette capacité sur au moins une portée. Les résultats ne sont pas filtrés (limite écrite).
   */
  anyScope?: boolean;
  /**
   * Accordée à tout compte actif de l'équipe (P1a, RC-16 : tout compte crée ses projets), même sans aucune attribution
   * (un compte neuf n'a aucune permission « de n'importe quelle portée » : `anyScope` ne suffit pas). Réservé aux
   * méthodes qui n'ouvrent aucune donnée de projet **par elles-mêmes** : créer un projet, lister les projets (résultat
   * filtré), lister et lire les méthodes, chercher (`search.run` : résultat filtré objet par objet et champ par champ, T10).
   * Aussi les trois réglages du poste des disques montés sans lettre, `workspace.mounts`, `workspace.allowMount` et
   * `workspace.forgetMount` (D-234, « tout compte du poste » ; lecture d'ORCH, à confirmer) : leur résultat est filtré (le titre
   * d'un document ou le nom d'un modèle n'est rendu qu'au compte qui lit ce dossier).
   * Aucune méthode « toujours permise » en plus.
   */
  anyAccount?: boolean;
  /** Motif d'une méthode **toujours permise** (liste courte et justifiée). */
  always?: string;
  /**
   * Méthode toujours permise dont le service décide lui-même pour le compte de l'appel (« chacun écrit les siens ») : le contrôle
   * d'accès résout quand même ce compte (`callerAccount`), pour que le refus d'un compte protégé dont le code a perdu son
   * vérificateur (coffre vide ou verrouillé) vaille aussi ici, sans rien inscrire (Demande 24 de CAL-c, D-158).
   */
  callerChecked?: boolean;
  /**
   * Paramètres qui désignent un fichier source copié ou lu par la méthode (R2-K-5, M2-K-1) : chacun doit aussi être
   * couvert par une lecture de l'élément dont il dépend (selon son dossier) ou par « Ouvrir un fichier de l'espace »
   * (`fileReaders`, module `access`) ; un fichier hors de l'espace reste permis.
   */
  sources?: string[];
  /**
   * Capacité dont cette méthode **suit le droit** (REP-IMP-4, A) : une attribution « par capacité » de la méthode citée
   * couvre aussi celle-ci, avec la même portée. Réservé à une méthode qui ne s'appelle jamais directement (rejeu de la
   * synchronisation, `REPLAY_ONLY_METHODS`) : l'équivalence n'ouvre donc aucun appel nouveau. Une **liste** nomme plusieurs
   * capacités (DOC-0 : une méthode « enregistrer » remplace plusieurs gestes) : l'attribution de l'une quelconque couvre la
   * méthode ; le type `string` reste accepté.
   */
  equivalentTo?: string | readonly string[];
  /** Précision ajoutée au texte de portée (limite écrite, appels imbriqués). */
  note?: string;
}

/** Précision complète d'une méthode, précisée ou par défaut. */
export interface CapabilityRule extends CapabilityPrecision {
  method: string;
  module: string;
  status: CapabilityEntry['status'];
}

export const DEFAULT_GROUP = 'default';

export const ACCESS_GROUPS: AccessGroup[] = [
  { key: 'workspace', label: 'Espace et poste' },
  { key: 'methods', label: 'Méthodes' },
  { key: 'projects', label: 'Projets' },
  { key: 'items', label: 'Objets' },
  { key: 'links', label: 'Liens' },
  { key: 'proposals', label: 'Propositions' },
  { key: 'milestones', label: 'Étapes, jalons et références' },
  { key: 'history', label: 'Historique et journal' },
  { key: 'backup', label: 'Sauvegardes et exports' },
  { key: 'studio', label: 'Studio (packs de méthodes)' },
  { key: 'packs', label: 'Packs d’éléments (workflows, formulaires, références de modèles)' },
  { key: 'meetings', label: 'Réunions' },
  { key: 'documents', label: 'Documents des projets' },
  { key: 'templates', label: 'Modèles de documents' },
  { key: 'risks', label: 'Risques' },
  { key: 'finance', label: 'Budget et charge' },
  { key: 'portfolio', label: 'Portefeuille' },
  { key: 'workcal', label: 'Jours de travail' },
  { key: 'imports', label: 'Imports' },
  { key: 'extensions', label: 'Extensions' },
  { key: 'connectors', label: 'Connecteurs' },
  { key: 'providers', label: 'Utilisation de l’IA' },
  { key: 'recordings', label: 'Enregistrements et transcriptions' },
  { key: 'files', label: 'Fichiers de l’espace' },
  { key: 'access', label: 'Comptes et droits' },
  { key: 'sync', label: 'Point de synchronisation de l’équipe' },
  { key: 'interface', label: 'Disposition de l’interface' },
  { key: 'communications', label: 'Communications' },
  { key: 'checklist', label: 'Listes à cocher des actions' },
  { key: DEFAULT_GROUP, label: 'Méthodes sans précision (règle par défaut)' },
];

const WS: TargetRule = { kind: 'workspace' };
const project = (param = 'projectId', typeParam?: string): TargetRule => (typeParam ? { kind: 'project', param, typeParam } : { kind: 'project', param });
const optProject = (param = 'projectId'): TargetRule => ({ kind: 'optionalProject', param });
const item = (param = 'id'): TargetRule => ({ kind: 'item', param });
/** Panneau d'extension : projet du panneau, ou l'espace pour l'accueil (N-8, LK4-2). */
const PANEL: TargetRule = { kind: 'optionalProject', param: 'projectId', workspaceWhen: { param: 'placement', value: 'workspace' } };
const entity = (param = 'id'): TargetRule => ({ kind: 'entity', param });
/** Entité tenue par un module : cible demandée d'abord au module (M2R2-K-3). */
const moduleEntity = (param = 'id'): TargetRule => ({ kind: 'moduleEntity', param });

type P = CapabilityPrecision;
const r = (label: string, group: string, target: TargetRule = WS, extra: Partial<P> = {}): P => ({ label, nature: 'read', group, target, ...extra });
const w = (label: string, group: string, target: TargetRule = WS, extra: Partial<P> = {}): P => ({ label, nature: 'write', group, target, ...extra });
const a = (label: string, group: string, target: TargetRule = WS): P => ({ label, nature: 'admin', group, target });
const always = (label: string, group: string, reason: string, nature: AccessNature = 'read'): P => ({ label, nature, group, target: WS, always: reason });

const POSTE = 'Concerne le poste (profil, espaces récents, dialogues), pas les données de l’espace.';
const PRESSE_PAPIERS = 'Concerne le presse-papiers du poste (secret copié puis effacé par le processus principal, jamais gardé), pas les données de l’espace.';
const OPENING = 'Ouvrir, créer ou fermer un espace : le contrôle s’applique ensuite aux données de l’espace ouvert.';
/** Limite de l'extraction (décision M2R3-K-1) : appels imbriqués vers l'assistant, permission du projet. */
const EXTRACTION_NOTE = 'demande aussi « Préparer une demande à un assistant » (préparation) ou « Envoyer une demande à un assistant » (extraction) sur le projet : une permission limitée à la réunion ne suffit pas';
const ACCOUNT = 'Nécessaire pour choisir son compte et connaître ses propres droits.';
const OWN_ANSWERS = 'Réponses de l’assistant gardées sur ce poste, réservées au compte choisi : jamais celle d’un autre compte ; les droits de lecture du projet sont relus à chaque appel (réponse masquée sinon).';
/** Préférences d'interface (ADR-U1, R-51 ; MC71-UC-15, MC73-UA-5) : toujours celles du compte courant ou du poste. */
const OWN_LAYOUT = 'Concerne la disposition de l’interface du compte courant ou de ce poste (menu, accueil, tableaux de bord), jamais celle d’un autre compte ni les données des projets.';
/**
 * Dossier de récupération (T1c de `sync-documents`, D-SD-9 A) : sans précision, ces méthodes prendraient la règle par
 * défaut (écriture, portée espace) et un compte en lecture seule ou dont l'écriture a été retirée ne pourrait ni lister, ni
 * exporter, ni effacer son propre travail non retenu.
 */
const RECOVERY =
  'Présente sur ce poste, à la personne seule, son propre travail jamais accepté par le point (dossier de récupération propre au poste), même après un retrait de droits, comme le journal et les conflits ; seules les entrées du compte choisi, aucune donnée du point (nom du projet et titre en place lus seulement si le compte les lit encore).';

/**
 * Précisions par méthode. Une méthode absente relève de la règle par défaut. Les portées plus fines demandées par un
 * autre chantier sont ajoutées ici par K seul (RC-03).
 */
export const CAPABILITY_PRECISIONS: Readonly<Record<string, CapabilityPrecision>> = {
  /* ---------------------------------------------------------------- Poste et espace */
  'app.info': always('Informations sur l’application', 'workspace', POSTE),
  'app.startup': always('État du démarrage', 'workspace', POSTE),
  'profile.get': always('Lire le profil du poste', 'workspace', POSTE),
  'profile.update': always('Modifier le nom du profil du poste', 'workspace', POSTE, 'write'),
  // F2 : état du nom de session du poste, et confirmation sans saisie au premier geste de partage (comme `profile.get` et `profile.update`).
  'profile.nameStatus': always('Lire l’état du nom du profil du poste', 'workspace', POSTE),
  'profile.confirmName': always('Confirmer le nom du profil du poste', 'workspace', POSTE, 'write'),
  'workspace.current': always('Espace ouvert', 'workspace', OPENING),
  'workspace.recent': always('Espaces récents', 'workspace', POSTE),
  'workspace.suggestDirectory': always('Proposer un dossier', 'workspace', POSTE),
  'workspace.create': always('Créer un espace', 'workspace', OPENING, 'write'),
  'workspace.open': always('Ouvrir un espace', 'workspace', OPENING),
  'workspace.keyStatus': always('Voir le chiffrement de l’espace', 'workspace', OPENING),
  'workspace.setPassword': always('Choisir le mot de passe de l’espace', 'workspace', OPENING, 'write'),
  'workspace.close': always('Fermer l’espace', 'workspace', OPENING),
  'workspace.cancelOpening': always('Annuler une ouverture', 'workspace', OPENING),
  'workspace.forgetRecent': always('Oublier un espace récent', 'workspace', POSTE, 'write'),
  'workspace.rename': a('Renommer l’espace', 'workspace'),
  // D233-DISQUE-SANS-LETTRE, réglages du poste. Décision du propriétaire du 2026-11-16 (D-234, point 17 (a)) : « tout compte du poste »
  // peut lever le refus. Lecture d'ORCH, réversible, à confirmer : tout compte actif choisi sur ce poste, même en lecture seule, limité à
  // un projet ou sans attribution, par la marque `anyAccount` sur les trois méthodes (voir, autoriser, retirer), **jamais** par une entrée
  // `always` : un poste sans compte choisi ou un compte désactivé ne lève pas le refus, la trace nomme toujours un compte actif, et le
  // plafond des méthodes toujours permises (85, `tests/unit/access.test.ts`) n'est pas relevé. Le résultat des trois méthodes est filtré
  // par `filterResult` du module des droits : le titre d'un document ou le nom d'un modèle n'est rendu qu'au compte qui lit ce dossier.
  'workspace.mounts': r('Voir les disques montés sans lettre de ce poste', 'documents', WS, { anyAccount: true }),
  'workspace.allowMount': w('Autoriser sur ce poste un disque monté sans lettre', 'documents', WS, { anyAccount: true }),
  'workspace.forgetMount': w('Retirer l’autorisation d’un disque monté sans lettre sur ce poste', 'documents', WS, { anyAccount: true }),
  'shell.chooseDirectory': always('Choisir un dossier', 'workspace', POSTE),
  'shell.chooseFile': always('Choisir un fichier', 'workspace', POSTE),
  'shell.chooseSaveFile': always('Choisir un fichier à enregistrer', 'workspace', POSTE),
  // R-6 (vague 7) : même règle que `shell.chooseSaveFile` (dialogue du poste) ; sans effet tant que R n'est pas intégré.
  'shell.chooseSaveTarget': always('Choisir l’emplacement d’un enregistrement', 'workspace', POSTE),
  // Presse-papiers du poste (demande P-8) : copie d'un secret (jeton) par le processus principal, effacée après un délai ;
  // concerne le poste, aucune donnée de l'espace lue ni écrite. Écriture (presse-papiers modifié).
  'shell.copySecret': always('Copier un secret dans le presse-papiers du poste', 'workspace', PRESSE_PAPIERS, 'write'),
  'shell.clearCopiedSecret': always('Vider le presse-papiers du secret copié', 'workspace', PRESSE_PAPIERS, 'write'),
  // P3a : rappel de bureau ; cinq nombres bornés reçus, texte composé par le processus principal, aucune donnée de l'espace lue.
  'shell.notifyDesktop': always('Afficher un rappel de bureau (nombres seulement)', 'workspace', POSTE),
  // A4 : interrupteur et fréquence des rappels, réglages de ce poste (settings.json), jamais synchronisés.
  'shell.getReminderSettings': always('Lire les réglages des rappels de ce poste', 'workspace', POSTE),
  'shell.setReminderSettings': always('Régler les rappels de ce poste (interrupteur, fréquence)', 'workspace', POSTE, 'write'),
  // TL1B : notification et « Me prévenir » des rappels des cartes du tableau, réglages de ce poste (settings.json), jamais synchronisés.
  'shell.getBoardReminderSettings': always('Lire les réglages des rappels des cartes du tableau de ce poste', 'workspace', POSTE),
  'shell.setBoardReminderSettings': always('Régler les rappels des cartes du tableau de ce poste (notification, avance)', 'workspace', POSTE, 'write'),
  'shell.getShortcutSettings': always('Lire le réglage des touches f et x du filtre de ce poste', 'workspace', POSTE),
  'shell.setShortcutSettings': always('Régler les touches f et x du filtre de ce poste (activées ou non)', 'workspace', POSTE, 'write'),
  // TL1B : notification des cartes du tableau ; deux nombres bornés reçus, texte composé par le processus principal, aucune donnée de l'espace lue.
  // SM-05 : journal technique du poste (lignes sans donnée de l'espace) ; lecture de l'espace exigée (le plafond des « toujours permises » reste à 83) ; destination choisie par la personne, jamais dans l'espace.
  'techlog.export': r('Exporter le journal technique de ce poste', 'workspace'),
  'shell.notifyBoardCards': always('Afficher la notification des cartes du tableau (nombres seulement)', 'workspace', POSTE),
  // EDITEUR (EDITEUR-D1, CH-129) : lien d'une description ouvert après une confirmation posée par le processus principal, qui rejuge
  // l'adresse (https, http, mailto) ; aucune donnée de l'espace lue ni écrite, rien de journalisé.
  'shell.openExternal': always('Ouvrir un lien dans le navigateur ou la messagerie du poste', 'workspace', POSTE),
  // Coffre des secrets du poste (CH-87, SEC-01) : réglage du poste lui-même, jamais les données de l'espace.
  'vault.status': always('Lire l’état du coffre des secrets', 'workspace', POSTE),
  'vault.create': always('Créer un coffre applicatif', 'workspace', POSTE, 'write'),
  'vault.declare': always('Déclarer un coffre applicatif existant', 'workspace', POSTE, 'write'),
  'vault.unlock': always('Déverrouiller le coffre applicatif', 'workspace', POSTE, 'write'),
  'vault.lock': always('Verrouiller le coffre applicatif', 'workspace', POSTE, 'write'),
  'vault.forget': always('Retirer la déclaration du coffre applicatif', 'workspace', POSTE, 'write'),
  // CH-101 : bascule consentie des secrets du fichier historique `secrets.json` vers le coffre
  // applicatif déverrouillé — même motif que les autres méthodes `vault.*` (réglage du poste).
  'vault.migrateSecrets': always('Migrer les secrets de l’ancien fichier vers le coffre applicatif', 'workspace', POSTE, 'write'),
  'vault.acceptRisk': always('Accepter le risque « sans coffre chiffré »', 'workspace', POSTE, 'write'),
  'vault.revokeRisk': always('Retirer l’acceptation du risque « sans coffre »', 'workspace', POSTE, 'write'),
  'shell.openPath': r('Ouvrir un fichier de l’espace', 'files', { kind: 'path', param: 'path', outside: 'unresolved' }, { anyScope: true }),
  'shell.showItemInFolder': r('Montrer un fichier de l’espace', 'files', { kind: 'path', param: 'path', outside: 'unresolved' }, { anyScope: true }),

  /* ---------------------------------------------------------------- Méthodes */
  'methods.list': r('Lister les méthodes', 'methods', WS, { anyScope: true, anyAccount: true }),
  'methods.get': r('Lire une méthode', 'methods', WS, { anyScope: true, anyAccount: true }),
  'methods.validate': r('Contrôler une définition de méthode', 'methods'),
  'methods.createDraft': w('Créer un brouillon de méthode', 'methods'),
  'methods.updateDraft': w('Modifier un brouillon de méthode', 'methods'),
  'methods.deleteDraft': w('Archiver un brouillon de méthode (ancien appel)', 'methods'),
  'methods.archiveDraft': w('Archiver un brouillon de méthode', 'methods'),
  'methods.restoreDraft': w('Restaurer un brouillon de méthode archivé', 'methods'),
  // SM-11 : jamais `anyAccount` (D-31/RC-16 ne le justifie que pour créer un projet) : un compte sans attribution ne lit ni noms ni auteurs.
  'methods.archivedDrafts': r('Lister les brouillons de méthode archivés', 'methods', WS, { anyScope: true }),
  'methods.publish': a('Publier une version de méthode', 'methods'),
  'methods.deprecate': a('Archiver une version de méthode', 'methods'),
  'methods.reinstate': a('Restaurer une version de méthode archivée', 'methods'),
  'methods.importDefinition': a('Importer une définition de méthode', 'methods'),

  /* ---------------------------------------------------------------- Projets */
  'projects.list': r('Lister les projets', 'projects', WS, { anyScope: true, anyAccount: true }),
  'projects.get': r('Lire un projet', 'projects', project('id')),
  'projects.columnValues': r('Lire les colonnes calculées', 'projects', project()),
  'projects.create': w('Créer un projet', 'projects', WS, { anyAccount: true }),
  'projects.update': w('Modifier un projet', 'projects', project('id')),
  'projects.migrationPlan': r('Préparer une migration de méthode', 'projects', project('id')),
  'projects.migrate': w('Migrer un projet vers une autre version de méthode', 'projects', project('id')),
  'projects.migrations': r('Lire les migrations d’un projet', 'projects', project('id')),
  'projects.resolutions': r('Lire les éléments tranchés au changement de version', 'projects', project('id')),
  'projects.resolveLeftBehind': w('Changer la décision sur un élément resté derrière le projet', 'projects', project('id')),
  'projects.revertMigration': w('Annuler une migration', 'projects', project('id')),
  'projects.closureOverview': r('Préparer la clôture', 'projects', project('id')),
  'projects.close': w('Clôturer un projet', 'projects', project('id')),
  'projects.reopen': w('Rouvrir un projet', 'projects', project('id')),
  'projects.archive': w('Archiver un projet', 'projects', project('id')),
  'projects.unarchive': w('Sortir un projet des archives', 'projects', project('id')),
  'projects.delete': w('Supprimer un projet', 'projects', project('id')),
  'projects.restore': w('Restaurer un projet', 'projects', project('id')),

  /* ---------------------------------------------------------------- Phases, jalons, références */
  'baselines.list': r('Lister les références', 'milestones', project()),
  'baselines.capture': w('Prendre une référence', 'milestones', project()),
  'baselines.compare': r('Comparer à une référence', 'milestones', project()),
  // CAL-h (D-175) : jours non travaillés des responsables, pour « ceux qui lisent ce planning » (D-136 Q2 (1)) ; groupe « Objets » parce qu'ils lisent ses éléments.
  // Jamais « toujours permise » ; réduite aux éléments lus par le filtre du module `access`.
  'planning.workdays': r('Lire les jours non travaillés des responsables au planning', 'items', project()),
  // Rejeu seul (S3 de `COLLAB_CONFLITS`) : jamais appelable directement ; le droit exigé est exactement celui de « Prendre une référence ».
  'baselines.apply': w('Appliquer une référence reçue d’un autre poste (rejeu de la synchronisation)', 'milestones', project(), { equivalentTo: 'baselines.capture' }),
  'phases.overview': r('Lire les étapes et jalons', 'milestones', project()),
  'phases.decide': w('Décider d’un jalon', 'milestones', project()),
  'phases.plan': w('Planifier un jalon', 'milestones', project()),
  // Rôles de projet (ADR-R7, QA-06) : configuration du projet, écriture sur le projet (même groupe que `projects.update`) :
  // accordée au responsable de projet, pas au contributeur ; portée du projet (la vue des droits dit la même chose que la
  // décision, MC13-Q-2).
  'phases.assignRole': w('Attribuer un rôle de projet', 'projects', project()),

  /* ---------------------------------------------------------------- Objets, liens, propositions */
  'items.list': r('Lister les objets', 'items', project('projectId', 'typeKeys')),
  'items.get': r('Lire un objet', 'items', item()),
  'items.create': w('Créer un objet', 'items', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }),
  'items.update': w('Modifier un objet', 'items', item()),
  'items.availableTransitions': r('Lire les transitions possibles', 'items', item()),
  'items.transition': w('Changer l’état d’un objet', 'items', item()),
  'items.reorder': w('Changer la place d’une carte', 'items', item()),
  /* BAO-2 (D-259) : découpage du projet (sous-éléments). */
  'items.setParent': w('Changer le parent d’un objet', 'items', item()),
  'items.delete': w('Supprimer un objet', 'items', item()),
  'items.restore': w('Restaurer un objet', 'items', item()),
  'links.list': r('Lister les liens', 'links', project()),
  'links.create': w('Créer un lien', 'links', project()),
  'links.delete': w('Supprimer un lien', 'links', entity()),
  /* GANTT-LIENS (D-258) : type et décalage d'une dépendance ; groupe `links` existant. */
  'links.update': w('Modifier un lien', 'links', entity()),
  'proposals.list': r('Lister les propositions', 'proposals', project()),
  // Revue P3-6, P36-1 : une proposition de modification ou de transition est évaluée sur l'objet visé (objet courant),
  // une proposition de création sur l'objet à créer (projet, type, valeurs proposées).
  'proposals.create': w('Créer une proposition', 'proposals', {
    kind: 'firstOf',
    rules: [item('itemId'), { kind: 'newItem', project: 'projectId', type: 'targetTypeKey', title: 'payload.title', fields: 'payload.fields' }],
  }),
  // P36-2 (décision de K, mission 3) : accepter ou rejeter reste une capacité propre (rôle « Valideur »), évaluée sur
  // l'objet visé (modification, transition) ou sur l'objet à créer (création), pas seulement sur le projet.
  'proposals.accept': w('Accepter une proposition', 'proposals', { kind: 'proposal', param: 'id' }),
  'proposals.reject': w('Rejeter une proposition', 'proposals', { kind: 'proposal', param: 'id' }),

  /* ---------------------------------------------------------------- Historique et journal */
  'history.list': r('Lire l’historique', 'history', { kind: 'firstOf', rules: [project(), entity('entityId')] }),
  'backup.auditQuery': r('Consulter le journal', 'history', optProject()),
  'backup.auditFacets': r('Lire les filtres du journal', 'history'),
  'backup.auditExportCsv': r('Exporter le journal', 'history', optProject()),
  'backup.auditIntegrity': r('Contrôler l’intégrité du journal', 'history'),

  /* ---------------------------------------------------------------- Sauvegardes */
  'backup.create': a('Créer une sauvegarde de l’espace', 'backup'),
  'backup.inspect': r('Examiner une sauvegarde', 'backup', WS, { sources: ['path'] }),
  'backup.restore': a('Restaurer une sauvegarde', 'backup'),
  'backup.exportData': a('Exporter toutes les données', 'backup'),
  // Mandat D-288, s36a1 (S36-a, D-302, D-303) : dossier complet d'un projet, portée espace, comme l'export des données.
  'backup.exportProjectDossier': a('Exporter le dossier d’un projet', 'backup'),
  // Mandat D-288, s36a2 : ouvrir et vérifier un dossier exporté (fichier hors de l'espace), comme « Examiner une sauvegarde ».
  'backup.verifyProjectDossier': r('Ouvrir et vérifier un dossier exporté', 'backup', WS, { sources: ['path'] }),
  'backup.scheduleGet': a('Consulter la sauvegarde programmée', 'backup'),
  'backup.freshness': a('Voir la fraîcheur de la dernière sauvegarde', 'backup'),
  // Mandat D-288, x-b4 (EXT-B4 sans Q9) : lecture seule des pièces du partage ; droit de sauvegarde contrôlé aussi par le gestionnaire.
  'backup.diagnoseDocuments': a('Rejouer le diagnostic des pièces des documents', 'backup'),
  'backup.scheduleSet': a('Régler la sauvegarde programmée', 'backup'),
  'backup.scheduleClear': a('Désactiver la sauvegarde programmée', 'backup'),
  'backup.scheduleRunNow': a('Lancer la sauvegarde programmée maintenant', 'backup'),
  'backup.listAutomatic': r('Lister les sauvegardes automatiques', 'backup'),
  // SAV-6b (SAV-FINALISATION, T-B) : lit seulement un chemin du poste (dossier synchronisé ?), comme `workspace.suggestDirectory`.
  'backup.checkDirectory': always('Signaler un dossier synchronisé', 'backup', POSTE),
  'backup.progress': always('Progression d’une sauvegarde en cours', 'backup', 'Suit une opération déjà autorisée, lancée sur ce poste.'),
  'backup.cancel': always('Annuler une sauvegarde en cours', 'backup', 'Arrête une opération déjà autorisée, lancée sur ce poste.'),

  /* ---------------------------------------------------------------- Studio */
  'studio.exportPack': r('Exporter un pack de méthode', 'studio'),
  'studio.readPack': r('Lire un pack de méthode', 'studio', WS, { sources: ['path'] }),
  'studio.importPack': a('Importer un pack de méthode', 'studio'),
  /* ---------------------------------------------------------------- Packs d'éléments (G, mission 2 ; demande 5 de G) */
  'packs.list': r('Lister les packs d’éléments', 'packs', WS, { anyScope: true }),
  'packs.get': r('Lire un pack d’éléments', 'packs', WS, { anyScope: true }),
  'packs.resolveTemplates': r('Résoudre les modèles d’un pack', 'packs', WS, { anyScope: true }),
  'packs.read': r('Lire un fichier de pack', 'packs', WS, { anyScope: true, sources: ['path'] }),
  'packs.create': w('Créer une version de pack d’éléments', 'packs'),
  'packs.import': w('Importer un pack d’éléments', 'packs', WS, { sources: ['path'] }),
  // Lecture de la bibliothèque et écriture d'un fichier choisi hors de l'espace (aucune écriture de l'espace), comme
  // `studio.exportPack` ; capacité propre, accordable seule.
  'packs.export': r('Exporter un pack d’éléments', 'packs'),
  // Méthode interne de rejeu (DOC-0, contrat seul) : le droit exigé est celui des gestes qu'elle remplace (`packs.create`
  // et `packs.import`) ; jamais appelable directement (garde du dispatcher).
  'packs.record': w('Enregistrer un pack reçu d’un autre poste (rejeu de la synchronisation)', 'packs', WS, { equivalentTo: ['packs.create', 'packs.import'] }),

  /* ---------------------------------------------------------------- Réunions */
  'meetings.config': r('Lire la configuration des réunions', 'meetings', project()),
  'meetings.validateConfig': r('Contrôler une configuration de réunions', 'meetings'),
  'meetings.examples': r('Exemples de configuration de réunions', 'meetings', WS, { anyScope: true }),
  'meetings.list': r('Lister les réunions', 'meetings', project()),
  'meetings.get': r('Lire une réunion', 'meetings', item('meetingId')),
  'meetings.schedule': w('Planifier une réunion', 'meetings', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }),
  'meetings.setMeetingType': w('Changer le type d’une réunion', 'meetings', item('meetingId')),
  'meetings.updateNotes': w('Modifier les notes d’une réunion', 'meetings', item('meetingId')),
  // Mandat D-288, r3-avant (RD-1a) : modalité et lien d'accès de la réunion.
  'meetings.setAccess': w('Changer la modalité et le lien d’accès d’une réunion', 'meetings', item('meetingId')),
  'meetings.preparation': r('Préparer une réunion', 'meetings', item('meetingId')),
  'meetings.addAgendaPoint': w('Ajouter un point à l’ordre du jour', 'meetings', item('meetingId')),
  'meetings.updateAgendaPoint': w('Modifier un point de l’ordre du jour', 'meetings', entity()),
  'meetings.moveAgendaPoint': w('Déplacer un point de l’ordre du jour', 'meetings', entity()),
  'meetings.removeAgendaPoint': w('Retirer un point de l’ordre du jour', 'meetings', entity()),
  'meetings.addParticipant': w('Ajouter un participant', 'meetings', item('meetingId')),
  'meetings.updateParticipant': w('Modifier un participant', 'meetings', entity()),
  'meetings.removeParticipant': w('Retirer un participant', 'meetings', entity()),
  'meetings.addAttachment': w('Joindre un fichier à une réunion', 'meetings', item('meetingId'), { sources: ['sourcePath'] }),
  'meetings.removeAttachment': w('Retirer une pièce jointe', 'meetings', entity()),
  // Réparation propre au poste (REP-20261009-2130) : aucune donnée synchronisée modifiée, écriture pour la permission.
  'meetings.restoreAttachmentFile': w('Rétablir le fichier d’une pièce jointe', 'meetings', entity()),
  // D-42 (SCR-E5b) : dérivation jetable du PDF d'une présentation jointe ; même droit que lire la réunion.
  'meetings.slideDeck': r('Afficher les diapositives d’une pièce jointe (présentation, PDF ou image)', 'meetings', entity()),
  'meetings.checkProposal': r('Contrôler une proposition de réunion', 'meetings', item('meetingId')),
  'meetings.createProposal': w('Créer une proposition depuis une réunion', 'meetings', item('meetingId')),
  'meetings.acceptProposal': w('Accepter une proposition de réunion', 'meetings', entity()),
  'meetings.rejectProposal': w('Rejeter une proposition de réunion', 'meetings', entity()),
  'meetings.generateMinutes': w('Préparer le compte rendu', 'meetings', item('meetingId')),
  'meetings.setMinutesMode': w('Choisir comment préparer le compte rendu', 'meetings', item('meetingId')),
  'meetings.setSpokenMark': w('Repérer le début d’un point dans l’enregistrement', 'meetings', item('meetingId')),
  'meetings.minutesSource': r('Lire ce qui sert à préparer le compte rendu', 'meetings', item('meetingId')),
  // Mandat D-288, r2-seance (RD-2c) : journal de séance écrit par la console de la Tenue, propre au poste.
  'meetings.logSession': w('Noter le passage d’un point ou d’une diapositive pendant la séance', 'meetings', item('meetingId')),
  // Mandat D-288, r3-avant (RD-2g, D-299) : notes privées de l'animateur, propres au poste, lues à part.
  'meetings.savePrivateNotes': w('Enregistrer ses notes privées de réunion (sur ce poste)', 'meetings', item('meetingId')),
  'meetings.privateNotes': r('Lire ses notes privées de réunion (sur ce poste)', 'meetings', item('meetingId')),
  'meetings.saveMinutesDraft': w('Enregistrer le brouillon du compte rendu', 'meetings', item('meetingId')),
  'meetings.publishMinutes': w('Publier le compte rendu', 'meetings', item('meetingId')),
  'meetings.exportMinutes': r('Exporter le compte rendu publié', 'meetings', item('meetingId')),
  // R-48, lot L4.5 : copies de réunion reçues par ce poste pour le titulaire de son jeton (table propre au
  // poste, remplies et filtrées par le point pour ce nœud — lecture seule par construction, jamais les
  // tables du projet ; le filtrage fait foi même si le compte choisi n'a aucun droit dans l'espace).
  'meetings.listInvited': always('Réunions où je suis invité (copies reçues)', 'meetings', 'Copies de réunion reçues par ce poste pour le titulaire de son jeton (table propre au poste), jamais les données du projet.'),
  'meetings.getGuestCopy': always('Lire une copie de réunion invitée', 'meetings', 'Copie de réunion reçue par ce poste pour le titulaire de son jeton (table propre au poste), jamais les données du projet.'),

  /* ---------------------------------------------------------------- Modèles de documents */
  'documents.sources': r('Lire les sources de données des documents', 'templates', WS, { anyScope: true }),
  'documents.listTemplates': r('Lister les modèles de documents', 'templates', WS, { anyScope: true }),
  'documents.getTemplate': r('Lire un modèle de document', 'templates', WS, { anyScope: true }),
  'documents.importTemplate': w('Importer un modèle de document', 'templates', WS, { sources: ['sourcePath'] }),
  'documents.inspectFile': r('Examiner un fichier de document', 'templates', { kind: 'path', param: 'sourcePath', outside: 'workspace' }, { anyScope: true }),
  'documents.exportTemplateFile': r('Exporter le fichier d’un modèle', 'templates'),
  // L, mission 3 (L-7) : fichier écrit hors de l'espace ; lecture du projet de la vue.
  'documents.exportView': r('Exporter une vue en classeur ou en PDF', 'documents', project()),
  // T9c : PDF d'un tableau en colonnes, écrit hors de l'espace ; lecture du projet du tableau (aucune écriture dans une table).
  'documents.exportBoardPdf': r('Imprimer un tableau en colonnes', 'documents', project()),
  // PLAN-PDF : PDF de la frise du projet, écrit hors de l'espace ; lecture du projet de la vue (aucune écriture dans une table).
  'documents.exportTimelinePdf': r('Imprimer la frise du projet', 'documents', project()),
  // --- Chantier BAO-16 (UC-15, UC-21, D-259) : exports et impression ; ajouts seulement, groupe existant. ---
  // Fichier écrit hors de l'espace ; lecture du projet (aucune écriture dans une table). Budget, risques et jalon d'étape ne
  // sont lus que s'ils sont demandés, sous leurs propres droits.
  'documents.exportDashboard': r('Exporter le tableau de bord du projet', 'documents', project()),
  // Indicateurs du portefeuille : même groupe et même portée que `portfolio.overview`.
  'documents.exportPortfolio': r('Exporter les indicateurs du portefeuille', 'portfolio'),
  // --- Fin du bloc BAO-16. ---
  'documents.library': r('Lire la bibliothèque de modèles', 'templates', WS, { anyScope: true }),
  'documents.reviewTemplate': r('Examiner un modèle', 'templates'),
  'documents.addFromLibrary': w('Ajouter un modèle depuis la bibliothèque', 'templates'),
  'documents.copyTemplate': w('Copier un modèle', 'templates'),
  'documents.associateTemplate': w('Associer un modèle à un type', 'templates'),
  'documents.dissociateTemplate': w('Dissocier un modèle', 'templates'),
  'documents.setDeliverableTemplate': w('Rattacher un modèle à un document attendu', 'templates'),
  'documents.importTemplateVersion': w('Importer une version de modèle', 'templates', WS, { sources: ['sourcePath'] }),
  'documents.updateTemplate': w('Modifier un modèle', 'templates'),
  'documents.setBindings': w('Modifier les correspondances d’un modèle', 'templates'),
  'documents.validateBindings': r('Contrôler les correspondances d’un modèle', 'templates'),
  'documents.checkMethodVersion': r('Contrôler un modèle pour une version de méthode', 'templates'),
  'documents.publishTemplateVersion': a('Publier une version de modèle', 'templates'),
  'documents.discardTemplateDraft': w('Abandonner un brouillon de modèle', 'templates'),
  'documents.previewTemplate': r('Prévisualiser un modèle', 'templates', optProject()),
  // Méthodes internes de rejeu (DOC-0, contrats seuls) : jamais appelables directement (garde du dispatcher) ; le droit
  // exigé est celui des gestes qu'elles remplacent, revalidé au rejeu pour le compte auteur.
  'documents.recordTemplate': w('Enregistrer un modèle reçu d’un autre poste (rejeu de la synchronisation)', 'templates', WS, {
    equivalentTo: ['documents.importTemplate', 'documents.addFromLibrary', 'documents.copyTemplate'],
  }),
  'documents.recordTemplateVersion': w('Enregistrer une version de modèle reçue d’un autre poste (rejeu de la synchronisation)', 'templates', WS, {
    equivalentTo: 'documents.importTemplateVersion',
  }),

  /* ---------------------------------------------------------------- Documents des projets */
  'documents.list': r('Lister les documents', 'documents', project()),
  'documents.get': r('Lire un document', 'documents', item('documentId')),
  'documents.generate': w('Générer un document', 'documents', { kind: 'firstOf', rules: [item('documentId'), project()] }),
  'documents.importFile': w('Importer un document', 'documents', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }, { sources: ['sourcePath'] }),
  'documents.importVersion': w('Importer une version de document', 'documents', item('documentId'), { sources: ['sourcePath'] }),
  'documents.syncExternal': w('Relire les documents modifiés hors de l’application', 'documents', { kind: 'firstOf', rules: [item('documentId'), project()] }),
  'documents.pathToOpen': r('Ouvrir un document', 'documents', item('documentId')),
  // L-9 (vague 7) : convertisseurs facultatifs ; lecture du document visé (comme `documents.pathToOpen`). Sans effet tant
  // que L n'est pas intégré (précisions préparées, méthodes absentes de l'assemblage).
  'documents.converterStatus': r('État des convertisseurs de documents', 'documents', WS, { anyScope: true }),
  'documents.oneStatus': r('État du lecteur ONE local', 'documents', WS, { anyScope: true }),
  'documents.exportPdf': r('Exporter un document en PDF', 'documents', item('documentId')),
  'documents.exportOfficeFile': r('Exporter un document vers un format Office', 'documents', item('documentId')),
  // L-18 (2) (`REP-20261006-1820-L-18.md`) : même précision que `exportPdf` (lecture du projet de la pièce).
  'documents.exportPlanningPdf': r('Exporter un planning en PDF', 'documents', item('documentId')),
  'documents.exportProjectXml': r('Exporter un planning en XML de projet', 'documents', item('documentId')),
  'documents.previewFile': r('Prévisualiser un document', 'documents', item('documentId')),
  'documents.previewPdf': r('Prévisualiser un document en PDF', 'documents', item('documentId')),
  'documents.viewVersion': r('Voir un document dans l’application', 'documents', item('documentId')),
  'documents.search': r('Rechercher dans les documents', 'documents', project()),
  'documents.setArchived': w('Archiver un document', 'documents', item('documentId')),
  // Méthodes internes de rejeu (DOC-0, contrats seuls). Création : comme « Importer un document » (nouvel objet du type
  // demandé, `newItem`) ; version : comme une écriture sur le document visé (`item`).
  'documents.recordCreation': w('Enregistrer un document reçu d’un autre poste (rejeu de la synchronisation)', 'documents', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }, {
    equivalentTo: ['documents.importFile', 'documents.generate'],
  }),
  'documents.recordVersion': w('Enregistrer une version de document reçue d’un autre poste (rejeu de la synchronisation)', 'documents', item('documentId'), {
    equivalentTo: ['documents.generate', 'documents.importVersion', 'documents.syncExternal', 'documents.setArchived'],
  }),
  'documents.divergences': r('Lire les écarts d’un document', 'documents', item('documentId')),
  /* ---------------------------------------------------------------- SCHEMAS — début du bloc du chantier */
  // Schémas du projet (carte d'idées, procédure), rangés comme documents : groupe `documents` existant, aucun groupe nouveau.
  // Créer : droit de créer un objet du type de document choisi (`newItem`, comme `documents.importFile`). Enregistrer une version : écriture
  // sur le document visé (comme `documents.importVersion`). Lire et exporter : lecture du document visé (comme `documents.get` et
  // `documents.exportPdf`) ; le PNG, dessiné par l'écran, exige la même lecture du document.
  'documents.createDiagram': w('Créer un schéma', 'documents', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }),
  'documents.saveDiagramVersion': w('Enregistrer une version d’un schéma', 'documents', item('documentId')),
  'documents.readDiagram': r('Lire un schéma', 'documents', item('documentId')),
  // MANDAT-AUTONOMIE, Doc-A (D-288) : édition native par blocs et export sans programme tiers (passage de la coordination).
  'documents.readNative': r('Lire un document en blocs, une présentation ou un classeur (édition dans Project OS)', 'documents', item('documentId')),
  'documents.saveNativeVersion': w('Enregistrer une version modifiée dans Project OS (Word, PowerPoint, Excel)', 'documents', item('documentId')),
  'documents.exportNative': r('Exporter un document sans programme tiers (copie à l’identique de tout format, ou PDF)', 'documents', item('documentId')),
  // MANDAT-AUTONOMIE, Doc-F (D-288, relance 1) : relevé de préservation et fichier d'origine gardé (lectures).
  'documents.versionChanges': r('Voir ce qui a changé d’une version à l’autre (relevé partie par partie)', 'documents', item('documentId')),
  'documents.exportOriginal': r('Exporter le fichier d’origine d’une version convertie (à l’identique)', 'documents', item('documentId')),
  'documents.listDiagrams': r('Lister les schémas', 'documents', project()),
  'documents.exportDiagram': r('Exporter un schéma (SVG, Visio, PDF)', 'documents', item('documentId')),
  'documents.exportDiagramPng': r('Exporter un schéma en image PNG', 'documents', item('documentId')),
  /* ---------------------------------------------------------------- SCHEMAS — fin du bloc du chantier */
  // B3 : plan de reprise des valeurs d'un document. Cible = le document **écrit** (`documentId`, version précédente) puis
  // le projet où l'on génère ; le document d'origine (`fromDocumentId`) est décidé par le service, jamais comme cible.
  'documents.reusePlan': r('Lire le plan de reprise des valeurs d’un document', 'documents', { kind: 'firstOf', rules: [item('documentId'), project()] }),
  // B4 : documents d'autres projets que le compte peut reprendre. Cible = le projet où l'on génère ; chaque projet et chaque
  // document de la liste est décidé par le service (`projects.get` puis `items.get`), jamais comme cible.
  'documents.reuseSources': r('Lister les documents d’autres projets que l’on peut reprendre', 'documents', project()),
  'documents.applyDivergence': w('Reporter un écart de document', 'documents', item('documentId')),
  // P4B : réglage propre au poste (hors espace) ; lecture ouverte à qui travaille dans l'espace, changement explicite.
  'documents.getFolder': r('Lire le dossier des documents de ce poste', 'documents', WS, { anyScope: true }),
  'documents.checkFolder': r('Contrôler le dossier des documents', 'documents', WS, { anyScope: true }),
  'documents.setFolder': w('Régler le dossier des documents de ce poste', 'documents', WS),

  /* ---------------------------------------------------------------- Risques, budget, portefeuille */
  'risks.config': r('Lire la configuration des risques', 'risks', project()),
  'risks.validateConfig': r('Contrôler une configuration des risques', 'risks'),
  'risks.register': r('Lire le registre des risques', 'risks', project()),
  'finance.config': r('Lire la configuration du budget', 'finance', project()),
  'finance.validateConfig': r('Contrôler une configuration du budget', 'finance'),
  'finance.budget': r('Lire le budget', 'finance', project()),
  'finance.workload': r('Lire la charge', 'finance', project()),
  'finance.capacities': r('Lire les capacités du projet', 'finance', project()),
  'finance.setCapacity': w('Modifier une capacité du projet', 'finance', project()),
  // --- BAO-8
  'finance.exportBudget': r('Exporter le budget (exige aussi « Lire le budget » ; avec l’historique des dépassements, « Lire l’historique » des lignes)', 'finance', project()),
  // --- fin BAO-8
  // --- BAO-24
  'finance.earnedValue': r('Lire la valeur acquise', 'finance', project()),
  // --- fin BAO-24
  /* Chantier BAO-10 — Marchés et achats : lectures seules, groupe « Budget et charge » (après les blocs de BAO-8 et BAO-24). */
  'procurement.config': r('Lire la configuration des marchés et achats', 'finance', project()),
  'procurement.validateConfig': r('Contrôler une configuration des marchés et achats', 'finance'),
  'procurement.summary': r('Lire les marchés et achats', 'finance', project()),
  'portfolio.overview': r('Lire le portefeuille', 'portfolio'),
  'portfolio.dependencies': r('Lire les dépendances', 'portfolio', optProject()),
  // Export du graphe des dépendances (MC18-K-7, méthode de la coordination) : même règle que `portfolio.dependencies`,
  // nature lecture comme les autres exports ; tout le portefeuille exige une lecture sur l'espace. L'export lit les
  // dépendances par un appel imbriqué de `portfolio.dependencies` (MC20-COORD-3) : il exige **aussi** « Lire les
  // dépendances » (une capacité d'export seule est refusée), et ses objets illisibles sont masqués (MC19-K-8).
  'portfolio.exportDependenciesVsdx': r('Exporter le graphe des dépendances (exige aussi « Lire les dépendances »)', 'portfolio', optProject()),
  'portfolio.targets': r('Chercher une cible de dépendance', 'portfolio', project()),
  'portfolio.workload': r('Lire la charge partagée', 'portfolio'),
  'portfolio.capacities': r('Lire les capacités partagées', 'portfolio'),
  'portfolio.setCapacity': w('Modifier une capacité partagée', 'portfolio'),
  /* BAO-4 — début du bloc du chantier (temps passés, UC-18) */
  // Lectures : toujours permises, le service décide pour le compte de l'appel, à blanc et sans trace (`timesheets/service.ts`) : par
  // élément (décision de lecture d'`items.get` : rien d'un élément non lu ; élément ou projet inconnu ou non lu, même refus), et par
  // personne (le détail d'une autre personne exige « Saisir les temps d'une autre personne » sur le projet). Sans cela, un compte limité
  // à un type d'élément ne lirait pas sa propre feuille.
  // Saisir ses temps et réestimer : écritures ordinaires du groupe « items » (celui d'`items.update`), portée : le projet (une saisie vise
  // plusieurs éléments). Ce sont deux **droits nommés**, portés par les rôles qui saisissent : par l'écriture des éléments (Contributeur,
  // Responsable de projet, Administrateur) ou par leur nom, sans aucune écriture d'élément (Valideur ; rôle sur mesure). Réponses du
  // propriétaire : 2026-11-19, D-260, l'Observateur lit seulement (« Non, lecture seule ») ; 2026-11-20, D-261, le Valideur saisit « ses
  // propres temps », pas ceux des autres. Aucune règle ne cite un rôle : seul le droit compte. « Pour une autre personne » reste
  // `timesheets.setFor`, inchangé. Le service garde ses contrôles par élément (lu ou non) et par personne (la sienne ; personne en charge).
  'timesheets.week': {
    ...always('Lire sa feuille de temps de la semaine dans un projet', 'finance', 'Le service ne rend que les temps de la personne du compte, sur les seuls éléments que ce compte lit ; ceux d’une autre personne exigent « Saisir les temps d’une autre personne » sur le projet.'),
    callerChecked: true,
  },
  'timesheets.summary': {
    ...always('Lire le prévu, le réalisé et le reste à faire des éléments', 'finance', 'Le service ne rend que les éléments que ce compte lit, avec un réalisé cumulé par élément ; le détail par personne exige « Saisir les temps d’une autre personne » sur le projet.'),
    callerChecked: true,
  },
  'timesheets.set': w('Saisir ses propres temps passés', 'items', project()),
  'timesheets.setRemaining': w('Réestimer le reste à faire d’un élément dont on a la charge', 'items', project()),
  'timesheets.setFor': w('Saisir les temps d’une autre personne (et lire le détail de toutes)', 'finance', project()),
  'timesheets.erasePerson': w('Effacer les temps d’une personne retirée de la liste', 'finance', project()),
  // Relance D-264, R-c (D-264 question 3, D-265 questions 19 et 20) — visa au choix par projet. Le réglage (mode, période) se lit par tout
  // lecteur du projet : lecture toujours permise, le service refuse sans signe d'existence un compte qui ne lit pas le projet. Régler,
  // viser, retirer et refuser : écritures du groupe « Budget et charge », portée : le projet. Le « chef de projet » qui vise est lu comme
  // le compte qui tient « Saisir les temps d'une autre personne » (question 18 renvoyée) : le service exige ce droit **et** « Viser les
  // temps » pour viser comme pour lire les états (m6). Aucun groupe ni rôle nouveau ; aucun préréglage changé.
  'timesheets.reviewSettings': {
    ...always('Lire le réglage de la validation des temps d’un projet', 'finance', 'Le service rend le mode et la période à tout lecteur du projet et refuse un projet non lu comme un projet inconnu ; les états par personne exigent « Saisir les temps d’une autre personne » et « Viser les temps » sur le projet.'),
    callerChecked: true,
  },
  'timesheets.setReviewSettings': w('Régler la validation des temps d’un projet (pas de validation, ou visa et sa période)', 'finance', project()),
  'timesheets.approve': w('Viser les temps d’une personne sur une période', 'finance', project()),
  'timesheets.unapprove': w('Retirer le visa ou le refus des temps d’une personne', 'finance', project()),
  'timesheets.refuse': w('Refuser les temps d’une personne sur une période, avec un motif', 'finance', project()),
  /* BAO-4 — fin du bloc du chantier */
  /* ---------------------------------------------------------------- BAO-5 — Ressources (module `resources`), début du bloc du chantier */
  // Taux d'une personne et coûts : données personnelles (un coût divisé par une charge donne un taux). Le droit d'écrire les taux
  // **sur l'espace** (`resources.setRate`) est aussi celui de les lire et de lire tout coût (par personne, par élément, total d'un
  // projet) : le service le juge à blanc et rend les lectures **réduites** aux autres comptes (ni taux ni coût, aucun refus, aucune
  // trace) — comme `workcal.get` réduit. Les deux lectures restent donc accordées à toute lecture du groupe : un compte limité à un
  // projet, un Contributeur ou un Observateur voient les affectations et la charge, jamais un taux. Affecter : même droit que
  // « Modifier une capacité du projet » (écriture du groupe, cible projet). Proposition prudente, questions 2 et 2 bis de la fiche.
  'resources.project': r('Lire les ressources d’un projet (affectations ; taux et coût seulement avec le droit des taux)', 'finance', project()),
  'resources.person': r('Lire la fiche d’une ressource (affectations ; taux et coût seulement avec le droit des taux)', 'finance', WS, { anyScope: true }),
  'resources.setRate': w('Lire et modifier les taux des personnes, lire les coûts des ressources', 'finance'),
  'resources.assign': w('Affecter des personnes à un élément (parts de sa charge)', 'finance', project()),
  /* ---------------------------------------------------------------- BAO-5 — fin du bloc du chantier */
  // --- Chantier BAO-17 (D-259) : feuille de route et priorités du portefeuille ; groupe `portfolio`, aucun groupe nouveau. ---
  'portfolio.roadmap': r('Lire la feuille de route du portefeuille', 'portfolio'),
  'portfolio.priorities': r('Lire les priorités du portefeuille (critères, notes, score)', 'portfolio'),
  'portfolio.saveCriterion': w('Ajouter ou modifier un critère de priorité', 'portfolio'),
  'portfolio.archiveCriterion': w('Mettre de côté ou remettre un critère de priorité', 'portfolio'),
  'portfolio.setScore': w('Noter un projet sur un critère de priorité', 'portfolio', project()),
  // --- Fin du bloc BAO-17. ---

  /* ---------------------------------------------------------------- Jours de travail (CAL-b, D-136 Q8) */
  // Les jours de l'équipe ne disent rien de personnel : tout compte actif les lit, même limité à un projet. Ils servent à calculer
  // les alertes et la charge chez tous les postes. Lecture seule, jamais une donnée d'un projet. Seul l'administrateur les écrit.
  'workcal.get': {
    ...always('Lire les jours de travail', 'workcal', 'Jours de l’équipe (rythme, fermetures, fériés) : aucun contenu de projet, aucune donnée personnelle ; nécessaires au calcul des alertes de tout compte.'),
    callerChecked: true,
  },
  'workcal.setTeam': a('Modifier les jours de travail de l’équipe', 'workcal'),
  // CAL-c (D-136 Q2, D-150) : les jours d'une personne ne sont lisibles en entier que par qui lit tout l'espace ; un compte limité à un projet
  // ne lit que les siens (le service rend `workcal.get` réduit). Écriture : « chacun écrit les siens ».
  'workcal.people': r('Lire les jours de travail de toutes les personnes', 'workcal'),
  'workcal.setPerson': {
    ...always(
      'Écrire ses propres jours de travail (l’Administrateur, ceux de tout le monde)',
      'workcal',
      'Chacun écrit les siens : le service refuse tout autre compte que la personne elle-même (jours rattachés à son compte) et l’Administrateur ; une personne sans compte (un nom) : l’Administrateur seul.',
      'write',
    ),
    callerChecked: true,
  },
  // --- Chantier BAO-27 (D-259) : demande d'absence et validation, sans motif, propres au poste. Toujours permises : le droit réel est jugé par
  // le service (la personne, ou qui valide à cet instant), jamais par le catalogue — une lecture ordinaire serait accordée à tout préréglage.
  'workcal.leaves': {
    ...always(
      'Lire ses demandes d’absence et celles que l’on peut valider',
      'workcal',
      'Le service ne rend que les demandes du compte lui-même et celles qu’il a le droit de valider à cet instant (Administrateur, ou responsable (N+1) direct) ; aucun rôle ni aucune lecture de tout l’espace ne donne les demandes d’autrui.',
    ),
    callerChecked: true,
  },
  'workcal.leaveRequest': {
    ...always('Demander une absence pour soi-même (sans motif)', 'workcal', 'Chacun demande pour soi : le service rattache la demande au compte qui appelle, jamais à un autre ; la demande reste sur ce poste et ne change aucun calcul.', 'write'),
    callerChecked: true,
  },
  'workcal.leaveWithdraw': {
    ...always('Retirer sa propre demande d’absence', 'workcal', 'Le service refuse tout autre compte que la personne qui a fait la demande.', 'write'),
    callerChecked: true,
  },
  'workcal.leaveDecide': {
    ...always(
      'Valider ou refuser la demande d’absence d’un autre compte',
      'workcal',
      'Le service refuse tout compte qui n’est ni Administrateur ni responsable (N+1) direct de la personne, droit relu à chaque appel ; personne ne valide sa propre demande ; le produit ne valide jamais seul.',
      'write',
    ),
    callerChecked: true,
  },
  // --- Fin du bloc BAO-27. ---

  /* ---------------------------------------------------------------- Imports */
  'imports.preview': r('Prévisualiser un import', 'imports', optProject('target.projectId'), { sources: ['sourcePath'] }),
  'imports.accessStatus': r('État du lecteur de bases Access', 'imports', WS, { anyScope: true }),
  'imports.odbStatus': r('État du lecteur de bases ODB', 'imports', WS, { anyScope: true }),
  'imports.execute': w('Exécuter un import', 'imports', optProject('target.projectId'), { sources: ['sourcePath'] }),
  // Méthode interne de rejeu (REP-IMP) : jamais appelable directement (garde du dispatcher), elle n'est rejouée que par la
  // synchronisation ; les droits du compte auteur sont revalidés au rejeu, comme ceux de « Exécuter un import ».
  // Rejeu seul : le droit exigé est exactement celui d'`imports.execute` (REP-IMP-4, A).
  'imports.apply': w('Appliquer un import reçu d’un autre poste (rejeu de la synchronisation)', 'imports', optProject('target.projectId'), { equivalentTo: 'imports.execute' }),
  'imports.list': r('Lister les imports', 'imports', project()),
  'imports.get': r('Lire un import', 'imports', entity()),
  'imports.revert': w('Annuler un import', 'imports', entity()),
  'imports.exportReport': r('Exporter le rapport d’un import', 'imports', entity()),
  'imports.scanDocuments': r('Examiner un dossier de documents', 'imports', project(), { sources: ['directory'] }),
  'imports.recordDocuments': w('Enregistrer des documents importés', 'imports', project()),
  'imports.mappings.list': r('Lister les correspondances d’import enregistrées', 'imports', project()),
  'imports.mappings.save': w('Enregistrer une correspondance d’import', 'imports', project()),
  'imports.mappings.delete': w('Supprimer une correspondance d’import enregistrée', 'imports', project()),

  /* ---------------------------------------------------------------- Extensions */
  'extensions.inspect': r('Examiner une extension', 'extensions', WS, { sources: ['path'] }),
  'extensions.install': a('Installer une extension', 'extensions'),
  'extensions.list': r('Lister les extensions', 'extensions'),
  'extensions.get': r('Lire une extension', 'extensions'),
  'extensions.disable': a('Désactiver une extension', 'extensions'),
  'extensions.enable': a('Réactiver une extension', 'extensions'),
  'extensions.uninstall': a('Désinstaller une extension', 'extensions'),
  'extensions.origins': r('Lire l’origine des contributions', 'extensions', WS, { anyScope: true }),
  'extensions.create': w('Créer une extension à partager', 'extensions'),
  // Mission 2 (relance 1) : méthodes de N (extensions qui exécutent du code, R-29) ; accords au niveau de l'espace (D2-9).
  'extensions.isolation': always('Disponibilité de l’isolation sur ce poste', 'extensions', 'Information sur ce poste, sans rien exécuter ni lire des données de l’espace.'),
  'extensions.policy': r('Lire la politique de signature des extensions', 'extensions'),
  'extensions.activity': r('Lire l’activité d’une extension', 'extensions'),
  'extensions.grant': a('Accorder une permission à une extension', 'extensions'),
  'extensions.revoke': a('Retirer une permission à une extension', 'extensions'),
  'extensions.setPolicy': a('Régler la politique de signature des extensions', 'extensions'),
  'extensions.run': w('Exécuter une extension', 'extensions'),
  // Panneaux (N-8, ADRN8-10) : lire les panneaux d'un projet = lire le projet (même groupe que `projects.get`) ; panneau
  // de l'accueil = lecture de l'espace. Agir sur un panneau lance une exécution isolée : écriture comme `extensions.run`,
  // portée du projet du panneau s'il y en a un. Jamais « toujours permises ».
  // Accueil (`placement = 'workspace'`) : toujours l'espace, même si un projet est fourni (LK4-2).
  'extensions.panels': r('Lire les panneaux d’extension', 'projects', PANEL),
  'extensions.panelAction': w('Agir sur un panneau d’extension (exécution isolée)', 'extensions', PANEL),
  'extensions.stop': w('Arrêter une extension', 'extensions'),

  /* ---------------------------------------------------------------- Connecteurs */
  'connectors.list': r('Lister les connexions', 'connectors', optProject()),
  'connectors.get': r('Lire une connexion', 'connectors', entity()),
  'connectors.inspect': r('Examiner une source de connecteur', 'connectors', project(), { sources: ['filePath'] }),
  'connectors.create': w('Créer une connexion', 'connectors', project(), { sources: ['filePath'] }),
  'connectors.update': w('Modifier une connexion', 'connectors', entity(), { sources: ['filePath'] }),
  'connectors.archive': w('Archiver une connexion', 'connectors', entity()),
  'connectors.analyse': r('Analyser une synchronisation', 'connectors', entity()),
  'connectors.apply': w('Appliquer une synchronisation', 'connectors', entity()),
  'connectors.syncs': r('Lister les synchronisations', 'connectors', entity('connectionId')),
  'connectors.getSync': r('Lire une synchronisation', 'connectors', entity()),
  // Mission 2 (demande M-2, REP-20260928-0900-M-2) : portée « projet » de la connexion ; réglages en administration.
  'connectors.catalog': r('Lire le catalogue des connecteurs', 'connectors', WS, { anyScope: true }),
  'connectors.setSecret': a('Enregistrer le secret d’une connexion (coffre du poste)', 'connectors', entity()),
  'connectors.clearSecret': a('Effacer le secret d’une connexion', 'connectors', entity()),
  'connectors.setPolicy': a('Régler la politique d’une connexion', 'connectors', entity()),
  'connectors.rekeyLinks': a('Réinitialiser la comparaison d’une connexion', 'connectors', entity()),
  'connectors.testRemote': w('Tester une connexion distante', 'connectors', entity()),
  'connectors.run': w('Exécuter une connexion distante', 'connectors', entity()),
  // Messagerie (M-10, choix prudent de la coordination, réversible) : lister les comptes et les traces d'envoi = lecture ;
  // lire une boîte, en tirer des propositions et envoyer au nom du compte ne sont pas ouverts à tout contributeur :
  // administration, portée du projet du compte.
  'connectors.mailAccounts': r('Lister les comptes de messagerie', 'connectors', optProject()),
  'connectors.mailSends': r('Lire les traces d’envoi d’un compte de messagerie', 'connectors', entity()),
  'connectors.mailCreate': a('Créer un compte de messagerie', 'connectors', project()),
  'connectors.mailArchive': a('Archiver un compte de messagerie', 'connectors', entity()),
  'connectors.mailSetSecret': a('Enregistrer le mot de passe d’un compte de messagerie (coffre du poste)', 'connectors', entity()),
  'connectors.mailTest': a('Tester un compte de messagerie', 'connectors', entity()),
  'connectors.mailMessages': a('Lire les messages d’un compte de messagerie', 'connectors', entity()),
  'connectors.mailPropose': a('Proposer un objet depuis un message', 'connectors', entity()),
  'connectors.mailPreviewSend': a('Préparer un envoi de message (aperçu)', 'connectors', entity()),
  'connectors.mailSend': a('Envoyer un message (confirmé)', 'connectors', entity()),
  // --- CONN-M365-2 (Outlook et Microsoft 365 ; reprend le bloc de CONN-M365). Réponse du propriétaire du 2026-11-18
  // (D-255, « Aussi les chefs de projet ») : relier son compte Microsoft 365 et envoyer n'est plus réservé à
  // l'administration. Régler, connecter, tester, déconnecter et retirer un compte : nature « modification », portée de
  // l'espace accordée par une attribution sur n'importe quelle portée (`anyScope` : le compte est celui d'une personne sur
  // ce poste, pas celui d'un projet). Agenda, invitation, courriel et traces : portée du projet concerné. Les règles de
  // propriété sont tenues par le service (`microsoft/service.ts`) : on ne se sert que du compte qu'on a relié ; on ne
  // déconnecte ni ne retire celui d'un autre, sauf administration des connecteurs sur tout l'espace ; la liste ne rend à
  // un compte que les siens, sauf à cette même administration.
  'connectors.m365Accounts': r('Lister ses comptes Microsoft 365 de ce poste', 'connectors', WS, { anyScope: true }),
  'connectors.m365Sends': r('Lire les traces d’envoi par Microsoft 365 d’un projet', 'connectors', project()),
  'connectors.m365Create': w('Créer son compte Microsoft 365', 'connectors', WS, { anyScope: true }),
  'connectors.m365Archive': w('Retirer son compte Microsoft 365', 'connectors', WS, { anyScope: true }),
  'connectors.m365Connect': w('Connecter son compte Microsoft 365 (jetons au coffre du poste)', 'connectors', WS, { anyScope: true }),
  'connectors.m365Disconnect': w('Déconnecter son compte Microsoft 365', 'connectors', WS, { anyScope: true }),
  'connectors.m365Test': w('Tester son compte Microsoft 365', 'connectors', WS, { anyScope: true }),
  'connectors.m365Agenda': w('Relever son agenda Outlook d’une période (à confirmer)', 'connectors', project()),
  'connectors.m365InvitePreview': w('Préparer une invitation Outlook (aperçu)', 'connectors', project()),
  'connectors.m365InviteSend': w('Envoyer une invitation Outlook (confirmée)', 'connectors', project()),
  'connectors.m365MailPreview': w('Préparer un courriel Microsoft 365 (aperçu)', 'connectors', project()),
  'connectors.m365MailSend': w('Envoyer un courriel par Microsoft 365 (confirmé)', 'connectors', project()),
  // --- fin CONN-M365

  /* ---------------------------------------------------------------- Fournisseurs et assistants (M, mission 2) */
  'providers.catalog': r('Lire le catalogue des fournisseurs', 'providers', WS, { anyScope: true }),
  'providers.list': r('Lister les fournisseurs configurés', 'providers', WS, { anyScope: true }),
  'providers.get': r('Lire un fournisseur configuré', 'providers', WS, { anyScope: true }),
  'providers.localEngine': r('Lire l’état du moteur de transcription du poste', 'providers', WS, { anyScope: true }),
  'providers.create': a('Configurer un fournisseur', 'providers'),
  'providers.update': a('Modifier un fournisseur', 'providers'),
  'providers.archive': a('Archiver un fournisseur', 'providers'),
  'providers.setKey': a('Enregistrer la clé d’un fournisseur (coffre du poste)', 'providers'),
  'providers.clearKey': a('Effacer la clé d’un fournisseur', 'providers'),
  'providers.enable': a('Activer un fournisseur', 'providers'),
  'providers.disable': a('Désactiver un fournisseur', 'providers'),
  'providers.test': w('Tester un fournisseur', 'providers'),
  'providers.preview': r('Préparer une demande à un assistant', 'providers', project()),
  'providers.run': w('Envoyer une demande à un assistant (propositions)', 'providers', project()),
  'providers.runs': r('Lister les demandes à un assistant', 'providers', optProject()),
  'providers.askPreview': r('Préparer une question à un assistant (Projet, Administration, Réunion — résumé)', 'providers', project()),
  'providers.ask': w('Poser une question à un assistant (Projet, Administration, Réunion — résumé)', 'providers', project()),
  'providers.askRuns': r('Lister les questions posées aux assistants (sans contenu)', 'providers', optProject()),
  'providers.answers': always('Lire ses réponses gardées de l’assistant', 'providers', OWN_ANSWERS),
  'providers.deleteAnswer': always('Effacer une de ses réponses gardées de l’assistant', 'providers', OWN_ANSWERS, 'write'),
  // --- Chantier AP-T15 (UC-41, D-253) : réglage des données envoyées à l'IA ; ajouts seulement, groupe existant. ---
  // Lecture dans le groupe de l'IA, comme le réglage (règle la plus stricte, décision de l'orchestrateur du 2026-11-18 en
  // attendant la réponse du propriétaire à la question 5 de la fiche AP-T15) : elle rend le réglage et le nom de qui l'a
  // fait ; un préréglage sans assistant (Q-AP-8) ne la couvre pas.
  'assistantSettings.dataClasses': r('Lire le réglage des données envoyées à l’IA', 'providers', WS, { anyScope: true }),
  'assistantSettings.setDataClasses': a('Régler les données envoyées à l’IA (textes longs, personnes, montants)', 'providers'),
  'assistantSettings.acceptDataClasses': a('Donner ou retirer l’accord d’une connexion pour les données réglées', 'providers'),
  // --- Fin du bloc AP-T15. ---
  // --- Chantier IA-ANON (UC-41, D-256) : remplissage annulable d'un champ par l'assistant ; ajouts seulement, groupe existant. ---
  // Remplir et annuler sont des **écritures** sur l'élément (portée de l'élément) ; l'écriture du champ repasse en plus par `items.update`.
  'assistantFill.preview': r('Préparer le remplissage d’un champ par l’assistant', 'providers', item('itemId')),
  'assistantFill.fill': w('Remplir un champ avec l’assistant (annulable)', 'providers', item('itemId')),
  'assistantFill.marks': r('Lister les champs remplis par l’assistant (sans valeur)', 'providers', project()),
  'assistantFill.undo': w('Annuler un remplissage fait par l’assistant', 'providers', item('itemId')),
  // Étape 5 : demande de formule pour un brouillon de méthode (structure seulement) — acte d'administration, rien n'est écrit.
  'assistantFill.formulaPreview': a('Préparer une demande de formule à l’assistant (structure de la méthode seulement)', 'providers'),
  'assistantFill.formula': a('Demander une formule à l’assistant pour un brouillon de méthode', 'providers'),
  // --- Fin du bloc IA-ANON. ---
  // --- Chantier IA-REF (UC-41, D-258) : lecture des traces des demandes de formule ; ajout seulement, groupe existant. ---
  // Acte d'administration comme l'envoi (décision de la coordination) : ce n'est pas une lecture ouverte à tout l'espace.
  'assistantFill.formulaRuns': a('Lister les demandes de formule (sans contenu)', 'providers'),
  // --- Fin du bloc IA-REF. ---
  'providers.transcribe': always(
    'Transcrire un enregistrement (jeton d’accord)',
    'providers',
    'Autorisation portée par le jeton d’accord à usage unique émis par « Transcrire un enregistrement », contrôlé à la portée du projet ; aucun appel n’est marqué interne.',
    'write',
  ),

  /* ---------------------------------------------------------------- Enregistrements (M, mission 2 ; LIV-20260928-1355-K) */
  // M, mission 3 (M-6 (1), M-7 (2), REP-20260929-1255-M-7) : réglage automatique de la conservation ; capture du micro
  // (écriture, portée projet de la réunion : `meetingId`, ou `captureId` résolu par le module) ; liste des captures.
  // Partage des transcriptions (lot K-14, CONTRACTS.md §9.5, liste de M) : précisions de K ; contrôles d'auteur, de file
  // (`outboxCallMatches`) et d'échéance faits par les gestionnaires de M ; cible d'un partage ou d'une demande par
  // `resolveAccessTarget` du module (projet de la ligne).
  'recordingShares.setAuthorization': a('Autoriser le partage des transcriptions (responsable)', 'recordings'),
  'recordingShares.decideGrant': a('Décider une demande de partage (responsable)', 'recordings'),
  'recordingShares.stopAsManager': a('Arrêter un partage (responsable)', 'recordings'),
  'recordingShares.purgeAsManager': a('Arrêter un partage et supprimer ses copies (responsable)', 'recordings'),
  'recordingShares.requestGrant': w('Demander l’autorisation de partager un enregistrement', 'recordings', project()),
  'recordingShares.publish': w('Partager une transcription avec l’équipe', 'recordings', project()),
  'recordingShares.stop': w('Arrêter son partage', 'recordings', moduleEntity('shareId')),
  'recordingShares.purge': w('Arrêter son partage et supprimer ses copies', 'recordings', moduleEntity('shareId')),
  // Revue MC31-K14C-3 (choix réversible de la coordination, R-46 B) : lecture du projet, comme `retire` ; un auteur
  // réduit à la lecture peut encore retirer son accord. Le gestionnaire de M garde « auteur de la ligne » et « file
  // seulement » : aucun droit pour un autre compte.
  'recordingShares.flagConsentWithdrawn': r('Signaler un accord retiré (file du poste seulement)', 'recordings', moduleEntity('shareId'), {
    note: 'née de la file du poste seulement ; auteur de la ligne qui lit le projet (refus « file seulement » hors d’un élément du même compte)',
  }),
  'recordingShares.retire': r('Retirer une copie échue (file du poste seulement)', 'recordings', moduleEntity('shareId'), {
    note: 'née de la file du poste seulement ; tout compte qui lit le projet du partage (échéance contrôlée par le gestionnaire)',
  }),
  // EC-54 : le « droit de proposer » sur chaque type visé est décidé dans le gestionnaire (écritures de service au nom
  // du compte qui publie, D3-3) ; ici, portée du projet qui reçoit les propositions.
  'recordingShares.publishProposals': w('Publier les propositions extraites d’une transcription', 'recordings', project()),
  'recordingShares.setAutoRetention': a('Régler l’application automatique de la conservation des partages (responsable)', 'recordings'),
  'recordingShares.autoRetention': r('Voir le réglage d’application automatique de la conservation des partages', 'recordings', WS, { anyScope: true }),
  'recordingShares.retireNow': a('Retirer un partage échu (conservation)', 'recordings'),
  'recordingShares.authorization': r('Voir l’autorisation de partage en vigueur', 'recordings', WS, { anyScope: true }),
  'recordingShares.grants': r('Voir les demandes de partage', 'recordings', WS, { anyScope: true, note: 'responsable : toutes ; sinon les siennes' }),
  'recordingShares.list': r('Lister les partages (transcriptions et audio)', 'recordings', optProject(), { anyScope: true, note: 'par ligne : masqués hors des projets lus (MC24)' }),
  'recordingShares.received': r('Lister les copies reçues', 'recordings', optProject(), { anyScope: true, note: 'copies du compte choisi seulement' }),
  'recordingShares.content': r('Lire une transcription partagée', 'recordings', moduleEntity('shareId')),
  'recordingShares.copyFile': r('Ouvrir l’audio d’une copie reçue', 'recordings', moduleEntity('shareId')),
  'recordingShares.preview': w('Préparer le partage d’une transcription ou de l’audio', 'recordings', moduleEntity('recordingId')),
  'recordings.setAutoRetention': a('Régler la conservation automatique des enregistrements', 'recordings'),
  'recordings.startCapture': w('Commencer une capture du micro', 'recordings', item('meetingId')),
  'recordings.appendCapture': w('Ajouter un morceau à une capture', 'recordings', moduleEntity('captureId')),
  'recordings.pauseCapture': w('Mettre une capture en pause', 'recordings', moduleEntity('captureId')),
  'recordings.resumeCapture': w('Reprendre une capture', 'recordings', moduleEntity('captureId')),
  'recordings.stopCapture': w('Terminer une capture', 'recordings', moduleEntity('captureId')),
  'recordings.abortCapture': w('Abandonner une capture', 'recordings', moduleEntity('captureId')),
  'recordings.recoverCapture': w('Récupérer une capture interrompue', 'recordings', moduleEntity('captureId')),
  'recordings.captures': r('Lister les captures d’une réunion', 'recordings', item('meetingId')),
  // Test du micro avant la séance (r3-micro ; D-304) : écriture des enregistrements, comme une capture, sans accord ni écriture.
  'recordings.testMicrophone': w('Tester le micro avant la séance (rien n’est enregistré)', 'recordings', item('meetingId')),
  'recordings.setRetention': a('Régler la conservation des enregistrements', 'recordings'),
  'recordings.applyRetention': a('Appliquer la conservation des enregistrements', 'recordings'),
  'recordings.setNotice': a('Régler l’avis d’enregistrement', 'recordings'),
  'recordings.settings': r('Lire les réglages des enregistrements', 'recordings'),
  'recordings.previewRetention': r('Prévisualiser la conservation', 'recordings'),
  'recordings.list': r('Lister les enregistrements', 'recordings', { kind: 'firstOf', rules: [item('meetingId'), optProject()] }),
  'recordings.meeting': r('Lire les enregistrements d’une réunion', 'recordings', item('meetingId')),
  'recordings.transcript': r('Lire une transcription', 'recordings', moduleEntity()),
  'recordings.correctTranscript': w('Corriger le texte d’une transcription (nouvelle version)', 'recordings', moduleEntity('transcriptId')),
  'recordings.previewSend': r('Préparer l’envoi d’un enregistrement', 'recordings', moduleEntity('recordingId')),
  'recordings.audioData': r('Lire l’audio d’un enregistrement (décodage pour le moteur local)', 'recordings', moduleEntity('recordingId')),
  'recordings.previewExtraction': r('Préparer l’extraction des actions', 'recordings', moduleEntity('transcriptId'), { note: EXTRACTION_NOTE }),
  'recordings.sendAllowed': r('Vérifier l’accord d’envoi d’une transcription', 'recordings', moduleEntity('transcriptId')),
  'recordings.recordConsent': w('Consigner l’accord d’enregistrement', 'recordings', item('meetingId')),
  'recordings.importAudio': w('Importer un enregistrement', 'recordings', item('meetingId'), { sources: ['sourcePath'] }),
  'recordings.importTranscript': w('Importer une transcription', 'recordings', item('meetingId'), { sources: ['sourcePath'] }),
  'recordings.transcribe': w('Transcrire un enregistrement', 'recordings', moduleEntity('recordingId')),
  'recordings.transcriptionProgress': always('Suivre la transcription en cours', 'recordings', 'Suit (ou arrête) une opération déjà autorisée, lancée par ce compte sur ce poste.'),
  'recordings.cancelTranscription': always('Annuler la transcription en cours', 'recordings', 'Suit (ou arrête) une opération déjà autorisée, lancée par ce compte sur ce poste.', 'write'),
  'recordings.measures': r('Lire les mesures de transcription du poste', 'recordings'),
  'recordings.setMeasure': a('Régler le mode de mesure de la transcription', 'recordings'),
  'recordings.extractActions': w('Extraire les actions d’une transcription (propositions)', 'recordings', moduleEntity('transcriptId'), { note: EXTRACTION_NOTE }),
  'recordings.redeemSendConsent': always(
    'Utiliser un jeton d’accord d’envoi',
    'recordings',
    'Autorisation portée par le jeton d’accord à usage unique émis par « Transcrire un enregistrement », contrôlé à la portée du projet ; aucun appel n’est marqué interne.',
    'write',
  ),

  /* ---------------------------------------------------------------- Point de synchronisation (K, mission 2) */
  'sync.status': r('Voir le point de synchronisation de l’équipe', 'sync', WS, { anyScope: true }),
  'sync.profiles': r('Lire les profils d’hébergement', 'sync', WS, { anyScope: true }),
  'sync.configure': a('Configurer le point de synchronisation', 'sync'),
  'sync.forget': a('Oublier le point de synchronisation', 'sync'),
  // C7 (d), (e) (ADR-K10) : même capacité que configurer ou oublier le point.
  'sync.movePoint': a('Suivre le point déménagé à une nouvelle adresse', 'sync'),
  'sync.leave': a('Faire quitter l’équipe à ce poste', 'sync'),
  'sync.setToken': always('Enregistrer son jeton du point sur ce poste', 'sync', 'Concerne le coffre de ce poste seulement (jeton propre au poste), jamais les données de l’espace.', 'write'),
  'sync.clearToken': always('Effacer son jeton du point sur ce poste', 'sync', 'Concerne le coffre de ce poste seulement, jamais les données de l’espace.', 'write'),
  'sync.test': r('Essayer la connexion au point', 'sync', WS, { anyScope: true }),
  // Mission 3 (C3) :
  'sync.contentDeliveries': r('Voir les remises d’un contenu partagé', 'sync', project()),
  'sync.node': always(
    'Lire le nœud de ce poste',
    'sync',
    'État du poste nécessaire aux données propres au poste : nœud et identifiant du compte titulaire du jeton (opaque ; la liste des comptes est déjà visible au choix du compte) ; ni jeton, ni adresse, ni autre donnée de l’espace (réponse K-11 (c), revue MC31-K14C-9).',
  ),
  // Revue M3-K-5 : la réinscription guidée (coffre illisible, ADR-K6 (b)) est permise à tout titulaire d'un jeton de
  // compte ; le point vérifie ce jeton et le compte actif.
  'sync.register': always(
    'Inscrire ce poste au point',
    'sync',
    'Le point vérifie le jeton du compte et que ce compte est actif ; l’inscription n’accorde aucun droit sur l’espace (chaque opération reste contrôlée pour son auteur).',
    'write',
  ),
  'sync.join': always(
    'Rejoindre un espace d’équipe depuis le point',
    'sync',
    'Avant l’ouverture de l’espace rejoint (aucun espace d’équipe ouvert à contrôler) ; l’état reçu est protégé par le jeton du compte, contrôlé par le point.',
    'write',
  ),
  'sync.syncNow': always(
    'Synchroniser ce poste',
    'sync',
    'Chaque opération envoyée est revalidée par le point pour son compte auteur, et chaque opération reçue est rejouée sous le compte qui l’a faite (mêmes contrôles d’accès) : la synchronisation n’accorde aucun droit.',
    'write',
  ),
  'sync.journal': always(
    'Lire le journal de synchronisation de ce poste',
    'sync',
    'Présente à la personne sur ce poste ses opérations refusées, interrompues ou non synchronisées, même après un retrait de droits (jamais perdues) ; méthode, compte, état et message seulement, aucune donnée d’un projet.',
  ),
  'sync.operationState': always(
    'Lire l’état d’une opération de ce poste',
    'sync',
    'État et dernier refus d’une opération locale de ce poste, par son identifiant ou par l’identifiant qu’elle a créé (revues MC36-M-2, MC38-M-2) ; aucun contenu ni paramètre, aucune donnée d’un projet.',
  ),
  'sync.operationStates': always(
    'Lire l’état de plusieurs opérations de ce poste',
    'sync',
    'État et dernier refus des opérations locales de ce poste qui ont créé les identifiants donnés, en une lecture (revues MC43-M-1, MC44-K-3) ; aucun contenu ni paramètre, aucune donnée d’un projet.',
  ),
  // C4 : conflits de ce poste, du compte choisi seulement ; l'arbitrage écrit par les méthodes ordinaires (contrôle de
  // l'objet visé à chaque écriture).
  'sync.conflicts': always(
    'Lire ses conflits de synchronisation',
    'sync',
    'Présente à la personne sur ce poste les conflits de ses propres écritures, même après un retrait de droits (comme le journal) ; valeurs déjà présentes sur ce poste seulement.',
  ),
  'sync.resolveConflict': always(
    'Arbitrer ses conflits de synchronisation',
    'sync',
    'Arbitre les conflits du compte choisi seulement ; « garder celle du point » n’écrit rien, et chaque autre choix écrit par les méthodes ordinaires, contrôlées pour l’objet visé.',
    'write',
  ),
  // Dossier de récupération (tranche T1c de `sync-documents`, D-SD-9 A) : travail de ce poste jamais accepté par le point,
  // du compte choisi seulement, même après un retrait de droits (le cas même de D-SD-9 A), comme le journal et les conflits.
  'sync.recoveryList': always('Lister son travail non retenu par l’équipe', 'sync', RECOVERY),
  'sync.recoveryOpen': always('Consulter une entrée de son travail non retenu', 'sync', RECOVERY),
  'sync.recoveryExport': always('Exporter son travail non retenu par l’équipe', 'sync', RECOVERY),
  'sync.recoveryErase': always('Effacer son travail non retenu par l’équipe', 'sync', `${RECOVERY} Effacer est la seule action qui retire une entrée, avec confirmation.`, 'write'),
  'sync.issueAccountToken': a('Émettre le jeton d’un compte (premier administrateur)', 'sync'),
  // REP-20261009-2230 (MC118b) : lectures à la demande auprès du point, sous l'identité du compte du **jeton** de
  // ce poste — le point filtre et décide ; rien n'est accordé ici que le jeton ne permette déjà.
  'sync.remoteHistory': always(
    'Récupérer l’historique autorisé auprès du point',
    'sync',
    'Le point filtre les événements pour le compte du jeton, événement par événement (même règle que « Lire l’historique ») ; le résultat est rendu, jamais rangé dans l’espace.',
  ),
  'sync.fetchContent': always(
    'Récupérer un contenu auprès du point',
    'sync',
    'Contenu désigné par son empreinte seulement ; le point ne sert que si le compte du jeton lit un projet qui le désigne (ou en est invité) ; taille et empreinte vérifiées avant rangement.',
  ),
  'sync.fetchCopyAttachment': always(
    'Récupérer la pièce d’une copie de réunion auprès du point',
    'sync',
    'Seule une pièce listée par la copie détenue est demandée (attribution au titulaire du jeton, M109-1b) ; le point ne la sert que si le compte est invité actif de la réunion.',
  ),
  // Point lancé sur ce poste (chantier O, demande O-1 ; choix réversible, à revoir) : état en lecture ; tout ce qui lance
  // un processus sur ce poste ou produit le jeton du premier administrateur du point, en administration.
  'hosting.localStatus': r('Lire l’état du point lancé sur ce poste', 'sync', WS, { anyScope: true }),
  'hosting.createLocal': a('Créer le point sur ce poste', 'sync'),
  'hosting.startLocal': a('Démarrer le point de ce poste', 'sync'),
  'hosting.stopLocal': a('Arrêter le point de ce poste', 'sync'),
  'hosting.renewBootstrapToken': a('Renouveler le jeton d’amorçage du point', 'sync'),
  'hosting.forgetLocal': a('Oublier le point de ce poste', 'sync'),
  'hosting.backupPoint': a('Sauvegarder le dossier du point', 'sync'),
  'hosting.restorePoint': { ...a('Restaurer le dossier du point', 'sync'), sources: ['path'] },
  'sync.revokeAccountToken': a('Révoquer le jeton d’un compte (premier administrateur)', 'sync'),

  /* ---------------------------------------------------------------- Disposition de l'interface (module `ui`, chantier U ; K, R-48 L0) */
  'ui.getPreferences': always('Lire sa disposition de l’interface', 'interface', OWN_LAYOUT),
  'ui.setPreferences': always('Enregistrer sa disposition de l’interface', 'interface', OWN_LAYOUT, 'write'),
  'ui.resetPreferences': always('Revenir à la disposition par défaut', 'interface', OWN_LAYOUT, 'write'),
  'ui.listTemplates': always('Lister les modèles de disposition', 'interface', OWN_LAYOUT),
  'ui.adoptTemplate': always('Adopter un modèle de disposition', 'interface', OWN_LAYOUT, 'write'),
  'ui.setStationPreferences': always('Enregistrer sa disposition sur ce poste seulement', 'interface', OWN_LAYOUT, 'write'),
  'ui.publishTeamTemplate': a('Proposer ou modifier un modèle de disposition à l’équipe', 'interface'),
  'ui.retireTeamTemplate': a('Retirer un modèle de disposition de l’équipe', 'interface'),

  /* ---------------------------------------------------------------- Listes à cocher des actions (module `checklists`, P3b) */
  // Une case se modifie par le droit d'écriture de son action (cible rendue par le module pour `id`).
  'checklist.list': r('Lire la liste à cocher d’une action', 'checklist', item('itemId')),
  'checklist.add': w('Ajouter une case à la liste d’une action', 'checklist', item('itemId')),
  'checklist.toggle': w('Cocher ou décocher une case', 'checklist', entity()),
  'checklist.rename': w('Renommer une case', 'checklist', entity()),
  'checklist.remove': w('Retirer une case', 'checklist', entity()),
  'checklist.move': w('Déplacer une case', 'checklist', entity()),
  // T7a : plusieurs listes par carte. `renameList`, `removeList` et `moveList` reçoivent l'identifiant d'une liste (le module la
  // résout vers sa carte) ; `counts` vise le projet et ne rend que les cartes que l'appelant lit (le service filtre).
  'checklist.addList': w('Ajouter une liste à cocher à une carte', 'checklist', item('itemId')),
  'checklist.renameList': w('Renommer une liste à cocher', 'checklist', entity()),
  'checklist.removeList': w('Retirer une liste à cocher et ses cases', 'checklist', entity()),
  'checklist.moveList': w('Déplacer une liste à cocher', 'checklist', entity()),
  // T7b : responsable et échéance d'une case (valeurs absolues) ; la carte créée depuis une case est notée sans que la méthode crée rien.
  'checklist.setDetails': w('Changer le responsable ou l’échéance d’une case', 'checklist', entity()),
  'checklist.markConverted': w('Noter la carte créée depuis une case', 'checklist', entity()),
  'checklist.counts': r('Compter les cases cochées des cartes d’un projet', 'checklist', project()),
  // --- Chantier BAO-21 (D-259) : marque « vu » de « Pour vous » (module `activity`), propre au poste et au compte, comme `profile.get`.
  'activity.seen': always('Lire la marque « vu » de « Pour vous »', 'workspace', POSTE),
  'activity.markSeen': always('Marquer « Pour vous » comme vu', 'workspace', POSTE, 'write'),
  // Étape 3 (D-274) : circuit de visa d'un document (module `docreviews`). Lecture et écritures du groupe `documents`, sur
  // l'élément document ; un visa ou un circuit (`reviewerId`, `circuitId`) vise son document (cible rendue par le module). Aucun
  // groupe nouveau, aucune méthode toujours permise ; le service ajoute la garde « seul le relecteur nommé ».
  'docReview.list': r('Lire les visas d’un document', 'documents', item('documentId')),
  'docReview.open': w('Ouvrir un circuit de visa sur un document', 'documents', item('documentId')),
  'docReview.giveVisa': w('Poser son visa sur un document', 'documents', entity('reviewerId')),
  'docReview.changeVisa': w('Changer son visa sur un document', 'documents', entity('reviewerId')),
  'docReview.inscribeVisa': w('Inscrire un visa reçu sur un document', 'documents', entity('reviewerId')),
  'docReview.close': w('Clore un circuit de visa', 'documents', entity('circuitId')),
  'docReview.withdraw': w('Retirer un circuit de visa', 'documents', entity('circuitId')),
  // --- Fin du bloc BAO-21. ---

  // --- Chantier SONDAGES (D-258) : sondages d'un projet (module `surveys`). Groupe « Projets » : qui modifie le projet crée, ouvre,
  // clôt et saisit (responsable de projet, administrateur) ; qui le lit voit la liste et la synthèse. `survey.responses` (réponses
  // nominatives une à une) et `survey.checkUrn` sont classées « écriture » pour suivre ce même droit : elles n'écrivent rien.
  'survey.list': r('Lister les sondages d’un projet', 'projects', project()),
  'survey.get': r('Lire un sondage', 'projects', moduleEntity()),
  'survey.results': r('Lire la synthèse d’un sondage', 'projects', moduleEntity()),
  'survey.responses': w('Lire les réponses nominatives d’un sondage, une à une', 'projects', moduleEntity('surveyId')),
  'survey.create': w('Créer un sondage', 'projects', project()),
  'survey.update': w('Modifier un sondage en brouillon', 'projects', moduleEntity()),
  'survey.copy': w('Copier un sondage', 'projects', moduleEntity()),
  'survey.open': w('Ouvrir un sondage', 'projects', moduleEntity()),
  'survey.close': w('Clore un sondage', 'projects', moduleEntity()),
  'survey.remove': w('Retirer un sondage', 'projects', moduleEntity()),
  'survey.answer': w('Saisir une réponse nominative à un sondage', 'projects', moduleEntity('surveyId')),
  'survey.removeResponse': w('Retirer une réponse nominative d’un sondage', 'projects', moduleEntity()),
  'survey.castBallot': w('Déposer un bulletin anonyme (urne ou recopie)', 'projects', moduleEntity()),
  'survey.exportResults': r('Exporter la synthèse ou les commentaires d’un sondage', 'projects', moduleEntity()),
  'survey.exportResponses': w('Exporter les réponses nominatives d’un sondage', 'projects', moduleEntity('surveyId')),
  'survey.exportForm': w('Exporter le questionnaire d’un sondage nominatif en fichier', 'projects', moduleEntity()),
  'survey.importResponse': w('Importer un fichier de réponse dans un sondage nominatif', 'projects', moduleEntity('surveyId')),
  // Répondre à un questionnaire reçu : aucune donnée de l'espace n'est lue ni écrite (un fichier lu, un fichier écrit hors de
  // l'espace). Lectures ordinaires, ouvertes à tout compte qui lit au moins un projet (comme un export).
  'survey.readForm': r('Lire un fichier de questionnaire reçu', 'projects', WS, { anyScope: true }),
  'survey.writeResponseFile': r('Écrire son fichier de réponse à un questionnaire reçu', 'projects', WS, { anyScope: true }),
  'survey.checkUrn': w('Vérifier qu’une urne peut s’ouvrir sur ce poste', 'projects', moduleEntity()),
  'survey.recordClosing': w('Appliquer la clôture d’un sondage anonyme reçue d’un autre poste (rejeu de la synchronisation)', 'projects', moduleEntity(), { equivalentTo: 'survey.close' }),
  // --- Fin du bloc SONDAGES. ---

  // --- Chantier BAO-22 (D-259) : analyses d'un projet (SWOT, Pareto, Ishikawa…), module `analyses`. Groupe « Projets » : lire
  // suit la lecture du projet ; écrire est un geste de pilotage du projet (aucun groupe nouveau). Jamais de suppression (D-64).
  'analysis.list': r('Lire les analyses du projet', 'projects', project()),
  'analysis.get': r('Lire une analyse du projet', 'projects', project()),
  'analysis.create': w('Créer une analyse du projet', 'projects', project()),
  'analysis.update': w('Modifier une analyse du projet', 'projects', project()),
  'analysis.archive': w('Archiver une analyse du projet', 'projects', project()),
  'analysis.restore': w('Restaurer une analyse archivée du projet', 'projects', project()),
  'analysis.exportPdf': r('Exporter un dossier d’opportunité en PDF', 'projects', project()),
  // --- Fin du bloc BAO-22. ---

  /* ---------------------------------------------------------------- Colonnes du tableau Kanban (module `boards`, D1B) */
  // Lire un tableau et ranger une carte relèvent du groupe « Objets » (le Contributeur place les cartes) ; régler les colonnes
  // est une configuration du projet (groupe « Projets », comme `phases.assignRole`) : responsable de projet et administrateur.
  // `board.get` vise le projet entier (sans type ni objet) : un compte à lecture limitée est refusé, voulu (il voit les colonnes
  // de la méthode, sans réglage). K-LIBRE : les colonnes sont libres sur tous les projets ; les deux droits d'affichage restent au
  // catalogue (un poste ancien peut encore envoyer ces opérations, stockées sans effet), le libellé le dit.
  'board.get': r('Lire les colonnes d’un tableau', 'items', project()),
  'board.placeCard': w('Ranger une carte dans une colonne du tableau', 'items', item('itemId')),
  'board.createColumn': w('Ajouter une colonne au tableau', 'projects', project()),
  'board.createColumns': w('Ajouter plusieurs colonnes au tableau', 'projects', project()),
  'board.updateColumn': w('Renommer ou déplacer une colonne du tableau', 'projects', project()),
  'board.removeColumn': w('Retirer une colonne du tableau', 'projects', project()),
  'board.setDisplay': w('Réglage d’affichage ancien (sans effet)', 'projects', project()),
  'board.resetDisplay': w('Réglage d’affichage ancien (sans effet)', 'projects', project()),
  // Limite de cartes d'une colonne (D2a) : un réglage du projet, comme l'affichage des colonnes (Responsable de projet et administrateur).
  'board.setLimit': w('Régler la limite de cartes d’une colonne', 'projects', project()),
  // D3 : la case « Terminé » est un repère du tableau (D-66). Écrire = droit d'écrire sur la carte (groupe « Objets »), comme `board.placeCard` ;
  // lire vise le projet entier, comme `board.get` : un compte à lecture limitée ne voit pas la marque.
  'board.setDone': w('Marquer une carte comme terminée ou non', 'items', item('itemId')),
  'board.getDone': r('Lire les cartes terminées d’un tableau', 'items', project()),
  // T4a : archiver une carte. Lire l'archive vise le projet entier, comme `board.get` (un compte à lecture limitée ne la lit pas). Écrire :
  // groupe « Objets » ; la cible de l'appel est le projet (une liste de cartes), le service contrôle le droit d'écrire sur chaque carte.
  'board.getArchive': r('Lire les cartes archivées d’un tableau', 'items', project()),
  'board.archiveCards': w('Archiver des cartes du tableau', 'items', project()),
  'board.restoreCards': w('Restaurer des cartes archivées du tableau', 'items', project()),
  // T4b : archiver ou restaurer une colonne = configuration du projet (groupe « Projets », comme `board.removeColumn` d'avant) ; archiver ou
  // déplacer toutes les cartes d'une colonne = écrire des cartes (groupe « Objets », cible projet, droit contrôlé carte par carte par le service).
  'board.archiveColumn': w('Archiver une colonne du tableau', 'projects', project()),
  'board.restoreColumn': w('Restaurer une colonne archivée du tableau', 'projects', project()),
  'board.archiveColumnCards': w('Archiver toutes les cartes d’une colonne', 'items', project()),
  'board.moveAllCards': w('Déplacer toutes les cartes d’une colonne', 'items', project()),
  // T5a : déplacer des cartes choisies = écrire des cartes (groupe « Objets », cible projet) ; le service contrôle le droit sur chaque carte (tout ou rien).
  'board.moveCards': w('Déplacer des cartes choisies', 'items', project()),
  // T6b : trier une colonne = ranger ses cartes (groupe « Objets », comme `board.placeCard` et `board.moveAllCards`). Cible projet ; le droit
  // d'écrire chaque carte (type et objet) est contrôlé carte par carte au service, comme `items.reorder` : une carte refusée refuse tout le tri.
  'board.sortColumn': w('Trier les cartes d’une colonne du tableau', 'items', project()),
  // T6c : copier une colonne = créer une colonne (groupe « Projets », comme `board.createColumns`) ; les cartes d'une copie « avec ses cartes » sont créées par `items.create`.
  'board.copyColumn': w('Copier une colonne du tableau', 'projects', project()),
  // T5b : modèles de carte. Lire vise le projet entier, comme `board.get` (un compte à lecture limitée n'en voit ni le nom ni le nombre).
  // Enregistrer, archiver, restaurer = droit de créer une carte de ce type (cible `newItem`, comme `items.create`). Pour archiver et
  // restaurer, `typeKey` est le type du modèle : le service refuse un type qui n'est pas celui du modèle (`templates.ts`), donc le droit
  // est bien celui du type du modèle, évalué modèle par modèle.
  'board.getTemplates': r('Lire les modèles de carte du projet', 'items', project()),
  'board.saveTemplate': w('Enregistrer un modèle de carte', 'items', { kind: 'newItem', project: 'projectId', type: 'typeKey', title: 'title', fields: 'fields' }),
  'board.archiveTemplate': w('Archiver un modèle de carte', 'items', { kind: 'newItem', project: 'projectId', type: 'typeKey' }),
  'board.restoreTemplate': w('Restaurer un modèle de carte archivé', 'items', { kind: 'newItem', project: 'projectId', type: 'typeKey' }),
  // Colonne des cartes nouvelles : un réglage du tableau, comme archiver une colonne (groupe « Projets ») ; la liste des cartes sans rangement est rangée par l'opération.
  'board.setIntakeColumn': w('Choisir la colonne qui reçoit les cartes nouvelles', 'projects', project()),
  // l3-6 (D-293 Q28) : un réglage du projet, comme la colonne des cartes nouvelles (groupe « Projets ») ; le dépôt lui-même passe par `items.transition`.
  'board.setStatusChoice': w('Choisir si déplacer une carte change son statut', 'projects', project()),

  /* ---------------------------------------------------------------- Étiquettes d'un projet (module `labels`, D2a) */
  // Lire, créer et poser relèvent du groupe « Objets » (le Contributeur crée et pose sans quitter le tableau) ; renommer,
  // recolorer et retirer changent le sens de toutes les cartes qui portent l'étiquette : groupe « Projets », comme les colonnes.
  // `label.get` vise le projet entier (sans type ni objet) : un compte à lecture limitée est refusé, voulu.
  'label.get': r('Lire les étiquettes d’un projet', 'items', project()),
  'label.create': w('Créer une étiquette', 'items', project()),
  'label.attach': w('Poser une étiquette sur une carte', 'items', item('itemId')),
  'label.detach': w('Enlever une étiquette d’une carte', 'items', item('itemId')),
  // T5a : poser ou enlever une étiquette sur des cartes choisies ; cible projet, le service contrôle `label.attach` / `label.detach` carte par carte (tout ou rien).
  'label.setOnCards': w('Poser ou enlever une étiquette sur des cartes choisies', 'items', project()),
  'label.update': w('Renommer ou recolorer une étiquette', 'projects', project()),
  'label.remove': w('Retirer une étiquette du projet', 'projects', project()),

  /* ---------------------------------------------------------------- Commentaires d'une carte (module `comments`, D2B) */
  // Groupe « Objets », comme `board.placeCard` : le Contributeur et le Responsable de projet commentent ; le Valideur,
  // l'Observateur et un compte à lecture partielle lisent sans écrire. Un commentaire se modifie par le droit d'écriture de
  // sa carte (cible rendue par le module pour `id`) ; le service ajoute la règle « seul l'auteur ». `comment.counts` vise le
  // projet entier (sans type ni objet) : un compte à lecture limitée est refusé, voulu.
  'comment.list': r('Lire les commentaires d’une carte', 'items', item('itemId')),
  'comment.add': w('Écrire un commentaire sur une carte', 'items', item('itemId')),
  'comment.edit': w('Modifier son commentaire', 'items', entity()),
  'comment.remove': w('Supprimer son commentaire', 'items', entity()),
  'comment.counts': r('Compter les commentaires des cartes d’un projet', 'items', project()),

  /* ---------------------------------------------------------------- Pièces jointes d'une carte (module `cardfiles`, D2B) */
  // Groupe « Objets », comme les commentaires. `cardfile.add` a deux formes : `sourcePath` (fichier de ce poste, jamais captée)
  // et `fileRef`. Une pièce se retire par le droit d'écriture de sa carte (cible rendue par le module pour `id`).
  // `cardfile.counts` vise le projet entier : un compte à lecture limitée est refusé, voulu.
  'cardfile.list': r('Lire les pièces jointes d’une carte', 'items', item('itemId')),
  'cardfile.add': w('Joindre un fichier à une carte', 'items', item('itemId'), { sources: ['sourcePath'] }),
  'cardfile.remove': w('Retirer une pièce jointe d’une carte', 'items', entity()),
  'cardfile.counts': r('Compter les pièces jointes des cartes d’un projet', 'items', project()),

  /* ---------------------------------------------------------------- Boutons du Kanban (module `automations`, T11a) */
  // Lire vise le projet entier (comme `board.getDone`) : un compte à lecture limitée ne voit ni les boutons ni les exécutions (voulu : un bilan
  // cite des cartes). Créer, modifier, mettre de côté, mettre en pause un bouton : le droit de régler les colonnes (groupe « Projets », comme
  // `board.createColumn`). Appuyer (réclamer, clore, annuler une exécution) : droit de modifier une carte (groupe « Objets », cible projet,
  // comme `board.archiveCards`) ; chaque geste du bouton garde son propre droit, lu par l'écran avant d'appuyer.
  'automation.list': r('Lire les boutons et les exécutions d’un tableau', 'items', project()),
  'automation.saveButton': w('Créer ou modifier un bouton du tableau', 'projects', project()),
  'automation.archiveButton': w('Mettre un bouton de côté', 'projects', project()),
  'automation.restoreButton': w('Remettre un bouton en service', 'projects', project()),
  'automation.setPaused': w('Mettre les automatisations du projet ou un bouton en pause', 'projects', project()),
  'automation.beginRun': w('Commencer l’exécution d’un bouton', 'items', project()),
  'automation.finishRun': w('Terminer l’exécution d’un bouton', 'items', project()),
  'automation.markUndone': w('Noter l’annulation d’une exécution de bouton', 'items', project()),
  // T11b : l'échéance qui se répète est un réglage de la carte (droit de modifier cette carte) ; l'avance elle-même passe par `beginRun`/`finishRun`.
  // T11c : créer, modifier, mettre de côté une carte qui se répète : le droit de régler les colonnes du tableau, comme les boutons ; la création à l'ouverture
  // passe par `beginRun`/`finishRun` (droit de modifier une carte) et par les méthodes de création de carte, que l'écran lit avant d'écrire.
  'automation.saveRepeat': w('Créer ou modifier une carte qui se répète', 'projects', project()),
  'automation.archiveRepeat': w('Mettre une carte qui se répète de côté', 'projects', project()),
  'automation.restoreRepeat': w('Remettre une carte qui se répète en service', 'projects', project()),
  'automation.setDueRepeat': w('Régler l’échéance qui se répète d’une carte', 'items', item('itemId')),

  /* ---------------------------------------------------------------- Règles automatiques du Kanban (module `rules`, T12a) */
  // Lire : comme les boutons (groupe « Objets », cible projet) ; un compte à lecture limitée ne lit pas les règles (l'écran n'appelle pas). Écrire, changer,
  // désactiver, mettre de côté, remettre une règle : le droit de régler les colonnes (groupe « Projets », comme `board.createColumn`). Faire agir une règle
  // (`begin`, `finish`, `skip`) : droit de modifier une carte (cible projet, comme `automation.beginRun`) ; chaque geste de la règle garde son propre droit,
  // lu par l'écran avant d'agir. La pause est `automation.setPaused` (T11) : une seule pause pour les boutons et les règles.
  'rule.list': r('Lire les règles automatiques d’un tableau', 'items', project()),
  'rule.create': w('Créer une règle automatique', 'projects', project()),
  'rule.update': w('Modifier, activer ou désactiver une règle automatique', 'projects', project()),
  'rule.archive': w('Mettre une règle automatique de côté', 'projects', project()),
  'rule.restore': w('Remettre une règle automatique en service', 'projects', project()),
  'rule.begin': w('Commencer l’exécution d’une règle automatique', 'items', project()),
  'rule.finish': w('Terminer l’exécution d’une règle automatique', 'items', project()),
  'rule.skip': w('Noter qu’une règle automatique n’a pas pu agir', 'items', project()),
  // T12b : régler le plafond par heure = régler le tableau (groupe « Projets », comme écrire une règle).
  'rule.setCap': w('Régler le plafond d’actions de règles par heure', 'projects', project()),
  // T12c : les règles d'échéance. Lire les marques = lire les règles (groupe « Objets », cible projet). Réclamer la marque = comme `rule.begin` (groupe « Objets »,
  // cible projet : la décision ne dépend ni de l'existence de la carte ni de celle de la règle — même refus pour un compte à droits d'objet que la carte existe,
  // soit lisible ou non, ou n'existe pas). Chaque geste qui suit garde son droit de carte, décidé carte par carte.
  'rule.listFired': r('Lire les marques des règles d’échéance déjà appliquées', 'items', project()),
  'rule.claimFired': w('Réclamer la marque d’une règle d’échéance pour une carte', 'items', project()),

  /* ---------------------------------------------------------------- Modèles de tableau (T9b) : propres au poste et au compte */
  // Droit ordinaire à cible espace, `anyAccount` comme `projects.create` : un modèle sert à créer un projet et n'ouvre aucune donnée de projet
  // (le service ne lit aucun projet ; le contenu est celui que l'écran a lu avec les droits de la personne). Pas `always` : plafond de 83 atteint.
  'boardmodel.list': r('Lire ses modèles de tableau', 'projects', WS, { anyScope: true, anyAccount: true }),
  'boardmodel.save': w('Garder un modèle de tableau', 'projects', WS, { anyAccount: true }),
  'boardmodel.archive': w('Archiver un modèle de tableau', 'projects', WS, { anyAccount: true }),
  'boardmodel.restore': w('Restaurer un modèle de tableau', 'projects', WS, { anyAccount: true }),

  /* ---------------------------------------------------------------- Fichier du projet (module `projectfile`, F1A) */
  // Groupe « Sauvegardes » : aucun préréglage ne reçoit ces capacités. Le fichier est en clair et contient tout le projet :
  // il se fabrique sur le droit de tout lire (`admin`), comme l'export de toutes les données.
  'projectfile.build': a('Fabriquer le fichier d’un projet', 'backup'),
  'projectfile.apply': a('Reprendre un fichier du projet dans cet espace', 'backup'),
  // Nature « administration » (comme la fabrication et la reprise) : une lecture de fichier ne donne pas, par les préréglages de
  // lecture, l'accès à un projet entier fabriqué en clair par une autre personne. `filePath` est un fichier source.
  'projectfile.inspect': { ...a('Examiner un fichier du projet', 'backup'), sources: ['filePath'] },
  // F2 : mêmes règles (« administration », aucun préréglage). La liste ne lit que les en-têtes du dossier réservé du dossier partagé ;
  // le dépôt écrit le fichier du projet, en clair, dans ce dossier.
  'projectfile.list': a('Lister les fichiers du projet du dossier partagé', 'backup'),
  'projectfile.deposit': a('Enregistrer un projet dans le dossier partagé', 'backup'),
  'projectfile.relays': a('Lister les projets donnés et prêtés depuis ce poste', 'backup'),
  'projectfile.givePreview': a('Voir ce qui voyagerait dans le don d’un projet', 'backup'),
  'projectfile.give': a('Donner un projet dans le dossier partagé', 'backup'),
  'projectfile.handBack': a('Rendre un projet prêté', 'backup'),
  'projectfile.reclaim': a('Reprendre la main sur un projet donné', 'backup'),
  'projectfile.extend': a('Prolonger la date de fin d’un prêt de projet', 'backup'),
  'projectfile.confirmLentWrite': a('Confirmer la modification d’un projet que vous avez donné', 'backup'),
  'projectfile.endNotices': a('Voir les messages de fin de prêt de projet', 'backup'),
  'projectfile.dismissEndNotice': a('Fermer un message de fin de prêt de projet', 'backup'),
  // Reprendre : comme `apply` (« administration », aucun préréglage) ; `filePath` est un fichier source.
  'projectfile.signer': a('Voir le sceau de ce poste (lecture seule)', 'backup'),
  'projectfile.createSigner': a('Créer le sceau de ce poste pour signer les fichiers du projet', 'backup'),
  'projectfile.signers': a('Lister les personnes reconnues par ce poste', 'backup'),
  'projectfile.recognize': { ...a('Reconnaître la personne qui a signé un fichier du projet', 'backup'), sources: ['filePath'] },
  'projectfile.retire': a('Ne plus reconnaître une personne', 'backup'),
  'projectfile.refreshOwn': a('Refaire et signer les anciens fichiers du projet que ce poste a fabriqués', 'backup'),
  'projectfile.take': { ...a('Reprendre un projet donné ou enregistré par un autre poste', 'backup'), sources: ['filePath'] },

  /* ---------------------------------------------------------------- Comptes et droits */
  'access.status': always('État des droits et compte courant', 'access', ACCOUNT),
  'access.selectAccount': always('Choisir son compte sur ce poste', 'access', ACCOUNT, 'write'),
  'access.leaveAccount': always('Quitter son compte sur ce poste', 'access', ACCOUNT, 'write'),
  // CH-96 (SEC-B-15) : code local d'un compte et politique du poste — donnée du coffre du poste et table propre
  // au poste ; la preuve du code ou la capacité « Modifier un compte » est exigée par le service lui-même.
  'access.setAccountCode': always('Définir ou changer le code local d’un compte', 'access', 'Concerne le coffre des secrets du poste (empreinte du code, jamais le code), pas les données de l’espace ; la preuve du code actuel ou la capacité de gérer les comptes est exigée pour un changement.', 'write'),
  'access.clearAccountCode': always('Retirer le code local d’un compte', 'access', 'Concerne le coffre des secrets du poste, pas les données de l’espace ; le code actuel ou la capacité de gérer les comptes est exigée.', 'write'),
  'access.setStationPolicy': always('Régler l’exigence de code à la sélection sur ce poste', 'access', 'Réglage propre au poste (jamais répliqué) ; choisir un compte protégé demande toujours son code. Renforcer l’exigence est libre ; le retrait de l’exigence (exception justifiée, tracée) demande « Modifier ou désactiver un compte » et la preuve de son propre code, contrôlées par le service.', 'write'),
  // UC-36 / UC-42 (C5, D-52 O2 ; C5b, D-53) : l'invitation est propre au poste. Émettre et révoquer sont « toujours permises »
  // côté catalogue, mais le service exige la capacité « Modifier ou désactiver un compte » (qui suffit) et la preuve du code de
  // l'émetteur ; prendre un compte est « toujours permis » (l'appelant n'a aucun compte utilisable), l'épreuve est dans le service.
  'access.issueInvitation': always('Inviter une personne à prendre un compte', 'access', 'Concerne le poste (empreinte de l’invitation dans le coffre du poste), pas les données de l’espace ; la capacité « Modifier ou désactiver un compte » et la preuve du code de l’émetteur sont exigées par le service.', 'write'),
  'access.revokeInvitation': always('Annuler l’invitation d’un compte', 'access', 'Concerne le poste (invitation propre à ce poste), pas les données de l’espace ; la capacité « Modifier ou désactiver un compte » est exigée par le service.', 'write'),
  'access.claimAccount': always('Prendre un compte avec un code d’invitation', 'access', 'Concerne le poste (code du compte dans le coffre du poste), pas les données de l’espace ; la valeur d’invitation remise par un administrateur est vérifiée par le service (cinq essais, usage unique).', 'write'),
  // UC-36 (C6, D-52 O5) : la clé de récupération. Reprendre un compte administrateur est « toujours permis » (l'appelant n'a, par
  // définition, aucun compte utilisable) : la clé (somme de contrôle, temporisation persistante, usage unique) et le compte visé
  // (administrateur complet, actif) sont contrôlés par le service. Générer, confirmer et révoquer sont de l'administration ; le
  // service exige en plus « toutes les capacités » et la preuve du code de l'appelant.
  'access.generateRecoveryKey': a('Créer ou remplacer la clé de récupération de ce poste', 'access'),
  'access.confirmRecoveryKey': a('Confirmer la clé de récupération de ce poste', 'access'),
  'access.revokeRecoveryKey': a('Révoquer la clé de récupération de ce poste', 'access'),
  'access.recoverAdministrator': always('Reprendre un compte administrateur avec la clé de récupération', 'access', 'Concerne le poste (code du compte dans le coffre du poste, empreinte de la clé dans ses réglages), pas les données de l’espace ; la clé de récupération est vérifiée par le service (somme de contrôle, temporisation persistante, usage unique, compte administrateur actif).', 'write'),
  'access.myPermissions': always('Voir ses propres permissions', 'access', ACCOUNT),
  'access.projectReaderCount': r('Compter les lecteurs d’un projet', 'projects', project()),
  'access.enableTeam': a('Passer l’espace en équipe', 'access'),
  'access.disableTeam': a('Revenir au mode individuel', 'access'),
  'access.catalog': a('Lire le catalogue des capacités', 'access'),
  'access.presets': a('Lire les préréglages de rôles', 'access'),
  'access.accounts': a('Lister les comptes', 'access'),
  'access.createAccount': a('Créer un compte', 'access'),
  'access.updateAccount': a('Modifier ou désactiver un compte', 'access'),
  'access.roles': a('Lister les rôles', 'access'),
  'access.createRole': a('Créer un rôle', 'access'),
  'access.updateRole': a('Modifier un rôle', 'access'),
  'access.deleteRole': a('Supprimer un rôle', 'access'),
  'access.assignments': a('Lister les attributions', 'access'),
  'access.assign': { ...a('Attribuer un rôle', 'access'), target: optProject('scope.projectId') },
  'access.unassign': { ...a('Retirer une attribution', 'access'), target: entity() },
  'access.effective': a('Voir les permissions effectives d’un compte', 'access'),
  // Partage simple d'un projet (P1a) : nature « administration » (ni Lecture ni Modification ne les ont), cible = le
  // projet ; le rôle système Propriétaire les accorde, et le service vérifie en plus que l'appelant est propriétaire
  // du projet ou administrateur de l'espace.
  'access.projectShares': a('Voir qui a accès à un projet', 'access', project()),
  'access.shareProject': a('Partager un projet (Lecture ou Modification)', 'access', project()),
  'access.transferProjectOwner': a('Changer le propriétaire d’un projet', 'access', project()),
  // Projets sans propriétaire actif (P1b) : liste d'administration, cible = l'espace ; appelle ensuite le transfert existant.
  'access.ownerlessProjects': a('Lister les projets sans propriétaire actif', 'access'),

  /* ---------------------------------------------------------------- Communications (COM-1a) : lecture / modification du projet */
  'communications.list': r('Lire les communications du projet', 'communications', project()),
  'communications.create': w('Créer une communication du projet', 'communications', project()),
  'communications.copyStandard': w('Copier une communication standard dans le projet', 'communications', project()),
  'communications.update': w('Modifier une communication du projet', 'communications', project()),
  'communications.archive': w('Archiver une communication du projet', 'communications', project()),
  // La copie ne modifie rien dans l'espace : même droit que la lecture du projet dont le texte est tiré.
  'communications.copy': r('Copier une communication du projet dans le presse-papiers', 'communications', project()),

  // --- Chantier BAO-7 (UC-15, UC-21, D-259) : météo et points d'avancement ; ajouts seulement, groupe existant. ---
  // Groupe « Projets » : écritures comme `projects.update`, lectures comme la lecture du projet. Un point (`id`) est résolu
  // par le module (`reports/access.ts` : projet de la ligne).
  'report.list': r('Lire les points d’avancement du projet', 'projects', project()),
  'report.get': r('Lire un point d’avancement', 'projects', moduleEntity()),
  'report.latest': r('Lire la météo du projet (dernier point d’avancement)', 'projects', project()),
  'report.create': w('Poser la météo du projet (nouveau point d’avancement)', 'projects', project()),
  'report.update': w('Changer la météo d’un point d’avancement et ses choix du diaporama', 'projects', moduleEntity()),
  'report.remove': w('Supprimer un point d’avancement', 'projects', moduleEntity()),
  'report.record': w('Enregistrer un point d’avancement reçu d’un autre poste (rejeu de la synchronisation)', 'projects', project(), { equivalentTo: 'report.create' }),
  // Fichier écrit hors de l'espace au chemin choisi (R-41) : rien n'est écrit dans l'espace, même droit que la lecture du projet.
  'report.exportWord': r('Exporter le rapport d’un point d’avancement (Word)', 'projects', project()),
  'report.exportDeck': r('Exporter le diaporama de comité d’un point d’avancement', 'projects', project()),
  'report.exportPdf': r('Exporter le rapport d’un point d’avancement (PDF)', 'projects', project()),
  // Portefeuille (étape 3) : liste utile à qui lit au moins un projet ; le résultat est réduit par le service aux projets que le
  // compte lit (décision à blanc par projet, sans trace).
  'report.latestByProject': r('Lire la météo des projets (portefeuille)', 'projects', WS, { anyScope: true }),
  // --- Fin du bloc BAO-7. ---

  // --- Chantier BAO-9 (relance D-264/D-265, R-2 ; UC-25, UC-32) : phrase d'envoi du compte rendu ; ajouts seulement, groupe existant. ---
  // Lecture comme `communications.list` (projet ; sans projet : l'espace, page « Connecteurs ») ; réglage du projet comme
  // `communications.update` (Responsable de projet, pas le Contributeur ni l'Observateur, B4) ; réglage de l'espace :
  // administration, comme `workspace.rename`. Un refus ne lit rien : ni l'existence ni le texte d'une phrase réglée.
  'mailsend.phrase': r('Lire la phrase d’envoi du compte rendu', 'communications', optProject()),
  'mailsend.setProjectPhrase': w('Régler la phrase d’envoi du compte rendu du projet', 'communications', project()),
  'mailsend.setWorkspacePhrase': a('Régler la phrase d’envoi du compte rendu de l’espace', 'communications'),
  // --- Fin du bloc BAO-9. ---

  /* ---------------------------------------------------------------- Recherche globale (module `search`, T10) */
  // Lecture seule, accordée à tout compte actif (comme `projects.list`) : sans cela, chaque rôle déjà créé devrait être réédité
  // pour que la recherche existe en équipe. Elle n'ouvre rien par elle-même : le résultat est **filtré objet par objet et champ par
  // champ** par `filterResult` (module `access`), avec les mêmes décisions que les listes (`items.get`, `projects.list`,
  // `comment.list`, `meetings.get`) ; un compte à lecture partielle ne voit ni titre, ni extrait, ni nom de projet, ni nombre
  // d'un objet qu'il ne lit pas. Aucune écriture.
  'search.run': r('Chercher dans les projets, les cartes et les réunions', 'items', WS, { anyScope: true, anyAccount: true }),

  /* ---------------------------------------------------------------- RES-PERS — RES-PERS2 — Liste des personnes (module `people`), début du bloc du chantier */
  // Lecture ordinaire, accordée dès que le compte la tient sur au moins une portée (`anyScope`, comme la liste des projets) : tout compte qui lit
  // un projet reçoit ainsi, dans ses champs « personne », les personnes sans compte et les autres écritures ; un compte sans aucune attribution
  // ne la reçoit pas (ni `anyAccount` ni « toujours permise »). Elle ne rend que des noms, le compte lié, les autres écritures et les refus
  // mémorisés : aucune donnée de projet, aucune date de projet, aucune charge.
  // Écritures (RES-PERS2, réponses du propriétaire du 2026-11-18 — D-255 : « aussi les chefs de projet » ; D-256, retirer : « Oui, eux aussi ») :
  // inscrire, renommer, lier ou délier, retirer, fusionner, défaire une fusion, refuser une proposition et lever ce refus sont des
  // **écritures ordinaires** (nature `write`), groupe
  // « Comptes et droits » (aucun groupe nouveau), cible l'espace, accordées dès que le compte tient sans règle une écriture qui les couvre sur
  // **au moins une portée** (`anyScope`) : l'Administrateur ; un rôle copié de « Responsable de projet » (toutes les écritures), même attribué
  // sur un seul projet ; un rôle fait main qui accorde toutes les écritures, ce groupe en écriture, ou la capacité nommée. Pas le
  // Contributeur, le Valideur ni l'Observateur (écritures par d'autres groupes ou capacités nommées). La liste est commune à l'espace : la
  // tenir sur un projet — ou sur un seul objet, ou un seul type d'élément — c'est la tenir pour tout l'espace, retirer compris (portée
  // acceptée par le propriétaire, D-256 : « Oui, ça me va »). Plus aucune écriture de la liste n'est d'administration. Fusionner exige
  // toujours la confirmation d'une personne (`confirmed: true`, contrat `people.merge`) : le droit n'en dispense pas ; retirer garde sa
  // fenêtre de confirmation à l'écran.
  'people.list': r('Lire la liste des personnes', 'access', WS, { anyScope: true }),
  'people.add': w('Inscrire une personne sans compte dans la liste des personnes', 'access', WS, { anyScope: true }),
  'people.rename': w('Renommer une personne de la liste', 'access', WS, { anyScope: true }),
  'people.setAccount': w('Lier une personne de la liste à un compte, ou la délier', 'access', WS, { anyScope: true }),
  'people.remove': w('Retirer une personne de la liste', 'access', WS, { anyScope: true }),
  'people.merge': w('Fusionner deux noms d’une même personne (après confirmation)', 'access', WS, { anyScope: true }),
  'people.unmerge': w('Défaire la fusion de deux noms d’une même personne', 'access', WS, { anyScope: true }),
  'people.markDistinct': w('Noter que deux noms voisins sont deux personnes différentes (la fusion n’est plus proposée)', 'access', WS, { anyScope: true }),
  'people.unmarkDistinct': w('Proposer à nouveau la fusion de deux noms notés comme deux personnes différentes', 'access', WS, { anyScope: true }),
  /* ---------------------------------------------------------------- RES-PERS — RES-PERS2 — fin du bloc du chantier */
};

/** Capacité qui gère les droits : au moins un compte actif doit la garder sur l'espace (anti-blocage). */
export const MANAGE_CAPABILITY = 'access.assign';

/** Règle par défaut d'une méthode sans précision (RC-03). */
export function defaultPrecision(method: string): CapabilityPrecision {
  return { label: method, nature: 'write', group: DEFAULT_GROUP, target: { kind: 'workspace' } };
}

function moduleOf(method: string, modules: Readonly<Record<string, Readonly<Record<string, unknown>>>>): string {
  for (const [m, schemas] of Object.entries(modules)) if (Object.prototype.hasOwnProperty.call(schemas, method)) return m;
  return method.split('.')[0] ?? '';
}

/**
 * Règles de toutes les méthodes connues : déduites des schémas de l'API (`API_MODULE_PARAMS`), précisées ici ou
 * sous la règle par défaut. Chaque méthode reçoit exactement une règle.
 */
export function buildRules(modules: Readonly<Record<string, Readonly<Record<string, unknown>>>>): Map<string, CapabilityRule> {
  const rules = new Map<string, CapabilityRule>();
  const methods = Object.values(modules).flatMap((schemas) => Object.keys(schemas));
  for (const method of [...new Set(methods)].sort()) {
    const precision = Object.prototype.hasOwnProperty.call(CAPABILITY_PRECISIONS, method) ? CAPABILITY_PRECISIONS[method]! : null;
    const p = precision ?? defaultPrecision(method);
    rules.set(method, { ...p, method, module: moduleOf(method, modules), status: !precision ? 'default' : p.always ? 'always' : 'precise' });
  }
  return rules;
}

const GROUP_LABELS = new Map(ACCESS_GROUPS.map((g) => [g.key, g.label]));

export function groupLabel(group: string): string {
  return GROUP_LABELS.get(group) ?? group;
}

/** Entrées lisibles du catalogue. */
export function catalogEntries(rules: Map<string, CapabilityRule>): CapabilityEntry[] {
  return [...rules.values()].map((rule) => ({
    method: rule.method,
    module: rule.module,
    label: rule.label,
    nature: rule.nature,
    group: rule.group,
    groupLabel: groupLabel(rule.group),
    scopeText:
      (rule.anyScope ? `${targetRuleText(rule.target)} (accordée par une permission sur n’importe quelle portée)` : targetRuleText(rule.target)) +
      (rule.sources?.length ? ` ; fichier source (${rule.sources.join(', ')}) : couvert par une lecture de l’élément dont il dépend, ou hors de l’espace` : '') +
      (rule.note ? ` ; ${rule.note}` : ''),
    status: rule.status,
    ...(rule.always ? { alwaysReason: rule.always } : {}),
  }));
}

export const NATURE_LABELS: Record<AccessNature, string> = { read: 'lecture', write: 'écriture', admin: 'administration' };
