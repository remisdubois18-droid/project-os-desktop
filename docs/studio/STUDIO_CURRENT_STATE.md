> **Version 2 (2026-11-04), après les réponses du propriétaire (D-139, qui priment sur tout) et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.

# État actuel du Studio de méthodes (Phase 0, étape B)

- **Base.** Branche `claude/scr-integration`. État relevé à `ab4c4d64` (2026-11-03), relu à `ec73877` (tête de `origin/claude/scr-integration` au 2026-11-04) ; constats de code à `e70d7d68` : le diff `e70d7d68..ec73877` ne touche que `docs/`. Entre `ab4c4d64` et `e70d7d68` n'ont changé que quatre fichiers `src/` des Règles automatiques du Kanban et deux essais (CORR-T12-REPRISE, D-138), aucun cité ici [V exécuté, `git diff --name-only`]. Les nombres valent à `ab4c4d64` sauf mention. Les numéros de ligne de `DECISIONS.md` et du registre valent à `ec73877` (D-139 = `:147`).
- **Statut.** Canonique. Remplace le brouillon v0 (`docs/studio/brouillons-phase0/STUDIO_CURRENT_STATE.md`). Répond à la mission, §6.1 à §6.3 et §59 B. Document d'état : n'y figure que ce qui existe ; la cible est dans `STUDIO_TARGET_ARCHITECTURE.md`.
- **Repères.** Lots SM-01 à SM-38 du plan, avec l'ancien numéro à la première mention (« ex … »). `ARB-I-xx` (décisions), `ARB-E-xx` (éléments, preuves), `ARB-R-xx` (réponses, règles d'ORCH) : repères de `docs/studio/phase0/ARBITRAGE.md`. « R-xx » seul : réponse du propriétaire du registre (par exemple R-11, tranchée par D-18).

**Légende.** **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert.

## 1. Résumé

1. [V] Le dépôt contient l'application entière : environ 225 000 lignes TS/TSX (Electron, React, SQLite). La phrase « sans code applicatif initial » de `CLAUDE.md` est historique.
2. [V] « Une méthode est une donnée » est déjà largement vrai. La définition JSON est validée par zod (`method.ts:486-515`). Une version publiée est immuable (déclencheurs SQL, empreinte SHA-256). Chaque projet garde sa version ; le changement de version est volontaire, avec retour arrière. Le moteur et les méthodes fournies ne contiennent aucune règle propre à une organisation.
3. [V] Le Studio existe (rubrique « Méthodes ») : catalogue en tableau, Copier, Nouvelle version, assistant « Créer ma méthode », éditeur en 9 onglets, jalons et prérequis, simulation, « Essayer ma méthode », packs, 8 méthodes prêtes à l'emploi ajoutées sur demande. 19 méthodes fournies : 11 versions `builtin.*` et 8 `pret.*`. Des dix méthodes de référence demandées (D-139), 6 existent en 1.0.0 sans édition dans leur nom, 4 sont absentes (§3).
4. [V] Il manque : la frise et le panneau d'étape, le document nommé, la réunion attendue, la criticité du projet, les règles « Si… alors… devient obligatoire », l'essai des étapes, la comparaison de scénarios, l'état « Archivée », la note de version, et les différences par étape et par point avant un changement de version.
5. [V] Les étapes (« phases » dans le code) sont strictement linéaires. Chacune a au plus un jalon de sortie, plus la clôture du projet. Tous les prérequis bloquent : un seul niveau (D-139 en veut deux, §14). L'exception justifiée vaut pour le jalon entier.
6. [V exécuté à `ab4c4d64`] Défauts bloquants : le retour arrière perd la date prévue (M1) ; trois impasses de clôture après un changement de version (P1, R1, R2) ; un prérequis impossible passe la validation (P3) ; aucune borne de profondeur. [V lu] Une étape validée peut être rouverte (`core/phases.ts:358-361`).
7. [V lu] Défauts importants : les textes des contrôles comptent des éléments qu'un compte à lecture partielle ne lit pas (écart à D-60 (14)) ; « Utilisée par N projets » compte la corbeille ; une lecture écrit dans une table répliquée, portefeuille compris ; les modèles documentaires ne servent plus après le passage vers une copie (STU-5 b) ; un brouillon abandonné est effacé ; un import accepte des blocs de modules invalides.
8. [V] Collisions de vocabulaire (ARB-I-20) : Avancement, Statut, Terminé et fourni, Restaurer, Règle, Étape, Clôture, Modèle, Pack, Criticité, Jalon, Simulation. La plus lourde : l'écran appelle « Étapes » les états d'une carte (`mots-methodes.ts:54`), alors que la mission réserve « Étape » aux grandes étapes ; [D] D-139 (Q-MOT) : « Statut » pour la carte, « État » pour la colonne des versions, pas encore appliqué. Le mot « étape » figure dans 158 fichiers de `src` et 411 d'essais. « dérogation » n'est affiché qu'une fois (`remote-history.tsx:139`) [V exécuté, grep].
9. [V] Contraintes fortes : `method.ts` a un seul responsable (COORD) ; le schéma v1 strict est appelé dans 12 fichiers (19 appels) en plus de `method-validation.ts` (ARB-I-14) ; les empreintes des 19 méthodes fournies sont épinglées ; `method_versions` et `project_phases` sont répliquées ; le fichier du projet embarque la définition et il est refusé entre deux postes qui n'ont pas les mêmes migrations ; F3D, actif, tient plusieurs fichiers du moteur.
10. [D] Les 8 questions de la Phase 0 sont répondues (D-139, 2026-11-04) : §14. [O] Reste à poser au propriétaire : la version installée sur son PC (ARB-E-05). `npm audit` relancé : 29 failles, 4 hautes, aucune critique (ARB-E-03). Le plan compte 37 lots, 783 à 1 329 $ [H] (SM-28 et SM-38 conditionnels) ; SM-01 à SM-08 et deux chantiers hors Studio : 99 à 183 $ [H] (ARB-R-26).

## 2. Architecture actuelle (§6.1)

