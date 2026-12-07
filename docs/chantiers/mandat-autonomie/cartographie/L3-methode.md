# Cartographie de l'existant — L3-methode (lot 3 : 5 Studio, 6 Kanban, 7 KPI, 8 COPIL ; situations 05, 09, 31)

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule de /home/user/wt-mandat (tête c45633769) : code, essais, guide, DECISIONS et registre ; aucun essai exécuté, donc toutes les preuves sont « code lu » ou des noms d'essais existants, rien n'a été rejoué.

Constats majeurs :
1. Anomalie COPIL et situation 31. `ReportsService.reportContext` (src/backend/modules/reports/service.ts:372-390) recalcule le tableau de bord, les risques ouverts et les écarts à la référence à la date du jour. L'export d'un point ancien mélange donc son cliché figé avec les données du jour. Par ailleurs, Communications ne lit que `report.latest`, et « Préparer le rapport » n'est offert que sur le point le plus récent (ReportsTab.tsx:221, Demande BAO-7-D6 jamais traitée).
2. Kanban en mode statuts. Le mandat rouvre ce que D-66 et D-73 ont retiré (D-73 amende D-59). Il faut une décision D-xxx qui acte l'amendement « au choix de la méthode ». Le noyau garde l'ancien mode fixe (board.ts boardMode, fixedBoardColumns, startColumns), et `items.transition` accepte déjà `rank`. Le refus expliqué existe dans l'essai du Studio (TrialPanel) et peut servir de modèle. Aucun titulaire actif sur les fichiers Kanban. Ne pas toucher au catalogue des droits (EQUIPE-DROITS en pause, D-282) : réutiliser le droit de `items.transition`.
3. KPI. Les quatre mesures existent mais sont dispersées : nombre au tableau de bord, prévu/réalisé/reste dans Temps passés, pondéré par la charge seulement sous un parent du découpage (wbs-rollup), valeur acquise en euros (BAO-24). Le « 10 % » du mandat est une pondération par la charge, ce qui risque de se confondre avec la valeur acquise monétaire de BAO-24 : question posée.
4. Studio. L'essai par scénarios, la comparaison petit/critique (sm30, étape 7), la publication de V2 et la migration projet par projet sont couverts. Manquent le rôle qui décide et les indicateurs dans les scénarios, ainsi que l'essai exact « deux projets en V1, un seul migré » (dans sm30, B est créé directement en 1.1.0). Aucun exemple de règles DSI dans le dépôt : à fournir comme pack facultatif, jamais dans le noyau (consigne CLAUDE.md).

Branches non intégrées vérifiées : sm-23-studio-essai et sm-09 n'ont qu'un commit de documentation d'avance ; aucun travail caché sur le Kanban en mode statuts ni sur les rapports.

Ordre conseillé : L3.8-a/b/g/h (anomalies, M), puis L3.5-b/d (S), L3.7-a/c/e (M), L3.6-b à f (L, après la décision qui amende D-66), puis L3.8-d/e et S31.

## L3.5-a — Avant de publier, comparer deux scénarios (petit projet, projet critique) et vérifier pour chacun les étapes et les livrables exigés

