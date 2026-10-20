Verdict : **non approuvée** — 1 défaut bloquant, 2 majeurs, 9 mineurs (fiche `uc08-visibilite` v17, tour 1, tête `8adfbe26`).

# Relecture d'architecte hostile — fiche `uc08-visibilite` v17, tour 1

- **Objet** : `docs/conception/propositions-2026-10-17/uc08-visibilite.md` (1 561 lignes) à `8adfbe26`, branche
  `claude/chantier-uc08-visibilite` ; comparée à la v16 approuvée (`git show 84004abf:…`, annexe : 8 mineurs).
- **Coordination réelle** après `git fetch --all --prune` : `origin/claude/cool-curie-c6snmd` = `5500afbd` (= `84004abf` + un
  commit du README des chantiers), comme le dit la fiche.
- **Rien n'a été modifié dans le dépôt.** Les essais ont tourné dans un arbre détaché
  (`git worktree add --detach /dev/shm/rev17t1/tree HEAD`, `node_modules` relié par un lien symbolique,
  `TMPDIR=/dev/shm/rev17t1/tmp`), retiré à la fin.
- **Sondes, sorties et correctif de sonde** gardés dans
  `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/rev-t1/`.

Légende de ce rapport : **[V]** vérifié (commande ou fichier:ligne à la tête) ; **[H]** déduit du code, non exécuté ;
**[P]** proposition de correction.

---

## 1. Défaut bloquant

### B1 — `designatedDocument` sans contrainte de projet : un lien `depends_on` entre projets lève la lecture seule (RO-1b, RO-2, ACC-2)

**Ce que dit la fiche.**
- RO-2, l. 1043-1046 : `designatedDocument` est vrai si « l'objet est un document géré […] **et** un lien `links` (`from_id`
  ou `to_id` égal à l'objet) le relie à une action enregistrée où `designatedOn(...)` est vrai **et** dont la décision
  ordinaire `items.update` est accordée ».
- I-g, l. 252-253 : « Lié à une action : un lien `links` (table du noyau, tout genre, dans les deux sens) ».
- §2.6, l. 703-705 : « un compte partiel ne crée aucun lien (refusé) ».
- Aucune de ces règles n'exige que le document, l'action et le lien soient dans le même projet.

**Ce que fait le code** [V].
- `depends_on` est un genre de lien inter-projets : `CROSS_PROJECT_LINK_KINDS = ['depends_on']` (`src/core/contracts/entities.ts`
  l. 487 ; `core/links.ts` l. 131-133).
- `links.create` n'est décidé que sur le projet de la source : `project()` (`catalog.ts` l. 191) ; écriture de service sur
  `from.projectId` (`core/links.ts` l. 140).
- « un compte partiel ne crée aucun lien » n'est donc vrai que **dans le projet où il est partiel**.

**Sonde** `zz-rev17-lien-inter-projets.test.ts` [V, sortie `lien.out`].
- Mise en place : deux projets P et Q, méthode `test.documents`.
- Carla lit et écrit tout P ; dans Q, elle ne lit et n'écrit que le type `note` (trait `document`, document géré par le
  critère de `docContext`).
- Carla crée dans P une action dont elle est la responsable, puis `links.create({ projectId: P, fromId: A1, toId: CDC-de-Q,
  kind: 'depends_on' })`.
- Résultat : `reachP: "entire"`, `reachQ: "partial"`, `link.ok: true`, une ligne `links`. Aujourd'hui, elle modifie CDC de Q
  selon ses rôles (`updateDocQ: "OK"`).

