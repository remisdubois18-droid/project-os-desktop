> **Version 2 (2026-11-04), après les réponses du propriétaire (D-139, qui priment sur tout) et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.

# Architecture du Studio de méthodes : état réel

- **Base.** `ab4c4d64` (branche `claude/scr-integration`), relue à `ec73877` ; constats de code à `e70d7d68` (le diff `e70d7d68..ec73877` ne touche que `docs/`) ; entre `ab4c4d64` et `e70d7d68`, seuls des fichiers de CORR-T12-REPRISE (D-138) ont changé, aucun cité ici [V exécuté, `git diff --name-only`].
- **Statut.** Canonique (mission §52), premier texte, sans brouillon v0 ; SM-01 (ex SM-00a) le range dans `docs/studio/`.
- **Repères.** `ARB-I-xx`, `ARB-E-xx`, `ARB-R-xx` : repères de `docs/studio/phase0/ARBITRAGE.md`. « R-xx » seul : réponse du propriétaire du registre.
- **Légende.** **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert. Un titre marqué [V] vaut pour toute la section.

## 1. Objet et règle de mise à jour

- Le code tel qu'il est, avec fichier:ligne : rien de projeté. Cible : `STUDIO_TARGET_ARCHITECTURE.md` ; avancement : `STUDIO_DEVELOPMENT_STATUS.md` (STATUS). Les constats et leurs lots : `STUDIO_CURRENT_STATE.md`.
- [P] Chaque lot SM-xx réécrit pendant le lot la section qu'il change et ajoute une ligne au §9 ; ORCH tient STATUS à l'intégration. Une phrase qui ne correspond plus au code est un défaut du lot.
- Mots : « étape (phase) », « point de validation (jalon) ». L'écran dit « Phase », « Jalon », et « Étapes » pour les états d'une carte ; [D] D-139 (Q-MOT) : « Statut » pour la carte, « État » pour la colonne des versions, pas encore appliqué.

## 2. Couches réelles et flux d'une méthode [V]

| Couche | Fichiers | Rôle |
|---|---|---|
| Processus | `src/main/main.ts:343` (le dorsal tourne dans le processus principal), `:426` (IPC `pos:invoke`) ; `src/preload/preload.ts:26` | L'interface n'appelle que `window.projectOs`. |
| API | `src/backend/api/dispatcher.ts` ; contrats `src/core/contracts/api/core.ts:210-243`, `api/studio.ts` | Paramètres validés par zod, droits (`src/core/access/catalog.ts:183-192`, `:273-275`), puis gestionnaires (`backend/modules/core/handlers.ts:195-210`). |
| Contrat | `src/core/contracts/method.ts` (576 lignes) | Forme de la définition (§3). |
| Moteur pur | `src/core/domain/` : `method-validation`, `method-model`, `conditions`, `workflow`, `item-decisions`, `rules`, `expressions`, `phases`, `migration`, `canonical` | Interprète la définition, sans écrire. |
| Noyau du Studio | `src/core/studio/` (16 fichiers, 3 981 lignes) : `editing`, `guided`, `simulation`, `sandbox`, `trial`, `pack`, `library`, `module-blocks`, `milestone-editing`, `condition-builder`… | Fonctions pures de l'éditeur. |
| Données fournies | `src/core/methods/builtin/` (11 versions de 4 clés) et `library/` (8 versions `pret.*`) : 24 fichiers, 6 798 lignes | Les 19 méthodes fournies, en littéraux TypeScript. |
| Service | `src/backend/modules/core/` : `methods`, `projects`, `phases`, `project-migration`, `migrations` ; `modules/studio/` (packs ; aucune migration, `index.ts:12`) | Écrit en base. |
| Interface | `src/renderer/features/studio/` : 29 fichiers, dont 27 TS/TSX (7 796 lignes) et 2 CSS [V exécuté, `git ls-files`] ; rubrique « Méthodes » (`index.tsx:10`) | §6. |

