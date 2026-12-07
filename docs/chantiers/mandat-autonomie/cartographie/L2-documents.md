# Cartographie de l'existant — L2-documents — Lot 2, point 3 « Documents natifs », conditions transverses sur les fichiers (DOCX, XLSX, PPTX, PDF ; changement d'UC-26 ; comparaison des moteurs), situations 14 et 15

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule de /home/user/wt-mandat, branche claude/mandat-autonomie-cp, tête c45633769. Aucun fichier modifié, aucun build ni essai exécuté : les preuves citées sont du code lu, des noms d'essais et des chapitres du guide, pas des exécutions.

Écart central : Project OS sait générer (DOCX, ODT, XLSX, PPTX avec tableaux et listes reliées aux données), versionner, viser, comparer aux données et voir dans l'application. En revanche, toute modification du contenu passe par l'éditeur du poste. Le référentiel le dit encore : UC-26 dans USE_CASES.md:49, D-14 dans DECISIONS.md:22. D-288 renverse ce choix, mais aucune décision ne l'amende formellement (entrée T-UC26).

Tranche à faire en premier : L2.3-e, de taille L. C'est un éditeur natif du sous-ensemble DOCX que produit wordml-build, ce qui couvre déjà tous les modèles de la bibliothèque. Il réutilise trois éléments existants : RichEditor (Lexical), le patron saveDiagramVersion/baseVersion pour l'enregistrement et les conflits, et printHtml pour un PDF sans LibreOffice. Commencer par le PV de recette, déjà généré depuis l'onglet Recette. Ensuite viennent les modèles manquants : relevé de décisions et PV de mise en production (S chacun), puis L2.3-l.

Risques de chevauchement :
- La branche non intégrée claude/chantier-sd-documents (SD en pause, 6 commits sd-FUITE-PC) modifie src/core/contracts/api/documents.ts, DocumentView.tsx et DocumentsTab.tsx.
- CR-MODELE (actif, étape 3 arrêtée) détient TemplatesPage.tsx, minutes-sources.ts, MinutesPanel.tsx et une ligne de library.ts.
- T-DIFF touche les connecteurs (CF-FINALISATION actif).
- T-PPTX recoupe le domaine Lot 2 bis (édition des supports).

Points hors domaine signalés :
- La recherche d'un PV visé à partir d'une phrase d'une pièce (documents.search, documents.ts:1265) relève d'un autre domaine transverse.
- Le contrôle du jalon sur la version visée relève du point 4 du Lot 2.
- À vérifier : un fichier binaire ancien (.doc, .xls, .ppt) est converti avant d'être rangé ; la conservation de l'original dans l'espace n'est pas établie (L2.3-m).
- Aucun corpus de fichiers produits par Word, Excel ou PowerPoint réels n'existe (guide 08 l.311-313, ECHANTILLONS_TIERS.md). C'est une dépendance de recette commune à T-DOCX, T-XLSX, T-PPTX et S14.

## L2.3-a — Créer une note de cadrage du projet, préremplie par les données du projet