**Conséquence.**
- Avec RO-2 telle qu'écrite, Carla est en lecture seule dans Q (D-UC08-2) et n'y est désignée sur aucune action.
- Elle échappe pourtant à cette lecture seule sur CDC de Q : `items.update`, `items.transition`, `documents.importVersion`,
  `documents.generate` (avec la fuite de M1, qui lui rend les objets de Q qu'elle ne lit pas) et `documents.syncExternal`
  passent par la règle 3b.
- Elle le fait par un lien qu'elle a écrit elle-même dans un autre projet. C'est l'exact contraire du principe du §2.1 et
  d'I-k : une modification qui ajoute son nom à une action non désignée est refusée, mais l'ajout d'un lien ailleurs ne
  l'est pas.
- Avec ACC-2 (`read_write`), c'est pire : un compte qui n'écrit que P relie A1 à un document de Q. Il ouvre alors ce document
  en lecture et en modification à la personne désignée, même si elle ne lit rien de Q.
- Aucun essai de RO-2 ne le couvre. Les cas « CDC2 non lié » et « document lié à une action où elle n'est pas désignée »
  restent dans un seul projet (l. 1098-1100).

**Correction** [P].
- Exiger, dans I-g, dans RO-2 (point 1) et dans ACC-2, que l'action, le document et le lien appartiennent au projet de la
  cible : `links.project_id`, projet de l'action et projet du document égaux. Exclure les genres de
  `CROSS_PROJECT_LINK_KINDS`.
- Ajouter le cas rouge « lien `depends_on` de P vers un document de Q → refus `read_only` », avec sa mutation (contrainte de
  projet omise).
- Corriger la phrase du §2.6.

---

## 2. Défauts majeurs

### M1 — Régénération d'un document : fuite de lecture non relevée, gardée par RO-1b et RO-2, élargie par ACC-2

**Code** [V].
- `documents.generate` avec `documentId` construit la version à partir de **tous** les objets du projet :
  `dataContext` → `items: this.s.items.list({ projectId: project.id })`, sans filtre d'accès
  (`documents/service.ts` l. 1393-1402, appel l. 1730).
- La version produite est relue par `documents.previewFile`, par la copie de travail (`pathToOpen`) et par `readBack.text`.
- Le code traite déjà ce rendu comme une fuite pour l'aperçu : `documents.previewTemplate` « avec les données d'un projet »
  est refusé à tout compte qui ne lit pas tout l'espace (`access/service.ts` l. 1206-1218 : « reprend des éléments que ce
  compte peut ne pas lire »).

**Sonde** `zz-rev17-regeneration.test.ts` [V, sortie `regeneration.out`].
- Mise en place : modèle « Note » (liste des actions ouvertes, `NOTE_BINDINGS`) ; document généré par l'administrateur ;
  action « Action SECRET-APRES » créée ensuite.
- Zoé lit et écrit le seul type `note`, donc portée `partial`. Son `items.get` de l'action est refusé (`FORBIDDEN`).
- Elle appelle `documents.generate({ projectId, templateId, documentId })` : accepté.
- `documents.previewFile` rend alors `"A-1", "Action SECRET-APRES"` (`previewV2HasSecret: true`, contre `false` pour la
  version 1).

**Ce que fait la fiche.**
- Elle range `documents.generate` d'un document existant dans `DESIGNATED_DOCUMENT_WRITES` (RO-1b, l. 895-896).
- RO-2 la garde au compte partiel désigné.
- ACC-2 l'ouvre à une personne désignée **qui ne lit pas l'action** (l. 1158-1163), puis lui ouvre le document lié.
- Elle ne la relève nulle part :
  - M1 ne compte que M1-a à M1-g (l. 310, 320-323) ;
  - le §4.5 conclut « Aucune interprétation ouvrant ou fermant une écriture n'attend » (l. 1390) ;
  - la ligne STATUS proposée (§0.5) ne cite pas ce manque.
