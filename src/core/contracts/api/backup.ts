/**
 * CONTRAT DE MODULE « backup » — responsable : chantier SAV (UC-03, depuis le 2026-10-23 ; auparavant A, clos) ;
 * schémas et types `backup.audit*` : chantier SEC (Journal, REV-IA-3), par passage.
 * Les méthodes de ce module sont préfixées par `backup.`. Seul le responsable du module modifie ce fichier.
 *
 * - Sauvegarde, inspection, restauration, export lisible (UC-03) ;
 * - journal d'audit de l'espace (UC-37) : méthodes `backup.audit*`, en lecture seule.
 */
import { z } from 'zod';
import type { ProjectFolderBackupReport } from '../project-folder';
import type { BackupReason, BackupSummary } from '../../backup/format';
import type { HistoryEvent } from '../entities';
import { secretPasswordProblem } from '../../domain/workspace-password';
import { idSchema, noParams, type ModuleApi } from './common';

/** Début du nom, dans `leftOut`, d'une pièce jointe retirée dont le contenu n'est plus bon : elle se règle dans la corbeille, pas dans « Fichiers à vérifier ». */
export const TRASHED_PIECE = 'pièce jointe dans la corbeille';

const filePath = z.string().min(1).max(1024);

/** Filtres du journal. `projectId: null` = événements de l'espace hors projet (méthodes, espace…). */
const auditFilters = {
  projectId: idSchema.nullable().optional(),
  /** Types d'élément : genre d'entité (`project`, `link`, `method`…) ou type d'objet `item:<clé>`. */
  elementTypes: z.array(z.string().min(1).max(160)).max(50).optional(),
  actorIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  /** Bornes ISO 8601 : `from` inclus, `to` exclu. */
  from: z.string().min(1).max(40).optional(),
  to: z.string().min(1).max(40).optional(),
  text: z.string().trim().max(200).optional(),
};

/**
 * **Nouveau** mot de passe d'un fichier chiffré POSENC (SEC-01) : jamais capté ni journalisé (`SECRET_PARAM`). Même règle
 * que l'espace (audit du 21/12/2026, FDP-02 et ERG-17) : douze caractères au moins, mots de passe courants refusés
 * (`secretPasswordProblem`, mêmes phrases que l'écran). Ne vaut qu'à l'écriture : un fichier déjà écrit avec un mot de
 * passe plus court s'ouvre toujours (`backup.inspect`, `backup.restore` et les lectures gardent `min(1)`).
 */
