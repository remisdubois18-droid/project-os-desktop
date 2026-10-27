# Conflits à deux postes (A2, A3, A5, A6, RV1) — conception de la correction

Chantier `COLLAB-0-CONFLITS` (vague 36), décision du propriétaire **D-47** (2026-10-27, « Tout corriger : conflits et documents »). Base : tête de `claude/scr-integration` (`bafdc2d`). **Conception seulement : aucun code, aucun essai modifié, aucune marque `it.fails` retirée.**

> **État au 2026-10-27 (COLLAB-S4-PREUVE)** : S1 à S3 fusionnées ; S4 exécutée — les cinq conflits prouvés par le parcours réel à deux instances (voir §10). Reste : QA-13 (message de la carte, clé brute), limite L2 (`it.fails` volontaire), A5b, REV-EQ-5 (b) (deux PC Windows).

Conventions de ce document (CLAUDE.md « Vérité et traçabilité ») : **[lu]** = lu dans le code ou un document, avec `fichier:ligne` ; **[déduit]** = raisonnement sur ce qui a été lu, non exécuté ; **[proposé]** = conception ; **[ouvert]** = décision ou vérification qui manque ; **[H]** = estimation heuristique. **Aucun essai n'a été exécuté** pour ce document (les dépendances ne sont pas installées dans cette session ; la fiche n'exigeait pas d'exécution). Tout constat de comportement est donc [lu] ou [déduit], jamais [V].

---

## 0. En bref

- Les cinq défauts ont **trois causes**, pas cinq :
  1. **Écriture invisible pour la détection** (A2, A3, A6) : la détection générique du point (`analyzeEntityWrite`) ne compare que les clés `changes` de l'événement d'historique. Les réunions n'écrivent aucune clé ; le compte associé à un rôle n'est pas une clé.
  2. **Texte dépendant de l'ordre des rejeux** (RV1) : une colonne JSON réécrite entière, dont les clés suivent l'ordre des rejeux.
  3. **Valeur recalculée au rejeu au lieu d'être portée** (A5) : l'instantané d'une référence de base est relu dans l'état du poste qui rejoue.
- **Aucun nouveau type de conflit, aucun jeton de version, aucun changement du protocole.** La concurrence existe déjà : la base causale `baseSeq` de chaque opération, l'index des opérations concurrentes du point (`ConcurrencyIndex`) et le type `same-field`. La vérification reste **au point, au rejeu** (là où elle est faite pour les capacités, les jalons et les rôles aujourd'hui). Le travail est dans les **modules**, pour que leurs écritures deviennent *visibles* à ce mécanisme.
- **A5 se corrige avec un mécanisme déjà intégré**, « journaliser sous » (`journalUnder`, patron REP-IMP) : l'origine calcule l'instantané une fois, l'opération le porte, tous les postes l'écrivent tel quel. Le `pinParams` imaginé par la fiche `sync-documents` n'est pas nécessaire (et n'est pas intégré).
- **Chevauchement à trancher** (§1) : la fiche `sync-documents` (en pause) a déjà *attribué* ces cinq défauts à trois de ses tranches (T0n, T0m, T6r), toutes derrière un empilement de contrats non intégrés (T0, T0k, T0p, T0r). Je propose de **les reprendre ici en quatre petites tranches** qui n'en dépendent pas, et de marquer les trois tranches « reprises ». Cela demande une décision d'ORCH (question Q1).
- **Coût [H] : 9 à 14 $** pour les quatre tranches d'exécution (§6). Limites résiduelles écrites au §8 : l'heure et l'auteur « modifié le/par » d'une réunion peuvent encore différer d'un poste quand deux postes écrivent des clés *différentes* de la même réunion ; la numérotation de deux références capturées en même temps (A5b) ; l'heure d'écriture au milliseconde près.

---

## 1. Rattachement, responsabilités et chevauchements (CTRL-5)

**[lu]** `docs/conception/propositions-2026-10-17/sync-documents.md` (fiche `sd`, 7 800 lignes, chantier `claude/chantier-sd-documents`, état « PAUSE (non livré) » aux derniers commits de cette branche) attribue déjà ces défauts :

| Défaut | Tranche `sd` | Contenu `sd` | Réf. |
|---|---|---|---|
| A2, A3 | **T0m** | événements de réunion avec `changes` par clé, reclassement `whole`→`update` des champs saisis ; + contrôles de projet à la réception, + publication d'un compte rendu (T0m-p) | `sync-documents.md:3939-3949` |
| A5 | **T0n** | instantané « calculé à l'origine et porté » par `pinParams` ; le numéro reste calculé sur le poste ; deux captures concurrentes = A5b → **T0j** | `:3871-3873`, `:3925-3929` |
| A6, RV1 | **T6r** | JSON canonique, `roles.<clé>.accountId` dans les changements, écriture égale déclarée, R-ECR-7 | `:3994-4004` |
| ordre | T0n → T0j → T0m → T6r | « fichier d'essai commun » | `:6160`, `:6379`, CA-11 `:3433-3442` |

Ces tranches **dépendent** de T0 (`pinParams`, `capturing()`), T0k, T0p (port au retour, `onOwnReturn`), T0r (écritures refusées, `refusedWrites`) et T1d. **[lu]** Aucune de ces pièces n'est dans la tête : `git grep` de `capturing`, `onOwnReturn`, `appliedOnReturn`, `refusedWrites` dans `src/` ne rend aucun fichier (vérifié par recherche dans cette session). Seules T6, T6b (`writeForms`, `authority.ts:945-955`), T1c (`recovery-fields.ts`) sont intégrées.

**Recherche dans les branches non intégrées** (CLAUDE.md, CTRL-5) : `git log --remotes -S` sur 249 branches distantes, *dans `src/`* : `baselines.apply` → aucun commit ; clé `roles.<clé>.accountId` → aucun commit ; `notes_updated` n'apparaît que dans des commits antérieurs qui ne portent pas de `changes` (je ne les ai pas tous lus un par un). **[ouvert]** Le code de `sd` éventuellement présent sur sa branche n'a pas été examiné ligne à ligne ; la branche a des milliers de commits d'écart avec la tête.