- La question Q-DES-DOC a été posée sans cette information (`DECISIONS_A_PRENDRE.md` l. 925-932).
- Or la régénération heurte des textes décidés : UC-08 et R-21 (« un compte ne reçoit que ce qu'il lit », §1.2).
- Pour le compte rendu, le propriétaire a dû accepter expressément la fuite équivalente (D-UC08-7 (2), « R1 »). Rien de tel
  n'existe pour la génération d'un document.

**Correction** [P].
- Inscrire un manque M1-h (génération par un compte qui ne lit pas tout le projet).
- Soumettre au propriétaire le conflit entre « régénère » (Q-DES-DOC (b)) et R-21 / UC-08. Options possibles :
  - refuser la régénération à qui ne lit pas tout le projet, comme `previewTemplate` ;
  - générer sur les seuls objets lus par le compte (changement du module des documents, zone FORMATS ou SD) ;
  - accepter la fuite, comme R1.
- En attendant, sortir `documents.generate` de la liste ou la marquer [H].
- Ajouter l'essai : rouge aujourd'hui, avec sa mutation.

### M2 — RO-2 fait échouer des essais existants hors de ses fichiers (zone CF comprise) sans le dire, et contredit l'essai de RJ

**Sonde `REV17_RO2`** [V ; correctif `sonde-ro2-approx.patch`, résultats `ro2-approx-resultats.txt`].
- Principe : une garde ajoutée dans `check()`, après une décision accordée. Pour un compte de portée `partial` sur le projet
  de la cible, elle refuse toute écriture précisée qui n'est dans **aucune** des listes v17 (`MEETING_WRITES`,
  `DESIGNATED_WRITES`, `providers.run`, `publishProposals`, `MEETING_SHARES`, `DESIGNATED_DOCUMENT_WRITES`), et les
  acceptations.
- C'est une **borne basse** de RO-2 : tout ce que cette garde refuse, RO-2 le refuse aussi.
- Commande : `npx vitest run tests/integration tests/unit` sur l'arbre détaché, soit 5 387 essais. Les fichiers en échec ont
  été rejoués sans la sonde (témoin).

**Résultats.** Neuf essais verts sans la sonde deviennent rouges avec elle :

| Fichier | Rouges avec la sonde | Rouges sans | Cause | Propriétaire |
|---|---|---|---|---|
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | 8 | 0 | `documents.applyDivergence` par Red, Wri, Wpj, Cel, Pre, Typ, Rul (comptes de portée `partial`) : la réponse attendue du module est remplacée par le refus de lecture seule | COORD (chantier `fuites-preparation-divergences`) |
| `tests/integration/connectors-lecteur-partiel.test.ts` | 1 | 0 | `connectors.run` (`w`, `entity()`, `catalog.ts` l. 395) par Coline, qui ne lit qu'un objet du projet | **CF** (CF-E1a, essais `connectors*`) |

- Les six autres fichiers en échec (OneNote absent, `files.choose`) échouent aussi sans la sonde : ils relèvent de
  l'environnement.
- Les 13 appels `documents.syncExternal` de comptes partiels non désignés (`ro2-all.log`) passent la sonde, mais la vraie
  RO-2 les refusera (relevé du projet, ou document non lié). Il y aura donc plus d'échecs.

**Ce que dit la fiche.**
- La liste des fichiers de RO-2 (l. 1078-1083) ne contient ni l'un ni l'autre de ces essais.
- Le P-8 (§1.6) dit « aucun » recoupement avec CF.
- La fiche CF v13 fonde sa conception sur l'inverse : « Les écritures d'un connecteur restent soumises au noyau objet par
  objet » (`connecteurs-familles.md` l. 254, 272, sur sa branche). C'est une contradiction entre spécifications, du type
  CH-19.
- RO-2 retire à tout lecteur partiel `connectors.run` et `connectors.apply`, sans transmission à CF comme celle d'AC-15 à AP.
- Même chose pour **SEC-1**, inscrite sur la branche SEC (`7fb14b69`, `docs/DECISIONS.md`) : la session SEC conçoit l'import
  d'un compte partiel, alors que RO-2 refuse `imports.execute` (`optProject('target.projectId')`, `catalog.ts` l. 344) à un
  compte partiel sur ce projet.
- **Essai de RJ contredit par RO-2.**
  - La garde de RJ dit « `meetings.acceptProposal` […] accepté à Max, avant et après » (l. 950), Max étant partiel.
  - RO-2 refuse justement cette acceptation (C7b, l. 1104-1105).
  - `tests/integration/acces-rejet-reunion.test.ts` passera donc au rouge à l'intégration de RO-2, qui ne liste pas ce
    fichier.

