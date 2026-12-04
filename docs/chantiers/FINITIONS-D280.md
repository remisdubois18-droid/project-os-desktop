# FINITIONS-D280 — Finitions des chantiers de la boîte à outils, de l'écran et des nettoyages, avant les droits et la synchronisation

- Chantier inscrit le 2026-12-04 par la coordination, sur la **priorité du propriétaire D-280** (« Finalise ces points la en premier » :
  boîte à outils du chef de projet, écran et confort, petits nettoyages, avant « droits et équipe » et la synchronisation). Relevé
  de l'état de 35 chantiers (quatre lectures en parallèle, niveau 2) : tous les chantiers de ces points sont livrés et publiés sur
  la branche officielle ; il reste des **finitions**, réparties ici en quatre tranches qui ne touchent pas les mêmes fichiers.
  Consigne relue au moment A (niveau 1, Opus 5.5 : F1, F2, F4 « prêtes avec corrections », F3 « à reprendre » ; vingt corrections
  reprises mot pour mot ; F3 relue une seconde fois avant son lancement : « prête avec corrections », trois reprises) ; passages CH-300 à CH-303. *(Orchestrateur, moment A, D-280.)*
- **Hors de ce chantier** (zones en pause par D-280, portés à leur titulaire) : masquage de `parentId` en équipe (BAO-2 demande 2,
  fuite possible → EQUIPE-DROITS, S3a) ; message « poste ancien » de `items.setParent` et des `links.*` (BAO-2 demande 3,
  GANTT-LIENS demande 4 → SD) ; déplacements croisés sans conflit (BAO-2 demande 13 → SD) ; lecteur de recherche des `.posschema`
  (SCHEMAS DS-4 → SD) ; `equivalentTo` des écritures de schémas (SCHEMAS DS-1 → catalogue, EQUIPE-DROITS) ; motif des visas au
  dossier de récupération (BAO-21 D9 → SD) ; adresses en clair dans le résumé d'un envoi au Journal (BAO-9 D7 → CF, décision) ; nom de la pièce jointe dans la liste des envois
  (BAO-9-D11 : change le contrat `MailSendTrace`, une migration et l'export anonymisé → CF) ; second axe du modèle commun de graphique
  pour les nombres du Pareto (titulaire de `src/renderer/components/chart/**`) ;
  recette Windows (consentement du propriétaire requis, payante). *(Orchestrateur, moment A, D-280.)*
- **Règles communes aux quatre tranches** : branche propre, partie de `claude/orch-sauvegarde` (tête du lancement) ; contrôle des
  chevauchements au début et à la fin (`node scripts/controle/check-overlaps.mjs --statique --chantier FINITIONS-D280`) ; relever
  sur la tête chaque fichier et chaque ligne cités par les fiches d'origine et écrire au journal ce qui a bougé ; un vitest à la
  fois ; e2e seulement par `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` ;
  `npm run typecheck`, `npm run lint:boundaries` ; aucune exécution GitHub, rien sous `.github/`, aucun contrat, aucun fichier de
  `src/core/access/**` ni `src/backend/modules/access/**` ni `src/backend/modules/sync/**` ; jamais une seconde implémentation
  d'une aide commune (CH-12) ; un choix qui se voit à l'écran et que la fiche d'origine ne tranche pas : proposition au journal,
  au plus prudent, jamais une décision métier ; annonce P-6 au journal pour chaque fichier d'un autre chantier touché, nommément à SEC (`acces-fuites-balayage-complet.test.ts`,
  F3) et à PIL et UC19.jalons-references (`BaselinesTab.tsx`, F4). Guide 04 : F2 écrit seulement « ### Le Gantt », F3 seulement
  l. ~574 et ~912 ; guide 07 : F1 l. ~32 et ~41-42, F3 l. ~56-81. Journal sous
  le titre de la tranche seulement. Rapport : UC, fichiers, commandes et sorties réelles, mutations, limites, demandes.
  *(Orchestrateur, moment A, D-280.)*

## Fichiers attribués

