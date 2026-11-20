# BAO-17 — Portefeuille : feuille de route multi-projets, priorisation et arbitrage par score

- **Branche** : `claude/bao-17-portefeuille`
- **UC** : UC-21 (« Responsable : suivre le portefeuille », `docs/USE_CASES.md` l. 39 : indicateurs qui remontent aux projets
  sources, dépendances visibles) ; UC-36 en contrainte (droits du groupe « portfolio », règle « projet vu ») ; UC-42 en
  contrainte (réplication des tables nouvelles). Aucun autre UC n'est promis.
- **État** : actif — session lancée le 2026-11-19 (moment A, D-259) ; étapes 1 (feuille de route) et 2 (priorités et score) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen (confirmé par la coordination au moment A). Raison : écrans et calculs
  purs, mais lectures du portefeuille sous la règle « projet vu » (SEC-2a) et deux tables répliquées ; aucun travail de
  sécurité neuf : la règle existante est réutilisée telle quelle, pas réécrite. Le niveau 3 n'est pas utile.
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Exports et portefeuille » et
  « Duplication, agile, alertes » parmi les outils utiles à lancer maintenant. Ce chantier tient la ligne BAO-17 du relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 46) : « Portefeuille : feuille de route multi-projets, priorisation
  et arbitrage par score » ; manque relevé : « trois panneaux seulement (`PortfolioPage.tsx:16`) » ; taille « moyen ». Les
  exports du portefeuille (PDF, Excel, « Imprimer ») sont à **BAO-16**, pas ici. Deux étapes, chacune livrable seule, dans
  cet ordre :
  1. **Feuille de route** : un onglet « Feuille de route » au Portefeuille. Une ligne par projet vu : période du projet
     (du premier début au dernier échéance de ses éléments datés), étapes et leur fin prévue, jalons datés, repère
     « aujourd'hui », nombre de dépendances en conflit. Lecture seule. Une liste lisible au lecteur d'écran dit la même chose.
  2. **Priorités** : un onglet « Priorités ». Des critères communs à l'espace (nom, poids, sens « plus haut = mieux » ou
     « plus haut = moins bien »), une note par projet et par critère, un score pondéré et un classement proposé.
     **Le score est une aide, jamais une décision prise par le logiciel** : le classement ne change rien aux projets
     (ni statut, ni étape, ni date, ni priorité d'un élément) ; l'écran le dit en toutes lettres.
- **Préalables** : aucun pour l'étape 1. L'étape 2 part de la tête qui contient l'étape 1 (même onglet, mêmes lectures).
  Aucun contrat d'un autre chantier n'est attendu : la feuille de route lit les dépendances par `portfolio.dependencies`
  tel qu'il est ; le contrat des liens (type, décalage) est à GANTT-LIENS pendant la vague et n'est pas lu ici.
  **Score pondéré (décision de la coordination, moment A, CH-12)** : BAO-17 est le **titulaire unique** de l'aide pure
  `src/core/domain/weighted-score.ts` dans le produit ; BAO-22 l'importe pour sa matrice de décision après ton étape 2.
  L'étape 2 n'attend rien d'autre.

## Résultats attendus

- **Étape 1 — feuille de route.**
  - Méthode de lecture nouvelle `portfolio.roadmap` (`{ today, includeClosed? }`). Elle ne rend que les projets et les
    éléments que le compte voit, par la **même** règle que `portfolio.overview` (`seenProjects` / `seenItems`). Preuve :
    essai d'intégration à deux comptes (un compte partiel ne voit ni la ligne ni les dates d'un projet qu'il ne lit pas ;
    aucun événement `access.denied` écrit par l'appel), sur le modèle de `tests/integration/sec-portfolio-lectures.test.ts`.
  - Étapes, fins prévues et jalons de phase : seulement pour un projet dont la fiche est lue (`card`, comme
    `computeOverview` l. 600-617) ; sinon la ligne dit « Étapes non lues ». Notes et score (étape 2) : même règle. Essai :
    compte qui voit le projet par un type, sans la fiche (ni étape, ni fin prévue, ni jalon de phase, ni note rendus).
  - La feuille de route lit `dependencyConflicts` et l'applicabilité des étapes dans `svc().overview(today, includeClosed)`
    (cache EC-19), sans recompter.
  - Calcul pur nouveau `src/core/portfolio/roadmap.ts` : période d'un projet = plus petit début et plus grande fin des
    périodes `planningSpan` de ses éléments vus (la même règle que la frise), étapes avec leur fin prévue, jalons datés. Un
    projet sans élément daté a une ligne « Aucune date » (jamais une barre inventée). Preuve : essais unitaires rouges
    d'abord, au moins trois mutations tuées (bornes inversées, élément supprimé compté, jalon sans date dessiné).
  - Onglet « Feuille de route » : barres par projet sur une échelle de temps, jalons marqués autrement que par la seule
    couleur, repère « aujourd'hui », clic ou Entrée sur une ligne qui ouvre le projet (onglet source). Thème clair et
    sombre, clavier, liste lisible au lecteur d'écran. Même case « Inclure les projets clôturés et archivés » que les autres
    onglets. Preuve : `tests/unit-web/bao17-*` (états : chargement, vide, erreur, droit refusé) et e2e sur le produit
    construit (`tests/e2e/bao17-*.spec.ts`).
- **Étape 2 — priorités et score.**
  - Une migration nouvelle `portfolio.0002_priorites` (deux tables, `CREATE TABLE` et `CREATE INDEX` seulement) :
    `portfolio_criteria` (portée espace) et `portfolio_scores` (portée projet). Déclarées répliquées. Preuve : essai à deux
    postes (une note écrite sur un poste est lue sur l'autre ; un compte qui ne lit pas le projet ne reçoit pas ses notes).
  - Méthodes nouvelles : `portfolio.priorities` (lecture : critères et notes des projets vus, score et classement calculés),
    `portfolio.saveCriterion`, `portfolio.archiveCriterion` (mettre de côté, jamais supprimer ; « Remettre »),
    `portfolio.setScore` (une note, ou `null` pour la retirer). Chaque écriture est tracée à l'historique (auteur, heure,
    avant, après), **sauf `setScore`** : Q2 = non appliqué, son événement (historique du projet, qui voyage avec le fichier)
    ne porte ni note ni critère (« Note de priorité modifiée »). Preuve : essais d'intégration (droits, valeurs bornées,
    critère mis de côté exclu du score, rejeu ; aucune note dans `events` après `setScore`).
  - Calcul pur nouveau `src/core/domain/weighted-score.ts` (titulaire unique dans le produit, aide **générique** lignes ×
    critères, importée ensuite par BAO-22) : bornes des notes et des poids, sens du critère, **« score incomplet » quand une
    note manque (jamais 0)** et égalités sont des **paramètres**, jamais codés en dur ; détail par critère. Formule : valeur
    = (note − min)/(max − min) ; `higher_worse` : 1 − cette valeur ; score = Σ poids × valeur / Σ poids × 100. Même entrée →
    même résultat (UC-21, reproductible). Preuve : essais unitaires rouges d'abord (valeurs attendues écrites à la main,
    deux jeux de bornes : 1-5/1-10 et 0-5/0-100), au moins trois mutations tuées.
  - Onglet « Priorités » : tableau des projets avec leurs notes (saisie au clavier), score, rang proposé et détail ; un
    graphique en barres du score (composant `Chart` de BAO-6, unité « pour cent du score maximal ») ; la phrase
    « Aide à la décision : ce classement ne change rien aux projets. » toujours visible. Sans le droit d'écrire : lecture
    seule, dite. Preuve : `tests/unit-web/bao17-*` et e2e.