**Correction** [P].
- Dresser dans RO-2 la liste des essais existants qui changent : refaire la sonde ci-dessus et l'étendre aux listes réelles.
- Attribuer ces fichiers (C-3, P-6) et transmettre l'effet à CF et à SEC (P-9), comme AC-15 pour AP.
- Écrire la garde de RJ « accepté à Max avant RO-2 », ou la porter par un compte non partiel.

---

## 3. Défauts mineurs

**m1 — P-8 périmé à la tête.** Après `git fetch`, deux branches ont avancé depuis le contrôle de la fiche [V] :

| Branche | Fiche (§1.6) | Tête réelle |
|---|---|---|
| `claude/chantier-ap-assistants` | `2ed0bf2c`, 1 commit | `a0c2629f`, 5 commits (v10, v11) |
| `claude/chantier-sec-fuites-modules` | `5d7e7e67` | `5562ba3c`, 3 commits |

Ce que la fiche ne reprend pas :
- **Q-AP-ADM**, réponse du propriétaire « Autoriser » : l'assistant Administration est permis à un compte partiel. La fiche
  écrit encore « l'interprétation appartient à la fiche AP (I-AP-1) » (l. 271-272) et range ce point parmi les points
  ouverts (l. 1394).
- La demande **O-17** à cette fiche (AP v11 l. 1906-1910) : « RO-2 rejoue `providers-admin-ask` si elle est intégrée après
  T2 ». Elle est absente des essais de RO-2.
- Les décisions SEC-1 et SEC-2 (voir M2).
- La refonte de `run()` et `prepare` en `AssistantGateway` par T0p (AP v11 l. 606-637), qui peut déplacer le point
  d'insertion d'E2-b (« avant `prepare` (l. 709) »).

« Retirées en particulier : `providers.ask` » (l. 1075) doit être lu comme « visant le projet » : l'assistant Administration
appelle `providers.ask` sur l'espace.

**m2 — Mineur 3 de la v16 mal traité.**
- La nouvelle motivation proposée pour le cas « `proposals.accept` d'une création de type réunion → refus `acceptance` »,
  « échoue si une acceptation entre dans une liste d'exceptions » (l. 816-817), est fausse.
- La règle 2 passe avant les règles 3 et 4, donc le cas refuse toujours. La fiche le dit elle-même deux lignes plus bas :
  « que ni les cas ni la cohérence n'attrapent, la règle 2 passant avant la règle 4 » (l. 819-820).
