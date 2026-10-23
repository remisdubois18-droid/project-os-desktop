# Sonde SEC-2a — portefeuille d'un compte qui ne voit pas tout

Tête sondée : `72469e97` (branche `claude/chantier-sec-fuites-modules`), arbre propre. Aucun fichier modifié hors de l'essai
sonde, rien commité. L'essai est exclu de git par `.git/info/exclude` (motif `tests/integration/sec2*-sonde-*.test.ts`,
déjà présent).

- Essai : `/home/user/project-os-desktop/tests/integration/sec2a-sonde-portefeuille.test.ts` (7 cas)
- Commande : `TMPDIR=/dev/shm npx vitest run tests/integration/sec2a-sonde-portefeuille.test.ts`
- Résultat : **5 rouges, 2 verts (témoins)** ; sortie complète :
  `/tmp/claude-0/-home-user-project-os-desktop/01a76c2e-3462-569f-b5e4-1a7352066167/scratchpad/sec2/sonde-2a-run.txt`
- `tsc -p tsconfig.node.json` : aucune erreur dans l'essai. Les 52 erreurs DOM déjà présentes dans `src/renderer` et
  `tests/e2e` sont les mêmes sans l'essai : elles viennent de l'environnement.

## Jeu d'essai

Espace d'équipe avec trois projets en `builtin.simple` :

- **Travaux** : A-1 en retard (échéance 2026-10-01), A-2 terminée, D-1 « Décision SECRET-T » à instruire.
- **Voirie** : « Action SECRET-V », en retard et bloquée.
- **Clos** : projet clôturé.

Il y a aussi un lien : A-1 dépend de l'action de Voirie. On se place au 2026-10-20.

Comptes utilisés :

- **Pia** : groupe « portfolio » en lecture sur l'espace. Elle n'a que le portefeuille, comme le compte de la revue.
- **Tia** : groupe « portfolio » sur l'espace, plus la lecture du type `action` de Travaux. Sa liste des projets donne
  `['Travaux']`.
- **Léa** : préréglage « Responsable de projet » attribué sur Travaux. Elle lit tout Travaux et sa liste des projets donne
  `['Travaux']`.

Ce que la sonde appelle « lu », sans la grille : un objet est lu si `items.get` est accordé. Un nom de projet est vu s'il
figure dans le `projects.list` du même compte.

## Verdicts par constat

| # | Constat | Verdict | Preuve (sortie de l'essai) |
|---|---|---|---|
| T1 | `totals` calculés sur tout l'espace, alors que les lignes sont filtrées après coup | **CONFIRMÉ** | Pia : les totaux donnent `{overdue:'2', blocked:'1', pendingDecisions:'1'}` alors que la somme des lignes rendues fait `0/0/0`. `totals` ≠ `computeTotals(rows)` : `projectIds` des retards = les deux projets, alors qu'aucune ligne n'en porte. Tia : 2 en retard, 1 bloqué, 2 projets, contre 1, 0 et 1 attendus. C'est le « ligne à 0, total à 1 » de la revue. |
| N | Noms de projets non vus | **CONFIRMÉ** | Tia reçoit les lignes `['Travaux','Voirie']` alors que sa liste des projets ne contient que Travaux. Pia reçoit `['Travaux','Voirie']` avec une liste des projets vide (`projects.list` lui est refusé). |
| T2 | Avancement et « Décisions attendues » comptant des objets non lus | **CONFIRMÉ** | Ligne Travaux de Tia : `{done:1, counted:3}` au lieu de `{done:1, counted:2}`, car la décision D-1, non lue, compte comme élément de travail. Avancement global à « 25 % » au lieu de « 50 % ». « Décisions attendues » à 1 au lieu de 0. |
| T4b | `portfolio.workload` nomme un projet non vu | **CONFIRMÉ** | Tia : `projects[].projectName` contient `'Voirie'`. |
| X | `excluded.count` compte des projets clôturés que le compte ne voit pas (constat nouveau) | **CONFIRMÉ** | Tia : `excluded.count = 1` (« Clos ») au lieu de 0. |
| L | « Léa privée du portefeuille de son propre projet » | **CONFIRMÉ** | `portfolio.overview` est refusé : « n'a pas la permission « Lire le portefeuille » (portfolio.overview) sur l'espace — accordée seulement sur le projet « Travaux » ». Même refus pour `portfolio.workload` et pour `portfolio.dependencies` sans `projectId`. |
| — | Titres d'objets non lus dans `overview` et `workload` | **INFIRMÉ** | Aucun « SECRET » chez Pia ni chez Tia : les lignes sont déjà filtrées par `filterPortfolioOverview`. |
| — | Dépendances du portefeuille et export `.vsdx` | **INFIRMÉ** (témoin vert) | Ni titre ni « Voirie » dans `portfolio.dependencies` ni dans le fichier `.vsdx` de Tia : l'extrémité est masquée (MC19-K-8). |
| — | Témoin du propriétaire | vert | `totals` = `computeTotals(rows)`, 2 en retard. |

