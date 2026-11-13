> **Version 2 (2026-11-04), après les réponses du propriétaire (D-139, qui priment sur tout) et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.

# Architecture cible du Studio de méthodes

- **Statut** : canonique ; remplace le brouillon v0 (`docs/studio/brouillons-phase0/`). Rien n'est construit : c'est une cible.
- **Base** : `claude/scr-integration`, base `ab4c4d64`, relue à `ec73877`. Constats de code à `e70d7d68` : le diff `e70d7d68..ec73877` ne touche que `docs/`, aucun fichier `src/` cité n'a changé [V exécuté, `git diff --stat`]. Lignes de `DECISIONS.md` à `ec73877` (D-139 : ligne 147).
- **Mission** : `docs/studio/MISSION_STUDIO.md`, §59 étape C ; §10 à §12, §20, §23 à §30, §38, §41, §47. Lancement : D-133.
- **Repères** : `ARB-I-xx` (décisions), `ARB-E-xx` (éléments, preuves), `ARB-R-xx` (réponses, règles d'ORCH) de `docs/studio/phase0/ARBITRAGE.md` : propositions ou constats d'ORCH, jamais des réponses du propriétaire. « R-xx » seul : réponse du propriétaire du registre. Lots SM-01 à SM-38 (« ex SM-… » à la première mention) ; critères : `STUDIO_IMPLEMENTATION_PLAN.md` ; état réel : `STUDIO_ARCHITECTURE.md`.

**Légende.** **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert. Sort d'une partie : **GARDÉ** ; **ÉTENDU** (ajouts compatibles) ; **REMPLACÉ** (raison écrite) ; **NEUF**.

## 1. Résumé

On fait évoluer, on ne réécrit pas : six couches existantes [V], aucune fonction supprimée [D] D-133 ; objets neufs facultatifs, une méthode sans eux reste v1 (ARB-R-01) ; migration `core.0014` à sens unique acceptée [D] D-139. Réponses D-139 : §13.

## 2. Principes

| # | Principe | Source |
|---|---|---|
| P1 | Une méthode est une donnée ; le moteur ne connaît que des capacités génériques. | [D] D-133, D-09 |
| P2 | Le Studio ne modifie jamais un projet. | §10 ; [V grep] ses écrans n'appellent que `methods.*`, `studio.*`, `shell.choose*`, `documents.checkMethodVersion` |
| P3 | Ce qui est publié ne change plus, ni son texte ni sa façon d'être lu. | §23 ; ARB-R-11 [P] |
| P4 | Rien n'est effacé définitivement. | §25, §26 ; [P] lecture de D-64 (1), réponse sur le Kanban |
| P5 | La couche métier décide ; l'écran n'est jamais la seule barrière. | §29 |
| P6 | Aucun code venu d'une méthode n'est exécuté. | §28 |
| P7 | Ni règle de la méthode, ni réunion, ni Kanban ne fait avancer le projet ; une validation reste humaine. | [D] D-66, D-69 (Kanban) ; [P] extension |
| P8 | Un seul modèle, deux niveaux d'affichage : simple, puis « Plus d'options ». | §3, §17 |
| P9 | Aucune dépendance obligatoire à un réseau, un cloud ou une IA. | `CLAUDE.md` |
| P10 | Un contrat, un responsable : contrat de méthode à COORD (registre:78), prêté à SM-13. | CTRL-5 |
| P11 | Ordre : intégrité, non-régression, simplicité, cohérence, maintenabilité, sécurité, performance, esthétique. | §62 |
| P12 | On ne remplace une partie qui marche que sur une mesure. | §49, ARB-R-12 |

**Mots** (glossaire de l'arbitrage). Choix d'ORCH [P] : « règle de la méthode », jamais « règle » seul (Règles automatiques, `kanban-rules-messages.ts:3` ; la mission dit « Règle », §4, §25) ; « documents », pas « livrables » ; étape d'exemple « Bilan », pas « Validation → Clôture » (§16) ; « fourni », jamais « terminé » ; « exception justifiée », pas « dérogation ». [D] D-139 (Q-MOT) : « Statut » pour les états d'une carte, « État » pour la colonne des versions de méthode. « Bloquant » n'est plus un niveau de point : c'est la GRAVITÉ d'un problème de contrôle (« ‹b› bloquant, ‹v› à vérifier »).

**Étude des solutions existantes (§8)** : absente ; le « partiel » est un tableau de leçons [H] du brouillon v0, sans source, non repris. Reportée, raison : aucun composant adopté (§9 de la mission sans objet) [O : lot dédié ou report, demandé à ORCH].

## 3. Couches (§10)

Six couches : Studio (`src/renderer/features/studio`, 27 fichiers TS/TSX ; `src/core/studio`, 16 ; `src/backend/modules/studio`), qui écrit un brouillon par `methods.*` et ne touche jamais un projet ; définition ; validation ; version publiée ; moteur ; instance projet. Transverses : fichier de méthode, pack, fichier du projet, sauvegarde, réplication (arrêtée, RC-3), Journal, journal technique (NEUF).

| Couche | GARDÉ | ÉTENDU, NEUF, REMPLACÉ |
|---|---|---|
| Studio | Catalogue, Copier, Nouvelle version, assistant, éditeur en 9 onglets, simulation, essai, éléments de départ, bibliothèque `pret.*`, packs | ÉTENDU : galerie (SM-12, ex SM-09) ; frise et panneau d'étape (SM-09, ex SM-05) ; problèmes cliquables, publication (SM-10, ex SM-07) ; assistant en 7 pages (SM-25, ex SM-20) ; deux scénarios (SM-23, ex SM-18). NEUF : règles en phrase (SM-22, ex SM-17) ; « Ce qui change » (SM-16, ex SM-12). Les 9 onglets restent sous « Plus d'options ». |
| Définition | Schéma v1 (`method.ts:486-515`, `formatVersion` littéral 1, `:18`), lu pour toujours | NEUF : `method-v2.ts`, lecteur unique `domain/method-reader.ts` (SM-13, ex SM-08). |
| Validation | `validateMethodDefinition` (`method-validation.ts:34-46`), `simulation.ts`, `validateMethodBlock`, `methods.publish` (`core/methods.ts:418-452`) | NEUF : garde d'entrée `domain/input-guard.ts`, avant zod (SM-04, ex SM-01). ÉTENDU : « zéro bloquant » ; contrôles des objets neufs (SM-24, ex SM-19). Raison [V] : blocs invalides importés (`core/methods.ts:385-386`) ; `RangeError` à 2 000 niveaux. |
| Version publiée | `method_versions` : clé (`method_key`, `version`), états, empreinte SHA-256 vérifiée à la première lecture (`core/methods.ts:118-133`), `derived_from_key` | ÉTENDU par `core.0014` (SM-11, ex SM-06) : `release_note`, `applies_to`, `method_uid`, `derived_from_version`, nulles par défaut ; déclencheur étendu (§7), car il ne protège aujourd'hui que définition, empreinte, clé, version, filiation, état (`core/migrations.ts:361-373`). NEUF : `method_draft_archive`. |
| Moteur | `domain/{conditions,workflow,expressions,phases,migration}.ts` (conditions : `conditions.ts:172-238`) ; services `core/{phases,items,projects,project-migration}.ts` | NEUF : modèle interprété ; `obligations.ts` (SM-17, ex SM-13) ; `method-diff.ts` (SM-16) ; `phase-rows.ts` (SM-07, ex SM-03 a). ÉTENDU : points multiples (SM-14, ex SM-10) ; plan de changement de version (SM-06, ex SM-02 ; SM-26, ex SM-21). |
| Instance projet | `projects` (clé et version épinglées), `project_phases`, `items`, `project_migrations` ; `milestone_decisions` et `events` en ajout seul ; la publication n'écrit jamais dans `projects` | ÉTENDU par colonnes nulles (le `CHECK` de `project_phases.status` ne change pas sans reconstruire la table, `core/migrations.ts:189`) : `milestone_decisions.point_key` (SM-14), `items.method_element` (SM-17), choix « à compléter » / « non applicable » du changement de version (stockage laissé à SM-26 : colonne `resolution` ou table dédiée). REMPLACÉ : instantané complet (M1, SM-06) ; lecture qui écrit (ARB-R-22, SM-07). |

## 4. Modèle cible (§7, §11, §12)

### 4.1 Version de schéma et version de méthode

| Notion de la mission | Nom gardé | Où [V] | Sens |
|---|---|---|---|
| `schemaVersion` | `formatVersion` de la définition | `method.ts:18`, `:488` | 1 ; 2 si un objet neuf est employé (documents, réunions, points multiples, règles, criticité, marqueur d'unité des durées) |
| `methodVersion` | `version` | `method.ts:490` | MAJEUR.MINEUR.CORRECTIF, croissante à la publication (`core/methods.ts:436-439`) |
| — | `formatVersion` du fichier de méthode | `core/studio/pack.ts:23` | 1 ; 2 pour une méthode v2 |
| — | `formatVersion` du fichier du projet | `contracts/project-file.ts:18` | 2, inchangé, jamais 3 (§4.2) |

- [H] Rien n'est renommé (empreintes et essais cassés). `formatVersion` n'est jamais affiché ; une version ne change de format que si elle emploie un objet neuf.
- **Sémantique figée.** Les règles de lecture (vérifications implicites, « fourni », règles de la méthode, contradictions, niveaux) font partie du format : les obligations étant recalculées à chaque lecture, en changer une changerait en silence les projets existants (§23). Donc (ARB-R-11) [P] : le format 2 reste révisable jusqu'à SM-34 ; aucune v2 n'est publiée dans un espace réel avant la livraison ; SM-28 (ex SM-08b) reporte une réponse tardive ; ensuite, changer une règle de lecture demande un format 3 de la méthode (le fichier du projet reste au format 2).

### 4.2 Lecteur unique, deux accès (ARB-R-06)

- **Constat [V].** `record()` rend `parseDefinition(row)` (`core/methods.ts:114-116`), un `JSON.parse` sans schéma ni contrôle de `formatVersion` (`:118-133`) ; la copie reprend la définition entière (`:249`, `:258`). Remplie de valeurs par défaut, une copie de v1 deviendrait v2 et un import identique ne serait plus reconnu (`:361-368`).
- **Cible [P], SM-13.** `src/core/domain/method-reader.ts` : la **définition stockée** sert l'API, le Studio, la copie, l'export, l'empreinte et la reconnaissance d'un import ; le **modèle interprété**, réservé au moteur et mis en cache par version, donne à chaque notion v2 sa valeur par défaut (une sortie v1 devient un point « obligatoire » ; une v1 n'a ni règle, ni document, ni réunion attendus). Un `formatVersion` inconnu est refusé, même stocké, avec une ligne au journal technique ; une clé inconnue n'est jamais ignorée en silence.
- **Consommateurs du schéma v1 (ARB-I-14)** [V exécuté, grep] : 12 fichiers, 19 appels, tous détenus et modifiés par SM-13 (liste dans l'arbitrage, `core/methods.ts` en tête ; `core/packs/format.ts` reste v1 pour les packs d'éléments). `validateMethodDefinition` devient le seul juge ; un essai grep prouve qu'aucun fichier n'appelle `MethodDefinitionSchema` hors de `method-validation.ts` et du lecteur.
- **Écriture : la plus ancienne forme qui suffit** (ARB-R-01). Un brouillon reste v1 sans objet neuf ; au premier, il passe en v2 sans que la personne le voie, et revient en v1 s'il n'en reste aucun. Copier une v1 donne une v1.
- **Postes de versions différentes** [V]. Un poste « avant Studio » a un code figé : il refuse un fichier de méthode v2 (`core/studio/pack.ts:87-91`), importe un v1, et refuse tout fichier du projet d'un poste qui a `core.0014`. L'en-tête porte toutes les migrations (`projectfile/service.ts:272`), comparées avant la méthode (`verify.ts:343` puis `:344` ; `domain/project-file.ts:195-201`), message « version plus récente » (`verify.ts:98`, l'inverse `:99`). Le fichier du projet reste donc au format 2 : pas de format 3, qui ne serait jamais lu.
- **Messages (ARB-I-24, ARB-R-28).** Fichier de méthode trop récent : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » [P] [O] Un format de méthode changé sans migration devrait le faire suivre.

### 4.3 Objets (§11)

- **GARDÉ** : méthode (`key`, `name`, `description`) ; version ; étapes (`phases[]`, `key`) ; activités (sortes à trait `action`, éléments de départ) ; formulaires, champs, rôles (`projectForm`, `projectFields`, `objectTypes`, `projectRoles`, de l'information, ADR-R7) ; conditions de transition, contrôles de cohérence.
- **ÉTENDU** : couleur d'étape ; points de validation (`exit`, `closure`, plus `points[]`, `id`) ; prérequis (`checks[]`, `id` en v2).
- **NEUF**, chacun avec un `id` : documents attendus (`deliverables[]`, `deliverableCategories[]`) ; réunions attendues (`expectedMeetings[]`, qui citent un type de `modules.meetings`) ; règles de la méthode (`conditionalRules[]`) ; marqueur d'unité des durées (`durationUnit`, SM-13) ; criticité du projet (`projectCriticality.field` : un champ en liste ordonnée dont les options sont les niveaux, aucun niveau imposé ; SM-15, ex SM-11).
- **Hors définition** (§4.6) : `method_uid`, `derived_from_key`, `derived_from_version`, `applies_to`, état, dates, auteur, note, modèles, permissions.

### 4.4 Esquisse du format v2 [P]

Ce n'est pas le contrat : SM-13 l'écrit, avec un ADR. Tout ce qui est neuf est facultatif ; une v1 dont seul `formatVersion` passe à 2 est une v2 valide, interprétée à l'identique. Pas de bloc `meta`.

```ts
MethodDefinition_v2 = { format: 'project-os/method', formatVersion: 2,  // version de schéma
  key, version, name, description,                                      // version de la méthode
  projectFields, projectForm?, objectTypes, workflows, projectRoles?, views, dashboard?, modules?,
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
Deliverable = { id, label, description?, phase: string | null,          // null = vérifié à la clôture
  point?, category?, typeKey, obligation: 'required'|'optional', appliesByDefault? }
ExpectedMeeting = { id, label, objective?, meetingType?, phase: string | null, point?, roles?,
  obligation, appliesByDefault? }
ConditionalRule = { id, label?, when: MethodRuleCondition, then: ObligationEffect[] }
MethodRuleCondition = Condition v1 sur les champs du projet
  | { op: 'at_least', field, value } | { op: 'point', point, is: 'undecided'|'approved'|'refused'|'derogated' }
ObligationEffect = { do: 'require'|'make_optional'|'include'|'exclude', target: { kind: 'deliverable'|'meeting'|'projectField', id } }
  | { do: 'include'|'exclude', target: { kind: 'point', id } }          // points[] seulement
```

`at_least` et `point` ne vont que dans le « Si » d'une règle de la méthode, comme `linked` dans les transitions ; noms distincts de `RuleCondition` (Kanban, `automation-rules.ts:70`). [D] D-139 : `level` n'a que deux valeurs ; « required » est l'ancien « bloquant ». `derogable`, « exception permise » (§7), reste réglable par point (`MilestoneEditor.tsx:291-297`) : un jalon existant devient un point « obligatoire » qui garde son `derogable` (`phases-1.3.0.ts:255`, `:269`, `:288`).

### 4.5 Correspondance avec l'actuel [V]

| Actuel (`method.ts`) | Cible | Sort |
|---|---|---|
| `formatVersion` littéral 1 (`:488`) ; `PhaseSchema` (`:394-410`) ; `exit` (`:401`), `closure` (`:509`) : `MilestoneSchema` (`:383-390`) | 1 ou 2, par le lecteur ; `Phase_v2` : + `color`, `points[]` ; `ValidationPoint`, `derogable` par point | ÉTENDU |
| `deciderRole` (`:389`), ignoré à la clôture | lu aussi à la clôture, pour information (SM-14) | ÉTENDU |
| `suggestedDurationDays` (`:407`), « jours calendaires (décision R-11, écart EC-38) » (`:402-406`) | inchangé pour les versions déjà publiées [D] D-136 (3) ; nouvelles : au choix de la méthode [D] D-145, marqueur `durationUnit` (SM-13), jours de travail (SM-33, ex SM-26) | GARDÉ |
| `RESERVED_FIELD_KEYS` (`:34`) | + `category`, `constructor`, `prototype`, `__proto__` refusés à l'écriture (ARB-R-20) | ÉTENDU |
| `status` draft, published, deprecated (`core/migrations.ts:25`) ; `created_by`, `published_by` non exposés | gardés ; `deprecated` affiché « Archivée » ; auteur affiché (SM-11) | GARDÉ, ÉTENDU |

- D-18 (`DECISIONS.md:26`, R-11) n'impose pas les jours du calendrier : choix de mise en œuvre EC-38 (ARB-R-23).
- **Durées des nouvelles versions.** [D] D-132 (2) : « Partout dans le produit on compte que les jours de travails » ; [D] D-136 (3) garde en jours du calendrier « les durées et formules des méthodes publiées ». [D] D-145 : « Au choix dans chaque méthode » (jours de travail ou jours du calendrier, par méthode) ; le contrat v2 (SM-13) porte ce marqueur (`durationUnit`) ; une v1, et une v2 sans marqueur, restent en jours du calendrier (lecture figée, §4.1) ; choisir les jours de travail rend la méthode v2 (ARB-R-01). [P] À dire au propriétaire : une copie de v1 garde « jours du calendrier » tant que son auteur n'en choisit pas d'autre.
- **Écart gardé au §7** (« 1 à N étapes ») : 0 étape admis (Méthode simple, vierge, Tableau libre) ; ni sorte ni étape : bloquant (ARB-R-29).

### 4.6 Hors de la définition

- **Colonnes de `method_versions`** : état, dates, auteur, origine, note ; **`core.0014`** : `method_uid`, `derived_from_version`, `applies_to` (facultatif, 500 signes, figé à la publication), aussi dans l'enveloppe v2 (`lineage`, `about.appliesTo`). Dans la définition, ils la feraient passer en v2 dès la copie et changeraient l'empreinte, alors qu'un import identique doit être reconnu (`core/methods.ts:361-368` ; ARB-R-01, ARB-I-03). Absents du fichier du projet (définition seule, `contracts/project-file.ts:221-222`) : limite écrite.
- **Modèles documentaires** : module Documents, modèle → (clé de méthode, sorte) (`documents/service.ts:795-812`) ; lien tenu par ce module (ARB-R-16, SM-19, ex SM-13b), transport par empreinte. **Permissions** (`src/core/access/catalog.ts`) : une méthode importée n'accorde jamais un droit (§28). **Obligations d'un projet** : calculées à la lecture, une version publiée étant commune à ses projets.

### 4.7 Identifiants (§12)

- **GARDÉ.** Les clés des étapes, sortes, champs, états, options, vues et rôles sont stables, indépendantes du libellé ; en changer une casserait `items.type_key`, `items.state`, `project_phases.phase_key`, `milestone_decisions.phase_key`.
- **Pas de fausse continuité (ARB-I-12).** La clé d'une étape est tirée du libellé (`src/core/studio/editing.ts:24-31`) : une étape retirée puis recréée sous le même nom reprendrait l'historique des projets. [P] Une étape neuve ou dupliquée reçoit une clé jamais employée par une version antérieure. « Rétablir l'étape … de la version 1.0.0 » est reporté.
- **NEUF.** Documents et réunions attendus, points, règles et catégories reçoivent un identifiant opaque compatible avec `KEY_PATTERN` (`method.ts:21`) (`src/core/studio/ids.ts`, SM-13) ; un doublon est bloquant (§22, §40). Prérequis et transitions n'en reçoivent un qu'en brouillon v2 (SM-14, SM-16) ; en v1, différences par position et contenu : limite écrite.
- **Identifiant universel (ARB-R-01).** `method_uid`, UUID v7 (ADR-0006), le même pour toutes les versions d'une clé, neuf pour une copie, passé en paramètre (rejeu identique). Sans uid : les 19 méthodes fournies, les méthodes existantes, celles reçues par un fichier du projet ou un pack v1.
- **Point de sortie v1** : identifié par la clé de son étape ; les décisions existantes (`point_key` nul) restent rattachées.

### 4.8 Bornes (ARB-I-19)

**À l'écriture seulement** : une version enregistrée reste lisible. **Un seul multiplicateur** : 3 fois le jeu du §33 (90 étapes, 600 documents, 300 règles, 150 réunions attendues, 630 sortes, variante B) ; la performance se mesure sur le jeu ×1.

Bornes : profondeur JSON 64, comme `findForbiddenKey` (`domain/project-file.ts:29-49`) ; 100 étapes, 20 points par étape ; 1 000 documents attendus, 200 réunions attendues ; 500 règles de la méthode, 20 effets par règle ; 1 000 sortes d'élément ; définition canonique 1,75 Mio ; fichier importé 5 Mio, inchangé (`pack.ts:25`).

- **Pourquoi 1,75 Mio** [V, perf-resultats.txt] : l'export indenté pèse 2,4 à 2,8 fois la définition (165 → 457 Kio ; 282 → 686 Kio) ; 5 Mio ÷ 2,85 ≈ 1,75 Mio : toute version publiable se réexporte (essai au plafond, SM-04). Le plafond actuel est de 10 Mio [V], à l'API (`contracts/api/common.ts:48`, `core.ts:49`) et dans le fichier du projet, « hostile » au-delà (`domain/project-file.ts:120`) : [P] 1,75 Mio vaut pour brouillon, publication, import d'un fichier de méthode ou de la bibliothèque ; 10 Mio reste la limite de lecture et du relais. De 1,75 à 10 Mio, une version reste lisible, son export est refusé au-delà de 5 Mio, avec une phrase.
- [H] Autres bornes (un message de condition de 4 Mio passe aujourd'hui) : SM-04, sur les mesures de SM-02 (ex SM-00b).

## 5. Règles de la méthode (§18, §19, §28)

### 5.1 Ce qu'on garde

`Condition` (`method.ts:94-104`, schéma `:146-169`) et `evaluateCondition` (`conditions.ts:172-238`) [V] : fermé, synchrone, déterministe, sans `eval`, motif d'échec en français. Écartés : `eval` (CSP `script-src 'self'`), second langage ou syntaxe textuelle (§18). Règles automatiques : « événement d'une carte → action » ; règle de la méthode : « réponses du projet → obligations ».

### 5.2 Ce qu'une condition lit

- La **valeur enregistrée** d'une question du projet, criticité comprise, même masquée.
- La **dernière décision enregistrée** sur un point (`op: 'point'`) : accordé (validé, ou validé avec réserves), refusé, passé par exception, pas encore décidé. [O] Distinguer « validé avec réserves » relèverait du contrat de SM-13.
- Rien d'autre : ni les autres règles, ni les éléments un par un (rôle des prérequis), ni l'heure, ni un autre projet, ni les droits, ni le Kanban (D-66).

### 5.3 Opérateurs, ET et OU

Liste ordonnée : « est », « n'est pas », « est l'un de », « au moins Élevée » (`eq`, `neq`, `in`, `at_least`). Oui ou non, nombre, date : « Oui », « supérieur à », « au plus »… (`eq`, `gt`, `gte`, `lt`, `lte`). Tout champ : « est renseigné » (`filled`). Point de validation : « est accordé », « est refusé »… (`point`).

- **`at_least` (ARB-I-13)** compare le rang de l'option dans la version, sans traduction en `in` : avec « Très critique » ajouté, `in [Élevée, Critique]` l'oublierait et le projet le plus critique perdrait son obligation sans message.
- **ET dans un bloc, OU entre les blocs** (`any(all(…), all(…))`), jamais mélangés sur une ligne ; au-delà de deux niveaux, phrase en lecture seule (`ConditionsEditor.tsx:150-161`) ; aucune syntaxe montrée.

### 5.4 Quatre effets (ARB-I-07)

`require` « devient obligatoire » et `make_optional` « devient facultatif » visent un document, une réunion ou une question ; `include` « est ajouté » et `exclude` « est retiré » visent aussi un point.

- Un point n'est visé que par « est ajouté » ou « est retiré », jamais s'il est lu par une condition de règle. Exemple valide : « Si « Validation de l’étude » est refusée, alors « Revue des risques » est ajoutée », tant qu'aucune condition ne lit « Revue des risques ». Ni sortie d'étape ni clôture ne sont visées. Une question retirée garde sa valeur ; un point retiré, ses décisions.
- **Effets interdits** sans décision du propriétaire : changer une étape, un état, une valeur, une date ou un responsable ; créer ou supprimer un élément ; prévenir quelqu'un ; déclencher une autre règle (analogie avec D-112 (7) [D]).

### 5.5 Évaluation

- **Une fonction pure**, `resolveObligations(modèle interprété, réponses, décisions enregistrées)` (`src/core/domain/obligations.ts`, SM-17, SM-22) ; la date d'apparition d'une obligation (« devenue obligatoire le 12 mars ») vient de l'historique des réponses.
- **Pas de cascade, par construction** : valeurs par défaut, toutes les règles vraies en un passage, puis les contradictions ; toute permutation des règles donne le même résultat (essai de propriété).
- **Recalculé à chaque lecture, jamais stocké** : changer une réponse ne demande aucune migration. Un seul calcul pour la fiche, le panneau d'étape, les points, « Essayer ma méthode » et la création d'un projet (`e-methode-essai-parite.test.ts`).
- **Raison visible** : « obligatoire parce que la criticité est Critique (règle de la méthode « Analyse si critique ») ». Un compte qui ne lit pas la question n'en voit pas la valeur ([D] D-60 (14), D-114).
- Une règle impossible à évaluer ne libère jamais une obligation : « à vérifier », et une ligne au journal technique. Une décision enregistrée n'est jamais modifiée ; une obligation née après coup s'ajoute au PROCHAIN point de validation (« manquant, devenu obligatoire le ‹date› »), sans rouvrir l'étape validée : [D] D-139 (Q-RETROACTIF), on garde le passé.

### 5.6 Contradictions et contrôles (SM-24)

- **Contradiction** [P] : « obligatoire » l'emporte, et l'écran le dit (choix d'ORCH, §6 règle c).
- **Liste UNIQUE des contrôles** (SM-24 ; reprise dans le plan, le parcours E09, STATUS). **Bloquant** : aucun parcours ; référence inexistante ; règle cassée (effet interdit, effet visant un point lu par une condition, « obligatoire » ou « facultatif » sur un point, conditions identiques aux effets opposés) ; document obligatoire sans étape ; document obligatoire dépendant d'un point « pour information » (ARB-I-08) ; cycle ; point inaccessible ; identifiant incohérent ; corruption de modèle (empreinte ou fichier d'un modèle associé, avec SM-19) ; méthode vide (ARB-R-29) ; champ lu par une règle puis retiré (§40, avec SM-22). **À vérifier** : étape vide (ni document, ni réunion, ni point ; comptée seule, pas aussi « sans point ») ; étape sans point (chaque étape) ; règle jamais appliquée (`condition-analysis.ts`) ; document inutilisé (facultatif, demandé par aucun point ni aucune règle) ; étape très complexe ; règles contradictoires possibles ; document obligatoire dans une étape sans point ; règle de la méthode sans effet ; document que rien n'ajoute ; question non obligatoire lue par une règle.
- **Écarts au §22, écrits.** « Document sans modèle associé » n'est pas compté : une première version n'a jamais de modèle, un modèle s'associe à une méthode publiée (`documents/service.ts:1006-1008`). « Aucune validation » est compté par étape, la première comprise. Forme : « ‹n› problèmes détectés : ‹b› bloquant, ‹v› à vérifier ». Exemple (Atelier 1.0.0, PARCOURS §2) : 6 problèmes, 1 bloquant, 5 à vérifier ; après correction, 5 problèmes, 0 bloquant : « Publier définitivement la version 1.0.0 malgré 5 points à vérifier ».

### 5.7 Modèles de règles (§19)

Des données d'exemple copiées dans la méthode, sans lien gardé, comme `workflow-models.ts`. Premier jeu : criticité, type de projet, budget, fournisseur, données personnelles, statut d'un point.

## 6. Points de validation et documents attendus (§7, §17, §22)

- **Modèle.** Une étape a au plus une sortie (`exit`), qui fait passer à la suivante, et jusqu'à 20 points décidés pendant l'étape (`points[]`) ; la clôture garde son point. [H] Ordre linéaire, une étape en cours.
- **Niveaux [D] D-139 (Q-VALIDATIONS).** Deux seulement : « pour information » (n'arrête rien ; interdit à une sortie et à la clôture, SM-13) et « obligatoire », égal au « bloquant » de la mission : le passage est refusé tant que ce qui est demandé (décision, documents, réunions) manque. Les sorties et clôtures actuelles deviennent « obligatoires » : rien ne change pour les projets. L'exception justifiée reste un réglage de chaque point (`derogable`, §4.4, D-133). Décisions : validé, validé avec réserves, refusé, exception justifiée (SM-14).
- **Fourni (ARB-I-09) [D] D-139 (Q-FOURNI).** Un document attendu est fourni quand un élément rattaché (`items.method_element`) est dans un état de réussite, catégorie `done` (`method.ts:214`) ; « Abandonné » et « Annulé » (`cancelled`) ne comptent pas. Une réunion attendue doit avoir eu lieu (tenue). Pour passer quand même : exception justifiée si le point la permet, motif dans l'historique. La case « Terminé » et l'archivage d'une carte ne comptent jamais [D] D-66. Les versions déjà publiées gardent leur règle (Méthode par phases : « validés ou abandonnés », `phases-1.3.0.ts:258`, `:272`, `:283`).
- **Vérification implicite.** Un document obligatoire ajoute « ‹document› est fourni » au point qui le cite, sinon à la sortie de son étape, ou à la clôture si `phase` vaut `null` ; enregistrée avec la décision (`checks`).
- **Document obligatoire sans étape (§22, ARB-I-08).** Bloquant pour un document obligatoire, ou qu'une règle peut rendre obligatoire, si (a) l'étape ou le point cité n'existe pas ; (b) sa sorte n'a aucun état « fait » ; (c) il est rattaché à un point « pour information », refusé aussi à l'écran (SM-14). `phase: null` est valide. Dans une étape sans point (décision sans prérequis, `method.ts:400`) : « à vérifier », puis règle (a) ci-dessous.
- **Trois règles de passage [P], choix d'ORCH hors de la réponse D-139, chacune refusable.** (a) Un document d'une étape sans point est rappelé au passage, sans bloquer. (b) Une question rendue obligatoire par une règle de la méthode est demandée au point suivant, sans bloquer la fiche. (c) Entre deux règles de la méthode contraires, « obligatoire » l'emporte et l'écran le dit.
- **Couleur, conditions d'entrée (ARB-R-15).** Couleur : champ v2, toujours avec son nom écrit (§31, SM-14). Conditions d'entrée : reportées (STATUS).
- **Réunions attendues (SM-20, ex SM-15)** : nom, objectif, étape ou fin, point, rôles, obligation, type cité. Le contrôle des présences (`src/core/meetings/closure.ts:9-17`) devient une option de la méthode, active par défaut (ARB-R-30), [H] portée par la v2 (`meetings/config.ts:63`, strict).
- **Création du projet (ARB-R-05)** : deux temps gardés (`NewProjectWizard.tsx:137-155`) ; documents et réunions attendus « à fournir », jamais créés d'office ; aucune transaction à travers le module des réunions (`scripts/check-boundaries.mjs:21-38`).

## 7. Versionnement (§23, §26)

États (mission → stockage) : Brouillon → `draft`, jamais écrasé en silence (`baseChecksum`) ; Publiée → `published`, immuable ; Archivée → `deprecated` (valeur gardée), « Archiver… » avec motif obligatoire comme aujourd'hui (`contracts/api/core.ts:236`), « Restaurer », plus proposée aux nouveaux projets ni comme cible, ses projets continuent ; Brouillon archivé → `method_draft_archive` (NEUF), « Brouillons archivés », motif facultatif, « Restaurer ».

- « Dépréciée », « Remettre en service », « mettre de côté » sont retirés (`StudioPage.tsx:67-68`, `mots-methodes.ts:14`) ; le Journal garde ses anciennes lignes (ARB-R-18). La colonne des versions s'intitule « État » [D] D-139 (Q-MOT).
- **Brouillon archivé (ARB-I-06) [P]** : lecture d'ORCH de D-64 (1) et de la mission (§4, §23, §26), annoncée et réversible.
  1. `method_draft_archive` : les colonnes d'une version (id UUID, method_key, version, name, description, definition, checksum, origin, created_*, derived_from_key) plus archived_at, archived_by, reason ; créée par `core.0014`, répliquée, portée espace.
  2. Archiver déplace la ligne en une transaction et libère clé@version : la numérotation (`core/methods.ts:247-248`) ne saute pas.
  3. Restaurer remet le brouillon à sa version si elle est libre et supérieure à la dernière publiée, sinon à la mineure suivante libre : « Le brouillon est restauré en version 2.4.0 : la version 2.3.0 existe déjà. »
  4. `methods.createDraft` reçoit une définition initiale facultative, en une transaction ; l'assistant (`guided-flow.ts:238`) et la copie en conflit (`DraftEditor.tsx:412`) n'appellent plus `deleteDraft` (gardé pour le rejeu : il archive). `projectfile/verify.ts:315` dit : « …publiez-la ou archivez-la, puis recommencez. »
- **Immuabilité** (`core.0014`, déclencheur `core/migrations.ts:361-373`). Hors brouillon, figés : définition, empreinte, clé, version, `derived_from_key`, `derived_from_version`, `method_uid`, nom, description, origine, `created_*`, `published_*`, `release_note`, `applies_to` ; jamais de retour à `draft`. Archiver et restaurer n'écrivent que `status`, `deprecated_at`, `deprecated_by`, `deprecation_reason` (`core/migrations.ts:244-246` ; `core/methods.ts:461`, `:485`).
- **Note, auteur, Nouvelle version (§26)** : note facultative à la publication ; auteur affiché ; « Nouvelle version » depuis toute version. **Restaurer (ARB-R-08)** : « La version redevient proposée pour les nouveaux projets ; son contenu ne change pas. »
- **Droits (ARB-I-16).** [D] REV-ST-2 : « Réglable, par défaut selon les recommandations » (`DECISIONS.md:448`) ; défauts lus par la coordination [P] : voir pour tous, modifier pour le Responsable, publier, archiver, importer pour l'Administrateur. [D] REV-ST-3 (b) : sans droit, bouton absent, jamais grisé. [D] D-31 (RC-16) : tout compte actif crée un projet (`catalog.ts:198`), donc « Utiliser » reste offert en lecture seule ; export et import : §9. [P] Archiver et restaurer reprennent les droits existants (`catalog.ts:186-191`). Droits du Studio face à RC-16 (`RECADRAGE_2026-10-25.md:76`) et RC-2 : reporté, raison : révision générale hors Studio.
- **Fermeture (ARB-R-17)** : pas d'enregistrement automatique ; « Enregistrer », « Quitter sans enregistrer », « Annuler » (SM-10) ; la fenêtre principale n'écoute que `closed` (`main.ts:280`).

## 8. Projet et version, changement de version (§24, §25)

- **GARDÉ.** Le projet porte `method_key` et `method_version` (clé étrangère), toujours interprété avec sa version (`methodOf`, `core/phases.ts:136-137`). La publication n'écrit jamais dans `projects` ; rien n'est copié dans le projet. Méthode proposée par défaut : `builtin.simple` (ARB-R-19).
- **Différences (SM-16).** `diffMethods(a, b)`, pure (`src/core/domain/method-diff.ts`), compare par identifiant étapes, points, prérequis, documents, réunions, règles, sortes, champs, états, transitions ; une étape renommée est « renommée ». Résumé : « + 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée » (publication, import, changement de version).
- **Impacts** (`planMethodMigration`, champs facultatifs de `MigrationPlan`) : obligations avant et après ; points décidés disparus (décision gardée) ; éléments rattachés retirés (contenu gardé) ; modèles concernés (`documents.checkMethodVersion`).
- **Trois impasses prouvées (ARB-R-02)** [V exécuté le 2026-11-03 sur `ab4c4d64`, sonde hors dépôt, clôture non dérogeable] : **P1**, étape insérée avant l'étape en cours : clôture impossible ; **R1**, étape ajoutée à la fin quand tout est passé : étape en cours nulle, `phasesComplete` false, `canClose` false, `blocking` [] ; **R2**, étape à venir placée avant cadrage : étape en cours réalisation, `canClose` false, `blocking` []. Causes [V] : étape nouvelle « à venir » (`core/phases.ts:109`) ; suivante = `def.phases[index + 1]` (`:358-361`) ; clôture exigeant toutes les étapes passées (`:400`, `:425`) ; plan ne bloquant que la disparition de l'étape en cours (`domain/migration.ts:134-136`).
- **Garde provisoire (ARB-I-05), SM-06, jusqu'à SM-26.** Le plan reçoit l'état des lignes `project_phases` et détecte P1, R1 et R2. Si la clôture cible n'admet pas d'exception justifiée (`closure.derogable` faux ou absent ; sans `closure`, jamais : `core/phases.ts:407`, `:426`), ligne bloquante : « Après ce changement, l’étape « Cadrage » ne pourrait plus être validée et le projet ne pourrait plus être clôturé. » Sinon, changement permis, ligne « à vérifier » : « Après ce changement, l’étape « Cadrage » ne pourra plus être validée : la clôture demandera une exception justifiée. » SM-26 remplace la garde par la conception suivante.
- **Q-MIGRATION [D] D-139** : « prévenir et a la place d'avoir sans objet noter que le projet a été géré sous la version x.x […] et avoir une validation du chef de projet comme quoi ce document ne peut pas être compléter ». **[D] D-145** : (a) « non applicable : projet géré sous la version x.x » est validé par le Responsable de projet du projet (l'Administrateur s'il n'y en a pas ; seul sur son poste, la personne elle-même), nom et date à l'historique ; (b) une étape ajoutée avant l'étape en cours, choisie « à compléter », est rattrapée sans revenir en arrière (documents attendus au prochain point de validation, rien rouvert) ; (c) un « non applicable » peut redevenir « à compléter » par la même personne, l'historique garde les deux décisions ; (d) à la clôture, un « non applicable » validé compte comme fait (visible au bilan avec la mention de la version). **Conception [P], SM-26** : avant « Passer à la version », la liste des éléments NOUVEAUX restés derrière le projet (étape, document attendu, réunion attendue, point), avec « 1 étape ajoutée avant l’étape en cours : Cadrage ». Pour CHACUN, « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› », validé selon (a). Jamais de « sans objet » automatique ; changement non proposé tant qu'un élément n'est pas tranché. Seul le stockage (colonne `resolution` ou table) reste [O], à SM-26.
- **Cas (d) (ARB-I-04).** Une étape validée n'est jamais rouverte : quand une décision fait avancer le projet, l'étape suivante est la première étape non passée **située après l'étape décidée**, dans l'ordre de la version ; sinon, aucune n'est en cours. Une étape non passée placée avant n'est jamais rendue active par SM-06 : elle relève de la garde, puis de la liste de Q-MIGRATION (SM-26) ; sinon SM-06 appliquerait « À compléter » à la place du Responsable de projet, et la ligne « à vérifier » deviendrait fausse. Corrigé par SM-06 sans attendre, et annoncé.
- **Rien n'est perdu** : documents validés, décisions (ajout seul), historique, preuves (`checks`), valeurs retirées (instantané). **M1** [V rejoué] : la date prévue 2027-03-01 devient nulle après le retour arrière (`planned_end` absent de l'instantané, `project-migration.ts:33-39`) ; SM-06 y met toutes les colonnes de `project_phases` ; un essai prouve des tables identiques après un aller-retour (Journal à part). Cet instantané (`:132-139`) n'est pas une copie de sécurité de l'espace, faite seulement avant une migration de la base (`backup/index.ts:278`) [V] : aucun écran ne promet une copie qui n'existe pas.
- [H] Aucun changement de version en masse. Les projets A (1.0.0) et B (1.1.0) se comparent, avec « ce qui change entre leurs versions » (ARB-R-14, SM-26).
- **Vers une copie de sa méthode (REV-ST-1, ARB-E-06), SM-19.** Un modèle associé à la méthode K sert aussi aux projets dont la méthode descend de K (`derived_from_key`), si la sorte existe avec l'usage « document » : « Modèle de la méthode d’origine « ‹nom› » ». Rien n'est copié ni effacé. Aujourd'hui `documents/service.ts:1408`, `:1483`, `:1975`, `:3435` refusent si `project.methodKey !== t.method_key`.

## 9. Fichier de méthode v2 et fichier du projet (§27)

- **GARDÉ.** L'enveloppe `project-os/method-pack` v1 reste lisible, et une méthode v1 s'exporte toujours ainsi (ARB-I-24) : un poste « avant Studio » l'importe. Limite écrite : uid, filiation, note et « À quels projets » ne voyagent pas.
- **Enveloppe v2 [P], SM-18 (ex SM-14)**, réservée aux méthodes v2 : `project-os/method-pack` `formatVersion` 2 avec `exportedAt`, `exportedBy` (nom, ou vide), `software.version`, `requires` (`methodFormat` 2, modules), `method` (définition v2 stockée), `methodChecksum` (= `method_versions.checksum`), `release` (`publishedAt`, `note`), `about.appliesTo`, `lineage` (`uid`, `derivedFrom`), `dependencies` (`document_template` : `typeKey`, `deliverable`, `sha256`), `checksum` (SHA-256 canonique de toute l'enveloppe, hors `checksum` et signature).
- **Empreinte** sur toute l'enveloppe (aujourd'hui, la définition seule, `pack.ts:54`). Sans secret, elle n'authentifie personne. Refus : « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » Signature facultative : SM-35 (ex SM-14b). `exportedBy` : la personne qui exporte, vide avec « Exporter sans mon nom ». Le fichier v1 porte DÉJÀ ce nom (`author`, `pack.ts:52`, `studio/packs.ts:46`) : aucun écran n'écrit « v1 : la méthode seule » ni ne promet « aucun nom ».
- **Droits d'export et d'import.** « Exporter la version… » reste offert au compte « Lecture seule » : `studio.exportPack` est une lecture (`catalog.ts:273`), l'Observateur a les lectures (`presets.ts:70-73`), D-133, §49. L'import n'est visible qu'avec `studio.importPack` (`catalog.ts:275`, administrateur) ; « sur ce poste seulement » reste pour qui l'a sans `methods.importDefinition` (`PackDialogs.tsx:265-269`).
- **Avant import, dans cet ordre** : taille ; JSON ; garde d'entrée ; enveloppe (format connu, sinon la phrase d'ARB-I-24) ; empreinte ; définition, par le lecteur ; modules exigés ; dépendances (absente : « à vérifier », import sans le modèle ; autre empreinte ou illisible : bloquant, §22) ; collisions ; zéro bloquant (corrige `core/methods.ts:385-386`) ; aperçu « Ce qui change » ; écriture en une transaction ; journal technique. Un import invalide n'écrit rien.
- **Collisions.** `builtin.` et `pret.` : l'entrée doit être celle du logiciel installé (`core/methods.ts:353-358`). Même clé, version et empreinte : rien ; même clé et version, autre empreinte : refus, clé de remplacement proposée. Même `method_uid` : nouvelle version ; autre uid : autre méthode ; uid absent d'un côté : règle actuelle.
- **Journal d'un export (ARB-R-18)** : ni chemin ni nom de fichier (SM-04) ; aujourd'hui le chemin y est (`studio/packs.ts:64-67`).
- **Fichier du projet** : définition seule embarquée (`contracts/project-file.ts:221-222`) ; reste au format 2, pas de format 3 ; refusé entre postes de versions différentes (`verify.ts:343`, puis `:344`, §4.2). **Colonnes neuves de portée projet (ARB-R-03)** : aucune ne finit par `_id` sans porter l'UUID d'une ligne du fichier, sinon il est « hostile » (`verify.ts:55`, `:192` ; référence absente : `:204`), d'où `point_key` ; chacune passe un essai « donner, puis reprendre » qui la remplit.
- **Relais (ARB-R-21) [D] D-139 (Q-RELAIS).** Une version reçue dans un fichier du projet avec une empreinte valide échappe aux nouveaux bloquants. Le projet est repris comme aujourd'hui (`projectfile/take.ts:176`, `apply.ts:74`), avec un avertissement, la méthode marquée « à vérifier » et une ligne au journal technique du poste. Raison : une version publiée avant ces contrôles (P3, bloc invalide) reste lisible, et ses projets doivent circuler. Les nouveaux contrôles s'appliquent toujours à la publication et à l'import d'un fichier de méthode. Pour corriger : publier une nouvelle version, puis y faire passer le projet.
- `pret.*` reste lié au logiciel (`verify.ts:303-311`). **Import « depuis un document » (§14) [P]** : reporté, annoncé, inscrit « reporté, raison » dans STATUS ; la mission dit « lorsque possible », aucun format source n'est défini, un import approximatif pourrait perdre une obligation sans le dire.

## 10. Sécurité, intégrité, sauvegarde, réplication, journal technique (§28 à §30, §47)

| Menace (§28) | Existant [V] (détail : `STUDIO_CURRENT_STATE.md`) | Cible |
|---|---|---|
| Code, XSS, chemins | Interpréteur fermé ; SQL paramétré ; CSP `script-src 'self'` (`src/renderer/index.html:7`) ; `contextIsolation`, `sandbox` (`main.ts:115-117`) ; `refuseInsideDirectory` (`studio/packs.ts:35`) | Opérateurs et effets fermés ; textes rendus comme du texte ; aucun chemin tiré du contenu ; modèles rangés par empreinte |
| Imbrication, clés piégées, taille | `RangeError` dès 2 000 niveaux ; `valueOf` lit les clés héritées | `input-guard.ts` avant zod (SM-04) : profondeur 64, tailles, `__proto__`, `constructor`, `prototype` refusés partout ; clés de champ réservées ; `Object.hasOwn` ; bornes (ARB-R-20) |
| Confidentialité, D-60 (14) | « N sur M conforme(s) » [2026-11-13 : « N sur M conformes », accordé, V2-2] compte tout (`domain/phases.ts:48`, `:60`) ; seul `failing` est filtré (`access/service.ts:1409-1411`), contre `:155`. `projectCount` compte tout, corbeille comprise (`core/methods.ts:49`) : `:155` laisse « Non filtrées » les définitions de l'espace ; affiché par `ExtensionsPage.tsx:182`, `MethodViewer.tsx:267`, `StudioPage.tsx:115`, `:318` | ARB-I-17 : nombres recomptés sur les objets lus, sans la corbeille, toujours affichés ; drapeau de passage calculé sur tout ; s'y ajoute « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. », sans nombre ni nom. `projectCount` : changement annoncé (SM-07, SM-08) |
| Dépendances (ARB-E-03) | `npm audit` du 2026-11-03 : 27 failles à l'arbitrage, 29 au rejeu ; 0 critique, 4 hautes (electron 44.7.0, zod 4.6.5, vite, undici) | MAJ-DEPENDANCES-SECURITE (hors Studio) ; SM-34 refait l'audit ; §46 : 0 critique |

**Intégrité (§29).** Toute écriture d'une définition passe par `src/backend/modules/core/methods.ts`, en transaction. Brouillon : garde, clés de champ, structure, bornes. Publication, import, bibliothèque : zéro bloquant, blocs de modules compris. Méthode reçue dans un fichier du projet : garde, structure, empreinte ; nouveaux bloquants « à vérifier » (ARB-R-21, [D] D-139). Rejeu : garde et structure. Bloquants ajoutés : P3, contrôle « erreur » impossible, blocs invalides (SM-04), puis ceux de la liste du §5.6 (SM-24).

**Corruption de modèle (§22) [P]** : une définition dont la structure ou l'empreinte ne tient plus est déjà refusée (`core/methods.ts:124-129`) ; un modèle de document associé, illisible ou d'empreinte différente, devient bloquant (SM-24, avec SM-19). `canonicalJson` reste tel quel, pour que l'empreinte d'une version stockée ne change jamais : une clé propre `__proto__`, hors de l'empreinte aujourd'hui (`canonical.ts:10-12`), la rendrait « altérée » ; la garde refuse cette clé à l'écriture (ARB-R-20).

**Sauvegarde (§30).** Les données du Studio sont des tables (`VACUUM INTO`, `backup/archive.ts`), avec les fichiers des modèles (sauf partage de l'entreprise, ce que le Studio dit). Une copie automatique précède chaque migration de la base (`backup/index.ts:52`, `:159`, `:278`). `core.0014` et les suivantes sont à sens unique : un espace mis à jour ne se rouvre plus avec la version précédente ; seul retour, cette copie, au prix du travail fait depuis ; tous les postes d'une équipe doivent être à jour. Choix non réversible (§50, D-133), accepté [D] D-139 (Q-FORMAT). Après intégration, une nouvelle migration corrige, sans `git revert` (ARB-R-10). SM-21 (ex SM-16) restaure dans un dossier vide et met à jour l'espace « avant Studio » (ARB-R-09).

**Réplication.** Tables du noyau répliquées (`core/index.ts:18-27`) ; `method_draft_archive` aussi, classée dans les inventaires (f1a, recovery-fields, f3b). L'équipe est arrêtée (RC-3). Un paramètre d'API neuf est refusé par un poste plus ancien (`contracts/api/core.ts:35` ; `UNSUPPORTED`, `dispatcher.ts:256-262`), qui refuse l'espace après `core.0014` (`WORKSPACE_TOO_NEW`, `db/migrations.ts:41`), comme après `core.0012` ([P] D-60 (1)).

**Lecture qui écrit (ARB-R-22).** `phases.overview` et `closureOverview` écrivent dans `project_phases` (répliquée) par `sync()` (`core/phases.ts:99-115`, appelé en `:138`, `:398`) ; le portefeuille aussi, via `phases.overview` (`portfolio/service.ts:464-467`, `:493`). SM-07 calcule les lignes manquantes en mémoire, par une fonction pure partagée ; on n'écrit qu'à la création, à la décision, au plan, au rôle, au changement de version et à la réception d'un fichier du projet. Essai : `total_changes()` inchangé autour des indicateurs du portefeuille, projet sans lignes d'étapes.

**Journal technique (§47), SM-05 (ex SM-04).** Une erreur `INTERNAL` ne va aujourd'hui que sur la sortie d'erreur (`dispatcher.ts:377`). Cible : `src/backend/app/tech-log.ts`, sur le poste, hors de l'espace, une ligne JSON par événement, 5 fichiers de 1 Mio au plus ; champs fermés (horodatage, code, clé@version, identifiants techniques, nombres, durées), jamais une valeur saisie, un titre, un nom ni un chemin. Événements : chargement, refus de publication, changement de version, import, sauvegarde, règle impossible à évaluer, relais « à vérifier ». Export depuis l'Aide, sans réseau. Le Journal (`events`) reçoit `archived`, `restored`, `draft_archived`.

## 11. Performance et mode graphique (§20, §33)

- **Mesures de la Phase 0** [V, perf-resultats.txt, non relancé] : validation 21 à 25 ms ; publication 28 à 37 ms ; lecture d'un fichier de méthode 29 à 32 ms ; 30 étapes et clôture sur 4 000 éléments : 756 ms avec 260 prérequis (A), 5,7 ms avec 30 (B), coût suivant prérequis × éléments.
- Un seul point par appel (`evaluateMilestone`, `core/phases.ts:126`) : environ 24 ms au pire [H, 756 ÷ 31]. **Rien ne change par défaut** (ARB-R-12) : SM-02 mesure un point ; SM-14 n'indexe qu'au-delà de 100 ms. Cible : modèle interprété en cache ; 100 règles en 50 ms (SM-22) ; écrans mesurés par SM-02, puis SM-29 (ex SM-22).
- **Mode graphique (ARB-R-24).** La liste reste la source de vérité ; un graphe serait une vue calculée. Aucune position dans la définition ; des positions manuelles iraient dans un bloc de présentation ignoré par le moteur. Étapes conditionnelles ou parallèles (§20) : hors schéma tant que le moteur ne les exécute pas (§61). Candidats lus, non adoptés : `@xyflow/react`, `@dagrejs/dagre` (MIT).

## 12. Méthodes de référence (§19, §38, §41)

- **Réponse [D] D-139 (Q-DSI).** Aucune méthode DSI n'est livrée ; « methodo-projet » n'est pas une source ; rien dans le noyau ([D] D-09). Le livrable 21 du §58 devient « méthodes de référence » [P, à faire confirmer]. `builtin.simple` reste proposée par défaut (ARB-R-19).
- **Les dix méthodes, dans l'ordre de priorité du propriétaire [D]** : 1 PRINCE2 7 et 2 PMBOK 8 : mises à niveau de `pret.etapes` (« Étapes contrôlées (inspirée de PRINCE2®) ») et `pret.cinq_temps` (« Management de projet (inspirée du PMBOK® Guide) ») (SM-31, 30-50 $) ; 3 Scrum, 4 Kanban, 5 Cycle en V, 7 ITIL : relectures de `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v`, `pret.services` (SM-32, 12-24 $) ; 6 AgilePM et 8 SAFe : NEUVES (SM-36, 30-50 $), SAFe au niveau projet et équipes d'équipes, le programme étant renvoyé à SM-37 ; 9 MSP et 10 MoP : étude seule, sans code (SM-37, 6-12 $, `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md`), puis construction (SM-38, 30-70 $), conditionnelle à SM-37, jamais avant. Dépendances : SM-13, SM-22, SM-23, SM-18, SM-02.
- **Règles.** Une mise à niveau est une NOUVELLE version fournie (2.0.0) à côté de la 1.0.0, qui reste intacte (version publiée figée, `builtin-frozen`, P3) ; noms « … (inspirée de PRINCE2® 7) » et « … (inspirée du PMBOK® Guide, 8e édition) » ; format v2 seulement quand il sert. Contenu rédigé par nous, jamais copié d'un manuel ; marques selon Q-STU-1 [D] (« Mention tout de suite », « inspirée de … ® »), sans logo ni badge. Sources et licences : `docs/studio/phase0/ARBITRAGE.md`, § « Méthodes de référence : sources consultées » (aucune page d'éditeur ouverte) ; [D] D-145 : textes avec nos mots, sources citées (Scrum Guide compris), aucun texte repris.
- **Livraison [D] D-145.** Les dix sont visibles d'office dans la galerie (rubrique « Fournies avec Project OS », ordre de D-139) et au choix de méthode d'un projet ; aucune imposée, `builtin.simple` reste proposée par défaut. Les six existantes sont aujourd'hui `pret.*` « sur demande » (Q-STU-6, `library/index.ts:21`) : l'affichage d'office le remplace pour les dix, clés et versions publiées intactes ; mécanisme : SM-31 [P].
- **Non-régression (§38) [P].** Les 19 méthodes fournies (SM-02) gardent 0 bloquant et leur empreinte ; aucune méthode DSI. « Agile itératif » (`pret.agile`) et « Hybride : jalons et itérations » (`pret.hybride`) sont gardées [D] D-145 (§49, D-64).
- **Relevé du code programme et portefeuille [V à `e70d7d68` ; rien dans les branches non intégrées]** :
  1. Un seul « portefeuille » : tous les projets de l'espace, sans regroupement (`portfolio/index.ts:1-25`) ; `portfolio.overview` ne prend que `today` et `includeClosed` (`contracts/api/portfolio.ts:315`) ; une table, `portfolio_capacities` (`portfolio/migrations.ts:6-19`).
  2. `Project` n'a ni parent, ni groupe, ni programme (`contracts/entities.ts:121-147`) ; une méthode décrit un projet (`MethodDefinition`).
  3. Les liens `depends_on` relient des objets, dont un amont d'un autre projet (`core/portfolio/dependencies.ts:15`, `:123`), sans dépendance projet à projet ; charge et capacité par ressource (`core/portfolio/workload.ts:1-9`).
  4. Aucune priorisation calculée (`IndicatorsPanel.tsx:40-65`, filtres de signaux) ; aucun UC « programme » (UC-21 seul, `docs/USE_CASES.md:39`).
  5. Manque pour MSP : objet programme, rattachement projet-programme, bénéfices, tranches, cohérence inter-projets, gouvernance. Pour MoP : critères et score, décision d'arbitrage tracée, segments, enveloppe, scénarios, revue périodique.

## 13. Hypothèses, points ouverts, réponses D-139

**Hypothèses [H]** : rien n'est renommé ; étapes linéaires ; aucun changement de version en masse ; présences portées par la v2 ; bornes secondaires par SM-04.

**Points ouverts [O]** : ceux marqués au fil du texte (§2, §4.2, §5.2, §6, §8, §12) ; modèle associé à une méthode en brouillon (`documents/service.ts:795-799` exige une version publiée ; SM-19) ; paramètres tolérés au rejeu ; amendement de l'engagement de D-133 si des lots partent avant la fin de SM-01 (écrit par ORCH). Réglé [D] D-145 : aucune version installée chez le propriétaire (ARB-E-05) ; premier essai Windows en installation neuve, mise à jour (§43, §44) vérifiée sur une version interne.

**Réponses du propriétaire [D] D-139 (2026-11-04).** Plus aucune des 8 questions n'est posée ; ces réponses priment sur tout. Q-DUREES reste retirée (D-132 (2)).
- **Q-FORMAT** : nouvelle forme acceptée ; une méthode sans nouvelle fonction garde l'ancienne ; copie automatique avant la mise à jour de la base (§4.2, §10).
- **Q-VALIDATIONS** : « obligatoire » = « bloquant » ; deux niveaux ; exception justifiée réglable par point (§6).
- **Q-FOURNI** : seul un document réussi compte ; réunion tenue (§6).
- **Q-RETROACTIF** : garder le passé ; rappel au prochain point (§5.5).
- **Q-MIGRATION** : prévenir ; par élément « à compléter » ou « non applicable : projet géré sous la version x.y.z », validé par le Responsable de projet (D-145) ; jamais « sans objet » automatique (§8).
- **Q-DSI** : aucune méthode DSI ; dix méthodes de référence (§12). **Q-MOT** : « Statut » (carte), « État » (versions) (§2). **Q-RELAIS** : reprendre avec avertissement (§9).

**Lots et sommes (ARB-R-26) [H, calculés].** 37 lots (SM-01 à SM-34, SM-36 à SM-38 ; SM-28 et SM-38 conditionnels) : 783 à 1 329 $ ; hors Studio, SM-35 facultatif (12 à 20 $), CORR-MIGRATIONS-FIGEES (4 à 8 $), MAJ-DEPENDANCES-SECURITE (6 à 15 $). Sans réponse à attendre : SM-01 à SM-08 et 2 lots hors Studio, 99 à 183 $. Chemin critique : SM-01, 03, 09, 10, 11, 13, 14, 17, 20, 22, 26, 27, 29, 34 = 402 à 644 $ ; SM-31, 32, 36, 37, 38 sont parallèles. Ordre (ARB-R-04, ARB-R-31) : file `core/**` après F3D, actif : SM-04 → 06 → 07 → 11 → 13 → 14 → 17 → 26 ; SM-19 après F3D (`documents/service.ts`, registre:937) ; SM-33 après CAL-b et CAL-c ; SM-31, 32, 36 en vague 6 avec SM-27 ; SM-37 en vague 0 ; SM-38 en vague 7. Files du registre en attente : uc08-LST, FIP-a, RO-2, T1a, T1c, T1g-n, FIP-b, T2a, sd-T4 (LIRE, HIST, PIL-V2 intégrés).
