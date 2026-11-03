> **BROUILLON v0 de la Phase 0 (2026-11-03), NON VALIDÉ.** Contrôle final de cohérence : **non atteinte** (3 incohérences bloquantes, une vingtaine d'importantes, maquette non produite). Document conservé pour la passe de mise en cohérence ; ne pas s'en servir pour construire. Version de référence à venir dans `docs/studio/`.

# Architecture cible du Studio de méthodes (Phase 0, étape C)

Mission du propriétaire : `docs/studio/MISSION_STUDIO.md`, §59 étape C. Contenu exigé par §10, §11, §12, §20, §23 à §30, §38, §41 et §47. Décision de lancement : D-133 (`docs/DECISIONS.md:141`).

- **Base.** Rédigé sur la branche `claude/scr-integration` à la tête `81a2546e`, puis **corrigé sur `eecede93`** après quatre relectures adversariales : vérité du code, couverture et cohérence, règles du propriétaire, faisabilité. Entre les deux têtes, `git diff --stat 81a2546e HEAD` ne touche, sous `src/core/studio`, `src/core/contracts`, `src/core/domain`, `src/core/methods`, `src/backend/modules/core`, `src/backend/modules/projectfile` et `src/renderer/features/studio`, que les Règles automatiques du Kanban (`automation-rules.ts`, `automation-rule-text.ts`, `api/rules.ts`) et `projectfile/end-notices.ts`, `api/projectfile.ts` [V exécuté]. Les constats restent valables. **Les numéros de ligne cités sont ceux de `eecede93`.**
- **Entrées.** L'état actuel (étape B), ses neuf inventaires et les quatre relectures. Avant de reprendre un constat de relecture, je l'ai revérifié dans le code. L'annexe C donne, pour chaque problème, ce qui a été fait.
- **Lecture seule.** Je n'ai créé ni modifié aucun fichier du dépôt. J'ai fait une seule exécution : la sonde des impasses de clôture écrite par les relecteurs (`relecture/impasses.relecture.test.ts`). Elle tourne hors du dépôt, avec le cache et le dossier temporaire dans le dossier de travail de la session. `git status --porcelain` est identique avant et après : seules les deux fiches non suivies déjà présentes (CAL, F3D) apparaissent.
- **Nature du document.** C'est une proposition d'architecture : rien n'est construit.
  - Les lots, leurs dépendances et leurs critères d'acceptation sont dans `STUDIO_IMPLEMENTATION_PLAN.md` (étape D).
  - `STUDIO_ARCHITECTURE.md` (§52) décrira l'architecture **réellement implémentée**, lot après lot.
- **Ce qui a changé après relecture** (détail en annexe C) :
  - les impasses de clôture après une migration sont **trois**, et non une seule (§9.2, question « Migration ») ;
  - l'identifiant universel et la filiation **sortent de la définition**, si bien qu'une méthode simple reste au format 1 (§4.3, §4.7) ;
  - les bornes sont calculées sur **un seul multiplicateur** (3 fois le jeu du §33), et la définition est plafonnée pour qu'un export se réimporte (§4.8) ;
  - pour les règles, la sémantique est figée par le format, un point lu par une condition ne peut être visé par aucun effet, et l'opérateur « au moins » est ajouté (§5) ;
  - un brouillon archivé est rangé à part pour libérer sa version (§7) ;
  - le calcul des jalons n'est remplacé qu'après une mesure (§3.5, §16) ;
  - « fourni » est défini sans la case « Terminé » du Kanban (§4.4) ;
  - la colonne s'appelle `milestone_decisions.point_key`, et non `point_id`, pour que le fichier du projet reste recevable (§4.5, §14) ;
  - les questions « Format » et « Méthode DSI » sont réécrites, et « Méthode DSI » absorbe la question de la source.

**Légende**

| Marque | Sens |
|---|---|
| **[V]** | Vérifié. « lu » : lu dans le code ; « exécuté » : lancé. « (inv. *nom*) » : mesure faite par un inventaire de la Phase 0 et non relancée ici. |
| **[D]** | Décision du propriétaire (citée). |
| **[H]** | Hypothèse (§50 : décision mineure, réversible, prise pour avancer). |
| **[P]** | Proposition : rien n'est appliqué. |
| **[O]** | Point ouvert. |

| Sort d'une partie existante | Sens |
|---|---|
| **GARDÉ** | Inchangé. |
| **ÉTENDU** | Gardé et complété par des ajouts compatibles. |
| **REMPLACÉ** | Changé, avec la raison écrite. |
| **NEUF** | N'existe pas aujourd'hui. |

---

## 1. Résumé

1. **L'architecture évolue ; on ne la réécrit pas.** Les six couches du §10 existent déjà presque toutes [V]. On garde :
   - le langage de conditions sans `eval` ;
   - l'immuabilité des versions publiées (déclencheurs et empreinte) ;
   - l'épinglage de chaque projet sur sa version ;
   - la migration volontaire avec retour arrière ;
   - les deux sortes de packs ;
   - l'essai en mémoire, la simulation, l'assistant et la bibliothèque.

   Rien n'est supprimé (§49).
2. **Format de méthode v2 (`formatVersion` 2), lu à côté du format v1.**
   - Une définition v1 stockée n'est **jamais réécrite**, et son empreinte reste valable.
   - Le **moteur** travaille sur un modèle interprété, calculé en mémoire. Le Studio, l'API, la copie et l'export gardent la définition stockée telle quelle (§4.2).
   - Le format 2 reste révisable jusqu'à la livraison. Ensuite, sa sémantique ne change plus sans un format 3 (§4.1).
   - Question **« Format »**.
3. **Objets neufs, tous facultatifs** :
   - livrables nommés et leurs catégories ;
   - réunions attendues ;
   - plusieurs points de validation par étape, chacun avec son niveau ;
   - criticité du projet ;
   - règles « Si… alors… » ;
   - couleur d'étape.

   **Une méthode qui n'en emploie aucun reste au format 1**, copies comprises.
4. **Règles « Si… alors… ».**
   - Elles réutilisent le langage `Condition`, avec deux formes neuves : « au moins » sur une liste ordonnée, et l'état d'un point de validation.
   - Il y a **quatre effets**, en liste fermée.
   - Une condition lit des réponses et des décisions **enregistrées** ; aucun effet ne change ce qu'une condition lit. Il n'y a donc pas de cascade possible (§5.5).
   - Aucun effet ne fait avancer le projet.
   - Le résultat est recalculé à chaque lecture et n'est jamais stocké. Les règles de lecture sont figées avec le format.
5. **Identifiants.**
   - Les clés actuelles sont gardées : une fois créées, elles sont stables et indépendantes du libellé [V].
   - Les objets neufs reçoivent un identifiant opaque.
   - Les prérequis et les transitions n'en reçoivent un que si la méthode est déjà en v2.
   - L'identifiant universel de la méthode et sa filiation complète sont rangés dans `method_versions` et dans l'enveloppe du fichier, **hors de la définition**.
6. **Versionnement.**
   - « Archivée » s'affiche à la place de « Dépréciée ».
   - Un brouillon abandonné est archivé dans une table à part : sa version redevient libre, et il reste restaurable. C'est l'application de D-64 (1).
   - Une note de version s'ajoute à la publication.
   - L'immuabilité s'étend aux colonnes encore modifiables.
7. **Migration d'un projet.**
   - Les différences sont calculées par identifiant, et les impacts sur le projet lui-même.
   - Le défaut M1 (date prévue perdue) est corrigé.
   - Les **trois impasses de clôture** (P1, R1, R2 : une étape devenue inatteignable) sont détectées dans le plan, puis traitées selon la question **« Migration »**.
8. **Fichier portable v2.**
   - Toute l'enveloppe est couverte par l'empreinte.
   - L'enveloppe porte la filiation, la note de version, les exigences de version et les dépendances (modèles documentaires désignés par empreinte).
   - Une signature facultative est possible.
9. **Sécurité et intégrité.**
   - Une garde d'entrée passe avant zod.
   - La publication et l'import d'un fichier de méthode exigent zéro problème bloquant.
   - Une méthode reçue dans un fichier de projet, publiée ailleurs avec une empreinte valide, n'est jamais bloquée par les nouveaux contrôles : c'est le relais D-61.
   - Les écarts avec D-60 (14) sont corrigés.
10. **Observabilité.** Un journal technique local, propre au poste, sans valeur saisie, sans nom ni chemin.
11. **Méthode DSI.**
    - Ce sera une **donnée**, produite par une chaîne de conversion reproductible.
    - Son équivalence sera prouvée par des scénarios que le propriétaire valide.
    - La source et la forme sont l'objet d'une seule question, **« Méthode DSI »**. Rien n'est construit avant que la source soit désignée.
12. **Mode graphique.**
    - Il est préparé : aucune position graphique n'entre dans la définition.
    - Il n'est pas construit (§20, §49).
    - Ses bibliothèques sont des candidates, à présenter au propriétaire avant toute adoption.

---

## 2. Principes de conception

| # | Principe | Source |
|---|---|---|
| P1 | Une méthode est une donnée ; le moteur ne connaît que des capacités génériques. | [D] D-133, D-03, D-09 ; ADR-0003 |
| P2 | Le Studio ne modifie jamais un projet. | §10. [V lu] Les écrans du Studio n'appellent que `methods.*`, `studio.*`, `shell.chooseFile`, `shell.chooseSaveFile` et `documents.checkMethodVersion`, et jamais `projects.*` ni `items.*` (recherche dans `src/renderer/features/studio`). |
| P3 | Ce qui est publié ne change plus, ni dans son texte ni dans sa façon d'être lu. | §23 ; [V lu] déclencheurs `core/migrations.ts:39-55`, `:361-373`. L'empreinte d'une version publiée est vérifiée à sa **première lecture dans la session**, puis la définition est mise en cache (`core/methods.ts:118-133`). La sémantique de lecture est figée par le format (§4.1). |
| P4 | Rien n'est perdu ni effacé définitivement. | §25, §26 ; [D] D-64 (1) |
| P5 | La couche métier décide ; l'interface n'est jamais la seule barrière. | §29 |
| P6 | Aucun code venu d'une méthode n'est exécuté. | §28 ; ADR-0003 ; [V] aucun `eval` ni `new Function` hors de l'hôte d'extensions |
| P7 | Une règle, une réunion ou le Kanban ne fait jamais avancer le projet ; une validation reste une décision humaine. | [D] D-66, D-69, D-08 |
| P8 | Un seul modèle de données, deux niveaux d'affichage : simple, puis « Plus d'options ». | §3 ; piège Jira (inv. marché UX) |
| P9 | Aucune dépendance obligatoire à un serveur, un cloud ou une IA. | `CLAUDE.md` |
| P10 | Un contrat, un responsable. Le contrat de méthode est à COORD. | `CLAUDE.md`, CTRL-5 ; [V] registre, ligne 78 |
| P11 | Ordre des priorités : intégrité, absence de régression, simplicité, cohérence, maintenabilité, sécurité, performance, esthétique. | §62 |
| P12 | On ne remplace une partie qui marche que sur une raison mesurée. | §49 (« ne pas réécrire sans raison ») |

---

## 3. Couches

```
STUDIO (écrans + aides pures)            src/renderer/features/studio/**  ·  src/core/studio/**
   │  écrit un BROUILLON par methods.* ; ne touche jamais un projet
   ▼
DÉFINITION DE MÉTHODE (format)           src/core/contracts/method.ts (v1, figé)  +  lecteur v1/v2 (NEUF)
   ▼
VALIDATION (couche métier)               garde d'entrée (NEUF) → zod → method-validation.ts → analyse
                                         (simulation.ts) → blocs de modules (validateMethodBlock)
   ▼
VERSION PUBLIÉE (immuable)               table method_versions, déclencheurs, empreinte SHA-256
   ▼                                     (src/backend/modules/core/methods.ts, migrations.ts)
MOTEUR                                   modèle interprété (NEUF, moteur seulement) · conditions, workflow,
   │                                     expressions, fields, rules, phases, migration (src/core/domain/**)
   │                                     obligations du projet (NEUF) · services backend core/phases, items, projects
   ▼
INSTANCE PROJET                          projects (clé + version épinglées), project_phases,
                                         milestone_decisions (ajout seul), items, events (ajout seul),
                                         project_migrations ; modules réunions, documents, risques
Transverse : échange (pack de méthode, pack d'éléments, .posprojet), réplication, sauvegarde,
journal fonctionnel (events) et journal technique (NEUF)
```

### 3.1 Studio

| | |
|---|---|
| **Modules réels [V]** | `src/renderer/features/studio` (27 fichiers, 7 796 lignes) ; `src/core/studio` (16 fichiers, 3 981 lignes) ; `src/backend/modules/studio` (packs, 209 lignes) |
| **GARDÉ** | Le catalogue, Copier, Nouvelle version, l'assistant « Créer ma méthode », l'éditeur en 9 onglets, la simulation, le bac d'essai, « Essayer ma méthode », l'éditeur des jalons, les éléments de départ, la bibliothèque `pret.*`, les packs (export anonyme, import partagé), les formules guidées, l'impact documentaire et `baseChecksum`. Ces fonctions sont listées au §49 ou figées par les essais. |
| **ÉTENDU** | Galerie en cartes, avec des sections et l'action « Utiliser ». Frise des étapes et panneau d'étape, qui lisent et écrivent **les mêmes données** que l'onglet « Phases ». Assistant qui pose aussi les questions du §15 : étapes, validations, documents, réunions, criticité. Synthèse cliquable « N problèmes, X bloquants, Y à vérifier », y compris dans la fenêtre de publication. Essai qui couvre aussi les étapes, les points de validation et les règles. |
| **NEUF** | Éditeur de règles en phrases à trous. Page « Ce qui dépend d'une condition ». Écran « Ce qui change » avant publication. Note de version. Liste des catégories de documents (« Plus d'options » de la méthode). |
| **REMPLACÉ** | Rien. Les 9 onglets restent accessibles derrière « Plus d'options » (§3, §17). |
| **Raison** | §49 interdit de supprimer une fonction. Un seul modèle de données sert aux deux niveaux d'affichage (P8). |

### 3.2 Définition de méthode

| | |
|---|---|
| **Modules réels [V]** | `src/core/contracts/method.ts:486-515` : format `project-os/method`, `formatVersion` littéral 1 (`:17-18`) |
| **GARDÉ** | Le schéma v1, **figé**. Il reste le lecteur des versions v1 stockées, pour toujours. `METHOD_FORMAT_VERSION` garde la valeur 1 et son sens « v1 » ; une constante distincte dira la version la plus récente que le logiciel sait lire [P]. |
| **NEUF** | Le schéma v2 (§4.4) et un lecteur v1/v2. Le lecteur rend deux accès : la définition stockée, et le modèle interprété (§4.2). |
| **Reporté [P]** | Un marqueur de format par bloc `modules.<id>` (O-STU-12). Il n'est pas construit tant qu'aucun module ne change la forme de son bloc : aucun consommateur n'en a besoin aujourd'hui, et `modules.starter` est déjà lu de façon tolérante (`method.ts:568-570`). |
| **Raison** | Les versions publiées sont immuables et leur empreinte porte sur le JSON canonique (`core/methods.ts:127`) : on ne peut pas les réécrire. Le schéma strict refuse toute clé inconnue (`method.ts:486`). |

### 3.3 Validation

| | |
|---|---|
| **Modules réels [V]** | `src/core/domain/method-validation.ts:34-46` (zod, puis contrôle croisé) ; `src/core/studio/simulation.ts:39-53` (13 règles, de gravité `warning` ou `info`) ; `BackendModule.validateMethodBlock` (`types.ts:749`) ; `methods.publish` (`core/methods.ts:418-452`) |
| **ÉTENDU** | Une **analyse unique** réunit la structure, la cohérence, la simulation et les blocs de modules. Chaque constat porte un niveau (*bloquant*, *à vérifier*, *information*) et un chemin vers l'élément. La publication et l'import d'un fichier de méthode exigent zéro bloquant (§12). |
| **NEUF** | Une garde d'entrée, avant zod, en deux contrôles distincts (§4.8) : **(a) garde JSON** : profondeur, nombre d'éléments, et refus des noms de propriété `__proto__`, `constructor` et `prototype` à toute profondeur. Elle généralise `findForbiddenKey` (`src/core/domain/project-file.ts:28-49`), qui ne sert aujourd'hui qu'au fichier du projet. **(b) clés de champ** : refus de `constructor`, `prototype`, `__proto__` et `category` comme clés de champ, à l'écriture d'un brouillon. `category` ne peut pas entrer dans la garde JSON (a), car c'est une propriété obligatoire de chaque état (`method.ts:214-217`). |
| **Raison** | §22 et §29. Défauts prouvés : P3, un prérequis impossible reste publiable (rejoué en B) ; un import publie malgré des blocs invalides (`core/methods.ts:385-386`) ; `RangeError` dès 2 000 niveaux d'imbrication (inv. dette). |

### 3.4 Version publiée

| | |
|---|---|
| **Modules réels [V]** | `method_versions` (`core/migrations.ts:22-36`) ; déclencheurs `method_versions_immutable` et `method_versions_no_delete_published` (`:39-55`, refaits en `:361-373`) ; empreinte vérifiée à la première lecture de la session, puis cache (`core/methods.ts:118-133`) |
| **GARDÉ** | Clé primaire (`method_key`, `version`) ; états ; empreinte ; filiation `derived_from_key` ; réplication. |
| **ÉTENDU** | Colonnes nulles par défaut [P] : `release_note` (note de version) ; `method_uid` (identifiant universel, §4.7) ; `derived_from_version` (version copiée, aujourd'hui notée au seul Journal, `core/methods.ts:288-289`) ; `applies_to` (« À quels projets s'applique-t-elle ? », §15). L'auteur (`created_by`, `published_by`) est exposé par l'API. Le déclencheur protège aussi `name`, `description`, `origin`, `created_by`, `published_*` et les colonnes neuves. |
| **NEUF** | Une table `method_draft_archive` pour les brouillons archivés (§7). |
| **Raison** | §7 (auteur, parent), §23, §26. D-64 (1) : rien n'est effacé. [V] Le déclencheur actuel ne protège pas ces colonnes (`:361-373`). L'identité et la filiation sont rangées hors de la définition pour qu'une méthode simple reste en v1 (§4.2). |

### 3.5 Moteur

