# MANDAT-AUTONOMIE — Le chef de projet fait tout geste de gestion de projet dans Project OS (mandat du 2026-12-07)

- Chantier inscrit le 2026-12-07 par la coordination (ORCH), décision **D-288** (mandat du propriétaire, texte intégral :
  `docs/chantiers/mandat-autonomie/MANDAT-2026-12-07.md`). Suivi et registre des écarts : `docs/chantiers/mandat-autonomie/SUIVI.md`.
- **Branche de travail isolée** : `claude/mandat-autonomie-cp`, partie de `claude/orch-sauvegarde` `ea8516a99` (tout l'intégré non
  publié au 2026-12-05 ; `main` = `c08da9a7e`). Données fictives seulement. **Aucune mise en production** : décision distincte du
  propriétaire.
- Implémentation menée par la coordination (D-288 : « Prends en charge l'implémentation dans le dépôt »), par tranches ; chaque
  tranche : reproduction ou essais rouges d'abord, implémentation, relecture indépendante adverse, non-régression, parcours d'écran.
- Chantiers mis en pause sans livraison le 2026-12-05 (« stop arrête tous ») : CF-FIN E7-1, ODB-FIN T-E, CR-MODELE étape 3 ; leurs
  fichiers restent à leurs fiches. EQUIPE-DROITS et SD : en pause (D-281, D-282).

## Fichiers attribués

- **Lot 1, tranche L1-A (Gantt et portefeuille : même règle de dépendance)** : `src/core/domain/link-timing.ts`,
  `src/core/domain/critical-path.ts`, `src/core/portfolio/dependencies.ts`, `src/core/contracts/api/portfolio.ts` (genres de conflit,
  ajout seulement), `src/backend/modules/portfolio/service.ts` (passage des calendriers au calcul du portefeuille, si nécessaire),
  `src/renderer/features/portfolio/DependenciesTab.tsx` (libellés), essais nouveaux `tests/unit/mandat-l1-dependances.test.ts`,
  `tests/integration/mandat-l1-dependances.test.ts`, `tests/e2e/mandat-l1-dependances.spec.ts`, `docs/guide/07-portefeuille.md`
  (une phrase), ce journal et le suivi.
- **Lot 1, tranche L1-B (réunion de lancement créée une seule fois)** : `src/renderer/features/projects/NewProjectWizard.tsx`,
  `src/core/studio/starter-items.ts`, `src/backend/modules/meetings/service.ts` (création dans la bonne phase),
  `src/backend/modules/meetings/index.ts`, `src/core/contracts/api/meetings.ts` (`meetings.schedule` : phase facultative, ajout
  seulement), `src/renderer/features/meetings/QuickObjectDialog.tsx` (si le mécanisme y est partagé), essais nouveaux
  `tests/integration/mandat-l1-reunion-unique.test.ts`, `tests/unit-web/mandat-l1-reunion-unique.test.ts`,
  `tests/e2e/mandat-l1-reunion-unique.spec.ts`, ce journal et le suivi.
- **Vague 1 (lots 2, 2 bis, 3, 4 et extension F ; CH-326)** — chaque tranche sur sa branche `claude/mandat-<code>`, plus ses essais nouveaux, une ligne du guide concerné et son journal (sous « ### <code> » dans ce fichier), **et seulement ces fichiers** :
  - **doc-a** ([Lot 2 · vague 1] Doc-A : éditeur natif DOCX par blocs, PV de recette de bout en bout (gén…) : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts`, `src/core/documents/wordml-build.ts`, `src/core/documents/wordml.ts`, `src/core/documents/print-html.ts`, `src/renderer/features/documents/DocumentView.tsx`, `src/renderer/features/documents/NativeEditor.tsx`, `src/renderer/features/documents/ExportPdfAction.tsx`, `src/renderer/components/rich-editor/RichEditor.tsx`, `tests/integration/documents-natif.test.ts`, `tests/e2e/documents-natif-pv.spec.ts`, `docs/guide/08-documents-modeles.md`.
  - **doc-b1** ([Lot 2 · vague 1, en parallèle de 2] Doc-B1 : modèles neutres du relevé de décisions et du…) : `src/core/documents/library-deliverables.ts`, `tests/unit/documents.test.ts`.
  - **j1** ([Lot 2 · vague 1, en parallèle] J1 : anomalies du décideur (écart tracé par compte ; décid…) : `src/backend/modules/core/phases.ts`, `tests/integration/phase-roles.test.ts`, `src/renderer/features/studio/StepPanel.tsx`, `src/core/studio/milestone-editing.ts`, `tests/e2e/phase-roles.spec.ts`.
  - **b1** ([Lot 2 bis · vague 1, en parallèle] B-1 : console de séance (clavier et télécommande, PDF …) : `src/renderer/features/meetings/SlidesPane.tsx`, `src/renderer/features/meetings/SessionConsole.tsx`, `src/main/main.ts`, `src/main/public-screen.ts`, `src/renderer/components/viewer/deck-session.ts`, `tests/unit/public-screen.test.ts`.
  - **b2** ([Lot 2 bis · vague 1, en parallèle] B-2 : briques du diaporama (KPI daté, notes d'orateur,…) : `src/core/presentations/deck-build.ts`, `src/core/reports/deck.ts`, `src/renderer/components/chart/loader.ts`, `src/renderer/features/projects/views/TimelineView.tsx`, `src/renderer/features/diagrams/ExportActions.tsx`, `tests/unit/bao-7-diaporama.test.ts`.
  - **l3-1** ([Lot 3 · vague 1, en parallèle] 3-1 : COPIL (préparer le rapport d'un point choisi, donnée…) : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts`, `src/backend/modules/reports/migrations.ts`, `src/core/reports/snapshot.ts`, `src/core/reports/report-values.ts`, `src/renderer/features/reports/ReportsTab.tsx`, `src/renderer/features/communications/data.ts`, `src/renderer/features/types.ts`, `tests/unit/bao-7-depuis.test.ts`, `tests/integration/bao-7-word.test.ts`, `tests/e2e/bao-7-rapport.spec.ts`.
  - **l3-2** ([Lot 3 · vague 1, en parallèle] 3-2 : Studio (décideur et indicateurs dans les scénarios ;…) : `src/core/studio/trial.ts`, `src/renderer/features/studio/trial-view.ts`, `src/renderer/features/studio/ScenarioCompare.tsx`, `tests/unit/sm23-scenarios.test.ts`, `tests/unit-web/sm23-ecran-scenarios.test.ts`, `tests/e2e/sm30-recette-principale.spec.ts`, `tests/fixtures/methods/ (nouveaux fichiers seulement)`.
  - **l3-3** ([Lot 3 · vague 1, en parallèle] 3-3 : KPI (quatre mesures distinctes, cas 1 j et 9 j, donn…) : `src/core/domain/cockpit.ts`, `src/core/domain/wbs-rollup.ts`, `src/core/timesheets/summary.ts`, `src/renderer/features/projects/CockpitView.tsx`.
  - **l4-1** ([Lot 4 · vague 1, en parallèle] 4-1 : dette de charge visible (disponible de la semaine, r…) : `src/core/finance/workload.ts`, `src/core/contracts/api/finance.ts`, `src/core/contracts/api/portfolio.ts`, `src/core/portfolio/workload.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `docs/guide/07-portefeuille.md`, `tests/e2e/mandat-ext-c-dette.spec.ts`.
  - **x-f1** ([Extension F · vague 1, en parallèle] X-F1 : Mon travail (décideur et date sur chaque déci…) : `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `tests/unit-web/mandat-f-mon-travail.test.ts`, `tests/e2e/mandat-f-mon-travail.spec.ts`, `docs/chantiers/mandat-autonomie/PROTOCOLE-ERGONOMIE-F.md`.
- **Vague 2 (lots 1, 2, 2 bis, 3, 4, extensions D et F ; CH-330)** — chaque tranche sur sa branche `claude/mandat-<code>` (arbre `/home/user/wt-v2-<code>`), plus ses essais nouveaux nommés d'après elle, une ou deux phrases du guide concerné et sa note `docs/chantiers/mandat-autonomie/livraisons/<code>.md`, **et seulement ces fichiers** :
  - **j2** ([Lot 2 · vague 2] J2 : preuve exigée au jalon (déclaration, fichier, version, visas sur la version courante ou…) : `src/backend/modules/core/phases.ts`, `src/core/contracts/method-v2.ts`, `src/core/domain/method-validation.ts`, `src/core/domain/method-reader.ts`, `src/core/domain/obligations.ts`, `src/backend/modules/docreviews/service.ts`, `src/backend/modules/documents/service.ts`, `src/renderer/features/projects/ExpectedDocuments.tsx`, `src/renderer/features/studio/StepDeliverables.tsx`, `docs/guide/05-phases-jalons.md`, `docs/guide/03-methodes-studio.md`, `tests/fixtures/studio-reference/` (nouveaux fichiers seulement), `tests/integration/bao21-visa-circuit.test.ts`, `tests/unit/sm17-obligations.test.ts`.
  - **doc-b2** ([Lot 2 · vague 2] Doc-B2 : « Créer ce livrable » depuis le projet et mêmes gestes pour la note de cadrage, le …) : `src/core/documents/library-deliverables.ts`, `src/renderer/features/documents/DocumentsTab.tsx`, `src/renderer/features/documents/GenerateDialog.tsx`, `docs/guide/08-documents-modeles.md`.
  - **doc-c** ([Lot 2 · vague 2] Doc-C : copie à l'identique de toute version (xlsx, pptx, docx, pdf…) sans programme tiers ;…) : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/index.ts`, `src/backend/modules/documents/office-export.ts`, `src/core/documents/office-exports.ts`, `src/renderer/features/documents/DocumentView.tsx`, `src/renderer/features/documents/ExportOfficeAction.tsx`, `src/renderer/features/projects/CardComments.tsx`.
  - **doc-h** ([Lot 2 · vague 2] Doc-H : comparer et fusionner deux versions natives d'un livrable (S15-b)…) : `src/core/documents/native-merge.ts` (nouveau), `src/renderer/features/documents/NativeEditor.tsx`, `src/renderer/features/documents/NativeMergePanel.tsx` (nouveau).
  - **l3-4** ([Lot 3 · vague 2] 3-4 : indicateur de comité figé (unité, date d'arrêté, exclusions, sources), pièces du point…) : `src/backend/modules/reports/service.ts`, `src/backend/modules/reports/migrations.ts`, `src/core/contracts/api/reports.ts`, `src/core/reports/snapshot.ts`, `src/core/reports/report-values.ts`, `src/core/reports/deck.ts`, `src/core/communications/context.ts`, `src/core/portfolio/indicators.ts`, `src/renderer/features/projects/CockpitView.tsx`, `src/renderer/features/reports/ReportsTab.tsx`, `src/renderer/components/print/DashboardExportButton.tsx`.
  - **l3-1b** ([Lot 3 · vague 2] 3-1b : « Communications » ouvert sur le point choisi sélectionne le texte « Rapport d'avance…) : `src/renderer/features/communications/CommunicationsTab.tsx`, `src/renderer/features/communications/data.ts`, `src/renderer/features/projects/ProjectPage.tsx`, `src/renderer/features/types.ts`.
  - **l4-2** ([Lot 4 · vague 2] 4-2 : moteur de simulation multi-projets en lecture seule (report, réaffectation, reprise du…) : `src/backend/modules/portfolio/service.ts`, `src/core/contracts/api/portfolio.ts`, `src/core/leveling/leveling.ts`, `src/core/portfolio/workload-scenario.ts` (nouveau), `src/core/portfolio/workload.ts`, `src/core/timesheets/replan.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx` (nouveau), `docs/guide/07-portefeuille.md`.
  - **l4-1b** ([Lot 4 · vague 2] 4-1b : onglet « Charge » du projet et fiche ressource : retard séparé de la charge sans date…) : `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/resources/ResourceCardDialog.tsx`, `tests/e2e/bao4-replanifier.spec.ts`, `tests/e2e/bao4-temps.spec.ts`.
  - **x-f2** ([Extension F · vague 2] X-F2 : jalons à surveiller dans « Mon travail », parcours au clavier, petit écran, e2e…) : `src/core/reminders/compute.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `src/renderer/features/my-work/data.ts`, `tests/helpers/sm22-atelier.ts`.
  - **b4** ([Lot 2 bis · vague 2] B-4 : dossier de séance depuis un point, pièces versionnées, V2 projetée, version présen…) : `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/index.ts`, `src/core/contracts/api/meetings.ts`, `src/backend/modules/documents/pptx.ts`, `src/main/main.ts`, `src/main/public-screen.ts`, `src/renderer/features/meetings/PreparationPanel.tsx`, `src/renderer/features/meetings/SlidesPane.tsx`, `src/renderer/features/meetings/SessionConsole.tsx`, `src/renderer/features/meetings/MeetingView.tsx`.
  - **x-d** ([Extension D · vague 2] X-D : arbitrages financiers dans les deux sens, sauf l'effet d'une économie approuvée …) : `src/core/analyses/opportunity.ts`, `src/core/analyses/opportunity-print.ts`, `src/renderer/features/analyses/OpportunityContent.tsx`, `src/core/changes/report-budget.ts`, `src/renderer/features/changes/BudgetReportSection.tsx`, `src/renderer/features/changes/load.ts`, `docs/guide/06-risques-budget.md`, `tests/e2e/changements-report-budget.spec.ts`, `tests/integration/changements-report-budget.test.ts`, `tests/unit/changements-report-budget.test.ts`, `tests/integration/bao22-dossier-pdf.test.ts`.
  - **l1-b2** ([Lot 1 · suite] L1-B2 : après fermeture de l'assistant sur un échec, relancer depuis le projet les éléments de…) : `src/renderer/features/meetings/MeetingsTab.tsx`, `src/renderer/features/meetings/QuickObjectDialog.tsx`, `src/core/studio/starter-items.ts`, `src/renderer/features/projects/NewProjectWizard.tsx`.
- **Vague 3 (lots 2, 3, 4, extensions A, C, D, F et conditions transverses ; CH-332)** — chaque tranche sur sa branche `claude/mandat-<code>` (arbre `/home/user/wt-v3-<code>`), plus sa note `docs/chantiers/mandat-autonomie/livraisons/<code>.md` ; un guide n'a qu'un responsable (les phrases des autres tranches sont rédigées dans leur note et posées par la coordination à l'intégration), **et seulement ces fichiers** :
  - **j3** ([Lot 2 · vague 3] J3 : approbation réservée au rôle sur option par jalon, garde unique (sortie, point, clôt…) : `src/core/contracts/method.ts`, `src/core/contracts/entities.ts`, `src/core/domain/method-reader.ts`, `src/core/domain/method-validation.ts`, `src/core/domain/method-diff.ts`, `src/core/studio/milestone-editing.ts`, `src/backend/modules/core/phases.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/renderer/features/studio/StepPanel.tsx`, `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `src/renderer/features/projects/views/KanbanBoardMenu.tsx`, `docs/guide/05-phases-jalons.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/mandat-j3-approbation.test.ts` (nouveau), `tests/unit-web/mandat-j3-approbation-ecrans.test.ts` (nouveau), `tests/integration/mandat-j3-approbation-reservee.test.ts` (nouveau), `tests/integration/mandat-j3-rejeu.test.ts` (nouveau), `tests/e2e/mandat-j3-go-mep.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/j3.md` (nouveau).
  - **l4-3** ([Lot 4 · vague 3] 4-3 : appliquer un scénario de charge vérifié (nouvelle simulation, droits, rev, une seul…) : `src/core/portfolio/workload-scenario.ts`, `src/core/contracts/api/portfolio.ts`, `src/renderer/features/portfolio/WorkloadScenarioDialog.tsx`, `src/renderer/features/portfolio/scenario-writes.ts` (nouveau), `docs/guide/07-portefeuille.md`, `tests/unit/mandat-l4-3-ecritures.test.ts` (nouveau), `tests/unit-web/mandat-l4-3-application.test.ts` (nouveau), `tests/integration/mandat-l4-3-application.test.ts` (nouveau), `tests/e2e/mandat-l4-3-situation-08.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/l4-3.md` (nouveau).
  - **l4-4** ([Lot 4 · vague 3] 4-4 : simuler un glissement inter-projets en lecture seule (situation 10 : avals, jalons,…) : `src/core/portfolio/dependency-slip.ts` (nouveau), `src/renderer/features/portfolio/slip-load.ts` (nouveau), `src/renderer/features/portfolio/DependencySlipDialog.tsx` (nouveau), `src/renderer/features/portfolio/DependenciesTab.tsx`, `tests/unit/mandat-l4-4-glissement.test.ts` (nouveau), `tests/integration/mandat-l4-4-glissement.test.ts` (nouveau), `tests/unit-web/mandat-l4-4-glissement-ecran.test.ts` (nouveau), `tests/e2e/mandat-l4-4-glissement.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/l4-4.md` (nouveau).
  - **doc-b3** ([Lot 2 · vague 3] Doc-B3 : note de cadrage, relevé et PV de mise en production aboutis depuis « Créer ce li…) : `src/core/documents/sources.ts`, `src/core/documents/auto-bindings.ts`, `src/core/documents/library-deliverables.ts`, `src/renderer/features/documents/create-deliverable-steps.ts`, `src/renderer/features/documents/CreateDeliverableDialog.tsx`, `src/renderer/features/documents/DocumentsTab.tsx`, `src/renderer/features/documents/DocumentView.tsx`, `docs/guide/08-documents-modeles.md`, `docs/chantiers/mandat-autonomie/livraisons/doc-b3.md` (nouveau), `tests/unit/mandat-doc-b3-livrables.test.ts` (nouveau), `tests/integration/mandat-doc-b3-livrables.test.ts` (nouveau), `tests/e2e/mandat-doc-b3-livrables.spec.ts` (nouveau), `tests/unit-web/mandat-doc-b3-releve.test.ts` (nouveau), `tests/unit/mandat-doc-b2-livrables.test.ts`, `tests/integration/mandat-doc-b2-livrables.test.ts`, `tests/e2e/mandat-doc-b2-livrables.spec.ts`, `tests/unit/bao13-sources-etapes.test.ts`, `tests/unit/documents.test.ts`, `tests/unit-web/documents-releve.test.ts`.
  - **l3-4b** ([Lot 3 · vague 3] 3-4b : édition diffusée d'un point (gardée avec le point, consultable), pièces ajoutées a…) : `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/index.ts`, `src/backend/modules/reports/service.ts`, `src/backend/modules/reports/migrations.ts`, `src/core/reports/report-values.ts`, `src/core/reports/deck.ts`, `src/renderer/features/reports/ReportsTab.tsx`, `src/renderer/features/reports/data.ts`, `src/renderer/features/reports/reports.css`, `src/renderer/features/reports/DiffuseDialog.tsx` (nouveau), `src/renderer/features/reports/diffuse-steps.ts` (nouveau), `src/backend/modules/documents/bao16-dashboard.ts`, `src/core/documents/dashboard-print.ts`, `docs/guide/04-projets-vues.md`, `docs/chantiers/mandat-autonomie/livraisons/l3-4b.md` (nouveau), `tests/unit/mandat-l3-4b-annexe.test.ts` (nouveau), `tests/unit/mandat-l3-4b-export-mesures.test.ts` (nouveau), `tests/integration/mandat-l3-4b-edition.test.ts` (nouveau), `tests/integration/mandat-l3-4b-export-mesures.test.ts` (nouveau), `tests/unit-web/mandat-l3-4b-diffuser.test.ts` (nouveau), `tests/e2e/mandat-l3-4b-edition-diffusee.spec.ts` (nouveau), `tests/e2e/mandat-l3-4b-export-mesures.spec.ts` (nouveau).
  - **x-q** ([Conditions transverses · vague 3] X-Q (sans CH-RD) : risque → action de traitement, risque réalisé → probl…) : `src/core/raid/treatments.ts` (nouveau), `src/renderer/features/raid/RaidTreatments.tsx` (nouveau), `src/renderer/features/raid/RaidTab.tsx`, `src/renderer/features/raid/raid-data.ts`, `src/renderer/features/raid/raid.css`, `src/core/quality/chains.ts` (nouveau), `src/core/quality/proces-verbal.ts`, `src/core/quality/traceability.ts`, `src/renderer/features/quality/FailedExecutions.tsx` (nouveau), `src/renderer/features/quality/RecetteTab.tsx`, `src/renderer/features/quality/quality.css`, `src/renderer/components/linked-create.tsx` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/x-q.md` (nouveau), `tests/unit/mandat-x-q-chaines.test.ts` (nouveau), `tests/unit-web/mandat-x-q-ecrans.test.ts` (nouveau), `tests/integration/mandat-x-q-chaines.test.ts` (nouveau), `tests/e2e/mandat-x-q-chaines.spec.ts` (nouveau).
  - **x-s** ([Conditions transverses · vague 3] X-S (recherche seulement) : rechercher une phrase dans toutes les versio…) : `src/core/contracts/api/search.ts`, `src/core/domain/search-rank.ts`, `src/backend/modules/search/sources.ts`, `src/backend/modules/search/service.ts`, `src/renderer/features/search/search-messages.ts`, `src/renderer/features/search/SearchResults.tsx`, `src/renderer/features/search/use-search.ts`, `src/renderer/features/search/SearchDialog.tsx`, `src/renderer/shell/menu/document-request.ts` (nouveau), `docs/guide/01-installer-demarrer.md`, `docs/chantiers/mandat-autonomie/livraisons/x-s.md` (nouveau), `tests/unit/mandat-x-s-sources.test.ts` (nouveau), `tests/integration/mandat-x-s-recherche-pieces.test.ts` (nouveau), `tests/integration/mandat-x-s-invite.test.ts` (nouveau), `tests/unit-web/mandat-x-s-recherche-ecran.test.ts` (nouveau), `tests/e2e/mandat-x-s-recherche-pieces.spec.ts` (nouveau).
  - **suites-v2** ([Lot 4 et ext. C, D, F · vague 3] suites-v2 : marque « en retard » par élément dans la charge du projet (on…) : `src/core/contracts/api/finance.ts`, `src/core/finance/workload.ts`, `src/renderer/features/finance/WorkloadTab.tsx`, `docs/guide/06-risques-budget.md`, `tests/unit-web/mandat-l4-1b-charge-retard.test.ts`, `tests/e2e/mandat-l4-1b-charge-retard.spec.ts`, `tests/unit/mandat-l4-1-dette.test.ts`, `tests/unit/bao4-charge-reste.test.ts`, `tests/unit/bao4-ra-regles.test.ts`, `tests/integration/bao4-charge.test.ts`, `src/core/reminders/due-label.ts` (nouveau), `src/renderer/features/reminders/reminders-model.ts`, `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `src/backend/modules/analyses/export-pdf.ts`, `tests/integration/mandat-extd.test.ts`, `src/renderer/features/projects/ProjectPage.tsx`, `tests/unit/mandat-suites-v2.test.ts` (nouveau), `tests/unit-web/mandat-suites-v2.test.ts` (nouveau), `tests/integration/mandat-suites-v2.test.ts` (nouveau), `tests/e2e/mandat-suites-v2.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/suites-v2.md` (nouveau).
  - **doc-e** ([Lot 2 · vague 3] Doc-E : matrice des formats avec « Modifier dans Project OS » et « Diffuser », opérations…) : `src/core/formats/types.ts`, `src/core/formats/matrix.ts`, `src/core/formats/inventory.ts`, `src/core/formats/documents.ts`, `src/core/formats/conversions.ts`, `src/renderer/features/documents/FormatsPage.tsx`, `docs/formats/MATRICE.md`, `tests/unit/formats-matrix.test.ts`, `tests/unit/mandat-doc-e.test.ts` (nouveau), `tests/integration/mandat-doc-e.test.ts` (nouveau), `tests/e2e/mandat-doc-e.spec.ts` (nouveau), `docs/conception/FORMATS.md`, `docs/chantiers/mandat-autonomie/livraisons/doc-e.md` (nouveau).
- **Vague 3 bis (extension D, après D-290 ; CH-333)** — même règle que la vague 3 (branche `claude/mandat-x-d2`, arbre `/home/user/wt-v3-x-d2`, base `19f911533`), **et seulement ces fichiers** :
  - **x-d2** (X-D2 : effet d'une économie approuvée au choix de la personne — libérer, réaffecter, constater plus tard ; tracé et annulable) : `src/core/changes/report-budget.ts`, `src/renderer/features/changes/report-budget.ts`, `src/renderer/features/changes/load.ts`, `src/renderer/features/changes/BudgetReportSection.tsx`, `src/renderer/features/changes/SavingEffectPanel.tsx` (nouveau), `src/renderer/features/changes/changes.css`, `tests/unit/mandat-x-d2-economie.test.ts` (nouveau), `tests/unit-web/mandat-x-d2-economie-ecran.test.ts` (nouveau), `tests/integration/mandat-x-d2-economie.test.ts` (nouveau), `tests/e2e/mandat-x-d2-economie.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/x-d2.md`.
- **Vague 4 (D-292 : une conversation par tranche ; CH-335)** — chaque tranche dans sa propre session Claude Code, créée par la coordination depuis la révision qui contient sa consigne (`docs/chantiers/mandat-autonomie/consignes/COMMUN.md` et `consignes/<code>.md`), sur sa branche `claude/mandat-<code>`, plus sa note `docs/chantiers/mandat-autonomie/livraisons/<code>.md` ; un guide n'a qu'un responsable, **et seulement ces fichiers** :
  - **doc-g** (Doc-G : modifier dans Project OS le texte, les notes et les cellules de tableau d'une diapositive d'un PPTX reçu, et la valeur d'une cellule sans formule d'un XLSX reçu ; nouvelle version, original intact, pertes dites avant la saisie) : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts` (seulement si le gestionnaire de `saveNativeVersion` doit changer), `src/backend/modules/documents/pptx.ts`, `src/backend/modules/documents/xlsx.ts`, `src/core/presentations/slide-text.ts` (nouveau), `src/core/spreadsheets/sheet-cells.ts` (nouveau), `src/core/formats/documents.ts`, `docs/formats/MATRICE.md` (régénérée), `docs/conception/FORMATS.md` (§ 3 seulement), `src/renderer/features/documents/DocumentView.tsx` (points d'entrée seulement), `src/renderer/features/documents/NativeEditor.tsx`, `src/renderer/features/documents/SlideTextEditor.tsx` (nouveau), `src/renderer/features/documents/SheetCellEditor.tsx` (nouveau), `src/renderer/features/documents/documents.css`, `docs/guide/08-documents-modeles.md`, `tests/fixtures/formats/recus-builder.ts` (nouveau), `tests/unit/mandat-doc-g-pptx.test.ts` (nouveau), `tests/unit/mandat-doc-g-xlsx.test.ts` (nouveau), `tests/integration/mandat-doc-g-edition.test.ts` (nouveau), `tests/integration/mandat-doc-g-pannes.test.ts` (nouveau), `tests/unit-web/mandat-doc-g-editeurs.test.ts` (nouveau), `tests/e2e/mandat-doc-g-fichiers-recus.spec.ts` (nouveau), `tests/unit/mandat-doc-e.test.ts`, `tests/integration/mandat-doc-e.test.ts`, `tests/e2e/mandat-doc-e.spec.ts`, `tests/integration/documents-natif.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/doc-g.md` (nouveau) ; relance 1 : `src/core/connectors/xlsx-sheet.ts` (passage nominatif, TECH.xlsx-ecriture, CF clos : `export` de `parseRange` et de la fonction de colonne d'une référence seulement, sans changement de comportement) ; relance 2 : `src/renderer/features/documents/native-office.css` (nouveau : règles de Doc-G déplacées hors de `documents.css`, garde UI-SOMBRE).
  - **j2b** (J2b : l'auteur de la méthode peut exclure le visa « Favorable avec réserves » pour un document attendu, D-291 Q14 ; nombre de sections « à rédiger » montré au visa et à la preuve du jalon sans rien bloquer, Q23) : `src/core/contracts/method-v2.ts`, `src/core/domain/method-validation.ts`, `src/core/domain/obligations.ts`, `src/core/documents/sources.ts`, `src/renderer/features/studio/StepDeliverables.tsx`, `src/renderer/features/projects/ExpectedDocuments.tsx` (signatures exportées inchangées), `src/renderer/features/docreviews/VisaPanel.tsx`, `src/renderer/features/docreviews/VisaPanelView.tsx`, `docs/guide/03-methodes-studio.md`, `docs/guide/05-phases-jalons.md`, `tests/unit/mandat-j2b-preuve.test.ts` (nouveau), `tests/integration/mandat-j2b-preuve.test.ts` (nouveau), `tests/unit-web/mandat-j2b-ecrans.test.ts` (nouveau), `tests/e2e/mandat-j2b-reserves-a-rediger.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/j2b.md` (nouveau).
  - **l3-5** (3-5 : une édition diffusée d'un point ne compte dans l'avancement et les indicateurs que si son document est prévu par la méthode, D-291 Q26 ; les valeurs figées d'un point gardent la personne responsable d'un retard, D-290 Q13) : `src/core/domain/cockpit.ts`, `src/core/reports/edition-progress.ts` (nouveau), `src/core/contracts/api/reports.ts`, `src/core/reports/snapshot.ts`, `src/core/reports/report-values.ts`, `src/core/reports/deck.ts` (commentaires seulement), `src/backend/modules/reports/service.ts`, `src/backend/modules/documents/bao16-dashboard.ts`, `src/renderer/features/projects/CockpitView.tsx`, `src/renderer/features/communications/data.ts`, `src/renderer/features/reports/diffuse-steps.ts`, `src/renderer/features/reports/DiffuseDialog.tsx`, `docs/guide/04-projets-vues.md`, `tests/unit/mandat-l3-5-avancement.test.ts` (nouveau), `tests/unit/mandat-l3-5-responsable.test.ts` (nouveau), `tests/integration/mandat-l3-5-editions.test.ts` (nouveau), `tests/integration/mandat-l3-5-responsable.test.ts` (nouveau), `tests/unit-web/mandat-l3-5-ecrans.test.ts` (nouveau), `tests/e2e/mandat-l3-5-point.spec.ts` (nouveau), `tests/integration/mandat-l3-4b-edition.test.ts`, `tests/unit-web/mandat-l3-4b-diffuser.test.ts`, `tests/e2e/mandat-l3-4b-edition-diffusee.spec.ts`, `tests/unit/mandat-l3-1-rapport-fige.test.ts`, `tests/integration/mandat-l3-1-copil.test.ts`, `tests/unit/mandat-l3-4-indicateurs.test.ts`, `tests/integration/mandat-l3-4-comite.test.ts`, `tests/integration/bao-16-tableau-de-bord.test.ts`, `tests/unit-web/mandat-l3-3-temps-panne.test.ts`, `tests/unit-web/mandat-l3-4-lecteur-partiel.test.ts`, `tests/unit-web/mandat-l3-1b-communications-point.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/l3-5.md` (nouveau).
  - **j3b** (J3b : « Préparer la demande de décision… », message prêt à copier adressé au décideur nommé d'un jalon, sans écriture ni droit nouveau ni envoi, D-290 Q19) : `src/core/communications/decision-request.ts` (nouveau), `src/core/communications/index.ts`, `src/renderer/features/projects/DecisionRequestDialog.tsx` (nouveau), `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `docs/guide/15-communications.md`, `tests/unit/mandat-j3b-message.test.ts` (nouveau), `tests/unit-web/mandat-j3b-demande-decision.test.ts` (nouveau), `tests/e2e/mandat-j3b-demande-decision.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/j3b.md` (nouveau).
- **v4-suites (après la vague 4 ; D-292 ; CH-337)** — sa propre session, depuis `consignes/v4-suites.md`, branche `claude/mandat-v4-suites`, note `docs/chantiers/mandat-autonomie/livraisons/v4-suites.md`, **et seulement ces fichiers** : `src/backend/modules/core/project-migration.ts`, `src/core/domain/method-diff.ts`, `src/renderer/features/documents/NativeEditor.tsx` (libellés d'un paragraphe relié seulement), `src/renderer/features/projects/ExpectedDocuments.tsx` (extraction de `readEvidenceFacts`, signatures existantes inchangées), `src/renderer/features/projects/DecisionRequestDialog.tsx`, `src/core/documents/dashboard-print.ts`, `src/backend/modules/documents/bao16-dashboard.ts`, `src/backend/modules/backup/anonymize.ts` (transfert de la zone close SAV-ANON-COURRIELS, CH-130), `tests/e2e/mandat-b1-console.spec.ts`, `tests/integration/sm26-changement-version.test.ts`, `tests/unit/mandat-coord-v2.test.ts`, `tests/unit-web/mandat-j3b-demande-decision.test.ts`, `tests/integration/sav-anon-inventaire.test.ts` (cas ajoutés ou description seulement), `tests/unit/mandat-v4-suites.test.ts` (nouveau), `tests/unit-web/mandat-v4-suites.test.ts` (nouveau), `tests/integration/mandat-v4-suites.test.ts` (nouveau), `tests/e2e/mandat-v4-suites.spec.ts` (nouveau), `docs/chantiers/mandat-autonomie/livraisons/v4-suites.md` (nouveau). Aucun guide (phrases dans la note).
- **Vague 5 (D-292 ; CH-339)** — chaque tranche dans sa propre session, depuis `consignes/<code>.md`, branche `claude/mandat-<code>`, note `docs/chantiers/mandat-autonomie/livraisons/<code>.md`, **et seulement ces fichiers** :
  - **l4-5** (relève d'une personne indisponible : actions reprises en une fois, « Annuler », message à copier ; S12, S11-a) : `src/core/resources/handover.ts` (nouveau), `src/core/communications/handover-message.ts` (nouveau), `src/core/communications/index.ts` (une ligne d'export), `src/renderer/features/portfolio/handover-load.ts` (nouveau), `src/renderer/features/portfolio/handover-writes.ts` (nouveau), `src/renderer/features/portfolio/HandoverDialog.tsx` (nouveau), `src/renderer/features/portfolio/handover.css` (nouveau), `src/renderer/features/portfolio/WorkloadPanel.tsx`, `docs/guide/07-portefeuille.md`, `docs/guide/15-communications.md` (une phrase), `tests/unit/mandat-l4-5-releve.test.ts`, `tests/unit/mandat-l4-5-message.test.ts`, `tests/unit-web/mandat-l4-5-releve-ecran.test.ts`, `tests/integration/mandat-l4-5-releve.test.ts`, `tests/integration/mandat-l4-5-temps-s11a.test.ts`, `tests/e2e/mandat-l4-5-releve.spec.ts` (nouveaux), `tests/unit-web/{mandat-l4-2-simulation-ecran,mandat-l4-1-dette-ecran,cal-charge-ecrans,pil-boutons-droits}.test.ts`, `tests/unit/{mandat-l1-dependances,cal-charge-pret,cal-mots-depart}.test.ts`, `tests/unit-web/mandat-l4-3-application.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/l4-5.md` (nouveau).
  - **l4-4b** (charge de chaque personne après un glissement simulé, lecture seule ; S10-b) : `src/core/contracts/api/portfolio.ts`, `src/core/portfolio/workload-scenario.ts`, `src/core/portfolio/dependency-slip.ts`, `src/renderer/features/portfolio/slip-load.ts`, `src/renderer/features/portfolio/DependencySlipDialog.tsx`, `src/renderer/features/portfolio/slip-charge.css` (nouveau, si nécessaire), `tests/unit/mandat-l4-4b-charge.test.ts`, `tests/integration/mandat-l4-4b-charge.test.ts`, `tests/unit-web/mandat-l4-4b-charge-ecran.test.ts`, `tests/e2e/mandat-l4-4b-charge-glissement.spec.ts` (nouveaux), `tests/unit/mandat-l4-4-glissement.test.ts`, `tests/unit-web/mandat-l4-4-glissement-ecran.test.ts`, `tests/e2e/mandat-l4-4-glissement.spec.ts`, `tests/unit/mandat-l4-2-scenario.test.ts`, `tests/integration/mandat-l4-2-simulation.test.ts`, `tests/unit/mandat-l4-3-ecritures.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/l4-4b.md` (nouveau).
  - **l3-5b** (ranger une édition diffusée comme nouvelle version d'un document prévu par la méthode ; D-291 Q26) : `src/renderer/features/reports/DiffuseDialog.tsx`, `src/renderer/features/reports/diffuse-steps.ts`, `src/renderer/features/reports/ReportsTab.tsx` (`DiffuseFor` seulement), `src/renderer/features/reports/reports.css`, `src/core/reports/edition-progress.ts`, `tests/unit/mandat-l3-5b-porteur.test.ts`, `tests/integration/mandat-l3-5b-porteur.test.ts`, `tests/unit-web/mandat-l3-5b-diffuser.test.ts`, `tests/e2e/mandat-l3-5b-porteur.spec.ts` (nouveaux), `tests/unit-web/mandat-l3-4b-diffuser.test.ts`, `tests/unit-web/mandat-l3-5-ecrans.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/l3-5b.md` (nouveau).
  - **l3-5c** (« Avancement global » du portefeuille et nombres de la génération des documents sans les éditions diffusées ; D-291 Q26) : `src/core/reports/edition-port.ts` (nouveau), `src/backend/modules/reports/index.ts`, `src/backend/modules/reports/service.ts`, `src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`, `src/backend/modules/documents/service.ts` (`counts` seulement), `tests/unit/mandat-l3-5c-portefeuille.test.ts`, `tests/integration/mandat-l3-5c-portefeuille.test.ts`, `tests/integration/mandat-l3-5c-generation.test.ts`, `tests/e2e/mandat-l3-5c-portefeuille.spec.ts` (nouveaux), `tests/integration/portfolio-bench.test.ts` (cas ajouté), `docs/chantiers/mandat-autonomie/livraisons/l3-5c.md` (nouveau).
- **Après D-293 (D-292 ; CH-340)** — chaque tranche dans sa propre session, depuis `consignes/<code>.md`, **et seulement ces fichiers** :
  - **l3-6** (Kanban : déplacer une carte change son statut, au choix du chef de projet pour ce projet ; D-293 Q28) : `src/core/contracts/api/boards.ts` (ajout seul), `src/backend/modules/boards/index.ts`, `src/backend/modules/boards/migrations.ts` (ajout de `boards.0009_status_choice` seulement), `src/backend/modules/boards/service.ts` (`state()` seulement), `src/backend/modules/boards/archive.ts` (`shownCards`, `unplacedCards` seulement), `src/backend/modules/boards/sort-copy.ts` (`shownIn` seulement), `src/backend/modules/boards/status-choice.ts` (nouveau), `src/core/domain/board-status.ts` (nouveau), `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/use-board-state.ts`, `src/renderer/features/projects/views/KanbanModeNote.tsx`, `src/renderer/features/projects/views/use-status-follow.ts` (nouveau), `src/renderer/features/projects/views/KanbanStatusQuestion.tsx` (nouveau), `src/renderer/features/projects/views/KanbanStatusDialog.tsx` (nouveau), `src/renderer/features/projects/views/KanbanTransitionDialog.tsx` (nouveau), `src/renderer/features/projects/views/kanban-status-messages.ts` (nouveau), `src/renderer/features/projects/views/kanban-status.css` (nouveau), `src/renderer/features/help/functions-help.tsx` (sujet `kanban` seulement), une entrée chacun dans `src/core/access/catalog.ts`, `src/core/access/domains.ts`, `src/core/access/profiles.ts` (plus le recalage, texte seulement, des numéros de ligne des raisons `board.*`), `src/backend/modules/sync/recovery-fields.ts`, `src/core/journal/action-labels.ts`, `docs/guide/04-projets-vues.md` (section Kanban), `tests/unit/mandat-l3-6-statuts.test.ts`, `tests/unit-web/mandat-l3-6-ecrans.test.ts`, `tests/integration/mandat-l3-6-choix.test.ts`, `tests/integration/mandat-l3-6-listes.test.ts`, `tests/integration/mandat-l3-6-deux-postes.test.ts`, `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`, `tests/fixtures/mandat-l3-6/methode.ts` (nouveaux), `tests/unit-web/klibre-ecrans.test.ts` (l. 254-261, 317-322), `tests/unit/{t4-migration,d2a-migrations,klibre-migration,d3-terminee-migration,d1b-migration-colonnes}.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts` (attentes rendues fausses seulement), `docs/chantiers/mandat-autonomie/livraisons/l3-6.md` (nouveau).
  - **ch-rd** (réserves d'un jalon validé avec réserves : suivies une à une, avec une tâche au Kanban, toutes liées ; D-293 Q27) : `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `src/renderer/features/quality/RecetteTab.tsx` (`MilestoneReserves`), `src/core/quality/reserve-follow.ts` (nouveau), `src/renderer/components/reserve-follow.tsx` (nouveau), `src/renderer/components/reserve-follow.css` (nouveau), `docs/guide/05-phases-jalons.md`, `tests/unit/mandat-ch-rd-reserves.test.ts`, `tests/unit-web/mandat-ch-rd-ecrans.test.ts`, `tests/integration/mandat-ch-rd-reserves.test.ts`, `tests/e2e/mandat-ch-rd-reserves.spec.ts`, `tests/fixtures/mandat-ch-rd/methode.ts` (nouveaux), `docs/chantiers/mandat-autonomie/livraisons/ch-rd.md` (nouveau).
  - **l3-6, relance 1 (CH-341)**, en plus des fichiers ci-dessus : `src/renderer/features/projects/views/board-columns-view.ts` (`assembleColumns` seulement : la règle unique en « Oui »), `src/renderer/features/projects/views/use-sort-state.ts` (`readColumn` seulement : une seule lecture de colonne), `src/renderer/features/projects/ItemEditor.tsx` (libellés du commentaire et de l'exception justifiée importés d'un module de textes commun, sans autre changement), `src/renderer/features/projects/status-texts.ts` (nouveau, ce module commun), `tests/integration/t12-chemins-evenements.test.ts` (garde du dépôt qui change le statut seulement), `tests/unit-web/t8-repartition-ecrans.test.ts` et `tests/unit-web/t8-planning-ecrans.test.ts` (cas « Oui » ajoutés seulement).
- **Après D-294 (D-292 ; CH-342)** — une session, depuis `consignes/ch-rd-m.md`, lancée **après l'intégration de ch-rd**, et seulement ces fichiers :
  - **ch-rd-m** (type « Réserve » dans les méthodes fournies ; D-294) : voir le § 2 de `consignes/ch-rd-m.md` — dix versions neuves de la bibliothèque et `src/core/methods/library/index.ts` ; `builtin.phases` 1.4.0 (`src/core/methods/builtin/{phases-1.4.0,phases,index}.ts`) ; `tests/fixtures/studio-reference/**` ; attentes rendues fausses des essais de la bibliothèque et de `builtin-frozen` ; `tests/unit/mandat-j2b-preuve.test.ts` (l. 120-121) ; repris de ch-rd après son intégration : `src/core/quality/reserve-follow.ts` (motif et fonction de version éligible), `src/renderer/components/reserve-follow.tsx` (avis seulement), `tests/e2e/phases.spec.ts`, `tests/e2e/mandat-ch-rd-reserves.spec.ts` (cas (e)), `tests/unit/mandat-ch-rd-reserves.test.ts`, `tests/unit-web/mandat-ch-rd-ecrans.test.ts`, `tests/integration/mandat-ch-rd-reserves.test.ts` (cas ajoutés ou attentes rendues fausses) ; `docs/guide/03-methodes-studio.md`, `docs/guide/05-phases-jalons.md` ; essais `mandat-ch-rd-m-*` et note `livraisons/ch-rd-m.md` (neufs).
  - **ch-rd-m, relance 1 (D-295 ; CH-342)**, en plus : `src/core/domain/cockpit.ts` (`typeProgress` et un prédicat unique « compte dans l'avancement » seulement), `src/core/portfolio/indicators.ts` (calcul de l'avancement seulement, l. 135 environ), tout autre calcul d'avancement trouvé par la session (documents générés compris), à nommer dans la note avant d'y toucher ; leurs essais (cas ajoutés ou attentes rendues fausses par D-295 seulement).
- **Défaut relevé à l'intégration de la vague 5 (D-292 ; CH-343)** — une session, depuis `consignes/id-mono.md`, et seulement ces fichiers :
  - **id-mono** (identifiants croissants dans une même milliseconde : ordre des cases d'une carte faite d'un modèle) : `src/core/domain/ids.ts` (`newId` seulement), `tests/unit/mandat-id-mono.test.ts`, `tests/integration/mandat-id-mono-cases.test.ts`, `docs/chantiers/mandat-autonomie/livraisons/id-mono.md` (neufs).
- **Vague 6 (D-292 ; CH-344 à CH-349)** — chaque tranche dans sa propre session, depuis `consignes/<code>.md`, branche `claude/mandat-<code>`, note `docs/chantiers/mandat-autonomie/livraisons/<code>.md`, **et seulement les fichiers du § 2 de sa consigne** :
  - **x-b1** (restaurer et savoir ce qui manque ; EXT-B1, EXT-B6, EXT-B5) : `src/core/contracts/api/backup.ts` (ajout seul), `src/backend/modules/backup/index.ts` (`backup.restore` seulement), `src/backend/modules/backup/archive.ts` (`RestoredArchive`, `restoreArchive`, export de `excludedDocuments`), `src/backend/workspace/shared-documents-diagnostic.ts` (nouveau), `src/renderer/features/backup/RestoreBackupDialog.tsx`, `RestoreDiagnostic.tsx` et `restore-diagnostic.css` (nouveaux, au besoin), `docs/guide/02-espace-sauvegarde.md` (§ Restaurer), essais `mandat-x-b1-*`.
  - **r1-sources** (transcription tierce importée, intervalles non recueillis, son non gardé ; RD-1e, RD-4f, RD-4d, RD-4a) : `src/core/contracts/api/recordings.ts` (ajout seul), `src/backend/modules/recordings/{service,index,migrations}.ts`, `shares.ts` (`audioEnvelopeOf` seulement), `src/core/recordings/{transcript-import,collection-gaps}.ts` (nouveaux), `src/renderer/features/recordings/{TranscriptionPanel,TranscriptImportDialog,RecordingsPage,TranscribeStep,MeetingRecordingPanel}.tsx` et `transcription-model.ts` (parties nommées), une ligne de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`, `action-labels.ts` par méthode ou action nouvelle, `docs/guide/09-reunions-enregistrements.md`, fixtures et essais `mandat-r1-sources*`.
  - **r1-regen** (régénérer sans perdre les corrections ; RD-3g) : `src/core/contracts/api/meetings.ts` (ajout seul), `src/backend/modules/meetings/service.ts` (`generateMinutes` et ses aides), `src/backend/modules/meetings/migrations.ts`, `src/core/meetings/merge.ts` (fonction ajoutée), `MinutesPanel.tsx` (`DraftEditor` seulement), `MinutesRegenerateConflicts.tsx` (nouveau), essais `mandat-r1-regen*`.
  - **r1-public** (état de la collecte sur l'écran public ; RD-4b, D-296) : `src/main/public-screen.ts`, `src/renderer/public.tsx`, `SessionConsole.tsx`, `SessionPanel.tsx` (l. 234 seulement), `src/renderer/features/meetings/collection-state.ts` (nouveau), essais `mandat-r1-public*`.
  - **s05** (situation 05 sans coder) : `tests/e2e/mandat-s05-methode-adaptable.spec.ts`, `tests/integration/mandat-s05-methode-adaptable.test.ts`, `docs/guide/03-methodes-studio.md` (section neuve en fin de fichier) ; aucun fichier du code de l’application.
  - **s24a** (rôle du relecteur dit à côté du visa ; S24-a) : `src/core/domain/obligations.ts` (export de `isRolePerson` seulement), `src/renderer/features/docreviews/{visa-model.ts,VisaPanel.tsx,VisaPanelView.tsx}`, `visa-roles.css` (nouvelle, au besoin), `docs/guide/08-documents-modeles.md` (un paragraphe), essais `mandat-s24a-*`.
- **Vague 7 (D-292 ; CH-350 à CH-354)** — chaque tranche dans sa propre session, depuis `consignes/<code>.md` (cadrages `docs/chantiers/mandat-autonomie/cadrage/v7-*.md`), branche `claude/mandat-<code>`, note `docs/chantiers/mandat-autonomie/livraisons/<code>.md`, **et seulement les fichiers du § 2 de sa consigne** :
  - **s36a1** (exporter le dossier d'un projet ; S36-a ; D-302, D-303) : `src/core/contracts/api/backup.ts` (ajout seul), `src/backend/modules/backup/index.ts` (gestionnaire `backup.exportProjectDossier` seulement), `src/backend/modules/backup/project-dossier.ts` et `src/core/backup/dossier.ts` (nouveaux), `src/backend/modules/backup/crypto.ts` (genre `dossier` seulement), `docs/formats/POSENC.md` (une ligne), `docs/formats/DOSSIER.md` (nouveau), `src/renderer/features/backup/ProjectDossierExport.tsx` et `project-dossier.css` (nouveaux), `BackupPage.tsx` (une insertion), une ligne de `catalog.ts` et de `action-labels.ts`, une exception de `scripts/check-boundaries.mjs`, `docs/guide/02-espace-sauvegarde.md` (sous-section), essais `mandat-s36a1-*`.
  - **j4a** (absence datée du titulaire ; S04-b ; D-297) : `src/core/contracts/api/core.ts` (`phases.assignRole`, ajout seul), `src/core/contracts/entities.ts` (ajouts facultatifs), `src/core/domain/role-absence.ts` (nouveau), `src/backend/modules/core/phases.ts` (fonctions nommées), `PhasesTab.tsx` (`ProjectRoles` et `ApprovalNote` seulement), `role-absence.css` (au besoin), `docs/guide/05-phases-jalons.md` (un paragraphe), essais `mandat-j4a-*`.
  - **studio-suites** (D1 à D3 de s05) : `src/core/studio/rule-editing.ts`, `editing.ts` (`newObjectType` seulement), `meeting-editing.ts` (`addMeetingKind` ajoutée), `plural.ts` (nouveau), `RuleSentence.tsx`, `StepMeetings.tsx`, `TypesEditor.tsx` (au besoin), `studio-suites.css` (au besoin), `docs/guide/03-methodes-studio.md`, `tests/e2e/mandat-s05-methode-adaptable.spec.ts` (repris), essais `mandat-studio-suites*`.
  - **r2-seance** (repères de séance, intervenant et propos non recueillis au compte rendu ; RD-2c, RD-4f) : `src/core/contracts/api/meetings.ts` (ajout seul), `src/core/meetings/{session-log,spoken,minutes,fingerprint}.ts`, `src/backend/modules/meetings/{spoken,service,migrations,index}.ts` (fonctions nommées, `meetings.0007` seulement ; `generateMinutes` non touché), `SessionConsole.tsx`, `SpokenText.tsx`, `r2-seance.css` (au besoin), une entrée par méthode nouvelle de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`, attentes nommées de `mandat-r1-sources` (intégration et e2e), `docs/guide/09-reunions-enregistrements.md`, essais `mandat-r2-seance*`.
  - **r3-micro** (tester le micro sans accord ; RD-1b partie micro ; D-304) : `src/core/contracts/api/recordings.ts` (ajout seul), `src/backend/modules/recordings/{service,index}.ts` (méthode nouvelle seulement), `src/core/recordings/mic-level.ts`, `MicrophoneTest.tsx`, `microphone-test.css` (nouveaux), `TranscriptionPanel.tsx` (étape « Source du son »), une entrée par méthode nouvelle de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`, essais `mandat-r3-micro*`.
- **Vague 7 bis (D-292 ; CH-355 à CH-360)** — même règle (une session par tranche, depuis `consignes/<code>.md`, branche `claude/mandat-<code>`, note `livraisons/<code>.md`, **seulement les fichiers du § 2 de sa consigne**), partie de la tête du mandat après l'intégration de la vague 7 :
  - **j4b** (visa par délégation lu par le jalon, rôle au moment du visa, date déclarée d'un visa reçu ; S04-c ; D-297, D-298, D-301) : `src/core/domain/obligations.ts` (fonctions nommées), `role-absence.ts` (textes), `src/core/contracts/api/docReviews.ts` (ajout seul), `src/backend/modules/docreviews/{service,migrations,index}.ts` (`docreviews.0002` seulement), `src/core/doc-reviews/index.ts`, `src/backend/modules/core/phases.ts` (`evidenceSources`, `proofData`), `ExpectedDocuments.tsx`, `DecisionRequestDialog.tsx` (aide unique), `src/renderer/features/docreviews/{visa-model.ts,VisaPanelView.tsx,VisaPanel.tsx}`, une entrée par méthode de `profiles.ts` et `recovery-fields.ts`, guides 05 et 08, attentes nommées de `mandat-j2b-*`, `sm17-obligations`, `mandat-s24a-*`, essais `mandat-j4b-*`, e2e `mandat-j4-delegation`.
  - **decision-motif** (motif dit dans la fenêtre de décision ; D4 de s05) : `PhasesTab.tsx` (`DecisionDialog` et ses deux appels), `decision-why.ts` (nouveau), `ClosurePanel.tsx`, `decision-why.css` (au besoin), étape 6c de `mandat-s05-methode-adaptable.spec.ts` ou e2e neuf, essais `mandat-decision-motif*`.
  - **r2-source** (source exacte d'une proposition ; transcription et brouillon en un clic à la clôture ; RD-3c, RD-3a ; D-300) : `src/core/meetings/proposal-source.ts` (nouveau), `ReviewPanel.tsx`, `MeetingView.tsx` (deux blocs), `SpokenText.tsx`, `MinutesProcessing.tsx` et `minutes-processing.css` (nouveaux), `MinutesPanel.tsx` (fonction `MinutesPanel`, insertion), `TranscriptExcerpts.tsx`, essais `mandat-r2-source*` ; aucun contrat.
  - **r3-avant** (modalité et lien, bloc « Avant la séance », notes privées ; RD-1a, RD-1b, RD-2g ; D-299) : `src/core/contracts/api/meetings.ts` (ajout seul), `src/backend/modules/meetings/{service,migrations,index}.ts` (fonctions nommées, `meetings.0008` seulement), `MeetingsTab.tsx` (dialogue de planification), `PreparationPanel.tsx` (insertion), `BeforeSession.tsx`, `before-session.css`, `PrivateNotes.tsx` (nouveaux), `SessionPanel.tsx` (`PointNotes`, `GeneralNotes`), `SessionConsole.tsx` (en-tête), une ligne d'`export.ts` (`STATION_ONLY_TABLES`), une entrée par méthode de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`, guide 09, essais `mandat-r3-avant*`, `mandat-r3-notes-privees*`.
  - **s36a2** (ouvrir et vérifier un dossier exporté, pièces jointes, raccourci ; S36-a suite) : `src/core/contracts/api/backup.ts` (ajout seul), `src/backend/modules/backup/index.ts` (gestionnaires), `project-dossier.ts`, `src/core/backup/dossier.ts`, `archive.ts` (message de la l. 581 seulement), `ProjectDossierExport.tsx`, `ProjectDossierOpen.tsx` et `project-dossier-open.css` (nouveaux), `BackupPage.tsx` (une insertion), `ProjectSheet.tsx` (raccourci seulement), une entrée de `catalog.ts`, guide 02, `docs/formats/DOSSIER.md`, essais `mandat-s36a2-*`.
  - **anon-intervenants** (noms des intervenants d'une transcription dans l'export anonymisé) : `src/backend/modules/backup/anonymize.ts` (une constante), `tests/integration/sav-anon-inventaire.test.ts` ou essai neuf `mandat-anon-intervenants`.
- **Vague 8 (D-292 ; CH-362 à CH-368)** — même règle (une session par tranche, depuis `consignes/<code>.md`, branche `claude/mandat-<code>`, note `livraisons/<code>.md`, **seulement les fichiers du § 2 de sa consigne**), partie de la tête du mandat après l'intégration de la vague 7 bis ; cadrage : inventaires `mandat-autonomie/cadrage/v8-inventaire-{lots2,reste}.md` :
  - **anon-v2** (export anonymisé sans nom d'intervenant ni de titulaire de rôle) : `meetings/migrations.ts` (`meetings.0009`), `meetings/service.ts` (`generateMinutes`, `publishMinutes`), `backup/anonymize.ts`, `sav-anon-inventaire.test.ts`, guide 02, essais `mandat-anon-v2*`.
  - **kanban-focus** (cause et correction de l'échec du déplacement au clavier) : `KanbanView.tsx` (clavier, focus, verrou), étape l. 140-160 de `mandat-l3-6-kanban-statuts.spec.ts`, essais `mandat-kanban-focus*`.
  - **jalons-suites** (jalon réservé visible au Studio, dans « Mon travail » et « Rôles du projet » ; relevé de l'absence journalisé) : `studio/simulation.ts`, `my-work/{data.ts,MyWorkPage.tsx}`, `core/phases.ts` (`roleViews`, `assignRole`), `entities.ts` (ajout seul), `PhasesTab.tsx` (`ProjectRoles`), une constante de `dispatcher.ts`, guide 03, essais `mandat-jalons-suites*`.
  - **doc-i** (commentaires et révisions d'un DOCX reçu ; PDF natif avec en-têtes et pieds) : `documents.ts` (ajout seul), `wordml.ts`, `documents/service.ts` (`readNative`, export PDF natif), `print-html.ts`, `NativeEditor.tsx`, guide 08, essais `mandat-doc-i*`.
  - **suites-libelles** (messages, libellés, réserves suivies au PV de mise en production, éléments reliés, portefeuille, guide 04) : parties nommées de `docreviews/service.ts`, `catalog.ts` (deux lignes), `library-deliverables.ts`, `ItemEditor.tsx`, `IndicatorsPanel.tsx`, `documents/service.ts` (événement de génération), guides 04 et 07, essais `mandat-suites-libelles*`.
  - **s21-options** (deux options d'une demande côte à côte) : `core/changes/{report-plan,report-budget,impacts}.ts`, `features/changes/{ReportSection.tsx,report.ts,ChangesTab.tsx}`, guide 05, essais `mandat-s21-options*`.
  - **seance-points** (séance préparée depuis un point, schéma projeté, pièce présentée gardée) : `ReportsTab.tsx`, `meetings/{MeetingsTab,PreparationPanel,QuickObjectDialog,SlidesPane}.tsx`, `viewer/{DocumentViewer.tsx,deck-session.ts}`, au besoin `meetings.ts` (ajout seul) et une méthode neuve des réunions, guide 09, essais `mandat-seance-points*`.
- **Vague 9 (D-292 ; CH-369 à CH-376)** — même règle, menée dans des fils du projet (`consignes/COMMUN.md` § 6), partie de la tête du mandat après l'intégration de la vague 8 ; cadrage : inventaires `cadrage/v8-inventaire-{lots2,reste}.md`, « Suivantes (a) » du suivi :
  - **r1-panne** : `collection-state.ts`, `SessionConsole.tsx` (lecture des captures), `MeetingRecordingPanel.tsx` (cause `device`), essais `mandat-r1-public*` (ajouts), `mandat-r1-panne*`.
  - **rd-4g** : `stt-worker.ts`, `localEngine.ts` (rappel par passage), `recordings/service.ts` (`transcribe`), contrat `recordings.ts` (ajout seul), `recordings/migrations.ts` (une étape), `TranscriptionPanel.tsx`, `transcription-progress.ts`, `RecordingsPage.tsx`, essais `mandat-rd-4g*`.
  - **ti-invitation** : `ics.ts` (lecture), règle neuve `src/core/meetings/`, contrat `meetings.ts` (ajout seul), méthode neuve des réunions au besoin, `MeetingsTab.tsx` (planification), `BeforeSession.tsx`, `minutes.ts` (mention), guide 09, essais `mandat-ti-invitation*`.
  - **doc-f** : `package-diff.ts` (neuf), `documents/package.ts`, `documents/service.ts` (`importedContent`, `importVersion`, méthode neuve), `documents/index.ts`, contrat `documents.ts` (ajout seul), `DocumentView.tsx`, `docx-builder.ts`, guide 08, essais `mandat-doc-f*`.
  - **deck-doc-g** : `deck-build.ts`, `slide-text.ts`, `documents/pptx.ts` (au besoin), essais `mandat-deck-doc-g*`.
  - **x-e** : `library-deliverables.ts`, `DocumentsTab.tsx`, `NewProjectWizard.tsx` (insertion), guide 04, essais `mandat-x-e*`.
  - **x-b4** : `shared-documents-diagnostic.ts`, `workspace/manager.ts` (l. 280-300), contrat `backup.ts` (ajout seul), `backup/index.ts`, `RestoreDiagnostic.tsx`, `RestoreBackupDialog.tsx`, guide 02, essais `mandat-x-b4*`.
  - **atelier** : `surveys/{SummaryView,MeetingSurveysPanel}.tsx`, `ProposalDialog.tsx` (prop facultative), essais `mandat-atelier*`.
- **Vague 9, ajouts en cours de vague (D-309 ; CH-377, CH-378)** : **atelier-exigence** (`types.ts` ajout seul, `MeetingView.tsx`, `SessionPanel.tsx`, sondages, `ProposalDialog.tsx`, `createProposal`, deux méthodes fournies en place) ; **word-langue** (`wordml.ts`, `wordml-build.ts`).
- **Vague 10 (D-292 ; CH-379 à CH-384)** — même règle (fils du projet, `consignes/COMMUN.md` § 6), partie de la tête du mandat après l'intégration de la vague 9 :
  - **x-t-essais** : essais `mandat-x-t-*` ; code seulement après un rouge (`roadmap.ts`, `snapshot.ts`).
  - **s06-versions** : `core/imports/plan.ts`, `imports/service.ts`, `documents/service.ts` (`importVersion` seulement), écran du plan d'import, guide 10.
  - **doc-h2** : `native-merge.ts`, `NativeMergePanel.tsx`, `DocumentView.tsx`, contrat `documents.ts` (ajout seul), `documents/service.ts` (méthode de fusion), droits de sa méthode, guide 08.
  - **rd-0e** : `media-gate.ts`, `main.ts` (médias), `MeetingRecordingPanel.tsx`, `capture-lifecycle.ts`, `MeetingPreparationChecks.tsx`, contrat `recordings.ts` (ajout seul), `recordings/service.ts` (capture), guide 09.
  - **envois** : contrat `connectors.ts` (ajout seul), `mail-service.ts`, `mail-wire.ts`, `connectors/migrations.ts`, `MinutesMailPanel.tsx`, `MicrosoftMeetingPanel.tsx`, `MailPanel.tsx`, `ConnectionForm.tsx`, `send-by-mail/`, `send-choice.ts`, `MeetingView.tsx` (insertion), guide 12.
  - **b3-notes** : `deck-build.ts`, `drawingml.ts`, `core/reports/deck.ts`, `reports/service.ts`, contrat `reports.ts` (ajout seul), `ReportsTab.tsx`.
- **Vague 11 (D-292 ; CH-385 à CH-391)** — même règle, partie de la tête du mandat après l'intégration de la vague 10 ; tablettes-e2e après les autres :
  - **heures** : contrat `meetings.ts` (ajout seul), `meetings/service.ts`, migrations réunions, `ics.ts`, `calendar.ts`, `caldav.ts`, `MeetingsTab.tsx`, `BeforeSession.tsx`, guide 12.
  - **r4-propositions** : `assistants.ts`, `providers/service.ts`, contrat `recordings.ts` (ajout seul), `core/meetings/minutes.ts`, `ReviewPanel.tsx`, `ProposalDialog.tsx`, guide 09 ; élargi en relance : `AssistantsTab.tsx`, `projects/ProposalsTab.tsx`.
  - **b3-editeur** : `core/presentations/`, `documents/pptx.ts`, `SlideTextEditor.tsx`, `reports/service.ts`, migrations rapports, contrat `reports.ts` (ajout seul), `ReportsTab.tsx`, guide 08.
  - **x-c-connecteurs** : contrat `connectors.ts` (ajout seul), `entities.ts` (provenance), `connectors/service.ts`, `imports/service.ts`, `core/imports/plan.ts`, `SyncHistory.tsx`, `SyncPanel.tsx`, `ItemEditor.tsx`, essais `mandat-x-t-s28*` ; a posteriori : `core/connectors/failure-cause.ts`, `imports/migrations.ts`.
  - **natif-vues** : `NativeEditor.tsx`, `NativeMergePanel.tsx`, `NativeCompare.tsx` (nouveau, `features/documents/`).
  - **jalon-ferme** : `milestone-marks.ts`, `MilestoneWord.tsx`, `TimelineView.tsx`, `tests/e2e/mandat-x-t-s07.spec.ts`.
  - **tablettes-e2e** : `tests/e2e/mandat-l2bis-tablettes.spec.ts`, `recette-tablettes.md` ; aucun fichier de code.
- **Vague 12 (D-292 ; D-310 Q6 à Q9 ; CH-392, CH-393)** — même règle, partie de la tête du mandat `c265657f6` (PR #15) :
  - **suites-cr** : contrat `meetings.ts` (ajout seul), migrations réunions, `meetings/service.ts`, `core/meetings/minutes.ts`, `Participants.tsx`, `MinutesPanel.tsx`, `MinutesRegenerateConflicts.tsx`, `send-by-mail/SendByMail.tsx` et `MeetingSends.tsx`, `mandat-l2bis-tablettes.spec.ts` (B1, B2) ; a posteriori : `core/meetings/fingerprint.ts`, `participants-mail.ts`, `MinutesMailPanel.tsx`, `AddParticipants.tsx`, `anonymize.ts` (une ligne).
  - **x-c-titre** : `core/connectors/spreadsheet.ts`, `connectors/service.ts`, `core/imports/plan.ts` (ajout seul), `mandat-x-c-connecteurs.test.ts` (S36-b) ; relance 1 : contrat `connectors.ts` (ajout seul), `ItemEditor.tsx` (ligne de la fiche).
- `docs/CONTRACTS.md` § 8 : écrit par la coordination à chaque changement de contrat.

## Journal

### 2026-12-07 — ouverture
Révisions : `main` `c08da9a7e` ; `claude/orch-sauvegarde` `ea8516a99` (base) ; vérification complète g93 sur `d0f84ced7` (e2e 838/838 ;
vitest 1 rouge corrigé en CH-322, non rejoué en suite complète sur `ea8516a99`).

### 2026-12-07 — L1-A (Gantt et portefeuille : même règle de dépendance), branche `claude/mandat-l1a`
Reproduit sur la base `c45633769` : cas A/B du mandat, Gantt `lateLinks` = 1 jour, portefeuille 0 conflit (essai unitaire de
reproduction ; essai d'intégration rouge 5/9). Cause : le portefeuille comparait des dates civiles (`upstream.due > downstream.start`),
le Gantt compte en jours de travail, dates comprises (`linkGap`). Correctif : `dependencyGap` (`link-timing.ts`) seule règle, employée
par `critical-path.ts` et `portfolio/dependencies.ts` (période `planningSpan`, jalon `isMilestoneType`, jours de l'amont lus par le
serveur) ; liens typés : renvoi au Gantt gardé (D-258 Q2). Aucun genre de conflit ajouté, aucun contrat changé. Essais
`mandat-l1-dependances` (unitaire 23, intégration 9, e2e 1) ; détail et limites dans le compte de la piste.

### 2026-12-07 — L1-A, reprise après relecture indépendante (branche `claude/mandat-l1a`)
Compte rectifié : sur la base `c45633769`, l'essai unitaire de la piste donne 13 échecs sur 23 (et non 14), l'intégration 5 sur 9 ;
le cas du mandat est reproduit (Gantt 1 jour, portefeuille 0 conflit). Réserves traitées :
- droits sur les jours d'une personne (D-136 Q2) : essai d'intégration (espace d'équipe, Sophie ne lit qu'un projet) ; il rougit sous
  `const name = who` et sous le retrait de `sameName` (`portfolio/service.ts`, `edgeContext`) ;
- projet tenu par un prêt : essai d'intégration (jour fermé chez le prêteur, chômé pour le lien chez l'emprunteuse) ; il rougit quand
  `carried === 'carried'` est neutralisé ;
- texte affiché : `DEPENDENCY_RULES` et le guide 07 disent « si votre compte peut lire ses jours » et nomment les jours portés par un
  prêt (essai unitaire rouge, puis vert) ;
- e2e : la semaine du cas est repoussée tant que le lundi, le mardi ou le mercredi est chômé au calendrier de départ (mardi 1er mai 2029
  montré rouge avec l'ancien choix, sur un essai jetable).
Point ouvert, non appliqué : `isMilestoneType` existe encore en double (`link-timing.ts` et `gantt-model.ts`, gardé par un essai
d'égalité sur 7 formes). Le correctif tient en une ligne (`gantt-model.ts` réexporte la fonction du noyau), mais ce fichier n'est pas
attribué à la piste : il attend l'autorisation de la coordination.
État : livré sur branche, à intégrer (aucune vérification sur le produit assemblé).

### 2026-12-07 — L1-B : réunion de lancement créée une seule fois (branche `claude/mandat-l1b`)
- **Reproduit** sur la base `c45633769` : réunion de départ prévue en « Réalisation », projet en « Cadrage ». L'assistant appelait
  `meetings.schedule` puis `items.update` pour le rattachement. Un compte d'équipe qui peut planifier une réunion et créer un élément,
  mais pas modifier un élément, voyait deux essais « Non créé » laisser deux réunions (R-1, R-2), toutes deux en « Cadrage ».
- **Règle retenue : écriture atomique.** `meetings.schedule` reçoit l'étape facultative `phase` (ajout seulement), transmise à
  `items.create` dans la transaction de la planification : même contrôle d'étape (`resolvePhase`), même défaut (étape courante), même
  droit (celui de planifier). L'assistant n'envoie plus qu'un appel par élément (`createStarterItems`), sous une garde contre le double
  lancement ; un élément déjà créé n'est jamais renvoyé. `StarterRequest.thenPhase` est gardé, mais obsolète (lu par
  `tests/unit/stu-depart.test.ts`).
- Preuves : `tests/integration/mandat-l1-reunion-unique.test.ts` (6), `tests/unit-web/mandat-l1-reunion-unique.test.ts` (5), tous
  rouges sur la base et verts après ; `tests/e2e/mandat-l1-reunion-unique.spec.ts` (panne simulée dans le processus principal, pour
  l'essai seulement ; « Réessayer » ; application relancée) : rouge sur la base, vert après.
- **Nature des 11 rouges de la base (précision après relecture indépendante)** : ils sont **en partie mécaniques** et aucun ne
  reproduit le doublon lui-même. Unit-web : 3 par `TypeError: createStarterItems is not a function` (fonction absente de la base),
  1 parce que `starterRequest` ne porte pas `phase` dans les paramètres, 1 par lecture du source (`'items.update'` présent).
  Intégration : 1 par le schéma strict de `meetings.schedule` (refus générique de `phase`), 5 parce que la base n'envoie pas
  l'étape dans l'appel unique rejoué par l'essai (réunion en « Cadrage » au lieu de « Réalisation », ou `null` attendu) — l'essai
  n'envoie pas le second appel `items.update` de l'ancien parcours. Seul l'e2e rougit sur la base pour la raison métier : après
  « Réessayer », le dialogue reste visible (`toBeHidden` attendu). Le doublon (R-1 et R-2 en « Cadrage ») a été reproduit par un
  essai temporaire non versé de l'auteur, et de nouveau par le relecteur de son côté.
- Reprise après relecture : l'essai « double clic » ne rougissait sous la mutation « garde non posée » que par dépassement du délai
  de 20 s (la porte du faux client n'était ouverte qu'après `await b`). Il fait désormais courir `b` contre un minuteur nul, ouvre
  la porte avant toute assertion : sous la même mutation, échec d'assertion net en 5 ms (`expected 'en attente' to be null`).
- Ligne de contrat à écrire par la coordination (`docs/CONTRACTS.md` § 8) : voir le compte rendu de la tranche.
- Limites : l'étape « Éléments de départ » n'est pas reproposée après fermeture ou relance (comportement existant) ; `phase` n'est
  pas versé au dossier de récupération de la synchronisation (`sync/recovery-fields.ts`, hors piste, demande à la coordination).

### 2026-12-07 — moment C et intégration du lot 1 (coordination)

Relectures indépendantes adverses : **L1-A et L1-B conformes avec réserves**, aucune bloquante ; réserves reprises par les pistes
(essais des droits sur les jours d'une personne et du projet porté, texte de la règle et guide, e2e indépendant de la date ; essai du
double clic net, rouges de la base qualifiés). Fusion dans `claude/mandat-autonomie-cp` (`b37472f45`, `4c6e8bcd8`) ; seuls conflits :
ce journal et le suivi (lignes dédoublonnées). Retouches de la coordination (CH-325) : `isMilestoneType` du Gantt réexporté du noyau
(une seule définition) ; `phase` versé au dossier de récupération de `meetings.schedule` ; `thenPhase` retiré avec ses deux essais ;
ligne de `docs/CONTRACTS.md` § 8. **Vérifié sur l'assemblage** (Linux) : `npm run typecheck` 0 ; `npm run lint:boundaries` conformes ;
vitest 78 fichiers (essais du lot, `stu-depart`, `recovery-fields`, Gantt, BAO-3, chemin critique, portefeuille, lissage, jalons) :
852 réussis, 7 ignorés, 0 échec ; `node scripts/build.mjs` (composants OneNote et Access copiés en vrais dossiers : la construction
refuse un lien) ; e2e : `mandat-l1-dependances`, `mandat-l1-reunion-unique`, `stu-depart`, `bao3-gantt`, `gantt-liens`, `gantt-arbre`,
`portfolio`, `bao-7-portefeuille`, `bao-16-portefeuille`, `bao8-portefeuille-marque`, `portfolio-export-vsdx`, `meetings` : **16 réussis
sur 16**. Non fait ici : suite complète (à rejouer avant toute publication), Windows.

**Changements visibles pour les projets existants (à annoncer)** : au portefeuille, un aval qui commence le jour même où l'amont finit
devient un conflit (comme au Gantt) ; un écart qui ne porte que sur des jours chômés n'en est plus un ; une tâche datée d'une seule date
compte pour un jour. Aucune migration.

**Points ouverts** (au suivi) : liens typés au portefeuille (renvoi au Gantt, D-258 Q2, gardé) ; nombre de jours écrit dans les
anciens textes (non fait : textes attendus par des essais existants) ; arête « dates non comparées » (champ de contrat à décider) ;
relance des éléments de départ après fermeture de l'assistant et étape prévue depuis l'onglet Réunions (L1-B2) ; clé d'idempotence
générale pour une réponse perdue après validation (limite écrite).

### 2026-12-07 — Vague 1 : moment C et intégration (dix tranches), CH-326, CH-328, CH-329
Déroulés `wf_735f4af2-ec2` (doc-a, doc-b1, j1, b1, b2) et `wf_c5aa8020-9a7` (l3-1, l3-2, l3-3, l4-1, x-f1) : chaque tranche
implémentée sur `claude/mandat-<code>` à partir de `d826d5f7d` (essais rouges d'abord, mutations), relue par un relecteur adverse
indépendant, puis reprise. Verdicts de relecture : conforme avec réserves (doc-a, doc-b1, b1, b2, l3-1, l3-2, x-f1) ; non conforme
puis repris (j1 : fausses lignes d'historique après un passage en équipe ou un retour au mode individuel ; l3-3 : charge d'un parent
découpé perdue sans le dire ; l4-1 : vérification de types rouge annoncée verte). Toutes les réserves jugées justes ont été appliquées
par les tranches, avec un essai rouge d'abord pour chaque défaut (détail : `docs/chantiers/mandat-autonomie/livraisons/<code>.md`).

Fusion dans `claude/mandat-autonomie-cp` sans conflit. Retouches de la coordination hors attribution (CH-328, CH-329) : catalogue
d'accès des trois méthodes natives et totaux figés (s2b, s2c), champ de reprise, inventaire f3b ; compteurs du catalogue de modèles
(7 → 9) dans six essais ; règle unique « rôle de projet cité » (`projectRoleUsed`) et règle unique d'avancement par type
(`progressOfType`, dette R6 de l3-1) ; phrase unique des réestimations d'une autre unité dans l'onglet « Temps » ; éditeur natif en
lecture sans droit d'enregistrer ; bouton « Migrer » inactif sans le droit `projects.migrate` ; cinq essais BAO-7 et budget ajustés
au rapport figé d'un point ; `cr-modele-rendu` retiré des témoins de la recette Windows (le flux `.github` n'avait pas sa ligne ; mon
raccord CH-322 avait rendu `recette-windows-flux` rouge) ; CONTRACTS § 8 (documents, reports, finance et portefeuille) ; UC-26 précisé
(D-288, D-289).

Vérification sur le produit assemblé (Linux) : `npm run typecheck` sans erreur ; `lint:boundaries` conforme ; contrôle statique des
chevauchements sans bloquant ; build puis 29 fichiers e2e (les dix tranches et les écrans voisins : documents, BAO-7, BAO-13, BAO-14,
séance publique, diapositives, portefeuille, tableau de bord, temps, migration, recette principale du Studio, « Mon travail », lot 1) :
**82 sur 82 verts** ; vitest `tests/unit` (unit-web compris) : 15 618 verts, 4 rouges, tous des attentes figées touchées par les
retouches (compteurs de droits s2b/s2c, ordre lu dans le code du bouton de migration), corrigés puis rejoués (5 fichiers, 45 verts) ;
vitest `tests/unit-web` : 4 725 verts sur 4 725 ; vitest `tests/integration` : 9 923 verts, 1 rouge : interaction b2 × l3-1 — la
tuile « Avancement » d'un point est désormais datée du jour du point (valeurs figées de l3-1 ; c'est ce que demandait L2bis-B3,
« rempli depuis le cliché du point »), l'essai de b2 attendait le jour de l'export ; essai recalé, notes d'orateur (désactivées par
défaut) et phrase du guide 04 rendues exactes dans les deux cas ; 11 fichiers liés rejoués (107 verts), vérification de types sans
erreur, e2e du diaporama et des migrations rejoués (15 sur 15).

Limites : Windows, Word et PowerPoint réels, deux écrans et télécommande, deux postes : non joués (Q12). Aucune publication.

### 2026-12-07 — Vague 2 : moment C et intégration (douze tranches), CH-330, CH-331
Déroulés `wf_c2ae463c-037` (j2, doc-c, x-f2, l1-b2), `wf_0c61aa37-236` (l3-4, doc-b2, b4, l4-1b) et `wf_e9971081-eff` (l4-2, doc-h,
x-d, l3-1b) : chaque tranche implémentée sur `claude/mandat-<code>` à partir de `7a2401a84` (essais rouges d'abord, mutations),
relue par un relecteur adverse indépendant, puis reprise. Verdicts : conforme avec réserves (doc-c, x-f2, l1-b2, l3-4, doc-b2, b4,
l4-1b, doc-h, l3-1b) ; non conforme puis repris : j2 (le prérequis et l'historique disaient le verdict, la personne et la version
d'un visa à un compte qui ne lit pas le module Documents ; un visa suffisait sans version validée), x-d (montants du budget figés
lisibles sans « Lire le budget » : rapprochement réservé au mode individuel), l4-2 (le gestionnaire du module ne transmettait pas
`scenario` : passage 1 appliqué par la coordination). Réserves justes appliquées par les tranches, chacune avec un essai rouge
d'abord (détail : `livraisons/<code>.md`). Incident : une tranche a employé `git stash` (liste commune à tous les arbres) et appliqué
par erreur la remise d'une autre ; rendue aussitôt, contenu vérifié par la relecture (consigne : pas de `git stash` dans les arbres
parallèles).

Fusion dans `claude/mandat-autonomie-cp` : trois conflits de texte (diaporama b2 × l3-4 : notes réglées par `pointValues`, écarts
d'un point dits « figés au jour du point » ; guides 04 et 08). Retouches de la coordination hors attribution (CH-331) : voir le
registre ; en bref, passages demandés par les tranches (portefeuille, réunions, rapports, rappels, migrations), quatre règles mises
en commun (`endPassed`, `verifiedPdfOrImage`, `reportStandardCopy`, `calendarOfPersons`), « Proposer… » qui garde la version
présentée, preuve exigée dite à la comparaison de versions et à la migration, essais existants recalés ; trois gardes de cohérence
rouges à la suite complète (onglet « Propositions » de la réunion dans l'e2e B-4, pluriels écrits à la main dans trois écrans,
essai B-4 à garde LibreOffice à classer) corrigées. CONTRACTS § 8 : cinq lignes (portefeuille, rapports, réunions, documents,
méthode).

Vérification sur le produit assemblé (Linux) : `npm run typecheck` sans erreur ; `lint:boundaries` conforme ; contrôle statique
des chevauchements : aucun ; vitest `tests/unit/` : 11 015 verts, 3 rouges (les trois gardes ci-dessus) ; `tests/unit-web/` :
4 802 verts, 1 rouge ; `tests/integration/` : 9 994 verts, 2 rouges — les trois derniers dus au genre d'historique nouveau de j2
(`document_proof`, action `milestone_proof`) sans libellé ni place dans `HISTORY_KINDS` : libellés français et genre ajoutés ;
build puis 48 fichiers e2e (les 24 parcours `mandat-*` et 24 écrans voisins) : 85 verts, 1 rouge — `meetings.spec.ts`, rouge
depuis la vague 1 (fichier absent de sa vérification) : la console de séance reprend désormais au dernier point montré avant la
fermeture (B-1, L2bis-D9), le parcours attendait le premier point ; parcours recalé (bannière de reprise, « Précédent »), sans rien
retirer de ce qu'il prouve. Rejoués après correction : vérification de types sans erreur ; 12 fichiers vitest (119 verts) ; build
puis 6 fichiers e2e (13 verts : réunion manuelle, preuve au jalon, dossier de séance, console, simulation, rôles de projet).

Limites : Windows, Word, Excel et PowerPoint réels, deux écrans, télécommande, lecteur d'écran, deux postes : non joués (Q12).
Espace d'équipe : trois filtres serveur restent à faire (SUIVI, vague 2). Aucune publication.

Correction après la poussée `6ad99f9ab` (relevée par la tranche x-d2 sur sa base) : `tests/integration/w4-1-journal-genres-ecran.test.ts`
était rouge. Le genre `document_proof` avait reçu son libellé dans `ENTITY_KIND_LABELS` (serveur) mais pas dans `KIND_LABELS` de
l'écran du Journal (`JournalPage.tsx`), que l'essai veut identiques ; je n'avais rejoué que les deux essais rouges, pas ce voisin.
Libellé ajouté ; les 12 fichiers d'essai qui lisent ces tables rejoués (108 verts) ; vérification de types de l'écran sans erreur.

### 2026-12-07 — Vague 3 : moment C et intégration (neuf tranches), CH-332, CH-334
Cadrage en lecture seule `wf_d4d0d7ff-aa9` (dix candidates, contrôle croisé des fichiers ; B-3 et l'export du dossier complet
reportés). Déroulés `wf_b9ea5f77-7c6` (j3, x-q, doc-e), `wf_a8d4108c-412` (l4-3, l4-4, suites-v2) et `wf_2faa960f-a77` (doc-b3,
l3-4b, x-s), base `0b5c9fbb8` (passages préalables PA-1 et PA-2 faits, PA-4 accordé) : implémentation (essais rouges d'abord,
mutations), relecture adverse indépendante, reprise. Verdicts : conforme avec réserves (doc-e, doc-b3, x-s, l4-3, l4-4, suites-v2) ;
non conforme puis repris : j3 (le chef de projet pouvait se nommer lui-même au rôle réservé pour valider seul : auto-désignation
refusée en équipe, trace d'une désignation antérieure), x-q (le geste « Le risque s'est réalisé » disparaissait à la relecture
des liens ; garde du procès-verbal non câblée pour une réserve reliée seulement par lien), l3-4b (seconde diffusion dans un autre
format refusée après écriture ; effet de chaque diffusion sur l'avancement des documents non dit : dit dans la fenêtre, Q26).
Toutes les réserves jugées justes appliquées, essai rouge d'abord ; aucune n'a été refusée sans raison écrite (détail :
`livraisons/<code>.md`). Aucun `git stash` (consigne tirée de l'incident de la vague 2).

Fusion sans conflit. Retouches de la coordination (CH-334) : phrases des guides rédigées par une tranche pour un guide tenu par
une autre (04, 05, 06, 07, 08), ouverture d'un résultat de recherche sur la version trouvée (PI-3), sections « à rédiger » comptées
à part à la génération, empreinte de la migration `reports.0002_point_annex`, inventaire d'anonymisation, essai BAO-16 recalé,
aperçu de migration d'un jalon devenu réservé (essai, mutation rouge), note ADR-R7 de R-noyau. CONTRACTS § 8 : sept lignes.

Vérification sur le produit assemblé (Linux, `29e1f0cee`) : `npm run typecheck` sans erreur ; `lint:boundaries` conforme ;
contrôle statique des chevauchements : aucun ; vitest `tests/unit/` 11 121 verts ; `tests/unit-web/` 4 907 verts ;
`tests/integration/` 10 095 verts (2 échecs attendus, déclarés) ; build puis 72 fichiers e2e (les 34 parcours `mandat-*` et
38 écrans voisins : rôles et jalons, RAID, recette, formats, portefeuille, charge, documents, points, tableau de bord,
recherche, réunions, budget) : **158 sur 158 verts**. Aucun rouge.

Limites : Windows, Office réel, deux postes, lecteur d'écran : non joués (Q12). Espace d'équipe : filtres serveur à faire
(PI-10, EQUIPE-DROITS en pause). Recherche dans les pièces lente sur un très gros espace (DEM-X-S-1). Aucune publication.

### 2026-12-07 — Vague 3 bis : x-d2 (effet d'une économie approuvée, D-290 Q10), CH-333
Cadrage en lecture seule `wf_8fa599a8-8c5` (fichiers disjoints de la vague 3, aucun droit nouveau). Implémentée sur
`claude/mandat-x-d2` (base `9a389c79c`), relue par un relecteur adverse indépendant : conforme avec réserves — une panne au milieu
d'un effet laissait l'enveloppe baissée sans trace (un second « Libérer » la baissait deux fois), un effet d'économie n'empêchait
pas le report de la même demande, trois gardes sans essai, une seconde écriture de l'enveloppe. Reprise : une trace par écriture,
report refusé après un effet d'économie, aide unique `writeEnvelope`, essais et mutations. « Libérer » ramené au texte de D-290 par
la coordination : enveloppe seule, la baisse du prévu de la ligne devient une case décochée par défaut (choix à confirmer).
Intégration : phrases des guides 05 et 06 posées par la coordination ; en-têtes de `mandat-extd` mis à jour (D-290).
Vérification sur le produit assemblé : `npm run typecheck` sans erreur ; frontières conformes ; aucun chevauchement ; vitest
`tests/unit/` et `tests/unit-web/` : 16 067 verts ; intégration (x-d2, extd, changements, journal, inventaire, 34 essais qui lisent
les guides) : 483 verts ; build puis e2e `mandat-x-d2-economie`, `changements-report-budget`, `mandat-extd`, `mandat-suites-v2`,
`changements`, `changements-fins`, `changements-report-planning` : 10 sur 10.

### 2026-12-07 — Rappel du propriétaire : un chantier = une conversation (D-292)
Le propriétaire rappelle qu'un chantier se mène dans sa propre conversation, ce qui n'a pas été le cas aujourd'hui : les vagues 1,
2, 3 et 3 bis ont été implémentées par des déroulés et des agents dans la conversation de la coordination. Elles restent intégrées
et vérifiées, et ne sont pas refaites. À partir de la vague 4, chaque tranche est lancée dans sa propre conversation, depuis sa
consigne versionnée (`docs/chantiers/mandat-autonomie/consignes/<code>.md`), et le lancement est noté dans
`docs/coordination/LIVRAISONS.md`. Règle écrite dans `CLAUDE.md`, `PROCEDURE.md` et `DECISIONS.md` (D-292).

### 2026-12-07 — Vague 4 : cadrage, consignes et inscription (D-292), CH-335

- Cadrage en lecture seule par un agent de la coordination, sur `ae768fef0` : quatre tranches aux fichiers disjoints
  (doc-g, j2b, l3-5, j3b), contrôle croisé, deux contraintes entre tranches (j2b garde les signatures exportées
  d'`ExpectedDocuments.tsx`, que j3b importe ; doc-g garde à l'identique le rendu DOCX de `documents.readNative`, que j2b lit).
- **Première vague sous D-292** : consignes versionnées `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` et
  `consignes/{doc-g,j2b,l3-5,j3b}.md` ; une session Claude Code par tranche, créée depuis la révision qui les contient ;
  lancements notés dans `docs/coordination/LIVRAISONS.md`. La coordination ne fait que l'intégration, la relecture
  indépendante et la vérification.
- Lectures de la coordination, réversibles (consignes) : « document prévu par la méthode » = élément porteur d'un document
  attendu (`isCarrier`, D-291 Q26) ; nom du responsable tel qu'il est écrit dans l'élément, compte non exigé (D-290 Q13) ;
  seuls les points créés après l3-5 portent le nom et l'exclusion ; pas de message sans décideur nommé (cohérent avec D-289
  Q3) ; rangement d'une édition sur un porteur détaché en suite l3-5b ; XLSX de doc-g déclaré « partiel » seulement s'il est
  prouvé.
- Hors vague, notés : portefeuille et nombres d'éléments à la génération (l3-5c) ; liste des commentaires d'un DOCX annoté
  (S14-a reste partiel) ; « Paragraphe N (à rédiger) » de l'éditeur natif (passage de la coordination après doc-g et j2b).
- Lancement (LIV-20261207-LANCE-V4) : quatre sessions créées le 2026-12-07 de 23:04:08Z à 23:04:15Z depuis `d8e89efb9` —
  doc-g `session_01FeHsbkkuZ21Kxfohxa6spj`, j2b `session_01FeHsbj9R6MvNMipAfWTmLA`, l3-5 `session_01FeHsbh2wrCRsyXpuJGQdf2`,
  j3b `session_01FeHsbhCfFDWMXu2nwFJTiV`.

### 2026-12-08 — Vague 4 : moment C, relances et intégration (D-292), CH-336

- Relectures indépendantes de la coordination (agents en lecture seule, une par tranche) : doc-g, j2b, j3b et l3-5 « prête avec
  corrections ». Bloquants : doc-g (zéros de tête et point décimal dans une cellule vide ; réponse Word figée seulement par ses clés),
  j2b (nombre de sections trop bas si un paragraphe verrouillé porte le marqueur), j3b (clôture dite sans manque alors que des étapes
  ne sont pas passées), l3-5 (édition supprimée dite dans la phrase de l'encart). Relances versionnées
  (`consignes/<code>-relance1.md`, `doc-g-relance2.md`), transmises à chaque session par un déclencheur tiré une fois puis supprimé.
- **Rouge masqué par un clone peu profond** : la garde UI-SOMBRE lit le commit `990da057`, absent des clones des sessions ; doc-g l'a
  pris pour un échec préexistant alors qu'elle ajoutait 33 déclarations à `documents.css`. Relance 2 : feuille nouvelle
  `native-office.css`. `consignes/COMMUN.md` exige désormais l'historique complet et interdit d'ajouter à une feuille d'avant
  `990da057`.
- Passages de la coordination (CH-336) : libellés de `documents.readNative` et `saveNativeVersion` (catalogue, profil),
  `FORMATS.md` § 2, phrases des guides 05, 08 et 15 venues d'une autre tranche, description de `snapshot` dans l'inventaire
  d'anonymisation, trois lignes de `CONTRACTS.md` § 8. Passages de code renvoyés à une tranche **v4-suites** (sa propre session).
- Vérification complète sur `d73654a33` : unitaires 11 217, unit-web 4 976, intégration 10 140 réussis ; e2e 171 réussis, 1 ignoré,
  1 instable (`mandat-b1-console`, rejoué une fois : réussi). Fusion dans la branche du mandat : `28d48ffef`.

### 2026-12-08 — v4-suites : consigne et inscription (D-292), CH-337

- Accord du propriétaire (« ok lance v4-suites »). Passages de code laissés ouverts par la vague 4 : aperçu de migration et
  comparaison de versions pour `reserves` (j2b P1, P2), « Paragraphe N (à rédiger) » de l'éditeur natif (j2b P3, doc-b3), porteur
  cité par la demande de décision avec les faits des pièces (j3b, CH-12), exclusion dite dans l'export du tableau de bord (l3-5 P1),
  nom saisi à la main dans l'export anonymisé (l3-5 P2 ; `anonymize.ts` transféré de la zone close SAV-ANON-COURRIELS, aucune
  branche non intégrée ne le touche, SAV-FINALISATION ne l'a pas dans ses fichiers), cause de l'instabilité de `mandat-b1-console`.

### 2026-12-08 — v4-suites : moment C, relance 1 et intégration, CH-338

- Livrée par sa session (`f12164345`) : A à F, G (cause dans le produit). Relecture indépendante : « prête à intégrer » avec
  P-D (rôles passés à la demande de décision), P-B et P-E (essais j2b et l3-5 accordés aux phrases voulues), P-G (`main.ts` :
  l'état envoyé par la console ne lui est plus renvoyé) ; posés par la coordination, avec deux retouches de forme. Relance 1
  (`consignes/v4-suites-relance1.md`, `aea84deeb`) : anonymisation sans remplacement en trop, export du tableau de bord quand
  l'aperçu des droits échoue, règle exacte de l'écran pour le porteur cité ; livrée `a7e6ab174`.
- Vérification : complète sur `81b092616` (unitaires 11 218, unit-web 4 982, intégration 10 147, e2e 176 sur 176, console de
  séance 20 sur 20) ; après la relance, sur `a0a3944f2` : typecheck, unitaires 11 218, unit-web 4 982, intégration 10 154, e2e
  17 sur 17 (v4-suites, j3b, j2b, l3-5, BAO-16, console de séance, écran public).

### 2026-12-08 — Vague 5 : cadrage, consignes et inscription (D-292), CH-339

- Cadrage en lecture seule de la coordination sur `c10ad08f4` : sept candidats ; retenus et lancés : l4-5, l4-4b, l3-5b, l3-5c
  (fichiers deux à deux disjoints, aucune question ouverte nécessaire).
- **Kanban en mode statuts (lot 3.6, « l3-6 ») : en attente d'un arbitrage du propriétaire.** Le mandat D-288 (lot 3.6) demande
  un mode, au choix de la méthode, où déposer une carte sur une colonne-statut applique la transition de la fiche ; D-66 (confirmé)
  dit « en aucun cas le Kanban fait avancer le projet ». Deux décisions écrites se contredisent pour ce mode : question posée au
  propriétaire, rien n'est lancé avant sa réponse.
- Reportés : CH-RD (question du propriétaire ouverte, `DECISIONS_OUVERTES_PROPRIETAIRE.md` n° 84 : réserves de jalon suivies) ;
  B-3 (modèle `.potx` de l'organisation, Q12, et choix de stockage du diaporama).
- Risque noté : la branche non intégrée `origin/claude/d3-ancien-d66-abandonne` touche `portfolio/service.ts` et `indicators.ts`
  (abandonnée par D-66) : ne jamais la fusionner.

### 2026-12-08 — D-293 : l3-6 et ch-rd, cadrage, consignes et inscription (D-292), CH-340

- Réponses du propriétaire (D-293) : Kanban au choix du chef de projet, par projet, à la première utilisation (pas la méthode) ;
  réserves d'un jalon préremplies, sélectionnées ou refusées par le chef de projet, chacune suivie avec une tâche au Kanban, tout lié.
- Cadrage en lecture seule sur `e93649262` (`scratchpad/cadrage-l3-6-ch-rd.md` de la session) ; consignes `consignes/l3-6.md` et
  `consignes/ch-rd.md`, extraites mot pour mot du cadrage. Fichiers disjoints entre eux et de la vague 5.
- Lectures de la coordination retenues (réversibles) : choix modifiable ; bandeau non bloquant avec « Plus tard » ; gestes groupés,
  règles et copies gardent D-66 ; lien décision → réserve par une phrase de provenance stable (réserve ↔ tâche par un vrai lien) ;
  clôture avec réserves : suivi après réouverture.


### 2026-12-08 — Vague 5 et D-293 : moment C, relances et intégration, CH-341
Relectures indépendantes (lecture seule) des six tranches ; relances 1 dans leurs sessions (l4-5, l4-4b, l3-5b, l3-6 avec extension d'attribution CH-341, ch-rd avec un complément) ; l3-5c intégrée telle quelle. Passages de la coordination : `migrations-frozen` (`boards.0009_status_choice`), `sav-anon-inventaire` et `cal-pret-fichier` (`board_status_choice`), totaux des droits (g1a, s2b, s2c), essai croisé `mandat-croise-rd-l3-6`, guides 04 et 07, `CONTRACTS.md` § 8 (boards.ts, portfolio.ts), attente du dernier dépôt dans `d1a-kanban-ordre`. Assemblages `integ-v5` (`4aad8936c`, avant relances : e2e 310 réussis) puis `integ-v5b` (`46995b46c`) : unitaires 11 303, unit-web 5 075, intégration 10 207 réussis et 1 échec (`t7-copie-listes`, défaut antérieur nommé : ordre des cases créées dans la même milliseconde, tranche ID-MONO), e2e 332 réussis et 1 échec (course de l'essai `d1a-kanban-ordre`, corrigée : 10 sur 10). Fusion dans `claude/mandat-autonomie-cp` : code identique à `46995b46c` plus le correctif d'essai. D-294 (type « Réserve » dans les méthodes fournies) : tranche ch-rd-m, CH-342. Windows non qualifié (Q12).

### 2026-12-08 — id-mono : relue et intégrée, CH-343
Relecture de la coordination (code de `newId` : compteur de 12 bits dans la même milliseconde, horodatage précédent repris si l'horloge recule, +1 ms au débordement, forme inchangée) : conforme. Assemblage `integ-v6` (`8832f16de`, tête du mandat + id-mono) : unitaires 11 308, unit-web 5 075, intégration 10 210 réussis (`t7-copie-listes` vert), e2e 339 réussis, 1 ignoré. Fusion dans `claude/mandat-autonomie-cp`.

### 2026-12-08 — ch-rd-m : relecture indépendante, D-295, relance 1
Relecture « prête avec corrections », aucun bloquant dans le code ; effet non dit : le type « Réserve » comptait dans l'avancement. Question au propriétaire : D-295 (« Non, l'action suffit »). Relance 1 avec extension d'attribution (règle unique de l'avancement).

### 2026-12-09 — ch-rd-m : relance 1 intégrée, CH-342
Relance 1 relue (R1 : prédicat unique `countsInProgress` / `progressTypeFilter` dans `cockpit.ts`, employé par `typeProgress` et le portefeuille ; R2 à R4 : guide, note, `phases.spec`) : conforme à D-295. Assemblage `integ-v6` (`348054414` : mandat, id-mono, ch-rd-m et sa relance) avec les passages de la coordination (`103d1566f`, six essais existants rendus faux par la seule version fournie de plus). Vérification complète : typecheck 0, frontières conformes, aucun chevauchement ; unitaires 11 405, unit-web 5 082, intégration 10 273 réussis ; e2e 388 réussis, 1 ignoré (cas manuel), sur 47 fichiers `mandat-*` et 122 voisins. Fusion dans `claude/mandat-autonomie-cp`.

### 2026-12-09 — Vague 6 : cadrage, consignes et inscription (D-292), CH-344 à CH-349
- Cadrage en lecture seule de la coordination sur `3a8b4169a` (trois lectures indépendantes : réunions, restauration et export, situation 05 et délégation), `git fetch --all --prune` fait : aucune branche nouvelle depuis le 2026-12-07 hors du mandat.
- Retenues et lancées : x-b1, r1-sources, r1-regen, r1-public, s05, s24a (fichiers deux à deux disjoints ; un seul responsable par contrat : x-b1 `backup.ts`, r1-sources `recordings.ts`, r1-regen `meetings.ts`).
- Décisions : D-296 (lecture de la coordination : D-42 élargi par D-288 point 4, état de la collecte à l'écran public) ; D-297 (propriétaire : un visa exigé d'un rôle peut être donné par le délégataire prévu par la méthode). Doc-0 (T-UC26) écrite par la coordination : D-14 révisée par D-288 et D-289 Q1, FORMATS.md §1, STATUS.md.
- En attente : S36-a (après x-b1, mêmes fichiers de sauvegarde) ; J4 (S04-b, S04-c, D-297) après s24a (même `obligations.ts`) ; R-2 (RD-2c, RD-3c, suivi de RD-3a, locuteur et « Propos non recueillis » dans le compte rendu) après r1-sources, r1-regen, r1-public ; RD-1a, RD-2g après r1-regen et r1-public ; RD-1b après r1-sources ; RD-4g (zone d'AP-FINALISATION, moteur réel).
- Hors V1 (D-289 Q4) : S24-b ; parties « invités » de RD-4b, RD-2g, RD-2h. Questions qui viendront plus tard : transcription lancée d'office à la clôture (R-31) ; effacement d'un compte rendu publié.
- Écart inscrit : le son du poste (D-289 Q4 : « micro et son du poste ») n'est capté nulle part (aucun `desktopCapturer` ni `getDisplayMedia` ; `media-gate.ts` refuse tout autre type qu'`audio`) : ligne RD-0e du registre des écarts.

### 2026-12-09 — Vague 6 : moment C, relances et intégration, CH-344 à CH-349
- Relectures indépendantes : s05 et s24a prêtes ; r1-public prête avec retouches ; x-b1, r1-sources, r1-regen prêtes avec corrections. Quatre relances (consignes `consignes/*-relance1.md`), relues conformes.
- Assemblage `integ-v7`, passages de la coordination (`54b863201`, `b86abccda`), vérification complète et rejeu des trois échecs : voir « Vague 6 » de `mandat-autonomie/SUIVI.md` et LIV-20261209-V6-INTEG. Échec `w3-3-reunion-assistee` antérieur à la vague (cause : reprise de séance de B-1) ; attente mise à jour.
- Fusion en avance rapide dans `claude/mandat-autonomie-cp` (`b86abccda`). Suites ouvertes et questions à grouper : voir SUIVI.

### 2026-12-09 — Vague 7 : cadrage, réponses du propriétaire, consignes et inscription (D-292), CH-350 à CH-354
- Cadrage en lecture seule de la coordination sur `0ff51043f` (quatre lectures indépendantes : dossier du projet, délégation datée, réunions, Studio), versé sous `mandat-autonomie/cadrage/v7-*.md` ; aucune branche distante non intégrée ne porte ces gestes.
- Réponses du propriétaire : D-298 (rôle au moment du visa ; coût relevé après la réponse : migration du circuit de visa, tranche L), D-299 (note privée), D-300 (clôture : un clic), D-301 (date déclarée d'un visa reçu), D-302 et D-303 (dossier chiffré par défaut, tout le projet, partage compris), D-304 (test du micro sans accord). Lecture de la coordination pour Q-S05-b : ouvrir au Studio les comparaisons déjà prises en charge par le format.
- Retenues et lancées : s36a1, j4a, studio-suites, r2-seance, r3-micro (fichiers deux à deux disjoints, hors une entrée par méthode nouvelle dans les fichiers des droits, modèle l3-6 ; un seul responsable par contrat : s36a1 `backup.ts`, j4a `core.ts` et `entities.ts`, r2-seance `meetings.ts`, r3-micro `recordings.ts`).
- Vague 7 bis (après intégration) : j4b (visa par délégation, D-298, D-301, migration du circuit de visa), decision-motif (D4, après j4a), r2-source (RD-3c, RD-3a, D-300, après r2-seance), r3-avant (RD-1a, RD-1b bloc, RD-2g, D-299, après r2-seance et r3-micro), s36a2 (après s36a1). Plus tard : RD-0e et RD-4g (après r3-micro).

### 2026-12-09 — Vague 7 : moment C, relances et intégration, CH-350 à CH-354
- Relectures indépendantes : les cinq tranches prêtes avec corrections (dont la réplication de j4a et des aides en double dans s36a1). Cinq relances (consignes `consignes/*-relance1.md`), relues conformes.
- Assemblage `integ-v8`, passages de la coordination (`c71e3ddbd`), vérification complète verte : voir « Vague 7 » de `mandat-autonomie/SUIVI.md` et LIV-20261209-V7-INTEG.
- Fusion en avance rapide dans `claude/mandat-autonomie-cp` (`c71e3ddbd`). Suites ouvertes : voir SUIVI ; la vague 7 bis part de cette tête.

### 2026-12-09 — Vague 7 bis : inscription, moment C, deux relances et intégration, CH-355 à CH-361
- Six tranches lancées depuis `559b783e3` (j4b, decision-motif, r2-source, r3-avant, s36a2, anon-intervenants), une session chacune.
- Relectures indépendantes : six « prêtes avec corrections ». Contrat d'interface de la coordination (CH-361) posé avant les relances : trois points d'extension, aucune exception de frontière.
- Relances 1 et relances 2 relues conformes ; assemblage `integ-v9`, passages de la coordination (`c5d45daf2`, `5219a2524`), vérification complète verte : voir « Vague 7 bis » de `mandat-autonomie/SUIVI.md` et LIV-20261209-V7B-INTEG.
- Fusion dans `claude/mandat-autonomie-cp` (`9c40e49de` ; code identique à `5219a2524`, seuls des documents diffèrent). Suites ouvertes : voir SUIVI.

### 2026-12-10 — Vague 8 : inventaire, réponses, sept tranches, relances et intégration, CH-362 à CH-368

- Inventaire du reste en lecture seule (`cadrage/v8-inventaire-{lots2,reste}.md`) ; réponses du propriétaire D-305 à D-308 ; sept
  tranches lancées depuis `5e40bbc29`, une session chacune (anon-v2, kanban-focus, jalons-suites, doc-i, suites-libelles, s21-options,
  seance-points).
- Moment C : sept « prêtes avec corrections ». Relances 1 (sept), 2 (sept), 3 (quatre) et 4 (doc-i) ; chaque relance relue (relecture
  de conformité ou contrôle court). doc-i repris trois fois pour des lectures d'un DOCX hostile qui gelaient le processus principal.
- Assemblages `integ-v10b` puis `integ-v10c` ; passages de la coordination ; deux vérifications complètes vertes (e2e 654 réussis,
  aucun échec, chaque fois) ; relance 4 de doc-i rejouée par essais ciblés. Voir « Vague 8 » de `mandat-autonomie/SUIVI.md` et
  LIV-20261210-V8-INTEG.
- Fusion dans `claude/mandat-autonomie-cp` (avance rapide sur `71ee3ea6d`, code vérifié), puis documents. Suites ouvertes : voir SUIVI.
