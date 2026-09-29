# Vérification ciblée de levée : relance de la mission 3 du chantier M (partie produit)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** (lecture seule, worktree retiré)

La vérification a eu lieu de 15:00Z à 15:30Z environ, en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture dans ses fichiers. Écritures faites dans `.git` : un `git fetch origin` au début (références distantes seulement), puis l'ajout et le retrait du worktree jetable `$SP/lev-M` (`git worktree remove --force`, puis `git worktree prune` ; retrait vérifié). À la fin, le dépôt principal est propre, tête `c3fd00d`. Les autres worktrees présents (`lev-G`, `lev-K`, `lev-L`, `lev-N`, `rev-kit`, `wt-mc3`…) appartiennent à d'autres relecteurs ou à la coordination : ils n'ont pas été touchés. Conformément à la consigne, la trousse `tests/fixtures/recordings/stt-eval/**` n'a pas été revue.

**Têtes vérifiées**
- Branche du chantier `origin/claude/chantier-m-fournisseurs` : `363866c` au début et à la fin (`git ls-remote`).
  - 8 commits non intégrés depuis la base commune `d1f6784` : `ee2ab46`, `8e32c3f`, `e2e16f3`, `f61ac10`, `235d8b5`, `000aec8`, `5b91c5f`, `363866c`.
  - Les deux fusions (`ee2ab46`, `000aec8`) sont sans résolution manuelle (`git show --cc` vide).
  - Partie produit : `5b91c5f` (code, tests, fiche) et `363866c` (fiche). Le diff produit touche 9 fichiers : `src/backend/modules/recordings/{index,service}.ts`, `src/core/contracts/api/recordings.ts`, `src/renderer/features/recordings/{MeetingRecordingPanel,RecordingsPage}.tsx`, `tests/integration/{recordings,connectors-access,providers-access}.test.ts` et la fiche M.
- Assemblage `origin/claude/cool-curie-c6snmd` : `c3fd00d` au début et à la fin.