| | |
|---|---|
| **Modules réels [V]** | `src/core/domain/{conditions,workflow,expressions,fields,rules,phases,method-model,migration}.ts` ; `src/backend/modules/core/{phases,items,projects,project-migration}.ts` ; modules `meetings`, `documents` et `risks` |
| **GARDÉ** | Les conditions (interpréteur fermé, `conditions.ts:172-238`), les transitions, les formules, les contrôles de cohérence, les catégories d'état, les traits, les vues. Le calcul des jalons et ses recherches (`domain/phases.ts:39-58`, `method-model.ts:6-19`). |
| **ÉTENDU** | Phases : plusieurs points de validation, un niveau par point, une étape « sans objet pour ce projet » selon la question « Migration ». Plan de migration : différences complètes, impacts, étapes devenues inatteignables (§9). |
| **NEUF** | Un modèle interprété indexé par identifiant, en cache par version immuable, **réservé au moteur**. La résolution des obligations du projet (règles, livrables, réunions). Le calcul des différences entre deux versions. |
| **Performance du calcul des jalons [V lu ; H]** | La version précédente de ce document le classait « REMPLACÉ » en accusant les recherches linéaires des types. **Les mesures de l'inventaire le contredisent** (`studio-phase0/perf-resultats.txt`). La variante A (11 types, 260 prérequis) calcule 30 jalons et la clôture en 756 ms ; la variante B (210 types, 30 prérequis) les calcule en 5,7 ms. Le coût suit donc le nombre de **prérequis × éléments**, et non la recherche des types. En usage réel, un seul jalon est évalué par appel : `evaluateMilestone` n'a qu'un appelant (`core/phases.ts:126`), utilisé pour l'étape en cours (`:142`), la décision (`:347`) et la clôture (`:401`). Cela donne environ 24 ms par jalon dans le pire cas mesuré [H, extrapolé : 756 ÷ 31]. **Rien ne change par défaut** (P12). `SM-00b` mesure un jalon ; on ne touche au calcul que si un seuil du plan est dépassé. |
| **Raison** | §1 (le moteur ne dépend ni du nombre ni du nom des étapes), §7, §18, §25, §33. |

### 3.6 Instance projet

| | |
|---|---|
| **Modules réels [V]** | `projects.method_key` et `method_version` avec clé étrangère (`core/migrations.ts:62-63`, `:71`) ; `project_phases` (`:185-193`) ; `milestone_decisions` en ajout seul (`:195-212`) ; `items` ; `events` ; `project_migrations` (`:161-173`) |
| **GARDÉ** | L'épinglage de la version. Les décisions et l'historique en ajout seul. La publication n'écrit jamais dans `projects` [V `core/methods.ts:418-452`]. |
| **ÉTENDU, par colonnes facultatives et nulles par défaut** | `milestone_decisions.point_key` (point intermédiaire) ; `items.method_element` (livrable ou réunion attendue que l'élément réalise) ; `project_phases.resolution`, `resolved_at` et `resolved_by` (étape « sans objet », selon « Migration ») ; `planned_end` dans l'instantané de migration. **Règle de nommage** : aucune colonne neuve ne finit par `_id` si elle ne contient pas l'UUID d'une ligne du fichier du projet. Le fichier du projet juge « hostile » toute colonne `…_id` qui n'est pas cet UUID (`projectfile/verify.ts:55`, `:194`, `:203`) : un `point_id` valant `liv_…` rendrait irrecevable tout `.posprojet` du projet (§14). |
| **REMPLACÉ** | `phases.overview` et `closureOverview` n'écrivent plus pendant une lecture. Leur `sync()` (`core/phases.ts:138`, `:398`) calcule en mémoire les lignes manquantes et les positions. L'écriture passe dans les opérations d'écriture : création du projet, décision (`phases.decide`), `phases.plan`, migration et retour arrière, réception d'un `.posprojet`. Le portefeuille, qui lit `project_phases` directement, appelle déjà l'aperçu du noyau quand les lignes dérivent (`portfolio/service.ts:464-480`) ; il voit donc le même résultat. Raison : `project_phases` est répliquée (`core/index.ts:25`, `:48`), et D-61 veut un seul écrivain. |
| **Raison** | §24, §25. Les contraintes `CHECK` de SQLite ne se modifient pas sans reconstruire la table : on ajoute donc des colonnes plutôt qu'un nouvel état dans `project_phases.status` (`:189`). |

---

## 4. Modèle de données cible

### 4.1 Version de schéma, version de méthode, sémantique figée (§11)

| Notion de la mission | Nom dans le code (gardé) | Où [V] | Règle |
|---|---|---|---|
| `schemaVersion` | `formatVersion` | `method.ts:18`, `:488` | Entier. 1 aujourd'hui. 2 pour une définition qui emploie au moins un objet neuf (§4.2). Il dit **comment lire**. |
| `methodVersion` | `version` | `method.ts:24`, `:490` | MAJEUR.MINEUR.CORRECTIF, croissant à la publication (`core/methods.ts:436-439`). Il dit **quelle édition** de la méthode. |
| Version de l'enveloppe | `formatVersion` du pack | `pack.ts:22-23` | Indépendante des deux autres. |

- [H] Rien n'est renommé : renommer casserait les empreintes et les essais. La documentation développeur dira « `formatVersion` = version de schéma ».
- Les deux numéros ne se mélangent jamais :
  - un changement de format ne change pas la version d'une méthode ;
  - une nouvelle version de méthode ne change pas son format, sauf si elle emploie un objet neuf.
- **Sémantique figée par le format [P].** Les règles de lecture d'une définition v2 font partie du format 2 :
  - les vérifications implicites (§4.4) ;
  - la définition de « fourni » (§4.4) ;
  - l'évaluation des règles (§5.5) ;
  - les contradictions (§5.6) ;
  - le sens des niveaux d'un point (§6).

  Le moteur recalcule les obligations à chaque lecture (§5.5) : changer une de ces règles changerait en silence les obligations des projets existants, ce que le §23 interdit. Donc :
  - **avant la livraison**, le format 2 reste révisable. Aucune version v2 n'existe dans un espace réel, et une **révision du contrat v2** est prévue après les réponses « Validations », « Migration » et « Rétroactif », la question « Durées » du plan, et l'analyse d'écart DSI (§18.3) ;
  - **après la livraison**, toute modification d'une règle de lecture demande un format 3. Les versions v2 publiées gardent leurs règles.
- Les règles de lecture qui sont des règles métier sont soumises au propriétaire avec la question **« Validations »**, avant le lot de contrat.

### 4.2 Lecteur multi-versions, définition stockée et modèle interprété [P]

- **Deux accès distincts.**
  - **`storedDefinition`** : la définition telle qu'elle est enregistrée. C'est elle que rendent `methods.get`, `methods.list` et `createDraft` (`from`), et elle sert à l'export, à l'empreinte et à la reconnaissance d'un import identique (`core/methods.ts:361-363`).
  - **`interpretedModel`** : le modèle calculé en mémoire, où chaque notion v2 est remplie par sa valeur par défaut. Par exemple, le jalon `exit` v1 devient un point de validation de niveau *bloquant*, et une méthode v1 n'a ni règle, ni livrable, ni réunion attendue. **Seul le moteur le lit.**
  - Raison [V lu] : aujourd'hui, `parseDefinition` sert à la fois l'API et le moteur (`record()` rend `definition: this.parseDefinition(row)`, `core/methods.ts:114-116`). Si on y substituait le modèle interprété, le Studio éditerait et copierait des valeurs par défaut (`structuredClone(source.definition)`, `:249`, `:258`). Une copie de v1 deviendrait v2, et l'import identique ne serait plus reconnu par son empreinte.
- **Contrôle de la forme à chaque lecture.** Aujourd'hui, `parseDefinition` fait `JSON.parse`, sans schéma et sans contrôle de `formatVersion` (`core/methods.ts:118-133`). Le lecteur refusera explicitement un `formatVersion` inconnu, même pour une définition déjà stockée, et l'inscrira au journal technique. C'est une partie du coût de la question « Format ».
- **Consommateurs du schéma v1 à faire passer par le lecteur** [V grep `MethodDefinitionSchema`, `METHOD_FORMAT_VERSION`, `validateMethodDefinition`]. Sinon, une méthode v2 serait refusée par eux :
  - `core/risks/config.ts:114` et `core/finance/config.ts:132`, qui revalident **toute** la définition en v1 dans la validation de leur bloc ;
  - `backend/modules/core/projects.ts:61` ;
  - `projectfile/verify.ts:344` ;
  - `studio/packs.ts:187`, `core/studio/pack.ts` ;
  - `core/packs/format.ts:142`, `:164`, `:170` et `core/packs/insert.ts:28` ;
  - `core/extensions/manifest.ts:55` et `extensions/service.ts:2280` ;
  - `core/studio/guided.ts:17`.

  **Règle** : aucun appel de `MethodDefinitionSchema` hors du lecteur, vérifié par un essai. Ces fichiers relèvent de plusieurs responsables (COORD, G, N…).
- **Écriture : « la plus ancienne forme qui suffit » [H].**
  - Le Studio enregistre en v1 tant que la définition n'emploie aucun objet neuf.
  - Les objets neufs sont : `deliverables`, `deliverableCategories`, `expectedMeetings`, `phases[].points`, `phases[].color`, `projectCriticality`, `conditionalRules`, `level` ou `description` d'un point, et les identifiants de prérequis ou de transition.
  - **L'identité, la filiation et le champ « À quels projets » ne sont pas dans la définition** (§4.7). Copier une méthode v1, ou répondre aux pages 1 à 4 de l'assistant, donne donc une v1.
  - Au premier objet neuf, le brouillon passe en v2, sans que la personne le voie. Un brouillon qui revient sans objet neuf repasse en v1.
- **Refus d'un format inconnu.**
  - Un `formatVersion` supérieur à celui que le logiciel connaît est refusé par une phrase : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l'importer. » C'est le texte du cahier E17, gardé tel quel.
  - Le principe est déjà celui de `pack.ts:85-90`, dont le message actuel dit déjà « mettez à jour Project OS » [V lu], et du fichier du projet (`project-file.ts:13-15`).
- **Strict à l'écriture comme à la lecture** [P, question « Format »]. Une clé inconnue n'est jamais ignorée en silence, car une obligation pourrait disparaître sans bruit.

### 4.3 Objets du modèle (§7, §11)

| Objet | Forme cible | Identifiant | Sort |
|---|---|---|---|
| Méthode | `key`, `name`, `description` dans la définition ; `method_uid`, `derived_from_key`, `derived_from_version` et `applies_to` en colonnes et dans l'enveloppe du fichier | `key` (local) + `method_uid` (universel) | GARDÉ + ÉTENDU |
| Version | `version` + colonnes de `method_versions` (état, dates, auteur, note) | (`key`, `version`) | GARDÉ + ÉTENDU |
| Étapes | `phases[]` + `color` | `key` | ÉTENDU |
| Activités | Types de trait `action` ; activités proposées par les éléments de départ (`modules.starter`) | `key` | GARDÉ |
| Points de validation | `phase.exit` (sortie) + `phase.points[]` (intermédiaires) + `closure` | `id` | ÉTENDU / NEUF |
| Prérequis | `checks[]` d'un point | `id` (NEUF, en v2 seulement) | ÉTENDU |
| Livrables | `deliverables[]` + `deliverableCategories[]` ; `deliverableTypes` d'une étape gardé | `id` | NEUF (+ GARDÉ) |
| Réunions | `expectedMeetings[]`, qui citent un type de `modules.meetings` | `id` | NEUF (+ GARDÉ) |
| Criticités | `projectCriticality` désigne un champ de projet en liste : niveaux = ses options, dans l'ordre ; grille ou calcul = sa formule. La criticité des risques reste dans `modules.risks`. | clé du champ | NEUF (léger) |
| Formulaires | `projectForm`, `objectTypes[].form` | `key` | GARDÉ |
| Champs | `projectFields`, `objectTypes[].fields` ; obligation ou masquage par règle | `key` | GARDÉ (+ effets de règle) |
| Règles | `conditionalRules[]` (NEUF) ; conditions de transition, contrôles de cohérence `objectTypes[].rules`, prérequis | `id` | NEUF + GARDÉ |
| Rôles | `projectRoles` (information, ADR-R7) : décideur de point, pilote d'étape, participants d'une réunion | `key` | GARDÉ (+ un usage) |
| Documents (modèles) | **Hors de la définition.** Le lien qui fait foi reste celui du module Documents : modèle → (clé de méthode, type) (`documents/migrations.ts:11-24`, `documents/service.ts:801-812`) [V lu], complété d'un livrable facultatif. Voir §4.6. | identifiant du modèle (local à l'espace) | ÉTENDU (module Documents) |
| Permissions | **Hors de la définition** (§4.6) | — | GARDÉ |
| Métadonnées | Colonnes de stockage et enveloppe du fichier (vie et identité de la méthode) | — | ÉTENDU |

### 4.4 Esquisse du format v2 [P]

Cette esquisse n'est pas un contrat. Le contrat sera écrit par son responsable unique, COORD (registre, ligne 78), dans un lot de contrat qui passe avant tout module dépendant, puis révisé après les réponses (§4.1). **Tout ce qui est neuf est facultatif** : une définition v1 dont on change seulement `formatVersion` est une v2 valide.

```ts
MethodDefinition_v2 = {
  format: 'project-os/method',
  formatVersion: 2,                         // version de schéma
  key, version, name, description,          // version = version de méthode
  // pas de `meta` : identité, filiation et « à quels projets » sont hors de la définition (§4.7)
  projectFields, projectForm?,              // inchangés
  projectCriticality?: { field: string },   // champ de projet `enum` qui porte la criticité ; absent = pas de criticité
  objectTypes, workflows,                   // inchangés ; transitions[].id? facultatif
  phases: Phase_v2[],
  deliverableCategories?: OptionDef[],
  deliverables?: Deliverable[],
  expectedMeetings?: ExpectedMeeting[],
  conditionalRules?: ConditionalRule[],
  projectRoles?, views, dashboard?,         // inchangés
  closure?: ValidationPoint,                // MilestoneDef étendu ; existe toujours dans le modèle interprété
  modules?: Record<string, unknown>,        // inchangé
}

Phase_v2 = { key, label, description?, color?, deliverableTypes?, exit?: ValidationPoint,
             points?: ValidationPoint[], suggestedDurationDays?, ownerRole? }

ValidationPoint = { id?, label?, description?, level?: 'info' | 'required' | 'blocking',
                    checks: Check[], derogable?, deciderRole?, appliesByDefault?: boolean }
  // exit et closure : `level` absent = « blocking » (comportement actuel) ; « info » interdit ;
  //                   `appliesByDefault` interdit (une sortie ou la clôture s'applique toujours)
  // points[]        : champ `level` requis ; `appliesByDefault` facultatif (vrai si absent) ;
  //                   décidés à tout moment pendant l'étape
  // les noms des niveaux dépendent de la question « Validations »

Check = PhaseCheck v1 (all_items | min_items | project) + { id? }

Deliverable = { id, label, description?, phase: string | null,   // requis ; null = vérifié à la clôture du projet
                point?: string, category?: string,
                typeKey: string,                      // type qui a un flux d'états avec un état de catégorie `done`
                obligation: 'required' | 'optional', appliesByDefault?: boolean,   // vrai si absent
                propose?: boolean }
  // pas de lien vers un modèle documentaire dans la définition (§4.6)

ExpectedMeeting = { id, label, objective?, meetingType?: string, phase: string | null, point?: string,
                    roles?: string[], obligation: 'required' | 'optional', appliesByDefault?: boolean,
                    propose?: boolean }

ConditionalRule     = { id, label?, when: MethodRuleCondition, then: ObligationEffect[] }
ObligationEffect    = { do: 'require' | 'make_optional' | 'include' | 'exclude',
                        target: { kind: 'deliverable' | 'meeting' | 'projectField', id: string } }
                    | { do: 'include' | 'exclude', target: { kind: 'point', id: string } }   // points[] seulement
MethodRuleCondition = Condition (all, any, not, filled, eq, neq, gt, gte, lt, lte, in) sur les champs du projet
                    | { op: 'at_least', field: string, value: string }   // NEUF : rang dans la liste ordonnée
                    | { op: 'point', point: string, is: 'undecided' | 'approved' | 'refused' | 'derogated' }  // NEUF
  // `at_least` et `point` ne sont admis que dans `when`, comme `linked` n'est admis que dans les transitions.
  // Noms distincts de `RuleCondition` des Règles automatiques du Kanban (`automation-rules.ts:70`).
```

**Comment le moteur vérifie ce qui est déclaré [P].** Ces règles font partie de la sémantique figée (§4.1). Celles qui tranchent un point métier sont soumises au propriétaire avec la question « Validations ».

- **« Fourni ».** Un livrable est fourni pour un projet quand au moins un élément de son type `typeKey`, rattaché à ce livrable (`items.method_element`), est dans un état de catégorie `done` du flux de ce type (`STATE_CATEGORIES`, `method.ts:214`).
  - Un élément annulé (catégorie `cancelled`) ne fournit pas.
  - **La case « Terminé » du Kanban ne compte jamais.** Elle n'existe que sur les cartes **sans** flux d'états (`KanbanCard.tsx:48-51`) et n'alimente aucun calcul du projet [D] D-66 (2). Les Règles automatiques n'agissent que sur ces cartes (`automation-rules.ts:319`, `why: 'steps'`) et peuvent la cocher ou archiver la carte (`kanban-rules-messages.ts:16`, `:21`) [V lu].
  - D'où un contrôle **bloquant** à la publication : un livrable obligatoire, ou rendu obligatoire par une règle, dont le type n'a pas de flux d'états avec un état de catégorie `done`. Sinon, une Règle automatique du Kanban pourrait fournir un livrable, donc faire avancer le projet.
  - Pas de réglage par livrable du genre « il existe suffit » : une seule règle (D-59). À l'écran, le mot est « fourni ».
- **Livrable obligatoire rattaché au point P.** Il ajoute à P une vérification **implicite** : « ‹livrable› est fourni ». Son identifiant est dérivé de celui du livrable, et la vérification est enregistrée avec la décision (colonne `checks`), comme les prérequis déclarés.
  - On n'écrit pas deux fois la même exigence.
  - Le prérequis `min_items` sur un champ `nature`, convention des méthodes de bibliothèque (`library/cycle-v-1.0.0.ts:476`, inv. moteur), reste valable pour les méthodes v1.
- **Livrable obligatoire rattaché à une étape, sans point.**
  - Si l'étape a une sortie (`exit`), la vérification va sur la sortie.
  - Si l'étape n'a **aucun** point (« passage par simple décision humaine sans prérequis », `method.ts:400` [V lu]), le livrable est **rappelé** au moment de décider le passage, comme « à vérifier », **sans bloquer**. Pour qu'il bloque, on le rattache à un point. Le panneau d'étape propose alors « Ajouter un point de validation à cette étape ».
  - Ce choix est soumis avec la question « Validations ».
- **`phase: null`** (valeur explicite ; le champ est requis). La vérification va au point de clôture du projet, qui existe toujours dans le modèle interprété, même quand la méthode ne déclare pas `closure`.
- **Réunion obligatoire.** Même mécanisme : une réunion rattachée, terminée (catégorie `done`).
- **Question du projet rendue obligatoire par une règle.**
  - Elle est marquée obligatoire dans la fiche du projet.
  - Elle devient une vérification implicite du prochain point de validation : la sortie de l'étape en cours, ou la clôture.
  - Elle n'empêche jamais d'enregistrer la fiche : changer une réponse ne doit pas bloquer la saisie.