| Rubrique | Constat [V] | Où |
|---|---|---|
| Technologies | Version 0.9.0, licence UNLICENSED. Electron 44.7.0 épinglé. React 19.3, TypeScript 7.0.2, Vite 8.3.1, esbuild 0.28.2, zod 4.6.5 installé, vitest 5.0.2, Playwright 1.63, electron-builder 26.15.3. Toutes les bibliothèques sont en devDependencies, sauf pdfjs-dist (`dependencies`). SQLite par `node:sqlite`, sans module natif. L'interface admet react et react-dom, plus lucide-react (`icons.tsx`) et pdfjs-dist (visionneuse) à des endroits fixés. Aucune bibliothèque de frise, de glisser-déposer, de graphe ni de moteur de règles. | `package.json:4`, `:9`, `:40`, `:63-65` ; `db/sqlite.ts:6` ; `scripts/dependency-scopes.mjs:3-25` |
| Structure | `src/backend` 263 fichiers et 85 426 lignes ; `renderer` 469 et 75 046 ; `core` 338 et 61 966 ; `main` 15 et 2 527 ; `preload` 2 et 41. Studio : `renderer/features/studio` 27 fichiers TS/TSX (29 avec deux feuilles CSS) et 7 796 lignes ; `core/studio` 16 et 3 981 ; `core/methods` (données seulement) 24 et 6 798 ; `backend/modules/studio` (packs) 2 et 209. Le moteur est dans `src/core/domain/` : workflow, conditions, phases, expressions, rules, method-model, method-validation, migration. | `git ls-files` + `wc -l` |
| Composants | Instance unique. Rendu isolé (`contextIsolation`, `sandbox`). IPC réservé à la fenêtre principale. Le dorsal tourne dans le processus principal : une validation lourde bloque toutes les fenêtres. Seul `window.projectOs` est exposé. 30 modules ; contrat `BackendModule`, dont `validateMethodBlock`. | `main.ts:290`, `:115-117`, `:426-433`, `:343` ; `preload.ts:26` ; `registry.ts:36-67` ; `types.ts:726-814`, `:749` |
| Persistance | Un espace = un fichier `workspace.sqlite` (`foreign_keys`, `synchronous FULL`, `secure_delete`). `quick_check` à l'ouverture. 104 migrations dans 25 modules, une transaction chacune ; une migration inconnue donne `WORKSPACE_TOO_NEW`. Le module `studio` n'a aucune migration. | `sqlite.ts:62-71` ; `workspace/manager.ts:258` ; `db/migrations.ts:37-44` ; `modules/studio/index.ts:12` |
| Modèle de données | `method_versions` : clé (`method_key`, `version`), `status`, `origin`, `definition`, `checksum`, auteurs, dates, `derived_from_key` ; répliquée. `projects.method_key` + `method_version`, avec clé étrangère. `project_phases`, avec `planned_end`, répliquée. `milestone_decisions` et `events` en ajout seul. `document_templates` liée à `method_key` + `type_key`, sans version. | `core/migrations.ts:22-36`, `:62-71`, `:254` ; `core/index.ts:18`, `:25` ; `documents/migrations.ts:11-24` |
| Fichiers | `project-os-workspace.json`, `workspace.sqlite`, `files/` avec magasin adressé par SHA-256, verrou. Le Studio n'écrit rien dans l'espace ; un pack va vers un chemin choisi. | `workspace/layout.ts:1-33` ; `studio/packs.ts:34-35`, `:52-60` |
| Moteur de méthodes | Format `project-os/method`, `formatVersion` littéral 1. Listes fermées : 10 types de champ, 4 catégories d'état, 9 traits, 4 genres de vue, 3 genres de prérequis. Conditions évaluées par un `switch` fermé, sans `eval`. Méthodes `builtin.simple` (5 versions), `builtin.phases` (2), `builtin.blank` (2), `builtin.board` (2), installées à l'ouverture ; 8 `pret.*` jamais installées d'office. | `method.ts:17-18`, `:41-52`, `:214`, `:266-276`, `:350-367` ; `conditions.ts:172-238` ; `core/methods.ts:135-163` ; `library/index.ts:30-39` |
| Documents | Module `documents` : 23 fichiers, 51 méthodes d'API. DOCX, ODT, RTF, XLSX, PPTX… ; versions immuables, aperçu, export PDF. Un modèle est lié à la clé de méthode et au type. | `documents/service.ts:801-819` |
| Sécurité | Coffre. Une capacité par méthode d'API. Studio : lecture pour tous, brouillons pour le responsable, publication, dépréciation et import pour l'administrateur ; créer un projet est permis à tout compte actif. Fichier du projet signé Ed25519. Une erreur inattendue devient `INTERNAL`, sans arrêt. | `app/vault.ts:1-25` ; `catalog.ts:1-8`, `:183-192`, `:198`, `:275` ; `api/dispatcher.ts:373-378` |
| Versions | Déclencheurs `method_versions_immutable` et `no_delete_published`. Empreinte vérifiée à la première lecture dans la session, puis mise en cache. Empreintes des méthodes fournies épinglées. Migrations SQL figées par un essai, sauf trois (§7). | `core/migrations.ts:39-55`, `:361-373` ; `core/methods.ts:119-133` ; `builtin-frozen.test.ts` ; `migrations-frozen.test.ts` |
| Sauvegarde | Archive `.posbackup` : ZIP, SHA-256 par entrée, `VACUUM INTO`, chiffrement facultatif. Copie automatique avant chaque migration de la base (crochet `beforeMigrate`), jamais avant le changement de version d'un projet, qui ne garde qu'un instantané du projet. Restauration dans un dossier vide. Aucun essai de restauration propre au Studio. | `backup/index.ts:52`, `:108`, `:159`, `:278` ; `project-migration.ts:132-139` |
| Import et export | Définition de méthode : 10 Mio au plus, à l'API et dans le fichier du projet. Pack de méthode v1 : 5 Mio au plus, `dependencies` toujours vide. Pack d'éléments v1. Le pack de méthode porte déjà le nom de la personne qui exporte (`pack.ts:52`, `packs.ts:46` ; vide avec « Exporter sans mon nom »). Fichier du projet au format 2 : il embarque la définition et la liste des migrations de l'espace ; il est refusé entre deux postes dont les listes diffèrent. Une méthode `builtin.*` ou `pret.*` est liée à la version du logiciel. Un brouillon local de même clé fait refuser un fichier du projet. | `api/common.ts:48` ; `api/core.ts:49` ; `domain/project-file.ts:120` ; `studio/pack.ts:11`, `:22-25` ; `packs/format.ts` ; `contracts/project-file.ts:221-222` ; `projectfile/service.ts:272` ; `verify.ts:89-100`, `:303-312`, `:315` |
| Essais | 1 437 fichiers `*.test` et `*.spec` à `ab4c4d64` ; 1 439 à `e70d7d68` : unit 370, unit-web 211, intégration 618, e2e 222, qualité 17 (hors `verify`), soit 1 438, et 1 fichier « aide » (`tests/helpers/profil-essais.test.ts`). 1 716 fichiers sous `tests/`. `tests/security` ne contient que des charges pour les extensions. | `git ls-tree -r --name-only ‹tête› tests`, filtré sur `.test` et `.spec` |
| Empaquetage | `asar`, fusibles Electron, `publish: null` (aucune mise à jour automatique), NSIS par utilisateur, non signé. `scripts/build.mjs` contrôle les licences après regroupement. | `electron-builder.yml:91` |
| Publication | `npm run verify` avant toute intégration. Recette Windows à la fin (D-62). 0.8.0 a eu une recette Windows les 4 et 5 octobre ; 0.9.0 n'a jamais eu d'installateur. | `DEVELOPMENT.md:23` ; `VERIFICATION_WINDOWS.md:19-31` ; `VERIFICATION_DEUX_PC.md:53-54` ; `DELIVERY_PLAN.md:161` |

Documentation périmée [V lu] : `ARCHITECTURE.md:202` (« droits non implémentés »), `:79`, `:84` ; `CONTRACTS.md:24`. `STUDIO_ARCHITECTURE.md` est rédigé par la Phase 0 (ARB-E-07).

## 3. État du Studio