- **Source** : Lot 3.5 Studio
- **Point d'entrée** : Studio > méthode > « Essayer ma méthode » > onglet « Scénarios » (ScenarioCompare)
- **Existe** : oui
- **Preuve** : src/renderer/features/studio/ScenarioCompare.tsx:104-195 (colonnes, étapes, points, documents, réunions, bloquants, différences) ; src/core/studio/trial.ts:300-420 (evaluateScenario, compareScenarios) ; e2e tests/e2e/sm30-recette-principale.spec.ts:285 « étape 7 — tester : deux scénarios » (Criticité Standard / Critique, écarts écrits, aucun appel d'écriture) ; tests/unit/sm23-scenarios.test.ts, tests/unit-web/sm23-ecran-scenarios.test.ts, tests/integration/sm23-essai-parite-moteur.test.ts ; guide 03 § « Essayer ma méthode » (l. 367)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-139 (format 2 du Studio) ; D-288 (mandat)
- **Chantiers** : SM-23, SM-30 (clos) ; Studio rattaché à COORD (CTRL-10), actif ; MANDAT-AUTONOMIE actif
- **Dépendance de recette** : aucune (Linux, Electron) ; Windows non qualifié
- **Tranche minimale** : Aucune pour ce geste : rejouer sm30 étape 7 dans la recette du lot et la citer au registre des écarts.
- **Taille** : —
- **Fichiers** : `src/renderer/features/studio/ScenarioCompare.tsx`, `src/core/studio/trial.ts`, `tests/e2e/sm30-recette-principale.spec.ts`

## L3.5-b — Dans l'essai par scénarios, voir le rôle qui décide de chaque point de validation et de la clôture

- **Source** : Lot 3.5 Studio
- **Point d'entrée** : « Essayer ma méthode » > « Scénarios » (absent) ; le rôle n'est visible que dans le panneau d'étape du Studio et la fiche Phases du projet
- **Existe** : partiel
- **Preuve** : Contrat : src/core/contracts/method.ts:405 (MilestoneSchema.deciderRole, information) ; affiché dans src/renderer/features/studio/StepPanel.tsx:81 et src/renderer/features/projects/PhasesTab.tsx:443 ; absent de ScenarioPoint (src/core/studio/trial.ts:321-330) et de ScenarioCompare.tsx (aucune occurrence de deciderRole) ; décideur non contraignant : src/backend/modules/core/phases.ts:609-610
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : ADR-R7 (rôle de projet = information, jamais condition) ; D-288
- **Chantiers** : COORD (Studio, CTRL-10) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter `deciderLabel` à ScenarioPoint (lu dans exit.deciderRole / closure.deciderRole / point.deciderRole via projectRoles) dans evaluateScenario, l'afficher sous chaque point (« décidé par : … ») et l'inclure dans diffSentences quand il diffère ; essais unitaires sm23 + unit-web.
- **Taille** : S
- **Fichiers** : `src/core/studio/trial.ts`, `src/renderer/features/studio/trial-view.ts`, `src/renderer/features/studio/ScenarioCompare.tsx`, `tests/unit/sm23-scenarios.test.ts`, `tests/unit-web/sm23-ecran-scenarios.test.ts`

## L3.5-c — Dans l'essai par scénarios, voir les indicateurs calculables pour ce projet (encarts du tableau de bord applicables ou non)

- **Source** : Lot 3.5 Studio
- **Point d'entrée** : « Essayer ma méthode » : les compteurs (computeCockpit) n'existent que dans l'onglet d'essai des cartes, pas dans « Scénarios »
- **Existe** : partiel
- **Preuve** : src/core/studio/trial.ts:254-297 (trialSummary : progress, overdue, blocked de computeCockpit, essai des cartes) ; SCENARIO_NOT_SHOWN src/renderer/features/studio/trial-view.ts:128-134 ne le mentionne pas ; tableau de bord de méthode : src/core/contracts/method.ts:455-498 (DASHBOARD_BUILTIN_CARDS, DashboardSchema) ; règle « non applicable, jamais 0 » : src/core/portfolio/indicators.ts:1-6
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288 ; règle UC-21 « non applicable » (indicators.ts)
- **Chantiers** : COORD (Studio) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Section « Indicateurs de ce projet » par scénario : pour chaque encart du tableau de bord de la méthode (ou par défaut) et chaque indicateur du portefeuille, « calculable » ou « non applicable » avec la raison (réutiliser les raisons `na(...)` d'indicators.ts et la présence de modules.finance.workload) ; différence entre scénarios dite en phrase.
- **Taille** : M
- **Fichiers** : `src/core/studio/trial.ts`, `src/renderer/features/studio/trial-view.ts`, `src/renderer/features/studio/ScenarioCompare.tsx`, `src/core/portfolio/indicators.ts`

## L3.5-d — Publier la V2, puis migrer un seul des deux projets créés en V1, l'autre restant intact

- **Source** : Lot 3.5 Studio
- **Point d'entrée** : Studio > Publier ; Projet > Fiche projet > « Examiner la migration vers x.y.z » (MigrationPanel)
- **Existe** : partiel
- **Preuve** : Produit : migration projet par projet src/core/contracts/api/core.ts:392-415 (projects.migrationPlan, projects.migrate {id}), src/renderer/features/projects/MigrationPanel.tsx:546 ; e2e tests/e2e/sm30-recette-principale.spec.ts:492-630 (étapes 13 à 20, Test F) mais le projet B y est créé en 1.1.0, pas en 1.0.0 : le cas « deux projets V1, un seul migré » n'est pas rejoué ; tests/e2e/migration.spec.ts:15, tests/integration/project-migration.test.ts:18 ; guide 03 § « Migrer un projet » (l. 537)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-139 ; UC-14 ; D-288
- **Chantiers** : SM-30, SM-26 (clos) ; COORD ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune (Electron Linux)
- **Tranche minimale** : Essai seulement : e2e (ou extension de sm30) créant A1 et A2 en 1.0.0, publiant 1.1.0, migrant A1 seul et prouvant A2 identique (instantané champs, éléments, décisions, Journal) et le compte de projets par version dans la galerie.
- **Taille** : S
- **Fichiers** : `tests/e2e/sm30-recette-principale.spec.ts`, `tests/integration/sm30-chaine-studio-projet.test.ts`

## L3.5-e — Partir des règles DSI comme exemple configurable de méthode (petit projet / projet critique)

- **Source** : Lot 3.5 Studio
- **Point d'entrée** : Galerie des méthodes : aucune méthode « règles DSI » ; la Méthode Atelier n'existe que construite par l'e2e
- **Existe** : non
- **Preuve** : grep « exemplevil » : seulement src/core/methods/builtin/phases-1.3.0.ts:7 (« aucune règle Exempleville ») ; bibliothèque src/core/methods/library/* (PMBOK, PRINCE2, Scrum, SAFe, ITIL…) sans exemple DSI ; projectCriticality présent dans safe/agilepm (src/core/contracts/method-v2.ts:217) ; Méthode Atelier : tests/e2e/sm30-recette-principale.spec.ts:195
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : CLAUDE.md : méthodologie Exempleville = pack facultatif, jamais règle du noyau ; Expression_Besoin retiré ; D-288
- **Chantiers** : COORD (méthodes fournies) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : validation humaine DSI des règles retenues
- **Tranche minimale** : Fichier de méthode d'exemple (pack importable, hors noyau) reprenant la Méthode Atelier avec criticité Petit/Critique, règles sans syntaxe et décideurs, utilisé par l'e2e de L3.5-a/d ; aucune règle inventée.
- **Taille** : M
- **Fichiers** : `tests/fixtures/`, `docs/studio/`
- **Question** : Quelles règles DSI réelles (seuils de criticité, livrables exigés par niveau, rôle qui décide chaque jalon) doivent figurer dans l'exemple, ou faut-il un exemple neutre « petit / critique » sans nom d'organisation ?

## L3.6-a — Garder le classement libre : déplacer une carte (glisser, Alt + flèches, ajout rapide) ne change ni statut, ni avancement, ni rappels

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : Projet > vue Tableau (KanbanView)
- **Existe** : oui
- **Preuve** : src/renderer/features/projects/views/KanbanView.tsx:1-5 ; e2e tests/e2e/klibre-kanban-colonnes.spec.ts:91 et :203 (clavier seul), tests/e2e/d1b-kanban-colonnes.spec.ts:161, tests/e2e/d1a-kanban-ordre.spec.ts ; guide 04 § « Les colonnes du tableau sont à vous » (l. 188)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-62, D-64, D-66, D-73 (colonnes libres, le Kanban ne fait jamais avancer le projet)
- **Chantiers** : KLIBRE-COLONNES, D1A, T6, TL1-TL3 (clos) ; zone Kanban sans titulaire actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune : rejouer klibre et d1b comme non-régression du mode libre dans la recette du lot.
- **Taille** : —
- **Fichiers** : `src/renderer/features/projects/views/KanbanView.tsx`, `tests/e2e/klibre-kanban-colonnes.spec.ts`

## L3.6-b — Choisir, dans la méthode, un mode où certaines colonnes du tableau correspondent aux statuts du workflow

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : aucun (Studio > Vues : pas de réglage de mode ; ViewSchema sans option)
- **Existe** : non
- **Preuve** : src/core/contracts/method.ts:434-451 (ViewSchema : key, label, kind, typeKeys, columns de liste seulement) ; ancien mode « fixe » encore dans le noyau mais inatteignable à l'écran : src/core/domain/board.ts:2-10, :41-53 (boardMode), :160 (fixedBoardColumns), :209 (startColumns) ; repli lecture src/renderer/features/projects/views/use-board-state.ts:88-98 ; KanbanModeNote.tsx (« Aucun bouton ne change la nature d'un tableau »)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : Contredit D-66 et D-73 (qui ont amendé D-59 « colonnes fixes quand la méthode les prévoit ») : le mandat D-288 rouvre ce mode « au choix de la méthode » ; une décision D-xxx doit acter l'amendement
- **Chantiers** : aucun titulaire actif des fichiers Kanban (chantiers T*/TL*/KLIBRE clos) ; contrat de méthode et Studio : COORD ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune ; projets existants : vérifier qu'aucun ne change de mode sans migration de méthode
- **Tranche minimale** : Champ facultatif de ViewSchema (ex. `board: { statusColumns: true }`, format 2), réglage dans ViewsPhasesEditor, rendu des colonnes-statuts en réutilisant fixedBoardColumns/startColumns ; vues existantes inchangées (mode libre par défaut).
- **Taille** : L
- **Fichiers** : `src/core/contracts/method.ts`, `src/core/domain/board.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/renderer/features/projects/views/use-board-state.ts`, `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/KanbanModeNote.tsx`
- **Question** : En mode statuts, des colonnes libres peuvent-elles coexister avec les colonnes-statuts sur le même tableau (« certaines colonnes »), et une carte rangée dans une colonne libre garde-t-elle son statut ?

## L3.6-c — Déplacer une carte vers une colonne-statut applique la même transition que la fiche, avec les mêmes droits et prérequis

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : Fiche de l'élément, volet « Statut » (ItemEditor) ; aucun depuis le tableau
- **Existe** : partiel
- **Preuve** : API items.transition avec `rank` déjà prévu : src/core/contracts/api/core.ts:506-515 ; règles communes decideTransition src/core/domain/item-decisions.ts (utilisé par l'essai src/core/studio/trial.ts:151) ; appel écran seulement dans src/renderer/features/projects/ItemEditor.tsx et MeetingView.tsx ; le tableau n'appelle que board.placeCard / items.reorder (KanbanView.tsx:1-5)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-66, D-73 (à amender) ; D-60 (1) droits de déplacement D1A ; D-288
- **Chantiers** : EQUIPE-DROITS (en pause, D-282) détient le catalogue des droits : ne pas le modifier, réutiliser le droit existant de items.transition ; MANDAT-AUTONOMIE
- **Dépendance de recette** : compte à droits limités (accès limité) ; espace d'équipe simulé
- **Tranche minimale** : Dans KanbanView (mode statuts), un dépôt sur une colonne-statut appelle items.transition {id, rev, to, rank} ; commentaire obligatoire et dérogation par la même fenêtre que la fiche ; aucun nouveau droit.
- **Taille** : M
- **Fichiers** : `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/ItemEditor.tsx`, `src/core/domain/item-decisions.ts`

## L3.6-d — Une transition refusée laisse la carte à sa place et explique le motif

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : aucun sur le tableau réel ; existe dans l'essai du Studio
- **Existe** : partiel
- **Preuve** : Essai : src/renderer/features/studio/TrialPanel.tsx:30 (TrialRefusal) et :84 (bandeau data-refusal) ; moteur : decideTransition (src/core/domain/item-decisions.ts) ; tableau réel : aucun traitement de refus de transition
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Réutiliser le motif de refus (erreur VALIDATION de items.transition, messages de decideTransition) dans un bandeau annoncé (role=status) près de la carte, la carte revenant à sa colonne ; partagé avec la tranche L3.6-c.
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/kanban-messages.ts`

## L3.6-e — Changer le statut d'une carte au clavier depuis le tableau en mode statuts

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : Alt + flèches existe en mode libre (rangement seulement)
- **Existe** : partiel
- **Preuve** : Clavier du mode libre : KanbanView.tsx:1235 (onCardKey), kanban-order.ts, kanban-messages.ts (KEYBOARD_HINT) ; e2e tests/e2e/klibre-kanban-colonnes.spec.ts:203 ; aucun geste clavier de transition
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : En mode statuts, Alt+←/→ vers une colonne-statut déclenche la même transition (L3.6-c) avec annonce du résultat ou du refus et focus rendu à la carte.
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/kanban-messages.ts`

## L3.6-f — Après réouverture, contrôler statut, KPI et historique dans les deux modes

- **Source** : Lot 3.6 Kanban
- **Point d'entrée** : Tableau ; Tableau de bord ; Historique du projet
- **Existe** : partiel
- **Preuve** : Mode libre : tests/e2e/klibre-kanban-colonnes.spec.ts:91 (ni étape, ni avancement, ni tableau de bord, ni rappels) ; mode statuts : aucun essai (fonction absente)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-66 ; D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune ; deux postes simulés si espace d'équipe
- **Tranche minimale** : e2e « deux modes » : libre (rien ne change) et statuts (souris et clavier, refus), puis fermer/rouvrir l'espace et vérifier statut, encart Avancement et ligne d'historique items.transition.
- **Taille** : M
- **Fichiers** : `tests/e2e/`

## L3.7-a — Lire séparément éléments terminés, charge réalisée, reste à faire et valeur acquise

- **Source** : Lot 3.7 KPI
- **Point d'entrée** : Dispersé : encart « Avancement » du tableau de bord (nombre) ; onglet Temps passés (prévu, réalisé, reste) ; arbre du découpage (pondéré par parent) ; Budget > Valeur acquise (en monnaie)
- **Existe** : partiel
- **Preuve** : src/renderer/features/projects/CockpitView.tsx:280-300 (terminés sur non annulés, aucun pondéré) ; src/core/timesheets/summary.ts:1-15 et TimesheetTab.tsx:481-510 ; src/core/domain/wbs-rollup.ts:44-48, :111 (weighted par parent) et WbsTreeView.tsx:57 ; src/core/finance/earned-value.ts:1-20 (VA en coût) ; portefeuille : src/core/portfolio/indicators.ts:235-247, :497-506 (nombre seulement) ; guide 04 l. 98, guide 06 § « Temps passés » (l. 711) et « Valeur acquise » (l. 388)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-264 (réalisé, reste calculé puis corrigeable), D-274 (plafond 90 %), D-66 (la coche Terminé du Kanban n'entre dans aucun calcul)
- **Chantiers** : BAO-2, BAO-4, BAO-24 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Fonction pure unique du noyau (projet) qui rend les quatre mesures en réutilisant computeCockpit, wbs-rollup (pondération au niveau projet), timesheets summary et earned-value, puis un encart « Avancement et charge » qui les affiche sous quatre libellés distincts.
- **Taille** : M
- **Fichiers** : `src/core/domain/cockpit.ts`, `src/core/domain/wbs-rollup.ts`, `src/core/timesheets/summary.ts`, `src/renderer/features/projects/CockpitView.tsx`
- **Question** : « Valeur acquise » au sens du mandat (10 % = part de la charge prévue portée par les actions terminées) est-elle en jours de charge, distincte de la valeur acquise en euros de BAO-24, ou faut-il renommer l'une des deux ?

## L3.7-b — Voir pour chaque indicateur de comité son unité, sa date d'arrêté, ses exclusions et les sources accessibles au lecteur

- **Source** : Lot 3.7 KPI
- **Point d'entrée** : Portefeuille > Indicateurs (règle, exclusions, projets sources) ; rien dans le rapport de point ni ses exports
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/portfolio.ts:139-164 (PortfolioTotal : value, rule, exclusion, projectIds ; overview.today) ; src/core/portfolio/indicators.ts:484-506 ; aucun champ unité/date d'arrêté dans src/core/contracts/api/reports.ts:78-108 (ReportContextValues) ; guide 07 § « Indicateurs » (l. 14)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : U-6, R-12 (exclusion séparée de la règle) ; D-288
- **Chantiers** : BAO-7, BAO-16 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : compte à accès limité pour « sources accessibles »
- **Tranche minimale** : Type commun « indicateur de comité » {valeur, unité, arrêtéLe, exclusions, sources lisibles} produit par la fonction de L3.7-a et repris dans l'encart, le rapport du point et ses exports ; sources filtrées par les droits du lecteur.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/core/communications/context.ts`, `src/core/portfolio/indicators.ts`, `src/renderer/features/projects/CockpitView.tsx`

## L3.7-c — Recette : deux actions prévues 1 j et 9 j, seule la première terminée → 50 % des actions et 10 % de la charge prévue

- **Source** : Lot 3.7 KPI
- **Point d'entrée** : Encart Avancement (50 %) ; le 10 % n'existe que sous un parent du découpage
- **Existe** : partiel
- **Preuve** : Nombre : src/core/domain/cockpit.ts:109 ; pondéré : src/core/domain/wbs-rollup.ts:111, essai tests/unit/bao2-cumuls.test.ts:69 (weighted 3/8) ; aucun essai du cas 1 j / 9 j ni pondération au niveau du projet
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Essai unitaire du cas 1/9 sur la fonction de L3.7-a et e2e court sur le tableau de bord (50 % et 10 % affichés avec leur libellé).
- **Taille** : S
- **Fichiers** : `tests/unit/`, `tests/e2e/`

## L3.7-d — Le temps effectivement consommé vient des saisies de temps

- **Source** : Lot 3.7 KPI
- **Point d'entrée** : Onglet Temps passés ; Mon travail
- **Existe** : oui
- **Preuve** : src/core/timesheets/summary.ts:9 (réalisé = somme des temps saisis) ; TimesheetTab.tsx:483 ; guide 06 § « Temps passés » (l. 711)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-264, D-265
- **Chantiers** : BAO-4 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune : la mesure « charge réalisée » de L3.7-a lit timesheets summary.
- **Taille** : —
- **Fichiers** : `src/core/timesheets/summary.ts`

## L3.7-e — Traiter explicitement l'absence de données et les unités différentes

- **Source** : Lot 3.7 KPI
- **Point d'entrée** : Temps passés (unité autre comptée à part) ; découpage (« La méthode ne suit pas la charge ») ; portefeuille (non applicable)
- **Existe** : partiel
- **Preuve** : src/core/timesheets/summary.ts:9-10 (temps d'une autre unité ni compté ni converti, dit) ; src/core/domain/wbs-rollup.ts:24 (WBS_NO_LOAD_TEXT) ; src/core/portfolio/indicators.ts:61 (na) ; rien d'unifié pour l'encart de comité
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : EC-26 (unités non converties)
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans la fonction de L3.7-a : état « non calculable » avec raison (sans charge prévue, sans saisie, unité différente comptée à part) ; essais unitaires.
- **Taille** : S
- **Fichiers** : `src/core/domain/cockpit.ts`, `src/core/timesheets/summary.ts`

## L3.8-a — Depuis un point d'avancement sélectionné, ouvrir directement la préparation de son rapport

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Points d'avancement > « Préparer le rapport » : seulement sur le plus récent, ouvre l'onglet Communications sans choisir le texte
- **Existe** : partiel
- **Preuve** : src/renderer/features/reports/ReportsTab.tsx:221-228 (bouton si index === 0) ; src/renderer/features/communications/data.ts:111-125 (report.latest uniquement) ; showTab(tabKey) sans paramètre src/renderer/features/types.ts:34 ; Demande BAO-7-D6 ouverte docs/chantiers/BAO-7-METEO-RAPPORT.md:112 ; e2e tests/e2e/bao-7-rapport.spec.ts:34 ; guide 04 l. 1206
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : BAO-7 (D-259) ; Demande BAO-7-D6 non traitée
- **Chantiers** : BAO-7 (clos) ; COORD (types.ts, zone COORD) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Paramètre facultatif de showTab (texte « rapport_comite » et reportId), méthode report.context {reportId, sections} (ou reportId facultatif sur report.latest), bouton offert sur chaque point.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts`, `src/renderer/features/reports/ReportsTab.tsx`, `src/renderer/features/communications/data.ts`, `src/renderer/features/types.ts`

## L3.8-b — Reprendre dans le rapport les écarts, risques et décisions du point (et non ceux du jour)

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Exporter en Word / PDF / diaporama d'un point ; Communications
- **Existe** : partiel
- **Preuve** : src/backend/modules/reports/service.ts:372-390 (reportContext : computeCockpit sur les éléments ACTUELS à la date du jour, phase courante, risques ouverts actuels) ; :356-365 (openRisks lit risks.register maintenant) ; :313-320 (baselines.compare calculé maintenant) ; le cliché ne garde que id/ref/titre/type/catégorie/échéance (src/core/reports/snapshot.ts:19-35, contrat reports.ts:1-15)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : BAO-7 (le cliché ne change jamais) ; D-288
- **Chantiers** : BAO-7 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : deux postes simulés (rejeu report.record), compte à accès limité
- **Tranche minimale** : Au report.create, figer dans le cliché les risques ouverts (ref, titre, niveau), décisions attendues, retards et lignes d'écarts calculés ce jour-là (borne de taille report.record conservée) ; exports et contexte lisent le figé, réduit aux éléments lisibles.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/core/reports/snapshot.ts`, `src/backend/modules/reports/service.ts`, `src/backend/modules/reports/migrations.ts`

## L3.8-c — Commenter la météo du point

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Points d'avancement > Nouveau point / « Modifier la météo »
- **Existe** : oui
- **Preuve** : src/renderer/features/reports/ReportsTab.tsx:97-105 (Commentaire, 2 000 signes) ; tests/integration/bao-7-points.test.ts:27, :44 ; e2e tests/e2e/bao-7-meteo.spec.ts ; guide 04 § « Météo et points d'avancement » (l. 1183)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : BAO-7 (météo choisie par la personne)
- **Chantiers** : BAO-7 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Aucune.
- **Taille** : —
- **Fichiers** : `src/renderer/features/reports/ReportsTab.tsx`

## L3.8-d — Associer des pièces au point d'avancement / au rapport

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : Contrat src/core/contracts/api/reports.ts:150-215 : aucune méthode ni champ de pièce ; ReportsTab.tsx sans pièce ; pièces existantes ailleurs : cartes (src/core/contracts/api/cardfiles.ts), documents du projet (documents.ts)
- **Sortie externe** : aucune (aujourd'hui la pièce est jointe à la main au fichier exporté, hors produit)
- **Nature** : option nouvelle
- **Décisions** : D-288
- **Chantiers** : MANDAT-AUTONOMIE ; SD (en pause, D-282) pour la synchronisation des contenus de pièces : ne pas toucher
- **Dépendance de recette** : deux postes simulés pour la réplication
- **Tranche minimale** : Liens du point vers des documents existants du projet (ids, sans copie de contenu), liste dans le point, rappel dans les exports (titre et version), lecture filtrée par les droits du document.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts`, `src/backend/modules/reports/migrations.ts`, `src/renderer/features/reports/ReportsTab.tsx`

## L3.8-e — Conserver l'édition diffusée du rapport et la retrouver plus tard

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : aucun : les exports sont écrits hors de l'espace, au chemin choisi
- **Existe** : non
- **Preuve** : src/renderer/features/reports/ReportsTab.tsx:150-167 (shell.chooseSaveTarget, fichier hors espace) ; service.ts:394-397 (written : chemin, taille, sha256 non gardés dans le projet) ; aucune méthode report.publish ou équivalent (grep)
- **Sortie externe** : explorateur de fichiers / messagerie pour retrouver le fichier diffusé
- **Nature** : option nouvelle
- **Décisions** : R-41 (destination hors espace) ; D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune ; deux postes simulés pour la réplication
- **Tranche minimale** : « Diffuser » : enregistrer l'export (Word/PDF/PPTX) comme version figée attachée au point (empreinte, date, auteur) dans les documents du projet, consultable en lecture seule depuis le point.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts`, `src/renderer/features/reports/ReportsTab.tsx`
- **Question** : Qu'est-ce qui rend une édition « diffusée » : l'export lui-même, un geste explicite « Diffuser » après relecture, ou l'envoi par courriel (BAO-9) ?

## L3.8-f — Réutiliser les exports Word, PDF et présentation du rapport

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Points d'avancement > Exporter en Word / en PDF / le diaporama
- **Existe** : oui
- **Preuve** : src/renderer/features/reports/ReportsTab.tsx:25-30 ; service.ts:402-450 (exportWord, exportDeck, exportPdf) ; tests/integration/bao-7-word.test.ts:38, bao-7-pdf.test.ts, bao-7-diaporama.test.ts:40 ; e2e tests/e2e/bao-7-rapport.spec.ts:34, bao-7-diaporama.spec.ts ; guide 04 l. 1206-1212
- **Sortie externe** : Fichier remis au destinataire (compatible avec le mandat) ; le diaporama n'utilise pas le masque PowerPoint de l'organisation (guide 04 l. 1209)
- **Nature** : déjà couvert
- **Décisions** : BAO-7, BAO-16 ; R-41
- **Chantiers** : BAO-7, BAO-16 (clos)
- **Dépendance de recette** : PDF : application de bureau seulement ; diaporama relu par un lecteur indépendant (LibreOffice si installé)
- **Tranche minimale** : Aucune pour l'export ; le contenu dépend de L3.8-b.
- **Taille** : —
- **Fichiers** : `src/backend/modules/reports/service.ts`

## L3.8-g — Avec deux points successifs, ouvrir le premier ou consulter son édition diffusée sans qu'aucune donnée du second (ou du jour) ne s'y substitue

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Points d'avancement (export d'un point ancien) ; Communications (toujours le dernier point)
- **Existe** : partiel
- **Preuve** : « Fait depuis » et cliché propres au point : service.ts:294-336 (previousRow, storedSnapshot) et tests/integration/bao-7-points.test.ts:44 ; MAIS export d'un point ancien = tableau de bord, risques et écarts du jour (service.ts:372-390) et Communications = report.latest (data.ts:119) ; aucun essai à deux points sur l'export
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : BAO-7 (le cliché ne change jamais) ; D-288
- **Chantiers** : BAO-7 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après L3.8-a/b : essai d'intégration et e2e « point 1, modifications, point 2, export du point 1 identique avant/après le point 2 » ; aucune lecture du jour dans le contexte d'un point.
- **Taille** : S
- **Fichiers** : `tests/integration/bao-7-word.test.ts`, `tests/e2e/bao-7-rapport.spec.ts`

## L3.8-h — Être averti quand l'historique d'un ancien point est incomplet

- **Source** : Lot 3.8 COPIL
- **Point d'entrée** : Contexte du rapport (« à compléter ») ; mention de portée
- **Existe** : partiel
- **Preuve** : service.ts:321-324 (portée inconnue d'un point d'ancienne forme : aucune mention, relance 5 m5) ; ReportContextValues.since null → « à compléter » (reports.ts:87-93) ; guide 04 l. 1199-1202
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : COORD-FUITES-D268 relances 4-5
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Marquer « historique incomplet » (champs figés absents, portée inconnue) dans le point, le rapport et les exports, au lieu de compléter avec les données du jour.
- **Taille** : S
- **Fichiers** : `src/backend/modules/reports/service.ts`, `src/core/communications/context.ts`, `src/renderer/features/reports/ReportsTab.tsx`

## S05 — Introduire un jalon budgétaire ou une consultation citoyenne : configurer objets, formulaire, règles, approbateur, pièces et indicateurs sans coder ; simuler, publier, migrer un seul projet

- **Source** : Situation 05 · Méthode adaptable
- **Point d'entrée** : Studio (types, champs, formulaires, frise, points de validation, documents attendus, règles, tableau de bord) ; Essayer ma méthode ; Migration
- **Existe** : partiel
- **Preuve** : Éditeurs : src/renderer/features/studio/TypesEditor.tsx, FieldsEditor.tsx, FormLayoutEditor.tsx, RulesEditor.tsx, MilestoneEditor.tsx, StepDeliverables.tsx, DashboardEditor.tsx ; approbateur = deciderRole informatif (method.ts:405, phases.ts:609) ; contrôles de jalon limités à all_items, min_items, condition sur champ du projet (method.ts:368-382) : aucun contrôle sur les totaux du budget ; sondages hors méthode (surveys.ts) ; indicateurs : encarts fixes, pas de formule ; guide 03
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-139 ; ADR-R7 ; D-288
- **Chantiers** : COORD (Studio) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rejouer le parcours sur un type « Consultation » et un point « Arbitrage budgétaire » avec L3.5-b/c/d ; si un jalon doit lire le budget réel, ajouter un contrôle de jalon `finance` (engagé ≤ prévu) réutilisant computeBudget.
- **Taille** : M
- **Fichiers** : `src/core/contracts/method.ts`, `src/renderer/features/studio/MilestoneEditor.tsx`, `tests/e2e/`
- **Question** : Le « jalon budgétaire » doit-il bloquer selon les montants réels du module Budget (ex. engagé > prévu), ou suffit-il d'un document et d'une décision humaine au point de validation ?

## S09 — Lier backlog, sprint, Kanban, dépendance et jalon ; vérifier qu'un déplacement de carte applique la bonne règle et respecte le mode libre

- **Source** : Situation 09 · Agile, prédictif et hybride
- **Point d'entrée** : Onglet « Suivi des sprints », liens entre éléments, conditions sur éléments liés, points de validation, Tableau
- **Existe** : partiel
- **Preuve** : Sprints : tests/e2e/bao19-sprints.spec.ts:38, guide 04 § « Les sprints » (l. 1126) ; liens et conditions liées : src/core/contracts/method.ts:118-150 (op linked) ; recette/défauts : tests/e2e/bao14-recette.spec.ts ; liens : tests/e2e/editeur-liens.spec.ts, gantt-liens.spec.ts ; mode libre : klibre ; règle de transition depuis la carte : absente (L3.6-c)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-66, D-73 ; D-288
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : aucune
- **Tranche minimale** : Après L3.6-c/d : e2e sur la méthode hybride (hybride-1.2.0) — anomalie liée à une tâche de recette, transition refusée depuis la carte par la condition liée, jalon bloqué, tableau libre inchangé.
- **Taille** : M
- **Fichiers** : `tests/e2e/`, `src/core/methods/library/hybride-1.2.0.ts`

## S31 — Rouvrir en mars le rapport approuvé en janvier : date d'arrêté, formule, exclusions, périmètre et version diffusée conservés ; distinguer photographie historique et pilotage du jour

- **Source** : Situation 31 · KPI et décisions dans le temps
- **Point d'entrée** : Points d'avancement ; exports ; portefeuille (pilotage du jour)
- **Existe** : partiel
- **Preuve** : Cliché figé et portée : snapshot.ts:19-35, service.ts:321-336, bao-7-points.test.ts:44 ; mais tableau de bord, risques et écarts recalculés au jour (service.ts:372-390) ; ni formule ni exclusions figées ; pas d'édition diffusée (L3.8-e) ; pas d'état « approuvé » du point
- **Sortie externe** : recherche du fichier diffusé hors produit
- **Nature** : anomalie
- **Décisions** : BAO-7 ; D-288
- **Chantiers** : BAO-7 (clos) ; MANDAT-AUTONOMIE
- **Dépendance de recette** : deux postes simulés ; compte à accès limité
- **Tranche minimale** : Composer L3.8-b (figer), L3.7-b (unité, date d'arrêté, règle, exclusions dans le figé) et L3.8-e (édition diffusée) ; libellé « Photographie du JJ/MM » vs « Aujourd'hui » ; e2e : point de janvier, correction de données, réouverture identique.
- **Taille** : L
- **Fichiers** : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts`, `src/core/reports/snapshot.ts`, `src/renderer/features/reports/ReportsTab.tsx`
- **Question** : Un point d'avancement doit-il porter un état « approuvé » (par qui ?) distinct de la diffusion, ou la diffusion vaut-elle approbation ?

