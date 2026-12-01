# BAO-22 — Outils d'analyse : SWOT, Ishikawa, Pareto, matrice de décision par score, dossier d'opportunité et retour sur investissement

- **Préalables** : étape 1a (socle et SWOT) : aucun. Étape 1b (matrice de décision) : **étape 2 de BAO-17 intégrée** (le score
  pondéré est le sien, dans le chemin neutre `src/core/domain/weighted-score.ts` ; voir « Matrice de décision et BAO-17 »). Étape 2 : aucun (sans courbe si
  BAO-19 n'est pas intégré). Étape 3 : **demande BAO-22-D1 accordée** (`PRINT_MODULES`, voir « Demandes au coordinateur ») ;
  lecture facultative du budget, rien d'autre.
- **Branche** : `claude/bao-22-analyse`
- **UC** : rattachement décidé par la coordination le 2026-11-19 (UC-17, UC-18, UC-19, comme au registre ; aucun UC ne décrit
  ces outils ; aucun UC n'est clos par ce chantier). Vérifié le 2026-11-19 dans `docs/USE_CASES.md` : aucun des mots « SWOT »,
  « Ishikawa », « Pareto », « opportunité », « retour sur investissement » ; UC-17 est « suivre les risques » et UC-19
  « instruire un changement majeur » (l. 35, 37).
- **État** : actif — session lancée le 2026-11-19 (moment A, D-259) ; étapes 1a et 2 et relances 1 à 3 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues (la relecture de suivi de la relance 3, « à corriger », est corrigée par l'orchestrateur : voir « Journal ») ; reste : étape 1b (matrice de décision, après l'étape 2 de BAO-17 intégrée dans l'assemblage D-260), étape 3 (après D1) et D7 (réalignement d'un archivage refusé) ; **étape 1b livrée sur la branche le 2026-11-20 (vague D-262), à intégrer** (voir « Journal ») ; **relance D-264, étape R-1 (onglet selon la méthode) livrée sur la branche le 2026-11-20, à intégrer** ; **relance 1 de R-1 (relecture de `5e69119d` : D1, m1, D2) livrée sur la branche le 2026-11-20, à intégrer** (voir « Journal »)
- **Niveau du modèle** : **niveau 1, Opus 5.5, effort moyen (confirmé par la coordination le 2026-11-19).** Raison : un module
  neuf avec une table de portée projet, la réplication, les droits et les inventaires figés ; aucun sujet de sécurité ni de
  donnée personnelle au-delà des textes libres d'un projet.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : « Maintenant aussi », pour le groupe des outils
  secondaires (analyse, valeur acquise, petits compléments, congés avec motif). Source : ligne BAO-22 du relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 51) : « Outils d'analyse : SWOT, Ishikawa, Pareto, matrice de décision par
  score, dossier d'opportunité et retour sur investissement » ; constat « aucune occurrence » ; taille « moyen » ; valeur ★.
  Le relevé dit aussi (l. 70) qu'un type « SWOT » peut se fabriquer dans le Studio sans être une fonction du produit.
  **Vérifié au moment A** : aucune méthode fournie, aucun pack et aucune branche ne contient de type SWOT ou Ishikawa
  (`git grep -i swot` dans `src/` : rien ; `git log --all -G "swot|ishikawa"` : seul le relevé). Il n'y a donc rien à reprendre.

  Le chantier ajoute, dans chaque projet, un onglet « Analyses » qui range des analyses du projet. Trois étapes, **dans cet
  ordre, chacune livrable seule** (vérifiée, poussée, notée au journal) :
  1. **Socle, SWOT et matrice de décision**, en deux temps :
     - **1a (sans préalable) — socle et SWOT.** Contrat `analysis.*`, table de portée projet, droits, inventaires. Une analyse
       SWOT : quatre cases (forces, faiblesses, opportunités, menaces), des lignes de texte dans chacune.
     - **1b (après l'intégration de l'étape 2 de BAO-17) — matrice de décision.** Des options, des critères avec un poids, une
       note par option et par critère, un score pondéré calculé sur le poste **par l'aide de BAO-17, importée** (BAO-22 n'écrit
       aucun calcul de score). **La matrice est une aide, jamais une décision** : l'écran le dit ; rien n'est écrit dans le
       registre des décisions ; aucune option n'est « retenue » par le produit.
  2. **Pareto et Ishikawa.** Pareto : des catégories et leurs nombres, saisis à la main ou comptés depuis les éléments du
     projet (un type et un champ à options choisis) ; tri décroissant, part et part cumulée, repère des 80 %. Ishikawa :
     un effet, des familles de causes (six familles proposées d'office, modifiables), des causes dans chaque famille. Les
     deux sont des **tableaux** (proposition prudente, question 1).
  3. **Dossier d'opportunité et retour sur investissement.** Sections de texte courtes (contexte et enjeux, options
     étudiées, risques principaux, recommandation), un calcul du retour sur investissement (investissement, gains et
     coûts par année, durée) : gain net, retour en pour cent, délai de retour ; valeur actuelle nette seulement si un taux
     est saisi. Le dossier peut citer une matrice de décision du projet. Export en PDF par le chemin d'impression existant.
     Le dossier d'opportunité **n'est pas** l'ancienne « Expression_Besoin » : il ne reprend pas le besoin détaillé, que la
     Note de cadrage absorbe (consigne de `CLAUDE.md`).

  Rien n'est propre à une organisation : aucune règle de la méthodologie Exempleville, aucun seuil imposé.

## Résultats attendus

- Étape 1 :
  - `analysis.create`, `analysis.update` (contrôle par `rev`), `analysis.archive`, `analysis.restore`, `analysis.list`,
    `analysis.get` existent, validés par des schémas stricts du noyau. Essai d'intégration
    `tests/integration/bao22-analyses.test.ts` : création, lecture, mise à jour avec un `rev` dépassé refusée, archivage et
    restauration (jamais de suppression, D-64), projet clos ou copie rendue refusés (`assertWritable`).
  - Score pondéré (étape 1b) : **celui de BAO-17, importé** (`src/core/domain/weighted-score.ts`) ; aucun calcul de score dans
    `src/core/analyses/`. Essai `tests/unit/bao22-score.test.ts` sur l'emploi qu'en fait la matrice, avec valeurs attendues
    **écrites à la main** : note absente (jamais comptée comme 0 : l'option est dite « incomplète »), égalité de score (ordre
    de saisie, et l'écran dit « à égalité »), bornes des notes et des poids (celles de BAO-17) refusées avec une phrase.
  - Onglet « Analyses » : créer une SWOT et une matrice, les modifier, les archiver. E2E `tests/e2e/bao22-analyses.spec.ts`
    sur le produit construit, relancé (les données restent après redémarrage). La phrase « Ce score aide à comparer ; il ne
    décide pas. » est visible à côté du score.
  - Un compte sans le droit d'écrire voit l'onglet en lecture, sans bouton, sans appel refusé inscrit au Journal (essai
    `tests/unit-web/bao22-*.test.tsx` sur `callIfAllowed`/`permissionFor`).
- Étape 2 :
  - Calcul de Pareto pur (tri, part, cumul, repère des 80 %, catégories à égalité, total nul) : `tests/unit/bao22-pareto.test.ts`,
    valeurs écrites à la main. Le comptage depuis les éléments ne lit que ce que l'écran a déjà (`ctx.items`) et ignore les
    éléments archivés et ceux de la corbeille (essai).
  - Pareto montré en tableau et en graphique par l'enveloppe commune de BAO-6 (`components/chart/**`), avec sa description
    lisible et son tableau équivalent. Ishikawa montré en tableau. E2E : une Pareto comptée depuis les éléments, une
    Ishikawa saisie, relues après relance.
- Étape 3 :
  - Calcul du retour sur investissement pur : `tests/unit/bao22-roi.test.ts` (gain net, pour cent, délai de retour au mois
    près, jamais remboursé, investissement nul, taux absent : aucune valeur actuelle nette, taux saisi : valeur écrite à la
    main). Montants mis en forme par `formatAmount` (`core/finance/format.ts`), devise toujours écrite.
  - Reprise facultative du « prévu » du budget comme investissement de départ, modifiable, marquée « repris du budget
    prévu le … » ; lecture par `callIfAllowed('finance.budget', …)` seulement (aucun appel « pour voir »).
  - Export PDF du dossier (après la demande BAO-22-D1) : `tests/integration/bao22-dossier-pdf.test.ts` (texte échappé, bornes
    de `PRINT_HTML_LIMITS` respectées, refus expliqué au-delà) et e2e qui enregistre le fichier.
- Toutes étapes : trois mutations tuées au moins par étape, notées au journal ; `npm run typecheck`, `npm run lint:boundaries`
  et les essais touchés verts ; guide mis à jour (section « Analyses du projet »).

## Fichiers attribués (seuls modifiables)

- `src/core/analyses/**`
- `src/core/contracts/api/analyses.ts`
- `src/backend/modules/analyses/**`
- `src/renderer/features/analyses/**`
- `tests/unit/bao22-*.test.ts`
- `tests/integration/bao22-*.test.ts`
- `tests/unit-web/bao22-*.test.ts`
- `tests/unit-web/bao22-*.test.tsx`
- `tests/e2e/bao22-*.spec.ts`
- `tests/fixtures/bao22/**`
- `docs/chantiers/BAO-22-ANALYSE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

Plusieurs chantiers de D-258 et D-259 ajoutent un module dans les mêmes listes. Place ton ajout **à la fin de la liste
concernée** ; l'orchestrateur fixe l'ordre final à l'intégration.

- `src/backend/modules/registry.ts` : une ligne d'import et `analysesModule,` dans `BACKEND_MODULES`, avant `techLogModule`
  (l. 74-75 aujourd'hui). Rien d'autre.
- `src/renderer/features/registry.ts` : une ligne d'import et `analysesFeature,` à la fin de `FEATURES` (après `peopleFeature`,
  l. 55 aujourd'hui). Rien d'autre.
- `src/core/contracts/api/index.ts` : l'import de `analyses.ts` après la l. 45 ; `& AnalysesApi` au bout de la ligne `ApiSpec`
  (l. 47) ; `analysis: analysisParams,` avec une ligne de commentaire à la fin de `API_MODULE_PARAMS` (après
  `assistantFill`, l. 112) ; `analysisParams` et `AnalysesApi` au bout des deux lignes d'export (l. 118-119). Prolonger ces
  lignes est permis ; dis-le au journal.
- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-22 (D-259) …` / `// --- Fin du bloc BAO-22. ---` après le dernier
  bloc de chantier ajouté avant le bloc des colonnes du Kanban (aujourd'hui juste après `'checklist.counts'`, l. 829 ; SONDAGES
  s'y place aussi). Lectures `r(…, 'projects', project())`, écritures `w(…, 'projects', project())`. **Aucun groupe nouveau**
  dans `ACCESS_GROUPS` (l. 68-99).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : un bloc commenté « BAO-22 (D-259) » de tes seules méthodes
  d'écriture, juste après `'checklist.markConverted': none(),` (l. 377), à la suite des autres blocs de la vague. Jamais en fin
  de table.
- `tests/integration/f3b-garde-inventaire.test.ts` : à la suite des blocs d'ajout existants (après la l. 89 et ceux de
  SONDAGES, GANTT-LIENS, SCHEMAS), un bloc commenté « BAO-22 (ajout seul) » : `MODULE_DIR.analysis = 'src/backend/modules/analyses';`
  et `BY_SERVICE.analysis = [...]` (tes écritures qui passent par `assertWritable`). Rien d'autre.
- `tests/unit/migrations-frozen.test.ts` : rien à ajouter tant que la migration n'est pas intégrée (règle 11 : l'orchestrateur
  la fige à l'intégration). Ne modifie aucune empreinte.
- `docs/guide/06-risques-budget.md` : une section nouvelle « Analyses du projet » **à la fin du chapitre** (après la l. 177).
  Aucune phrase existante modifiée.

## Passages bornés

- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles.
- `src/backend/modules/projectfile/select.ts` (F1A, clos) : **aucun** passage prévu. La table `analyses` est de portée projet :
  le classement la reprend d'office dans le fichier du projet (`classifyTables`, l. 75-95), ce qui est voulu (une analyse
  voyage avec le projet prêté). Ne l'ajoute pas à `PRINCIPLE_EXCLUSIONS`.
- `src/renderer/features/projects/history-text.ts` (zone COORD) : **aucun** passage accordé. Si l'historique du projet n'a
  pas de phrase lisible pour tes événements (vérifie d'abord le repli existant), écris une demande.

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

## Précisions du moment A pour BAO-22

**Ce qui existe déjà (vérifié au moment A, tête `4963815d`)**

- Aucun outil d'analyse : ni type, ni module, ni écran, ni pack (voir « Mission »).
- Modèle à suivre pour un module qui calcule à la lecture : `src/backend/modules/risks/index.ts` (l. 11-35) et
  `src/core/contracts/api/risks.ts` (en-tête, schémas stricts). Modèle d'onglet de projet : `src/renderer/features/risks/index.tsx`
  (l. 12-25 : `projectTabs`, `order`, `group: 'pilotage'`). **Ordre de l'onglet « Analyses » : 38** (fixé par la coordination ;
  risques 20, finance 30 et 31, BAO-5 32).
- Modèle d'un module **qui stocke** dans une table de portée projet, avec réplication, portée, `assertWritable` et inventaires :
  lis la fiche `docs/chantiers/SONDAGES-CONSTRUCTION.md` (même vague, même forme de passages) et un module existant comme
  `src/backend/modules/checklists/**`. `assertWritable` : `this.s.projects.assertWritable(project)` (exemple
  `src/backend/modules/boards/service.ts` l. 96), jamais au rejeu.

**Forme proposée (à confirmer par la session sur le code)**

- Une seule table `analyses` : `id`, `project_id`, `kind` (`swot`, `decision_matrix`, `pareto`, `ishikawa`, `opportunity`, borné
  par `CHECK`), `title`, `data` (JSON validé par un schéma strict **par sorte**, dans `src/core/analyses/`), `rev`,
  `created_at`, `created_by`, `updated_at`, `updated_by`, `archived_at`, `archived_by`. Migration `analyses.0001_init`.
  Les sortes des étapes 2 et 3 entrent dans le `CHECK` dès l'étape 1 (une seule migration), mais leurs schémas et écrans
  viennent à leur étape ; un `kind` sans schéma livré est refusé par le service avec une phrase.
- Bornes écrites dans le noyau (refus expliqué) : nombre de lignes par case, d'options, de critères, de catégories,
  longueur d'un texte, taille de `data`. Notes et poids de la matrice : **bornes alignées sur BAO-17** (note entière de 1 à 5,
  poids entier de 1 à 10, `docs/chantiers/BAO-17-PORTEFEUILLE.md` l. 180-189). Écris-les au guide.
- La sorte s'appelle `decision_matrix` (jamais `decision`, qui prêterait à confusion avec le registre des décisions).
- Portée : `tableScopes: { analyses: { kind: 'project', project: { column: 'project_id' } } }` ; `replication` avec
  `replicatedTables: ['analyses']`. Lis `src/backend/modules/types.ts` (l. 407-426, `TableScope`) **sans le modifier**.
- Textes libres : une analyse garde des noms et des montants saisis. Dis-le au guide. Rien n'est envoyé à une IA : le
  module n'est pas une source de l'assistant (aucun ajout dans `providers`).

**Aides communes à réutiliser (règle CH-12 : ne rien réécrire)**

- Montants : `formatAmount`, `roundAmount` (`src/core/finance/format.ts`). Textes au pluriel : `plural`
  (`src/core/domain/text.ts`, et `renderer/components/text.ts` côté écran). Dates : `formatDateFr`, `isIsoDate`
  (`src/core/domain/dates.ts`).
- Graphique de Pareto : l'enveloppe de BAO-6 (`src/renderer/components/chart/model.ts` l. 26-47, `Chart.tsx`, `option.ts`).
  **Piège** : `ChartUnit` ne connaît que `amount` et `percent` (l. 16), sans série « ligne » ni unité « nombre ». Ne modifie pas
  ces fichiers (BAO-6 est clos ; BAO-24, BAO-19 et BAO-7 de cette vague peuvent aussi en avoir besoin). La forme « courbe » et
  une unité « quantité » sont ajoutées au modèle commun par **BAO-19** seul (passage borné, `docs/chantiers/BAO-19-AGILE.md`
  l. 93-104). Si BAO-19 est intégré à ton lancement, emploie sa courbe pour la part cumulée et son unité pour les nombres ;
  sinon, pour cent seulement par l'enveloppe, nombres et cumul dans le tableau, livre sans courbe et écris une demande. Aucune
  unité ni forme n'est ajoutée par toi.
- Impression PDF (étape 3) : `printHtml` et `PrintDocument` (`src/core/documents/print-html.ts` l. 23-60), puis
  `ctx.print.htmlToPdf`. **Constat du moment A** : le port d'impression est réservé au module `documents`
  (`PRINT_MODULES = new Set(['documents'])`, `src/backend/app/print-gate.ts` l. 41-42) : le module `analyses` recevrait
  `FORBIDDEN`. « Comme `src/backend/modules/documents/export-board.ts` l. 67 » ne vaut donc qu'**après la demande BAO-22-D1**
  (voir « Demandes au coordinateur ») ; sinon l'export PDF attend BAO-16. Écriture du fichier par `writeExportFile`
  (`src/backend/util/export-target.ts` l. 97) ; méthode `analysis.exportPdf` en lecture `r(…)`, comme
  `documents.exportBoardPdf` (`src/core/access/catalog.ts` l. 370). **Lecture seule** de `print-html.ts` : SCHEMAS (D-258) y
  ajoute une figure pendant la vague. Ne touche pas `print-gate.ts` toi-même.
