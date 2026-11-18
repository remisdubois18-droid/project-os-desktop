# PLAN-PDF — Imprimer et exporter le planning du projet en PDF

- **Branche** : `claude/plan-pdf`
- **UC** : UC-16
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 2, Sonnet 5.5, effort moyen
- **Mission** : Exporter et imprimer en PDF la **frise du projet** (vue Planning) telle qu'affichée (échelle, regroupement, filtre), sur le modèle de l'export du tableau Kanban (`documents.exportBoardPdf`, `KanbanPrintDialog.tsx`) : méthode nouvelle `documents.exportTimelinePdf` (ce chantier est le seul à modifier `src/core/contracts/api/documents.ts` pendant D-253), format A4 ou A3 paysage, pages numérotées, titre du projet et date, mêmes refus de destination que les autres exports.

## Résultats attendus

Bouton « Exporter en PDF… » de la vue Planning ; PDF réel écrit à l'emplacement choisi (e2e) ; guide ch. 4.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/views/TimelineView.tsx`
- `src/renderer/features/projects/views/TimelinePrintDialog.tsx`
- `src/renderer/features/projects/views/timeline-print-messages.ts`
- `src/backend/modules/documents/timeline-pdf*.ts`
- `src/core/documents/timeline-print*.ts`
- `src/core/contracts/api/documents.ts`
- `tests/unit/plan-pdf-*.test.ts`
- `tests/integration/plan-pdf-*.test.ts`
- `tests/e2e/plan-pdf-*.spec.ts`
- `docs/chantiers/PLAN-PDF-PLANNING.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrée de la méthode nouvelle seulement)
- src/backend/modules/documents/index.ts (inscription du gestionnaire seulement)
- docs/guide/04-projets-vues.md (paragraphe de l’export)

## Règles de la session (communes aux chantiers de D-253)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour PLAN-PDF

- **Deux boutons PDF cohabitent sur la vue Planning** : l'existant « Exporter la vue » (un tableau, `UC23.export-pdf`) et le
  nouveau « Exporter la frise en PDF… » (la frise telle qu'affichée). Dis-le à l'écran par leurs libellés.
- Réutilise `print-html.ts`, `prepareExportTarget` et l'impression intégrée (`ctx.print`) comme l'export du tableau Kanban.
- **A4 paysage seulement** : le port d'impression n'accepte que l'A4 (`print-gate.ts`) ; l'A3 va en demande.
- « Inscription du gestionnaire » dans `src/backend/modules/documents/index.ts` comprend la liste `uncapturedMethods`.
- La branche non intégrée de la session SD (`9dcfad41`, en pause) touche aussi `documents.ts` : elle repartira après toi.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

(aucune)

## Questions au propriétaire

(aucune)

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