- Guide : deux sections nouvelles à la fin de `docs/guide/07-portefeuille.md` (« Feuille de route », « Priorités et
  score »), avec la limite « le score est une aide ». Preuve : relecture et `node docs/guide/verifier-guide.mjs` si le
  script couvre ce chapitre.

## Fichiers attribués (seuls modifiables)

- `src/core/portfolio/roadmap.ts`
- `src/core/domain/weighted-score.ts` (titulaire unique, décision de la coordination, D-259)
- `src/backend/modules/portfolio/roadmap.ts`
- `src/backend/modules/portfolio/priorities.ts`
- `src/renderer/features/portfolio/roadmap/**`
- `src/renderer/features/portfolio/priorities/**`
- `tests/unit/bao17-*.test.ts`
- `tests/integration/bao17-*.test.ts`
- `tests/unit-web/bao17-*.test.ts`
- `tests/unit-web/bao17-*.test.tsx`
- `tests/e2e/bao17-*.spec.ts`
- `tests/fixtures/bao17/**`
- `docs/chantiers/BAO-17-PORTEFEUILLE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-17 (D-259) …` / `// --- Fin du bloc BAO-17. ---` après
  `'portfolio.setCapacity'` (l. 460), **après les blocs de BAO-5 puis de BAO-4 s'ils sont présents** (ordre fixé par la
  coordination). Groupe `portfolio` seulement ; **aucun groupe nouveau** dans `ACCESS_GROUPS`.
  Lectures `r(…, 'portfolio')` comme `portfolio.overview` (l. 450) ; `portfolio.setScore` avec la cible `project()` ;
  `saveCriterion` et `archiveCriterion` comme `portfolio.setCapacity` (cible d'espace).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : un bloc commenté de tes seules méthodes d'écriture, après
  `'portfolio.setCapacity': update('capacity'),` (l. 195), **après les blocs de BAO-5 puis de BAO-4 s'ils sont présents**. Jamais `whole` (liste figée par
  `tests/unit/recovery-fields-ecrans.test.ts`).
- `tests/integration/f3b-garde-inventaire.test.ts` : un bloc commenté « BAO-17 (ajout seul) » placé **après le dernier
  bloc d'ajout présent** (ceux de la vague D-258 viennent avant) : `MODULE_DIR.portfolio = 'src/backend/modules/portfolio';`,
  `BY_SERVICE.portfolio = ['portfolio.setScore']`, et deux entrées d'`EXCEPTIONS` pour `saveCriterion` et
  `archiveCriterion` (raison écrite, plus de 15 signes, comme `portfolio.setCapacity` l. 99). Rien d'autre.
- `docs/guide/07-portefeuille.md` : deux sections nouvelles **à la fin** (après la l. 79). Aucune phrase existante modifiée
  (`tests/unit/cal-charge-pret.test.ts` l. 151 lit la section « Charge partagée »).

## Passages bornés

Le contrat et l'écran du portefeuille avaient pour responsable le chantier F, clos (coordination). Les fichiers existants de
`src/backend/modules/portfolio/**` sont dans la **zone SEC, active sans session (CH-133)** : passages bornés nommés ici,
accordés par la coordination.

- `src/core/contracts/api/portfolio.ts` (contrat, F clos → COORD) : **ajouts seuls**. Interfaces nouvelles à la fin du
  fichier (avant `portfolioParams`, l. 317) ; entrées nouvelles à la fin de `portfolioParams` (après `portfolio.setCapacity`,
  l. 349-355) et de `PortfolioResults` (après l. 364). Aucune ligne existante modifiée. (BAO-16 exporte le portefeuille par
  `documents.exportPortfolio`, module documents : aucun ajout de sa part dans ce fichier.)
- `src/backend/modules/portfolio/index.ts` (zone SEC, active sans session, CH-133) : des lignes de handlers ajoutées après
  `'portfolio.setCapacity'` (l. 24) ; **à l'étape 2 seulement**, `replicatedTables` (l. 43) prolongé de `'portfolio_criteria'`,
  `'portfolio_scores'` et `tableScopes` (l. 45) de `portfolio_criteria: { kind: 'workspace' }` et
  `portfolio_scores: { kind: 'project', project: { column: 'project_id' } }` ; le commentaire de réplication (l. 32-42)
  reçoit une phrase ajoutée. Rien d'autre.
- `src/backend/modules/portfolio/migrations.ts` (zone SEC, active sans session, CH-133) : **une** entrée nouvelle `portfolio.0002_priorites` à la
  fin du tableau (après l. 20). `portfolio.0001_capacities` n'est pas touchée.