Flux d'une méthode, du Studio au projet :
1. Créer : `CreateDialogs.tsx:67-68` ou l'assistant (`guided-flow.ts:224-240`) appellent `methods.createDraft` (`methods.ts:226-293`) : une ligne `draft`.
2. Modifier : `DraftEditor.tsx:353` appelle `methods.updateDraft` (`methods.ts:295-330`).
3. Contrôler : `methods.validate` (`:194-197`) et `simulateMethod`, calculé dans l'écran (`DraftEditor.tsx:54`).
4. Publier : `DraftEditor.tsx:426` appelle `methods.publish` (`methods.ts:418-451`).
5. Créer un projet : `projects.create` (`projects.ts:276-339`), puis les éléments de départ, appel par appel, depuis l'écran (`NewProjectWizard.tsx:137-155`).
6. Exécuter : le service lit la définition de la version épinglée (`methodOf`, `projects.ts:185-187`), que le moteur interprète.
7. Changer de version : `projects.migrationPlan`, `migrate`, `revertMigration` (`handlers.ts:218-221`).

## 3. Contrat de méthode v1 [V]

- Format `project-os/method`, `METHOD_FORMAT_VERSION = 1` (`method.ts:17-18`), exigé comme littéral (`:488`). La règle d'évolution n'est qu'un commentaire (`:9-11`) : aucune migration de définition n'existe.
- `MethodDefinitionSchema` (`:486-515`), strict : `format`, `formatVersion`, `key`, `version` (MAJEUR.MINEUR.CORRECTIF), `name`, `description`, `projectFields`, `projectForm`, `objectTypes`, `workflows`, `phases`, `projectRoles`, `views`, `dashboard`, `closure`, `modules`. Auteur, dates, état, origine et filiation sont des colonnes (§4).
- Étape (`PhaseSchema`, `:394-410`) : clé, libellé, description, `deliverableTypes` (affichage, `:399`), `exit`, `suggestedDurationDays` en jours du calendrier (`:403-407`), `ownerRole`. Point de validation (`MilestoneSchema`, `:383-390`) : `label`, `checks`, `derogable` (tout le point), `deciderRole` (information) ; un par étape, plus `closure`, et un seul niveau (tout prérequis bloque) : [D] D-139 (Q-VALIDATIONS) en veut deux, pas encore construits.
- Prérequis (`:350-367`) : `all_items`, `min_items` ou `project`, avec un message, sans gravité. Conditions (`:94-104`, schéma `:146`) : `all`, `any`, `not`, `filled`, comparaisons, `in`, `linked`.
- Listes fermées : 10 types de champ (`:41-52`), 4 catégories d'état (`:214`), 9 traits (`:266-276`), 4 genres de vue (`:415`), 3 statuts de version (`:573`). `RESERVED_FIELD_KEYS` (`:34`) n'a ni `category` ni `constructor`.
- Bornes : 10 Mio de JSON par définition (`METHOD_DEFINITION_MAX_BYTES`, `contracts/api/common.ts:48`), à l'API (`methods.validate`, `updateDraft`, `importDefinition` : `api/core.ts:49`, `:212`, `:230`, `:243`) et dans un fichier du projet, sinon « hostile » (`domain/project-file.ts:120`) ; 5 Mio par pack (§7) ; libellé de 120 signes (`:37`), 30 encarts (`:480`), 50 éléments de départ (`:564`). Aucun nombre maximal sur les tableaux principaux ; aucune profondeur maximale des conditions.
- `modules` est libre (`:514`) : chaque module contrôle son bloc (`validateMethodBlock`, `backend/modules/types.ts:749` ; `moduleBlockIssues`, `methods.ts:205-219`) ; le bloc d'un module absent ne l'est pas.
- Juge : `validateMethodDefinition` (`domain/method-validation.ts:34-46`), zod puis contrôle croisé. `updateDraft` n'emploie que zod (`methods.ts:299`) : un brouillon s'enregistre malgré le contrôle croisé.
- Hors de `method-validation.ts`, 12 fichiers lisent ou écrivent le format v1, en 19 appels [V exécuté, grep `validateMethodDefinition|METHOD_FORMAT_VERSION|MethodDefinitionSchema`, 19 lignes relues]. Sous `src/backend/modules/` : `core/methods.ts:55`, `:140`, `:195`, `:299†`, `:350`, `:422` ; `core/projects.ts:61†` ; `projectfile/verify.ts:344` ; `studio/packs.ts:187` ; `extensions/service.ts:2280`. Sous `src/core/` : `studio/pack.ts:114` ; `studio/guided.ts:636` ; `packs/insert.ts:28` ; `packs/format.ts:142`, `:164`, `:170` ; `risks/config.ts:114†` ; `finance/config.ts:132†` ; `extensions/manifest.ts:55` († zod seul).