| Attente | État | Où | Essai |
|---|---|---|---|
| §13 Galerie | Partiel : tableau, colonne Origine, sans sections | `StudioPage.tsx:278-356` | `studio.spec` |
| §13 « Utiliser » | Absent : le choix se fait à la création du projet | `NewProjectWizard.tsx:404-428` | — |
| §13, §23 Archiver | Partiel : « Déprécier… », « Remettre en service » ; brouillon effacé | `StudioPage.tsx:67-68` ; `core/methods.ts:336` | `method-deprecation.spec` ; M3 |
| §14 Quatre chemins | Présents ; « Copier » n'est pas mis en avant ; import d'un pack `.json` seulement ; sans le droit d'importer, import « sur ce poste seulement » | `StudioPage.tsx:259-272` ; `PackDialogs.tsx:18`, `:265-269` | `studio.spec`, `stu-partage-import.spec` |
| §15 Assistant | Partiel : 7 pages sur une sorte d'élément ; produit `phases: []` ; ne publie jamais | `guided-flow.ts:38-46` ; `guided.ts:644` | `e-methode-assistant.spec` |
| §16 Frise | Absente : liste verticale ; ajout, déplacement, renommage ; ni duplication ni confirmation du retrait | `ViewsPhasesEditor.tsx:263-397`, `:373` | `stu-jalons.spec` |
| §17 Panneau | Partiel : « éléments attendus » = types cochés ; réunions dans « Modules » ; 9 onglets d'emblée | `MilestoneEditor.tsx:27-51` ; `StarterItemsEditor.tsx:59-102` ; `DraftEditor.tsx:40-50` | `stu-jalons.spec`, `stu-depart.spec` |
| §18, §19 Règles, bibliothèque | Absentes : aucun effet « devient obligatoire » ; un seul combinateur ET ou OU | `conditions.ts:10-16` ; `ConditionsEditor.tsx:171-180` | P4 |
| §21 Essayer | Présent pour les cartes ; étapes, jalons et modules exclus ; pas de comparaison | `trial.ts:11-13` | `e-methode-essai.spec` ; parité (intégration) |
| §22 Contrôles | Partiel : 13 règles de simulation ; deux blocs séparés ; problèmes non cliquables dans la publication | `simulation.ts:39-56` ; `DraftEditor.tsx:189-203` | `studio-simulation.test` |
| §23, §24, §26 Versions | Présent : immuable, projet sur sa version, nouvelle version depuis une ancienne (page de version) ; ni note ni « Archivée » | `core/methods.ts:298` ; `StudioPage.tsx:65` | M2, M4 ; `studio.test.ts:189-220` |
| §25 Changement de version | Partiel : types, champs, états ; ni étapes, ni points, ni réunions, ni règles ; M1, P1, R1, R2 | `domain/migration.ts:98-201` | `project-migration.test`, `migration.spec` |
| §27 Fichier de méthode | Partiel : ni dépendances, ni modèles, ni filiation | `pack.ts:11`, `:47-57` | `stu-partage-import.spec` |
| §28 Droits à l'écran | Partiel : 3 boutons du catalogue et 3 contrôles suivent le droit ; « Publier », « Déprécier » et « Exporter… » sont montrés à tous (l'export est une lecture, `catalog.ts:273` ; l'import est réservé à l'administrateur, `:275`) | `StudioPage.tsx:66`, `:137-143` | — |
| §31, §32 Accessibilité, petit écran | Non inventorié [O] : relevé par SM-02 (ex SM-00b), ARB-E-09 | — | — |

Les 9 onglets : Général, Champs du projet, Types d’éléments, Étapes (états des cartes), Vues, Tableau de bord, Phases, Modules, Simulation (`DraftEditor.tsx:40-50`). L'onglet Simulation réunit trois outils : rapport, élément d'exemple, essai en mémoire. Bibliothèque : 8 méthodes `pret.*`, ajoutées sur demande (Q-STU-6 [D], qui ne porte que sur ces huit méthodes) ; essai `stu-bibliotheque.spec`. e2e : 15 fichiers propres au Studio et au moins 9 autres qui ouvrent l'éditeur (§10).

**Méthodes de référence (D-139, Q-DSI [D]) [V lu].** Dix demandées : PRINCE2 7, PMBOK 8, Scrum, Kanban, Cycle en V, AgilePM, ITIL, SAFe, MSP, MoP. Six existent, `pret.*` en 1.0.0 figée, sur demande (`library/index.ts:21`, `:30-39`) : `pret.etapes` « Étapes contrôlées (inspirée de PRINCE2®) » (`etapes-1.0.0.ts:16`), `pret.cinq_temps` « Management de projet (inspirée du PMBOK® Guide) » (`cinq-temps-1.0.0.ts:16`), `pret.iterations_courtes` « Scrum : itérations courtes », `pret.flux` « Kanban : flux continu », `pret.cycle_v` « Cycle en V » (`cycle-v-1.0.0.ts:20`), `pret.services` « Services et changements (inspirée d’ITIL®) ». Aucun nom ne porte d'édition (« PRINCE2 7 », « PMBOK 8 » : 0 résultat dans `src/` et `tests/`). Marque : texte de `description` (`:18`), PeopleCert pour PRINCE2® et ITIL®, Project Management Institute pour PMBOK®, « ni affiliée ni approuvée » ; Scrum et Kanban : « inspirée des pratiques », Guide Scrum (CC BY-SA 4.0) cité sans reprise de phrase (`iterations-courtes-1.0.0.ts:3`). AgilePM, SAFe, MSP, MoP : absents. `pret.agile` « Agile itératif » et `pret.hybride` « Hybride : jalons et itérations » n'entrent dans aucune famille ; [P, à confirmer] elles restent (§49, D-64).

**Programme et portefeuille [V lu].** Un seul objet « portefeuille » (UC-21) : tous les projets de l'espace, sans regroupement (`portfolio/index.ts:1-25`). `Project` n'a ni parent, ni groupe, ni programme (`entities.ts:121-147` ; grep `ProjectGroup|project_groups|programId` : 0) ; `portfolio.overview` ne prend que `today` et `includeClosed` (`api/portfolio.ts:315`) ; une table, `portfolio_capacities` (`portfolio/migrations.ts:6-19`). Dépendances `depends_on` entre objets, l'amont pouvant être d'un autre projet (`dependencies.ts:15`, `:123`), jamais entre projets ; charge et capacité par ressource (`workload.ts:1-9`) ; aucune priorisation calculée (`IndicatorsPanel.tsx:40-65`) ; aucun UC « programme » (`USE_CASES.md:39`) ; une méthode décrit un projet. Manque pour MSP : objet programme, rattachement projet-programme, bénéfices, tranches, cohérence inter-projets, gouvernance. Manque pour MoP : critères et score de priorisation, arbitrage tracé, segments, enveloppe, scénarios, revue périodique. [O] La méthode peut-elle porter ce niveau ? Étude SM-37, sans code. Rien dans les deux branches locales ; les 375 branches distantes n'ont pas été fouillées [O].

## 4. Modèle actuel des méthodes

**Objets [V lu].** `MethodDefinitionSchema` est un objet zod strict (`method.ts:486-515`) : identité (`format`, `formatVersion`, `key`, `version`, `name`, `description`), `projectFields`, `projectForm`, `objectTypes` (traits, champs, flux, contrôles `rules`), `workflows` (états à catégorie, transitions conditionnées), `phases` (`deliverableTypes`, `exit`, `suggestedDurationDays`, `ownerRole`, `:394-410`), `projectRoles` (information), `views`, `dashboard`, `closure`, et `modules` libres (`meetings`, `risks`, `finance`, `starter`). Un jalon a `label`, `checks`, `derogable`, `deciderRole` (`:383-390`). Un prérequis est `all_items`, `min_items` ou `project`, sans niveau (`:350-367`). Auteur, dates, état, origine et filiation sont des colonnes.

**`formatVersion` et `version` [V].** Ils sont déjà séparés (`method.ts:18`, `:24`). Aucune migration de définition n'existe : la règle n'est qu'un commentaire (`:9-11`). Une définition en `formatVersion` 2 est refusée en anglais : « formatVersion: Invalid input: expected 1 » (`perf-resultats.txt`). Un format plus récent est déjà refusé pour le fichier de méthode (`pack.ts:87-91`) et le fichier du projet (`too_new`, `domain/project-file.ts:83`) (ARB-R-28).

**Fichier du projet entre deux versions du logiciel [V lu].** Son en-tête porte toutes les migrations de l'espace d'origine (`projectfile/service.ts:272`). La réception compare les deux listes (`verify.ts:343`) avant de juger la méthode (`:344`). Si le fichier a une migration de plus, il est refusé, quelle que soit sa méthode : « Ce fichier a été fabriqué avec une version plus récente de Project OS que la vôtre : mettez le logiciel à jour ici, puis recommencez. Rien n’a été modifié. » (`verify.ts:89-100`). La fiche CAL l'écrit déjà (`CAL-JOURS-DE-TRAVAIL.md:366`). Exemple : dès `core.0014`, un poste « avant Studio » refuse tout fichier du projet d'un poste à jour, méthode v1 comprise ; il ne juge jamais « hostile » une méthode v2 : il refuse avant.

