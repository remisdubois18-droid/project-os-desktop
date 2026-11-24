# BAO-19 — Agile dans le produit : sprint, totaux de points, vélocité, burndown

- **Préalables** : aucun bloquant. BAO-6 (enveloppe des graphiques ECharts) est intégré et clos (D-257). BAO-19 est le **seul
  titulaire** des ajouts au modèle de graphique commun pendant D-259 (forme `shape: 'line'`, trait pointillé, unité `count`) ;
  BAO-22, BAO-24 et BAO-7 les emploient sans modifier `components/chart/**` et écrivent une demande s'il leur manque quelque
  chose (décision de la coordination, entrée CH inscrite par elle au registre). Livre ces ajouts dans un **commit séparé, en
  tête de l'étape 3** (essais `bao19-graphique-*` et `bao-6-*` verts sans modification), pour qu'ils soient intégrés avant le reste.
- **Branche** : `claude/bao-19-agile`
- **UC** : UC-16 (une vue de plus sur les mêmes éléments : sprints et points), UC-11 (calculs reproductibles : totaux, vélocité,
  burndown), UC-07 en partie (le bloc `modules.agile` rend l'outil utilisable par toute méthode, sans code propre à une méthode)
- **État** : actif — session lancée le 2026-11-19 (moment A de D-259) ; étapes 1 à 3 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen (confirmé par la coordination). Raison : un calcul nouveau du noyau,
  une lecture de l'historique sous les droits et un graphique ; ni sécurité, ni droit nouveau, ni donnée personnelle nouvelle
  (pas de niveau 3) ; pas assez routinier pour le niveau 2.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Duplication, agile, alertes » parmi les
  outils utiles. Ligne BAO-19 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 48) : « Agile dans le produit :
  sprint, totaux de points, vélocité, burndown » ; ce qui manque : « seulement des types de méthodes de la bibliothèque » ;
  taille « moyen (après BAO-6) ».

  Vérifié dans le code (tête `4963815d`) : les sprints et les points n'existent **que comme types et champs** de méthodes de la
  bibliothèque, jamais installées d'office (`src/core/methods/library/index.ts` l. 1-8). Exemples : « Scrum : itérations
  courtes » 2.0.0 (`iterations-courtes-2.0.0.ts` : type `sprint` l. 61-90 avec les rôles `start`/`due` ; champ `estimation`
  « Estimation (points) » l. 55 et référence `sprint` l. 56 sur le type `histoire`) ; même forme dans `agile-1.0.0.ts`
  (`iteration`), `hybride-1.0.0.ts`, `safe-1.0.0.ts` ; `agilepm-1.0.0.ts` estime en jours (`periode`). Aucun calcul de
  totaux, de vélocité ni de burndown n'existe (`git grep -i "burndown\|vélocité"` sur `src/` : rien). Aucune branche non
  intégrée ne porte ce travail (recherche par nom et par message de commit).

  **Principe imposé** : aucune règle d'une méthode n'est codée dans le noyau. Une méthode reste un pack : elle **déclare**, dans
  un bloc `modules.agile`, quel type est le sprint, quel type porte les points, quel champ donne les points et quel champ relie
  l'élément à son sprint. Sans bloc, l'outil ne s'affiche pas. Aucun nom de type (`sprint`, `histoire`…) n'apparaît dans le code.

  À construire en **trois étapes, chacune livrable seule**, dans cet ordre :
  1. **Bloc `modules.agile`** : lecture et contrôle purs dans le noyau ; contrôle à la publication de la méthode (module backend
     sans méthode d'API) ; insertion guidée dans le brouillon du Studio, où la personne choisit elle-même les types et les champs.
  2. **Onglet « Sprints » du projet** : pour chaque sprint, total des points engagés, faits et restants ; points du carnet hors
     sprint ; vélocité des sprints terminés (tableau, et barres « engagé / fait » par l'enveloppe de BAO-6).
  3. **Burndown d'un sprint** : courbe des points restants jour par jour, sur les jours de travail de l'équipe, avec la ligne
     idéale ; tableau équivalent et phrase lisible par un lecteur d'écran.

## Résultats attendus

- **Étape 1.** `src/core/agile/config.ts` lit et contrôle le bloc : types et champs désignés existent, le champ des points est de
  type `number`, la référence vise bien le type sprint, le type sprint a les rôles `start` et `due`. Essai :
  `tests/unit/bao19-config.test.ts` (bloc absent, valide, chaque erreur avec son chemin `modules.agile.…`), rouge d'abord.
- **Étape 1.** Une méthode dont le bloc est faux ne se publie pas ; le problème s'affiche dans « Vérifier » du Studio. Essai :
  `tests/integration/bao19-publication.test.ts` (`methods.validate` montre le problème, `methods.publish` refuse, une méthode
  sans bloc se publie comme avant).
- **Étape 1.** `methods.importDefinition` n'émet que des avertissements (`src/backend/modules/types.ts` l. 758-763) et un poste
  plus ancien ne contrôle pas le bloc : une méthode **publiée** peut porter un bloc faux. Bloc présent mais invalide : onglet
  masqué, aucune exception. Essais `bao19-config` « bloc invalide dans une méthode publiée » et « un poste sans module agile
  accepte la définition (`validateMethodDefinition`) et conserve le bloc à l'enregistrement du Studio ».
- **Étape 1.** Dans le brouillon d'une méthode, l'emplacement « Suivi agile » (onglet « Types d'objets ») écrit le bloc d'après
  les choix de la personne ; rien n'est enregistré avant « Enregistrer ». Essai : `tests/unit/bao19-insertion.test.ts` (brouillon
  rendu valide par `validateMethodDefinition`, autres blocs conservés) et e2e de l'étape 2.
- **Étape 2.** `src/core/agile/sprints.ts` (pur, sans horloge ni base) rend, par sprint : points engagés, faits, restants, éléments
  sans points ; points du carnet hors sprint ; vélocité de chaque sprint terminé et moyenne des N derniers (N lu dans le bloc).
  Essai : `tests/unit/bao19-sprints.test.ts`, au moins trois mutations tuées (ex. compter un élément annulé, oublier un
  élément sans points, prendre un sprint non terminé dans la moyenne).
- **Étape 2.** L'onglet « Sprints » s'affiche seulement si le bloc est valide ; il montre les totaux, la vélocité (tableau, et
  barres « engagé / fait » avec tableau équivalent) ; un clic sur un sprint ou un élément ouvre sa fiche. Essai :
  `tests/e2e/bao19-sprints.spec.ts` sur le produit construit (méthode avec bloc publiée, deux sprints, totaux lus à l'écran,
  thème sombre, aucune requête hors du poste).
- **Étape 3.** `src/core/agile/burndown.ts` (pur) rend, pour un sprint, les jours de travail du début à la fin et les points
  restants de chaque jour, d'après l'état de chaque élément à la fin de ce jour (voir « Burndown ») ; ligne idéale du total à
  zéro ; la date du jour est un paramètre, les jours futurs valent `null`. Essai : `tests/unit/bao19-burndown.test.ts` (élément
  rouvert puis refait, élément fait avant le début, jour non travaillé, sprint sans dates, migration de méthode qui change
  l'état ; mutations tuées, dont : jour futur dessiné à 0, migration ignorée).
- **Étape 3.** Le burndown s'affiche dans l'onglet, avec tableau équivalent et phrase écrite par le produit ; sans droit de lire
  tout l'historique (voir « Burndown »), une phrase le dit et rien n'est appelé. Essai : e2e (`tests/e2e/bao19-burndown.spec.ts`) et
  `tests/unit-web/bao19-*.test.tsx` pour le cas « droit refusé » (aucun appel `history.list`).
- **Toutes étapes.** `npm run typecheck`, `npm run lint:boundaries` et les essais de BAO-6 (`tests/unit/bao-6-*`,
  `tests/unit-web/bao-6-*`) restent verts **sans modification**. Guide : une section « Les sprints » au chapitre 4.

## Fichiers attribués (seuls modifiables)

- `src/core/agile/**`
- `src/backend/modules/agile/**`
- `src/renderer/features/agile/**`
- `tests/unit/bao19-*.test.ts`
- `tests/integration/bao19-*.test.ts`
- `tests/unit-web/bao19-*.test.ts`
- `tests/unit-web/bao19-*.test.tsx`
- `tests/e2e/bao19-*.spec.ts`
- `tests/fixtures/bao19/**`
- `docs/chantiers/BAO-19-AGILE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` (coordination) : une ligne d'import `import { agileModule } from './agile';` et une ligne
  `agileModule,` dans `BACKEND_MODULES`, toutes deux **après** celles de `peopleModule` (l. 37 et l. 74) et des modules ajoutés
  par les chantiers déjà intégrés, avant `techLogModule`. Rien d'autre. Plusieurs chantiers de D-259 ajoutent ici une ligne :
  l'orchestrateur fixe l'ordre à l'intégration.
- `src/renderer/features/registry.ts` (coordination) : une ligne d'import de `agileFeature` et `agileFeature,` dans `FEATURES`,
  après `peopleFeature` (l. 26 et l. 54) et les ajouts déjà intégrés. Rien d'autre.
- `docs/guide/04-projets-vues.md` : une section nouvelle « ### Les sprints » **après** la section « ### Le Gantt » (l. 961) et
  avant « ## Exporter une vue » (l. 977). Aucune phrase existante modifiée.

## Passages bornés

La zone des graphiques (`UC18.graphiques`, `src/renderer/components/chart/**`) appartient à BAO-6, **clos** : la coordination
accorde ce passage à BAO-19, **seul titulaire** des ajouts au modèle commun pendant D-259 (BAO-22, BAO-24, BAO-7 les
emploient sans les modifier), en un commit séparé en tête de l'étape 3. Chaque ajout est **facultatif et additif** : un graphique de BAO-6 rend la même
option qu'avant, au caractère près (les essais `bao-6-*` le prouvent sans être modifiés).

- `src/renderer/components/chart/echarts-setup.ts` : ajouter `LineChart` à l'import de `echarts/charts` (l. 7) et à la liste
  de `echarts.use` (l. 12). Rien d'autre. La portée d'import de `scripts/dependency-scopes.mjs` (l. 29) l'admet déjà : ne la
  touche pas.
- `src/renderer/components/chart/model.ts` : une propriété facultative `shape?: 'bar' | 'line'` (et, si besoin, `dashed?: boolean`)
  dans `ChartSeries` (l. 18-24) ; une forme nouvelle de `ChartUnit` (l. 16) pour une quantité avec son libellé (ex.
  `{ kind: 'count'; label: string }`, « 12 points ») ; `valueText` (l. 49-51) est un ternaire sur une ligne : réécris la l. 50
  en `switch`, rendu identique pour `amount` et `percent`. Aucune autre ligne existante n'est modifiée.
- `src/renderer/components/chart/option.ts` : dans `buildOption` (l. 30-99), `type: 'line'` quand `shape === 'line'` (sans
  `barMaxWidth` ni `borderRadius`), trait pointillé pour `dashed` ; une série `line` rend `null` comme un trou
  (`connectNulls: false`), jamais 0. L'axe part déjà de 0 (`option.ts` l. 48) : rien à ajouter. Les séries sans `shape` restent
  des barres identiques.
- Couleurs : réutilise les rôles existants (`planned` pour la ligne idéale, `actual` pour le reste). **Aucun** jeton nouveau
  dans `src/renderer/styles.css` (zone de la coordination). S'il en fallait un, écris une demande.

## Règles de la session (communes aux chantiers de D-259)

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

## Précisions du moment A pour BAO-19

**Forme du bloc `modules.agile` (proposition, à fixer à l'étape 1)**

- Suis le modèle des blocs `modules.risks` et `modules.finance` : lecture ouverte, contrôle strict, problèmes rendus comme des
  données avec un chemin (`src/core/risks/config.ts` l. 39, `src/core/finance/config.ts` l. 56 et l. 104-139 ; lecture de la définition par
  `readDeclared`, `core/domain/method-reader.ts` l. 184). Ne recopie pas leur code : importe les aides communes (règle CH-12).
- Contenu proposé : `sprintType` (type dont les rôles `start` et `due` donnent les dates) ; `items` : une ou plusieurs entrées
  `{ typeKey, pointsField, sprintField }` (champ `number` des points, champ `reference` vers `sprintType`) ; `unit` (libellé
  affiché, ex. « points » ; « jours » pour une méthode qui estime en jours) ; `velocityWindow` (nombre de sprints terminés pris
  dans la moyenne). Ces valeurs viennent de la méthode : le noyau n'a **aucune** valeur par défaut métier. La valeur d'exemple
  de l'insertion du Studio (ex. 3 sprints) est marquée « exemple, modifiable ».
- Les types du bloc sont **sans contrat d'API** : ils vivent dans `src/core/agile/config.ts`. Aucune méthode d'API nouvelle
  n'est nécessaire (voir plus bas) ; si tu en ressens le besoin, arrête-toi et écris une demande (contrat, catalogue, inventaires).
- « Fait », « annulé », « en cours » : lis la **catégorie** de l'état par `stateCategory` (`core/domain/method-model.ts` l. 21),
  jamais une clé d'état. Un élément de catégorie `cancelled` sort des totaux (dis-le à l'écran). Un sprint « terminé » est un
  sprint dont l'état est de catégorie `done`.
- Lecture des dates d'un sprint : `roleDate` / `findType` (`method-model.ts` l. 35 et l. 6). Ne crée pas une seconde règle.

**Module backend sans méthode d'API (étape 1)**

- `src/backend/modules/agile/index.ts` : `{ id: 'agile', migrations: [], validateMethodBlock }`, sans `createHandlers` (le type
  `BackendModule` le permet, `src/backend/modules/types.ts` l. 741-764 ; modèle : `risks/index.ts` l. 27-35). Le contrôle est
  alors appelé par `methods.validate`, `methods.publish` et `methods.importDefinition` (`src/backend/modules/core/methods.ts` l. 303-316), sans
  rien changer au noyau.
- Conséquences, à vérifier et à écrire au journal : aucune table, aucune migration, aucune méthode d'écriture. Donc **ne
  touche pas** `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
  `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts`, le catalogue des droits
  `src/core/access/catalog.ts`, ni l'export anonymisé `src/backend/modules/backup/anonymize.ts` (aucune table nouvelle qui
  garde un nom ou un texte libre). Si l'une de ces conditions change, applique la règle de chacun de ces fichiers (bloc
  commenté au nom du chantier, aucun groupe nouveau dans le catalogue) et annonce-le au journal.
- Le bloc n'apparaît pas dans le contexte de l'assistant d'administration (`providers/admin-context.ts` l. 94, zone AP) : limite
  à écrire, aucune modification.

**Insertion dans le Studio (étape 1)**

- Emplacement `studioInserts` (cible `types`), contrat `StudioDraftContext` (`src/renderer/features/types.ts` l. 65-86) ; modèles :
  `features/packs/StudioInsert.tsx`, `features/providers/index.tsx` l. 32. Le module rend un brouillon complet, validé par
  `validateMethodDefinition`, puis appelle `apply`.
- La personne **choisit** le type sprint, le type et le champ des points, le champ de référence. Aucun choix n'est déduit d'un nom
  de clé. Pour écrire le bloc, réutilise `setModuleBlock` (`core/studio/module-blocks.ts`, exportée) ; ne modifie pas ce fichier
  (zone de la coordination, `EDITABLE_MODULES` reste à trois modules : limite écrite). Aucun chantier ne modifie
  `module-blocks.ts` ni `ModulesEditor.tsx` : les blocs passent par `studioInserts` (décision de la coordination).
- Emplacement : `studioInserts` `{ key: 'agile', target: 'types', order: 40 }`.
- Les méthodes de la bibliothèque sont **figées** (empreintes épinglées dans `tests/unit/stu-bibliotheque.test.ts` l. 26-36) : ne
  les modifie pas, n'en ajoute pas de version (voir la question 2).

**Totaux et vélocité (étape 2)**

- Fonction pure : entrée = définition, bloc lu, éléments ; aucune base, aucune horloge, aucune exception.
- Entrée des totaux : `ctx.items` (`features/types.ts` l. 19-23, déjà lus par `ProjectPage.baseRead`, y compris sur une copie
  invitée) ; aucun nouvel appel à `items.list`. Toute autre lecture facultative passe par `callIfAllowed`
  (`src/renderer/components/permissions.ts` l. 80) ; **jamais** un appel « pour voir » qui inscrirait un refus au Journal en
  équipe (défaut trouvé à D-257).
- Copie partielle d'un projet (`isCopy`, `features/projects/copy-text.ts` l. 11) : les totaux ne portent que sur les éléments
  visibles ; affiche `COPY_HISTORY_NOTE` / une phrase du même genre. Un total ne doit jamais faire croire au projet entier.
- Écritures : **aucune** méthode nouvelle. Ranger un élément dans un sprint passe par la fiche de l'élément (champ de référence,
  `items.update` existant). L'onglet est en lecture ; il ouvre les fiches.
- Vélocité : la phrase dit « d'après l'appartenance actuelle des éléments aux sprints » (même limite que la question 1).
- Onglet : `projectTabs` d'un `FeatureModule` (modèle `features/risks/index.tsx` l. 12-24), groupe `pilotage`, order 36. **Pas d'encart de tableau de bord** : il exigerait une entrée dans `MODULE_DASHBOARD_CARDS`
  (`core/domain/dashboard.ts`, coordination ; essai `tests/unit/dashboard.test.ts` l. 189).
- Barres de vélocité : enveloppe `Chart` de BAO-6 telle quelle (`components/chart/Chart.tsx`, modèle `model.ts`) ; tableau
  équivalent et phrase écrits par le produit, en français. Les barres n'exigent aucun passage borné.

**Burndown (étape 3)**

- État de chaque jour = dernier changement de `state` survenu ce jour-là ou avant, quelle que soit l'action : `transitioned`
  (`backend/modules/core/items.ts` l. 400-408), `migrated` et `migration_reverted` (`core/project-migration.ts` l. 270-292 et
  l. 514 : `changes` contient `state`, sans transition) ; plus `deleted` et `restored` (`items.ts` l. 460, 478) et l'état de
  l'événement `created`. Une clé d'état que la définition actuelle ne connaît plus est comptée « inconnue » et la phrase le dit.
  Jours futurs : `null` (rien n'est dessiné, jamais 0). La date du jour est un **paramètre** de la fonction pure.
- Lecture par `history.list` avec `projectId` et `kinds: ['item']` (`contracts/api/core.ts` l. 560-580), page par page
  (`limit` ≤ 1000, `beforeSeq`, ordre décroissant de `seq`, `src/backend/modules/core/history.ts` l. 95), jusqu'au début du sprint.
- Droit : burndown seulement si `decisionFor('history.list', projectId)` et `decisionFor('items.get', projectId)` valent `yes` et
  que le projet n'est pas une copie (comme `ProjectHistory.tsx` l. 50-53) ; sinon, aucun appel et la phrase « Burndown
  indisponible : historique partiel ».
- **Piège** : un événement porte une heure UTC : convertis en jour **local** par `toIsoDate(new Date(at))`
  (`core/domain/dates.ts` l. 13), jamais par `slice(0, 10)`.
- Jours : jours de travail de l'équipe par `loadTeamCalendar(projectId)` (`features/projects/views/use-plan-days.ts` l. 64) et
  `isWorkday` / `countWorkdays` (`core/domain/workdays.ts` l. 236 et 265). Importe-les sans les modifier. Calendrier non lu :
  jours calendaires, et une phrase le dit.
- Périmètre : points et appartenance au sprint **actuels** (voir la question 1) ; la phrase sous le graphique le dit.
- Le calcul ne déplace aucune date et n'écrit rien (même principe que `step-durations.ts` l. 1-4).

**Essais d'autres chantiers qui figent une liste** (ne les modifie pas ; s'ils deviennent rouges, mets-les en Demande,
l'orchestrateur les adapte) : `tests/unit/bao-6-echarts-adoption.test.ts` (l. 115-119 : liste des imports d'ECharts dans un
exemple, normalement non touchée), `tests/unit-web/bao-6-graphiques.test.ts` (forme de l'option des barres),
`tests/unit/stu-bibliotheque.test.ts` (empreintes des méthodes fournies).

**Accessibilité et thème** : libellés en français ; chaque graphique a son tableau équivalent et sa phrase ; la ligne idéale se
distingue autrement que par la couleur (pointillé, nom dans la légende) ; thème clair et sombre par les jetons existants ;
impression de l'onglet sans perte du tableau.

## Demandes au coordinateur

1. **Commentaire de `src/backend/modules/types.ts` (≈ l. 758-763)** (relance 1, fichier hors attribution) : il dit que
   `methods.importDefinition` n'émet que des avertissements pour un bloc de module. Constaté (étape 1, essai
   `tests/integration/bao19-publication.test.ts`) : l'import **refuse** un fichier de méthode dont un bloc est faux (barre
   « zéro bloquant », SM-04) ; seuls le relais du fichier du projet et le rejeu l'acceptent. Demande : corriger ce commentaire.

## Questions au propriétaire

1. **Burndown : quel périmètre ?** Un élément ajouté au sprint en cours de route, ou dont les points changent, peut être compté
   de deux façons : (a) d'après le sprint et les points **actuels** (simple, une phrase le dit sous le graphique) ; (b) en
   reconstituant chaque jour le périmètre d'alors à partir de l'historique (plus juste, plus long à construire). **Proposition
   appliquée en attendant : (a)**, avec la phrase « Calculé sur les éléments et les points actuels du sprint ».
2. **Méthodes fournies : ajouter le bloc d'office ?** Les méthodes agiles de la bibliothèque sont figées. Pour que l'onglet
   « Sprints » apparaisse sans passer par le Studio, il faudrait publier une nouvelle version de chacune (ex. « Scrum :
   itérations courtes » 2.1.0) avec le bloc `modules.agile`. **Proposition appliquée en attendant : non** ; le bloc s'ajoute par
   l'emplacement « Suivi agile » du Studio, sur une copie de la méthode. Une nouvelle version fournie serait un chantier à part
   (lié à BAO-1, modules actifs dès le premier projet).

3. **Nom de l'onglet.** Proposition appliquée en attendant : « Suivi des sprints », pour ne pas doubler la vue « Sprints » des
   méthodes fournies. Un autre nom (ex. « Agile », « Vélocité ») se change en une ligne (`features/agile/index.tsx`).

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — étape 1 livrée sur la branche (bloc `modules.agile`, contrôle à la publication, insertion « Suivi agile » du Studio).
  Ajouts aux fichiers partagés : `src/backend/modules/registry.ts` (import `agileModule` et ligne `agileModule,` après
  `peopleModule`) ; `src/renderer/features/registry.ts` (import `agileFeature` et ligne `agileFeature,` après `peopleFeature`).
  Constat : `methods.importDefinition` passe aujourd'hui la barre « zéro bloquant » (`barIssues`, SM-04), blocs de modules
  compris : un fichier de méthode au bloc faux est **refusé** à l'import (et non seulement averti, contrairement à la fiche
  l. 758-763) ; le relais du fichier du projet et le rejeu restent souples. L'essai d'intégration fige le comportement réel.
2026-11-19 — étape 2 livrée sur la branche : `src/core/agile/sprints.ts` (pur) et onglet de projet (groupe pilotage, ordre 36).
  Écart de libellé : l'onglet s'appelle « Suivi des sprints » (clé `agile`) et non « Sprints » : la méthode fournie « Scrum :
  itérations courtes » 2.0.0 a déjà une vue « Sprints » (liste des sprints), et deux onglets du même nom seraient ambigus, au
  lecteur d'écran surtout (constaté par l'e2e). Voir la question 3.
2026-11-19 — étape 3 livrée sur la branche. Premier commit séparé : ajouts au modèle commun des graphiques (`shape`, `dashed`,
  unité `count`, `LineChart`). Puis `src/core/agile/burndown.ts` (pur), lecture sous les droits (`burndown-load.ts`), section
  « Burndown » de l'onglet, section « ### Les sprints » du guide (chapitre 4, après « Le Gantt »). La vélocité passe à l'unité
  `count` une fois celle-ci livrée (étape 2 : unité `amount` portant le libellé de la méthode, rendu identique « 8 points »).

### Bilan de la session (2026-11-19) — à vérifier par l'orchestrateur sur le produit assemblé

**UC couverts (sur la branche)** : UC-16 (une vue de plus sur les mêmes éléments : sprints et points), UC-11 (totaux, vélocité,
burndown reproductibles, calculs purs et essayés), UC-07 en partie (bloc `modules.agile` déclaré par la méthode, aucune règle de
méthode codée dans le noyau, aucun nom de type dans le code).

**Étapes livrées**, chacune vérifiée et poussée seule : 1 (`e55ea50`), 2 (`f2f4aed`), 3 tête graphique (`be9eb5c`), 3 (commit suivant).

**Fichiers créés** : `src/core/agile/{config,insert,sprints,burndown}.ts` ; `src/backend/modules/agile/index.ts` ;
`src/renderer/features/agile/{index.tsx,AgileStudioInsert.tsx,SprintsTab.tsx,Burndown.tsx,burndown-load.ts,agile-texts.ts,agile.css}` ;
`tests/unit/bao19-{config,insertion,sprints,burndown}.test.ts` ; `tests/integration/bao19-publication.test.ts` ;
`tests/unit-web/bao19-{graphique-modele,burndown-droits}.test.ts` ; `tests/e2e/bao19-{sprints,burndown}.spec.ts` ;
`tests/fixtures/bao19/method.ts`.

**Ajouts aux fichiers partagés** (lignes nouvelles seulement) : `src/backend/modules/registry.ts` (import et ligne `agileModule`
après `peopleModule`) ; `src/renderer/features/registry.ts` (import et ligne `agileFeature` après `peopleFeature`) ;
`docs/guide/04-projets-vues.md` (section « ### Les sprints » entre « ### Le Gantt » et « ## Exporter une vue »).

**Passage borné** (`components/chart/**`, commit `be9eb5c` seul) : `echarts-setup.ts` (`LineChart` à l'import et à `use`) ;
`model.ts` (l. 16 : `ChartUnit` + `count`, avec une ligne de commentaire ; `shape?`/`dashed?` dans `ChartSeries` ; `valueText` en
`switch`, rendu identique pour `amount` et `percent`) ; `option.ts` (fonction `asLine` ajoutée, import de `ChartSeries`, et la ligne
`series` du retour passe par `asLine` pour `shape === 'line'` ; séries sans `shape` inchangées). Aucun jeton dans `styles.css`.

**Vérifications exécutées** (résultats) :
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-19` au départ : aucun chevauchement (une remarque connue :
  UC-16 partagé sans découpage au registre). Relancé à la fin : « aucun chevauchement trouvé », 0 bloquant nouveau.
- Rouge d'abord : `bao19-config` (module absent), `bao19-sprints` (module absent), `bao19-graphique-modele` (5 échecs sur 6
  avant les ajouts), `bao19-burndown` (module absent) ; `bao19-publication` : 2 échecs sur 4 sans la ligne du registre backend.
  `bao19-insertion` et `bao19-burndown-droits` ont été écrits avec leur module (pas de sortie rouge gardée : limite).
- Verts : `bao19-config` 11, `bao19-insertion` 4, `bao19-publication` 4, `bao19-sprints` 5, `bao19-burndown` 12,
  `bao19-graphique-modele` 6, `bao19-burndown-droits` 6.
- Mutations tuées : étape 1 — 5 (référence vers un autre type, type number, rôle start, doublon, insertion sans contrôle) ;
  étape 2 — 6 (annulé compté, sans points oublié, sprint non terminé dans la moyenne, fenêtre ignorée, carnet comptant les faits,
  « fait » lu par clé) + 1 e2e (onglet toujours affiché → l'e2e échoue) ; modèle de graphique — 4 (trou relié, pointillé ignoré,
  `LineChart` non enregistré, `count` sans libellé) ; burndown — 8 (jour futur à 0, migration ignorée, suppression ignorée, tri par
  ordre reçu, calendrier ignoré, annulé dans le total, état actuel seul, découpe UTC `slice(0, 10)`) ; droits — 3 (droit partiel
  accepté, copie ignorée, lecture sans arrêt au début du sprint).
- Essais de BAO-6 (`tests/unit/bao-6-*`, `tests/unit-web/bao-6-*`) : verts **sans modification** après les ajouts (82 essais).
- `npm run typecheck` : vert. `npm run lint:boundaries` : « Frontières d’architecture : conformes ».
- Voisins : `access.test.ts`, `cal-pret-non-servie.test.ts`, `stu-bibliotheque.test.ts`, `integration/methods.test.ts` : 130 verts ;
  330 fichiers `unit`/`unit-web` qui lisent le guide ou `renderer/features` : 3 328 verts, 3 ignorés (préexistants).
- Suite complète `npx vitest run tests/unit tests/unit-web` : 14 échecs, tous dans `formats-matrix`, `formats-pieces` et
  `one-wasm-component` (lecteur OneNote facultatif : `build/one/win32-x64/project-os-one.wasm` et son manifeste absents de ce
  poste). Les mêmes 11 échecs de `formats-pieces` + `one-wasm-component` se reproduisent sur `origin/claude/scr-integration` sans
  BAO-19 (copie de travail à part) : échecs d'environnement préexistants, sans lien avec ce chantier. Aucun autre échec.
- e2e (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : `bao19-sprints.spec.ts` et
  `bao19-burndown.spec.ts` verts sur le produit construit.

**Limites** :
- La mutation « découpe UTC » n'est tuée que sous un fuseau non UTC (essayé avec `TZ=America/New_York`) ; le poste d'essai
  habituel est en UTC, où `toIsoDate` et `slice(0, 10)` coïncident.
- Le burndown porte sur les éléments et les points **actuels** du sprint (question 1, proposition (a)) ; un élément créé en cours
  de sprint compte, avant sa création, avec son état de création.
- `EDITABLE_MODULES` reste à trois modules : le bloc s'écrit par l'emplacement « Suivi agile », pas par l'éditeur des modules.
  Le bloc n'apparaît pas dans le contexte de l'assistant d'administration (`providers/admin-context.ts`, zone AP).
- Module backend sans table, sans migration, sans méthode d'API, sans écriture : `recovery-fields.ts`, les inventaires
  (`recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`, `presets-sans-assistant`), le
  catalogue des droits et l'export anonymisé ne sont pas touchés.
- Le cas « droit refusé » du burndown est prouvé par `unit-web` (fonction de chargement à dépendances injectées), pas par un e2e
  en équipe. Un sprint de plus de 50 pages d'historique (50 000 événements d'éléments) n'est pas relu : une phrase le dit.
- Fiche, l. 758-763 : `methods.importDefinition` refuse aujourd'hui un fichier de méthode au bloc faux (barre « zéro bloquant ») ;
  seuls le relais du fichier du projet et le rejeu acceptent une méthode au bloc faux.
- L'onglet s'appelle « Suivi des sprints » et non « Sprints » (question 3).

**Décisions ouvertes** : questions 1 (périmètre du burndown), 2 (bloc d'office dans les méthodes fournies), 3 (nom de l'onglet).

### Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante (« à corriger »)

Partie de `claude/bao-19-agile`. Avant tout : `npm ci` (le conteneur n'avait pas `node_modules`), puis `npm run typecheck` vert
et `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-19` : « Verdict : aucun chevauchement trouvé ».

**Point 1 — ordre par `seq` pris pour l'ordre des dates.** Fait.
- `src/core/agile/burndown.ts` l. 84-88 : les événements sont triés par jour local puis par `seq` (le `seq` départage un même
  jour) ; l. 108 (`stateAt`) et l. 118 (`deletedAt`) : plus de `break` qui supposait un ordre croissant, chaque changement d'un
  jour antérieur ou égal est pris, le dernier dans l'ordre (jour, `seq`) l'emporte.
- `src/renderer/features/agile/burndown-load.ts` l. 41 : la lecture ne s'arrête que sur une page incomplète ou une page
  **entière** dont tous les événements sont d'un jour antérieur au début du sprint. Limite écrite en tête du fichier (l. 6-9) :
  un événement du sprint de `seq` plus petit que toute une page antérieure au sprint (poste resté hors ligne plus de 1000
  événements d'éléments) n'est pas relu.
- Essais rouges d'abord (sortie gardée) :
  - `tests/unit/bao19-burndown.test.ts` « événement reçu tard… » : `expected [ 7, 7, 7, 2, 2, 2, 2, 2, 2, 2 ] to deeply equal
    [ 7, 7, 2, 2, 2, 2, 2, 2, 2, 2 ]` ; « suppression reçue tard… » : `expected [ 2, 2, 2, 2, 2, 2, 2, 2, 2, 2 ] to deeply equal
    [ 5, 2, 2, 5, 5, 5, 5, 5, 5, 5 ]` ; « Tests  2 failed | 12 passed (14) ». Vert : « Tests  14 passed (14) ».
  - `tests/unit-web/bao19-burndown-droits.test.ts` « événement reçu tard : la lecture continue… » : `expected
    [ 'history.list:compte-1' ] to have a length of 3 but got 1` ; « Tests  1 failed | 7 passed (8) ». Vert : « Tests  8 passed (8) »
    (avec l'essai « trop long » ci-dessous).
- Mutation tuée : retour au tri par `seq` seul → « Tests  1 failed | 13 passed (14) ».

**Point 2 — recalculs et relectures.** Fait.
- `src/renderer/features/agile/SprintsTab.tsx` l. 70 : `useMemo(() => resolveAgileConfig(def), [def])`.
- `src/renderer/features/agile/burndown-load.ts` l. 51-54 : `burndownRefresh(projectId)` relit seulement sur un avis d'élément
  de ce projet (`entityKind === 'item'`), de droits (`access*`) ou de `workcal.` ; `Burndown.tsx` l. 61 l'emploie.
- `Burndown.tsx` l. 24 (`BURNDOWN_DEPS`, exporté) et l. 34 (`fetchBurndown`, qui transmet `copy` et n'appelle rien sans dates).
- Essai nouveau `tests/unit-web/bao19-burndown-cablage.test.ts` (8 essais) : rouge d'abord (« TypeError: burndownRefresh is not
  a function », aucun essai exécuté), puis « Tests  8 passed (8) ». Mutations tuées, chacune « Tests  1 failed | 7 passed (8) » :
  relecture à chaque écriture du projet, `copy` non transmise, compte figé dans `callFor`, calendrier ignoré, bloc relu à chaque
  rendu. Limite : la mémorisation de `SprintsTab` est prouvée par lecture de la source (`?raw`), pas par un rendu (les essais
  `unit-web` tournent sous Node, sans DOM).

**Point 3 — mineurs.**
- Types porteurs au-delà du premier : listés **et** retirés des choix. `src/core/agile/insert.ts` l. 28 (`otherCarriers`) et
  l. 35-39 (`agileChoices(…, kept)`) ; `AgileStudioInsert.tsx` l. 30-31 et l. 104-108 (phrase « Autres types qui portent des
  points, déjà déclarés et conservés tels quels : … »). Essai `tests/unit/bao19-insertion.test.ts` « types porteurs au-delà du
  premier… » : rouge « TypeError: otherCarriers is not a function » (« Tests  1 failed | 4 passed (5) »), vert « Tests  5 passed
  (5) » ; mutation (types conservés proposés) tuée : « Tests  1 failed | 4 passed (5) ».
- `pointsText` réutilise `valueText` (unité `count`) : `src/renderer/features/agile/agile-texts.ts` l. 8-10. Essai nouveau
  `tests/unit-web/bao19-textes.test.ts` : rouge `expected "vi.fn()" to be called with arguments` (« Tests  1 failed (1) »), vert
  « Tests  1 passed (1) ». Rendu inchangé (« 8 jours », même texte que `valueText`).
- **Limite (impression)** : l'impression de l'onglet n'ouvre pas les détails des sprints (`<details>` de la liste des éléments,
  `SprintsTab.tsx` l. 135) ; seuls les détails déjà ouverts à l'écran s'impriment. Les tableaux des totaux, de la vélocité et du
  burndown s'impriment.
- Passage borné, précision au bilan : dans `src/renderer/components/chart/option.ts` (commit `be9eb5c`), les l. 14 (import de
  `ChartSeries` ajouté à la ligne d'import existante) et 112 (ligne `series` du retour, passée par `asLine`) sont des lignes
  **modifiées**, et non seulement ajoutées ; le reste (fonction `asLine`, l. 33-47) est ajouté.
- Câblage de `Burndown.tsx` (`DEPS`, `copy`) en `.test.ts` unit-web : voir point 2. Cas « trop long » :
  `tests/unit-web/bao19-burndown-droits.test.ts` « historique trop long : 50 pages lues au plus » (50 appels `history.list`,
  `{ kind: 'too-long' }`, jours de l'équipe non lus).

**Non fait (orchestrateur)** : commentaire de `src/backend/modules/types.ts` (écrit en demande 1), registre, STATUS, DECISIONS,
§ 8 de `docs/CONTRACTS.md`. Échecs connus du lecteur OneNote non touchés (suite `unit` complète non relancée ici).

**Commandes exécutées à la fin (décomptes recopiés)** :
- `npm run typecheck` : sortie 0 (une première relance a échoué sur `node:fs` dans l'essai de câblage, remplacé par un import
  `?raw` comme les autres essais `unit-web`).
- `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `npx vitest run tests/unit/bao19- tests/integration/bao19- tests/unit-web/bao19-` : « Test Files  9 passed (9) »,
  « Tests  62 passed (62) ».
- `npx vitest run tests/unit/bao-6- tests/unit-web/bao-6-` (sans modification) : « Test Files  3 passed (3) », « Tests  76 passed (76) ».
- `npx vitest run tests/unit-web` : « Test Files  326 passed (326) », « Tests  3382 passed (3382) ».
- `node scripts/build.mjs` : sortie 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao19-sprints.spec.ts
  tests/e2e/bao19-burndown.spec.ts` : « 2 passed (8.2s) ».
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-19` : « Verdict : aucun chevauchement trouvé ».

### 2026-11-22 — Annonce de la coordination (P-6, D-267, moment A)

- **BAO-16 relance 6, D10** : `src/renderer/components/chart/model.ts` (fonction `UC18.graphiques`, COORD ; BAO-19 titulaire des
  ajouts, CH-136) importe du noyau (`src/core/documents/chart-svg.ts`) `chartValueText`, `CHART_MISSING`, `ChartTone` et `ChartUnit`
  au lieu de les recopier ; `tableRows` et les autres aides restent. Aucun ajout au modèle (ni forme, ni ton, ni unité). CH-151.
  BAO-19 n'a pas d'étape en cours sur ce fichier : si une étape s'y ouvre, elle passe après ce passage. *(Orchestrateur, moment A, D-267.)*
- **2026-11-22 — BAO-16 relance 6 (session), annonce P-6** : passage CH-151 commencé sur `src/renderer/components/chart/model.ts`
  (imports ; `ChartTone`, `ChartUnit`, `valueText`, `missingText` repris du noyau). Aucun ajout au modèle. *(BAO-16, session.)*