export const backupPassword = z
  .string()
  .max(1024)
  .superRefine((value, ctx) => {
    const problem = secretPasswordProblem(value, 'fichier');
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

export const backupParams = {
  /**
   * Crée une archive **chiffrée** (POSENC v1) de l'espace ouvert à l'emplacement choisi
   * (hors du dossier de l'espace). Sauvegarde **manuelle** : `password` est requis par l'interface —
   * sans ce mot de passe le fichier est illisible, aucune récupération possible.
   * L'extension `.posbackup` est réservée aux archives chiffrées : `password` absent avec une
   * destination `*.posbackup` est refusé (`VALIDATION`). `password` absent avec un autre nom :
   * archive **héritée en clair** (`*.zip`), réservée aux instantanés internes produits par
   * l'application elle-même (état servi par un point de synchronisation, archive initiale d'un
   * point — transport interne hors périmètre SEC-01, restauré sans mot de passe sur un autre poste).
   * Règle (REV-DE-2, SAV-1b) : sans mot de passe : appels internes seulement. Dans l'application de bureau, un appel de
   * premier niveau sans mot de passe est refusé (`VALIDATION`, rien n'est écrit) ; restent permis l'appel imbriqué de
   * `hosting.createLocal` et le processus du serveur commun (`desktop: false`).
   */
  'backup.create': z.strictObject({ destination: filePath, password: backupPassword.optional() }),
  /**
   * Contrôle complet d'une archive sans rien modifier (format, empreintes, base, migrations).
   * `password` exigé pour une archive chiffrée (sinon erreur « mot de passe requis ») ; ignoré pour
   * une archive héritée en clair — une sauvegarde automatique chiffrée se lit par la clé du coffre.
   */
  /** `workspacePassword` : mot de passe de l'espace sauvegardé (D-315), quand sa clé n'est pas sur ce poste (`WORKSPACE_KEY_NEEDED`). */
  /**
   * `passphrase` : les mots recopiés de la clé de secours, à la place de `password` (D-501). Ce nom les tient hors de tout journal
   * (`SECRET_PARAM`). Une sauvegarde qu'une feuille ouvre le dit dans l'erreur « mot de passe requis » (`details.sheet`, `RecoverySheet`).
   */
  'backup.inspect': z.strictObject({
    path: filePath,
    password: z.string().min(1).max(1024).optional(),
    workspacePassword: z.string().min(1).max(1024).optional(),
    passphrase: z.string().min(1).max(1024).optional(),
  }),
  /**
   * Restaure une archive dans un dossier vide ou inexistant ; n'ouvre pas l'espace restauré. Sans `copy` : à
   * l'identique (même identifiant d'espace). Avec `copy` : comme copie (R-14, écart EC-35) — nouvel identifiant,
   * nom distinct (`copy.name`, sinon « <nom> (copie) »), historique conservé et restauration inscrite au journal.
   * `password` exigé pour une archive chiffrée (sinon erreur « mot de passe requis »).
   */
  'backup.restore': z.strictObject({
    path: filePath,
    directory: filePath,
    password: z.string().min(1).max(1024).optional(),
    /** Mot de passe de l'espace sauvegardé (D-315), quand sa clé n'est pas sur ce poste (`WORKSPACE_KEY_NEEDED`). */
    workspacePassword: z.string().min(1).max(1024).optional(),
    /** Mots de la clé de secours, comme pour `backup.inspect`. L'espace restauré s'ouvre ensuite par `workspace.openWithRecovery`. */
    passphrase: z.string().min(1).max(1024).optional(),
    copy: z.strictObject({ name: z.string().trim().min(1).max(120).optional() }).optional(),
    /**
     * Poste neuf (P4C, D-33) : « Dossier des documents » partagé de l'entreprise pour ce poste, chemin absolu choisi par
     * `shell.chooseDirectory`. Exigé par la restauration d'une sauvegarde dont des documents sont rangés dans ce dossier
     * (message « Dossier des documents » sinon) ; contrôlé comme `documents.checkFolder` avant toute restauration, puis réglé
     * pour l'espace restauré. Ignoré (aucun réglage) si la sauvegarde contient ses documents. Chemin local du poste : jamais répliqué.
     */
    documentsFolderPath: z.string().min(1).max(1024).optional(),
  }),
  /**
   * Récupère ce qui se lit encore d'un Espace de travail dont la base est abîmée (D-1403), dans un dossier vide ou inexistant ; n'ouvre rien.
   * `path`, le dossier de cet Espace de travail, n'est jamais modifié. Ce qui manque est compté et nommé dans la réponse. `password` ou `passphrase` (clé de secours) seulement
   * si la clé n'est pas gardée sur ce poste (`WORKSPACE_KEY_NEEDED`). Suivi et annulation : `backup.progress`, `backup.cancel`.
   */
  'backup.salvage': z.strictObject({
    path: filePath,
    directory: filePath,
    password: z.string().min(1).max(1024).optional(),
    passphrase: z.string().min(1).max(1024).optional(),
  }),
  /**
   * Export de toutes les données de l'espace ouvert (document JSON `project-os/export` v1), **au choix**
   * (REV-DE-2, chantier SAV) : **chiffré** (POSENC v1 `kind: 'export'`) avec `password`, ou **en clair** avec
   * `plain: true`, que l'interface ne propose qu'après un avertissement confirmé. Exactement l'un des deux :
   * ni l'un ni l'autre, ou les deux, est refusé (`VALIDATION`) — un mot de passe oublié ne produit jamais
   * un fichier en clair.
   * Hors de l'espace ; un fichier existant n'est remplacé que si la personne l'a confirmé dans la fenêtre
   * d'enregistrement (`overwrite`, venu de `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`),
   * de façon atomique ; dossier de destination absent : refus.
   * `privacy.anonymizeOthers` (EC-61 bis) : les données personnelles des **autres** comptes — identifiants et
   * noms, sections structurées et tables ligne à ligne — sont remplacées par des pseudonymes stables
   * « Personne N » ; le compte exportateur garde son nom. Le document le déclare (`anonymized`, `documentation`).
   * Absent : export complet, inchangé. Sans effet sur `backup.create` (.posbackup toujours complet) ni
   * `backup.auditExportCsv`.
   */
  'backup.exportData': z
    .strictObject({
      destination: filePath,
      password: backupPassword.optional(),
      plain: z.literal(true).optional(),
      overwrite: z.boolean().optional(),
      privacy: z.strictObject({ anonymizeOthers: z.boolean().optional() }).optional(),
    })
    // `.refine` : `.shape` reste lisible (zod 4), mais `.omit`, `.pick` et `.partial` ne s'appliquent plus à ce schéma.
    .refine((p) => (p.password !== undefined) !== (p.plain === true), 'Choisissez un export chiffré (mot de passe) ou en clair, l’un des deux seulement.'),
  /**
   * Dossier complet d'un projet (mandat D-288, tranche s36a1, ligne S36-a ; décisions D-302 et D-303) : archive ZIP
   * `project-os/project-dossier` v1 (`docs/formats/DOSSIER.md`) avec `index.html` lisible sans Project OS, `LISEZMOI.txt`,
   * `dossier.json` (tables du projet : même règle que le fichier du projet, `collectProject`), `journal.csv` et toutes les
   * versions des documents avec leur pièce, dossier partagé de l'entreprise compris. Aucune table propre au poste (ni son, ni
   * transcriptions, ni notes privées). **Chiffré** (POSENC v1 `kind: 'dossier'`) avec `password`, ou **en clair** avec
   * `plain: true`, que l'interface ne propose qu'après un avertissement ; exactement l'un des deux (`VALIDATION` sinon). Un
   * nom `.posdossier`, `.posexport` ou `.posbackup` est refusé en clair. Destination : même règle que `backup.exportData`
   * (hors de l'espace, `overwrite` confirmé sinon `CONFLICT`, rien de partiel). Une pièce introuvable, différente ou
   * illisible est dite (index, résultat), sans refus. Opération longue du genre `export` (progression, annulation entre deux
   * pièces). Trace : événement d'espace `dossier.exported` ; rien dans l'historique du projet.
   */
  'backup.exportProjectDossier': z
    .strictObject({
      projectId: idSchema,
      destination: filePath,
      password: backupPassword.optional(),
      plain: z.literal(true).optional(),
      overwrite: z.boolean().optional(),
    })
    .refine((p) => (p.password !== undefined) !== (p.plain === true), 'Choisissez une archive chiffrée (mot de passe) ou en clair, l’une des deux seulement.'),
  /**
   * Ouvrir et vérifier un dossier exporté (mandat D-288, tranche s36a2, suite de S36-a ; D-302) : lit un `.posdossier` (POSENC
   * `kind: 'dossier'`, `password` exigé) ou un `.zip` en clair, contrôle chaque pièce contre l'empreinte de `dossier.json`
   * (conformes, altérées, manquantes) et, avec `output`, écrit une copie lisible : le `.zip` déchiffré (dossier chiffré seulement)
   * ou un dossier extrait (inexistant ou vide) : `output` et `destination` (premier niveau, chemin local jamais capté). **Appelable sans espace ouvert**, comme `backup.inspect` : rien n'est lu ni
   * écrit dans un espace. Destination hors de tout espace (ouvert ou non : un dossier qui porte un manifeste d'espace est
   * refusé) ; jamais un lien suivi (fichier lu ou destination) ; rien de partiel en cas d'erreur, de mot de passe faux ou
   * d'annulation. Opération longue du genre `inspect` (progression, annulation). Aucune trace : aucun espace n'est touché.
   */
  'backup.verifyProjectDossier': z
    .strictObject({
      path: filePath,
      password: z.string().min(1).max(1024).optional(),
      /** Copie écrite : `zip` (archive déchiffrée, dossier chiffré seulement) ou `directory` (dossier extrait) ; absent : contrôle seul. */
      output: z.enum(['zip', 'directory']).optional(),
      /** Chemin de la copie (chemin local de premier niveau : jamais capté). Exigé avec `output`, refusé sans. */
      destination: filePath.optional(),
      /** Remplacement confirmé d'une archive `.zip` existante (R-41) ; `zip` seulement. */
      overwrite: z.boolean().optional(),
    })
    .refine((p) => (p.output === undefined) === (p.destination === undefined), 'Indiquez à la fois la forme de la copie et son emplacement, ou ni l’un ni l’autre.')
    .refine((p) => p.overwrite === undefined || p.output === 'zip', 'Le remplacement ne vaut que pour une archive .zip.'),
  /**
   * Ouvrir un export chiffré (REV-DE-2, SEC-01, D-302) : relit un export écrit chiffré par Project OS (`kind: 'export'` : données de
   * l'espace ou « Tout ce qui la concerne » ; `kind: 'audit-csv'` : Journal), contrôle le mot de passe et dit ce que le fichier contient.
   * Avec `destination`, en écrit une **copie en clair**, que l'interface ne propose qu'après un avertissement confirmé. **Appelable sans
   * espace ouvert** : rien n'est lu ni écrit dans un espace, aucune trace. Refusés : un autre genre de fichier (la phrase dit par quel
   * geste il s'ouvre), un lien, une destination dans un espace, sur le fichier lu ou au nom d'un fichier chiffré ; `overwrite` confirmé
   * sinon `CONFLICT`. Rien de partiel. Opération longue du genre `inspect` (progression, annulation).
   */
  'backup.openEncryptedExport': z
    .strictObject({ path: filePath, password: z.string().min(1).max(1024), destination: filePath.optional(), overwrite: z.boolean().optional() })
    .refine((p) => p.overwrite === undefined || p.destination !== undefined, 'Le remplacement demande l’emplacement de la copie.'),
  /**
   * Rejouer le diagnostic des pièces sur l'espace ouvert (mandat D-288, tranche x-b4, EXT-B4 partie sans Q9), par exemple
   * après la restauration du « Dossier des documents » partagé par la DSI. **Lecture seule** : rien n'est écrit dans le dossier
   * partagé, ni dans la base, ni au Journal. Même calcul qu'à la restauration (x-b1) ; pièces du partage = celles que la
   * sauvegarde y range. Dossier partagé injoignable : `folder: 'unreachable'`, rien d'autre. Opération longue du genre `inspect` (progression, annulation).
   */
  'backup.diagnoseDocuments': noParams,
  /**
   * Sauvegardes automatiques créées avant migration dans l'espace ouvert (plus récentes d'abord), chacune vérifiée en entier.
   * Après une mise à jour réussie, seules les 3 plus récentes sont gardées (audit du 21/12/2026, RCD-09 et FSE-11).
   */
  'backup.listAutomatic': noParams,
  /**
   * Supprime une sauvegarde de sécurité d'avant mise à jour de l'espace ouvert (geste « Supprimer… », confirmé à l'écran ;
   * RCD-09). `copyName` : nom d'un fichier `.posbackup` du dossier `files/backup/auto`, tel que `backup.listAutomatic` le
   * rend (jamais un chemin). Refusé pendant une autre opération de sauvegarde, pour une copie absente (`NOT_FOUND`), un lien
   * ou une copie en lecture seule. Inscrit au Journal (`backup.auto_deleted`).
   */
  'backup.deleteAutomatic': z.strictObject({ copyName: z.string().min(1).max(255) }),
  /**
   * Dossier synchronisé (SAV-6b, REV-DE-3 e ; chantier SAV-FINALISATION) : dit si le dossier proposé pour un **espace**
   * (création à l'accueil, restauration) est synchronisé par un service de nuage (OneDrive, Dropbox…), et propose un dossier
   * du PC (`<profil>/Project OS/<nom>`). `name` : nom du dossier proposé, déjà nettoyé par l'appelant (par défaut, le dernier
   * segment de `path`). Lit seulement un chemin du poste, aucune donnée de l'espace ; utilisable sans espace ouvert ;
   * jamais un refus (rien n'est écrit, aucun dossier créé).
   */
  'backup.checkDirectory': z.strictObject({ path: filePath, name: z.string().trim().min(1).max(120).optional() }),
  /** Progression de l'opération longue en cours (sauvegarde, vérification, restauration, export), ou `null`. */
  'backup.progress': noParams,
  /** Demande l'annulation de l'opération en cours ; rien de partiel n'est conservé. */
  'backup.cancel': noParams,

  /**
   * Sauvegarde programmée (UC-03, REV-DE-1 ; chantier P8b) : réglage et état **propres à ce poste** (jamais dans l'espace,
   * ses sauvegardes ni la synchronisation). `backup.scheduleGet` rend le réglage, l'état et le prochain passage.
   */
  'backup.scheduleGet': noParams,
  /**
   * Règle la sauvegarde programmée de l'espace ouvert : dossier (existant, hors de l'espace), rythme (chaque jour ou chaque
   * semaine, heure locale), `keep` (garder les N dernières programmées, `null` = tout garder). `password` : écrit **au
   * coffre du poste seulement** (jamais dans le réglage, le journal ni une réponse) ; obligatoire au premier réglage,
   * facultatif ensuite (le mot de passe du coffre est conservé). Refusé si le coffre ne peut pas garder le secret (verrouillé,
   * absent ou « en clair sous risque accepté ») : l'erreur dit quoi faire.
   */
  'backup.scheduleSet': z.strictObject({
    destination: filePath,
    rhythm: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('daily'), time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/) }),
      z.strictObject({ kind: z.literal('weekly'), day: z.number().int().min(1).max(7), time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/) }),
    ]),
    keep: z.number().int().min(1).max(99).nullable(),
    password: backupPassword.optional(),
  }),
  /** Retire la programmation de cet espace sur ce poste et son mot de passe du coffre ; aucune sauvegarde déjà écrite n'est touchée. */
  'backup.scheduleClear': noParams,
  /**
   * Lance un passage maintenant (hors échéance). Mêmes règles qu'un passage programmé : une opération longue à la fois,
   * rotation seulement si N est choisi. Un échec de la sauvegarde elle-même est rendu dans l'état (`lastError`), pas en erreur.
   */
  'backup.scheduleRunNow': noParams,
  /** Fraîcheur de la dernière sauvegarde réussie, programmée ou chiffrée faite à la main (bandeau « sauvegarde ancienne », D-251). */
  'backup.freshness': noParams,
  /**
   * Sauvegardes qui gardent encore un élément effacé définitivement (D-421, SEC-N15) : **lecture seule**, aucune sauvegarde
   * ouverte ni modifiée. `at` : instant de l'effacement (absent : maintenant). Rend les sauvegardes programmées de ce poste
   * faites avant, la date où leur rotation les aura remplacées, les sauvegardes de sécurité d'avant mise à jour et la
   * dernière sauvegarde faite à la main avant.
   */
  'backup.copiesBefore': z.strictObject({ at: z.string().datetime().optional() }),
  /**
   * Réponse de la personne au rappel sans programmation (D-371), gardée sur ce poste : `later` — « Plus tard » à la
   * proposition de création ; `snooze` — « Me le rappeler dans 30 jours » au bandeau. Rend la fraîcheur recalculée.
   */
  'backup.reminderAnswer': z.strictObject({ answer: z.enum(['later', 'snooze']) }),
  /** Mise à jour de l'espace faite sur ce poste par une version plus récente, à dire une fois ; `null` : rien à dire. */
  'backup.updateNotice': noParams,
  /** « Fermer » : ce message ne revient plus pour cette mise à jour, sur ce poste. */
  'backup.updateNoticeClose': noParams,
  /**
   * D-372 (DATA-N01) : pièces conservées trouvées absentes ou modifiées à l'ouverture de l'espace (« Fichiers à vérifier »).
   * L'espace est ouvert ; ces pièces sont refusées à la lecture tant qu'elles ne sont pas remplacées.
   */
  'backup.filesToCheck': noParams,
  /**
   * D-379 (DATA-N05) : avancement du contrôle des empreintes en arrière-plan après l'ouverture. `pending` fichiers restent à
   * relire ; `generation` change quand la liste « Fichiers à vérifier » s'allonge.
   */
  'backup.filesCheckProgress': noParams,
  /** D-379 : « Vérifier les fichiers » — relit maintenant l'empreinte de tous les fichiers conservés de l'espace ouvert. */
  'backup.verifyFiles': noParams,
  /**
   * Remplace une pièce de « Fichiers à vérifier » : depuis une sauvegarde (`from: 'backup'`, `source` = fichier `.posbackup`,
   * `password` si elle est chiffrée par mot de passe) ou par un fichier choisi (`from: 'file'`). Accepté seulement si
   * l'empreinte et la taille correspondent à celles enregistrées ; sinon `VALIDATION` et rien n'est remplacé.
   */
  'backup.replaceDamagedFile': z.strictObject({
    path: filePath,
    from: z.enum(['file', 'backup']),
    source: filePath,
    password: z.string().min(1).max(1024).optional(),
  }),
  /**
   * F2 (DATA-R01) : « Je n'ai aucune copie » — déclare perdue une pièce de « Fichiers à vérifier » (absente ou modifiée,
   * `declarable`). Elle n'est plus exigée par la sauvegarde ni par la restauration ; rien n'est effacé. Trace au Journal.
   */
  'backup.declareFileLost': z.strictObject({ path: filePath }),
  /**
   * D-461 : fichiers mis de côté (dossier `fichiers-mis-de-cote/` à la racine de l'espace, D-420) — nombre de fichiers et
   * taille ; `null` si le dossier est vide, absent, ou n'est pas un vrai dossier (lien, jonction). Lecture seule.
   */
  'backup.setAsideFiles': noParams,
  /**
   * D-461 : vide le dossier des fichiers mis de côté, à la demande de la personne (jamais de lui-même) : seuls les fichiers et
   * dossiers ordinaires sous `fichiers-mis-de-cote/` sont supprimés, définitivement ; un lien ou une jonction n'est jamais
   * suivi (laissé en place, compté dans `left`). Refusé (`CONFLICT`) pendant une sauvegarde, une vérification, une
   * restauration ou un export, et dans un lot. Une ligne au Journal quand un fichier a été supprimé.
   */
  'backup.emptySetAside': noParams,
  /**
   * D-500 : fichiers du magasin chiffré (`files/.contents`) que la base ne cite plus depuis un jour au moins ; `null` s'il n'y en a aucun.
   * Lecture seule.
   */
  'backup.uncitedFiles': noParams,
  /**
   * D-500 : supprime définitivement ceux que rien ne cite, à la demande de la personne (jamais de lui-même). Ceux qu'une autre donnée cite
   * encore (`kept`) restent. Mêmes refus que `backup.emptySetAside`. Une ligne au Journal quand un fichier a été supprimé.
   */
  'backup.removeUncitedFiles': noParams,

  /** Journal de l'espace, filtré et paginé (plus récents d'abord). */
  'backup.auditQuery': z.strictObject({
    ...auditFilters,
    limit: z.number().int().min(1).max(200).optional(),
    offset: z.number().int().min(0).optional(),
  }),
  /** Valeurs disponibles pour les filtres du journal. */
  'backup.auditFacets': noParams,
  /**
   * Export CSV **chiffré** (POSENC v1 `kind: 'audit-csv'`, mot de passe obligatoire) de tous les
   * événements correspondant aux filtres, à l'emplacement choisi hors de l'espace ; un fichier
   * existant n'est remplacé que si la personne l'a confirmé dans la fenêtre d'enregistrement (`overwrite`, venu de
   * `shell.chooseSaveTarget` ; décision R-41, aide commune `export-target.ts`), de façon atomique ; dossier de
   * destination absent : refus.
   */
  'backup.auditExportCsv': z.strictObject({ ...auditFilters, destination: filePath, password: backupPassword, overwrite: z.boolean().optional() }),
  /**
   * Contrôle d'intégrité du journal : protections actives, continuité des numéros, chaîne d'empreintes (D-397). `compareAt` : empreinte
   * notée plus tôt (au moins ses 16 premiers signes) pour la ligne `seq`, comparée au maillon enregistré.
   */
  'backup.auditIntegrity': z
    .strictObject({ compareAt: z.strictObject({ seq: z.number().int().min(1), head: z.string().trim().regex(/^[0-9a-fA-F]{16,64}$/) }).optional() })
    .optional(),
} as const;

