# Cartographie de l'existant — EXT-F-transverse : ergonomie de « Mon travail » (extension F), protocole de test utilisateur, situations 07, 25, 32 à 36, chaînes risque → action, test → réserve, réserve → décision, outils à préserver

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule, arbre /home/user/wt-mandat, tête c45633769. Je n'ai exécuté aucun essai : chaque preuve citée vient du code lu (L), des noms d'essais existants ou du guide.

Constats principaux :
- **Mon travail** (MyWorkPage.tsx, data.ts) répond à « qu'est-ce qui attend une décision » pour les éléments de type décision seulement. Les sorties d'étape à décider n'y sont pas.
- Il ne dit pas « qui doit agir » sur une décision. La donnée existe (assignee = décideur) mais n'est pas affichée (data.ts:226-229) : c'est une anomalie, corrigeable en une petite tranche.
- Le décideur ne retrouve pas ses décisions dans « Ce qui me concerne » : c'est un choix documenté (D-PIL-3), d'où une question au propriétaire.
- « Quel jalon risque de glisser » n'existe que dans le centre Rappels, le Gantt et le portefeuille. Ce manque est à traiter après L1-A, qui unifie la règle de retard.
- **Anomalie nouvelle (situation 07)** : l'onglet Références compte les écarts en jours de travail (BaselinesTab.tsx:36-47), mais le rapport et les communications les comptent en jours du calendrier (report-values.ts:16 et 29-41, baselines.ts:41). Un même glissement s'affiche donc avec deux nombres.
- **Situation 32** : documents.search ne lit que la dernière version et un seul projet (documents/service.ts:4401-4421). La recherche globale exclut les documents et les pièces jointes (T10, hors mission). Un PV visé en V1 n'est donc pas retrouvable par une phrase modifiée en V2.
- **Situation 36** : il n'existe aucun export relisible du dossier complet d'un projet avec ses documents (le .posprojet exclut les documents ; l'export JSON ne garde que l'inventaire des fichiers, export.ts:42).