- Ce cas n'échoue que si `proposals.accept` sort d'`ACCEPTANCES` (refus `read_only` au lieu d'`acceptance`), ou si la
  règle 2 passe après les exceptions.
- Les deux assertions de disjonction sont justes et vérifiées [V : `buildRules`, intersection vide].

**m3 — T8-c : cas négatif incapable d'échouer sur une clause.**
- Sonde `guides-mut.mjs` [V, `guides-mut.out`] : on ajoute « : conçu, non disponible » à la clause « … compte comme un dépôt
  (UC08-RELIRE-DOC) ». Résultat : **93 vérifications sur 93 restent vraies** ; le cas négatif n'a pas d'alternative pour ce
  segment.
- Les mutations équivalentes sur Q-RO-SH, UC08-TRANSCRIRE et Q-DES-DOC échouent bien (4 fausses).
- L'affirmation « écrire « : conçu, non disponible » dans le segment d'une écriture qui reste permise fait échouer le cas
  négatif » (l. 882-883) est donc fausse pour UC08-RELIRE-DOC.
- Correction : ajouter `compte comme un dépôt` aux alternatives du cas négatif.
- Accessoire : la ligne « UC. » de T8-c (l. 846) omet UC08-RELIRE-DOC.

**m4 — Deux gardes de RO-2 incapables d'échouer sous la mutation qu'elles nomment.**
- « `stop` d'un partage de Max demandé par un compte qui n'écrit que le type réunion : refusé avant et après (mutation :
  `resolveRecordingSharesAccessTarget` rend la réunion) » (l. 1115-1117).
  - Sous cette mutation, le gestionnaire refuse encore, parce que ce compte n'est pas l'auteur du partage :
    `shareRefusal('not_author')`, code `FORBIDDEN` (`recordings/shares.ts` l. 168-169, l. 752).
  - L'essai doit donc vérifier un refus **du contrôle d'accès** (`details.capability`, message de `check()`), pas seulement
    un code `FORBIDDEN`.
- Même défaut pour « Rémi : `publish` et `requestGrant` refusés » (l. 1114-1115). Sans enregistrement de Copil dont Rémi est
  l'auteur, `requireAuthor` (l. 588, 669) masque la mutation « cible de `publish` typée par le module ».

**m5 — Interprétations [P] qui ferment ou ouvrent une écriture décidée, sans [H] ni signalement.** La légende et la consigne
le demandent, comme les mineurs 4 et 8 de la v16. Le §4.5 (l. 1387-1390) est donc inexact.
- (a) `documents.applyDivergence` est refusé en entier sur un document lié (I-f, l. 239-240).
  - Motif donné : « il écrit la fiche du projet ».
  - Ce motif est incomplet : la destination peut être « le document lui-même » (`documents/service.ts` l. 2509 : « `null`
    : le document lui-même… »).
  - Reporter un écart dans un champ du document, c'est « modifier les champs du document », écriture décidée par
    Q-DES-DOC (b).
- (b) I-m, « sa réunion » pour le partage, se lit comme « réunion dont il tient les enregistrements ».
  - Cette lecture refuse le partage à un rédacteur de la réunion qui n'a pas de droit d'enregistrement.
  - Elle refuse aussi à l'auteur d'un partage de l'arrêter ou d'en supprimer les copies sur le poste qui a l'enregistrement,
    s'il a perdu ce droit, mais le lui permet depuis un autre poste (`'unverifiable'`). C'est incohérent, et cela va contre
    la prudence : arrêter un partage réduit l'exposition.
- (c) Le texte de T8-c (l. 863) et I-f (l. 247) écrivent « selon ses rôles » pour le document, ce qu'I-f présente même
  comme un mot de la décision. Q-DES-DOC (b) ne contient pas ces mots ; ce sont ceux de Q-DES-W.
- (d) Le prédicat de RO-2 attribue « cible d'espace hors prédicat » à **[D UC08-TEST-ASSIST]** (l. 1032-1034). Cette
  décision ne vise que `providers.test` ; l'extension « vaut pour toute cible d'espace » (l. 271) est une interprétation.

**m6 — Ordre et registre.**
- ACC-1b : « `sd-T1c` intégrée si elle a été lancée avant (jamais en même temps) » (l. 995, de même l. 1234 et l. 1268).
  Cela contredit :
  - le registre, l. 555-556 : « `uc08-ACC-1b` (après `sd-T1c` et `ap-T0`) » ;
  - la propre ligne `catalog.ts` du §3.1 de la fiche (l. 1199 : « les deux avant ACC-1b ») ;
  - la v16, qui disait « après `ap-T0`, `sd-T1c` et RJ ».
- Le changement n'est ni justifié ni inscrit au C-3.
- Le C-3 (l. 1342-1343) n'inclut pas non plus la correction de la l. 534 du registre (« RO-1 → ACC-1b → RO-2 → ACC-3 »,
  désormais RO-1 → RO-1b → ACC-1b → ACC-3, puisque RO-2 ne touche plus `partial-write.ts`).

**m7 — RO-1b : comptes écrits en dur.**
- « Comptes attendus : sur 88 capacités, 46 « partielles », 42 « refusées » » est donné comme un élément d'essai (l. 922).
- Ces comptes sont justes à la tête : `buildRules(API_MODULE_PARAMS)` exécuté donne 88 écritures ou administrations
  précisées hors espace, 38 dans les listes de RO-1 et 46 dans celles de RO-1b [V, `catalogue.out`].