- `src/backend/modules/portfolio/service.ts` (zone SEC, active sans session, CH-133) : **une** méthode publique ajoutée à
  la fin de la classe (avant la dernière `}` , l. 809) qui rend aux fichiers nouveaux ce qu'ils lisent (projets vus avec
  leur marque `card`, éléments vus, vues des étapes **des seuls projets dont la fiche est lue**) en appelant `selected`,
  `seenProjects`, `seenItems` et `phaseViews` (l. 362-471) **sans les modifier**. Conflits de dépendance : lus dans
  `overview()`, jamais recomptés. Aucune
  autre ligne. Le calcul vit dans `roadmap.ts` et `priorities.ts`.
- `src/renderer/features/portfolio/PortfolioPage.tsx` (F clos → COORD) : le type `PanelKey` (l. 16) prolongé de
  `'roadmap' | 'priorities'` ; deux entrées ajoutées **à la fin** du tableau `tabs` (après l. 67) ; deux lignes de rendu
  après la l. 72 ; les imports correspondants. Les trois onglets existants, leur ordre et leurs noms ne changent pas
  (`tests/e2e/portfolio.spec.ts` les clique par leur nom). BAO-16 ajoute ses boutons d'export dans
  `portfolio-toolbar` (l. 55-58) : aucune de tes lignes n'y est.
- `src/backend/modules/projectfile/select.ts` (F1A clos → COORD), **étape 2, et seulement si la proposition Q2 tient** :
  une entrée `portfolio_scores` dans `PRINCIPLE_EXCLUSIONS` (l. 24-33), avec sa phrase. `tests/unit/f1a-classement-tables.test.ts`
  lit cette carte : s'il devient rouge, Demande.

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

## Précisions du moment A pour BAO-17

**Ce qui existe déjà (ne le réécris pas, règle CH-12)**

- Page : `src/renderer/features/portfolio/PortfolioPage.tsx` (76 lignes) : trois onglets « Indicateurs », « Dépendances »,
  « Charge partagée » (l. 64-68), case « Inclure les projets clôturés et archivés » (l. 55-58), `todayIso` et
  `DependencyTable` dans `shared.tsx`. Ouvrir un projet source : `useOpenProject` (`shared.tsx`), comme `ProgressChart.tsx`
  (l. 30-37).
- Lectures : `PortfolioService` (`src/backend/modules/portfolio/service.ts`, 809 lignes). Règle « projet vu » :
  `selected` (l. 362), `seenItems` (l. 397), `seenProjects` (l. 419), décideur `readDecider(this.s, PORTFOLIO_READ, …)`
  (l. 347-348, `reads.ts`). Elle ne voit jamais plus que `projects.list` et n'écrit aucun refus (en-tête de `reads.ts`).
  **N'écris pas une seconde règle** : passe par la méthode publique du passage borné. Étapes et fin prévue :
  `phaseViews` (l. 471) et `planPhaseRows` (`core/domain/phase-rows.ts`) ; jalon de phase « date dépassée » : même règle
  que le tableau de bord (contrat, `PortfolioMilestone` l. 62-73).
- Période d'un élément : `planningSpan` (`src/core/domain/workday-spans.ts` l. 68-74), la règle de la frise. **Piège** :
  elle remplace un rôle absent par l'autre et remet dans l'ordre deux dates inversées ; c'est voulu pour dessiner, et la
  feuille de route ne réécrit aucune date. Jalons : éléments de trait `milestone` (`core/contracts/method.ts` l. 287).
- Échelle du temps : aides pures de `src/core/domain/timeline-scale.ts` (`planScale` l. 81, `monthSegments` l. 98,
  `graduations` l. 121, `spansToPixels` l. 145). Dates : `dayNumber` / `fromDayNumber` / `formatDateFr`
  (`core/domain/dates.ts`), jamais `toISOString` (décalage UTC).
- Dépendances entre projets : `portfolio.dependencies` (contrat, `portfolioParams` l. 324), `DEPENDENCY_KIND` (`core/portfolio/dependencies.ts`
  l. 15). La feuille de route en montre le nombre de conflits par projet (`dependencyConflicts` de `PortfolioProjectRow`)
  et renvoie à l'onglet « Dépendances » ; elle **ne dessine pas** de flèches entre projets (hors mission). GANTT-LIENS
  change le contrat des liens pendant la vague : ne lis ni `dependencyType` ni `lagDays`.
- Graphiques : composant `Chart` de BAO-6 (`src/renderer/components/chart/Chart.tsx`, modèle `model.ts` l. 26-46, unité
  `percent` l. 16), modèle d'emploi `ProgressChart.tsx`. N'importe jamais `echarts` (portée fermée,
  `scripts/dependency-scopes.mjs` l. 29). Une unité nouvelle (« points ») serait un passage sur `model.ts` (BAO-6, clos) :
  ne la demande pas, exprime le score en pour cent du maximum. La feuille de route n'emploie pas ECharts : barres en
  HTML et CSS, comme la frise (`TimelineView.tsx`), jetons de couleur de `styles.css` seulement. Feuille de style
  nouvelle dans `roadmap/` ou `priorities/` ; ne modifie ni `portfolio.css` ni `styles.css`, ni `core/portfolio/index.ts`
  (importe tes fichiers nouveaux directement).
- Droits à l'écran : `permissionFor` / `callIfAllowed` (`src/renderer/components/permissions.ts` l. 70 et 80). Toute
  lecture facultative (les priorités sans le droit de les lire, par exemple) passe par eux : **jamais un appel « pour
  voir »** qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257). Les écritures de notes ne se montrent
  que si `permissionFor('portfolio.setScore', projectId)` vaut `yes`.

**Données de l'étape 2 (propositions appliquées, réversibles)**

- `portfolio_criteria` : identifiant (`newEntityId`), nom (80 signes, sans saut de ligne), poids entier 1 à 10, sens
  (`higher_better` ou `higher_worse`), rang d'affichage, `archived_at`, `archived_by`, `created_at`, `created_by`,
  `updated_at`, `updated_by`. Portée espace (comme `portfolio_capacities`). **Aucun critère créé d'office** : R-06 (« aucun
  seuil imposé ; configuration libre ») ; l'écran vide explique comment en ajouter un (Q1). 20 critères actifs au plus [H].