**[proposé] Un seul responsable par fonction.** Les quatre tranches ci-dessous reprennent **uniquement** : A2, A3, A5 (étape « instantané porté »), A6, RV1. Ce qui reste dans `sd` : A5b (numéros de deux captures concurrentes, T0j, décision D-SD-16 A déjà prise), le port au retour (T0p), les contrôles de projet à la réception (R-ECR-7, T0n/T0m), la publication d'un compte rendu (T0m-p). La conception est **compatible** avec ces suites : le `snapshot` porté par l'opération est exactement ce que T0n/T0j veulent porter (`pinnedFields: snapshot`), et les clés `changes` des réunions sont celles que T0m annonce (v18.4). **Si ORCH refuse la reprise**, c'est à `sd` de livrer T0 → T0k → T0p → T0r → T0n → T0m → T6r d'abord : la correction n'arriverait pas avant ces sept tranches (coût et délai bien supérieurs, non chiffrés ici). Question Q1.

Registre `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` : la ligne `COLLAB-0-CONFLITS` (l. 189) est « actif » ; je n'ai pas le droit de modifier le registre (hors des deux fichiers attribués) → demande au coordinateur dans la fiche.

---

## 2. Ce qui est lu (le mécanisme existant)

### 2.1 Capture → journal → point → rejeu

- **Capture** : un appel de premier niveau devient une opération (méthode, paramètres validés, identifiants créés, compte, `baseSeq`, `changes`). Contrat `CapturedCall` `src/core/contracts/capture.ts:26-45` ; hook appelé *dans* la transaction, avant validation, `session.ts:290-335` (paramètres lus à ce moment : `params: op.params`, l. 309 ; compteur de transactions incrémenté seulement après, l. 323). Texte de conception : `COLLABORATION.md` §5.1 (l. 132-263).
- **Changements de l'auteur** (`changes` de l'opération) : `changesOf` lit les changements de l'événement de la transaction (objet visé par `params.id`), sinon `soleEntityOf` (la seule entité notifiée non-objet) — `sync/service.ts:1244-1259` et `:1271-1298`. S'il n'y a aucun changement par clé, `changes` est absent (l. 1257).
- **Détection au point** : `entityWriteConflict` (`sync-server/authority.ts:898-929`). Pour chaque entité notifiée **qui n'est pas un objet** : changements du rejeu au point (`entityChangesInTx`, l. 2687-2705, lus dans `events.changes`) ; opérations d'autres nœuds appliquées sur l'entité *après* la base causale de l'auteur (`ConcurrencyIndex.rowsFor`, l. 2599-2640) avec les clés qu'elles ont écrites (`op-keys:<opération>`, `rememberEntityKeys` l. 1017-1040 ; repli `concurrentKeys` l. 2665-2685) ; règle pure `analyzeEntityWrite` (`core/sync/conflicts.ts:221-248`) : **conflit si une clé que le rejeu change a été écrite par une opération concurrente** (règle 1) ; clés inconnues (`null`) jamais tenues pour écrites ; point de sortie `if (!point.length) continue` (l. 921) quand l'événement n'a aucun changement.
- **Limite générale écrite par T6 elle-même** : seules les clés des changements sont comparées ; « compte associé à un rôle », « heure et auteur », « colonne JSON réécrite entière » y échappent (`conflicts.ts:207-215`, `authority.ts:884-892`, en-tête du test `sync-capacites-equipe.test.ts:37-40`). Ce sont exactement A6, RV1 et le cas des réunions (« événement sans changements par clé (réunions) », `authority.ts:879-881`).
- **Après refus** : le poste auteur enregistre le conflit (`recordConflict`, `sync/service.ts:3646-3705` ; un seul conflit ouvert par clé, fusion l. 3656-3690), garde sa propre valeur localement, puis **reçoit et rejoue les opérations du point dans l'ordre**, y compris celles qui lui sont antérieures (c'est ce rejeu qui l'aligne). Choix offerts pour un `same-field` non-objet : « Saisir » (`manual`) *seulement si* au moins une clé présentée est un paramètre de l'écriture d'origine, sinon « Prendre acte » seul (`sync/service.ts:4323-4326` `enterableKeys`, `:4344-4351` `choicesOf`).

### 2.2 Conflits déjà résolus à réutiliser (QA-07 à QA-12)

