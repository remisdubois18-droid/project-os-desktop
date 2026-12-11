# Cartographie de l'existant — L4-charge — Lot 4 (simulation multi-projets depuis la surcharge d'une personne) et extension C (dette de charge), avec les situations 08, 10, 11 et 12 du mandat D-288 (arbre /home/user/wt-mandat, branche claude/mandat-autonomie-cp, tête c45633769)

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule faite sur /home/user/wt-mandat (tête c45633769). Aucun fichier n'a été modifié ; aucun build ni essai n'a été lancé. Les preuves sont du code lu et des noms d'essais existants : aucun essai n'a été rejoué ici.

Constats transverses :
1. Le lissage (src/core/leveling/leveling.ts) ne sert qu'à un projet. Il juge la surcharge sur la capacité du projet, lue par `finance.workload`. Dans la situation 08 (3 j + 3 j pour 4 j partagés), il ne voit donc aucune surcharge. Pour le réutiliser, il faut construire un résumé fusionné jugé sur la capacité partagée, ou réutiliser seulement ses briques : `shiftWorkdays`, `planMove`, `planSuccessorShift`, `isOverload`, `levelingWrites`.
2. `computeSharedWorkload` (src/core/portfolio/workload.ts:128) est pur et prend les éléments en entrée. Une simulation multi-projets peut donc appliquer les changements en mémoire et recalculer avant et après sans aucune règle nouvelle. C'est la base de toutes les tranches proposées (moteur commun L4.9-b, puis c, d, g, EXT-C-b, S10-b).
3. Une nouvelle lecture du portefeuille doit appliquer le même filtre des lecteurs partiels que `portfolio.workload`. Ce filtre est dans src/backend/modules/access/service.ts (l. 1880 et 2372-2403), zone EQUIPE-DROITS (actif, CH-294) : un passage CTRL-5 est à demander avant de lancer.
4. Aucune écriture groupée entre projets n'existe. L'application d'un scénario serait une suite d'`items.update` avec `rev`, avec une annulation à la manière du Gantt et du lissage, sans transaction commune. L'échec partiel doit être défait et dit.
5. La concurrence réelle entre postes n'est pas testable tant que la synchronisation d'équipe est en pause (D-282). Sur un poste, la revérification se prouve par un `rev` dépassé ou un droit retiré dans un essai.

Anomalies relevées :
- Guide 07, l. 118 : il est périmé. Les temps et les restes sont repris dans la charge partagée depuis BAO-5 étape 2.
- WorkloadPanel.tsx:261 : le titre « Charge non planifiée (sans date) » mêle les éléments en retard, qui ont une date, et ceux sans date. Le lien de chaque élément ne mène pas à « À replanifier ».

Ordre proposé : EXT-C-a (M) et guide (S) d'abord, car ce sont des anomalies et ils ne dépendent de rien. Puis le moteur L4.9-b (L), suivi de L4.9-c, L4.9-d et L4.9-g (M chacun). Puis EXT-C-b et EXT-C-c, l'e2e S08, et enfin S10-b et S12.

Questions au propriétaire : enveloppe par projet (L4.9-e), sens de « réaffectation » (L4.9-c), projet porteur de la décision de comité (S10-c), correction de temps après visa (S11-a).

Aucune sortie imposée vers Excel, Word ou un navigateur n'a été trouvée dans ce domaine. La seule sortie possible est la messagerie, pour prévenir les personnes (S12-c, à qualifier).

## L4.9-a — Repérer qu'une personne est en surcharge sur plusieurs projets, par période, avec le détail par projet et par objet