- `portfolio_scores` : `project_id`, `criterion_id`, note entière 1 à 5, `updated_at`, `updated_by` ; clé (projet, critère).
  Portée projet : un compte qui ne lit pas le projet ne reçoit pas ses notes ; un compte qui voit le projet sans sa fiche
  (`card` faux) ne lit ni ses notes ni son score. Retirer une note supprime la ligne (la trace, **sans valeur**, reste à
  l'historique). Aucun texte libre (pas de commentaire) : rien à pseudonymiser hors des colonnes `*_by`.
- Score (par `weighted-score.ts`, bornes passées en paramètres : notes 1 à 5, poids 1 à 10) : valeur = (note − min)/(max − min) ;
  `higher_worse` : 1 − cette valeur ; score = Σ poids × valeur / Σ poids × 100, en pour cent. Critère mis
  de côté : hors du calcul. Une note manquante sur un critère actif : « Score incomplet (3 critères sur 5 notés) », sans
  valeur ni rang. Le rang proposé se lit « 1er ex aequo » en cas d'égalité.
- `portfolio.setScore` appelle `this.s.projects.assertWritable(project)` (modèle `checklists/service.ts` l. 146) : refus
  dit pour un projet prêté ou clos. Les écritures de critères sont d'espace (comme `setCapacity`, l. 758-808) : tracées
  par `this.s.record({ projectId: null, … })`. L'événement de `setScore` (historique du projet) ne porte ni note ni
  critère : résumé « Note de priorité modifiée » (Q2).
- Réplication : chaque écriture est déterministe (aucun identifiant créé au rejeu hors `newEntityId` passé par l'appel,
  aucune heure relue hors de la session). Modèle : commentaire de `portfolio/index.ts` l. 32-42 (capacité partagée).

**Inventaires à tenir**

- `src/backend/modules/sync/recovery-fields.ts` (partagé, emplacement ci-dessus) : chaque méthode d'écriture classée,
  sur les exemples voisins (`'portfolio.setCapacity': update('capacity')`, l. 195). Jamais `whole`.
- `tests/integration/recovery-fields-inventory.test.ts` : structurel ; il doit passer.
- `tests/integration/f3b-garde-inventaire.test.ts` (partagé) : `setScore` dans `BY_SERVICE.portfolio`, critères en
  `EXCEPTIONS` (ressource de l'espace, pas une ligne de projet).
- `tests/unit/migrations-frozen.test.ts` : **ne le modifie pas.** Migration en `CREATE TABLE` et `CREATE INDEX` seulement.
  Relève l'empreinte (`MIGRATIONS_FINGERPRINTS_OUT=<fichier du bloc-notes> npx vitest run tests/unit/migrations-frozen.test.ts`)
  et écris en **Demande** la ligne exacte `'portfolio.0002_priorites': '<sha256>',` (avec un commentaire « BAO-17 (D-259) »).
  L'essai de complétude reste rouge sur ta branche jusque-là : dis-le au journal.
- `tests/integration/connectors-portees.test.ts` : ne regarde que `connectors` et `providers` ; non concerné. Lance-le
  une fois.
- `tests/unit/presets-sans-assistant.test.ts` : sa seconde règle (l. 25-31) exige que **toute** lecture soit accordée
  aux préréglages Contributeur, Valideur et Observateur ; les préréglages accordent la lecture par groupe
  (`src/core/access/presets.ts` l. 19) : `portfolio.roadmap` et `portfolio.priorities` le sont sans rien faire. Lance-le.
- Catalogue `src/core/access/catalog.ts` : bloc commenté au nom du chantier, groupe `portfolio`, aucun groupe nouveau.
- Export anonymisé `src/backend/modules/backup/anonymize.ts` (seul titulaire : SAV-ANON-COURRIELS) : **aucun passage**.
  Tes tables n'ont pas de nom de personne hors des colonnes `*_by` (déjà dans `PERSON_NAME_COLUMNS`, l. 52) ni de texte
  libre nominatif ; le nom d'un critère est un libellé. Si SAV-ANON-COURRIELS a intégré un inventaire qui classe chaque
  colonne de chaque table, le classement de tes deux tables est une **Demande**.
- Essais d'autres chantiers qui figent une liste et deviendront rouges : relève-les (une suite complète après l'étape 2,
  un seul vitest) et mets chacun en **Demande** avec la ligne exacte ; l'orchestrateur les adapte. À surveiller :
  `tests/unit/access*.test.ts` (nombre de méthodes du groupe `portfolio`), `tests/unit/f1a-classement-tables.test.ts`,
  les essais qui énumèrent les tables répliquées ou les portées.

**Pièges**

- Le score ne s'écrit jamais ailleurs que dans `portfolio_scores` : aucun champ d'un projet ni d'un élément n'est changé,
  aucune étape, aucun statut. Un essai le prouve (empreinte des tables `projects` et `items` avant et après une note).
- Aucune lecture d'un projet hors de la règle « projet vu » : la feuille de route d'un compte partiel n'est pas un moyen de
  connaître les dates d'un projet qu'il ne lit pas.
- Libellés en français, mots simples ; pas « roadmap », « scoring » ni « KPI » à l'écran (le nom des fichiers peut les
  garder). Pluriels par `plural` (`components/text`).
- Performance : la feuille de route lit les éléments de tous les projets vus ; réemploie le cache de l'appel (`ReadCache`,
  `preloadItems` l. 243) et vérifie le banc existant `tests/integration/portfolio-perf.test.ts` (désactivé par défaut) si
  tu touches la lecture.

**Risques de chevauchement dans la vague**

- BAO-16 (exports et impression) : export du portefeuille en PDF et Excel par `documents.exportPortfolio` (module
  documents, rien dans `portfolio.ts`) et boutons dans `portfolio-toolbar` de `PortfolioPage.tsx` (l. 55-58). Tes lignes
  sont ailleurs (onglets) ; l'export des onglets nouveaux n'est pas ici.
- BAO-22 (analyses) : importe ton `src/core/domain/weighted-score.ts` pour sa matrice, après ton étape 2 ; garde l'aide
  générique (aucune notion de portefeuille dedans).