Constats relevés à la lecture du code seulement (non exécutés : la méthode simple n'a ni risques ni budget) :

- Avec un objet illisible, les champs suivants comptent encore tous les objets :
  - `risks.value.open`, `unrated` et `highest.count` ;
  - les sommes `budget.planned`, `budget.committed` et `budget.actual`.
- `rows[].dependencyConflicts` compte les conflits dont l'objet aval n'est pas lu (`portfolio/service.ts:488`).
- Pour un lecteur partiel (sans `projects.get`), la ligne donne `code`, `phase`, le jalon de phase (date prévue) et la
  date et l'auteur de `lastActivity`. Or le résumé projeté de `projects.list` retire justement ces données (`code: null`,
  `currentPhase: null`, dates vides) : voir `access/service.ts:2305-2332`, `partialSummary`.

## Pourquoi (chemins)

- Calcul du module sur tout l'espace :
  - `src/backend/modules/portfolio/service.ts:478-519` (`computeOverview`) : `selected` prend tous les projets
    (`:470-472`), `items: cache.liveItems(p.id)` les objets non filtrés (`:501`), puis `totals: computeTotals(rows)`
    (`:515`) et `excluded` (`:516`) ;
  - `workload` (`:589-595`) : tous les projets et tous les objets.
- Filtre d'accès appliqué après coup, `src/backend/modules/access/service.ts:1593-1636` (`filterPortfolioOverview`) :
  - il ne retire que les **désignations** (listes de références) et neutralise le jalon, les alertes et le résumé ;
  - il rend `{ ...overview, rows }` (`:1635`) : `totals`, `excluded` et les compteurs `progress`, `risks.open` et
    `budget` restent ceux de tout l'espace ;
  - c'est la limite écrite de `access/service.ts:899-903` (« le portefeuille garde ses lignes de projet »).
- `sharedWorkloadOfReadItems` (`:1551-1580`) recalcule la charge sur les objets lus, mais garde `shared.projects`, donc
  tous les noms.
- Léa : `src/core/access/catalog.ts:328` (`portfolio.overview`) et `:336` (`portfolio.workload`) ont la cible par défaut
  `WS`, sans `anyScope`. `:329` (`portfolio.dependencies`, `optProject`) vise aussi l'espace quand `projectId` est absent.
  Le rôle attribué sur un projet devient une portée « projet » (`decision.ts:36-40`, `intersectScope`), qui ne couvre
  pas l'espace (`decision.ts:52-63`). Seul `anyScope` accorde une méthode de l'espace à une portée quelconque
  (`decision.ts:238`). Ce n'est donc ni une affaire de groupe ni de droit manquant au rôle : le préréglage contient bien
  toutes les lectures. C'est la **cible « espace »** de ces méthodes qui bloque.

## Où le correctif peut vivre

### 1. T1, T2, N, T4b et X : entièrement dans `src/backend/modules/portfolio/**`, sans `access/service.ts`

Le décideur à blanc `portfolio/reads.ts` passe par `session.checkServiceWrite`. La branche lecture de
`authorizeServiceWrite` (`access/service.ts:609-613`) est générique pour toute méthode de lecture du catalogue. Il suffit
d'élargir le type de `ask` (`reads.ts:80`, aujourd'hui `'items.get' | 'projects.get'`) pour poser aussi
`history.list({projectId})` si on le souhaite.

Dans `computeOverview`, pour chaque projet sélectionné :

1. `objets lus` = `cache.liveItems(p.id)`, gardés en entier si `reads.allItems(p.id)`, sinon filtrés par `reads.row`.
2. Projet **vu** = `reads.project(p.id)` ou au moins un objet lu (équivalent module de `projects.list`).
   - Projet non vu : pas de ligne, et il n'entre pas dans `excluded`.
3. `computeProjectRow` sur les seuls objets lus. Retards, blocages, décisions, avancement, risques, budget et prochain
   jalon d'objet ne viennent alors que d'eux.
4. `computeTotals(rows)` sur les lignes rendues. `excluded` sur les seuls projets vus.
5. Projet vu sans `projects.get` (lecteur partiel) : on aligne la ligne sur la projection de `projects.list`, c'est-à-dire
   `code` à null, phase et jalon de phase « non applicable » ou neutres, `lastActivity` neutre ou absente. C'est une
   proposition, à confirmer.
6. `dependencyConflicts` : compter seulement les conflits dont l'objet aval est lu.
7. `workload` : mêmes projets vus, mêmes objets lus. `sharedWorkloadOfReadItems` recalcule alors sur des entrées déjà
   réduites, sans rien changer.

Une fois ces étapes en place, `filterPortfolioOverview` ne trouve plus aucune désignation à retirer. Seuls restent ses
deux effets sans compte :

