# Chantier H — Import d'un projet déjà commencé

- **Branche** : `claude/chantier-h-import` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-06 (« Les données et documents importés sont prévisualisés, rapprochés et conservés avec leur
  provenance ; les erreurs sont signalées »)
- **Dépend de** (lecture seule) : projets, objets et méthodes du noyau (`projects.*`, `items.*`, `methods.*`), logique
  des champs (`src/core/domain/fields.ts` : normalisation et affichage des valeurs), provenance
  `{ kind: 'import', importId, sourceLabel }` (`Provenance`, `src/core/contracts/entities.ts`), import de fichiers
  documentaires `documents.importFile` (module Documents, par l'API depuis l'interface), dialogues natifs
  (`shell.*`), utilitaire ZIP partagé `src/backend/util/zip.ts` et analyseur XML `src/core/documents/xml.ts` (lecture
  seule, si le format XLSX est traité)

## Principes (décidés par la coordination)

- **Rien n'est écrit avant une confirmation humaine** : l'import se fait en deux temps, **prévisualisation** (lecture
  du fichier, correspondances de colonnes, conversion des valeurs, erreurs par ligne, rapprochements proposés) puis
  **exécution** de ce qui a été validé, dans une transaction.
- **Aucune correction silencieuse** : une valeur non convertible (date invalide, option inconnue, statut inconnu) est
  signalée avec sa ligne, sa colonne et le motif ; elle n'est jamais devinée. Les correspondances (colonne → champ,
  libellé de statut → état du workflow, libellé d'option → option) sont proposées automatiquement **et modifiables**.
- **Rapprochement** : une ligne peut correspondre à un objet existant du projet (même référence, ou même titre après
  normalisation) ; l'humain choisit « mettre à jour » ou « créer » ; les doublons à l'intérieur du fichier sont
  signalés.
- **Provenance conservée** : chaque objet créé ou mis à jour porte ou trace sa source (fichier, empreinte, ligne) ;
  un lot d'import est enregistré (qui, quand, quel fichier, quelles correspondances, quels résultats) et visible dans
  l'historique du projet.
- Les transitions d'état passent par le noyau ; un import ne contourne ni les contrôles bloquants de la méthode
  (ligne en erreur) ni la révision optimiste.
- Formats : **CSV obligatoire** (UTF-8 avec ou sans BOM et Windows-1252 ; séparateurs `;`, `,` et tabulation ;
  guillemets et retours à la ligne dans les champs ; dates `JJ/MM/AAAA` et ISO ; nombres `1 234,5`) ; **XLSX
  facultatif** (feuilles simples, sans dépendance si possible, sinon revue de licence consignée). Aucun format
  propriétaire n'est imposé aux données.