- Droits à l'écran : `callIfAllowed`, `permissionFor` (`src/renderer/components/permissions.ts` l. 70-80). Toute lecture
  facultative (budget prévu, éléments d'un autre type) passe par eux, jamais par un appel « pour voir » qui inscrirait un
  refus au Journal en équipe (défaut trouvé à D-257). Lecture seule d'un projet : `projectWritable`
  (`core/domain/project-writable.ts`) et `isCopy` (`projects/copy-text.ts`).

**Matrice de décision et BAO-17 (risque de doublon)**

- **Décision de la coordination (2026-11-19)** : le score pondéré du produit est une **aide unique, tenue par BAO-17**, dans le
  chemin neutre `src/core/domain/weighted-score.ts` (et non `src/core/portfolio/scoring.ts`) : aide pure **générique**
  (lignes × critères), avec en paramètres les bornes des notes et des poids, le sens du critère, le « score incomplet » quand
  une note manque et les égalités. Un score pondéré n'existe qu'une fois (CH-12). BAO-22 n'écrit **aucun** calcul de score :
  ni ce fichier, ni un `weighted-score.ts` dans `src/core/analyses/`.
- Étape 1b (matrice) : **après l'intégration de l'étape 2 de BAO-17**, par import de cette aide. Si sa signature ne convient
  pas ou si `npm run lint:boundaries` refuse l'import, **arrête-toi et écris une demande** : ne recopie rien. Bornes de la
  matrice alignées sur BAO-17 (note 1 à 5, poids 1 à 10), passées en paramètres. Écris au journal la fonction importée.
- La matrice ne crée ni décision, ni proposition, ni changement d'état. Elle ne « retient » rien. Pas de bouton « Décider ».

**Ishikawa et matrice, et SCHEMAS (préparé pendant la vague)**

- SCHEMAS (D-258) construit un modèle de graphe et un dessin SVG dans `src/core/diagrams/**`, et une figure dans
  `print-html.ts`. **Ne touche à aucun de ses fichiers** et n'en importe rien tant qu'il n'est pas intégré.
- Proposition : Ishikawa et matrice restent des **tableaux** dans ce chantier (lisibles au clavier et au lecteur d'écran, sans
  dépendance). Un dessin en arêtes de poisson pourra venir plus tard, en s'appuyant sur le modèle de SCHEMAS une fois intégré :
  ce serait un petit chantier suivant (question 1).

**Pareto compté depuis les éléments**

- Source : un type d'objet du projet et un de ses champs à options (`enum`), lus dans la méthode
  (`findType`, `core/domain/method-model.ts`). Catégorie vide : « Sans valeur », dite à part. Élément archivé ou à la corbeille :
  ignoré. Le filtre commun des vues n'est **pas** appliqué (une Pareto compte tout le projet ; l'écran le dit).
- Le résultat compté est **recopié** dans l'analyse au moment du clic « Compter », avec la date du comptage ; il ne se met pas
  à jour seul (proposition : une analyse est un instantané ; bouton « Compter à nouveau »).

- Après BAO-2 (sous-tâches, même vague) : un parent et ses sous-tâches sont des éléments distincts de `ctx.items`. Dis à
  l'écran et au guide ce qui est compté (proposition : tous les éléments du type choisi, parents et sous-tâches) et écris-le
  en limite ; aucun cumul refait ici.
**Retour sur investissement**

- Définitions écrites au guide et à l'écran : gain net = somme des gains − somme des coûts − investissement ; retour en pour
  cent = gain net ÷ (investissement + coûts) ; délai de retour = premier mois où le cumul devient positif (gains répartis
  également dans l'année, proposition) ; valeur actuelle nette seulement avec un taux saisi. Aucun taux par défaut.
- Une seule devise, celle du budget du projet si elle est lue, sinon celle saisie ; jamais de conversion.
- BAO-8 (budget complet, même vague) ajoute investissement et fonctionnement au budget : **lecture seule** de `finance.budget`,
  aucun fichier de `finance` touché.

**Inventaires et listes figées à tenir**

- `src/backend/modules/sync/recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` : chaque méthode
  d'écriture classée (`update('title', 'data')` pour `analysis.update` par exemple ; clés de changement vérifiées par
  `sync-dossier-recuperation.test.ts`).
- `tests/integration/f3b-garde-inventaire.test.ts` : bloc d'ajout (voir « Fichiers partagés »).
- `tests/unit/migrations-frozen.test.ts` : rien (figée à l'intégration).
- `tests/integration/connectors-portees.test.ts` : à rejouer (portées sur un espace réel).
- `tests/unit/f1a-classement-tables.test.ts` : rejoue-le ; la table doit être classée « reprise ».
- `tests/unit/presets-sans-assistant.test.ts` et les essais des préréglages : à rejouer (nouvelles lectures dans le groupe
  `projects`).
- Catalogue des droits `src/core/access/catalog.ts` : bloc commenté au nom du chantier, aucun groupe nouveau.
- Export anonymisé `src/backend/modules/backup/anonymize.ts` : la table garde des textes libres (noms possibles). Ce fichier est
  tenu **seul** par SAV-ANON-COURRIELS pendant la vague : n'y touche pas. **Essai d'abord ; demande seulement s'il échoue** :
  les colonnes `created_by`, `updated_by`, `archived_by` sont déjà traitées par nom de colonne (`PERSON_NAME_COLUMNS`, l. 52 et
  suivantes) et le texte libre de `data` devrait être couvert par le remplacement générique des noms connus. Vérifie-le par un
  essai d'intégration `bao22-*` (export anonymisé d'un espace qui a une analyse citant un autre compte).
