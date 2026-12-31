/**
 * Libellés des actions de l'historique (écran « Journal », UC-37) : une seule table des actions à libeller, partagée par
 * l'écran du journal, l'historique d'un projet (`history-text.ts`, MC26-COORD-7) et l'export CSV du journal (EC-59,
 * recette Windows du 2026-10-05, M6 : la colonne Action donnait les codes internes). Placée dans le noyau pour être lue
 * par l'interface et par le backend (frontières d'architecture). Logique pure.
 */
export const ACTION_LABELS: Record<string, string> = {
  created: 'Création',
  updated: 'Modification',
  transitioned: 'Changement d’état',
  reordered: 'Changement de place',
  deleted: 'Suppression',
  restored: 'Restauration',
  // Corbeille commune (D-326) : suppression définitive depuis la corbeille (événement du projet).
  purged: 'Suppression définitive',
  // D-379 (DATA-N07) : effacement définitif d'un projet supprimé (événement de l'espace, sans nom de projet).
  purge_failed: 'Suppression définitive en attente',
  project_purged: 'Projet effacé définitivement',
  accepted: 'Proposition acceptée',
  policy_applied: 'Proposition appliquée par une politique',
  rejected: 'Proposition rejetée',
  // Décision locale remplacée par celle du point : la proposition revient « en attente » (K-15, MC18-R-3).
  reset_from_point: 'Décision remise en attente (décision reçue du point)',
  role_assigned: 'Rôle de projet (attribution ou retrait)',
  renamed: 'Renommage',
  installed: 'Installation',
  draft_created: 'Brouillon créé',
  draft_updated: 'Brouillon modifié',
  draft_deleted: 'Brouillon supprimé',
  draft_archived: 'Brouillon archivé',
  imported: 'Import',
  library_added: 'Méthode prête à l’emploi ajoutée',
  kept_aside: 'Méthode gardée sous un autre nom : l’équipe en avait déjà une avec ce nom court',
  exported: 'Export',
  published: 'Publication',
  deprecated: 'Dépréciation',
  reinstated: 'Remise en service',
  migrated: 'Changement de version de la méthode',
  migration_reverted: 'Annulation du changement de version',
  left_behind_decided: 'Élément resté derrière le projet tranché',
  // D-537 : « À vérifier » de l'équipe ; ces deux lignes voyagent avec le projet.
  'team.settled': 'Choix entre deux saisies',
  'team.renumbered': 'Référence changée',
  // D-548 : un geste d'équipe accepté, puis refusé après coup ; propre au poste.
  act_void: 'Geste resté sans effet',
  // D-1020 : avis interne, l'état d'une connexion a changé.
  'connector_check.changed': 'État d’une connexion',
  'connector_channel.waiting': 'Avis à envoyer par un canal',
  'imports.reverted': 'Annulation d’import',
  'imports.mapping_saved': 'Correspondance d’import enregistrée',
  'imports.mapping_updated': 'Correspondance d’import remplacée',
  'imports.mapping_deleted': 'Correspondance d’import supprimée',
  milestone_decided: 'Décision de jalon',
  milestone_proof: 'Preuve gardée avec une décision de jalon',
  milestone_planned: 'Planification de jalon',
  // D-817 : l'accord redonné sur une commande ou une facture dont le montant a changé.
  amount_agreed: 'Accord redonné',
  // D-767 : document ou réunion attendu créé d'office par la méthode (événement de l'élément).
  expected_created: 'Créé d’office par la méthode',
  'expected.created': 'Créé d’office par la méthode',
  'expected.refused': 'Création d’office refusée',
  // D-786 : annuaire des fournisseurs.
  'supplier.created': 'Fournisseur ajouté à l’annuaire',
  'supplier.updated': 'Fournisseur modifié',
  'supplier.merged': 'Fiches de fournisseur réunies',
  'supplier.removed': 'Fournisseur retiré de l’annuaire',
  baseline_captured: 'Nouvelle référence',
  closed: 'Clôture',
  reopened: 'Réouverture',
  archived: 'Archivage',
  unarchived: 'Sortie des archives',
  'backup.created': 'Sauvegarde',
  'backup.restored_as_copy': 'Restauration comme copie',
  'backup.salvaged': 'Récupération d’une base abîmée', // D-1403
  // Sauvegarde programmée (P8b) : le détail (dossier, rythme, fichier, cause de l'échec) est dans les données de l'événement.
  'backup.schedule_set': 'Sauvegarde programmée réglée',
  'backup.schedule_cleared': 'Sauvegarde programmée retirée',
  'backup.scheduled_created': 'Sauvegarde programmée',
  'backup.schedule_failed': 'Sauvegarde programmée en échec',
  'backup.pruned': 'Anciennes sauvegardes programmées retirées',
  // Audit du 21/12/2026 (RCD-09, FSE-11) : sauvegardes de sécurité d'avant mise à jour, les 3 plus récentes gardées.
  'backup.auto_pruned': 'Anciennes sauvegardes de sécurité retirées',
  'backup.auto_deleted': 'Sauvegarde de sécurité supprimée',
  // FDP-08 et FDP-09 (D-469) : recherche d'une personne exportée ; règle de conservation des projets clos, gels et rappels.
  'people.profile_filled': 'Profil à pourvoir confié à une personne',
  'people.removed': 'Personne retirée de la liste',
  'people.everything_exported': 'Export de tout ce qui concerne une personne',
  'retention.rule_set': 'Durée de conservation des projets clos réglée',
  'retention.rule_cleared': 'Durée de conservation des projets clos retirée',
  'retention.held': 'Projet gelé (conservation)',
  'retention.old_data_erased': 'Données personnelles anciennes effacées',
  'retention.released': 'Projet dégelé (conservation)',
  'retention.announced': 'Effacement à l’échéance annoncé',
  'retention.reminded': 'Effacement à l’échéance rappelé',
  // Dossier propre à un projet (D-485).
  'projectfolder.attached': 'Projet rangé dans son propre dossier',
  'projectfolder.brought_back': 'Projet ramené dans l’Espace de travail',
  'projectfolder.file_found': 'Fichier retrouvé dans le dossier du projet',
  'documents.copy_recreated': 'Fichier recréé dans le dossier du projet',
  // D-591 : classement des documents.
  'documents.shelf_created': 'Dossier de documents créé',
  'documents.shelf_renamed': 'Dossier de documents renommé',
  'documents.shelf_moved': 'Dossier de documents déplacé',
  'documents.shelf_removed': 'Dossier de documents supprimé',
  'documents.shelved': 'Document rangé',
  'projectfolder.relocated': 'Dossier du projet retrouvé',
  'projectfolder.recovered': 'Projet repris sans son dossier',
  'projectfolder.marker_restored': 'Fiche du dossier du projet remise',
  'data.exported': 'Export des données',
  // Mandat D-288, s36a1 : dossier complet d'un projet (événement d'espace ; forme, projet et nom du fichier dans les données).
  'dossier.exported': 'Export d’une archive de projet',
  lock_taken_over: 'Reprise de l’Espace de travail',
  // D-372 : pièce absente ou endommagée remplacée (« Fichiers à vérifier »), empreinte conforme.
  file_replaced: 'Pièce conservée remplacée',
  // F2 (DATA-R01) : pièce sans aucune copie déclarée perdue ; fichier de clé de l'espace réparé ou recréé (DATA-N15).
  file_declared_lost: 'Pièce conservée déclarée perdue',
  file_recovered: 'Pièce déclarée perdue retrouvée',
  key_file_repaired: 'Fichier de clé de l’Espace de travail réparé',
  key_file_recreated: 'Fichier de clé de l’Espace de travail recréé',
  manifest_rebuilt: 'Fichier d’identité de l’Espace de travail refait',
  // D-420 (DATA-N04) : fichiers que plus rien ne cite, mis de côté hors des sauvegardes (nombre et dossier dans les données).
  orphan_files_set_aside: 'Fichiers sans propriétaire mis de côté',
  // D-499 : écriture coupée sur un dossier partagé, que Project OS n'a pas pu remettre en ordre seul (fichiers dans le résumé).
  shared_write_left: 'Enregistrement coupé dans un dossier partagé',
  // D-461 : dossier des fichiers mis de côté vidé à la demande de la personne (nombre et taille dans les données).
  set_aside_emptied: 'Fichiers mis de côté supprimés',
  files_sealed: 'Anciens fichiers chiffrés',
  uncited_files_removed: 'Fichiers gardés sans usage supprimés',
  // Chiffrement de l'espace (D-315).
  encrypted: 'Chiffrement de l’Espace de travail',
  password_set: 'Mot de passe de l’Espace de travail choisi',
  password_changed: 'Mot de passe de l’Espace de travail changé',
  // D-396 (SEC-N09) : changement du mot de passe avec renouvellement de la clé des données ; reprise d'un renouvellement interrompu.
  key_remembered: 'Clé de l’Espace de travail gardée sur ce poste',
  key_forgotten: 'Clé de l’Espace de travail oubliée par ce poste',
  key_renewed: 'Mot de passe changé et clé de l’Espace de travail renouvelée',
  key_renewal_completed: 'Renouvellement de la clé de l’Espace de travail terminé',
  // D-485 : clé de secours à imprimer (repère de la feuille dans le résumé, jamais ses mots).
  recovery_key_created: 'Clé de secours créée',
  recovery_key_replaced: 'Clé de secours refaite',
  recovery_key_removed: 'Clé de secours retirée',
  recovery_key_used: 'Espace de travail ouvert avec la clé de secours',
  schema_rules_removed: 'Règles inconnues de la base retirées',
  recovery_key_restored: 'Clé de secours du fichier de clé refusée et remise',
  // Fournisseurs et connecteurs (demande M-1).
  tested: 'Test de connexion',
  // Vérification complète d'une connexion d'assistant sur le service réel (US-043, D-346).
  verified: 'Vérification complète',
  enabled: 'Activation',
  disabled: 'Désactivation',
  key_set: 'Clé enregistrée',
  key_cleared: 'Clé retirée',
  secret_set: 'Secret enregistré',
  auto_started: 'Avis automatiques activés',
  auto_stopped: 'Avis automatiques arrêtés',
  secret_cleared: 'Secret retiré',
  policy_set: 'Politique d’écriture',
  // Messagerie d'un projet (M) : message proposé comme objet, envoi accordé (MC26-COORD-6 ; le détail est dans le résumé).
  proposed: 'Message proposé',
  sent: 'Message envoyé',
  send_failed: 'Envoi de message en échec',
  // Conservation des enregistrements et transcriptions (demande M-6 (2) ; le détail est dans le résumé).
  applied: 'Application',
  applied_auto: 'Application automatique',
  auto_enabled: 'Application automatique activée',
  auto_disabled: 'Application automatique désactivée',
  auto_failed: 'Application automatique non faite',
  auto_announced: 'Effacement automatique annoncé',
  discarded: 'Non conservé',
  // Enregistrements : accords, notice, captures du micro, transcriptions (revue LM4-6 ; le détail est dans le résumé).
  recording_granted: 'Accord d’enregistrement donné',
  recording_refused: 'Enregistrement refusé',
  recording_withdrawn: 'Accord d’enregistrement retiré',
  notice_set: 'Notice modifiée',
  rule_set: 'Règle de conservation',
  send_granted: 'Envoi accordé',
  started: 'Capture démarrée',
  paused: 'Capture en pause',
  resumed: 'Capture reprise',
  aborted: 'Capture abandonnée',
  interrupted: 'Interruption',
  captured: 'Audio capté',
  captured_partial: 'Audio capté (partie conservée)',
  audio_dropped: 'Son supprimé après la transcription',
  audio_copied: 'Copie du son enregistrée',
  removed_by_hand: 'Enregistrement supprimé à la main',
  audio_kept: 'Son gardé après la transcription',
  open_failed: 'Traitement à l’ouverture non fait',
  failed: 'Échec',
  cancelled: 'Transcription annulée',
  measure_set: 'Mesure de la transcription réglée',
  actions_extracted: 'Actions extraites',
  // Partage des transcriptions : écart avec le point appliqué au rejeu reçu (demande M-17, MC38-M-1).
  gap: 'Écart avec le point',
  // Disque monté sans lettre autorisé ou retiré sur ce poste (D233-DISQUE-SANS-LETTRE) : propre au poste (`workspace.`, jamais dans la concordance).
  'workspace.mount_allowed': 'Disque monté sans lettre autorisé sur ce poste',
  'workspace.mount_forgotten': 'Autorisation d’un disque monté sans lettre retirée sur ce poste',
  // Durcissement NTFS des espaces sous Windows (CH-102, SEC-D-5) : droits posés, repli hors NTFS, échec.
  'security.acl.hardened': 'Droits NTFS durcis',
  'security.acl.unsupported': 'Droits NTFS non appliqués (volume sans ACL)',
  'security.acl.failed': 'Échec du durcissement des droits NTFS',
  // Codes locaux des comptes et politique du poste (CH-96, SEC-B-15 ; événements propres au poste).
  'access.account_code_set': 'Code local de compte défini ou changé',
  'access.account_code_cleared': 'Code local de compte retiré',
  'access.station_policy_set': 'Exigence de code à la sélection réglée',
  // Invitation à usage unique (UC-36, C5 ; événements propres au poste) : jamais la valeur de l'invitation.
  'access.invitation_issued': 'Invitation émise',
  'access.invitation_revoked': 'Invitation annulée',
  'access.invitation_locked': 'Invitation caduque',
  'access.account_claimed': 'Compte pris avec une invitation',
  // Clé de récupération d'un compte administrateur (UC-36, C6 ; événements du poste) : jamais la valeur de la clé.
  'access.recovery_key_created': 'Clé de récupération créée',
  'access.recovery_key_used': 'Clé de récupération utilisée',
  'access.recovery_key_replaced': 'Clé de récupération remplacée',
  'access.recovery_key_revoked': 'Clé de récupération révoquée',
  // Partage simple d'un projet (P1a) : l'attribution et le retrait des accès gardent leurs libellés d'origine.
  'access.owner_changed': 'Propriétaire du projet changé',
  // Modèles d'équipe de l'interface (chantier U, lot U3 ; REP-20261005-1415-U, U-13 (2)).
  'ui.template.published': 'Modèle d’équipe publié',
  'ui.template.retired': 'Modèle d’équipe retiré',
  // Texte non enregistré d'une autre personne, supprimé après confirmation (V-08, choix du propriétaire du 22/12/2026).
  'ui.unsaved_discarded': 'Texte non enregistré supprimé',
  // Colonnes du tableau Kanban (D1B) : le détail est dans le résumé (`data.summary`).
  'board.columnAdded': 'Colonne ajoutée',
  'board.columnsAdded': 'Colonnes ajoutées',
  'board.methodFollowed': 'Colonnes mises à jour avec la version de la méthode',
  'board.methodFollowUndone': 'Colonnes remises comme avant le changement de version',
  'board.columnRenamed': 'Colonne renommée',
  'board.columnMoved': 'Colonne déplacée',
  'board.columnRemoved': 'Colonne retirée',
  'board.cardPlaced': 'Carte placée',
  'board.displayChanged': 'Affichage des colonnes réglé',
  'board.displayReset': 'Colonnes de la méthode rétablies',
  // Limite de cartes d'une colonne (D2a) : l'ancienne et la nouvelle valeur sont dans le résumé (`data.summary`).
  'board.limitSet': 'Limite de cartes réglée',
  'board.limitCleared': 'Limite de cartes retirée',
  'board.doneChecked': 'Case « Terminé » cochée',
  'board.doneUnchecked': 'Case « Terminé » décochée',
  'board.cardArchived': 'Carte archivée du tableau',
  'board.cardRestored': 'Carte restaurée sur le tableau',
  'board.columnArchived': 'Colonne archivée',
  'board.columnRestored': 'Colonne restaurée',
  'board.cardMoved': 'Carte déplacée dans une autre colonne',
  'board.intakeSet': 'Colonne des cartes nouvelles choisie',
  'board.statusChoiceSet': 'Choix du tableau : le statut suit la colonne ou non',
  'board.columnSorted': 'Colonne triée',
  'board.columnCopied': 'Colonne copiée',
  'board.templateSaved': 'Modèle de carte enregistré',
  'board.templateArchived': 'Modèle de carte archivé',
  'board.templateRestored': 'Modèle de carte restauré',
  'board.columnLookSet': 'Présentation d’une colonne modifiée',
  'board.coverSet': 'Couverture de carte choisie',
  'board.coverCleared': 'Couverture de carte retirée',
  'board.viewSaved': 'Affichage du tableau enregistré',
  'board.viewRemoved': 'Affichage du tableau supprimé',
  'board.viewDefaultSet': 'Affichage d’ouverture du tableau choisi',
  // Étiquettes d'un projet (D2a) : le détail, avec l'ancienne et la nouvelle valeur, est dans le résumé (`data.summary`).
  'label.created': 'Étiquette créée',
  'label.updated': 'Étiquette modifiée',
  'label.removed': 'Étiquette retirée',
  'label.attached': 'Étiquette posée',
  'label.detached': 'Étiquette enlevée',
  // Commentaires d'une carte (D2B) : le texte d'avant et celui d'après sont dans le détail de l'événement (`changes`), le résumé n'en porte aucun.
  'comment.added': 'Commentaire ajouté',
  'comment.edited': 'Commentaire modifié',
  'comment.removed': 'Commentaire supprimé',
  'comment.settled': 'Commentaire réglé',
  'comment.reopened': 'Commentaire rouvert',
  // Circuit de visa d'un document (BAO-21, étape 3) : le visa, le motif et la cause d'un changement sont dans le détail de l'événement.
  'docReview.opened': 'Circuit de visa ouvert',
  'docReview.visaGiven': 'Visa posé',
  'docReview.visaChanged': 'Visa changé',
  'docReview.visaInscribed': 'Visa reçu inscrit',
  'docReview.reviewerRenamed': 'Relecteur renommé',
  'docReview.closed': 'Circuit de visa clos',
  'docReview.withdrawn': 'Circuit de visa retiré',
  // Boutons du Kanban (T11a) : le nom du bouton et les nombres sont dans le détail de l'événement, le résumé n'en porte aucun.
  'rules.created': 'Règle automatique créée',
  'rules.changed': 'Règle automatique modifiée',
  'rules.enabled': 'Règle automatique activée',
  'rules.disabled': 'Règle automatique désactivée',
  'rules.archived': 'Règle automatique archivée',
  'rules.restored': 'Règle automatique remise en service',
  'rules.fired': 'Une règle automatique a agi',
  'rules.skipped': 'Une règle automatique n’a pas pu agir',
  'rules.applied': 'Règle automatique appliquée',
  'rules.cap': 'Plafond de règles atteint',
  'rules.cap_set': 'Plafond des règles réglé',
  // Automatismes d'un projet (D-603) : le nom s'ajoute au libellé (`journalEventText`).
  'flows.saved': 'Automatisme réglé',
  'flows.enabled': 'Automatisme activé',
  'flows.disabled': 'Automatisme désactivé',
  'flows.removed': 'Automatisme supprimé',
  'flows.restored': 'Automatisme remis',
  'flows.fired': 'Un automatisme a agi',
  'flows.failed': 'Un automatisme n’a pas pu agir',
  // Lecture par l'application Claude ou ChatGPT du poste (D-740).
  'providers.reading_opened': 'Lecture par une application ouverte',
  'providers.reading_changed': 'Lecture par une application modifiée',
  'providers.reading_code': 'Nouveau code de lecture donné',
  'providers.reading_closed': 'Lecture par une application coupée',
  'forms.saved': 'Formulaire enregistré',
  'forms.removed': 'Formulaire supprimé',
  'forms.restored': 'Formulaire remis',
  'forms.exported': 'Formulaire enregistré pour être envoyé',
  'forms.answered': 'Réponse à un formulaire classée',
  'visits.notes_imported': 'Notes de visite importées',
  'sitelog.notes_imported': 'Journal de chantier rempli sur un téléphone',
  'guests.arrival_noted': 'Arrivée notée sur un téléphone',
  'flows.undone': 'Annulation de ce qu’un automatisme avait fait',
  'automation.button_added': 'Bouton ajouté',
  'automation.button_saved': 'Bouton modifié',
  'automation.button_archived': 'Bouton mis de côté',
  'automation.button_restored': 'Bouton remis en service',
  'automation.button_paused': 'Bouton mis en pause',
  'automation.button_resumed': 'Bouton remis en marche',
  'automation.project_paused': 'Automatismes mis en pause',
  'automation.project_resumed': 'Automatismes repris',
  'automation.run_started': 'Bouton utilisé',
  'automation.run_finished': 'Bilan du bouton',
  'automation.run_undone': 'Exécution annulée',
  'automation.due_set': 'Échéance qui se répète réglée',
  'automation.due_removed': 'Échéance qui se répète mise de côté',
  'automation.due_started': 'Échéance qui se répète : avance commencée',
  'automation.due_finished': 'Échéance avancée',
  'automation.due_undone': 'Avance de l’échéance annulée',
  'automation.repeat_added': 'Carte qui se répète ajoutée',
  'automation.repeat_saved': 'Carte qui se répète modifiée',
  'automation.repeat_archived': 'Carte qui se répète mise de côté',
  'automation.repeat_restored': 'Carte qui se répète remise en service',
  'automation.repeat_started': 'Carte qui se répète : création commencée',
  'automation.repeat_finished': 'Carte créée par une répétition',
  'automation.repeat_undone': 'Création annulée',
  // Listes à cocher d'une carte (T7a, T7b) : le texte de la case et le titre de la liste sont dans le détail de l'événement, le résumé n'en porte aucun.
  'checklist.added': 'Case ajoutée',
  'checklist.checked': 'Case cochée',
  'checklist.unchecked': 'Case décochée',
  'checklist.renamed': 'Case renommée',
  'checklist.removed': 'Case retirée',
  'checklist.moved': 'Case déplacée',
  'checklist.listAdded': 'Liste à cocher ajoutée',
  'checklist.listRenamed': 'Liste à cocher renommée',
  'checklist.listRemoved': 'Liste à cocher retirée',
  'checklist.listMoved': 'Liste à cocher déplacée',
  'checklist.detailsSet': 'Responsable ou échéance de case changé',
  'checklist.converted': 'Carte créée depuis une case',
  // Pièces jointes d'une carte (D2B) : le nom du fichier est dans le résumé, jamais un chemin du poste.
  'cardfile.added': 'Pièce jointe ajoutée',
  'cardfile.removed': 'Pièce jointe retirée',
  // Temps passés (BAO-4, D7).
  'timesheets.entries_set': 'Temps passés saisis',
  'timesheets.remaining_set': 'Reste à faire réestimé',
  'timesheets.person_erased': 'Temps d’une personne retirée effacés',
  // Validation des temps (BAO-4, relance D-264 R-c, demande R-c-D1 ; libellé ajouté par la coordination, D-266) : aucun état ni motif.
  'timesheets.review_set': 'Validation des temps : réglage changé',
  // Fichier du projet repris dans cet espace (F1A) : genre d'élément `project_file`.
  received: 'Fichier du projet reçu',
  // Dépôt du fichier du projet dans le dossier partagé (F2) : genre `project_file_out` ; le libellé du genre (`KIND_ACTION_LABELS`) a priorité.
  deposited: 'Projet enregistré dans le dossier partagé',
  deposit_unknown: 'Dépôt sans réponse du service',
  // Relais d'un projet (F3) : noms qui ne collisionnent avec aucun libellé plat (`updated`, `created`…).
  relay_given: 'Projet donné',
  relay_handed_back: 'Projet rendu',
  signer_recognized: 'Personne reconnue',
  signer_retired: 'Personne qui n’est plus reconnue',
  relay_reclaimed: 'Projet repris en main',
  relay_write_confirmed: 'Modification confirmée sur un projet donné',
  relay_extended: 'Date de fin du prêt changée',
  relay_taken_over: 'Projet repris sans l’accord de la personne qui le tenait',
  refreshed: 'Projet mis à jour depuis un fichier',
};

