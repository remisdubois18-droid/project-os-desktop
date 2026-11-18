# CONN-JT — Connecteurs Jira Cloud et Trello en lecture

- **Branche** : `claude/conn-jt`
- **UC** : UC-39
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Construire les connexions directes **en lecture seule** vers Jira Cloud (projets, tickets et leurs champs utiles) et Trello (tableaux, listes, cartes), sur le modèle de Redmine : descripteur REST (`src/core/connectors/descriptor.ts`, `descriptors/redmine.ts`), clé ou jeton gardé au coffre, aperçu exact puis accord explicite, correspondance de champs vers les éléments du projet, aucun envoi hors des appels nécessaires. Essais contre un **serveur simulé** ; aucun vrai compte (l'essai réel se fera avec un compte gratuit du propriétaire). Levée de la pause des connecteurs pour ces deux outils seulement (décision du propriétaire du 2026-11-18, D-253).

## Résultats attendus

Jira et Trello passent de « conçus » à « essayés sur serveur simulé » au catalogue ; parcours e2e de connexion, aperçu, accord et lecture ; guide ch. 12 complété.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/jira.ts`
- `src/core/connectors/descriptors/trello.ts`
- `src/core/connectors/catalog/jira.ts`
- `src/core/connectors/catalog/trello.ts`
- `tests/unit/conn-jt-*.test.ts`
- `tests/integration/conn-jt-*.test.ts`
- `tests/e2e/conn-jt-*.spec.ts`
- `tests/fixtures/conn-jt/**`
- `docs/chantiers/CONN-JT-JIRA-TRELLO.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/connectors/descriptors/index.ts (une ligne par descripteur)
- docs/guide/12-connecteurs-assistants.md (une section « Jira et Trello »)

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

## Précisions du moment A pour CONN-JT

- **Jira d'abord, en entier.** **Trello en étape de faisabilité seulement** : sa forme d'authentification (clé et jeton,
  ou en-tête `Authorization: OAuth …`) n'est pas acceptée par le descripteur actuel (`src/core/connectors/descriptor.ts`,
  `remote.ts`) et le mode d'authentification est dans le contrat `connectors.ts` (attribué à CONN-M365) : écris ce qu'il
  faudrait en demande, avec un essai rouge qui le montre, et n'écris pas le connecteur Trello avant la réponse.
- Jira et Trello étaient prévus par la session CF (CF2-1, CF2-3) : **transférés à CONN-JT** (fiche CF annotée).
- `src/core/connectors/catalog.ts` n'est **pas** à modifier : les entrées Jira et Trello y sont déjà branchées ; seul ton
  fichier `catalog/jira.ts` (et `trello.ts` après la réponse) change.
- `src/core/connectors/descriptors/index.ts` : tu peux modifier sa liste (ligne unique) pour y ajouter `jira`.
- Le serveur simulé et ses profils vont sous `tests/fixtures/conn-jt/**` (pas dans `tests/helpers/simulated/`, zone CF).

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