## 4. Stockage et versions [V]

- `method_versions` (`core/migrations.ts:22-36`) : clé (`method_key`, `version`), `status` (draft, published, deprecated, `:25`), `origin` (builtin, user, imported, `:26`), `definition`, `checksum`, `created_*`, `published_*` ; `deprecated_at`, `deprecated_by`, `deprecation_reason` (core.0005, `:244-246`) ; `derived_from_key` (core.0011, `:332-375`).
- Projet : `method_key`, `method_version`, clé étrangère (`:62-71`) ; `current_phase`, `items.phase`, `project_phases`, `milestone_decisions` (core.0003, `:178-212`) ; `planned_end` (core.0006, `:254`) ; `project_migrations` (core.0002).
- `method_versions_immutable` (`:39-48`, refait `:360-372`) interdit hors brouillon de changer définition, empreinte, clé, version ou filiation, ou de revenir en brouillon. Il ne protège ni nom, ni description, ni origine, ni auteurs et dates ; aucun code ne les change. `deprecate` et `reinstate` écrivent l'état et `deprecated_*` (`methods.ts:461`, `:485`). Effacer une version publiée est interdit (`:50-55`).
- Empreinte : SHA-256 du JSON canonique (`backend/util/hash.ts:9-11`, `domain/canonical.ts:2`). `parseDefinition` (`methods.ts:119-133`) : `JSON.parse` sans schéma ; hors brouillon, empreinte vérifiée à la première lecture, puis cache de session (`:69`, `workspace/session.ts:464-465`).
- États : brouillon ; publiée (`publish`, `:418-451`, revalide, blocs de modules compris) ; dépréciée (`deprecate`, `:453-478`, motif obligatoire, `api/core.ts:236`) ; republiée (`reinstate`, `:480-499`). Écran : « Déprécier… », « Remettre en service » (`StudioPage.tsx:67-68`), « mettre de côté » (`mots-methodes.ts:14`) ; pas d'« Archivée ».
- Abandon d'un brouillon : `DELETE` réel (`methods.ts:332-339`) ; reste l'événement `draft_deleted`. Appels : `StudioPage.tsx:186`, `DraftEditor.tsx:472` ; nettoyage après échec : `guided-flow.ts:238`, `DraftEditor.tsx:412`.
- Numérotation : mineure suivante sur toutes les lignes de la clé, brouillons compris (`methods.ts:247-248`) ; version prise refusée (`:262-264`) ; publication au-dessus de la dernière diffusée (`:436-439`). Filiation : clé du parent direct (`:266-269`, `ancestorsOf` `:94-104`) ; la version copiée n'est qu'au Journal (`:289`). `projectCount` compte tous les projets, corbeille comprise (`:49`).
- Méthodes fournies installées à l'ouverture (`workspace/manager.ts:129`, `methods.ts:136-162`), jamais remplacées, empreintes épinglées (`tests/unit/builtin-frozen.test.ts`, `stu-bibliotheque.test.ts`). Bibliothèque sur demande (`LibraryDialog.tsx:136`, `assertLibraryDefinition`, `methods.ts:406-416`) : 8 `pret.*` en 1.0.0 (`library/index.ts:21`, `:30-39`), aucune ne nomme d'édition ; AgilePM, SAFe, MSP et MoP n'existent pas (clés et noms : `STUDIO_CURRENT_STATE.md` §3).

## 5. Moteur [V]