**Identifiants [V lu].** La clé de méthode, `user.<nom simplifié>`, est figée à la création (`CreateDialogs.tsx:16-22`, `core/methods.ts:252`, `:307`). Les préfixes `builtin.` et `pret.` sont réservés. Sans identifiant universel, deux espaces qui créent « Ma méthode » obtiennent `user.ma_methode`, et l'import est refusé si les contenus diffèrent (`:362-368`). Les clés d'étape, de type, de champ et d'état sont tirées du libellé (`studio/editing.ts:24-31`) ; renommer ne change que le libellé. Prérequis et transitions n'ont pas de clé. Côté projet, tout pointe par clé : `items.type_key`, `items.phase`, `projects.current_phase`, `project_phases.phase_key`, `milestone_decisions.phase_key`. [H] Une étape retirée puis recréée sous le même nom reprend la même clé.

**États et immuabilité [V].**
- États `draft`, `published`, `deprecated` (`method.ts:573`, contrainte `CHECK`). `deprecated` porte un motif obligatoire, se lève, vaut par version, et exclut la version des nouveaux projets et des cibles (`projects.ts:297-300`, `project-migration.ts:79-82`).
- L'écran se contredit : « mettre de côté » (`mots-methodes.ts:14`), « Déprécier… » et « Remettre en service » (`StudioPage.tsx:67-68`), « Dépréciée » (`method-choices.ts:14`).
- Abandonner un brouillon l'efface : `DELETE` réel (`core/methods.ts:332-339`), texte « Il sera supprimé définitivement » (`mots-methodes.ts:43-47`). L'assistant efface aussi le brouillon qu'il vient de créer si l'écriture échoue (`guided-flow.ts:238`) ; la copie en conflit fait de même (`DraftEditor.tsx:412`).
- Numérotation : version mineure suivante, calculée sur toutes les lignes (`core/methods.ts:247-248`) ; version déjà présente refusée (`:261-263`) ; publication supérieure à la dernière publiée (`:436-439`).
- Les déclencheurs ne protègent pas `name`, `description`, `origin`, `created_by` ni `published_*` ; aucun code ne les modifie. Dépréciation et remise en service écrivent `status` et les colonnes `deprecated_*` (`methods.ts:461`, `:485`).

**Lien projet [V].** Un projet porte `method_key` et `method_version`. Il ne se crée que sur une version publiée et non dépréciée, par défaut la dernière (`core/methods.ts:180-186`). La méthode proposée est la constante `builtin.simple` (`NewProjectWizard.tsx:24`). M2 : après la publication de 1.1.0, le projet reste en 1.0.0.

**Filiation et auteur [V].** `derived_from_key` ne garde que la clé du parent (`core/methods.ts:266-269`). La version copiée n'est notée qu'au Journal (`:289`). La filiation n'est pas exportée (`pack.ts:47-57`). `created_by` et `published_by` sont stockés, mais l'API ne les rend pas (M2). À l'import, l'auteur devient la personne qui importe.

**Changement de version [V].** La cible est la même clé ou une copie descendante (`project-migration.ts:59-71`). Le plan (`domain/migration.ts:98-201`) compare types, champs, usages, états, contrôles violés et valeurs perdues. Il ne bloque que si l'étape courante disparaît (`:134-136`) et ne reçoit pas l'état des lignes d'étapes. L'application garde l'étape courante (`project-migration.ts:175`) ; à la lecture suivante, les étapes neuves sont insérées « à venir » (`core/phases.ts:107-112`). L'instantané du retour arrière omet `planned_end` (`project-migration.ts:33-39`).

**Objets du §7 [V].**

| Objet | Présent | Manque |
|---|---|---|
| Méthode | Clé locale, nom, description, origine, version | Auteur affiché, « Archivée », parent avec sa version, identifiant universel |
| Étape | Nom, description, ordre, sortie, durée en jours du calendrier (`method.ts:403-404`) | Couleur, conditions d'entrée. 0 étape admis (Méthode simple, méthode vierge, Tableau libre) : écart au « 1 à N » du §7, gardé (ARB-R-29) |
| Point de validation | Un par étape, plus la clôture ; décision à 4 issues ; exception pour tout le jalon | Plusieurs points, niveaux, exception par point |
| Document | Un type coché, pour l'affichage seulement (`PhasesTab.tsx:369-386`) | Document nommé, catégorie, obligation, modèle |
| Réunion | Types de réunion (`meetings/config.ts:55-65`) | Objectif, étape, point, rôles, obligation |
| Criticité | Niveaux des risques seulement (`risks/config.ts:17-36`) | Criticité du projet |
| Règle | Conditions de passage, contrôles d'un type, prérequis | « Si… alors… devient obligatoire » : P4 refusée |

## 5. Cartographie Méthode → Projet → Étape → Points de validation → Documents → Réunions → Règles (§6.2)

Le §6.2 dit « Phase → Jalons → Livrables » : mêmes objets, avec les mots du glossaire.

**Spécifique à une organisation : rien, à tous les maillons** [V exécuté]. `grep` d'une liste de marqueurs d'organisation (sigles de services, rôles, jalons) dans `src/` ne trouve que des commentaires (`phases-1.3.0.ts:7`), des libellés génériques et un préfixe d'exemple (`library/services-1.0.0.ts:80-83`). Aucun code ne compare une clé d'étape ou de type : le moteur lit des traits et des catégories d'état.

- **Méthode → Projet.** Générique. Codé en dur : la méthode proposée. Fragile : les éléments de départ sont créés par l'écran, appel par appel (`NewProjectWizard.tsx:137-155`).
- **Projet → Étape.** Aucun nom ni nombre figé. Codé en dur : la suite linéaire (`core/phases.ts:358`). Incomplet : ni condition d'entrée, ni étape facultative. Fragile : P1, R1, R2, réouverture, lecture qui écrit.
- **Étape → Points.** Configurable dans 3 genres de prérequis. Incomplet : un point par étape. Fragile : `all_items` est vrai sans aucun élément (P2) ; `closure.deciderRole` est validé mais jamais lu (`core/phases.ts:168`, `:353`).
- **Points → Documents.** `deliverableTypes` ne sert qu'à l'affichage. Fragile : P3.
- **Documents → modèles.** Lien par clé de méthode, sans version. Fragile : STU-5 b.
- **Réunions.** Types configurables. Codé en dur : le contrôle des présences, pour toute méthode (`meetings/closure.ts:9-17`). Incomplet : ni objectif, ni étape, ni obligation.
- **Règles.** Conditions fermées et déterministes. Incomplet : aucun effet « devient obligatoire » ; un prérequis ne mêle pas fiche du projet et éléments (P4). Fragile : `valueOf` lit les clés héritées (`conditions.ts:124-129`).
- **Criticité.** Configurable pour les risques seulement (bloc `modules.risks`) ; note par défaut = rang × rang (`risks/register.ts:53-54`). Incomplet : aucune criticité de projet.
- **Vues, tableau de bord.** 4 genres de vue, encarts fixes. Codé en dur : l'« Avancement » compte tout type à flux, sauf risques et coûts (`cockpit.ts:108-125`).
- **Kanban.** Il ne fait jamais avancer le projet (D-66, D-69) : aucun autre module n'appelle `phases.decide`, et les Règles automatiques ne touchent jamais une carte dont le type a des états (« Étapes » à l'écran, `automation-rules.ts:319`).

## 6. Éléments codés en dur

I = important ; A = amélioration ; L = légitime, à garder.