- Mais toute capacité nouvelle les casse : `ap-T0` (89 d'après la relecture v16), ACC-1b. Cela contredit le principe « le
  catalogue est lu tel qu'il est ».
- Les donner comme valeurs de sonde, non comme assertions.

**m8 — E2-b : exception décidée sur un paramètre du client.**
- Le contrôle avant l'envoi est sauté « si l'appel n'est pas différé (`recordingGuard.defer`) » (l. 964-966).
- Or `recordingGuard.defer` appartient au contrat public de `providers.run` (`contracts/api/providers.ts` l. 128-138). Seule
  l'extraction le pose (`recordings/service.ts` l. 1354), mais rien n'empêche un appel direct de le passer à `true`.
- Cela contredit le §2.1 (l. 592-595 : « un paramètre libre peut seulement resserrer »).
- Reconnaître l'extraction comme le fait la règle 5 de RO-1 : `callInfo().method === 'recordings.extractActions'` et
  `depth > 0`.
- Effet limité : aucun lien n'est créé dans ce mode, et le texte envoyé est celui de l'appelant.

**m9 — Exactitude.**
- `resolveRecordingsAccessTarget` commence l. 1388, non 1386 (l. 435).
- `context()` de `meetings/service.ts` commence l. 241, non 240 (l. 408).
- Registre l. 254 : `UC36.ecritures-services` est « intégré », non « en développement » (l. 535).
- « Aucun essai du dépôt n'a pu être lancé (pas de `node_modules`) » : ils sont désormais lançables. Les sondes « à rejouer
  avant RO-2 » (l. 1467-1468) peuvent l'être tout de suite.

---

## 4. Ce qui a été vérifié et tient

**Décisions citées mot pour mot** [V, script de comparaison].
- Les 20 codes cités au §1.1 sont recopiés textuellement de `DECISIONS.md` : D-UC08-*, Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES,
  Q-VIS, Q-ACC-W, Q-RO-IA, Q-DES-W, Q-RO-SH, Q-DES-DOC, UC08-PERIMETRE (l. 117-124, 157-163, 175-176, 183-185).
- Les cinq réponses de la session sont recopiées textuellement, réponse et explication (l. 206-210).
- Les options citées sont exactes (`DECISIONS_A_PRENDRE.md` l. 713, 750, 891, 912-916, 930).

**Traductions fidèles**, hors B1, M1 et m5 :
- Q-RO-SH (a) : catalogue inchangé ; Rémi reste refusé par `decision.ts` l. 58-59.
- UC08-RJ-TOUS : RJ décidée sur la réunion, acceptation inchangée.
- UC08-TRANSCRIRE : `recordings.transcribe` dans `MEETING_WRITES`.
- UC08-MOI-PARTIEL : `reach.ts` l. 67-76.
- UC08-RELIRE-DOC : `syncExternal({ documentId })` ; `{ projectId }` refusé.
- UC08-TEST-ASSIST : `providers.test`.

**Listes fermées**, contre `buildRules(API_MODULE_PARAMS)` exécuté [V].
- Les 36 méthodes de `MEETING_WRITES`, les 5 de `MEETING_SHARES` et les 5 de `DESIGNATED_DOCUMENT_WRITES` existent toutes.
- `ACCEPTANCES` n'a aucun élément commun avec les autres listes.
- Écritures `recordingShares.*` hors espace : exactement 6 (les 5 de `MEETING_SHARES` et `publishProposals`).
- Aucune écriture `meetings.*` ou `recordings.*` hors espace n'est non classée.
- Écritures `documents.*` visant un document : `generate`, `importVersion`, `syncExternal`, `setArchived`,
  `applyDivergence`, plus `importFile` (création) ; le classement est complet.
- Les paramètres sont validés en `z.strictObject` **avant** les contrôles (`api/dispatcher.ts` : `safeParse` l. 189, appel
  de `execute` avec `parsed.data` l. 241, contrôles l. 274-279) :
  un client ne peut pas ajouter un `meetingId` pour orienter `moduleTarget`.
- Hors E2-b (m8) et B1 (lien écrit par le compte lui-même), aucune exception ne lit une donnée libre du client.

**Les 8 mineurs de la v16** :

| Mineur | Traité ? |
|---|---|
| 1 | oui : note aux constructeurs de T8-b, texte, attentes et cas négatif ; sonde de l'auteur rejouée, 77 sur 77 |
| 2 | oui |
| 3 | à moitié (m2) |
| 4 | oui pour `providers.test`, avec débord (m5 d) ; Q-AP-ADM non repris (m1) |
| 5 | oui (§2.8, l. 739-742) |
| 6 | oui (registre l. 515-516 relu ; chemin d'`access-precisions-m` signalé) |
| 7 | oui (§1.3.1, §2.1, §5, note à RO-1) |
| 8 | oui (UC08-RJ-TOUS) |

**Références fichier:ligne vérifiées à la tête** (plus de 110, toutes exactes sauf m9) [V] :
- `catalog.ts` : l. 5-7, 81, 93, 184-203, 237-268, 296-300, 314, 316, 421-430, 438-445, 457, 467, 469, 487-492, 629-630, 651.
- `access/service.ts` : l. 97, 103-112, 118, 433-478, 587, 598-614, 680-715, 720-816 (730, 731, 735, 740-741, 744, 751-761,
  768-778, 782-801, 805, 807), 893, 963, 1771-1798, 2303-2309, 3176-3226.
- `reach.ts` : l. 54-94, 114-122, 135-146, 177-210.
- `targets.ts` : l. 56-88, 122, 134-160, 222-249.
- `decision.ts` : l. 58-59, 81-95.
- `meetings/access.ts` : l. 16-41.
- `meetings/service.ts` : l. 246, 287-295, 599-673, 633, 1085-1140.
- `recordings/shares.ts` : l. 300-313, 361, 393-396, 579-611, 633-700, 732-796, 872-928, 1073-1117.
- `recordings/service.ts` : l. 396, 1319-1384, 1393-1406, 1430-1445.
- `recordings/index.ts` : l. 52-69, 119.
- `recordings/migrations.ts` : l. 40-56, 234-278.
- `contracts/api/recordingShares.ts` : l. 107-133, 230, 246-260.
- `providers/service.ts` : l. 654-709, 734, 825-847, 872-914.
- `AssistantsTab.tsx` : l. 144.
- `documents/service.ts` : l. 1415-1424, 1675, 1927, 2033-2047.
- `contracts/api/documents.ts` : l. 616-659.
- `DocumentView.tsx` : l. 234-238 ; `DocumentsTab.tsx` : l. 47-55, 78-91.
- `types.ts` : l. 264-271, 445-454, 702, 754.
- `session.ts` : l. 177-189 ; `dispatcher.ts` : l. 200-235, 276-278 ; `core/handlers.ts` : l. 39, 113-121.
- `core/items.ts` : l. 76, 234-241 ; `core/migrations.ts` : l. 101-110, 149.
- `core/proposals.ts` : l. 140-143, 200, 228-232, 341, 360, 388, 430 ; `core/links.ts` : l. 64, 122-187.
- `sync/copies.ts` : l. 55, 60 ; `authority.ts` : l. 1843, 2032 ; `sync/service.ts` : l. 2351.
- `method.ts` : l. 49 ; `simple-1.3.0.ts` : l. 27, 31, 88 ; `conditions.ts` : l. 63-67 ; `contracts/api/core.ts` : l. 218-236.
- `guide-limites-uc08.test.ts` : l. 56, 60, 82 ; `etats.md` : l. 16 ; `03-methodes-studio.md` : l. 5, 9 ; `guide/README.md` :
  l. 23-29.
- `STATUS.md` : l. 55 ; `USE_CASES.md` : l. 21.
- `DECISIONS.md` : l. 25, 91-185, 202-210.
- Registre : l. 89, 91, 191, 261, 307, 508-557.
- Écrans : `ProjectPage.tsx` l. 88, 204 ; `ProjectsPage.tsx` l. 33 ; `AllMeetingsPage.tsx` l. 49 ; `my-work/data.ts` l. 104 ;
  `ProjectHistory.tsx` l. 26 ; `ItemEditor.tsx` l. 108, 526.

**P-8 refait** (`git fetch --all --prune`, 122 branches distantes, 124 références) [V].
- Coordination `5500afbd` ; CF `1521ac6d`, 1 commit, inchangée ; AP et SEC ont avancé (m1) ; `claude/chantier-sd-documents`
  absente.
- Sur les fichiers des tranches préparées, le plus récent commit non intégré date du 2026-10-13 (`reprise/2026-10-14-*`,
  `codex/qualification-one-windows`, `a794eed8`), comme le dit la fiche.
- Aucun des noms nouveaux n'existe dans `src/` ou `tests/` des 124 références : `partialWriteRefused`,
  `partialWritePreview`, `resolvesToMeeting`, `MEETING_WRITES`, `MEETING_SHARES`, `DESIGNATED_DOCUMENT`,
  `designationFieldsOf`, `designatedOn`, `meetingOfCall`, `assertCitableSource`, `assertLinkKindCreatable`,
  `accountWritesInProject`.
- Les arbres de la coordination (E2, ACC-1a, T8-b, RO-1, `sd-T3a`, `sd-T2c`, `ap-T0`) ne sont pas poussés : non relus. C'est
  une **vérification incomplète**, comme la fiche le dit.

**Sondes de l'auteur rejouées.**
- `sonde-guides.mjs` donne les mêmes chiffres : 61/61, 20, 8, 77/77, 21, 93/93, 4, 95/95.
- Les comptes de la sonde catalogue sont confirmés par exécution réelle de `buildRules`, et pas seulement par lecture
  statique.

**Chevauchements à la coordination.**
- Les tranches préparées ne recoupent les tranches en finitions que dans l'ordre écrit : E2 (`core/**`), ACC-1a
  (`designation.ts`), T8-b (guides), RO-1 (`partial-write.ts`), `sd-T3a` (`access/service.ts`), `ap-T0` (`catalog.ts`,
  `providers/service.ts`).
- Les recoupements de **comportement** et d'essais de RO-2 (M2) sont la seule exception.

---

## 5. Essai de RJ

Ligne de RJ appliquée dans l'arbre détaché (`catalog.ts` l. 260, `entity()` → `moduleEntity()`), puis
`npx vitest run tests/integration tests/unit` lancé.

Résultat [V] : 5 388 essais ; 10 en échec, exactement les 10 d'environnement du témoin (`documents-one` 4,
`extensions-x3-securite` 2, `extensions-x3` 1, `formats-pieces` 1, `formats-matrix` 1, `formats-pieces` unitaire 1). La
ligne de RJ ne change donc aucun essai existant, ce qui confirme l'affirmation de la fiche (l. 952), désormais sur toute la
suite et pas seulement sur 21 fichiers.

Ce qui reste à faire pour RJ : la garde « accepté à Max avant et après » (M2), et le cas MaxE, encore déduit du code.

---

## 6. Non vérifié

- Les arbres non poussés de la coordination (T8-b réel, RO-1 réel, E2, ACC-1a, `sd-T3a`, `sd-T2c`, `ap-T0`) : les textes et
  les listes de T8-b et RO-1 sur lesquels reposent T8-c et RO-1b n'ont été comparés qu'à la v16.
- Aucun e2e (`npm run test:e2e`) ni `ux-aide-etats`.
- La garde de RO-2 n'existe pas : la sonde `REV17_RO2` n'en est qu'une borne basse (M2).
- Effet de RO-2 sur `accountWritesInProject` (`sd-T3a`) : non relu, `sd-T3a` n'étant pas poussée.

## 7. Nettoyage

- Arbre `/dev/shm/rev17t1/tree` retiré (`git worktree remove --force`) ; `/dev/shm/rev17t1` supprimé.
- Le dépôt est inchangé : `git status` propre sur `claude/chantier-uc08-visibilite`, tête `8adfbe26`.
