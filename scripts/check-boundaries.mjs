// Vérifie les frontières d'architecture (docs/ARCHITECTURE.md) : dépendances autorisées entre
// couches et isolement des modules développés en parallèle. Échoue au moindre écart.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { LAYER_EXTERNAL, SCOPED_EXTERNAL } from './dependency-scopes.mjs';

const ROOT = resolve('src');
const LAYERS = ['core', 'backend', 'main', 'preload', 'renderer', 'team-server'];
const INTERNAL = {
  core: ['core'],
  backend: ['core', 'backend'],
  main: ['core', 'backend', 'main'],
  preload: ['core', 'preload'],
  renderer: ['core', 'renderer'],
  // Petit serveur d'équipe (D-541) : du moteur, il ne reprend que la forme des lots et leurs signatures (TEAM_SERVER_BACKEND).
  'team-server': ['core', 'team-server', 'backend'],
};
const TEAM_SERVER_BACKEND = ['backend/modules/team/keys/curves', 'backend/modules/team/keys/envelope', 'backend/modules/team/transport/folder/layout'];
const EXTERNAL = LAYER_EXTERNAL;
// Bibliothèques reprises sur décision Q-23, permises seulement là où leur usage est prévu : `scripts/dependency-scopes.mjs`
// (lu aussi par le contrôle après regroupement de `scripts/build.mjs`).
const CORE_FORBIDDEN_GLOBALS = [/\bprocess\./, /\bwindow\./, /\bdocument\./, /\brequire\(/, /\bBuffer\b/];
// Exceptions nominatives à l'isolement des modules backend, chacune fixée par un contrat : fichier → fichier, par
// `import { … }` des seuls noms permis (jamais `export … from`, `import *` ni import par défaut). Une exception qui vise
// un fichier absent, qui ne sert plus à aucun import ou dont un nom n'est plus importé fait échouer le contrôle
// (ARCH-N03, D-426) : la liste ne garde que des passages réellement empruntés.
const DECLARED_EXCEPTIONS = [
  // D-1530 : un tableau repris de Trello ou de Planner s'écrit par les services des tableaux, des étiquettes, des listes à cocher et des
  // commentaires, dans la même transaction que ses éléments. Aucune de leurs règles n'est recopiée.
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/boards/service.ts', names: ['BoardService'] },
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/boards/archive.ts', names: ['BoardArchiveService'] },
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/boards/extra.ts', names: ['ProjectBoardService'] },
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/labels/service.ts', names: ['LabelService'] },
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/checklists/service.ts', names: ['ChecklistService'] },
  { from: 'backend/modules/imports/board-write.ts', to: 'backend/modules/comments/service.ts', names: ['CommentService'] },
  // D-704 : la demande née d'une réponse à un formulaire se crée comme une demande saisie, avec le même numéro et la même trace, dans la même transaction.
  { from: 'backend/modules/forms/service.ts', to: 'backend/modules/portfolio/demand.ts', names: ['createRequest'] },
  // D-322 (audit FUN-09) : le texte d'une pièce jointe, pour la recherche plein texte, est lu par les lecteurs du module des
  // documents (une seule lecture de chaque format, jamais recopiée).
  { from: 'backend/modules/search/attachment-text.ts', to: 'backend/modules/documents/readers.ts', names: ['readerFor'] },
  { from: 'backend/modules/search/attachment-text.ts', to: 'backend/modules/documents/adapters.ts', names: ['adapterFor'] },
  // D-1570 : le texte d'un fichier donné à l'assistant se lit par les mêmes lecteurs de formats.
  { from: 'backend/modules/drops/file-text.ts', to: 'backend/modules/documents/adapters.ts', names: ['adapterFor'] },
  // D-42 (SCR-E5b) : le module des réunions dérive le PDF d'une pièce jointe par le convertisseur facultatif du module des documents.
  { from: 'backend/modules/meetings/index.ts', to: 'backend/modules/documents/conversions.ts', names: ['PreviewStore', 'deriveSlideDeckPdf'] },
  // Mandat D-288, B-4 (L2bis-D4, D10) : une pièce PDF ou image jointe à la réunion est projetée avec le contrôle unique de la visionneuse des
  // documents (`verifiedPdfOrImage`) ; les effets non restitués d'une présentation sont relevés par le lecteur des paquets. Jamais recopiés.
  // Passage accordé le 2026-12-07 par ORCH (mandat D-288, CTRL-5, CH-331).
  { from: 'backend/modules/meetings/index.ts', to: 'backend/modules/documents/view.ts', names: ['verifiedPdfOrImage'] },
  { from: 'backend/modules/meetings/index.ts', to: 'backend/modules/documents/pptx.ts', names: ['slideEffects'] },
  // D-552 : l'image jointe à une carte, montrée en couverture au Kanban, passe par le même contrôle unique de la visionneuse, sans le recopier.
  { from: 'backend/modules/cardfiles/service.ts', to: 'backend/modules/documents/view.ts', names: ['verifiedPdfOrImage'] },
  // D-692 : la charte des documents (couleurs, polices, logo, en-tête et pied de page) est lue et posée par une seule fonction dans tous les PDF
  // et les diaporamas de l'application, sans la recopier.
  { from: 'backend/modules/analyses/export-pdf.ts', to: 'backend/modules/documents/charter.ts', names: ['charterPrint'] },
  { from: 'backend/modules/finance/budget-export.ts', to: 'backend/modules/documents/charter.ts', names: ['charterPrint'] },
  { from: 'backend/modules/meetings/briefing-export.ts', to: 'backend/modules/documents/charter.ts', names: ['charterPrint'] },
  { from: 'backend/modules/meetings/minutes-export.ts', to: 'backend/modules/documents/charter.ts', names: ['charterHeads', 'charterPrint'] },
  // D-1073 : séparation des voix, par le même moteur du poste (une seule tâche à la fois) ; aucun envoi.
  { from: 'backend/modules/recordings/service-voices.ts', to: 'backend/modules/providers/localEngine.ts', names: ['LocalSttError', 'runVoiceSeparation'] },
  { from: 'backend/modules/reports/service.ts', to: 'backend/modules/documents/charter.ts', names: ['charterDeck', 'charterPrint'] },
  // D-690 : à l'arrivée dans une équipe, la charte réglée ici laisse la place à celle de l'équipe ; seul le module des documents retire la sienne.
  { from: 'backend/modules/team/changes/arrival.ts', to: 'backend/modules/documents/charter.ts', names: ['dropCharter'] },
  // Mandat D-288, s36a1 (S36-a, D-303) : le dossier d'un projet reprend les tables du projet par la règle unique du fichier du projet
  // (`collectProject`), sans la recopier ; F1A est clos, lecture seule de `select.ts`.
  { from: 'backend/modules/backup/project-dossier.ts', to: 'backend/modules/projectfile/select.ts', names: ['collectProject'] },
  // D-379 (DATA-N07) : l'effacement définitif d'un projet supprimé trouve les lignes du projet par la même classification que le
  // fichier du projet (portées déclarées des modules), sans la recopier.
  { from: 'backend/modules/trash/purge-project.ts', to: 'backend/modules/projectfile/select.ts', names: ['projectRowQueries'] },
  // D-1403 : le compte rendu d'une récupération nomme ce qui manque avec les mêmes mots que « Tout ce qui la concerne », sans les recopier.
  { from: 'backend/modules/backup/salvage/salvage.ts', to: 'backend/modules/people/everything-labels.ts', names: ['TABLE_WORDS'] },
  // D-485 : le dossier choisi pour un projet est signalé s'il est synchronisé par un service en ligne, par la même détection que l'Espace de
  // travail et les sauvegardes, sans la recopier.
  { from: 'backend/modules/projectfolder/service.ts', to: 'backend/modules/backup/synced-folder.ts', names: ['detectSyncedFolder'] },
  // D-538 : un document ouvert dans Word ou LibreOffice part avec le signe de présence de l'équipe, par la porte prévue pour les autres modules.
  { from: 'backend/modules/documents/opened.ts', to: 'backend/modules/team/life/presence.ts', names: ['teamPresenceOf'] },
  // D-538 : dans un dossier tenu à plusieurs, chaque ordinateur n'écrit que les comptes rendus validés chez lui ; c'est la marque de leur
  // identifiant qui le dit, lue par la même fonction que l'échange.
  { from: 'backend/modules/projectfolder/service.ts', to: 'backend/modules/team/changes/register.ts', names: ['isMadeBy'] },
  // D-1105 : une fiche suivie ne signale pas à la personne ses propres gestes, même faits sur un autre de ses ordinateurs.
  { from: 'backend/modules/myday/service.ts', to: 'backend/modules/team/changes/register.ts', names: ['idMark'] },
  { from: 'backend/modules/myday/service.ts', to: 'backend/modules/team/rights/port.ts', names: ['teamHere'] },
  // D-538 : qui ne peut pas modifier les documents d'un projet partagé ne se charge pas de sa copie ; ses droits se lisent là où l'écran les lit.
  { from: 'backend/modules/projectfolder/service.ts', to: 'backend/modules/team/rights/gate.ts', names: ['myRights'] },
  // D-485 : la copie chiffrée d'un projet est un fichier du projet (même fabrication, même lecture, même signature), et sa clé ne se pose dans
  // le dossier du projet que par l'accès borné du module des dossiers. Aucun des deux n'est recopié.
  { from: 'backend/modules/projectcopy/clear.ts', to: 'backend/modules/projectfolder/access.ts', names: ['FolderAccess'] },
  { from: 'backend/modules/projectcopy/copy.ts', to: 'backend/modules/projectfile/flow.ts', names: ['flowProjectFile', 'FlowedProjectFile'] },
  { from: 'backend/modules/projectcopy/copy.ts', to: 'backend/modules/projectfile/judge.ts', names: ['makeJudge'] },
  { from: 'backend/modules/projectcopy/copy.ts', to: 'backend/modules/projectfile/read.ts', names: ['readProjectFileBytes', 'requireResumable', 'ReadFile'] },
  { from: 'backend/modules/projectcopy/copy.ts', to: 'backend/modules/projectfile/signature.ts', names: ['ensureOwnSigner', 'verifyHeaderSignature'] },
  { from: 'backend/modules/projectcopy/deposit.ts', to: 'backend/modules/projectfile/signature.ts', names: ['readOwnSigner'] },
  { from: 'backend/modules/projectcopy/deposit.ts', to: 'backend/modules/projectfile/station-data.ts', names: ['isStationHistory', 'stationDataOf'] },
  { from: 'backend/modules/projectcopy/deposit.ts', to: 'backend/modules/projectfolder/access.ts', names: ['FolderAccess', 'FolderRow'] },
  { from: 'backend/modules/projectcopy/index.ts', to: 'backend/modules/projectfolder/index.ts', names: ['projectFolderService'] },
  { from: 'backend/modules/projectcopy/keys.ts', to: 'backend/modules/projectfolder/access.ts', names: ['FolderAccess', 'FolderRow'] },
  { from: 'backend/modules/projectcopy/reread.ts', to: 'backend/modules/projectfile/signature.ts', names: ['verifyHeaderSignature'] },
  // Seul fichier de ce module à joindre un dossier, par le programme à part des dossiers partagés (D-490).
  { from: 'backend/modules/projectcopy/store.ts', to: 'backend/modules/projectfolder/access.ts', names: ['FolderAccess', 'FolderRow'] },
  // D-485 : reprendre un projet depuis son dossier suit les règles d'un fichier de projet reçu (lecture, contrôle, création, mise à jour,
  // signataire, prêt en cours) et rattache le dossier par le module des dossiers. Aucune de ces règles n'est recopiée.
  { from: 'backend/modules/projectcopy/survey.ts', to: 'backend/modules/projectfile/read.ts', names: ['ReadFile'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/apply.ts', names: ['applyProjectFile'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/read.ts', names: ['ReadFile'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/relay.ts', names: ['openRelayOf'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/signers.ts', names: ['judgeSignerLabel', 'recognizeSigner'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/station-data.ts', names: ['isStationHistory', 'stationDataOf'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/update.ts', names: ['checkAfterUpdate', 'planUpdate', 'PREVIOUS_ACCOUNT', 'takeOverOf', 'writeUpdate'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfile/verify.ts', names: ['verifyProjectFile', 'Verified'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfolder/bind.ts', names: ['BoundFile'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfolder/service.ts', names: ['ProjectFolderService', 'ShownFolder'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/projectfolder/tracked.ts', names: ['trackedFiles', 'TrackedFile'] },
  // D-485 : une suite préférée à celle d'ici retire de l'historique affiché les lignes de l'autre, par la même levée des protections que
  // l'effacement définitif.
  { from: 'backend/modules/projectfile/update.ts', to: 'backend/modules/trash/purge.ts', names: ['purgeableFile', 'withProtectionsLifted'] },
  // D-559 (G-planning-1) : annuler un import retire la référence du planning qu'il a créée, par la même levée des protections.
  { from: 'backend/modules/core/baselines.ts', to: 'backend/modules/trash/purge.ts', names: ['withProtectionsLifted'] },
  // D-485 : les fichiers d'un élément supprimé pour de bon dans la suite reprise partent par la liste d'effacement de la corbeille.
  { from: 'backend/modules/projectfile/update.ts', to: 'backend/modules/trash/pending-files.ts', names: ['notePendingFiles'] },
  // Retour d'un prêt : ce que ce poste garde d'un élément supprimé pour de bon par l'autre personne part par les crochets de la corbeille.
  { from: 'backend/modules/projectfile/update.ts', to: 'backend/modules/trash/purge-project.ts', names: ['dropItemData'] },
  // D-841 : les anciens fichiers mis de côté partent par la même liste, reprise à l'ouverture suivante.
  { from: 'backend/modules/projectfolder/access.ts', to: 'backend/modules/trash/pending-files.ts', names: ['notePendingFiles', 'removePendingFiles'] },
  { from: 'backend/modules/projectcopy/take-over.ts', to: 'backend/modules/trash/pending-files.ts', names: ['removePendingFiles'] },
  { from: 'backend/modules/projectfile/take.ts', to: 'backend/modules/trash/pending-files.ts', names: ['removePendingFiles'] },
  { from: 'backend/modules/projectcopy/versions.ts', to: 'backend/modules/projectfolder/access.ts', names: ['FolderAccess', 'FolderRow'] },
  // F2 (dépôt dans le dossier partagé) : le dépôt contrôle que le Dossier des documents est joignable et inscriptible par le contrôle
  // borné du module des documents, sans le recopier ; passage accordé le 2026-10-29 par ORCH (P-6).
  { from: 'backend/modules/projectfile/shared.ts', to: 'backend/modules/documents/folder.ts', names: ['probeFolder'] },
  // CAL-d (D-132 (1), D-158) : `rule.claimFired` compte les jours de travail avec le calendrier que le serveur résout lui-même, par le lecteur
  // unique des jours de travail ; jamais celui de l'écran. Passage accordé le 2026-11-05 par ORCH (Demande 19, P-6).
  { from: 'backend/modules/rules/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
  // Les jours de travail notés sous une autre écriture suivent la personne renommée ou fusionnée : leur lecteur unique lit la liste par le lecteur unique
  // de celle-ci, qui rend une liste vide si elle ne se lit pas.
  { from: 'backend/modules/workcal/read.ts', to: 'backend/modules/people/read.ts', names: ['readPeopleDirectory'] },
  // CAL-l (D-136 Q1, D-158, D-183 (1), D-184 QL-1, D-185) : une carte qui se répète « tous les N jours de travail » est contrôlée à l'origine avec le calendrier que le
  // serveur résout lui-même par le lecteur unique (`readCalendarOf`) ; jamais un calendrier de l'écran. Le changement de la façon de compter ne lit aucun calendrier.
  { from: 'backend/modules/automations/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
  // D-868 : l'échéance écrite par un automatisme attend un jour de travail, compté avec le calendrier que le serveur lit lui-même.
  { from: 'backend/modules/flows/service.ts', to: 'backend/modules/workcal/read.ts', names: ['dueOnWorkday'] },
  // Échéance posée par un changement de statut, au même jour que celle d'un automatisme (D-1424).
  { from: 'backend/modules/core/passage-who.ts', to: 'backend/modules/workcal/read.ts', names: ['dueOnWorkday'] },
  // CAL-g (D-132 (2), D-136 Q1, D-170) : la charge du projet, la charge partagée et leur recalcul en lecture partielle comptent avec les jours de travail que le
  // serveur lit lui-même, par le lecteur unique ; jamais ceux de l'écran. Les trois lisent les mêmes calendriers. Passage accordé le 2026-11-08 par ORCH (P-6).
  { from: 'backend/modules/finance/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars'] },
  // BAO-24 étape 2a (D-274, CH-252) : la valeur acquise répartit le coût budgété avec les jours de travail que le serveur lit lui-même, comme la charge du projet.
  { from: 'backend/modules/finance/earned-value.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars'] },
  { from: 'backend/modules/resources/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars'] },
  // CAL-l (D-183 (3), D-184 QL-5, D-185) : la charge partagée lit aussi l'état de la copie portée de chaque projet vu (`carriedStateOf`, sans date ni nom) et compte
  // un projet tenu par un prêt avec les jours portés, comme son onglet « Charge » ; la capacité reste celle de l'espace.
  { from: 'backend/modules/portfolio/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars', 'carriedStateOf', 'hasOwnDays'] },
  // D-1367 : un projet qui a ses propres jours de travail se lit à part, par la même règle.
  // CAL-h (D-136 Q1 et Q2 (1), D-175) : la lecture serveur du planning (`planning.workdays`) lit les calendriers par le lecteur unique des jours de travail,
  // jamais ceux de l'écran ; module neuf, car CAL-i tient le module des jours de travail pendant son lot. Passage accordé le 2026-11-08 par ORCH (P-6).
  { from: 'backend/modules/planning/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars'] },
  // CAL-i (D-136 Q5 (a), D-177) : le prêt écrit la copie des jours de travail chez le prêteur par l'écrivain unique du module des jours de travail
  // (`prepareLentCopy`, `previewLentCopy`), et la liste des relais lit l'état de la copie portée par le lecteur unique (`carriedStateOf`), sans
  // date ni nom. Passages accordés le 2026-11-08 par ORCH (D-177, P-6).
  { from: 'backend/modules/projectfile/relay.ts', to: 'backend/modules/workcal/lent.ts', names: ['prepareLentCopy', 'previewLentCopy'] },
  { from: 'backend/modules/projectfile/relay.ts', to: 'backend/modules/workcal/read.ts', names: ['carriedStateOf', 'readCalendarOf'] },
  // SM-33 (D-132 (2), D-136 (1), D-145, D-195) : la date proposée d'une étape d'une méthode « en jours de travail » compte avec le calendrier de la
  // personne nommée, sinon de l'équipe, que le serveur lit lui-même par le lecteur unique ; jamais celui de l'écran. Passage accordé le 2026-11-11 par ORCH (P-6).
  { from: 'backend/modules/core/phases.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
  // D-768 : la date proposée d'une réunion créée d'office tombe un jour de travail de l'équipe.
  { from: 'backend/modules/core/expected-items.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
  // Relecture des réunions (reunions-15) : une série « chaque jour de travail » compte ses dates avec le calendrier que le serveur lit lui-même
  // par le lecteur unique, comme les rythmes et les échéances ci-dessus ; jamais celui de l'écran.
  { from: 'backend/modules/meetings/service-series.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
  // D-1433 : la fiche du registre dit si des absences sont gardées, sans en lire une.
  { from: 'backend/modules/retention/register.ts', to: 'backend/modules/workcal/read.ts', names: ['hasAbsence'] },
  // SM-35 (D-211, ADR-0030) : la signature facultative du fichier de méthode se sert de la clé du poste, de la signature et du jugement du
  // signataire du fichier de projet (F1B), sans les recopier : jamais un second mécanisme. Passage demandé à ORCH (P-6) ; le registre et
  // CTRL-5 sont archivés depuis le 2026-12-15 (US-023) : l'exception reste parce qu'elle est empruntée (contrôlé ci-dessous).
  { from: 'backend/modules/studio/pack-signature.ts', to: 'backend/modules/projectfile/judge.ts', names: ['makeJudge', 'signatureView'] },
  { from: 'backend/modules/studio/pack-signature.ts', to: 'backend/modules/projectfile/signature.ts', names: ['ensureOwnSigner', 'signHeader'] },
  // D-430 : la connexion par compte ChatGPT réutilise l'autorisation PKCE générique et l'ouverture du navigateur des
  // connecteurs (une seule implémentation d'OAuth dans l'application, jamais recopiée).
  {
    from: 'backend/modules/providers/chatgpt-account.ts',
    to: 'backend/modules/connectors/oauth.ts',
    names: ['OAuthError', 'refreshTokens', 'revokeToken', 'startAuthorization', 'OAuthProvider', 'OAuthTokens', 'PendingAuthorization'],
  },
  { from: 'backend/modules/providers/chatgpt-account.ts', to: 'backend/modules/connectors/oauth-browser.ts', names: ['openAuthorization', 'OAuthBrowser'] },
  // D-490 : accès directs au disque dans un fichier qui connaît le chemin d'un dossier partagé (règle `HOLDS_SHARED_PATH`). Tous ceux-ci ne
  // touchent que le poste, sauf les sauvegardes, dites plus bas.
  // Ouverture de l'Espace de travail, carnet des écritures et vue : fichiers de l'Espace de travail et dossiers provisoires du poste.
  { from: 'backend/app/backend-app.ts', to: 'node:fs', names: ['existsSync'] },
  { from: 'backend/workspace/manager.ts', to: 'node:fs', names: ['chmodSync', 'existsSync', 'mkdirSync', 'readdirSync', 'rmSync', 'statSync'] },
  { from: 'backend/workspace/pending-writes.ts', to: 'node:fs', names: ['createReadStream', 'createWriteStream', 'existsSync', 'mkdirSync', 'readdirSync', 'readFileSync', 'renameSync', 'rmSync', 'writeFileSync'] },
  { from: 'backend/workspace/pending-writes.ts', to: 'node:fs/promises', names: ['open'] },
  { from: 'backend/workspace/share-run.ts', to: 'node:fs', names: ['chmodSync', 'copyFileSync', 'lstatSync', 'mkdirSync', 'renameSync', 'rmSync'] },
  // Fichier de projet choisi, déjà apporté sur le poste ; fichiers de l'Espace de travail.
  { from: 'backend/modules/projectfile/read.ts', to: 'node:fs', names: ['constants', 'Stats'] },
  { from: 'backend/modules/projectfile/read.ts', to: 'node:fs/promises', names: ['FileHandle', 'lstat', 'open'] },
  { from: 'backend/modules/projectfile/file-states.ts', to: 'node:fs/promises', names: ['stat'] },
  // Originaux gardés dans l'Espace de travail, et dossiers provisoires du poste.
  { from: 'backend/modules/projectfolder/originals.ts', to: 'node:fs/promises', names: ['mkdir', 'readdir', 'unlink'] },
  { from: 'backend/modules/projectfolder/service.ts', to: 'node:fs/promises', names: ['mkdir', 'rm', 'writeFile'] },
  // Texte du programme écrit dans un dossier provisoire du poste, qui n'y lit et n'y pose que ses propres fichiers (sources et essais).
  { from: 'backend/modules/documents/xlsb.ts', to: 'node:fs', names: ['readFileSync', 'writeFileSync'] },
  // Sauvegardes : ce qui est lu ou écrit ici est sur le poste ; un serveur passe par `backup/away.ts` (docs/conception/SAUVEGARDE_PARTAGE.md).
  {
    from: 'backend/modules/backup/archive.ts',
    to: 'node:fs',
    names: ['existsSync', 'lstatSync', 'mkdirSync', 'mkdtempSync', 'readdirSync', 'readFileSync', 'rmdirSync', 'rmSync', 'statSync'],
  },
  { from: 'backend/modules/backup/archive.ts', to: 'node:fs/promises', names: ['open', 'rename'] },
  {
    from: 'backend/modules/backup/damaged-files.ts',
    to: 'node:fs',
    names: ['chmodSync', 'closeSync', 'fstatSync', 'fsyncSync', 'lstatSync', 'mkdirSync', 'openSync', 'readSync', 'realpathSync', 'renameSync', 'unlinkSync', 'writeSync'],
  },
  { from: 'backend/modules/backup/index.ts', to: 'node:fs', names: ['existsSync', 'mkdirSync', 'readdirSync', 'rmSync', 'statSync'] },
  {
    from: 'backend/modules/backup/project-dossier.ts',
    to: 'node:fs',
    names: ['closeSync', 'constants', 'existsSync', 'fstatSync', 'fsyncSync', 'mkdirSync', 'openSync', 'readdirSync', 'renameSync', 'rmdirSync', 'rmSync', 'writeSync'],
  },
  { from: 'backend/workspace/shared-documents-diagnostic.ts', to: 'node:fs', names: ['statSync'] },
  // D-532 : les tables échangées dans une équipe suivent le classement et l'ordre du fichier du projet (portées déclarées des modules), et les
  // projets d'une ligne se trouvent de la même façon. Rien n'est recopié.
  { from: 'backend/modules/team/changes/ownership.ts', to: 'backend/modules/projectfile/scopes.ts', names: ['resolveProjectPath'] },
  // D-619 : à l'entrée dans une équipe, les jours de travail d'ici sont dits au Journal avec les mots de leur module.
  { from: 'backend/modules/team/changes/arrival.ts', to: 'backend/modules/workcal/service.ts', names: ['dropTeamDays', 'teamDayLines'] },
  { from: 'backend/modules/team/changes/catalog.ts', to: 'backend/modules/projectfile/select.ts', names: ['classifyTables', 'orderByDependencies'] },
  { from: 'backend/modules/team/changes/catalog.ts', to: 'backend/modules/projectfile/schema-info.ts', names: ['primaryKeyOf', 'readSchema', 'ForeignKeyInfo'] },
  { from: 'backend/modules/team/changes/catalog.ts', to: 'backend/modules/projectfile/station-data.ts', names: ['isStationHistory', 'stationDataOf'] },
  // D-548 : une copie mise à part emporte ce que le fichier du projet emporterait, choisi par la même règle ; ses anciens fichiers partent par la liste
  // de l'effacement, reprise après un arrêt.
  { from: 'backend/modules/team/changes/set-aside.ts', to: 'backend/modules/projectfile/select.ts', names: ['planProject', 'PlannedTable'] },
  { from: 'backend/modules/team/changes/set-aside.ts', to: 'backend/modules/projectfile/schema-info.ts', names: ['primaryKeyOf', 'readSchema', 'TableInfo'] },
  { from: 'backend/modules/team/changes/set-aside.ts', to: 'backend/modules/trash/pending-files.ts', names: ['notePendingFiles'] },
];
// `--exceptions <fichier.json>` remplace la liste (essais du script seulement, sur un arbre témoin).
const exceptionsArg = process.argv.indexOf('--exceptions');
const MODULE_IMPORT_EXCEPTIONS = exceptionsArg > 0 ? JSON.parse(readFileSync(process.argv[exceptionsArg + 1], 'utf8')) : DECLARED_EXCEPTIONS;
// Texte du guide lu à la construction par l'Aide (U-9 (b), U-14 ; choix réversible R-42 du moment C MC73) : seuls les
// fichiers de `renderer/features/help/` importent un fichier `docs/guide/<nom>.md`, `docs/guide/studio/<nom>.md` ou une des
// deux fiches à remettre au service informatique, suivi de `?raw` (texte seul, jamais de code). Les images du guide y viennent
// par `import.meta.glob`, employé nulle part ailleurs.
const GUIDE_DIRS = [resolve('docs', 'guide'), resolve('docs', 'guide', 'studio')];
const GUIDE_SHEETS = ['microsoft-365-dsi.md', 'google-administrateur.md'].map((f) => resolve('docs', 'exploitation', f));
const GUIDE_IMAGES = resolve('docs', 'guide', 'images', '*.webp');
const GLOB_RE = /\bimport\.meta\.glob\b(?:<[^>]*>)?\s*\(\s*(?:['"]([^'"]+)['"]\s*,)?/g;
function guideTextAllowed(layer, fromFile, spec, file) {
  if (layer !== 'renderer' || !fromFile.startsWith('renderer/features/help/') || !spec.endsWith('?raw')) return false;
  const target = resolve(dirname(file), spec.slice(0, -'?raw'.length));
  return (GUIDE_DIRS.includes(dirname(target)) && target.endsWith('.md')) || GUIDE_SHEETS.includes(target);
}
const NAMED_IMPORT = /^\s*import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"][^'"]+['"]/;
/** Noms réellement importés par exception (`from → to` → noms) : une exception ou un nom jamais servi est signalé. */
const exceptionUse = new Map();
function exceptionAllows(statement, fromFile, toFile) {
  const rule = MODULE_IMPORT_EXCEPTIONS.find((e) => e.from === fromFile && e.to === toFile);
  const named = rule && NAMED_IMPORT.exec(statement);
  if (!named) return false;
  const names = named[1].split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean);
  const allowed = names.length > 0 && names.every((n) => rule.names.includes(n));
  if (allowed) {
    const used = exceptionUse.get(rule) ?? new Set();
    for (const n of names) used.add(n);
    exceptionUse.set(rule, used);
  }
  return allowed;
}

// D-490 : un serveur coupé fige tout appel direct au disque. Un fichier de la partie locale qui sait où est un dossier partagé (il se sert
// d'une de ces fonctions, ou il est d'un module qui range des fichiers là) passe par `backend/shared/`, ou par `backend/util/fs.ts`, qui lit
// et écrit sur la vue d'un geste ; jamais par `node:fs`, sauf exception nominative, contrôlée comme les autres.
const SHARED_PATH_SOURCES = /\b(?:documentsFolderOf|resolveDocumentPath|sharedDocumentPath|attachmentReadPath|projectFoldersOf|shareRootsOf|shareRootOf)\b/;
const SHARED_PATH_MODULES = /^backend\/modules\/(?:documents|projectfile|projectfolder)\//;
const holdsSharedPath = (file, code) => file.startsWith('backend/') && !file.startsWith('backend/shared/') && (SHARED_PATH_MODULES.test(file) || SHARED_PATH_SOURCES.test(code));

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(f) ? [p] : [];
  });
}

const layerOf = (file) => relative(ROOT, file).split(sep)[0];
const segments = (file) => relative(ROOT, file).split(sep);
// Formes reconnues dans les sources : import et export statiques (aussi après une instruction sur la même ligne),
// import dynamique et `require` avec espaces. Les gabarits (`) ne sont pas lus ici (le texte des messages en contient) :
// le contrôle après regroupement de `scripts/build.mjs` voit toute forme d'import réellement regroupée (revue Q23-3).
const IMPORT_RE = /(?:^|[;{}])\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|[;{}])\s*import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/gm;

// D-331 : la base de données ne vit que dans la partie locale. Un seul import suffirait à la remettre dans le processus principal, à
// travers d'autres fichiers : le chemin complet est suivi. Un import de types seuls disparaît à la construction et n'est pas suivi.
const DATABASE = join(ROOT, 'backend', 'db', 'sqlite.ts');
const typesOnly = (statement) => {
  const words = statement.trim().replace(/^(?:import|export)\b/, '').trimStart();
  if (/^type\b/.test(words)) return true;
  const end = words.indexOf('}');
  if (!words.startsWith('{') || !/^\s*from\b/.test(words.slice(end + 1))) return false;
  const names = words.slice(1, end).split(',').map((name) => name.trim()).filter(Boolean);
  return names.length > 0 && names.every((name) => /^type\s/.test(name));
};
/** Imports qui restent à la construction : fichier → fichiers. */
const kept = new Map();
const fileOf = (target) => [target, `${target}.ts`, `${target}.tsx`, join(target, 'index.ts')].find((f) => existsSync(f) && statSync(f).isFile()) ?? null;

const errors = [];
for (const file of walk(ROOT)) {
  const layer = layerOf(file);
  if (!LAYERS.includes(layer)) continue;
  const text = readFileSync(file, 'utf8');
  // Le « /* » d'un motif de fichiers (`import.meta.glob`) n'ouvre pas un commentaire : la suite du fichier resterait hors du contrôle.
  const code = text.replace(/(?<!\bimport\.meta\.glob\b[^\n]*)\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (layer === 'core') {
    for (const g of CORE_FORBIDDEN_GLOBALS) if (g.test(code)) errors.push(`${relative('.', file)} : le noyau pur ne doit pas utiliser ${g}`);
  }
  for (const [, pattern] of code.matchAll(GLOB_RE)) {
    if (!segments(file).join('/').startsWith('renderer/features/help/') || pattern === undefined || resolve(dirname(file), pattern) !== GUIDE_IMAGES) {
      errors.push(`${relative('.', file)} : import.meta.glob n'est permis que dans l'Aide, pour les images du guide (docs/guide/images/*.webp)`);
    }
  }
  for (const m of code.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
    const statement = m[0].replace(/^[;{}]/, '');
    const where = relative('.', file);
    if (/^(?:node:)?fs(?:\/promises)?$/.test(spec) && !typesOnly(statement) && holdsSharedPath(segments(file).join('/'), code) && !exceptionAllows(statement, segments(file).join('/'), spec)) {
      errors.push(`${where} : accès direct au disque (« ${spec} ») dans un fichier qui connaît un dossier partagé ; passer par backend/shared ou backend/util/fs.ts (D-490)`);
    }
    if (spec.startsWith('.')) {
      if (guideTextAllowed(layer, segments(file).join('/'), spec, file)) continue;
      const target = resolve(dirname(file), spec);
      const reached = typesOnly(statement) ? null : fileOf(target);
      if (reached !== null) kept.set(file, [...(kept.get(file) ?? []), reached]);
      const targetLayer = layerOf(target);
      if (!INTERNAL[layer].includes(targetLayer)) {
        errors.push(`${where} : la couche « ${layer} » ne peut pas importer « ${targetLayer} » (${spec})`);
        continue;
      }
      const from = segments(file);
      const to = segments(target);
      if (layer === 'team-server' && to[0] === 'backend' && !TEAM_SERVER_BACKEND.includes(to.join('/'))) {
        errors.push(`${where} : le petit serveur ne reprend du moteur que la forme des lots et leurs signatures (${spec})`);
      }
      // Isolement des modules d'interface : features/<a> n'importe pas features/<b> (sauf projects, types, registry).
      if (layer === 'renderer' && from[1] === 'features' && to[1] === 'features' && from[2] !== 'registry.ts') {
        const a = from[2];
        const b = to[2];
        if (a !== b && !['projects', 'types.ts', 'types', 'registry.ts', 'registry'].includes(b)) errors.push(`${where} : le module d’interface « ${a} » ne peut pas importer « ${b} »`);
      }
      // Magasin des contenus de l'espace (C5, K-21 ; revues MC48-K-13 et MC51-BR-2) : construit seulement par
      // `backend/app/backend-app.ts`, une instance par session, quelle que soit la couche qui l'importerait ; les modules
      // passent par `ModuleContext.files`.
      const ownStore = from[0] === 'backend' && from[1] === 'content-store';
      if (to[0] === 'backend' && to[1] === 'content-store' && !ownStore && from.join('/') !== 'backend/app/backend-app.ts') {
        errors.push(`${where} : seul backend/app/backend-app.ts construit le magasin des contenus (${spec}) ; passer par ModuleContext.files`);
      }
      // Isolement des modules backend : modules/<a> n'importe que core et types.
      if (layer === 'backend' && from[1] === 'modules' && to[1] === 'modules' && from[2] !== 'registry.ts') {
        const a = from[2];
        const b = to[2];
        const excepted = exceptionAllows(statement, from.join('/'), `${to.join('/')}${to.at(-1).endsWith('.ts') ? '' : '.ts'}`);
        if (a !== b && !excepted && !['core', 'types.ts', 'types'].includes(b)) errors.push(`${where} : le module backend « ${a} » ne peut pas importer « ${b} »`);
      }
    } else if (!EXTERNAL[layer].some((re) => re.test(spec))) {
      const scoped = SCOPED_EXTERNAL.find((e) => e.re.test(spec));
      const named = /^\s*(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"][^'"]+['"]/.exec(statement);
      const names = named ? named[1].split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean) : [];
      if (scoped?.names && scoped.allows(segments(file).join('/')) && !scoped.names(names)) {
        errors.push(`${where} : « ${spec} » s'importe par noms d'icônes seulement (jamais \`icons\`, \`*\`, import par défaut ni dynamique ; décision Q-22)`);
        continue;
      }
      if (scoped && scoped.allows(segments(file).join('/'))) continue;
      if (scoped) errors.push(`${where} : « ${spec} » n'est permis que dans ${scoped.where} (décision Q-23, docs/DEPENDENCIES.md)`);
      else errors.push(`${where} : dépendance « ${spec} » non autorisée dans la couche « ${layer} »`);
    }
  }
}

const paths = [...kept.keys()].filter((f) => layerOf(f) === 'main').map((f) => [f]);
const seen = new Set(paths.map(([f]) => f));
for (const path of paths) {
  for (const next of kept.get(path.at(-1)) ?? []) {
    if (seen.has(next)) continue;
    if (next === DATABASE) errors.push(`${relative('.', path[0])} : la base de données entre dans le processus principal (${[...path.slice(1), next].map((f) => relative(ROOT, f)).join(' → ')}) ; la partie locale seule s'en sert (D-331)`);
    else {
      seen.add(next);
      paths.push([...path, next]);
    }
  }
}

// Exceptions mortes : fichier absent, passage plus emprunté, ou nom permis que plus aucun import ne lit.
for (const rule of MODULE_IMPORT_EXCEPTIONS) {
  const label = `exception ${rule.from} → ${rule.to}`;
  const absent = [rule.from, rule.to].filter((f) => !f.startsWith('node:') && !existsSync(join(ROOT, ...f.split('/'))));
  if (absent.length > 0) {
    errors.push(`${label} : fichier absent (${absent.join(', ')}) ; retirer l'exception de scripts/check-boundaries.mjs`);
    continue;
  }
  const used = exceptionUse.get(rule);
  if (!used) errors.push(`${label} : plus aucun import ne s'en sert ; retirer l'exception de scripts/check-boundaries.mjs`);
  else {
    const idle = rule.names.filter((n) => !used.has(n));
    if (idle.length > 0) errors.push(`${label} : nom(s) permis jamais importé(s) (${idle.join(', ')}) ; les retirer de l'exception`);
  }
}

if (errors.length) {
  console.error(`Frontières d’architecture : ${errors.length} écart(s)\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('Frontières d’architecture : conformes.');