- **Essai attendu** : la case « Terminé » du Kanban et les Règles automatiques n'ont aucun effet sur un livrable.

### 4.5 Correspondance champ par champ, forme actuelle et forme cible

**Niveau méthode** (`MethodDefinitionSchema`, `method.ts:486-515`) [V]

| Actuel (ligne) | Cible | Sort | Remarque |
|---|---|---|---|
| `format` (`:487`) | identique | GARDÉ | |
| `formatVersion` (`:488`, littéral 1) | 1 ou 2 | ÉTENDU | Lecteur double (§4.2) |
| `key` (`:489`) | identique ; identité universelle en colonne `method_uid` | GARDÉ + ÉTENDU | §4.7 |
| `version` (`:490`) | identique | GARDÉ | Version de méthode |
| `name`, `description` (`:491-492`) | identiques | GARDÉ | |
| `projectFields` (`:494`) | identique | GARDÉ | Effets de règle possibles |
| `projectForm` (`:499`) | identique | GARDÉ | |
| `objectTypes` (`:500`) | identique | GARDÉ | |
| `workflows` (`:501`) | identique, `transitions[].id` facultatif (v2) | ÉTENDU | |
| `phases` (`:502`) | `Phase_v2` | ÉTENDU | |
| `projectRoles` (`:504`) | identique | GARDÉ | Cité par les réunions |
| `views` (`:505`), `dashboard` (`:507`) | identiques | GARDÉ | |
| `closure` (`:509`) | `ValidationPoint` | ÉTENDU | |
| `modules` (`:514`) | identique | GARDÉ | Marqueur par bloc reporté (§3.2) |
| — | `projectCriticality`, `deliverableCategories`, `deliverables`, `expectedMeetings`, `conditionalRules` | NEUF | |

**Étape** (`PhaseSchema`, `method.ts:394-410`) [V]