- Essais d'autres chantiers qui figent une liste et peuvent rougir : listes de modules (`registry`), de tables, de méthodes
  du catalogue, nombre de tables (`f1a-classement-tables`, `classes.size`). Ne les modifie pas : écris une demande, l'orchestrateur
  les adapte.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22`.

## Relance D-264 (moment A du 2026-11-20)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `integ-g54` (produit assemblé de la vague D-262,
non poussé), où les étapes 1a, 1b et 2 et les relances 1 à 3 de BAO-22 sont présentes ; l'onglet est aujourd'hui toujours
présent (`src/renderer/features/analyses/index.tsx` l. 19 : `isAvailable: () => true`). Rien n'est construit ici.

**Décisions citées (D-264, mot pour mot)** — Analyses (BAO-22) :

- Ishikawa et matrice (question 1) : « les deux laisser le choix a l'utilisateur celons ces préférences » ;
- onglet « Analyses » (question 2) : première réponse « si c'est activé tout le temps et que ces des choses qui sont pas prisent
  en compte dans la méthode sa alourdi le tout ? peut être un risque pour un chef de projet débutant du coup », précision :
  « Selon la méthode (Recommandé) » (option : « Activé dans le Studio ; absent par défaut des méthodes simples, présent dans les
  méthodes complètes. ») ;
- Pareto à plus de 50 catégories (question 3) : « Refuser avec une phrase (Recommandé) » — déjà appliqué (relance 1) : **confirmé**,
  aucun code de plus.
- Ligne « À faire » de D-264 : « BAO-22 (dessin au choix : chantier à part ; onglet « Analyses » selon la méthode) ».

**UC** : rattachement inchangé (UC-17, UC-18, UC-19, aucun UC clos). **Niveau proposé : N1, Opus 5.5, effort moyen** — règle
d'affichage d'un onglet, un réglage du Studio et un contrôle de bloc de méthode ; ni sécurité, ni droit, ni donnée personnelle
nouvelle.

### Étape R-1 — onglet « Analyses » selon la méthode (à lancer)

**Méthodes simples et complètes, d'après `src/core/methods/`** (vérifié) :

- **méthodes simples** = les méthodes **fournies d'office** de `src/core/methods/builtin/` : « Méthode simple » (`builtin.simple`),
  « Méthode par phases » (`builtin.phases`), « Méthode vierge » (`builtin.blank`), « Tableau libre » (`builtin.board`) ;
- **méthodes complètes** = les méthodes **prêtes à l'emploi** de la bibliothèque `src/core/methods/library/` (clés `pret.*`, que STU
  nomme « méthodes complètes », registre `UC04.methodes-pretes`) : Étapes contrôlées (`pret.etapes`), Management de projet
  (`pret.cinq_temps`), Cycle en V (`pret.cycle_v`), Services et changements (`pret.services`), Agile itératif (`pret.agile`), Agile à
  échéance fixe (`pret.agilepm`), Équipes d'équipes agiles (`pret.safe`), Scrum (`pret.iterations_courtes`), Kanban
  (`pret.flux`), Hybride (`pret.hybride`) — toutes leurs versions (16 fichiers).

**Ce qui change dans le produit (comportement attendu, vérifiable)** — **règle tranchée par la coordination (option A de l'ancienne question 5, retirée)** *(Orchestrateur, moment A, D-264, après relecture.)* :

1. L'onglet « Analyses » est présent si : (a) la méthode du projet porte un bloc **`modules.analyses`** (activé dans le Studio) ;
   **ou** (b) la méthode n'en porte pas et c'est une méthode **complète** de la bibliothèque : clé qui commence par le
   préfixe réservé `pret.` (`METHOD_LIBRARY_PREFIX`), lu par une constante locale comme `src/core/documents/field-controls.ts`
   l. 73-74, **pas** par `isLibraryKey` (`src/core/studio/library.ts` l. 12-14), dont l'import chargerait toute la bibliothèque dans
   l'interface *(Orchestrateur, moment A, D-264, après relecture.)* — sans nouvelle version des méthodes figées ; **ou** (c) le projet **a déjà des analyses**
   (`ctx.moduleData.analyses`, écart EC-21 : aucune donnée n'est cachée par la règle nouvelle).
2. Absent par défaut des méthodes simples (`builtin.*`) et des méthodes de l'espace qui n'ont pas le bloc. Un projet d'aujourd'hui
   sur une méthode simple qui a des analyses garde l'onglet (point 1 c).
3. **Studio** : un emplacement dans l'onglet « Types d'objets » (comme le bloc « Marchés et achats » de BAO-10,
   `src/renderer/features/procurement/index.tsx` l. 29, `ProcurementStudioInsert.tsx`) : case « Onglet « Analyses » dans les
   projets de cette méthode » ; cochée, le brouillon reçoit `modules.analyses: {}` ; décochée, le bloc est retiré. Une phrase dit
   qu'il est utile pour une méthode complète et peut alourdir une méthode simple (réponse du propriétaire). Le bloc ne porte rien
   d'autre (forme `{}` stricte ; contrôle de bloc refusant toute clé).
4. Rien ne change dans les données, les droits, la réplication ni les exports.

**Fichiers attribués et passages bornés** (tous dans les fichiers du chantier ; lignes vérifiées)

- `src/renderer/features/analyses/index.tsx` : en-tête l. 1-5 (« dans chaque projet quelle que soit sa méthode ») et
  `isAvailable` l. 19 ; `studioInserts` nouveau (cible `'types'`, l'une des deux cibles existantes, `features/types.ts` l. 66).
- `src/renderer/features/analyses/AnalysesStudioInsert.tsx` (nouveau).
- `src/core/analyses/config.ts` (nouveau, pur) : forme du bloc et `validateAnalysesBlock`.
- `src/backend/modules/analyses/index.ts` : `hasProjectData` (une ligne `SELECT 1 FROM analyses WHERE project_id = ? LIMIT 1`,
  modèle `documents/index.ts` l. 390) et `validateMethodBlock` (crochet existant, `src/backend/modules/types.ts` l. 765, modèle
  `procurement`). Rien d'autre.
- `docs/guide/06-risques-budget.md` (section du chantier, l. 493-497) : « dans chaque projet quelle que soit sa méthode » corrigé ;
  `docs/guide/03-methodes-studio.md` : **non attribué** ; la phrase sur la case du Studio va dans la section du chantier, ou en
  Demande R-2 si la coordination veut une ligne au chapitre du Studio.
- `src/core/methods/**` : **non touché** (aucune version nouvelle, règle 1 b).
- Passages bornés sur trois e2e d'autres responsables (`tranche1.spec.ts` l. 192-196, `onglets-plus.spec.ts` l. 37,
  `ux-six-familles.spec.ts` l. 87-88) : voir « Essais rouges d'abord ». *(Orchestrateur, moment A, D-264, après relecture.)*

**Contrats partagés touchés** : aucun (`modules` est déjà un enregistrement libre du contrat des méthodes ; le contrôle passe par
le crochet du module).

**Essais rouges d'abord**

- Unitaires (`tests/unit/bao22-*.test.ts`) : `validateAnalysesBlock` — `{}` accepté, `{ x: 1 }` refusé avec une phrase.
- Unit-web (`tests/unit-web/bao22-*.test.tsx`) : `isAvailable` — `builtin.simple` sans données : absent ; `builtin.simple` avec
  `moduleData.analyses` : présent ; `pret.hybride@1.0.0` : présent ; méthode d'espace avec le bloc : présente ; sans le bloc :
  absente ; case du Studio : bloc ajouté puis retiré. Mutations : règle 1 b retirée, règle 1 c retirée, bloc ignoré.
- Intégration (`tests/integration/bao22-analyses.test.ts`) : `projects.get` rend `moduleData.analyses` vrai après une analyse,
  faux avant ; méthode avec `modules.analyses: { x: 1 }` refusée à la publication.
- E2E sur le produit construit (`tests/e2e/bao22-analyses.spec.ts`) : projet sur la méthode simple : pas d'onglet ; projet sur une
  méthode de la bibliothèque : onglet ; méthode copiée dans le Studio avec la case cochée : onglet.
- **Essais qui rougiront, nommés dès maintenant, avec passage borné accordé à BAO-22 par la coordination** *(Orchestrateur, moment A, D-264, après relecture.)* (lignes
  vérifiées dans `integ-g54`) — chaque passage : la seule attente citée, rien d'autre :
  - `tests/e2e/tranche1.spec.ts` l. 192-196 (projet sur la « Méthode vierge », l. 191) : retirer « Analyses » de la famille
    « Pilotage » attendue (l. 196) et corriger le commentaire l. 192 (fichier COORD) ;
  - `tests/e2e/onglets-plus.spec.ts` l. 37 (liste `TOUS` de la méthode simple, l. 33-37) : retirer « Analyses » (fichier
    d'**ONGLETS-PLUS, actif** : la coordination l'annonce au journal de sa fiche, P-6) ;
  - `tests/e2e/ux-six-familles.spec.ts` l. 88 (méthode simple) : retirer « Analyses » et corriger le commentaire l. 87 (COORD) ;
  - `tests/e2e/bao22-analyses.spec.ts` l. 38 (fichier du chantier ; `radio` « Méthode simple ») : le projet est créé sur une méthode
    `pret.*` importée (`methods.importDefinition`, comme `bao13-modeles-livrables.spec.ts` l. 32-33), pour que l'onglet y soit.
  Autres essais qui listent les onglets d'une méthode simple (garde `tests/unit/onglets-projet-garde.test.ts` compris) : à rejouer ;
  un rouge de plus pour cette seule raison va en demande avec sa ligne exacte.
- Deux postes : **sans objet** (aucune donnée nouvelle ; le bloc voyage avec la méthode, chemin existant).

**Export anonymisé et rejeu** : rien de nouveau (table `analyses` inchangée ; `hasProjectData` est une lecture).

**Limite à écrire** *(levée par la relance 1 de R-1 : demande D1 accordée et faite)* : une **copie** d'une méthode de la bibliothèque faite dans le Studio reçoit une clé `user.*`
(par `methods.createDraft`, `src/backend/modules/core/methods.ts` l. 421-440, appelé par `src/renderer/features/studio/CreateDialogs.tsx`
l. 96-97 ; **et non** `suggestKey` de `src/backend/modules/studio/packs.ts` l. 273, cible fausse corrigée, constat m1 de la relecture) : sans la case cochée, ses nouveaux projets n'ont plus l'onglet. Proposition : le
Studio coche la case d'office à la copie d'une méthode `pret.*` — fichier de la coordination, **Demande R-1** (sinon limite au
guide).

### Étape future, non lancée — dessin d'Ishikawa et de la matrice, « au choix de l'utilisateur »

Décision : « les deux laisser le choix a l'utilisateur celons ces préférences ». Ligne « À faire » : « dessin au choix : chantier
à part ». **Ce chantier n'est pas lancé par cette relance** ; il sera ouvert par une fiche à part (proposé : `ANALYSES-DESSIN`,
moment A propre), après R-1 intégrée.

- Ce qu'il fera (proposition) : sur une Ishikawa ou une matrice, un choix « Tableau » / « Dessin » **gardé par personne** (une
  préférence d'affichage, `ui.setPreferences`, jamais une donnée de l'analyse) ; le dessin est **une vue calculée** des mêmes
  données (aucune seconde source).
- **Réemploi de SCHEMAS : oui, pour l'Ishikawa.** Le modèle de schéma du produit (`src/core/diagrams/model.ts` : nœuds, liens,
  arbre sans cycle, positions bornées) suffit pour une arête de poisson (effet, familles, causes), positions calculées par une
  aide pure ; l'écrivain SVG unique (`src/core/diagrams/svg-writer.ts`, « le seul chemin par lequel un schéma devient une image »)
  et la figure de l'impression (`figures` de `src/core/documents/print-html.ts`, CH-131) donnent l'image et le PDF. Une sorte
  nouvelle (`kind`) du modèle, si elle est nécessaire, est un ajout au fichier de SCHEMAS (passage à demander, CH-141).
- **Réemploi de TABLEAU-BLANC : non.** C'est un dessin libre (formes, notes, crayon) gardé comme un document : y recopier une
  Ishikawa créerait une seconde source qui diverge des données de l'analyse.
- **Matrice de décision** : le « dessin » le plus proche des outils existants est un graphique des scores par l'enveloppe de BAO-6
  (`src/renderer/components/chart/**`, CH-136 : BAO-19 seul titulaire des ajouts), pas un schéma : à préciser au propriétaire
  (question 6).
- Niveau prévu : N1. Préalables : R-1 intégrée ; SCHEMAS intégré (fait) ; tour sur CH-131 seulement si l'export PDF du dessin est
  dans sa mission.

### Chevauchements avec les autres relances de D-264

- **Méthodes de la bibliothèque** (relance 5, fiche `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`) *(Orchestrateur, moment A, D-265, renommage de la fiche.)* : la règle 1 b (bibliothèque = onglet présent, option A tranchée par la coordination) ne demande
  **aucune** version nouvelle : les dix versions nouvelles de la bibliothèque (D-265, « Partout, en un lot ») ne portent pas
  `modules.analyses` ; aucun ordre à respecter entre les deux. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* *(Orchestrateur, moment A, D-264, après relecture.)*
- **BAO-16** : aucun (l'onglet « Analyses » n'a pas d'encart de tableau de bord). **BAO-24, BAO-4, BAO-9** : aucun.
- Hors de cette liste : **ONGLETS-PLUS** (un onglet de moins sur les méthodes simples : la barre et ses essais de place ne cassent
  pas, à rejouer) ; **SCHEMAS / TABLEAU-BLANC** pour l'étape future seulement.

### Questions nouvelles au propriétaire

Question 5 (« comment le produit sait-il qu'une méthode est complète ? ») **retirée** : la coordination tranche l'option A (règle
1 ci-dessus). *(Orchestrateur, moment A, D-264, après relecture.)*
6. **« Dessin » d'une matrice de décision** — **reportée au moment A du chantier du dessin** (`ANALYSES-DESSIN`, non lancé) ; elle
   n'est pas posée maintenant. Options gardées pour ce moment-là : (A, recommandée) un graphique des scores (barres), à côté du
   tableau ; (B) une grille colorée (carte de chaleur). L'option « pas de dessin pour la matrice » est **retirée** : elle contredit
   « les deux » (D-264, question 1). *(Orchestrateur, moment A, D-265, après relecture.)*

Questions **1, 2, 3 : répondues (D-264)**.

## Demandes au coordinateur

- **BAO-22-D1 (à accorder avant l'étape 3)** : ajouter `analyses` à `PRINT_MODULES` (`src/backend/app/print-gate.ts` l. 42 ;
  coordination, une ligne, plus les essais qui figent cette liste). Sans cet accord, `ctx.print.htmlToPdf` refuse le module
  (`FORBIDDEN`) et l'export PDF du dossier attend BAO-16. Constat de la relecture indépendante du moment A.
- **BAO-22-D2 (intégration, règle 11)** : figer `analyses.0001_init` dans `tests/unit/migrations-frozen.test.ts` (rouge sur la
  branche, attendu : « Migrations absentes de toute liste figée : analyses.0001_init »).
- **BAO-22-D3 (liste figée, `tests/integration/sync-dossier-recuperation.test.ts`, essai « (20 bis) »)** : la méthode `update` nouvelle
  `analysis.update` doit y recevoir sa recette. Recette **essayée localement (verte, 1/1), puis retirée** du fichier :
  `const analysis = await a.call('analysis.create', { projectId: s.alpha, kind: 'swot', title: 'Analyse initiale' });` avant `const rev = …`,
  et `'analysis.update': () => ({ projectId: s.alpha, id: analysis.id, rev: rev('analyses', analysis.id), title: '  Analyse changée  ', data: { strengths: ['Force saisie'], weaknesses: [], opportunities: [], threats: [] } }),`.
- **BAO-22-D4 (libellés du genre et des actions, trois listes d'autres responsables)** : genre d'événement nouveau `analysis` et actions
  `analysis.created`, `analysis.updated`, `analysis.archived`, `analysis.restored`. Rouges sur la branche :
  `tests/integration/tl2-historique-api.test.ts` (`HISTORY_KINDS`, `src/core/contracts/api/core.ts`, à compléter de `'analysis'`),
  `tests/integration/w4-1-journal-genres.test.ts` (`ENTITY_KIND_LABELS`, `src/backend/modules/backup/audit.ts`, proposition « Analyse »),
  `tests/unit-web/aud-8-journal-actions.test.ts` (`src/core/journal/action-labels.ts`, proposition « Analyse » pour les quatre actions).
  L'historique du projet (`history-text.ts`, aucun passage) affiche en attendant le résumé lisible du module (« Analyse SWOT créée ») avec le
  code de l'action comme libellé : proposition, `MODULE_LABELS.analysis = 'analyse'` ou le libellé du Journal ci-dessus.
- **BAO-22-D5 (liste figée, `tests/integration/cal-pret-fichier.test.ts` l. 84)** : la table `analyses` est reprise dans le fichier du projet
  (voulu, classée « reprise » par `f1a-classement-tables`, vert) : le compte « 53 au lieu de 52 » de cet essai devient 54 au lieu de 53.

- **BAO-22-D6 (après l'intégration de BAO-19)** : le graphique de Pareto n'a ni courbe ni unité « nombre » (le modèle commun ne les a pas
  encore ; BAO-19 les ajoute seul). Livré **sans courbe** : part et part cumulée en barres (pour cent), repère à 80, nombres et cumul dans le
  tableau de l'onglet. Une fois BAO-19 intégré, une petite reprise dans `src/renderer/features/analyses/pareto-chart.ts` seulement : part cumulée
  en courbe, nombres en barres avec l'unité « quantité ». Aucun fichier commun touché par BAO-22.

- **BAO-22-D7 (zone SD, `src/backend/modules/sync/service.ts`, relance 3)** : réaligner une analyse dont l'**archivage** (ou la restauration) a été
  refusé au point. Constat, figé par `tests/integration/bao22-deux-postes.test.ts` (deuxième essai, « Limite constatée ») : B archive une analyse
  (rev 1 → 2) ; A la modifie sur la rev 1 et arrive le premier au point ; l'archivage de B est refusé au point (`CONFLICT`), reste `refused` dans
  `sync_ops` de B, n'ouvre aucun conflit et n'est pas défait : l'analyse reste archivée sur B seulement (`archived_at` non nul sur B, nul au point et
  sur A). La modification de A s'applique bien sur B (révision réalignée par la relance 3). Le module ne peut pas défaire seul cet archivage : rien
  ne lui dit, au rejeu d'une opération reçue, qu'une écriture locale a été refusée. Demande, au choix du responsable de SD : (a) traiter un refus
  d'`analysis.archive` ou `analysis.restore` comme le refus d'un changement de façon de compter, `noteModeChangeRefused` (`sync/service.ts` ≈ l. 2571,
  appelé ≈ l. 2998) : `realign_requested` posé, la copie reprend l'état du point en fin de synchronisation, l'écriture refusée versée au dossier de
  récupération ; ou (b) une règle commune à toutes les tables de module répliquées (une écriture refusée au point demande le réalignement des lignes
  qu'elle a touchées), dont les analyses ne seraient qu'un cas. Essai attendu : dans le deuxième essai, après `settle`, `onB.archived_at` nul comme au
  point (les deux lignes `expect(onB.archived_at).not.toBeNull()` et suivantes à retourner par le responsable de SD, qui m'en avertit). En attendant,
  le guide (`docs/guide/06-risques-budget.md`, section « Analyses du projet ») dit où l'analyse reste archivée et comment la restaurer ; la
  restauration faite sur B est acceptée au point et rend l'analyse identique partout (même essai).

- **BAO-22-R1-D1 — accordée par la coordination (application de D-264 « Selon la méthode ») et faite (relance 1 de R-1, voir « Journal »).**
  Cible corrigée (constat m1) : le bouton « Copier » du Studio passe par `methods.createDraft` (`src/backend/modules/core/methods.ts`
  l. 421-440, appelé par `src/renderer/features/studio/CreateDialogs.tsx` l. 96-97), **pas** par `suggestKey` (`packs.ts` l. 273) ; passage
  borné accordé dans `createDraft` seulement. Texte d'origine, pour mémoire : à la copie d'une méthode
  `pret.*` dans le Studio (clé `user.*`), ajouter `modules.analyses: {}` au brouillon (la case du Studio arrive cochée), pour que les
  projets de la copie gardent l'onglet comme la méthode d'origine. Une ligne, par l'aide `withAnalysesTab(def, true)` de
  `src/core/analyses/config.ts`. En attendant : limite écrite au guide (« cochez-la avant de publier la copie »), essai
  `tests/unit-web/bao22-onglet-methode.test.ts` (« Copie d'une méthode de la bibliothèque … sans la case : absent »), à retourner avec la reprise.
- **BAO-22-R1-D2 — accordée et faite (relance 1 de R-1)** : un paragraphe « Onglet « Analyses » » ajouté à la partie « Types d'éléments et
  champs » de `docs/guide/03-methodes-studio.md` (ajout seul). Texte d'origine (Demande R-2, guide du Studio, non attribué) : si la coordination veut une ligne sur la case
  « Onglet « Analyses » dans les projets de cette méthode » au chapitre du Studio ; elle est aujourd'hui décrite seulement dans la section
  « Analyses du projet » de `docs/guide/06-risques-budget.md`.

## Questions au propriétaire

> **D-264 (2026-11-20)** : questions 1, 2 et 3 répondues (D-264) ; question 6 reportée au moment A du chantier du dessin (la 5 est retirée, option A tranchée par la coordination) — voir la section « Relance D-264 (moment A du 2026-11-20) ».

1. **Ishikawa et matrice : tableau, ou dessin ?** Proposition appliquée en attendant : des tableaux dans ce chantier (rapides,
   accessibles, sans dépendance). Un dessin en arêtes de poisson pourrait venir plus tard, sur la base des schémas (SCHEMAS),
   dans un petit chantier à part.
2. **Où voir les analyses ?** Proposition appliquée en attendant : un onglet « Analyses » dans chaque projet, quelle que soit sa
   méthode (aucun réglage du Studio), à la fin du groupe « Pilotage » (ordre 38). Autre choix : seulement si la méthode l'active, comme le
   budget et les risques.
3. **Pareto comptée : plus de 50 catégories ?** (relance 1, 2026-11-19) Un champ à options qui donne plus de 50 catégories ne tient pas dans une
   Pareto (borne de 50). Appliqué en attendant : le comptage est **refusé tout de suite**, avec une phrase (« choisissez un autre champ, ou saisissez
   les catégories à la main »), et **rien n'est regroupé**. Autre choix possible : garder les 49 premières et regrouper le reste dans une catégorie
   « Autres » (avec sa composition dite à l'écran), ou relever la borne. Décision au propriétaire.
4. **Historique d'une modification : garder le nouveau contenu, ou seulement le résumé ?** (relance 2, 2026-11-19) Appliqué en attendant (relance 1) :
   `changes` garde le titre avant et après, et pour le contenu `before: null` et `after` = le contenu nouveau entier (≈ 64 Kio au plus, répliqué).
   **Proposition à confirmer** : ne garder que le résumé (« Analyse SWOT modifiée ») et la clé changée, **sans** le contenu (ni avant ni après).
   Gain : un événement court, aucun texte saisi recopié dans l'historique répliqué. Coût à peser : le dossier de récupération verse aujourd'hui
   `after` pour `data` (règle `update(trim('title'), 'data')` de `recovery-fields.ts`, recette D3) ; sans contenu dans `changes`, il faudrait que ce
   dossier lise l'opération elle-même (paramètres `data`) — à vérifier avec le responsable de SD avant d'appliquer. Rien n'est changé tant que le
   propriétaire n'a pas répondu.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — **étape 1a livrée (socle et SWOT)**, vérifiée et poussée seule.
- UC : rattachement UC-17, UC-18, UC-19 (aucun UC clos, aucun UC ne décrit ces outils).
- Fichiers attribués créés : `src/core/analyses/model.ts` (sortes, bornes, schéma strict SWOT, refus en français),
  `src/core/contracts/api/analyses.ts`, `src/backend/modules/analyses/{index,migrations,service}.ts` (migration `analyses.0001_init`, une seule
  table, `CHECK` des cinq sortes ; sortes non livrées refusées avec une phrase), `src/renderer/features/analyses/{index.tsx,AnalysesTab.tsx,editors.tsx,data.ts,analyses-text.ts,analyses.css}`,
  `tests/integration/bao22-analyses.test.ts`, `tests/unit-web/bao22-droits.test.ts` (fichier `.test.ts` : la configuration des essais n'inclut
  pas `.test.tsx`), `tests/e2e/bao22-analyses.spec.ts`.
- Ajouts dans les fichiers partagés (lignes nouvelles seulement) : `src/backend/modules/registry.ts` (import, `analysesModule,` avant
  `techLogModule`) ; `src/renderer/features/registry.ts` (import, `analysesFeature,` en fin de `FEATURES`) ; `src/core/contracts/api/index.ts`
  (import, `analysis: analysisParams,` commenté en fin de `API_MODULE_PARAMS` ; **lignes prolongées** : `& AnalysesApi` au bout de `ApiSpec`,
  `analysisParams` et `AnalysesApi` au bout des deux lignes d'export) ; `src/core/access/catalog.ts` (bloc « Chantier BAO-22 », après
  `'checklist.counts'`, lectures `r(…, 'projects', project())`, écritures `w(…, 'projects', project())`, aucun groupe nouveau) ;
  `src/backend/modules/sync/recovery-fields.ts` (bloc « BAO-22 (D-259) » après `'checklist.markConverted'` : `create(trim('title'), 'data')`,
  `update(trim('title'), 'data')`, `none()` pour archiver et restaurer) ; `tests/integration/f3b-garde-inventaire.test.ts` (bloc « BAO-22 (ajout
  seul) » : `MODULE_DIR.analysis`, `BY_SERVICE.analysis` = les quatre écritures) ; `docs/guide/06-risques-budget.md` (section « Analyses du
  projet » en fin de chapitre).
- Contrat : `analysis.list`, `get`, `create`, `update` (`rev` obligatoire), `archive`, `restore` (jamais de suppression, D-64). Chaque appel porte
  `projectId` (cible d'accès du catalogue). Analyse archivée : non modifiable (`IMMUTABLE`). Événements `analysis.*`, genre `analysis`, résumé
  « Analyse SWOT créée/modifiée/archivée/restaurée », changements par clé `title` et `data`.
- Vérifications exécutées :
  - rouge d'abord : `npx vitest run tests/integration/bao22-analyses.test.ts` avec le module retiré du registre → 10 échecs sur 10
    (« Opération inconnue : analysis.create ») ; puis vert 10/10 (un écart de phrase corrigé : case inconnue de la SWOT).
  - `npx vitest run tests/unit-web/bao22-droits.test.ts` → 10/10 (liste par `callIfAllowed`, droit par `permissionFor`, aucun appel d'écriture
    ni de lecture refusée ; lecture seule sans bouton ni champ ; projet clos, copie, copie rendue).
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` après `node scripts/build.mjs` → 1/1 (créer,
    remplir, enregistrer, archiver, restaurer, **relancer** et relire, projet clos sans bouton ni champ).
  - inventaires : `f3b-garde-inventaire`, `recovery-fields-inventory`, `f1a-classement-tables` (table classée « reprise »),
    `presets-sans-assistant`, `connectors-portees`, `sync-portees-*`, `sync-references-portees`, `connectors-usage-guard-catalogue` → verts.
  - export anonymisé (essai `bao22-analyses`) : `created_by`, `updated_by`, `archived_by` pseudonymisés, nom d'un autre compte cité dans le
    titre et le contenu remplacé → vert : **aucune demande** sur `anonymize.ts`.
  - suite entière `npx vitest run tests/unit tests/integration tests/unit-web` : 1 637 fichiers verts, 12 rouges. Six sont **préexistants**
    (vérifiés sur la base `9f965d0` dans un arbre séparé : mêmes 19 échecs ONE/formats, composant ONE non préparé ici). Six sont des listes
    figées d'autres responsables, rouges par l'ajout du module : `migrations-frozen` (D2), `sync-dossier-recuperation` (D3), `tl2-historique-api`,
    `w4-1-journal-genres`, `aud-8-journal-actions` (D4), `cal-pret-fichier` (D5). Non modifiés (règle de la fiche).
  - mutations tuées (4) : contrôle de `rev` retiré de `update` (1 échec) ; `assertWritable` retiré de `create` (2 échecs : projet clos, copie
    rendue) ; `projectWritable` retiré du droit d'écrire à l'écran (1 échec) ; borne de 50 lignes portée à 500 (1 échec).
  - `npm run typecheck`, `npm run lint:boundaries` : verts. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` (début et fin) :
    aucun chevauchement (deux UC partagés « à examiner », déjà connus).
- Limites : l'historique du projet affiche le code de l'action en libellé (D4) ; la matrice de décision (1b) attend l'étape 2 de BAO-17 ; le
  dossier d'opportunité (3) attend D1 ; une modification concurrente sur deux postes suit la règle de `rev` (refus `CONFLICT` au rejeu, versé au
  dossier de récupération), comme les communications.
- Décisions ouvertes : questions 1 et 2 au propriétaire (propositions appliquées en attendant).
2026-11-19 — **étape 2 livrée (Pareto et Ishikawa)**, vérifiée et poussée seule (BAO-19 non intégré à cette date, vérifié sur
`origin/claude/scr-integration` `974199a` : `ChartUnit` sans unité « nombre », aucune courbe → livré sans courbe, demande D6).
- Fichiers attribués : `src/core/analyses/model.ts` (schémas stricts Pareto et Ishikawa, libellés distincts sans casse, six familles proposées,
  `DELIVERED_KINDS` = SWOT, Pareto, Ishikawa), `src/core/analyses/pareto.ts` (nouveau : `computePareto`, calcul du repère en entiers ;
  `countableFields`, `countParetoFromItems`), `src/renderer/features/analyses/{ParetoContent.tsx,IshikawaContent.tsx,pareto-chart.ts}` (nouveaux),
  `editors.tsx`, `data.ts` (`loadArchivedIds` par `callIfAllowed('board.getArchive')`), `analyses-text.ts`, `analyses.css` ;
  essais `tests/unit/bao22-pareto.test.ts`, `tests/integration/bao22-pareto-ishikawa.test.ts`, `tests/unit-web/bao22-pareto-ecran.test.ts`,
  `tests/e2e/bao22-analyses.spec.ts` (second parcours), `tests/unit-web/bao22-droits.test.ts` (sortes offertes). Aucun fichier partagé touché à
  cette étape, sauf la section du guide (complétée).
- Pareto : tri décroissant (égalité : ordre de saisie, « à égalité »), part, part cumulée, repère des 80 % (la ligne qui atteint 80 % comprise),
  total nul sans part. Comptage depuis `ctx.items` seulement, un type et un champ à options ; corbeille écartée (`deletedAt`, et ces éléments ne sont
  déjà pas dans `ctx.items`) ; cartes archivées écartées par la lecture `board.getArchive` **sous `callIfAllowed`** (sans le droit : comptage refusé
  avec une phrase, aucun appel) ; « Sans valeur » ; résultat recopié avec sa date, « Compter à nouveau ». Graphique par l'enveloppe BAO-6 (`Chart`,
  description et tableau équivalent), sans courbe. Ishikawa : effet, familles, causes ; montrée en tableau (question 1).
- Vérifications exécutées :
  - `npx vitest run tests/unit/bao22-pareto.test.ts` → 10/10 (valeurs écrites à la main : 50/25/15/10, 80 % atteint exactement, égalités, tiers
    arrondis 33,3/66,7, total nul). Un écart corrigé avant le vert : espace insécable de `toLocaleString` dans la phrase de refus (nombre écrit en dur).
    Rouge préalable : ce calcul pur a été écrit avant son essai ; le rouge est prouvé par les mutations ci-dessous (limite dite).
  - `npx vitest run tests/integration/bao22-pareto-ishikawa.test.ts` → rouge d'abord sur une phrase attendue (origine absente), attendu corrigé,
    puis 4/4 ; `tests/unit-web/bao22-pareto-ecran.test.ts` et `bao22-droits.test.ts` → 20/20.
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` → rouge d'abord (message
    « 2 écartés » attendu, « 1 écarté » rendu : l'élément à la corbeille n'est pas dans les éléments de l'écran ; attendu corrigé), puis **2/2** :
    Pareto comptée depuis six actions (une à la corbeille, une archivée), tableau et graphique, Ishikawa saisie, **relance** et relecture des deux.
  - `npx vitest run tests/unit tests/unit-web` → mêmes rouges qu'à l'étape 1a (préexistants ONE/formats ; `migrations-frozen` D2 ; `aud-8` D4),
    aucun nouveau. `npm run typecheck`, `npm run lint:boundaries` : verts. `check-overlaps --statique --chantier BAO-22` : aucun chevauchement.
  - mutations tuées (5) : repère `>=` → `>` (1 échec) ; cartes archivées non écartées (1) ; égalité vue d'un seul côté (2) ; `board.getArchive`
    appelé sans `callIfAllowed` (1) ; doublon de catégorie accepté (2).
- Limites : graphique sans courbe (D6) ; Ishikawa en tableau, sans dessin (question 1) ; un comptage dépend des éléments que l'écran lit (un compte
  qui ne lit qu'une partie des éléments compte cette partie) ; « écartés » ne compte que les cartes archivées (les éléments à la corbeille ne sont
  pas dans les éléments de l'écran) ; libellés du Journal et de l'historique toujours en attente (D4).
- Décisions ouvertes : questions 1 et 2 au propriétaire ; étape 1b (après l'étape 2 de BAO-17) ; étape 3 (après D1).
2026-11-19 — **relance 1** (relecture adverse indépendante « à corriger »), partie de `claude/bao-22-analyse` (`f473596`). Étapes 1b et 3 non
touchées. Conteneur sans dépendances au départ : `npm ci` (fichier de verrouillage inchangé) avant le premier `npm run typecheck`.
- **1. `assertWritable` au rejeu** — fait. `src/backend/modules/analyses/service.ts:92` (`replayed` = `callInfo().replayed`), `:103` (projet lu,
  `assertWritable` à l'origine seulement, comme `boards/service.ts:96`), `:132` (borne des 200 analyses à l'origine seulement). Essai
  `tests/integration/bao22-analyses.test.ts:280` (« rejeu : projet clos… ») par le module de synchronisation réel (`capture.replay`, source
  `received`) : modification, archivage, restauration et création rejoués sur un projet clos, appliqués ; hors rejeu toujours `FORBIDDEN` ; création
  rejouée au-delà de 200 appliquée, hors rejeu refusée. Rouge d'abord : **2 échecs sur 12** (`ok: false` aux deux rejeux) ; vert 12/12.
  Limite : comme `boards`, une copie rendue ou un projet à la corbeille ne refusent pas non plus une opération rejouée (règle « jamais au rejeu »).
- **2. Second « Enregistrer »** — fait. `src/renderer/features/analyses/editors.tsx:41` (l'éditeur garde la dernière version connue), `:73` (et
  archiver, restaurer : révision `current.rev`, version rendue reprise), `:56` (version plus récente reçue d'ailleurs : reprise si rien n'est saisi,
  sinon saisie gardée, message et bouton « Reprendre la version enregistrée », `:96`) ; `AnalysesTab.tsx:115` (clé `selected.id`, l'éditeur n'est
  plus recréé à chaque révision : « Enregistré. » reste visible). Essai e2e `tests/e2e/bao22-analyses.spec.ts` (premier parcours) : « Enregistré. »
  visible après le rechargement de la liste, puis deux enregistrements de suite sans rouvrir (`data-rev` 3 puis 4, aucun « modifiée entre-temps »),
  valeur relue. Rouge d'abord (construit avec l'ancien éditeur) : **1 échec, 1 réussi** (« Enregistré. » introuvable) ; vert **2/2**. Pas de DOM
  simulé dans les essais d'écran : la preuve est l'e2e sur le produit construit.
- **3. Pareto de plus de 50 catégories** — fait, sans regroupement. `src/core/analyses/pareto.ts:173` (`paretoCountProblem`), appelé au comptage
  `ParetoContent.tsx:147` : la phrase est dite tout de suite, rien n'est recopié. Question 3 au propriétaire inscrite. Essai
  `tests/unit/bao22-pareto.test.ts:139` (60 catégories refusées avec la phrase ; 60 options dont 50 comptées : acceptées et valides au schéma).
- **4a. Essai du projet clos** — fait : `tests/integration/bao22-analyses.test.ts:167-168` attend `FORBIDDEN` et `PROJECT_CLOSED_PHRASE`.
  Resserrement d'une attente : vert dès l'écriture (le code rendait déjà ce refus), donc pas de rouge propre.
- **4b. Taille de `events.changes`** — vérifié : **aucune borne** (`src/backend/workspace/session.ts:441-460`, `JSON.stringify(input.changes)` sans
  contrôle ; rien côté réplication pour ce champ). Fait : le contenu d'avant n'est plus gardé (`before: null`), l'après l'est
  (`service.ts:166-169`) : au plus ≈ 64 Kio au lieu de ≈ 128 Kio. Le résumé seul n'a pas été retenu : le dossier de récupération verse `after` pour
  `data` (règle `update`, `recovery-fields.ts`) ; recette D3 **réessayée localement avec `before: null` : verte (1 réussi, 21 sautés), puis
  retirée** (fichier inchangé). Essai `bao22-analyses.test.ts:173` : rouge d'abord **1 échec sur 13**, vert 13/13. Limite : l'historique ne montre
  plus l'ancien contenu (il montrait déjà le résumé du module).
- **4c. Date locale** — fait : `analyses-text.ts:13` (`localDayText`, jour du fuseau du poste par `toIsoDate`), employé `ParetoContent.tsx:32`,
  `AnalysesTab.tsx:79`, `editors.tsx:89-90` (même défaut dans l'en-tête de l'éditeur). L'heure du comptage reste rangée en ISO (instant exact).
  Essais `tests/unit-web/bao22-pareto-ecran.test.ts:135` (fuseau `Europe/Paris` par `vi.stubEnv` dans l'essai : 23 h 30 UTC le 19 → « 20/11/2026 ») et
  garde de source (aucun `At.slice(0, 10)` dans les écrans des analyses).
- **4d. « Sans valeur » écrit** — fait : `pareto.ts:155` ; une valeur écrite « Sans valeur » (option ou hors méthode) reste sa catégorie, les champs
  vides vont alors dans « Sans valeur (champ vide) » (`model.ts:138`). Essai `bao22-pareto.test.ts:127`.
- **4e. Instantané partiel** — fait : `data.ts:37` (`readsAllItems` : `items.list` accordé sans condition par `permissionFor`, sans appel
  `items.list`, et projet qui n'est pas une copie) ; origine marquée `partial: true` (`model.ts:126`, schéma strict `:154`, jamais `false`) ;
  phrase à l'écran au comptage et dans l'analyse (`ParetoContent.tsx:36`, `analyses-text.ts:40`). Essais `bao22-pareto-ecran.test.ts` (relance 1) et
  `bao22-pareto.test.ts` (schéma). Limite : dans le produit actuel, un compte à lecture partielle n'ouvre pas la page du projet (`PartialReadNotice`) ;
  le marquage vaut pour la vue partielle à venir et pour une copie.
- Rouges de la relance (sortie gardée) : `tests/unit/bao22-pareto.test.ts` **3 échecs sur 12** ; `tests/unit-web/bao22-pareto-ecran.test.ts`
  **4 échecs sur 14** ; puis verts 12/12 et 14/14.
- Mutations tuées (6) : `!this.replayed` retiré de `writableProject` (1 échec) ; retiré de la borne (1) ; `before` entier remis (1) ; `<=` → `<`
  dans `paretoCountProblem` (1) ; libellé « champ vide » retiré (1) ; copie non dite partielle (1).
- Commandes exécutées (décomptes recopiés de la sortie) :
  - `npm run typecheck` au début (après `npm ci`) : sortie 0 ; à la fin : sortie 0. `npm run lint:boundaries` : « Frontières d'architecture :
    conformes. »
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` au début et à la fin : « Verdict : aucun chevauchement trouvé » (deux
    points « à examiner par la revue », déjà connus).
  - `npx vitest run` sur `bao22-pareto`, `bao22-analyses`, `bao22-pareto-ishikawa`, `bao22-droits`, `bao22-pareto-ecran`, `f3b-garde-inventaire`,
    `recovery-fields-inventory`, `f1a-classement-tables`, `connectors-portees` : **9 fichiers, 98 essais réussis**.
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` : **2 passed**.
  - `npx vitest run tests/unit tests/unit-web` : **6 fichiers en échec, 851 réussis, 2 sautés (859) ; 16 essais en échec, 10 542 réussis, 72 sautés**.
    Les mêmes qu'avant : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` (lecteur OneNote, composant
    `build/one` absent du conteneur, connus), `migrations-frozen` (D2), `aud-8-journal-actions` (D4). Aucun nouveau.
- Non fait ici (orchestrateur) : D1 à D6, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`. Guide : section « Analyses du projet »
  complétée (enregistrements successifs, version reprise, « champ vide », plus de 50 catégories, comptage partiel, date du poste, rejeu, historique).
- Décisions ouvertes : questions 1, 2 et 3 au propriétaire ; étape 1b (après l'étape 2 de BAO-17) ; étape 3 (après D1).
2026-11-19 — **relance 2** (relecture de suivi indépendante « à corriger »), partie de `claude/bao-22-analyse` (`0c84863`, relance 1). Étapes 1b
et 3 non touchées. Conteneur sans dépendances au départ : `npm ci --ignore-scripts` (sortie 0) avant le premier `npm run typecheck`.
- **1. Révision et garde « archivée » au rejeu** — fait. `src/backend/modules/analyses/service.ts:125` (`acceptedByPoint` =
  `callInfo().replaySource === 'received'`), `:130` (`checkRev` sauté), `:169` (garde `IMMUTABLE` sautée) ; en-tête `:4-5`. **Choix** : sauté
  seulement pour une opération **reçue du point** (déjà acceptée), pas pour tout rejeu (`replayed`) : au point (source `'point'`), la révision reste
  contrôlée, et c'est elle qui refuse l'écriture périmée de B. Sauter aussi au point casserait l'ordre convenu (mutation M3 ci-dessous : le point
  accepte alors l'écriture de B par-dessus celle de A). Aucune demande au coordinateur n'est donc nécessaire. Essai nouveau
  `tests/integration/bao22-deux-postes.test.ts` (deux postes et un point réels, forme de `checklists-deux-postes`) :
  - `:103` B modifie localement (rev 2), A modifie sur la rev 1 et synchronise le premier, puis synchronisations croisées : titre et contenu de A au
    point, **ligne identique sur A, B et le point**, aucune opération reçue en échec, l'écriture de B `refused` au point (`:120`).
  - `:123` B archive localement, A modifie sur la rev 1 : le contenu de A s'applique sur B, aucune opération reçue en échec. **Limite constatée et
    écrite dans l'essai** (`:136-139`) : l'archivage de B, refusé au point, reste `refused` sur B et l'analyse **reste archivée sur B seulement**
    (point et A : non archivée). C'est le traitement commun d'une écriture refusée par la synchronisation (présentée, renvoyable par `resendWith`,
    aucun conflit inscrit), hors des fichiers attribués ; pour les éléments, `realign` (`sync/service.ts` ≈ l. 3446-3452) restaure localement
    avant de rejouer, rien d'équivalent pour les tables de module. Non demandé ici : à examiner par l'orchestrateur s'il veut un réalignement
    commun des modules.
  - Rouge d'abord (code de la relance 1) : **2 échecs sur 2** ; sortie gardée : `expected [ { method: 'analysis.update', …(1) } ] to deeply equal []`,
    erreur reçue `{"code":"CONFLICT","message":"Cette analyse a été modifiée entre-temps : rechargez-la avant de l’enregistrer."}` sur B dans les
    deux cas. Vert ensuite : **2 réussis (2)**.
  - Mutations tuées (3) : garde « archivée » remise au rejeu reçu (M2 : 1 échec, 1 réussi) ; `replaySource === 'received'` remplacé par
    `replayed` (M3 : 1 échec, 1 réussi) ; saut de `checkRev` retiré (M4 : 2 échecs).
  - L'essai existant `bao22-analyses.test.ts` (« rejeu : projet clos… », source `received`, révisions concordantes) reste vert.
- **2. `before: null` dans l'historique** — proposition faite, rien de changé dans le code (aucun comportement modifié, donc pas d'essai rouge) :
  question 4 au propriétaire (« Questions au propriétaire », l. 307 : ne garder que le résumé et la clé changée, sans le contenu ; coût à vérifier
  avec SD : le dossier de récupération verse aujourd'hui `after` pour `data`). Guide : `docs/guide/06-risques-budget.md:219` dit que c'est une
  proposition qui attend l'accord du propriétaire ; `:214-217` décrit la modification concurrente sur deux postes et la limite de l'archivage refusé
  (lignes de ma section seulement, aucune phrase d'un autre chapitre touchée).
- Commandes exécutées (décomptes recopiés de la sortie) :
  - `npm run typecheck` au début : sortie 0 ; à la fin : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` au début et à la fin : « Verdict : aucun chevauchement trouvé » (« À
    examiner par la revue (2) », déjà connus).
  - `npx vitest run tests/integration/bao22-deux-postes.test.ts` : rouge **Tests 2 failed (2)**, puis vert **Tests 2 passed (2)**.
  - `npx vitest run` sur `bao22-analyses`, `bao22-pareto-ishikawa`, `bao22-deux-postes`, `bao22-pareto`, `bao22-droits`, `bao22-pareto-ecran`,
    `f3b-garde-inventaire`, `recovery-fields-inventory`, `f1a-classement-tables`, `connectors-portees` : **Test Files 10 passed (10), Tests 100 passed (100)**.
  - `npx vitest run tests/unit tests/unit-web` : **Test Files 6 failed | 851 passed | 2 skipped (859) ; Tests 16 failed | 10542 passed | 72 skipped
    (10630)**. Les mêmes qu'à la relance 1 : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` (lecteur OneNote,
    composant `build/one` absent du conteneur, connus, non touchés), `migrations-frozen` (D2), `aud-8-journal-actions` (D4). Aucun nouveau.
  - Pas d'e2e relancé : aucun écran touché à cette relance.
- Non fait ici (orchestrateur) : D1 à D6, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`.
- Décisions ouvertes : questions 1 à 4 au propriétaire ; réalignement commun d'un archivage refusé (limite ci-dessus) ; étape 1b (après l'étape 2 de
  BAO-17) ; étape 3 (après D1).
2026-11-20 — **relance 3** (relecture de suivi indépendante « à corriger »), partie de `claude/bao-22-analyse` (`75079d0`, relance 2 ; la copie
locale était en retard sur le distant : mise à jour en avance rapide avant tout travail). Étapes 1b et 3 non touchées. Conteneur sans dépendances au
départ : `npm ci --ignore-scripts` (sortie 0).
- **1. Révision décalée après le règlement** — fait.
  - `src/backend/modules/analyses/service.ts:144` (`nextRev`) : une écriture acceptée qui porte `rev` rend **toujours `rev + 1`**, à l'origine, au
    point et sur un poste qui la reçoit ; pour une opération reçue, la révision locale décalée (écriture de ce poste refusée au point) est donc
    remise sur celle du point, jamais `rev locale + 1`. Employé `:205` (modification) et `:240`, `:246` (archivage, restauration).
  - `:201-206` : une modification acceptée **sans changement ici** fait aussi avancer la révision (aucun événement) — sinon un poste dont le contenu
    local diffère garderait une autre révision que le point. Changement de comportement assumé : l'attente « ni révision ni événement » de
    `tests/integration/bao22-analyses.test.ts:74-76` devient « aucun événement, révision avancée » (révisions suivantes décalées d'un cran,
    `:78-89`).
  - `:229-241` : archiver une analyse déjà archivée (ou restaurer une analyse non archivée) **avec** `rev` contrôle la révision et la fait avancer ;
    sans `rev`, rien ne change (`bao22-analyses.test.ts:84-85`). C'est ce qui rend la restauration de B acceptée au point (point 2).
  - `:130-135` (`write`, `atInstant` comme `boards/templates.ts:97`) : l'heure écrite dans `updated_at` est celle de l'opération journalisée ;
    sans cela, l'origine et le rejeu différaient d'une milliseconde (constaté en ajoutant `updated_at` à la comparaison).
  - Essai `tests/integration/bao22-deux-postes.test.ts:54` : `ROW` compare aussi `rev`, `updated_at`, `updated_by`. `:164` nouvel essai « B modifie
    de nouveau après le règlement » : B relit la version du point (même révision), modifie, synchronise : acceptée au point, lignes identiques sur
    A, B et le point, une seule écriture refusée (la première de B) ; puis A modifie sur la révision reçue : acceptée, rien d'écrasé.
  - Rouge d'abord (code de la relance 2, sortie gardée) : **Tests 3 failed (3)** — essai 1 : ligne de B ≠ ligne du point (`rev`) ; essai 2 : ligne de
    B ≠ ligne de A dès la création (`updated_at` …078Z contre …079Z) ; essai 3 : `expected 3 to be 2` (révision de B 3, point 2). Vert ensuite :
    **Tests 3 passed (3)** ; avec `bao22-analyses` : **Tests 16 passed (16)**.
  - Mutations tuées (3) : M1 `nextRev` = `rev locale + 1` (3 échecs) ; M2 `write` sans `atInstant` (3 échecs) ; M3 restauration sans effet sans
    avance de révision (2 échecs : `bao22-analyses` et deuxième essai de `bao22-deux-postes`).
  - **Renvoi (`resendWith`) vérifié** : `src/backend/modules/sync/service.ts:4126` n'est appelé que par `sync/index.ts:612` (conflit « code de
    projet ») ; une écriture d'analyse refusée n'ouvre aucun conflit, elle **ne peut pas être renvoyée**. Le guide le promettait (« elle peut être
    renvoyée ») : corrigé, `docs/guide/06-risques-budget.md:214-217` (non renvoyée ; l'analyse prend la version du point ; la personne refait sa
    modification, acceptée partout — c'est l'essai `:164`).
- **2. Archivage divergent** — demande écrite, écart gardé, limite au guide.
  - Demande **BAO-22-D7** (« Demandes au coordinateur ») : réalignement par SD d'un archivage ou d'une restauration d'analyse refusé au point
    (forme proposée : comme `noteModeChangeRefused`, `sync/service.ts` ≈ l. 2571, ou règle commune aux tables de module), avec l'essai à retourner.
  - Essai qui fige l'écart gardé : `tests/integration/bao22-deux-postes.test.ts:137-141` (archivée sur B seulement après `settle`). Prolongé
    `:142-161` : sur B, « Restaurer » (révision lue sur B) est acceptée au point et rend les trois lignes identiques ; archiver de nouveau est accepté
    et archive partout.
  - Guide `docs/guide/06-risques-budget.md:219-223` : où l'analyse reste archivée (ce poste seulement), comment la retrouver (onglet « Analyses »,
    « Afficher les archivées », mention « archivée »), comment revenir à l'état commun (« Restaurer », puis archiver de nouveau si voulu), réalignement
    automatique demandé.
- Commandes exécutées (décomptes recopiés de la sortie) :
  - `npm run typecheck` au début : sortie 0 ; à la fin : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` au début et à la fin : « Verdict : aucun chevauchement trouvé » (« À
    examiner par la revue (2) », déjà connus).
  - `npx vitest run tests/integration/bao22-deux-postes.test.ts` : rouge **Tests 3 failed (3)**, puis vert **Tests 3 passed (3)**.
  - `npx vitest run` sur `bao22-analyses`, `bao22-pareto-ishikawa`, `bao22-deux-postes`, `bao22-pareto`, `bao22-droits`, `bao22-pareto-ecran`,
    `f3b-garde-inventaire`, `recovery-fields-inventory`, `f1a-classement-tables`, `connectors-portees` : **Test Files 10 passed (10), Tests 101 passed (101)**.
  - `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` : **2 passed**
    (relancé parce que la révision d'un enregistrement change côté service ; écran non touché).
  - `npx vitest run tests/unit tests/unit-web` : **Test Files 6 failed | 851 passed | 2 skipped (859) ; Tests 16 failed | 10542 passed | 72 skipped
    (10630)**. Les mêmes qu'aux relances 1 et 2 : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` (lecteur
    OneNote, composant `build/one` absent du conteneur, connus, non touchés), `migrations-frozen` (D2), `aud-8-journal-actions` (D4). Aucun nouveau.
- Limites : une opération reçue **sans** `rev` (archivage ou restauration appelés sans révision ; l'écran la donne toujours) avance la révision
  locale d'un cran, qui peut rester décalée ; l'archivage refusé reste divergent jusqu'à D7 ; l'écriture refusée reste présentée sur le poste mais
  n'est pas renvoyable (aucun conflit ouvert pour une analyse).
- Non fait ici (orchestrateur) : D1 à D7, question 4, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`.
- Décisions ouvertes : questions 1 à 4 au propriétaire ; D7 (réalignement d'un archivage refusé) ; étape 1b (après l'étape 2 de BAO-17) ; étape 3
  (après D1).

2026-11-20 — **Intégration D-260 (orchestrateur)**
- Relecture de suivi de la relance 3 : « à corriger ». Cause : une écriture en attente était rejouée comme reçue après un réalignement.
- Corrigé par l'orchestrateur : `analysis.update`, `analysis.archive` et `analysis.restore` sont rejouées avec leur juge (`739a4f6f`) ; essais à
  deux postes avec réalignement dans `tests/integration/d260-rejeu-juge-realignement.test.ts` (`2011aab6`, cas 1 et 2 rouges sans le correctif, verts avec).
- Un archivage reçu sur un poste qui a déjà archivé l'analyse garde la date et l'auteur du point (`be418111`, essai neuf de `bao22-deux-postes`,
  rouge puis vert) ; le commentaire de l'essai à la ligne 138 est mis d'accord avec le guide 06.
- Reste : D7 (réalignement d'un archivage refusé, zone SD), étapes 1b et 3.

2026-11-20 — **étape 1b livrée (matrice de décision)**, vague D-262, moment A. Partie de `claude/scr-integration` (`a8d14f0`), vérifiée et poussée
seule sur `claude/bao-22-analyse`. Étape 3 non commencée (attend `PRINT_MODULES`, D1). Conteneur sans dépendances au départ : `npm ci --ignore-scripts`.
- UC : rattachement UC-17, UC-18, UC-19 (aucun UC clos).
- **Fonction importée** : `weightedScores` (et les types `WeightedScoreOptions`, `WeightedStatus`) de `src/core/domain/weighted-score.ts` (BAO-17),
  appelée par `src/core/analyses/decision-matrix.ts` (`scoreDecisionMatrix`) avec en paramètres : bornes des notes 1 à 5, des poids 1 à 10,
  `missing: 'incomplete'`, `ties: { mode: 'competition', epsilon: 1e-9 }` (les mêmes que `SCORE_OPTIONS` de BAO-17). Aucun calcul de score écrit
  par BAO-22 (CH-12) : `decision-matrix.ts` ne fait que passer critères et options et rattacher les libellés. Signature convenable, import accepté
  par `npm run lint:boundaries` : aucune demande.
- **Migration** : aucune. `decision_matrix` était déjà dans `ANALYSIS_KINDS` et dans le `CHECK` de `analyses.0001_init` ; contenu dans `data`.
  Aucune méthode nouvelle (contrat, catalogue, `recovery-fields`, inventaires inchangés).
- Fichiers attribués : `src/core/analyses/model.ts` (bornes `MATRIX_SCORE_BOUNDS`, `MATRIX_WEIGHT_BOUNDS`, 20 critères et 20 options au plus,
  schéma strict `decisionMatrixSchema` avec phrases, `decision_matrix` ajoutée à `DELIVERED_KINDS`, contenu vide `{ criteria: [], options: [] }`),
  `src/core/analyses/decision-matrix.ts` (nouveau), `src/renderer/features/analyses/DecisionMatrixContent.tsx` (nouveau), `editors.tsx` (une entrée
  dans `KIND_EDITORS`), `analyses-text.ts` (phrases, `nextMatrixId`, `scoreText`, `cleanMatrix`), `analyses.css` ; essais
  `tests/unit/bao22-score.test.ts`, `tests/integration/bao22-matrice.test.ts`, `tests/unit-web/bao22-matrice-ecran.test.ts` (nouveaux),
  `tests/unit-web/bao22-droits.test.ts` (sortes offertes ; matrice en lecture), `tests/integration/bao22-analyses.test.ts` (l'attente « matrice pas
  encore disponible » retirée), `tests/e2e/bao22-analyses.spec.ts` (troisième parcours). Fichier partagé : `docs/guide/06-risques-budget.md`, section
  « Analyses du projet » seulement (puce « Matrice de décision », bornes, limites). Aucun autre fichier partagé touché.
- Forme : des critères (`id`, nom, poids, sens « plus haut = mieux » ou « plus haut = moins bien », comme BAO-17), des options (`id`, nom, notes par
  `id` de critère ; absente = non notée). Score calculé sur le poste à chaque lecture, **jamais stocké** ; aucune option « retenue », aucun bouton
  « Décider », rien dans le registre des décisions (essai d'intégration : aucune ligne dans une table `%decision%`, seuls `analysis.created` et
  `analysis.updated` inscrits). La phrase « Ce score aide à comparer ; il ne décide pas. » est dans la section du résultat, à côté du score (essais
  d'écran et e2e). Résultat classé par score (égalités dans l'ordre de saisie, « (à égalité) »), puis les options incomplètes (« Incomplète : 1 note
  sur 2 », ni score ni rang). Saisie des notes et des poids par listes bornées (aucune valeur hors bornes possible à l'écran).
- Vérifications exécutées (sorties gardées) :
  - rouge d'abord : `npx vitest run tests/unit/bao22-score.test.ts` → « Test Files 1 failed (1), Tests no tests » (module `decision-matrix` absent) ;
    `npx vitest run tests/integration/bao22-matrice.test.ts` → **Tests 3 failed (3)** (`PosError: L’analyse « Matrice de décision » n’est pas encore
    disponible dans cette version.`) ; `tests/unit-web/bao22-matrice-ecran.test.ts` → « Cannot find module …/DecisionMatrixContent ».
  - verts ensuite. Deux attentes corrigées en route, dites : l'événement de création du projet s'appelle `created` (essai d'intégration réécrit pour ne
    compter que les événements postérieurs à la matrice) ; dans l'essai d'écran, sans option D, Logiciel B est au rang 3 (compétition), pas 4
    (valeur écrite à la main corrigée).
  - `npx vitest run` sur `bao22-score`, `bao22-pareto`, `bao22-matrice`, `bao22-analyses`, `bao22-pareto-ishikawa`, `bao22-deux-postes`,
    `bao22-droits`, `bao22-pareto-ecran`, `bao22-matrice-ecran`, `f3b-garde-inventaire`, `recovery-fields-inventory`, `f1a-classement-tables`,
    `connectors-portees`, `onglets-projet-garde`, `bao17-score-pondere` : **Test Files 15 passed (15), Tests 139 passed (139)**.
  - `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` : **3 passed**
    (matrice créée, deux critères, trois options, 85 % / 35 % / incomplète, phrase de l'aide, enregistrée, **relance** et relecture, archivage).
    Onglet ouvert par `ongletProjet(page, 'Analyses', { exact: true })` ; garde `onglets-projet-garde` verte. Pas d'e2e rouge préalable (limite).
  - `npx vitest run tests/unit tests/unit-web` : **Test Files 4 failed | 983 passed | 2 skipped (989) ; Tests 14 failed | 12034 passed | 72 skipped
    (12120)**. Les quatre sont connus et sans lien : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` (« Le
    lecteur OneNote facultatif est absent », `build/one` absent du conteneur). `migrations-frozen` et `aud-8` sont désormais verts (D2, D4 intégrées).
  - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` : « Verdict : aucun chevauchement trouvé ».
  - `node docs/guide/verifier-guide.mjs` : aucun avertissement sur `06-risques-budget.md` (les autres portent sur des captures d'autres chapitres non
    produites dans ce conteneur et sur une référence de commit absente de l'historique tronqué).
  - Mutations tuées (7), chacune seule, fichier remis ensuite : M1 `missing: 'ignore'` (bao22-score : 3 échecs) ; M2 égalités `dense` (2) ; M3 note
    sur un critère absent acceptée (1) ; M4 phrase de l'aide retirée du résultat (bao22-matrice-ecran : 3) ; M5 notes orphelines gardées par
    `cleanMatrix` (1) ; M6 options incomplètes laissées dans l'ordre de saisie (1) ; M7 `decision_matrix` retirée des sortes livrées
    (bao22-matrice : 3).
- Propositions appliquées (réversibles) : 20 critères (comme les critères actifs de BAO-17) et 20 options au plus ; nouveau critère à poids 1 et
  « plus haut = mieux » ; aucun critère proposé d'office ; un critère ou une option sans nom ni note n'est pas gardé.
- Limites : les bornes 1 à 5 et 1 à 10 sont recopiées dans le noyau (`MATRIX_*_BOUNDS`) parce que `PRIORITY_BOUNDS` est dans
  `backend/modules/portfolio/priorities.ts`, que le noyau ne peut pas importer ; leur égalité est **gardée par un essai** (`bao22-score`), qui rougit
  si BAO-17 change ses bornes. Matrice en tableaux, sans dessin (question 1). Le résumé de l'historique se lit « Analyse Matrice de décision créée ».
- Non fait ici (orchestrateur) : intégration, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md` ; D1, D6, D7 inchangées.
- Décisions ouvertes : questions 1 à 4 au propriétaire ; D7 ; étape 3 (après D1).
- 2026-11-20 — **Relance D-264 préparée** par la coordination (moment A, procédure CTRL-5) : section « Relance D-264 (moment A du 2026-11-20) » ajoutée ; rien n'est construit ; registre et README à mettre à jour au lancement (P-7).
- 2026-11-20 — **Relance D-264, étape R-1 : onglet « Analyses » selon la méthode** (session BAO-22, branche `claude/bao-22-analyse`, partie de
  `claude/scr-integration` a992ee74). Réponses du propriétaire appliquées (D-264, question 2) : « Selon la méthode (Recommandé) » ; règle 1 b,
  option A de la coordination, sans version nouvelle de méthode ; Pareto à plus de 50 catégories (question 3) : refus avec une phrase, déjà en
  place depuis la relance 1, **aucun code de plus**. L'étape du dessin (Ishikawa, matrice) n'est pas commencée.
  - UC : rattachement inchangé (UC-17, UC-18, UC-19) ; aucun UC clos.
  - Comportement livré : l'onglet est présent si (a) la méthode porte `modules.analyses` (case du Studio), (b) la clé de la méthode commence par
    `pret.` (constante locale, comme `core/documents/field-controls.ts` ; l'import de `METHOD_LIBRARY_PREFIX` n'est fait que par l'essai, qui garde
    l'égalité), ou (c) le projet a déjà des analyses, archivées comprises (`moduleData.analyses`). Absent par défaut des méthodes `builtin.*` et des
    méthodes de l'espace sans le bloc. Case du Studio (onglet « Types d'éléments ») : cochée, `modules.analyses: {}` ; décochée, bloc retiré ; la phrase
    du propriétaire (« peut alourdir une méthode simple ») est écrite ; brouillon jugé par `validateMethodDraft` avant `apply` (case grisée avec une
    phrase si le brouillon est déjà invalide). Bloc contrôlé par `validateMethodBlock` : `{}` seulement, toute clé refusée avec une phrase (publication,
    validation, import). Rien ne change dans les données, les droits, la réplication ni les exports ; `src/core/methods/**` non touché.
  - Fichiers (attribués) : `src/core/analyses/config.ts` (nouveau), `src/renderer/features/analyses/AnalysesStudioInsert.tsx` (nouveau),
    `src/renderer/features/analyses/index.tsx` (en-tête, `isAvailable`, `studioInserts` cible `'types'`, ordre 45),
    `src/backend/modules/analyses/index.ts` (`hasProjectData`, `validateMethodBlock`, en-tête), `tests/unit/bao22-onglet-config.test.ts` (nouveau),
    `tests/unit-web/bao22-onglet-methode.test.ts` (nouveau ; `.test.ts`, la configuration n'inclut pas `.test.tsx`), `tests/integration/bao22-analyses.test.ts`
    (bloc « relance D-264, étape R-1 »), `tests/e2e/bao22-analyses.spec.ts`, `docs/guide/06-risques-budget.md` (section du chantier : phrase « dans
    chaque projet quelle que soit sa méthode » corrigée, paragraphe « Où l'onglet apparaît » et limite de la copie), cette fiche.
  - **Passages bornés de CH-147** (la seule attente citée, rien d'autre) : `tests/e2e/tranche1.spec.ts` l. 192-197 (« Analyses » retiré de la famille
    « Pilotage » attendue ; commentaire corrigé, sur deux lignes au lieu d'une) ; `tests/e2e/onglets-plus.spec.ts` l. 37 (« Analyses » retiré de `TOUS`) ;
    `tests/e2e/ux-six-familles.spec.ts` l. 87-88 (« Analyses » retiré, commentaire corrigé).
  - Écart à la fiche (e2e du chantier) : la fiche proposait de créer le projet du premier essai (SWOT) sur une méthode `pret.*` importée. Essayé :
    la méthode Hybride propose des éléments de départ (« Passer cette étape ») et **sa clôture demande des prérequis** (« Des prérequis ne sont pas
    remplis… »), ce qui casse la partie « projet clos » de l'essai. Les trois essais existants (SWOT, Pareto/Ishikawa, matrice) partent donc d'une
    méthode de l'espace copiée de la méthode simple **avec le bloc** (règle 1 a, `publishWithAnalyses`) ; la règle 1 b est prouvée par le quatrième
    essai, nouveau, sur `pret.hybride@1.0.0` importée.
  - Essais rouges d'abord (sortie gardée) : `npx vitest run tests/unit/bao22-onglet-config.test.ts tests/unit-web/bao22-onglet-methode.test.ts
    tests/integration/bao22-analyses.test.ts` : « Cannot find module '../../src/core/analyses/config' », « Cannot find module
    …/AnalysesStudioInsert », et dans l'intégration « expected undefined to be false » (`moduleData.analyses`) et « expected [] to deeply equal
    [ Array(1) ] » (bloc `{ x: 1 }` non contrôlé) — **Test Files 3 failed ; Tests 2 failed | 13 passed**. E2E : les trois fichiers à passage borné, dans
    leur version d'origine, rejoués sur le produit modifié : **5 failed | 4 passed** (onglets-plus × 3, tranche1 « méthode vierge », ux-six-familles
    UI-06/UI-10 : `- "Analyses"` dans la différence), puis remis.
  - Verts : mêmes essais unitaires et d'intégration : **Test Files 3 passed ; Tests 37 passed** (rejoué après l'ajout du cas de M5, une attente de plus dans un essai existant : 37 passed).
    `npx vitest run tests/unit/onglets-projet-garde.test.ts tests/integration/t4-sans-effet.test.ts tests/integration/t5-sans-effet.test.ts
    tests/integration/f1a-sans-migration.test.ts tests/unit-web/f3-ecrans.test.ts tests/unit-web/onglets-plus-regle.test.ts tests/unit/bao22-*.test.ts
    tests/unit-web/bao22-*.test.ts tests/integration/bao22-*.test.ts` : **Test Files 17 passed ; Tests 171 passed**.
    `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts` : **4 passed**
    (dont « analyses selon la méthode » : méthode simple sans onglet, RAID présent ; Hybride importée avec onglet ; copie de la méthode simple dans le
    Studio, case cochée, brouillon enregistré avec `modules.analyses: {}`, publiée, projet avec onglet ; projet de la méthode simple qui reçoit une
    analyse : onglet et analyse visibles après relance). `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/tranche1.spec.ts
    tests/e2e/ux-six-familles.spec.ts tests/e2e/onglets-plus.spec.ts` : **9 passed** (la barre et ses essais de place ne cassent pas).
  - `npx vitest run tests/unit tests/unit-web` : **14 failed**, tous du lecteur OneNote facultatif absent du conteneur (`one-wasm-component` 11,
    `one-wasm-parity` 1, `formats-pieces` 1, `formats-matrix` 1 : « Module absent (…/build/one/win32-x64/project-os-one.wasm) »), connus et sans lien ;
    aucun autre rouge.
  - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` : « Verdict : aucun chevauchement trouvé ». `node docs/guide/verifier-guide.mjs` :
    sortie 1, avertissements seulement sur des captures d'autres e2e non rejoués dans ce conteneur (`e01-risques-matrice`, `e03-budget`…), aucun sur la
    section « Analyses du projet ».
  - Mutations tuées (7), chacune seule, fichier remis ensuite : M1 règle 1 b retirée (2 échecs) ; M2 règle 1 c retirée (2) ; M3 bloc ignoré (2) ;
    M4 toute clé du bloc acceptée (2) ; M5 préfixe `pret` sans point (survivante au premier passage, tuée après l'ajout du cas `pretexte.methode` : 1) ;
    M6 crochet `validateMethodBlock` retiré (intégration : 1) ; M7 analyses archivées non comptées par `hasProjectData` (intégration : 1).
  - Deux postes : sans objet (aucune donnée nouvelle ; le bloc voyage avec la méthode par le chemin existant). Export anonymisé et rejeu : rien de nouveau.
  - Limites : une copie d'une méthode `pret.*` faite dans le Studio n'a l'onglet que si la case est cochée (demande BAO-22-R1-D1, limite au guide) ;
    le bloc présent mais invalide (`{ x: 1 }`, refusé à la publication) compte encore comme « présent » pour l'affichage d'un brouillon importé par le
    relais d'un fichier de projet ; l'ordre 45 de l'emplacement du Studio est une proposition (après les blocs à 40, avant `quality` à 50).
  - Demandes : BAO-22-R1-D1 et R1-D2 (ci-dessus). Questions nouvelles au propriétaire : aucune.
  - Non fait ici (orchestrateur) : intégration, registre, STATUS, DECISIONS, README ; annonce du passage borné au journal de la fiche d'ONGLETS-PLUS (P-6).
- 2026-11-20 — **Relance 1 de R-1** (relecture indépendante de `5e69119d` : « conforme avec réserves », rien de bloquant ; l'« écart SWOT » est
  accepté et déjà écrit au journal). Session BAO-22, branche `claude/bao-22-analyse`, partie de `5e69119` (tête de la branche). Conteneur sans
  dépendances au départ : `npm ci --ignore-scripts`.
  - **D1 (décision de la coordination, application de D-264 « Selon la méthode »)** : la copie dans le Studio d'une méthode de la bibliothèque
    (`pret.*`) reçoit `modules.analyses: {}` ; la case arrive cochée et la copie garde l'onglet ; l'utilisateur peut la décocher. Une seule règle
    (CH-12) : la règle 1 b est désormais la fonction `isCompleteLibraryMethod` de `src/core/analyses/config.ts`, employée par
    `analysesTabAvailable` et par la nouvelle aide `withAnalysesTabOnCopy(copie, cléSource)` (rend le même objet si la source n'est pas `pret.*` ou
    si la copie porte déjà le bloc). **Passage borné sur `src/backend/modules/core/methods.ts`** (accordé, `createDraft` seulement) : un import et,
    dans la branche « copie » (`source` sans définition initiale), l'appel `withAnalysesTabOnCopy(…, source.key)`. Rien d'autre ne change dans
    `createDraft` : une nouvelle version d'une méthode de l'espace, une copie d'une méthode fournie ou de l'espace, une création vide ou avec
    définition initiale sont faites comme avant.
  - **m1** : cible de D1 corrigée dans cette fiche (section « Relance D-264 », « Limite à écrire », et demande BAO-22-R1-D1) : `methods.createDraft`,
    pas `suggestKey` de `packs.ts`.
  - **D2** : paragraphe « Onglet « Analyses » » ajouté au chapitre Studio du guide (`docs/guide/03-methodes-studio.md`, partie « Types d'éléments et
    champs », après l'image de la formule ; ajout seul, aucune phrase existante modifiée ; la liste des méthodes prêtes l. 167-179 non touchée). Il
    dit aussi que la copie d'une méthode de la bibliothèque garde l'onglet.
  - **Point 3** : la limite « une copie perd l'onglet » est retirée de la section « Analyses du projet » (`docs/guide/06-risques-budget.md`,
    section du chantier), remplacée par la phrase « la copie … garde l'onglet : la case y arrive cochée ».
  - Fichiers : `src/core/analyses/config.ts`, `src/backend/modules/core/methods.ts` (passage borné), `tests/unit/bao22-onglet-config.test.ts`
    (3 essais), `tests/integration/bao22-analyses.test.ts` (1 essai), `tests/unit-web/bao22-onglet-methode.test.ts` (commentaire seulement),
    `tests/e2e/bao22-analyses.spec.ts` (quatrième essai prolongé : copie de `pret.hybride` dans le Studio), `docs/guide/03-methodes-studio.md`,
    `docs/guide/06-risques-budget.md`, cette fiche.
  - Essais rouges d'abord (sortie gardée) : `npx vitest run tests/unit/bao22-onglet-config.test.ts tests/integration/bao22-analyses.test.ts` :
    « TypeError: withAnalysesTabOnCopy is not a function » (×3) et « AssertionError: expected undefined to deeply equal {} » (copie de
    `pret.hybride`) — **Test Files 2 failed ; Tests 4 failed | 29 passed**. E2E (`node scripts/build.mjs` sur le produit non modifié, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts`) : **1 failed | 3 passed** (« expect(locator).toBeChecked()
    failed … Received: unchecked » sur la case de la copie de l'Hybride).
  - Verts : mêmes essais : **Test Files 2 passed ; Tests 33 passed** ; avec `tests/unit-web/bao22-onglet-methode.test.ts` : 41 passed.
    `node scripts/build.mjs` (sortie 0) puis le même e2e : **4 passed** (copie de l'Hybride : case cochée, brouillon avec `modules.analyses: {}`,
    publiée, projet avec onglet ; copie de la méthode simple : case non cochée, comme avant). E2E voisins qui copient ou importent des méthodes de
    la bibliothèque : `bao19-sprints`, `editeur-description`, `ia-anon-etape5`, `ia-ref-trace-formule`, `sm12-galerie` : **18 passed**. Intégration
    et unitaires qui appellent `methods.createDraft` avec la bibliothèque (`sm13-consommateurs`, `stu-depart`, `stu-bibliotheque`,
    `sm06-changement-version`, `extensions`, `documents`, `bao19-publication`, `f3b-garde-inventaire`, `sm04-garde-entree`,
    `sm36-barre-et-reimport`, `sm12-galerie`, `sm12-galerie-ecrans`, `bao22-onglet-methode`) : **13 passed ; 295 passed**.
    `npx vitest run tests/unit tests/unit-web tests/integration` : **Test Files 6 failed | 1898 passed | 5 skipped ; Tests 19 failed | 20987 passed**,
    tous du lecteur OneNote facultatif absent du conteneur (`one-wasm-component` 10, `one-wasm-parity` 2, `documents-one` 4, `formats-pieces` unitaire 1
    et intégration 1, `formats-matrix` 1 : « Module absent (…/build/one/win32-x64/…) », « Le lecteur OneNote facultatif est absent »), connus et sans
    lien ; aucun autre rouge (garde `tests/unit/onglets-projet-garde.test.ts` verte).
  - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` : « Verdict : aucun chevauchement trouvé ». `node docs/guide/verifier-guide.mjs` :
    sortie 1, avertissements seulement sur des captures non rejouées dans ce conteneur (« n'est plus produite par les e2e »), comme à R-1.
  - Mutations tuées (6), chacune seule, fichier remis ensuite (3 fichiers d'essai bao22 rejoués) : M1 aide sans effet (2 échecs) ; M2 origine de la
    source non contrôlée, bloc ajouté à toute copie (2) ; M3 bloc déjà présent non contrôlé (1) ; M4 appel retiré de `createDraft` (1) ; M5 préfixe
    cherché partout dans la clé (`includes`, 2) ; M6 clé de la copie passée au lieu de la clé source (1).
  - Limites : la règle s'applique à la copie faite par `methods.createDraft` sans définition initiale ; une copie dont la définition est fournie par
    l'appel (assistant, document reçu) est prise telle quelle. Une copie faite sur un poste d'une version antérieure, rejouée ici, reçoit le bloc
    ici (la définition est recalculée au rejeu à partir de la source) : les deux postes ne divergent que si leurs versions du produit diffèrent.
    Le bloc présent mais invalide compte encore comme « présent » pour l'affichage d'un brouillon importé (inchangé depuis R-1).
  - Demandes nouvelles : aucune. Questions nouvelles au propriétaire : aucune.
  - Non fait ici (orchestrateur) : intégration, registre, STATUS, DECISIONS, README.
- 2026-11-27 — **Étape 3 : dossier d'opportunité, retour sur investissement et export PDF** (vague D-274, session BAO-22). Partie de la tête de
  `claude/orch-sauvegarde` (`791f7ec09`, commit D1 de la coordination compris : `PRINT_MODULES` contient `analyses`, CH-238).
  - **Branche** : `claude/bao-22-analyse` (consigne de la session) ; la fiche (« Dépendances ») nomme `claude/bao-22-dossier` : écart dit ici,
    rien poussé ailleurs. Premier push refusé (branche distante plus ancienne) ; copie superficielle, donc « unrelated histories » à la fusion :
    historique approfondi (`git fetch --deepen=400`), puis `git merge --no-edit FETCH_HEAD` → « Already up to date » (la branche distante, `2150f9a0c`,
    était un ancêtre de `791f7ec09`) ; push en avance rapide, sans réécriture. Cinq commits poussés, un par partie.
  - **Machine** (vérifiée) : `node_modules` présent, Electron (`node_modules/electron/dist`), `build/one` (linux-x64, win32-x64), `build/access`
    (jar et licences), Bubblewrap (`/usr/bin/bwrap`). Aucune installation faite.
  - UC : rattachement inchangé (UC-17, UC-18, UC-19) ; aucun UC clos.
  - **Fait, point par point (section « Étape 3, lancement »)** :
    - sorte `opportunity` livrée (`model.ts` : `DELIVERED_KINDS`, schéma choisi par sorte, contenu vide) ; **aucune migration** (sorte déjà au `CHECK`) ;
    - schéma strict et bornes (`opportunity.ts`) : quatre sections de 4 000 signes (vides admises), matrice citée (`matrixId` ou `null`), devise
      obligatoire (10 signes, « € » proposé à la création), investissement, gains et coûts de 0 à 1 000 000 000 au centime, durée de 1 à 30 ans (nombre
      d'années), taux de 0 à 100 % ou `null` ; clé inconnue refusée (« rubrique inconnue ») ; 64 Kio par le contrôle commun ;
    - calcul pur (`roi.ts`) : gain net, pour cent (« sans objet » si investissement + coûts = 0), délai au mois (cumul × 12 en centimes entiers, `>=`),
      valeur actuelle nette seulement avec un taux ; définitions et exemple dans `ROI_DEFINITIONS`, une seule source pour l'écran, le PDF et le guide ;
    - **aucune reprise du budget** : ni l'écran ni le serveur n'appellent `finance.*` (essais d'intégration, d'écran et e2e ci-dessous) ;
    - matrice citée : contrôlée **à l'origine** (`service.ts`, `checkCitedMatrix` : une `decision_matrix` de ce projet, archivée admise ; jamais au
      rejeu, la matrice a pu ne pas encore arriver) ;
    - `analysis.exportPdf` (`export-pdf.ts`) : destination par `prepareExportTarget` **avant toute lecture**, puis `analysis.get`, `projects.get`, la
      matrice citée par `analysis.get`, tous par `ctx.app.call` (droits du compte) ; autre sorte refusée (« Seul un dossier d'opportunité s'exporte en
      PDF ; cette analyse est une SWOT. ») ; matrice absente ou archivée : une phrase dans le PDF ; dossier archivé : sous-titre « archivée » ;
      `printHtml` puis `ctx.print.htmlToPdf` (A4 portrait), contrôle `%PDF-`, `writeExportFile` ; résultat `{ path, tables, sha256, replaced }` ;
    - document imprimable pur (`opportunity-print.ts`) : sections en tables d'une colonne, synthèse, cumul par année, définitions, classement de la
      matrice citée par `scoreDecisionMatrix` avec la phrase de l'aide ; aucun bloc nouveau de `PrintDocument`, `print-html.ts` lu seulement ;
    - écran : `OpportunityContent.tsx` (sections, matrice citée lue par `callIfAllowed` via `loadCitableMatrices`, montants tapés, résultat, tableau
      du cumul, définitions et exemple), `OpportunityExport.tsx` (bouton « Exporter en PDF… » montré si `permissionFor('analysis.exportPdf')` rend
      `yes`, désactivé tant qu'une saisie n'est pas enregistrée, offert aussi en lecture seule : c'est une lecture), branchés dans `editors.tsx`.
  - **Fichiers** : nouveaux `src/core/analyses/{opportunity,roi,opportunity-print}.ts`, `src/backend/modules/analyses/export-pdf.ts`,
    `src/renderer/features/analyses/{OpportunityContent,OpportunityExport}.tsx`, `tests/unit/bao22-roi.test.ts`,
    `tests/integration/bao22-dossier-pdf.test.ts`, `tests/unit-web/bao22-dossier-ecran.test.ts` (`.test.ts` : la configuration n'inclut pas `.test.tsx`),
    `tests/e2e/bao22-dossier.spec.ts` ; modifiés `src/core/analyses/model.ts`, `src/core/contracts/api/analyses.ts` (`api/index.ts` inchangé),
    `src/backend/modules/analyses/{index,service}.ts`, `src/renderer/features/analyses/{editors.tsx,analyses-text.ts,data.ts,analyses.css}`,
    `tests/integration/bao22-analyses.test.ts` (l. 105 liste des méthodes avec `analysis.exportPdf` ; l. 143 retournée : le dossier se crée),
    `tests/unit-web/bao22-droits.test.ts` (l. 124 retournée), `tests/unit-web/bao22-matrice-ecran.test.ts` (l. 112 retournée), cette fiche.
    **Fichiers partagés (ajouts seuls)** : `src/core/access/catalog.ts`, une ligne `'analysis.exportPdf': r('Exporter un dossier d’opportunité en PDF',
    'projects', project())` après `'analysis.restore'`, dans le bloc BAO-22 ; `docs/guide/06-risques-budget.md`, section « Analyses du projet »
    seulement (puce « Dossier d'opportunité », bornes, droits, limites ; la phrase « vient dans une étape suivante », de ma section, remplacée).
    Non touchés : `print-gate.ts`, son essai, `backend-app.ts`, `print-html.ts`, `documents*.ts`, `src/core/finance/**` (lu), `recovery-fields.ts`.
  - **Essais rouges d'abord** (sortie gardée) :
    - `npx vitest run tests/unit/bao22-roi.test.ts` : « Error: Cannot find module '../../src/core/analyses/roi' » — **Test Files 1 failed, Tests no tests** ;
    - `npx vitest run tests/integration/bao22-dossier-pdf.test.ts` : « Cannot find module '../../src/core/analyses/opportunity-print' » — **Test Files
      1 failed, Tests no tests** ;
    - `tests/unit-web/bao22-dossier-ecran.test.ts` rejoué sur l'écran de la tête (`git checkout HEAD -- src/renderer/features/analyses`, puis mes fichiers
      remis) : **Tests 7 failed | 4 passed (11)** (« expected … to contain 'Contexte et enjeux' », « canExportOpportunityPdf is not a function »…). Un des
      rouges venait de la garde elle-même (le commentaire « `finance.*` » d'un fichier nouveau) : garde resserrée sur un nom de méthode
      (`/['"`]finance\.[a-zA-Z]/`), dit ici ;
    - e2e : premier passage **1 failed** (journal des appels vide : le pont de l'interface est gelé par `contextBridge`) ; l'espion enveloppe désormais le
      gestionnaire du canal `pos:invoke` côté principal (essai seulement). Pas de rouge e2e contre le produit d'avant (limite).
  - **Verts** :
    - `npx vitest run tests/unit/bao22-roi.test.ts` : **Tests 19 passed (19)** ; `tests/integration/bao22-dossier-pdf.test.ts` : **Tests 16 passed (16)**
      (avec l'essai de l'export anonymisé : dossier citant « Bernadette », colonnes de nom en « Personne N », nom absent du fichier → **aucune demande**
      sur `anonymize.ts`) ; `tests/unit-web/bao22-dossier-ecran.test.ts` : **Tests 11 passed (11)** ; tous les `bao22-*` (unit, unit-web, intégration,
      `bao22-deux-postes` compris) : **Test Files 14 passed (14), Tests 150 passed (150)** (avant l'essai anonymisé).
    - `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts
      tests/e2e/bao22-dossier.spec.ts` : **5 passed** (dossier saisi, résultat et exemple à l'écran, enregistré, relancé et relu, PDF réel `%PDF-`, A4
      portrait relu par `pdfjs-dist`, aucun `finance.*` reçu par le principal avant et après la relance, `analysis.update` et `analysis.exportPdf` vus).
    - `npx vitest run tests/unit tests/unit-web tests/integration` : **Test Files 1 failed | 2001 passed | 5 skipped (2007) ; Tests 1 failed | 22883 passed |
      2 expected fail | 129 skipped (23015)**. Le rouge : `tests/integration/w4-1-journal-genres-ecran.test.ts` (« document_review: Visa d’un document »
      dans `ENTITY_KIND_LABELS` de `audit.ts`, absent de `KIND_LABELS` de `JournalPage.tsx`) : vient du commit de coordination `de2393fcb` (D2 de
      BAO-21), sans lien ; aucun des trois fichiers en cause n'est modifié par cette étape (`git diff 791f7ec09 HEAD` vide sur eux). Inventaires compris
      dans cette suite, verts : `presets-sans-assistant`, `connectors-portees`, `f1a-classement-tables`, `f3b-garde-inventaire`,
      `recovery-fields-inventory`, `sync-dossier-recuperation`, `onglets-projet-garde`. Lecteur OneNote : verts ici (`build/one` préparé).
    - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22` : « Verdict : aucun chevauchement trouvé ». `node docs/guide/verifier-guide.mjs` :
      sortie 1, avertissements seulement sur des captures d'autres e2e non rejoués (`e01-risques-matrice`, `e03-budget`…), aucun sur ma section.
  - **Mutations tuées (8)**, chacune seule, fichier remis ensuite (script dans le dossier de travail, arbre propre après) : m1 délai vu à l'année
    (`m === 11 &&`) : bao22-roi **2 failed** ; m2 taux par défaut à 0 : **1 failed** (« taux absent ») ; m3 `>` au lieu de `>=` : **4 failed** ; m4 contrôle
    de la sorte retiré de l'export : bao22-dossier-pdf **1 failed** ; m5 lecture (`analysis.get`) avant la destination : **1 failed** ; m6 pour cent calculé
    quand investissement + coûts = 0 : bao22-roi **1 failed** ; m7 bouton PDF montré sans le droit : bao22-dossier-ecran **2 failed** ; m8 contrôle de la
    matrice citée retiré : bao22-dossier-pdf **1 failed**.
  - **Propositions appliquées (cas non écrits, choix prudents, réversibles)** : délai « sans objet » quand investissement et coûts sont nuls (rien à
    rembourser, comme le pour cent) ; devise « € » proposée à la création, modifiable ; montants bornés à un milliard au centime (sommes exactes en
    centimes) ; taux au centième de pour cent ; matrice archivée admise comme citation (le PDF le dit), refusée si ce n'est pas une matrice du projet ;
    bouton PDF offert aussi en lecture seule (c'est une lecture) mais désactivé tant qu'une saisie n'est pas enregistrée (le PDF reprend la version
    enregistrée) ; les valeurs actualisées : flux de l'année n au terme de l'année n, investissement à l'instant 0.
  - **Limites** : D7 vaut aussi pour un dossier (archivage refusé au point resté sur le poste) ; textes du dossier gardés dans l'historique du projet à
    chaque modification (question n° 105 ouverte, rien changé) ; aucune reprise du budget (montants tapés) ; aucun graphique dans le PDF (tableau du
    cumul seulement) ; une matrice citée qui n'est pas encore arrivée sur un poste est dite « n'est plus dans ce projet » dans un PDF fait sur ce poste ;
    pas d'e2e rouge contre le produit d'avant.
  - Demandes nouvelles : aucune. Questions nouvelles au propriétaire : aucune.
  - Non fait ici (orchestrateur) : intégration, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`, README ; relecture indépendante (échappement,
    absence de tout appel `finance.*`).

### 2026-11-27 — annonce de la coordination (P-6, D-274)

- **ANALYSES-DESSIN** (chantier inscrit, « prévu ») ajoutera, **après l'intégration de votre étape 3**, des fichiers nouveaux dans
  `src/core/analyses/` et `src/renderer/features/analyses/`, et un appel (plus l'import) dans `IshikawaContent.tsx` et
  `DecisionMatrixContent.tsx` (CH-257). Jamais en même temps que vous. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — étape 3, journal écrit par la coordination (moment C, D-274)

La session n'a pas écrit son journal dans la fiche (branche `claude/bao-22-analyse`, tête `733795e5b`, quatre commits). La coordination le
reconstitue d'après les commits et la relecture indépendante de niveau 3 (« conforme avec réserves », aucun bloquant). *(Orchestrateur, moment C, D-274.)*
- **Fait** : sorte `opportunity` (schéma strict, bornes en français) ; calcul pur `roi.ts` en centimes ; `analysis.exportPdf`
  (destination contrôlée avant toute lecture, A4 portrait, contrôle `%PDF-`) ; une ligne au catalogue dans le bloc BAO-22, même règle
  que `analysis.get` ; bouton par `permissionFor` ; guide 06 (trois blocs sous « Analyses du projet »). *(Orchestrateur, moment C, D-274.)*
- **Rejoué par la relecture** : typecheck, frontières et chevauchements conformes ; 6 fichiers, 80 essais ; 6 voisins, 50 essais ;
  mutations m2 à m6 tuées (m1 non rejouée). L'e2e `bao22-dossier.spec.ts` n'a aucune preuve écrite : il est joué par la vérification
  complète de l'intégration. *(Orchestrateur, moment C, D-274.)*
- **Choix de la session dits au guide** (propositions, réversibles) : montant de 0 à 1 000 000 000 au centime, devise de 10 signes ;
  délai « sans objet » quand investissement et coûts sont nuls. *(Orchestrateur, moment C, D-274.)*
- **Mineurs pour une relance** : `OPPORTUNITY_MATRIX_AID` (`opportunity-print.ts` l. 37) recopie la phrase de l'écran de la matrice
  au lieu de l'importer (CH-12) ; contrôle « le chemin est un dossier » avant `prepareExportTarget` à comparer à `budget-export.ts`. *(Orchestrateur, moment C, D-274.)*

- 2026-11-27 — **suite de la coordination** : la phrase « Ce score aide à comparer ; il ne décide pas. » a déjà deux exemplaires (écran de
  la matrice, `OPPORTUNITY_MATRIX_AID`) et ANALYSES-DESSIN l'affiche aussi sous les barres. Une seule source (une constante de
  `src/core/analyses/`, lue par les trois) est faite **après l'intégration d'ANALYSES-DESSIN** (passage sur `DecisionMatrixContent.tsx`
  tenu par lui d'ici là). *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — annonce d'ANALYSES-DESSIN (P-6, CH-257)

- Branche `claude/analyses-dessin`. **Fichiers nouveaux** dans vos dossiers : `src/core/analyses/view-preference.ts`, `drawing-label.ts`,
  `ishikawa-drawing.ts` ; `src/renderer/features/analyses/AnalysisViewToggle.tsx`, `IshikawaDrawing.tsx`, `MatrixBars.tsx`, `MatrixGrid.tsx`,
  `analyses-dessin.css`. *(Session ANALYSES-DESSIN.)*
- **Passages bornés** : `IshikawaContent.tsx` (import ; appel de `useAnalysisView`, de la bascule en haut du contenu, et du dessin : en lecture à la
  place du tableau, en saisie sous le formulaire) ; `DecisionMatrixContent.tsx` (import ; appel de la bascule ; grille à la place du tableau des notes
  en lecture, en plus en saisie ; barres passées à `MatrixResult` par une propriété `bars`, qui prennent la place du tableau du score). Aucun calcul
  de score nouveau (barres : `scoreDecisionMatrix` ; grille : `detail[].value` de `weightedScores`, avec `MATRIX_SCORE_OPTIONS`). Le dessin lit le
  contenu passé par `cleanIshikawa` / `cleanMatrix` puis par vos schémas stricts. *(Session ANALYSES-DESSIN.)*
- **Effet sur vos essais** : tous verts (`bao22-*` unité, unit-web, intégration ; e2e `bao22-analyses` et `bao22-dossier` rejoués : 5/5). Vos
  assertions « aucun bouton » en lecture (`bao22-pareto-ecran`, `bao22-matrice-ecran` l. 44, `bao22-droits` l. 145) restent vraies dans le rendu
  statique parce que la bascule n'est montrée qu'une fois la préférence lue ; dans le produit, la lecture seule porte deux boutons d'**affichage**.
  Demande AD-D3 (fiche ANALYSES-DESSIN) : préciser ces assertions en « aucun bouton d'édition ». *(Session ANALYSES-DESSIN.)*

## Étape 3, lancement (moment A, ORCH)

**Constat vérifié** (tête `b379be875`, lecture seule)

- Port d'impression : `src/backend/app/print-gate.ts` l. 42 `const PRINT_MODULES = new Set(['documents', 'finance']);` (en-tête l. 5, refus
  l. 63-66, message l. 65) ; vue du port donnée par l'identifiant du module (`backend-app.ts` l. 188 ; commentaire l. 66-70) ; module
  `analyses` (`analyses/index.ts` l. 33) refusé (`FORBIDDEN`) tant que D1 n'est pas faite. Les l. 194-199 de cette fiche sont périmées
  (`finance` admis depuis D-267 ; `documents.exportBoardPdf` au `catalog.ts` l. 377). *(Orchestrateur, moment A, D-274.)*
- Modèle à suivre : `src/backend/modules/finance/budget-export.ts` (module autre que `documents` qui imprime) — `prepareExportTarget` l. 52,
  `printHtml`/`printedBy` importés l. 26, `ctx.print.htmlToPdf(printHtml(doc), …)` l. 89, contrôle `%PDF-` l. 90, `writeExportFile` l. 102 ;
  essais `tests/integration/bao8-export.test.ts`, `tests/e2e/bao8-export-budget.spec.ts`. Écran PDF seul : `KanbanPrintDialog.tsx` l. 39-41
  (`shell.chooseSaveTarget`). *(Orchestrateur, moment A, D-274.)*
- Document imprimable : `src/core/documents/print-html.ts` — `PrintTable` l. 21-25, `PrintDocument` l. 28-41, `PRINT_HTML_LIMITS` l. 68,
  `printHtml` l. 90, `printedBy` l. 225 ; texte échappé par `printHtml` ; cellules `pre-wrap` (l. 83). Aucun bloc « paragraphe » : une
  section de texte s'imprime dans une table d'une colonne. **Ce fichier, `documents.ts` et `documents-exports.ts` sont lus, jamais
  modifiés** (jeton du contrat des documents : BAO-16, puis BAO-13 étape 2, BAO-14 étape 4, TABLEAU-BLANC) : l'étape 3 tourne en même temps
  que cette file, sans y prendre de rang. *(Orchestrateur, moment A, D-274.)*
- Module : `src/core/analyses/model.ts` l. 13 (`opportunity` déjà dans `ANALYSIS_KINDS`), l. 21 (`DELIVERED_KINDS` sans elle), l. 47 (64 Kio) ;
  migration déjà prête (`migrations.ts` l. 15, `CHECK` avec `opportunity`) : **aucune migration**. Matrice citée : `scoreDecisionMatrix`
  (`decision-matrix.ts` l. 47). *(Orchestrateur, moment A, D-274.)*
- D7 (archivage refusé au point, zone SD, `sync/service.ts`) : **pas un préalable** de l'étape 3, qui n'ajoute aucune méthode d'écriture ;
  elle reste une demande à SD. Question n° 105 (Q4) : **non bloquante**, rien n'est changé à l'historique dans cette étape (choix prudent :
  le dossier de récupération garde le contenu d'une écriture refusée). *(Orchestrateur, moment A, D-274.)*

**Avant les lancements, par la coordination : D1 accordée et faite, en un seul commit** (pour BAO-22 et pour `reports`)

- `src/backend/app/print-gate.ts` l. 42 : `const PRINT_MODULES = new Set(['documents', 'finance', 'analyses', 'reports']);` ; en-tête l. 5 et
  message du refus l. 65 alignés sur les quatre modules ; `tests/unit/print-gate.test.ts` (titres, message attendu, cas « imprime » des
  modules admis, nombre d'appels de l'imprimeur) ; commentaire de `src/backend/app/backend-app.ts` l. 69. Aucun numéro de passage dans le
  code ; le passage est inscrit au registre par la coordination. *(Orchestrateur, moment A, D-274.)*
- La session BAO-22 **ne touche ni `print-gate.ts`, ni `print-gate.test.ts`, ni `backend-app.ts`** ; elle part d'une base qui contient ce
  commit. *(Orchestrateur, moment A, D-274.)*

**Attendu (comportement vérifiable)**

- Sorte « Dossier d'opportunité » créée, modifiée, archivée, restaurée dans l'onglet « Analyses » : sections de texte courtes (contexte et
  enjeux, options étudiées, risques principaux, recommandation), matrice de décision du projet citée (facultative), calcul du retour sur
  investissement (investissement, gains et coûts par année, durée) : gain net, retour en pour cent, délai de retour au mois près, valeur
  actuelle nette **seulement si un taux est saisi** (aucun taux par défaut). Le dossier n'est pas l'ancienne « Expression_Besoin » : aucun
  besoin détaillé. *(Orchestrateur, moment A, D-274.)*
- **Aucune reprise du budget dans cette étape** (choix de la coordination, D-267, le plus prudent) : un montant repris serait rangé dans le
  dossier et lu par tout lecteur des analyses sans le droit « Lire le budget ». La personne **tape** l'investissement, les gains, les coûts et
  la devise (une seule devise, jamais de conversion). Ni l'écran ni le serveur du dossier n'appellent `finance.*`. La l. 73 de la fiche
  (« Reprise facultative du prévu du budget ») est retirée de l'étape. *(Orchestrateur, moment A, D-274.)*
- Définitions écrites **à l'écran et au guide** (choix de la coordination, signalé) : gain net = gains − coûts − investissement ; retour en pour
  cent = gain net ÷ (investissement + coûts), « sans objet » si ce total est nul ; délai de retour = premier mois où le cumul atteint ou
  dépasse zéro, gains et coûts d'une année répartis par douzièmes, avec l'exemple « dépense 12 000 €, gain 6 000 € par an → remboursé au
  24ᵉ mois » ; « non remboursé sur la durée » sinon. Bornes, dites à l'écran et au guide : section de 4 000 signes, durée de 1 à 30 ans, taux
  de 0 à 100 % (0 admis : valeur actuelle nette = gain net), le tout sous 64 Kio ; refus en français au-delà. *(Orchestrateur, moment A, D-274.)*
- `analysis.exportPdf` (lecture, `r('Exporter un dossier d’opportunité en PDF', 'projects', project())`) : paramètres `projectId`, `id`,
  `targetPath`, `overwrite?` ; résultat `{ path, tables, sha256, replaced }` ; destination contrôlée avant toute lecture ; **PDF seul**, A4
  portrait, bouton propre « Exporter en PDF… » (choix retenu) montré si `permissionFor('analysis.exportPdf')` rend `'yes'` ; sorte autre que
  `opportunity` refusée avec une phrase ; matrice archivée ou absente : une phrase dans le PDF ; analyse archivée : exportée, sous-titre
  « archivée ». Montants par `formatAmount` (`core/finance/format.ts`, lu), devise toujours écrite. *(Orchestrateur, moment A, D-274.)*

**Fichiers attribués**

- `src/core/analyses/**` : `opportunity.ts` (schéma strict et bornes), `roi.ts` (calcul pur), `opportunity-print.ts` (`PrintDocument` du
  dossier, pur) ; `model.ts` l. 21 (`opportunity` dans `DELIVERED_KINDS`) et le choix du schéma par sorte. *(Orchestrateur, moment A, D-274.)*
- `src/core/contracts/api/analyses.ts` (`analysis.exportPdf` et son résultat ; `api/index.ts` inchangé) ; `src/backend/modules/analyses/**`
  (`export-pdf.ts` nouveau, une ligne de branchement dans `index.ts`) ; `src/renderer/features/analyses/**` (éditeur du dossier, bouton
  PDF) ; `tests/**/bao22-*` ; cette fiche. *(Orchestrateur, moment A, D-274.)*
- Fichiers partagés (ajouts seuls, annoncés au journal) : `src/core/access/catalog.ts` — une ligne `'analysis.exportPdf'` dans le bloc BAO-22,
  après `'analysis.restore'` (l. 991), avant la fin du bloc (l. 992) ; `docs/guide/06-risques-budget.md` — **seulement** la section « Analyses
  du projet » (l. 778 et suivantes), aucune phrase d'une autre section. *(Orchestrateur, moment A, D-274.)*
- Lus, jamais modifiés : `print-gate.ts`, `print-gate.test.ts`, `backend-app.ts`, `print-html.ts`, `documents.ts`, `documents-exports.ts`,
  `src/renderer/components/print/**`, `src/renderer/components/chart/**`, `src/core/finance/**`, `src/core/domain/weighted-score.ts`,
  `export-target.ts`, `history-text.ts` (aucun passage : le résumé du module suffit). `recovery-fields.ts` : **rien** (aucune méthode
  d'écriture nouvelle). *(Orchestrateur, moment A, D-274.)*
- Passages bornés : **aucun** sur un fichier d'un autre ; aucune annonce P-6 pour cette étape. Si un essai d'un autre responsable rougit
  (liste de méthodes, catalogue), demande avec la ligne exacte. *(Orchestrateur, moment A, D-274.)*

**Essais rouges d'abord** (sortie gardée au journal)

- `tests/unit/bao22-roi.test.ts` (valeurs écrites à la main) : gain net ; pour cent ; exemple de l'écran (12 000 €, 6 000 € par an → 24ᵉ mois) ;
  cumul nul exactement à un mois donné (remboursé ce mois-là) ; jamais remboursé : « non remboursé sur la durée » ; investissement et coûts
  nuls : « sans objet », jamais une division par zéro ; taux absent : aucune valeur actuelle nette ; taux saisi (ex. 5 %) : valeur écrite à
  la main ; taux 0 : égale au gain net ; bornes (durée, taux, texte, 64 Kio) refusées avec une phrase. *(Orchestrateur, moment A, D-274.)*
- `tests/integration/bao22-dossier-pdf.test.ts` (imprimeur `fakePrinter`, `env.makeApp({ printer })`, modèle `bao8-export.test.ts`) : `%PDF-`
  écrit ; HTML passé à l'imprimeur avec un texte `<script>` et `&` **échappés** ; destination dans l'espace refusée avant toute lecture ;
  fichier existant sans `overwrite` : `CONFLICT` ; autre sorte refusée ; compte sans lecture du projet refusé ; **aucun appel `finance.*`**
  pendant la création, la modification et l'export (espion sur les appels) ; un compte qui lit les analyses **sans** « Lire le budget » lit
  le dossier et son PDF, qui ne contiennent que les montants tapés ; sans imprimeur : `UNSUPPORTED`. Puis `bao22-analyses.test.ts` l. 143
  retourné (le dossier se crée). *(Orchestrateur, moment A, D-274.)*
- `tests/unit-web/bao22-*.test.tsx` : l'éditeur du dossier n'appelle aucune méthode `finance.*` (aucun bouton « reprendre du budget ») ;
  définition du délai et exemple affichés ; bouton PDF absent sans le droit ; lecture seule sur projet clos ou copie ;
  `bao22-matrice-ecran.test.ts` l. 112 et `bao22-droits.test.ts` l. 124 retournés (le dossier est offert). *(Orchestrateur, moment A, D-274.)*
- E2E `tests/e2e/bao22-dossier.spec.ts` sur le produit construit (`node scripts/build.mjs`, puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-dossier.spec.ts`) : dossier saisi, relu après relance, PDF enregistré
  (fichier commençant par `%PDF-`), modèle `bao8-export-budget.spec.ts`. *(Orchestrateur, moment A, D-274.)*

**Mutations** (au moins trois tuées, chacune seule, sortie au journal)

- (m1) délai de retour compté à l'année au lieu du mois ; (m2) taux par défaut à 0 quand aucun taux n'est saisi (une valeur actuelle nette
  apparaît) ; (m3) `>` au lieu de `>=` dans le cumul ; (m4) contrôle de la sorte retiré de `analysis.exportPdf` ; (m5) destination contrôlée
  après la lecture ; (m6) retour en pour cent calculé quand investissement + coûts = 0 (au lieu de « sans objet »). *(Orchestrateur, moment A, D-274.)*

**Niveau** : **N1, Opus 5.5, effort moyen** (calcul pur, une sorte de plus, une lecture qui écrit un fichier par l'aide R-41 ; ni droit
nouveau ni donnée personnelle nouvelle, aucune lecture du budget). Relecture indépendante au niveau 1, avec deux points nommés :
échappement, et absence de tout appel `finance.*` ; le commit D1 de la coordination est relu au niveau 3. *(Orchestrateur, moment A, D-274.)*

**Dépendances et chevauchements avec les sessions en cours**

- Préalable unique : le commit D1 de la coordination (ci-dessus). Base : tête de `claude/orch-sauvegarde` qui contient D1 et cette section ;
  branche `claude/bao-22-dossier`. *(Orchestrateur, moment A, D-274.)*
- **`catalog.ts`** : trois ajouts en même temps, dans trois blocs éloignés (BAO-22, BAO-7, BAO-24) ; chacun n'écrit que dans son bloc, aucune
  ligne voisine touchée ; l'orchestrateur fusionne. *(Orchestrateur, moment A, D-274.)*
- **Guide 06** : fichier partagé, écrit en même temps par BAO-8 (années), BAO-26 (lissage) et BAO-4 : seule la section « Analyses du projet ».
  *(Orchestrateur, moment A, D-274.)*
- **BAO-8** (`src/core/finance/**`, `src/core/portfolio/**`, `portfolio-print.ts`) : aucun fichier commun ; `format.ts` lu seulement ; aucun appel
  `finance.*`. **BAO-26** étape 4 (`src/core/leveling/**`) : aucun fichier commun. **SONDAGES-REUNIONS** et **TABLEAU-BLANC** : aucun fichier
  commun. File du contrat des documents : `print-html.ts` lu seulement ; si un bloc nouveau de `PrintDocument` devenait nécessaire, la session
  s'arrête et écrit une demande (rang après TABLEAU-BLANC). *(Orchestrateur, moment A, D-274.)*
- Fin : `npm run typecheck`, `npm run lint:boundaries`, essais touchés, inventaires rejoués (`presets-sans-assistant`, `connectors-portees`,
  `f1a-classement-tables`, export anonymisé d'un espace qui a un dossier citant un autre compte), `bao22-deux-postes.test.ts` rejoué,
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-22`. *(Orchestrateur, moment A, D-274.)*

**Limites à écrire** : D7 vaut aussi pour un dossier (archivage refusé au point resté sur le poste) ; textes du dossier gardés dans
l'historique du projet (question n° 105 ouverte) ; aucune reprise du budget (montants tapés) ; aucun graphique dans le PDF (tableau du
cumul seulement). *(Orchestrateur, moment A, D-274.)*

**UC** : rattachement inchangé (UC-17, UC-18, UC-19 ; aucun UC clos). **Questions nouvelles au propriétaire** : aucune.
*(Orchestrateur, moment A, D-274.)*
```

---

## BAO-22, dossier d'opportunité : source unique de la phrase du score et suites, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger, un bloquant » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*

- **Niveau 2 : Sonnet 5.5, effort moyen.** Raison : changement petit et mécanique (une constante déplacée, trois imports, un essai de plus),
  sans règle de droits, sans donnée personnelle, sans contrat. Branche `claude/bao-22-reprise`, partie de `5be6bcb56` ou plus récente. **UC** : UC-17, UC-18,
  UC-19. Rien dans cette demande n'exige le niveau 3. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

> **Demande venue de la relecture du moment C de l'étape 3** (journal de cette fiche, « Mineurs pour une relance », et « suite de la
> coordination » du 2026-11-27) : la phrase « Ce score aide à comparer ; il ne décide pas. » est écrite deux fois dans le code (CH-12), et
> le contrôle « le chemin est un dossier » devait être comparé à `budget-export.ts`. ANALYSES-DESSIN est intégré : la condition posée
> est remplie. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

**Constat de la coordination, relevé sur `82b70b1ad`** (à confirmer au début, `git grep`) : la phrase est écrite dans deux constantes. `MATRIX_AID_NOTE`
(`src/renderer/features/analyses/analyses-text.ts` l. 67) est lue par `DecisionMatrixContent.tsx` (l. 197 et 209) et par `MatrixBars.tsx`
(l. 12 et 45). `OPPORTUNITY_MATRIX_AID` (`src/core/analyses/opportunity-print.ts` l. 37-38) est lue l. 95 seulement. Le noyau ne peut pas
importer l'écran : la source unique va donc dans le noyau. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*
1. **Une seule constante**, `MATRIX_AID_NOTE`, écrite dans `src/core/analyses/decision-matrix.ts` (près de `MATRIX_SCORE_OPTIONS`, l. 17),
   avec son commentaire : « phrase unique de l'aide, lue par l'écran, les barres et le dossier imprimé (CH-12) ». Le texte ne change pas
   d'un signe : « Ce score aide à comparer ; il ne décide pas. » (point final compris).
2. `src/core/analyses/opportunity-print.ts` : retirer `OPPORTUNITY_MATRIX_AID` (l. 37-38, commentaire compris), importer `MATRIX_AID_NOTE`
   de `./decision-matrix` (l. 10 l'importe déjà pour `scoreDecisionMatrix` : ajouter le nom à cet import), et l'employer l. 95. Aucun
   autre usage de `OPPORTUNITY_MATRIX_AID` n'existe dans `src/` ni `tests/` (à vérifier par `git grep`).
3. `src/renderer/features/analyses/analyses-text.ts` l. 66-67 : la constante locale est remplacée par `export { MATRIX_AID_NOTE } from
   '../../../core/analyses/decision-matrix';` avec un commentaire d'une ligne (« source : noyau »). **Ainsi `DecisionMatrixContent.tsx` et
   `MatrixBars.tsx` (fichiers à attribution double, CH-257) ne sont pas touchés** et leurs essais gardent leur import.
4. **Un essai de source unique** : la phrase **entre guillemets de code** (`'…'`, `"…"` ou `` `…` ``) n'apparaît dans aucun fichier de `src/` sauf `decision-matrix.ts`. Les commentaires ne comptent pas : `MatrixBars.tsx` l. 6 la cite dans un commentaire (CH-257, non modifié) (lecture des
   fichiers, comme font les essais de frontières) ; et l'écran de la matrice, les barres et le HTML du dossier imprimé portent tous trois
   exactement `MATRIX_AID_NOTE`.
5. **Contrôle « le chemin est un dossier »** (`src/backend/modules/analyses/export-pdf.ts` l. 45). Constat de la coordination : la ligne est
   **identique** à `src/backend/modules/finance/budget-export.ts` l. 50 (même condition, même code `VALIDATION`, même texte, même place :
   avant `prepareExportTarget`). Elle n'est pas en double de `src/backend/util/export-target.ts` l. 72 : celle-ci ne voit que le nom **complété** par
   `.pdf`, la ligne de `export-pdf.ts` voit le chemin **tapé** (un dossier « Exports » deviendrait sinon « Exports.pdf », accepté). **Ne rien
   changer au code.** Ajouter l'essai manquant (aucun essai ne couvre ce refus aujourd'hui, à vérifier) : voir « Essais ». Dire au journal
   que la comparaison est faite et conforme. Ne pas toucher `budget-export.ts` ni `export-target.ts`.
6. Aucun texte visible ne change, aucun contrat, aucun rôle, aucune ligne du catalogue, aucune règle de calcul. Le guide 06 cite la phrase
   (l. 1072, 1094, 1112) : le texte étant le même, **aucune ligne du guide ne change** ; le dire au journal.

**Fichiers** (seuls modifiables) : `src/core/analyses/decision-matrix.ts`, `src/core/analyses/opportunity-print.ts`,
`src/renderer/features/analyses/analyses-text.ts`, essais nouveaux `tests/unit-web/bao22-phrase-aide.test.ts` (écran et barres comme `bao22-matrice-ecran.test.ts` ; HTML du dossier par `opportunityPrintDocument` et `printHtml`, purs) et
`tests/integration/bao22-dossier-refus-dossier.test.ts`, cette fiche (journal). **Jamais** : `DecisionMatrixContent.tsx`, `MatrixBars.tsx`
(CH-257), `export-pdf.ts`, `budget-export.ts`, `export-target.ts`, `earned-value.ts`, `access/**`, `masking.ts`, `dependencies.ts`,
`reports/service.ts`, le guide 06, `.github/`. Les essais existants (`bao22-matrice-ecran`, `bao22-dossier-pdf`, `bao22-droits`,
`analyses-dessin-3-matrice`) ne changent pas : ils doivent rester verts sans retouche. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*
- **Source unique** (`bao22-phrase-aide.test.ts`) : Claire ouvre la matrice « Choix du progiciel » à l'écran : la phrase de l'aide est
  `MATRIX_AID_NOTE` **importée de `src/core/analyses/decision-matrix.ts`** (jamais de `analyses-text.ts`) ; Paul affiche les barres : même phrase ; Marc exporte le dossier citant cette matrice : le HTML reçu par l'imprimeur
  contient `MATRIX_AID_NOTE`. Lecture des fichiers : la phrase n'est écrite entre guillemets que dans `decision-matrix.ts`. Rouge avant le changement : elle l'est dans `analyses-text.ts` et dans `opportunity-print.ts`, et pas encore dans `decision-matrix.ts`.
- **Destination qui est un dossier** (`bao22-dossier-refus-dossier.test.ts`, modèle `bao22-dossier-pdf.test.ts`) : Hugo exporte le dossier vers
  un dossier existant créé sous `env.root` (hors de l'espace, comme `exportTo`) : refus `VALIDATION`, texte « Le chemin indiqué est un dossier : ajoutez un nom de fichier. », **aucun appel à
  l'imprimeur, aucune lecture** (`projects.get` et `analysis.get` non appelés, comme l'essai de destination refusée de ce fichier) et
  aucun fichier écrit ; même refus pour un dossier nommé sans extension (« Exports », qui deviendrait « Exports.pdf ») ; Nadia exporte vers
  un nom neuf : permis (témoin).
- **Mutations** (chacune tuée) : (m1) l'écran de la matrice retrouve sa propre phrase (une lettre changée dans `analyses-text.ts`) ; (m2) le
  dossier imprimé retrouve une copie locale ; (m3) la phrase du noyau perd son point final ; (m4) le contrôle de dossier de `export-pdf.ts`
  est retiré (à jouer sur copie, jamais commité) : l'essai « dossier sans extension » doit rougir ; (m5) le contrôle est placé après la
  lecture de `analysis.get` : l'essai « aucune lecture » doit rougir.
- **Rejeu** : `npx vitest run` sur `tests/unit/bao22-*`, `tests/unit-web/bao22-*`, `tests/unit-web/analyses-dessin-*`,
  `tests/integration/bao22-*` ; `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` ; puis `node scripts/build.mjs` et
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao22-analyses.spec.ts tests/e2e/bao22-dossier.spec.ts
  tests/e2e/analyses-dessin-parcours.spec.ts`. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

**Chevauchements** : aucun fichier commun avec BAO-24 relance 2 (`earned-value.ts`, `bao24-*`, guide 06) ni avec EQUIPE-DROITS 1b (CH-277 :
`access/service.ts`, `masking.ts`, `dependencies.ts`, `reports/service.ts`). Seul le guide 06 est cité, en lecture : il ne change pas.
La session peut partir en parallèle. À la fin : journal (constat, comparaison avec `budget-export.ts`, essais, mutations, rejeu), UC
couverts, limites, aucune annonce « terminé » sans l'e2e rejoué sur le produit construit. *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

Aucun passage nouveau. Les trois fichiers modifiables sont dans les dossiers de BAO-22 (`src/core/analyses/**`,
`src/renderer/features/analyses/**`, ligne BAO22.boite-a-outils). `DecisionMatrixContent.tsx` et `MatrixBars.tsx` (CH-257, attribution
double avec ANALYSES-DESSIN) ne sont **pas** modifiés, grâce au renvoi de `analyses-text.ts` (point 3). Si la session juge ce renvoi
impossible, elle s'arrête et le dit ; un passage **CH-282** serait alors à inscrire pour
`src/renderer/features/analyses/MatrixBars.tsx` l. 12 (import) et `DecisionMatrixContent.tsx` l. 27 (import), rien d'autre.
À l'intégration, la coordination met à jour la fiche ANALYSES-DESSIN (`docs/chantiers/ANALYSES-DESSIN.md` l. 239 cite la phrase) seulement
si elle nomme la constante ; ce n'est pas à la session.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **Contrôle « chemin = dossier » copié dans huit fichiers** : ne rien factoriser dans cette reprise. Demande inscrite pour plus tard : une aide commune « chemin = dossier » (option de `prepareExportTarget`), à confier au titulaire de `src/backend/util/export-target.ts` (CH-12).
2. **Nom du fichier d'essai** `bao22-dossier-refus-dossier.test.ts` : gardé.
3. Passage éventuel (renvoi de `analyses-text.ts` jugé impossible) : **CH-282**.

---

### Journal de la reprise « source unique de la phrase du score » (session BAO-22, niveau 2)

- **Constat** (`git grep`, tête `746da4a`) : conforme à la consigne. La phrase était écrite dans `analyses-text.ts` (`MATRIX_AID_NOTE`) et `opportunity-print.ts` (`OPPORTUNITY_MATRIX_AID`, un seul usage, l. 95). Aucun autre usage de `OPPORTUNITY_MATRIX_AID` dans `src/` ni `tests/`.
- **Fait** : `MATRIX_AID_NOTE` écrite dans `src/core/analyses/decision-matrix.ts` (même texte, point final compris) ; `opportunity-print.ts` l'importe et l'emploie, l'ancienne constante est retirée ; `analyses-text.ts` la renvoie par `export { MATRIX_AID_NOTE } from '../../../core/analyses/decision-matrix'`. Le renvoi était possible : `DecisionMatrixContent.tsx` et `MatrixBars.tsx` ne sont pas touchés, CH-282 n'est pas nécessaire. Aucun texte affiché ne change.
- **Guide 06** (l. 1072, 1094, 1112) : texte identique, aucune ligne du guide ne change. `ANALYSES-DESSIN.md` l. 239 : à voir par la coordination (elle cite la phrase, pas la constante).
- **Contrôle « le chemin est un dossier »** : `export-pdf.ts` l. 45 comparé à `budget-export.ts` l. 50 : même condition, même code `VALIDATION`, même texte, même place (avant `prepareExportTarget`). Conforme, **code inchangé**. `budget-export.ts` et `export-target.ts` non touchés. Factorisation : non faite (décision 1 de la coordination).
- **Essais** : `tests/unit-web/bao22-phrase-aide.test.ts` (5 essais ; rouge avant le changement : 4 sur 5 rouges, dont la lecture des fichiers qui trouvait la phrase dans `analyses-text.ts` et `opportunity-print.ts`). `tests/integration/bao22-dossier-refus-dossier.test.ts` (3 essais : dossier « Exports.pdf », dossier « Exports » sans extension, nom neuf Nadia). Ce dernier est **vert dès le départ** : le contrôle existait déjà, il manquait l'essai (et non un défaut).
- **Mutations** (appliquées, constatées rouges, retirées par `git checkout`) : m1 phrase locale dans `analyses-text.ts` → écran et barres rouges ; m2 copie locale dans le dossier imprimé → essai de lecture des fichiers rouge (le texte étant identique, le HTML seul ne le voit pas) ; m3 point final retiré → 2 rouges ; m4 contrôle de dossier retiré → « Exports » rouge ; m5 contrôle placé après `analysis.get` → « Exports » rouge (« aucune lecture »).
- **Rejeu** : `npx vitest run` sur `tests/unit/bao22-*`, `tests/unit-web/bao22-*`, `tests/unit-web/analyses-dessin-*`, `tests/integration/bao22-*` : 20 fichiers, 189 essais verts ; `npm run typecheck` propre ; `lint:boundaries` conforme ; `lint:overlaps` « aucun chevauchement trouvé » ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `bao22-analyses`, `bao22-dossier`, `analyses-dessin-parcours` : 6 sur 6 verts.
- **Limites** : l'essai de lecture des fichiers ne regarde que `src/` (`.ts/.tsx/.js/.mjs`), comme demandé ; `npm run verify` complet non rejoué. **Demandes au coordinateur** : aucune.

- 2026-12-01 — **Reprise (source unique de la phrase du score), moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme » ; mineur gardé comme limite (assertion sans effet dans `bao22-dossier-refus-dossier` l. 50, cas déjà couvert par le dossier vide et l'imprimante non appelée). Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : la demande « une seule aide pour le contrôle « chemin = dossier » » est confiée au chantier EXPORT-CHEMIN-DOSSIER (passage CH-286). *(Orchestrateur, D-274.)*

- 2026-12-01 — Annonce P-6 : à l'intégration de la relance 1 de 1b (EQUIPE-DROITS), la coordination a recalé une attente d'un de vos essais (« lire tout le projet » exige désormais `items.list` **et** `items.get` entiers ; le tableau de bord lit l'aperçu des droits pour sa mention « lecture partielle »). *(Orchestrateur, D-274.)*