- **I** Étapes linéaires, un jalon de sortie par étape (`core/phases.ts:81-93`, `:344`, `:358-367`).
- **I** 3 genres de prérequis, sans niveau (`method.ts:350-367`).
- **I** Contrôle des présences d'une réunion pour toute méthode (`meetings/closure.ts:9-17`) : devient une option, active par défaut (ARB-R-30, SM-20, ex SM-15).
- **I** Ce qui compte dans l'« Avancement » (`cockpit.ts:108-125`) : le changer modifierait les nombres des projets existants.
- **I** Méthode proposée = `builtin.simple` (`NewProjectWizard.tsx:24`) : la constante reste (ARB-R-19 ; réglage reporté, D-139).
- **I** Méthodes fournies en littéraux TypeScript compilés : environ 6 800 lignes.
- **I** `builtin.*` et `pret.*` liées à la version du logiciel (`verify.ts:303-312`).
- **I** `formatVersion` littéral 1 et schémas stricts (`method.ts:18`, `:486`).
- **I** `RESERVED_FIELD_KEYS` sans `category` ni `constructor` (`method.ts:34`).
- **I** L'assistant produit toujours `phases: []` (`guided.ts:644`) ; 9 onglets fixes (`DraftEditor.tsx:40-50`).
- **I** Noms PRINCE2®, ITIL® et PMBOK® dans des versions immuables (Q-STU-1 [D] : « Mention tout de suite ») : PRINCE2 7 et PMBOK 8 ne peuvent venir que d'une nouvelle version.
- **A** Durée d'étape en jours du calendrier (`method.ts:403-404`) : un choix de mise en œuvre (EC-38), pas une exigence de R-11 (D-18). Elle le reste pour les versions publiées [D-136 (3)] ; pour la suite, Q-DUREES est retirée (D-132 (2)) et SM-33 est un choix d'ORCH [P] (ARB-R-23). Le jour de départ n'est compté ni par `addDays` (`domain/phases.ts:121`) ni par `addWorkdays` de CAL-a (`workdays.ts:107-121`, branche non intégrée) : dès le lundi 2 novembre 2026, 20 jours donnent le dimanche 22 novembre ; 20 jours de travail, 11 novembre férié, le mardi 1er décembre [V exécuté].
- **A** Préfixes réservés recopiés dans au moins 6 fichiers (duplication).
- **L** Catégories d'état, traits, vues, types de champ ; rôles d'accès (`access/presets.ts:28-71`) : les rôles d'une méthode ne donnent aucun droit.

## 7. Dette technique (§6.3)

### Bloquant

1. **M1 : perte de donnée au retour arrière** [V exécuté]. La date prévue de « realisation » vaut 2027-03-01 avant et après le changement de version, puis `null` après le retour arrière : l'instantané `PhaseRowSnapshot` omet `planned_end` (`project-migration.ts:33-39`). Contraire au §25. Lot SM-06 (ex SM-02).
2. **P1, R1, R2 : étape devenue impossible à valider** [V exécuté à `ab4c4d64`]. Le plan ne signale rien (`blocking = []`) ; ensuite `phasesComplete` et `canClose` sont faux. P1 : « etude » insérée avant « realisation », l'étape en cours ; après les décisions, etude reste « à venir », étape courante nulle. R1 : « bilan » ajoutée quand tout est passé ; étape courante nulle. R2 : « cloture » placée avant « cadrage » ; étape courante realisation.

   Causes [V lu] : l'étape courante est gardée (`project-migration.ts:175`) ; l'étape neuve est « à venir » (`core/phases.ts:109`) ; seule l'étape courante se décide, puis la suivante dans l'ordre (`:344`, `:358`) ; la clôture exige toutes les étapes passées (`:400`). Reste l'exception justifiée, si la clôture l'admet (`def.closure?.derogable ?? false`, `:407`, `:426`) ; sans bloc `closure`, jamais. L'écran affiche pourtant « Toutes les phases sont passées » (`PhasesTab.tsx:376`). Lots : SM-06, garde provisoire (ARB-I-05) ; SM-26 (ex SM-21), qui construit la réponse de Q-MIGRATION [D] (§14, ARB-I-01) ; la garde de SM-06 tient jusqu'à SM-26.
3. **Réouverture d'une étape validée** [V lu, non exécuté]. `core/phases.ts:358-361` rend « active » l'étape qui suit dans l'ordre, sans regarder son statut. Si un changement de version place une étape déjà validée juste après l'étape en cours, la décision suivante la rouvre. Lot SM-06 (ARB-I-04).
4. **P3 : prérequis impossible** [V exécuté]. Un prérequis cite une option qui n'existe pas : la validation dit `ok = true` ; seule la simulation alerte. La publication revalide sans simuler (`core/methods.ts:418-451`) : elle passerait [H : déduit du code]. Lot SM-04 (ex SM-01).
5. **Profondeur** [V, `robust2-resultats.txt`]. 1 500 niveaux de conditions passent ; à 2 000 (98 Kio), la validation et `parsePack` lèvent `RangeError`, d'où un refus `INTERNAL`. La garde `findForbiddenKey` (profondeur 64) ne sert qu'au fichier du projet (`domain/project-file.ts:29-49`). Lot SM-04.

### Important

- **Confidentialité, D-60 (14)** [V lu]. **Écart** : les textes « N sur M conforme(s) » et « N élément(s) pour M attendu(s) » comptent tous les éléments (`domain/phases.ts:48`, `:60`) ; seule la liste `failing` est filtrée (`access/service.ts:1409-1411`), alors que la garantie écrite (`:155`) dit qu'un objet non lu n'est « ni nommé ni compté ». Aucun essai. **Limite écrite** : `project_count` compte tous les projets, corbeille comprise (`core/methods.ts:49`), et `:155` range les méthodes parmi les définitions « Non filtrées ». SM-07 (ex SM-03 a) retire la corbeille ; SM-08 (ex SM-03 b) lève la limite, changement annoncé (ARB-I-17).
- **Une lecture qui écrit** [V lu]. `phases.overview` et `closureOverview` appellent `sync()` (`core/phases.ts:138`, `:398`), qui écrit dans `project_phases`, table répliquée (`:99-115`). Le portefeuille aussi : quand les lignes d'étapes s'écartent de la méthode, il appelle `phases.overview` (`portfolio/service.ts:464-467`, `:493`). Contraire à D-61 (un seul écrivain à la fois) ; l'effet entre postes n'est pas mesuré [H]. Lot SM-07 (ARB-R-22).
- **STU-5 b** [V lu]. `documents/service.ts:1408`, `:1483`, `:1975` et `:3435` refusent un modèle dont la clé de méthode diffère de celle du projet : après le passage vers une copie (REV-ST-1 [D]), les modèles ne servent plus. Lot SM-19 (ex SM-13b), ARB-E-06.
- **Brouillon effacé** [V]. Voir §4. Lot SM-11 (ex SM-06), ARB-I-06.
- **Import de blocs invalides** [V lu]. « Blocs de modules invalides : signalés, jamais refusés » (`core/methods.ts:385-386`) ; le fichier du projet passe par le même chemin (`projectfile/take.ts:176`, `apply.ts:74`). Lot SM-04. Relais [D] D-139 (Q-RELAIS, ARB-R-21) : reprendre le projet avec un avertissement, méthode « à vérifier », ligne au journal technique du poste ; les nouveaux contrôles s'appliquent à la publication et à l'import. Aujourd'hui, rien de tout cela.
- **Formats difficiles à migrer** (§4) : SM-13 (ex SM-08), plus bloqué par Q-FORMAT [D] (§14).
- **Plan de migration aveugle** [V exécuté, M2]. Six types « kept », 0 champ, `blocking = []`, alors que des étapes et des prérequis ont changé. Lot SM-26.
- **Trois migrations intégrées non figées** [V exécuté] : `meetings.0004`, `meetings.0005`, `recordings.0010`. Chantier CORR-MIGRATIONS-FIGEES.
- **Absence d'essais** [V, Phase 0] : 13 écrans du Studio sans essai unitaire direct ; rien sur la profondeur ni sur la clôture après l'ajout ou le déplacement d'une étape.