- BAO-7 (météo et rapport), BAO-24 (valeur acquise), BAO-8 (budget complet) : peuvent ajouter des indicateurs au
  Portefeuille (`IndicatorsPanel.tsx`, `computeProjectRow`). Tu ne touches ni l'un ni l'autre.
- BAO-5 (ressources) : peut toucher « Charge partagée » (`WorkloadPanel.tsx`) et `workload()` de `portfolio/service.ts` ;
  tu n'y touches pas. Ses blocs de `catalog.ts` et `recovery-fields.ts` ont la même ancre que les tiens : les tiens viennent
  après les siens (puis après ceux de BAO-4).
- GANTT-LIENS : contrat des liens ; tu ne le lis pas.

## Demandes au coordinateur

- **DEM-BAO17-1 (balayage des fuites, `tests/integration/acces-fuites-balayage-complet.test.ts`, chantier SEC/fuites).**
  La liste des lectures balayées est écrite à la main : `portfolio.roadmap` (et `portfolio.priorities` à l'étape 2) n'y
  sont pas. Ligne proposée dans la table des appels (après `'portfolio.capacities'`) :
  `'portfolio.roadmap': () => app.call('portfolio.roadmap', { today: '2026-10-19' }),`. La règle « projet vu » est
  appliquée dans le service (`seenForPlanning`) ; `portfolio.roadmap` n'est pas dans `MODULE_VIEWS` du module `access`
  (pas de second filtre de réponse) : si la coordination veut ce second filtre, c'est une demande au titulaire
  d'`access/service.ts`, hors de ce chantier.

- **DEM-BAO17-2 (empreinte de migration, `tests/unit/migrations-frozen.test.ts`, coordination).** Ligne exacte à
  ajouter à `INTEGRATED` (relevée par `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts`) :
  `'portfolio.0002_priorites': '8b72c6415dd0a545ba83dacbd776660e658db7d02f83f513b606b03115ef9910', // BAO-17 (D-259)`.
  L'essai de complétude reste **rouge sur cette branche** jusque-là (« Migrations absentes de toute liste figée :
  portfolio.0002_priorites »).
- **DEM-BAO17-3 (balayage des fuites, suite de DEM-BAO17-1).** Ajouter aussi
  `'portfolio.priorities': () => app.call('portfolio.priorities', {}),` à la table des lectures balayées.

