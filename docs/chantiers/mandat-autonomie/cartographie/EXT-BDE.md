# Cartographie de l'existant — EXT-BDE — Extension B (récupération après perte du poste, dossier documentaire partagé), D (arbitrages financiers dans les deux sens), E (avant-projet et passage au RUN), et situations 01, 02, 03, 06, 19, 20, 21, 22, 23, 26, 27, 28, 29, 30

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule, branche claude/mandat-autonomie-cp (tête c45633769). Aucun essai exécuté : les preuves citées sont des noms d'essais existants et des lignes de code lues (niveau L). Chantiers actifs du registre qui touchent ce domaine : SAV-FINALISATION (actif ; T-B détient RestoreBackupDialog.tsx et backup/index.ts, T-A/T-D la création chiffrée) ; SD (en pause, D-281/D-282 ; détient src/backend/modules/documents/** et src/renderer/features/documents/**) ; CF-FINALISATION (actif, E7-1 GLPI en pause) ; MANDAT-AUTONOMIE détient NewProjectWizard.tsx pour L1-B (chevauchement à annoncer si EXT-E4 y touche). Chantiers des écrans d'entrée D et E clos (BAO-8, BAO-14, BAO-15, BAO-17, BAO-22). Les trois points les plus forts : (1) EXT-B2, avec le partage indisponible, la restauration est refusée en entier : aucune donnée de projet n'est récupérable (archive.ts:775, index.ts:400), à faire arbitrer ; (2) EXT-D2, une économie approuvée n'a aucun parcours ni aucune trace, alors que la hausse est complète ; (3) EXT-E1/E2, il n'y a aucun état ni registre avant projet : un projet n'est que actif, clos ou archivé, et le changement de méthode n'est permis que vers une copie dérivée. Le parcours configurable reste donc à démontrer et doit éviter de réintroduire Expression_Besoin. Anomalies : EXT-B6 (guide 02 muet sur le dossier partagé à la restauration) et S23 (PV favorable non bloqué par une réserve bloquante). Questions au propriétaire : EXT-B2, EXT-B3, EXT-D2, EXT-D4 (à concilier avec D-274), EXT-E1, S20, S29, S30. Branches non intégrées vues : origin/claude/cf-fin-t4 (note GLPI, arrêt), cf-fin-e7-0/t6/t7, sav-fin-c0/ta/tb/tc (SyncedFolderNotice déjà présent dans l'arbre). Aucune branche « demande », « opportunité » ou « RUN » trouvée.

## EXT-B1 — Après restauration sur un poste neuf (dossier partagé réglé), savoir quelles données projet sont restaurées, quelles pièces dépendent du partage et lesquelles manquent réellement