### Amélioration

- **Duplication.** Deux langages de condition : `Condition` de la méthode et `RuleCondition` des Règles automatiques (`automation-rules.ts`) ; phrases des opérateurs écrites deux fois (`conditions.ts:163-170`, `condition-builder.ts:12-20`).
- **Couplage** [V, Phase 0]. `contracts/api/studio.ts:14` importe un type de `core/studio/simulation`. Un cycle de 15 fichiers passe par `DraftEditor.tsx:34`, sans effet (appel tardif) ; `check-boundaries` ne voit pas les cycles.
- **Jargon visible.** Chemins techniques des erreurs (`DraftEditor.tsx:116`), « format project-os/method v1 » (`:580`), bloc JSON brut (`ModulesEditor.tsx:191`), messages zod en anglais.
- **Empreinte** [V lu]. `sortKeys` perd une clé propre `__proto__` (`canonical.ts:12`), qui sort de l'empreinte. Le corriger changerait l'empreinte d'une version stockée qui en contient une : recalculée à la première lecture, elle donnerait `WORKSPACE_INVALID` (`core/methods.ts:124-129`).
- **Fermeture** [V exécuté, grep]. Aucune écoute de `close` dans `src/main` ; la fenêtre principale n'écoute que `closed` (`main.ts:280`). [H, non exécuté] Fermer la fenêtre perd un brouillon non enregistré. Lot SM-10 (ex SM-07), ARB-R-17.

### Composants et vulnérabilités

- **`npm audit` complet (ARB-E-03)** [V exécuté, relancé le 2026-11-03] : 29 failles, 0 critique, 4 hautes, 20 moyennes, 5 basses (`@electron/get`, `deepmerge`, `fast-json-stringify`, `global-agent`, `roarr`) ; l'audit de l'arbitrage en comptait 27, dont 3 basses. Hautes : electron 44.7.0 (corrigé en 44.10.1, même branche), zod 4.6.5 (corrigé en 4.6.6 ; la faille épuise la mémoire sur de grandes collections et touche la validation des méthodes importées), vite, undici. `--omit=dev` répond 0, sans valeur : seul pdfjs-dist, sans faille, est hors devDependencies. MAJ-DEPENDANCES-SECURITE ; SM-34 (ex SM-25) refait l'audit.
- **Obsolètes** [V lu, `package-lock.json`] : 5 paquets `deprecated`, tous dans la chaîne d'empaquetage (`glob` 7.2.3, `inflight`, `rimraf` 2.6.3, `boolean`, `string-similarity`).

## 8. Sécurité (§28, §29)

**Protections [V lu].**
- Aucun code venu d'une méthode n'est exécuté. Le seul `new Function` sert aux extensions, dans un Worker sous CSP (`extension-host/sandbox-page.ts:161`).
- Pas de `dangerouslySetInnerHTML` dans le Studio ; CSP `script-src 'self'` (`renderer/index.html:7`).
- Chemins contrôlés et écriture atomique (`studio/packs.ts:34-35`, `:52-60`).
- La publication revalide ; l'import ne remplace jamais une version et compare l'empreinte de l'aperçu (`packs.ts:168-172`). Les droits sont appliqués dans le noyau.

**Défauts.**
- [V] Profondeur, P3, blocs invalides, D-60 (14) : voir §7.
- [V] Aucune borne de nombre. Seule borne de taille d'une définition : 10 Mio (`api/common.ts:48`), à l'API et dans le fichier du projet ; un pack est borné à 5 Mio. Un message de condition de 4 Mio est accepté. Une méthode de 9,8 Mio, juste sous le plafond, se valide en 373 ms, pendant lesquelles le processus principal est bloqué (`perf-resultats.txt`).
- [V] `filled('constructor')` est vrai sur des champs vides : `valueOf` lit les clés héritées (`conditions.ts:124-129`). Une clé `__proto__` dans un bloc `modules` est acceptée et sort de l'empreinte (§7).
- [V lu] L'empreinte du pack, sans secret, se recalcule : « modifié après son export » promet trop (`pack.ts:102-106`).
- [V lu] Le Journal d'un export garde le chemin complet, avec le nom d'utilisateur (`studio/packs.ts:65-67`).
- [V lu] Fenêtre de course entre la mesure de taille et la lecture (`packs.ts:76-81`). Export sans borne.
- [V lu] Contrôles levés au rejeu d'un autre poste (`core/methods.ts:237`, `:312`, `:426-427`). Voulu par le code (rejeu d'un autre poste ; STU-5 c) : une surface si un pair est hostile.
- [V exécuté, grep `isAllowed(` : 6 emplacements] « Publier » et « Déprécier… » sont montrés sans droit ; le noyau refuse ensuite. REV-ST-3 (b) [D] veut des boutons absents (ARB-I-16). Lots SM-10 et SM-12 (ex SM-09).

Moteurs de règles du marché écartés [V, licences lues] : json-logic-js (MIT), json-logic-engine (MIT, compile par `eval`), json-rules-engine (ISC, asynchrone), Node-RED (Apache-2.0, serveur). [P] Garder le moteur existant.

## 9. Performance (§33)

[V, `perf-resultats.txt`, Phase 0, non relancé] Node 22, 4 cœurs, fonctions réelles du noyau. Jeu : 30 étapes, 200 livrables, 100 règles, 50 types de réunion, 50 éléments de départ. Variante A : 165 Kio, 11 types, 260 prérequis. Variante B : 282 Kio, 210 types, 30 prérequis.

| Opération (médiane) | A | B |
|---|---|---|
| Validation | 24,6 ms | 21,1 ms |
| Simulation | 2,6 ms | 4,0 ms |
| Publication métier | 28,5 ms | 36,7 ms |
| `parsePack` | 28,6 ms | 32,3 ms |
| 30 jalons + clôture, 4 000 éléments | 756 ms | 5,7 ms |

Le coût suit prérequis × éléments. Un seul point vaut environ 24 ms dans le pire cas [H : 756 / 31, extrapolé ; SM-02 le mesure]. `evaluateMilestone` n'a qu'un appelant (`core/phases.ts:126`). 20 000 évaluations de conditions prennent 38,5 ms. **Non mesuré** : ouverture du Studio, déplacement d'une étape à l'écran, ouverture d'un projet complexe.

## 10. Essais existants

**Fichiers** [V exécuté] : 1 437 `*.test` et `*.spec` à `ab4c4d64`, 1 439 à `e70d7d68` (§2). Imports (relevé de Phase 0) : 37 fichiers importent `core/studio`, 107 `core/methods`, 25 `method-validation`. 576 fichiers d'essais citent une méthode fournie.

**e2e** [V exécuté]. 15 propres au Studio : `studio`, `studio-2`, `studio-garde-sortie`, `e-methode-assistant`, `e-methode-essai`, `method-deprecation`, `migration`, `packs` et 7 `stu-*`. Au moins 9 autres ouvrent l'éditeur, dont `transition-scope` et `milestone-suggestion` (relevé de la Phase 0). 32 specs contiennent « Méthodes ». 15 visent le bouton « Publier définitivement la version… ».

**unit-web qui lisent le texte des écrans** [V exécuté, grep `?raw`]. 4 essais importent des sources du Studio comme texte : `e-methode-publication` (`DraftEditor`, `StudioPage`, `TrialPanel` ; il exige « Publier définitivement la version {def.version} » et compte les appels à `deleteDraft`, `:91-92`, `:97`), `e-methode-assistant`, `e-methode-essai-ecran`, `e-methode-mots` (`:17-25` : lit tous les fichiers de `features/studio` et `core/studio`). Un changement de texte ou l'extraction d'une fenêtre les casse. SM-02 dresse la liste exacte « essai → lot », e2e et unit-web.