- **F1** : `src/renderer/features/finance/EarnedValueSection.tsx`, `src/renderer/features/finance/BudgetTab.tsx` (si la section
  l'exige), `src/renderer/features/analyses/pareto-chart.ts`, `src/renderer/features/analyses/ParetoContent.tsx` (si nécessaire),
  essais `tests/unit-web/bao24-*`, `tests/unit-web/bao22-*`, `tests/e2e/bao24-valeur-acquise.spec.ts`, `tests/e2e/bao22-*` (attentes
  du graphique seulement), `docs/guide/06-risques-budget.md` (paragraphes « Valeur acquise », « Pareto », « Raccord au budget »,
  l. ~236), `docs/guide/07-portefeuille.md` (l. ~32 et ~41-42 seulement ; le paragraphe de l'export, l. ~56-81, est à F3),
  `docs/guide/03-methodes-studio.md` (l. ~171).
- **F2** : `src/renderer/features/projects/gantt/**`, `src/core/domain/successor-shift.ts` (export de `shifted` seulement),
  `src/core/changes/report-plan.ts`, `src/renderer/features/changes/report.ts`, `src/renderer/features/changes/ReportSection.tsx`
  (appel des aides communes seulement), essais `tests/unit-web/gantt-*`, `tests/unit/gantt-*`, `tests/e2e/gantt-*` (nouveaux ou
  attentes), `tests/unit-web/bao3-bascule-gantt.test.ts`, `tests/e2e/bao3-gantt.spec.ts` (rejeu ; attentes seulement si un projet à
  sous-tâches y figure, dit au journal), `docs/guide/04-projets-vues.md` (« ### Le Gantt » seulement).
- **F3** : `src/renderer/features/projects/views/card-copy-run.ts`, `src/renderer/features/projects/status-repeat/status-repeat-run.ts`,
  `src/renderer/features/projects/status-repeat/status-repeat-messages.ts`,
  `src/renderer/features/projects/status-repeat/status-repeat-screen.ts` (l. 63, appel de `statusCreated`, seulement),
  `tests/unit/bao18-relance1-guide.test.ts`,
  `tests/unit-web/bao18-relance1-ecrans.test.ts` (BAO-18-D4) ; `src/backend/modules/search/service.ts`,
  `src/renderer/features/projects/views/kanban-filter.ts`, `tests/integration/editeur-voyage.test.ts` (EDITEUR-D4) ;
  `src/core/documents/portfolio-print.ts`, `src/backend/modules/documents/bao16-portfolio.ts`,
  `tests/integration/bao-16-portefeuille.test.ts` (attentes de position des colonnes seulement),
  `tests/unit/bao-16-portefeuille-document.test.ts` (attentes de position des colonnes de « Détails par projet » seulement, l. 37-43
  et 67 ; annonce P-6) (BAO-7-D16) ;
  `src/renderer/features/connectors/microsoft/shared.ts`, `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`,
  `src/core/connectors/send-choice.ts` (BAO-9-D2) ; `tests/integration/acces-fuites-balayage-complet.test.ts` (BAO-17 DEM 1 et 3) ;
  `src/core/domain/archive-paths.ts`, `tests/unit/archive-paths.test.ts`, `tests/integration/bao-16-nettoyage-d.test.ts`
  (BAO-16-D13) ; `docs/guide/04-projets-vues.md` (l. ~574 et ~912 seulement) ; `docs/guide/07-portefeuille.md` (paragraphe de
  l'export, l. ~56-81, avec le recalage de « pas encore intégré » l. ~64-66) ; leurs essais nouveaux.
- **F4** : `src/renderer/features/projects/BaselinesTab.tsx` (BAO-15-D1), `src/core/portfolio/workload.ts` (BAO-26, copie de
  `isOverload`), `src/core/studio/module-blocks.ts` et `src/core/stakeholders/recommended.ts` (BAO-12-D1), leurs essais.
- Toutes : `docs/chantiers/FINITIONS-D280.md`, sous le journal de la tranche seulement.

## Attendu

### F1 — Graphiques : courbe en S de la valeur acquise et Pareto en courbe *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran et graphiques, sans droit ni synchronisation. Branche
  `claude/finitions-f1-graphiques`. **UC** : UC-16, UC-19 (aucun UC clos). Passage **CH-300**.
- **Point 1, BAO-24 étape 3** (fiche `docs/chantiers/BAO-24-*.md` l. ~22, ~56 et ~219) : dans la section « Valeur acquise » de
  l'onglet Budget, la **courbe en S** (valeur prévue, valeur acquise, coût réel, cumulés par période) **remplace** le graphique en
  barres cumulées ; le tableau par période reste. Forme `shape: 'line'` du modèle commun de graphique (BAO-19 étape 3, déjà
  intégrée) : **ne pas toucher** `src/renderer/components/chart/**` (CH-151) ; s'il manque quelque chose au modèle, s'arrêter et le
  demander. Mêmes données, mêmes tons, mêmes mots que la section ; impression et export inchangés sauf si la fiche BAO-24 le
  demande. Preuve : `unit-web` (rouge d'abord) et l'e2e `bao24-valeur-acquise.spec.ts` (copie d'écran `bao24-02` refaite, demande
  2a-R3-D1), mode sombre compris.
- **Point 2, BAO-22-D6** (fiche BAO-22 l. ~432-435) : dans `pareto-chart.ts` seulement, la **part cumulée en courbe**
  (`shape: 'line'`) et la part en barres, unité pour cent, repère à 80 % gardé ; tableau inchangé. Les nombres en barres avec
  l'unité « quantité » demandent un second axe que le modèle commun n'a pas (`ChartModel.unit` unique) : non faits, demande au
  journal ; `src/renderer/components/chart/**` n'est pas touché (CH-151). Preuve : `unit-web` et l'e2e de l'onglet Analyses s'il
  montre le graphique.
- **Guide** : les deux paragraphes du guide 06 disent la courbe ; aucune phrase « à venir ». **Recalages de guide** (sans code ;
  restes de chantiers clos) : guide 06 l. ~1004 « Raccord au budget (à venir) » (BAO-10 et BAO-8 4c-3 l'ont livré : décompte, écart
  par ligne, part payée à l'écran et à l'export) ; guide 06 l. ~236 (« livré sur la branche `claude/equipe-droits-2`, pas encore
  intégré » : intégré) et l. ~1149 (« le graphique de Pareto montre la part cumulée en barres, sans courbe ») ; guide 07 l. ~32 et
  ~41-42 ; guide 03 l. ~171 (versions 2.2.0 et 1.2.0 de la bibliothèque, mots « Montant commandé » et « Montant payé », lot D-271 de
  METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS). Chaque phrase dit ce que fait le produit d'aujourd'hui, vérifié à l'écran ou dans le
  code (fichier et ligne au journal).

### F2 — Gantt en arbre (sous-tâches) *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran du planning, sans droit ni synchronisation. Branche
  `claude/finitions-f2-gantt-arbre`. **UC** : UC-16 (planning), UC-19. Passage **CH-301**.
- **Point 1, BAO-2 demande 6** (fiche `docs/chantiers/BAO-2-*.md` l. ~87, ~362, ~399, ~472-474 : « le Gantt en arbre devra
  choisir ») : le Gantt montre l'arbre des sous-tâches : chaque parent avec ses enfants en retrait, une barre de parent **calculée**
  à partir de ses enfants (réemployer l'aide des cumuls de BAO-2, `wbs-rollup`, jamais une seconde), un bouton pour plier et
  déplier un parent (état en mémoire de l'écran, rien d'enregistré). Une barre de parent **ne se déplace pas** et ne se
  redimensionne pas (elle suit ses enfants) ; un lien vers un parent reste comme aujourd'hui ; les successeurs repoussés
  (GANTT-LIENS) ne changent pas. Ces règles appliquent la proposition de la question 2 de BAO-2 (dates d'un parent calculées et
  montrées, jamais écrites), encore ouverte chez le propriétaire : le guide le dit comme proposition. Chemin critique : calcul
  inchangé (`src/core/domain/critical-path.ts` non touché) ; la proposition « seules les feuilles » (fiche BAO-2 l. 473-474) reste au
  propriétaire, au journal. Clavier : aucun nouveau raccourci ; Alt + Maj + flèches garde « allonger » ; ni abaisser ni remonter
  dans le Gantt (seulement dans la vue Arbre) ; plier et déplier par le bouton, atteignable au clavier (Tab, puis Entrée ou
  Espace), avec `aria-expanded`. Une barre de parent dont les dates propres ne couvrent pas ses enfants porte la mention de
  `wbs-rollup` (`ownOutside`). Un parent successeur d'un lien voit ses dates propres repoussées comme aujourd'hui, mais sa barre
  affichée reste celle des enfants : à dire au guide. Un projet sans sous-tâche s'affiche **exactement** comme aujourd'hui (essai).
- **Point 2, BAO-15 demande 5** (fiche BAO-15 l. 414-421 ; la demande 1 est à F4) : exporter `shifted` de
  `src/core/domain/successor-shift.ts` et le faire appeler par `src/core/changes/report-plan.ts` (`pushed`, l. 77) ; extraire dans
  `gantt-shift.ts` la boucle d'écriture des décalages et la phrase « Jours comptés » et les faire appeler par
  `src/renderer/features/changes/report.ts` (`reportWrites`) et `src/renderer/features/changes/ReportSection.tsx` (`buildPreview`) ;
  **aucun changement de comportement** (essais existants verts sans retouche, dont `tests/unit/changements-report-planning.test.ts`,
  `tests/integration/changements-report-planning.test.ts`, `tests/unit-web/changements-report.test.ts`).
- Preuve : `unit-web` (arbre, pli, barre calculée, projet sans sous-tâche identique), un e2e nouveau du Gantt en arbre sur le produit
  construit (copie d'écran claire et sombre), rejeu des e2e du Gantt existants.

### F3 — Petits compléments *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : compléments sans règle de droits ni contrat ni migration (BAO-9-D11 retirée) ;
  l'essai des fuites ne reçoit que deux lignes, sans aucune limite connue ajoutée. Branche `claude/finitions-f3-complements`.
  **UC** : UC-16, UC-17, UC-18, UC-24, UC-37. Passage **CH-302**. Un commit par point ; chaque point a son essai rouge d'abord quand
  c'est possible. BAO-9-D11 n'est pas dans ce chantier : elle change le contrat `MailSendTrace` (`src/core/contracts/api/connectors.ts`,
  dont dépend `M365SendTrace`), ajoute une migration et touche l'export anonymisé ; portée à CF avec D4, D5, D7.
  1. **BAO-18-D4** : l'action suivante d'une action à statuts reprend le `parentId` de l'action terminée, par une option de
     `runCardCopy` (`card-copy-run.ts`) passée **seulement** par `src/renderer/features/projects/status-repeat/status-repeat-run.ts` ;
     la copie Kanban (`use-card-copy.ts`) et la répétition par date (`automation-due.ts`) ne changent pas ; un parent supprimé ou
     refusé (`items.create` refusé en `VALIDATION` sur `parentId`, `checkParent` de `src/backend/modules/core/items.ts`
     l. 507-525) : un seul second `items.create` sans `parentId`, l'action est créée à la racine ; `CopyResult` le dit par un champ
     nouveau, et `statusCreated` (`status-repeat-messages.ts` l. 30) le dit dans le message, appelé avec ce champ par
     `src/renderer/features/projects/status-repeat/status-repeat-screen.ts` (l. 63 seulement) ; tout autre refus de `items.create`
     reste un échec, sans repli ; l'étape reprise reste celle d'aujourd'hui (question ouverte de la
     fiche, l. 290 : proposition au journal, rien changé). Textes à corriger : `STATUS_HELP` (`status-repeat-messages.ts` l. 9),
     guide 04 l. ~912, essais `tests/unit/bao18-relance1-guide.test.ts` l. 15 et `tests/unit-web/bao18-relance1-ecrans.test.ts`
     l. 49 (attente « élément parent » inversée).
  2. **EDITEUR-D4** : `src/backend/modules/search/service.ts` (l. ~209, rôle `description` d'une carte seulement ; nom, code et
     description d'un projet inchangés) et `src/renderer/features/projects/views/kanban-filter.ts` (`descriptionOf`, l. ~104-106 et
     ~179) lisent `renderPlain(texte)` (`src/core/domain/rich-text.ts`, jamais une seconde aide) ; l'adresse d'un lien n'est plus
     cherchable (fiche EDITEUR l. 569) ; `src/backend/modules/access/**` non touché. Textes à corriger :
     `tests/integration/editeur-voyage.test.ts` (bloc « recherche : constat », l. ~127-155, inversé) et guide 04 l. ~574.
  3. **BAO-7-D16** : colonne « Météo » juste après « Projet » dans « Détails par projet » de l'export du portefeuille (PDF et
     classeur, un seul `PrintDocument` : `src/core/documents/portfolio-print.ts`), lue dans
     `src/backend/modules/documents/bao16-portfolio.ts` par `ctx.app.call('report.latestByProject', …)` sous les droits du compte,
     **seulement** si une décision à blanc, sans trace (`session.checkServiceWrite` sur `report.latestByProject`, cible `{ projectId:
     null }`, comme `src/backend/modules/portfolio/reads.ts` l. 91-96), l'accorde ; sinon aucun appel et « — » partout (un appel
     imbriqué refusé inscrit `access.denied` au Journal) ; essai : un compte qui exporte sans `report.latestByProject` obtient le
     fichier, la colonne à « — », et aucun `access.denied` de plus ; bornée à `REPORT_PROJECTS_MAX` ; mots de `weatherText` (`src/core/reports/weather.ts`) ; « — » sans point, au-delà de la borne
     et si la décision à blanc refuse (l'export réussit, rien n'est inscrit) ; la date du point, montrée à l'écran
     (`PortfolioWeather.tsx` l. 74-80), n'est pas reprise : proposition au journal ; guide 07 l. ~80-81 corrigé ; essai de l'export, et
     `tests/integration/bao-16-portefeuille.test.ts` recalé si une position de colonne bouge (dit au journal).
  4. **BAO-9-D2** : `splitAddresses` en une seule copie, celle du noyau (`recipientsOf` de `src/core/connectors/send-choice.ts`) ;
     `src/renderer/features/connectors/microsoft/shared.ts` ne la définit plus ;
     `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` (l. 24, 56, 160) l'importe du noyau ; aucun changement
     de comportement. `MailPanel.tsx` l. 149 (découpe aussi sur les blancs) est une autre règle : non touchée, dite au journal.
  5. **BAO-17 DEM 1 et 3** : `portfolio.roadmap` et `portfolio.priorities` ajoutés au balayage
     `tests/integration/acces-fuites-balayage-complet.test.ts` ; d'abord, vérifier que chaque appel rend bien l'objet « SECRET » à un
     compte qui lit tout (essai non vide) ; si l'une rend une donnée d'un projet non lu, **ne rien corriger** et **ne rien figer en
     vert** : ni `KNOWN_LIMITS` ni `ID_ONLY` ne changent, la ligne de cette méthode n'est pas commitée, sortie réelle et « Fuite
     constatée » en tête du journal, arrêt du point sur une demande à SEC et à la coordination.
  6. **BAO-16-D13** (décision de la coordination, au plus prudent ; fiche BAO-16 l. 783-788) : lieu unique, `portableFileName`
     (`src/core/domain/archive-paths.ts`, « règle unique des fichiers que le logiciel écrit dans l'espace », COORD, annonce P-6) ; les
     contrôles C1 (U+0080 à U+009F) et les non-caractères y sont remplacés par `_` comme les autres caractères refusés.
     `src/core/contracts/capture.ts` (`withoutInvisibleChars`, figée D12) n'est pas touchée. Effet : tout **nouveau** nom construit
     par `portableFileName` (liste `grep -rl portableFileName src` au journal, 24 fichiers) ; aucun fichier existant renommé.
     L'essai témoin « hors les contrôles C1 » de `tests/integration/bao-16-nettoyage-d.test.ts` (l. 82) est inversé ;
     `tests/unit/archive-paths.test.ts` reçoit les cas C1 et non-caractère. Si un essai existant d'un autre appelant rougit : arrêt
     sur ce point, écart au journal.

### F4 — Nettoyages d'aides recopiées (aucun changement de comportement) *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : remplacements d'une copie par l'aide commune, sans règle nouvelle. Branche
  `claude/finitions-f4-nettoyages`. **UC** : aucun clos. Passage **CH-303**. **Règle** : chaque point remplace une copie par l'aide
  commune ; **les essais existants passent sans retouche** ; si un remplacement change un résultat (même un seul cas), s'arrêter
  sur ce point, l'écrire au journal avec l'écart, et passer au suivant sans le faire.
  1. **BAO-15-D1** : `BaselinesTab.tsx` appelle `approvedChanges` de `src/core/changes/impacts.ts` au lieu de sa copie privée (l. 30).
  2. **BAO-26** : `src/core/portfolio/workload.ts` (copie de la règle de surcharge, l. ~247) appelle `isOverload` de
     `src/core/finance/workload.ts` (l. 425) ; vérifier que l'import passe `npm run lint:boundaries`.
  3. **TB-D19 et TB-D20** : déjà faits par TB-7 (commit `7f702853e` : `DIAGRAM_COLOR_LABELS` dans `kinds.ts`, `exportFileName`
     dans `ExportActions.tsx`) ; retirés de ce chantier.
  4. **SONDAGES-REUNIONS** : rien à faire. `minutes-text.ts` importe déjà `isBlankText` ; U+1680 et U+180E y sont nommés par choix de
     la coordination (R3.1, SR-D15, « pour information ») ; aucun « m1 » de la fiche ne porte sur les caractères invisibles.
  5. **BAO-12-D1** : deux copies existent, `recommendedAdditions` (`src/core/studio/module-blocks.ts` l. 50) et
     `recommendedStakeholderAdditions` (`src/core/stakeholders/recommended.ts` l. 243) ; une aide commune « différence entre deux
     définitions » dans `module-blocks.ts`, appelée par les deux ; les lignes propres aux parties prenantes (configuration, RACI, plan)
     restent dans `recommended.ts` ; la copie des parties prenantes ne compte pas les champs de projet : si l'aide commune en ajoute
     un seul, c'est un écart, arrêt sur ce point.
- Preuve : rejeu de tous les essais qui touchent ces fichiers (`grep -l` dit au journal), une mutation par point (la mutation porte
  sur l'aide commune et doit rougir chez les deux appelants ; si aucun essai ne couvre un appelant, en écrire un).

### Journal de F1

- **Début (2026-12-04)** : branche `claude/finitions-f1-graphiques` partie de `44df334a2` ; `git fetch --all --prune` ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier FINITIONS-D280` → « Verdict : aucun chevauchement trouvé »
  (0 bloquant ; les quatre points « à examiner » portent sur F3 et F4, pas sur F1). Modèle commun relu sans le toucher :
  `ChartSeries.shape?: 'bar' | 'line'` et `dashed?` (`src/renderer/components/chart/model.ts` l. 26-29), `asLine` (`option.ts`
  l. 33-45) ; rien n'y manque pour les deux points. *(Session F1.)*
- **Lignes relevées sur la tête** : fiche BAO-24 l. 22 (étape 3), l. 56 (« Étape 3 : la courbe en S remplace… »), l. 219-221
  (forme `line` de BAO-19) : à leur place ; fiche BAO-22 l. 432-435 (D6) : à sa place ; guide 06 l. 235-236 (`claude/equipe-droits-2`),
  l. 438 (« Un graphique en barres »), l. 1004 (« Raccord au budget (à venir) »), l. 1061 et 1149 (Pareto en barres) ; guide 07
  l. 31-33 et 40-42 (au lieu de ~32 et ~41-42) ; guide 03 l. 171. *(Session F1.)*
- **Point 1, BAO-24 étape 3 (commit `1a85d4b27`)** : `earnedValueChartModel` (`EarnedValueSection.tsx` l. 75-92) rend les trois
  cumuls en `shape: 'line'`, mêmes clés, libellés, tons (`planned`, `progress`, `actual`) et valeurs ; titre du graphique
  « Valeur acquise : courbe en S des cumuls par période » ; tableau par période inchangé ; `BudgetTab.tsx` non touché.
  Impression et export : la valeur acquise n'y figure pas (aucune occurrence dans `src/core/documents/**` ni
  `src/backend/modules/documents/**`), rien à changer. **Proposition (choix visible que la fiche ne tranche pas, au plus
  prudent)** : la valeur planifiée cumulée en **pointillé** (`dashed: true`, déjà au modèle commun) — en courbe, les tons
  `planned` et `progress` sont deux bleus proches et les motifs des barres (`decal`) ne s'appliquent plus ; sans cela, la
  valeur planifiée et la valeur acquise ne se distinguaient que par la couleur (constaté sur la première copie). Réversible
  en retirant `dashed`. Essais : `tests/unit-web/bao24-valeur-acquise-ecran.test.ts` — attentes inversées (forme `line`, titre ;
  l'essai « ni courbe dans la section » devient « aucun dessin propre », trois `shape: 'line'`) : **rouge d'abord** (2 échecs sur
  34), puis vert (34/34). e2e `tests/e2e/bao24-valeur-acquise.spec.ts` : dans le SVG, au moins une courbe pleine et une en
  pointillé (chemin ouvert, sans remplissage, trait 2 ; grille et axes ont un trait 1), tableau visible, description du
  graphique ; thème sombre (`data-theme="dark"`, fond relu différent). Copies : `bao24-02` refaite (phrase de règle à jour,
  demande 2a-R3-D1), `bao24-04-courbe-en-s` (claire) et `bao24-05-courbe-en-s-sombre` (sombre), copiées dans
  `tests/fixtures/bao24/captures/`. *(Session F1.)*
- **Point 2, BAO-22-D6 (commit `1656403d0`)** : `pareto-chart.ts` seul : part en barres (`progress`), part cumulée en courbe
  (`planned`, `shape: 'line'`), unité pour cent, repère à 80 % gardé, remarques « à égalité » gardées ; `ParetoContent.tsx` et le
  tableau non touchés. `tests/unit-web/bao22-pareto-ecran.test.ts` : **rouge d'abord** (1 échec sur 14), puis vert (14/14). e2e
  `tests/e2e/bao22-analyses.spec.ts` (attentes du graphique seulement) : exactement une courbe pleine de trait 2 (le repère à
  80 % a le même trait, en pointillé), « Part cumulée » dans la légende ; copie `bao22-03-pareto` (part cumulée en courbe
  au-dessus des barres, vue à l'écran). *(Session F1.)*
- **Mutation (e2e, produit construit)** : les trois `shape: 'line'` de la section et celui du Pareto retirés, `node scripts/build.mjs`,
  puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao24-valeur-acquise.spec.ts tests/e2e/bao22-analyses.spec.ts` →
  **2 échecs, 3 réussis** : Pareto « Expected: 1, Received: 0 » (l. 192), valeur acquise « Expected: >= 1, Received: 0 » (l. 134) ;
  sources rétablies, reconstruites, rejouées : 5 réussis. Les essais `unit-web` rougissaient déjà sans la forme (rouge d'abord).
  *(Session F1.)*
- **Point 3, guides (commit `0f22a0a8d`)**, chaque phrase vérifiée dans le code ou à l'écran :
  guide 06 « Par période » : courbe en S, pointillé, point seul de la valeur acquise (`earnedCumulative` connue seulement pour
  la période de la date d'état, tableau l. 436-437 et copie `bao24-04`), trou au lieu de 0 (`asLine`, `connectNulls: false`) ;
  état de l'étape 3 : « essayée sous Linux par le chantier, pas encore intégrée » ; Pareto (l. 1061 et limite l. 1149) : part en
  barres, part cumulée en courbe, nombres dans le tableau seulement (`ChartModel.unit` unique, `model.ts` l. 45) ; « Raccord au
  budget » sans « à venir » : explication des pièces et « Écart avec les pièces » sous la ligne, à l'écran
  (`BudgetTab.tsx` l. 149) et à l'export (`src/core/finance/budget-export.ts`), par `linkedPiecesText`
  (`src/core/finance/budget.ts` l. 119-127), « dont payé » de `src/core/procurement/budget-feed.ts` l. 73-81 ; l. 235-236 :
  EQUIPE-DROITS étape 2 intégrée (`1efa44424`, 2026-12-01, `git merge-base --is-ancestor` : incluse dans
  `origin/claude/cool-curie-c6snmd`), contenue dans la vérification complète du 2026-12-01 sur `eb198fa54` (`docs/STATUS.md`
  l. 140). Guide 07 l. 31-33 : « Lignes que vous lisez » (`IndicatorsPanel.tsx` l. 265), même intégration ; l. 40-42 : graphique
  d'avancement de BAO-6 (`ProgressChart.tsx`), BAO-6 « intégré et clos le 2026-11-19 (D-257) » au registre. Guide 03 l. 171 :
  versions 2.2.0 (six méthodes) et 1.2.0 (quatre), inscrites dans `src/core/methods/library/index.ts` l. 37-46, vue « Registre
  des documents » gardée, libellés « Montant commandé » et « Montant payé », clés `montant_engage` et `montant_realise`
  inchangées (`etapes-2.2.0.ts` l. 247-248 et ses pareilles). `node docs/guide/verifier-guide.mjs` : mêmes signalements avant et
  après (liens du guide 04, captures non produites par un rejeu partiel), aucun nouveau. *(Session F1.)*
- **Vérifications** : `npm run typecheck` → 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
  `npx vitest run` (un à la fois) sur `tests/unit-web/bao24-*`, `tests/unit-web/bao22-*`, `tests/unit/bao24-*`, `tests/unit/bao22-*`
  et les cinq essais qui lisent les guides 03, 06 et 07 (`guide-limites-uc08`, `bao8-mots-outil`, `cal-charge-pret`,
  `cal-mots-depart`, `bao26-nivellement`) → 18 fichiers, 299 essais réussis ; e2e `bao24-valeur-acquise.spec.ts` et
  `bao22-analyses.spec.ts` sur le produit construit → 5 réussis. Fin : `git fetch --all --prune`, contrôle statique →
  « aucun chevauchement trouvé » ; branches F2, F3, F4 pas encore poussées (aucun recouvrement constatable) ; F3 écrit le
  guide 07 l. ~56-81, F1 seulement l. 31-33 et 40-42. *(Session F1.)*
- **Annonce P-6** : fichiers de BAO-24 (clos) touchés dans le périmètre attribué : `EarnedValueSection.tsx`,
  `tests/unit-web/bao24-valeur-acquise-ecran.test.ts`, `tests/e2e/bao24-valeur-acquise.spec.ts`, et **`tests/fixtures/bao24/captures/`**
  (hors de la liste de F1, mais demandé par la consigne « copie d'écran `bao24-02` refaite » : `bao24-02` remplacée, `bao24-04` et
  `bao24-05` ajoutées) ; fichiers de BAO-22 (clos) : `pareto-chart.ts`, `tests/unit-web/bao22-pareto-ecran.test.ts`,
  `tests/e2e/bao22-analyses.spec.ts` (attentes du graphique seulement) ; guide 03 l. 171 (reste de
  METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, clos). `src/renderer/components/chart/**` non touché (CH-151). *(Session F1.)*
- **Limites** : la valeur acquise cumulée n'est rendue par le serveur que pour la période de la date d'état : sa « courbe » est
  un point seul ; une vraie courbe de la valeur acquise demanderait un calcul par période passée, que le calcul actuel ne peut
  pas faire (temps passés, restes et taux « ceux d'aujourd'hui », note de la section) — hors de F1. Copie sombre : les lignes
  de grille y sont très claires ; elles viennent des couleurs de l'enveloppe commune (`colors.ts`), non touchées, pas comparées à
  une autre copie sombre. Windows non vérifié. Non intégré : à relire au moment C. *(Session F1.)*
- **Demandes** : **F1-D1** (au titulaire de `src/renderer/components/chart/**`, BAO-22-D6 reste) : un second axe (ou une unité par
  série) dans le modèle commun, pour dessiner les nombres du Pareto en barres avec l'unité « quantité » à côté de la part
  cumulée en pour cent ; non fait. **F1-D2** (au propriétaire, proposition) : garder la valeur planifiée en pointillé dans la
  courbe en S, ou la remettre en trait plein. *(Session F1.)*

### Journal de F2

**2026-12-04 — F2 livrée sur `claude/finitions-f2-gantt-arbre` (deux commits, un par point).** *(Session F2.)*

- **Contrôle des chevauchements** : début et fin, `node scripts/controle/check-overlaps.mjs --statique --chantier FINITIONS-D280` →
  « **aucun chevauchement trouvé** » (les quatre signes « à examiner » visent F3 et F4, aucun F2). `git fetch --all --prune`, puis
  `git diff --name-only HEAD...<branche>` de toutes les branches distantes sur les fichiers de F2 : aucune ne les touche (F3 n'était
  pas encore poussée en fin de tranche). La tête `claude/orch-sauvegarde` a reçu `93371cf90` (relecture de F3) pendant la tranche :
  non fusionnée ici.
- **Relevé des lignes citées, sur la tête** : `shifted` est l. 92-100 de `successor-shift.ts` (fiche BAO-15 : 93-101) ; `pushed` l. 76-86
  de `report-plan.ts`, la boucle l. 103-117 et la phrase l. 118 de `gantt-shift.ts`, `reportWrites` l. 64-88 de `report.ts`,
  `buildPreview` l. 83 et 89 de `ReportSection.tsx` : inchangés. Fiche BAO-2 : `gantt-messages.ts` l. 15-16 (Alt + Maj + flèches,
  « allonger ») inchangées.

**Point 1 — Gantt en arbre (BAO-2 demande 6 ; UC-16, UC-19)**, commit `8eba3943c`.

- Fichiers : `gantt-model.ts` (lignes de l'arbre), `gantt-tasks.ts` (nouveau : barres passées à SVAR, sorties de `GanttView.tsx`),
  `GanttFold.tsx` (nouveau : bouton plier / déplier), `GanttView.tsx`, `gantt-messages.ts`, `gantt.css` ; essais
  `tests/unit-web/gantt-arbre.test.ts` (12), `tests/e2e/gantt-arbre.spec.ts` (1) ; guide 04, « ### Le Gantt » (paragraphe
  « Sous-éléments (Gantt en arbre) »).
- **Règles appliquées (consigne)** : arbre seulement si un élément du Planning a un sous-élément du Planning (`buildWbsTree`, parent hors
  de la vue = `outsideIds`, comme la vue Arbre) ; sinon le code d'avant, tel quel. Barre d'un parent = `computeWbsRollups(...).dates`
  (aucune seconde règle), **jamais écrite** ; refusée à la souris (`update-task`) et au clavier (Alt + flèches, Alt + Maj + flèches)
  avant toute écriture, avec la phrase `PARENT_FIXED` ; mention `ownOutside` (« dates propres plus courtes ») dans le texte de la barre
  et dans la liste ; pli par un bouton (`aria-expanded`, « Replier / Déplier R-n »), état `useState` de l'écran, rien d'enregistré ;
  aucun raccourci nouveau, ni abaisser ni remonter dans le Gantt ; chemin critique (`critical-path.ts` non touché), liens et
  repoussement sur les dates propres, inchangés (`cpmTasks`, `cpmLinks`, `planTasks` identiques avec ou sans parents : essai).
  Les autres appelants de `buildGanttModel` (report des changements, nivellement `LevelingTab.tsx`, déplacement au calendrier
  `use-calendar-move.tsx`) ne lisent que ces trois champs : aucun effet.
- **Propositions (choix visibles que la consigne ne tranche pas, au plus prudent ; au propriétaire)** :
  1. ordre des frères = ordre actuel du Gantt (numéro de la référence), pas le `rank` de la vue Arbre : un projet sans sous-élément
     garde exactement son ordre ;
  2. toute ligne qui a un sous-élément du Planning est un parent (barre fixe), même si ses sous-éléments sont sans dates ; sa barre est
     alors celle de ses dates propres (repli de `wbs-rollup`), toujours fixe ; un parent sans aucune date → « Non planifiés », ses
     sous-éléments datés restent montrés sous le parent affiché le plus proche ;
  3. filtre : comme la vue Arbre, un élément retenu garde ses ancêtres, marqués « hors filtre » ; la barre d'un parent reste celle de
     **tous** ses sous-éléments (filtrés ou non, pliés ou non) ;
  4. ligne d'un parent dans la liste : « Début » et « Fin » = dates calculées ; « Durée », marges et « Critique » = calcul sur ses
     dates propres (calcul inchangé), avec la mention « dates calculées des sous-éléments ; dates propres : … » ;
  5. SVAR reçoit une liste à plat dans l'ordre de l'arbre (aucun champ `parent`, aucun type `summary` de SVAR, qui recalcule et déplace
     les enfants) ; la barre d'un parent est dessinée à part (fond `--text-2`, bouts en crochet) ;
  6. chemin critique « seules les feuilles » (fiche BAO-2 l. 473-474) : **non fait**, reste au propriétaire ; question 2 de BAO-2
     (dates de parent calculées, jamais écrites) : appliquée comme proposition, dite au guide.
- **Vérifications** :
  - `npx vitest run tests/unit-web/gantt-arbre.test.ts` → 12/12 (rouge avant le code : module `GanttFold` introuvable) ;
  - mutations de `gantt-model.ts`, toutes tuées : barre = dates propres (6 rouges), pli ignoré (1), arbre toujours (2), « hors filtre »
    oublié (1), mention `ownOutside` oubliée (2) ;
  - rejeu sans retouche : `bao3-bascule-gantt`, `gantt-liens-ecran`, `gantt-liens-suites-bao3`, `bao3-adaptateur-gantt`,
    `bao3-ecriture-gantt`, `gantt-liens-chemin-critique`, `gantt-liens-decalage`, `gantt-liens-historique-portefeuille`,
    `bao2-arbre-vue` → 10 fichiers, 98/98 ; aucune attente de `bao3-bascule-gantt.test.ts` ni de `bao3-gantt.spec.ts` changée (aucun
    projet à sous-tâches n'y figure) ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/gantt-arbre.spec.ts
    tests/e2e/bao3-gantt.spec.ts tests/e2e/gantt-liens.spec.ts tests/e2e/changements-report-planning.spec.ts` → 7/7 (ordre,
    niveaux, barre 15 → 22 et dates propres, refus clavier et souris sans écriture, Tab puis Entrée plie, Espace déplie, aucune
    écriture du pli, parent successeur repoussé sur ses dates propres et barre restée 15 → 22, thème sombre) ; copies d'écran
    `test-results/screens/gantt-arbre.png`, `gantt-arbre-liste.png`, `gantt-arbre-sombre.png` (non versionnées) ;
  - `npm run typecheck` et `npm run lint:boundaries` verts.

**Point 2 — aides communes des décalages (BAO-15 demande 5, CH-12)**, commit `42c3dc79d`.

- `shifted` exporté de `src/core/domain/successor-shift.ts` (seule ligne touchée : `export` et son commentaire) ; `pushed`
  (`report-plan.ts`) l'appelle (la remise en ordre de deux dates inversées y reste) ; import `shiftWorkdays` retiré.
- `gantt-shift.ts` : `shiftWritesOf(def, steps, itemOf, rowDays, team)` (boucle d'écritures) et `daysNote(steps)` (« Jours comptés : … ») ;
  appelées par `successorWrites` (Gantt), `reportWrites` (`report.ts`) et `buildPreview` (`ReportSection.tsx`, appel seulement). Chaque
  appelant met ses références comme avant (Gantt : `refOf` ; report : `item.ref`, « Un élément » pour un introuvable).
- **Aucun changement de comportement** : sans retouche, `changements-report-planning` (unitaire et intégration), `changements-report`,
  `changements-report-budget` (trois), `bao26-nivellement`, `changements-config`, `realign-report`, `gantt-liens-*`,
  `bao3-ecriture-gantt` → verts (81 + 81 essais en deux lancements) ; e2e `changements-report-planning.spec.ts` 2/2.
- **Mutations** : sur `shifted` (fin + 1) → rouges dans `gantt-liens-decalage`, `gantt-liens-ecran`, `changements-report-planning`,
  `changements-report` (les deux appelants) ; sur `shiftWritesOf` (jours de l'équipe toujours ; refus de `planMove` perdu) et `daysNote`
  (séparateur) → **aucun essai existant ne rougissait** (107/107) : essai nouveau `tests/unit-web/gantt-aides-decalage.test.ts` (3), qui
  rougit chez les deux appelants pour ces trois mutations ; « introuvable perdu » ne rougit que côté report (le Gantt relit toujours
  ses éléments dans cet essai).

**Limites** : pas de flèche de SVAR entre un parent plié et un sous-élément caché (le lien reste dans la liste) ; la barre d'un parent
ne porte pas l'avancement cumulé (non demandé) ; le pli est perdu en quittant l'écran (voulu : rien d'enregistré) ; pas de recette
Windows.

**Demandes (P-6, P-9)** :
1. **Guide 04, l. 105** (section « Sous-éléments et découpage du projet », hors de « ### Le Gantt ») : « Pas d'arbre dans le Gantt ni
   dans les exports pour l'instant » est devenu faux pour le Gantt. Proposition : « Pas d'arbre dans les exports pour l'instant ; le
   Gantt montre l'arbre (voir « Le Gantt ») ; une copie partielle montre l'arbre à plat. » — à la coordination (F2 n'écrit pas hors de
   sa section).
2. **Propriétaire** : question 2 de BAO-2 (dates de parent calculées, jamais écrites, barre fixe) et chemin critique « seules les
   feuilles » ; propositions 1 à 5 ci-dessus.
3. **Annonce P-6** : fichiers de GANTT-LIENS (intégré, sans session) touchés comme attribués : `successor-shift.ts` (export seul),
   `gantt-shift.ts` ; de BAO-15 : `report-plan.ts`, `report.ts`, `ReportSection.tsx` (appel des aides seulement).


### Journal de F3

### Journal de F4


- **Début (moment A, F4).** Branche `claude/finitions-f4-nettoyages` partie de `44df334a2`. `node scripts/controle/check-overlaps.mjs
  --statique --chantier FINITIONS-D280` : « **Verdict : aucun chevauchement trouvé** » (4 signes « à examiner » déjà connus, dont
  `BaselinesTab.tsx` à PIL et UC19.jalons-references et `module-blocks.ts` à UC17.blocs-studio, attribués à F4 par CH-303).
  Branches non intégrées (P-8, `git fetch --all --prune`, clone superficiel) : les 40 branches les plus récentes comparées à la tête
  sur mes six fichiers (les quatre attribués, `src/core/changes/impacts.ts`, `src/core/finance/workload.ts`) ; seules des
  versions **plus anciennes** de `BaselinesTab.tsx` diffèrent (sans `useReadsEachItem`, déjà intégré) : rien à reprendre.
  *(F4.)*
- **Annonce P-6** : à **PIL** et à **UC19.jalons-references** : F4 modifie `src/renderer/features/projects/BaselinesTab.tsx`
  (copie privée `approvedChanges` retirée, import de l'aide commune ; aucun autre changement). À **UC17.blocs-studio** (coordination) :
  F4 modifie `src/core/studio/module-blocks.ts` (point 5). *(F4.)*
- **Point 1, BAO-15-D1 — fait.** Relevé sur la tête : la copie est à `BaselinesTab.tsx` **l. 30-34** (fiche : l. 29-33, décalée d'une
  ligne par l'import `useReadsEachItem`), appelée l. 243 et 333 ; l'aide commune est `approvedChanges(def, items)` de
  `src/core/changes/impacts.ts` **l. 78** (signature différente : la définition et les éléments, non le contexte). Règle identique :
  copie = type à trait `change` et `findState(findWorkflow(def, typeKey), state)?.category === 'done'` ; aide =
  `changeTypeKeys(def)` (même filtre) et `isApprovedChange` → `changeStatus` → `stateCategory` (même `findState(findWorkflow(...))`),
  `'done'` → `approved` ; même ordre (`filter`). Remplacement : la fonction privée et l'import `findState, findWorkflow` retirés,
  `import { approvedChanges } from '../../../core/changes/impacts'`, appels `approvedChanges(ctx.method.definition, ctx.items)`.
  Essais qui touchent ces fichiers (`grep -rl BaselinesTab tests` et `grep -rl approvedChanges tests`) : `tests/integration/equipe-droits-1b-suite-aide.test.ts`,
  `tests/unit/bao8-mots-outil.test.ts`, `tests/unit-web/{cal-planning-pret-ecrans,cal-planning-ecrans,pil-boutons-droits,aud-2-references}.test.ts`,
  `tests/unit/changements-cumul.test.ts` : **7 fichiers, 78 essais passés**, sans retouche ; e2e (après `node scripts/build.mjs`)
  `tests/e2e/baselines.spec.ts` et `tests/e2e/changements.spec.ts` : **2 passés**. `npm run typecheck` et `npm run lint:boundaries`
  (« Frontières d’architecture : conformes. ») propres. **Mutation** (aide commune, `isApprovedChange` inversé dans
  `approvedChanges`) : `changements-cumul.test.ts` rougit (1 échec sur 6) et `baselines.spec.ts` rougit (« element(s) not found ») ;
  mutation retirée. *(F4.)*
- **Point 2, BAO-26 (`isOverload`) — fait.** Relevé sur la tête : la copie est à `src/core/portfolio/workload.ts` **l. 247**
  (`judged !== null && load > judged + 1e-9`, dans `computeSharedWorkload`) ; l'aide commune `isOverload(load, capacity)` est à
  `src/core/finance/workload.ts` **l. 425** (`capacity !== null && load > capacity + 1e-9`), exportée par le barillet
  `src/core/finance/index.ts` (`export * from './workload'`) que `portfolio/workload.ts` importait déjà (l. 17). Même expression,
  `judged: number | null`. Remplacement : `isOverload` ajouté à l'import existant de `'../finance'`, `const overload = isOverload(load, judged);`.
  `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ; `npm run typecheck` propre. Essais qui touchent ces
  fichiers (`grep -rlE "computeSharedWorkload|portfolio/workload|isOverload|portfolio\.workload|sharedWorkload" tests`, plus
  `tests/integration/t8-sans-effet.test.ts` qui parcourt `src/core/portfolio`) : **39 fichiers** (26 d'intégration, 2 `unit-web`,
  10 `unit`, t8), un seul vitest : « Test Files 38 passed | 1 skipped (39) ; Tests 395 passed | 1 expected fail | 7 skipped (403) »,
  sans retouche (sauts et échec attendu déclarés dans `portfolio-bench`, `portfolio-perf`, `sec2a-portefeuille-totaux`,
  `sync-capacites-equipe`). **Mutation** (aide commune : `load >= capacity - 1e-9`) : 18 échecs, chez les **deux appelants** —
  `tests/unit/aud-3-trous-pilotage.test.ts` (« une charge égale à la capacité partagée n’est pas une surcharge », par
  `computeSharedWorkload`) et `tests/unit/bao26-nivellement.test.ts` (lissage, 17 cas) ; mutation retirée. *(F4.)*
- **Point 5, BAO-12-D1 — fait.** Relevé sur la tête : `recommendedAdditions` à `src/core/studio/module-blocks.ts` **l. 50** et
  `recommendedStakeholderAdditions` à `src/core/stakeholders/recommended.ts` **l. 243**, comme la consigne. Les deux copies font la
  même boucle (types, statuts, champs ajoutés à un type déjà là), la seconde **sans** la ligne des champs de projet. Aide commune
  ajoutée dans `module-blocks.ts` : `definitionAdditions(before, after, { projectFields })` (même ordre : types, statuts, champs
  de projet seulement avec `projectFields: true`, champs de type) ; `recommendedAdditions` l'appelle avec `true`,
  `recommendedStakeholderAdditions` avec `false` ; les lignes propres aux parties prenantes (configuration, RACI, plan) restent dans
  `recommended.ts`, son en-tête recalé (l'aide commune est maintenant appelée). Aucun champ de projet compté côté parties
  prenantes : `withRecommendedStakeholders` ne touche jamais `projectFields` (`grep projectFields src/core/stakeholders` : seul
  l'appel), et l'option l'exclut de toute façon. Import `core/stakeholders` → `core/studio/module-blocks` : même sens que
  `quality/insert.ts`, `agile/insert.ts`, `analyses/config.ts` ; `module-blocks.ts` n'importe rien des parties prenantes (pas de
  boucle). `npm run typecheck` propre, `npm run lint:boundaries` conforme. Essais qui touchent ces fichiers
  (`grep -rlE "recommendedAdditions|recommendedStakeholderAdditions|definitionAdditions|module-blocks|stakeholders/recommended|withRecommendedStakeholders" tests`,
  plus ceux de l'écran « ajouterait » / `ModulesEditor`) : `tests/integration/{bao12-config,bao12-reprise}`,
  `tests/unit/{bao12-plan-rappels,bao12-raci,bao12-recommande,bao12-reprise,bao19-config,e-methode-questions,studio-2,bao8-mots-outil}`,
  `tests/unit-web/{bao8-annees-studio,bao8-depassement-outil-ecran,w4-4-confirmations}` : **13 fichiers, 187 essais passés** sans
  retouche ; essai nouveau `tests/unit/f4-definition-additions.test.ts` (3 cas : avec et sans champs de projet, ordre, rien
  d'ajouté) ; ensemble « 14 passed, 190 passed ». e2e (après `node scripts/build.mjs`) `tests/e2e/bao12-registre-carte.spec.ts`
  et `tests/e2e/baselines.spec.ts` : **2 passés**. **Mutations** de l'aide commune : (a) ligne des statuts retirée → 3 échecs chez
  les **deux appelants** (`studio-2.test.ts` « méthode sans type de risque… » pour le Studio ; `bao12-recommande.test.ts` et
  `bao12-plan-rappels.test.ts` pour les parties prenantes) ; (b) option `projectFields` ignorée → 1 échec
  (`f4-definition-additions.test.ts`, « sans les champs de projet ») : aucun essai d'appelant ne pouvait voir cette option, d'où
  l'essai nouveau. Mutations retirées. *(F4.)*
- **Points 3 et 4** : rien à faire (consigne). **Fin (F4).** Fichiers changés depuis `44df334a2` : `BaselinesTab.tsx`,
  `src/core/portfolio/workload.ts`, `src/core/studio/module-blocks.ts`, `src/core/stakeholders/recommended.ts`,
  `tests/unit/f4-definition-additions.test.ts` (nouveau), ce journal : tous attribués à F4. `check-overlaps --statique --chantier
  FINITIONS-D280` : « Bloquants nouveaux (0) », « **Verdict : aucun chevauchement trouvé** » (mêmes signes qu'au début). Branche F1
  poussée : aucun fichier commun ; F2 et F3 pas encore poussées à ce moment. Tête d'orchestration avancée à `93371cf90`
  (consigne F3, registre) : fusion à blanc (`git merge-tree`) sans conflit. **UC** : aucun clos (nettoyages, aucun changement de
  comportement). **Limites** : la mutation du point 1 côté écran est vue par l'e2e seulement (aucun essai `unit-web` ne rend la
  fenêtre de capture avec une demande approuvée) ; `npm run test` complet non rejoué (un vitest à la fois, rejeu ciblé par
  `grep -l`). **Demandes** : aucune ; à la coordination, retirer au registre les mentions « copie » de BAO-15-D1, BAO-26
  (`isOverload`) et BAO-12-D1 lors de l'intégration. *(F4.)*

### 2026-12-04 — F4 : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 1, Opus 5.5) : **« conforme avec réserves »**, aucun bloquant. Vérifié ligne à ligne :
`approvedChanges`, `isOverload` et `definitionAdditions` donnent exactement le résultat des copies retirées ; aucun essai existant
changé ; mutation de la relecture tuée ; typecheck, frontières, chevauchements conformes. Réserves reprises à l'intégration par la
coordination : C1, un essai de plus dans `tests/unit/f4-definition-additions.test.ts` (l'exemple Finances du Studio annonce le
champ de projet de l'enveloppe ; vert) ; C2, les lignes BAO-12, BAO-15 et BAO-26 du registre disent les restes faits par F4.
Intégrée dans `claude/orch-sauvegarde` ; publication avec la vérification complète des finitions. *(Orchestrateur, moment C, D-280.)*

### 2026-12-04 — F2 : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 1, Opus 5.5) : **« conforme avec réserves »**, aucun bloquant. Vérifié : barre de parent
par `computeWbsRollups`, refusée au clavier et à la souris avant toute écriture ; pli en mémoire, bouton avec `aria-expanded` ;
chemin critique et successeurs repoussés inchangés ; un projet sans sous-tâche identique (essai des clés exactes, mutation tuée) ;
`shifted`, `shiftWritesOf`, `daysNote` communs, équivalence relue, essais `changements-report-*` verts sans retouche ; périmètre
CH-301. Repris à l'intégration par la coordination : `isTree` vrai seulement s'il y a un parent ou un retrait réel
(`GanttView.tsx` l. 98) ; message `PARENT_FIXED` qui ne dit plus « elle suit ses sous-éléments » (faux quand ceux-ci n'ont pas de
dates), e2e aligné ; titre d'un essai ; guide 04 l. ~105 (« Pas d'arbre dans le Gantt » devenu faux). Notés : en mode arbre,
« Non planifiés » suit l'ordre de l'arbre ; une remise en ordre de deux dates dans `report-plan.ts` l. 80 n'est protégée par aucun
essai (antérieur, à BAO-15 plus tard). Les six propositions de la session vont à la page des confirmations du propriétaire (la 4 :
sur la ligne d'un parent, Début et Fin calculés mais Durée, marges et « Critique » sur ses dates propres). Intégrée dans
`claude/orch-sauvegarde`. *(Orchestrateur, moment C, D-280.)*

### 2026-12-04 — F1 : moment C et intégration (coordination)

Relecture indépendante du moment C (niveau 1, Opus 5.5) : **« conforme avec réserves »**. Vérifié : trois séries en courbe, mêmes
clés, tons et valeurs, tableau gardé, impression et export inchangés ; Pareto : part en barres et part cumulée en courbe, repère à
80 %, `components/chart/**` non touché ; recalages des guides 06, 07, 03 justes sauf un ; mutation tuée. Repris à l'intégration par
la coordination : (1) la copie sombre ne prouvait pas le mode sombre (thème posé sur la racine, graphique non redessiné : grille au
jeton clair) : l'e2e choisit maintenant le thème comme la personne (événement `storage`, comme `bao-6-graphiques.spec.ts`), copie
`bao24-05` refaite (grille au jeton sombre #2c3441, mesurée) ; la phrase du journal F1 sur « les couleurs de l'enveloppe commune »
est remplacée par ce constat ; (2) guide 06 « Raccord au budget » : « le commandé » retiré (l'écran montre le nombre de commandes,
le facturé et « dont payé ») ; (3) guide 06 : courbe en S « intégrée », et la limite dite : la valeur acquise n'est connue qu'à la
date d'état, sa « courbe » est un point seul (à dire au propriétaire). Rejoués après correction : `bao24-valeur-acquise.spec.ts` et
`gantt-arbre.spec.ts`, 2 réussis. Demandes F1-D1 (second axe du modèle commun, et deux tons trop proches en courbe) au titulaire
de `components/chart/**`, plus tard ; F1-D2 (pointillé de la valeur planifiée) retenue (accessibilité, précédent de BAO-19).
Intégrée dans `claude/orch-sauvegarde`. *(Orchestrateur, moment C, D-280.)*