export type BackupOperationKind = 'create' | 'inspect' | 'restore' | 'export';

export interface BackupProgress {
  operation: BackupOperationKind;
  /** Étape en cours, en français (ex. « Copie des fichiers »). */
  phase: string;
  doneBytes: number;
  /** 0 si le volume total n'est pas encore connu. */
  totalBytes: number;
  currentEntry: string | null;
  startedAt: string;
  cancelling: boolean;
  /** Passage de la sauvegarde programmée (fiche SAV § 4.A 6) : l'écran le signale, quelle que soit l'étape en cours. */
  scheduled: boolean;
  /**
   * Espace dont l'opération est en cours, pris à son lancement (D-253) : un passage programmé peut se poursuivre après
   * l'ouverture d'un autre espace ; l'écran ne le montre qu'à son espace. `null` pour une opération hors programmation.
   */
  workspaceId: string | null;
}

export interface BackupInfo {
  path: string;
  /** Taille de l'archive en octets. */
  size: number;
  /** Enveloppe POSENC ; `false` : archive ZIP héritée en clair (écrite avant SEC-01). */
  encrypted: boolean;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  appVersion: string;
  reason: BackupReason;
  workspace: { id: string; name: string; createdAt: string };
  migrations: string[];
  pendingMigrations: string[];
  summary: BackupSummary;
  /** Dossiers de projet (D-485), au moment où la sauvegarde est faite : ceux dont les fichiers y sont, et pourquoi d'autres n'y sont pas. */
  projectFolders?: ProjectFolderBackupReport[];
  /** Avec `projectFolders` : nombre des autres projets, dont tous les fichiers y sont ; 0 aussi quand on ne peut pas l'affirmer. */
  otherProjects?: number;
  /** Pièces jointes dont l'original gardé par l'application est abîmé : il n'est pas dans cette sauvegarde (D-500). */
  damagedOriginals?: string[];
  /** Sauvegarde incomplète (D-1032) : noms des pièces conservées absentes ou modifiées au moment où elle a été faite. Absent : elle a tout. */
  leftOut?: string[];
}

