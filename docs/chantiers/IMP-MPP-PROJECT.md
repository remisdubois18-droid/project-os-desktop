# IMP-MPP — Import des fichiers .mpp de MS Project

- **Branche** : `claude/imp-mpp`
- **UC** : UC-06
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Lire les fichiers `.mpp` de MS Project. **Étape 1, avant tout code** : évaluer la licence de MPXJ (LGPL 2.1 annoncée) et de ses dépendances, l'écrire dans `docs/formats/MPP.md` ; adoption seulement comme composant **séparé, non modifié, facultatif**, lancé dans un processus à part, préparé sur le poste comme le lecteur Access (`npm run prepare:access`, JDK 21) — si un doute juridique reste, arrête-toi à l'étape 1 et écris la question au propriétaire. Étape 2 : lecture des tâches, dates, durées, jalons, dépendances (avec leur type et décalage, gardés dans des champs) et ressources vers l'assistant d'import existant ; refus clairs (fichier protégé, version inconnue, composant absent) ; aucun envoi réseau.

## Résultats attendus

`.mpp` lu par l'assistant d'import comme `.xml` et `.mpx` ; matrice des formats à jour ; composant préparable et absent sans gêne ; guide ch. 10.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/mpp*.ts`
- `src/core/imports/mpp*.ts`
- `src/core/imports/formats-extra.ts`
- `scripts/prepare-mpp.mjs`
- `tests/unit/imp-mpp-*.test.ts`
- `tests/integration/imp-mpp-*.test.ts`
- `tests/e2e/imp-mpp-*.spec.ts`
- `tests/fixtures/imports/mpp/**`
- `docs/formats/MPP.md`
- `docs/chantiers/IMP-MPP-PROJECT.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- package.json (une ligne de script `prepare:mpp`)
- src/backend/modules/imports/service.ts (branche `.mpp` seulement, zone SEC)
- docs/guide/10-import.md (paragraphe `.mpp`)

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

## Précisions du moment A pour IMP-MPP

- L'évaluation de MPXJ est à toi seul (retirée de BAO-0) ; pars de `DEPENDENCIES.md` (vers les l. 185-197) et de
  `docs/analyse-2026-10-05-inventaire-bibliotheques.md` (vers la l. 95).
- Le refus actuel des `.mpp` est dans `src/backend/modules/imports/service.ts` (vers les l. 344-346, zone de la session SEC) :
  passage **borné à la branche `.mpp`**, annoncé. La déclaration du format est dans `src/core/imports/formats-extra.ts`
  (attribué) ; `src/core/imports/formats.ts` n'est **pas** attribué. Si `inventory.ts` ou `pieces.ts` doivent changer, demande.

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
