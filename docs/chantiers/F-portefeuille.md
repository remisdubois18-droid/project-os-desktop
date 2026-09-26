# Chantier F — Portefeuille : indicateurs consolidés, dépendances entre projets, charge partagée

- **Branche** : `claude/chantier-f-portefeuille` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-21 (« Les indicateurs peuvent remonter aux projets sources ; dépendances et charge partagée sont visibles »)
- **Dépend de** (lecture seule) : projets et objets du noyau (`projects.*`, `items.*`), phases (`phases.overview`),
  liens (`links.*`), historique (`history.list`), logique pure du cockpit (`src/core/domain/cockpit.ts`), des risques
  (`src/core/risks`) et de la finance (`src/core/finance`), navigation de l'interface (`src/renderer/shell/navigation.tsx`)

## Principes (décidés par la coordination)

- **Aucune donnée métier en double** : chaque indicateur du portefeuille est recalculé à la lecture à partir des
  projets sources, et chaque valeur permet de **remonter** au projet (et, si possible, à l'objet) d'origine.
- **Chaque projet reste piloté par sa méthode** : les indicateurs s'appuient sur la configuration de la méthode du
  projet (traits, rôles, catégories d'état, blocs `modules.risks` / `modules.finance`). Des projets de méthodes
  différentes coexistent ; un indicateur sans objet pour une méthode s'affiche « non applicable », jamais 0.
- **Dépendances entre projets** : liens `depends_on` du noyau, contrat fixé par la coordination (voir ci-dessous).
  Le module ne crée pas d'autre forme de lien.
- **Charge partagée** : charge par ressource et par période, sommée sur les projets (bloc `modules.finance.workload`
  de chaque méthode ; logique `computeWorkload`). Ressource = nom libre d'un champ personne (hypothèse réversible E-5,
  arbitrage A5 ouvert). La capacité partagée d'une ressource, si elle est proposée, est une donnée du module
  (table `portfolio_*`) : ne pas modifier le module finance ni ses tables.
- **Calculs visibles** : chaque agrégat affiche sa règle (quels projets, quels objets, quelles exclusions).
- Projets clôturés ou archivés exclus par défaut, avec un filtre pour les inclure.
- Aucune IA, aucun réseau ; aucune règle métier propre à une organisation (en particulier aucune règle Exempleville).

## Contrat noyau fourni par la coordination (lecture seule pour le chantier)

- `links.create({ projectId, fromId, toId, kind: 'depends_on' })` : `fromId` dépend de `toId` ; `toId` peut appartenir
  à **un autre projet** (seuls les genres de `CROSS_PROJECT_LINK_KINDS` le peuvent) ; le lien appartient au projet de
  `fromId`, qui doit être modifiable ; dépendances circulaires refusées (`VALIDATION`, « Dépendance circulaire… ») ;
  l'événement d'historique porte `data.toProjectId` si la cible est dans un autre projet.
- `links.list({ projectId, itemId?, kind?, includeIncoming? })` : `includeIncoming: true` ajoute les liens d'autres
  projets qui visent un objet du projet.
- Côté backend, la session donne accès aux services du noyau (`s.projects`, `s.items`, `s.links`, `s.phases`,
  `s.history`…) : les utiliser plutôt que lire les tables directement.
- Navigation : `useNavigation().navigate({ kind: 'project', projectId, tab })` ; clés d'onglet : `cockpit`,
  `view:<clé de vue>`, `tab:<clé d'onglet de module>` (ex. `tab:risks`, `tab:finance`), `phases`, `baselines`, `sheet`,
  `history`.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/portfolio.ts` (méthodes `portfolio.*`)
- `src/core/portfolio/**` (logique pure : agrégats, dépendances, charge partagée)
- `src/backend/modules/portfolio/**` (migrations `portfolio.NNNN_nom` si une table est nécessaire)
- `src/renderer/features/portfolio/**` (section d'espace « Portefeuille », onglet de projet « Dépendances », encart de
  tableau de bord éventuel via `cockpitCards`)
- `tests/unit/portfolio*.test.ts`, `tests/integration/portfolio*.test.ts`, `tests/e2e/portfolio.spec.ts`
- `docs/chantiers/F-portefeuille.md`

## Résultats attendus

1. **Section d'espace « Portefeuille »** : tableau des projets avec, pour chacun, méthode et version, phase courante et
   prochain jalon, avancement (même règle que le tableau de bord du projet), éléments en retard, bloqués, décisions
   attendues, risques (niveau le plus élevé et effectif), budget (prévu / engagé / réalisé, dépassement), dernière
   activité ; totaux ou synthèses du portefeuille avec leur règle de calcul ; chaque valeur ouvre le projet source sur
   l'onglet pertinent.
2. **Dépendances** : onglet de projet « Dépendances » (dépend de / nécessaire à, y compris entre projets ; ajout et
   retrait d'une dépendance ; choix de la cible parmi les objets des projets actifs) et vue d'ensemble dans le
   portefeuille ; **conflits signalés** (ex. l'objet amont est en retard, annulé, ou son échéance dépasse le début ou
   l'échéance de l'objet aval), avec l'explication.
3. **Charge partagée** : charge par ressource et par période sur l'ensemble des projets, détail par projet et par
   objet, surcharge signalée si une capacité partagée est connue ; charge non planifiée visible.
4. Persistance et cohérence : les vues se mettent à jour après chaque écriture validée (`data.changed`).

## Critères de validation

- Unitaires : agrégats par projet (méthodes différentes, indicateur non applicable), détection des conflits de
  dépendance, charge sommée par ressource et période.
- Intégration : deux ou trois projets de méthodes différentes (`builtin.simple` 1.4.0, `builtin.phases` 1.1.0,
  `builtin.blank`) ; indicateurs recalculés après modification et transition ; dépendance entre projets créée,
  conflit détecté puis résolu ; charge partagée ; projet clôturé exclu par défaut ; persistance après réouverture.
- e2e `portfolio.spec.ts` : créer deux projets, une dépendance entre projets depuis l'onglet « Dépendances », voir le
  portefeuille (indicateurs, dépendance en conflit), cliquer une valeur → projet source ouvert sur le bon onglet ;
  fermer/relancer : tout est conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Aucune n'est bloquante : chaque point a un contournement dans les fichiers du chantier.

| N° | Sujet | Contexte et proposition | Contournement actuel |
|---|---|---|---|
| F-1 | Documentation partagée | Ajouter à `CONTRACTS.md` (journal), `ARCHITECTURE.md` §7 bis et `STATUS.md` : contrat `portfolio.*` (6 méthodes), migration `portfolio.0001_capacities`, événement `portfolio.capacity_set` (`entityKind: 'portfolio_capacity'`, `projectId: null`, résumé `data.summary`) | Décrit dans cette fiche |
| F-2 | Libellés d'action de l'historique partagés | `ACTION_LABELS` existe dans `features/projects/history-text.ts` (interface) ; le backend du portefeuille en a besoin pour « Dernière activité ». Proposition : déplacer la table dans `src/core/domain` et l'importer des deux côtés | Copie locale dans `backend/modules/portfolio/service.ts` |
| F-3 | Date d'un jalon de phase | `PhaseDef` n'a pas de date prévue : pour une méthode à phases, « Prochain jalon » affiche le jalon de sortie de la phase courante sans date. Proposition (additive) : date prévue facultative du jalon (champ de projet désigné ou `PhaseDef.plannedDateField`) | Libellé seul, lien vers « Phases et jalons » |
| F-4 | Deux capacités pour une même ressource | Le module Finance garde une capacité **par projet** (`finance_capacities`) ; le portefeuille a une capacité **partagée** (`portfolio_capacities`, par unité et période). Arbitrage à rendre avec A5 / E-5 (ressources et comptes) : laquelle fait foi, faut-il dériver l'une de l'autre ? | Les deux coexistent ; le portefeuille n'utilise que la sienne, et l'explique |
| F-5 | Suppression d'un objet dont d'autres projets dépendent | `items.delete` accepte la suppression sans prévenir des dépendances entrantes ; le lien subsiste et le portefeuille signale « élément amont supprimé ». Proposition : avertissement (ou confirmation) dans la fiche de l'objet quand `links.list({ includeIncoming })` n'est pas vide | Conflit `upstream_deleted` affiché |
| F-6 | Historique du projet amont | La création d'une dépendance entre projets n'est tracée que dans l'historique du projet aval (propriétaire du lien). Proposition : événement miroir, ou affichage des liens entrants dans l'historique du projet cible | Onglet « Dépendances » du projet amont (« Nécessaire à ») |
| F-7 | Onglet « Dépendances » pour toute méthode ? | `tests/e2e/tranche1.spec.ts` (non attribué) fige la liste exacte des onglets d'un projet en méthode vierge. Proposition : rendre l'onglet disponible pour toute méthode (les dépendances sont des liens du noyau) et ajouter « Dépendances » à l'attendu de ce test | Onglet disponible seulement si la méthode planifie (type avec rôles `start` et `due`, ou vue `timeline`) : ni `builtin.blank` 1.0.0 ; ailleurs, le lien du portefeuille retombe sur le tableau de bord ; les dépendances d'un tel projet restent visibles et gérables par l'API et dans la vue d'ensemble du portefeuille |

## Journal

- 2026-09-26 — fiche créée par la coordination ; contrat des dépendances entre projets et pré-câblage du module fournis.
- 2026-09-26 — chantier lancé (session `session_0174ajFbPeCozgKbKr8p3Zgm`). Base verte constatée : `npm ci` puis
  `npm run verify` (228 tests, 15 parcours e2e).
- 2026-09-26 — tranche 1 : contrat `portfolio.*`, logique pure `src/core/portfolio`, backend (migration
  `portfolio.0001_capacities`) ; `tests/unit/portfolio.test.ts` (8 tests) verts.
- 2026-09-26 — tranche 2 : `tests/integration/portfolio.test.ts` (8 tests) verts.
- 2026-09-26 — tranche 3 : section « Portefeuille », onglet « Dépendances », e2e `tests/e2e/portfolio.spec.ts` vert
  (`node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts`). `npm run licenses` : OK (aucune dépendance ajoutée).
  Reste : `npm run verify` complet, fusion de la coordination, compte rendu final.

- 2026-09-26 — `npm run verify` avant fusion : 244 tests verts, mais 1 e2e en échec (`tranche1.spec.ts`, liste figée
  des onglets d'un projet en méthode vierge, qui voyait « Dépendances ») → contournement et demande F-7. Fusion de
  `origin/claude/cool-curie-c6snmd` (`9f2ee02`, chantier D et B-3) sans conflit ; `npm run verify` sur l'assemblage :
  **275 tests (30 fichiers) et 18 parcours e2e verts** ; `npm run licenses` : OK.

## Compte rendu final (2026-09-26)

**UC couvert** : UC-21 (« Les indicateurs peuvent remonter aux projets sources ; dépendances et charge partagée sont
visibles »). Statut proposé : *en développement → à intégrer* (l'intégration et le statut relèvent de la coordination).

### Résultats vérifiés

1. **Section « Portefeuille »** (menu latéral, onglet « Indicateurs ») : un tableau par projet — méthode et version,
   phase courante (rang / nombre), prochain jalon (jalon de sortie de la phase, ou prochain objet de trait
   `milestone`), avancement (règle du tableau de bord : `computeCockpit`), éléments en retard, bloqués, décisions
   attendues, risques (niveau le plus élevé atteint par un risque ouvert, effectif, nombre ouvert), budget (prévu /
   engagé / réalisé, dépassement), dépendances en conflit, dernière activité. « Non applicable » avec sa raison (jamais
   0) quand la méthode ne permet pas l'indicateur. Synthèses (projets, avancement global, retards, bloqués, décisions,
   risques ouverts, projets au niveau de risque maximal de leur échelle, budget **par devise**, projets en dépassement,
   dépendances en conflit), chacune avec sa règle et les projets contributeurs cliquables. Chaque valeur ouvre le
   projet source sur l'onglet pertinent (`cockpit`, `phases`, `tab:risks`, `tab:finance`, `tab:dependencies`,
   `history`). Filtre « Inclure les projets clôturés et archivés » (exclus par défaut, nombre exclu affiché).
2. **Dépendances** : onglet de projet « Dépendances » (groupe Pilotage) — « Dépend de » et « Nécessaire à (autres
   projets) », ajout (élément aval du projet, recherche de la cible parmi les objets non supprimés des projets actifs,
   sans accents ni casse) et retrait via `links.create` / `links.delete` du noyau ; vue d'ensemble dans le
   portefeuille. **Conflits expliqués** (aval encore ouvert) : amont supprimé, annulé, en retard, échéance amont
   postérieure au début de l'aval (ou, sans début, à son échéance). Cycles refusés par le noyau (message affiché).
3. **Charge partagée** : charge par ressource et par semaine ou par mois (période commune choisie), sommée sur les
   projets avec la règle de l'onglet « Charge » de chaque projet (`computeWorkload` sur la période commune), un
   tableau par unité (jamais d'addition d'unités différentes), détail par projet et par objet, charge non planifiée,
   capacité partagée saisie (table `portfolio_capacities`, écriture tracée `portfolio.capacity_set`), surcharges
   signalées par texte et marque ; projets dont la méthode ne configure pas la charge listés « non applicable ».
4. **Cohérence** : aucune donnée métier recopiée (tout est recalculé à la lecture) ; les vues se rechargent sur
   `data.changed` ; persistance vérifiée après réouverture (intégration et e2e).

### Fichiers (tous attribués)

`src/core/contracts/api/portfolio.ts` (6 méthodes : `overview`, `dependencies`, `targets`, `workload`, `capacities`,
`setCapacity`) ; `src/core/portfolio/{indicators,dependencies,workload,index}.ts` ;
`src/backend/modules/portfolio/{index,service,migrations}.ts` (migration `portfolio.0001_capacities`) ;
`src/renderer/features/portfolio/{index.tsx,PortfolioPage.tsx,IndicatorsPanel.tsx,WorkloadPanel.tsx,DependenciesTab.tsx,shared.tsx,portfolio.css}` ;
`tests/unit/portfolio.test.ts` (8), `tests/integration/portfolio.test.ts` (8), `tests/e2e/portfolio.spec.ts` (1) ;
cette fiche. Vérifié : `git diff --name-only origin/claude/cool-curie-c6snmd HEAD` ne liste que ces fichiers.

### Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| `npm ci` puis `npm run verify` (base) | 228 tests, 15 e2e verts |
| `npx vitest run tests/unit/portfolio.test.ts tests/integration/portfolio.test.ts` | 16 tests verts |
| `node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts` | 1 parcours vert (Electron réel, relance comprise) ; captures `test-results/screens/f01…f03` relues |
| `npm run verify` (avant fusion) | 244 tests verts ; 1 e2e en échec (`tranche1.spec.ts`, voir F-7) |
| `npm run verify` (après fusion de `9f2ee02` et contournement F-7) | **275 tests, 18 e2e verts** |
| `npm run licenses` | OK — aucune dépendance ajoutée |

### Décisions, hypothèses, limites

- *Décision (coordination)* : dépendances = liens `depends_on` du noyau ; aucune autre forme de lien créée.
- *Hypothèse réversible (E-5 / A5)* : ressource = valeur libre d'un champ personne, comparée après suppression des
  espaces de bord.
- *Hypothèse* : la « date du jour » est celle du poste (paramètre `today` envoyé par l'interface) ; les calculs purs
  n'y accèdent pas eux-mêmes.
- *Proposition* : « Projets au niveau de risque maximal » compare chaque projet à **sa propre** échelle (les niveaux de
  méthodes différentes ne sont pas comparés).
- *Limites* : un jalon de phase n'a pas de date (F-3) ; l'onglet « Dépendances » n'apparaît pas pour une méthode qui
  ne planifie pas (F-7), le lien du portefeuille retombe alors sur le tableau de bord ; les indicateurs sont
  recalculés à chaque lecture (non mesuré au-delà de quelques projets et centaines d'objets) ; pas d'encart de tableau
  de bord (`cockpitCards`) ajouté.
- *Aucune* règle propre à une organisation, aucune IA ni réseau, aucune validation officielle exécutée.

### Questions ouvertes

F-3 (date d'un jalon de phase), F-4 (capacité par projet vs capacité partagée, avec A5), F-5 (avertir avant de
supprimer un objet dont d'autres projets dépendent), F-6 (trace dans l'historique du projet amont), F-7 (onglet pour
toute méthode et mise à jour de `tranche1.spec.ts`) ; F-1 et F-2 sont des mises à jour documentaires ou de rangement.

## Note de décision — reprise après intégration (2026-09-26, 2ᵉ passage)

État constaté : UC-21 intégré par la coordination (`f2a9c51`, « vérifié (Linux) » dans `STATUS.md`) ; F-1 et F-5 faits,
F-2 et F-3 retenues, F-4 question ouverte (A5), F-6 « à étudier », F-7 non retenue. La branche du chantier a fusionné
`origin/claude/cool-curie-c6snmd` (`61b6a3c`) sans conflit. Aucune modification des contrats partagés ni du module E.

Légende : **[vérifié]** résultat d'une commande exécutée ; **[proposition]** à trancher par la coordination ;
**[hypothèse]** ; **[ouvert]**.

### 1. Anomalie corrigée dans le périmètre F [vérifié]

**Chiffres de charge différents entre Finance et Portefeuille sur les mêmes objets.** Une cellule du portefeuille
additionnait les contributions *déjà arrondies* de chaque objet, alors que l'onglet « Charge » (E) arrondit la somme.
Exemple reproduit par `tests/integration/portfolio-capacity.test.ts` : projet Alpha (`builtin.simple` 1.4.0), deux
actions de 1 j pour Claire, du dimanche 04/10 au mardi 06/10/2026 (1 jour sur la semaine du 28/09, 2 sur celle du 05/10) :

| Semaine | Finance (onglet « Charge ») | Portefeuille avant | Portefeuille après |
|---|---:|---:|---:|
| 28/09/2026 | 0,67 j | 0,66 j | 0,67 j |
| 05/10/2026 | 1,33 j | 1,34 j | 1,33 j |
| Total | 2 j | 2 j | 2 j |

Correction (`src/core/portfolio/workload.ts`) : la cellule du portefeuille = **somme des cellules telles que chaque
projet les affiche** (même arrondi au centième). Avec plusieurs projets, le portefeuille affiche donc ce que
l'utilisateur obtiendrait en additionnant les onglets « Charge » ; l'écart éventuel avec l'arrondi d'une somme non
arrondie (au plus 0,01 j par projet) est assumé et écrit dans les explications.

### 2. Cohérence Finance / Portefeuille sur un même exemple [vérifié]

Projets Alpha (`builtin.simple` 1.4.0) et Beta (`builtin.phases` 1.1.0), charge en j par semaine dans les deux
méthodes ; Claire : 3 j dans Alpha (échéance 07/10), 4 j dans Beta (échéance 08/10) ; capacité saisie dans l'onglet
« Charge » de **chaque** projet : 5 j / semaine.

| Où | Semaine du 05/10 | Capacité appliquée | Surcharge |
|---|---:|---|---|
| Finance, Alpha | 3 j | 5 j (saisie dans Alpha) | non |
| Finance, Beta | 4 j | 5 j (saisie dans Beta) | non |
| Portefeuille, sans capacité partagée | 7 j (3 + 4) | aucune (les capacités par projet ne sont pas reprises) | non annoncée |
| Portefeuille, capacité partagée 5 j | 7 j | 5 j (saisie dans le portefeuille) | **oui, dépassement de 2 j** |

Les chiffres de charge concordent ; seules les capacités diffèrent, par construction (F-4). L'explication affichée
le dit désormais : « Les capacités saisies dans l'onglet « Charge » de chaque projet ne sont pas reprises : elles ne
valent que pour ce projet. » Autres écarts légitimes, déjà expliqués à l'écran : période (le portefeuille peut
afficher au mois un projet dont la méthode compte à la semaine), projets clôturés ou archivés (exclus par défaut du
portefeuille, visibles dans leur onglet), unités différentes (jamais additionnées).

### 3. Ressources identifiées par texte libre : limites signalées, jamais masquées [vérifié]

Hypothèse réversible E-5 (en attendant A5) : une ressource est la valeur exacte d'un champ personne, espaces de bord
retirés. Conséquences, désormais **signalées** dans la charge partagée (`SharedWorkload.nameWarnings`, bloc
« Ressources identifiées par leur nom : à vérifier » et marque sur la ligne) :

- **Homonymes** : un même nom dans plusieurs projets est additionné. On ne peut pas savoir s'il s'agit de la même
  personne ; chaque cas est signalé (« « Claire » apparaît dans 2 projets (Alpha, Beta) : les charges sont
  additionnées comme s'il s'agissait d'une seule personne. S'il s'agit d'homonymes, la somme et la surcharge sont
  fausses… »), avec le détail par projet déjà visible.
- **Écritures voisines** (casse, accents, espaces intérieurs : « Hélène  Martin » / « helene martin ») : jamais
  additionnées, signalées ; la capacité partagée ne s'applique qu'à l'écriture exacte (vérifié : 5 j pour l'une,
  aucune pour l'autre).
- Non traité [ouvert] : fautes de frappe (« Clare »), initiales, changement de nom ; seule une identité de ressource
  (A5, comptes ou annuaire local) le réglera.

### 4. Performance : scénario, mesures, décision [vérifié]

Scénario : `tests/integration/portfolio-perf.test.ts`, désactivé par défaut ; lancement
`PORTFOLIO_BENCH=1 PORTFOLIO_BENCH_SIZES="12x250,30x400,60x500" npx vitest run tests/integration/portfolio-perf.test.ts --silent=false --reporter=verbose`.
Jeu généré par l'API réelle : méthodes alternées `simple` 1.4.0 / `phases` 1.1.0 / `blank` ; ~70 % d'actions
(15 ressources, charge, dates sur six mois, 5 % bloquées), ~10 % de décisions, de risques cotés et de lignes
budgétaires ; ~5 % des actions dépendent d'une action d'un autre projet. Médiane de 7 appels après échauffement.
Machine : conteneur Cloud 4 vCPU, Node 22.22 (Vitest ; Electron embarque Node 24, non mesuré ; poste Windows non mesuré).

| Appel (médiane, ms) | 12 × 250 = 3 000 objets, 132 dép. | 30 × 400 = 12 000, 524 dép. | 60 × 500 = 30 000, 1 326 dép. |
|---|---:|---:|---:|
| `projects.list` (référence noyau) | 2,1 | 7,9 | 22,8 |
| `finance.workload`, 1 projet (référence E) | 5,9 | 7,1 | 8,5 |
| `portfolio.overview` | **61,9** | **255,2** | **641,3** |
| `portfolio.dependencies`, ensemble | 23,8 | 105,9 | 271,4 |
| `portfolio.dependencies`, 1 projet (onglet) | 10,9 | 45,5 | 72,8 |
| `portfolio.targets`, recherche (à chaque frappe) | 20,4 | 88,3 | 216,9 |
| `portfolio.workload`, semaine | 47,9 | 179,7 | 464,3 |
| `portfolio.workload`, mois | 35,5 | 137,9 | 336,2 |

Décomposition de `portfolio.overview` (un passage, ms) :

| Étape | 3 000 | 12 000 | 30 000 |
|---|---:|---:|---:|
| Indicateurs, calcul pur (tableau de bord, risques, budget) | 29,9 | 117,7 | 311,0 |
| Lecture des objets (`items.list`, analyse JSON) | 13,5 | 60,9 | 170,4 |
| `phases.overview` (projets à phases) | 5,6 | 22,6 | 60,0 |
| Conflits de dépendance, calcul pur | 3,9 | 19,4 | 62,7 |
| `projects.list`, dernier événement, liens, méthodes | 6,5 | 20,8 | 61,6 |
| *Pour comparaison : `computeWorkload` (E) sur tous les projets* | *24,2* | *95,4* | *258,3* |

Analyse : coût **linéaire** (~20 µs par objet pour `overview`), sans effet quadratique ; l'essentiel est le coût des
calculs purs partagés (tableau de bord, registre des risques, budget, charge), identique à celui que chaque onglet de
projet paie déjà pour un projet. Risque réel : le backend s'exécute dans le processus principal (synchrone) ; la page
Portefeuille recharge la vue active à chaque écriture (`data.changed`), soit un gel de 0,25 s à 12 000 objets et
0,65 s à 30 000 ; la recherche de cibles coûte 88 à 217 ms **par frappe** au-delà de 12 000 objets.

**Décision : aucune optimisation dans ce passage** — à la taille représentative (quelques projets, centaines d'objets
chacun) tous les appels restent sous 70 ms. Seuil proposé pour optimiser : `portfolio.overview` > 200 ms en médiane sur
des données réelles (≈ 10 000 objets actifs). Pistes, par gain attendu et dans cet ordre [proposition] :
1. Recherche de cibles (périmètre F) : attente de 250 ms après la frappe et pré-filtre SQL sur la référence et le titre
   au lieu de charger tous les objets.
2. Onglet « Dépendances » (F) : ne plus construire `projects.list` (compteurs) ni charger tous les objets des projets
   liés ; lire seulement les objets aux extrémités.
3. `overview` (F) : mémoriser les indicateurs par projet, invalidés par le numéro du dernier événement du projet ; une
   écriture ne recalcule alors qu'un projet (~10 ms).
4. Backend dans un `utilityProcess` (coordination, `ARCHITECTURE.md` §8) : supprime le gel de l'interface quel que soit
   le module.

### 5. F-3 — Date prévue facultative d'un jalon de phase, propre au projet [livré par la coordination ; écarts signalés]

Ma proposition (date propre au projet, colonne facultative sur `project_phases`, API dédiée, événement, écrans
Phases / tableau de bord / portefeuille) a été **réalisée en parallèle par la coordination** (`638b262`, « proposition
réversible, à confirmer ») et fusionnée ici. Comparaison [vérifié par lecture du code et des tests] :

| Aspect | Proposé | Livré (`638b262`) | Commentaire |
|---|---|---|---|
| Où vit la date | Projet, pas méthode | `project_phases.planned_end` | Conforme ; variante « champ désigné par la méthode » écartée (nouvelle version de méthode + migration UC-14 de chaque projet) |
| Migration | `ADD COLUMN`, NULL = non planifié | `core.0006_phase_planning`, idem | Conforme ; aucune reprise ; projets existants « date non planifiée » |
| API | `phases.plan({ projectId, rev, phaseKey, plannedDate })` | `phases.plan({ projectId, phaseKey, plannedEnd })` | **Sans `rev`** : deux saisies concurrentes ne sont pas détectées (le dernier enregistrement l'emporte, les deux sont tracés). Risque faible en mode local mono-utilisateur ; à revoir avec UC-36 |
| Refus | Projet clôturé, phase inconnue ou passée, date invalide | Idem | Conforme |
| Événement | `phase_planned` | `milestone_planned`, avant / après, résumé | Conforme |
| Règle « dépassé » | Date < aujourd'hui, phase non passée | Tableau de bord : date < aujourd'hui et projet actif | Conforme (la date n'existe que pour la phase courante ou à venir) |
| Portefeuille | Date + « dépassé » + synthèse | Date seule | **Écart corrigé dans ce passage** (voir ci-dessous) |
| Migration de méthode, références, export | Hors V1 | Non traités | Restent ouverts : dates d'une phase supprimée masquées (ligne orpheline), non capturées par les références (UC-19), absentes de l'export JSON (comme statuts et décisions de jalon : écart existant, chantier A) |

**Anomalie corrigée (périmètre F) [vérifié]** : le tableau de bord signalait « date dépassée » alors que le
portefeuille affichait la même date sans la signaler. `PortfolioMilestone.late` (ajout au contrat F) applique la même
règle (date prévue < aujourd'hui, projet actif) ; mention « Date dépassée » dans la colonne « Prochain jalon » et
synthèse « Jalons de phase dépassés » avec sa règle. Tests : `tests/unit/portfolio.test.ts` (dépassé, projet
clôturé non signalé, synthèse), `tests/e2e/portfolio.spec.ts` (jalon planifié par `phases.plan` dans le passé →
« Date dépassée » et synthèse).

Reste proposé [proposition] : ajouter `rev` à `phases.plan` avec UC-36 ; capturer les dates prévues dans les
références (glissement de jalon) ; exporter l'état des phases (chantier A).

### 6. F-4 — Source de vérité de la capacité et allocations par projet [proposition]

Constat [vérifié] : `finance_capacities (project_id, resource)` = capacité par période de la méthode du projet, dans
son unité ; `portfolio_capacities (resource, unit, period)` = capacité partagée ; aucune ne référence l'autre
(exemple chiffré au §2).

Proposition :
- **Source de vérité de la disponibilité d'une ressource = la capacité partagée** (portefeuille), par ressource,
  unité et nature de période : la disponibilité d'une personne ne dépend pas du projet.
- La capacité saisie dans un projet devient une **allocation** : la part de la ressource réservée à ce projet.
- Règles : R1 surcharge dans le projet = charge du projet > allocation (inchangé, E) ; R2 surcharge dans le
  portefeuille = somme des charges > capacité partagée (inchangé, F) ; R3 **sur-allocation** = somme des allocations
  des projets actifs de même unité et même période > capacité partagée → avertissement dans le portefeuille, jamais
  bloquant ; R4 allocation d'un projet dont l'unité ou la période diffère : affichée « non comparable », non additionnée ;
  R5 aucune capacité fabriquée : sans capacité partagée, la somme des allocations n'en tient pas lieu.

| Aspect | Proposition |
|---|---|
| Données existantes | Aucune modification : les valeurs de `finance_capacities` deviennent des allocations par simple changement de libellé |
| Migration | Aucune |
| Contrats | Aucun contrat partagé. Lecture des allocations par le portefeuille via l'API publique `finance.capacities` (appel au répartiteur par `ctx.app`) plutôt que par la table d'E — à autoriser par la coordination (règle « un module n'importe pas un autre module ») ; ajout au contrat F : `SharedResource.allocations: { projectId, projectName, allocation, comparable }[]` et avertissements R3 |
| Écrans | E (`WorkloadTab`) : colonne « Capacité » renommée « Allocation au projet (j / semaine) », aide « la capacité totale de la personne se saisit dans le Portefeuille » — **demande à E** ; F : colonne « Allocations (projets) » avec somme et détail, avertissement « sur-allocation » |
| Tests | F intégration : somme des allocations par unité et période, « non comparable », R3, absence de capacité fabriquée ; E : libellés ; e2e `portfolio.spec.ts` : une étape R3 |
| Dépendance | A5 : tant que la ressource est un texte libre, allocations et capacités s'appliquent à l'écriture exacte (voir §3) ; l'identité de ressource fixera la clé commune |

**Version la plus simple** : aucune donnée nouvelle ; libellé « Allocation au projet » dans E ; dans le portefeuille,
colonne en lecture seule des allocations et avertissement de sur-allocation.

### 7. F-6 — Événement miroir dans l'historique du projet amont [proposition : ne pas le faire]

Constat [vérifié] : la création d'une dépendance entre projets est tracée dans le projet aval (propriétaire du lien)
avec `data.toProjectId` ; **la suppression ne porte pas `toProjectId`** (asymétrie dans `links.delete`) ; le projet
amont voit l'état courant dans « Dépendances › Nécessaire à » ; la suppression d'un élément dont d'autres dépendent
est désormais annoncée (F-5).

Un événement miroir poserait plus de problèmes qu'il n'en règle :
- doublon dans le journal d'espace (chantier A) et dans l'export, qui lisent tous les événements ;
- « Dernière activité » du projet amont modifiée par l'action d'une autre équipe ;
- écriture dans l'historique d'un projet clôturé ou archivé (une cible clôturée reste autorisée par le noyau) ;
- deux événements pour un seul fait, à maintenir cohérents (création, suppression, restauration).

Le besoin réel (« savoir que d'autres dépendent de mon élément ») est couvert par l'onglet et par l'avertissement
F-5 ; un besoin d'**information au fil de l'eau** relève des notifications, pas de l'historique.

| Aspect | Proposition |
|---|---|
| V1 (la plus simple) | Aucun événement miroir, aucun écran. Seule correction noyau proposée : `links.delete` enregistre aussi `toProjectId` (une ligne, additive, symétrique de la création) |
| Données existantes / migration | Aucune ; les anciennes suppressions restent sans `toProjectId` (non reconstituables) |
| Tests | `links.test.ts` : l'événement de suppression d'une dépendance entre projets porte `toProjectId` |
| Plus tard, si le besoin est confirmé | Lecture seule : `history.list({ projectId, includeIncomingLinks: true })` ajoute les événements de lien dont `data.toProjectId` vise le projet, marqués « depuis le projet X » dans l'onglet Historique ; aucun stockage en double. Tests : historique du projet amont, journal d'espace sans doublon |

### 8. Vérifications exécutées dans ce passage

| Commande | Résultat |
|---|---|
| `git merge origin/claude/cool-curie-c6snmd` (`61b6a3c`) | sans conflit |
| `npx vitest run tests/integration/portfolio-capacity.test.ts` avant correction | échec attendu : 0,66 / 1,34 j au lieu de 0,67 / 1,33 j |
| `npx vitest run tests/unit/portfolio.test.ts tests/integration/portfolio*.test.ts tests/integration/finance.test.ts` | 26 tests verts (+ scénario de mesure ignoré) |
| `node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts` (étape « homonymie possible » ajoutée) | vert ; capture `f03-charge-partagee` relue |
| `PORTFOLIO_BENCH=1 … portfolio-perf.test.ts` (3 tailles) | mesures ci-dessus |
| `npm run verify` (après fusion de `61b6a3c`) | 285 tests verts, 3 ignorés (scénario de mesure), 22 parcours e2e verts |
| `git merge origin/claude/cool-curie-c6snmd` (`0f3b248`, dont F-3 `638b262`) | sans conflit |
| `node scripts/run-e2e.mjs tests/e2e/portfolio.spec.ts tests/e2e/phases.spec.ts` (après correction « date dépassée ») | 2 parcours verts |
| `npm run verify` final (assemblage `0f3b248` + corrections F) | **301 tests verts, 3 ignorés (mesure), 23 parcours e2e verts** |
| `npm run licenses` | OK (code 0) — aucune dépendance ajoutée |

### 9. Points ouverts pour la coordination

- F-4 : choisir la source de vérité (proposé : capacité partagée) et autoriser la lecture des allocations d'E par l'API
  `finance.capacities` ; demande à E : libellé « Allocation au projet ».
- F-6 : confirmer « pas d'événement miroir » ; ajouter `toProjectId` à l'événement de suppression d'un lien (noyau).
- F-3 : `rev` sur `phases.plan` (UC-36), dates prévues dans les références (UC-19), export JSON de l'état des phases (A).
- Performance : optimiser seulement au seuil proposé (§4) ; mesure à refaire sur le poste Windows et dans Electron.
- A5 : identité de ressource ; d'ici là, homonymes et écritures voisines restent signalés, pas résolus.