/**
 * Libellés propres à un genre d'élément, prioritaires sur `ACTION_LABELS` : les actions du partage des transcriptions
 * (`accepted`, `refused`, `set`, `stopped`…) ont ailleurs un autre sens (demande M-17). Clé : genre d'élément.
 */
export const KIND_ACTION_LABELS: Record<string, Record<string, string>> = {
  recording_share_authorization: { set: 'Autorisation de partage réglée' },
  recording_share_grant: { requested: 'Demande de partage', accepted: 'Demande de partage acceptée', refused: 'Demande refusée' },
  recording_share: {
    published: 'Transcription partagée',
    stopped: 'Partage arrêté',
    purged: 'Partage supprimé partout',
    consent_withdrawn: 'Partage arrêté (accord retiré)',
    retired: 'Copie échue retirée',
  },
  recording_share_gap: { gap: 'Écart avec le point', updated: 'Écart avec le point' },
  // Partage de projet par le dossier partagé (F2) : libellés distincts de « Fichier du projet reçu » (genre `project_file`, F1A).
  storage_file: { deposited: 'Document déposé' },
  m365_file: { deposited: 'Document déposé' },
  project_file_out: { deposited: 'Projet enregistré dans le dossier partagé' },
  // Relais d'un projet (F3) : `project_relay_out` est propre au poste ; `project_relay` voyage avec le projet.
  // Personnes reconnues (F1B) : propre au poste, sans projet.
  project_signer_out: { signer_recognized: 'Personne reconnue', signer_retired: 'Personne qui n’est plus reconnue' },
  // Équipe (D-533) : propre au poste ; ce que font les autres s'y inscrit à la réception (D-548).
  team: {
    create: 'Équipe créée',
    invite: 'Invitation dans l’équipe',
    invitation_cancel: 'Invitation annulée',
    invitation_end: 'Invitation terminée',
    join_receive: 'Demande d’entrée reçue',
    join_withdrawn: 'Demande d’entrée retirée par la personne invitée',
    member_accept: 'Demande d’entrée acceptée',
    member_refuse: 'Demande d’entrée refusée',
    join_ask: 'Demande d’entrée dans une équipe',
    join_words: 'Mots de contrôle reçus',
    join_refused: 'Entrée dans l’équipe refusée',
    join_cancel: 'Demande d’entrée abandonnée',
    close: 'Équipe fermée sur cet ordinateur',
    keep_out: 'Copie gardée hors de l’équipe',
    sheet_print: 'Feuille de secours de l’équipe imprimée',
    sheet_cancel: 'Feuille de secours de l’équipe annulée',
    sheet_use: 'Retour dans l’équipe commencé avec une feuille de secours',
    sheet_enter: 'Retour dans l’équipe avec une feuille de secours',
    join: 'Entrée dans l’équipe',
    device_renew: 'Ordinateur inscrit de nouveau dans l’équipe',
    admin_add: 'Administrateur de l’équipe nommé',
    suppliers_give: 'Droit « Fournisseurs » donné',
    suppliers_take: 'Droit « Fournisseurs » retiré',
    admin_remove: 'Administrateur de l’équipe démis',
    member_remove: 'Personne retirée de l’équipe',
    member_dispute: 'Retrait en attente d’un autre administrateur',
    device_remove: 'Ordinateur retiré de l’équipe',
    project_share: 'Projet partagé',
    project_unshare: 'Partage arrêté',
    access_give: 'Accès donné',
    access_owner: 'Responsable nommé',
    access_remove: 'Accès retiré',
    profile_create: 'Profil créé',
    profile_change: 'Profil changé',
    profile_remove: 'Profil supprimé',
    team_rename: 'Équipe renommée',
    member_rename: 'Personne de l’équipe renommée',
    device_rename: 'Ordinateur renommé',
  },
  project_relay_out: { relay_given: 'Projet donné', relay_handed_back: 'Projet rendu', relay_reclaimed: 'Projet repris en main', relay_extended: 'Date de fin du prêt changée', relay_write_confirmed: 'Modification confirmée sur un projet donné' },
  project_relay: { relay_taken_over: 'Projet repris sans l’accord de la personne qui le tenait' },
  profile: { 'profile.name_confirmed': 'Nom de session confirmé', 'profile.name_changed': 'Nom de session changé' },
};