- Conditions : interpréteur fermé, un `switch` sans `eval` (`domain/conditions.ts:172-238`). `valueOf` (`:124-129`) traite les pseudo-champs `title`, `state` et `category`, et lit aussi les clés héritées (`subject.fields[field]`).
- Cartes : `checkTransition`, `transitionOptions` (`domain/workflow.ts:37`, `:89`) ; `decideCreation`, `decideTransition` (`domain/item-decisions.ts:56`, `:99`), partagés par le service et l'essai. Contrôles de cohérence : `evaluateRules` (`domain/rules.ts:11`). Formules : `domain/expressions.ts:20`, `:153`.
- Étapes (`backend/modules/core/phases.ts`) : `initialize` (`:81-92`) rend la première active. `sync` (`:99-115`) ajoute « à venir » les lignes manquantes et réaligne les positions. `overview` (`:138`) et `closureOverview` (`:398`) l'appellent : une lecture écrit dans `project_phases`, table répliquée. Le portefeuille aussi : si les lignes d'un projet dérivent de sa méthode, il appelle `phases.overview` (`portfolio/service.ts:464-467`, `:493`).
- Décision (`decide`, `:328-392`) : seul le point de l'étape courante se décide (`:344`). Prérequis évalués par `evaluateMilestone` (`domain/phases.ts:71`), puis `validateDecision` (`:310-326`). Quatre issues (CHECK, `core/migrations.ts:199`) ; une décision n'est ni modifiable ni effaçable (`:209-212`). Hors refus, l'étape suivante est `def.phases[index + 1]`, mise « active » sans regarder son statut (`:358-361`). Le décideur attendu n'est qu'une information (`:352-356`). Seul l'onglet des étapes appelle `phases.decide` (`PhasesTab.tsx:448`).
- Prérequis (`domain/phases.ts:37-69`) : `all_items` est vrai sans aucun élément ; ses textes (`:48`, `:60`) comptent tous les éléments.
- Clôture : `closureOverview` (`:395-410`) calcule `phasesComplete` (`:400`), `canClose` (`:406`) et `derogable = def.closure?.derogable ?? false` (`:407`). `close` (`:412-460`) exige le bilan (`:424`) et toutes les étapes passées, sauf exception justifiée si la clôture la permet (`:425-426`). `closure.deciderRole` est validé mais jamais lu : seul `phase.exit?.deciderRole` l'est (`:168`, `:353`).
- Dates : `suggestMilestoneDates` (`domain/phases.ts:106`) propose début + n jours du calendrier, le jour de début non compté (`addDays`, `:121`).
- Changement de version. `plan` (`project-migration.ts:73-98`) refuse une cible brouillon ou dépréciée (`:78-82`) ; la cible est la même clé ou une copie qui en descend (`:59-71`). `planMethodMigration` (`domain/migration.ts:98-201`) compare types, champs, usages, états, valeurs perdues, et l'existence de l'étape courante (`:134-136`). Il ne reçoit que `currentPhase` (`:107`), jamais les lignes d'étapes : les impasses P1, R1 et R2 (sondes de la Phase 0) lui échappent.
- `migrate` (`:100-223`) garde l'étape courante (`:175`) ; les étapes neuves arrivent « à venir » par `sync`. Il range un instantané du projet dans `project_migrations` (`:132-139`, `:209-216`), pas une copie de sécurité de l'espace : la sauvegarde automatique ne précède que les migrations de la base (`beforeMigrate`, `backup/index.ts:108`, `:278`).
- Retour arrière : `revert` (`:260-339`), permis si aucun événement n'a suivi (`:231-235`). L'instantané des étapes omet `planned_end` (`:33-39`, `:135-138`), et les lignes sont refaites par DELETE puis INSERT (`:308-320`) : c'est M1.
- Aucune règle propre à une organisation ; les seuls marqueurs sont des commentaires (`builtin/phases-1.0.0.ts:4`, `phases-1.3.0.ts:7`) [V exécuté, grep].
- Portefeuille (UC-21), seul niveau au-dessus du projet : tous les projets de l'espace, sans regroupement (`modules/portfolio/index.ts:1-25`) ; `Project` sans parent, groupe ni programme (`contracts/entities.ts:121-147`) ; `portfolio.overview(today, includeClosed)` (`contracts/api/portfolio.ts:315`) ; une table (`portfolio/migrations.ts:6-19`) ; dépendances entre objets (`core/portfolio/dependencies.ts:15`, `:123`) ; une méthode décrit un projet (détail : `STUDIO_CURRENT_STATE.md` §3).
- Essais : `tests/integration/phases.test.ts`, `project-migration.test.ts`, `methods.test.ts` ; `tests/unit/conditions-linked.test.ts`.