**[lu]** `docs/qualite/ANOMALIES.md:167-351` : QA-07 à QA-12 portent sur les **propositions** (`proposals.*`) et passent par une analyse propre (`proposal-decision`, `CONFLICT_CHOICES` `sync/service.ts:4294`, résolution de l'effet `proposalEffectConflict`). Elles ne servent pas ici : A2, A3, A5, A6, RV1 sont des **écritures de lignes de modules**, traitées par T6 (`same-field` non-objet). Ce qui se réutilise : (a) le même type `same-field` et son écran (`ConflictsSection.tsx`) ; (b) le principe retenu en QA-12 « un écart qu'on ne peut pas réaligner reste *dit* » ; (c) la preuve à deux postes réels (`tests/qualite/propositions-deux-postes.spec.ts`).

### 2.3 « Journaliser sous » (REP-IMP) — le mécanisme pour A5

**[lu]** `journalUnder(method, params)` (`workspace/call-context.ts:156-163`, `session.ts:225`) : le gestionnaire d'une méthode locale déclare, **avant sa première écriture validée**, l'opération réplicable qui la remplace dans le journal (même module, capturable, paramètres valides pour *son* schéma) ; `ApiDispatcher.declareJournal` (`dispatcher.ts:86-110`) refuse hors du premier niveau, deux fois, pendant un rejeu, ou si `op.transactions > 0`. La méthode de rejeu est *interne* : listée dans `REPLAY_ONLY_METHODS` (`capture.ts:63`), refusée à tout appel direct (`dispatcher.ts:236-242`) ; son droit est évalué comme celui de la méthode d'origine (`equivalentTo`, `core/access/catalog.ts:384` pour `imports.apply`). Usage existant : `imports/service.ts:1022-1048` (borne de taille `MAX_REPLICATED_BYTES = 4 Mio`, l. 988).

### 2.4 Faits sur les cinq écritures

| | Méthode | Ce qu'elle écrit [lu] | Événement d'historique [lu] |
|---|---|---|---|
| A2 | `meetings.updateAgendaPoint` `meetings/service.ts:681-711` | `UPDATE meeting_agenda SET title, notes, uncertain, updated_at, updated_by` ; `touch` de la réunion (l. 289-291) | `record(...)` l. 293-301 : entité `meeting` = la réunion, **sans `changes`** (champ absent du `s.record`) |
| A3 | `meetings.updateNotes` `:585-596` | `UPDATE meeting_details SET general_notes, updated_at, updated_by` ; sortie sans écriture si égal (l. 590) | idem (`meetings.notes_updated`) |
| A5 | `baselines.capture` `core/baselines.ts:55-103` | instantané `{methodVersion, items, milestones, budget}` **calculé dans la méthode** (l. 75-79), numéro `MAX+1` (l. 73-74), id imposé `newEntityId()` (l. 80) | `baseline_captured`, **sans `changes`** |
| A6, RV1 | `phases.assignRole` `core/phases.ts:188-215` | colonne JSON `projects.role_assignments` **entière** `JSON.stringify(assigned)` (l. 207) ; sortie sans écriture si personne *et* compte égaux (l. 206) ; n'écrit ni `rev` ni `updated_*` | `role_assigned`, `changes: [{ field: 'roles.<clé>', before: personne, after: personne }]` — **la personne seule** (l. 209-216) |

Les cinq essais `it.fails` : `tests/integration/sync-capacites-equipe.test.ts:934` (A6), `:956` (RV1), `:994` (A5), `:1005` (A2), `:1016` (A3). Leur point commun de preuve : `identical(point, A, B)` compare l'empreinte SHA-256 de **toutes** les tables répliquées (`replicatedFingerprints`, `sync/concordance.ts:37-45`), `updated_at`/`updated_by` compris. **[lu]** Hors tests, ces empreintes ne servent qu'à l'inscription d'un poste d'origine (`concordance.ts:1-12`) : une dérive d'`updated_at` ne déclenche aucune alerte en usage réel (utile pour juger la gravité de §8-L2).

---

## 3. Pourquoi chaque cas diverge aujourd'hui (chemin exact)

Notation : A écrit en premier et synchronise ; B écrit **sans avoir tiré**, puis synchronise (c'est le scénario des essais).

### A2 / A3 — notes (point d'ordre du jour / générales)

1. Capture sur B : `updateAgendaPoint` / `updateNotes` → `record()` sans `changes` (`meetings/service.ts:293-301`) → `changesOf`/`soleEntityOf` n'ont aucun changement → l'opération B part **sans `changes`** (`sync/service.ts:1257`).
2. Point : rejeu de l'opération de B (après celle de A). `entityWriteConflict` trouve l'entité notifiée (la réunion), mais `entityChangesInTx` rend `[]` → `if (!point.length) continue` (`authority.ts:921`) → **aucune analyse, opération appliquée**. Les clés gardées pour cette opération sont `[]` (l. 1017-1040).
3. État final **[déduit]** : point = texte de B (appliqué après A). A reçoit l'opération de B → texte de B. **B**, qui avait son texte local, reçoit en premier l'opération *plus ancienne* de A et la rejoue par-dessus → texte de A. Résultat : point = A = « Lou », B = « Camille » (A2/A3 : « B diverge », comme le dit le commentaire `:998-1004`).
4. Aucun conflit présenté, la synchronisation de B dit « ok » : la saisie de B est écrasée sur son propre écran sans qu'on le dise.

### A6 — compte associé au rôle

1. `assignRole(Claire, accountId)` : le compte est dans la colonne JSON (`phases.ts:205`) mais **pas** dans `changes` (l. 211) ; avec la même personne, le changement `roles.chef` a `before = after`.
2. Point : `changed` ne contient que les clés dont `before ≠ after` (`conflicts.ts:227`) → rien à comparer → **appliqué**, sans conflit.
3. État final **[déduit, non exécuté]** : le point a appliqué A (compte Camille) puis B (compte Lou) → point = Lou ; A reçoit l'opération de B → Lou ; B rejoue celle de A par-dessus son propre Lou → Camille. Donc point = A = Lou, B = Camille. *Le commentaire de l'essai (`:929-932`) dit l'inverse (« B garde son compte quand le point et A gardent celui de A »)* : écart de lecture à lever par l'essai à l'exécution ; il ne change pas la correction.

### RV1 — A nomme le chef, B le commanditaire

1. Clés différentes (`roles.chef`, `roles.sponsor`) : **aucun conflit, à raison** (règle 1).
2. Mais chaque écriture relit la colonne JSON, ajoute sa clé et réécrit **le texte entier** dans l'ordre d'insertion (`phases.ts:155-157`, `:204-207`). Point : `{chef, sponsor}` ; B : `{sponsor, chef}` (B a son sponsor, puis rejoue chef). Même contenu, **texte différent** → empreintes de `projects` différentes (`:944-955` du test).

### A5 — référence de base

1. L'opération de A porte `{projectId, label, changeId?}` : **aucun instantané** (`contracts/api/core.ts:198`). Chaque poste le *recalcule* à l'aide de **son** état (`baselines.ts:75-79`) : jalons (`phases.overview`), objets, budget.
2. Point : rejoue A avant les écritures de B → instantané sans le jalon de B. A : idem. **B** a déjà planifié son jalon (`2026-11-16`) quand il reçoit la capture de A → son instantané contient la date de B. Trois états : point = A ≠ B.
3. L'événement de capture n'a aucune clé : ni conflit ni divergence présentés (« A4 » : refuser l'écriture de B serait faux — `:978-988` du test).

---

## 4. Mécanisme proposé

### 4.1 Ce qui est commun

1. **Rendre l'écriture visible au mécanisme existant** : chaque écriture concernée inscrit dans son événement d'historique des `changes` par clé (`{field, before, after}`), de façon que *toute* donnée que l'opération écrit soit couverte par une clé. Alors, sans toucher au point : `changesOf`/`soleEntityOf` les portent dans l'opération (auteur), `entityChangesInTx` et `rememberEntityKeys` les voient (point), et `analyzeEntityWrite` règle 1 présente un `same-field`.
2. **Une seule règle de résolution : le point a raison, l'écart est dit.** Le point refuse l'écriture concurrente (conflit présenté), le poste de l'auteur reçoit les opérations antérieures et s'aligne ; la valeur de l'auteur reste lisible dans la carte du conflit (`mine`) et dans l'historique (les deux valeurs y restent, `COLLABORATION.md:270`). Pas de « dernier écrivain » silencieux. (Garde-fou du propriétaire cité en `conflicts.ts:153-155`.)
3. **Vérification : au point, au rejeu** — jamais à la capture (le poste est hors ligne et ne connaît pas l'autre écriture) ni au point d'écriture local. Base causale : `baseSeq`, déjà portée par les opérations (`sync/service.ts:1215`). **Pas de jeton de version de base nouveau** : `rev` n'existe pas sur ces lignes et la base causale du journal suffit (même raisonnement que les capacités, `conflicts.ts:166-185`).
4. **Aucun changement de protocole, de `ConflictDetail`, de `authority.ts`, de `conflicts.ts`.** Un conflit d'une clé inconnue de l'écran s'affiche avec sa clé brute (`ConflictsSection.tsx:121-139`) ; il suffit d'ajouter des libellés.

### 4.2 Ce qui est propre à chaque cas

| Cas | Correction | Où | Conflit présenté ? |
|---|---|---|---|
| **A3** notes générales | `updateNotes` inscrit `changes: [{ field: 'generalNotes', before, after }]` | `meetings/service.ts:585-596` (+ `record` accepte `changes`, l. 293) | oui, clé `generalNotes` = paramètre de la méthode → « Saisir » **offert** (`enterableKeys`) |
| **A2** point d'ordre du jour | `updateAgendaPoint` inscrit une clé **par champ réellement changé** : `agenda.<id>.title`, `agenda.<id>.notes`, `agenda.<id>.uncertain` | `meetings/service.ts:681-711` | oui ; « Prendre acte » seul (la clé composée n'est pas un paramètre, cf. Q5) |
| **A6** compte du rôle | `assignRole` ajoute `{ field: 'roles.<clé>.accountId', before, after }` (valeur *effective* : `person ? accountId : null`, comme la sortie anticipée l. 206) **seulement si elle change** ; `roles.<clé>` (personne) reste inchangé, y compris sa forme actuelle (compatibilité de l'essai A1 `:904-926`) | `core/phases.ts:188-215` | oui ; « Prendre acte » seul (comme `roles.<clé>` aujourd'hui) |
| **RV1** JSON | `assignRole` écrit la colonne **canonique** : clés de rôles triées, forme interne `{person, accountId, label}` fixe ; migration de normalisation des lignes existantes (§5) | `core/phases.ts:154-157, 204-207`, `core/migrations.ts` | non (clés différentes : à raison) ; ordre des rejeux sans effet |
| **A5** instantané | `baselines.capture` calcule l'instantané (déjà fait), puis **appelle `journalUnder('baselines.apply', {projectId, label, changeId?, snapshot, number?})`** avant le premier `INSERT` ; la méthode de rejeu `baselines.apply` écrit la ligne avec l'instantané **tel quel**, sans le recalculer | `core/baselines.ts:55-103`, `core/handlers.ts:224` (+ handler), `contracts/api/core.ts:198`, `contracts/capture.ts:63`, `access/catalog.ts` | non (aucune clé : à raison, A4) ; convergence par la valeur portée |

**Pourquoi `journalUnder` et pas un nouveau champ `snapshot` accepté par `baselines.capture`** [proposé] : un paramètre libre sur la méthode publique laisserait n'importe quel appel de l'écran écrire un instantané arbitraire (« référence immuable » falsifiable). `baselines.apply` est **réservée au rejeu** (`REPLAY_ONLY_METHODS`, `dispatcher.ts:236`) et évaluée comme `baselines.capture` (`equivalentTo`, patron `imports.apply`). Hors équipe, `journalUnder` ne coûte rien (`imports/service.ts:1030-1036` l'entoure d'un `try`).

**Pourquoi la clé par champ pour A2** : `title` seul entrerait en collision avec la clé `title` d'un `items.update` sur l'objet-réunion (les réunions sont des objets du noyau : l'identifiant d'entité de l'événement est l'identifiant de l'objet, `ConcurrencyIndex` indexe aussi les opérations visant `params.id` ; `authority.ts:2599-2640`). Le préfixe `agenda.<id>.` évite la collision et distingue deux points de la même réunion.

### 4.3 Ce que cela ne fait pas (explicite)

- Pas de **fusion de texte** (trois états) : deux notes modifiées en même temps = un conflit, arbitrage humain.
- Pas de correction de `meeting_details.updated_at/updated_by` quand deux postes écrivent des clés *différentes* (limite L2, §8).
- Pas de numéro définitif de référence (A5b, `sd` T0j).
- Pas de contrôle de projet clôturé à la réception (R-ECR-7, `sd` T0n/T0m).

---

## 5. Contrats partagés, migrations, responsable, compatibilité

| Fichier / contrat | Modifié par | Quand | Nature |
|---|---|---|---|
| `src/backend/modules/core/phases.ts` | COORD (noyau) | S1 | clé `roles.<k>.accountId`, JSON canonique |
| `src/backend/modules/core/migrations.ts` | COORD | S1 | migration de normalisation (optionnelle, voir ci-dessous) |
| `src/backend/modules/sync/recovery.ts` (l. 520) et `recovery-fields.ts` (l. 97, 103, 120-128) | **K** | S1 puis S2 | `servedValue` pour `roles.<k>.accountId` ; `meetings.updateNotes`/`updateAgendaPoint` : `whole` → `update` (clés `generalNotes`, `agenda.{id}.title|notes|uncertain`) ; invariants `tests/integration/recovery-fields-inventory.test.ts` |
| `src/backend/modules/meetings/service.ts` | responsable des réunions (K ou C, comme `sd` T0m ; coordonner avec `uc08-visibilite` sur ce fichier) | S2 | `changes` dans `record()` |
| `src/renderer/features/sync/ConflictsSection.tsx` (`keyLabel`, l. 121-139) | U (écrans) ou le même responsable que S1/S2 | S1, S2 | libellés : « compte associé au rôle « chef » », « notes générales », « notes du point … » ; le compte s'affiche par son nom, pas par son identifiant |
| `src/core/contracts/api/core.ts` (+ `baselines.apply`), `src/core/contracts/capture.ts` (`REPLAY_ONLY_METHODS`), `src/core/access/catalog.ts` (règle `equivalentTo`) | **COORD, un seul à la fois** | S3 uniquement | seuls vrais contrats partagés touchés |
| `src/backend/modules/core/{baselines,handlers,index}.ts` | COORD | S3 | `journalUnder`, handler de rejeu |
| `tests/integration/sync-capacites-equipe.test.ts` | un seul exécutant à la fois, **dans l'ordre S1 → S2 → S3** | S1-S3 | `it.fails` → `it` (fichier commun avec `sd` T0n/T0m/T6r : ordre à fixer par ORCH, Q1) |
| `src/core/sync/*`, `sync-server/authority.ts`, `protocol.ts` | **personne** | — | non touchés |

**Migrations.** [proposé] (a) **A2/A3/A5** : aucune migration de schéma. (b) **RV1** : la colonne `role_assignments` d'un projet existant garde l'ordre historique de ses clés ; sans migration, deux postes peuvent garder deux textes différents *jusqu'à la prochaine écriture de rôle*. Normaliser une fois, de façon déterministe : `UPDATE projects SET role_assignments = (SELECT json_group_object(key, json(value)) FROM (SELECT key, value FROM json_each(projects.role_assignments) ORDER BY key)) WHERE role_assignments IS NOT NULL`. Elle ne produit aucune opération ; toutes les copies convergent vers le même texte puisque le contenu est le même. **[ouvert]** Une migration sur une table répliquée est un contrat partagé (K/COORD) : à valider à la relecture de S1 ; le sort d'un contenu *différent* entre deux postes avant migration n'est pas traité (la migration ne peut pas le réconcilier).

**Compatibilité avec un poste d'une version antérieure (T6 : tous les postes mis à jour avant d'écrire).** [déduit]
- *A2/A3/A6* : la détection est **au point** ; seul le point doit être à jour. Un poste ancien envoie des opérations sans `changes` d'auteur : la règle 1 ne les exige pas (`conflicts.ts:228-229` : seuls `point` et `concurrent` comptent ; `author` seulement pour la base affichée) → le conflit est détecté, présenté avec une base inconnue. Un point ancien : comportement actuel inchangé (aucune régression). Les événements ne sont pas répliqués (`reproducedTables`) : des `changes` plus riches ne changent rien pour un poste ancien.
- *A5* : `baselines.apply` est une **méthode nouvelle**. Un poste ou un point qui ne la connaît pas la refuse/échoue au rejeu (`receivedFailed`) : **règle de mise à jour à écrire** (point et tous les postes avant la première capture d'une référence). [ouvert] Il n'existe pas de drapeau de capacité de méthode (les `SYNC_CAP_*` de `core/sync/protocol.ts:347-376` concernent le protocole) ; Q7.
- *RV1* : un poste ancien réécrit l'ancien texte (non trié) à la prochaine attribution : il re-diverge jusqu'à la mise à jour. Même règle T6.

---

## 6. Tranches (≤ 4)

Ordre fixé par le fichier d'essai commun et la dépendance de contrat : **S1 → S2 → S3 → S4**. Chaque tranche : essais écrits d'abord et constatés rouges (les `it.fails` passent à `it` en dernier, dans la tranche qui corrige leur cause), relecture adversariale du diff, `npm run typecheck`, lint des frontières, suites ciblées. Estimation [H] ; coût de chaque tranche = lecture + code + essais + relecture.

### S1 — A6 + RV1 : rôles de projet (le plus simple, aucun contrat)  [H] 1,5 à 2,5 $
- **Fichiers** : `core/phases.ts`, `core/migrations.ts` (si Q9 oui), `sync/recovery.ts` (`servedValue`, l. 520) et `recovery-fields.ts` (`phases.assignRole`, l. 103 : nouvelle clé déclarée), `ConflictsSection.tsx` (libellé), `tests/integration/sync-capacites-equipe.test.ts` (A6 `:934`, RV1 `:956` → `it`), un essai nouveau `tests/integration/sync-roles-conflits.test.ts`.
- **Essais** (rouges d'abord) : A6 et RV1 (existants) ; compte seul change des deux côtés → un conflit `roles.chef.accountId`, B aligné ; personne+compte différents → deux clés dans **une** carte ; un compte retiré (`person: null`) ; trois postes (A, B, C écrivent le même compte) ; rôle A + rôle B dans les deux ordres de rejeu → même texte ; l'essai A1 (`:904-926`) inchangé ; mode individuel (rien capté) ; `recovery-fields-inventory` vert ; migration appliquée à un texte non trié (si retenue).
- **Terminé quand** : A6 et RV1 verts sur l'assemblage ; `phases*`, `sync-capacites-equipe`, `recovery-*` verts.
- **Risque** : [déduit] la sortie anticipée de `assignRole` (l. 206) et l'écriture sans `rev` : la clé `roles.<k>.accountId` doit utiliser la valeur effective ; faux conflit possible si on émet la clé à vide.

### S2 — A3 + A2 : notes de réunion  [H] 2 à 3,5 $
- **Fichiers** : `meetings/service.ts` (`record` accepte `changes` ; `updateNotes` l. 585-596 ; `updateAgendaPoint` l. 681-711), `sync/recovery-fields.ts` (l. 121, 124 : `whole` → `update`, clé paramétrée `agenda.{id}.…`), `ConflictsSection.tsx` (libellés), tests `sync-capacites-equipe.test.ts` (A3 `:1016`, A2 `:1005` → `it`), nouvel essai `tests/integration/sync-reunions-conflits.test.ts`.
- **Essais** : A2 et A3 existants ; champs différents du même point (titre / notes) → **aucun** conflit, mêmes valeurs ; deux points différents de la même réunion → aucun conflit ; « Saisir » pour A3 (nouvelle opération captée, converge) ; notes de 100 000 caractères (taille de l'opération, `PULL_TARGET_BYTES` 8 Mio, `protocol.ts:160`) ; **lecture de l'historique par un compte qui ne lit pas la réunion** : aucun texte de note (`access/service.ts:2321-2336`, `elementEvents`) ; un invité (`reach.ts` exclut `history.list`) ; trois postes ; conflit puis « Prendre acte » ; `updateNotes` à valeur égale : pas d'événement (inchangé).
- **Risque** : texte des notes **dans `events.changes`** (voir §7-F3) ; ordre avec `uc08-visibilite` sur `meetings/service.ts`.

### S3 — A5 : instantané porté  [H] 3 à 5 $
- **Fichiers** : `core/baselines.ts`, `core/handlers.ts`, `core/index.ts` (replication/déclaration), `contracts/api/core.ts` (+ `baselines.apply`), `contracts/capture.ts` (`REPLAY_ONLY_METHODS`), `access/catalog.ts` (+ règle `baselines.apply` `equivalentTo: 'baselines.capture'`) et son essai de structure (`access.test.ts`, `capture-declarations.test.ts`), `sync/recovery-fields.ts` (`baselines.capture`/`apply`), `tests/integration/sync-capacites-equipe.test.ts` (A5 `:994` → `it`), nouvel essai `tests/integration/sync-references-portees.test.ts`.
- **Mécanisme** (§4.2). Garde-fous à écrire : schéma strict de `snapshot` (formes de `BaselineItem`/`BaselineMilestone`/budget, sans clé supplémentaire) ; **borne de taille** comme `ImportService.MAX_REPLICATED_BYTES` avec refus clair avant toute écriture ; `baselines.apply` refusée à l'appel direct ; droit = `baselines.capture` (`equivalentTo`) ; la méthode de rejeu ne refait **aucun** calcul d'instantané.
- **Essais** : A5 ; A4 (`:978-988`) inchangé ; capture sur A **et** un objet créé/modifié sur B avant réception : même instantané partout ; appel direct de `baselines.apply` → `FORBIDDEN` ; instantané forgé (hors schéma / trop gros) → refus ; opération rejouée deux fois → une seule ligne (idempotence par identifiant d'opération) ; projet à 5 000 objets (taille) ; compte sans le droit de capture : refusé comme avant ; mode individuel : comportement actuel ; changement de demande de changement (`changeId`) ; copie réduite (voir §7-F5).
- **Risque** : `journalUnder` exige l'appel avant la première transaction validée ; l'intégrer *dans* la première transaction avant l'`INSERT` est valable (compteur incrémenté après la validation, `session.ts:323`).

### S4 — preuve à deux instances réelles, trois postes, documentation  [H] 2 à 3 $
- **Fichiers** : `tests/qualite/equipe-deux-instances.spec.ts` (ou un spec voisin, `roles-projet-equipe.spec.ts` pour A6/RV1, `propositions-deux-postes.spec.ts` pour le style), `docs/STATUS.md`, `docs/qualite/ANOMALIES.md` (inscrire cinq anomalies QA clôturées avec leur preuve), `docs/guide/` (une phrase : « deux personnes modifient la même note »), cette conception (état).
- **Preuve** : lancée par `sh tests/qualite/avec-trousseau.sh equipe-deux-instances` (trousseau réel, deux instances Electron et un point séparé) : A et B éditent la même note de réunion, A5 avec jalon sur B, rôle (compte) sur les deux ; l'écran « Conflits » montre la carte, l'arbitrage converge. Cas à trois postes et hors ligne long joués par l'API (essais d'intégration), l'écran seulement pour le parcours principal.
- **Terminé quand** : les cinq `it.fails` sont des `it` *et* le parcours réel passe ; STATUS/ANOMALIES à jour. Jamais « terminé » sans cette preuve (CLAUDE.md).

**Total [H] : 8,5 à 14 $** (hors reprise des retours de revue). Si S1+S2 seulement (sans A5) : 3,5 à 6 $.

---

## 7. Relecture adversariale de ce document (résultats)

La fiche impose une relecture. Voici ce que j'ai cherché et ce que j'ai trouvé ; chaque point est **déjà intégré** au document ou classé en limite.

- **F1 — Trois postes (A, B, C écrivent la même note).** [déduit] Ordre au point A, B, C : B refusé (concurrent de A), C refusé (concurrent de A ; l'opération refusée de B n'est pas « appliquée », donc absente de l'index, `ConcurrencyIndex.load` filtre `status='applied'`, `authority.ts:2619`). B et C reçoivent A et s'alignent. Deux conflits (un par poste), valeurs de B et C lisibles dans leur carte. Si le premier au point est C : A et B refusés. Pas de blocage. → essai S1/S2.
- **F2 — Hors ligne long.** [déduit] B hors ligne pendant des semaines : chaque clé écrite par quelqu'un depuis `baseSeq` compte comme concurrente ; plusieurs saisies de B sur la même clé forment **un** conflit (`sync/service.ts:3656-3690`). Coût de l'index : lu une fois par envoi (comportement T6 inchangé). Cas non couvert : A **supprime** le point d'ordre du jour ou clôture la réunion pendant que B écrit → refus d'erreur du module (`NOT_FOUND`/non écrivable), pas un conflit de clé : présenté seulement au journal (R-ECR-7, `sd`) → limite L5.
- **F3 — Confidentialité des notes dans `events.changes`.** [lu] Les événements d'une réunion sont lisibles par les comptes qui lisent la réunion (`access/service.ts:2321-2336`, règle « élément ») ; les notes générales sont rendues par `meetings.get` (`service.ts:482`) aux mêmes comptes. Un invité n'a pas l'historique (même passage). **Risque résiduel** : un compte à écriture partielle de classe `meeting` (`core/access/partial-write.ts:117-119, 198`) qui n'a pas la lecture du projet : vérifier qu'il ne lit pas l'historique de la réunion. → essai S2 obligatoire. Alternative si l'essai échoue : ne porter que `{digest, length}` dans `changes` (la comparaison `sameValue` suffit pour détecter) et présenter le texte depuis la ligne ; non retenue d'office (carte illisible).
- **F4 — Taille.** [lu] Notes ≤ 100 000 caractères (`contracts/api/meetings.ts:314`) : `before`+`after` ≈ 200 Ko par opération, doublés dans la carte du conflit, ajoutés à `events` à chaque enregistrement (historique en ajout seul). Acceptable, à mesurer (essai S2) ; pas de borne supplémentaire proposée. Instantané de A5 : jusqu'à tous les objets du projet avec leurs champs (`domain/baselines.ts:9-23`) → **borne explicite et refus clair** (S3), sinon une opération sans limite dans le journal de chaque poste.
- **F5 — Copie réduite (R-48) et instantané porté.** [déduit] Aujourd'hui le point recalcule l'instantané sur l'espace complet ; avec la valeur portée, un poste qui ne détient qu'une copie partielle du projet enverrait un instantané **partiel** à tout le monde. [ouvert] à vérifier : `baselines.capture` est-elle permise sur une copie réduite ? Recommandation : la refuser avec un message (« ce poste ne détient pas tout le projet »), essai dédié (S3).
- **F6 — Droit retiré entre-temps.** [lu] Une écriture de réunion/rôle refusée pour `FORBIDDEN` suit le chemin « droit retiré » existant (`choicesOf` offre « Renvoyer ma saisie », `sync/service.ts:4349`) ; il utilise `soleEntityOf`, qui existe déjà pour la réunion (une seule entité notifiée). « Saisir » est une écriture ordinaire (dispatcher) : refusée si le droit manque encore. `baselines.apply` est évaluée au point avec le compte *auteur* à l'heure du rejeu (`equivalentTo`), comme `imports.apply`.
- **F7 — Rejeu interrompu / double rejeu.** [déduit] Une opération est idempotente par son identifiant (réponse `duplicate`, `protocol.ts:194-208`) ; un rejeu reçu deux fois de `updateNotes` ne réécrit rien (sortie l. 590) ; `baselines.apply` doit refuser/ignorer un second `INSERT` du même identifiant imposé → essai S3. Une réponse perdue après acceptation renvoie le refus d'origine **conflit compris** (MC10-K-3).
- **F8 — Ordre des opérations.** RV1 : l'ordre trié rend le texte indépendant de l'ordre. A6 : deux clés dans une même carte ; la clé personne reste inscrite *même sans changement* quand seul le compte change (`before = after`) : comportement **déjà actuel** qui fait de « personne + compte » une paire ; B qui change la personne pendant que A change seulement le compte → conflit sur `roles.<k>` (voulu : le compte de A visait l'ancienne personne). À confirmer par le propriétaire (Q3).
- **F9 — Régression d'A1/A4.** A1 attend exactement les champs `roles.chef` et `phases.cadrage.plannedEnd` (`test:904-926`) : la clé `accountId` n'est émise que si elle change. A4 : l'événement de capture n'a toujours pas de clé → aucun conflit. Les deux sont à rejouer verts dans S1/S3.
- **F10 — Sécurité de `baselines.apply`.** Un poste modifié ayant le droit de capture pourrait envoyer un instantané arbitraire (référence « immuable » falsifiée). Atténuation : droit identique à la capture, schéma strict, taille bornée, auteur et heure inscrits, appel direct interdit. **Reste** : le point ne peut pas recouper l'instantané avec son état (concurrence légitime) → limite assumée, même niveau de confiance que n'importe quelle écriture d'un compte autorisé.
- **F11 — Poste ancien / point ancien.** Voir §5. La plus fragile est A5 (méthode nouvelle). Aucune de ces corrections n'est un correctif de sécurité qui justifierait de forcer une mise à jour.
- **F12 — « Le point gagne » peut perdre une saisie utile.** B n'a plus sa note à l'écran après alignement ; elle reste dans la carte du conflit et l'historique. Pour A3 « Saisir » la remet en saisie ; pour A2 et A6 « Prendre acte » seul : l'utilisateur doit recopier depuis la carte. Voir Q5.

**Corrigé à la relecture dans ce document** : (i) `title` du point d'ordre du jour *aurait* collisionné avec la clé `title` de l'objet-réunion → clé préfixée `agenda.<id>.` ; (ii) la tentative de rendre `updated_at/updated_by` « croissants » (maximum) a été **écartée** : elle empêche l'alignement des essais A2/A3 (la saisie refusée de B laisserait son heure plus récente que celle du point) → conservée telle quelle, limite L2 ; (iii) première idée « paramètre `snapshot` sur `baselines.capture` » **écartée** (§4.2) ; (iv) l'inversion probable du commentaire de l'essai A6 est signalée, non « corrigée » (non exécutée).

---

## 8. Limites résiduelles et points ouverts

- **L1 — Pas de fusion de texte** (§4.3).
- **L2 — « Modifié le / par » d'une réunion** (`meeting_details.updated_at/updated_by`, `touch` `service.ts:289-291`) : quand A et B écrivent des **clés différentes** de la même réunion (ex. deux points différents), le point applique A puis B, B rejoue B puis A → B garde l'heure et l'auteur de A, le point ceux de B. **[déduit]** Pas de conflit, pas de perte de contenu, mais `identical()` rougirait pour cet essai et l'empreinte d'inscription n'est pas concernée en usage réel (§2.4). Même famille que « heure et auteur d'une ligne » (`conflicts.ts:207-215`). Remède connu : port au retour de `sd` T0p/forme P (`sync-documents.md:3801-3816`). Non traité ici. Un essai documenté en `it.fails` avec responsable T0p est proposé en S2 (permis : ce n'est pas retirer une marque, c'est en ajouter une pour une limite connue — **décision d'ORCH**, Q8).
- **L3 — Écriture égale** : B écrit « X » localement, le point a déjà « X » de A → l'opération de B n'écrit rien au point (sortie l. 590 / 595 `meetings/service.ts`) mais B garde ses `updated_*` locaux. Même remède que L2.
- **L4 — Heure d'écriture à la milliseconde** (`captured_at` d'une référence, etc.) : `sd` T0/R-ECR-0 décrit un écart de rejeu ≤ 1 ms avec l'horloge réelle (« H4 », `sync-documents.md:3768`, non vérifié ici). Les essais avec horloge simulée l'ignorent ; la preuve réelle (S4) compare `snapshot`, `number`, `label`, **pas** `captured_at`.
- **L5 — Voisins non couverts** : `meetings.updateParticipant`, `setMeetingType` (T0m v18.4), `removeAgendaPoint`/`moveAgendaPoint` (positions) contre une modification, suppression d'une réunion clôturée pendant qu'on l'édite, `saveMinutesDraft`, publication d'un compte rendu (T0m-p), deux captures de référence simultanées (A5b, `sd` T0j `:3925-3929`). Aucun n'est dans les cinq essais.
- **L6 — Colonne JSON `role_assignments`** : la normalisation évite l'ordre, pas la perte d'un rôle si deux postes réécrivent la colonne entière (chacun ajoute une clé, aucun ne supprime) ; la suppression d'un rôle (person `null`) contre une modification du même rôle donne bien un conflit de clé.
- **Ouvert, à vérifier à l'exécution** : sens exact de la divergence d'A6 (§3) ; `baselines.capture` sur copie réduite (F5) ; unicité `(project_id, number)` des références (non lue) ; lecture de l'historique par un écrivant partiel (F3) ; effet de `journalUnder` sur `recovery-fields` (`create('label')`, `:97`) pour la méthode `baselines.apply`.

---

## 9. Questions au propriétaire (avec recommandation)

| # | Question | Recommandation |
|---|---|---|
| **Q1** | La fiche `sync-documents` (en pause) a déjà *attribué* A2, A3, A5, A6, RV1 à ses tranches T0m, T0n, T6r. Faut-il **les reprendre ici** (quatre petites tranches, sans attendre T0/T0k/T0p/T0r) et marquer ces trois tranches « reprises » ? (décision d'ORCH + propriétaire ; CTRL-5) | **Oui.** Écart de délai et de coût important ; compatibilité avec T0j/T0m-p préservée. Sinon, rien ne se corrige avant sept tranches non intégrées. |
| **Q2** | **Règle de résolution** pour les notes (A2, A3) et le compte d'un rôle (A6) : *dernier écrivain*, *le point gagne en le disant*, ou *arbitrage humain* ? | **Arbitrage humain avec le point appliqué en attendant** (le point gagne *et le dit*), jamais le dernier écrivain en silence. Valable pour A2, A3, A6. |
| **Q3** | Pour A6, l'association « personne + compte » est-elle **une paire** (changer la personne alors que l'autre poste change le compte = conflit, comportement actuel) ou deux informations indépendantes ? | **Une paire** (conserver l'existant ; la personne désignée par le compte n'est plus la même). |
| **Q4** | Grain du conflit d'un point d'ordre du jour : par **champ** (titre / notes / incertain) ou par **point** entier ? | **Par champ** (moins de faux conflits). |
| **Q5** | Pour A2 et A6, « Prendre acte » seul est offert (le texte refusé se recopie depuis la carte). Faut-il offrir « Saisir » aussi (ajout d'une règle de correspondance clé → paramètre dans `sync/service.ts`, plus de code) ? | **Plus tard** (S5 éventuelle) ; A3 l'a déjà. |
| **Q6** | A5 : la référence capturée représente-t-elle **l'état vu par l'auteur** au moment de la capture (recommandé) ou l'état du point au moment où il la reçoit ? | **L'état vu par l'auteur** : c'est ce que A voit, et la valeur doit être la même partout. |
| **Q7** | A5 introduit une méthode nouvelle : accepte-t-on la règle « point et tous les postes mis à jour avant la première capture », sans drapeau de capacité de méthode (T6, déjà la règle) ? | **Oui** ; un refus lisible côté point pour méthode inconnue. |
| **Q8** | Autoriser en S2 des essais `it.fails` documentant L2/L3 (réunions, heure/auteur de la dernière modification) avec responsable T0p ? | **Oui**, limite écrite plutôt que silencieuse (usage du dépôt). |
| **Q9** | Migration de normalisation du JSON des rôles (RV1, §5) ou seulement l'écriture canonique à partir de la mise à jour ? | **Écriture canonique seule d'abord** ; migration si la relecture de S1 la juge sûre (contrat partagé touché). |

---

## 10. Journal

- 2026-10-27 — Lecture (CLAUDE.md, fiche, passe complète, COLLABORATION.md, sync-documents.md T0/T0n/T0j/T0m/T6r, module `sync`, `authority.ts`, `conflicts.ts`, modules `meetings`/`baselines`/`phases`, ANOMALIES QA-07-12, REP-IMP/`journalUnder`). Aucun essai exécuté. Conception écrite, relecture adversariale faite, document poussé sur `claude/collab-0-conflits`.
- 2026-10-27 — **S4 exécutée** (COLLAB-S4-PREUVE, base `0b72e92`) : `sh tests/qualite/avec-trousseau.sh equipe-deux-instances` passé deux fois, 3 essais réussis chaque fois (dont QA-13, échec attendu). A3 (« Saisir ») et A2, A6 (« Prendre acte ») convergent ; A2 champs différents et RV1 sans conflit ; A5 : numéro, libellé et instantané identiques sur A et B (`captured_at` non comparé, L4). Écarts : message de la carte à clé brute (QA-13) ; compte du rôle affiché « un compte de l'espace » pour un compte sans droit de liste (QA-14 proposée). Limite : Linux, une seule machine.