export interface BackupInspection extends BackupInfo {
  /** Vrai : toutes les vérifications ont réussi (sinon l'appel échoue avec une erreur explicite). */
  valid: true;
  /** Migrations connues de ce logiciel non encore appliquées dans l'archive (appliquées à l'ouverture). */
  migrationsToApply: string[];
  checks: string[];
  /**
   * Nombre de documents rangés dans le « Dossier des documents » partagé de l'entreprise (absents de l'archive) ; absent ou 0 :
   * aucun. Avec eux, la sauvegarde ne se restaure pas « comme copie » : l'écran le dit avant la validation (P4G).
   */
  sharedDocuments?: number;
}

/**
 * État d'une pièce du « Dossier des documents » partagé après une restauration (mandat D-288, x-b1, EXT-B1) :
 * `missing` introuvable ; `altered` autre contenu que la version enregistrée (empreinte différente) ; `unverified` lecture
 * impossible (accès refusé, erreur d'entrée-sortie).
 */
export type SharedDocumentState = 'missing' | 'altered' | 'unverified';

/** Ligne de la liste des pièces manquantes ou différentes : libellés lisibles, jamais un chemin interne ni un identifiant. */
export interface SharedDocumentProblem {
  /** `document` : version d'un document de projet ; `template` : version d'un modèle de document. */
  kind: 'document' | 'template';
  /** Nom du projet du document ; `null` pour un modèle (portée espace) ou un projet introuvable. */
  project: string | null;
  /** Référence du document (par exemple `DOC-2`) ; `null` pour un modèle. */
  reference: string | null;
  /** Titre du document, ou nom du modèle. */
  title: string;
  version: number;
  state: SharedDocumentState;
}