Contraintes de propriété (CTRL-5) :
- SD et EQUIPE-DROITS sont en pause (D-280 à D-282). Ils détiennent sync/**, documents/** et la grille des droits ; les tranches proposées évitent ces fichiers (lecture directe des tables depuis le module search, essais seuls pour la situation 34).
- CF-FINALISATION est actif, E7-1 en pause : il détient connectors.ts. La tranche S35-c touche ce contrat et doit passer par son responsable.
- L1-A, du mandat, détient link-timing.ts, critical-path.ts et portfolio/dependencies.ts.
- Les écrans my-work, raid, quality et reports appartiennent à des chantiers clos : MANDAT-AUTONOMIE doit inscrire ses passages au registre.
- Aucune branche non intégrée ne touche my-work ni la recherche. Seule claude/chantier-sd-documents a des commits « PAUSE (non livré) ».

Dépendances de recette non disponibles ici : deux PC Windows et un point réel (S25, S34), comptes réels GLPI, finances et signature (S35-d), personnes réelles pour le protocole (EXT-F-4a, S33-c), lecteur d'écran.

Ordre conseillé : EXT-F-2a et S07-b (S, anomalies) ; puis EXT-F-4a (protocole) ; puis EXT-F-1, EXT-F-3 (après L1-A), S32-a et S32-b, CH-RA ; S36-a et les questions au propriétaire en parallèle.

Questions au propriétaire : D-PIL-3 (EXT-F-2b), calendrier par site (S07-c), terrain sur téléphone (S25), recherche dans les pièces jointes (S32-a), outils de finances et de signature (S35-d), chiffrement de l'export du dossier (S36-a), réserves de jalon suivies (CH-RD, revient sur la question 1 de BAO-14), ateliers prévus par la méthode (OUT-2).

## EXT-F-1 — À l'ouverture, voir toutes les décisions qui m'attendent : décisions ouvertes des projets ET décisions de jalon ou de sortie d'étape à prendre

- **Source** : Extension F (« qu'est-ce qui attend une décision »)
- **Point d'entrée** : Mon travail, encart « Décisions à prendre » (MyWorkPage.tsx:251-277) ; encart « Propositions à valider » (l.278-300)
- **Existe** : partiel
- **Preuve** : data.ts:330 decisions = computeCockpit(...).pendingDecisions ; cockpit.ts:144-147 ne retient que les éléments de trait « decision » ouverts. Les décisions de jalon (phases, deciderRole, method.ts:405) et la sortie d'étape à décider n'y figurent pas ; elles ne sont rappelées que dans le centre « Rappels », groupe « Jalons » (reminders/compute.ts:147-170 ; guide 04 § « Rappels et notifications », l.1593-1610). Essais : tests/e2e/pil-mon-travail.spec.ts, tests/e2e/ux-mon-travail-liste.spec.ts, tests/unit-web/pil-mon-travail-moi.test.ts, tests/unit/cockpit.test.ts
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : R-50 Q2 et R-51 (écran d'arrivée, encarts personnalisables), ADR-U1, REV-PI-5 c (« Ce qui me concerne » d'abord), UC-15, UC-20
- **Chantiers** : Lignes ERGO.mon-travail (IDENTITE, clos) et UC15.mon-travail-me-concerne (PIL, clos) ; MANDAT-AUTONOMIE (actif) doit inscrire le passage sur src/renderer/features/my-work/**
- **Dépendance de recette** : aucune pour l'essai automatisé ; un décideur réel pour la recette humaine
- **Tranche minimale** : Ajouter à l'encart « Décisions à prendre » les sorties d'étape en attente de décision (lecture de phases.overview déjà autorisée, comme RecetteTab), une ligne par projet, sans nouveau calcul : réutiliser la ligne « Sortie de la phase courante » de computeReminders. Essai unitaire de data.ts et e2e « Mon travail » avec une méthode à étapes.
- **Taille** : M
- **Fichiers** : `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `src/core/reminders/compute.ts (lecture seule)`, `tests/unit-web/mandat-f-mon-travail.test.ts`, `tests/e2e/mandat-f-mon-travail.spec.ts`

## EXT-F-2a — Lire sur chaque ligne de décision la personne qui doit décider et la date attendue

- **Source** : Extension F (« qui doit agir »)
- **Point d'entrée** : Mon travail, encart « Décisions à prendre » et dialogue « Voir les N éléments » (MyWorkFullList.tsx)
- **Existe** : partiel
- **Preuve** : data.ts:226-229 rowMeta : pour « decisions », seuls le nom du projet et l'état sont affichés ; pour les retards et la semaine, la personne (e.assignee) et l'échéance sont affichées. La donnée existe : cockpit.ts:52-65 remplit assignee depuis roles.assignee, et le type Décision des méthodes fournies déclare assignee: 'decideur' (methods/builtin/simple-1.6.0.ts:94)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : UC-15 (décision attendue au cockpit) ; aucune décision ne demande de masquer le décideur
- **Chantiers** : ERGO.mon-travail (IDENTITE, clos) ; passage MANDAT-AUTONOMIE à inscrire
- **Dépendance de recette** : aucune
- **Tranche minimale** : rowMeta('decisions') : ajouter e.assignee (« décideur : … ») et e.date (« attendue le … »), comme pour les retards. Même ligne dans l'encart et la liste complète. Essai unitaire de rowMeta et mise à jour de l'essai ux-mon-travail-liste.
- **Taille** : S
- **Fichiers** : `src/renderer/features/my-work/data.ts`, `tests/unit-web/ux-mon-travail-liste.test.ts`

## EXT-F-2b — En tant que décideur, trouver dans « Ce qui me concerne » les décisions dont je suis le décideur

- **Source** : Extension F (« qui doit agir »), parcours du décideur
- **Point d'entrée** : Mon travail, bouton « Ce qui me concerne »
- **Existe** : non
- **Preuve** : data.ts:302 « me concerne » = designatedOn ; core/access/designation.ts:20-31 ne retient que les types de trait « action ». docs/chantiers/PIL-pilotage-comptes-rendus.md:668 (D-PIL-3) : « une décision dont on est seulement décideur n'y figure pas. À porter au propriétaire si REV-PI-5 c l'exige » ; l.156 « à confirmer »
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-PIL-3 (accepté, lecture réversible), Q-DES (b) (DECISIONS.md:420 : seule l'action désigne), REV-PI-5 c
- **Chantiers** : PIL (clos) a tranché D-PIL-3 ; core/access/** relève d'IDENTITE et UC08 (clos) puis EQUIPE-DROITS (en pause, D-282)
- **Dépendance de recette** : espace d'équipe avec un compte décideur distinct
- **Tranche minimale** : Sans toucher à designatedOn (droits) : dans data.ts, compter aussi comme « me concerne » un élément de trait « decision » dont le champ roles.assignee vaut le nom du compte, et l'afficher seulement dans l'encart « Décisions à prendre ». Essai unitaire et e2e pil-mon-travail étendu.
- **Taille** : S
- **Fichiers** : `src/renderer/features/my-work/data.ts`, `tests/unit-web/pil-mon-travail-moi.test.ts`, `tests/e2e/pil-mon-travail.spec.ts`
- **Question** : D-PIL-3 exclut de « Ce qui me concerne » les décisions dont on est seulement le décideur. Le mandat demande que le décideur retrouve ses décisions à prendre. Faut-il les inclure dans « Ce qui me concerne » ? Cela concerne l'affichage seulement, pas les droits de modifier (Q-DES reste inchangé).

## EXT-F-3 — Voir dès l'accueil les jalons dépassés, proches ou menacés par un prédécesseur en retard, avec leur projet et leur responsable

- **Source** : Extension F (« quel jalon risque de glisser »)
- **Point d'entrée** : aucun dans Mon travail ; ailleurs : centre « Rappels », groupe « Jalons » ; Gantt (lateLinks) ; feuille de route du portefeuille (fin prévue dépassée)
- **Existe** : partiel
- **Preuve** : MyWorkPage.tsx:48-54 : cinq encarts, aucun pour les jalons ; templates.ts:112 MY_WORK_ENCARTS. Existant réutilisable : reminders/compute.ts:147-170 (jalon proche ou dépassé, sortie de l'étape courante) ; cockpit.ts:174 nextMilestone ; critical-path.ts (lateLinks, retards sur dépendance) ; portfolio/dependencies.ts:75-100 (upstream_overdue) ; portfolio/roadmap.ts:36-40. Aucun calcul « menacé par un amont en retard » n'est remonté à l'accueil (grep « risque de glisser », atRisk : aucun résultat)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : UC-15 (prochain jalon), UC-21, D-255 et D-256 (chemin critique, calendrier de la personne), R-51 (encarts personnalisables)
- **Chantiers** : Lot 1 tranche L1-A de MANDAT-AUTONOMIE (en cours) détient link-timing.ts, critical-path.ts, portfolio/dependencies.ts ; ERGO.mon-travail (IDENTITE, clos)
- **Dépendance de recette** : aucune ; à faire après L1-A pour que la règle de retard soit unique
- **Tranche minimale** : Encart facultatif « Jalons à surveiller » dans Mon travail : (1) jalons et sorties d'étape du groupe « milestones » de computeReminders, sans nouveau calcul ; (2) après L1-A, jalons aval d'un conflit upstream_overdue. Clé d'encart ajoutée comme MY_WORK_WEEK (data.ts:26-34), sans modifier templates.ts. Essais unitaires et e2e.
- **Taille** : M
- **Fichiers** : `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `src/core/reminders/compute.ts (lecture seule)`, `src/core/portfolio/dependencies.ts (après L1-A)`, `tests/e2e/mandat-f-jalons.spec.ts`

## EXT-F-4a — Faire jouer, sur une installation de test, les parcours de l'auteur de méthode, du chef de projet et du décideur, et consigner les abandons, erreurs, ressaisies et changements d'écran

- **Source** : Extension F (protocole de test utilisateur)
- **Point d'entrée** : aucun (document de recette)
- **Existe** : partiel
- **Preuve** : docs/ergonomie/LOT_UI_INTUITIF_2026-10-11.md:326-330 (« Mesurer l'intuitivité » : cinq personnes, objectifs proposés, « pas résultats déjà obtenus ») et l.33 (« pas des résultats de tests utilisateurs ») ; aucun protocole à trois profils trouvé (grep « protocole de test », « test utilisateur » dans docs/) ; modèle de grille dans docs/VERIFICATION_DEUX_PC.md (PC A, PC B, Attendu, Noter)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-288 (« si aucun utilisateur réel n'est disponible, livre le protocole »), CLAUDE.md (pas de validation humaine faite à la place d'un humain)
- **Chantiers** : MANDAT-AUTONOMIE (actif)
- **Dépendance de recette** : personnes réelles : un auteur de méthode, un chef de projet débutant, un décideur ; poste Windows représentatif ; données fictives
- **Tranche minimale** : Écrire docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md : trois parcours scriptés (Studio → publication ; ouverture → Mon travail → décision, jalon, action ; décideur → décision de jalon), questions d'ouverture (« qu'est-ce qui attend une décision, qui doit agir, quel jalon risque de glisser »), grille de relevé (abandon, erreur, ressaisie, changement d'écran avec perte de contexte, temps), critères de réussite repris de LOT_UI_INTUITIF.
- **Taille** : S
- **Fichiers** : `docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md`, `docs/chantiers/mandat-autonomie/SUIVI.md`

## EXT-F-4b — Rejouer automatiquement les trois parcours et compter les changements d'écran et les ressaisies

- **Source** : Extension F (parcours automatisé distinct de l'essai humain)
- **Point d'entrée** : Studio, Mon travail, fiche d'élément, onglet Étapes et jalons
- **Existe** : partiel
- **Preuve** : Morceaux existants : tests/e2e/sm29-accessibilite.spec.ts:83 (parcours Studio complet au clavier), tests/e2e/pil-mon-travail.spec.ts:24, tests/e2e/phases.spec.ts (décision de jalon), tests/e2e/ux-mon-travail-liste.spec.ts. Aucun e2e n'enchaîne les trois profils sur un même espace, ni ne compte les écrans traversés
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288 (distinguer parcours automatisé et essai humain)
- **Chantiers** : MANDAT-AUTONOMIE (actif)
- **Dépendance de recette** : aucune (Electron sous Linux) ; Windows à qualifier
- **Tranche minimale** : Un e2e mandat-f-trois-profils.spec.ts qui réutilise les aides sm22-atelier et sm29 : auteur (méthode V1 publiée), chef de projet (projet, retard, décision), décideur (décision prise depuis Mon travail). Il relève le nombre de navigations et toute saisie répétée.
- **Taille** : M
- **Fichiers** : `tests/e2e/mandat-f-trois-profils.spec.ts`, `tests/helpers/sm22-atelier.ts (lecture)`

## S07-a — Lire le même retard de dépendance au Gantt et dans l'onglet Dépendances du portefeuille

- **Source** : Situation 07 · Structure et calendrier (règle de dépendance)
- **Point d'entrée** : Gantt du projet ; Portefeuille, onglet Dépendances
- **Existe** : partiel
- **Preuve** : Écart du lot 1.1 en cours de reproduction : SUIVI.md, ligne L1-A « en cours ». critical-path.ts et link-timing.ts comptent en jours de travail avec le calendrier ; portfolio/dependencies.ts:75-100 compare des dates brutes sans calendrier (upstream.due > downstream.start). Essais existants : tests/unit/bao3-chemin-critique.test.ts, gantt-liens-*.test.ts, tests/unit/portfolio-dependency-graph.test.ts
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-255, D-256, D-258 (liens typés) ; D-288 lot 1
- **Chantiers** : MANDAT-AUTONOMIE, tranche L1-A (fichiers attribués : link-timing.ts, critical-path.ts, portfolio/dependencies.ts, contracts/api/portfolio.ts, DependenciesTab.tsx)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Déjà traitée par L1-A ; ne rien ouvrir de plus dans ce domaine.
- **Taille** : —
- **Fichiers** : `src/core/portfolio/dependencies.ts`, `src/core/domain/link-timing.ts`

## S07-b — Lire le même écart d'un jalon glissé dans l'onglet Références et dans le rapport ou la communication

- **Source** : Situation 07 · Structure et calendrier (écart au rapport)
- **Point d'entrée** : Onglet Références (BaselinesTab) ; rapport de point, section « Écarts », et communications
- **Existe** : partiel
- **Preuve** : BaselinesTab.tsx:36-47 : écart en jours de travail de l'équipe (workdayGap), conforme au guide 05:196-199. reports/report-values.ts:16 et 29-41 : « (+N jours) » pris de BaselineComparison.days, calculé en jours du calendrier (core/domain/baselines.ts:41 et 75, dayNumber de dates.ts:21-24), et utilisé par backend/modules/reports/service.ts:316-319. Deux semaines du lundi au vendredi donnent « +10 jours de travail » à l'écran et « (+14 jours) » dans le rapport. Essai : tests/unit/bao-7-depuis.test.ts:77-88 (fige la forme en jours du calendrier)
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : D-132 (2) et Q3 (1) (écarts en jours de travail, rappelés dans BaselinesTab.tsx:46) ; BAO-7 (« aucun calcul nouveau »)
- **Chantiers** : BAO-7 et PIL (clos) ; reports/** sans chantier actif ; MANDAT-AUTONOMIE à inscrire
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans reports/service.ts, convertir l'écart avec workdayGap et le calendrier d'équipe (repli en jours du calendrier dit en toutes lettres, comme GAPS_CALENDAR_NOTE). Passer l'unité à baselineGapLines. Ajuster l'essai bao-7-depuis et ajouter un essai qui compare Références et rapport.
- **Taille** : S
- **Fichiers** : `src/core/reports/report-values.ts`, `src/backend/modules/reports/service.ts`, `tests/unit/bao-7-depuis.test.ts`, `tests/integration/mandat-s07-ecarts.test.ts`

## S07-c — Déclarer qu'un site est fermé un jour donné, puis voir le jalon fournisseur qui tombe ce jour-là signalé et recalculé

- **Source** : Situation 07 · Jour de fermeture d'un site
- **Point d'entrée** : Rubrique « Mes jours de travail » et jours de l'équipe (guide 13:259-318)
- **Existe** : partiel
- **Preuve** : contracts/api/workcal.ts:1-20 : calendriers personne → projet porté → équipe → départ (calendarFor), fermetures d'équipe ; public-holidays.ts:8 (fermetures saisies à la main) ; aucun calendrier par site (grep « site » dans workcal.ts et dans les méthodes : aucun résultat). Les rappels disent qu'une échéance tombe un jour non travaillé (guide 04:1612)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-132, D-136, D-142 (calendriers), D-256 (calendrier de la personne en charge), D-177 (calendrier porté)
- **Chantiers** : CAL-JOURS-DE-TRAVAIL (clos) ; workcal.ts lui appartient (contrat)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Si les jours d'équipe ou de projet suffisent : recette seulement (fermeture d'équipe ou calendrier porté, puis jalon au Gantt, rappels et rapport). Si un calendrier par site est exigé : un calendrier nommé par lieu, à concevoir (contrat workcal), taille L.
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-s07-fermeture.spec.ts`
- **Question** : Un « site » (une école, par exemple) doit-il avoir son propre calendrier de fermetures ? Sinon, les fermetures de l'équipe ou le calendrier porté par le projet suffisent-ils ? Un calendrier par site touche le contrat workcal et tous les calculs de jours.

## S07-d — Après le glissement d'un jalon, retrouver la même date au Gantt, sur la feuille de route du portefeuille et dans le rapport, avec la même référence initiale

- **Source** : Situation 07 · Mêmes dates au Gantt, au portefeuille et au rapport
- **Point d'entrée** : Gantt ; Portefeuille, Feuille de route ; Rapports (point d'avancement)
- **Existe** : partiel
- **Preuve** : roadmap.ts:1-12 et 36-40 (même règle planningSpan que la frise, jalons datés, conflits repris de portfolio.overview) ; le rapport fige un cliché des éléments (reports/snapshot.ts) et les écarts à la référence (report-values.ts:29). Aucun essai ne compare les trois vues pour un même jalon (tests/unit/bao17-feuille-de-route.test.ts, tests/e2e/baselines.spec.ts sont séparés)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : UC-16, UC-19, UC-21 ; BAO-17 (D-259)
- **Chantiers** : BAO-17 (clos) ; L1-A (MANDAT-AUTONOMIE) pour les conflits
- **Dépendance de recette** : aucune
- **Tranche minimale** : Un essai d'intégration croisé : un jalon décalé sur un jour non travaillé, puis comparaison de critical-path, portfolio.roadmap, baselines.compare et des valeurs du rapport (après S07-a et S07-b).
- **Taille** : S
- **Fichiers** : `tests/integration/mandat-s07-trois-vues.test.ts`

## S25 — Sans réseau, saisir une fiche de site, une liste à cocher, un temps et une photo avec un numéro d'équipement ; à la reconnexion, traiter les conflits sans doublon et rendre l'avancement visible au chef de projet

- **Source** : Situation 25 · Suivi terrain multisite hors ligne
- **Point d'entrée** : Fiche d'élément (champs du Studio, liste à cocher P3b, pièces jointes de carte), Temps passés, page Synchronisation
- **Existe** : partiel
- **Preuve** : Usage local sans réseau : guide 02:18, guide 04:1124 et 1138, guide 09:22. Listes à cocher (P3b, clos), temps (guide 06 § « Temps passés », l.711), pièce jointe transmise par empreinte entre postes (tests/e2e/fin-a-collaboration.spec.ts ; STATUS.md UC-42). Conflits à deux postes (sync-conflicts.spec.ts ; COLLAB-S1 à S4, deux instances Linux). Aucun type « site » ni « équipement » dans les méthodes fournies (grep) : il faut le configurer dans le Studio. Pas d'application mobile ni de prise de photo intégrée
- **Sortie externe** : appareil photo ou téléphone, puis copie manuelle du fichier sur le PC
- **Nature** : besoin à confirmer
- **Décisions** : D-280, D-281, D-282 (synchronisation et équipe en pause) ; REV-EQ-5 (deux vrais PC à faire) ; UC-42
- **Chantiers** : SD (actif, en pause, détient sync/** et documents/**) ; EQUIPE-DROITS (en pause)
- **Dépendance de recette** : deux PC Windows, un point de synchronisation, une coupure réseau réelle ; un téléphone si le terrain l'exige
- **Tranche minimale** : Sans toucher à SD : un pack de méthode d'exemple « Intervention terrain » (type Site, champ Équipement, liste à cocher, pièce jointe) et un e2e à deux instances qui réutilise fin-a-collaboration : poste B déconnecté, saisie, reconnexion, conflit résolu, avancement visible sur A. Capture par téléphone hors périmètre tant que la question n'est pas tranchée.
- **Taille** : M
- **Fichiers** : `docs/packs/intervention-terrain.pack.json`, `tests/e2e/mandat-s25-terrain.spec.ts`
- **Question** : Sur le terrain, l'équipe utilise-t-elle un PC portable qui porte Project OS (couvert par l'usage local), ou faut-il une saisie depuis un téléphone ou une tablette (application nouvelle, taille XL, sans décision existante) ?

## S32-a — Retrouver depuis la recherche un PV visé à partir d'une phrase qui ne figure que dans le contenu de la pièce, y compris dans une ancienne version, puis ouvrir cette version et son contexte

- **Source** : Situation 32 · Recherche d'une phrase dans une pièce (PV visé)
- **Point d'entrée** : Onglet Documents d'un projet, champ « Rechercher (titre, statut, texte) » (DocumentsTab.tsx:74 et 118) ; la recherche globale Ctrl + K ne cherche pas les documents
- **Existe** : partiel
- **Preuve** : documents/service.ts:4401-4421 : un projet à la fois, contenu de la DERNIÈRE version seulement (« ORDER BY version DESC LIMIT 1 ») : une phrase de V1 visée, modifiée en V2, n'est pas retrouvée. Guide 01 § « Chercher partout » (l.204-207) : documents, pièces jointes et comptes rendus non cherchés ; fiche T10, l.125 « Hors mission : documents, pièces jointes ». Essais : tests/integration/documents.test.ts:320-326 et 406
- **Sortie externe** : aucune (mais il faut ouvrir projet par projet)
- **Nature** : option nouvelle
- **Décisions** : D-111, D-113 et D-122 (T10 : lecture directe sans index, rien n'est gardé) ; UC-27 (versions et recherche)
- **Chantiers** : T10-RECHERCHE-GLOBALE (clos, module search) ; UC27.versions-recherche (FORMATS, clos) ; documents/service.ts est dans la zone de SD (actif, en pause)
- **Dépendance de recette** : aucune pour la personne seule ; espace d'équipe pour les droits (S32-b)
- **Tranche minimale** : Ajouter une famille « Documents » à search.run : lecture directe de document_versions.content_text (toutes les versions) depuis les sources du module search (sans toucher à documents/service.ts). Ligne « Document · version n · visé », ouverture sur la version. Filtre de droits ajouté dans filterResult (même règle que documents.search, access/service.ts:1666-1671). Guide 01 mis à jour.
- **Taille** : M
- **Fichiers** : `src/backend/modules/search/**`, `src/core/contracts/api/search.ts`, `src/backend/modules/access/service.ts (filterResult)`, `src/renderer/features/search/**`, `docs/guide/01-installer-demarrer.md`, `tests/integration/mandat-s32-recherche-pieces.test.ts`
- **Question** : Faut-il aussi chercher dans les pièces jointes des cartes et dans les comptes rendus, ou seulement dans les documents versionnés (PV, livrables) ?

## S32-b — Un invité fait la même recherche et ne voit ni extrait privé, ni titre interdit, même par une notification ou un export

- **Source** : Situation 32 · Accès invité
- **Point d'entrée** : Recherche globale ; onglet Documents ; Rappels et notification de bureau ; exports
- **Existe** : partiel
- **Preuve** : access/service.ts:1666-1671 (documents.search filtré élément par élément) ; tests/integration/t10-recherche-droits.test.ts:116-227 (réponse identique avec ou sans objets illisibles, pas d'indice d'existence) ; guide 01:226-232 (un invité retrouve une réunion par son titre, pas par ses notes) ; notification avec des nombres seulement (guide 04:1622-1623) ; tests/integration/access-exports-l18.test.ts. Aucun essai invité sur documents.search ni sur une recherche de contenu de pièce
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : REV-DR-7 (boucher toutes les fuites), UC08-SIMPLIFIER, D-275 (droits simples, en pause)
- **Chantiers** : EQUIPE-DROITS (actif, en pause, D-282) détient la grille des droits ; T10 (clos)
- **Dépendance de recette** : espace d'équipe avec un compte invité ; deux postes pour la version reçue
- **Tranche minimale** : Essai d'intégration : un invité d'une réunion cherche une phrase d'un PV qu'il ne lit pas, dans documents.search, dans la nouvelle famille de S32-a, dans les rappels et dans un export. Il ne doit obtenir aucun titre ni extrait. À livrer avec S32-a.
- **Taille** : S
- **Fichiers** : `tests/integration/mandat-s32-invite.test.ts`

## S33-a — Au clavier seul, depuis Mon travail, retrouver ses décisions à prendre, l'objet bloquant et l'action suivante, puis agir (erreur, annulation, refus de droit)

- **Source** : Situation 33 · Travail au clavier
- **Point d'entrée** : Mon travail, fiche d'élément, tableau de bord du projet (encarts « blocages » et « prochaine action », method.ts:456-467)
- **Existe** : partiel
- **Preuve** : Clavier prouvé pour le Studio (tests/e2e/sm29-accessibilite.spec.ts:83 et 208), le Kanban et le Gantt (46 e2e utilisent tabUntilFocused ou Tab). Aucun e2e clavier sur Mon travail, sur une décision ou une action. Mon travail n'a pas d'encart « blocages » (cockpit.ts:130-133 calcule blocked, non lu par data.ts:326-335)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : SM-29 (accessibilité du Studio) ; UC-15
- **Chantiers** : STU (clos) pour SM-29 ; ERGO.mon-travail (IDENTITE, clos)
- **Dépendance de recette** : lecteur d'écran réel non disponible sous Linux (sm29-accessibilite.spec.ts:8) ; agent métier pour la recette humaine (S33-c)
- **Tranche minimale** : Un e2e clavier sur Mon travail → décision → fiche → transition refusée par un droit → Échap, avec les aides tabUntilFocused et sm29-releves. Option : encart « Bloqués » qui réutilise cockpit.blocked (même modèle qu'EXT-F-3).
- **Taille** : M
- **Fichiers** : `tests/e2e/mandat-s33-clavier.spec.ts`, `src/renderer/features/my-work/data.ts (si encart Bloqués)`

## S33-b — Utiliser Mon travail, une fiche et les Rappels à 1024×640 et au zoom 200 % sans défilement horizontal ni contrôle hors fenêtre

- **Source** : Situation 33 · Affichage agrandi et petit écran
- **Point d'entrée** : Toute l'application ; les règles d'écran étroit sont dans styles.css:586-753
- **Existe** : partiel
- **Preuve** : tests/e2e/sm29-petit-ecran.spec.ts:101 (trois tailles et zoom 200 %) porte uniquement sur le Studio ; aides fenetre et releveDebordement réutilisables (tests/e2e/helpers/sm29-releves) ; LOT_UI_INTUITIF R14 (taille et zoom, non joué)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : SM-29
- **Chantiers** : aucun actif sur ces écrans
- **Dépendance de recette** : Windows à mise à l'échelle 125 et 150 % à qualifier
- **Tranche minimale** : Étendre la vérification de débordement de sm29 à Mon travail, à la fiche d'élément, au panneau Rappels et à la recherche globale, aux trois tailles et au zoom 200 %.
- **Taille** : S
- **Fichiers** : `tests/e2e/mandat-s33-petit-ecran.spec.ts`

## S33-c — Un nouvel agent reprend le dossier et teste erreurs, annulation et droits depuis l'interface, observé

- **Source** : Situation 33 · Essai avec un agent métier
- **Point d'entrée** : aucun (recette humaine)
- **Existe** : non
- **Preuve** : Aucun compte rendu de test avec une personne réelle (LOT_UI_INTUITIF_2026-10-11.md:33 et 328) ; docs/VERIFICATION_DEUX_PC.md:3 « rien n'y a encore été joué par une personne »
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-288 ; CLAUDE.md (pas de validation humaine faite par l'agent)
- **Chantiers** : MANDAT-AUTONOMIE
- **Dépendance de recette** : agent métier réel ; poste Windows ; compte à droits limités
- **Tranche minimale** : Ajouter au protocole EXT-F-4a un parcours « reprise du dossier par un nouvel agent » (clavier, zoom, petit écran) avec sa grille ; inscrire le résultat comme « à qualifier ».
- **Taille** : S
- **Fichiers** : `docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md`

## S34-a — Résoudre le conflit entre deux modifications faites hors ligne sur deux postes

- **Source** : Situation 34 · Deux postes modifient une fiche hors ligne
- **Point d'entrée** : Page Synchronisation, cartes de conflit (ConflictsSection.tsx)
- **Existe** : partiel
- **Preuve** : tests/e2e/sync-conflicts.spec.ts ; COLLAB-S1 à S4 prouvés sur deux instances Electron et un point séparé (STATUS.md, ligne UC-42, « sh tests/qualite/avec-trousseau.sh equipe-deux-instances ») ; guide 04:1108 (même lien posé sur deux postes) ; guide 13:383-390 « non disponible de bout en bout » ; VERIFICATION_DEUX_PC.md non joué
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-47, D-48 (conflits), REV-EQ-5 (b) (deux vrais PC reportés), D-280 à D-282 (synchronisation en pause)
- **Chantiers** : SD (actif, en pause) ; EQUIPE-DROITS (en pause)
- **Dépendance de recette** : deux PC Windows, un vrai réseau, un point de synchronisation
- **Tranche minimale** : Pas de code : jouer VERIFICATION_DEUX_PC.md (étapes de conflit) sur deux PC dès que SD reprend ; jusque-là, état « à qualifier ».
- **Taille** : —
- **Fichiers** : `docs/VERIFICATION_DEUX_PC.md`

## S34-b — Voir l'état de chaque pièce (reçue, en attente, introuvable) et reprendre les transferts quand le partage revient

- **Source** : Situation 34 · Partage de fichiers indisponible
- **Point d'entrée** : Page Synchronisation, carte « Fichiers » ; réglage du dossier partagé de l'entreprise
- **Existe** : partiel
- **Preuve** : D233-RECEPTION-SIGNAL (registre l.347 : signal à l'écran et carte « Fichiers ») ; P4C, P4E, P4F (dossier partagé, poste neuf, réalignement) ; tests/integration/backup-dossier-documents.test.ts ; fin-a-collaboration.spec.ts (carte « Fichiers » des deux côtés). Correctif SD-CONTENUS-EMPREINTE intégré, non publié (D-282)
- **Sortie externe** : explorateur de fichiers pour rétablir le partage réseau
- **Nature** : déjà couvert
- **Décisions** : D-226 point 13, D-233, D-282
- **Chantiers** : SD (actif, en pause) détient sync/** et documents/**
- **Dépendance de recette** : partage réseau réel coupé puis rétabli ; deux postes
- **Tranche minimale** : Scénario de panne ajouté à VERIFICATION_DEUX_PC.md (partage coupé, puis rétabli) ; aucun code avant la reprise de SD.
- **Taille** : S
- **Fichiers** : `docs/VERIFICATION_DEUX_PC.md`

## S34-c — Restaurer sur un poste vierge, ouvrir les documents et vérifier les droits après reprise

- **Source** : Situation 34 · Restauration sur poste vierge et contrôle des droits
- **Point d'entrée** : Accueil, « Restaurer une sauvegarde… » (RestoreBackupDialog.tsx)
- **Existe** : partiel
- **Preuve** : Guide 02 § « Restaurer » (l.147-163) ; tests/e2e/w3-4-a-sauvegarde-restauration.spec.ts, w3-4-a2-restauration-refus.spec.ts ; tests/integration/backup-restore-*.test.ts ; contracts/api/backup.ts:206 (documents du dossier partagé absents de l'archive)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-283 (sauvegarde programmée) ; Extension B du mandat
- **Chantiers** : SAV-FINALISATION (actif) ; traité au domaine Extension B
- **Dépendance de recette** : poste vierge Windows ; partage disponible puis indisponible
- **Tranche minimale** : Renvoyer à l'entrée Extension B (diagnostic restaurable, dépendant du partage, manquant) ; ajouter seulement l'ouverture d'un document et le contrôle d'un compte limité après restauration.
- **Taille** : —
- **Fichiers** : `src/renderer/features/backup/RestoreBackupDialog.tsx`

## S35-a — Voir de quand date l'état d'un ticket, d'une facture ou d'une signature repris d'un système de référence, et si la dernière lecture a échoué

- **Source** : Situation 35 · Fraîcheur d'une donnée externe
- **Point d'entrée** : Connecteurs du projet, fiche de connexion
- **Existe** : partiel
- **Preuve** : contracts/api/connectors.ts:482-490 (ConnectorLastSync : at, outcome, error) et l.528-529 (lastSync, lastAppliedAt) ; provenance de l'élément (entities.ts:368-370, kind import ou connector). La fraîcheur n'est pas rappelée sur la fiche ni sur les vues qui affichent la valeur reprise
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : UC-39 (conflit, erreur et reprise visibles), D-39, D-43
- **Chantiers** : CF-FINALISATION (actif ; E7-1 en pause) détient connectors/**
- **Dépendance de recette** : aucune avec le service simulé ; outil réel à qualifier
- **Tranche minimale** : Sur la fiche d'un élément de provenance « connector », une ligne « Repris de … le … (dernière lecture : réussie ou en échec) » lue de connectors.get. Rien n'est écrit.
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/ItemEditor.tsx`, `tests/unit-web/mandat-s35-fraicheur.test.ts`

## S35-b — Après une panne, rejouer la reprise et rapprocher les identifiants externes sans créer deux fois le même élément

- **Source** : Situation 35 · Rapprocher et rejouer sans doublon
- **Point d'entrée** : Connecteurs : Analyser, Appliquer, « Réinitialiser la comparaison » ; import par fichier
- **Existe** : partiel
- **Preuve** : Clé externe dans la provenance (entities.ts:368, CONN-S1b, CONN-S1a3) ; connectors.rekeyLinks (connectors.ts:359) ; empreinte de consentement sur les envois (connectors.ts:328, 395, 454, 458) ; « pas de doublon » pour les invitations (l.924) ; tests/e2e/connectors-rapprochement.spec.ts, connectors-reinitialiser-comparaison.spec.ts, tests/integration/sync-source-rejeu.test.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-39, D-43, D-284 (GLPI lecture et import), D-285
- **Chantiers** : CF-FINALISATION (actif)
- **Dépendance de recette** : panne simulée ; outil réel (GLPI, messagerie) à qualifier
- **Tranche minimale** : Essai d'intégration de panne : coupure au milieu d'un Appliquer, rejeu, puis vérification qu'il n'y a qu'un seul élément par clé externe. Pas de code si l'essai passe.
- **Taille** : S
- **Fichiers** : `tests/integration/mandat-s35-rejeu.test.ts`

## S35-c — Lire si l'échec vient d'un refus externe, d'une action à faire par l'utilisateur, d'un service indisponible ou d'un défaut interne, et savoir si c'est temporaire

- **Source** : Situation 35 · Traiter le rejet, diagnostic classé
- **Point d'entrée** : Connecteurs, « Tester la connexion » et historique des synchronisations
- **Existe** : partiel
- **Preuve** : contracts/api/connectors.ts:718-723 ConnectorRemoteTest { ok, steps, error: string } et ConnectorLastSync.error : texte libre, sans catégorie ni caractère temporaire ou durable
- **Sortie externe** : portail de l'outil pour corriger la cause
- **Nature** : option nouvelle
- **Décisions** : Mandat P2 (« séparer refus externe, action utilisateur requise, service indisponible et défaut interne »)
- **Chantiers** : CF-FINALISATION (actif) détient le contrat connectors.ts
- **Dépendance de recette** : serveur simulé pour chaque catégorie
- **Tranche minimale** : Champ additif facultatif `cause` ('refused' | 'user_action' | 'unavailable' | 'internal') et `transient` sur ConnectorRemoteTest et ConnectorLastSync, rempli aux points d'erreur existants (codes HTTP 4xx/401/5xx/délai) et affiché en mots. Contrat modifié par son responsable (CF-FIN) ou par la coordination.
- **Taille** : M
- **Fichiers** : `src/core/contracts/api/connectors.ts`, `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**`

## S35-d — Suivre depuis Project OS l'état d'un ticket GLPI, d'une facture et d'une signature électronique, sans aller agir dans le portail

- **Source** : Situation 35 · Ticket, facture ou signature dans le système de référence
- **Point d'entrée** : Connecteurs (GLPI : lecture et import, en cours) ; Marchés et achats ; Documents (visa interne)
- **Existe** : partiel
- **Preuve** : GLPI : D-284 et D-285, branches origin/claude/cf-fin-e7-0 et cf-fin-t7 ; E7-1 en pause (MANDAT-AUTONOMIE.md, « chantiers mis en pause sans livraison ») ; aucun connecteur de finances ni de parapheur (grep yousign, docusign, parapheur : seule une mention au guide 08:214) ; budget par fichier (P4a, clos) ; guide 12 : connecteurs « simulé seulement »
- **Sortie externe** : portail GLPI, logiciel de finances, plateforme de signature
- **Nature** : besoin à confirmer
- **Décisions** : D-284 (GLPI lecture automatique et import), D-285 (connexion par la page GLPI), D-287 (finir les connecteurs avant l'essai Windows)
- **Chantiers** : CF-FINALISATION (actif ; E7-1 en pause)
- **Dépendance de recette** : comptes réels GLPI, finances et signature ; réseau d'entreprise
- **Tranche minimale** : Reprendre E7-1 (GLPI) quand CF-FIN reprend. Pour les finances et la signature : inventaire des outils réellement employés, puis comparaison réalisation native, composant, intégration (mandat, P2) avant tout code.
- **Taille** : L
- **Fichiers** : `src/core/connectors/descriptors/**`, `docs/conception/glpi-lecture-2026-12-05.md`
- **Question** : Quels logiciels de finances (factures) et de signature électronique sont réellement employés ? Sans réponse, ces deux sorties restent des écarts mesurés, sans connecteur.

## S36-a — Exporter puis relire le dossier complet d'un projet : données, documents avec toutes leurs versions, visas, preuves et historique

- **Source** : Situation 36 · Export du dossier complet
- **Point d'entrée** : Sauvegarde et restauration (Exporter les données) ; Partage de projet (Exporter un projet dans un fichier)
- **Existe** : partiel
- **Preuve** : backup/export.ts:42 : l'export JSON ne contient que l'inventaire des fichiers (chemin, taille, SHA-256), pas leur contenu ; guide 16:241 : le .posprojet ne contient ni documents ni pièces jointes, et il est interdit en espace d'équipe (l.244) ; le .posbackup est complet mais chiffré et porte sur tout l'espace (guide 02:164-170)
- **Sortie externe** : aucune (mais aucun paquet relisible par un tiers)
- **Nature** : option nouvelle
- **Décisions** : REV-DE-2 (export au choix : chiffré ou en clair), EC-61 bis (anonymisation), D-136 (copie rendue) ; UC-03, UC-22
- **Chantiers** : SAV-FINALISATION (actif) détient backup/** ; documents/** dans la zone de SD (en pause)
- **Dépendance de recette** : aucune ; relecture du paquet sur un second poste
- **Tranche minimale** : « Exporter le dossier du projet » : archive ZIP (stream-zip.ts) avec le JSON du projet (sous-ensemble de l'export), chaque version de document avec son fichier et ses visas, le journal du projet, et un index lisible. Chiffrement au choix comme backup.exportData. Lecture des fichiers par chemin géré, sans modifier documents/service.ts.
- **Taille** : L
- **Fichiers** : `src/backend/modules/backup/export.ts`, `src/backend/modules/backup/stream-zip.ts`, `src/core/contracts/api/backup.ts`, `src/renderer/features/backup/**`, `tests/integration/mandat-s36-dossier.test.ts`
- **Question** : L'export du dossier d'un projet doit-il être chiffré par défaut, comme l'export de l'espace (REV-DE-2), ou en clair pour être remis à un destinataire ?

## S36-b — Après le changement de méthode ou le remplacement d'un fournisseur, rejouer le parcours et retrouver les mêmes preuves

- **Source** : Situation 36 · Remplacement de méthode ou de prestataire d'intégration
- **Point d'entrée** : Studio et panneau de migration (MigrationPanel.tsx) ; Fournisseurs (guide 12 § « Fournisseurs »)
- **Existe** : partiel
- **Preuve** : Migration de méthode V1 → V2 (lot 3 du mandat, tests/e2e/sm26-changement-version.spec.ts) ; UC-40 (fournisseur remplaçable par un contrat stable) ; profils et connecteurs multiples (CONN-S1a à S3c). Aucun essai « moteur de remplacement » de bout en bout
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : UC-40, D-39, D-43
- **Chantiers** : STU (clos) ; CF-FINALISATION (actif)
- **Dépendance de recette** : deux fournisseurs réels pour la même fonction
- **Tranche minimale** : Scénario de recette : même import depuis deux profils d'outil (par exemple Redmine puis OpenProject simulés), puis comparaison des éléments et des provenances ; migration d'un projet vers V2 (lot 3).
- **Taille** : S
- **Fichiers** : `tests/integration/mandat-s36-remplacement.test.ts`

## CH-RA — Depuis un risque, créer ou relier son action de traitement et voir dans le RAID quelles actions traitent quel risque

- **Source** : Conditions transverses · chaîne risque → action
- **Point d'entrée** : Onglet RAID ; onglet Risques ; fiche du risque
- **Existe** : partiel
- **Preuve** : RAID affiche les sections sans relation risque–action (guide 06:35-50 ; raid-data.ts n'utilise que le lien decided_in, l.82-87). Un champ « Référence à un élément » est configurable dans le Studio (method.ts:57, CORR-UC07-REFERENCE), et les liens relates et produced_by sont lus par la traçabilité (quality/traceability.ts:58), mais aucun geste « Créer une action pour ce risque » n'existe (grep). Essais : tests/e2e/raid.spec.ts, risks.spec.ts
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : BAO-11 (RAID), UC-17
- **Chantiers** : BAO-11 (clos) ; raid/** sans chantier actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans la fiche d'un risque et dans le RAID : « Créer une action de traitement », qui crée une action reliée par le lien relates (links.create, règle existante). Colonne « Actions liées » dans la section Risques. Essai e2e et Journal.
- **Taille** : M
- **Fichiers** : `src/renderer/features/raid/RaidTab.tsx`, `src/renderer/features/raid/raid-data.ts`, `src/core/raid/overview.ts`, `tests/e2e/mandat-ch-risque-action.spec.ts`

## CH-TR — Depuis une exécution en échec ou une anomalie, ouvrir une réserve reliée à la campagne et la suivre jusqu'à sa levée

- **Source** : Conditions transverses · chaîne test → réserve
- **Point d'entrée** : Onglet Recette (RecetteTab.tsx) et matrice de traçabilité (TraceabilityMatrix.tsx)
- **Existe** : partiel
- **Preuve** : Guide 05:217-227 (réserves ouvertes, bloquantes, levées, origine campagne ; matrice avec réserves reliées) ; quality/config.ts:57 (champ reference réserve → campagne) ; RecetteTab.tsx:41 (« une réserve se lève dans sa fiche ») ; tests/e2e/bao14-recette.spec.ts. Il n'y a pas de bouton qui crée une réserve préremplie depuis l'exécution : la création reste manuelle, et la campagne et le cas de test sont ressaisis
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : BAO-14 (D-274), UC-25
- **Chantiers** : BAO-14 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Bouton « Ouvrir une réserve » sur une exécution en échec : crée la réserve avec campaignField renseigné et un lien relates vers l'exécution, sous le droit items.create déjà lu (decisionFor).
- **Taille** : S
- **Fichiers** : `src/renderer/features/quality/RecetteTab.tsx`, `tests/e2e/mandat-ch-test-reserve.spec.ts`

## CH-RD — Relier une réserve à la décision (de jalon ou de Go) qu'elle conditionne, et empêcher une décision favorable tant qu'une réserve bloquante reste ouverte si la méthode l'exige

- **Source** : Conditions transverses · chaîne réserve → décision
- **Point d'entrée** : Onglet Étapes et jalons (décision « validé avec réserves ») ; onglet Recette, « Réserves des décisions de jalon »
- **Existe** : partiel
- **Preuve** : RecetteTab.tsx:205-212 : les réserves écrites dans une décision de jalon sont citées en texte, et l'écran dit « créez une réserve » (ressaisie) ; guide 05:223-224 ; fiche BAO-14 l.221 (« sans les transformer, question 1 »). Un blocage est possible par configuration : PhaseCheck all_items ou min_items (method.ts:366-382) ; phases.ts:223-225 (validé avec réserves satisfait le passage)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : BAO-14 question 1 (réserves de jalon gardées en texte, D-274) ; UC-20 ; Extension A du mandat (décideur obligatoire)
- **Chantiers** : BAO-14 (clos) ; phases (Extension A du mandat, autre domaine)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans la fenêtre de décision « validé avec réserves » : case facultative « Créer une réserve par ligne », qui crée des éléments réserve liés (relates) à la décision. Le texte reste tel quel, ce qui respecte la question 1. Exemple de contrôle all_items « aucune réserve bloquante ouverte » dans le pack DSI.
- **Taille** : M
- **Fichiers** : `src/renderer/features/projects/PhasesTab.tsx`, `src/backend/modules/core/phases.ts`, `tests/e2e/mandat-ch-reserve-decision.spec.ts`
- **Question** : Les réserves écrites lors d'une décision de jalon « validé avec réserves » doivent-elles devenir, au choix de la personne, des réserves suivies (éléments liés à la décision) ? Cela revient sur la question 1 de BAO-14, qui les garde en texte.

## OUT-1 — Continuer d'utiliser risques, RACI, achats, sprints, changements et recette sans régression pendant le mandat

- **Source** : Conditions transverses · outils à préserver
- **Point d'entrée** : Onglets Risques, RAID, Parties prenantes (RACI), Marchés et achats, Sprints, Changements, Recette
- **Existe** : oui
- **Preuve** : Écrans : features/risks, raid, stakeholders/RaciMatrix.tsx, procurement/ProcurementTab.tsx, agile/SprintsTab.tsx, changes/ChangesTab.tsx, quality/RecetteTab.tsx. E2E : risks.spec.ts, raid*.spec.ts, bao12-raci.spec.ts, bao10-marches.spec.ts, bao19-sprints.spec.ts, changements*.spec.ts, bao14-recette.spec.ts, sm30-recette-principale.spec.ts
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-288 (« préserve les outils actuels »)
- **Chantiers** : tous clos
- **Dépendance de recette** : aucune
- **Tranche minimale** : Ajouter ces fichiers e2e à la liste de non-régression de chaque tranche du mandat (SUIVI.md).
- **Taille** : —
- **Fichiers** : `docs/chantiers/mandat-autonomie/SUIVI.md`

## OUT-2 — Quand la méthode prévoit un atelier, disposer du sondage et du tableau blanc dans la réunion d'atelier sans les recréer

- **Source** : Conditions transverses · sondages et tableau blanc pour les ateliers prévus par la méthode
- **Point d'entrée** : Réunion, panneau des sondages (MeetingSurveysPanel.tsx) ; onglet Schémas, tableau blanc (WhiteboardEditor.tsx)
- **Existe** : partiel
- **Preuve** : Sondages dans les réunions et tableau blanc livrés (D-272, D-273 ; e2e sondages-reunion.spec.ts, tableau-blanc-5-parcours.spec.ts). La méthode ne peut pas déclarer qu'un type de réunion « atelier » appelle un sondage ou un tableau blanc (aucune clé survey ni whiteboard dans contracts/method.ts)
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-272, D-273
- **Chantiers** : TABLEAU-BLANC et SONDAGES-REUNIONS (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Si confirmé : dans les éléments de départ du Studio (starter-items), une réunion « atelier » qui pré-crée un sondage modèle et un tableau blanc vide, reliés. Sinon : recette qui montre l'usage manuel depuis la réunion.
- **Taille** : M
- **Fichiers** : `src/core/studio/starter-items.ts`, `tests/e2e/mandat-out-atelier.spec.ts`
- **Question** : La méthode doit-elle pouvoir prévoir un atelier qui prépare d'office un sondage et un tableau blanc, ou suffit-il de les ouvrir depuis la réunion comme aujourd'hui ?

