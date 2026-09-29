# Vérification ciblée de levée : relance produit de la mission 3 du chantier M (LM3-1 à LM3-7, K-12, commit `47e56f0`)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Vérification faite de 22:20Z à 22:55Z environ, en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture dans ses fichiers. Écritures dans `.git` : un `git fetch origin` (références distantes seulement), puis l'ajout et le retrait du worktree jetable `$SP/lev5-M` (`git worktree remove --force`, puis `git worktree prune` ; retrait vérifié, dépôt principal propre).

**Têtes vérifiées**
- Branche du chantier `origin/claude/chantier-m-fournisseurs` : `bc3f627` au début et à la fin (`git ls-remote`). Base commune avec l'assemblage : `09e08ea`. Cinq commits non intégrés :
  - `0df9335` (16:19:35Z) : produit, levée LM3-1 à LM3-7 et K-12 ;
  - `c4f13cd` (16:49:56Z) et `7ccff1c` (16:55:30Z) : trousse de mesure, **non revus ici** (autre relecteur). Constat seul : ils ne touchent que `docs/chantiers/M-fournisseurs.md` et `tests/fixtures/recordings/stt-eval/**` (dont `build_corpus.py`, `run_model.py`, `score.py` et `reechantillonnage.py`, hors de `windows/`). Aucun fichier sous `src/`, `tests/unit`, `tests/integration` ou `tests/e2e` (`git show --stat`) ;
  - `47e56f0` (17:02:42Z) : morceau accepté pendant la pause ;
  - `bc3f627` (17:08:40Z) : fiche seule.
- Assemblage `origin/claude/cool-curie-c6snmd` :
  - au début : `03da945` (16:11:41Z), la base imposée ;
  - à la fin : `421b544` (22:20:47Z, décisions R-35 à R-37). Ce commit est documentaire seulement (9 fichiers sous `docs/`) ; ses suites (EC-52, EC-53) sont hors du périmètre de cette vérification.
- Fusion à blanc : `03da945` + `bc3f627` donne `9f23f22`, sans conflit, 23 fichiers. Aucun nouveau fichier de migration : les deux migrations `recordings.0001_init` et `recordings.0002_captures` sont inchangées, rien à figer.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git worktree add --detach $SP/lev5-M 03da945`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | `lev5-M` | fusion `9f23f22`, aucun conflit |
| `git diff --stat 03da945 HEAD`, `git show --stat` des 5 commits | `lev5-M` | produit : `recordings/{index,service}.ts`, `api/recordings.ts`, `MeetingRecordingPanel.tsx`, `tests/e2e/recordings.spec.ts`, `tests/integration/{recordings,connectors-access,providers-access}.test.ts`, fiche M. Tous ces fichiers sont attribués à M (fiche, « Fichiers attribués », lignes 152-166). Aucune migration touchée. |
| `node scripts/controle/check-overlaps.mjs --chantier M` | `lev5-M` | assemblage lu `421b544` ; M `bc3f627`, base `09e08ea`, 5 commits ; bloquants 0, à examiner 0 ; « **Verdict : aucun chevauchement trouvé** » |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev5-M` | `exit=0` ; « Frontières d'architecture : conformes » |
| `npx vitest run` sur 24 fichiers :<br>- `tests/integration/{recordings,connectors-access,providers-access,connectors,connectors-webdav,connectors-formats,providers,providers-simulated,providers-loopback,capture-precablage,access-recordings,access-precisions-m,sync,sync-replication,sync-review-m3}.test.ts` ;<br>- `tests/unit/{connectors-policy,capture-declarations,migrations-frozen,media-gate,files-append,sensitive-operations,recordings,providers,connectors}.test.ts` | `lev5-M` | **24 fichiers réussis ; 370 tests réussis, 1 ignoré** ; `exit=0` |
| `npx vitest run tests/integration/{recordings,connectors-access,providers-access}.test.ts` | `lev5-M` | **70 réussis**. Nombre de `it(` : `recordings.test.ts` 62 (56 à `03da945`, soit +6) ; `connectors-access.test.ts` 6 (5 à la base, soit +1) ; `providers-access.test.ts` 2 (inchangé) |
| `npx vitest run tests/integration/zz-lev5-M-essais.test.ts` (18 essais du relecteur, V1 à V13) | `lev5-M` | **18 réussis** (relevés cités plus bas) |
| Mutations `$SP/lev5-M-mutations.py` : 20 mutations, chacune suivie des tests du chantier (R), puis des essais du relecteur (E), puis d'un `git checkout` | `lev5-M` | **R : 15 détectées sur 20 ; R ou E : 20 sur 20** ; `git status` propre après chacune |
| Répétitions : A1 (relecture du démarrage retirée) contre `-t N6`, B1 (relecture de la reprise retirée) contre `-t N12`, 3 fois chacune | `lev5-M` | détectées **3 fois sur 3** chacune |
| `git blame --line-porcelain` de la fiche (branche M), puis comparaison de chaque heure `2026-09-2xTHH:MMZ` ou « 2026-09-2x à HH:MMZ » avec l'heure de son commit (`$SP/lev5-M-ts.py`) | dépôt principal (lecture) | 2 lignes restent postérieures à leur commit : lignes 764 et 916 (LM4-4) ; les 5 titres cités par LM3-6 sont conformes |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/recordings.spec.ts:148 tests/e2e/zz-lev5-M.spec.ts` | `lev5-M` | build `exit=0` ; **2 réussis** : le parcours de capture du chantier (dont le retrait pendant la pause) et l'essai e2e du relecteur |
| Journal de la coordination `$SP/mc5-verify.log` (`npm run verify`, terminé à 22:29Z) sur `wt-mc5` `0261250` = `03da945` + K `414ed71`, L, M `bc3f627`, N, G `5119883` | `wt-mc5` (lecture du journal seul) | frontières conformes ; contrôle statique : 0 bloquant ; vitest : 155 fichiers réussis, 1 ignoré ; **1 840 tests réussis, 7 ignorés** ; e2e : **72 réussis, 1 ignoré**, dont `recordings.spec.ts:34`, `recordings.spec.ts:148`, `meetings.spec.ts:17`, `meetings.spec.ts:244` et `permissions.spec.ts:41` ; **`exit=0`** |
| `git worktree remove --force $SP/lev5-M`, puis `git worktree prune` | dépôt principal | worktree retiré ; `git status` propre |