**Sondes rejouées à `ab4c4d64`** (hors dépôt, `git status` identique) : P1 à P5, M1 à M4, R1, R2 ; M1 à M4, P5, R1 et R2 n'ont pas d'assertion, seules les valeurs écrites comptent. P2 : `all_items` sans élément donne `ok: true`. P4 : « utilise un champ inconnu : criticite_projet ». M3 : le brouillon abandonné n'est plus listé. M4 : `updateDraft` sur une version publiée donne `IMMUTABLE`.

**Ce que les essais figent.** Première étape active, refus = on reste dans l'étape, empreintes des méthodes fournies, parité de l'essai avec le moteur, immuabilité, projet resté en 1.0.0 après 1.1.0 (`studio.test.ts:189-220`). Garde : l'ancien livrable retiré (absorbé par la note de cadrage) ne revient pas (`stu-bibliotheque.test.ts:116-118`).

Dernier résultat complet consigné : e2e 456 réussis, 0 échec ; vitest, seul échec permanent `formats-matrix` (D-138, Linux). Suite non relancée ici. Rien n'a été essayé sous Windows.

## 11. Chantiers, décisions et branches non intégrées

| Chantier | État [V lu, registre] | Effet sur le Studio |
|---|---|---|
| F3D-RETOUR-LECTURE-SEULE | actif (`:248`) | Tient `project-migration.ts`, `handlers.ts`, `entities.ts`, `types.ts`, `meetings/service.ts`, `project-file.ts`… et, selon sa fiche, `documents/service.ts` (`:2664`, `:2795`, `:2870`, `:3700`). SM-04, SM-06, SM-11, SM-13, SM-17 (ex SM-13), SM-19, SM-20 et SM-26 passent après lui (ARB-R-31). |
| CAL-JOURS-DE-TRAVAIL | actif (`:247`), lot CAL-a | `workdays.ts`, `public-holidays.ts` : aucun fichier commun. SM-33 (ex SM-26) attend CAL-b et CAL-c. |
| CORR-T12-REPRISE | clos (`:246`), intégré à `e70d7d68` (D-138) | Aucun fichier commun ; CAL-b ne l'attend plus. |
| STU | actif (`:92`), à l'arrêt depuis le 2026-10-25 | Détient `library/**`, `MilestoneEditor.tsx`… ; `UC13.boutons-droits` « prévu » (`:537`), `UC13.brouillon-conflit` « en développement » (`:539`). SM-01 clôt ou transfère (ARB-R-27). Les lots de méthodes de référence ajoutent des fichiers dans `library/**` [P]. |
| UC08 | actif (`:89`), branche en pause depuis le 2026-10-25 | Ses tranches précèdent SM-08 dans la file d'`access/service.ts` (`:936`). SM-01 les reclasse. |
| G | actif (`:64`), sans session | `packs/format.ts`. SM-01 clôt ou transfère. |
| COORD | actif (`:78`) | Responsable de `method.ts`, du noyau et du Studio (CTRL-10). |
| SM-01-STUDIO-COORDINATION | actif (`:249`) | Documents `docs/studio/**` seulement, aucun code. |
| CORR-MIGRATIONS-FIGEES | actif (`:250`) | `tests/unit/migrations-frozen.test.ts` : ajoute les trois migrations non figées (§7). |

**Branche `claude/chantier-uc08-visibilite`** [V exécuté le 2026-11-03, non rejoué : commits absents du dépôt local], en retard sur la tête. Le commit `abc36fbd` porte uc08-LST, « construite et vérifiée par le constructeur, NON relue » : +113 / −10 sur `access/service.ts`, +519 / −73 sur 6 fichiers. La tête `d705ade1` ajoute un patch G0 du contrat d'accès. SM-08 attend la décision écrite d'ORCH sur les deux (ARB-R-04). Aucune autre implémentation concurrente du Studio n'attend dans les branches.

**Décisions du propriétaire [D]** (`DECISIONS.md`, lignes à `ec73877`). D-09 (`:17`) : aucune règle d'organisation dans le noyau. D-31 (`:39`), RC-16 (`docs/revue/RECADRAGE_2026-10-25.md:76`) : tout compte actif crée un projet ; droits en lecture ou en modification sur tout le projet. D-61 (`:69`) : relais par paquet, un seul écrivain à la fois. D-63 (`:71`) : « tu peux tout lancer s'il y a pas de chevauchement ». D-64 (1) (`:72`) : « Archiver », un seul mot, restaurable. D-66 (`:74`), D-69 (`:77`) : le Kanban ne fait jamais avancer le projet. D-114 (`:122`) confirme D-60 (14). D-132 (2) (`:140`) : jours de travail partout. D-133 (`:141`) : la mission. D-136 (3) (`:144`) : méthodes publiées en jours du calendrier. D-139 (`:147`) : les 8 réponses (§14). REV-ST-1 à 3 (`:447-449`) ; REV-ST-2 : « Réglable, par défaut selon les recommandations ». Q-STU-1 (`:359`) : marques ; Q-STU-6 (`:364`) : les huit méthodes prêtes à l'emploi, sur demande. RC-2, RC-3 (`docs/revue/RECADRAGE_2026-10-25.md:15-16`).

**Pas des décisions du propriétaire [P].** D-60, sauf les points confirmés ensuite. Pour REV-ST-2, la répartition « tout le monde voit, le responsable modifie, l'administrateur publie » (lecture de la coordination). La phrase « les étapes de la méthode… » de D-64 (3). Les glossaires (`GLOSSAIRE_METHODES.md:4`). A7, classée « reporté » (R-15 du registre, `REGISTRE_DECISIONS.md:1056`). Les lots de méthodes de référence (numéros, estimations, ordre) et leur forme de livraison (sur demande comme les six existantes, ou fournies). Droits du Studio face à RC-16 et D-31 : relecture reportée, raison : révision générale hors Studio (RC-2).

**Preuves et maquette** [V exécuté, ls]. Les preuves de la Phase 0 (sondes, mesures, 15 licences, audit) sont dans `docs/studio/phase0/sondes/` ; la maquette est dans `docs/studio/maquette/studio-maquette.html` (223 570 octets), relue par personne avant la passe SM-01. De l'étude des solutions existantes (§8), le dépôt ne garde qu'un tableau de leçons [H] sans source (`brouillons-phase0/STUDIO_TARGET_ARCHITECTURE.md`, §20) : étude absente (ARB-E-02).

## 12. Contraintes et risques

**Contraintes [V].** Aucune règle d'organisation dans le noyau : la méthodologie d'une organisation est un pack facultatif (CLAUDE.md, D-09) ; un ancien livrable retiré, absorbé par la note de cadrage, ne revient pas. Aucune dépendance réseau, cloud ou IA obligatoire. Ne supprimer aucune fonction (§49, D-133) : bibliothèque, éléments de départ, éditeur des jalons, changement vers une copie, `baseChecksum`, export anonyme, import « sur ce poste seulement », assistant, essai, simulation, bac d'essai, deux sortes de packs, méthode à 0 étape. Un seul responsable par fonction (registre). Versions publiées immuables. Tables répliquées. Dans un fichier du projet, une colonne en `_id` doit porter l'UUID d'une ligne du fichier, sinon le fichier est jugé « hostile » (`verify.ts:55`, `:192`, `:204`) : d'où la règle de nommage ARB-R-03.