- **DEM-BAO17-4 (genres d'historique, `src/core/contracts/api/core.ts` `HISTORY_KINDS`, contrat du noyau).** Ajouter
  `'portfolio_criterion',` et `'portfolio_priority',` (après `'portfolio_capacity',`, l. 92). Rouge sinon :
  `tests/integration/tl2-historique-api.test.ts` (« l'énumération contient chaque genre écrit par le code »).
- **DEM-BAO17-5 (libellés du Journal, `src/backend/modules/backup/audit.ts` `ENTITY_KIND_LABELS`).** Ajouter
  `portfolio_criterion: 'Critère de priorité',` et `portfolio_priority: 'Note de priorité',` (après
  `portfolio_capacity`, l. 116). Rouge sinon : `tests/integration/w4-1-journal-genres.test.ts`.
- **DEM-BAO17-6 (`tests/integration/sync-dossier-recuperation.test.ts`, essai « (20 bis) », zone SD).** Recette de la
  nouvelle méthode `update` : avant `const recipes`, ajouter
  `const criterion = await a.call('portfolio.saveCriterion', { name: 'Critère initial', weight: 1, direction: 'higher_better', position: 0 });`
  et dans `recipes` : `'portfolio.saveCriterion': () => ({ id: criterion.id, name: '  Critère changé  ', weight: 5, direction: 'higher_worse' }),`.
- **DEM-BAO17-7 (`tests/integration/sync-portees-coordination.test.ts` l. 74).** Remplacer l'attendu par
  `expect(moduleOf('portfolio').tableScopes).toEqual({ portfolio_capacities: ws, portfolio_criteria: ws, portfolio_scores: byProject });`.
- **DEM-BAO17-8 (`tests/unit/sync-capacites-declarations.test.ts` l. 58).** Remplacer par
  `expect(ownTables('portfolio')).toEqual(['portfolio_capacities', 'portfolio_criteria', 'portfolio_scores']);`
  (l'ordre suit `ownTables` ; à confirmer à l'intégration).

## Questions au propriétaire

- **Q1. Critères proposés d'office ?** Faut-il proposer des exemples de critères (par exemple « valeur », « urgence »,
  « risque », « coût ») au premier usage ? **Proposition prudente appliquée** : aucun critère d'office ni d'exemple
  (R-06 : configuration libre) ; l'écran vide dit comment ajouter un critère.
- **Q2. Les notes d'un projet voyagent-elles avec le fichier du projet ?** (prêt, don, « Exporter le projet »). **Proposition
  prudente appliquée** : non ; elles restent dans l'espace et l'équipe (exclusion de principe dans `select.ts`, passage
  borné ci-dessus), et l'événement de `setScore` à l'historique du projet ne porte ni note ni critère. Celui qui reçoit le
  projet ne voit pas comment l'organisation l'a classé.
- **Q3. Garder l'arbitrage retenu ?** Faut-il enregistrer un « rang retenu » choisi par une personne, à côté du rang
  proposé ? **Proposition prudente appliquée** : non dans ce chantier ; l'arbitrage se consigne comme une décision dans
  le projet, avec les outils existants. Le logiciel ne retient jamais un rang seul.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — **Étape 1 (feuille de route) livrée sur la branche**, vérifiée, poussée seule. UC-21 (portefeuille :
  période, étapes, jalons, conflits qui remontent aux projets sources) ; UC-36 en contrainte (règle « projet vu »
  réutilisée, aucun refus inscrit). Aucun autre UC.
  - Fichiers attribués créés : `src/core/portfolio/roadmap.ts` (calcul pur), `src/backend/modules/portfolio/roadmap.ts`,
    `src/renderer/features/portfolio/roadmap/{RoadmapPanel.tsx,layout.ts,roadmap.css}`,
    `tests/unit/bao17-feuille-de-route.test.ts`, `tests/integration/bao17-feuille-de-route.test.ts`,
    `tests/unit-web/bao17-feuille-de-route.test.ts`, `tests/e2e/bao17-feuille-de-route.spec.ts`,
    `tests/fixtures/bao17/methods.ts` (méthode d'essai : « par phases » 1.3.0 + type « Jalon »).
  - Passages bornés (ajouts seuls) : `src/core/contracts/api/portfolio.ts` (interfaces `PortfolioRoadmap*` avant
    `portfolioParams`, entrée `portfolio.roadmap` à la fin de `portfolioParams` et de `PortfolioResults`) ;
    `src/backend/modules/portfolio/index.ts` (une ligne de handler et son import) ;
    `src/backend/modules/portfolio/service.ts` (une méthode publique `seenForPlanning` à la fin de la classe, qui appelle
    `selected`, `seenProjects` (donc `seenItems`) et `phaseViews` sans les modifier) ;
    `src/renderer/features/portfolio/PortfolioPage.tsx` (`PanelKey`, un onglet à la fin, une ligne de rendu, un import).
  - Fichiers partagés (ajouts annoncés) : `src/core/access/catalog.ts`, bloc `// --- Chantier BAO-17 (D-259) …` /
    `// --- Fin du bloc BAO-17. ---` après `'portfolio.setCapacity'` : `'portfolio.roadmap': r(…, 'portfolio')` (aucun bloc
    BAO-5 ni BAO-4 présent sur la tête de départ) ; `docs/guide/07-portefeuille.md` : section « Feuille de route » à la
    fin.
  - Vérifications exécutées : `npx vitest run tests/unit/bao17-feuille-de-route.test.ts` **rouge d'abord** (module absent,
    sortie gardée), puis 9/9 vert ; mutations du calcul pur **5/5 tuées** (bornes inversées, élément supprimé compté,
    jalon sans date placé, dépassement sans statut du projet, étapes sans fiche) ; `tests/integration/bao17-feuille-de-route.test.ts`
    3/3 (mode individuel, deux comptes : le compte partiel ne voit ni la ligne ni les dates de Voirie, Travaux sans
    étape, fin prévue ni code, aucun `access.denied` écrit, aucune écriture ; compte lecteur de Travaux : étapes ;
    compte sans le groupe : refus) ; mutations du backend : 3 tuées (conflits non lus dans la synthèse, filtre des
    clôturés ignoré, étapes de tout projet vu), **1 survivante expliquée** (B2 : passer la vue des étapes sans fiche dans
    `roadmap.ts` n'a pas d'effet, car le calcul pur et `seenForPlanning` gardent déjà la règle — défense en profondeur) ;
    `tests/unit-web/bao17-feuille-de-route.test.ts` 7/7 (chargement, erreur, droit refusé, vide, lignes, phrase du
    lecteur d'écran, placement) — **écrit après le composant** (limite) : sa portée est prouvée par 5 mutations tuées
    sur l'écran et le placement ; e2e `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao17-feuille-de-route.spec.ts`
    après `node scripts/build.mjs` : 1/1 (onglets dans l'ordre, lignes, ▲!, ◆, aujourd'hui, « Aucune date », phrase
    lue, thème sombre, case des clôturés, conflit → onglet « Dépendances », Entrée → projet ouvert) ; essais voisins :
    `access`, `access-precisions-mission3`, `presets-sans-assistant`, `sec2a-portefeuille-totaux`,
    `sec-portfolio-lectures`, `acces-fuites-balayage-complet`, `connectors-portees`, `recovery-fields-inventory`,
    `capture-precablage`, `f3b-garde-inventaire`, `recovery-fields-ecrans`, `portfolio` : verts ;
    `npm run typecheck` et `npm run lint:boundaries` : conformes. `node docs/guide/verifier-guide.mjs` : sortie
    **identique** avant et après l'ajout (échecs préexistants : commit de référence absent du clone, captures d'autres
    e2e non produites ici).
  - Limites : la feuille de route ne dessine pas de flèches entre projets (hors mission) ; l'échelle est en pour cent de
    la période (pas de zoom) ; le banc `portfolio-perf.test.ts` n'est pas relancé (la lecture existante n'est pas
    modifiée ; `portfolio.roadmap` relit la synthèse gardée et les projets vus une fois).
