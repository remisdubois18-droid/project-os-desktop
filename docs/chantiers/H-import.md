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

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination ; module `imports` pré-câblé.