| Gravité | Risque |
|---|---|
| Élevé [V] | Impasses de clôture, réouverture et M1 : à réparer (SM-06) avant tout changement de version d'un vrai projet vers une version qui ajoute ou déplace une étape. |
| Élevé [V] | Évolution du format : contrat partagé, schémas stricts, réplication, fichier du projet déjà refusé entre postes qui n'ont pas les mêmes migrations (§4 ; Q-FORMAT acceptée, §14). |
| Élevé [V] | Appliquer « Statut » aux cartes (Q-MOT [D]) touche les 158 fichiers de `src` et 411 d'essais qui contiennent « étape » ; « Statut » et « Avancement » ont déjà un sens (SM-27). |
| Moyen [V] | « Règle » se confond avec les Règles automatiques du Kanban (`kanban-rules-messages.ts:3`). |
| Moyen [V] | STU, G et UC08 sont « actifs » au registre, mais à l'arrêt. Prendre leurs fichiers sans transfert donne `ATTRIBUTION_DOUBLE` ; les clore avec une fonction « en développement » donne `RESPONSABLE_CLOS` (`overlaps-lib.mjs:407`, `:468`). SM-01 règle (ARB-R-27). |
| Moyen [V] | uc08-LST, non relue, tient le fichier que SM-08 doit corriger. |
| Moyen [V] | Méthodes de référence : quatre à écrire (AgilePM, SAFe, MSP, MoP), deux à mettre à niveau (PRINCE2 7, PMBOK 8) ; marques déposées et licences des sources (ARBITRAGE.md, « Méthodes de référence : sources consultées »). MSP et MoP supposent un niveau programme et portefeuille absent du modèle (§3). |
| Faible [V] | Huit méthodes prêtes à l'emploi jamais relues par un humain (Q-STU-7) ; documentation périmée. |

## 13. Écarts avec la cible

La matrice §1 à §63 est dans `STUDIO_DEVELOPMENT_STATUS.md`. Résumé :

| § | État | Lots |
|---|---|---|
| §1, §38, §41 | Méthodes de référence : 6 sur 10 existent en 1.0.0 sans édition ; AgilePM, SAFe, MSP, MoP absentes ; aucune méthode d'organisation (D-139) | SM-31, SM-32, SM-36 ; SM-37 (étude, sans code) puis SM-38 (conditionnel) |
| §2 à §4 | Jargon, collisions | SM-10, SM-27, SM-29 (ex SM-22) |
| §7, §11, §12 | Partiel | SM-13, SM-14 (ex SM-10), SM-15 (ex SM-11), SM-17, SM-20 |
| §8, §9 | Étude des solutions existantes absente ; §9 sans objet (aucun composant adopté) | reportés [P], raison : aucun composant adopté |
| §13 à §17 | Partiel | SM-09 (ex SM-05), SM-12, SM-17 |
| §18, §19, §21, §22 | Absent ou partiel | SM-22 à SM-24 (ex SM-17 à SM-19) |
| §23 à §27 | Partiel, défauts M1, P1, R1, R2 | SM-06, SM-11, SM-16 (ex SM-12), SM-18 (ex SM-14), SM-26 |
| §28 à §30 | Partiel ; droits du Studio face à RC-16 et RC-2 non relus | SM-04, SM-07, SM-08, SM-21 (ex SM-16) ; droits : reportés [P], raison : révision générale hors Studio |
| §31 à §33 | Non inventorié | SM-02, SM-29 |
| §45 à §47 | Ni recette, ni journal technique | SM-05 (ex SM-04), SM-34 |
| §51 à §53, §59 E | Preuves rangées dans `docs/studio/phase0/sondes/` ; maquette dans le dépôt, à relire | SM-01, SM-03 |

Sommes [H, calculées] (ARB-R-26) : 37 lots, 783 à 1 329 $ (32 lots hors méthodes de référence : 675 à 1 123 $ ; SM-31 30–50, SM-32 12–24, SM-36 30–50, SM-37 6–12, SM-38 30–70 ; SM-28 et SM-38 conditionnels). En plus : SM-35 (ex SM-14b, facultatif, 12 à 20 $), CORR-MIGRATIONS-FIGEES (4 à 8 $), MAJ-DEPENDANCES-SECURITE (6 à 15 $). SM-01 à SM-08 et ces deux chantiers : 99 à 183 $. Chemin critique : SM-01 → SM-03 → SM-09 → SM-10 → SM-11 → SM-13 → SM-14 → SM-17 → SM-20 → SM-22 → SM-26 → SM-27 → SM-29 → SM-34, 14 lots, 402 à 644 $ (V1 : 385 à 629, sous-estimé : SM-09 dépend aussi de SM-02, SM-03 attend SM-01) ; SM-31, 32, 36, 37 et 38 sont parallèles. Non comptés : ORCH (+10 à 20 %), F3D, CAL, essai Windows.

## 14. Réponses du propriétaire (D-139, 2026-11-04)

Les 8 questions de la Phase 0 sont répondues ; aucune réponse n'est encore construite. Elles priment sur tout le reste de `docs/studio/`.

- **Q-FORMAT [D]** : nouvelle forme acceptée ; une méthode sans nouvelle fonction garde l'ancienne ; copie de sécurité automatique avant la mise à jour de la base (déjà en place, `backup/index.ts:108`, `:278`).
- **Q-VALIDATIONS [D]** : « obligatoire » = « bloquant » ; deux niveaux, « pour information » (n'arrête rien) et « obligatoire » (passage refusé tant que décision, documents ou réunions demandés manquent) ; exception justifiée = réglage de chaque point ; jalons actuels : « obligatoires ». « Bloquant » reste la gravité d'un problème de contrôle, pas un niveau de point.
- **Q-FOURNI [D]** : seul un document réussi compte ; réunion attendue : tenue ; versions publiées : règle inchangée ; exception justifiée si le point la permet.
- **Q-RETROACTIF [D]** : garder le passé ; étape validée jamais rouverte ; élément devenu obligatoire ajouté au prochain point.
- **Q-MIGRATION [D]** : prévenir ; pour chaque élément nouveau resté derrière le projet, le chef de projet choisit « à compléter » ou « non applicable : projet géré sous la version x.x », avec sa validation ; jamais de « sans objet » automatique ; garde de SM-06 (ARB-I-05) jusqu'à SM-26.
- **Q-DSI [D]** : aucune méthode ni mention d'organisation livrée, la compétence de méthodologie de l'environnement n'est pas une source ; méthodes de référence dans l'ordre PRINCE2 7, PMBOK 8, Scrum, Kanban, Cycle en V, AgilePM, ITIL, SAFe, MSP, MoP (§3) ; méthode proposée par défaut : reportée.
- **Q-MOT [D]** : « Statut » pour la carte ; « État » pour la colonne des versions.
- **Q-RELAIS [D]** : reprendre le projet avec un avertissement (§7).

Q-DUREES reste retirée (D-132 (2)). [O] Reste à poser : ARB-E-05 et les « Demandes au coordinateur » (fiche SM-01).

## Annexe — Provenance

Exécuté en lecture seule le 2026-11-03 (`git status` vide) : `git diff --stat` (`eecede93 ab4c4d64 -- src tests`, `ab4c4d64 e70d7d68`), `git ls-files`, `git ls-tree`, `wc -l` (§2) ; `git show --numstat abc36fbd`, `git log origin/claude/chantier-uc08-visibilite`, `git show origin/claude/cal-a-domaine:src/core/domain/workdays.ts` ; `grep -rlE '(É|é)tape'` : 158 (`src`), 76 (`renderer`), 411 (`tests`), 37 (`features/projects`) ; grep des appels du schéma v1, de `projectCount`, des marqueurs d'organisation, des 104 migrations, des specs e2e, de `?raw`, de `on('close` ; `npm audit --json` ; sondes P1 à P5, M1 à M4, R1, R2 rejouées par `vitest` hors dépôt ; mesures `perf-resultats.txt`, `robust2-resultats.txt` relues, non relancées. Le 2026-11-04 : `git ls-tree` (essais), `git diff --name-only e70d7d68 ec73877`, relecture ligne à ligne des 19 appels du schéma v1 et des 4 essais `?raw`, grep de « dérogation », lecture du code du portefeuille et de la bibliothèque (§3), `ls -l` de la maquette. Preuves rangées dans `docs/studio/phase0/sondes/` (ARB-E-02).