/**
 * Diagnostic informatif des pièces (fichiers des versions de documents et de modèles) calculé une fois, à la restauration.
 * Il ne refuse rien et ne change rien à ce qui est restauré. Sans liste de pièces exclues (documents dans la sauvegarde) :
 * `present` et `problems` valent zéro.
 */
export interface RestoredDocumentsDiagnostic {
  /** Classe 1 : pièces restaurées depuis la sauvegarde. */
  restored: number;
  /** Classe 2 : pièces présentes dans le dossier partagé, avec l'empreinte enregistrée. */
  present: number;
  /** Classe 3 : pièces manquantes ou différentes (`missing + altered + unverified`). */
  problems: number;
  missing: number;
  altered: number;
  unverified: number;
  /** Au plus 50 lignes, triées par projet, document, version. */
  list: SharedDocumentProblem[];
  /** Nombre total de lignes (égal à `problems`) ; au-delà de `list.length`, l'écran dit « … et N autres ». */
  total: number;
  /**
   * Date de la sauvegarde du partage à demander (x-b4) : date ISO de création de la plus récente des pièces introuvables ou
   * d'un autre contenu. Condition nécessaire, pas suffisante : la sauvegarde du partage à demander ne peut pas être plus
   * ancienne que cette date (elle ne contiendrait pas toutes ces pièces) ; une sauvegarde plus récente ne garantit pas de les
   * contenir intactes (pièce remplacée ou retirée ensuite). Absente : aucune telle pièce.
   */
  requestFrom?: string;
  /**
   * Même PC (x-b4) : ce poste a déjà réglé un « Dossier des documents » partagé pour cet espace, alors que la sauvegarde
   * contient ses documents ; à l'ouverture, les pièces sont lues dans ce dossier, pas dans l'espace restauré. Absent : non.
   */
  stationFolder?: true;
}

/** Dossier partagé vu par le rejeu : `none` aucun dossier réglé ; `unreachable` réglé mais injoignable ; `reachable` lu. */
export type DocumentsReplayFolder = 'none' | 'unreachable' | 'reachable';

/** Réponse de `backup.diagnoseDocuments` (x-b4). */
export interface DocumentsReplay {
  folder: DocumentsReplayFolder;
  /** Moment du rejeu (ISO). */
  checkedAt: string;
  /** Diagnostic ; `null` quand le dossier partagé est injoignable (rien d'autre n'est dit). */
  documents: RestoredDocumentsDiagnostic | null;
}

export interface RestoreResult {
  directory: string;
  /** Espace restauré : pour une copie, son nouvel identifiant et son nom. */
  workspace: { id: string; name: string };
  summary: BackupSummary;
  /** Restauration comme copie : espace d'origine décrit par la sauvegarde ; `null` pour une restauration à l'identique. */
  copiedFrom: { id: string; name: string } | null;
  /** Diagnostic des pièces (x-b1, EXT-B1) ; absent : ancien producteur, l'écran reste celui d'avant. */
  documents?: RestoredDocumentsDiagnostic;
  /** Dossiers de préparation d'autres restaurations restés à côté, que ce ménage n'a pas pu retirer ou juger finis ; absent : aucun. */
  leftovers?: string[];
}

export interface ExportResult {
  path: string;
  size: number;
  /** Enveloppe POSENC ; `false` : export en clair choisi après avertissement (`plain`, REV-DE-2). */
  encrypted: boolean;
  /** `tables` : tables reprises ligne à ligne (phases, jalons, références, données des modules ; écart EC-28). */
  counts: { methods: number; projects: number; items: number; links: number; proposals: number; events: number; files: number; tables: number };
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). */
  replaced: boolean;
  /** EC-61 bis : l'export a anonymisé les données personnelles des autres comptes (`privacy.anonymizeOthers`). */
  anonymized: boolean;
}

/** Réponse de `backup.exportProjectDossier` (s36a1). */
export interface ProjectDossierResult {
  path: string;
  size: number;
  /** Enveloppe POSENC (`kind: 'dossier'`) ; `false` : dossier en clair choisi après avertissement. */
  encrypted: boolean;
  /** Un fichier existant a été remplacé (remplacement confirmé, R-41). */
  replaced: boolean;
  project: { id: string; name: string };
  /**
   * `pieces` : pièces copiées dans l'archive (dont `altered` de même taille, copiées mais marquées) ; `missing` introuvables ;
   * `altered` autre contenu que la version enregistrée (copiées ou non) ; `unverified` non vérifiées (lecture impossible, lien).
   * `visas` : visas donnés ou inscrits ; `tables` : tables reprises dans `dossier.json`.
   */
  counts: {
    documents: number;
    versions: number;
    pieces: number;
    missing: number;
    /** D-538 : fichiers pas arrivés de l'équipe ; absent : aucun. */
    awaited?: number;
    altered: number;
    unverified: number;
    circuits: number;
    visas: number;
    events: number;
    tables: number;
    /**
     * s36a2 : pièces jointes des cartes et des réunions copiées dans l'archive (`missing`, `altered`, `unverified` comptent aussi
     * celles qui ne le sont pas) ; absent : ancien producteur.
     */
    attachments?: number;
  };
  /** Ce qui n'est pas repris, en nombres (clés de `collectProject`, plus `meeting_access_links` et `document_templates`). */
  notCarried: Record<string, number>;
}

/** Pièce d'un dossier relu qui n'est pas conforme (s36a2) : libellé lisible, jamais un chemin du poste. */
export interface ProjectDossierCheckProblem {
  /** Nom de l'entrée dans l'archive (`documents/DOC-2/v1.docx`, `reunions/R-1/pj1.pdf`). */
  entry: string;
  /** « Version 2 de « Cahier.docx » », « Pièce jointe « Plan.pdf » (R-1) ». */
  label: string;
  state: 'altered' | 'missing';
}

