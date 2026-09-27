# Registre des responsabilités — qui possède quoi, maintenant

Initialisé le 2026-09-27 (00:30 UTC) par le chantier de contrôle des chevauchements, d'après les branches récupérées
le 2026-09-27 à 00:15 UTC (coordination `63c344c`). **Proposition à adopter par la coordination** : tant qu'elle ne
l'a pas fait, ce registre décrit l'état constaté et n'attribue rien.

## Mode d'emploi

- **Une ligne = une fonction ou sous-fonction, un seul responsable.** « Responsable » désigne qui a aujourd'hui le
  droit et le devoir de la faire évoluer ; ce n'est pas forcément qui l'a réalisée (la preuve le dit). Une fonction
  non encore confiée porte `—` et l'état `non attribué`.
- **Pas de recopie de `docs/STATUS.md`** : l'avancement d'un UC et ses preuves détaillées restent dans le suivi. Ici,
  la preuve se limite à un commit et au test principal ; l'état ne décrit que la sous-fonction.
- **Qui écrit** : la coordination (ou le chantier de contrôle à sa demande). Un chantier n'édite pas ce registre : il
  demande un changement dans la section « Demandes au coordinateur » de sa fiche.
- **Quand** (procédure, `PROCEDURE.md`) : avant de lancer un chantier (lignes `prévu`), à tout élargissement de
  périmètre (lignes déplacées, jamais dupliquées), à chaque intégration (état et commit d'intégration).
- **Contrôle** : `node scripts/controle/check-overlaps.mjs` (après `git fetch --all --prune`) vérifie ce registre,
  les fiches, le suivi et les branches ; il rend « aucun chevauchement trouvé », « chevauchement à résoudre » ou
  « vérification incomplète ».

Vocabulaire des états :

- chantier : `prévu`, `actif` (session en cours ou relançable), `à intégrer` (travail poussé, non intégré), `clos` ;
- fonction : `non attribué`, `prévu`, `en développement`, `livré sur branche`, `intégré`, `vérifié`, `bloqué`,
  `abandonné` (`vérifié` = même sens que dans `STATUS.md`) ;
- chevauchement connu : `à résoudre`, `corrigé sur branche` (correction poussée, intégration non vérifiée),
  `accepté` (partage légitime ou dette consignée : ne bloque pas, toute extension est un nouveau constat),
  `résolu` (attribution claire reçue par les sessions **et** intégration vérifiée).

## Chantiers

Identifiants : lettres des chantiers réels (fiches de `docs/chantiers/`), `COORD` pour la coordination, `CTRL` pour
ce contrôle. Les lettres de modules de planification de `docs/ANALYSE.md` §4 ne sont **pas** des chantiers.

| Id | Nom | Branche | Fiche | État | Remarque |
|---|---|---|---|---|---|
| A | Résilience de l'espace | `claude/chantier-a-resilience` | `docs/chantiers/A-resilience.md` | à intégrer | Durcissement (flux, ZIP64, progression, annulation) non intégré : 6 commits jusqu'à `dada806` |
| B | Studio de méthodes v1 | `claude/chantier-b-studio` | `docs/chantiers/B-studio.md` | clos | Fichiers du Studio transférés à G à l'intégration `0f3b248` |
| C | Réunions et décisions | `claude/chantier-c-reunions` | `docs/chantiers/C-reunions.md` | à intégrer | Reprise « fiabilité » et exemples non intégrés : 3 commits jusqu'à `d339477` |
| D | Documents | `claude/chantier-d-documents` | `docs/chantiers/D-documents.md` | à intégrer | Relance non intégrée : `a08bbba` |
| E | Risques et budget | `claude/chantier-e-risques-budget` | `docs/chantiers/E-risques-budget.md` | à intégrer | Relance 2 non intégrée : `9b3c804` |
| F | Portefeuille | `claude/chantier-f-portefeuille` | `docs/chantiers/F-portefeuille.md` | à intégrer | 6 commits jusqu'à `27ee8a4` ; conflit de fusion (CH-04) |
| G | Studio 2 | `claude/chantier-g-studio-2` | `docs/chantiers/G-studio-2.md` | à intégrer | Compte rendu final `c28c9ca` ; 5 tests à reprendre (CH-03) |
| H | Import d'un projet déjà commencé | `claude/chantier-h-import` | `docs/chantiers/H-import.md` | à intégrer | Compte rendu final `ab510bf` ; session en attente de la décision H-5 (CH-19) |
| COORD | Coordination | `claude/cool-curie-c6snmd` | — | actif | Contrats, noyau, écrans du noyau, méthodes fournies, intégration, suivi |
| CTRL | Contrôle des chevauchements | `claude/youthful-brown-6f5hvz` | `docs/chantiers/controle/FICHE.md` | actif | Registre, procédure, contrôle automatique |

## Responsabilités

| Id | UC | Fonction | Responsable | Branche | État | Fichiers ou interfaces | Preuve |
|---|---|---|---|---|---|---|---|
| UC01.installation | UC-01 | Application lançable, installateur Windows | COORD | `claude/cool-curie-c6snmd` | intégré | `electron-builder.yml`, `scripts/dist-win.mjs` | `54e572a` ; exécution sous Windows non vérifiée |
| UC02.espace-local | UC-02 | Espace local, verrou, réouverture | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/workspace/manager.ts`, `workspace.*` | `tests/integration/workspace.test.ts`, e2e `tranche1.spec.ts` |
| UC03.sauvegarde | UC-03 | Sauvegarde, inspection, restauration, export JSON, sauvegarde avant migration | A | `claude/chantier-a-resilience` | vérifié | `src/backend/modules/backup/archive.ts`, `backup.*` | `5a22350` ; `tests/integration/backup.test.ts`, e2e `resilience.spec.ts` |
| UC03.flux-zip64 | UC-03 | Sauvegarde en flux, ZIP64, progression, annulation, reprise après arrêt brutal | A | `claude/chantier-a-resilience` | livré sur branche | `src/backend/modules/backup/stream-zip.ts`, `src/backend/modules/backup/operation.ts`, `backup.progress`, `backup.cancel` | `82bbcd4`, `dc02696` ; `tests/integration/backup-interruptions.test.ts` ; voir CH-07 |
| UC04.choix-methode | UC-04 | Choisir une méthode, version épinglée au projet | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/methods/builtin/index.ts`, `methods.*` | e2e `tranche1.spec.ts` |
| UC04.methodes-fournies | UC-04 | Contenu des méthodes fournies et versions figées | COORD | `claude/cool-curie-c6snmd` | intégré | `src/core/methods/builtin/simple.ts`, `src/core/methods/builtin/phases.ts` | `63c344c` (versions d'exemple retirées) ; `tests/unit/builtin-frozen.test.ts` ; voir CH-03 |
| UC05.creation-projet | UC-05 | Créer un projet guidé ou expert | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/projects/NewProjectWizard.tsx`, `projects.create` | e2e `tranche1.spec.ts` |
| UC06.lecture-conversion | UC-06 | Lecture CSV, encodages, conversions, correspondances, rapprochement | H | `claude/chantier-h-import` | livré sur branche | `src/core/imports/csv.ts`, `src/core/imports/convert.ts`, `src/core/imports/plan.ts`, `imports.preview` | `1a56150` ; `tests/unit/imports.test.ts` ; voir CH-05, CH-06, CH-20 |
| UC06.lots-provenance | UC-06 | Exécution transactionnelle, lots tracés, provenance, annulation d'un lot | H | `claude/chantier-h-import` | livré sur branche | `src/backend/modules/imports/service.ts`, `imports.execute`, `imports.revert` | `1a56150` ; `tests/integration/imports.test.ts` ; validation par l'aperçu : voir CH-19 |
| UC06.assistant | UC-06 | Assistant d'import (section « Import », onglet « Imports ») | H | `claude/chantier-h-import` | livré sur branche | `src/renderer/features/imports/ImportWizard.tsx`, `src/renderer/features/imports/ImportsTab.tsx` | `87b6e1a`, `ab510bf` ; e2e `tests/e2e/imports.spec.ts` |
| UC06.xlsx | UC-06 | Lecture XLSX (feuille simple) sans dépendance | H | `claude/chantier-h-import` | livré sur branche | `src/core/imports/xlsx.ts` | `562fb94` ; réutilise `src/backend/util/zip.ts` et `src/core/documents/xml.ts` |
| UC06.documents-existants | UC-06 | Import de fichiers existants comme documents du projet | H | `claude/chantier-h-import` | livré sur branche | `src/renderer/features/imports/DocumentsImport.tsx`, `imports.scanDocuments`, `imports.recordDocuments`, `documents.importFile` | `1a56150`, `87b6e1a` ; réutilise l'API de D |
| UC07.modele-objets | UC-07 | Types, champs, relations et leur validation (format de méthode) | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/contracts/method.ts`, `src/core/domain/method-validation.ts` | `tests/unit/core-domain.test.ts` |
| UC07.studio-types-champs | UC-07 | Édition des types et des champs dans le Studio | G | `claude/chantier-g-studio-2` | vérifié | `src/renderer/features/studio/TypesEditor.tsx`, `src/renderer/features/studio/FieldsEditor.tsx` | réalisé par B `d8c6f53` ; e2e `studio.spec.ts` parcours 2 |
| UC08.vues-studio | UC-08 | Édition des vues dans le Studio | G | `claude/chantier-g-studio-2` | vérifié | `src/renderer/features/studio/ViewsPhasesEditor.tsx` | réalisé par B `d8c6f53` ; e2e `studio.spec.ts` (packs) |
| UC08.sections-noyau | UC-08 | Format `ObjectTypeDef.form`, rendu `formSections`, validation, affichage dans la fiche | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/domain/method-model.ts`, `src/renderer/features/projects/ItemEditor.tsx` | `7e4f754` ; `tests/unit/forms.test.ts`, e2e `forms.spec.ts` |
| UC08.sections-studio | UC-08 | Éditeur des sections de formulaire dans le Studio | G | `claude/chantier-g-studio-2` | livré sur branche | `src/core/studio/form-layout.ts`, `src/renderer/features/studio/FormLayoutEditor.tsx` | `b1ef13b` ; `tests/unit/studio-2.test.ts`, e2e `studio-2.spec.ts` ; voir CH-02 |
| UC08.formulaire-projet | UC-08 | Sections de la fiche projet (`projectForm`) | — | — | non attribué | `projectForm` (proposition D-B1) | proposé, non décidé |
| UC08.tableaux-de-bord | UC-08 | Tableaux de bord configurables | — | — | non attribué | — | reste de UC-08 au suivi |
| UC08.encarts-module | UC-08 | Point d'extension des encarts du tableau de bord | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/registry.ts`, `cockpitCards` | `d341b9a` ; e2e `risks.spec.ts` |
| UC09.phases-studio | UC-09 | Phases déclarées dans le Studio | G | `claude/chantier-g-studio-2` | vérifié | `src/renderer/features/studio/ViewsPhasesEditor.tsx` | réalisé par B `d8c6f53` ; e2e `studio.spec.ts` parcours 2 |
| UC09.phases-executees | UC-09 | Phases exécutées, livrables attendus, date prévue des jalons | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/phases.ts`, `src/core/domain/phases.ts`, `phases.*` | `beae771`, `638b262` ; `tests/integration/phases.test.ts`, e2e `phases.spec.ts` |
| UC09.roles | UC-09 | Rôles de phase | — | — | non attribué | — | avec UC-36 (décision R-03) |
| UC10.moteur-workflow | UC-10 | États, transitions, conditions, blocages expliqués | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/domain/workflow.ts`, `src/core/domain/conditions.ts` | e2e `studio.spec.ts` parcours 2 |
| UC10.studio-workflows | UC-10 | Édition des workflows et constructeur de conditions | G | `claude/chantier-g-studio-2` | vérifié | `src/renderer/features/studio/WorkflowsEditor.tsx`, `src/core/studio/condition-builder.ts` | réalisé par B `d8c6f53` ; `tests/unit/studio-pack-editing.test.ts` |
| UC10.portee-transitions | UC-10 | Transition limitée à certains types (`TransitionDef.typeKeys`) | — | — | non attribué | `TransitionDef.typeKeys` (proposition D-B3) | proposition ouverte |
| UC11.moteur-regles | UC-11 | Calcul des formules, contrôles, dérogations | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/domain/expressions.ts`, `src/core/domain/rules.ts` | `26a93f7` ; `tests/unit/rules-formulas.test.ts`, e2e `rules.spec.ts` |
| UC11.saisie-formules | UC-11 | Éditeur guidé des formules : logique, interface, aperçu, règle `formula_problem` | G | `claude/chantier-g-studio-2` | vérifié | `src/core/studio/expression-editing.ts`, `src/renderer/features/studio/ExpressionEditor.tsx` | réalisé par B `3151dd7`, intégré `0f3b248` ; `tests/unit/studio-expressions.test.ts`, e2e `studio.spec.ts` « formules (UC-11) » ; voir CH-01 |
| UC11.ecarts-formules | UC-11 | Écart corrigé : division par un champ signalée sans bloquer | G | `claude/chantier-g-studio-2` | livré sur branche | `src/core/studio/expression-editing.ts` | `b1ef13b` ; `tests/unit/studio-expressions.test.ts` |
| UC12.simulation | UC-12 | Simulation d'une méthode et simulateur interactif | G | `claude/chantier-g-studio-2` | vérifié | `src/core/studio/simulation.ts`, `src/core/studio/sandbox.ts`, `src/renderer/features/studio/SimulationPanel.tsx` | réalisé par B `d8c6f53` ; `tests/unit/studio-simulation.test.ts` |
| UC12.regle-formulaire | UC-12 | Règle de simulation `form_section` | G | `claude/chantier-g-studio-2` | livré sur branche | `src/core/studio/simulation.ts` | `b1ef13b` ; `tests/unit/studio-2.test.ts` |
| UC13.publication-noyau | UC-13 | Publication, versions immuables, dépréciation motivée et réversible | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/methods.ts`, `methods.publish`, `methods.deprecate`, `methods.reinstate` | `aafc888` ; `tests/integration/methods.test.ts`, e2e `method-deprecation.spec.ts` |
| UC13.studio-publication-packs | UC-13 | Écrans de publication et de dépréciation du Studio, packs de méthode | G | `claude/chantier-g-studio-2` | vérifié | `src/renderer/features/studio/StudioPage.tsx`, `src/renderer/features/studio/PackDialogs.tsx`, `src/core/studio/pack.ts`, `studio.*` | réalisé par B `d8c6f53` et COORD `aafc888` ; `tests/integration/studio.test.ts` |
| UC13.impact-documentaire | UC-13 | Impact documentaire avant publication (demande D-3, partie Studio) | G | `claude/chantier-g-studio-2` | livré sur branche | `src/renderer/features/studio/DraftEditor.tsx`, `documents.checkMethodVersion` | `b1ef13b` ; e2e `studio-2.spec.ts` ; réutilise l'API de D |
| UC13.blocs-publication | UC-13 | Contrôle des blocs `modules.*` par `methods.publish` (`validateMethodBlock`) | — | — | non attribué | `BackendModule.validateMethodBlock` (proposition G-1) | contrôle aujourd'hui dans le Studio seulement |
| UC14.migration | UC-14 | Migration de méthode, examen d'impact, retour arrière | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/project-migration.ts`, `src/renderer/features/projects/MigrationPanel.tsx` | `ec49bd3` ; e2e `migration.spec.ts` |
| UC14.impact-documentaire | UC-14 | Modèles à revoir avant migration (demande D-3, partie migration) | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/projects/MigrationPanel.tsx`, `documents.checkMethodVersion` | `61b6a3c` ; e2e `migration.spec.ts` |
| UC15.cockpit | UC-15 | Tableau de bord du projet | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/core/domain/cockpit.ts`, `src/renderer/features/projects/CockpitView.tsx` | `8fdd799` ; e2e `cockpit.spec.ts` |
| UC15.encarts-risques-budget | UC-15 | Encarts « Risques principaux » et « Budget » | E | `claude/chantier-e-risques-budget` | vérifié | `src/renderer/features/risks/RisksCockpitCard.tsx`, `src/renderer/features/finance/BudgetCockpitCard.tsx` | `d341b9a` (écrits par COORD dans les dossiers de E) ; e2e `risks.spec.ts` |
| UC16.multi-vues | UC-16 | Liste, Kanban, Planning, Calendrier | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/projects/views/KanbanView.tsx`, `src/renderer/features/projects/views/ListView.tsx` | e2e `tranche1.spec.ts`, `kanban-scroll.spec.ts` |
| UC17.risques | UC-17 | Registre et matrice des risques, cotation, seuils, explications | E | `claude/chantier-e-risques-budget` | vérifié | `src/core/risks/register.ts`, `src/renderer/features/risks/RisksTab.tsx`, `risks.*` | `16e2524` ; `tests/integration/risks.test.ts`, e2e `risks.spec.ts` |
| UC17.relance2 | UC-17 | Formule de criticité incomplète signalée (relance 2) | E | `claude/chantier-e-risques-budget` | livré sur branche | `src/core/risks/register.ts` | `9b3c804` ; `tests/unit/risks.test.ts` |
| UC17.exemple-risques | UC-17 | Configuration d'exemple applicable (échelles, seuils) | E | `claude/chantier-e-risques-budget` | intégré | `src/core/risks/recommended.ts` | `1aa8223` ; retirée des méthodes fournies par `63c344c` (décision R-06) |
| UC17.blocs-studio | UC-17, UC-18 | Édition guidée des blocs `modules.risks`, `modules.finance`, `modules.meetings` (demande E-3) | G | `claude/chantier-g-studio-2` | livré sur branche | `src/core/studio/module-blocks.ts`, `src/renderer/features/studio/ModulesEditor.tsx` | `b1ef13b` ; `tests/unit/studio-2.test.ts`, e2e `studio-2.spec.ts` ; réutilise les validateurs de E ; voir CH-09 |
| UC18.budget | UC-18 | Budget, achats, enveloppe, alertes | E | `claude/chantier-e-risques-budget` | vérifié | `src/core/finance/budget.ts`, `src/renderer/features/finance/BudgetTab.tsx`, `finance.*` | `16e2524` ; e2e `finance.spec.ts` |
| UC18.charge-projet | UC-18 | Charge et capacité par projet | E | `claude/chantier-e-risques-budget` | vérifié | `src/core/finance/workload.ts`, `src/renderer/features/finance/WorkloadTab.tsx` | `16e2524` ; e2e `finance.spec.ts` ; voir CH-08 |
| UC18.relance2 | UC-18 | Défauts corrigés : plusieurs types de budget, seuil d'alerte, collision d'identifiants | E | `claude/chantier-e-risques-budget` | livré sur branche | `src/core/finance/config.ts`, `src/core/finance/budget.ts` | `9b3c804` ; `tests/unit/finance.test.ts`, e2e `finance.spec.ts` |
| UC18.exemple-finance | UC-18 | Configuration d'exemple applicable (catégories, cycle d'achat, charge) | E | `claude/chantier-e-risques-budget` | intégré | `src/core/finance/recommended.ts` | `1aa8223` ; retirée des méthodes fournies par `63c344c` (décision R-06) |
| UC18.capacite-reference | UC-18, UC-21 | Source de vérité de la capacité d'une ressource (projet ou partagée) | — | — | non attribué | `finance_capacities`, `portfolio_capacities` | demandes F-4, E-8 ; décision R-03 ; voir CH-08 |
| UC19.changements | UC-19 | Demandes de changement arbitrées, références immuables | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/baselines.ts`, `src/core/domain/baselines.ts` | `bb72d6b` ; e2e `baselines.spec.ts` |
| UC20.jalons | UC-20 | Décisions de jalon, prérequis expliqués | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx` | `beae771` ; e2e `phases.spec.ts` |
| UC21.indicateurs | UC-21 | Indicateurs consolidés du portefeuille | F | `claude/chantier-f-portefeuille` | vérifié | `src/core/portfolio/indicators.ts`, `src/renderer/features/portfolio/IndicatorsPanel.tsx`, `portfolio.overview` | `f2a9c51` ; e2e `portfolio.spec.ts` |
| UC21.dependances-noyau | UC-21 | Liens de dépendance entre projets, cycles refusés | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/links.ts`, `links.create` | `973749b` ; `tests/integration/links.test.ts` |
| UC21.dependances | UC-21 | Onglet « Dépendances », conflits expliqués, vue d'ensemble | F | `claude/chantier-f-portefeuille` | vérifié | `src/core/portfolio/dependencies.ts`, `src/renderer/features/portfolio/DependenciesTab.tsx` | `f2a9c51` ; e2e `portfolio.spec.ts` |
| UC21.charge-partagee | UC-21 | Charge partagée, capacité partagée, variantes de noms signalées | F | `claude/chantier-f-portefeuille` | livré sur branche | `src/core/portfolio/workload.ts`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, `portfolio.workload` | intégré `f2a9c51`, suites `fb86179`, `27ee8a4` ; `tests/integration/portfolio-capacity.test.ts` ; voir CH-08, CH-10 |
| UC22.cloture | UC-22 | Clôture, archivage, réouverture motivée | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/projects/ClosurePanel.tsx`, `projects.close` | `beae771` ; e2e `phases.spec.ts` |
| UC23.modeles | UC-23 | Modèles DOCX : import, emplacements, versions | D | `claude/chantier-d-documents` | vérifié | `src/core/documents/wordml.ts`, `src/renderer/features/documents/TemplatesPage.tsx`, `documents.*` | `9f2ee02` ; `tests/integration/documents.test.ts`, e2e `documents.spec.ts` |
| UC23.emplacements-non-remplacables | UC-23 | Emplacements non remplaçables signalés (relance) | D | `claude/chantier-d-documents` | livré sur branche | `src/core/documents/wordml.ts` | `a08bbba` ; `tests/unit/documents.test.ts` |
| UC23.exemple-document | UC-23 | Type « Document » d'exemple applicable | D | `claude/chantier-d-documents` | intégré | `src/core/documents/recommended.ts` | déplacé par COORD `63c344c` dans le dossier de D (décision R-07) ; e2e `documents-exemple.spec.ts` |
| UC24.correspondances | UC-24 | Correspondances modèle ↔ champs, contrôle avant publication | D | `claude/chantier-d-documents` | vérifié | `src/core/documents/sources.ts`, `documents.checkMethodVersion` | `9f2ee02` ; `tests/unit/documents.test.ts` |
| UC25.generation | UC-25 | Génération depuis les données de référence | D | `claude/chantier-d-documents` | vérifié | `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/GenerateDialog.tsx` | `9f2ee02` ; e2e `documents.spec.ts` |
| UC26.ouverture-editeur | UC-26 | Ouverture avec l'éditeur du poste, retour détecté | D | `claude/chantier-d-documents` | intégré | `src/renderer/features/documents/DocumentView.tsx` | `9f2ee02` ; Word sous Windows non vérifié |
| UC27.versions-recherche | UC-27 | Statut, versions immuables, recherche, version à examiner | D | `claude/chantier-d-documents` | vérifié | `src/backend/modules/documents/service.ts`, `src/renderer/features/documents/DocumentsTab.tsx` | `9f2ee02`, relance `a08bbba` (`awaitingReview`, non intégré) |
| UC28.divergences | UC-28 | Relecture des contrôles balisés, écarts, report humain | D | `claude/chantier-d-documents` | vérifié | `src/core/documents/sources.ts` | `9f2ee02` ; `tests/integration/documents.test.ts` ; voir CH-06 |
| UC29.preparation | UC-29 | Préparer une réunion | C | `claude/chantier-c-reunions` | vérifié | `src/core/meetings/preparation.ts`, `src/renderer/features/meetings/PreparationPanel.tsx` | `b1b3361` ; e2e `meetings.spec.ts` |
| UC30.tenue | UC-30 | Tenir une réunion (sans audio) | C | `claude/chantier-c-reunions` | vérifié | `src/renderer/features/meetings/SessionPanel.tsx`, `meetings.*` | `b1b3361` ; e2e `meetings.spec.ts` |
| UC30.fiabilite | UC-30 | Parcours difficiles : réunion tenue ou annulée, pièces jointes, saisies non enregistrées | C | `claude/chantier-c-reunions` | livré sur branche | `src/backend/modules/meetings/service.ts`, `src/renderer/features/meetings/RecoveredBanner.tsx` | `e2ef225` ; `tests/integration/meetings-edge.test.ts` |
| UC31.transcription | UC-31 | Transcrire | — | — | non attribué | — | décision R-04 |
| UC32.compte-rendu | UC-32 | Compte rendu par type de réunion, publication versionnée | C | `claude/chantier-c-reunions` | vérifié | `src/core/meetings/minutes.ts`, `src/renderer/features/meetings/MinutesPanel.tsx` | `b1b3361` ; e2e `meetings.spec.ts` |
| UC32.exemples-reunions | UC-32 | Exemples de types de réunion applicables (`meetings.examples`) | C | `claude/chantier-c-reunions` | livré sur branche | `src/core/meetings/examples.ts`, `meetings.examples` | `e2ef225` ; `tests/unit/meetings.test.ts` ; voir CH-09 |
| UC33.propositions-noyau | UC-33 | Propositions : accepter, modifier, rejeter (noyau) | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/proposals.ts`, `proposals.*` | T1 ; `tests/integration/meetings.test.ts` |
| UC33.examen | UC-33 | Écran d'examen des propositions de réunion | C | `claude/chantier-c-reunions` | vérifié | `src/renderer/features/meetings/ReviewPanel.tsx` | `b1b3361` ; e2e `meetings.spec.ts` |
| UC34.doublons-contradictions | UC-34 | Source, doublons et contradictions possibles (lexical, sans IA) | C | `claude/chantier-c-reunions` | vérifié | `src/core/meetings/similarity.ts` | `b1b3361` ; `tests/unit/meetings.test.ts` |
| UC35.integration-elements | UC-35 | Éléments validés visibles dans toutes les vues, provenance | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/renderer/features/projects/ItemEditor.tsx`, `items.*` | `6d2b0ad` ; e2e `meetings.spec.ts` |
| UC36.comptes-droits | UC-36 | Comptes, rôles, droits (dont permission `minutes.publish`, identité des ressources) | — | — | non attribué | — | décision R-03 ; n'appartient pas à H |
| UC37.journal-noyau | UC-37 | Historique en ajout seul | COORD | `claude/cool-curie-c6snmd` | vérifié | `src/backend/modules/core/history.ts`, `history.list` | `tests/integration/audit.test.ts` |
| UC37.ecran-journal | UC-37 | Écran « Journal » : filtres, détail, export CSV, intégrité | A | `claude/chantier-a-resilience` | vérifié | `src/renderer/features/history/JournalPage.tsx`, `backup.auditQuery` | `5a22350` ; e2e `resilience.spec.ts` |
| UC38.extensions | UC-38 | Extensions | — | — | non attribué | — | n'appartient pas à G |
| UC39.connecteurs | UC-39 | Connecteurs | — | — | non attribué | — | n'appartient pas à H |
| UC40.fournisseurs | UC-40 | Fournisseurs | — | — | non attribué | — | n'appartient pas à G |
| UC41.assistants-ia | UC-41 | Assistants IA (facultatifs) | — | — | non attribué | — | n'appartient pas à G |
| UC42.collaboration | UC-42 | Préparation de la collaboration future | COORD | `claude/cool-curie-c6snmd` | prévu | `src/core/domain/ids.ts` | préparation continue (identifiants, journal, révisions) |
| TECH.zip | transversal | Lecture et écriture ZIP (sauvegardes, DOCX, XLSX éventuel) | COORD | `claude/cool-curie-c6snmd` | intégré | `src/backend/util/zip.ts` | voir CH-07 (second moteur de A) |
| TECH.csv-ecriture | transversal | Écriture CSV : séparateur, BOM, neutralisation des formules | A | `claude/chantier-a-resilience` | vérifié | `src/core/backup/csv.ts` | `5a22350` ; `tests/integration/audit.test.ts` ; voir CH-05 |
| TECH.texte-vers-valeur | transversal | Conversion d'un texte saisi en valeur de champ (dates, nombres, options) | — | — | non attribué | `parseDocumentValue`, `convertCell` | deux implémentations, voir CH-06 |
| TECH.normalisation-texte | transversal | Comparaison de textes sans accents ni casse | — | — | non attribué | `src/core/domain/text.ts` | copies locales, voir CH-12 |
| CTRL.controle | transversal | Registre, procédure et contrôle automatique des chevauchements | CTRL | `claude/youthful-brown-6f5hvz` | livré sur branche | `scripts/controle/check-overlaps.mjs`, `docs/chantiers/controle/REGISTRE.md` | `tests/unit/controle-chevauchements.test.ts`, `tests/integration/controle-chevauchements.test.ts` |

## Chevauchements connus

Les preuves sont dans `audit-2026-09-27.md`. La colonne « Chemins ou fonctions » sert au contrôle automatique pour
reconnaître un constat déjà connu : chemins et identifiants de fonctions du registre, et, facultativement, codes de
constat en majuscules (`SYMBOLE_DOUBLE`…) qui limitent l'entrée à ces constats. Un constat n'est rattaché à une
entrée que si **tous** ses chemins y figurent. Un constat « accepté » devient une information. Une entrée
`à résoudre` est rappelée comme bloquante pour les parties citées ; une entrée `corrigé sur branche` est rappelée
« à examiner » (la revue confirme la correction sur la fusion à blanc, la coordination intègre puis passe l'entrée à
`résolu`) — mais un signe encore détecté garde sa gravité. Un constat qui réapparaît sur une entrée `résolu` est une
régression.

| Id | Objet | Chemins ou fonctions | Responsables | État | Décision ou action |
|---|---|---|---|---|---|
| CH-01 | Éditeur de formules développé deux fois (B intégré, G concurrent) | `src/core/studio/expression-builder.ts`, `src/renderer/features/studio/FormulaEditor.tsx`, `src/core/studio/expression-editing.ts`, `UC11.saisie-formules`, `AJOUT_DOUBLE`, `AJOUT_VOISIN`, `SYMBOLE_DOUBLE`, `MODIF_CONCURRENTE` | G | corrigé sur branche | Recadrage COORD 23:47 ; G a abandonné sa version (`21dc934`). Lever après intégration de G vérifiée : une seule implémentation, une seule règle `formula_problem` |
| CH-02 | Aides d'édition des sections créées deux fois (`form-layout.ts` COORD et G) | `src/core/studio/form-layout.ts`, `tests/unit/studio-form-layout.test.ts`, `UC08.sections-studio`, `AJOUT_DOUBLE`, `MODIF_CONCURRENTE`, `CONFLIT_FUSION` | G, COORD | corrigé sur branche | Fichier unique sur G (`21dc934`). Reste : `moveFieldToSection` exporté laisse des sections vides refusées par le contrat ; le test intégré le consacre. G corrige à l'intégration |
| CH-03 | Méthodes fournies retirées (`63c344c`) pendant que G bâtissait ses tests dessus | `src/core/methods/builtin/**`, `tests/unit/studio-2.test.ts` | COORD, G | à résoudre | G fusionne `63c344c` et rebâtit 5 tests sur `tests/fixtures/example-methods.ts` ou les exemples applicables (fusion à blanc : 5 échecs) |
| CH-04 | Fichiers de F modifiés par COORD pendant le chantier : conflit de fusion | `tests/e2e/portfolio.spec.ts`, `tests/unit/portfolio.test.ts`, `tests/integration/portfolio.test.ts`, `src/core/portfolio/indicators.ts`, `MODIF_CONCURRENTE`, `ATTRIBUE_MODIFIE_AILLEURS`, `CONFLIT_FUSION` | COORD, F | à résoudre | COORD résout le conflit à l'intégration de F |
| CH-05 | Écriture CSV réimplémentée par H sans neutralisation des formules | `src/core/imports/csv.ts`, `src/core/imports/report.ts`, `src/core/backup/csv.ts`, `TECH.csv-ecriture`, `SYMBOLE_DOUBLE` | A, H | à résoudre | H réutilise `csvCell` de `src/core/backup/csv.ts` (ou la même règle) avec un test, avant intégration |
| CH-06 | Conversion texte → valeur de champ implémentée deux fois, règles divergentes | `src/core/imports/convert.ts`, `src/core/documents/sources.ts`, `TECH.texte-vers-valeur` | D, H | à résoudre | Décision COORD avant d'intégrer `src/core/imports/convert.ts` : désigner la référence (proposée : fonction du noyau bâtie sur les règles de H). Une fois la référence désignée, H peut être intégré ; l'entrée reste ouverte jusqu'au ralliement de D |
| CH-07 | Deux moteurs ZIP (`util/zip.ts` partagé, `stream-zip.ts` de A) | `src/backend/util/zip.ts`, `src/backend/modules/backup/stream-zip.ts`, `TECH.zip` | A, COORD | à résoudre | Décision COORD sur la demande A-7 : promouvoir le moteur en flux ou documenter `util/zip.ts` « petits fichiers » |
| CH-08 | Capacité d'une ressource : deux sources (E par projet, F partagée) ; variantes de noms détectées par F, proposées par E | `src/core/finance/workload.ts`, `src/core/portfolio/workload.ts`, `UC18.capacite-reference` | E, F | à résoudre | Décision F-4 / E-8 / R-03 ; d'ici là, E réutilise `nameKey` et `nameWarnings` de F au lieu d'en écrire d'autres |
| CH-09 | Exemple de configuration « Réunions » : `EXAMPLE_MEETINGS_CONFIG` (C) et `DEFAULT_MEETINGS_CONFIG` utilisé comme exemple (G) | `src/core/meetings/examples.ts`, `src/core/studio/module-blocks.ts` | C, G | à résoudre | Intégrer la reprise de C, puis G branche « Partir de l'exemple » sur `EXAMPLE_MEETINGS_CONFIG` ; pas d'autre source d'exemple |
| CH-10 | Explication « seule la charge restante compte » : corrigée chez E, pas chez F (E-7) | `src/core/portfolio/workload.ts` | F | à résoudre | F reprend la formulation de E à sa prochaine relance |
| CH-11 | Utilitaires d'interface copiés (C → D) et table `ACTION_LABELS` en trois exemplaires | `src/renderer/features/documents/common.ts`, `src/renderer/features/meetings/common.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/meetings/service.ts`, `src/renderer/features/history/JournalPage.tsx`, `src/renderer/features/projects/history-text.ts`, `src/backend/modules/portfolio/service.ts`, `SYMBOLE_DOUBLE`, `SYMBOLE_DOUBLE_ASSEMBLAGE` | C, D, A, F, COORD | accepté | Dette consignée (demande F-2) ; rangement dans un emplacement partagé par COORD ; aucune nouvelle copie |
| CH-12 | Normalisation de texte (accents, casse) copiée dans sept fichiers | `src/core/domain/text.ts`, `src/core/documents/sources.ts`, `src/core/meetings/similarity.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/portfolio/service.ts`, `TECH.normalisation-texte`, `SYMBOLE_DOUBLE`, `SYMBOLE_DOUBLE_ASSEMBLAGE` | COORD, C, D, F, H | accepté | Dette consignée ; fonction partagée à créer par COORD, aucune nouvelle copie |
| CH-13 | `package.json` et `package-lock.json` : attribution conditionnelle (A, D) | `package.json`, `package-lock.json`, `ATTRIBUTION_DOUBLE` | A, D | accepté | Ajout d'une dépendance seulement après revue de licence, un chantier à la fois, annoncé à COORD |
| CH-14 | Présentation de l'impact documentaire faite deux fois (migration COORD, publication G) | `src/renderer/features/projects/MigrationPanel.tsx`, `src/renderer/features/studio/DraftEditor.tsx` | COORD, G | accepté | Logique unique (`documents.checkMethodVersion`, D) ; composant d'affichage commun possible depuis `features/projects` |
| CH-15 | Libellés des natures de section de compte rendu recopiés dans le Studio | `src/renderer/features/studio/ModulesEditor.tsx`, `src/core/meetings/config.ts` | C, G | accepté | Dette consignée (demande G-3) : libellés à déplacer dans `src/core/meetings` |
| CH-16 | Homonymie sans doublon : `STATUS_LABELS` (statuts de lignes d'import, H) et `STATUS_LABELS` (statuts de méthode, Studio) | `src/renderer/features/imports/ImportWizard.tsx`, `src/renderer/features/studio/labels.ts`, `SYMBOLE_DOUBLE` | G, H | accepté | Revue du 2026-09-27 : tables de sens différents, aucune action |
| CH-17 | Table `OUTCOME_LABELS` recopiée par H entre sa logique et son interface | `src/core/imports/report.ts`, `src/renderer/features/imports/BatchReport.tsx`, `SYMBOLE_DOUBLE` | H | accepté | Dette interne à H : l'interface peut importer la table de `src/core/imports` (noyau → interface autorisé) |
| CH-18 | Fichiers de chantiers modifiés par COORD pendant les chantiers (adaptations d'intégration) | `src/backend/modules/backup/audit.ts`, `src/renderer/features/history/JournalPage.tsx`, `src/core/documents/recommended.ts`, `tests/e2e/risks.spec.ts`, `ATTRIBUE_MODIFIE_AILLEURS` | A, D, E, COORD | accepté | Adaptations légitimes, mais à annoncer dans le journal de la fiche du chantier concerné (procédure, règle P-6) ; F : voir CH-04 |
| CH-19 | Validation des éléments importés : règle 5 de `CONTRACTS.md` (passage par `proposals.create`) contre « aperçu confirmé » (fiche et code de H) | `src/backend/modules/imports/service.ts`, `src/backend/modules/core/proposals.ts`, `UC06.lots-provenance`, `UC33.propositions-noyau` | COORD, H | à résoudre | Décision H-5 avant l'intégration de H : amender la règle 5 ou router certains types (décisions) par les propositions |
| CH-20 | Même retrait, côté H : tests et e2e bâtis sur « Méthode simple (1.5.0) » | `tests/integration/imports.test.ts`, `tests/unit/imports.test.ts`, `tests/e2e/imports.spec.ts` | COORD, H | corrigé sur branche | H a fusionné `63c344c` et utilise `tests/fixtures/example-methods.ts` (`ab510bf`) ; fusion à blanc conforme (330 tests) ; e2e à rejouer à l'intégration |