- **Source** : Extension B — diagnostic
- **Point d'entrée** : Sauvegarde et restauration > Restaurer une sauvegarde… (RestoreBackupDialog) ; Réglages > Dossier des documents (FolderSettings)
- **Existe** : partiel
- **Preuve** : src/backend/modules/backup/archive.ts:764-784 (compte des documents exclus, refus sans dossier réglé, contrôle « Clés étrangères… fichiers locaux » qui exclut les chemins partagés) ; src/backend/modules/backup/index.ts:400-403 (checkNewStationFolder ne contrôle que la joignabilité du dossier, RestoreResult sans compte des pièces) ; src/core/contracts/api/backup.ts:209 (sharedDocuments = un nombre) et 212-219 (RestoreResult sans diagnostic des pièces) ; src/renderer/features/backup/RestoreBackupDialog.tsx:19-47 et 111-208 ; le décompte « missing » n'existe qu'au changement de dossier : src/core/contracts/api/documents.ts:639, src/backend/modules/documents/folder.ts:731-734 et 908-947 ; essais tests/integration/backup-dossier-documents.test.ts (« réussit sans les documents, le dit… », « rend le nombre de documents rangés dans le dossier partagé »), tests/integration/documents-dossier-poste-neuf.test.ts, tests/e2e/documents-dossier-poste-neuf.spec.ts
- **Sortie externe** : aucune (mais le chef de projet doit vérifier lui-même le partage dans l'explorateur de fichiers pour savoir ce qui manque)
- **Nature** : option nouvelle
- **Décisions** : D-33 (dossier des documents réglé à l'accueil et à la restauration sur poste neuf), D-44 (refus de la restauration en copie maintenu)
- **Chantiers** : SAV-FINALISATION (actif ; T-B détient RestoreBackupDialog.tsx et backup/index.ts) ; SD (en pause, D-281/D-282 ; détient src/backend/modules/documents/** dont folder.ts)
- **Dépendance de recette** : poste vierge, dossier partagé réseau réel (lecteur mappé ou UNC) ; Windows pour la recette finale
- **Tranche minimale** : Ajouter au résultat de backup.restore (et à l'inspection quand un dossier est proposé) un diagnostic en trois classes calculé après l'extraction : données de l'espace restaurées (résumé existant), pièces rangées dans le partage et présentes (empreinte vérifiée en réutilisant la logique `present()` de folder.ts), pièces attendues mais manquantes ou altérées (liste bornée avec document, version, projet). Affichage dans RestoreBackupDialog après réussite ; essai d'intégration avec un fichier retiré du partage. Ajout seul au contrat backup.ts (coordination).
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/backup.ts`, `src/backend/modules/backup/index.ts`, `src/backend/modules/backup/archive.ts`, `src/backend/modules/documents/folder.ts`, `src/renderer/features/backup/RestoreBackupDialog.tsx`, `tests/integration/backup-dossier-documents.test.ts`

## EXT-B2 — Restaurer les données du projet sur un poste vierge alors que le dossier partagé est indisponible, puis rattacher les pièces quand le partage revient

- **Source** : Extension B — reprise avec partage indisponible
- **Point d'entrée** : Restaurer une sauvegarde… (champ « Dossier des documents partagé de l'entreprise »)
- **Existe** : non
- **Preuve** : src/backend/modules/backup/archive.ts:775-781 (refus total si aucun dossier réglé) ; src/backend/modules/backup/index.ts:400 (checkNewStationFolder refuse un dossier injoignable avant toute restauration) ; essai tests/integration/documents-dossier-poste-neuf.test.ts « refuse un dossier inaccessible, relatif ou situé dans l'espace restauré : rien créé » ; RestoreBackupDialog.tsx:79 (« Sans lui, la sauvegarde ne peut pas être restaurée sur ce poste »)
- **Sortie externe** : aucune ; le chef de projet est bloqué tant que le partage n'est pas rétabli (aucune donnée projet accessible)
- **Nature** : besoin à confirmer
- **Décisions** : D-33 (aucun poste ne doit rester dans l'impasse), D-44 (garder le refus de la restauration en copie)
- **Chantiers** : SAV-FINALISATION (actif, RestoreBackupDialog.tsx, backup/index.ts) ; SD (en pause, documents/folder.ts)
- **Dépendance de recette** : poste vierge, partage réseau réel rendu indisponible puis rétabli ; Windows
- **Tranche minimale** : Mode dégradé explicite « Restaurer sans le dossier partagé » : restauration à l'identique autorisée avec réglage du dossier différé ; les pièces sont annoncées introuvables (message existant whereMissing) jusqu'au réglage ; au réglage, le diagnostic EXT-B1 est rejoué. Essai d'intégration partage absent puis présent.
- **Taille** : M
- **Fichiers** : `src/backend/modules/backup/archive.ts`, `src/backend/modules/backup/index.ts`, `src/backend/workspace/station-folder.ts`, `src/renderer/features/backup/RestoreBackupDialog.tsx`, `tests/integration/documents-dossier-poste-neuf.test.ts`
- **Question** : Quand le dossier partagé est indisponible, faut-il permettre de restaurer quand même les données du projet (pièces signalées « introuvables » jusqu'au retour du partage), ou garder le refus actuel ?

## EXT-B3 — Produire une sauvegarde qui contient aussi les pièces du dossier partagé, restaurable seule après perte du poste et du partage

- **Source** : Extension B — archive autonome
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : src/backend/modules/backup/archive.ts:269-270 (sharedDocumentsMessage : « à sauvegarder avec ce dossier ») et 383 ; src/core/contracts/api/documents.ts:630-631 (notInBackups) ; docs/guide/02-espace-sauvegarde.md:131-134 ; aucune option includeShared dans src/core/contracts/api/backup.ts (recherche faite)
- **Sortie externe** : sauvegarde du partage par l'outil de l'organisation (hors Project OS)
- **Nature** : option nouvelle
- **Décisions** : D-33, D-44 ; décisions P4B (exclusion du dossier partagé de la sauvegarde)
- **Chantiers** : SAV-FINALISATION (actif ; T-A/T-D détiennent la création chiffrée et backup.create)
- **Dépendance de recette** : partage réseau réel, droits de lecture sur tout le partage, volume réel ; Windows
- **Tranche minimale** : Option « Inclure les pièces du dossier partagé » dans backup.create (lecture seule du partage, empreintes vérifiées), restauration qui les recopie dans le dossier choisi sans rien écraser (règle du changement de dossier D234 réutilisée). À arbitrer avant code (politique de stockage, droits, taille).
- **Taille** : L
- **Fichiers** : `src/core/contracts/api/backup.ts`, `src/backend/modules/backup/archive.ts`, `src/backend/modules/backup/index.ts`, `src/renderer/features/backup/BackupPage.tsx`, `src/renderer/features/backup/RestoreBackupDialog.tsx`
- **Question** : La politique de stockage de la DSI permet-elle qu'une sauvegarde de poste emporte une copie des pièces du dossier partagé (archive autonome), ou la sauvegarde du partage reste-t-elle la seule source de vérité ?

## EXT-B4 — Restaurer l'espace et le partage à un même point cohérent (sauvegarde de l'espace + sauvegarde du partage)

- **Source** : Extension B — restauration coordonnée
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : aucun lien entre la sauvegarde d'espace et une sauvegarde du partage : recherche sur includeShared, documentsFolder dans src/core/contracts/api/backup.ts:58-70 (seul documentsFolderPath, chemin du poste)
- **Sortie externe** : outil de sauvegarde du partage (serveur de fichiers de l'organisation)
- **Nature** : besoin à confirmer
- **Décisions** : D-33, D-44
- **Chantiers** : SAV-FINALISATION (actif)
- **Dépendance de recette** : serveur de fichiers réel et sa politique de sauvegarde ; compte administrateur du partage
- **Tranche minimale** : Étude seulement : inscrire dans le manifeste la liste des pièces partagées (chemin, empreinte, version) pour qu'un diagnostic EXT-B1 dise, après restauration du partage par la DSI, quelles versions manquent ou diffèrent. Aucune écriture dans le partage.
- **Taille** : M
- **Fichiers** : `src/backend/modules/backup/archive.ts`, `docs/guide/02-espace-sauvegarde.md`

## EXT-B5 — Après restauration, ouvrir le contenu d'un PV visé dans Project OS et vérifier sa version et son historique de visa

- **Source** : Extension B — recette PV visé
- **Point d'entrée** : Projet > Documents > fiche du document > voir la version (documents.viewVersion / previewPdf) ; circuit de visa (docReviews)
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/documents.ts:1028, 1035, 1263, 1349-1354 (previewPdf, viewVersion, previewFile) ; src/backend/modules/documents/service.ts:1076 et 4363 (message « introuvable dans le dossier des documents, qui est injoignable ») ; src/backend/modules/documents/folder.ts:135-138 ; src/core/contracts/api/docReviews.ts:2-14 (visa sur une version numérotée) ; aucun essai qui enchaîne restauration sur poste vierge → ouverture du contenu d'un PV visé (recherche dans tests/e2e : w3-4-a-sauvegarde-restauration.spec.ts, documents-dossier-poste-neuf.spec.ts ne l'ouvrent pas)
- **Sortie externe** : aucune si la conversion interne fonctionne ; LibreOffice requis pour la conversion PDF d'un DOCX selon le poste
- **Nature** : déjà couvert
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE (recette) ; SD (en pause) pour documents/**
- **Dépendance de recette** : poste vierge, partage disponible puis indisponible ; LibreOffice ou convertisseur selon le format ; Windows
- **Tranche minimale** : Essai e2e seul : PV généré, visé (circuit), sauvegarde, restauration dans un autre dossier avec le partage, ouverture de la version visée (contenu lu, numéro de version, visa et Journal) ; puis partage retiré : message « introuvable… injoignable ».
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-extb-pv-vise-restaure.spec.ts`

## EXT-B6 — Lire dans le guide comment restaurer un espace dont les documents sont dans le dossier partagé

- **Source** : Extension B — guide 02
- **Point d'entrée** : docs/guide/02-espace-sauvegarde.md § Restaurer
- **Existe** : partiel
- **Preuve** : docs/guide/02-espace-sauvegarde.md:147-162 (section Restaurer muette sur le dossier partagé et sur le refus de la copie) alors que RestoreBackupDialog.tsx:26-27, 76-79 et archive.ts:949-950 imposent ce réglage ; seule mention : 02:131-134 (sauvegarde)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-33, D-44
- **Chantiers** : SAV-FINALISATION (actif, guide 02 dans sa zone de tranches)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter au § Restaurer du guide 02 le champ « Dossier des documents partagé », le refus de la copie et la conduite si le partage est injoignable (avec la capture existante).
- **Taille** : S
- **Fichiers** : `docs/guide/02-espace-sauvegarde.md`

## EXT-D1 — Reporter au budget une demande de changement approuvée à impact positif (ligne + enveloppe)

- **Source** : Extension D — hausse approuvée
- **Point d'entrée** : Projet > Impacts et fins réelles > Report au budget (BudgetReportSection)
- **Existe** : oui
- **Preuve** : src/core/changes/report-budget.ts:25-33 et 92-101 ; src/renderer/features/changes/BudgetReportSection.tsx:43-56 ; docs/guide/05-phases-jalons.md:287-322 ; essais tests/unit/changements-report-budget.test.ts, tests/integration/changements-report-budget.test.ts, tests/unit-web/changements-report-budget.test.ts, tests/e2e/changements-report-budget.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-274 (14) (l'enveloppe monte aussi), D-265, D-267
- **Chantiers** : aucun (BAO-15 clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rien à construire ; vérifier par le point d'entrée dans la recette EXT-D5.
- **Taille** : —

## EXT-D2 — Pour une économie approuvée, choisir son effet réel : libération de crédits, réaffectation vers une autre ligne, ou économie à constater plus tard, avec trace et annulation

- **Source** : Extension D — avenant d'économie
- **Point d'entrée** : Projet > Impacts et fins réelles > Report au budget (l'économie y est seulement montrée)
- **Existe** : non
- **Preuve** : src/core/changes/report-budget.ts:3-4 et 31 (status 'negative' : jamais reporté) ; src/renderer/features/changes/BudgetReportSection.tsx:43 et 56 (« Impact sur le coût négatif (économie) : montré, jamais reporté. ») ; essai tests/e2e/changements-report-budget.spec.ts:78 qui fige ce refus ; docs/guide/05-phases-jalons.md:258-259 et 296
- **Sortie externe** : aucune ; aujourd'hui modification manuelle d'une ligne ou de l'enveloppe sur la fiche, sans trace reliée à la décision (ressaisie)
- **Nature** : option nouvelle
- **Décisions** : D-274 (14) (report = ligne + enveloppe, annulable) ; D-265 (aucune date inventée)
- **Chantiers** : aucun actif (BAO-15 clos) ; MANDAT-AUTONOMIE à inscrire
- **Dépendance de recette** : aucune
- **Tranche minimale** : Étendre report-budget.ts d'un « report d'économie » à trois effets : (a) libération = baisse de l'enveloppe du montant (jamais d'une ligne vers le négatif), (b) réaffectation = baisse du prévu d'une ligne source choisie et hausse d'une ligne cible (ou ligne nouvelle), (c) à constater = trace seule sur la demande, sans montant ; chaque effet posé avec le lien de trace existant (loadReportedLinks) et le même « Annuler ». Garde : aucun montant négatif écrit, aucun « encaissement ».
- **Taille** : M
- **Fichiers** : `src/core/changes/report-budget.ts`, `src/renderer/features/changes/BudgetReportSection.tsx`, `src/renderer/features/changes/load.ts`, `tests/unit/changements-report-budget.test.ts`, `tests/integration/changements-report-budget.test.ts`, `tests/e2e/changements-report-budget.spec.ts`, `docs/guide/05-phases-jalons.md`
- **Question** : Pour une économie approuvée, les trois effets proposés (libérer les crédits en baissant l'enveloppe, réaffecter vers une autre ligne, constater plus tard sans toucher aux montants) conviennent-ils, et la libération doit-elle baisser l'enveloppe du projet ?

## EXT-D3 — Une baisse du prévisionnel ne crée jamais une recette ni un montant négatif

- **Source** : Extension D — pas d'encaissement fictif
- **Point d'entrée** : Onglet Budget ; Report au budget
- **Existe** : oui
- **Preuve** : src/core/changes/report-budget.ts:31 (négatif refusé) et 95 (enveloppe : rien si montant ≤ 0) ; src/core/methods/library/etapes-2.2.0.ts:246-247 (montant_prevu et montant_engage min 0) ; src/core/finance/budget-outlook.ts:87, 529-530 (restes ramenés à 0) ; essai tests/unit/changements-report-budget.test.ts « impact nul ou négatif : rien, enveloppe comprise »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-274 (14)
- **Chantiers** : aucun
- **Dépendance de recette** : aucune
- **Tranche minimale** : Conserver comme garde de non-régression de EXT-D2 (essai : économie libérée → aucun montant négatif, aucune ligne de recette).
- **Taille** : —

## EXT-D4 — Rapprocher, sur demande et avec trace, les hypothèses chiffrées du dossier d'opportunité, le budget approuvé et le réalisé

- **Source** : Extension D — rapprochement opportunité/budget/réalisé
- **Point d'entrée** : Projet > Analyses > Dossier d'opportunité (OpportunityContent)
- **Existe** : non
- **Preuve** : src/renderer/features/analyses/OpportunityContent.tsx:1-7 (« Aucune reprise du budget (D-274) : aucun appel finance.* ») ; essai tests/integration/bao22-dossier-pdf.test.ts « se crée vide puis se modifie ; aucun appel finance.* » ; docs/guide/06-risques-budget.md:1096 (montants tapés) ; références de base avec budget : src/core/contracts/api/core.ts:149-160
- **Sortie externe** : tableur tenu à part pour comparer ROI prévu et budget réel (ressaisie)
- **Nature** : option nouvelle
- **Décisions** : D-274 (lecture de la coordination : « dossier d'opportunité : aucune reprise du budget (montants tapés, rien d'un budget non lu ne sort) ») — à concilier : le rapprochement doit rester facultatif, explicite et réservé à qui lit le budget
- **Chantiers** : aucun actif (BAO-22 clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Section facultative « Rapprochement » du dossier : bouton « Rapprocher du budget » visible seulement si finance.budget est permis (callIfAllowed) ; affiche côte à côte hypothèses tapées (investissement, coûts annuels), prévu/enveloppe approuvés et réalisé/payé, puis « Figer le rapprochement » qui enregistre dans les données du dossier les valeurs, la date et l'auteur ; les montants tapés ne sont jamais remplacés.
- **Taille** : M
- **Fichiers** : `src/renderer/features/analyses/OpportunityContent.tsx`, `src/core/analyses/opportunity.ts`, `src/core/analyses/opportunity-print.ts`, `tests/integration/bao22-dossier-pdf.test.ts`, `docs/guide/06-risques-budget.md`
- **Question** : D-274 interdit toute reprise automatique du budget dans le dossier d'opportunité : acceptez-vous un rapprochement déclenché à la main, réservé aux comptes qui lisent le budget, et figé avec sa date dans le dossier ?

## EXT-D5 — Appliquer une hausse puis une économie approuvées et retrouver montants initiaux, révisés, réalisés et les deux décisions qui expliquent les écarts

- **Source** : Extension D — recette
- **Point d'entrée** : Impacts et fins réelles ; Budget ; références (Prendre une référence / comparaison)
- **Existe** : partiel
- **Preuve** : références avec budget : src/core/contracts/api/core.ts:149-160 et src/core/contracts/entities.ts:601-613 (BaselineBudgetSnapshot, BaselineBudgetChange) ; registre UC19.cout-references ; trace du report de la hausse : BudgetReportSection.tsx:50, 129, 226 ; l'économie n'a aucune trace (EXT-D2)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-274 (14)
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après EXT-D2 : essai e2e de la recette (référence initiale, hausse reportée, économie libérée, réalisé saisi) et, dans Impacts et fins réelles, une ligne par demande approuvée avec l'effet budgétaire posé et le lien vers la ligne ou l'enveloppe.
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-extd-arbitrages.spec.ts`, `src/renderer/features/changes/BudgetReportSection.tsx`

## S19 — Distinguer budget, engagé, facturé, payé et prévision avec source et date ; réconcilier une économie et une dépense sans double comptage

- **Source** : Situation 19 — budget et prévision à terminaison
- **Point d'entrée** : Projet > Budget (prévision, dépassements, années, pièces liées)
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/finance.ts:152-193 (forecast, forecastEntered, paidOverrun, forecastVariance), 227-263 (pièces datées, paidDate, sources par ligne) ; docs/guide/06-risques-budget.md:100-388 et 1018-1027 (raccord au budget, « dont payé ») ; essais tests/e2e/bao8-budget-complet.spec.ts, tests/integration/bao10-raccord-budget.test.ts ; l'économie n'est pas réconciliable (EXT-D2)
- **Sortie externe** : système financier de l'organisation pour le payé réel (interface à qualifier)
- **Nature** : option nouvelle
- **Décisions** : D-269, D-271, D-274
- **Chantiers** : aucun actif (BAO-8 clos)
- **Dépendance de recette** : export réel du système financier si rapprochement automatique ; sinon aucune
- **Tranche minimale** : Couvert par EXT-D2 + essai d'intégration « devis augmenté, commande engagée, économie libérée » vérifiant totaux sans double comptage.
- **Taille** : S
- **Fichiers** : `tests/integration/mandat-s19-budget.test.ts`

## S20 — Relier contrat, avenant, commande, réception partielle, facture et réserve ; alerter avant l'expiration du préavis ; retrouver l'arbitrage

- **Source** : Situation 20 — contrats, achats et échéances
- **Point d'entrée** : Projet > Marchés et achats ; centre Rappels ; RAID (décisions)
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/procurement.ts:41-52, 107-112, 155-163 (préavis, avenants) ; docs/guide/06-risques-budget.md:941-1036 (alertes, préavis dans les rappels, raccord au budget) ; cycle d'achat avec état « Réceptionnée » : src/core/methods/library/etapes-2.2.0.ts:405-418 (réception tout ou rien, pas de quantité reçue) ; réserve d'exemple sans lien marché : src/core/quality/insert.ts:153-159
- **Sortie externe** : aucune pour le suivi ; portail fournisseur ou courriel pour la notification du préavis
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Exemple Studio complété : type « Réception » (quantité ou part reçue, date, commande liée, réserve liée) et champ « Marché » sur la réserve d'exemple ; l'encart du marché compte les réceptions partielles. Pas de nouveau module.
- **Taille** : M
- **Fichiers** : `src/core/procurement/`, `src/core/quality/insert.ts`, `docs/guide/06-risques-budget.md`
- **Question** : Une réception partielle doit-elle être suivie en quantité (ou part) reçue par commande, ou un état « partiellement reçue » suffit-il ?

## S21 — Simuler deux options d'une demande urgente (coût, délai, sécurité, formation), identifier le décideur, enregistrer l'accord ou le refus puis mettre à jour budget et planning seulement après décision

- **Source** : Situation 21 — changement de périmètre
- **Point d'entrée** : Projet > Impacts et fins réelles (aperçus de report planning et budget) ; transition « Approuver » de la demande
- **Existe** : partiel
- **Preuve** : docs/guide/05-phases-jalons.md:252-322 (impacts délai/coût, aperçu sans écriture, report seulement après approbation) ; essais tests/e2e/changements-report-planning.spec.ts, tests/e2e/changements-report-budget.spec.ts ; seuls deux impacts chiffrés (délai, coût) sont réglables ; aucune comparaison de deux options côte à côte
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-274 (14)
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : « Comparer des options » : choisir deux demandes du projet marquées comme variantes et afficher leurs deux aperçus (planning et budget, déjà calculés sans écriture) côte à côte avec le rôle approbateur de la transition ; les impacts sécurité et formation restent des champs de la méthode.
- **Taille** : M
- **Fichiers** : `src/renderer/features/changes/`, `src/core/changes/report-budget.ts`, `src/core/changes/impacts.ts`

## S22 — Convertir un risque réalisé en problème en gardant historique et mesures, notifier le sponsor, suivre l'action et la retrouver au point d'avancement suivant

- **Source** : Situation 22 — risques, problèmes et escalade
- **Point d'entrée** : Projet > RAID ; Risques ; Rappels ; Tableau de bord (météo et points d'avancement)
- **Existe** : partiel
- **Preuve** : docs/guide/06-risques-budget.md:35-99 (RAID, problèmes cochés au Studio, revues, décisions avec réunion) ; src/core/contracts/api/risks.ts (seuls risks.config, risks.register, risks.validateConfig : aucune conversion) ; recherche « convert », « en problème », « escalad » sans résultat
- **Sortie externe** : courriel au sponsor hors projet si la notification n'est pas faite par le module communications
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune (notification réelle : messagerie cible)
- **Tranche minimale** : Bouton RAID « Le risque s'est réalisé » : crée un problème (type coché au Studio) relié au risque par un lien `relates`, reprend titre et mesures, passe le risque à l'état terminé choisi, une seule action annulable ; la suite (action, décision) utilise l'existant.
- **Taille** : S
- **Fichiers** : `src/renderer/features/raid/`, `src/core/raid/`

## S23 — Relier exigence, campagne, défaut, réserve, correction et verdict ; empêcher un PV favorable quand la règle de blocage de la méthode s'applique

- **Source** : Situation 23 — qualité, tests et réserves
- **Point d'entrée** : Projet > Recette (campagnes, matrice de traçabilité, Procès-verbal)
- **Existe** : partiel
- **Preuve** : src/core/quality/traceability.ts:1-40 ; src/renderer/features/quality/TraceabilityMatrix.tsx ; réserve « Bloquante » : src/core/quality/insert.ts:155 ; prérequis de jalon all_items : src/core/contracts/method.ts:359-383 ; docs/guide/05-phases-jalons.md:203-249 (la décision du PV est saisie librement dans la fenêtre) ; essais tests/e2e/bao14-recette.spec.ts, tests/integration/bao14-proces-verbal.test.ts, tests/unit/bao14-matrice.test.ts
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : aucune
- **Chantiers** : aucun actif (BAO-14 clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans la fenêtre du Procès-verbal : si la campagne a une réserve à l'état bloquant (ou un prérequis de jalon non satisfait déclaré par la méthode), refuser une décision « favorable » et le dire ; le jalon reste contrôlé par les prérequis existants. Essai d'intégration contre-test en échec.
- **Taille** : S
- **Fichiers** : `src/renderer/features/quality/RecetteTab.tsx`, `src/core/quality/proces-verbal.ts`, `tests/integration/bao14-proces-verbal.test.ts`

## EXT-E1 — Recevoir la demande d'une direction, la qualifier, la chiffrer, la soumettre à arbitrage et la transformer en projet en conservant demandeur, pièces, arbitrage et historique

- **Source** : Extension E — avant-projet
- **Point d'entrée** : aucun parcours dédié ; Nouveau projet (NewProjectWizard) + Analyses > Dossier d'opportunité + Portefeuille > Priorités
- **Existe** : partiel
- **Preuve** : statuts de projet seulement active/closed/archived : src/core/contracts/entities.ts:142 ; dossier d'opportunité par projet : src/renderer/features/analyses/OpportunityContent.tsx:1-7 ; priorités sur projets actifs : src/renderer/features/portfolio/priorities/PrioritiesPanel.tsx:1-8, docs/guide/07-portefeuille.md:141-176 ; changement de méthode limité aux copies dérivées : docs/guide/03-methodes-studio.md:555-567, src/core/contracts/api/core.ts:392-399 ; aucune méthode « Demande » fournie (recherche « demande de projet », « fiche demande », « avant-projet » sans résultat dans src/core/methods)
- **Sortie externe** : courriel ou formulaire de la direction hors Project OS ; tableur de suivi des demandes
- **Nature** : besoin à confirmer
- **Décisions** : D-274 (dossier d'opportunité sans reprise du budget) ; consigne CLAUDE.md : ne pas réintroduire Expression_Besoin
- **Chantiers** : aucun actif (BAO-17, BAO-22 clos)
- **Dépendance de recette** : aucune pour le parcours local ; messagerie cible pour l'entrée par courriel
- **Tranche minimale** : Parcours configurable sans nouveau statut : méthode fournie « Demande de projet » (étapes Qualification, Chiffrage, Arbitrage ; champs demandeur, direction, pièces ; dossier d'opportunité attendu ; jalon d'arbitrage) et méthode de réalisation dérivée de cette méthode pour que « Passer à… » garde éléments, pièces et historique ; filtre « Demandes » dans la liste des projets et le portefeuille. Essai e2e de bout en bout.
- **Taille** : L
- **Fichiers** : `src/core/methods/library/`, `src/renderer/features/projects/NewProjectWizard.tsx`, `src/renderer/features/portfolio/priorities/PrioritiesPanel.tsx`, `docs/guide/03-methodes-studio.md`, `docs/guide/07-portefeuille.md`
- **Question** : Une demande avant projet doit-elle être un projet dans un état « Demande » (qui ne compte pas dans les projets actifs du portefeuille), ou un registre de demandes distinct au niveau du portefeuille, transformé en projet au moment de l'accord ?

## EXT-E2 — Retrouver une demande refusée ou différée (motif, date de réexamen) sans qu'elle soit un projet actif

- **Source** : Extension E — demande refusée ou différée
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : src/core/contracts/entities.ts:142 (aucun état refusé/différé) ; clôture seulement approved/approved_with_reserves/derogation : src/core/contracts/api/core.ts:422-428 ; recherche des projets clos et archivés : tests/integration/t10-recherche-archives.test.ts
- **Sortie externe** : tableur ou courriel pour garder la trace des refus
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dépend de la réponse à EXT-E1 : soit clôture d'une demande avec un genre « refusée » ou « différée » (motif, date de réexamen, rappel à la date), filtrée à part ; soit statut du registre de demandes.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/core.ts`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/ClosurePanel.tsx`

## EXT-E3 — À la mise en service, remettre au support le dossier RUN, les procédures et les réserves avec responsable et échéance, puis obtenir son accusé de réception

- **Source** : Extension E — passage au RUN
- **Point d'entrée** : Documents attendus d'étape ; Recette > Réserves ; circuit de visa d'un document
- **Existe** : partiel
- **Preuve** : bibliothèque de livrables sans dossier d'exploitation : src/core/documents/library-deliverables.ts:43-166 (note de cadrage, fiche projet, PV de recette, bilan) ; méthode Services : src/core/methods/library/services-2.2.0.ts:31-110 (mise en production, plan de retour) ; réserve d'exemple sans responsable ni échéance : src/core/quality/insert.ts:153-159 ; visa par le relecteur lui-même : src/core/contracts/api/docReviews.ts:2-14 ; recherche « accusé de réception » sans fonction
- **Sortie externe** : courriel au support et réponse hors projet pour l'accusé
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : espace d'équipe avec un compte support (deux postes) pour le visa d'accusé
- **Tranche minimale** : Modèle générique « Dossier d'exploitation (RUN) » ajouté à la bibliothèque et attendu à l'étape de mise en service des méthodes Services ; champs responsable et échéance ajoutés à la réserve d'exemple ; accusé de réception = circuit de visa ouvert sur la version remise, relecteur = compte du support.
- **Taille** : M
- **Fichiers** : `src/core/documents/library-deliverables.ts`, `src/core/methods/library/services-2.2.0.ts`, `src/core/quality/insert.ts`, `docs/guide/05-phases-jalons.md`

## EXT-E4 — En préparant un projet similaire, retrouver un enseignement du REX d'un projet clos

- **Source** : Extension E — REX réutilisé
- **Point d'entrée** : Recherche globale ; projets clôturés (filtre) ; type « Enseignement » de la méthode Cinq temps
- **Existe** : partiel
- **Preuve** : src/core/methods/library/cinq-temps-2.2.0.ts:130-136, 568, 604 (type Enseignement, prérequis de clôture, liste) ; src/core/documents/library-deliverables.ts:133-166 (bilan avec Enseignements) ; bilan obligatoire à la clôture : src/core/contracts/api/core.ts:420-428 ; recherche incluant archives : tests/integration/t10-recherche-archives.test.ts ; aucune proposition d'enseignements à la création d'un projet (NewProjectWizard)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE détient NewProjectWizard.tsx pour L1-B (chevauchement à annoncer)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Encart « Enseignements des projets de la même méthode » dans l'assistant de création ou la fiche d'un projet neuf : liste en lecture des éléments de type enseignement (usage déclaré) des projets clos ou archivés lisibles, avec lien vers la source.
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/NewProjectWizard.tsx`, `src/renderer/features/projects/`

## S01 — Rassembler message, demande et pièces (photo), détecter la relance en doublon, accuser réception et garder le fil quand la demande devient projet

- **Source** : Situation 01 — demande multicanal
- **Point d'entrée** : Connecteurs > Messagerie (lecture, propositions) ; Propositions
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/connectors.ts:389-391 (mailMessages lecture seule, mailPropose : un message proposé une seule fois) et 825-828 (MailProposalResult sans pièce) ; docs/guide/12-connecteurs-assistants.md:299-316 (simulé seulement ; seule pièce jointe gérée = CR publié en envoi) ; aucun formulaire entrant ni accusé de réception
- **Sortie externe** : messagerie (Outlook) pour lire la photo et répondre ; formulaire externe
- **Nature** : option nouvelle
- **Décisions** : D-08 (proposition validée par un humain), D-39
- **Chantiers** : CF-FINALISATION (actif ; connecteurs) 
- **Dépendance de recette** : messagerie cible réelle (IMAP ou Microsoft 365), compte réel
- **Tranche minimale** : Reprise des pièces jointes d'un message proposé (dans la limite de taille, empreinte) vers la proposition puis l'élément créé ; regroupement des messages d'un même fil (en-têtes de réponse) sur la même proposition ; réponse d'accusé par mailSend avec aperçu et accord.
- **Taille** : L
- **Fichiers** : `src/core/contracts/api/connectors.ts`, `src/backend/modules/connectors/`, `src/renderer/features/connectors/`

## S02 — Comparer trois demandes (valeur, obligations, coût, capacité) pour une même enveloppe, figer hypothèses, motif et date de réexamen de la demande différée, informer le demandeur

- **Source** : Situation 02 — opportunité et arbitrage
- **Point d'entrée** : Portefeuille > Priorités ; Portefeuille > Charge partagée ; Analyses > Dossier d'opportunité ; Communications
- **Existe** : partiel
- **Preuve** : docs/guide/07-portefeuille.md:141-176 (score aide, jamais décision ; projets actifs seulement) et 102-122 (charge partagée, onglet séparé) ; OpportunityContent.tsx:101-209 (ROI tapé) ; aucun gel d'arbitrage ni date de réexamen (recherche « réexamen », « différ »)
- **Sortie externe** : tableau de comparaison et courriel au demandeur hors Project OS
- **Nature** : option nouvelle
- **Décisions** : D-259 (priorisation), D-274
- **Chantiers** : aucun actif (BAO-17 clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : « Figer l'arbitrage » dans Priorités : instantané daté (scores, coût tapé, charge lue) avec décision par demande (retenue, différée avec date de réexamen et rappel, refusée) et motif ; message au demandeur préparé par le module Communications.
- **Taille** : M
- **Fichiers** : `src/renderer/features/portfolio/priorities/PrioritiesPanel.tsx`, `src/core/contracts/api/portfolio.ts`, `src/backend/modules/portfolio/`

## S03 — Relier version du besoin, exclusions, critères d'acceptation, arbitrage et tests ; retrouver la raison d'un refus et les livrables affectés

- **Source** : Situation 03 — périmètre et exigences
- **Point d'entrée** : Recette (exigences, matrice) ; Impacts et fins réelles (Éléments concernés) ; références
- **Existe** : partiel
- **Preuve** : src/core/quality/traceability.ts:1-40 (exigence → tests → anomalies/actions/réserves) ; docs/guide/05-phases-jalons.md:265-267 (Lier les éléments concernés) ; transitions de refus avec commentaire obligatoire (ex. cinq-temps-2.2.0.ts:398) ; références figent les éléments et leurs champs (core.ts:136-160)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : consigne Expression_Besoin retirée (contenu absorbé par la note de cadrage)
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucun code d'abord : essai e2e qui prend une référence, modifie une exigence par une demande refusée puis acceptée, et retrouve l'écart d'exigence dans la comparaison de références et le motif dans l'historique ; combler seulement ce qui échoue.
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-s03-exigences.spec.ts`

## S06 — Importer planning, courriels et trois versions d'un PV avec aperçu, rapprocher les références, signaler le conflit de version, annuler un lot, retrouver le PV retenu et son origine

- **Source** : Situation 06 — reprise d'un projet existant
- **Point d'entrée** : Projet > Imports (tableau, documents existants, Annuler ce lot)
- **Existe** : partiel
- **Preuve** : docs/guide/10-import.md:23-81 (aperçu, doublons signalés par référence puis titre, annulation de lot motivée, documents importés avec provenance) ; aucune lecture de courriels .eml/.msg (recherche dans src/core/imports et src/backend/modules/imports) ; documents importés un par un, sans regroupement en versions (documents.importVersion existe : src/core/contracts/api/documents.ts:944-962)
- **Sortie externe** : messagerie pour relire les courriels remis
- **Nature** : option nouvelle
- **Décisions** : D-284 (profil GLPI)
- **Chantiers** : SD (en pause ; documents/**) ; ODB-FINALISATION (actif, imports .odb, hors sujet)
- **Dépendance de recette** : fichiers réels remis par un collègue
- **Tranche minimale** : Dans « Importer des documents… » : regrouper les fichiers de même nom de base en versions d'un seul document (ordre par date, aperçu, conflit signalé quand deux versions ont la même date), enregistrées par documents.importVersion ; lecture .eml en pièce de provenance dans un second temps.
- **Taille** : M
- **Fichiers** : `src/backend/modules/documents/service.ts`, `src/renderer/features/imports/`, `docs/guide/10-import.md`

## S26 — Suivre prérequis, fenêtre, séquence, responsables, décision de retour arrière et communication ; reprendre sans refaire le dossier

- **Source** : Situation 26 — mise en production et repli
- **Point d'entrée** : Méthode Services : Changement, Mise en production ; RAID (décisions) ; Communications
- **Existe** : partiel
- **Preuve** : src/core/methods/library/services-2.2.0.ts:60-110 (plan de retour arrière, début, fin, vérifications, responsable) ; décisions RAID : docs/guide/06-risques-budget.md:87-99 ; historique des éléments
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Exemple Studio « Plan de bascule » : étapes ordonnées en sous-éléments de la mise en production (responsable, heure prévue, état), décision de retour arrière reliée ; essai e2e d'une bascule interrompue puis reprise.
- **Taille** : S
- **Fichiers** : `src/core/methods/library/services-2.2.0.ts`

## S27 — Suivre publics, supports, sessions de formation, présence et préparation ; un site non formé déclenche une action avec responsable et échéance

- **Source** : Situation 27 — conduite du changement
- **Point d'entrée** : Parties prenantes et plan de communication ; Réunions (présences) ; Sondages
- **Existe** : partiel
- **Preuve** : docs/guide/15-communications.md:140-253 (registre, RACI, plan de communication) ; docs/guide/09-reunions-enregistrements.md:108-115 (présences) ; aucun type « session de formation » ni règle d'écart dans les méthodes fournies (recherche)
- **Sortie externe** : tableur des sessions de formation
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Exemple Studio « Session de formation » (public, site, date, présents, supports) et règle « Si… alors… » qui propose une action quand un site du public n'a pas de session réalisée.
- **Taille** : S
- **Fichiers** : `src/core/methods/library/`, `docs/guide/05-phases-jalons.md`

## S28 — Relier dossier d'exploitation, contacts, ticket GLPI, propriétaire et date de revue ; suivre la réserve depuis Project OS

- **Source** : Situation 28 — transfert vers le support (GLPI)
- **Point d'entrée** : Imports > profil GLPI (CSV) ; Recette > Réserves
- **Existe** : partiel
- **Preuve** : docs/guide/10-import.md:14 (profil GLPI CSV, e2e imports-glpi.spec.ts, fichier fabriqué) ; lecture automatique GLPI non livrée : docs/chantiers/CF-FINALISATION.md:48-58 et 473-487 (E7-0/E7-1, en pause) ; branche origin/claude/cf-fin-t4 7c1bd9f9b (ouverture de session non exprimable par le moteur actuel) ; aucun descripteur glpi dans src/core/connectors/descriptors
- **Sortie externe** : GLPI (portail) pour lire le statut du ticket ; export CSV manuel
- **Nature** : option nouvelle
- **Décisions** : D-39, D-284, D-285, D-287
- **Chantiers** : CF-FINALISATION (actif ; E7-1 en pause, détient la lecture GLPI)
- **Dépendance de recette** : instance GLPI réelle et compte de lecture (version installée inconnue, D-284)
- **Tranche minimale** : Reprendre E7-1 (CF-FINALISATION) puis relier un ticket lu à une réserve par un champ référence externe ; en attendant, réimport CSV qui met à jour le statut sans doublon (rapprochement par numéro de ticket existant).
- **Taille** : L
- **Fichiers** : `src/core/connectors/descriptors/`, `src/core/imports/profiles.ts`, `src/core/quality/insert.ts`

## S29 — Distinguer suspension, arrêt, fusion et clôture ; figer les décisions, conserver les liens, transférer les restes ; tracer une réouverture (facture après clôture)

- **Source** : Situation 29 — suspension, abandon et clôture
- **Point d'entrée** : Fiche projet > panneau de clôture (Clôturer, Rouvrir, Archiver)
- **Existe** : partiel
- **Preuve** : src/core/contracts/entities.ts:142 (active, closed, archived) ; src/core/contracts/api/core.ts:422-429 (clôture approved/approved_with_reserves/derogation, réouverture motivée) ; docs/guide/05-phases-jalons.md:326-335 (projet clôturé en lecture seule) ; aucune opération de déplacement d'élément entre projets dans items.* (core.ts) ni de fusion
- **Sortie externe** : aucune ; une facture après clôture impose la réouverture du projet
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Genre de clôture élargi (« arrêté », « fusionné dans… » avec lien vers le projet cible) et état « suspendu » qui gèle les rappels sans lecture seule ; transfert des éléments ouverts par copie liée. À arbitrer d'abord.
- **Taille** : L
- **Fichiers** : `src/core/contracts/entities.ts`, `src/core/contracts/api/core.ts`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/ClosurePanel.tsx`
- **Question** : Faut-il un état « Suspendu » distinct de « Clôturé » (projet modifiable mais hors des rappels et du portefeuille actif), et une facture reçue après clôture peut-elle être saisie sans rouvrir le projet ?

## S30 — Trois mois après clôture, mesurer le gain réel (cible, référence, source, propriétaire, date) et réutiliser un enseignement approuvé dans une nouvelle version de méthode

- **Source** : Situation 30 — bénéfices et capitalisation
- **Point d'entrée** : Méthode Services : Engagement de service (cible, mesure) ; dossier d'opportunité (ROI tapé) ; Studio
- **Existe** : partiel
- **Preuve** : src/core/methods/library/services-2.2.0.ts:43-55 (indicateur, cible, mesure constatée) ; projet clos en lecture seule (guide 05:328-330) : une mesure après clôture exige une réouverture ; aucun lien enseignement → brouillon de méthode au Studio (recherche)
- **Sortie externe** : tableur de suivi des bénéfices après projet
- **Nature** : besoin à confirmer
- **Décisions** : aucune
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Mesure de bénéfice différée : type « Mesure de bénéfice » saisissable sur un projet clos sans le rouvrir (exception bornée, tracée) ; au Studio, « Reprendre un enseignement » cite l'enseignement source dans la note de version du brouillon.
- **Taille** : M
- **Fichiers** : `src/backend/modules/core/`, `src/renderer/features/studio/`, `src/core/methods/library/services-2.2.0.ts`
- **Question** : Une mesure de bénéfice peut-elle être saisie sur un projet clôturé sans le rouvrir (seule exception à la lecture seule, tracée au Journal) ?