/** Réponse de `backup.verifyProjectDossier` (s36a2). */
export interface ProjectDossierCheck {
  /** Fichier lu. */
  path: string;
  /** Enveloppe POSENC (`kind: 'dossier'`) ; `false` : archive ZIP en clair. */
  encrypted: boolean;
  project: { name: string; code: string | null };
  generatedAt: string;
  generatedBy: string;
  appVersion: string;
  /**
   * `conforming` : empreinte égale à celle de `dossier.json` ; `altered` : autre contenu ou entrée illisible ; `missing` : entrée
   * absente de l'archive ; `notCopied` : pièces déjà absentes à l'export (dites par l'index) ; `unexpected` : entrées ni fixes ni
   * attendues, jamais extraites.
   */
  counts: { conforming: number; altered: number; missing: number; notCopied: number; unexpected: number };
  /** « 3 pièces conformes, 1 altérée, 0 manquante ». */
  summary: string;
  /** Pièces altérées ou manquantes, au plus 50 ; `total` dit leur nombre. */
  problems: ProjectDossierCheckProblem[];
  total: number;
  /** Copie écrite (`zip` : archive déchiffrée ; `directory` : dossier extrait), ou `null` sans `output`. */
  output: { kind: 'zip' | 'directory'; path: string } | null;
  /** `index.html` du dossier extrait, ou `null`. */
  index: string | null;
}

/** Contenu d'un export chiffré : données de l'espace (JSON), Journal (CSV), « Tout ce qui la concerne » (page HTML). */
export type EncryptedExportContent = 'data' | 'journal' | 'person';

/** Réponse de `backup.openEncryptedExport`. */
export interface EncryptedExportRead {
  /** Fichier lu. */
  path: string;
  content: EncryptedExportContent;
  /** Taille du contenu en clair, en octets. */
  size: number;
  /** Copie en clair écrite, ou `null` sans `destination`. */
  output: { path: string; replaced: boolean } | null;
}

export interface AutomaticBackup {
  /** Ce qui l'a fait faire : une mise à jour de l'espace, ou un effacement à l'échéance (FDP-09, D-469). */
  reason: 'update' | 'erasure';
  path: string;
  fileName: string;
  size: number;
  createdAt: string;
  appVersion: string;
  pendingMigrations: string[];
  /** Faux si l'archive est illisible (le message est dans `error`). */
  valid: boolean;
  error: string | null;
  /** Enveloppe POSENC ; absent quand l'enveloppe n'a pas pu être reconnue (archive illisible). */
  encrypted?: boolean;
}

/** Rythme de la sauvegarde programmée, en heure locale du poste (jours ISO : 1 = lundi … 7 = dimanche). */
export type ScheduleRhythmView = { kind: 'daily'; time: string } | { kind: 'weekly'; day: number; time: string };

/** Cause d'un échec de passage, pour un message adapté. */
export type ScheduleFailureKind = 'destination' | 'disk' | 'vault' | 'access' | 'other';

/**
 * État de la programmation sur ce poste :
 * `off` aucun réglage · `ready` prête · `vault-locked` coffre verrouillé (rien n'est sauvegardé tant qu'il l'est) ·
 * `vault-unusable` coffre absent ou « en clair » (le mot de passe ne peut plus être lu) · `other-host` réglage fait sur un autre
 * poste · `moved` espace déplacé ou copié depuis le réglage · `unreadable` réglage illisible, à refaire · `newer`
 * réglage écrit par une version plus récente du logiciel.
 */
export type ScheduleStatus =
  | 'off'
  | 'ready'
  | 'vault-locked'
  | 'vault-unusable'
  | 'other-host'
  | 'moved'
  | 'unreadable'
  | 'newer';

export interface ScheduleView {
  status: ScheduleStatus;
  /** Phrase d'explication de l'état, en français, quand il demande une action ou une attente ; `null` si `ready`/`off`. */
  statusMessage: string | null;
  settings: { destination: string; rhythm: ScheduleRhythmView; keep: number | null; configuredAt: string } | null;
  /** Un mot de passe est gardé au coffre pour cet espace (jamais sa valeur) ; `null` : coffre verrouillé, on ne sait pas. */
  passwordSet: boolean | null;
  /** État du coffre du poste vu par la programmation. */
  vault: 'usable' | 'locked' | 'none';
  /** Prochaine échéance de rythme (ISO) ; `null` sans réglage. */
  nextSlotAt: string | null;
  /** Une sauvegarde est due au prochain passage du minuteur (échéance manquée, nouvelle tentative). */
  due: boolean;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastError: { kind: ScheduleFailureKind; message: string; at: string } | null;
  failureStreak: number;
  /** Dernier fichier écrit par la programmation (nom seul). */
  lastFileName: string | null;
  /** Sauvegardes gelées après une incohérence de dates, présentes dans le dossier, jamais effacées par le logiciel (D-30, O-8) ; absent = zéro. */
  frozenCount?: number;
  /** Taille de la liste suivie quand elle a atteint son plafond (200) : les plus anciennes en sortent sans être effacées (D-30, O-11) ; absent = zéro. */
  listFullCount?: number;
  /**
   * Nombre de sauvegardes programmées présentes dans le dossier et suivies par la rotation (gelées non comptées ; une
   * sauvegarde effacée à la main n'est pas comptée), pour annoncer combien « garder N » en effacerait (SAV-5b) ; absent =
   * inconnu (le producteur ne le calcule pas encore).
   */
  trackedCount?: number;
  /**
   * Nombre de sauvegardes effacées au prochain passage pour chaque « garder N » (rang 0 : N = 1), quand la dernière copie des fichiers d'un
   * projet en retient (D-485) ; absent : `trackedCount` suffit.
   */
  erasedByKeep?: number[];
  /**
   * Sauvegardes gardées au-delà des N choisies, parce qu'elles sont les dernières à contenir des fichiers d'un projet (D-485) ; `files` :
   * noms de ces fichiers, `null` : tous ; `pieces` : pièces conservées que les suivantes n'ont pas, `null` : toutes (D-1032). Absent : aucune.
   */
  heldCopies?: { fileName: string; createdAt: string; projects: { name: string; files: string[] | null }[]; pieces?: string[] | null }[];
  /** Ce que la dernière sauvegarde programmée a pris de chaque dossier de projet ; absent : aucun projet n'a son dossier. */
  lastFolders?: ProjectFolderBackupReport[];
  /** Avec `lastFolders` : comme `otherProjects`. */
  lastOthers?: number;
  /** Dernière sauvegarde programmée incomplète (D-1032) : comme `leftOut` de `BackupInfo`. */
  lastLeftOut?: string[];
  /** Le minuteur interne tourne (application de bureau) ; sinon seul « Sauvegarder maintenant » exécute. */
  automatic: boolean;
  /** Le dossier est synchronisé par un service de nuage : à dire (jamais un refus). */
  synced: { service: string; root: string } | null;
  /** Dossier du PC proposé à la place, ou `null`. */
  localAlternative: string | null;
}