- **Source** : Lot 2, point 3 : créer depuis le projet une note de cadrage
- **Point d'entrée** : Modèles de documents > Modèles fournis > « Ajouter à mes modèles » puis « Choisir la méthode » ; ensuite onglet Documents du projet > « Générer un document » (DocumentsTab.tsx:110)
- **Existe** : partiel
- **Preuve** : src/core/documents/library-deliverables.ts:43 (generique.note_cadrage v1) ; guide 08 § Bibliothèque générique (l.192-215 : « le reste est à rédiger ») ; e2e documents.spec.ts, documents-exemple.spec.ts, sm19-modele-document.spec.ts
- **Sortie externe** : Word ou l'éditeur du poste pour rédiger les sections non reliées aux données (contexte, périmètre…)
- **Nature** : option nouvelle
- **Décisions** : D-59 (axe B Documents), D-14 (pas d'édition directe, contredite par D-288), consigne historique Expression_Besoin absorbée par la note de cadrage (respectée : library-deliverables.ts:5-6)
- **Chantiers** : MANDAT-AUTONOMIE (coordination, module Documents repris de FORMATS clos) ; BAO-13 clos
- **Dépendance de recette** : aucune sous Linux ; Word réel et Windows pour l'ouverture du DOCX produit
- **Tranche minimale** : Action « Créer ce livrable » dans l'onglet Documents qui ajoute la copie de bibliothèque si elle manque et ouvre la génération ; la rédaction dans Project OS relève de L2.3-e
- **Taille** : S
- **Fichiers** : `src/renderer/features/documents/DocumentsTab.tsx`, `src/renderer/features/documents/GenerateDialog.tsx`, `src/core/documents/library-deliverables.ts`

## L2.3-b — Créer un relevé des décisions du projet (tableau des décisions avec décideur et date)

- **Source** : Lot 2, point 3 : créer un relevé de décisions
- **Point d'entrée** : aucun (aucun modèle) ; les décisions existent comme éléments de type « decision » et dans le compte rendu de réunion
- **Existe** : non
- **Preuve** : grep « releve_decisions » vide dans src ; modèles de bibliothèque : library.ts:34,51,66 et library-deliverables.ts:43,80,106,133 (aucun relevé) ; type decision : src/core/methods/library/agile-1.0.0.ts:150 et vue liste 'decisions' l.496
- **Sortie externe** : Word ou Excel pour composer le relevé à la main
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE ; CR-MODELE (actif, étape 3 arrêtée) touche library.ts d'une ligne seulement
- **Dépendance de recette** : aucune
- **Tranche minimale** : Modèle neutre « generique.releve_decisions » (blocs titre, champs, tableau de la liste des décisions : réf., intitulé, décideur, date, statut) dans DELIVERABLE_TEMPLATES, avec essai unitaire de génération
- **Taille** : S
- **Fichiers** : `src/core/documents/library-deliverables.ts`, `tests/unit/documents.test.ts`
- **Question** : Le relevé de décisions porte-t-il sur toutes les décisions du projet (éléments « décision ») ou sur celles d'une réunion ou d'un comité donné ?

## L2.3-c — Créer un procès-verbal de mise en production (go/no-go, fenêtre, changement, réserves, signataires)

- **Source** : Lot 2, point 3 : créer un PV de mise en production
- **Point d'entrée** : aucun ; seul un type d'élément « mise_en_production » existe dans la méthode Services
- **Existe** : non
- **Preuve** : src/core/methods/library/services-2.2.0.ts:92,411,642 (type et liste) ; aucun modèle de PV MEP dans library.ts ni library-deliverables.ts
- **Sortie externe** : Word
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Modèle neutre « generique.pv_mep » calqué sur generique.pv_recette (décision et signataires saisis par une personne, jamais préremplis), liste des mises en production et des réserves
- **Taille** : S
- **Fichiers** : `src/core/documents/library-deliverables.ts`, `tests/unit/documents.test.ts`
- **Question** : Contenu minimal attendu du PV de mise en production (décision go/no-go, retour arrière prévu, réserves, signataires) : le modèle générique calqué sur le PV de recette suffit-il ?

## L2.3-d — Générer le PV de recette d'une campagne depuis l'onglet Recette, listes limitées à la campagne

- **Source** : Lot 2, point 3 : PV de recette, création depuis le projet
- **Point d'entrée** : Onglet Recette > bouton « Procès-verbal » par campagne (RecetteTab.tsx:46,95), fenêtre de génération
- **Existe** : oui
- **Preuve** : src/core/quality/proces-verbal.ts:22-44 (campaignRestriction, PV_LIBRARY_KEY) ; library-deliverables.ts:106-130 (PV v2, réserves de campagne) ; e2e bao14-recette.spec.ts:166
- **Sortie externe** : Word pour compléter décision, réserves, signataires (créés vides, à saisir par une personne)
- **Nature** : déjà couvert
- **Décisions** : D-259, D-274 (BAO-14)
- **Chantiers** : BAO-14 clos
- **Dépendance de recette** : Word réel sous Windows pour l'ouverture
- **Tranche minimale** : Rien à créer pour la génération ; la saisie de la décision dans Project OS est l'objet de L2.3-e
- **Taille** : —

## L2.3-e — Modifier le texte et les tableaux d'un livrable dans Project OS, sans programme tiers

- **Source** : Lot 2, point 3 : modifier texte et tableaux dans Project OS (PV de recette de bout en bout d'abord)
- **Point d'entrée** : aucun : « Ouvrir pour modifier » ouvre l'éditeur du poste (DocumentView.tsx:252-256) ; la visionneuse ne modifie jamais (guide 08 l.280-285)
- **Existe** : non
- **Preuve** : DocumentView.tsx:252-256 (ouverture externe), :313 (documents.syncExternal) ; e2e fin-b1-editeur.spec.ts:56 (éditeur simulé) ; éditeur Lexical seulement pour la description d'une carte (src/renderer/components/rich-editor/*, DescriptionField.tsx:12), sans tableau (core/domain/rich-text.ts:13-16) ; précédent de contenu natif versionné : documents.saveDiagramVersion avec baseVersion (contracts/api/documents.ts:959-966, backend/modules/documents/service.ts:4017-4040) ; écrivain DOCX par blocs (core/documents/wordml-build.ts:7-12, tableaux l.36-44)
- **Sortie externe** : Word ou LibreOffice Writer (éditeur du poste), obligatoire pour toute modification
- **Nature** : option nouvelle
- **Décisions** : D-14 et UC-26 (R-02, pas d'édition intégrée) contredits par D-288 ; D-255 (Lexical retenu) ; D-109 P6 (texte stocké en marques, pas en JSON Lexical) ; D-SD-1, D-49, D-56 (version concurrente refusée avec reprise)
- **Chantiers** : MANDAT-AUTONOMIE (propriétaire du module) ; SD en pause : branche non intégrée claude/chantier-sd-documents (6 commits, sd-FUITE-PC) modifie documents.ts, DocumentView.tsx, DocumentsTab.tsx : contrôle des chevauchements obligatoire avant toute retouche
- **Dépendance de recette** : aucune sous Linux ; Windows et Word réel pour relire le DOCX écrit
- **Tranche minimale** : Éditeur natif d'un DOCX « simple » (titre, intertitres, champs, paragraphes, tableaux : le sous-ensemble écrit par wordml-build, donc tous les modèles de bibliothèque) : lecture en blocs, édition des paragraphes avec RichEditor et des cellules dans une grille (ajout/suppression de lignes), enregistrement par une méthode nouvelle documents.saveNativeVersion {documentId, baseVersion, blocks} calquée sur saveDiagramVersion (refus si une version plus récente existe), écrite en DOCX par wordml-build comme nouvelle version immuable ; contenu hors sous-ensemble (images, styles, révisions) en lecture seule avec motif. Faire d'abord le PV de recette de bout en bout (générer, compléter décision et réserves, enregistrer, viser, exporter)
- **Taille** : L
- **Fichiers** : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts`, `src/core/documents/wordml-build.ts`, `src/core/documents/wordml.ts`, `src/renderer/features/documents/DocumentView.tsx`, `src/renderer/features/documents/NativeEditor.tsx (nouveau)`, `src/renderer/components/rich-editor/RichEditor.tsx`, `tests/integration/documents-natif.test.ts (nouveau)`, `tests/e2e/documents-natif-pv.spec.ts (nouveau)`, `docs/guide/08-documents-modeles.md`
- **Question** : Après une modification faite dans Project OS, la version doit-elle rester un fichier DOCX (recommandé : visas, recherche, visionneuse et exports inchangés) plutôt qu'un contenu propre à l'application ?

## L2.3-f — Remplir le livrable avec les données du projet et reprendre les valeurs d'un autre document

- **Source** : Lot 2, point 3 : reprendre des données du projet
- **Point d'entrée** : « Générer un document », « Régénérer depuis le modèle », bloc « Reprendre les valeurs d'un autre document », « Reporter dans la donnée »
- **Existe** : oui
- **Preuve** : guide 08 § Reprendre les valeurs (l.320-375) et § Divergences (l.376-405) ; contrats documents.reusePlan, documents.reuseSources, documents.applyDivergence (documents.ts:1387-1390) ; e2e documents.spec.ts, fin-d-divergence-formats.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-59 (B2, B3, B4)
- **Chantiers** : B2, B3, B4 clos
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans l'éditeur natif (L2.3-e), bouton « Mettre à jour depuis les données » qui relit les listes reliées d'un tableau sans toucher au texte saisi
- **Taille** : S
- **Fichiers** : `src/renderer/features/documents/NativeEditor.tsx (nouveau)`, `src/backend/modules/documents/service.ts`

## L2.3-g — Enregistrer la modification comme nouvelle version, sans écraser la précédente

- **Source** : Lot 2, point 3 : enregistrer
- **Point d'entrée** : « Enregistrer comme version N » après une modification externe (DocumentView.tsx:310-316) ; « Importer une version… » (l.345)
- **Existe** : partiel
- **Preuve** : service.ts:4462-4510 (recordVersion, refus de concurrence) ; versions immuables (guide 08 l.262-264) ; aucun enregistrement depuis l'application elle-même
- **Sortie externe** : éditeur du poste pour produire le contenu à enregistrer
- **Nature** : option nouvelle
- **Décisions** : D-49, D-56, D-SD-1
- **Chantiers** : MANDAT-AUTONOMIE ; SD en pause (voir L2.3-e)
- **Dépendance de recette** : deux postes réels pour la concurrence (DOC-4 non prouvé)
- **Tranche minimale** : Compris dans L2.3-e (documents.saveNativeVersion)
- **Taille** : —
- **Fichiers** : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts`

## L2.3-h — Commenter un livrable (et la version visée) depuis la page du document

- **Source** : Lot 2, point 3 : commenter
- **Point d'entrée** : « Fiche et statut » (DocumentView.tsx:263) > fil de commentaires de l'élément (ItemEditor.tsx:501)
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/comments.ts:1-13,54-58 (commentaire en texte brut sur un élément, sans version ni passage) ; ItemEditor.tsx:501 (CardComments affiché pour tout type, documents compris) ; aucun commentaire dans DocumentView.tsx
- **Sortie externe** : Word (commentaires de relecture) pour commenter un passage
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : D2B clos (module comments) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Afficher le fil CardComments dans la page du document avec mention automatique « à propos de la version N » ; l'ancrage sur un passage reste hors tranche
- **Taille** : S
- **Fichiers** : `src/renderer/features/documents/DocumentView.tsx`, `src/renderer/features/projects/CardComments.tsx`
- **Question** : Un commentaire rattaché à une version suffit-il, ou faut-il l'ancrer sur un passage ou une cellule du livrable ?

## L2.3-i — Retrouver et consulter une version antérieure

- **Source** : Lot 2, point 3 : retrouver une version
- **Point d'entrée** : Page du document > tableau « Versions » : « Voir », « Consulter », écarts ; recherche de l'onglet Documents
- **Existe** : oui
- **Preuve** : DocumentView.tsx:379-440 ; guide 08 § Voir un document (l.280-318) et § Statut, recherche (l.406-412) ; e2e b1-visionneuse.spec.ts:383, documents.spec.ts
- **Sortie externe** : aucune pour PDF et images ; LibreOffice (installé à part) requis pour voir DOCX, XLSX, PPTX dans l'application
- **Nature** : déjà couvert
- **Décisions** : aucune
- **Chantiers** : B1-VISIONNEUSE clos
- **Dépendance de recette** : LibreOffice installé ; Windows non essayé (guide 08 l.311-316)
- **Tranche minimale** : Rien pour la recherche ; pour un document natif (L2.3-e), aperçu rendu depuis les blocs sans LibreOffice
- **Taille** : —

## L2.3-j — Écrire une copie DOCX d'une version à l'emplacement choisi, pour un destinataire

- **Source** : Lot 2, point 3 : exporter en DOCX
- **Point d'entrée** : aucun pour le même format : « Exporter dans un autre format… » ne propose que .doc et .dot pour un texte
- **Existe** : partiel
- **Preuve** : src/core/documents/office-exports.ts:7-19,21-28 (liste fermée sans docx, xlsx ni pptx) ; ExportOfficeAction.tsx:8-22 ; seul « Consulter » ouvre une copie dans l'éditeur
- **Sortie externe** : éditeur du poste (« Enregistrer sous ») ou explorateur de fichiers via le dossier partagé des documents
- **Nature** : anomalie
- **Décisions** : R-41 (exports jamais dans l'espace, remplacement confirmé) ; FMT-PPTX2/D-256 (repères retirés des présentations sortantes)
- **Chantiers** : MANDAT-AUTONOMIE ; FMT-PPTX2 clos (pptx-outbound.ts)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Action « Exporter une copie (.docx/.xlsx/.pptx) » par version, copie à l'identique (repères retirés pour .pptx par pptx-outbound), règle R-41, sans convertisseur
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/office-export.ts`, `src/core/documents/office-exports.ts`, `src/renderer/features/documents/ExportOfficeAction.tsx`, `tests/integration/documents-export-copie.test.ts (nouveau)`

## L2.3-k — Exporter une version du livrable en PDF

- **Source** : Lot 2, point 3 : exporter en PDF
- **Point d'entrée** : Ligne de version > « Exporter en PDF… » (ExportPdfAction.tsx:30)
- **Existe** : partiel
- **Preuve** : documents.exportPdf (documents.ts:1347) fait par LibreOffice seulement (ExportPdfAction.tsx:3,12 ; docs/formats/CONVERTISSEUR.md) ; MATRICE.md:100 « couvert F3 avec convertisseur » ; impression interne sans LibreOffice déjà employée pour vues et plannings (core/documents/print-html.ts, e2e documents-export-pdf.spec.ts:36)
- **Sortie externe** : installation à part de LibreOffice (Project OS ne l'installe pas)
- **Nature** : option nouvelle
- **Décisions** : D-06, D-16 ; aucune dépendance obligatoire (CLAUDE.md)
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : LibreOffice pour les fichiers importés ; Windows
- **Tranche minimale** : Pour un document natif (L2.3-e), PDF écrit par l'impression interne (printHtml) depuis les blocs, sans LibreOffice ; les fichiers importés gardent la voie LibreOffice
- **Taille** : S
- **Fichiers** : `src/core/documents/print-html.ts`, `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/ExportPdfAction.tsx`

## L2.3-l — Créer, modifier, enregistrer, commenter, versionner, exporter note de cadrage, relevé de décisions et PV de mise en production comme le PV de recette

- **Source** : Lot 2, point 3 : appliquer la même mécanique aux trois autres modèles
- **Point d'entrée** : aucun (dépend de L2.3-e)
- **Existe** : non
- **Preuve** : voir L2.3-a, L2.3-b, L2.3-c, L2.3-e
- **Sortie externe** : Word
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune sous Linux
- **Tranche minimale** : Une fois L2.3-e livré : un parcours e2e par modèle (créer, modifier un tableau, enregistrer V2, exporter DOCX et PDF)
- **Taille** : M
- **Fichiers** : `tests/e2e/documents-natif-livrables.spec.ts (nouveau)`, `src/core/documents/library-deliverables.ts`

## L2.3-m — Importer un fichier reçu dans le projet en gardant l'original intact et l'historique

- **Source** : Lot 2, point 3 : fichiers reçus du corpus métier — import, conservation de l'original, données à préserver, historique
- **Point d'entrée** : Onglet Documents > « Ajouter un document… » ; page du document > « Importer une version… » ; onglet Imports > « Importer des documents… »
- **Existe** : partiel
- **Preuve** : guide 08 § Ajouter un document (l.32-57 : fichier copié, original non modifié) ; versions immuables et dossier de récupération (service.ts:4516-4524) ; contenu actif signalé (e2e document-active-content.spec.ts, documents-macros.spec.ts) ; anciens formats « convertis par LibreOffice avant d'être rangés » (guide 08 l.47-51 ; service.ts:3531) : conservation du binaire d'origine dans l'espace non établie
- **Sortie externe** : aucune pour les formats actuels ; LibreOffice pour .doc, .xls, .ppt
- **Nature** : besoin à confirmer
- **Décisions** : D-SD-5 (aucune limite de taille), D-14
- **Chantiers** : MANDAT-AUTONOMIE ; ODB-FINALISATION actif (hors documents)
- **Dépendance de recette** : vrais fichiers Office binaires (aucun échantillon : ECHANTILLONS_TIERS.md) ; Windows
- **Tranche minimale** : Vérifier par essai d'intégration qu'un .doc importé garde son original ; sinon le ranger comme pièce d'origine liée à la version 1
- **Taille** : S
- **Fichiers** : `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/conversions.ts`, `tests/integration/documents-original-conserve.test.ts (nouveau)`

## L2.3-n — Ouvrir volontairement la version dans Word, Excel ou PowerPoint et récupérer la modification comme version

- **Source** : Lot 2, point 3 : une ouverture volontaire dans Office peut rester proposée
- **Point d'entrée** : « Ouvrir pour modifier », « Vérifier les fichiers modifiés », « Enregistrer comme version N »
- **Existe** : oui
- **Preuve** : DocumentView.tsx:252-256,310-316 ; e2e fin-b1-editeur.spec.ts:56 (ouverture système simulée) ; guide 08 l.259-278
- **Sortie externe** : Office (volontaire, admis par le mandat)
- **Nature** : déjà couvert
- **Décisions** : UC-26 (R-02), D-288
- **Chantiers** : FIN-B1 clos ; sd-FUITE-PC (SD en pause, non intégré) ajoute l'auteur de la copie modifiée
- **Dépendance de recette** : Windows avec Word, Excel, PowerPoint réels (VERIFICATION_WINDOWS H3 à H5 non faits)
- **Tranche minimale** : Rien à construire ; recette Windows à obtenir
- **Taille** : —

## L2.3-o — Lire, format par format, ce que Project OS sait importer, consulter, modifier, versionner, restituer et diffuser

- **Source** : Lot 2, point 3 : consigner la portée validée par format et par opération
- **Point d'entrée** : Menu « Formats pris en charge » (FormatsPage.tsx) et docs/formats/MATRICE.md
- **Existe** : partiel
- **Preuve** : MATRICE.md (opérations I, P, G, E seulement ; générée par tests/unit/formats-matrix.test.ts) ; lignes .docx (l.24), .xlsx (l.37), .pptx (l.57), .pdf (l.100)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : R-02, R-20 (matrice), D-14
- **Chantiers** : MANDAT-AUTONOMIE (core/formats repris par COORD)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter les opérations « Modifier dans Project OS » et « Diffuser » aux déclarations de src/core/formats/** et au générateur de la matrice ; toute opération indispensable sans voie interne y apparaît comme écart bloquant
- **Taille** : S
- **Fichiers** : `src/core/formats/`, `tests/unit/formats-matrix.test.ts`, `docs/formats/MATRICE.md`, `src/renderer/features/documents/FormatsPage.tsx`

## T-UC26 — Remplacer « modification dans l'éditeur du poste » par « édition interne des fichiers essentiels » dans le référentiel

- **Source** : Conditions transverses : changement de l'ancien choix UC-26
- **Point d'entrée** : aucun (référentiel de conception)
- **Existe** : non
- **Preuve** : docs/USE_CASES.md:49 (UC-26 : « pas d'édition intégrée demandée », R-02) ; docs/DECISIONS.md:22 (D-14 « pas d'édition directe ») ; docs/DEPENDENCIES.md:379 ; mandat l.149 et D-288 (DECISIONS.md:296)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-14 et UC-26 R-02 contredits ; D-288 les change
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ligne de décision qui amende D-14 et UC-26, avec la liste des formats et opérations jugés essentiels
- **Taille** : S
- **Fichiers** : `docs/DECISIONS.md`, `docs/USE_CASES.md`, `docs/DEPENDENCIES.md`, `docs/STATUS.md`
- **Question** : Quels fichiers sont « essentiels » pour l'édition interne : seulement les livrables produits par Project OS (note de cadrage, relevé, PV), ou aussi les DOCX, XLSX et PPTX reçus de tiers, et pour quelles opérations ?

## T-DOCX — Importer, consulter, modifier, versionner, restituer et diffuser un DOCX avec tableaux

- **Source** : Conditions transverses : qualifier un DOCX avec tableaux
- **Point d'entrée** : onglet Documents (ajout, visionneuse, versions, exports)
- **Existe** : partiel
- **Preuve** : génération de tableaux (wordml-build.ts:36-44 ; MATRICE.md:24 I/G/E « couvert F3 », P « F1 ») ; visionneuse par LibreOffice (e2e b1-visionneuse.spec.ts:287) ; guide 08 l.309-313 : aucun vrai fichier Word essayé ; modification interne absente ; copie DOCX absente (L2.3-j) ; diffusion absente (T-DIFF)
- **Sortie externe** : Word pour modifier ; LibreOffice pour voir et exporter en PDF
- **Nature** : option nouvelle
- **Décisions** : D-14, D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : DOCX écrit par Word réel ; Windows ; LibreOffice
- **Tranche minimale** : Fichier d'essai DOCX à tableaux (tests/fixtures/formats/texte) et essai d'intégration de la chaîne complète : import, aperçu, édition native si dans le sous-ensemble (sinon refus motivé), version, copie DOCX, PDF
- **Taille** : M
- **Fichiers** : `tests/fixtures/formats/texte/`, `tests/integration/documents-qualif-docx.test.ts (nouveau)`

## T-XLSX — Mettre à jour un classeur de suivi reçu (valeurs de cellules) sans perdre ses formules, puis le versionner et le restituer

- **Source** : Conditions transverses : qualifier un XLSX de suivi avec formules
- **Point d'entrée** : ajout et visionneuse (classeur montré tel qu'il s'imprime) ; modification seulement dans Excel
- **Existe** : partiel
- **Preuve** : src/backend/modules/documents/xlsx.ts:6-8 (valeurs écrites en texte, jamais une formule) ; tests/integration/formats-classeurs.test.ts:72,107 (formules du modèle reprises à la génération) ; MATRICE.md:37 ; aucun moteur de calcul ni éditeur de cellules dans src
- **Sortie externe** : Excel (ou LibreOffice Calc) pour toute mise à jour ; recalcul des formules seulement à l'ouverture dans un tableur
- **Nature** : besoin à confirmer
- **Décisions** : D-14, D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : XLSX écrit par Excel réel ; Windows
- **Tranche minimale** : Grille d'édition des cellules sans formule d'une feuille, écriture ciblée des seules cellules modifiées (formules et autres parties intactes, recalcul demandé à l'ouverture), alerte « valeurs calculées à jour seulement après ouverture »
- **Taille** : L
- **Fichiers** : `src/backend/modules/documents/xlsx.ts`, `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/SheetEditor.tsx (nouveau)`
- **Question** : Quelles opérations sur un classeur de suivi reçu sont indispensables dans Project OS : mise à jour de valeurs seulement, ou aussi formules, lignes et mises en forme ?

## T-PPTX — Consulter et corriger un PPTX (texte des diapositives, notes) en gardant masque et graphique

- **Source** : Conditions transverses : qualifier un PPTX avec masque, graphique et notes
- **Point d'entrée** : visionneuse (diapositives et notes de l'orateur) ; modification seulement dans PowerPoint
- **Existe** : partiel
- **Preuve** : documents.viewVersion avec notes (documents.ts:1350-1354) ; e2e b1-visionneuse.spec.ts:287 ; lecture du texte des masques (backend/modules/documents/pptx.ts:31-33,100) ; divergences par repères (guide 08 l.384-402) ; rendu LibreOffice et non PowerPoint (guide 08 l.307-311) ; aucune édition interne
- **Sortie externe** : PowerPoint (ou Impress) pour toute correction
- **Nature** : besoin à confirmer
- **Décisions** : D-42 (séance, images fixes), D-256 (repères retirés à la sortie), D-288
- **Chantiers** : MANDAT-AUTONOMIE ; recoupe le domaine Lot 2 bis (édition des supports)
- **Dépendance de recette** : PPTX écrit par PowerPoint réel ; Windows ; LibreOffice
- **Tranche minimale** : Édition des passages de texte et des notes d'une diapositive par réécriture ciblée des nœuds texte (masque, graphiques et autres parties intacts), nouvelle version
- **Taille** : M
- **Fichiers** : `src/backend/modules/documents/pptx.ts`, `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/DocumentViewerPanel.tsx`
- **Question** : Pour une présentation reçue, quelles corrections sont indispensables dans Project OS : texte et notes seulement, ou aussi graphiques et disposition ?

## T-PDF — Importer, consulter, versionner et restituer un PDF de référence

- **Source** : Conditions transverses : qualifier un PDF de référence
- **Point d'entrée** : ajout, visionneuse (pages, vignettes, clavier), versions
- **Existe** : oui
- **Preuve** : e2e b1-visionneuse.spec.ts:193 (PDF sans LibreOffice) et :383 (PDF abîmé) ; e2e documents-pdf.spec.ts ; guide 08 l.287-291
- **Sortie externe** : lecteur PDF pour un PDF protégé par mot de passe ; aucune copie exportée (L2.3-j)
- **Nature** : déjà couvert
- **Décisions** : aucune
- **Chantiers** : B1-VISIONNEUSE clos
- **Dépendance de recette** : Windows
- **Tranche minimale** : Couvert ; la copie exportée relève de L2.3-j et la diffusion de T-DIFF
- **Taille** : —
- **Question** : Une modification d'un PDF de référence (annotation) est-elle attendue, ou la consultation et le visa suffisent-ils ?

## T-DIFF — Envoyer une version d'un livrable (ou son PDF) aux destinataires depuis Project OS

- **Source** : Conditions transverses : diffusion des fichiers
- **Point d'entrée** : Communications > « Envoyer par courriel » (guide 15 l.58-80) : seule pièce possible, le compte rendu publié d'une réunion
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/connectors.ts:968-981 (pièce jointe = compte rendu publié) ; guide 15 l.71-72 ; aucune pièce « version de document »
- **Sortie externe** : Outlook ou autre messagerie pour joindre le fichier exporté
- **Nature** : option nouvelle
- **Décisions** : D-255 (accord par envoi, M365), D-288
- **Chantiers** : CF-FINALISATION actif (connecteurs) ; module communications (COM-1a) ; contrôle des chevauchements requis
- **Dépendance de recette** : messagerie cible réelle (SMTP ou Microsoft 365)
- **Tranche minimale** : Pièce jointe « version N du document » (fichier ou PDF) dans la boîte d'envoi existante, avec empreinte et rappel si une version plus récente existe
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/connectors.ts`, `src/core/contracts/api/mailsend.ts`, `src/backend/modules/mailsend/`, `src/renderer/features/communications/`

## T-MOTEURS — Choisir un moteur d'édition après comparaison fidélité, déploiement, licences, mémoire, hors ligne

- **Source** : Conditions transverses : comparer les moteurs bureautiques avant choix
- **Point d'entrée** : aucun (étude)
- **Existe** : partiel
- **Preuve** : docs/conception/COEDITION_LICENCES.md (ONLYOFFICE, Collabora, M365 : licences, provisoire) ; BRIQUES_LIBRES_2026-11-18.md § 2.4 et EDITEUR_RICHE_2026-11-18.md (Lexical) ; docs/formats/CONVERTISSEUR.md (LibreOffice facultatif) ; DEPENDENCIES.md:379 ; aucune mesure de fidélité, mémoire ni hors ligne pour un moteur d'édition
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-06, D-16, D-29 (licence propriétaire), D-SD-7 et Q-SD-17 à Q-SD-23 (coédition par connecteur seulement, serveur tenu par l'utilisateur), D-255 (Lexical)
- **Chantiers** : MANDAT-AUTONOMIE ; SD en pause (T12, T13 coédition)
- **Dépendance de recette** : PC Windows ordinaire pour la mémoire et le déploiement
- **Tranche minimale** : Étude mesurée comparant : éditeur natif par blocs (Lexical + wordml-build), LibreOffice en arrière-plan, serveur ONLYOFFICE ou Collabora par connecteur, Office pour le web ; sur les quatre fichiers d'essai, avec fidélité avant/après, taille d'installation, mémoire, licence et fonctionnement hors ligne
- **Taille** : M
- **Fichiers** : `docs/conception/MOTEURS_BUREAUTIQUES_2026-12.md (nouveau)`
- **Question** : Acceptez-vous qu'un composant installé à part (LibreOffice) reste exigé pour la consultation fidèle et l'export PDF des fichiers reçus, ou faut-il viser l'absence de tout programme tiers ?

## S14-a — Corriger dans Project OS un DOCX annoté, un XLSX à formules et un PPTX à masque envoyés par un fournisseur

- **Source** : Situation 14 · Documents reçus : éditer les opérations nécessaires dans le projet
- **Point d'entrée** : aucun ; « Importer une version… » puis « Ouvrir pour modifier »
- **Existe** : non
- **Preuve** : lecture des commentaires et des révisions limitée à l'inspection des modèles (core/documents/wordml.ts:257,866) ; aperçu texte sans les suppressions (backend/modules/documents/readers.ts:79) ; aucune édition interne (voir T-DOCX, T-XLSX, T-PPTX)
- **Sortie externe** : Word, Excel, PowerPoint : écart bloquant pour la recette au sens du mandat
- **Nature** : option nouvelle
- **Décisions** : D-14, D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : fichiers produits par Office réel ; Windows
- **Tranche minimale** : Réutiliser T-DOCX (sous-ensemble), T-XLSX (valeurs) et T-PPTX (texte et notes) ; pour un DOCX annoté, au minimum lire et lister commentaires et révisions dans Project OS et refuser l'édition native en le disant
- **Taille** : L
- **Fichiers** : `src/core/documents/wordml.ts`, `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/DocumentView.tsx`
- **Question** : Pour un DOCX annoté reçu, faut-il accepter ou refuser les révisions et répondre aux commentaires dans Project OS, ou suffit-il de les lire ?

## S14-b — Constater ce qui a changé entre la version reçue et la version enregistrée, et être averti de toute perte

- **Source** : Situation 14 · Documents reçus : fidélité avant/après, original préservé, perte signalée
- **Point d'entrée** : aucun pour un document ; seulement « Écarts avec les données » pour un document généré
- **Existe** : non
- **Preuve** : documents.inspectFile (documents.ts:1323) réservé aux modèles ; pertes annoncées seulement à l'export .xlsb (ExportOfficeAction.tsx, acknowledgeLosses) et pour les repères des .pptx sortants ; aucune comparaison de paquets entre versions
- **Sortie externe** : comparaison manuelle dans Office
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : fichiers Office réels
- **Tranche minimale** : Relevé de préservation entre deux versions d'un même paquet OOXML (parties ajoutées, retirées, modifiées : commentaires, graphiques, masques, nombre de formules) affiché sur la ligne de version, et avertissement avant d'enregistrer une version qui perd une partie
- **Taille** : M
- **Fichiers** : `src/core/documents/package-diff.ts (nouveau)`, `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/DocumentView.tsx`

## S15-a — Deux auteurs corrigent le même tableau : voir le conflit et garder les deux versions

- **Source** : Situation 15 · Coédition : afficher le conflit et conserver les deux versions
- **Point d'entrée** : enregistrement d'une version ; refus du point d'équipe nommant l'auteur arrivé avant
- **Existe** : partiel
- **Preuve** : service.ts:4684-4688 (CONFLICT « X a ajouté la version N avant vous ») ; service.ts:4516-4524 (version cédée gardée dans recovered/) ; intégration tests/integration/documents-replication-deux-postes.test.ts ; aucune présence « Marie modifie ce document » (grep vide)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-49, D-56, D-SD-1, D-SD-7 (présence en direct non construite)
- **Chantiers** : SD en pause (D-281, D-282) ; DOC-1a, DOC-1b clos ; sd-FUITE-PC non intégré
- **Dépendance de recette** : deux postes réels (DOC-4 non prouvé) ; Windows
- **Tranche minimale** : Pour l'éditeur natif, refus sur baseVersion (comme saveDiagramVersion) avec écran qui garde le brouillon de l'auteur comme version distincte et montre l'autre version
- **Taille** : S
- **Fichiers** : `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/NativeEditor.tsx (nouveau)`

## S15-b — Comparer deux versions d'un livrable et fusionner les corrections non conflictuelles

- **Source** : Situation 15 · Coédition : comparer ou fusionner
- **Point d'entrée** : aucun pour les documents
- **Existe** : non
- **Preuve** : fusion à trois voies existante pour les notes de réunion seulement (core/meetings/merge.ts:14,71, node-diff3) ; aucune comparaison de versions dans DocumentView.tsx
- **Sortie externe** : Word (« Comparer ») ou comparaison manuelle
- **Nature** : option nouvelle
- **Décisions** : aucune
- **Chantiers** : MANDAT-AUTONOMIE ; COLLAB-S2-REUNIONS clos (merge.ts)
- **Dépendance de recette** : aucune sous Linux
- **Tranche minimale** : Comparaison bloc par bloc et cellule par cellule de deux versions natives, fusion diff3 des paragraphes et des cellules non conflictuelles, conflits laissés au choix de l'auteur ; résultat enregistré comme nouvelle version
- **Taille** : M
- **Fichiers** : `src/core/documents/native-merge.ts (nouveau)`, `src/core/meetings/merge.ts`, `src/renderer/features/documents/NativeEditor.tsx (nouveau)`

## S15-c — Un élu vise la version précédente pendant que d'autres corrigent ; le visa reste attaché à cette version

- **Source** : Situation 15 · Approbation : visa rattaché à la version, droits de la personne au moment de l'acte
- **Point d'entrée** : « Fiche et statut » > encart « Visas » (ouvrir un circuit sur une version, viser, inscrire un visa reçu)
- **Existe** : oui
- **Preuve** : src/core/contracts/api/docReviews.ts:5-24 (circuit sur une version numérotée ; giveVisa gardé à l'origine, au point et au rejeu ; inscribeVisa pour une personne sans compte) ; e2e bao21-visa.spec.ts:42 ; guide 08 § Visas (l.414+)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-259 (visa reçu), D-274 (changement de visa avec cause), R-07
- **Chantiers** : BAO-21 clos ; Lot 2 point 4 (jalon attendant le visa de V2) dans un autre domaine
- **Dépendance de recette** : deux postes réels et comptes à droits limités
- **Tranche minimale** : Parcours e2e combiné : visa de V1 pendant la création de V2 par un autre compte, puis contrôle que le visa reste sur V1 et que l'historique nomme le compte au moment de l'acte
- **Taille** : S
- **Fichiers** : `tests/e2e/s15-coedition-visa.spec.ts (nouveau)`