## 6. Studio [V]

- Catalogue (`StudioPage.tsx`, 361 lignes) : tableau (`:280-355`) à colonnes Méthode, Version, Statut, Origine, Projets (`:284-288`) ; boutons de création et d'ajout (`:265-272`). Page d'une version (`VersionPage`, `:30-79`, et `MethodViewer.tsx`) : « Retour au catalogue », Copier, Nouvelle version (méthodes de l'espace seulement, `:65`), Exporter…, Déprécier…, Remettre en service (`:61-68`). Création : clé `user.<nom>` (`CreateDialogs.tsx:17-22`), mineure suivante proposée (`:45`).
- Éditeur (`DraftEditor.tsx`, 715 lignes), 9 onglets (`:40-50`) : Général, Champs du projet, Types d’éléments, Étapes (états des cartes, `mots-methodes.ts:54`), Vues, Tableau de bord, Phases, Modules, Simulation.
  - Phases : `ViewsPhasesEditor.tsx`, liste `<ol>` (`:281`), clé tirée du libellé (`:270`, `core/studio/editing.ts:24-31`), « Monter », « Descendre » (`:367`), « Retirer » sans confirmation (`:373`). Points : `MilestoneEditor.tsx` ; conditions : `ConditionsEditor.tsx` ; blocs de modules : `ModulesEditor.tsx`, `core/studio/module-blocks.ts` ; départ : `StarterItemsEditor.tsx`.
  - Enregistrement avec `baseChecksum` (`:353`) ; en conflit, copie dans un nouveau brouillon (`:402-416`). Brouillon modifié : la navigation interne demande confirmation (`:259-269`) ; fermer la fenêtre, non (`main.ts:280` n'écoute que `closed` ; ni `close` ni `beforeunload` [V exécuté, grep]).
  - Publication : `PublishDialog` (`:123-217`), bouton « Publier définitivement la version ‹v› » (`:166`), case « J’ai pris connaissance… » s'il y a des alertes (`:203`).
- Problèmes : validation (`:285`) et simulation (`:54`), liées à l'élément (`paths.ts`). Les 13 contrôles de simulation (`core/studio/simulation.ts:39-53`) sont `warning` ou `info` (`:57`) : ils ne bloquent jamais.
- Assistant (`CreateMethodWizard.tsx`, `guided-flow.ts:36`, 7 pages) : `phases: []` (`core/studio/guided.ts:644`) ; crée puis remplit le brouillon, l'efface si l'écriture échoue (`guided-flow.ts:224-240`) ; ne publie jamais.
- Essai (`TrialPanel.tsx`, `core/studio/trial.ts`) : en mémoire ; ni étapes, ni points, ni modules, ni droits (`trial.ts:11-13`) ; parité : `e-methode-essai-parite.test.ts`.
- Droits : le noyau applique le catalogue. Six emplacements lisent le droit [V exécuté, grep `isAllowed(`] : `StudioPage.tsx:137`, `:138`, `:143`, `DraftEditor.tsx:255`, `PackDialogs.tsx:171`, `LibraryDialog.tsx:112`. Les autres boutons, dont Publier, Déprécier et Exporter… (`StudioPage.tsx:66`), sont montrés à tous ; le noyau refuse (l'export est une lecture, `catalog.ts:273`).
- Essais : 15 e2e (`studio`, `studio-2`, `studio-garde-sortie`, `e-methode-assistant`, `e-methode-essai`, `method-deprecation`, `migration`, `packs`, 7 `stu-*`) [V exécuté, ls] ; 9 autres ouvrent l'éditeur (relevé de la Phase 0) ; `studio-simulation.test.ts`, `tests/integration/studio.test.ts`. Quatre essais unit-web lisent le source des écrans (`?raw`) : `e-methode-publication.test.ts` (bouton `:97`, appels à `deleteDraft` `:91-92`), `e-methode-assistant.test.ts`, `e-methode-essai-ecran.test.ts`, `e-methode-mots.test.ts` (`:17-25` : tous les fichiers de `features/studio` et `core/studio`) [V exécuté, grep].

## 7. Import et export, fichier du projet, réplication [V]

- Pack `project-os/method-pack` v1 (`core/studio/pack.ts:22-36`) : 5 Mio (`:25`), `dependencies` vide (`:56`), la définition seule, avec le nom de la personne qui exporte (`author`, `:52` ; `studio/packs.ts:46`, vide avec « Exporter sans mon nom »). `parsePack` (`:76-119`) : format plus récent refusé (`:87-91`), empreinte relue (`:102`), dépendances refusées (`:108`), validation (`:114`).
- Export (`modules/studio/packs.ts:24-71`) : version publiée (`:30-32`), hors de l'espace (`:35`), écriture atomique (`:52-60`) ; le Journal garde le chemin (`:65-67`). `studio.exportPack` est une lecture (`catalog.ts:273`).
- Import : aperçu (`readPack`, `:132-164`), clé de remplacement (`importPack`, `:166-190`), puis `methods.importDefinition` (`methods.ts:348-397`) : même empreinte, rien d'écrit ; autre contenu, CONFLICT ; bloc de module invalide signalé, jamais refusé (`:385-386`) ; [D] D-139 (Q-RELAIS) : reprise avec avertissement, pas encore en place. Sans le droit `methods.importDefinition`, l'écran passe par `studio.importPack`, droit distinct réservé à l'administrateur (`catalog.ts:275`) : « sur ce poste seulement, sans être partagée avec l’équipe » (`PackDialogs.tsx:204-208`, `:265-269`).
- Fichier du projet, format 2 (`contracts/project-file.ts:18`) : la définition (`:221-222`, `projectfile/service.ts:267`) et, en en-tête, les migrations de l'espace d'origine (`service.ts:272`, `:297`). Format plus récent : `too_new` (`domain/project-file.ts:83` ; texte `contracts/project-file.ts:89`).
- Réception (`projectfile/verify.ts`) : `checkCompatibility` (`:89-100`, appelé en `:343`) compare les migrations (`migrationSides`, `domain/project-file.ts:195-201`) et refuse dès qu'un côté en a une que l'autre n'a pas (texte : `STUDIO_CURRENT_STATE.md` §4) ; ensuite seulement, `validateMethodDefinition` juge la définition, sinon « hostile » (`:344-345`). `methodBlocker` (`:298-318`) lie `builtin.` et `pret.` à la version du logiciel et refuse une version ici en brouillon (`:315`). `take.ts:176` et `apply.ts:74` appellent `importDefinition`. « Hostile » aussi : colonne `*_id` non UUID (`:55`, `:192`), référence absente (`:204`).
- Réplication : `method_versions` (portée espace), `project_phases`, `milestone_decisions`, `project_migrations` (`core/index.ts:15-31`, `:42`). Convergence par rejeu ; au rejeu d'`updateDraft`, la dernière écriture gagne (`methods.ts:310-312`).

## 8. Défauts et limites connus

Dette, défauts et sécurité (M1, P1, R1, R2, réouverture, P3, profondeur, D-60 (14), lecture qui écrit, STU-5 b, `npm audit`…) : `STUDIO_CURRENT_STATE.md` §7 et §8, avec leurs lots ; leur place dans le code : §5 et §7 ci-dessus. Cible : `STUDIO_TARGET_ARCHITECTURE.md` ; STATUS (« Problèmes connus »).

## 9. Journal des modifications par lot

| Lot | Date | Tête | Sections réécrites | Preuve |
|---|---|---|---|---|
| — | 2026-11-03 | `ab4c4d64`, relue à `ec73877` | Aucune : premier état, aucun lot SM intégré. | Ce document |
| SM-01 | 2026-11-04 | `ec73877` | En-tête, §1, §3 à §8 (D-139, portefeuille, `pret.*`, quatre essais `?raw`) | `COHERENCE_V2.md` |