**Fusion à blanc**
- Relecteur : `c3fd00d` + `363866c` donne `63381cd`. Fusion automatique sans conflit, 33 fichiers.
- Coordination (`$SP/wt-mc3`, tête `e4680bc`) : `c3fd00d` + L `c48bcf0`, G `f5324f8`, M `363866c`, K `117e697`, N `9af5d95`. La fusion de M (`047a16a`) a bien pour second parent `363866c`.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git worktree add --detach $SP/lev-M c3fd00d`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | `lev-M` | fusion `63381cd`, aucun conflit |
| `git log`, `git diff c3fd00d...origin/claude/chantier-m-fournisseurs -- src tests/integration tests/unit tests/e2e docs/chantiers/M-fournisseurs.md`, `git show --cc`, `git blame --line-porcelain` de la fiche avec comparaison de chaque horodatage à l'heure de son commit (script) | dépôt principal (lecture) | 9 fichiers produit, tous attribués à M (fiche M, « Fichiers attribués ») ; aucun horodatage du 2026-09-29 n'est postérieur à son commit ; 5 horodatages du 2026-09-28 le restent (LM3-6) |
| `node scripts/controle/check-overlaps.mjs --chantier M` | `lev-M` | mode complet ; assemblage `c3fd00d` ; M `363866c`, base `d1f6784`, 8 commits ; bloquants 0, à examiner 0, informations 0 ; « **Verdict : aucun chevauchement trouvé** » |
| `npm run typecheck` | `lev-M` | `exit=0` |
| `npx vitest run` sur 21 fichiers : `tests/integration/{recordings,connectors-access,providers-access,connectors,connectors-webdav,connectors-formats,providers,providers-simulated,providers-loopback,capture-precablage,access-recordings,access-precisions-m}.test.ts` et `tests/unit/{connectors-policy,capture-declarations,migrations-frozen,media-gate,files-append,sensitive-operations,recordings,providers,connectors}.test.ts` | `lev-M` | **21 fichiers réussis ; 342 tests réussis, 1 ignoré** ; `exit=0` |
| `npx vitest run tests/integration/recordings.test.ts` | `lev-M` | **56 réussis** (47 à `d1f6784`, 9 nouveaux) |
| `npx vitest run tests/integration/zz-lev-M-essais.test.ts` (essais du relecteur : E1 à E4b, E6 à E9 et E14 rejoués ; essais neufs N1 à N12) | `lev-M` | **22 réussis** ; N6 et N12 décrivent le comportement actuel sur lequel porte LM3-1 |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/zz-lev-M.spec.ts` (2 essais e2e du relecteur) | `lev-M` | build `exit=0` ; **2 réussis** ; relevés cités aux lignes M3-M-6 et M3-M-7 et en LM3-2 |
| Mutations (`$SP/lev-M-mutations.py`) : 22 mutations du module `recordings`, chacune suivie de `recordings.test.ts` (R) puis des essais (E), et d'un `git checkout` | `lev-M` | **R : 19 détectées sur 22** ; R ou essais : 21 sur 22 ; `git status` propre après chacune |
| Mutations du point 7 (`$SP/lev-M-mut-p7.py`) contre les seuls tests « décision réelle » (`-t 'décision réelle'`) | `lev-M` | **3 détectées sur 5** (M15, M20, M21) ; `git status` propre |
| `npx vitest list --json` (collecte seule, pour recompter) | `lev-M` | 1 490 tests dans 143 fichiers : décompte non comparable à celui de `verify` (configuration différente), **non retenu** |
| Journal de la coordination `$SP/verify-mc3.log` (`npm run verify` sur l'assemblage des cinq branches, terminé à 15:07:19Z) | `wt-mc3` `e4680bc` | frontières conformes ; contrôle statique : 0 bloquant, 5 informations (CH-08, CH-33) ; vitest : 153 fichiers réussis, 1 ignoré ; **1 806 tests réussis, 7 ignorés** ; e2e : **71 réussis, 1 ignoré** (`extensions-host.spec.ts:286`), dont `recordings.spec.ts:34` et `:148`, `meetings.spec.ts:17` et `:244`, connecteurs et fournisseurs ; **`exit=0`** |
| `git worktree remove --force $SP/lev-M`, puis `git worktree prune` | dépôt principal | worktree retiré ; dépôt principal propre (`c3fd00d`) |

Les essais sont conservés dans `$SP/essais-lev-M.test.ts.txt` : essais d'intégration, suivis des essais e2e en commentaire. Ils n'ont jamais été versionnés. Relevés dans `$SP/lev-M-out/*.json`, journaux de mutations dans `$SP/lev-M-mut/`.

## État des constats de la revue précédente

| Constat | État | Preuve |
|---|---|---|
| M3-M-1 (R-31 : partiel après retrait, en pause ou interrompu) | **levé** pour les parcours séquentiels ; courses concurrentes : voir LM3-1 | [V] `recordConsent` appelle `endCapturesOf` pour un refus ou un retrait (`service.ts:898-907`, `:935`) : captures en cours, en pause ou interrompues terminées, micro désarmé, partiel retiré, trace `discarded`.<br>[V] À l'ouverture, un partiel est retiré si l'accord de départ n'est plus en vigueur (`:873-892`).<br>[V] `keepable` : « Conserver » n'est proposé que si la capture est conservable (`MeetingRecordingPanel.tsx:225-231`).<br>[V] Essais rejoués :<br>- E1 : partiel retiré dès le retrait, reprise et arrêt refusés ;<br>- E2 : après réouverture, capture `discarded`, aucun partiel, aucune trace `interrupted`, « conserver » refusé ;<br>- N1 (refus pendant une pause), N2 (deux captures de la réunion), N8 (capture interrompue puis retrait) ;<br>- N3 : une autre réunion n'est pas touchée.<br>[V] e2e : après un retrait, en cours ou en pause, `files/recordings/<réunion>` est vide aussitôt. |
| M3-M-2 (morceau écrit malgré un refus d'armement) | **levé** | [V] L'armement a lieu avant l'écriture (`service.ts:720-721`).<br>[V] E6 : après le refus `CONFLICT`, le partiel fait 100 octets (et non 150), la base indique 100 octets et 1 morceau ; renvoi écrit une seule fois, enregistrement de 150 octets.<br>[V] Mutation M28 (ancien ordre) détectée. |
| M3-M-3 (gardes R-31 et bornes non testées) | **levé** | [V] Les six mutations demandées (M2, M3b, M9, M11, M22, M24) sont détectées par `recordings.test.ts`.<br>[V] Tests ajoutés : retrait pendant une pause (E1), E2, E4, E7 (4 h, morceau vide, plus de 1 Mio), trace `interrupted`, armement d'une session précédente.<br>Restent deux trous plus fins (M32, M34) : voir LM3-3. |
| M3-M-4 (horodatages de la fiche) | **levé** | [V] Les cinq heures corrigées sont celles des commits :<br>- M-6 : 10:37Z (`10313d8`, 10:37:41Z) ;<br>- entrée des pré-câblages : 10:49Z (`e1ca0d6`, 10:49:03Z) ;<br>- M-7 : 11:01Z (`4b37c2e`, 11:01:41Z) ;<br>- entrée de la réponse M-6 : 11:42Z (`aef8c42`, 11:42:19Z) ;<br>- M-8 : 12:32Z (`8e32c3f`, 12:32:32Z).<br>[V] Nouvelle entrée « 12:57Z » : fusion `000aec8` à 12:57:04Z, LIV-20260929-1305-M tirée à 12:56:59Z (`LIVRAISONS.md:1094`).<br>[V] Aucun horodatage du 2026-09-29 n'est postérieur à son commit (script sur `git blame`).<br>Hors du constat : cinq heures du 2026-09-28 (LM3-6). |
| M3-M-5 (signature, partiel vide, repli non tracé) | **levé** (code) ; test du repli inopérant (LM3-3) | [V] (a) Signature EBML ou `OggS` contrôlée au morceau 0, sans écriture (`service.ts:713-718`) :<br>- E9 : texte refusé, 3 octets refusés, partiel à 0 octet ;<br>- Ogg contrôlé ; mutation M29 détectée.<br>[V] (b) Partiel vide : « Aucun son », non conservable (`:852-853`) ; E14 ; mutation M30 détectée.<br>[V] (c) Le repli de l'arrêt est tracé dans le code (`:814-821`). Mais le test « repli de l'arrêt tracé » passe par le premier contrôle (essai N10 : note « retiré avant l'arrêt ») et la mutation M34 n'est pas détectée. |
| M3-M-6 (arrêt depuis la pause) | **levé** | [V] `requestData()`, puis attente de la livraison, puis `pause()` (`MeetingRecordingPanel.tsx:113-128`).<br>[V] Essai e2e « arrêt depuis la pause » :<br>- en pause : 50 239 octets et 4 morceaux, inchangés 1,5 s plus tard ;<br>- après « Arrêter et conserver » : `finished`, 50 239 octets ;<br>- **aucune alerte**, là où la revue précédente relevait « Cette capture n'est pas en cours… ».<br>[H] Course résiduelle possible : si une livraison périodique précède immédiatement celle de `requestData()`, la seconde peut arriver après la pause. Non reproduite. |
| M3-M-7 (textes périmés, bornes non affichées, commentaire déplacé) | **levé** | [V] `RecordingsPage.tsx:5` et `:433-434` corrigés.<br>[V] Le commentaire du hachage est placé au-dessus de `tokenHash`.<br>[V] e2e : le panneau affiche « au plus 500 Mo et 4 h par capture » pendant la capture. |
| M3-M-9 (21 504 combinaisons) | **levé** | [V] « 16 128 » dans la fiche (ligne 1259) ; « 21 504 » n'apparaît plus que comme mention du chiffre corrigé. |
| M3-M-11 (test réel du point 7 avec la décision de K) | **fait** | [V] Deux tests sans autorisation simulée : `connectors-access.test.ts` (analyse refusée ligne par ligne pour « Cap », rien écrit ; « Lou » applique) et `providers-access.test.ts` (« Noé » refusé et signalé ; « Pia » obtient des propositions). L'autorisation vient de `access/index.ts:22`.<br>[V] Réussis sur la fusion à blanc et sur l'assemblage des cinq branches (K relancé, `117e697`, fusionné après M).<br>Portée : voir LM3-5. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LM3-1 | réserve | **R-31 : courses entre un retrait et les opérations de capture.** `stopCapture` (`service.ts:810`) et `importAudio` (`:968-971`, M2-M-2) relisent l'accord dans leur transaction ; `recoverCapture` et `startCapture` ne le font pas.<br>[V] **Essai N12** : « conserver » une capture interrompue, lancé en même temps qu'un retrait :<br>- résultat : `recovered`, **1 enregistrement** et le fichier `.webm` conservé, alors que le journal place `recording_withdrawn` **avant** `captured_partial` ;<br>- cause : l'accord est relu à `:851`, puis `await publishPartialFile` (hachage du fichier : fenêtre d'autant plus longue que le partiel est gros), puis transaction sans relecture (`:856-859`) ;<br>- conséquence : **audio gardé alors que le retrait est enregistré**.<br>[V] **Essai N6** : démarrage lancé en même temps qu'un retrait :<br>- après le retrait, capture `active`, **micro armé** (`allows` vrai), partiel créé, `recordingConsent` nul ; le journal place `started` **après** `recording_withdrawn` ;<br>- cause : l'accord est lu à `:661`, puis `await createAppendWriter`, armement et insertion sans relecture ; `endCapturesOf` a déjà fait sa sélection ;<br>- suite : le premier morceau est refusé (« retiré »), plus rien sur le disque, micro désarmé (rien n'est conservé), mais le micro a été accordé à l'interface sans accord en vigueur (jusqu'à 60 s).<br>[H] Atteignable par deux appels concurrents (deux écrans, ou un clic pendant un gros hachage) ; non reproduit dans l'interface. | Relire l'accord (même identifiant) **dans la transaction** d'insertion de `startCapture` et de `recoverCapture`, comme pour `stopCapture` et `importAudio`. En cas d'écart : désarmer, abandonner l'écrivain ou retirer le fichier publié, tracer `discarded`, refuser.<br>Tests de concurrence du type N6 et N12. |
| LM3-2 | mineur | **Panneau après un retrait.** [V] Essai e2e :<br>- (a) Retrait pendant une **pause** : 1,5 s après, le panneau affiche toujours « ❚❚ Capture en pause (micro coupé) », alors que la capture est `discarded` et son partiel retiré. Le flux micro n'est pas libéré (pistes seulement désactivées). « Reprendre » donne « Cette capture n'est pas en pause. » et le panneau reste en pause, jusqu'à « Arrêter » ou « Abandonner », ou jusqu'à la sortie de l'écran.<br>- (b) Retrait pendant la **capture** : l'alerte affichée est « Cette capture n'est pas en cours : le morceau n'est pas écrit. », sans la cause. Avant la relance, le message disait « retiré ». | Dans le panneau, quand l'état rechargé montre la capture vivante terminée (`discarded`/`aborted`) ou que la reprise est refusée : libérer le flux, remettre `running` à nul, afficher la note de la capture.<br>Côté service, un morceau reçu pour une capture `discarded` pourrait rendre sa note. |
| LM3-3 | mineur | **Deux gardes sans test effectif.**<br>[V] Le test « M3-M-5 … repli de l'arrêt tracé » (`recordings.test.ts`) insère le retrait avant le premier contrôle : il suit le chemin `:796-798`, et non le repli `:814-821` (essai N10 : note « accord … retiré avant l'arrêt »). La mutation **M34** (trace du repli supprimée) n'est détectée ni par les tests ni par les essais.<br>[V] Purge à l'ouverture d'une capture **déjà « interrompue »** dont l'accord a été remplacé ensuite : aucun test. La mutation **M32** (sélection sans `'interrupted'`) n'est pas détectée par les tests ; elle l'est par l'essai N11. | Faire atteindre le repli par le test : changement d'accord pendant `writer.finish()`, par un point d'accroche de test ou un morceau assez gros. Reprendre l'essai N11. |
| LM3-4 | mineur | **Incohérences écrites.** [V] Deux points :<br>- fiche : la demande M-7 garde « Statut : en attente d'une réponse » (ligne 294), alors que le journal dit « M-7 répondue (REP-20260929-1255-M-7) » (ligne 1397) et que les questions ouvertes ne citent plus que M-8 ;<br>- en-têtes de `tests/integration/connectors-access.test.ts:4-5` et `providers-access.test.ts:4` : « Décision **simulée** … le test réel suivra l'intégration du point 4 de K », devenu inexact puisque le test réel est dans le même fichier. | Passer M-7 en « répondue » ; mettre les en-têtes à jour. |
| LM3-5 | information | **Portée des tests « décision réelle » du point 7.** [V] Ils détectent M15, M20 et M21, mais **ni M17** (compte de la politique remplacé par le compte actif) **ni M19** (application hors opération de service). En effet, le connecteur est créé avant le mode équipe et les lignes de « Cap » sont déjà refusées à l'analyse : aucun refus à l'application n'est essayé sous la décision réelle.<br>[V] Le code des connecteurs et des fournisseurs est inchangé depuis la revue précédente (aucun diff sous `src/backend/modules/{connectors,providers}`).<br>[H] M17 et M19 restent détectées par les tests simulés, comme à la revue précédente (non rejoué ici). | Facultatif : un cas réel où la permission est retirée entre l'analyse et l'application (code `FORBIDDEN`), et une politique configurée par un autre compte. |
| LM3-6 | information | **Horodatages antérieurs non corrigés (2026-09-28).** [V] `git blame` : cinq lignes restent postérieures à leur commit :<br>- ligne 255 « 13:00Z » (`55f52b6`, 11:55:54Z) ;<br>- ligne 655 « 08:25Z » (`3417022`, 08:19:39Z) ;<br>- ligne 758 « 09:50Z » (`98c46ee`, 09:49:20Z) ;<br>- ligne 817 « 13:10Z » (`0078734`, 12:00:19Z) ;<br>- ligne 910 « 12:45Z » (`f541723`, 12:34:00Z).<br>Hors du périmètre de M3-M-4, qui citait quatre heures du 2026-09-29. | Corriger d'après git à l'occasion. |
| LM3-7 | information | **Robustesse de l'ouverture et conservation des partiels.**<br>[V] `openingMedia` est une variable du module (`recordings/index.ts:21`, `:48`). Elle fonctionne parce que `createHandlers` est appelé par le constructeur de `BackendApp`, avant toute ouverture, avec une application par processus ; elle serait fragile avec deux applications dans un même processus.<br>[H] `markInterruptedCaptures` et `applyAutomaticRetention` partagent le même `try` (`index.ts:32-43`). Un échec de la purge (`rmSync` sur un fichier verrouillé sous Windows) sauterait la conservation automatique et serait tracé « Conservation automatique non appliquée ».<br>[V] Le partiel d'une capture interrompue dont l'accord est toujours en vigueur reste sans limite de durée, hors des règles de conservation (remarque de M3-M-1, non demandée). | Donner l'accès au micro par le contexte d'ouverture : contrat de la coordination, à demander. Séparer les deux `try`. Décider de la conservation des partiels : décision du responsable (R-31). |

## Mutations

Tests lancés : `tests/integration/recordings.test.ts` (R) ; essais du relecteur (E).

| Mutation | Fichier | Résultat |
|---|---|---|
| M2 accord non relu à la reprise | `recordings/service.ts` | **détectée (R)** (non détectée à la revue précédente) |
| M3 premier contrôle d'accord à l'arrêt retiré | `recordings/service.ts` | non détectée (R) ; détectée par l'essai N10 ; **quasi équivalente** (le second contrôle refuse encore, seule la note change) |
| M3b les deux contrôles à l'arrêt retirés | `recordings/service.ts` | **détectée (R)** |
| M9 durée maximale non appliquée | `recordings/service.ts` | **détectée (R)** |
| M11 partiel conservé sans accord en vigueur | `recordings/service.ts` | **détectée (R)** |
| M22 `markInterruptedCaptures` non appelée à l'ouverture | `recordings/index.ts` | **détectée (R)** |
| M22b marquage « interrompue » seul retiré | `recordings/service.ts` | détectée (R) |
| M24 armement d'une session précédente non retiré au démarrage | `recordings/service.ts` | **détectée (R)** |
| M26 retrait ou refus sans fin des captures | `recordings/service.ts` | détectée (R) |
| M27 fin des captures limitée aux captures en cours | `recordings/service.ts` | détectée (R) |
| M28 écriture avant armement (ancien ordre) | `recordings/service.ts` | détectée (R) |
| M29 signature du morceau 0 non contrôlée | `recordings/service.ts` | détectée (R) |
| M30 partiel vide conservable | `recordings/service.ts` | détectée (R) |
| M31 purge à l'ouverture supprimée | `recordings/service.ts` | détectée (R) |
| M32 purge à l'ouverture sans les captures déjà « interrompues » | `recordings/service.ts` | **non détectée (R)** ; détectée par l'essai N11 |
| M33 `keepable` toujours vrai pour une capture interrompue | `recordings/service.ts` | détectée (R) |
| M34 trace du repli de l'arrêt supprimée | `recordings/service.ts` | **non détectée** (ni R ni essais) |
| M35 accès au micro non transmis au service d'ouverture | `recordings/index.ts` | détectée (R) |
| M36 désarmement à l'ouverture retiré | `recordings/service.ts` | détectée (R) |
| M37 partiel non retiré en fin de capture sans écrivain | `recordings/service.ts` | détectée (R) |
| M38 refus sans fin des captures (retrait seul) | `recordings/service.ts` | détectée (R) |
| M39 (témoin) renvoi du dernier morceau réécrit | `recordings/service.ts` | détectée (R) |
| M15 simulation des écritures des connecteurs supprimée | `connectors/service.ts` | détectée (test réel des connecteurs) |
| M17 compte actif au lieu du compte de la politique | `connectors/service.ts` | non détectée par le test réel ([H] détectée par les tests simulés, voir LM3-5) |
| M19 application hors opération de service | `connectors/service.ts` | non détectée par le test réel ([H] détectée par les tests simulés, voir LM3-5) |
| M20 assistant hors opération de service | `providers/service.ts` | détectée (test réel des fournisseurs) |
| M21 refus d'une proposition qui annule l'ensemble | `providers/service.ts` | détectée (test réel des fournisseurs) |

**Total : module `recordings`, 19 mutations détectées sur 22 par les tests du chantier** (21 sur 22 avec les essais ; M3 quasi équivalente ; M34 non détectée). Les six mutations demandées (M2, M3b, M9, M11, M22, M24) sont **toutes détectées**. Tests réels du point 7 : 3 sur 5. `git status` était propre après chaque mutation.

## Vérité du compte rendu

- **Exact [V]**
  - **Fichiers** : les 9 fichiers annoncés correspondent au diff produit ; tous sont attribués à M, et la modification du contrat (`keepable`) porte sur le contrat de M.
  - **M3-M-1** (parcours séquentiels), **M3-M-2**, **M3-M-5** (code), **M3-M-6**, **M3-M-7** et **M3-M-9** : conformes (voir le tableau des constats).
  - **Tests ajoutés** : « 9 » dans `recordings.test.ts`, qui en compte 56.
  - **Mutations annoncées détectées** (M2, M3b, M9, M11, M22, M24, fin des captures au retrait, écriture avant armement, signature, partiel vide, purge à l'ouverture) : toutes détectées.
  - **Horodatages corrigés** ; heure de réception de LIV-20260929-1305-M cohérente avec le tir du déclencheur et la fusion `000aec8`.
  - **Point 7** : tests réels sans simulation, réussis ; l'assemblage des cinq branches donne `exit=0` (`verify-mc3.log`).
  - **Limites écrites** : micro réel et Windows non vérifiés ; pas de parcours e2e propre à M3-M-6. Exact.
- **Inexact ou incomplet [V]**
  - « Un refus ou un retrait termine aussitôt toutes les captures ouvertes » : faux en cas d'appels concurrents (LM3-1). Une capture peut démarrer, ou un partiel devenir un enregistrement, après le retrait.
  - « Le repli de `stopCapture` est tracé » : vrai dans le code, mais le test qui s'en réclame ne l'atteint pas (LM3-3).
  - Statut de M-7 contradictoire dans la fiche ; en-têtes des tests d'accès périmés (LM3-4).
  - Non écrits comme limites : panneau figé en pause après un retrait, avec le flux micro ouvert, et message sans cause (LM3-2).
- **Non vérifié [H]**
  - « `npm run verify` → code 0 ; 1 726 tests réussis ; e2e 68 » sur `5b91c5f` : le relecteur n'a pas lancé `verify` (consigne).
    - D'après le diff, `5b91c5f` ajoute 11 tests à la base `d1f6784`, qui en comptait 1 713 (`verify-mc2.log`) : 1 724 étaient attendus. L'écart de 2 n'est pas expliqué.
    - Le chiffre e2e (68) est cohérent avec la base : aucun e2e n'a été ajouté.
  - Course résiduelle possible dans la pause du panneau (M3-M-6).

## Verdict : levée sous réserves

Les constats M3-M-1 à M3-M-7 et M3-M-9 sont levés, avec preuves :
- essais E1, E2, E3, E4, E6, E7, E8, E9 et E14 rejoués avec le comportement corrigé ;
- les six mutations demandées sont détectées par les tests du chantier ;
- les corrections du panneau sont confirmées en e2e ;
- le test réel du point 7 avec la décision de K est fait ;
- typage, contrôle des chevauchements et tests ciblés réussissent ;
- l'assemblage des cinq branches passe `verify` (`exit=0`, journal de la coordination).

Il n'y a aucun bloquant : sans concurrence, rien n'est conservé après un retrait et aucune capture ne démarre sans accord.

Reste **une nouvelle réserve R-31 (LM3-1)**, à corriger à la relance suivante : en cas d'appels concurrents, `recoverCapture` peut créer un enregistrement après un retrait (audio gardé) et `startCapture` peut ouvrir une capture et armer le micro après un retrait. La cause est que l'accord n'est pas relu dans la transaction, alors qu'il l'est pour l'arrêt et pour l'import. S'y ajoutent les mineurs LM3-2 à LM3-4. Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance de M (`363866c`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec K, N, L et G ; `npm run verify` sur l'assemblage des cinq branches (K, M, N, L, G) : vitest 1 806 tests réussis, 7 ignorés ; e2e 71 réussis, 1 ignoré ; sortie 0. La trousse de mesure Windows entre dans le dépôt comme prototype (hors produit,
  jamais exécutée par `verify`) mais **n'est pas remise au propriétaire** : sa revue conclut « à corriger avant remise »
  (`revues/2026-09-29-trousse-windows-M8.md`).
- **Relance suivante de M** : LM3-1 (réserve R-31 : relire l'accord dans la transaction de `startCapture` et de
  `recoverCapture`, tests de concurrence), LM3-2 à LM3-4 (mineurs), LM3-5 et LM3-6 facultatifs, LM3-7 (séparer les deux
  `try` ; accès au micro par le contexte d'ouverture : demande de contrat à poser si M le juge utile) ; K-12 : déclarer
  les tables et le dossier `recordings` propres au poste (REP-20260929-1545-K-12) ; corrections de la trousse (TW-1 à
  TW-19).
