# RES-PERS — Personnes reconnues dans la charge

- **Branche** : `claude/res-pers`
- **UC** : UC-18, UC-16, UC-20, UC-36
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Remplacer le nom tapé à la main par une **personne choisie dans une liste** : liste des personnes de l'espace (nom, compte lié facultatif ; aucune autre donnée personnelle — minimisation), proposée dans tout champ « personne » (en équipe, les comptes actifs comme aujourd'hui, plus les personnes sans compte), reconnaissance des variantes d'un même nom (« J. Martin » et « Jean Martin ») avec **fusion proposée et confirmée** par la personne, jamais automatique ; la charge du projet et celle du portefeuille regroupent par personne. Reprise des fonctions `UC16.personne-comptes` (transférée de PIL, session sans activité) et du regroupement par personne de `UC18.charge-projet`. Tant que le partage en équipe est en pause, la liste n'est pas répliquée entre postes : écris en demande ce qu'il faudrait, sans toucher `src/backend/modules/sync/**` ni `src/core/sync/**`.

## Résultats attendus

Liste des personnes, choix dans les champs, fusion confirmée, charge regroupée (projet et portefeuille), prouvés par e2e ; guide ch. 6.

## Fichiers attribués (seuls modifiables)

- `src/core/people/**`
- `src/backend/modules/people/**`
- `src/core/contracts/api/people.ts`
- `src/renderer/features/people/**`
- `src/renderer/components/PersonInput.tsx`
- `src/renderer/components/people-context.tsx`
- `src/core/finance/workload.ts`
- `src/core/portfolio/workload.ts`
- `tests/unit/res-pers-*.test.ts`
- `tests/integration/res-pers-*.test.ts`
- `tests/unit-web/res-pers-*.test.ts`
- `tests/e2e/res-pers-*.spec.ts`
- `docs/chantiers/RES-PERS-PERSONNES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- src/core/contracts/api/index.ts (lignes d’assemblage nécessaires)
- src/backend/modules/registry.ts et src/renderer/features/registry.ts (inscription)
- src/renderer/shell/WorkspaceLayout.tsx (contexte des personnes)
- src/backend/modules/finance/service.ts, src/backend/modules/portfolio/service.ts (regroupement par personne, zone SEC)
- src/renderer/features/finance/WorkloadTab.tsx, src/renderer/features/portfolio/WorkloadPanel.tsx
- docs/guide/06-risques-budget.md (paragraphe des personnes)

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

## Précisions du moment A pour RES-PERS

- **Réutilise l'existant** : signalement des variantes de noms (`src/core/portfolio/workload.ts`, vers les l. 54-86,
  `UC21.charge-partagee`), personnes sans compte du calendrier de travail (`src/core/contracts/api/workcal.ts`, vers les
  l. 86-100), comparaison des noms (`sameName`, `workcal-resolve.ts`). Pas de quatrième façon de comparer les noms.
- **Fusion par alias** dans le module `people` : **aucune réécriture des éléments** (`src/backend/modules/core/**` reste
  intact) ; la désignation (`designation.ts`) et « Mon travail » lisent l'alias. Une fusion suit aussi les jours de travail rattachés au nom.
- Passages bornés permis, annoncés : `src/renderer/shell/WorkspaceLayout.tsx` (contexte des personnes),
  `src/backend/modules/registry.ts` et `src/renderer/features/registry.ts` (inscription), `src/core/contracts/api/index.ts`
  (les lignes d'assemblage nécessaires), `src/backend/modules/finance/service.ts` et `src/backend/modules/portfolio/service.ts`
  (zone SEC, regroupement par personne), `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx`.
- La session PIL est **sans activité, en pause** (sa clôture reste une question au propriétaire) ; la ligne `UC16.personne-comptes`
  couvre aussi UC-20 et UC-36. Libellé à l'écran : « Liste des personnes » (« personnes reconnues » est déjà pris par la signature).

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
