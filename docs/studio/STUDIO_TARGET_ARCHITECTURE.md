> **Version 2 (2026-11-04), après les réponses du propriétaire (D-139, qui priment sur tout) et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.

# Architecture cible du Studio de méthodes

- **Statut** : canonique ; remplace le brouillon v0 (`docs/studio/brouillons-phase0/STUDIO_TARGET_ARCHITECTURE.md`). Rien n'est construit : c'est une cible.
- **Base** : `claude/scr-integration`, base `ab4c4d64`, relue à `ec73877`. Constats de code à `e70d7d68` : le diff `e70d7d68..ec73877` ne touche que `docs/`, aucun fichier `src/` cité n'a changé [V exécuté, `git diff --stat`]. Lignes de `DECISIONS.md` à `ec73877` (D-139 : ligne 147).
- **Mission** : `docs/studio/MISSION_STUDIO.md`, §59 étape C ; §10 à §12, §20, §23 à §30, §38, §41, §47. Lancement : D-133.
- **Repères** : `ARB-I-xx` (décisions), `ARB-E-xx` (éléments, preuves), `ARB-R-xx` (réponses, règles d'ORCH) de `docs/studio/phase0/ARBITRAGE.md` : propositions ou constats d'ORCH, jamais des réponses du propriétaire. « R-xx » seul : réponse du propriétaire du registre. Lots SM-01 à SM-38 (« ex SM-… » à la première mention) ; critères : `STUDIO_IMPLEMENTATION_PLAN.md` ; état réel : `STUDIO_ARCHITECTURE.md`.

**Légende.** **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert. Sort d'une partie : **GARDÉ** ; **ÉTENDU** (ajouts compatibles) ; **REMPLACÉ** (raison écrite) ; **NEUF**.

## 1. Résumé en 12 points

1. **On fait évoluer, on ne réécrit pas.** Les six couches du §10 existent [V]. On garde les conditions sans `eval`, l'immuabilité des versions publiées, l'épinglage de chaque projet sur sa version, le changement de version volontaire avec retour arrière, les packs, l'essai, la simulation, l'assistant, la bibliothèque. Aucune fonction n'est supprimée [D] D-133.
2. **Deux numéros** : `formatVersion` (schéma) et `version` (méthode) ; le format 2 est lu à côté du format 1 ; une définition v1 stockée n'est jamais réécrite (§4.1).
3. **Un lecteur unique, deux accès** (ARB-R-06) : la définition stockée pour l'API, le Studio, la copie, l'export et l'empreinte ; le modèle interprété pour le moteur. Un format inconnu est refusé (§4.2).
4. **Objets neufs, facultatifs** : documents et réunions attendus, plusieurs points par étape (deux niveaux), couleur d'étape, criticité du projet, règles « Si… alors… », marqueur d'unité des durées. Sans eux, une méthode reste en v1, copies comprises (ARB-R-01), et s'importe sur un poste « avant Studio » [D] D-139 (Q-FORMAT). Le fichier du projet reste au format 2 et ne voyage qu'entre postes de même version (§4.2).
5. **Identité, filiation, « À quels projets s'applique-t-elle ? »** : hors de la définition (ARB-I-03, ARB-R-01).
6. **Règles de la méthode** : `Condition` plus `at_least` et `point` (ARB-I-13) ; quatre effets fermés ; un point lu par une condition n'est visé par aucun effet (ARB-I-07) ; pas de cascade ; calcul à la lecture (§5).
7. **Points et « fourni »** [D] D-139 : deux niveaux, « pour information » et « obligatoire » (= bloquant) ; l'exception justifiée reste réglable par point ; « fourni » = document réussi, réunion tenue (§6).
8. **Versions** : Brouillon, Publiée, Archivée ; un brouillon n'est plus effacé (ARB-I-06). Une seule migration, `core.0014` (SM-11), à sens unique, donc irréversible pour un espace : acceptée [D] D-139 (Q-FORMAT), copie automatique avant (§10).
9. **Changer de version** : différences par identifiant, impacts, M1 corrigé ; P1, R1, R2 détectées sous garde provisoire (ARB-I-05) jusqu'à SM-26 ; éléments nouveaux restés derrière le projet tranchés un par un par le chef de projet (Q-MIGRATION) ; une étape validée n'est jamais rouverte (ARB-I-04) (§8).
10. **Fichier de méthode v2** : enveloppe sous empreinte, ordre d'import fixe, aperçu avant écriture ; le fichier v1 porte déjà le nom de qui exporte ; le fichier du projet reste au format 2 (§9).
11. **Sécurité** : garde avant zod ; zéro bloquant pour publier et importer ; relais repris avec avertissement [D] D-139 ; D-60 (14) dans les contrôles (ARB-I-17) ; plus de lecture qui écrit (ARB-R-22) ; journal technique (§10).
12. **Méthodes de référence, mode graphique** : dix méthodes de référence livrées, aucune méthode DSI, rien dans le noyau (§12). Mode graphique préparé, non construit (ARB-R-24, §11).

## 2. Principes

| # | Principe | Source |
|---|---|---|
| P1 | Une méthode est une donnée ; le moteur ne connaît que des capacités génériques. | [D] D-133, D-09 |
| P2 | Le Studio ne modifie jamais un projet. | §10 ; [V exécuté, grep] ses écrans n'appellent que `methods.*`, `studio.*`, `shell.choose*`, `documents.checkMethodVersion` |
| P3 | Ce qui est publié ne change plus, ni son texte ni sa façon d'être lu. | §23 ; ARB-R-11 [P] |
| P4 | Rien n'est effacé définitivement. | §25, §26 ; [P] lecture de D-64 (1), réponse sur le Kanban |
| P5 | La couche métier décide ; l'écran n'est jamais la seule barrière. | §29 |
| P6 | Aucun code venu d'une méthode n'est exécuté. | §28 |
| P7 | Ni règle de la méthode, ni réunion, ni Kanban ne fait avancer le projet ; une validation reste humaine. | [D] D-66, D-69 (Kanban) ; [P] extension |
| P8 | Un seul modèle, deux niveaux d'affichage : simple, puis « Plus d'options ». | §3, §17 |
| P9 | Aucune dépendance obligatoire à un réseau, un cloud ou une IA. | `CLAUDE.md` |
| P10 | Un contrat, un responsable : le contrat de méthode est à COORD (registre:78), prêté à SM-13. | CTRL-5 |
| P11 | Ordre : intégrité, non-régression, simplicité, cohérence, maintenabilité, sécurité, performance, esthétique. | §62 |
| P12 | On ne remplace une partie qui marche que sur une mesure. | §49 ; ARB-R-12 |

**Mots.** Glossaire unique : celui de l'arbitrage. Choix d'ORCH [P], à annoncer : « règle de la méthode », jamais « règle » seul (Règles automatiques, `kanban-rules-messages.ts:3`), alors que la mission dit « Règle » (§4) et « ~ 3 règles modifiées » (§25) ; « documents », pas « livrables » ; étape d'exemple « Bilan », pas « Validation → Clôture » (§16) ; « fourni », jamais « terminé » ; « exception justifiée », pas « dérogation ». [D] D-139 (Q-MOT) : « Statut » pour les états d'une carte, « État » pour la colonne des versions de méthode. « Bloquant » n'est plus un niveau de point : c'est la GRAVITÉ d'un problème de contrôle (« ‹n› problèmes détectés : ‹b› bloquant, ‹v› à vérifier »).

**Étude des solutions existantes (§8)** : absente. Le « partiel » est un tableau de leçons [H] du brouillon v0, sans source (pages non chargées). Reportée, raison : aucun composant n'est adopté, donc le §9 de la mission est sans objet [O : lot dédié ou report, demandé à ORCH]. Leçons reprises en mécanismes : partir d'une méthode existante (Pipefy, monday) ; frise en liste (Process Street) ; questions du projet seules entrées des règles (Tallyfy, Pipefy) ; ne pas toucher ce qui est fait (Tallyfy) ; refus expliqué (Jira) ; note de version (monday). Évité : migration en masse.

## 3. Couches (§10)

Six couches : Studio (`src/renderer/features/studio`, 27 fichiers TS/TSX ; `src/core/studio`, 16 ; `src/backend/modules/studio`), qui écrit un brouillon par `methods.*` et ne touche jamais un projet ; définition ; validation ; version publiée ; moteur ; instance projet. Transverses : fichier de méthode, pack d'éléments, fichier du projet, sauvegarde, réplication (arrêtée, RC-3), Journal, journal technique (NEUF).

| Couche | GARDÉ | ÉTENDU, NEUF, REMPLACÉ |
|---|---|---|
| Studio | Catalogue, Copier, Nouvelle version, assistant, éditeur en 9 onglets, simulation, essai, éléments de départ, bibliothèque `pret.*`, packs | ÉTENDU : galerie (SM-12, ex SM-09) ; frise et panneau d'étape (SM-09, ex SM-05) ; problèmes cliquables, publication (SM-10, ex SM-07) ; assistant en 7 pages (SM-25, ex SM-20) ; deux scénarios (SM-23, ex SM-18). NEUF : règles en phrase (SM-22, ex SM-17) ; « Ce qui change » (SM-16, ex SM-12). REMPLACÉ : rien ; les 9 onglets restent sous « Plus d'options ▸ Réglages détaillés ». |
| Définition | Schéma v1 (`method.ts:486-515`, `formatVersion` littéral 1, `:18`), qui lit les v1 pour toujours | NEUF : `method-v2.ts`, lecteur unique `domain/method-reader.ts` (SM-13, ex SM-08). |
| Validation | `validateMethodDefinition` (`method-validation.ts:34-46`), `simulation.ts`, `validateMethodBlock`, `methods.publish` (`core/methods.ts:418-452`) | NEUF : garde d'entrée `domain/input-guard.ts`, avant zod (SM-04, ex SM-01). ÉTENDU : « zéro bloquant » ; contrôles des objets neufs (SM-24, ex SM-19). Raison [V] : P3 publiable ; blocs invalides importés (`core/methods.ts:385-386`) ; `RangeError` à 2 000 niveaux. |
| Version publiée | `method_versions` : clé (`method_key`, `version`), états, empreinte SHA-256 vérifiée à la première lecture (`core/methods.ts:118-133`), `derived_from_key` | ÉTENDU par `core.0014` (SM-11, ex SM-06) : `release_note`, `applies_to`, `method_uid`, `derived_from_version`, nulles par défaut ; déclencheur étendu (§7), car il ne protège aujourd'hui que définition, empreinte, clé, version, filiation et état (`core/migrations.ts:361-373`). NEUF : `method_draft_archive`. |
| Moteur | `domain/{conditions,workflow,expressions,phases,migration}.ts` (conditions : `conditions.ts:172-238`) ; services `core/{phases,items,projects,project-migration}.ts` | NEUF : modèle interprété ; `obligations.ts` (SM-17, ex SM-13) ; `method-diff.ts` (SM-16) ; `phase-rows.ts` (SM-07, ex SM-03 a). ÉTENDU : points multiples (SM-14, ex SM-10) ; plan de changement de version (SM-06, ex SM-02 ; SM-26, ex SM-21). |
| Instance projet | `projects` (clé et version épinglées), `project_phases`, `items`, `project_migrations` ; `milestone_decisions` et `events` en ajout seul ; la publication n'écrit jamais dans `projects` | ÉTENDU par colonnes nulles (le `CHECK` de `project_phases.status` ne change pas sans reconstruire la table, `core/migrations.ts:189`) : `milestone_decisions.point_key` (SM-14), `items.method_element` (SM-17), choix « à compléter » / « non applicable » du changement de version (stockage laissé à SM-26 : colonne `resolution` ou table dédiée). REMPLACÉ : instantané complet (M1, SM-06) ; lecture qui écrit (ARB-R-22, SM-07). |

## 4. Modèle cible (§7, §11, §12)

### 4.1 Version de schéma et version de méthode

| Notion de la mission | Nom gardé | Où [V lu] | Sens |
|---|---|---|---|
| `schemaVersion` | `formatVersion` de la définition | `method.ts:18`, `:488` | 1 ; 2 si un objet neuf est employé (documents, réunions, points multiples, règles, criticité, marqueur d'unité des durées) |
| `methodVersion` | `version` | `method.ts:490` | MAJEUR.MINEUR.CORRECTIF, croissante à la publication (`core/methods.ts:436-439`) |
| — | `formatVersion` du fichier de méthode | `core/studio/pack.ts:23` | 1 ; 2 pour une méthode v2 |
| — | `formatVersion` du fichier du projet | `contracts/project-file.ts:18` | 2, inchangé, jamais 3 (§4.2) |

- [H] Rien n'est renommé : un renommage casserait empreintes et essais. `formatVersion` n'est jamais affiché ; une version ne change de format que si elle emploie un objet neuf.
- **Sémantique figée.** Les règles de lecture (vérifications implicites, « fourni », règles de la méthode, contradictions, niveaux) font partie du format : les obligations étant recalculées à chaque lecture, en changer une changerait en silence les projets existants (§23). Donc (ARB-R-11) [P] : le format 2 reste révisable jusqu'à SM-34 (ex SM-25) ; aucune v2 n'est publiée dans un espace réel avant la livraison ; SM-28 (ex SM-08b) reporte une réponse tardive ; ensuite, changer une règle de lecture demande un format 3 de la méthode (le fichier du projet reste au format 2).

### 4.2 Lecteur unique, deux accès (ARB-R-06)

- **Constat [V lu].** `record()` rend `parseDefinition(row)` (`core/methods.ts:114-116`), un `JSON.parse` sans schéma ni contrôle de `formatVersion` (`:118-133`) ; la copie reprend la définition entière (`:249`, `:258`). Un modèle rempli de valeurs par défaut serait copié : une copie de v1 deviendrait v2, et un import identique ne serait plus reconnu (`:361-368`).
- **Cible [P], SM-13.** `src/core/domain/method-reader.ts` offre deux accès. La **définition stockée** sert l'API, le Studio, la copie, l'export, l'empreinte et la reconnaissance d'un import. Le **modèle interprété**, réservé au moteur, en cache par version, donne à chaque notion v2 sa valeur par défaut (une sortie v1 devient un point « obligatoire » ; une v1 n'a ni règle, ni document ni réunion attendus). Un `formatVersion` inconnu est refusé, même stocké, avec une ligne au journal technique ; une clé inconnue n'est jamais ignorée en silence.
- **Consommateurs du schéma v1 (ARB-I-14)** [V exécuté, grep] : 12 fichiers, 19 appels, tous détenus et modifiés par SM-13 : `core/methods.ts` (:55, :140, :195, :299, :350, :422), `core/projects.ts:61`, `projectfile/verify.ts:344`, `studio/packs.ts:187`, `core/studio/pack.ts:114`, `core/packs/insert.ts:28`, `core/packs/format.ts:142`, `:164`, `:170` (reste v1 pour les packs d'éléments), `risks/config.ts:114`, `finance/config.ts:132`, `extensions/manifest.ts:55`, `extensions/service.ts:2280`, `core/studio/guided.ts:636`. `validateMethodDefinition` devient le seul juge ; un essai grep prouve qu'aucun fichier n'appelle `MethodDefinitionSchema` hors de `method-validation.ts` et du lecteur.
- **Écriture : la plus ancienne forme qui suffit** (ARB-R-01). Un brouillon reste v1 sans objet neuf ; au premier, il passe en v2 sans que la personne le voie ; sans objet neuf, il revient en v1. Copier une v1 donne une v1.
- **Postes de versions différentes** [V lu]. Q-FORMAT [D] D-139 : nouvelle forme acceptée. Un poste « avant Studio » a un code figé : il refuse un fichier de méthode v2 (`core/studio/pack.ts:87-91`), importe un v1, et refuse tout fichier du projet d'un poste qui a `core.0014`. L'en-tête porte toutes les migrations (`projectfile/service.ts:272`), comparées avant la méthode (`verify.ts:343` puis `:344` ; `domain/project-file.ts:195-201`), avec un message « version plus récente » (`verify.ts:98`) ; l'inverse aussi (`:99`). Le fichier du projet reste donc au format 2 : pas de format 3, qui ne serait jamais lu.
- **Messages (ARB-I-24, ARB-R-28).** Fichier de méthode trop récent : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » [P] [O] Un format de méthode changé sans migration devrait le faire suivre.

### 4.3 Objets (§11)

- **GARDÉ** : méthode (`key`, `name`, `description`) ; version (`version`) ; étapes (`phases[]`, `key`) ; activités (sortes à trait `action`, éléments de départ) ; formulaires, champs, rôles (`projectForm`, `projectFields`, `objectTypes`, `projectRoles`, de l'information, ADR-R7) ; conditions de transition, contrôles de cohérence.
- **ÉTENDU** : couleur d'étape ; points de validation (`exit`, `closure`, plus `points[]`, `id`) ; prérequis (`checks[]`, `id` en v2).
- **NEUF**, chacun avec un `id` : documents attendus (`deliverables[]`, `deliverableCategories[]`) ; réunions attendues (`expectedMeetings[]`, qui citent un type de `modules.meetings`) ; règles de la méthode (`conditionalRules[]`) ; marqueur d'unité des durées (`durationUnit`, SM-13) ; criticité du projet (`projectCriticality.field` : un champ en liste ordonnée dont les options sont les niveaux, aucun niveau imposé ; SM-15, ex SM-11).
- **Hors définition** (§4.6) : `method_uid`, `derived_from_key`, `derived_from_version`, `applies_to`, état, dates, auteur, note, modèles, permissions.

### 4.4 Esquisse du format v2 [P]

Ce n'est pas le contrat : SM-13 l'écrit, avec un ADR. Tout ce qui est neuf est facultatif ; une v1 dont seul `formatVersion` passe à 2 est une v2 valide, interprétée à l'identique. Pas de bloc `meta`.

```ts
MethodDefinition_v2 = { format: 'project-os/method', formatVersion: 2,  // version de schéma
  key, version, name, description,                                      // version de la méthode
  projectFields, projectForm?, objectTypes, workflows, projectRoles?, views, dashboard?, modules?, // inchangés
  projectCriticality?: { field },                                       // absent : aucune criticité
  durationUnit?: 'calendar'|'work',                                     // absent : jours du calendrier (SM-33)
  phases: Phase_v2[], closure?: ValidationPoint, deliverableCategories?, deliverables?: Deliverable[],
  expectedMeetings?: ExpectedMeeting[], conditionalRules?: ConditionalRule[] }
Phase_v2 = { key, label, description?, color?, deliverableTypes?, exit?: ValidationPoint,
             points?: ValidationPoint[], suggestedDurationDays?, ownerRole? }
ValidationPoint = { id?, label?, description?, level?: 'info'|'required', checks: Check[],
                    derogable?, deciderRole?, appliesByDefault? }
  // exit et closure : level absent = 'required', 'info' interdit ; points[] : level requis
Check = PhaseCheck v1 + { id? }                                         // id posé seulement en v2
Deliverable = { id, label, description?, phase: string | null,          // requis ; null = vérifié à la clôture
  point?, category?, typeKey, obligation: 'required'|'optional', appliesByDefault? }
ExpectedMeeting = { id, label, objective?, meetingType?, phase: string | null, point?, roles?,
  obligation: 'required'|'optional', appliesByDefault? }
ConditionalRule = { id, label?, when: MethodRuleCondition, then: ObligationEffect[] }
MethodRuleCondition = Condition v1 sur les champs du projet
  | { op: 'at_least', field, value } | { op: 'point', point, is: 'undecided'|'approved'|'refused'|'derogated' }
ObligationEffect = { do: 'require'|'make_optional'|'include'|'exclude', target: { kind: 'deliverable'|'meeting'|'projectField', id } }
  | { do: 'include'|'exclude', target: { kind: 'point', id } }          // points[] seulement
```

`at_least` et `point` ne vont que dans le « Si » d'une règle de la méthode, comme `linked` dans les transitions ; noms distincts de `RuleCondition` (Kanban, `automation-rules.ts:70`). [D] D-139 : `level` n'a que deux valeurs ; « required » est l'ancien « bloquant ». `derogable`, « exception permise » (§7 : « informatif ; obligatoire ; bloquant ; dérogeable »), reste réglable par point dans toute réponse (`MilestoneEditor.tsx:291-297`) : un jalon existant devient un point « obligatoire » qui garde son `derogable`, donc son comportement (`phases-1.3.0.ts:255`, `:269`, `:288`).

### 4.5 Correspondance avec l'actuel [V lu]

| Actuel (`method.ts`) | Cible | Sort |
|---|---|---|
| `formatVersion` littéral 1 (`:488`) | 1 ou 2, par le lecteur | ÉTENDU |
| `PhaseSchema` (`:394-410`) | `Phase_v2` : + `color`, `points[]` | ÉTENDU |
| `exit` (`:401`), `closure` (`:509`) : `MilestoneSchema` (`:383-390`) | `ValidationPoint` ; `derogable` par point | ÉTENDU |
| `deciderRole` (`:389`), ignoré à la clôture | lu aussi à la clôture, pour information (SM-14) | ÉTENDU |
| `checks` ; `all_items` vrai sans élément | + `id` en v2 ; comportement gardé | ÉTENDU |
| `suggestedDurationDays` (`:407`), « jours calendaires (décision R-11, écart EC-38) » (`:402-406`) | inchangé pour les versions déjà publiées [D] D-136 (3) ; nouvelles : marqueur `durationUnit` (SM-13), jours de travail (SM-33, ex SM-26) | GARDÉ |
| `RESERVED_FIELD_KEYS` (`:34`) | inchangé ; `category`, `constructor`, `prototype`, `__proto__` refusés comme clés de champ à l'écriture (ARB-R-20) | ÉTENDU |
| `status` draft, published, deprecated (`core/migrations.ts:25`) | gardés ; `deprecated` affiché « Archivée » | GARDÉ |
| `created_by`, `published_by`, non exposés | auteur affiché (SM-11) | ÉTENDU |
| — | `projectCriticality`, `deliverableCategories`, `deliverables`, `expectedMeetings`, `conditionalRules` | NEUF |

- D-18 (`DECISIONS.md:26`, sujet R-11 du registre) n'impose pas les jours du calendrier : ils viennent du choix de mise en œuvre EC-38 (ARB-R-23).
- **Durées des nouvelles versions.** [D] D-132 (2) : « Partout dans le produit on compte que les jours de travails » ; [D] D-136 (3) garde en jours du calendrier « les durées et formules des méthodes publiées », la fiche ajoutant « des versions en jours de travail pourront venir avec le Studio » (`CAL-JOURS-DE-TRAVAIL.md:149`). Q-DUREES est retirée (D-132 (2)). Choix d'ORCH [P] : le contrat v2 (SM-13) porte un marqueur d'unité des durées pour les versions publiées après la livraison ; une v1 reste en jours du calendrier, une v2 sans marqueur aussi (lecture figée, §4.1) ; choisir les jours de travail rend la méthode v2 (le marqueur est un objet neuf, ARB-R-01). Un seul compte, premier jour exclu (`domain/phases.ts:121` ; `addWorkdays` de CAL-a, branche non intégrée) : 20 jours dès le lundi 2 novembre 2026 donnent le dimanche 22 novembre en jours du calendrier, le mardi 1er décembre en jours de travail (11 novembre férié) [V calculé].
- **Écart gardé au §7** (« 1 à N étapes ») : 0 étape admis (Méthode simple, méthode vierge, Tableau libre) ; ni sorte ni étape : bloquant (ARB-R-29).

### 4.6 Hors de la définition

| Information | Où | Raison |
|---|---|---|
| État, dates, auteur, origine, note | colonnes de `method_versions` | Même définition, même empreinte dans deux espaces : un import identique est reconnu (`core/methods.ts:361-368`). |
| `method_uid`, `derived_from_version`, `applies_to` | colonnes (`core.0014`) ; enveloppe v2 (`lineage`, `about.appliesTo`) | Dans la définition, ils la feraient passer en v2 dès la copie (ARB-R-01, ARB-I-03). `applies_to` : facultatif, 500 signes, figé à la publication. Absents du fichier du projet, qui n'embarque que la définition (`contracts/project-file.ts:221-222`) : limite écrite. |
| Modèles documentaires | module Documents : modèle → (clé de méthode, sorte) (`documents/service.ts:795-812`) | Lien tenu par le module Documents (ARB-R-16, SM-19, ex SM-13b) ; transport par empreinte. |
| Permissions | `src/core/access/catalog.ts` | Une méthode importée n'accorde jamais un droit (§28). |
| Obligations d'un projet | calculées à la lecture | Une version publiée est commune à ses projets. |

### 4.7 Identifiants (§12)

- **GARDÉ.** Les clés des étapes, sortes, champs, états, options, vues et rôles sont stables et indépendantes du libellé ; en changer une casserait `items.type_key`, `items.state`, `project_phases.phase_key`, `milestone_decisions.phase_key`.
- **Pas de fausse continuité (ARB-I-12).** La clé d'une étape est tirée du libellé (`src/core/studio/editing.ts:24-31`) : recréée sous le même nom, une étape retirée reprendrait l'historique des projets. [P] Une étape neuve ou dupliquée reçoit une clé jamais employée par une version antérieure. « Rétablir l'étape … de la version 1.0 » est reporté.
- **NEUF.** Documents et réunions attendus, points, règles et catégories reçoivent un identifiant opaque compatible avec `KEY_PATTERN` (`method.ts:21`) (`src/core/studio/ids.ts`, SM-13) ; un doublon est bloquant (§22, §40). Prérequis et transitions n'en reçoivent un qu'en brouillon v2 (SM-14, SM-16) ; en v1, différences par position et contenu : limite écrite.
- **Identifiant universel (ARB-R-01).** `method_uid`, UUID v7 (ADR-0006), le même pour toutes les versions d'une clé, neuf pour une copie, passé dans les paramètres pour que le rejeu donne le même. Sans uid : les 19 méthodes fournies, les méthodes existantes, celles reçues par un fichier du projet ou un pack v1 (règle de collision actuelle).
- **Point de sortie v1** : identifié par la clé de son étape ; les décisions existantes (`point_key` nul) restent rattachées.

### 4.8 Bornes (ARB-I-19)

**À l'écriture seulement** : une version enregistrée reste lisible. **Un seul multiplicateur** : 3 fois le jeu du §33, soit 90 étapes, 600 documents, 300 règles, 150 réunions attendues et 630 sortes (variante B). La performance se mesure sur le jeu ×1.

| Élément | Borne |
|---|---|
| Profondeur JSON | 64, comme `findForbiddenKey` (`domain/project-file.ts:29-49`) |
| Étapes ; points par étape | 100 ; 20 |
| Documents attendus ; réunions attendues | 1 000 ; 200 |
| Règles de la méthode ; effets par règle | 500 ; 20 |
| Sortes d'élément | 1 000 |
| Définition canonique ; fichier importé | 1,75 Mio ; 5 Mio, inchangé (`pack.ts:25`) |

- **Pourquoi 1,75 Mio** [V lu, perf-resultats.txt] : l'export indenté pèse 2,4 à 2,8 fois la définition (165 → 457 Kio ; 282 → 686 Kio) ; 5 Mio ÷ 2,85 ≈ 1,75 Mio : toute version publiable se réexporte (essai au plafond, SM-04).
- **Plafond actuel de 10 Mio** [V lu] : à l'API (`contracts/api/common.ts:48`, `core.ts:49`) et dans le fichier du projet, « hostile » au-delà (`domain/project-file.ts:120`). [P] 1,75 Mio vaut pour brouillon, publication, import d'un fichier de méthode ou de la bibliothèque ; 10 Mio reste la limite de lecture et du relais. De 1,75 à 10 Mio, une version reste lisible ; son export est refusé au-delà de 5 Mio, avec une phrase. Les 373 ms pour 9,8 Mio (robust2) sont mesurées sous ce plafond.
- [H] Autres bornes (un message de condition de 4 Mio passe aujourd'hui) : SM-04, sur les mesures de SM-02 (ex SM-00b).

## 5. Règles de la méthode (§18, §19, §28)

### 5.1 Ce qu'on garde

`Condition` (`method.ts:94-104`, schéma `:146-169`) et `evaluateCondition` (`conditions.ts:172-238`) [V lu] : fermé, synchrone, déterministe, sans `eval`, motif d'échec en français. Moteurs du marché écartés : `eval` (contraire à la CSP `script-src 'self'`), second langage ou syntaxe textuelle (§18). Les Règles automatiques disent « événement d'une carte → action » ; une règle de la méthode, « réponses du projet → obligations ».

### 5.2 Ce qu'une condition lit

- La **valeur enregistrée** d'une question du projet, criticité comprise, même masquée.
- La **dernière décision enregistrée** sur un point (`op: 'point'`) : accordé (validé, ou validé avec réserves), refusé, passé par exception, pas encore décidé. [O] Distinguer « validé avec réserves » relèverait du contrat de SM-13.
- Rien d'autre : ni les autres règles, ni les éléments un par un (rôle des prérequis), ni l'heure, ni un autre projet, ni les droits, ni le Kanban (D-66).

### 5.3 Opérateurs, ET et OU

| Donnée | À l'écran | Données |
|---|---|---|
| Liste ordonnée | « est », « n'est pas », « est l'un de », « au moins Élevée » | `eq`, `neq`, `in`, `at_least` |
| Oui ou non ; nombre, date | « Oui » ; « supérieur à », « au plus »… | `eq` ; `gt`, `gte`, `lt`, `lte` |
| Tout champ | « est renseigné » | `filled` |
| Point de validation | « est accordé », « est refusé »… | `point` |

- **`at_least` (ARB-I-13)** compare le rang de l'option dans la version, sans traduction en `in` : si l'auteur ajoute « Très critique », `in [Élevée, Critique]` l'oublierait, et le projet le plus critique perdrait son obligation sans message.
- **ET dans un bloc, OU entre les blocs** (`any(all(…), all(…))`), jamais mélangés sur une ligne ; au-delà de deux niveaux, phrase en lecture seule (`ConditionsEditor.tsx:150-161`). Aucune syntaxe montrée.

### 5.4 Quatre effets (ARB-I-07)

| Effet | À l'écran | Cibles |
|---|---|---|
| `require` | « devient obligatoire » | document, réunion, question |
| `make_optional` | « devient facultatif » | document, réunion, question |
| `include` | « est ajouté » | document, réunion, question, point |
| `exclude` | « est retiré » | document, réunion, question, point |

- Un point n'est visé que par « est ajouté » ou « est retiré », et jamais s'il est lu par la condition d'une règle, quelle qu'elle soit. Exemple valide : « Si « Validation de l’étude » est refusée, alors « Revue des risques » est ajoutée », tant qu'aucune condition ne lit « Revue des risques ». Ni sortie d'étape ni clôture ne sont visées. Une question retirée garde sa valeur ; un point retiré, ses décisions.
- **Effets interdits** sans décision du propriétaire : changer une étape, un état, une valeur, une date ou un responsable ; créer ou supprimer un élément ; prévenir quelqu'un ; déclencher une autre règle (par analogie avec D-112 (7) [D] pour les Règles automatiques).

### 5.5 Évaluation

- **Une fonction pure**, `resolveObligations(modèle interprété, réponses, décisions enregistrées)` (`src/core/domain/obligations.ts`, SM-17, SM-22) ; la date d'apparition d'une obligation (« devenue obligatoire le 12 mars ») vient de l'historique des réponses.
- **Pas de cascade, par construction** : valeurs par défaut, toutes les règles vraies en un passage, puis les contradictions ; toute permutation des règles donne le même résultat (essai de propriété).
- **Recalculé à chaque lecture, jamais stocké** : changer une réponse ne demande aucune migration de données. Un seul calcul pour la fiche, le panneau d'étape, les points, « Essayer ma méthode » et la création d'un projet (`e-methode-essai-parite.test.ts`).
- **Raison visible** : « obligatoire parce que la criticité est Critique (règle de la méthode « Analyse si critique ») ». Un compte qui ne lit pas la question ne voit pas sa valeur ([D] D-60 (14), confirmée par D-114).
- Une règle impossible à évaluer ne libère jamais une obligation : « à vérifier », et une ligne au journal technique. Une décision enregistrée n'est jamais modifiée ; une obligation née après coup s'ajoute au PROCHAIN point de validation (« manquant, devenu obligatoire le ‹date› »), sans rouvrir l'étape validée : [D] D-139 (Q-RETROACTIF), on garde le passé.

### 5.6 Contradictions et contrôles (SM-24)

- **Contradiction** [P] : « obligatoire » l'emporte, et l'écran le dit (choix d'ORCH, §6 règle c).
- **Liste UNIQUE des contrôles** (SM-24 ; reprise dans le plan, le parcours E09, STATUS). **Bloquant** : aucun parcours ; référence inexistante ; règle cassée (effet interdit, effet visant un point lu par une condition, « obligatoire » ou « facultatif » sur un point, conditions identiques aux effets opposés) ; document obligatoire sans étape ; document obligatoire dépendant d'un point « pour information » (ARB-I-08) ; cycle ; point inaccessible ; identifiant incohérent ; corruption de modèle (empreinte ou fichier d'un modèle associé, avec SM-19) ; méthode vide (ARB-R-29) ; champ lu par une règle puis retiré (§40, avec SM-22). **À vérifier** : étape vide ; étape sans point (chaque étape) ; règle jamais appliquée (`condition-analysis.ts`) ; document inutilisé (document facultatif demandé par aucun point ni aucune règle) ; étape très complexe ; règles contradictoires possibles ; document obligatoire dans une étape sans point ; règle de la méthode sans effet ; document que rien n'ajoute ; question non obligatoire lue par une règle.
- **Écarts au §22, écrits.** « Document sans modèle associé » n'est pas compté : une première version n'a jamais de modèle, un modèle s'associe à une méthode publiée (`documents/service.ts:1006-1008`). « Aucune validation » est compté par étape, la première comprise. Forme : « ‹n› problèmes détectés : ‹b› bloquant, ‹v› à vérifier ». Exemple (Atelier 1.0.0, PARCOURS §2) : 6 problèmes, 1 bloquant, 5 à vérifier ; après correction, 5 problèmes, 0 bloquant : « Publier définitivement la version 1.0.0 malgré 5 points à vérifier ».

### 5.7 Modèles de règles (§19)

Des données d'exemple copiées dans la méthode, sans lien gardé, comme `workflow-models.ts`. Premier jeu générique (ARB-E-04) : criticité, type de projet, budget, fournisseur, données personnelles, statut d'un point.

## 6. Points de validation et documents attendus (§7, §17, §22)

- **Modèle.** Une étape a au plus une sortie (`exit`), qui fait passer à la suivante, et jusqu'à 20 points décidés pendant l'étape (`points[]`) ; la clôture garde son point. [H] Ordre linéaire, une seule étape en cours.
- **Niveaux [D] D-139 (Q-VALIDATIONS).** Deux seulement : « pour information » (n'arrête rien ; interdit à une sortie et à la clôture, SM-13) et « obligatoire », égal au « bloquant » de la mission : le passage est refusé tant que ce qui est demandé (décision, documents, réunions) manque. Les sorties et clôtures actuelles deviennent « obligatoires » : rien ne change pour les projets. L'exception justifiée reste un réglage de chaque point (`derogable`, §4.4, D-133). Décisions : validé, validé avec réserves, refusé, exception justifiée (SM-14).
- **Fourni (ARB-I-09) [D] D-139 (Q-FOURNI).** Un document attendu est fourni quand un élément rattaché (`items.method_element`) est dans un état de réussite, catégorie `done` (`method.ts:214`) ; « Abandonné » et « Annulé » (`cancelled`) ne comptent pas. Une réunion attendue doit avoir eu lieu (tenue). Pour passer quand même : exception justifiée si le point la permet, motif dans l'historique. La case « Terminé » et l'archivage d'une carte ne comptent jamais [D] D-66. Les versions déjà publiées gardent leur règle (Méthode par phases : « validés ou abandonnés », `phases-1.3.0.ts:258`, `:272`, `:283`).
- **Vérification implicite.** Un document obligatoire ajoute « ‹document› est fourni » au point qui le cite, sinon à la sortie de son étape, ou à la clôture si `phase` vaut `null` ; elle est enregistrée avec la décision (`checks`).
- **Document obligatoire sans étape (§22, « livrable obligatoire sans étape » ; ARB-I-08).** Bloquant pour un document obligatoire, ou qu'une règle peut rendre obligatoire, si (a) l'étape ou le point cité n'existe pas ; (b) sa sorte n'a aucun état « fait » ; (c) il est rattaché à un point « pour information », refusé aussi à l'écran (SM-14). `phase: null` est valide. Dans une étape sans point (décision sans prérequis, `method.ts:400`) : « à vérifier », puis règle (a) ci-dessous.
- **Trois règles de passage [P], choix d'ORCH hors de la réponse D-139, chacune refusable.** (a) Un document d'une étape sans point est rappelé au passage, sans bloquer : « Bilan du projet » manque, l'étape « Bilan » se passe avec un rappel. (b) Une question rendue obligatoire par une règle de la méthode est demandée au point suivant, sans bloquer la fiche. (c) Entre deux règles de la méthode contraires, « obligatoire » l'emporte et l'écran le dit.
- **Couleur, conditions d'entrée (ARB-R-15).** Couleur : champ v2, toujours avec son nom écrit (§31, SM-14). Conditions d'entrée : reportées, inscrites « reporté » dans STATUS.
- **Réunions attendues (SM-20, ex SM-15)** : nom, objectif, étape ou fin du projet, point, rôles, obligation, type cité. Le contrôle des présences (`src/core/meetings/closure.ts:9-17`) devient une option de la méthode, active par défaut (ARB-R-30), [H] portée par la v2 (`modules.meetings` est strict, `meetings/config.ts:63`).
- **Création du projet (ARB-R-05)** : deux temps gardés (`NewProjectWizard.tsx:137-155`) ; documents et réunions attendus affichés « à fournir », avec « Créer ce document », jamais créés d'office ; aucune transaction à travers le module des réunions (`scripts/check-boundaries.mjs:21-38`).

## 7. Versionnement (§23, §26)

| Mission | Stockage | Écran |
|---|---|---|
| Brouillon | `draft` | jamais écrasé en silence (`baseChecksum`) |
| Publiée | `published` | immuable |
| Archivée | `deprecated` (valeur gardée) | « Archiver… », motif obligatoire comme aujourd'hui (`contracts/api/core.ts:236`) ; « Restaurer ». Plus proposée aux nouveaux projets ni comme cible ; ses projets continuent. |
| Brouillon archivé | `method_draft_archive` (NEUF) | « Brouillons archivés », motif facultatif, « Restaurer » |

- « Dépréciée », « Remettre en service » et « mettre de côté » sont retirés (`StudioPage.tsx:67-68`, `mots-methodes.ts:14`) ; les anciennes lignes du Journal les gardent (ARB-R-18). La colonne des versions s'intitule « État » [D] D-139 (Q-MOT).
- **Brouillon archivé (ARB-I-06) [P]** : lecture d'ORCH de D-64 (1) (« Archiver », restaurable ; réponse sur le Kanban) et de la mission (§4, §23, §26), annoncée et réversible.
  1. `method_draft_archive` : id UUID, method_key, version, name, description, definition, checksum, origin, created_at, created_by, derived_from_key, archived_at, archived_by, reason. Créée par `core.0014`, répliquée, portée espace.
  2. Archiver déplace la ligne en une transaction et libère clé@version : la numérotation (`core/methods.ts:247-248`) ne saute pas ; la version peut être recréée et importée.
  3. Restaurer remet le brouillon à sa version si elle est libre et supérieure à la dernière publiée, sinon à la mineure suivante libre : « Le brouillon est restauré en version 2.4.0 : la version 2.3.0 existe déjà. »
  4. `methods.createDraft` reçoit une définition initiale facultative, en une transaction ; l'assistant (`guided-flow.ts:238`) et la copie en conflit (`DraftEditor.tsx:412`) n'appellent plus `deleteDraft`, gardé au contrat pour le rejeu, et qui archive.
  5. `projectfile/verify.ts:315` dit : « Une version de cette méthode existe ici en brouillon : publiez-la ou archivez-la, puis recommencez. Rien n’a été modifié. »
- **Immuabilité** (`core.0014`, déclencheur de `core/migrations.ts:361-373`). Hors brouillon, figés : définition, empreinte, clé, version, `derived_from_key`, `derived_from_version`, `method_uid`, nom, description, origine, `created_*`, `published_*`, `release_note`, `applies_to` ; jamais de retour à `draft`. Archiver et restaurer n'écrivent que `status`, `deprecated_at`, `deprecated_by`, `deprecation_reason` (`core/migrations.ts:244-246` ; `core/methods.ts:461`, `:485`).
- **Note, auteur, Nouvelle version (§26)** : note facultative à la publication ; auteur affiché ; « Nouvelle version » depuis toute version. **Restaurer (ARB-R-08)** : « La version redevient proposée pour les nouveaux projets ; son contenu ne change pas. »
- **Droits (ARB-I-16).** [D] REV-ST-2 : « Réglable, par défaut selon les recommandations » (`DECISIONS.md:448`) ; défauts lus par la coordination [P] : voir pour tous, modifier pour le Responsable, publier, archiver, importer pour l'Administrateur. [D] REV-ST-3 (b) : sans droit, bouton absent, jamais grisé. [D] D-31 (RC-16) : tout compte actif crée un projet (`catalog.ts:198`), donc « Utiliser » reste offert en lecture seule. Export et import en lecture seule : §9. [P] Archiver et restaurer reprennent les droits existants (`catalog.ts:186-191`). Droits du Studio face à RC-16 (`RECADRAGE_2026-10-25.md:76`, droits d'un projet réduits à « lecture » ou « modification ») et RC-2 : reporté, raison : révision générale hors Studio.
- **Fermeture (ARB-R-17)** : pas d'enregistrement automatique ; « Enregistrer », « Quitter sans enregistrer », « Annuler » (SM-10). Aujourd'hui, la fenêtre principale n'écoute que `closed` (`main.ts:280`).

## 8. Projet et version, changement de version (§24, §25)

- **GARDÉ.** Le projet porte `method_key` et `method_version` (clé étrangère), toujours interprété avec sa version (`methodOf`, `core/phases.ts:136-137`). La publication n'écrit jamais dans `projects` ; rien n'est copié dans le projet. Méthode proposée par défaut : `builtin.simple` (ARB-R-19).
- **Différences (SM-16).** `diffMethods(a, b)`, pure (`src/core/domain/method-diff.ts`), compare par identifiant étapes, points, prérequis, documents, réunions, règles, sortes, champs, états, transitions ; une étape renommée est « renommée ». Résumé : « + 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée ». Pour la publication, l'import et le changement de version.
- **Impacts** (`planMethodMigration`, champs facultatifs de `MigrationPlan`) : obligations avant et après ; points décidés disparus (décision gardée) ; éléments rattachés retirés (contenu gardé) ; modèles concernés (`documents.checkMethodVersion`).
- **Trois impasses prouvées (ARB-R-02)** [V exécuté le 2026-11-03 sur `ab4c4d64`, sonde hors dépôt, clôture non dérogeable, `git status` inchangé] : **P1**, étape insérée avant l'étape en cours : clôture impossible (relecture verite-code) ; **R1**, étape ajoutée à la fin quand tout est passé : étape en cours nulle, `phasesComplete` false, `canClose` false, `blocking` [] ; **R2**, étape à venir placée avant cadrage : étape en cours réalisation, `canClose` false, `blocking` []. Causes [V lu] : étape nouvelle « à venir » (`core/phases.ts:109`) ; la suivante est `def.phases[index + 1]` (`:358-361`) ; la clôture exige toutes les étapes passées (`:400`, `:425`) ; le plan ne bloque que la disparition de l'étape en cours (`domain/migration.ts:134-136`).
- **Garde provisoire (ARB-I-05), SM-06, jusqu'à SM-26.** Le plan reçoit l'état des lignes `project_phases` et détecte P1, R1 et R2. Si la clôture de la version cible n'admet pas d'exception justifiée (`closure.derogable` faux ou absent ; sans `closure`, jamais : `core/phases.ts:407`, `:426`), ligne bloquante : « Après ce changement, l’étape « Cadrage » ne pourrait plus être validée et le projet ne pourrait plus être clôturé. » Sinon, changement permis avec la ligne « à vérifier » : « Après ce changement, l’étape « Cadrage » ne pourra plus être validée : la clôture demandera une exception justifiée. » SM-26 remplace la garde par la conception suivante.
- **Q-MIGRATION [D] D-139** : « prévenir et a la place d'avoir sans objet noter que le projet a été géré sous la version x.x et donc ce document n'existait pas […] et avoir une validation du chef de projet comme quoi ce document ne peut pas être compléter. Il faut une action qui permet d'accepter ou non le document car dans certains projet on peut remplir les documents de la nouvelle version de la méthode celon l'avancement et la complexité ». **Conception [P], SM-26** : avant « Passer à la version », la liste des éléments NOUVEAUX restés derrière le projet (étape, document attendu, réunion attendue, point), avec « 1 étape ajoutée avant l’étape en cours : Cadrage ». Pour CHACUN, le chef de projet choisit « À compléter » (l'élément devient attendu ; une étape à compléter placée avant l'étape en cours est rattrapée, sans rouvrir aucune étape validée) ou « Non applicable : projet géré sous la version ‹x.y.z› », qui doit être VALIDÉ par lui (nom, date, trace dans l'historique du projet). Jamais de mention « sans objet » automatique ; aucun nouvel état d'étape « sans objet ». Tant qu'un élément n'est pas tranché, le changement n'est pas proposé. Une décision « Non applicable » ne s'efface pas ; une étape ainsi validée ne retient plus la clôture. [O] pour ORCH : droit ou rôle du « chef de projet » ; une étape « À compléter » avant l'étape en cours (le projet y revient-il ?) ; reprise d'un « non applicable » en « à compléter » ; stockage (colonne `resolution` ou table dédiée).
- **Cas (d) (ARB-I-04).** Une étape validée n'est jamais rouverte : quand une décision fait avancer le projet, l'étape suivante est la première étape non passée **située après l'étape décidée**, dans l'ordre de la version ; sinon, aucune n'est en cours. Une étape non passée placée avant n'est jamais rendue active par SM-06 : elle relève de la garde, puis de la liste de Q-MIGRATION (SM-26) ; sinon SM-06 appliquerait « À compléter » à la place du chef de projet, et la ligne « à vérifier » deviendrait fausse. Corrigé par SM-06 sans attendre, et annoncé.
- **Rien n'est perdu** : documents validés, décisions (ajout seul), historique, preuves (`checks`), valeurs retirées (instantané). **M1** [V rejoué en Phase 0] : la date prévue 2027-03-01 devient nulle après le retour arrière, l'instantané omettant `planned_end` (`project-migration.ts:33-39`) ; SM-06 y met toutes les colonnes de `project_phases` ; un essai prouve des tables identiques après un aller-retour, Journal mis à part. Cet instantané reste en base (`:132-139`) : ce n'est pas une copie de sécurité de l'espace, faite seulement avant une migration de la base (`backup/index.ts:278`) [V lu] ; aucun écran ne promet une copie qui n'existe pas.
- [H] Aucun changement de version en masse. Les projets A (1.0.0) et B (1.1.0) se comparent, avec « ce qui change entre leurs versions » (ARB-R-14, SM-26).
- **Vers une copie de sa méthode (REV-ST-1, ARB-E-06).** Un modèle associé à la méthode K sert aussi aux projets dont la méthode descend de K (`derived_from_key`), si la sorte existe avec l'usage « document » dans leur version : « Modèle de la méthode d’origine « ‹nom› » ». Rien n'est copié ni effacé. Aujourd'hui, `documents/service.ts:1408`, `:1483`, `:1975`, `:3435` refusent si `project.methodKey !== t.method_key`. Lot SM-19, par le responsable du module Documents.

## 9. Fichier de méthode v2 et fichier du projet (§27)

- **GARDÉ.** L'enveloppe `project-os/method-pack` v1 reste lisible, et une méthode v1 s'exporte toujours ainsi (ARB-I-24) : un poste « avant Studio » l'importe. Limite écrite : uid, filiation, note et « À quels projets » ne voyagent pas.
- **Enveloppe v2 [P], SM-18 (ex SM-14)**, réservée aux méthodes v2 :

```json
{ "format": "project-os/method-pack", "formatVersion": 2, "exportedAt": "…", "exportedBy": "nom, ou vide",
  "software": { "version": "…" }, "requires": { "methodFormat": 2, "modules": ["meetings"] },
  "method": { "…": "définition v2 stockée" }, "methodChecksum": "= method_versions.checksum",
  "release": { "publishedAt": "…", "note": "…" }, "about": { "appliesTo": "…" },
  "lineage": { "uid": "…", "derivedFrom": { "key": "…", "version": "…" } },
  "dependencies": [{ "kind": "document_template", "typeKey": "…", "deliverable": "…", "sha256": "…" }],
  "checksum": "SHA-256 canonique de toute l'enveloppe, hors checksum et signature" }
```

- **Empreinte** sur toute l'enveloppe (aujourd'hui, la définition seule, `pack.ts:54`). Sans secret, elle n'authentifie personne ; le refus dit : « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » Signature facultative : SM-35 (ex SM-14b). `exportedBy` : la personne qui exporte, vide avec « Exporter sans mon nom ». Le fichier v1 porte DÉJÀ ce nom (`author`, `pack.ts:52`, `studio/packs.ts:46`) : aucun écran n'écrit « v1 : la méthode seule » ni ne promet « aucun nom ».
- **Droits d'export et d'import.** « Exporter la version… » reste offert au compte « Lecture seule » : `studio.exportPack` est une lecture (`catalog.ts:273`), l'Observateur a les lectures (`presets.ts:70-73`), D-133, §49. L'import n'est visible qu'avec `studio.importPack` (`catalog.ts:275`, administrateur) ; « sur ce poste seulement » reste pour qui l'a sans `methods.importDefinition` (`PackDialogs.tsx:265-269`).
- **Avant import, dans cet ordre** : taille ; JSON ; garde d'entrée ; enveloppe (format connu, sinon la phrase d'ARB-I-24) ; empreinte ; définition, par le lecteur ; modules exigés ; dépendances (absente : « à vérifier », import sans le modèle ; autre empreinte ou illisible : bloquant, corruption de modèle, §22) ; collisions ; zéro bloquant (corrige `core/methods.ts:385-386`) ; aperçu « Ce qui change » ; écriture en une transaction ; journal technique. Un import invalide n'écrit rien.
- **Collisions.** `builtin.` et `pret.` : l'entrée doit être celle du logiciel installé (`core/methods.ts:353-358`). Même clé, version et empreinte : rien. Même clé et version, autre empreinte : refus, clé de remplacement proposée. Même `method_uid` : nouvelle version ; autre uid : autre méthode, clé proposée ; uid absent d'un côté : règle actuelle.
- **Journal d'un export (ARB-R-18)** : ni chemin ni nom de fichier (SM-04) ; aujourd'hui, le chemin y est (`studio/packs.ts:64-67`).
- **Fichier du projet** : définition seule embarquée (`contracts/project-file.ts:221-222`) ; reste au format 2, pas de format 3 ; refusé entre postes de versions différentes (`verify.ts:343`, puis `:344`, §4.2). **Colonnes neuves de portée projet (ARB-R-03)** : aucune ne finit par `_id` sans porter l'UUID d'une ligne du fichier, sinon il est « hostile » (`verify.ts:55`, `:192` ; référence absente : `:204`), d'où `point_key` ; chacune (`items.method_element`, `point_key`…) passe un essai « donner, puis reprendre » qui la remplit.
- **Relais (ARB-R-21) [D] D-139 (Q-RELAIS).** Une version reçue dans un fichier du projet avec une empreinte valide échappe aux nouveaux bloquants (D-61 ne dit rien des contrôles d'une méthode reçue). Le projet est repris comme aujourd'hui (`projectfile/take.ts:176`, `apply.ts:74`), avec un avertissement, la méthode marquée « à vérifier » et une ligne au journal technique du poste. Raison : une version publiée avant ces contrôles (P3, bloc invalide) reste lisible, et ses projets doivent circuler. Les nouveaux contrôles s'appliquent toujours à la publication et à l'import d'un fichier de méthode. Pour corriger : publier une nouvelle version, puis y faire passer le projet.
- `pret.*` reste lié au logiciel (`verify.ts:303-311`). **Import « depuis un document » (§14) [P]** : reporté, annoncé, inscrit « reporté, raison » dans STATUS ; la mission dit « lorsque possible », aucun format source n'est défini, et un import approximatif pourrait perdre une obligation sans le dire.

## 10. Sécurité, intégrité, sauvegarde, réplication, journal technique (§28 à §30, §47)

| Menace (§28) | Existant [V lu] | Cible |
|---|---|---|
| Code, XSS, chemins | Interpréteur fermé ; SQL paramétré ; CSP `script-src 'self'` (`src/renderer/index.html:7`) ; `contextIsolation`, `sandbox` (`main.ts:115-117`) ; `refuseInsideDirectory` (`studio/packs.ts:35`) | Opérateurs et effets fermés ; textes rendus comme du texte ; aucun chemin tiré du contenu ; modèles rangés par empreinte |
| Imbrication, clés piégées, taille | `RangeError` dès 2 000 niveaux, rendu `INTERNAL` ; `valueOf` lit les clés héritées ; 373 ms bloquées pour 9,8 Mio | `input-guard.ts` avant zod (SM-04) : profondeur 64, tailles, `__proto__`, `constructor`, `prototype` refusés partout ; clés de champ réservées ; `Object.hasOwn` ; bornes (ARB-R-20) |
| Confidentialité, D-60 (14) | Écart : « N sur M conforme(s) » compte tout (`domain/phases.ts:48`, `:60`) ; seul `failing` est filtré (`access/service.ts:1409-1411`), contre la garantie de `:155`. Limite écrite : `projectCount` compte tout, corbeille comprise (`core/methods.ts:49`), car `:155` laisse « Non filtrées » les définitions de l'espace ; affiché par `ExtensionsPage.tsx:182`, `MethodViewer.tsx:267`, `StudioPage.tsx:115`, `:318` | ARB-I-17 : nombres recomptés sur les objets lus, sans la corbeille, toujours affichés ; drapeau de passage calculé sur tout ; s'y ajoute « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. », sans nombre ni nom. `projectCount` : changement annoncé. SM-07, SM-08 (ex SM-03) |
| Dépendances (ARB-E-03) | `npm audit` du 2026-11-03 : 27 failles à l'arbitrage, 29 au rejeu (basses 3 → 5) ; dans les deux, 0 critique, 4 hautes (electron 44.7.0, zod 4.6.5, vite, undici) | MAJ-DEPENDANCES-SECURITE (hors Studio) ; SM-34 refait l'audit ; §46 : 0 critique |

**Intégrité (§29).** Toute écriture d'une définition passe par `src/backend/modules/core/methods.ts`, en transaction. Brouillon : garde, clés de champ, structure, bornes. Publication, import d'un fichier de méthode, bibliothèque : zéro bloquant, blocs de modules compris. Méthode reçue dans un fichier du projet : garde, structure, empreinte ; nouveaux bloquants « à vérifier » (ARB-R-21, [D] D-139). Rejeu : garde et structure. Bloquants ajoutés : P3, contrôle « erreur » impossible, blocs invalides (SM-04) ; référence cassée, identifiant en double, effet interdit, documents d'ARB-I-08, point inaccessible, méthode vide (ARB-R-29), corruption de modèle (SM-24). Les 19 méthodes fournies gardent 0 bloquant et leur empreinte.

**Corruption de modèle (§22) [P]**, deux lectures : une définition dont la structure ou l'empreinte ne tient plus est déjà refusée (`core/methods.ts:124-129`) ; un modèle de document associé, illisible ou d'empreinte différente, devient bloquant (SM-24, avec SM-19). L'empreinte d'une version stockée ne change jamais : `canonicalJson` reste tel quel, car une clé propre `__proto__`, hors de l'empreinte aujourd'hui (`canonical.ts:10-12`), rendrait sa version « altérée » ; la garde refuse cette clé à l'écriture (ARB-R-20).

**Sauvegarde (§30).** Les données du Studio sont des tables, prises par `VACUUM INTO` (`backup/archive.ts`), avec les fichiers des modèles (sauf partage de l'entreprise, ce que le Studio dit). Une copie automatique précède chaque migration de la base (`backup/index.ts:52`, `:159`, `:278`). `core.0014` et les suivantes sont à sens unique : un espace mis à jour ne se rouvre plus avec la version précédente ; seul retour, cette copie, en perdant le travail fait depuis ; tous les postes d'une équipe doivent être à jour. Choix non réversible (§50, D-133), accepté [D] D-139 (Q-FORMAT) : SM-11 n'attend plus de réponse. Pas de `git revert` après intégration : une nouvelle migration corrige (ARB-R-10). SM-21 (ex SM-16) restaure dans un dossier vide et met à jour l'espace « avant Studio » (ARB-R-09).

**Réplication.** Tables du noyau répliquées (`core/index.ts:18-27`) ; `method_draft_archive` le sera, classée dans les inventaires (f1a, recovery-fields, f3b). L'équipe est arrêtée (RC-3). Un paramètre d'API neuf ne passe pas sur un poste plus ancien (`contracts/api/core.ts:35` ; `UNSUPPORTED`, `dispatcher.ts:256-262`), qui refuse l'espace après `core.0014` (`WORKSPACE_TOO_NEW`, `db/migrations.ts:41`), comme après `core.0012` (choix d'ORCH D-60 (1), [P]).

**Lecture qui écrit (ARB-R-22).** `phases.overview` et `closureOverview` écrivent dans `project_phases`, répliquée, par `sync()` (`core/phases.ts:99-115`, appelé en `:138`, `:398`) ; le portefeuille aussi, qui appelle `phases.overview` quand les lignes d'un projet dérivent de la méthode (`portfolio/service.ts:464-467`, `:493`). SM-07 calcule les lignes manquantes en mémoire, par une fonction pure partagée ; on n'écrit qu'à la création, à la décision, au plan, au rôle, au changement de version et à la réception d'un fichier du projet. Essai : `total_changes()` inchangé autour des indicateurs du portefeuille, projet sans lignes d'étapes.

**Journal technique (§47), SM-05 (ex SM-04).** Aujourd'hui, une erreur `INTERNAL` ne va que sur la sortie d'erreur (`dispatcher.ts:377`). Cible : `src/backend/app/tech-log.ts`, sur le poste, hors de l'espace, une ligne JSON par événement, 5 fichiers de 1 Mio au plus ; champs fermés (horodatage, code, clé@version, identifiants techniques, nombres, durées), jamais une valeur saisie, un titre, un nom ni un chemin. Événements : chargement, refus de publication, changement de version, import, sauvegarde, règle impossible à évaluer. Export depuis l'Aide, sans réseau. Le Journal (`events`) reçoit `archived`, `restored`, `draft_archived`.

## 11. Performance et mode graphique (§20, §33)

- **Mesures de la Phase 0** [V lu, perf-resultats.txt, non relancé] : validation 21 à 25 ms ; publication 28 à 37 ms ; lecture d'un fichier de méthode 29 à 32 ms ; points de 30 étapes et clôture sur 4 000 éléments : 756 ms avec 260 prérequis (A), 5,7 ms avec 30 (B), le coût suivant prérequis × éléments.
- Un seul point par appel (`evaluateMilestone`, `core/phases.ts:126`) : environ 24 ms au pire [H, 756 ÷ 31]. **Rien ne change par défaut** (ARB-R-12) : SM-02 mesure un point ; SM-14 n'indexe qu'au-delà de 100 ms. Cible : modèle interprété en cache ; 100 règles en 50 ms (SM-22) ; écrans mesurés par SM-02, puis SM-29 (ex SM-22).
- **Mode graphique (ARB-R-24).** La liste reste la source de vérité ; un graphe serait une vue calculée. Aucune position dans la définition ; des positions manuelles iraient dans un bloc de présentation séparé, ignoré par le moteur. Les étapes conditionnelles ou parallèles (§20) n'entrent pas dans le schéma tant que le moteur ne les exécute pas (§61). Candidats lus, non adoptés : `@xyflow/react`, `@dagrejs/dagre` (MIT) ; rien n'est adopté sans présentation au propriétaire.

## 12. Méthodes de référence (§19, §38, §41)

- **Réponse [D] D-139 (Q-DSI).** Aucune méthode DSI ni mention de la structure ; la compétence « methodo-projet » n'est pas une source ; rien n'est codé dans le noyau ([D] D-09 ; `CLAUDE.md` : « pack facultatif »). Le livrable 21 du §58 devient « méthodes de référence » [P, à faire confirmer]. `builtin.simple` reste proposée par défaut (ARB-R-19) : plus de dépendance à Q-DSI.
- **Les dix méthodes, dans l'ordre de priorité du propriétaire [D]** (lots : §13) :

| # | Méthode | Sort | Lot |
|---|---|---|---|
| 1 | PRINCE2 7 | mise à niveau de `pret.etapes` « Étapes contrôlées (inspirée de PRINCE2®) » | SM-31 |
| 2 | PMBOK 8 | mise à niveau de `pret.cinq_temps` « Management de projet (inspirée du PMBOK® Guide) » | SM-31 |
| 3-5 | Scrum, Kanban, Cycle en V | relecture de `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v` | SM-32 |
| 6 | AgilePM | NEUVE | SM-36 |
| 7 | ITIL | relecture de `pret.services` | SM-32 |
| 8 | SAFe | NEUVE ; niveau projet et équipes d'équipes ; le programme est renvoyé à SM-37 | SM-36 |
| 9-10 | MSP, MoP | étude seule (SM-37), puis construction conditionnelle | SM-37, SM-38 |

- **Règles.** Une mise à niveau est une NOUVELLE version fournie (2.0.0) à côté de la 1.0.0, qui reste intacte (version publiée figée, `builtin-frozen`, P3) ; noms « … (inspirée de PRINCE2® 7) » et « … (inspirée du PMBOK® Guide, 8e édition) » ; format v2 seulement quand il sert (documents, points, réunions nommés). Contenu rédigé par nous, jamais copié d'un manuel. Marques selon Q-STU-1 [D] (« Mention tout de suite », « inspirée de … ® »), sans logo ni badge. Sources consultées et licences : `docs/studio/phase0/ARBITRAGE.md`, § « Méthodes de référence : sources consultées » (aucune page d'éditeur ouverte ; Scrum Guide 2020 sous CC BY-SA 4.0 : attribution si du contenu en est repris, sinon « inspirée de Scrum »).
- **Livraison [P, question à ORCH].** Les six existantes sont `pret.*` (« prêtes à l'emploi, sur demande », Q-STU-6, `library/index.ts:21`, `DECISIONS.md:364`) ; les quatre neuves suivent ce canal. D-139 dit « de base dans l'outil » : exige-t-il « fournies » (builtin) plutôt que « sur demande » ? [O]
- **Non-régression (§38) [P].** Les 19 méthodes fournies (lot SM-02) gardent 0 bloquant et leur empreinte ; plus aucune méthode DSI. « Agile itératif » (`pret.agile`) et « Hybride : jalons et itérations » (`pret.hybride`) ne sont pas retirés (§49, D-64) [P, à confirmer par le propriétaire].
- **Relevé du code programme et portefeuille [V lu à `e70d7d68`, aucune trace dans les branches non intégrées]** (étude : SM-37, `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`) :
  1. Un seul objet « portefeuille » : tous les projets de l'espace, sans regroupement (`portfolio/index.ts:1-25`) ; `portfolio.overview` ne prend que `today` et `includeClosed` (`contracts/api/portfolio.ts:315`) ; une table, `portfolio_capacities` (`portfolio/migrations.ts:6-19`).
  2. `Project` n'a ni parent, ni groupe, ni programme (`contracts/entities.ts:121-147`) ; une méthode décrit un projet (`MethodDefinition`).
  3. Les liens `depends_on` relient des objets, dont un amont d'un autre projet (`core/portfolio/dependencies.ts:15`, `:123`), sans dépendance projet à projet ; charge et capacité sont par ressource (`core/portfolio/workload.ts:1-9`).
  4. Aucune priorisation calculée, seulement des filtres de signaux (`IndicatorsPanel.tsx:40-65`) ; aucun UC « programme » (UC-21 seul, `docs/USE_CASES.md:39`).
  5. Manque pour MSP : objet programme, rattachement projet-programme, bénéfices, tranches, cohérence inter-projets, gouvernance. Pour MoP : critères et score, décision d'arbitrage tracée, segments, enveloppe, scénarios, revue périodique.

## 13. Hypothèses, points ouverts, réponses D-139

**Hypothèses [H]** : rien n'est renommé ; étapes linéaires ; aucun changement de version en masse ; présences portées par la v2 ; bornes secondaires par SM-04 ; leçons du marché sur pages non chargées.

**Points ouverts [O]** : ceux marqués au fil du texte (§2, §4.2, §5.2, §6, §7, §8, §12) ; modèle associé à une méthode en brouillon (`documents/service.ts:795-799` exige une version publiée ; SM-19) ; paramètres tolérés au rejeu, si la réplication reprend ; version installée chez le propriétaire (ARB-E-05 : « Quelle version de Project OS est installée sur votre PC (menu Aide, À propos), ou aucune ? »), sinon la tête intégrée juste avant `core.0014` ; amendement de l'engagement de D-133 si des lots partent avant la fin de SM-01 (écrit par ORCH).

**Réponses du propriétaire [D] D-139 (2026-11-04).** Plus aucune des 8 questions n'est posée ; ces réponses priment sur tout. Q-DUREES reste retirée (D-132 (2)).

| Code | Réponse | Où |
|---|---|---|
| Q-FORMAT | Nouvelle forme acceptée ; une méthode sans nouvelle fonction garde l'ancienne ; copie automatique avant la mise à jour de la base | §4.2, §10 |
| Q-VALIDATIONS | « Obligatoire » = « bloquant » ; deux niveaux ; exception justifiée réglable par point | §4.4, §6 |
| Q-FOURNI | Seul un document réussi compte ; une réunion doit être tenue | §6 |
| Q-RETROACTIF | Garder le passé ; rappel au prochain point de validation | §5.5 |
| Q-MIGRATION | Prévenir ; par élément, « à compléter » ou « non applicable : projet géré sous la version x.y.z », validé par le chef de projet ; jamais « sans objet » automatique | §8 |
| Q-DSI | Aucune méthode DSI ; dix méthodes de référence | §12 |
| Q-MOT | « Statut » (carte) ; « État » (colonne des versions) | §2 |
| Q-RELAIS | Reprendre avec un avertissement | §9 |

**Lots et sommes (ARB-R-26) [H, calculés].** 37 lots (SM-01 à SM-34, plus SM-36, SM-37, SM-38 ; SM-28 et SM-38 conditionnels) : 783 à 1 329 $ ; plus SM-35, facultatif (12 à 20 $), CORR-MIGRATIONS-FIGEES (4 à 8 $) et MAJ-DEPENDANCES-SECURITE (6 à 15 $), hors Studio. SM-31 : 30-50 $ ; SM-32 : 12-24 ; SM-36 : 30-50 ; SM-37 : 6-12 ; SM-38 : 30-70. Sans réponse à attendre : SM-01 à SM-08 et 2 lots hors Studio, 99 à 183 $. Chemin critique : SM-01, 03, 09, 10, 11, 13, 14, 17, 20, 22, 26, 27, 29, 34 = 402 à 644 $ ; SM-31, 32, 36, 37, 38 sont parallèles. Ordre (ARB-R-04, ARB-R-31) : la file `core/**` suit F3D, actif : SM-04 → SM-06 → SM-07 → SM-11 → SM-13 → SM-14 → SM-17 → SM-26 ; SM-19 suit aussi F3D, qui tient `documents/service.ts` (registre:937) ; SM-33 suit CAL-b et CAL-c ; SM-31, SM-32, SM-36 en vague 6 avec SM-27 ; SM-37 en vague 0 ; SM-38 en vague 7. Files du registre en attente : uc08-LST, FIP-a, RO-2, T1a, T1c, T1g-n, FIP-b, T2a, sd-T4 (LIRE, HIST, PIL-V2 intégrés).