- Aucune IA ni réseau ; aucune règle métier propre à une organisation ; aucune donnée de l'utilisateur retirée
  automatiquement.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/imports.ts` (méthodes `imports.*`)
- `src/core/imports/**` (logique pure : lecture CSV, détection d'encodage et de séparateur, correspondances,
  conversions, rapprochement, compte rendu)
- `src/backend/modules/imports/**` (migrations `imports.NNNN_nom`, lots d'import, exécution transactionnelle par les
  services du noyau)
- `src/renderer/features/imports/**` (assistant d'import : section d'espace et/ou accès depuis un projet)
- `tests/unit/imports*.test.ts`, `tests/integration/imports*.test.ts`, `tests/e2e/imports.spec.ts`, fichiers de test
  sous `tests/fixtures/imports/`
- `docs/chantiers/H-import.md`
- `tests/e2e/tranche1.spec.ts` : uniquement la ligne de la liste des onglets du projet (ajout de « Imports »),
  autorisation REP-20260927-0040-H-1, consignée le 2026-09-27 par la coordination (moment B de la procédure de
  contrôle, CH-23)

## Résultats attendus

1. **Assistant d'import** : choisir le projet (existant, ou nouveau projet avec sa méthode), le fichier, le type
   d'objet cible ; correspondances de colonnes proposées puis modifiables ; prévisualisation ligne par ligne (valeurs
   converties, erreurs expliquées, rapprochements proposés) ; exécution confirmée ; compte rendu (créés, mis à jour,
   ignorés, en erreur) exportable.
2. **Lots d'import** tracés (table du module) et visibles ; les objets importés affichent leur provenance dans la fiche
   (« import : fichier, ligne ») ; historique du projet lisible (`data.summary`).
3. **Documents** : pour une méthode ayant un type de trait `document`, import de fichiers existants comme documents du
   projet (par `documents.importFile`), avec compte rendu.
4. Proposition (facultative) : **annulation d'un lot** tant que ses objets n'ont pas été modifiés depuis l'import,
   refus expliqué sinon.

## Critères de validation

- Unitaires : lecture CSV (encodages, séparateurs, guillemets, lignes vides), conversions par type de champ (dates,
  nombres, options par libellé, personnes, booléens), correspondances automatiques, rapprochement, doublons.
- Intégration : prévisualisation sans écriture ; exécution → objets créés avec provenance, mises à jour tracées,
  lignes en erreur non importées ; contrôles bloquants de la méthode respectés ; projet clôturé refusé ; persistance
  après réouverture.
- e2e `tests/e2e/imports.spec.ts` (Electron réel, dialogue natif simulé) : fichier CSV d'un « projet déjà commencé »
  (Windows-1252, `;`) → correspondances → prévisualisation avec une erreur signalée → import → objets visibles dans
  les vues avec leur provenance → relance : tout est conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (questions posées avant le protocole, reformulées le 2026-09-27).

### H-1 — Onglet « Imports » permanent
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « Peut-on rendre l'onglet « Imports » disponible pour tout projet, alors que `tests/e2e/tranche1.spec.ts:176` fige la liste des onglets d'un projet de méthode vierge ? »
- Contexte : Test partagé hors des fichiers du chantier.
- Options : (a) onglet permanent et test mis à jour ; (b) onglet conditionnel.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-1
- Historique des réponses : REP-20260927-0040-H-1
- Travaux : fait par le chantier : onglet permanent (`isAvailable: () => true`) et seule ligne 176 de `tranche1.spec.ts` modifiée (« Imports » ajouté, « Dépendances » conservé) ; vérifié par `npm run verify` (voir journal du 2026-09-27).

### H-2 — Libellés d'historique du module
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « Ajouter `imports: 'import'` à `MODULE_LABELS` (`features/projects/history-text.ts`) et `import: 'Import'` aux libellés d'entité du Journal ? »
- Contexte : L'action `imports.reverted` s'affiche en libellé brut ; les événements portent `data.summary`.
- Options : (a) libellés ajoutés par la coordination ; (b) statu quo.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-2
- Historique des réponses : REP-20260927-0040-H-2
- Travaux : coordination (fichiers de la coordination ; le chantier ne les modifie pas).

### H-3 — Provenance des documents importés
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : chantier D
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « `documents.importFile` peut-il accepter une provenance facultative `{ kind: 'import', importId, sourceLabel }` ? »
- Contexte : Les documents importés portent `{ kind: 'manual' }` ; le lot `documents` trace fichier → objet.
- Options : (a) paramètre facultatif dans le contrat `documents.*` ; (b) statu quo.
- Bloqué : provenance `import` sur les documents
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-3
- Historique des réponses : REP-20260927-0040-H-3
- Travaux : chantier D : paramètre `origin` de `documents.importFile` (intégré `f1b790d`) ; chantier H : fait le 2026-09-27 — `imports.scanDocuments` réserve l'identifiant du lot (`batchId`, rien d'écrit), l'interface passe `origin: { kind: 'import', importId, sourceLabel: « fichier (dossier « … ») » }` à chaque `documents.importFile`, `imports.recordDocuments` enregistre le lot sous cet identifiant et refuse un document qui ne porte pas cette provenance ; test d'intégration et assertion e2e (provenance affichée dans la fiche du document).

### H-4 — Corrélation des mises à jour et transitions
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « `ItemService.update` et `transition` peuvent-ils accepter un `correlationId` facultatif côté service (hors API) ? »
- Contexte : Seules les créations sont corrélées au lot ; mises à jour et transitions tracées dans `import_rows`.
- Options : (a) option côté service ; (b) statu quo.
- Bloqué : corrélation des événements de mise à jour
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-4
- Historique des réponses : REP-20260927-0040-H-4
- Travaux : coordination : option de service `correlationId` de `ItemService.update` et `transition` (`b2337e9`) ; chantier H : fait le 2026-09-27 — `correlationId: <lot>` passé aux mises à jour et transitions d'un import, et aux mises à jour de l'annulation d'un lot ; test d'intégration (tous les événements d'écriture du lot portent son identifiant). Suppression logique lors d'une annulation corrélée elle aussi depuis `3bcbf93` (option de `ItemService.delete`) : tous les événements d'une annulation portent l'identifiant du lot (test d'intégration).

### H-5 — La confirmation de l'aperçu vaut-elle validation ?
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « Arbitrage entre `CONTRACTS.md` §2 règle 5 (propositions) et la confirmation humaine de l'aperçu ; point sensible : décisions déjà prises importées comme telles. »
- Contexte : Principe de la fiche : aperçu puis exécution confirmée.
- Options : (a) confirmation de l'aperçu = acceptation humaine ; (b) décisions par propositions ; (c) tout par propositions.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-5 (hypothèse technique réversible, (a) à quatre conditions)
- Historique des réponses : REP-20260927-0040-H-5 (hypothèse technique réversible, (a) à quatre conditions)
- Travaux : fait par le chantier : (1) état visé et étapes du workflow par ligne ; (2) ligne d'un type de trait `decision` arrivant dans un état terminé signalée « décision importée comme prise », case de confirmation distincte exigée par l'interface et par `imports.execute` (`confirmDecisionsTaken`, refus `VALIDATION` sinon) ; (3) provenance, fichier, ligne et auteur de la confirmation enregistrés (`import_batches.decision_confirmation`, message de ligne, résumé d'historique, compte rendu) ; (4) aucune condition de transition contournée. Tests : intégration (refus sans confirmation, trace) et e2e « décisions déjà prises ». Qui peut confirmer : droits, R-03 (propriétaire).

### H-6 — Documentation partagée
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : coordination
- Posée par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94 — 2026-09-27
- Session destinataire : session_01X5Y37pc8Cgf8nDRpad6wmc
- Question exacte : « Ajouter le module `imports` au journal de `CONTRACTS.md` et au tableau §7 bis d'`ARCHITECTURE.md` ? »
- Contexte : Contrat `imports.*` (8 méthodes), migration `imports.0001_batches` (`import_batches`, `import_rows` immuables), événements `entityKind: 'import'` (`created`, `imports.reverted`) avec `data.summary`, fichiers sources sous `files/imports/<lot>/`.
- Options : (a) mise à jour à l'intégration.
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : REP-20260927-0040-H-6
- Historique des réponses : REP-20260927-0040-H-6
- Travaux : coordination, à l'intégration.

## Journal

- 2026-09-26 — fiche créée par la coordination ; module `imports` pré-câblé.
- 2026-09-26 — session du chantier lancée (`session_01X5Y37pc8Cgf8nDRpad6wmc`). Base constatée verte : `npm ci`,
  `npm run verify` (281 tests, 21 parcours e2e).
- 2026-09-26 — **tranche 1 et 2 (logique pure + backend)** : `src/core/imports/*` (décodage, CSV, conversions,
  correspondances, plan, compte rendu), contrat `imports.*`, module backend (migration `imports.0001_batches`, service).
  Vérifié : `npm run check` → 313 tests (18 unitaires `tests/unit/imports.test.ts`, 14 d'intégration
  `tests/integration/imports.test.ts`). Commit `Import d'un projet déjà commencé (UC-06) : logique pure et backend`.
- 2026-09-26 — **tranche 3 (interface + e2e)** : section « Import » (assistant en 4 étapes), onglet « Imports »
  (lots, détail, annulation, export, documents existants), `tests/e2e/imports.spec.ts` (2 parcours). Vérifié :
  `npm run verify` → 313 tests, 23 parcours e2e verts. Demandes H-1 à H-5 consignées.
- 2026-09-27 — **tranche 4 (XLSX facultatif, sans dépendance)** : `src/core/imports/xlsx.ts` (feuilles, textes
  partagés, styles de date, numéros de série 1900/1904, booléens, formules, erreurs) sur l'utilitaire ZIP et l'analyseur
  XML existants ; choix de la feuille dans l'assistant ; classeur de test construit par `tests/fixtures/imports/xlsx-builder.ts`
  (LibreOffice Calc n'est pas installé dans l'image : pas de fichier produit par un vrai tableur). Vérifié :
  `npm run verify` → 317 tests, 24 parcours e2e (dont 3 `imports.spec.ts`).
- 2026-09-27 — **fin de chantier** : fusion de `origin/claude/cool-curie-c6snmd` (`63c344c`, dont le retrait des
  exemples des méthodes fournies : tests d'import passés sur les méthodes d'exemple `tests/fixtures/example-methods.ts`
  quand ils ont besoin de la charge, du cycle d'achat ou du type « Document »). `npm run verify` → 330 tests,
  26 parcours e2e ; `npm run licenses` → conforme. Compte rendu final ci-dessous.
- 2026-09-27T00:36Z — LIV-20260927-H-REP reçu (réponses H-1 à H-6, protocole des questions `docs/coordination/README.md`).
- 2026-09-27 — **application des réponses** : fusion de `origin/claude/cool-curie-c6snmd` (`0f3e73a`) ; H-1 : onglet
  « Imports » permanent, seule la ligne 176 de `tests/e2e/tranche1.spec.ts` modifiée (« Imports » ajouté,
  « Dépendances » conservé) ; H-5 : décisions importées comme prises signalées, confirmation distincte exigée (interface
  et `imports.execute`), confirmation tracée (colonne `decision_confirmation` ajoutée à `imports.0001_batches`, migration
  non encore fusionnée dans la branche de coordination), e2e « décisions déjà prises » ; demandes reformulées au format
  du protocole. Vérifié : `npm run verify` → 345 tests (36 fichiers), 29 parcours e2e ; `npm run licenses` → conforme.
- 2026-09-27T00:54Z — LIV-20260927-H-INT reçu (intégration de `fa20c1f` dans `fcf2b35` ; H-3 à brancher).
- 2026-09-27 — **H-3 appliquée** : fusion de `origin/claude/cool-curie-c6snmd` (`fcf2b35`) ; provenance « import » des
  documents existants (voir H-3). Vérifié : `npm run verify` → 381 tests réussis + 1 ignoré (écriture d'empreintes de
  migrations, conditionnelle, hors chantier), 37 fichiers, 31 parcours e2e ; `npm run licenses` → conforme.
- 2026-09-27T00:58Z — coordination prévenue (session `session_01DicSTsgHcvBZyier39WbgU`) : déclencheur
  `trig_01DcbFKhFEwAsrkH3Tyc6Umc`, `fired_at` 2026-09-27T00:58:45Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id`
  `cse_01DicSTsgHcvBZyier39WbgU` (livraison prouvée), déclencheur supprimé ; objet : H-3 appliquée (`b9af48f`), branche prête.
- 2026-09-27T01:05Z — LIV-20260927-H-H4 reçu (H-3 intégrée en `a13447e` ; H-4 disponible en `b2337e9`).
- 2026-09-27 — **H-4 appliquée** : fusion de `origin/claude/cool-curie-c6snmd` (`b2337e9`) ; `correlationId` du lot sur
  les mises à jour et transitions d'un import et sur les mises à jour d'une annulation. Vérifié : `npm run verify` →
  382 tests réussis + 1 ignoré (conditionnel, hors chantier), 37 fichiers, 31 parcours e2e ; `npm run licenses` → conforme.
- 2026-09-27T01:09Z — coordination prévenue (session `session_01DicSTsgHcvBZyier39WbgU`) : déclencheur
  `trig_01GX7JionXHQ6Jmx83rXvT3c`, `fired_at` 2026-09-27T01:09:09Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id`
  `cse_01DicSTsgHcvBZyier39WbgU` (livraison prouvée), déclencheur supprimé ; objet : H-4 appliquée (`d509a4b`).
- 2026-09-27T01:12Z — LIV-20260927-H-DEL reçu (H-4 intégrée en `c4f9e72` ; `ItemService.delete` corrélable en `3bcbf93`).
- 2026-09-27 — fusion de `origin/claude/cool-curie-c6snmd` (`3bcbf93`) ; `correlationId` du lot sur la suppression logique
  faite par une annulation ; test : tous les événements d'une annulation portent l'identifiant du lot. Vérifié :
  `npm run verify` → 382 tests réussis + 1 ignoré (conditionnel, hors chantier), 37 fichiers, 31 parcours e2e ;
  `npm run licenses` → conforme. Dernier travail du chantier pour cette vague.
- 2026-09-27T01:15Z — coordination prévenue (session `session_01DicSTsgHcvBZyier39WbgU`) : déclencheur
  `trig_01NkUANfrKXBYymh5t2KAVzb`, `fired_at` 2026-09-27T01:15:53Z, `ROUTINE_RUN_STATUS_SUCCEEDED`, `session_id`
  `cse_01DicSTsgHcvBZyier39WbgU` (livraison prouvée), déclencheur supprimé ; objet : suppression corrélée (`303cec7`).

## Compte rendu final (2026-09-27)

**Statut proposé : « en développement » terminé côté chantier, à intégrer** (l'intégration et le statut « intégré »
relèvent de la coordination).

### UC couverts

- **UC-06** « Les données et documents importés sont prévisualisés, rapprochés et conservés avec leur provenance ;
  les erreurs sont signalées » : objets d'un projet déjà commencé (CSV, XLSX feuille simple) et documents existants
  d'un dossier. Résultats attendus 1 à 4 de la fiche réalisés (4 = annulation d'un lot, proposition).

### Ce qui est livré (résultats vérifiés)

- **Aperçu sans écriture** : le plan (logique pure) est rejoué par les services du noyau dans une transaction
  annulée, avec un point de reprise par ligne : champs obligatoires, contrôles bloquants de la méthode, conditions de
  transition et révisions sont vérifiés exactement comme à l'exécution ; aucun objet, événement, compteur ou fichier
  n'est conservé (test « n'écrit rien », e2e : aucun projet avant confirmation).
- **Aucune correction silencieuse** : date inexistante, année sur deux chiffres, heure non nulle, nombre ambigu ou
  pourcentage, option ou statut inconnus, référence introuvable, valeurs hors colonne, erreur de formule → erreur
  avec ligne, colonne et motif ; correspondances (colonnes, statuts, phases, options) proposées puis modifiables,
  « laisser vide » seulement par choix explicite.
- **Rapprochement** par référence du projet puis par titre normalisé ; titre porté par plusieurs objets → aucun
  rapprochement proposé ; doublons dans le fichier (même référence, ou même titre) signalés et ignorés par défaut ;
  décision par ligne (créer, mettre à jour, ignorer) choisie par l'humain.
- **Exécution confirmée** par empreinte : fichier, correspondances, décisions ou objets du projet modifiés depuis
  l'aperçu → refus `CONFLICT`, rien d'écrit. Une seule transaction ; statut atteint par les transitions déclarées
  du workflow (commentaire d'import quand il est obligatoire, jamais de dérogation) ; nouveau projet créé seulement
  à ce moment.
- **Provenance** : objets créés `{ kind: 'import', importId, sourceLabel: « fichier, ligne N (référence d'origine
  « T-4 ») » }` affichée dans la fiche ; mises à jour tracées (historique du noyau + résultat de ligne avec valeurs
  d'avant) ; fichier source conservé en lecture seule sous `files/imports/<lot>/` avec son empreinte SHA-256 ;
  lot (qui, quand, fichier, correspondances et décisions confirmées, résultats) visible dans l'onglet « Imports » et
  l'historique du projet (`data.summary`) ; compte rendu exportable en CSV (UTF-8 avec BOM, `;`).
- **Annulation d'un lot** (proposition) : objets créés supprimés (suppression logique), objets mis à jour remis à
  leurs valeurs d'avant, motif obligatoire, tracée ; refusée avec motifs si un objet a été modifié ou supprimé depuis,
  si l'import a changé un statut (à défaire par le workflow), si le projet est clôturé, ou pour un lot de documents.
- **Documents existants** : dossier choisi → fichiers listés (temporaires et vides écartés, rapprochement par titre)
  → import fichier par fichier par `documents.importFile` → lot `documents` tracé et compte rendu.
- **Formats** : CSV UTF-8 (avec ou sans BOM), Windows-1252, UTF-16 LE avec BOM ; séparateurs `;`, `,`, tabulation
  (détectés, modifiables) ; guillemets, séparateurs et retours à la ligne dans les champs ; lignes vides ignorées et
  comptées ; dates `JJ/MM/AAAA` et ISO ; nombres `1 234,5`, `1.234,5`, `1234.5`. **XLSX** (facultatif) sans
  dépendance : feuille choisie, textes partagés, dates au format date (systèmes 1900 et 1904), booléens, formules
  (valeur enregistrée), erreurs signalées. `.xls`, `.ods`, `.xlsm`, `.xlsb` refusés avec explication.

### Fichiers (tous attribués au chantier)

- Contrat : `src/core/contracts/api/imports.ts` (`imports.preview`, `execute`, `list`, `get`, `revert`,
  `exportReport`, `scanDocuments`, `recordDocuments`).
- Logique pure : `src/core/imports/{encoding,csv,convert,mapping,plan,report,xlsx,index}.ts`.
- Backend : `src/backend/modules/imports/{index,migrations,service}.ts` (migration `imports.0001_batches`).
- Interface : `src/renderer/features/imports/{index.tsx,ImportsPage.tsx,ImportWizard.tsx,ImportsTab.tsx,BatchReport.tsx,DocumentsImport.tsx,imports.css}`.
- Tests : `tests/unit/imports.test.ts` (21), `tests/integration/imports.test.ts` (15), `tests/e2e/imports.spec.ts`
  (4 parcours), ligne 176 de `tests/e2e/tranche1.spec.ts` (autorisée par la réponse H-1), `tests/fixtures/imports/{legacy.ts,xlsx-builder.ts}`.
- Fiche : `docs/chantiers/H-import.md`.

### Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| `npm ci` puis `npm run verify` (base, avant tout changement) | vert : 281 tests, 21 parcours e2e |
| `npm run check` (tranches 1-2) | vert : 313 tests |
| `npm run verify` (tranche 3, puis tranche 4) | vert : 313 tests / 23 e2e, puis 317 tests / 24 e2e |
| fusion `origin/claude/cool-curie-c6snmd` (`63c344c`) puis `npm run verify` | vert : 330 tests (35 fichiers), 26 parcours e2e |
| fusion `origin/claude/cool-curie-c6snmd` (`0f3e73a`), réponses H-1 et H-5 appliquées, `npm run verify` | vert : 345 tests (36 fichiers), 29 parcours e2e |
| fusion `origin/claude/cool-curie-c6snmd` (`fcf2b35`), H-3 appliquée, `npm run verify` | **vert : 381 tests + 1 ignoré (37 fichiers), 31 parcours e2e, frontières conformes** ; `npm run licenses` conforme |
| `npm run licenses` | **conforme** ; aucune dépendance ajoutée (`package.json` inchangé) |

Parcours e2e (`tests/e2e/imports.spec.ts`, Electron réel, dialogues natifs simulés) : (1) CSV Windows-1252 à
point-virgule d'un projet déjà commencé → nouveau projet → correspondances (dont un statut choisi par l'humain) →
aperçu avec une erreur signalée (date inexistante) et rien d'écrit → import → compte rendu exporté → objets visibles
dans la liste et le Kanban avec leur provenance dans la fiche → lot et historique → relance : tout est conservé ;
(2) projet existant : mise à jour rapprochée par titre avec avant/après → annulation motivée du lot → documents
existants d'un dossier importés et tracés ; (3) classeur XLSX : choix de la feuille, dates du tableur, import ;
(4) décisions déjà prises : signalées, bouton d'import bloqué tant que la confirmation distincte n'est pas cochée,
confirmation tracée dans le compte rendu et l'historique.

### Limites connues

- XLSX vérifié sur des classeurs construits à la main conformes à la structure d'Excel ; **aucun fichier produit par
  Excel ou LibreOffice** n'a pu être testé (LibreOffice Calc absent de l'image). À vérifier sur le poste Windows.
- XLSX : cellules fusionnées, plusieurs tableaux dans une feuille, formules non recalculées (valeur enregistrée).
- Rapprochement ambigu (plusieurs objets de même titre) : pas de choix de l'objet cible dans l'aperçu ; l'humain
  peut créer ou ignorer.
- Mise à jour : une cellule vide conserve la valeur existante (pas d'effacement par import, sauf « laisser vide »
  choisi pour une option).
- Champs calculés jamais importés (recalculés par le noyau) ; champs `reference` : référence d'un objet déjà présent
  dans le projet uniquement (pas d'une ligne du même fichier).
- Documents : import non annulable par lot, sous-dossiers non parcourus (provenance « import » en place depuis H-3).
- Libellé brut de l'action `imports.reverted` dans l'historique jusqu'aux libellés de la coordination (H-2) ;
  jusqu'à 5 000 lignes et 10 Mo par import.

### Décisions encore ouvertes

- H-5 : réponse de la coordination = hypothèse technique réversible (appliquée) ; qui peut confirmer un import relève
  des droits (R-03, décision du propriétaire).
- Commentaire automatique « Import : statut repris de … » sur les transitions à commentaire obligatoire —
  hypothèse, à confirmer.
- Toutes les demandes H-1 à H-6 sont traitées ou répondues.


13 octobre 2026 — Adaptation COORD bornée après ajout des formats de bases :
le libellé de l’assistant est désormais « Fichier à importer ». Les sélecteurs
de tests sont actualisés, assertions conservées : trois occurrences dans
tests/e2e/imports.spec.ts (ancien H clos), une dans tests/qualite/import-utf16.spec.ts
(Q). Revue A/B favorable avant édition, aucun ancien périmètre relancé.
Source et tests backend inchangés ; reprises de la suite Electron et des cinq
cas UTF-16 distinctes du verify9 rouge conservé.

## Reprise ciblée du 13 octobre 2026 — P-6 et revue B

COORD reprend tests/unit/check-package.test.ts et tests/unit/check-package-extra-resources.test.ts. Les helpers run(dir) fournissent les composants préparés exacts juste avant le CLI ; les inspections synchrones restent intactes. SheetJS sur les deux cibles, ONE Linux seulement sur Linux. Aucune exemption du contrôleur.

Revue B indépendante favorable sur ce découpage ; première non-régression : 4 279 réussis, 8 échecs, 35 ignorés, preuves conservées. Aucun test actif pendant cette édition.
