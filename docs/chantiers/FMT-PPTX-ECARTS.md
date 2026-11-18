# FMT-PPTX — Écarts de données dans les présentations

- **Branche** : `claude/fmt-pptx`
- **UC** : UC-28
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Lever la limite « présentations : non prises en charge » de la relecture des écarts (Demande 1 de `docs/chantiers/FIN-D-FORMATS.md`) : relire les données d'un projet reportées dans une présentation générée (`.pptx`) et signaler les écarts avec leur provenance, **sans pseudo-relecture** (règle de FIN-D : une comparaison sans repère inventerait des écarts — il faut des repères posés à la génération). Le contrat `src/core/contracts/api/documents.ts` n'est **pas** attribué à ce chantier (il l'est à PLAN-PDF) : écris le type d'échange voulu en demande, construis le reste derrière des types du domaine (`src/core/documents/`).

## Résultats attendus

Écarts d'une présentation relus avec provenance et report confirmé, comme pour DOCX, ODT, XLSX et ODS ; matrice des formats à jour ; demande de contrat écrite.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/pptx.ts`
- `src/backend/modules/documents/pptx-divergence*.ts`
- `src/core/documents/pptx-divergence*.ts`
- `tests/unit/fmt-pptx-*.test.ts`
- `tests/integration/fmt-pptx-*.test.ts`
- `tests/e2e/fmt-pptx-*.spec.ts`
- `tests/fixtures/documents/pptx-divergence/**`
- `docs/chantiers/FMT-PPTX-ECARTS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/formats/documents.ts (lignes `.pptx` seulement)
- src/core/presentations/drawingml.ts (pose des repères seulement)
- docs/guide/08-documents-modeles.md (paragraphe des écarts)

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

## Précisions du moment A pour FMT-PPTX

- **Étape 1, faisabilité, avec arrêt** : vérifier qu'un repère posé à la génération (DrawingML, `src/core/presentations/drawingml.ts`)
  survit à un enregistrement par LibreOffice Impress (essayable ici) ; PowerPoint ne peut pas être essayé : écris-le comme
  limite de preuve. Si aucun repère ne survit de façon sûre, **arrête-toi** et écris la question au propriétaire (garder la
  limite affichée, ou une autre voie) : jamais de relecture sans repère.
- `src/core/presentations/drawingml.ts` : passage borné à la pose des repères, annoncé.
- La « Demande 1 » de FIN-D est un **type de contrat** (`documents.ts`, attribué à PLAN-PDF) : écris-la en demande ; construis
  derrière des types du domaine.
- Déclaration du format : les lignes `.pptx` de `src/core/formats/documents.ts` (passage borné) ; la matrice est régénérée par l'orchestrateur.
- Les fichiers `src/backend/modules/documents/**` sont dans la zone de la session SD (en pause) : passage annoncé à sa fiche par l'orchestrateur.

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