/** Sauvegardes qui contiennent encore un élément effacé à l'instant `at` (D-421, SEC-N15). */
export interface BackupCopiesBefore {
  at: string;
  /** Sauvegarde programmée de cet espace sur ce poste ; `null` : aucune. */
  scheduled: {
    /** Garder les N dernières ; `null` : tout garder (jamais remplacées). */
    keep: number | null;
    rhythm: 'daily' | 'weekly';
    /** La programmation tourne sur ce poste (état « prête ») ; sinon rien n'est remplacé tant qu'elle est arrêtée. */
    running: boolean;
    /** Sauvegardes programmées faites avant `at`, encore présentes dans le dossier (ou peut-être : `unreachable`). */
    before: number;
    oldest: string | null;
    newest: string | null;
    /** Date où la rotation aura remplacé celles qu'elle suit, si chaque passage réussit ; `null` : pas de date à donner. */
    replacedBy: string | null;
    /** Parmi `before`, celles que la rotation n'effacera jamais (ancien dossier, gelées, lecture seule, taille changée) : à effacer à la main. */
    outside: number;
    /** Parmi `before`, celles d'un dossier injoignable maintenant (clé débranchée, dossier absent) : peut-être encore là, sans date. */
    unreachable: number;
    /** Parmi `before`, celles gardées au-delà du nombre choisi pour les fichiers d'un projet (D-485), sans date ; absent : aucune. */
    held?: number;
    /** Liste suivie pleine : des sauvegardes plus anciennes, sorties de la liste, peuvent encore être dans le dossier. */
    listFull: boolean;
  } | null;
  /** Sauvegardes de sécurité faites avant une mise à jour de l'espace, avant `at` (sous-dossier de l'espace) : les 3 plus récentes gardées après chaque mise à jour réussie (RCD-09). */
  beforeUpdate: { count: number; oldest: string | null; newest: string | null };
  /** Copies de sécurité faites juste avant un effacement à l'échéance (D-469), avant `at` ou à cet instant ; absent s'il n'y en a pas. */
  beforeErasure?: { count: number; oldest: string; newest: string };
  /** Dernière sauvegarde faite à la main (journal de l'espace) avant `at`, ou `null`. */
  lastManual: string | null;
}

export interface BackupFreshness {
  /** Une sauvegarde programmée est réglée pour cet espace sur ce poste. */
  configured: boolean;
  /** La plus récente des réussites : sauvegarde programmée, ou sauvegarde chiffrée faite à la main de cet espace (D-251). */
  lastSuccessAt: string | null;
  /** Jours entiers écoulés depuis la dernière réussite (ou depuis le réglage s'il n'y en a pas) ; `null` sans réglage. */
  daysSince: number | null;
  thresholdDays: number;
  /** Faux sans réglage : le bandeau « Sauvegarde ancienne » ne vaut que pour une programmation voulue (D-251). */
  stale: boolean;
  /**
   * Sans programmation (D-371) : proposer « Où garder une copie ? » (espace de moins de 7 jours, aucune sauvegarde chiffrée
   * faite à la main, ni « Plus tard » ni programmation encore). Toujours faux avec une programmation réglée.
   */
  offer: boolean;
  /** Sans programmation (D-371) : rappel à montrer, ou `null` (rien à dire, report en cours, programmation réglée). */
  unscheduled: UnscheduledReminder | null;
  /**
   * Programmation réglée (FSE-02, audit du 21/12/2026) : échéance passée sans sauvegarde (application ou espace fermés à
   * l'heure prévue), à dire en tête de l'écran ; `null` ou absent : rien en retard.
   */
  missed?: BackupMissedSlot | null;
  /**
   * Projets dont le dossier manque aux sauvegardes depuis plus de `thresholdDays` jours, même si la dernière est récente (D-485) ;
   * `never` : jamais pris, `days` compte alors depuis le choix du dossier. Absent : aucun.
   */
  folders?: { projectId: string; name: string; days: number; never: boolean }[];
}

/** Mise à jour de l'espace à dire une fois (`backup.updateNotice`). */
export interface BackupUpdateNotice {
  /** Version du logiciel qui a mis l'espace à jour. */
  version: string;
  /** Date de la copie faite juste avant, dans le dossier de l'espace ; `null` : elle n'y est plus. */
  copyAt: string | null;
}

/** Échéance de la sauvegarde programmée manquée (FSE-02). Une seule sauvegarde rattrape toutes les échéances manquées. */
export interface BackupMissedSlot {
  /** Dernière échéance passée, non sauvegardée. */
  slotAt: string;
  /** Rattrapée d'elle-même dans les minutes qui suivent, tant que l'application reste ouverte (programmation prête, application de bureau). */
  automatic: boolean;
  /** Pourquoi elle ne se fera pas d'elle-même (coffre verrouillé, espace déplacé, hors de l'application de bureau…), sinon `null`. */
  blockedMessage: string | null;
}

/**
 * Rappel sans programmation (D-371) : `never` — espace d'au moins 7 jours jamais sauvegardé (`days` = âge de l'espace) ;
 * `old` — dernière sauvegarde chiffrée faite à la main de plus de 30 jours (`days` = jours depuis elle).
 */
export interface UnscheduledReminder {
  kind: 'never' | 'old';
  days: number;
}

export interface AuditEvent extends HistoryEvent {
  /** Libellé lisible de l'élément concerné (ex. `A-3 « Rédiger »`, nom du projet, `clé@version`). */
  subject: string;
  projectName: string | null;
  /** Type d'objet si l'élément est un objet. */
  itemTypeKey: string | null;
}

export interface AuditPage {
  events: AuditEvent[];
  total: number;
  limit: number;
  offset: number;
}

export interface AuditFacets {
  projects: { id: string; name: string }[];
  actors: { id: string; name: string }[];
  /** Valeur de filtre (`project`, `item:action`…) et libellé lisible. */
  elementTypes: { value: string; label: string }[];
  hasWorkspaceEvents: boolean;
}

export interface AuditIntegrity {
  ok: boolean;
  events: number;
  firstSeq: number | null;
  lastSeq: number | null;
  /** Numéros manquants dans la séquence (suppression hors application). */
  missing: number;
  protections: { noUpdate: boolean; noDelete: boolean };
  /**
   * Chaîne d'empreintes du Journal (D-397, DATA-N12), `null` sur une base d'avant sa mise à jour : lignes réécrites hors du
   * logiciel (`altered`), hors chaîne (`unchained`), effacées par une suppression définitive (`purged`) et empreinte de fin
   * (`head`, SHA-256 en hexadécimal, à la ligne `headSeq` ; `null` sur un Journal vide), à noter pour comparer plus tard.
   */
  chain: { altered: number; unchained: number; purged: number; head: string | null; headSeq: number | null } | null;
  /** Comparaison demandée (`compareAt`) : la ligne a un maillon (`found`), égal à l'empreinte notée (`same`). */
  compared: { seq: number; found: boolean; same: boolean } | null;
  messages: string[];
}

/** Empreinte notée plus tôt pour la ligne `seq` du Journal (D-397). */
export interface AuditChainCompare {
  seq: number;
  head: string;
}

/** Genre d'une pièce de « Fichiers à vérifier » (D-372). */
export type FileToCheckKind = 'document' | 'template' | 'recording' | 'import' | 'extension' | 'card' | 'meeting' | 'other';

/**
 * Pièce conservée trouvée absente (`missing`), modifiée (`altered`, `link`, `not_file`) ou illisible (`unreadable` : accès
 * refusé, fichier retenu par un antivirus) à l'ouverture de l'espace (D-372).
 */