| Actuel | Cible | Sort |
|---|---|---|
| `key` (`:395`), `label` (`:396`), `description` (`:397`) | identiques | GARDÉ |
| `deliverableTypes` (`:399`) | identique (types proposés dans l'étape) | GARDÉ |
| `exit` (`:401`) | `ValidationPoint` | ÉTENDU |
| `suggestedDurationDays` (`:407`) | identique ; une unité éventuelle selon la question « Durées » du plan | GARDÉ. Le commentaire du code dit « jours calendaires (décision R-11, écart EC-38) » (`:403-406`). Or R-11 dit seulement « dates de jalons facultatives, suggérables, tracées » (D-18, `DECISIONS.md:26`) : les jours calendaires sont un **choix de mise en œuvre** (EC-38), pas une décision du propriétaire [V lu]. [O] Face à D-132 (2) (« jours de travail »), **le Studio en est responsable** : la fiche CAL lui laisse la question (`CAL-JOURS-DE-TRAVAIL.md:209`, `:326-327`) [V lu], et le plan la traite par `SM-26`. La même fiche confie au Studio une seconde question : les formules `days_between` et `add_days` (`expressions.ts:59-70`) comptent en jours calendaires ; une formule en jours de travail serait une fonction neuve, « recalculée quand, et avec le calendrier de qui ? ». |
| `ownerRole` (`:409`) | identique | GARDÉ |
| — | `color`, `points[]` | NEUF |

**Écart assumé au §7** [P] : la mission dit « chaque méthode possède de 1 à N étapes ». Le modèle admet **0 étape**, et on le garde : les méthodes simple, vierge et tableau libre s'en servent, et §49 interdit de retirer une fonction. La méthode vierge a pourtant des types (`blank-1.1.0.ts:18`) et `phases: []` (`:68`) [V lu].

**Jalon ou point de validation** (`MilestoneSchema`, `method.ts:383-390`) [V]

| Actuel | Cible | Sort |
|---|---|---|
| `label` (`:384`) | identique | GARDÉ |
| `checks` (`:385`) | identique, avec `id` en v2 | ÉTENDU |
| `derogable` (`:387`, pour tout le jalon) | identique, porté par **chaque** point | ÉTENDU |
| `deciderRole` (`:389`) | identique, **lu aussi à la clôture** | ÉTENDU. [V inv. moteur] Aujourd'hui `closure.deciderRole` est validé mais ignoré (`core/phases.ts:168`, `:353`). |
| — | `id`, `level`, `description`, `appliesByDefault` (points intermédiaires) | NEUF |

**Prérequis** (`PhaseCheckSchema`, `method.ts:350-367`) [V]

| Actuel | Cible | Sort |
|---|---|---|
| `all_items`, `min_items`, `project` | identiques, avec `id` en v2 | ÉTENDU |
| `all_items` est vrai quand il n'y a aucun élément (P2, rejouée en B) | Inchangé (non-régression) | GARDÉ, avec un avertissement « aucun élément ne serait vérifié » proposé par l'analyse |

**Types, champs, états et conditions** [V]

| Actuel | Cible | Sort |
|---|---|---|
| `FieldDefSchema` (`:62-80`), 10 types de champ (`:41-52`) | identiques | GARDÉ |
| `RESERVED_FIELD_KEYS` (`:34`), sans `constructor` ni `category` | Contrôle (b) du §3.3 : `constructor`, `prototype`, `__proto__` et `category` refusés **comme clés de champ, à l'écriture** d'un brouillon. Une version stockée reste lisible. `RESERVED_FIELD_KEYS` reste inchangé. | ÉTENDU |
| `valueOf` (`conditions.ts:124-129`), qui teste `field in subject.fields` | Lecture des seules clés propres (`Object.hasOwn`) | REMPLACÉ. Défaut prouvé (inv. marché technique) : `filled('constructor')` est vrai sur des champs vides. |
| `ConditionSchema` (`:146-169`) | Identique, avec des bornes appliquées par la garde d'entrée | ÉTENDU |
| `RuleSchema` (`:296-302`, « contrôles de cohérence ») | identique | GARDÉ |

**Colonnes de stockage** (`method_versions`) [V]

| Actuel | Cible | Sort |
|---|---|---|
| `status` ∈ {draft, published, deprecated} (`core/migrations.ts:25`) | Valeurs inchangées ; `deprecated` est **affiché** « Archivée » | GARDÉ (écran ÉTENDU) |
| `created_by`, `published_by` (stockés, non exposés, `entities.ts:85-108`) | Exposés dans `MethodVersionSummary` | ÉTENDU |
| `deprecated_at`, `deprecated_by`, `deprecation_reason` (`:240-248`) | identiques, affichés « Archivée le… par… : motif » | GARDÉ |
| `derived_from_key` (`:332-375`) | identique | GARDÉ |
| — | `derived_from_version`, `method_uid`, `applies_to`, `release_note` | NEUF (colonnes nulles par défaut) |
| Brouillon abandonné : `DELETE` (`core/methods.ts:336`) | Table `method_draft_archive` (§7) | REMPLACÉ |

**Côté projet** [V]

| Actuel | Cible | Sort |
|---|---|---|
| `projects.method_key`, `method_version` | identiques | GARDÉ |
| `project_phases` (`status` ∈ pending, active, passed) | + `resolution`, `resolved_at`, `resolved_by` (« sans objet », selon « Migration ») | ÉTENDU |
| `milestone_decisions` (`phase_key`, `kind`, `checks`…) | + `point_key`. Nul : sortie de `phase_key`, ou clôture si `phase_key` est nul. Le nom ne finit pas par `_id` (§3.6, §14). | ÉTENDU |
| `items` | + `method_element` (identifiant du livrable ou de la réunion attendue) | ÉTENDU |
| Instantané de migration (`project-migration.ts:33-39`, lecture `:136`) | + `planned_end`, et toutes les colonnes de `project_phases` | REMPLACÉ (défaut M1) |

### 4.6 Ce qui reste hors de la définition, et pourquoi

| Information | Où elle vit | Raison |
|---|---|---|
| État, dates de création, de publication et d'archivage, auteur, origine, note de version | Colonnes de `method_versions` | Ce n'est pas le **sens** de la méthode. Une même définition publiée dans deux espaces garde la **même empreinte** : c'est ce qui permet de reconnaître un import identique (`core/methods.ts:361-368`). |
| Identité universelle (`method_uid`), filiation complète (clé et version du parent), « À quels projets s'applique-t-elle ? » | Colonnes de `method_versions` ; enveloppe du fichier de méthode v2 (`lineage`, `about`) | Mises dans la définition, elles la feraient passer en v2 dès la création ou la copie : une méthode simple ne serait plus lisible par un logiciel plus ancien (§4.2). |
| Modèles documentaires | Module Documents. Le lien modèle → (clé de méthode, `type_key`) reste celui qui fait foi (`documents/migrations.ts:11-24`, `documents/service.ts:801-812`) ; [P] il reçoit un identifiant de livrable facultatif. | L'identifiant d'un modèle est une ligne de l'espace : écrit dans une définition immuable qui voyage, il ne voudrait rien dire ailleurs. **Règle de cohérence** [P] : un modèle rattaché à un livrable doit être associé à la même clé de méthode et au même `typeKey` que ce livrable, sinon « à vérifier ». Le fichier de méthode transporte les modèles associés comme **dépendances par empreinte** (§10.2). [O] **Méthode encore en brouillon** : une association exige aujourd'hui une version publiée (« La méthode … n'a aucune version publiée », `documents/service.ts:795-799`) [V lu]. Ou bien le module Documents accepte d'associer un modèle à une clé qui n'a qu'un brouillon (le lien porte sur la clé, pas sur la version), ou bien le choix du modèle n'est offert qu'après la première publication. La décision revient au module Documents. |
| Permissions | Droits de l'espace : catalogue `src/core/access/catalog.ts`, préréglages `access/presets.ts` | §28 : une méthode importée ne doit jamais pouvoir accorder un droit, ce qui serait une élévation de droits par import. Les rôles de méthode restent de l'information (ADR-R7, `method.ts:370-379`). [H] Une méthode qui commanderait des droits demanderait une décision du propriétaire, car c'est une règle de sécurité. |
| Positions graphiques | Rien aujourd'hui ; plus tard, un bloc de présentation séparé (§17) | Elles ne portent aucun sens. |
| Réponses d'un projet, obligations résolues | Le projet ; la résolution est calculée à la lecture | Une version publiée est commune à tous ses projets. |

### 4.7 Identifiants (§12)

- **GARDÉ : les clés des étapes, types, champs, états, options, vues, rôles et sections.**
  - Elles sont stables après la création. Renommer ne change que le libellé (`ViewsPhasesEditor.tsx:289`). [V M2 rejoué en B] Renommer « Cadrage » en « Étude préalable » laisse le projet et le plan intacts.
  - Les changer casserait `items.type_key`, `items.phase`, `items.state`, `project_phases.phase_key` et `milestone_decisions.phase_key`.
- **ÉTENDU : pas de fausse continuité.**
  - Aujourd'hui, une étape supprimée puis recréée sous le même nom reprend la même clé, donc l'historique des projets [H, état].
  - [P] Le Studio génère une clé neuve en évitant toute clé employée par **une version antérieure** de la même méthode.
  - **Reporté** : l'action « Rétablir l'étape « Recette » de la version 1.0 », qui reprendrait volontairement l'ancienne clé. La mission ne la demande pas ; la clé neuve suffit à éviter la fausse continuité.
- **NEUF : identifiant opaque pour les livrables, réunions attendues, points, règles et catégories.**
  - Sa forme est compatible avec `KEY_PATTERN` (`method.ts:21`), par exemple `liv_k3m9q2x7`. Le Studio le génère sans lien avec le libellé.
  - Un doublon est une erreur bloquante (§22 « identifiant incohérent », §40 « identifiant dupliqué »).
- **Prérequis et transitions.** Ils reçoivent un identifiant **seulement quand la méthode est déjà en v2** : en poser sur une méthode v1 la ferait passer en v2 (§4.2).
  - Sinon, la comparaison se fait par position et par contenu, et la différence est dite « modifié ».
  - C'est une limite écrite, propre aux méthodes v1 (§9.1).
  - Les identifiants sont posés par le Studio, par une fonction pure, à l'enregistrement d'un brouillon v2, y compris pour les transitions écrites dans l'éditeur des flux.
- **NEUF : identifiant universel de méthode, en colonne `method_uid`** (UUID v7, ADR-0006), hors de la définition.
  - Il est le même pour toutes les versions d'une clé. Une copie en reçoit un nouveau.
  - Il est produit par l'appel et transmis dans ses paramètres, pour que le rejeu donne le même identifiant.
  - Il voyage dans l'enveloppe du fichier de méthode v2 (`lineage.uid`). Il ne voyage pas dans le fichier du projet, qui n'embarque que la définition (`project-file.ts:221-222`).
  - Aujourd'hui, deux espaces qui créent « Ma méthode » obtiennent tous deux `user.ma_methode`, et l'import est refusé si les contenus diffèrent (`core/methods.ts:361-368`). L'identifiant universel permet de distinguer « nouvelle version de la même méthode » de « autre méthode sous la même clé ».
  - **Méthodes sans identifiant universel** : les 19 méthodes fournies et de bibliothèque, les méthodes existantes, et celles reçues par un fichier de projet ou un pack v1. Règle de collision au §10.3. Aucune migration ne leur en attribue un : deux espaces qui portent la même méthode lui en donneraient deux différents.
- **Point de sortie d'une version v1.** Il est identifié par la clé de sa phase. Les décisions existantes (`point_key` nul) restent rattachées sans migration de données.

### 4.8 Bornes [P]

**Principe.**
- Les bornes s'appliquent **à l'écriture** : création, modification, import, lecture d'un pack, fichier du projet reçu.
- Elles ne s'appliquent **jamais à la relecture** d'une version déjà stockée. Une version publiée ne doit jamais devenir illisible : ce serait une perte de données.

**Un seul multiplicateur : 3 fois le jeu du §33.** Les bornes doivent accepter les 19 méthodes fournies et **3 fois le jeu du §33**, soit 90 étapes, 600 livrables, 300 règles « Si… alors… », 150 réunions attendues et plusieurs niveaux de criticité.

- **Partie v1** (avant le format v2) : le même jeu exprimé avec les objets v1, c'est-à-dire 3 fois les variantes A et B de l'inventaire (`perf-resultats.txt`) :
  - A : 1 type de livrable à 600 options et environ 9 prérequis par étape ;
  - B : 630 types.

  Tailles canoniques estimées : environ 0,5 Mio pour A et 0,85 Mio pour B [H, extrapolation linéaire de 165 Kio et 282 Kio].
- **Pourquoi 3 et non 10.** La version précédente de ce document exigeait 10 fois le jeu. Ses propres bornes le refusaient (100 étapes pour 300, 1 000 livrables pour 2 000, 300 règles pour 1 000, 200 réunions pour 500, 200 types quand la variante B en compte déjà 210 à l'échelle 1). Dix fois la variante B donne 2 100 types et environ 2,8 Mio canoniques, soit environ 6,7 Mio une fois indentés : c'est au-delà de la borne d'import de 5 Mo. Garder 10 aurait imposé de relever la borne d'import, ce qui allonge le blocage du processus principal (373 ms pour 9,8 Mio, inv. dette), ou d'exporter sans indentation. Avec 3, on garde une marge sur un jeu déjà « conséquent » (§33), et l'aller-retour export–import tient.
- **Vérification** : les valeurs sont à confirmer sur les mesures de `SM-00b`. Les bornes de la partie v1 sont vérifiées avant le format v2 ; celles des objets v2 avec le contrat v2, une fois le générateur du jeu étendu à ces objets.

| Élément | Borne proposée | 3 fois le jeu | Aujourd'hui [V] |
|---|---|---|---|
| Profondeur JSON | 64 (comme `findForbiddenKey`, `project-file.ts:29`) | — | Aucune ; `RangeError` dès 2 000 niveaux (inv. dette) |
| Profondeur d'une condition | 16 (l'éditeur n'en montre que 2) | — | Aucune |
| Nœuds par condition | 500 | — | Aucune |
| Étapes | 100 | 90 | Aucune |
| Points par étape | 20 | — | 1 |
| Prérequis par point | 50 | environ 9 par étape (A) | Aucune |
| Livrables | 1 000 | 600 | — |
| Catégories de livrable | 100 | — | — |
| Réunions attendues | 200 | 150 | — |
| Règles « Si… alors… » ; effets par règle | 500 ; 20 | 300 | — |
| Types | 1 000 | 630 (B) | Aucune |
| Champs par type | 300 [à vérifier sur les 19 méthodes et le générateur] | — | Aucune |
| Options par champ | 1 000 | 600 (A) | Aucune |
| Contrôles de cohérence (tous types) | 500 | 300 | Aucune |
| Transitions par flux | 500 | — | Aucune |
| Vues | 100 | 63 | Aucune |
| Texte d'un message | 500 caractères | — | `Condition.message` sans limite |
| **Définition canonique** | **1,75 Mio** | 0,85 Mio (B) | API 10 Mio ; export sans borne |
| Fichier de méthode à l'import | 5 Mio (inchangé, `pack.ts:25`) | environ 2,1 Mio indentés (B) | 5 Mio |
| Éléments de départ ; types de réunion ; encarts | 50 ; 50 ; 30 (inchangés) | hors du jeu du §33 | `method.ts:564`, `meetings/config.ts:64`, `method.ts:476` |

- **Définition canonique à 1,75 Mio.** Le fichier exporté est du JSON indenté (`pack.ts:62`). Il est 2,4 à 2,8 fois plus gros que la forme canonique (variante A : 165 Kio donnent un pack de 457 Kio ; variante B : 282 Kio en donnent 686 ; `perf-resultats.txt`) [V lu]. 5 Mio ÷ 2,85 ≈ 1,75 Mio : toute version publiable s'exporte et se réimporte. Sans cette borne, une méthode entre environ 1,8 et 5 Mio se publierait mais ne ferait pas l'aller-retour. Un essai le vérifie au plafond.
- Les « 50 réunions » du §33 sont, au format v2, des **réunions attendues** et non des types de réunion. Les types de réunion gardent leur borne de 50.

---

## 5. Langage de règles contrôlé (§18, §19, §28)

### 5.1 Ce qu'on garde

- **Le langage `Condition`** (`method.ts:94-104`, schéma `:146-169`) et son interpréteur `evaluateCondition` (`conditions.ts:172-238`) [V].
  - Il est fermé, synchrone et déterministe, sans `eval`, et il rend un **motif d'échec en français**.
  - 20 000 évaluations prennent 38,5 ms, et 69 essais réussissent (inv. marché technique).
- **Écartés**, licences lues (inv. marché technique) :

| Composant | Licence | Raison |
|---|---|---|
| json-logic-js | MIT | Aucun motif d'échec, égalité lâche, prototype exposé |
| json-logic-engine | MIT | Compile par `globalThis.eval`, contraire à la CSP `script-src 'self'` (`src/renderer/index.html:7`) et au §28 |
| json-rules-engine | ISC | Asynchrone ; ajoute JSONPath et jsep, soit un second langage |
| jsep, filtrex, expr-eval | MIT (champ npm) | Syntaxe textuelle, contraire au §18 |
| Node-RED | Apache-2.0 | Serveur, 437 paquets de dépendances, 41 alertes, nœud qui exécute du code |

- **Pas le langage des Règles automatiques du Kanban** (`RuleCondition`, `domain/automation-rules.ts:70`). Celles-ci décrivent « événement d'une carte → action » ; les règles de méthode décrivent « réponses du projet → obligations ».
  - Les types neufs portent donc d'autres noms : `MethodRuleCondition` et `ObligationEffect`.
- [P] Les phrases des opérateurs, écrites deux fois (`conditions.ts:163-170` et `condition-builder.ts:12-20`), deviennent une seule table partagée.

### 5.2 Ce qu'une règle peut lire

| Sujet | Exemple à l'écran | Forme | Ce qui est lu |
|---|---|---|---|
| Une question du projet (champ de projet), criticité comprise | « la criticité est Critique » ; « le projet contient des données personnelles » | `eq`, `neq`, `in`, `filled`, `gt`, `gte`, `lt`, `lte`, `at_least` sur `projectFields` | La **valeur enregistrée**, que le champ soit affiché, masqué ou rendu obligatoire par une règle |
| L'état d'un point de validation | « la validation « Recette prononcée » est accordée » (§19, « selon statut d'un jalon ») | `{ op: 'point' }` (NEUF) | La **dernière décision enregistrée** sur ce point, dans l'ordre `decided_at` puis l'ordre d'insertion (comme `core/phases.ts:121`). « est accordé » = validé, ou validé avec réserves ; « est refusé » = refusé ; « est passé par exception » = exception ; « n'est pas encore décidé » = aucune décision. Un point retiré d'un projet par une règle garde ses décisions. |

Une règle **ne lit pas** :
- ce que les autres règles décident (obligation, présence d'un objet) : pas de cascade ;
- les éléments un par un, rôle des prérequis ;
- l'heure courante, pour rester déterministe ;
- les données d'un autre projet ;
- les droits ;
- le Kanban (D-66).

### 5.3 Opérateurs, ET et OU, sans syntaxe visible

| Donnée | Phrases à l'écran | Données |
|---|---|---|
| Liste ordonnée (dont la criticité) | « est », « n'est pas », « est l'un de », « **est au moins** Élevée » | `eq`, `neq`, `in`, `at_least` (NEUF). `at_least` compare le **rang** de l'option dans la liste du champ, lue dans la version de la méthode. |
| Oui/non | « oui », « non » | `eq` |
| Nombre, date | « est supérieur à », « au moins », « inférieur à », « au plus » | `gt`, `gte`, `lt`, `lte` |
| Tout champ | « est renseigné », « n'est pas renseigné » | `filled`, `not(filled)` |
| Point de validation | « est accordé », « est refusé », « n'est pas encore décidé », « est passé par exception » | `point` |

- **Pourquoi un opérateur `at_least` plutôt qu'une traduction en `in`.** La version précédente traduisait « au moins Élevée » en `in [Élevée, Critique]`, en supposant « la liste des niveaux figée ». C'est vrai pour une version publiée, pas pour un brouillon : si l'auteur ajoute « Très critique » après avoir écrit la règle, `in` l'oublie. Le projet le plus critique perdrait alors son obligation sans aucun message (§62, priorité 1), et l'éditeur ne pourrait plus réafficher « au moins ». `at_least` garde l'intention. Il n'est admis que dans les règles de méthode (v2) : le sens des opérateurs existants ne change pas pour les méthodes v1.
- **ET dans un bloc** (« toutes ces conditions ») ; **OU entre les blocs** (« ou bien »). En données : `any(all(…), all(…))`.
- ET et OU ne se mélangent jamais sur une ligne. Cela évite le piège de l'évaluation de gauche à droite (inv. marché UX).
- Au-delà de deux niveaux, la condition s'affiche en phrase, en lecture seule. C'est déjà le comportement de `ConditionsEditor.tsx:150-161`.

### 5.4 Effets (liste fermée)

| Effet | Phrase à l'écran | Cibles | Sens |
|---|---|---|---|
| `require` | « devient obligatoire » | livrable, réunion, question du projet | L'objet est exigé pour ce projet (vérification implicite, §4.4). |
| `make_optional` | « devient facultatif » | livrable, réunion, question du projet | L'objet n'est plus exigé. |
| `include` | « est ajouté » | livrable, réunion, point intermédiaire | L'objet, absent par défaut (`appliesByDefault: false`), apparaît pour ce projet. |
| `exclude` | « n'apparaît pas pour ce projet » | livrable, réunion, point intermédiaire, question du projet | L'objet est retiré pour ce projet. Une question masquée **garde sa valeur**. Un point retiré **garde ses décisions**. |

- **Points de validation : seulement `include` et `exclude`.** Ce qu'un point exige est fixé par son niveau (§6) : le rendre « obligatoire » ou « facultatif » par une règle dédoublerait cette notion et dépendrait de la réponse « Validations ».
- **Effets interdits.** Ils ne sont jamais ajoutés sans décision du propriétaire :
  - changer un état, une étape, une valeur, une date ou un responsable ;
  - créer ou supprimer un élément ;
  - prévenir quelqu'un ;
  - déclencher une autre règle ;
  - viser la sortie d'une étape ou la clôture.

  Raisons : D-08 (décision humaine), D-66 et D-69, §28, et le principe « pas de cascade » relevé par l'étude du marché.

### 5.5 Évaluation

- **Une fonction pure** `resolveObligations(modèle interprété, réponses du projet, décisions enregistrées, historique)` (`src/core/domain`, NEUF).
  - L'**historique** (changements de réponses et décisions, lus dans `events` et filtrés selon les droits du lecteur) n'est une entrée que si la réponse à « Rétroactif » demande d'afficher « devenue obligatoire le … ». Une fonction des seuls réponses et décisions ne peut pas dater une obligation.
  - Le résultat est recalculé à chaque lecture et jamais stocké, comme le niveau d'un risque (`risks/register.ts`, inv. moteur). Changer une réponse ne demande donc aucune migration de données.
- **Ordre.**
  1. Les valeurs par défaut des objets.
  2. Toutes les règles vraies, en un seul passage, sans dépendre de leur ordre.
  3. La résolution des contradictions (§5.6).
- **Pas de cascade, par construction.** Une condition lit des valeurs et des décisions **enregistrées** (§5.2). Un effet ne change que l'obligation ou la présence d'un objet, jamais une valeur ni une décision. Aucun effet ne modifie donc ce qu'une condition lit, et le résultat ne dépend ni de l'ordre ni d'un nombre de tours.
  - La version précédente de ce document affirmait la même garantie sans fixer ce que lit une condition. La relecture a montré le cas : R1 « si P refusé, P' est ajouté » et R2 « si P' accordé, P n'apparaît pas ». Le résultat aurait pu dépendre de l'ordre si « n'apparaît pas » effaçait l'état de P.
  - Avec la sémantique du §5.2, il n'en dépend pas : P garde sa décision.
  - Pour rester **lisible** par une personne, la publication refuse aussi qu'un effet vise un point lu par une condition (bloquant, §5.7).
  - **Essai de propriété** : pour des jeux de règles tirés au hasard, toute permutation des règles donne le même résultat, et deux évaluations des mêmes entrées donnent le même résultat (UC-11).
- **Sémantique figée** avec le format (§4.1).
- **Explication.** Chaque obligation porte les règles qui la justifient, par exemple « obligatoire parce que la criticité est Critique (règle de la méthode « Analyse si critique ») ».
  - L'explication suit le masquage de la fiche du projet pour le compte qui la lit [D] D-60 (14), confirmée par D-114 : un compte qui ne lit pas la question voit « obligatoire selon une règle de la méthode », sans la valeur.
- **Moments d'évaluation.** La même fonction sert à la fiche du projet, au panneau d'étape, à l'évaluation d'un point de validation, à l'aperçu « Ce que la méthode demandera » de la création d'un projet (sur des réponses saisies, sans projet) et à « Essayer ma méthode ». La parité de l'essai avec le moteur est prouvée par essai, comme aujourd'hui (`e-methode-essai-parite.test.ts`).
- **Le passé.** Une décision enregistrée n'est jamais modifiée : `milestone_decisions` est en ajout seul et garde les vérifications du moment (`core/migrations.ts:195-212`). Ce qui se passe quand une obligation apparaît après coup est la question **« Rétroactif »**.
- **Règle impossible à évaluer.** Elle **ne libère jamais** une obligation. Elle est signalée « à vérifier » et inscrite au journal technique (§15). C'est déjà le principe de la condition `linked` (`conditions.ts:101-103`).

### 5.6 Contradictions [P, soumis au propriétaire avec la question « Validations »]

- Deux règles vraies en même temps peuvent avoir des effets opposés sur la même cible. **L'effet le plus exigeant l'emporte** : obligatoire avant facultatif, ajouté avant « n'apparaît pas ». La contradiction est signalée à l'écran.
- Avant publication :
  - des conditions **identiques** avec des effets opposés : **bloquant** ;
  - des conditions qui **peuvent** être vraies ensemble : « à vérifier ».

### 5.7 Contrôles avant publication propres aux règles (§22)

| Constat | Niveau |
|---|---|
| Règle qui cite un objet ou un champ inexistant (règle cassée) | Bloquant |
| Champ utilisé par une règle, puis supprimé (§40) | Bloquant |
| Effet interdit, ou visant la sortie d'une étape ou la clôture | Bloquant |
| Effet qui vise un point de validation lu par une condition | Bloquant |
| `require` ou `make_optional` sur un point de validation | Bloquant (§5.4) |
| Livrable rendu obligatoire par une règle, dont le type n'a pas d'état de catégorie `done` | Bloquant (§4.4) |
| Règle jamais applicable (condition impossible ; reprend `condition-analysis.ts:190`) | À vérifier |
| Règle sans effet | À vérifier |
| Objet absent par défaut qu'aucune règle n'ajoute (livrable inutilisé) | À vérifier |
| Question non obligatoire lue par une règle | À vérifier |
| Contradiction possible | À vérifier |

### 5.8 Modèles de règles (§19)

- **Nature.** Ce sont des données d'exemple **copiées** dans la méthode, sans lien gardé avec le modèle. C'est le même principe que `workflow-models.ts:25-90`.
- **Champ de projet.** Chaque modèle déclare la question dont il a besoin et propose de la créer si elle manque.
- **Premier jeu.** Selon la criticité, le type de projet, le budget, la présence d'un fournisseur, les données personnelles, l'état d'un point de validation. Les exemples sont neutres : aucun sigle propre à une organisation.
- **Nom à l'écran.** « Modèles de règles », et non « Bibliothèque », mot déjà pris par `METHOD_LIBRARY` et par la bibliothèque documentaire.
- **Apport de la méthode DSI.** Elle pourra fournir des modèles **après validation de sa source** (§18), jamais avant.

### 5.9 Vocabulaire

- **Dans le code :** `conditionalRules`, `MethodRuleCondition`, `ObligationEffect`. Ces noms sont distincts de `objectTypes[].rules` (« Contrôles de cohérence ») et du module `rules` (Règles automatiques du Kanban, T12, type `RuleCondition`).
- **À l'écran :** « Si… alors… » ou « Règle de la méthode », jamais « règle » seul, y compris dans les écrans du projet. C'est la consigne déjà écrite côté Kanban (`kanban-rules-messages.ts:3`) [H1 de l'état actuel].

---

## 6. Points de validation (§7, §17)

- **Modèle.**
  - Chaque étape a au plus une **décision de sortie** (`exit`, existante), qui fait passer à l'étape suivante.
  - Elle peut avoir de 0 à N **points intermédiaires** (`points[]`), décidés à tout moment pendant l'étape.
  - La clôture garde son point (`closure`).
- **Niveaux.** Leur sens est la question **« Validations »**. Proposition recommandée :
  - ***information*** : n'empêche jamais d'avancer ;
  - ***obligatoire*** : une décision doit être enregistrée avant la sortie de l'étape ; les prérequis manquants sont signalés sans bloquer ;
  - ***bloquant*** : on ne sort pas sans décision favorable, et les prérequis doivent être remplis, sauf exception justifiée si elle est permise. Un jalon actuel devient « bloquant » : **le comportement existant ne change pas**.
- **Décisions.** Les quatre genres actuels sont gardés : validé, validé avec réserves, refusé, exception (`core/migrations.ts:199`, `core/phases.ts:50-55`). Les motifs obligatoires aussi (`core/phases.ts:310-326`). Un refus de la sortie laisse l'étape courante, comme aujourd'hui (figé par `integration/phases.test.ts`).
- **Exception par point**, et non plus pour tout le jalon (`method.ts:387`).
- **Étape sans point de validation.** Le passage reste une simple décision humaine, sans prérequis (`method.ts:400`). Un document obligatoire de cette étape est **rappelé**, sans bloquer (§4.4) ; ce choix est soumis avec « Validations ».
  - [O] La fenêtre de décision d'une étape sans point propose aujourd'hui « Validé avec réserves » et « Refusé ». Ses mots attendent la réponse « Validations ».
- **Couleur d'étape** (§7) : champ v2 `color`, toujours affichée avec le nom, jamais seule (§31). Son lot est à désigner par le plan.
- **Conditions d'entrée** (§7) [P, reporté]. Ce seraient des prérequis de la décision de sortie de l'étape **précédente**, affichés « pour entrer dans X », et non un concept neuf du moteur. Pour la première étape, ils seraient affichés « à vérifier » à la création du projet.
  - **Priorité basse : hors des premiers lots.** La mission les dit « éventuelles ». Le report est à écrire dans le plan, avec sa raison.
- **Ce qui ne change pas dans cette mission** [H].
  - L'ordre des étapes reste linéaire, avec une seule étape courante (`method.ts:393`, `core/phases.ts:358`).
  - Il n'y a ni étape parallèle ni étape sautée selon une condition. Ces cas sont préparés pour le mode graphique (§17), pas construits.
  - **À revoir par l'analyse d'écart DSI** (§18.3, étape 0). Si la méthode DSI de référence a des étapes selon la criticité, ou des jalons à l'intérieur d'une étape, l'état actuel classe ce manque comme bloquant (B §6).

---

## 7. Versionnement (§23, §26)

| Mission | Stockage | Écran | Sens |
|---|---|---|---|
| Brouillon | `draft` | Brouillon | Modifiable ; jamais écrasé en silence (`baseChecksum`, `core/methods.ts:312-317`) |
| Publiée | `published` | Publiée | Immuable ; proposée aux nouveaux projets |
| Archivée | `deprecated` (valeur gardée ; `CHECK` de `core/migrations.ts:25` inchangé) | « Archivée », boutons « Archiver… » (avec motif) et « Restaurer ». Ces mots remplacent « Déprécier… », « Remettre en service » et « Dépréciée » (`StudioPage.tsx:67-68`, `method-choices.ts:14`). | Plus proposée aux nouveaux projets ni comme cible de migration (`projects.ts:297-300`, `project-migration.ts:79-82`). Les projets qui l'utilisent continuent. Réversible. |
| (brouillon abandonné) | Table `method_draft_archive` (NEUF) | « Archiver ce brouillon », rubrique « Brouillons archivés », « Restaurer » | Remplace le `DELETE` réel (`core/methods.ts:336`). |

**Brouillon archivé [P].**

- **Décision appliquée, pas une hypothèse.** [D] D-64 (1) : « Archiver » est un seul mot, restaurable, sans suppression définitive (D-60 (2) maintenu). La mission emploie « Archiver » (§4) et « Archivée » (§23). D-64 (1) a été répondu à propos du Kanban ; **l'étendre aux brouillons du Studio est une lecture d'ORCH**, cohérente avec ces textes. Ce n'est plus une question au propriétaire. S'il la renverse, seuls la table d'archive et le mot du bouton sont en jeu.
- **Stockage à part.** À l'archivage, la ligne quitte `method_versions` et entre dans `method_draft_archive`, dans la même transaction. Colonnes de la table d'archive :
  - clé et version d'origine ;
  - définition, empreinte et nom ;
  - dates de création ;
  - `archived_at`, `archived_by`, motif facultatif.

  La table est répliquée et de portée espace, comme `method_versions`.
- **Pourquoi une table à part** [V lu]. Gardée dans `method_versions`, la ligne occuperait encore la clé primaire (`method_key`, `version`) :
  - recréer la même version serait refusé (« La version … existe déjà », `core/methods.ts:262-263`) ;
  - la numérotation sauterait, car elle calcule sur toutes les lignes de la clé (`bumpMinor(maxSemver(versions))`, `:247-248`) ;
  - importer la même clé et la même version serait refusé « contenu différent », alors que la personne ne voit aucun brouillon (`:361-368`) ;
  - la reprise d'un projet demanderait de « supprimer » ce brouillon (`projectfile/verify.ts:315`), ce qui deviendrait impossible.
- **Effets.**
  - La numérotation et l'import ne voient plus les brouillons archivés.
  - Le message de `verify.ts:315` devient « … publiez-la ou archivez-la, puis recommencez » : archiver libère la place.
  - Une clé neuve évite aussi les clés des brouillons archivés, pour qu'une restauration tombe rarement en collision.
- **Restaurer.**
  - Le brouillon revient sous sa clé et sa version si elles sont libres.
  - Sinon, il revient comme version suivante de la même méthode (même `method_uid`), ou comme copie sous une clé neuve.
  - L'écran dit lequel.
- **Retour arrière technique.** Deux chemins effacent un brouillon juste créé quand sa première mise à jour échoue : `guided-flow.ts:236-239` et `DraftEditor.tsx:408-413` [V lu]. Avec l'archivage, chaque échec laisserait un brouillon vide archivé. [P] Une seule opération du dorsal, « créer un brouillon avec sa définition » (`createDraft` accepte `definition`, une transaction), supprime ces retours arrière.
- **Compatibilité.**
  - `methods.deleteDraft` reste au contrat pour le rejeu ; sur un poste à jour, il archive.
  - Limite : un poste ancien qui envoie `deleteDraft` a effacé chez lui, alors que le poste à jour archive. C'est un écart accepté tant que l'équipe est arrêtée (RC-3).

**Autres points.**

- **Archiver une méthode entière** [P] : archiver toutes ses versions publiées en une seule opération, avec un seul motif.
- **Immuabilité.** Les déclencheurs et l'empreinte relue sont gardés. Une migration `core.00NN` étend le déclencheur aux colonnes listées au §3.4.
- **« Version actuelle 2.1, brouillon 2.2 ».**
  - La numérotation existe déjà : la version mineure suivante est calculée sur toutes les versions de la clé (`core/methods.ts:247-248`).
  - La publication exige une version supérieure (`:436-439`).
  - L'écran montre les deux côte à côte.
- **Note de version.**
  - [P] Un paramètre facultatif `note` s'ajoute à `methods.publish`, qui ne reçoit aujourd'hui que la clé et la version (`contracts/api/core.ts:234`).
  - La note est rangée dans `release_note`.
  - Elle s'affiche dans la galerie, dans l'écran de migration et dans le fichier portable.
  - Limite entre postes : voir §14 (un poste ancien refuse le paramètre).
- **Nouvelle version depuis une ancienne (§26).** GARDÉE (`createDraft` avec `from`). [V M2 rejoué en B] 1.0.0 donne un brouillon 1.2.0 identique. Le catalogue l'offrira depuis **toute** version, et non plus seulement la plus récente (`StudioPage.tsx:339`).
- **Brouillon modifié sur deux postes.** Sur un poste, `baseChecksum` protège le brouillon. Entre deux postes, la dernière écriture gagne au rejeu (`core/methods.ts:310-311`). Limite acceptée tant que l'équipe est arrêtée (RC-3) et sous D-61 [H].
- **Fermeture pendant une modification (§40).** [P] Garde de fermeture de la fenêtre, avec « Enregistrer », « Quitter sans enregistrer » et « Annuler ».
  - **Pas d'enregistrement automatique.** C'est un **revirement** par rapport à la version précédente de ce document, aligné sur le plan (H-P10) : un enregistrement automatique multiplierait les écritures d'une table répliquée et les conflits de `baseChecksum`.
  - [H, inv. dette] Aujourd'hui, aucun gestionnaire de fermeture n'existe.

---

## 8. Lien projet ↔ version figée (§24)

- **GARDÉ.**
  - Le projet porte `method_key` et `method_version`, avec une clé étrangère.
  - Un projet ne se crée que sur une version publiée non archivée ; la plus récente est proposée par défaut (`core/methods.ts:180-186`).
  - Le projet est toujours interprété avec **sa** version (`methodOf`, appelé dans `core/phases.ts:136-137`).
- **Rien n'est copié dans le projet.** Ses obligations sont calculées à partir de sa version figée, de ses réponses et de ses décisions (§5.5).
- **Méthode proposée par défaut** [P].
  - Aujourd'hui c'est la constante `builtin.simple` (`NewProjectWizard.tsx:24`).
  - Elle deviendra un **réglage de l'espace**, après la réponse « Méthode DSI ». D'ici là, la constante est gardée (H-P13 du plan).
- **Action « Utiliser » de la galerie.** Elle ouvre l'assistant de création de projet, méthode présélectionnée. La création passe toujours par `projects.create` (P2).
- **Éléments de départ, création en une fois** [P].
  - **Aujourd'hui** [V lu] : l'écran crée le projet, puis chaque élément de départ, un appel après l'autre (`NewProjectWizard.tsx:138-146`). Un échec en cours de route laisse un projet à moitié amorcé.
  - **La difficulté.** Une partie des éléments de départ sont des réunions, créées par le module des réunions (`meetings.schedule`, `starter-items.ts:150-169`). Les modules du dorsal sont isolés : un module n'importe que `core` et `backend`, plus des exceptions nominatives fixées par contrat (`scripts/check-boundaries.mjs:9-37`). La session n'expose que les services du noyau (`workspace/session.ts:464-489`). Le noyau ne peut donc pas créer une réunion dans sa transaction.
  - **Proposition.** Un port déclaré dans `BackendModule` et fourni par le seul module des réunions, sur le précédent `meetingGuests` (`types.ts:807`), par exemple « créer les réunions de départ ». `projects.create` l'appelle dans sa transaction.
    - Le droit `meetings.schedule` est contrôlé **élément par élément**, comme aujourd'hui appel par appel ; un `projects.create` atomique ne doit pas contourner cette capacité.
    - Contrat : `types.ts` (COORD) et responsable du module des réunions, par passage annoncé.
  - **Repli**, si le port n'est pas accepté :
    - les éléments du noyau sont créés dans la transaction du projet ;
    - les réunions ensuite, appel par appel, avec un état « éléments de départ incomplets » visible sur le projet et une action « Reprendre ».

    L'atomicité est alors limitée aux éléments du noyau, et c'est écrit.

---

## 9. Migration volontaire d'un projet (§25)

### 9.1 Différences entre deux versions

- [P] Une fonction pure `diffMethods(a, b)` (`src/core/domain`, NEUF) compare **par identifiant** :
  - étapes : ajoutée, retirée, **déplacée**, renommée ;
  - points de validation et prérequis ;
  - livrables, réunions attendues, règles ;
  - types, champs, états, transitions ;
  - rôles, vues, tableau de bord, éléments de départ, blocs de modules.
- Résumé : « + 2 nouveaux livrables · − 1 réunion supprimée · ~ 3 règles modifiées · ~ 1 validation modifiée ».
- La **même** fonction sert au Studio (« Ce qui change » avant publication), à l'import et à la migration.
- Un simple renommage est dit « renommé, sans effet ».
- **Limite** : pour une version v1, les prérequis et transitions sans identifiant sont comparés par contenu (§4.7).

### 9.2 Impacts sur un projet

`planMethodMigration` (`domain/migration.ts:98-201`) est ÉTENDU par des ajouts compatibles à `MigrationPlan` (`entities.ts:201-244`). Il couvre déjà les types, champs, usages, états, contrôles violés et valeurs perdues [V]. S'y ajoutent :

1. **Les étapes devenues inatteignables.**
   - Le plan reçoit l'**état des lignes `project_phases`** du projet (clé, position, statut), et non plus seulement `currentPhase`.
   - Il calcule, dans l'ordre de la nouvelle version :
     - toute étape non passée placée **avant** l'étape en cours, qu'elle soit ajoutée (P1) ou **déplacée** (R2) ;
     - toute étape ajoutée **alors que l'étape en cours est nulle**, parce que toutes les étapes étaient passées (R1) ;
     - [H, déduit du code, non exécuté] toute étape déjà passée placée **après** l'étape en cours : le moteur la remettrait « en cours » au passage suivant (`core/phases.ts:358-361`).
   - Il liste aussi les étapes ajoutées, retirées ou déplacées par rapport à l'étape en cours.
   - Le traitement suit la question **« Migration »** (§9.3).
2. Les obligations qui changent **pour ce projet**, avec ses réponses (résolution avant et après).
3. Les points de validation déjà décidés qui n'existent plus : la décision est gardée et affichée « point retiré dans la version 2 ».
4. Les éléments rattachés à un livrable ou à une réunion retirés : le contenu est gardé, et le rattachement est listé.
5. Les modèles documentaires concernés : l'impact documentaire existe déjà (`documents.checkMethodVersion`).

**Le défaut, requalifié** [V exécuté ; V lu]. Après une migration, une étape non passée peut ne plus être atteignable depuis l'étape en cours. Le projet ne peut alors plus être clôturé, sauf par une exception justifiée si la méthode la permet, et l'étape reste « à venir » pour toujours. Trois cas sont prouvés :

| Cas | Ce que fait la nouvelle version | Résultat relevé (sonde, clôture non dérogeable) |
|---|---|---|
| P1 | ajoute une étape **avant** l'étape en cours | rejoué en B : clôture impossible |
| R1 | toutes les étapes sont passées ; ajoute « bilan » **à la fin** | `blocking=[]` ; étapes `[cadrage passed, realisation passed, cloture passed, bilan pending]` ; étape en cours `null` ; `phasesComplete=false`, `canClose=false` |
| R2 | **déplace** `cloture` en tête | `blocking=[]` ; étapes `[cloture pending, cadrage passed, realisation active]` ; `phasesComplete=false`, `canClose=false` |

- R1 et R2 ont été rejoués pour cette correction, sur `eecede93`. La sonde n'a pas d'assertion : seules comptent les valeurs écrites au journal, reproduites ci-dessus.
- **Causes dans le code** [V lu] :
  - la migration garde l'étape en cours (`project-migration.ts:175`) ;
  - les étapes nouvelles entrent en `pending` (`core/phases.ts:109`) ;
  - seule l'étape en cours se décide (`:344`), et la suivante est `index + 1` (`:358`) ;
  - la clôture exige que toutes les étapes soient passées (`:400`, `:425`) ;
  - une exception ne la débloque que si la clôture est dérogeable (`:310-324`) ;
  - le plan ne bloque que la disparition de l'étape en cours (`domain/migration.ts:134-136`).

### 9.3 Rien n'est perdu

| Donnée (§25) | Protection | État |
|---|---|---|
| Documents validés | Versions immuables du module Documents ; jamais touchées par une migration | GARDÉ |
| Décisions | `milestone_decisions` en ajout seul (déclencheurs `core/migrations.ts:209-212`) | GARDÉ |
| Historique | `events` en ajout seul | GARDÉ |
| Preuves | Vérifications enregistrées avec chaque décision (colonne `checks`) | GARDÉ |
| Données | Valeurs retirées listées (`dataLoss`), gardées dans l'instantané et au Journal, acceptées explicitement | GARDÉ |
| Dates prévues des jalons | `planned_end`, et toutes les colonnes de `project_phases`, dans l'instantané, restaurées au retour arrière (`project-migration.ts:33-39`, `:136`, `:308-320`) | REMPLACÉ. Défaut M1, rejoué en B : 2027-03-01 → `null`. |
| Étapes devenues inatteignables (P1, R1, R2) | Détectées par le plan (§9.2). En attendant la réponse « Migration », une garde temporaire refuse la migration quand la clôture n'est pas dérogeable, et l'annonce « à vérifier » sinon. Avec la réponse recommandée, l'étape est notée « sans objet pour ce projet » (`project_phases.resolution`), et la clôture compte les étapes « passées **ou** sans objet » (`core/phases.ts:400`, `:425`). | REMPLACÉ. Défauts P1, R1 et R2 prouvés. |

### 9.4 Retour arrière

- Il est GARDÉ, tant que rien n'a bougé (`project-migration.ts:231-235`, inv. modèle).
- Le défaut M1 est corrigé.
- NEUF : un essai « migration puis retour arrière » vérifie que les tables du projet sont identiques avant et après, Journal mis à part.

### 9.5 Volontaire, projet par projet [H]

- **Aucune migration en masse.** L'étude du marché la classe parmi les pratiques à éviter (Process Street, monday).
- [P] Un avis « Nouvelle version disponible » sur le projet, désactivable.
- Le changement vers une **copie** de la méthode (REV-ST-1) est GARDÉ.
- [P] Les modèles documentaires suivent la filiation de la copie. Aujourd'hui, ils sont liés à la seule clé (`documents/service.ts:1408`, `:1975`, `:3435`), d'où STU-5 b. Le module Documents en a la charge.

---

## 10. Format portable (§27)

### 10.1 Ce qu'on garde

- `project-os/method-pack` v1 (`pack.ts`) reste lisible pour toujours.
- [P] **Export.**
  - L'export produit un fichier v2 par défaut, qui porte la note, la filiation et les dépendances.
  - « Plus d'options ▸ Pour une version plus ancienne de Project OS » produit un pack v1, seulement pour une méthode v1, sans note, sans filiation ni dépendances. Un logiciel plus ancien peut ainsi l'importer.

### 10.2 Enveloppe v2 [P]

```json
{
  "format": "project-os/method-pack", "formatVersion": 2,
  "exportedAt": "2026-11-03T10:00:00.000Z",
  "exportedBy": "nom, ou vide avec « Exporter sans mon nom »",
  "software": { "name": "Project OS", "version": "0.10.0" },
  "requires": { "methodFormat": 2, "modules": ["meetings", "risks"] },
  "method": { "…": "définition v1 ou v2, telle qu'elle est stockée" },
  "methodChecksum": "SHA-256 canonique de method (= method_versions.checksum)",
  "release": { "publishedAt": "…", "note": "…" },
  "about": { "appliesTo": "…" },
  "lineage": { "uid": "…", "derivedFrom": { "key": "…", "version": "…" } },
  "dependencies": [
    { "kind": "document_template", "name": "Note de cadrage", "format": "docx", "typeKey": "…",
      "deliverable": "liv_…", "sha256": "…", "size": 48213 }
  ],
  "checksum": "SHA-256 canonique de toute l'enveloppe, sans checksum ni signature",
  "signature": { "alg": "ed25519", "publicKey": "…", "signer": "…", "value": "…" }
}
```

- **Empreinte.** Elle couvre **toute l'enveloppe**, comme le pack d'éléments (`core/packs/format.ts:9-11`). Aujourd'hui, l'auteur et la date sont hors empreinte (`pack.ts:54`).
- **Filiation et identité.** `lineage` transporte la filiation, aujourd'hui perdue à l'export (O-STU-7), et l'identifiant universel (§4.7).
- **`exportedBy`** désigne la personne qui exporte, pas l'auteur de la méthode (`studio/packs.ts:46-50`). [O] Joindre l'auteur d'origine, avec son accord.
- **Exigences.** `requires.modules` liste les modules dont la méthode porte un bloc, pour que l'import dise « module absent » plutôt qu'une erreur de structure. Pas de version par bloc (§3.2).
- **Dépendances.**
  - Les modèles documentaires associés à la méthode sont désignés **par empreinte**, comme dans le pack d'éléments (`format.ts:69-74`). Aucun identifiant de ligne de l'espace n'est transporté.
  - [P] Le contenu du fichier peut être joint plus tard, dans une borne. Il passe alors par l'inspection du module Documents, qui refuse le contenu actif, et il est rangé par empreinte dans le magasin de contenu : aucun chemin n'est tiré du fichier.
  - [O] Un conteneur ZIP si la taille l'exige.
- **Taille.** La définition canonique est bornée à 1,75 Mio (§4.8), ce qui garde le fichier indenté sous la borne d'import.

### 10.3 Avant import, dans cet ordre

1. Taille, dans la borne.
2. JSON.
3. Garde d'entrée (§4.8).
4. Enveloppe : `formatVersion` connu, sinon une phrase en français.
5. Empreinte. Signature : valide, invalide (refus) ou absente (« auteur non vérifié »).
6. Définition : lecteur v1/v2, `formatVersion` connu.
7. Exigences : modules connus.
8. Dépendances : modèle présent par empreinte, joint, ou manquant (« à vérifier », non bloquant).
9. Collisions.
   - Préfixes réservés `builtin.` et `pret.` : l'entrée doit être exactement celle du logiciel installé (existant, `core/methods.ts:353-358`, `:406-417`).
   - Même clé, même version, même empreinte : rien.
   - Même clé, même version, empreinte différente : refus, avec une clé de remplacement proposée (existant, `studio/packs.ts:88-191`).
   - Même clé, version nouvelle, les **deux** identifiants universels connus et égaux : « nouvelle version de la même méthode ».
   - Même clé, les deux identifiants connus et différents : autre méthode, nouvelle clé proposée.
   - Même clé, un identifiant au moins **inconnu** (pack v1, méthode fournie ou ancienne, méthode reçue par un fichier de projet) : comportement actuel, la clé fait foi et la version s'ajoute à cette clé. S'y ajoute la mention « à vérifier : impossible de confirmer qu'il s'agit de la même méthode ».
10. **Analyse, avec la barre de la publication** : zéro bloquant, blocs de modules compris. Corrige `core/methods.ts:385-386`.
11. Aperçu :
    - contenu ;
    - **ce qui change** par rapport à la version locale la plus proche ;
    - analyse ;
    - dépendances ;
    - signature.
12. Import en **une seule transaction** : rien n'est écrit en cas d'échec (§27).
13. Journal, sans chemin ni nom de fichier.

- **Message à corriger** [P]. « Le pack a été modifié après son export » (`pack.ts:102-106`) devient « Le fichier est abîmé ou a été modifié. » Un SHA-256 sans secret n'authentifie personne.
- **Signature éventuelle** [P]. Elle reprend le mécanisme Ed25519 du fichier du projet et ses « personnes reconnues » (`core/contracts/project-signature.ts`), en accord avec son responsable.
  - [H] Un fichier non signé reste importable, comme aujourd'hui.
  - [O] Refuser les fichiers non signés serait une règle de sécurité, à proposer au propriétaire plus tard.
- **Import depuis un document** (§14) : hors de cette architecture. Il ferait reconstruire une méthode de façon approximative.

---

## 11. Sécurité (§28)

| Menace (§28) | Existant [V] | Cible [P] |
|---|---|---|
| Injection, exécution de code | Interpréteur fermé (`conditions.ts:172-238`) ; formules déclaratives (`method.ts:176-206`) ; requêtes SQL paramétrées ; seul `new Function` du dépôt dans l'hôte d'extensions, sous CSP (`sandbox-page.ts:161`, inv. dette) | Opérateurs et effets en listes fermées ; aucun opérateur nouveau à l'exécution ; motifs construits par l'application, jamais par le fichier |
| XSS | Aucun `dangerouslySetInnerHTML` dans le Studio ; CSP `script-src 'self'` (`index.html:7`) ; `contextIsolation`, `sandbox`, sans `nodeIntegration` (`main.ts:115-117`) | Gardé ; les textes d'une méthode sont toujours rendus comme du texte |
| Fichier corrompu | JSON refusé proprement (`pack.ts:76-80`) ; empreinte | Garde d'entrée avant zod, donc plus aucun `RangeError` rendu en `INTERNAL` ; écriture atomique gardée (`studio/packs.ts:52-60`) |
| Path traversal | `requireAbsolute`, `refuseInsideDirectory` (`studio/packs.ts:34-35`) | Aucun chemin construit depuis le contenu ; modèles rangés par empreinte |
| Import malveillant | Schémas stricts ; taille 5 Mio | Bornes de profondeur et de nombre (§4.8) ; clés interdites ; barre de la publication à l'import d'un fichier de méthode (§12) |
| Fichiers documentaires malveillants | Analyseur XML sans DTD, détection du contenu actif (module Documents) | Tout modèle joint à un fichier de méthode passe par cette inspection ; contenu actif refusé |
| Sérialisation | JSON seulement ; empreinte canonique | `sortKeys` traite une clé propre `__proto__` (`canonical.ts:8-13`) ; clé refusée en amont par la garde |
| Droits d'accès | Catalogue : lecture pour tous ; brouillons en écriture ; publier, archiver et importer en administration (`catalog.ts:183-192`, `:273-275`) | Nouvelles méthodes d'API inscrites au catalogue : archiver un brouillon en écriture ; archiver une méthode en administration ; différences en lecture. **Boutons selon le droit** : [D] REV-ST-3 (b), « boutons absents sans droit », actée par « Tout acter » (`docs/revue/REVUE_2026-10-20.md:149`). Les droits par défaut restent ceux de REV-ST-2 (`:148`). RC-2 (« on a surement plus besoin de droit », `RECADRAGE_2026-10-25.md:16`) annonce une révision possible de la **grille** des droits, pas de ce principe : tant que la grille n'est pas revue, un bouton dont le droit manque est absent. Dans un espace d'une seule personne, l'administrateur voit tout. [O] Lecture de RC-2 à confirmer par ORCH, sans bloquer le principe. |
| D-60 (14), confirmée par D-114 | `methods.list` et `methods.get`, permis à tout compte, rendent `projectCount` pour **tous** les projets (`core/methods.ts:49`, `:83` ; `catalog.ts:183-184`). Le texte « N sur M conforme(s) » compte tous les éléments (`domain/phases.ts:48`), alors que seul `failing` est filtré (`access/service.ts:1409-1411`). | Nombre limité aux projets lisibles par le compte, ou masqué. Textes de prérequis (`all_items` et `min_items`) calculés après filtrage. Pour le drapeau `ok`, un compte partiel voit « vérification incomplète : éléments non visibles ». Compte « N sur M fournis » des livrables calculé après filtrage. Explications de règle soumises au masquage de la fiche. À prouver par des essais. Les événements de méthode au Journal sont déjà réservés à l'administrateur (`backup/audit.ts:6-8`). |
| Modifications non autorisées | Autorité dans le dorsal ; déclencheurs d'immuabilité | Déclencheur étendu (§3.4) ; la garde d'entrée et le schéma ne sont **jamais** levés au rejeu (`callInfo().replayed`, `core/methods.ts:237`, `:312`) |
| Manipulation de versions | Version croissante à la publication (`core/methods.ts:436-439`) ; empreinte relue | Identifiant universel et filiation dans l'enveloppe couverte par l'empreinte ; signature facultative |
| Journaux avec données sensibles | Le Journal de l'export garde le chemin local complet (`studio/packs.ts:65-67`) | Journal **sans chemin ni nom de fichier** (un nom de fichier peut porter un nom de personne ou de projet) ; règles du journal technique (§15) |
| Fichier du projet reçu | Colonnes `…_id` contrôlées comme UUID d'une ligne du fichier (`projectfile/verify.ts:55`, `:194`, `:203`) ; `entity_id` d'un événement de projet = UUID (`:244`) | Aucune colonne neuve en `…_id` hors UUID (d'où `point_key`) ; tout événement neuf de projet garde un `entity_id` UUID (§14) |
| Déni de service | Le dorsal tourne dans le processus principal (`main.ts:343`) : 373 ms pour une méthode de 9,8 Mio (inv. dette) | Les bornes plafonnent le temps de validation ; [O] processus séparé si la mesure le justifie |

---

## 12. Intégrité (§29)

- **Une seule porte d'écriture.** Toute écriture d'une définition passe par le dorsal (`src/backend/modules/core/methods.ts`), avec le niveau d'exigence voulu :

| Opération | Exigence |
|---|---|
| `createDraft`, `updateDraft` | Garde d'entrée (a) et (b), structure (zod), borne de taille |
| `publish` | Analyse complète, zéro bloquant |
| `importDefinition` d'un fichier de méthode ; ajout depuis la bibliothèque | Analyse complète, zéro bloquant |
| Méthode reçue dans un **fichier de projet** (`projectfile/take.ts:176`, `apply.ts:74`) | Garde d'entrée (déjà appliquée au fichier du projet : `findForbiddenKey`), structure, empreinte. Les **nouveaux** constats bloquants (P3, contrôle « erreur » impossible, blocs de modules invalides) sont affichés « à vérifier », **jamais bloquants**. Cette version a été publiée ailleurs, sous les règles d'alors ; la bloquer empêcherait de reprendre un projet (relais D-61). Le couplage existant des préfixes `builtin.` et `pret.` est gardé (§14). |
| Rejeu d'un autre poste | Toléré pour converger, comme aujourd'hui ; la garde et la structure s'appliquent toujours ; inscrit au journal technique |

- L'écran appelle `methods.validate` côté dorsal ; il n'est jamais la seule barrière.
- **Constats bloquants** (§22), en plus des erreurs de validation actuelles :
  - **aucun parcours possible**, par exemple un point bloquant dont les prérequis ne peuvent jamais être remplis (P3) ;
  - contrôle « erreur » impossible (`simulation.ts:15`) ;
  - règle cassée, effet interdit, point lu par une condition et visé par un effet (§5.7) ;
  - **livrable obligatoire jamais vérifié**, traduction du « livrable obligatoire sans étape » du §22. Cela vise un livrable obligatoire, ou rendu obligatoire par une règle :
    - dont l'étape ou le point n'existe pas ;
    - ou dont le point est « pour information » ;
    - ou dont le type n'a pas d'état de catégorie `done` (§4.4).

    `phase: null` (« vérifié à la clôture ») est **valide**. Un essai par cas.
  - identifiant en double ;
  - contradiction certaine ;
  - **méthode vide** (aucun type et aucune étape) [P]. **C'est un changement de comportement** : aujourd'hui, une méthode vide est publiable (« méthode vide : ok=true », `robust2-resultats.txt`, inv. dette). La méthode vierge n'est pas vide : elle a un type (`blank-1.1.0.ts:18`) [V lu]. On contrôle d'abord que les 19 méthodes fournies passent.
  - [H] Un « cycle sans issue » (`trapped_cycle`) passe de « à vérifier » à bloquant **seulement si** aucune des 19 méthodes fournies ne le déclenche. À contrôler dans le lot, car une copie doit rester publiable.
- **À vérifier** : étape vide, aucune validation, règle jamais applicable, livrable inutilisé, document non associé, étape très chargée, question non obligatoire lue par une règle, modèle documentaire associé à une autre clé ou à un autre type.
- **Transactions.** Chaque écriture se fait dans `s.tx(...)`, comme aujourd'hui.
- **Durcissement sans effet rétroactif.** Il ne change aucune version publiée, et il ne bloque jamais une version publiée ailleurs qui arrive par un fichier de projet (H-A12).

---

## 13. Sauvegarde et restauration (§30)

| À sauvegarder (§30) | Où cela vit [V] | Dans l'archive `.posbackup` ? |
|---|---|---|
| Méthodes, versions, brouillons, brouillons archivés, notes | `method_versions` et `method_draft_archive` dans `workspace.sqlite` | Oui, par l'instantané `VACUUM INTO` (`backup/archive.ts:6`, `:368`) |
| Relations projet ↔ version, décisions, historique, migrations | Tables du noyau | Oui |
| Modèles documentaires (fiches et associations) | `document_templates` et leurs versions, dans la base | Oui |
| Fichiers des modèles | `files/documents/modeles/` | **Oui, sauf si** le « Dossier des documents » du poste est un partage de l'entreprise. Ces fichiers sont alors hors de l'archive et sauvegardés par l'entreprise (`documents/folder.ts:2-4`, `:10` ; message `archive.ts:268-271`). |
| Configuration nécessaire | Réglages de l'espace dans la base ; réglages du poste hors espace (`settings.json`) | La méthode proposée par défaut, le jour où elle devient un réglage de l'espace (§8), ira dans la base : oui |

- [P] Quand un modèle d'une méthode est rangé dans le dossier partagé, le Studio et la sauvegarde le **disent**. La méthode reste restaurable, mais ses modèles dépendent de la sauvegarde de ce dossier.
- **NEUF : essai d'intégration « restauration complète du Studio ».**
  - Préparer : méthodes v1 et v2, brouillon, brouillon archivé, version archivée, note, modèle, projet migré, décision de point, élément rattaché.
  - Sauvegarder, puis restaurer dans un dossier vide et « comme copie ».
  - Comparer les listes, les empreintes, les décisions, les migrations et les fichiers de modèles.
- **Interruption pendant une sauvegarde (§40).** Déjà couverte par la conception : dossier temporaire puis renommage final (`archive.ts:9-10`).
- **Migrations de base.** Elles sont précédées de la sauvegarde automatique existante.

---

## 14. Réplication d'équipe, compatibilité entre postes et fichier du projet

- **Tables répliquées [V].** `method_versions`, `projects`, `items`, `project_phases`, `milestone_decisions` et `project_migrations` sont répliquées (`core/index.ts:18-26`). La table neuve `method_draft_archive` le sera aussi, de portée espace ; elle est à classer dans l'inventaire des tables.
- **Équipe arrêtée (RC-3).** Aucune fonction d'équipe n'est ajoutée. La règle est de ne rien casser **entre postes qui ont le même contrat** :
  - chaque colonne nouvelle est nulle par défaut ;
  - **un paramètre ou une méthode d'API nouveaux ne passent pas sur un poste plus ancien** [V lu]. Les paramètres sont des objets stricts (`methodRef = z.strictObject(…)`, `contracts/api/core.ts:35` ; `'methods.publish': methodRef`, `:234`), validés aussi au rejeu (`schema.safeParse(rawParams)` dans `dispatch`, `backend/api/dispatcher.ts:256-262`). Une méthode inconnue rend `UNSUPPORTED` (`:258-260`). Un poste ancien refuserait donc `methods.publish` reçu avec `note`.

    La compatibilité suppose les mêmes contrats des deux côtés, comme le fichier du projet suppose les mêmes migrations (D-67, choix d'ORCH réversible, `DECISIONS.md:75`). C'est une limite acceptée tant que l'équipe est arrêtée.
  - [O] Une lecture tolérante des paramètres au rejeu, à décider par le responsable de la synchronisation quand elle reprendra.
- **Une définition v2 ne doit pas atteindre un poste qui ne sait pas la lire.** Il y a trois chemins (question « Format ») :
  1. **Fichiers** (fichier de méthode, fichier de projet) : refus net.
     - Un pack v2 est refusé par l'enveloppe ; le message actuel dit déjà « mettez à jour Project OS » (`pack.ts:85-90`) [V lu].
     - Un `.posprojet` qui embarque une définition v2 est refusé par le schéma v1 de la définition (`projectfile/verify.ts:344`, `formatVersion` littéral 1) [V lu, effet sur un poste ancien déduit], et par la liste des migrations (D-67).
  2. **Copie de l'espace, restauration d'une sauvegarde, réplication.** Un poste ancien lit une définition déjà stockée **sans schéma** et ignore ce qu'il ne connaît pas : `parseDefinition` fait `JSON.parse` sans contrôle (`core/methods.ts:118-133`). C'est le comportement documenté (`docs/CONTRACTS.md:291` : « une version antérieure lit la définition enregistrée sans schéma et ignore la durée »).
     - La protection repose sur une **règle de construction** [P] : toute version du logiciel qui sait écrire une définition v2 apporte au moins une migration de base nouvelle (le plan prévoit `core.0014` avant le contrat v2). Un poste plus ancien refuse alors l'espace en entier (`WORKSPACE_TOO_NEW`, `db/migrations.ts:37-44`).
     - Un essai vérifie la règle.
     - La réplication est arrêtée ; si elle reprend, elle devra refuser de même un poste plus ancien [O].
  3. **Postes déjà en 0.9.0.** Ils ne connaissent pas le nouveau message. Ils refusent avec le leur, et ne peuvent pas afficher la phrase promise au §4.2.
- **Lecture qui écrit.** Elle est retirée (§3.6). [H] Son effet entre postes n'a pas été vérifié.
- **Fichier du projet `.posprojet`.**
  - Il embarque la définition (`project-file.ts:221-222`), pas la ligne de `method_versions` : une définition v2 voyage avec le projet, mais l'identifiant universel et la filiation ne voyagent pas (§4.7).
  - Le lecteur v1/v2 la valide.
  - **Colonnes neuves de portée projet.** Aucune ne finit par `_id` si elle ne contient pas l'UUID d'une ligne du fichier (`verify.ts:55`, `:194`, `:203`), d'où `milestone_decisions.point_key`. Tout événement neuf d'un projet garde un `entity_id` UUID (`:244`).
  - **Règle** [P] : toute colonne neuve d'une table de portée projet passe un essai « donner, puis reprendre un projet ». Cet essai porte une décision de point, un élément rattaché (`items.method_element`) et une étape « sans objet ».
- **Couplage au logiciel.** Il est GARDÉ pour `builtin.` et `pret.`. Un projet dont la méthode `pret.*` diffère de celle du logiciel, ou n'existe pas dans le logiciel, est refusé : « … mettez Project OS à jour, puis recommencez » (`projectfile/verify.ts:303-311`) [V lu].
  - Une entrée `pret.*` ne reçoit pas de nouvelle version dans un espace : elle se copie seulement (`core/methods.ts:243-244`). Son import exige l'entrée exacte de la bibliothèque du logiciel installé (`:406-417`) [V lu].
  - Une méthode **à clé non réservée** voyage librement : absente, elle entre avec le projet ; présente avec la même empreinte, rien ne change (`verify.ts:313-316`).
  - D'où la forme recommandée pour la méthode DSI (question « Méthode DSI »).
- **Packs d'éléments** (`packs.record`, DOC-3) : inchangés.

---

## 15. Observabilité (§47)

**Existant [V]**
- Le Journal fonctionnel (`events`) est en ajout seul. Les événements de méthode ne sont lisibles que par l'administrateur (`backup/audit.ts:6-8`).
- Une erreur inattendue est écrite sur la sortie d'erreur (`backend/api/dispatcher.ts:377`), **sans être conservée**.
- **Aucun journal technique local** : le seul `appendFileSync` de `src/main` sert aux rappels de bureau (`desktop-reminders.ts:121`).

**Cible : journal technique du poste [P]**

- **Emplacement.**
  - Dans le dossier de données de l'application, sur le poste.
  - **Hors de l'espace** : ni répliqué, ni sauvegardé, ni dans un `.posprojet`.
  - Rotation bornée, par exemple 5 fichiers de 1 Mio. Une ligne JSON par événement.
- **Événements.**

| Domaine | Ce qui est noté |
|---|---|
| Chargement | Empreinte invalide (`WORKSPACE_INVALID`), format trop récent ou inconnu (§4.2) |
| Validation et publication | Nombre de bloquants, codes et chemins des constats |
| Migration | Plan bloqué, échec, retour arrière |
| Import | Famille de refus, taille, versions de format |
| Sauvegarde et restauration | Code d'erreur |
| Règle | Règle impossible à évaluer : identifiant de la règle et de la cible |

- **Permis** : horodatage, code, `clé@version` de la méthode, identifiants techniques, nombres, durées, chemins de constat (`phases[2].points[0]`).
- **Interdit** :
  - valeurs de champs ;
  - titres ;
  - noms de projets et de personnes ;
  - textes saisis ;
  - contenu de documents ;
  - chemins complets et noms de fichiers.
- **Consultation.** « Exporter le journal technique », pour l'assistance. Rien n'est envoyé : aucun réseau.
- **Journal fonctionnel.** Il est GARDÉ, avec de nouvelles actions : `archived`, `restored`, `draft_archived`, `draft_restored`, et la note de version dans `published`. Lui non plus ne garde ni chemin ni nom de fichier.
  - Limite : les anciens événements gardent leur résumé enregistré (« dépréciée », « Jalon « … » »), à côté des nouveaux mots.

---

## 16. Performance (§33)

**Existant** (inv. dette, `perf-resultats.txt`, non relancé)

- Validation : 21 à 25 ms.
- Publication : 28 à 37 ms.
- `parsePack` : 29 à 32 ms.
- **Calcul des jalons.**
  - Variante A : 756 ms pour 30 jalons plus la clôture, 4 000 éléments et 260 prérequis.
  - Variante B : 5,7 ms avec 30 prérequis.
  - Le coût suit le nombre de prérequis × éléments.
  - Un seul jalon est évalué par appel (§3.5), soit environ 24 ms dans le pire cas mesuré [H, extrapolé]. Le seuil du plan, « un jalon ≤ 100 ms », est donc probablement déjà tenu.
- Les écrans ne sont pas mesurés [O].

**Cible [P]**
- Modèle interprété indexé, mis en cache par version immuable (le cache `core/methods.ts:120-131` existe), réservé au moteur.
- Résolution des règles en temps proportionnel au nombre de règles et de nœuds, borné.
- `canonicalJson` n'est plus recalculé à chaque rendu de l'éditeur (`DraftEditor.tsx:259`, inv. dette).
- **Aucune réécriture du calcul des jalons sans mesure d'un jalon** (`SM-00b`) qui dépasse un seuil (P12).

Les seuils chiffrés et le jeu de mesure à l'écran sont dans le plan (étape D).

---

## 17. Préparation du mode graphique (§20), sans le construire

- **La liste reste la source de vérité ; le graphe est une vue calculée.** C'est la leçon du piège Jira : deux modèles qui ne se convertissent pas.
- **Aucune position graphique dans la définition.**
  - Le placement est automatique.
  - Si des positions manuelles venaient un jour, elles iraient dans un bloc de présentation séparé, ignoré par le moteur et par le calcul des impacts.
- **Ce qu'un graphe montrera sans concept nouveau :**
  - les étapes en suite ;
  - les points de validation sur la frise ;
  - les règles comme embranchements « si / sinon » ;
  - les transitions des flux d'éléments, qui forment déjà un graphe (`method.ts:227-258`).
- **Étapes conditionnelles ou parallèles** (le schéma « A / B » du §20) : hors de cette mission [H, à revoir par l'analyse d'écart DSI].
  - Aucun champ du type `appliesWhen` n'entre dans le schéma tant que le moteur ne l'exécute pas.
  - Le §61 interdit les fonctions fictives.
- **Composants candidats, non adoptés** [P] (inv. marché technique) :
  - `@xyflow/react` (MIT) et `@dagrejs/dagre` (MIT). Les licences de ces deux paquets ont été lues par l'inventaire. **Leurs dépendances transitives ne l'ont pas été** : `@xyflow/system`, modules `d3-*`, `zustand`, `classcat`, licences à lire.
  - Ils sont **présentés au propriétaire avant toute adoption**, au moment où le mode graphique sera lancé. C'est la règle 0 (R-52, `docs/DEPENDENCIES.md:173-175`), sur le précédent Q-23 (`scripts/licences-lib.mjs:11`).
  - La version visée est nommée ce jour-là, avec au moins deux semaines d'âge.
  - Réglages à surcharger : suppression par la touche Retour arrière (contraire à D-64), lien vers reactflow.dev, textes d'accessibilité en anglais.
  - Inscriptions `SHIPPED` et `SCOPED_EXTERNAL` (`scripts/dependency-scopes.mjs:21-27`) et revue consignée dans `docs/DEPENDENCIES.md` (règles 0 à 4, `:171-181`).
  - elkjs (EPL-2.0 OR GPL-3.0) : inutile ; à soumettre au propriétaire si un jour il le devenait.

---

## 18. Méthode DSI : conversion en donnée et preuve d'équivalence (§38, §41)

### 18.1 État [V]

- Aucune méthode DSI n'existe dans `src/`, dans l'historique ni dans les branches.
- **Aucune source n'est désignée.**
  - Le point A7 (`docs/ANALYSE.md:124`) pose la question de la source, avec la règle de travail « ne rien construire tant qu'une source officielle n'est pas désignée ». C'est un point ouvert, pas une réponse du propriétaire.
  - Règle de la maison (`CLAUDE.md`) : ne pas inventer de règle métier Exempleville à partir d'une ancienne archive.
- Seul existe le pack brouillon `docs/packs/reunions-projet-brouillon.pack.json`, non validé (D-36).
- L'archive FPD V1.96.0 est hors du dépôt et contient un mot de passe administrateur par défaut. Elle n'est **pas** proposée comme source, sauf désignation expresse du propriétaire.
- Une compétence nommée « methodo-projet » (« Méthodologie projet IT en 10 phases de la DSI Mairie de Exempleville ») figure dans l'environnement de cette session [V, liste des compétences]. Elle ne vaut source que si le propriétaire la désigne. Rien n'en est tiré avant cette désignation (question « Méthode DSI »).

### 18.2 Forme cible

- La méthode DSI est une **donnée** : un fichier de méthode.
- Elle n'est jamais une règle du noyau (D-09) et reste **facultative** [D] : « la méthodologie Exempleville reste un pack facultatif, jamais une règle du noyau » (rappel de D-133).
- Elle n'est **jamais installée d'office** dans chaque espace : ce serait contraire à ce rappel.
- `Expression_Besoin` n'y revient pas. La garde `tests/unit/stu-bibliotheque.test.ts:116-118` est étendue à ce fichier.
- **Forme recommandée** [P, question « Méthode DSI »] : un fichier de méthode, à **clé non réservée** (hors `builtin.` et `pret.`), livré à côté du logiciel et ajouté à l'espace **sur demande**.
  - Il se comporte ensuite comme une méthode de l'espace.
  - Une nouvelle version s'ajoute en important un fichier plus récent, sans attendre une mise à jour du logiciel (`importDefinition` ajoute une version à une clé existante).
  - Un projet qui l'utilise voyage librement entre les postes (§14).
  - C'est dans l'esprit du choix « sur demande » du propriétaire pour les huit méthodes prêtes à l'emploi (Q-STU-6, 2026-10-23). L'étendre à la méthode DSI est une proposition, pas une décision.
- **Autre forme possible** : une entrée des « Méthodes prêtes à l'emploi » (`pret.*`). Elle est **liée à la version du logiciel** :
  - elle est compilée dans le logiciel (`library/index.ts:1-8`, `:30-39`) ;
  - une correction demande une nouvelle version du logiciel ;
  - on ne peut que la copier, pas lui donner une nouvelle version (`core/methods.ts:243-244`) ;
  - un projet qui l'utilise est refusé par un poste dont le logiciel n'a pas exactement la même entrée (`verify.ts:306-311`) [V lu].

### 18.3 Chaîne de conversion reproductible, une fois la source désignée [P]

0. **Analyse d'écart DSI ↔ format v2**, dès que la source est désignée et **avant de figer le format**. Elle vérifie que la méthode s'exprime avec les objets du §4.4 : étapes selon la criticité, jalons à l'intérieur d'une étape, réunions, règles. Un manque découvert ici est corrigé dans la révision du contrat v2 (§4.1). Le même manque découvert en fin de chantier imposerait un format 3.
1. **Source figée.** Les fichiers désignés par le propriétaire ; leur empreinte SHA-256 est notée. Une source qui contient du code est lue comme du texte, **jamais exécutée**.
2. **Table de correspondance**, en fichier de données relu. Chaque élément cible (étape, point, livrable, réunion, règle, niveau de criticité) cite sa source : fichier:ligne, ou paragraphe d'un document.
   - Un élément sans source n'est pas créé, ou il est marqué « à valider », sur le modèle du pack brouillon (D-36).
   - Rien n'est reconstruit de façon approximative (§41).
3. **Script de conversion** (`scripts/`, Node, sans réseau) : source → fichier de méthode. Relancé, il produit le même fichier, avec la même empreinte.
4. **Analyse** : zéro bloquant.
5. **Oracle.** Des tableaux de scénarios attendus, rédigés depuis la source et **validés par le propriétaire**. Pour chaque niveau de criticité et chaque réponse qui compte (données personnelles, fournisseur, budget…), ils listent :
   - les étapes ;
   - les points de validation et leur niveau ;
   - les livrables obligatoires ;
   - les réunions ;
   - les obligations.
6. **Essai de non-régression (§38).** Le moteur résout chaque scénario. Toute différence avec l'oracle fait échouer l'essai, ou entre au **registre des écarts expliqués**, validé par le propriétaire.
7. **« Ancienne représentation contre nouvelle » (§41).** Un tableau de comparaison produit par le script, source contre cible, joint au rapport du lot.

### 18.4 Bibliothèque de règles DSI (§19)

Elle est tirée de la même table de correspondance, après validation. Jamais avant.

---

## 19. Compatibilité des anciens projets et des anciennes méthodes

- **Les versions v1 restent lisibles pour toujours et ne sont jamais réécrites.** Les empreintes épinglées par `tests/unit/builtin-frozen.test.ts` et `tests/unit/stu-bibliotheque.test.ts` ne bougent pas.
- **Une version v1 est interprétée exactement comme aujourd'hui** : sortie bloquante, aucune règle, `all_items` inchangé. La preuve repose sur deux choses :
  - un **essai de parité** sur les 19 méthodes fournies et des projets d'essai, dont les résultats de référence sont relevés **avant** la refonte du moteur ;
  - la suite existante : 576 fichiers d'essais citent une méthode fournie (inv. moteur).
- **Copier une méthode v1 donne une méthode v1.** Le contenu est le même, hors `key`, `version` et `name`. L'empreinte d'un import identique ne change pas (§4.2). Un essai le vérifie.
- **Mise à jour du logiciel.** Elle n'écrit dans les projets que des migrations de schéma additives : des colonnes nulles et une table neuve.
  - Un espace mis à jour ne se rouvre plus avec une version plus ancienne (`WORKSPACE_TOO_NEW`, `db/migrations.ts:37-44`). C'est déjà le cas avec `core.0012` (D-60 (1)).
  - À écrire dans la note de version du logiciel.
- **Fichiers portables.** Un pack v1 reste importable. Un pack v2 est refusé proprement par un logiciel plus ancien (`pack.ts:85-90`).
- **Méthodes existantes.** Les méthodes de bibliothèque déjà ajoutées (`origin` imported, `core/methods.ts:373`) et les brouillons existants restent en v1, jusqu'au premier objet neuf pour un brouillon. Elles n'ont pas d'identifiant universel (règle de collision au §10.3).

---

## 20. Recommandations reprises des études

Seuls des mécanismes sont repris, jamais du code. Les comportements des concurrents sont marqués [W] dans l'inventaire du marché UX : ce sont des résumés de recherche de pages officielles, pages non chargées.

| Mécanisme | Inspiré de | Où dans cette architecture |
|---|---|---|
| Adapter une méthode existante d'abord | Galeries de Pipefy, monday, Notion | Galerie (§3.1) |
| Frise = liste ordonnée, pas de canvas | Process Street, Pipefy | §3.1, §17 |
| Questions du projet, seules entrées des règles | Formulaire de lancement de Tallyfy, formulaire de départ de Pipefy | §5.2 |
| Phrases à trous, effets fermés | Tallyfy, recettes monday | §5.3, §5.4 |
| ET dans un bloc, OU entre blocs | Pipefy (et le contre-exemple de Tallyfy) | §5.3 |
| Page « Ce qui dépend d'une condition » | Onglet « Hidden » de Process Street | §3.1 (index inverse de la résolution) |
| Ne jamais toucher ce qui est fait | Tallyfy | §5.5, question « Rétroactif » |
| Raison visible plutôt que passage masqué | « Validate » de Jira | §5.5 (explications), garde D-60 (14) |
| Note de version et « ce qui change » | Modèles gérés de monday | §7, §9.1 |
| Pas de migration en masse | Contre-exemples Process Street, monday | §9.5 |
| Pas de cascade | Notion | §5.5 |
| Rien ne se termine seul | Contre-exemple « Expiring » de Tallyfy | §5.4 (effets interdits) |
| Un modèle, deux niveaux d'affichage | Contre-exemple Jira | §2 (P8) |
| Restaurer veut dire tout restaurer | Contre-exemple Notion | §13 |
| Essai privé, recommencer, deux scénarios | Aperçu de Process Street | Moteur partagé avec l'essai (§5.5) |
| Vue d'ensemble générée, en lecture seule | Onglet « Flow » de Pipefy | §17 |
| Aucune fonction derrière un quota, aucune IA dans le chemin principal | Contre-exemples monday, Pipefy, Notion | §2 (P9) |

**Licences** (fichiers LICENSE lus par l'inventaire du marché technique)

| Besoin | Choix |
|---|---|
| Moteur de règles | Garder l'existant (§5.1) |
| Frise | Développer en interne, avec les boutons « Monter » et « Descendre », déjà présents dans 8 éditeurs, et le glisser natif. `@atlaskit/pragmatic-drag-and-drop` (Apache-2.0) reste en réserve ; `@dnd-kit` (MIT) est écarté, car peu actif. |
| Formulaires | Garder l'existant. `@rjsf/core` (Apache-2.0) et JSON Forms (MIT) affichent des formulaires sans être des éditeurs. L'outil de conception de SurveyJS est sous licence commerciale. |
| Mode graphique | **Candidats** [P] : `@xyflow/react` (MIT) et `@dagrejs/dagre` (MIT), dépendances transitives à lire, présentés au propriétaire avant adoption (§17) |

---

## 21. Collisions de vocabulaire à signaler

| Mot | Sens déjà pris (où) [V] | Sens de la mission | Proposition |
|---|---|---|---|
| Étape | États d'un élément (`mots-methodes.ts:54`, onglet `DraftEditor.tsx:44`, `GLOSSAIRE_METHODES.md:12`) | Phase | Arbitrage demandé dans l'état actuel ; le code garde `phases` |
| Statut | Section « Statut » de la fiche d'un élément (`ItemEditor.tsx:420`), champ « Statut » des conditions (`ConditionsEditor.tsx:146`), colonne `state` (`labels.ts:67`), volet « Statut » cité par le Kanban (`kanban-columns-messages.ts:14`) ; **et** colonne « Statut » des versions du catalogue (`StudioPage.tsx:286` : Brouillon, Publiée, Dépréciée), des documents (`DocumentView.tsx:370`) et des risques (`RisksTab.tsx:151`) | — | Si le propriétaire retient « Statut » pour l'avancement d'une carte, le Studio aurait deux « Statut ». [P] La colonne du catalogue devient « État de la version ». |
| Règle | Règles automatiques du Kanban (T12, module `rules`, type `RuleCondition`, `automation-rules.ts:70`) ; contrôles de cohérence (`objectTypes[].rules`) ; règles de calcul du portefeuille ; libellé « Règle » d'une condition liée (`WorkflowsEditor.tsx:80`) | « Si… alors… » | Code `conditionalRules`, `MethodRuleCondition`, `ObligationEffect` ; écran « Si… alors… » ou « Règle de la méthode », jamais « règle » seul |
| Point de validation, Jalon | Sortie de phase **et** trait `milestone`, inutilisé par les 19 méthodes (inv. codé en dur) | Point de validation | Écran « Point de validation » ; trait gardé |
| Clôture | Étape « Clôture » de `builtin.phases`, avec sa sortie « Validation de la clôture » (`phases-1.3.0.ts:277-284`) ; clôture du projet, distincte (`closure`, `:287` ; « Clôturer le projet », `ClosurePanel.tsx:30` ; « Clôture du projet », `:110`) | — | [P] Au Studio, le point final s'appelle « Fin du projet », et l'écran du projet garde « Clôturer le projet » (existant). Aucun exemple neuf ne nomme une étape « Clôture » ; l'exemple du cahier la renomme (par exemple « Réception »). |
| Terminé, Fourni | Case « Terminé » du Kanban, simple repère (`KanbanCard.tsx:48-51`, D-66) ; catégorie d'état « Terminé » (`labels.ts:20-25`) | Livrable fourni | « Fourni » pour un livrable, jamais « terminé » ; la case du Kanban ne compte jamais (§4.4) |
| Archiver, Déprécier, Abandonner, Restaurer | « Déprécier… » (`StudioPage.tsx:67`), « supprimé définitivement » (`mots-methodes.ts:43-47`) ; « Restaurer » déjà pris par la corbeille, les projets supprimés et les sauvegardes | Archiver | « Archiver » et « Restaurer » partout (§7). Sur une ancienne version, « Restaurer » veut dire « redevient proposée », pas « revenir à son contenu » : le bouton est accompagné de cette phrase. |
| Livrable | Trait `deliverable`, `deliverableTypes` | Livrable nommé | Code `deliverables` ; le trait reste un usage de type |
| Réunion | Type de réunion (`modules.meetings`) | Réunion attendue | Code `expectedMeetings` |
| Criticité | Niveau d'un risque (module Risques) | Criticité du projet | Code `projectCriticality` ; écran « Criticité du projet » |
| Bibliothèque | `METHOD_LIBRARY`, bibliothèque documentaire | Bibliothèque de règles | « Modèles de règles » |
| Modèle | Modèles documentaires, modèles d'étapes, modèles de tableau (T9b) | Modèles de règles | Toujours qualifier le mot |
| Pack | Pack de méthode, pack d'éléments, extension | Format portable | [P] « Fichier de méthode » à l'écran |
| Simulation, Essayer | Onglet « Simulation » (`DraftEditor.tsx:49`) et bouton « Essayer ma méthode » | « Essayer ma méthode » | [H] Une seule entrée, avec « Vérifier » et « Essayer » ; les trois outils sont gardés (§49) |
| Validation, Contrôle | « Validation de la méthode » (technique) ; « Contrôles de cohérence » | Décision humaine | « Vérifier la méthode » pour l'analyse technique ; « validation » réservé aux décisions humaines |
| Project OS, ProjetOS | « Project OS » à l'écran (`verify.ts:304`, `PackDialogs.tsx:241`) ; « ProjetOS » dans la mission | — | « Project OS » partout à l'écran et dans les questions (H-E15 du cahier ; A8 « Project OS » provisoire) |

---

## 22. Contrats, responsables et ordre de construction

- **Un lot de contrat d'abord.** Il porte le format v2, le lecteur et ses deux accès, les bornes, les identifiants et les ajouts d'API. Son responsable unique est COORD (registre, ligne 78). Aucun module dépendant ne part avant lui (`CLAUDE.md`, CTRL-5).
  - **Le contrat v2 est provisoire jusqu'à la livraison.** Une révision est prévue après les réponses « Validations », « Migration » et « Rétroactif », la question « Durées » du plan, et l'analyse d'écart DSI (§4.1, §18.3).
- **Préalable au registre.** STU (ligne 92) et G (ligne 64) sont « actifs » sans session. Il faut les clore ou transférer leurs fichiers selon `docs/chantiers/controle/PROCEDURE.md`. Sinon : `ATTRIBUTION_DOUBLE` ou `RESPONSABLE_CLOS`.
- **Contrats touchés et responsables**

| Contrat | Responsable |
|---|---|
| `method.ts`, `contracts/api/core.ts` (`methods.*`, `projects.migrationPlan`), `entities.ts` (`MigrationPlan`), pack de méthode | COORD |
| `BackendModule` (`backend/modules/types.ts`) : port de création des réunions de départ (§8) | COORD, avec le responsable du module des réunions |
| Vérification du fichier du projet (`projectfile/verify.ts`) : nouvelles colonnes de portée projet, message de `:315` | Responsable du fichier du projet |
| Signature (`project-signature.ts`) | Responsable du fichier du projet |
| Association des modèles (modèle → méthode, type, livrable) ; association à une méthode en brouillon | Module Documents |
| Catalogue des droits et filtres de résultats | Module `access` |
| Consommateurs du schéma v1 : blocs risques et finance, packs d'éléments, extensions (§4.2) | COORD, G, N, par passages annoncés |
| Synchronisation | Arrêtée (RC-3) |

- **Documentation.**
  - Une ligne au journal des contrats (`docs/CONTRACTS.md`).
  - Un ADR nouveau [P] : « Format de méthode v2, lecteur multi-versions, règles conditionnelles ».
  - `STUDIO_ARCHITECTURE.md` est écrit avec le code (§52).
  - Les lignes périmées de `docs/ARCHITECTURE.md` sont corrigées dans le même lot.
- **Ordre indicatif.** Le détail, les dépendances et les critères d'acceptation sont dans `STUDIO_IMPLEMENTATION_PLAN.md`.
  1. Corrections sans changement de format :
     - M1 ;
     - les trois impasses P1, R1 et R2, détectées par le plan et gardées ;
     - la garde d'entrée ;
     - `Object.hasOwn` ;
     - l'import avec la barre de la publication (sauf fichier du projet, §12) ;
     - D-60 (14) ;
     - « lecture qui écrit » ;
     - les trois migrations SQL à figer.
  2. Contrat v2 (provisoire), lecteur et deux accès, **essai de parité**.
  3. Moteur : points multiples, livrables, réunions, criticité, règles.
  4. Différences, migration étendue, fichier portable v2.
  5. Écrans : galerie, frise, panneau d'étape, règles en phrases, essai étendu.
  6. Révision du contrat v2 après les réponses ; analyse d'écart DSI dès que la source est désignée.
  7. Méthode DSI, quand la source sera désignée.
  8. Mode graphique, plus tard.

---

## 23. Hypothèses, décisions appliquées, points ouverts, questions

### 23.1 Hypothèses retenues (§50 : mineures, réversibles)

| Code | Hypothèse |
|---|---|
| H-A1 | `formatVersion` tient lieu de version de schéma, `version` de version de méthode ; rien n'est renommé. |
| H-A2 | À l'écriture, la plus ancienne forme qui suffit. L'identité, la filiation et « À quels projets » étant hors de la définition, une méthode créée ou copiée reste v1 tant qu'elle n'emploie aucun objet neuf (§4.2). |
| H-A4 | Les permissions restent hors de la méthode (ADR-R7). |
| H-A5 | Pas d'étape conditionnelle ni parallèle dans cette mission ; à revoir par l'analyse d'écart DSI (§18.3, étape 0). |
| H-A8 | Aucune migration en masse. |
| H-A9 | Les bornes s'appliquent à l'écriture, jamais à la relecture d'une version stockée. |
| H-A10 | Le journal technique reste hors de l'espace. |
| H-A11 | La signature est facultative ; un fichier non signé reste importable. |
| H-A12 | Les prérequis impossibles et le contrôle « erreur » impossible deviennent bloquants à la publication et à l'import d'un fichier de méthode, mais restent « à vérifier » pour une méthode reçue dans un fichier de projet (§12). |
| H-A13 | « Au moins X » est l'opérateur `at_least`, sur le rang de l'option (§5.3). Remplace la traduction en `in`. |
| H-A14 | Les modèles documentaires restent hors de la définition ; ils voyagent par empreinte ; l'association modèle → méthode du module Documents fait foi (§4.6). |
| H-A15 | Un logiciel plus ancien est protégé par le refus des fichiers, et par la règle de construction « toute version qui écrit du v2 apporte une migration de base » (`WORKSPACE_TOO_NEW`). Un poste en 0.9.0 refuse avec son propre message (§14). |
| H-A16 | Une seule entrée « Essayer ma méthode » ; les trois outils sont gardés. |
| H-A17 | Multiplicateur unique des bornes : 3 fois le jeu du §33 ; définition canonique bornée à 1,75 Mio (§4.8). |
| H-A18 | Un brouillon archivé est rangé dans une table à part, qui libère sa version (§7). |
| H-A19 | Une opération « créer un brouillon avec sa définition » remplace les retours arrière par `deleteDraft` (§7). |
| H-A20 | Export en fichier v2 par défaut ; pack v1 sur demande pour une méthode v1 (§10.1). |
| H-A21 | Aucune colonne neuve de portée projet ne finit par `_id` hors UUID d'une ligne (§3.6, §14). |
| H-A22 | Calcul des jalons gardé ; on ne le change que si une mesure d'un jalon dépasse un seuil (§3.5, §16). |

**Décision appliquée (ce n'est plus une hypothèse)**

| Code | Contenu |
|---|---|
| H-A3 | « Archivée » = `deprecated` (valeur stockée inchangée) ; un brouillon abandonné est archivé et restaurable. C'est l'application de [D] D-64 (1) (un seul mot, restaurable, pas de suppression définitive, D-60 (2) maintenu) et du vocabulaire de la mission (§4 « Archiver », §23 « Archivée »). Étendre D-64 (1), répondue à propos du Kanban, aux brouillons du Studio est une lecture d'ORCH. Limite : le rejeu de `deleteDraft` par un poste ancien (§7). |

**Règles de lecture v2 soumises au propriétaire** (question « Validations »), figées avec le format après la livraison (§4.1). Ce ne sont plus des « hypothèses mineures » :

| Code | Règle |
|---|---|
| H-A6 | En cas de contradiction entre règles, l'effet le plus exigeant l'emporte, et la contradiction est signalée (§5.6). |
| H-A7 | Une question rendue obligatoire par une règle n'empêche pas d'enregistrer la fiche ; elle est vérifiée au point suivant (§4.4). |
| H-A23 | « Fourni » = un élément rattaché dans un état de catégorie `done` de son flux ; jamais la case « Terminé » du Kanban (§4.4). |
| H-A24 | Un document obligatoire dans une étape sans point de validation est rappelé, sans bloquer (§4.4, §6). |

### 23.2 Points ouverts [O]

- **Durées et formules en jours de travail** (D-132 (2)). Le Studio en est responsable (lot `SM-26` du plan) : la durée indicative des étapes (`method.ts:403-407`) et les formules `days_between`, `add_days` (`expressions.ts:59-70`), dont la fiche CAL demande « recalculée quand, et avec le calendrier de qui ? » (`CAL-JOURS-DE-TRAVAIL.md:209`).
- Contrôle des présences d'une réunion : universel ou option de la méthode (`meetings/service.ts:1373-1387`, inv. moteur) ?
- Ce qui compte dans l'avancement (`cockpit.ts:108-125`, inv. codé en dur) : les livrables et réunions attendus doivent-ils y entrer ? Les nombres des projets existants changeraient.
- Libellés des décisions : d'autres mots que « Validé » et « Refusé » sont-ils voulus ?
- Droits du Studio : REV-ST-3 (b) s'applique ; lecture de RC-2 à confirmer (§11).
- Association d'un modèle documentaire à une méthode encore en brouillon (module Documents, §4.6).
- Port « réunions de départ » dans `BackendModule`, ou repli sans atomicité complète (§8).
- Étape déjà passée placée après l'étape en cours par une nouvelle version (§9.2, déduit, non exécuté).
- Lecture tolérante des paramètres au rejeu (§14) ; refus d'un poste plus ancien par la réplication, si elle reprend.
- Conteneur ZIP pour un fichier de méthode qui joint des modèles.
- Refus éventuel des fichiers non signés (règle de sécurité, au propriétaire).
- Validation dans un processus séparé, si la mesure le justifie.
- Essais D-60 (14) à écrire (`projectCount`, textes des prérequis, « N sur M fournis », explications de règle).
- Mesure des écrans (§33), non faite ; mesure d'un jalon seul (`SM-00b`).
- Conditions d'entrée d'une étape et couleur : lots à désigner, ou report écrit dans le plan (§6).
- Méthode proposée par défaut comme réglage de l'espace, après la réponse « Méthode DSI » (§8).

### 23.3 Questions au propriétaire posées avec ce document

| Code | En-tête | Objet |
|---|---|---|
| Q-ARC-1 | « Format » | Ce que fait un PC plus ancien quand une méthode de la nouvelle forme lui arrive, selon le chemin |
| Q-ARC-2 | « Validations » | Sens d'« obligatoire » et de « bloquant », et règles de lecture qui en découlent |
| Q-ARC-3 | « Migration » | Étape devenue inatteignable après une migration (trois cas : P1, R1, R2). **Seule question sur ce sujet** : elle remplace la question « Ajout étape » de l'état actuel. |
| Q-ARC-4 | « Méthode DSI » | Source **et** forme de la méthode DSI, en une seule question : elle remplace aussi la question « Source DSI » de l'état actuel |
| Q-ARC-5 | « Rétroactif » | Obligation apparue après coup sur une étape déjà validée |

---

## Annexe A — Correspondance avec la mission

| § | Section |
|---|---|
| §10 Couches | §3 |
| §11 Modèle de données, version de schéma | §4 |
| §12 Identifiants | §4.7 |
| §18, §19 Règles et bibliothèque | §5 |
| §20 Mode avancé | §17 |
| §22 Contrôles automatiques | §5.7, §12 |
| §23, §26 Versionnement | §7 |
| §24 Projets existants | §8 |
| §25 Migration | §9 |
| §27 Import et export | §10 |
| §28 Sécurité | §11 |
| §29 Intégrité | §12 |
| §30 Sauvegarde | §13 |
| §33 Performance | §4.8, §16 |
| §38, §41 Méthode DSI | §18 |
| §47 Observabilité | §15 |

## Annexe B — Provenance

**Relu dans le code en rédigeant la première version, sur `81a2546e` [V]**
- `src/core/contracts/method.ts` en entier ; `src/core/studio/pack.ts:1-120` ; `src/core/packs/format.ts:1-80` ; `src/core/contracts/project-file.ts:1-60`, `:210-230`.
- `src/backend/modules/core/methods.ts:44-52`, `:110-165`, `:225-500` ; `core/migrations.ts:15-60`, `:160-215`, `:236-256`, `:328-380` ; `core/phases.ts:75-145`, `:340-440` ; `project-migration.ts:26-42`, `:128-140`, `:296-325`.
- `src/core/domain/migration.ts:1-240`, `conditions.ts:120-131`, `phases.ts:44-50`, `project-file.ts:25-50`, `canonical.ts`, `method-validation.ts:1-60`.
- `projectfile/verify.ts:298-315` ; `access/catalog.ts:180-194`, `:270-277` ; `access/service.ts:1403-1412` ; `entities.ts:80-110`, `:198-246` ; `api/core.ts`.
- `simulation.ts:30-60`, `trial.ts:1-20`, `library/index.ts:20-40`, `builtin/index.ts:1-40`, `core/index.ts:1-40`, `dispatcher.ts:360-385`, `backup/archive.ts`, `backup/audit.ts:1-25`, `documents/migrations.ts:8-30`, `documents/service.ts:795-822`, `documents/folder.ts:1-20`, `documents/index.ts:370-382`.
- `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/ARCHITECTURE_DECISIONS.md` (ADR-0003 à 0007), `docs/DECISIONS.md` (D-52 à D-72, D-128 à D-133), registre (lignes 78 et 92), `MISSION_STUDIO.md` (§1 à §4, §7, §10 à §12, §18 à §20, §22 à §30, §33, §38 à §41, §47 à §63).

**Relu en corrigeant, sur `eecede93` [V lu]**
- `core/phases.ts:100-145`, `:310-326`, `:335-430` (insertion `pending` `:109`, décisions `:121`, appel unique de `evaluateMilestone` `:126`, garde `:344`, suivante `:358`, `phasesComplete` `:400`, blocage de clôture `:425`).
- `project-migration.ts` (lignes `currentPhase`, `:136`, `:175`, `:297-312`) ; `domain/migration.ts:125-140`.
- `core/methods.ts:110-135`, `:225-300`, `:330-455` (`parseDefinition`, `createDraft`, numérotation `:247-248`, conflit `:262-263`, `deleteDraft` `:336`, `importDefinition` `:361-368`, `assertLibraryDefinition` `:406-417`).
- `projectfile/verify.ts:50-58`, `:185-210`, `:238-248`, `:295-320` ; `library/index.ts:1-12` ; `pack.ts:14-115`.
- `contracts/api/core.ts:33-36`, `:232-236` ; `backend/api/dispatcher.ts:255-268` ; `scripts/check-boundaries.mjs:1-40` ; `backend/modules/types.ts:726-814` ; `workspace/session.ts:460-490`.
- `core/studio/starter-items.ts:145-172` ; `NewProjectWizard.tsx:134-150` ; `guided-flow.ts:220-242` ; `DraftEditor.tsx:405-416`.
- `documents/migrations.ts:11-24`, `:100` ; `documents/service.ts:790-815` ; `portfolio/service.ts:462-482`.
- `method.ts:15-40`, `:210-216`, `:395-412`, `:560-566` ; `labels.ts:18-26`, `:67` ; `KanbanCard.tsx:48-52` ; `automation-rules.ts:68-72`, `:314-322` ; `kanban-rules-messages.ts:12-24` ; `kanban-columns-messages.ts:14`.
- `phases-1.3.0.ts:274-290` ; `ClosurePanel.tsx:25-30`, `:110-121` ; `blank-1.1.0.ts:15-20`, `:66-69` ; `core/migrations.ts:195-212`, `:334-355` ; `project-file.ts:210-226` (`domain` `:25-50`) ; `conditions.ts:120-131` ; `expressions.ts:59-70`.
- `docs/CONTRACTS.md:289-292` ; `docs/DECISIONS.md:26`, `:68`, `:72`, `:74`, `:75`, `:122`, `:141`, `:357-359` ; `docs/ANALYSE.md:118-124` ; `docs/revue/REVUE_2026-10-20.md:145-149` ; `docs/revue/RECADRAGE_2026-10-25.md:13-18` ; `docs/DEPENDENCIES.md:168-184` ; `scripts/licences-lib.mjs:1-14` ; `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md:205-212`, `:322-330`.
- `MISSION_STUDIO.md` §4, §7, §10 à §12, §18 à §20, §22 à §33, §47, §50.
- Recherches `grep` : consommateurs de `MethodDefinitionSchema`, `METHOD_FORMAT_VERSION` et `validateMethodDefinition` ; usages de « Statut » et « Avancement » à l'écran ; appelants d'`evaluateMilestone` ; lecteurs directs de `project_phases` ; `R-11`, `R-15`, `Q-STU-6`, `apprend rien`.
- Scratchpad : `studio-phase0/perf-resultats.txt` (variantes A et B, robustesse) ; `studio-phase0/perf.ts` (répartition des prérequis) ; `relecture/impasses.relecture.test.ts`.

**Exécuté (lecture seule du dépôt)**
- `git rev-parse --short HEAD` → `eecede93` ; `git branch --show-current` → `claude/scr-integration`.
- `git diff --stat 81a2546e HEAD` sur les dossiers du Studio, du moteur et du fichier du projet → seuls les fichiers des Règles automatiques et `projectfile/end-notices.ts`, `api/projectfile.ts` (cités en tête).
- Sonde R1/R2 des relecteurs :

  ```
  TMPDIR=…/studio-phase0/tmp-relance-C node_modules/.bin/vitest run \
    --config …/studio-phase0/relecture/vitest.relecture.config.mjs \
    --silent=false --disableConsoleIntercept impasses
  ```
  → « Tests 2 passed (2) ». Valeurs relevées au §9.2. La sonde n'a pas d'assertion : seules les valeurs comptent.
- `git status --porcelain`, avant et après → identique : deux fiches non suivies, préexistantes.

**Non exécuté pour cette étape**
- Aucun autre essai. Les résultats cités viennent de l'état actuel et des inventaires (« inv. … ») : sondes P1 à P5 et M1 à M4 rejouées à l'étape B, 25 e2e du Studio, 361 essais ciblés, mesures de performance.

## Annexe C — Corrections après relecture adversariale

| Problème relevé (gravité) | Traitement | Où |
|---|---|---|
| P1 n'est qu'un cas : toute étape non passée hors de portée (bloquant) | Corrigé et vérifié par exécution (R1, R2). Le défaut est requalifié ; le plan reçoit `project_phases` ; les étapes déplacées sont prises en compte ; la question « Migration » couvre les trois cas. | §9.2, §9.3, Q-ARC-3 |
| Bornes contraires à « 10 fois le jeu » (bloquant ×2) | Corrigé : multiplicateur unique 3, table recalculée (types 1 000, options 1 000, règles 500…), raison du choix écrite. | §4.8 |
| Identifiant universel et filiation en champs v2 (bloquant) | Corrigé (option 1 de la relecture) : colonnes `method_uid`, `derived_from_version`, `applies_to` et enveloppe ; règle de collision sans identifiant. | §4.2, §4.3, §4.7, §10.3 |
| Q-ARC-4 fausse sur `pret.` ; option « d'office » contraire à D-133 (bloquant, importants) | Corrigé : question réécrite et fusionnée avec la source ; option « d'office » retirée ; couplage `pret.` décrit exactement. | §14, §18, Q-ARC-4 |
| `deleteDraft` qui archive : clé primaire occupée (importants) | Corrigé : table d'archive à part ; effets sur la numérotation, l'import, `verify.ts:315` ; retour arrière technique traité. | §7 |
| Garantie « pas de cascade » non tenue (important) | Corrigé : sémantique figée de ce que lit une condition ; dernière décision ; point lu non visable ; essai de propriété réécrit. | §5.2, §5.5, §5.7 |
| « REMPLACÉ » des recherches linéaires contredit par les mesures (important) | Corrigé : GARDÉ, hypothèse à mesurer, 24 ms par jalon [H]. | §3.5, §16 |
| Q-ARC-1 : « déjà la règle » non prouvé (important) | Corrigé : trois chemins, coût réel, limite des postes en 0.9.0, règle de construction. | §4.2, §14, Q-ARC-1 |
| Réunions de départ dans la transaction du noyau (importants) | Corrigé : port `BackendModule` (précédent `meetingGuests`), droit par élément, repli écrit. | §8, §22 |
| Paramètre facultatif refusé par un poste ancien (mineur) | Corrigé : compatibilité sous condition de même contrat (D-67), limite RC-3. | §7, §14 |
| Boutons selon le droit : REV-ST-3 (b) non cité (mineur, important) | Corrigé : REV-ST-3 (b) appliquée ; RC-2 n'en change pas le principe. | §11 |
| « Clôture », « Statut », « Terminé », « Restaurer », `RuleCondition` (mineurs, important) | Ajoutés au tableau des collisions ; types renommés. | §21, §4.4, §5.9 |
| « ProjetOS » dans les questions et le message (mineurs) | Corrigé : « Project OS », texte unique du cahier. | §4.2, questions |
| Jours de travail : responsable (important) | Corrigé : le Studio (SM-26) ; question CAL sur les formules ajoutée aux points ouverts. | §4.5, §23.2 |
| Modèle documentaire et catégorie sans sens de lien (important) | Corrigé : le lien modèle → méthode fait foi ; pas d'identifiant de modèle dans la définition ; cas du brouillon en point ouvert ; catégories gérées au Studio. | §4.3, §4.6, §3.1 |
| `ValidationPoint` sans `appliesByDefault` ni obligation (important) | Corrigé : `appliesByDefault` sur les points intermédiaires ; points limités à `include` et `exclude` ; « champ `level` requis ». | §4.4, §5.4 |
| « Livrable obligatoire sans étape » vide ou contraire (important) | Corrigé : `phase` requis, `null` = clôture ; définition « jamais vérifié » ; essai par cas. | §4.4, §12 |
| Export publiable mais non réimportable (important) | Corrigé : définition canonique à 1,75 Mio ; essai au plafond. | §4.8, §10.2 |
| « Au moins X » en `in` dans un brouillon (important) | Corrigé : opérateur `at_least` sur le rang. | §5.3 |
| Éléments sans lot : méthode par défaut, marqueur par bloc, « Rétablir », identifiants de transition (mineur) | Méthode par défaut après la question DSI ; marqueur par bloc et « Rétablir » reportés avec raison ; identifiants posés seulement en v2. | §3.2, §4.7, §8 |
| Enregistrement automatique, nom de fichier au Journal (mineur) | Enregistrement automatique abandonné (revirement écrit) ; la cible garde « ni chemin ni nom de fichier ». | §7, §11, §15 |
| Écart §7 (0 étape) et méthode vide bloquante non tracés (mineur) | Écart écrit ; méthode vide signalée comme changement de comportement. | §4.5, §12 |
| Règles métier présentées comme mineures (important) | Corrigé : sémantique figée par le format ; règles soumises avec « Validations ». | §4.1, §23.1, Q-ARC-2 |
| « Terminé » confondu avec la case du Kanban (important) | Corrigé : définition de « fourni » ; bloquant pour un type sans état `done` ; essai d'absence d'effet. | §4.4, §5.7, §21 |
| Document obligatoire dans une étape sans point (important) | Tranché en proposition (rappel sans blocage), soumis avec « Validations ». | §4.4, §6, Q-ARC-2 |
| Exemples DSI dans les écrans génériques (mineur) | Corrigé : « Recette prononcée » à la place de « GO MEP » ; « GO / NO GO » retiré. | §5.2, §23.2, Q-ARC-2 |
| Bibliothèques graphiques présentées comme un choix (mineur) | Corrigé : candidates, dépendances transitives à lire, présentation au propriétaire, version à nommer. | §17, §20 |
| `milestone_decisions.point_id` jugé hostile dans un `.posprojet` (bloquant) | Corrigé : `point_key` ; règle de nommage ; essai « donner, puis reprendre ». | §3.6, §4.5, §14 |
| Contrat v2 figé avant des réponses qui le fixent (important) | Corrigé : contrat provisoire jusqu'à la livraison ; révision prévue ; historique en entrée de la résolution selon « Rétroactif ». | §4.1, §5.5, §22 |
| `parseDefinition` sert l'API et le moteur (important) | Corrigé : deux accès ; essai « copier une v1 donne une v1 ». | §4.2, §19 |
| Format v2 figé avant l'écart DSI (important) | Corrigé : étape 0 d'analyse d'écart avant de figer le format. | §18.3, §6 |
| Barre de publication appliquée au fichier du projet reçu (important) | Corrigé : « à vérifier », jamais bloquant pour une version publiée ailleurs. | §12 |
| D-60 (14) : textes `min_items`, drapeau `ok`, « N sur M fournis » (importants) | Ajoutés à la cible du tableau de sécurité. | §11 |
| « est masqué » attribué à la mission (important) | Retiré : la mission ne l'emploie pas. | §5.4 |