/** Actions propres à un module (`meetings.agenda_added`) : libellé du module, le détail est dans le résumé. */
export const MODULE_ACTION_LABELS: Record<string, string> = {
  meetings: 'Réunion',
  backup: 'Sauvegarde',
  studio: 'Méthode',
  data: 'Données',
  documents: 'Document',
  risks: 'Risques',
  finance: 'Budget et charge',
  portfolio: 'Portefeuille',
  workcal: 'Jours de travail',
  imports: 'Import',
  extensions: 'Extension',
  access: 'Comptes et droits',
  providers: 'Services d’IA',
  sync: 'Point de synchronisation',
  recordings: 'Enregistrements',
  communications: 'Communication',
  checklist: 'Liste à cocher',
  board: 'Tableau',
  label: 'Étiquette',
  comment: 'Commentaire',
  cardfile: 'Pièce jointe',
  // BAO-5 (D3) et BAO-22 (D4).
  resources: 'Ressources',
  analysis: 'Analyse',
  // SONDAGES (D-258, intégration D-260) : actions `survey.*` du module des sondages.
  survey: 'Sondage',
  runsheet: 'Déroulé heure par heure',
  study: 'Étude du planning',
  // D-1513, D-1517 : ces familles s'affichaient par leur code.
  booking: 'Réservation',
  shared_thing: 'Matériel ou salle',
  supplier: 'Fournisseur',
  project_template: 'Modèle de projet',
  work_template: 'Modèle',
  docReview: 'Circuit de visa',
};