export interface FileToCheck {
  /** Chemin relatif dans l'espace : identifiant de la pièce pour `backup.replaceDamagedFile`, jamais montré tel quel. */
  path: string;
  kind: FileToCheckKind;
  problem: 'missing' | 'altered' | 'link' | 'not_file' | 'unreadable';
  /** Titre du document, nom du modèle ou nom du fichier. */
  title: string;
  project: string | null;
  /** Référence de l'élément (document, carte, réunion), s'il y en a une. */
  reference: string | null;
  version: string | null;
  /** Date d'enregistrement de la pièce (ISO). */
  date: string | null;
  /** F2 (DATA-R01) : la pièce bloque la sauvegarde et peut être déclarée perdue (`backup.declareFileLost`). */
  declarable: boolean;
}

/** D-500 : `kept` : ceux qu'une donnée de l'espace cite encore, sans que le magasin sache à quoi ils servent. */
export interface UncitedFiles {
  files: number;
  bytes: number;
  kept: { files: number; bytes: number };
}

/** D-461 : contenu du dossier des fichiers mis de côté (fichiers ordinaires seulement, liens non suivis). */
export interface SetAsideFiles {
  files: number;
  bytes: number;
}

/** Réponse de `backup.checkDirectory` (SAV-6b). */
export interface DirectoryCheck {
  /** Service et racine synchronisée reconnus, ou `null` (dossier du PC, chemin relatif ou service non reconnu). */
  synced: { service: string; root: string } | null;
  /** Dossier du PC proposé à la place (inexistant au moment de l'appel), ou `null` (non synchronisé, aucune proposition). */
  alternative: string | null;
  /**
   * D-420 (DATA-N14), ajout : avertissement « dossier profond » sous Windows (au-delà de 90 signes, `deepFolderWarning`), ou
   * `null`. Avertissement seulement, jamais un refus.
   */
  deepFolder: string | null;
}

/** Projet ou fiche nommé dans le compte rendu d'une récupération (D-1403). `name` vide : l'historique ne donne pas son titre. */
export interface SalvagedThing {
  kind: 'project' | 'item';
  name: string;
  ref: string | null;
  /** Projet de la fiche. */
  project: string | null;
}

/** Réponse de `backup.salvage` (D-1403). Les listes de noms sont coupées à `SALVAGE_NAMES` ; les nombres disent le tout. */
export interface SalvageResult {
  directory: string;
  workspace: { id: string; name: string };
  /** Morceaux (pages) de la base, et ceux qui ne se lisent plus. */
  pages: { total: number; damaged: number };
  /** Ce que l'Espace de travail récupéré contient, corbeille comprise. */
  summary: { projects: number; items: number };
  /** Perdus dans la base, refaits d'après l'historique : à relire. */
  rebuilt: { count: number; names: SalvagedThing[] };
  /** Projets et fiches perdus. Un projet dont seules les fiches restent est ici aussi : elles sont dans un « Projet retrouvé ». */
  lost: { count: number; names: SalvagedThing[] };
  /** Autres informations perdues, par nature ; `count` `null` : nombre inconnu, peut-être aucune. */
  others: { label: string; count: number | null }[];
  /** Lignes lues dont la nature n'est pas sûre, laissées de côté. */
  unplaced: number;
  /** Liens retirés d'une ligne revenue : ils menaient à une ligne perdue. */
  unlinked: number;
  /** Des projets ont leur propre dossier : la copie y travaille aussi, comme l'original. */
  projectFolders: boolean;
  /** Projets dont la méthode est perdue, et celle qui la remplace. */
  methods: { project: string; method: string; instead: string }[];
  /** Fichiers qui ne se lisent plus ; ils sont dans « Fichiers à vérifier » de l'Espace de travail récupéré. */
  files: { copied: number; unread: string[] };
  /** La clé des fichiers gardés par l'application est perdue : aucun d'eux ne se lit plus. */
  filesKeyLost: boolean;
  /** L'Espace de travail était dans une équipe : la copie n'y est pas reliée. */
  team: boolean;
  /** Restes d'une restauration interrompue, à côté, qui n'ont pas pu être retirés. */
  leftovers?: string[];
}

/** Au-delà, les noms ne sont plus cités un par un. */
export const SALVAGE_NAMES = 200;

export interface BackupResults {
  'backup.create': BackupInfo;
  'backup.inspect': BackupInspection;
  'backup.restore': RestoreResult;
  'backup.salvage': SalvageResult;
  'backup.exportData': ExportResult;
  'backup.exportProjectDossier': ProjectDossierResult;
  'backup.verifyProjectDossier': ProjectDossierCheck;
  'backup.openEncryptedExport': EncryptedExportRead;
  'backup.diagnoseDocuments': DocumentsReplay;
  'backup.listAutomatic': AutomaticBackup[];
  'backup.deleteAutomatic': { fileName: string; size: number };
  'backup.checkDirectory': DirectoryCheck;
  'backup.progress': BackupProgress | null;
  'backup.cancel': { cancelled: boolean };
  'backup.scheduleGet': ScheduleView;
  'backup.scheduleSet': ScheduleView;
  'backup.scheduleClear': ScheduleView;
  'backup.scheduleRunNow': ScheduleView;
  'backup.freshness': BackupFreshness;
  'backup.copiesBefore': BackupCopiesBefore;
  'backup.reminderAnswer': BackupFreshness;
  'backup.updateNotice': BackupUpdateNotice | null;
  'backup.updateNoticeClose': null;
  'backup.filesToCheck': FileToCheck[];
  /** `interrupted`, `unchecked` (RCD-17) : contrôle arrêté par une erreur, et nombre de fichiers non relus ; absents d'un ancien service. */
  'backup.filesCheckProgress': { pending: number; total: number; generation: number; interrupted?: boolean; unchecked?: number };
  'backup.verifyFiles': { checked: number; problems: number };
  'backup.replaceDamagedFile': { replaced: FileToCheck; remaining: FileToCheck[] };
  'backup.declareFileLost': { declared: FileToCheck; remaining: FileToCheck[] };
  'backup.setAsideFiles': SetAsideFiles | null;
  /** `removed` fichiers supprimés (`bytes` octets) ; `left` éléments laissés en place (lien, fichier retenu, autre élément). */
  'backup.emptySetAside': { removed: number; bytes: number; left: number };
  'backup.uncitedFiles': UncitedFiles | null;
  'backup.removeUncitedFiles': { removed: number; bytes: number; left: number };
  'backup.auditQuery': AuditPage;
  'backup.auditFacets': AuditFacets;
  /** `replaced` : un fichier existant a été remplacé (remplacement confirmé, R-41). Enveloppe POSENC. */
  'backup.auditExportCsv': { path: string; rows: number; replaced: boolean; encrypted: boolean };
  'backup.auditIntegrity': AuditIntegrity;
}

export type BackupApi = ModuleApi<typeof backupParams, BackupResults>;