2026-11-19 — **Étape 2 (priorités et score) livrée sur la branche**, vérifiée par ses essais, poussée seule. UC-21
  (classement proposé reproductible) ; UC-36 et UC-42 en contrainte (droits du groupe portefeuille, règle « projet vu »,
  deux tables répliquées). Le score est une aide : aucune écriture hors de `portfolio_criteria` et `portfolio_scores`.
  - Fichiers attribués créés : `src/core/domain/weighted-score.ts` (aide générique, titulaire unique ; bornes, sens, note
    manquante `incomplete`/`ignore`, égalités `competition`/`dense` et tolérance : **paramètres**), 
    `src/backend/modules/portfolio/priorities.ts`, `src/renderer/features/portfolio/priorities/{PrioritiesPanel.tsx,model.ts,priorities.css}`,
    `tests/unit/bao17-score-pondere.test.ts`, `tests/integration/bao17-priorites.test.ts`,
    `tests/integration/bao17-priorites-equipe.test.ts`, `tests/unit-web/bao17-priorites.test.ts`, `tests/e2e/bao17-priorites.spec.ts`.
  - Passages bornés (ajouts seuls) : contrat `portfolio.ts` (interfaces `PortfolioCriterion*`, `PortfolioPriorit*`,
    `PortfolioScoreSet` ; quatre entrées de `portfolioParams` et de `PortfolioResults`) ; `portfolio/index.ts` (quatre
    handlers, `replicatedTables` + `portfolio_criteria`, `portfolio_scores`, `tableScopes` espace / projet, une phrase au
    commentaire) ; `portfolio/migrations.ts` (`portfolio.0002_priorites` : `CREATE TABLE` ×2, `CREATE INDEX` ×2) ;
    `PortfolioPage.tsx` (onglet « Priorités ») ; `projectfile/select.ts` (`portfolio_scores` dans `PRINCIPLE_EXCLUSIONS`,
    Q2 ; `f1a-classement-tables.test.ts` ne fige pas la carte).
  - Fichiers partagés (ajouts annoncés) : `catalog.ts` (bloc BAO-17 : `portfolio.priorities` lecture,
    `saveCriterion`/`archiveCriterion` écriture d'espace, `setScore` écriture `project()`) ; `recovery-fields.ts` (bloc
    BAO-17 : `saveCriterion: update(trim('name'), 'weight', 'direction')`, `archiveCriterion: none()`, `setScore: none()`
    — l'événement ne porte pas la note) ; `f3b-garde-inventaire.test.ts` (bloc « BAO-17 (ajout seul) » après la
    définition d'`EXCEPTIONS` : `MODULE_DIR.portfolio`, `BY_SERVICE.portfolio = ['portfolio.setScore']`, deux
    `EXCEPTIONS` avec raison) ; guide : section « Priorités et score ».
  - Vérifications : `bao17-score-pondere` **rouge d'abord** (module absent), puis 8/8 ; mutations du score **6/6
    tuées** (sens ignoré, note manquante comptée 0, bornes codées en dur, égalité non partagée, contrôle des bornes
    retiré, rang dense forcé) ; `bao17-priorites` 4/4 (aucun critère d'office, score, ex aequo, incomplet, mise de côté
    puis remise, historique avant/après, valeurs bornées, 20 critères, empreinte `projects`/`items` inchangée, événement
    sans note ni critère, projet clôturé refusé, droits, aucun refus inscrit) — **écrit après le service** : mutations
    5/6 tuées (garde du projet, critère mis de côté compté, note dans l'événement, note retirée gardée, limite des 20),
    **1 survivante expliquée** (P3 : notes lues sans fiche, sans effet car la ligne non lue est vidée ensuite — double
    garde) ; `bao17-priorites-equipe` 1/1 (chaîne réelle poste → point → poste : note écrite sur A lue sur B et
    inversement, critère mis de côté suivi, trois espaces identiques, copie réduite sans les notes de Beta, identifiant
    imposé au rejeu) ; mutations de réplication 2/2 tuées (table hors concordance, portée espace) ;
    `tests/unit-web/bao17-priorites.test.ts` 9/9 — il a trouvé un vrai défaut (accord de « Score incomplet »), corrigé ;
    mutations d'écran 4/4 tuées ; e2e `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao17-priorites.spec.ts
    tests/e2e/bao17-feuille-de-route.spec.ts --trace off` après `node scripts/build.mjs` : **2/2** (l'e2e de l'étape 1 a
    été étendu au cinquième onglet) ; `npm run typecheck`, `npm run lint:boundaries` : conformes ;
    `check-overlaps --statique --chantier BAO-17` en fin : aucun chevauchement (mêmes informations qu'au départ).
    `migrations-frozen` : **rouge attendu** (DEM-BAO17-2). Suite complète : en cours au moment de ce commit, résultat
    au prochain passage du journal.
  - Limites : saisie d'une note égale à la valeur en place : rien d'écrit ni capté (pas de « renvoi » d'une ressaisie,
    contrairement à `setCapacity`) ; unicité du nom et plafond de 20 critères vérifiés au rejeu aussi (une création
    concurrente peut y être refusée) ; le rang proposé n'est jamais retenu par le logiciel (Q3).
2026-11-19 — **Suite complète** (`npx vitest run`, un seul vitest, 2 234 s) sur la tête de l'étape 2 : 18 537 réussis,
  **27 échoués**, 202 ignorés, 2 échecs attendus. Classement des 27 :
  - **2 défauts de mes fichiers, corrigés** dans ce passage : `aud-3-pluriels` (balayage « (s) » : l'appel
    `criteria(s)` de `priorities.ts`, renommé `readCriteria`) et `e-methode-mots` (« Phase » à l'écran : classe
    `roadmap-phase`, renommée `roadmap-step`) ; relancés verts, avec `bao17-feuille-de-route` (écran) et
    `bao17-priorites` ; e2e des deux onglets relancés après `node scripts/build.mjs` : 2/2 ; `npm run typecheck` conforme.
  - **6 listes figées d'autres responsables**, en Demandes : `migrations-frozen` (DEM-BAO17-2), `tl2-historique-api`
    (DEM-BAO17-4), `w4-1-journal-genres` (DEM-BAO17-5), `sync-dossier-recuperation` (DEM-BAO17-6),
    `sync-portees-coordination` (DEM-BAO17-7), `sync-capacites-declarations` (DEM-BAO17-8). Elles resteront rouges sur
    cette branche jusqu'à l'intégration.
  - **19 sans lien avec ce chantier** (lecteur OneNote facultatif absent de ce poste : « Le lecteur OneNote facultatif est
    absent. Préparez le composant avec l'application ») : `documents-one` (4), `formats-pieces` intégration (1),
    `formats-pieces` unitaire (1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Non relancés
    sur la tête de départ : leur cause (composant non préparé) est indépendante des fichiers touchés ici (hypothèse).
  - Sortie gardée dans le bloc-notes de la session (non versée au dépôt).
  - Décisions ouvertes : Q1 à Q3 (propositions prudentes appliquées, réversibles) ; DEM-BAO17-1 à 8. Rien n'est annoncé
    terminé : l'orchestrateur intègre et vérifie sur le produit assemblé.


2026-11-19 — **Relance 1** (corrections de la relecture adverse indépendante). Partie de `claude/bao-17-portefeuille`. Aucun fichier
  hors liste ; ni `.github/`, ni registre, ni STATUS, ni DECISIONS, ni § 8 de `CONTRACTS.md` ; DEM-BAO17-1 à 8 inchangées ;
  échecs du lecteur OneNote non touchés. Note de poste : `node_modules` était absent du conteneur (le `typecheck` de départ
  sortait en erreur « type 'node' introuvable ») ; `npm ci` l'a installé, puis `typecheck` : 0.
  1. **Chemin « sans droit » des écrans — fait.** `loadPriorities` est exporté (`PrioritiesPanel.tsx` l. 318) ; la lecture de la
     feuille de route est extraite en `loadRoadmap` (`RoadmapPanel.tsx` l. 135, utilisée par `RoadmapPanel`). Essai
     `tests/unit-web/bao17-droits-ecran.test.ts` : l'aperçu des droits est simulé au niveau du client (`access.status`,
     `access.myPermissions` → « refusé » ou « selon l'élément ») pour que le **vrai** `callIfAllowed` s'exécute (simuler
     `permissionFor` seul ne l'atteint pas : `callIfAllowed` lit `decisionFor` dans son module) ; résultat `null` (état
     « refusé ») et aucune lecture `portfolio.*` partie. Cas « droit accordé » : une lecture, notes modifiables seulement pour
     un projet actif lu et permis. Rouge d'abord : `loadPriorities is not a function` (sortie gardée au bloc-notes,
     `rouge1.txt`). Mutation : `call` à la place de `callIfAllowed` dans les deux chargeurs → 3 essais rouges.
  2. **Promesse rejetée — fait.** Nouvelle aide `runForm` (`priorities/model.ts` l. 63-65), employée dans le formulaire
     (`PrioritiesPanel.tsx` l. 67, envoi) et dans la modification d'un critère (l. 117 ; appel de `onSaveCriterion` ; la bannière reste posée
     par `run`). Essai : la promesse se résout, la suite ne s'exécute pas. Rouge d'abord (`runForm is not a function`) ;
     mutation (`.then(onDone)` sans rattrapage) → rouge. Limite : le formulaire lui-même n'est pas rendu dans un navigateur par
     un essai (pas de jsdom dans le dépôt) ; c'est `runForm` qui est essayé, et l'e2e des priorités passe toujours.
  3. **Projet prêté — fait côté texte, pas côté écran.** La ligne `PortfolioPriorityRow` ne dit pas si ce poste a prêté ou donné
     le projet ; la garde (`lentWriteGate`) ne refuse que sans l'accord de la personne (2 minutes). L'exclure à l'écran
     demanderait d'ajouter une donnée au contrat : non fait. Phrase du guide nuancée (`docs/guide/07-portefeuille.md`, ligne
     « Droits ») : clôturé ou archivé ne se note pas ; prêté ou donné : accord habituel, sinon refus dit en bandeau. Commentaire
     de `priorities.ts` (en-tête) corrigé de même.
  4. **Mineurs.**
     - Règle « (note − 1) / 4 » générée : `valueRuleText(bounds)` (`backend/modules/portfolio/priorities.ts`, avant
       `PRIORITY_RULES`), employée avec `PRIORITY_BOUNDS.score`. Essai (autres bornes : « (note − 0) / 10 »).
     - Étape en cours introuvable : nouvel état `'unknown'` (contrat `PortfolioRoadmapPhase`, ajout dans ma propre interface ;
       `core/portfolio/roadmap.ts` l. 53-56) ; `current === null` reste « toutes passées ». Aucune étape « dépassée » dans le cas
       neutre. L'écran n'emploie pas `state` : aucun changement d'affichage.
     - Retirer une note (`null`) sur un critère mis de côté : **accepté** (`priorities.ts`, garde de `setScore` : seules les notes
       non nulles sont refusées). Lecture de la consigne : « est accepté par l'API » comme comportement à obtenir (avant :
       refusé). Essai d'intégration ajouté dans `bao17-priorites.test.ts` ; rouge d'abord (« est mis de côté : remettez-le pour
       noter »). À confirmer par la coordination si l'intention était inverse.
     - Tolérance des égalités : documentée dans l'en-tête de `weighted-score.ts` (elle s'enchaîne d'une ligne à la suivante) ;
       essai de caractérisation (A, B, C à 0,8 point, `epsilon` = 1 : les trois ex aequo).
     - Guide : critères portent le nom de leur auteur (créateur et dernier modificateur), dans ce que lisent les lecteurs du
       portefeuille ; l'écran ne l'affiche pas (précisé).
     - Banc `portfolio-perf.test.ts` relancé (`PORTFOLIO_BENCH=1`, 3/3). **Il ne mesure ni `portfolio.roadmap` ni
       `portfolio.priorities`** (fichier d'un autre responsable, non modifié) : mesures ci-dessous = lectures existantes seulement,
       sans effet de ce chantier. Médiane / max en ms : 5×100 : overview 0,3 / 0,5, dependencies 1,3 / 1,8, workload semaine
       13,2 / 14,4 ; 12×250 : overview 0,7 / 0,8, dependencies 6,8 / 8,1, workload semaine 58,8 / 61,0 ; 30×400 (12 000 objets) :
       overview 2,1 / 5,2, dependencies 32,3 / 34,4, targets 81,7 / 104,2, workload semaine 228,2 / 365,9, mois 173,9 / 234,0.
  - Commandes exécutées (décomptes recopiés des sorties) : `npm ci` (410 paquets) ; `npm run typecheck` : sortie 0 (au début :
    2, `node_modules` absent) ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-17` : « aucun chevauchement
    trouvé » ; `npm run lint:boundaries` : conformes ; `npx vitest run` (essais rouges, `bao17-droits-ecran` + `bao17-relance1`) :
    8 échoués / 1 réussi, puis 9/9 ; `bao17-priorites` (intégration) rouge 1 échoué / 3 réussis, puis 4/4 ; mutations de
    `bao17-droits-ecran` : 4 échoués / 1 réussi ; essais touchés (14 fichiers : `bao17-*` unit, unit-web et intégration,
    `aud-3-pluriels`, `e-methode-mots`, `cal-charge-pret`, `recovery-fields-ecrans`, `f3b-garde-inventaire`) : 185/185 ;
    `PORTFOLIO_BENCH=1 npx vitest run tests/integration/portfolio-perf.test.ts` : 3/3 ; `node scripts/build.mjs` : sortie 0 ;
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao17-priorites.spec.ts tests/e2e/bao17-feuille-de-route.spec.ts
    --trace off` : 2/2.
  - Non relancé : la suite complète (inchangée depuis la section précédente ; 27 échecs classés plus haut, dont 6 listes figées en
    Demandes et 19 du lecteur OneNote). Rien n'est annoncé terminé : l'orchestrateur intègre et vérifie sur le produit assemblé.