- **Source** : Lot 4, point 9 (point de départ « depuis la surcharge d'une personne ») ; recette finale, étape 2 (6 j de charge, 2 j de surcharge)
- **Point d'entrée** : Portefeuille > onglet « Charge partagée » (WorkloadPanel) : bandeau « Surcharges », marque « Surcharge » sur la ligne, cellule « ▲ surcharge », détail repliable « Détail de … » par projet et par objet
- **Existe** : oui
- **Preuve** : src/core/portfolio/workload.ts:239-260 (surcharge = charge de la période > capacité partagée, message « dépassement de N ») ; src/renderer/features/portfolio/WorkloadPanel.tsx:347-355, 175, 207-222, 233-258 ; e2e tests/e2e/portfolio.spec.ts:116-165 (Claire 3 j + 4 j sur deux projets, « Surcharge : Claire ») ; tests/integration/portfolio-capacity.test.ts:53 (cellule = somme des onglets « Charge ») ; guide 07, § « Charge partagée »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-18 (R-12 : capacité par projet et partagée, celle appliquée dite ; aucun seuil imposé) ; D-170/D-174 (CAL-g, capacité réduite des jours non travaillés) ; D-UC08-3 (saisie de la capacité partagée réservée au droit sur l'espace)
- **Chantiers** : aucun actif sur WorkloadPanel.tsx / core/portfolio/workload.ts (lignes UC21.charge-partagee, CAL.charge-jours : vérifiées) ; COORD titulaire de fait (CH-143, CH-158) ; access/service.ts (filtre des lecteurs partiels, l. 1880 et 2372-2403) tenu par EQUIPE-DROITS (actif, CH-294)
- **Dépendance de recette** : aucune pour la détection (Linux, e2e) ; Windows pour la recette finale
- **Tranche minimale** : Aucune pour la détection. Ajouter seulement, dans la tranche L4.9-b, un bouton « Simuler un arbitrage » à côté de chaque ligne du bandeau « Surcharges ».
- **Taille** : —
- **Fichiers** : `src/core/portfolio/workload.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `tests/e2e/portfolio.spec.ts`, `tests/integration/portfolio-capacity.test.ts`

## L4.9-b — Simuler le report d'un ou de plusieurs éléments de projets différents pour résorber la surcharge partagée d'une personne, sans rien écrire

- **Source** : Lot 4, point 9 (« comparer par exemple un décalage… ») ; situation 08 (« comparer un report ») ; recette finale, étape 2
- **Point d'entrée** : aucun au niveau du portefeuille ; il existe seulement l'onglet « Lissage » d'un projet (LevelingTab), limité à ce projet
- **Existe** : non
- **Preuve** : src/core/leveling/leveling.ts:1-25 (« jamais … un élément d'un autre projet » ; entrée = `WorkloadSummary` d'un seul projet) ; src/renderer/features/complements/LevelingTab.tsx:1-12 (lit `finance.workload` du projet : capacité DU PROJET, pas la capacité partagée) ; dans la situation 08 (3 j + 3 j, capacité partagée 4 j), chaque projet seul n'est pas en surcharge, donc le lissage d'un projet ne propose rien ; grep « simul » dans src/core/portfolio et src/renderer/features/portfolio : aucun résultat ; aucune méthode `portfolio.simulate*` (contrats src/core/contracts/api/portfolio.ts:466-544) ; branches non intégrées : seules claude/mandat-l1a (vide) et claude/mandat-l1b (réunion), rien sur la charge
- **Sortie externe** : aucune (pas de tableur imposé, mais aujourd'hui l'arbitrage se fait de tête ou hors outil)
- **Nature** : option nouvelle
- **Décisions** : D-288 (mandat : « réutiliser les calculs existants de charge et de lissage ») ; D-274 réponse 7 (élément commencé repoussé seulement s'il n'affecte ni les autres tâches ni l'échéance) ; D-18/R-12 ; D-264 q. 4 et D-265 (calcul par le produit, sans IA, validé ou non)
- **Chantiers** : aucun actif sur core/leveling ni complements/Leveling* (BAO-26 clos) ; portfolio/service.ts sans titulaire actif (F clos, COORD) ; une nouvelle lecture doit passer par le filtre des lecteurs partiels de src/backend/modules/access/service.ts (zone EQUIPE-DROITS, actif ; passage CTRL-5 à demander)
- **Dépendance de recette** : aucune pour la simulation (Linux, e2e avec deux projets fictifs) ; Windows pour la recette finale
- **Tranche minimale** : Noyau pur `simulateSharedWorkload(inputs, changements)` qui applique en mémoire les reports (même `shiftWorkdays` et `planMove` que le Gantt et le lissage, suivantes internes par `planSuccessorShift`) aux `WorkloadProjectInput`, puis appelle deux fois `computeSharedWorkload` (avant/après), sans aucune règle nouvelle. Ajouter une lecture `portfolio.simulateWorkload` qui reprend les entrées de `PortfolioService.workload()` et le même filtre d'accès. Ajouter une fenêtre « Simuler un arbitrage » ouverte depuis l'alerte de surcharge : choix des éléments et du nombre de jours de travail, ou proposition automatique par réemploi de `proposeLeveling` sur un résumé fusionné avec la capacité partagée.
- **Taille** : L
- **Fichiers** : `src/core/portfolio/workload-scenario.ts (nouveau)`, `src/core/portfolio/workload.ts`, `src/core/leveling/leveling.ts`, `src/core/contracts/api/portfolio.ts`, `src/backend/modules/portfolio/service.ts`, `src/backend/modules/access/service.ts`, `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx (nouveau)`, `src/renderer/features/portfolio/WorkloadPanel.tsx`

## L4.9-c — Simuler la réaffectation ou le renfort d'un élément vers une autre personne, en tout ou en part, et voir l'effet sur la charge des deux personnes

- **Source** : Lot 4, point 9 (« … et une réaffectation ») ; situation 08 (« un renfort »)
- **Point d'entrée** : aucun en simulation ; l'écriture existe seule : champ personne de la fiche de l'élément (`items.update`) et parts d'affectation de l'onglet « Ressources » d'un projet (`resources.assign`)
- **Existe** : non
- **Preuve** : src/core/contracts/api/resources.ts:157-162 (`resources.assign`, parts en %, liste qui remplace) ; src/core/portfolio/workload.ts:29-34 (le calcul accepte déjà `assignments` par projet, donc une réaffectation simulée se recalcule sans règle nouvelle) ; grep « réaffect|reassign » dans src/core et src/renderer : rien hors réunions et clôture
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-267 q. 6 (les affectations n'entrent que si le compte lit « Budget et charge » du projet) ; D-18/R-12
- **Chantiers** : aucun actif sur resources (BAO-5 clos) ; mêmes fichiers portefeuille que L4.9-b
- **Dépendance de recette** : aucune (Linux) ; liste des personnes de l'espace avec au moins deux personnes fictives
- **Tranche minimale** : Dans le même moteur que L4.9-b, ajouter le changement « réaffecter » : remplacement de la valeur ressource ou des parts BAO-5 d'un élément dans les entrées simulées, puis recalcul. Dans la fenêtre, une deuxième colonne de scénario présente « Réaffecter à … », au choix dans la liste des personnes.
- **Taille** : M
- **Fichiers** : `src/core/portfolio/workload-scenario.ts (nouveau)`, `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx (nouveau)`
- **Question** : Une « réaffectation » change-t-elle la personne responsable de l'élément (champ personne), ou ajoute-t-elle une part d'affectation (renfort partiel, BAO-5), ou les deux au choix ?

## L4.9-d — Comparer côte à côte deux scénarios et l'état actuel : capacité, charge totale, reste à faire, fins d'éléments, jalons et fin de chaque projet

- **Source** : Lot 4, point 9 (« montrer avant et après sa capacité, sa charge totale, le reste à faire, les dates et les jalons affectés sur chaque projet »)
- **Point d'entrée** : aucun ; seul l'état présent est montré (WorkloadPanel) ; le lissage d'un projet montre des dates avant/après pour ce seul projet (LevelingProposals)
- **Existe** : non
- **Preuve** : src/core/leveling/leveling.ts:87-110 (`LevelMove.before/after`, `followers`, marge « repousse la fin du projet ») : réutilisable pour les dates ; src/core/domain/successor-shift.ts:186-195 (lien vers un autre projet gardé « other_project », jamais déplacé : base pour dire « jalon ou élément d'un autre projet affecté ») ; aucune comparaison de scénarios dans src/renderer/features/portfolio (Studio a `ScenarioCompare.tsx`, mais pour les méthodes)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288 ; D-274 réponse 7 (fin du projet inchangée pour un élément commencé)
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Tableau de comparaison rendu par la fenêtre de L4.9-b, à partir du résultat du moteur : par personne (capacité de la période, charge, surcharge et reste avant/après), puis par projet (éléments déplacés, fin avant/après, jalons et liens externes signalés par `planSuccessorShift`, fin du projet). Aucun calcul à l'écran.
- **Taille** : M
- **Fichiers** : `src/core/portfolio/workload-scenario.ts (nouveau)`, `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx (nouveau)`

## L4.9-e — Lire, pour une personne, sa capacité globale, ce qui reste disponible et la capacité réservée à chaque projet

- **Source** : Lot 4, point 9 (« distinguer sa disponibilité globale des enveloppes réservées à chaque projet »)
- **Point d'entrée** : Portefeuille > « Charge partagée » : colonne « Capacité partagée, appliquée ici », puis « Dans les projets (non appliquées ici) » ; fiche ressource (onglet « Ressources » d'un projet) : capacités en lecture
- **Existe** : partiel
- **Preuve** : src/renderer/features/portfolio/WorkloadPanel.tsx:1-7, 196-203, 330-334 (capacité partagée appliquée ; capacités des projets rappelées « non appliquées ici ») ; src/renderer/features/resources/ResourceCardDialog.tsx:1-6 (« aucune troisième source de capacité ») ; grep « disponible|available » dans WorkloadPanel, WorkloadTab, ResourceCardDialog et core/finance/workload : aucun « disponible = capacité − charge » calculé ni montré
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-18/R-12 (deux capacités, celle appliquée dite) ; UC-18/UC-21 (EC-36 fermé)
- **Chantiers** : aucun actif sur ces écrans
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Ajouter « Disponible » par période (capacité de la période moins charge, négatif dit « surcharge ») dans la charge partagée et dans le scénario. Si le propriétaire confirme que l'enveloppe est la capacité du projet existante, montrer pour chaque projet « enveloppe / charge du projet / écart », sans nouvelle donnée.
- **Taille** : S
- **Fichiers** : `src/core/portfolio/workload.ts`, `src/core/contracts/api/portfolio.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`
- **Question** : « L'enveloppe réservée à chaque projet » est-elle la capacité déjà saisie dans l'onglet « Charge » du projet (appliquée dans ce projet seulement, R-12), ou une nouvelle donnée : une part de la capacité globale réservée au projet, dont la somme ne doit pas dépasser la capacité partagée ?

## L4.9-f — Laisser projets, éléments et capacités inchangés pendant toute la simulation, jusqu'au choix explicite d'un scénario

- **Source** : Lot 4, point 9 (« la simulation laisse les données intactes jusqu'au choix explicite »)
- **Point d'entrée** : aucun pour le multi-projets ; le même principe est déjà tenu par l'onglet « Lissage » (« Appliquer les propositions cochées ») et par « À replanifier » (« Rien ne change sans votre accord »)
- **Existe** : partiel
- **Preuve** : src/core/leveling/leveling.ts:1-4 (noyau pur, « il n'écrit rien ») ; src/renderer/features/timesheets/ReplanView.tsx:35-38 ; tests/e2e/bao26-lissage.spec.ts:48 ; tests/e2e/bao4-replanifier.spec.ts:35 ; STATUS SM-07 (D-158, D-160 : aucune lecture n'écrit)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-264 q. 4 et D-265 (propositions validées ou non) ; D-160 (SM-07)
- **Chantiers** : aucun
- **Dépendance de recette** : aucune (Linux) ; preuve par un essai d'intégration qui compare le contenu de la base avant et après une simulation
- **Tranche minimale** : Inclus dans L4.9-b : faire de `portfolio.simulateWorkload` une lecture pure, déclarée comme lecture au catalogue des droits. Ajouter un essai d'intégration « aucune écriture, aucun Journal ».
- **Taille** : S
- **Fichiers** : `src/backend/modules/portfolio/service.ts`, `tests/integration/mandat-l4-simulation.test.ts (nouveau)`

## L4.9-g — Appliquer le scénario choisi sur plusieurs projets, après revérification des droits et des données, avec un seul « Annuler »

- **Source** : Lot 4, point 9 (« à l'application, revérifier les droits et les données éventuellement modifiées entre-temps ») ; situation 08 (« confirmer un scénario et actualiser les deux projets et leurs échéances »)
- **Point d'entrée** : aucun pour le multi-projets ; pour un projet : « Appliquer les propositions cochées » (Lissage), « Appliquer cette date » (À replanifier)
- **Existe** : partiel
- **Preuve** : src/renderer/features/complements/leveling-writes.ts:1-46 (refus si les dates ont changé depuis la proposition) ; src/renderer/features/projects/gantt/gantt-write.ts:95-106 et 184 (`items.update` avec `rev`, refus d'un `rev` dépassé ; annulation qui relit chaque élément) ; src/renderer/features/timesheets/replan.ts:70 (bouton offert seulement si `permissionFor('items.update', projectId) === 'yes'`) ; aucune écriture groupée entre projets : chaque `items.update` est séparé, sans transaction commune
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288 ; D-274 (lissage : rien sans droit entier, m3/m4) ; D-282 (partage en équipe en pause : la modification concurrente par un autre poste ne peut pas encore se produire par la synchronisation)
- **Chantiers** : EQUIPE-DROITS (actif) et SD (en pause, D-282) pour la concurrence entre postes ; aucun titulaire sur leveling-writes ni gantt-write (BAO-26 et BAO-3 clos)
- **Dépendance de recette** : Linux : modification entre-temps simulée dans un essai (`rev` changé, droit retiré) ; deux postes Windows et synchronisation pour la recette réelle de la concurrence, aujourd'hui en pause (D-282)
- **Tranche minimale** : Ajouter `scenarioWrites` côté écran, sur le modèle de `levelingWrites` : relire chaque élément (`items.get`), comparer avec l'état « avant » de la simulation, exiger `permissionFor('items.update' / 'resources.assign', projet) === 'yes'` pour chaque projet touché avant toute écriture, puis écrire par `writeShift` et `resources.assign` avec annulation commune par `undoChange`. En cas d'échec partiel, défaire ce qui a été écrit et dire pourquoi. Relancer la simulation après application pour montrer « après » réel.
- **Taille** : M
- **Fichiers** : `src/renderer/features/portfolio/scenario-writes.ts (nouveau)`, `src/renderer/features/complements/leveling-writes.ts`, `src/renderer/features/projects/gantt/gantt-write.ts`, `tests/e2e/mandat-l4-arbitrage.spec.ts (nouveau)`

## EXT-C-a — Lire pour une personne, sur la semaine courante, la disponibilité restante sur le plan et, à part, le reste en retard à replanifier

- **Source** : Extension C (« faire apparaître, au moment où le chef de projet consulte la disponibilité d'une personne, la charge de la semaine et le reste en retard qui attend un arbitrage » ; recette 4 j disponibles, 3 j prévus, 2 j en retard → 1 j disponible ET 2 j à replanifier)
- **Point d'entrée** : Portefeuille > « Charge partagée » : colonne « Non planifiée » par ressource et liste « Charge non planifiée (sans date) » ; onglet « Charge » du projet (phrase qui renvoie à « À replanifier »)
- **Existe** : partiel
- **Preuve** : src/core/finance/workload.ts:382-388 et 510-520 (reste d'un élément en retard compté « non planifié », phrase « Voir l'onglet « Temps », section « À replanifier » ») ; src/renderer/features/portfolio/WorkloadPanel.tsx:224 (colonne « Non planifiée » par ressource) et 259-272 (titre « Charge non planifiée (sans date) » qui mêle sans distinction les éléments en retard, qui ont une date, et ceux sans date ; le lien mène à l'onglet « Charge », pas à « À replanifier ») ; src/core/contracts/api/portfolio.ts:252-259 (`SharedContribution` sans marque « en retard » ni ressource) ; aucun « disponible » calculé (voir L4.9-e) ; la fiche ressource (ResourceCardDialog) ne montre pas le reste en retard
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-264 q. 4 (reste « non planifié » plus une alerte qui dit de le planifier) ; D-265 (propositions du produit, sans IA)
- **Chantiers** : core/finance/workload.ts sans titulaire actif (COORD, passages CH-143 et CH-261 clos) ; aucun sur WorkloadPanel
- **Dépendance de recette** : aucune (Linux, e2e avec une personne, 4 j de capacité, 3 j prévus cette semaine et 2 j en retard)
- **Tranche minimale** : Ajouter `late: boolean` aux contributions non planifiées (déjà su dans `computeWorkloadDetailed` à la l. 516). Dans la charge partagée, séparer « En retard, à replanifier » et « Sans date ». Le lien d'une ligne en retard mène à l'onglet « Temps », section « À replanifier ». Afficher « Disponible cette semaine : capacité − charge » (L4.9-e). Recette : 1 j disponible et 2 j à replanifier lus sur la même ligne.
- **Taille** : M
- **Fichiers** : `src/core/finance/workload.ts`, `src/core/contracts/api/finance.ts`, `src/core/contracts/api/portfolio.ts`, `src/core/portfolio/workload.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `tests/e2e/mandat-ext-c-dette.spec.ts (nouveau)`

## EXT-C-b — Simuler la reprise du reste en retard sur la semaine courante et voir la surcharge qui en résulte, en tenant compte des autres charges de la personne

- **Source** : Extension C (« simuler leur reprise sur cette semaine fait apparaître 1 jour de surcharge »)
- **Point d'entrée** : aucun ; « À replanifier » (onglet « Temps » d'un projet) propose une fin « selon la capacité » qui ignore les autres charges de la personne
- **Existe** : non
- **Preuve** : src/core/timesheets/replan.ts:14-18 (« La capacité ne tient pas compte des autres charges de la personne ») ; guide 06, § « À replanifier » (même phrase) ; src/renderer/features/timesheets/ReplanView.tsx:52-64 (deux propositions par élément, sans aperçu de charge)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-264 q. 4 ; D-265 (propositions du produit, validées ou non)
- **Chantiers** : aucun actif sur timesheets (BAO-4 clos)
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Réutiliser le moteur L4.9-b avec un changement « reprendre sur la période » : fin d'un élément en retard ramenée à la fin de la semaine courante (jours de travail de la personne), puis recalcul de la charge partagée. Bouton « Simuler la reprise cette semaine » sur la ligne « En retard, à replanifier » d'EXT-C-a, qui affiche « 1 j de surcharge » avant toute écriture. Si L4.9-b n'est pas encore livré, une variante S côté écran suffit : charge de la semaine + reste en retard comparée à la capacité de la période, sans réutiliser le moteur de L4.9-b.
- **Taille** : M
- **Fichiers** : `src/core/portfolio/workload-scenario.ts (nouveau)`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `src/core/timesheets/replan.ts`

## EXT-C-c — Confirmer la reprise simulée et écrire les nouvelles dates des éléments en retard, seulement à ce moment

- **Source** : Extension C (« seule la confirmation change les dates »)
- **Point d'entrée** : onglet « Temps » d'un projet > « À replanifier » > « Appliquer cette date » ou « Ne pas appliquer » (élément par élément, projet par projet)
- **Existe** : partiel
- **Preuve** : src/renderer/features/timesheets/ReplanView.tsx:35-38, 58-67 ; src/renderer/features/timesheets/replan.ts:1-10 et 70 (écriture par `items.update`, bouton seulement avec le droit entier) ; tests/e2e/bao4-replanifier.spec.ts:35 et 120 ; tests/unit-web/bao4-replanifier-rendu.test.ts
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-264 q. 4, D-265
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Depuis la simulation EXT-C-b, un bouton « Confirmer la reprise » qui applique les fins simulées par les écritures de L4.9-g, avec revérification des droits et des `rev` et un seul « Annuler ». Le geste élément par élément d'« À replanifier » reste inchangé.
- **Taille** : S
- **Fichiers** : `src/renderer/features/portfolio/scenario-writes.ts (nouveau)`, `src/renderer/features/portfolio/WorkloadPanel.tsx`

## L4-guide07 — Lire dans le guide comment la charge partagée compte les temps passés et les restes à faire

- **Source** : Entrée du lot : guide 07 (vérification de la documentation contre le code)
- **Point d'entrée** : docs/guide/07-portefeuille.md, § « Charge partagée », « Élément en retard et temps passés »
- **Existe** : oui
- **Preuve** : docs/guide/07-portefeuille.md:118 affirme que les temps passés et les restes à faire ne sont « pas repris » dans la charge partagée ; or src/backend/modules/portfolio/service.ts:702-724 et src/core/portfolio/workload.ts:35-40, 300-302 les comptent depuis BAO-5 étape 2 (D-267, CH-158) ; essai tests/integration/bao5-etape2.test.ts:89 (« parts et restes comptés ; par projet, le même total que l'onglet « Charge » ») ; le guide 06 (§ reste à faire) est, lui, à jour
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-267 (BAO-5 étape 2) ; D-265
- **Chantiers** : aucun (guide tenu par la coordination)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Corriger la deuxième puce du guide 07 l. 118 : les temps passés et les restes à faire réestimés sont repris, comme dans l'onglet « Charge ». Ajouter la distinction « en retard / sans date » une fois EXT-C-a livrée.
- **Taille** : S
- **Fichiers** : `docs/guide/07-portefeuille.md`

## S08 — Six jours sont affectés à un technicien disponible quatre jours pour deux écoles : afficher 2 j de surcharge, comparer un report et un renfort, confirmer un scénario, actualiser les deux projets et leurs échéances, puis saisir un jour réalisé et vérifier les chiffres des deux projets

- **Source** : Situation 08 « Capacité partagée » ; recette finale, étape 2
- **Point d'entrée** : « Charge partagée » (surcharge) ; onglet « Temps » de chaque projet ou feuille de la semaine de « Mon travail » (jour réalisé) ; aucun pour comparer et confirmer
- **Existe** : partiel
- **Preuve** : Surcharge : tests/e2e/portfolio.spec.ts:116-165. Jour réalisé repris dans la charge partagée : src/backend/modules/portfolio/service.ts:707-718, tests/integration/bao5-etape2.test.ts:89-111. Feuille de la semaine : registre BAO4.semaine-tous-projets. Comparaison et confirmation : absentes (voir L4.9-b, c, d, g). Le lissage d'un projet seul ne voit pas la surcharge, car 3 j ≤ capacité de chaque projet (leveling.ts:1-10).
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-18/R-12 ; D-264, D-265 ; D-288
- **Chantiers** : aucun actif sur les fichiers ; voir L4.9-b pour access/service.ts (EQUIPE-DROITS)
- **Dépendance de recette** : Linux : e2e de bout en bout avec deux projets fictifs. Windows : recette finale. Un seul poste suffit (l'actualisation des deux projets est locale).
- **Tranche minimale** : Aucune tranche propre : L4.9-b + L4.9-c + L4.9-d + L4.9-g. Ajouter un e2e « situation 08 » : 3 j + 3 j pour 4 j, 2 j de surcharge, deux scénarios comparés, report appliqué, puis 1 j saisi en « Temps », avec vérification des cellules du portefeuille et de l'onglet « Charge » des deux projets.
- **Taille** : L
- **Fichiers** : `tests/e2e/mandat-l4-situation-08.spec.ts (nouveau)`

## S10-a — Voir qu'un chantier réseau conditionne plusieurs déploiements, avec la source de chaque dépendance

- **Source** : Situation 10 « Programme et portefeuille » (voir la dépendance et sa source)
- **Point d'entrée** : onglet « Dépendances » d'un projet ; Portefeuille > « Dépendances » ; « Feuille de route » (« ⚠ N dépendances en conflit »)
- **Existe** : oui
- **Preuve** : src/core/portfolio/dependencies.ts:75-140 (conflits, arêtes, règles) ; src/renderer/features/portfolio/DependenciesTab.tsx ; e2e tests/e2e/portfolio.spec.ts:38 ; guide 07, § « Dépendances entre projets » et « Feuille de route » (l. 84-139)
- **Sortie externe** : export .vsdx facultatif (Visio non vérifié), non imposé
- **Nature** : déjà couvert
- **Décisions** : aucune propre ; lot 1.1 du mandat (même règle Gantt/portefeuille) en cours
- **Chantiers** : MANDAT-AUTONOMIE L1-A (branche claude/mandat-l1a, en cours, aucun commit) sur la règle de dépendance Gantt/portefeuille
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Aucune ; attendre L1-A pour la cohérence des dates.
- **Taille** : —
- **Fichiers** : `src/core/portfolio/dependencies.ts`, `src/renderer/features/portfolio/DependenciesTab.tsx`

## S10-b — Simuler le glissement d'un élément amont et voir l'effet sur les éléments et jalons aval des autres projets, puis sur la charge

- **Source** : Situation 10 (« simuler un décalage entre projets, mesurer l'effet global »)
- **Point d'entrée** : aucun ; le Gantt d'un projet ne déplace jamais un élément d'un autre projet
- **Existe** : non
- **Preuve** : src/core/domain/successor-shift.ts:186-195 (lien externe : `keep(l.succ, 'other_project')`, l'aval d'un autre projet n'est ni déplacé ni simulé) ; src/core/leveling/leveling.ts:16-17 (« un lien vers un autre projet qui ne serait plus respecté refuse le repoussement ») ; aucune simulation dans src/core/portfolio
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-258 (GANTT-LIENS) ; D-288
- **Chantiers** : MANDAT-AUTONOMIE L1-A (règle de dépendance, en cours) ; aucun autre
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Étendre le moteur de L4.9-b avec le changement « décaler un élément de N jours de travail » qui suit aussi les liens externes, en lecture seule, par `dependencyConflicts` et `planSuccessorShift` appliqué projet par projet. Restituer la liste des avals de chaque projet (avant/après, jalons, fin du projet) et l'effet sur la charge partagée. Aucune écriture inter-projets dans cette tranche.
- **Taille** : L
- **Fichiers** : `src/core/portfolio/workload-scenario.ts (nouveau)`, `src/core/domain/successor-shift.ts`, `src/core/portfolio/dependencies.ts`, `src/renderer/features/portfolio/DependenciesTab.tsx`

## S10-c — Consigner la décision du comité qui retient un scénario, en la reliant au scénario et aux projets touchés

- **Source** : Situation 10 (« conserver la décision du comité »)
- **Point d'entrée** : décisions d'un projet (outils habituels) ; le guide 07 dit qu'« un arbitrage se consigne comme une décision dans le projet »
- **Existe** : partiel
- **Preuve** : docs/guide/07-portefeuille.md:143-146 (le classement ne change rien ; l'arbitrage est une décision dans le projet) ; aucune trace du scénario simulé (rien n'est simulé aujourd'hui) ; aucun lien décision → scénario
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-288 ; règle CLAUDE.md : aucune décision métier prise à la place d'un humain
- **Chantiers** : aucun actif sur les décisions de projet repéré pour ce geste
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : À l'application d'un scénario (L4.9-g), proposer « Consigner la décision » qui crée une décision préremplie (scénario, chiffres avant/après, projets touchés) dans le projet choisi, avec un lien vers les éléments modifiés. La création reste un geste humain.
- **Taille** : S
- **Fichiers** : `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx (nouveau)`
- **Question** : La décision de comité qui retient un arbitrage entre projets doit-elle être consignée dans un projet porteur, désigné à chaque fois, ou dans chacun des projets touchés ?

## S11-a — Corriger un temps saisi sur la mauvaise tâche après la clôture (visa) de la période, avec une correction tracée et revalidée

- **Source** : Situation 11 « Temps, charge et prévision » (correction après clôture de période)
- **Point d'entrée** : onglet « Temps » du projet (saisie, viser, retirer le visa, refuser avec motif) ; feuille de la semaine de « Mon travail »
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/timesheets.ts:21-23, 326-338 (visa qui verrouille, `unapprove`, refus avec motif levé à la nouvelle saisie) ; src/backend/modules/timesheets/service.ts:21 (Journal : une ligne par enregistrement, sans jour ni quantité) ; mêmes lignes 602 et 943 (visa et retrait sans ligne au Journal, choix B2) ; guide 06 l. 769-804 ; aucun geste « déplacer ce temps vers une autre tâche » : retrait puis nouvelle saisie, après retrait du visa par le viseur
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-260, D-261 (droits de saisie) ; D-264 (« une ligne par saisie ») ; D-265 q. 19 (refus avec motif) ; choix B2 (aucune ligne au Journal pour le visa)
- **Chantiers** : aucun actif (BAO-4 clos)
- **Dépendance de recette** : Linux pour le geste ; deux comptes (agent et viseur) en espace d'équipe, aujourd'hui propres au poste (temps non répliqués, synchronisation en pause, D-282)
- **Tranche minimale** : Si le propriétaire confirme le besoin : geste « Déplacer vers un autre élément » sur une case de temps, qui fait le retrait et la saisie en une écriture. Le refus de la période verrouillée reste le même. La correction est tracée dans la ligne du Journal existante (« corrigé, déplacé »).
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/timesheets.ts`, `src/backend/modules/timesheets/service.ts`, `src/renderer/features/timesheets/TimesheetTab.tsx`
- **Question** : Après visa, la correction d'un temps saisi sur la mauvaise tâche doit-elle rester « retirer le visa, corriger, viser de nouveau » (existant), ou faut-il un geste unique « déplacer ce temps » ? La correction doit-elle laisser une ligne au Journal, contrairement au choix B2 pour le visa ?

## S11-b — Comparer prévu, réalisé, reste à faire et capacité d'une personne, sans présenter les heures consommées comme de l'avancement

- **Source** : Situation 11 (« comparer prévision et capacité sans assimiler heures consommées et avancement »)
- **Point d'entrée** : onglet « Temps » (tableau prévu, réalisé, reste à faire) ; onglet « Charge » du projet (reste à faire compté) ; charge partagée
- **Existe** : partiel
- **Preuve** : src/core/timesheets/workload.ts:1-49 (la charge compte le reste à faire, pas les heures) ; src/core/finance/workload.ts:372-379 ; guide 06, § « Le reste à faire dans l'onglet « Charge » » ; la distinction KPI terminé / charge réalisée / reste / valeur acquise relève du lot 3, point 7 du mandat (src/core/portfolio/indicators.ts)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-264 q. 11, D-265 (R-a : l'onglet « Charge » montre le reste à faire)
- **Chantiers** : MANDAT-AUTONOMIE lot 3, point 7 (KPI) pour la partie indicateurs
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Rien de propre au lot 4 : la vérification se fait par le lot 3, point 7. Ajouter seulement la colonne « Disponible » de L4.9-e pour la comparaison avec la capacité.
- **Taille** : —
- **Fichiers** : `src/core/timesheets/workload.ts`, `src/core/finance/workload.ts`

## S12-a — Retrouver, dans tous les projets, les actions ouvertes d'une personne devenue indisponible la veille d'une intervention

- **Source** : Situation 12 « Travail quotidien et relève » (retrouver les actions à reprendre)
- **Point d'entrée** : « Mon travail » (seulement pour soi) ; fiche ressource ouverte depuis l'onglet « Ressources » d'un projet (affectations par projet) ; filtres « Responsable » du Kanban (projet par projet) ; absences de la personne (jours de travail, CAL)
- **Existe** : partiel
- **Preuve** : src/renderer/features/my-work/data.ts:9-13 (« ce qui me concerne » : compte courant ou nom du profil, jamais une autre personne) ; src/core/contracts/api/resources.ts:114-135 (`ResourceCard.projects[].assignments`, seulement les affectations BAO-5, pas le champ responsable) ; ResourceCardDialog n'est ouvert que depuis src/renderer/features/resources/ResourcesTab.tsx ; src/renderer/features/projects/views/KanbanFilterBar.tsx:61 (filtre par responsable dans un seul tableau)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : Q-DES (b) et D-PIL-3 (désignation par le nom exact du compte) ; D-267 q. 6
- **Chantiers** : aucun actif sur my-work (U, PIL clos) ; EQUIPE-DROITS (actif) pour les règles de lecture partielle
- **Dépendance de recette** : Linux ; jeu fictif avec deux projets et deux personnes
- **Tranche minimale** : Ouvrir la fiche ressource depuis la ligne d'une personne de la charge partagée, et y ajouter « Actions ouvertes » : éléments où la personne est désignée ou affectée, dans les seuls éléments lus, avec leurs dates. Les données existent (`designatedOn`, affectations) ; aucune nouvelle source.
- **Taille** : M
- **Fichiers** : `src/renderer/features/resources/ResourceCardDialog.tsx`, `src/backend/modules/resources/service.ts`, `src/core/contracts/api/resources.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`

## S12-b — Réaffecter en une fois les actions choisies à un remplaçant, en ne touchant que celles que le compte a le droit de modifier

- **Source** : Situation 12 (« réaffecter seulement celles autorisées »)
- **Point d'entrée** : fiche de chaque élément (champ personne, `items.update`) ; onglet « Ressources » (`resources.assign`) ; aucune réaffectation groupée (le choix de plusieurs cartes du Kanban propose seulement « Déplacer vers… » et « Étiqueter… »)
- **Existe** : partiel
- **Preuve** : src/renderer/features/projects/views/KanbanChooseDialogs.tsx:2 (actions groupées T5a : déplacer, étiqueter) ; src/core/contracts/api/resources.ts:157-162 ; refus par élément aujourd'hui géré par `items.update` (droits du compte, Journal)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-20 (droits par capacité, refus par défaut) ; D-275 et D-276 (droits simples, en pause D-282)
- **Chantiers** : EQUIPE-DROITS (actif ; S3a en pause D-282) pour la lecture des droits par élément ; aucun titulaire sur les vues Kanban (T5 clos)
- **Dépendance de recette** : Linux pour le geste ; espace d'équipe avec un compte à droit partiel pour la vérification d'accès limité
- **Tranche minimale** : Dans la liste « Actions ouvertes » de S12-a, cases et « Réaffecter à… ». Lire les droits sans trace (`decisionFor` / `permissionFor('items.update', projet)`) ; les éléments non autorisés sont décochés avec leur motif. Écrire par `items.update` avec `rev` (écritures de L4.9-g), avec un compte rendu « N réaffectées, M refusées et pourquoi ».
- **Taille** : M
- **Fichiers** : `src/renderer/features/resources/ResourceCardDialog.tsx`, `src/renderer/features/portfolio/scenario-writes.ts (nouveau)`

## S12-c — Prévenir le remplaçant et les personnes concernées de la reprise des actions

- **Source** : Situation 12 (« prévenir les personnes concernées »)
- **Point d'entrée** : à qualifier : messagerie du projet et panneau Outlook (comptes rendus seulement, `mailsend`) ; communications du projet (`communications.*`) ; notifications de bureau (`shell.notifyDesktop`, rappels personnels)
- **Existe** : à qualifier
- **Preuve** : src/core/contracts/api/mailsend.ts:1-15 (phrase d'envoi des comptes rendus, voies « messagerie du projet » et « Outlook ») ; src/core/contracts/api/communications.ts:51-62 ; src/core/contracts/api/shell.ts:90-154 ; aucun avis de réaffectation repéré dans le code lu
- **Sortie externe** : possible : Outlook ou messagerie, si l'avis n'est pas fait dans Project OS
- **Nature** : besoin à confirmer
- **Décisions** : CF/BAO-9 (messagerie) ; D-288 (une relance hors du projet reste un écart mesuré)
- **Chantiers** : CF-FINALISATION (actif) pour la messagerie ; aucun pour les avis internes
- **Dépendance de recette** : compte de messagerie réel ou serveur simulé ; deux comptes en espace d'équipe (synchronisation en pause, D-282)
- **Tranche minimale** : Qualifier d'abord le domaine messagerie. Sans moyen d'avis interne existant, la plus petite tranche est la suivante : la réaffectation groupée (S12-b) apparaît dans « Mon travail » du remplaçant (désignation existante), et une phrase prérempli « Prévenir par la messagerie du projet » est proposée, facultative.
- **Taille** : S
- **Fichiers** : `src/renderer/features/resources/ResourceCardDialog.tsx`

## S12-d — Le remplaçant retrouve les actions reprises dans sa propre vue, et le chef de projet vérifie qu'elles y sont

- **Source** : Situation 12 (« vérifier la reprise depuis leur vue »)
- **Point d'entrée** : « Mon travail » du remplaçant (désignation par le nom exact du compte)
- **Existe** : partiel
- **Preuve** : src/renderer/features/my-work/data.ts:9-13 et src/core/access/designation.ts:44 (`designatedOn`) ; le chef de projet ne peut pas voir la vue d'un autre (« Mon travail » est personnel) ; la vérification réelle exige le compte du remplaçant sur son poste
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : Q-DES (b), D-PIL-3, REV-DR-10
- **Chantiers** : SD (en pause, D-282) pour la réplication vers le poste du remplaçant ; EQUIPE-DROITS (actif)
- **Dépendance de recette** : deux postes (ou deux applications simulées) et deux comptes ; synchronisation d'équipe aujourd'hui en pause (D-282) ; Windows pour la recette finale
- **Tranche minimale** : e2e à deux applications sur un même espace d'essai (méthode déjà employée : « postes simulés et deux applications ») : réaffecter, puis ouvrir « Mon travail » du remplaçant. Pour le chef de projet, l'état « repris par X » est visible dans la liste S12-a, sans accès à la vue d'autrui.
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-l4-releve.spec.ts (nouveau)`