- il vide les alertes budgétaires d'un projet qui n'est pas lu en entier, ce qui est désormais un masquage en trop ;
- il neutralise le résumé de dernière activité sans `history.list`.

Le module peut reprendre ces deux effets lui-même. Le commentaire de limite écrite (`access/service.ts:899-903`) devient
faux et sera à corriger par le titulaire suivant d'`access/service.ts` : c'est un commentaire seulement, sans incidence
sur le code.

Coût à mesurer (`portfolio-bench`) :

- compte sans aucune lecture d'objet, comme Pia : une décision par objet de chaque projet, car le raccourci
  `reads.allItems` échoue ;
- raccourci possible : sauter le projet dès que `reads.project` est refusé **et** qu'aucune décision par type n'aboutit.
  On ne peut pas le prouver sans les attributions, donc c'est à évaluer.
- la clé du cache contient déjà le compte (`service.ts:466`).

### 2. Léa : n'exige pas `access/service.ts`, mais exige `src/core/access/catalog.ts` (fichier partagé, file UC08/AP/SD)

- Correctif : `anyScope: true` sur `portfolio.overview` et `portfolio.workload`, et peut-être `portfolio.dependencies`
  sans projet.
- Ordre **impératif** : le correctif 1 doit être intégré d'abord. Sinon `anyScope` donnerait à Léa tout le portefeuille,
  avec ses noms et ses totaux. Le filtre d'accès retire les titres mais pas les lignes.
- `portfolio.dependencies` sans projet, avec `anyScope` : les liens entre deux projets non lus seraient listés masqués
  (« rien n'est retiré », `masking.ts:39-55`, choix MC19-K-8). Le module pourrait ne garder que les liens dont une
  extrémité est lue. C'est à trancher.
- `portfolio.capacities` (noms de ressources, donnée de l'espace, point D9) : à laisser hors d'`anyScope` tant que ce
  point n'est pas tranché.
- Le menu (`renderer/shell/menu/model.ts:23`) et `ProjectsPage.tsx:45` suivent d'eux-mêmes la décision.

## Comportement attendu proposé (avant la grille)

Le portefeuille rend les seuls projets que le compte voit, au sens de sa liste des projets. Chaque compteur, chaque
avancement et chaque total est calculé sur les seuls objets qu'il lit, et les totaux sont la règle du module appliquée
aux lignes rendues. Aucun nom de projet ni titre d'objet non lu n'apparaît, que ce soit dans `overview`, `workload`,
`dependencies` ou l'export.

Exemples sur le jeu d'essai :

- Tia : une ligne, Travaux, à 1 en retard, 0 décision, 50 %.
- Léa : la ligne Travaux complète.
- Pia : rien (voir l'ambiguïté 1).

## Ambiguïtés pour le propriétaire et la coordination

1. **« Lire le portefeuille » seul (Pia) et le modèle Direction de REV-PI-2.**
   - L'option 1 recommandée dit que la Direction voit « les vrais chiffres sans le détail » de tous les projets, noms
     compris : « Travaux : 3 en retard ».
   - Avant la grille, le filtrage proposé ne lui montre rien. La sonde « noms » affirme cette hypothèse pré-grille ; ce
     cas est donc à confirmer.
   - Pour servir la Direction, il faudra changer le contrat `src/core/contracts/api/portfolio.ts`, qui relève du journal
     des contrats de la coordination : `overdue`, `blocked` et `pendingDecisions` sont des listes de références avec
     titre, sans forme « nombre seul ».
   - Question : jusqu'à la grille, Pia ne voit-elle rien (le plus prudent), ou garde-t-elle les noms et les vrais
     nombres, ce qui serait l'option 1 anticipée sur l'ancien droit ?
2. **Ce qu'est un projet « vu ».** Deux définitions possibles :
   - celle de `projects.list` : lecture du projet, ou portée « type » ou « objet » **et** au moins un objet lu ;
   - celle du module : lecture du projet, ou au moins un objet lu.
   Elles diffèrent pour une lecture de portée projet soumise à une règle (« @moi ») : `projects.list` ne liste pas ce
   projet (« moins listé, jamais une fuite »), le portefeuille le listerait. Laquelle fait foi ?
3. **Lecteur partiel** : doit-il voir la phase, le jalon de phase, le code et la date de dernière activité d'un projet
   dont il ne lit pas la fiche ? `projects.list` les retire aujourd'hui.
4. **Léa et `anyScope`** : le portefeuille, la charge partagée, et aussi le graphe des dépendances de tout le
   portefeuille ? La revue (« Léa et le portefeuille ») ne parle que du portefeuille.
5. **Libellés des règles des totaux** (« tous projets ») : pour un compte partiel, il faudrait dire « projets que vous
   voyez ». C'est un texte du noyau (`core/portfolio/indicators.ts`), hors de la zone SEC.