/** Action que cette version ne connaît pas (écrite par une version plus récente) : le Journal ne montre pas son code (D-1517). L'export l'a, dans sa colonne. */
export const UNKNOWN_ACTION_LABEL = 'Autre changement';

/**
 * Libellé d'une action au Journal : libellé propre au genre d'élément s'il existe, puis actions connues, sinon nom du
 * module (`meetings.agenda_added` → « Réunion »).
 */
export function journalActionText(action: string, entityKind?: string, changes?: readonly { field: string; after?: unknown }[]): string {
  // L'exigence de code a un seul nom d'action pour son retrait et sa remise : le changement « codeRequirement » les distingue.
  if (action === 'access.station_policy_set') {
    const after = changes?.find((c) => c.field === 'codeRequirement')?.after;
    if (after === 'retiré') return 'Exigence de code retirée sur ce poste';
    if (after === 'exigé') return 'Exigence de code remise sur ce poste';
  }
  return (entityKind ? KIND_ACTION_LABELS[entityKind]?.[action] : undefined) ?? ACTION_LABELS[action] ?? MODULE_ACTION_LABELS[action.split('.')[0]!] ?? UNKNOWN_ACTION_LABEL;
}

/** Nom de l'automatisme (D-603) que porte un événement `flows.*` ; `null` : sans nom, ou contenu effacé. */
export function flowNameOf(ev: { action: string; data: unknown }): string | null {
  const name = ev.action.startsWith('flows.') ? (ev.data as { Automatisme?: unknown } | null)?.Automatisme : null;
  return typeof name === 'string' && name.trim() ? name : null;
}

/** Action d'un événement au Journal ; un automatisme y est nommé : « Un automatisme a agi : « Relance » ». */
export function journalEventText(ev: { action: string; entityKind: string; changes: readonly { field: string; after?: unknown }[]; data: unknown }): string {
  const flow = flowNameOf(ev);
  return `${journalActionText(ev.action, ev.entityKind, ev.changes)}${flow ? ` : « ${flow} »` : ''}`;
}