Pièces conservées :
- essais : `$SP/essais-mc5-M.test.ts.txt` (essais d'intégration, puis l'essai e2e en commentaire ; jamais versionnés) ;
- journaux des mutations : `$SP/lev5-M-mut/` ;
- autres journaux : `$SP/lev5-M-{vitest,vitest-rec,essais,essais-v,e2e,build,typecheck,bound,overlaps}.log`.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LM3-1 (réserve R-31 : courses entre un retrait et `startCapture` ou `recoverCapture`) | **levé** | **Code [V]**<br>- `startCapture` : l'accord est relu dans la transaction avec le même identifiant (`service.ts:677-680`). En cas d'écart : micro désarmé, écrivain abandonné, trace `discarded`, refus (`:696-703`).<br>- Aucune attente entre l'armement (`:669`) et la transaction (`:676`) : le micro n'est jamais armé de façon observable sans accord relu.<br>- `recoverCapture` : l'accord est relu dans la transaction (`:866-867`). En cas d'écart : fichier publié retiré, capture `discarded` avec sa note, trace, refus (`:869-878`).<br>**Essais du relecteur (déterministes : retrait ou nouvel accord inscrit juste avant la transaction) [V]**<br>- V1 (démarrage) : refus « a changé pendant le démarrage », micro désarmé (`armed` nul), aucune ligne `recording_captures`, aucun fichier, une trace `discarded` « non démarrée », aucune trace `started`.<br>- V1b : accord **remplacé** par un autre : refus, rien gardé.<br>- V2 (reprise, retrait inscrit après la publication du fichier) : refus, aucun fichier (ni `.webm` ni partiel), aucune ligne `recordings`, capture `discarded`, **une seule** trace `discarded`, aucun `captured_partial` ; rien ne revient après réouverture.<br>- V2b (reprise, accord remplacé) : refus, rien gardé.<br>**Essais de concurrence réelle avec `recordConsent` [V]**<br>- V4 : trois ordres, 5 fois chacun. Jamais de capture ouverte, micro désarmé, aucun fichier. Dans deux ordres, le refus passe 10 fois sur 10 par la relecture (message « a changé »).<br>- V5 (partiel de 100 o et de 8 Mio) : refus et rien de gardé. Invariant vérifié : un enregistrement n'existe que si `captured_partial` précède le retrait.<br>**Tests du chantier [V]** : N6 et N12 détectent le retrait de chaque relecture (A1, B1 : 3 fois sur 3). Réserves sur leur portée : LM4-1 et LM4-2. |
| LM3-2 (panneau après un retrait) | **levé** | [V] Code : `MeetingRecordingPanel.tsx:69-82` (état rechargé : capture vivante terminée, donc flux libéré, panneau remis à zéro, note affichée) et `:93-104` (refus d’un morceau : note de la capture).<br>[V] e2e du chantier (`recordings.spec.ts:200-209`, retrait pendant une pause) réussi.<br>[V] Essai e2e du relecteur, avec les pistes du micro relevées dans la page :<br>- retrait pendant la capture **en cours** et retrait pendant la **pause** : pistes `ended`, panneau remis à zéro, « Capture arrêtée : accord d'enregistrement retiré ; capture arrêtée, rien n'est conservé », captures `discarded`, aucun partiel ;<br>- arrêt depuis la pause : `finished`, aucune alerte. |
| LM3-3 (repli de l'arrêt ; purge d'une capture déjà interrompue) | **levé** | [V] Le test `recordings.test.ts:1432` atteint le repli : retrait inscrit pendant `writer.finish()`, et la note ne contient pas « avant l'arrêt ».<br>[V] Mutations **F1 (= M34) et F2 (= M32) détectées** par les tests du chantier (`:1432`, `:1456`). |
| LM3-4 (statut de M-7, en-têtes des tests d'accès) | **levé** | [V] Fiche, ligne 294 : « Statut : répondue », réponse en vigueur REP-20260929-1255-M-7 (le fichier existe).<br>[V] En-têtes de `connectors-access.test.ts:1-7` et de `providers-access.test.ts:1-6` : « deux séries : simulée et réelle ». |
| LM3-5 (information, facultatif) | **levé** | [V] Nouveau test réel `connectors-access.test.ts:212` :<br>- permission retirée entre l'analyse et l'application : `CONFLICT`, empreinte changée, ligne refusée, rien n'est écrit ;<br>- politique exécutée par un compte sans droit d'écriture : écritures au nom de l'auteur.<br>[V] G1 (= M17) est détectée par ce test et par le test simulé.<br>[V] G2 (= M19) est détectée par le test simulé seul, comme avant : le refus imprévu à l'application (`FORBIDDEN`) n'est pas essayé sous la décision réelle, ce qui reste acceptable pour un point facultatif. |
| LM3-6 (information : horodatages du 2026-09-28) | **levé** | [V] Les cinq titres donnent désormais l'heure de leur commit, à la minute près : 11:55Z (`55f52b6`), 08:19Z (`3417022`), 09:49Z (`98c46ee`), 12:00Z (`0078734`) et 12:34Z (`f541723`).<br>Reste : deux heures de réception dans le corps de ces entrées (LM4-4). |
| LM3-7 (information : deux `try` ; micro d'ouverture ; conservation des partiels) | **levé** (partie demandée) | [V] Deux `try` séparés (`index.ts:54-75`), chaque échec tracé sous son entité (`open_failed`, `auto_failed`).<br>[V] Essai V11 : un échec simulé de `markInterruptedCaptures` n'empêche pas la conservation automatique (audio supprimé à l'échéance, `applied_auto` tracé, `open_failed` tracé).<br>Aucun test du chantier : la mutation D1 n'est pas détectée (LM4-2).<br>Variable du module et conservation des partiels : limite écrite par M, sans demande de contrat. C'est conforme à la suite donnée (« si M le juge utile »). |
| K-12 (déclaration de réplication) | **fait** | **Déclaration [V]** (`index.ts:23-45`) : `replication: { stationTables: [7 tables], stationFileDirs: ['recordings'], uncapturedMethods: ['recordings.*'] }`.<br>**Les 7 tables sont exactement toutes les tables des migrations `recordings.*`** (essai V12, lecture des `CREATE TABLE` de `migrations.ts`) :<br>- voix : `recordings` (métadonnées et chemin de l'audio), `recording_captures` (captures et partiels) ;<br>- texte issu de la voix : `recording_transcripts` (texte et segments) ; `recording_extractions` (lien vers le texte, empreinte, propositions créées) ;<br>- accords : `recording_consents`, qui nomment des personnes (R-31), avec l'empreinte du jeton d'envoi ;<br>- conservation : `recording_settings` (notice, règles) et `recording_retention_runs` (identifiants supprimés).<br>Aucune table n'est omise.<br>**Raison écrite** pour les accords et les réglages (index.ts et fiche) : ils portent sur l'audio de ce poste seulement, et les accords nomment des personnes. Cette raison est cohérente avec R-31 et avec REP-K-12.<br>Aucune table n'est répliquée, reproduite ni à effet externe.<br>**Méthodes non captées [V]** :<br>- test du chantier `:1471` : chaque méthode `recordings.*` du contrat est non captée ;<br>- essai V13, avec un vrai crochet de capture sur tout un parcours (accord, démarrage, morceaux, pause, reprise, arrêt, reprise d'un partiel, import, réglage, retrait) : **aucune** transaction ni fin d'opération `recordings.*` capturable (raisons : `declared`, `binary` pour `appendCapture`, `local-path` pour `importAudio`). Témoin : `projects.create` reste capturable.<br>**Autres vérifications [V]**<br>- `capture-declarations.test.ts` réussi.<br>- Mutations E1 (une table retirée), E2 (`uncapturedMethods` retiré) et E3 (`stationFileDirs` retiré) détectées.<br>- Dans l'assemblage des cinq branches, `sync/station.ts` de K lit ces déclarations de façon générique, et `verify` donne `exit=0`.<br>**Information** : les actions extraites deviennent des propositions du noyau, synchronisées. C'est une conséquence acceptée par REP-K-12 : ce n'est pas un manque de M. |
| `47e56f0` (non demandé : morceau livré pendant la pause) | **justifié, sans réarmement, testé** ; borne manquante (LM4-3) | [V] Justifié : dans `pause()` du panneau (`:131-147`), `flushed` se résout sur la première livraison, qui peut être une livraison périodique. La livraison de `requestData()` peut alors arriver après `pauseCapture`. De plus, `recorder.stop()` depuis la pause livre un dernier morceau. C'est la course notée [H] à la revue précédente. L'échec de `verify` sous charge annoncé par M n'est pas rejoué ici [H].<br>[V] Aucun réarmement en pause (`service.ts:729`) ; l'accord est relu pour chaque morceau en pause (`:715`) ; la passerelle `media-gate.ts` est inchangée.<br>[V] Essais :<br>- V6 : `allows` reste faux et `armed` nul ;<br>- V8 et V8b : après un retrait ou un accord remplacé pendant la pause, le morceau est refusé et rien n'est gardé ;<br>- V9 : l'armement d'une autre capture reste intact ;<br>- V10 : une capture interrompue refuse le morceau.<br>[V] Testé : `recordings.test.ts:1115-1119`. Les mutations C1 (réarmement en pause) et C2 (état antérieur) sont détectées ; C3 ne l'est pas (LM4-2). |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LM4-1 | mineur | **Le test « déterministe » de LM3-1 n'atteint pas la relecture.** Le test `recordings.test.ts:1406` s'intitule « accord changé pendant la préparation du démarrage ou la publication d'un partiel : refus, trace, rien gardé ». Il inscrit le retrait **au retour de `meetings.get`**, donc avant la lecture de l'accord (`service.ts:660-661`).<br>[V] Le refus vient du premier contrôle (« Aucun accord d'enregistrement en vigueur »), et non de la relecture dans la transaction. Sonde V3 : même message, aucune trace `discarded`.<br>[V] Mutation A1 (relecture retirée) : ce test reste vert ; seul N6 (concurrence) la détecte.<br>[V] Il ne vérifie ni la trace ni la « publication d'un partiel » annoncées par son titre.<br>Cette relecture reste couverte par N6 et N12 (3 fois sur 3 ici), mais par des tests de concurrence qui dépendent de l'ordonnancement. | Inscrire le changement d'accord **après** la lecture de l'accord : par exemple juste avant la transaction (crochet sur `session.tx`, comme V1 et V2) ou pendant la création de l'écrivain. Vérifier ensuite le message « a changé », la trace `discarded`, le micro désarmé et l'absence de fichier. Ajouter le cas de la reprise (V2) ou corriger le titre. |
| LM4-2 | mineur | **Gardes neuves sans test du chantier** (toutes détectées par les essais du relecteur) :<br>- A2 : trace `discarded` du démarrage refusé supprimée ;<br>- A5 : relecture du démarrage sans comparer l'identifiant, donc un accord **remplacé** pendant la préparation est accepté, alors que la livraison demandait « même identifiant » ;<br>- B3 : statut `discarded` non écrit au refus de reprise. Un vrai retrait le compense (`endCapturesOf` passe ensuite), un accord remplacé non ;<br>- C3 : accord non relu pour un morceau reçu en pause ;<br>- D1 : les deux `try` de l'ouverture fusionnés. | Reprendre les essais V1 et V1b (trace, identifiant), V2 et V2b (accord remplacé à la reprise), V8b (accord remplacé pendant la pause) et V11 (échec des captures, conservation appliquée). |
| LM4-3 | mineur | **`47e56f0` : un morceau reçu pendant la pause est accepté sans borne.** Le contrat (`api/recordings.ts:160-164`) parle d'un « morceau livré en retard par l'enregistreur (audio d'avant la pause) ». Or le service accepte **tout** morceau tant que la capture est en pause, quel que soit le délai et quel que soit leur nombre.<br>[V] Essai V7 : 20 morceaux reçus **une heure après la pause** sont écrits puis conservés à l'arrêt (20 100 o, `seconds: 0`), sans réarmement.<br>La garantie du service d'avant (« rien n'est écrit pendant la pause ») est perdue, alors que l'écran affiche « Capture en pause (micro coupé) ».<br>R-31 n'est pas enfreint : l'accord est relu pour chaque morceau et le micro n'est jamais réarmé ; l'interface coupe les pistes. | Borner l'acceptation : garder l'heure de la pause (`paused_at` ou l'heure de la trace `paused`) et n'accepter qu'une fenêtre courte (quelques secondes, par exemple au plus `CAPTURE_ARM_MS` ou 5 s), ou le seul dernier morceau. Refuser au-delà, avec un test. Sinon, ajuster le texte du contrat. |
| LM4-4 | information | **Deux heures de réception postérieures à leur commit** (`git blame`) :<br>- ligne 764 : « LIV-20260928-0950-M reçu le 2026-09-28 à 09:50Z » (commit `98c46ee`, 09:49:20Z) ;<br>- ligne 916 : « LIV-20260928-1245-M reçu le 2026-09-28 à 12:45Z » (commit `f541723`, 12:34:00Z).<br>Leurs titres ont été corrigés (LM3-6), mais le corps contredit maintenant le titre. | Écrire l'heure réelle de réception, ou « heure nominale de la livraison ». |
| LM4-5 | information | **Compte rendu de la relance** (fiche, « Relance du 2026-09-29 (LIV-20260929-1615-M) ») :<br>- la partie produit ne liste pas les fichiers modifiés ;<br>- elle n'écrit pas de limites : micro réel et Windows non vérifiés, cas « retrait pendant la capture en cours » du panneau non couvert par l'e2e du chantier.<br>CLAUDE.md, « Restitution », demande ces éléments. | Ajouter la liste des fichiers et les limites. |
| LM4-6 | information | **Libellé du journal manquant.** La nouvelle trace `open_failed` (`index.ts:59`) n'a pas de libellé dans `src/renderer/features/history/JournalPage.tsx` (fichier de la coordination, qui a un libellé pour `auto_failed`). Le journal l'affiche donc brute. | Demander le libellé à la coordination (question M-n), comme pour M-5 et M-6. |

## Mutations

Tests lancés : R = tests du chantier (`tests/integration/recordings.test.ts` ; pour G1 et G2, `tests/integration/connectors-access.test.ts`) ; E = essais du relecteur (`zz-lev5-M-essais.test.ts`). `git status` était propre après chaque mutation.

| Mutation | Fichier | Résultat |
|---|---|---|
| A1 relecture du démarrage retirée | `recordings/service.ts` | **détectée (R, seulement par N6 ; 3 fois sur 3)** ; détectée (E : V1, V1b, V4) |
| A2 trace `discarded` du démarrage refusé supprimée | `recordings/service.ts` | **non détectée (R)** ; détectée (E : V1) |
| A3 micro non désarmé au refus de démarrage | `recordings/service.ts` | détectée (R : N6) |
| A4 écrivain non abandonné au refus de démarrage | `recordings/service.ts` | détectée (R : N6) |
| A5 relecture du démarrage sans identifiant (accord remplacé accepté) | `recordings/service.ts` | **non détectée (R)** ; détectée (E : V1b) |
| B1 relecture de la reprise retirée | `recordings/service.ts` | **détectée (R : N12 ; 3 fois sur 3)** ; détectée (E : V2, V2b, V5) |
| B2 fichier publié non retiré au refus de reprise | `recordings/service.ts` | détectée (R : N12) |
| B3 statut `discarded` non écrit au refus de reprise | `recordings/service.ts` | **non détectée (R)** : compensée par `endCapturesOf` lors d'un vrai retrait ; détectée (E : V2, V5) |
| B4 trace du refus de reprise supprimée | `recordings/service.ts` | détectée (R : N12) |
| C1 micro réarmé par un morceau en pause | `recordings/service.ts` | détectée (R : `:1118-1119`) |
| C2 morceau en pause refusé (état d'avant `47e56f0`) | `recordings/service.ts` | détectée (R) |
| C3 accord non relu pour un morceau en pause | `recordings/service.ts` | **non détectée (R)** ; détectée (E : V8b) |
| D1 un seul `try` à l'ouverture | `recordings/index.ts` | **non détectée (R)** ; détectée (E : V11) |
| E1 `recording_transcripts` absente de `stationTables` | `recordings/index.ts` | détectée (R : K-12) |
| E2 `uncapturedMethods` retiré | `recordings/index.ts` | détectée (R : K-12) ; détectée (E : V13) |
| E3 `stationFileDirs` retiré | `recordings/index.ts` | détectée (R : K-12) |
| F1 (= M34) trace du repli de l'arrêt supprimée | `recordings/service.ts` | **détectée (R : `:1432`)** (non détectée à la revue précédente) |
| F2 (= M32) purge sans les captures déjà interrompues | `recordings/service.ts` | **détectée (R : `:1456`)** (non détectée à la revue précédente) |
| G1 (= M17) compte actif au lieu de l'auteur de la politique | `connectors/service.ts` | détectée (R : test simulé et **nouveau test réel LM3-5**) |
| G2 (= M19) application hors opération de service | `connectors/service.ts` | détectée (R : test simulé seul) |

**Total : 15 mutations détectées sur 20 par les tests du chantier ; 20 sur 20 avec les essais du relecteur.**
- Les mutations qui correspondent aux demandes de la relance sont détectées par les tests du chantier : relectures (A1, B1), repli et purge (F1, F2), déclaration K-12 (E1 à E3), non-réarmement en pause (C1).
- Les cinq non détectées portent sur des gardes secondaires (LM4-2).

## Vérité du compte rendu

- **Exact [V]**
  - **LM3-1** : relecture dans la transaction de `startCapture` (même identifiant) et de `recoverCapture`. En cas d'écart : désarmement, abandon de l'écrivain ou retrait du fichier publié, trace `discarded`, refus. Tests N6 et N12. « Retrait de chaque relecture → détecté » : vrai (A1, B1, 3 fois sur 3).
  - **LM3-2** : parcours e2e ajouté et réussi. Le flux est réellement libéré (pistes `ended`, essai du relecteur).
  - **LM3-3** : le repli de l'arrêt est atteint ; N11 est repris ; « M34 et M32 → détectées » : vrai (F1, F2).
  - **LM3-4**, **LM3-6** (les cinq titres) et **LM3-7** (deux `try`) : conformes.
  - **LM3-5** : « M17 → détectée par ce test réel » : vrai (G1).
  - **K-12** : sept tables, dossier `recordings`, `recordings.*` non captées ; raisons écrites ; `capture-declarations.test.ts` réussi.
  - **`47e56f0`** : description exacte ; contrat et test mis à jour ; micro jamais réarmé en pause.
  - **Fichiers** : tous dans l'attribution de M.
  - **Compte des tests** : « 1 815 tests réussis, 7 ignorés ; e2e 71 » est cohérent. La base `09e08ea` en comptait 1 808 (`verify-mc3b.log`, 16:08Z), et 7 tests ont été ajoutés (+6 et +1). Aucun parcours e2e n'a été ajouté.
- **Inexact ou incomplet [V]**
  - « Test déterministe (retrait inscrit pendant la préparation du démarrage) » : le retrait est inscrit avant la lecture de l'accord. Le test passe par le premier contrôle et ne prouve pas la relecture ; son titre annonce aussi la trace et la publication d'un partiel, qu'il ne vérifie pas (LM4-1).
  - Trace `discarded` du démarrage, comparaison par identifiant, relecture en pause et deux `try` : écrits comme faits (vrai dans le code), mais sans test du chantier (LM4-2).
  - Contrat de `47e56f0` : « audio d'avant la pause », non garanti par le service (LM4-3).
  - Deux heures de réception postérieures à leur commit (LM4-4).
  - Fichiers modifiés et limites du produit non écrits dans le compte rendu (LM4-5).
- **Non vérifié [H]**
  - « Réussi 7 fois sur 7 » pour l'e2e LM3-2.
  - Échec de `verify` sous charge à `7ccff1c`.
  - « `npm run verify` → code 0 » à `47e56f0` sur la base `09e08ea` : non rejoué (consigne). Il est corroboré par le `verify` de la coordination sur l'assemblage des cinq branches, qui contient `bc3f627` : `exit=0`, 1 840 tests réussis, e2e 72.

## Verdict : levée

- **Constats levés** : LM3-1 (réserve R-31), LM3-2, LM3-3 et LM3-4, ainsi que LM3-5 à LM3-7 pour leur partie demandée. Les preuves :
  - relecture dans la transaction prouvée par des essais déterministes et de concurrence ;
  - mutations des relectures détectées par les tests du chantier ;
  - flux du micro réellement libéré en e2e ;
  - repli et purge testés.
- **K-12 fait** : toutes les tables des migrations `recordings.*` sont propres au poste, avec leur raison, et aucune méthode n'est captée, ce qui est prouvé par un vrai crochet de capture.
- **`47e56f0`** : justifié et testé, sans réarmement ni écriture sans accord.
- **Aucun bloquant ni aucune réserve**. Restent des mineurs à traiter à la relance suivante :
  - LM4-1 et LM4-2 : tests à resserrer ;
  - LM4-3 : fenêtre de la pause à borner ;
  - LM4-4 à LM4-6 : informations.
- Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance produit de M (`0df9335`, `47e56f0`, `bc3f627`) fusionnée sur `claude/cool-curie-c6snmd`
  par le commit qui publie cette vérification, avec K, N, L et G ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Aucune migration nouvelle. Les commits
  de la trousse (`c4f13cd`, `7ccff1c`) entrent dans le dépôt comme prototype hors produit ; leur vérification est
  publiée à part (`2026-09-29-trousse-windows-M8-levee.md`).
- **LM4-6** : fait par la coordination (commit `03501ad`) : libellés du journal pour `open_failed` et pour toutes les
  traces d'enregistrement qui s'affichaient en code brut (`started`, `paused`, `resumed`, `aborted`, `captured`,
  `captured_partial`, `recording_granted`…, type « Capture du micro »).
- **Relance suivante (mineurs)** : LM4-1 (le test déterministe inscrit le changement d'accord **après** la lecture de
  l'accord ; message « a changé », trace, micro désarmé, aucun fichier ; cas de la reprise), LM4-2 (essais V1, V1b,
  V2, V2b, V8b, V11 repris), LM4-3 (fenêtre bornée pour un morceau reçu pendant la pause, ou texte du contrat
  ajusté), LM4-4, LM4-5 (fichiers modifiés et limites dans le compte rendu). Texte de l'écran « Fournisseurs »
  (« aucun composant n'a été évalué ») à mettre à jour : une évaluation est en cours (R-34), sans annoncer de choix.
- **Décision R-35 du propriétaire** : M participe à l'ADR commune menée par K (réglage du partage et ses écrans, audio
  et transcription séparés, conservation propagée).
