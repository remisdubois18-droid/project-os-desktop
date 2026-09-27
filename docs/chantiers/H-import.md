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
- Aucune IA ni réseau ; aucune règle métier propre à une organisation (en particulier aucune règle Exempleville) ; ne pas
  réintroduire `Expression_Besoin`.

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

| N° | Demande | Contournement en place |
|---|---|---|
| H-1 | Onglet « Imports » disponible pour tout projet : `tests/e2e/tranche1.spec.ts:176` (hors chantier) fige la liste exacte des onglets d'un projet de méthode vierge. Proposition : ajouter « Imports » à cette liste, puis rendre l'onglet permanent. | L'onglet est affiché si la méthode a un type de trait `document` ou si le projet contient un objet importé ; sinon, l'import se lance depuis la section « Import » (projet existant). |
| H-2 | Libellés d'historique : ajouter `imports: 'import'` à `MODULE_LABELS` (`features/projects/history-text.ts`) pour l'action `imports.reverted`, et `import: 'Import'` aux libellés d'entité du Journal (`features/history/JournalPage.tsx`). | L'événement du lot utilise l'action `created` (« création ») ; les deux événements portent un résumé français `data.summary`, affiché par l'historique du projet. L'annulation apparaît avec le libellé brut `imports.reverted` suivi de son résumé. |
| H-3 | Provenance des documents importés : `documents.importFile` n'accepte pas de provenance ; les documents importés portent `{ kind: 'manual' }`. Proposition : paramètre facultatif `origin` (`{ kind: 'import', importId, sourceLabel }`) dans le contrat `documents.*` (chantier D ou coordination). | Le lot `documents` (`imports.recordDocuments`) trace fichier → objet, qui et quand ; visible dans l'onglet « Imports » et l'historique. |
| H-4 | Corrélation des mises à jour : `ItemService.update` n'accepte pas de `correlationId` (création et transition non plus pour la transition). Proposition : paramètre facultatif côté service (pas dans l'API) pour relier les événements d'un lot. | Les créations sont corrélées au lot ; les mises à jour et transitions sont tracées dans `import_rows` (objet, révision, valeurs d'avant) et le commentaire de transition cite le fichier et la ligne. |
| H-5 | **Arbitrage** : `CONTRACTS.md` §2 règle 5 (« ce qui vient d'un import et doit devenir officiel passe par `proposals.create` ») et le principe de cette fiche (aperçu puis exécution confirmée). Interprétation retenue (hypothèse) : la confirmation humaine de l'aperçu vaut validation ; les objets importés gardent la provenance `import`. Point sensible : une décision déjà prise dans l'ancien outil (statut « Prise ») est importée comme telle. À confirmer ou à restreindre (ex. types de trait `decision` → propositions). | Aucun ; l'aperçu montre le statut visé et les étapes du workflow, et l'import ne contourne aucune condition de transition. |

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
  Reste à faire : fusion de la dernière branche de coordination, `npm run verify`, `npm run licenses`, compte rendu.
