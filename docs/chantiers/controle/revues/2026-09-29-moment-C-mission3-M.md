# Revue du moment C : mission 3 du chantier M (points 1, 2, 4, 7 et suites)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Revue faite en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture dans ses fichiers. Écritures faites dans `.git` : ajout puis retrait du worktree jetable `$SP/rev-M` (`git worktree remove --force` puis `git worktree prune`, retrait vérifié), et un `git fetch --all --prune` en fin de revue (références distantes seulement, étape 1 de la consigne de `PROCEDURE.md`). En fin de revue, l'arbre du dépôt principal est propre (tête `28b9a00`).

**Têtes vérifiées**
- Branche du chantier `origin/claude/chantier-m-fournisseurs`
  - Au début : `aef8c42`, soit 13 commits non intégrés depuis la base commune `1637dce`, dont 2 fusions sans résolution manuelle (`git show --cc` vide). Le diff touche 30 fichiers.
  - À la fin (après le `git fetch` de 12:33Z) : `e2e16f3`. Trois commits sont arrivés depuis `aef8c42` : `ee2ab46` (fusion de `f18a215`), `8e32c3f` et `e2e16f3`. Ils concernent la trousse de mesure Windows R-34 (LIV-20260929-1205-M). Ils ne modifient que `tests/fixtures/recordings/stt-eval/**` et la fiche M, sans code produit ([V] `git diff f18a215 e2e16f3 --name-only`). **Ils sont hors du périmètre de cette revue et n'ont pas été revus.**
- Assemblage `origin/claude/cool-curie-c6snmd`
  - Base de la fusion à blanc : `f18a215`.
  - Tête `28b9a00` au début (12:13Z, contrôle des chevauchements) et à la fin (12:33Z). `28b9a00` = `f18a215` plus une ligne de documentation.

**Fusions à blanc**
- Relecteur : `f18a215` + `aef8c42` donne `6cac521`. Fusion automatique sans conflit, 30 fichiers.
- Coordination (journal `$SP/verify-mc-1215.log`, arbre `wt-mc`, tête `af58459`) : `f18a215` + L, G, M, N, K. La fusion de M (`987be37`) a pour second parent `aef8c42` ([V] `git log -1 --format=%P 987be37`).

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git worktree add --detach $SP/rev-M f18a215`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | worktree `rev-M` | fusion `6cac521`, aucun conflit |
| `git log`, `git diff f18a215...origin/claude/chantier-m-fournisseurs`, `git show --stat` de chaque commit, `git log -S` sur les horodatages de la fiche | dépôt principal (lecture) | 30 fichiers, tous dans les chemins attribués à M (fiche M, « Fichiers attribués ») ; horodatages : voir M3-M-4 |
| `node scripts/controle/check-overlaps.mjs --chantier M` | `rev-M` | bloquants 0, à examiner 0, informations 0 ; « **Verdict : aucun chevauchement trouvé** » (assemblage `28b9a00` ; M `aef8c42`, base `1637dce`, 13 commits) |
| `npx vitest run` sur 21 fichiers : `tests/integration/{recordings,connectors-access,providers-access,connectors,connectors-webdav,connectors-formats,providers,providers-simulated,providers-loopback,capture-precablage,access-recordings,access-precisions-m}.test.ts` et `tests/unit/{connectors-policy,capture-declarations,migrations-frozen,media-gate,files-append,sensitive-operations,recordings,providers,connectors}.test.ts` | `rev-M` | **21 fichiers réussis ; 329 tests réussis, 1 ignoré** |
| `npx vitest run tests/integration/essais-mc2-M.test.ts` (essais du relecteur E1 à E15) | `rev-M` | 15 réussis (les essais E1, E2, E6, E9 et E14 décrivent le comportement actuel sur lequel portent les constats) |
| Remplacement temporaire de `tests/e2e/meetings.spec.ts:53` par le texte de M-7, puis `node scripts/build.mjs` et `node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts tests/e2e/essais-mc2-M.spec.ts` | `rev-M` | build 0 ; **4 réussis** (meetings.spec.ts:17 et :242 ; essais « arrêt depuis la pause » et « retrait pendant la capture ») ; fichier restauré (`git checkout`) |
| `npx playwright test --list` | `rev-M` | 70 tests dans 47 fichiers, dont 2 essais du relecteur : 68 parcours sur la fusion M |
| `npm run typecheck` | `rev-M` | code 0 |
| `npm run lint:boundaries` | `rev-M` | code 0, « Frontières d'architecture : conformes » |
| `npm run licenses` | `rev-M` | code 0 |
| Mutations (script `$SP/mut-M.py`) : 25 mutations, chacune suivie des tests du chantier concernés puis d'un `git checkout` | `rev-M` | **17 détectées sur 25** ; `git status` propre après chacune (voir « Mutations ») |
| Mutations non détectées rejouées contre les essais du relecteur (`$SP/mut-M-essais.py`) | `rev-M` | M2, M3b, M9, M11 détectées par E1, E4, E7, E2 ; M22 non détectée |
| Journal de la coordination `$SP/verify-mc-1215.log` (`npm run verify` sur l'assemblage des cinq branches, terminé) | `wt-mc` `af58459` | frontières conformes ; contrôle statique : 0 bloquant, 5 informations (CH-08, CH-33 connus) ; vitest : 150 fichiers réussis, 1 ignoré ; **1 751 tests réussis, 7 ignorés** ; e2e : **69 réussis, 1 échoué** (`tests/e2e/meetings.spec.ts:53`, texte « aucun enregistrement audio ni transcription » absent ; le texte reçu contient le panneau « Enregistrement … Aucun accord d'enregistrement en vigueur … »), 1 ignoré ; **`exit=1`** |
| `git worktree remove --force $SP/rev-M` puis `git worktree prune` | dépôt principal | worktree retiré ; `git status` du dépôt principal propre |

Essais conservés dans `$SP/essais-mc2-M.test.ts.txt` : essais d'intégration E1 à E15, suivis de l'essai e2e en commentaire. Ils n'ont jamais été versionnés.

## Tableau des constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| M3-M-1 | réserve | **R-31 : un retrait d'accord ne purge pas une capture en pause ou interrompue.** Le retrait de l'accord n'arrête ni ne purge une capture **en pause** ou **interrompue**. L'audio capté reste sur le disque (`…​.project-os-partial`) jusqu'à une reprise ou un arrêt (capture en pause), ou jusqu'à une suppression manuelle (capture interrompue), sans limite de durée.<br>[V] `recordConsent` (`recordings/service.ts:866-886`) ne touche pas `recording_captures`, et `markInterruptedCaptures` (`service.ts:848-858`) ne relit pas l'accord.<br>[V] Essai E1 : pause, puis retrait → le partiel est toujours présent ; il n'est retiré qu'à la reprise.<br>[V] Essai E2 : pause, retrait, fermeture, réouverture → capture « interrompue », 400 octets toujours sur le disque ; « conserver » est refusé (le bouton « Conserver la partie enregistrée » reste proposé dans le panneau) ; seul « Supprimer » retire le fichier.<br>La règle annoncée par M (« retiré → capture arrêtée, rien conservé ») ne vaut donc qu'à l'action suivante. Les parties non gérées par une règle de conservation (partiels) échappent aussi à la conservation automatique. | À l'enregistrement d'un retrait ou d'un refus : terminer les captures ouvertes de la réunion (micro désarmé, partiel retiré, trace `discarded`).<br>À l'ouverture de l'espace : retirer les partiels des captures interrompues dont l'accord de départ n'est plus en vigueur (trace).<br>Ne pas proposer « Conserver » dans ce cas.<br>Tests correspondants. |
| M3-M-2 | réserve | **Intégrité des morceaux : un morceau refusé peut avoir été écrit.** `appendCapture` écrit le morceau (`service.ts:706`) **avant** de réarmer le micro (`:707`) et de mettre la base à jour (`:708`). Si le réarmement échoue, l'appel est refusé alors que le morceau est déjà écrit, mais non compté (`last_seq` et `bytes` inchangés). C'est le cas du `CONFLICT` « Une autre capture utilise déjà le micro », après l'expiration des 60 s d'armement. Un renvoi du même `seq` est alors accepté et **écrit une seconde fois**.<br>[V] Essai E6 : la base donne 100 octets et 1 morceau, le fichier partiel en contient 150 ; après le renvoi, l'enregistrement fait 200 octets (morceau de 50 octets en double). Le contrat promet pourtant « renvoi ignoré ». | Armer (ou vérifier l'armement) **avant** d'écrire.<br>Ne rendre un refus qu'avant toute écriture, ou compter le morceau écrit.<br>Test du refus d'armement. |
| M3-M-3 | réserve | **Tests : plusieurs gardes R-31 et bornes ne sont pas couverts** (critère de mission « rien d'enregistré ni d'envoyé sans accord (tests) »). Mutations non détectées par les tests du chantier :<br>- relecture de l'accord à la reprise (M2) ;<br>- les deux relectures à l'arrêt (M3b : publication refusée, mais aucun test) ;<br>- durée maximale de 4 h (M9) ;<br>- reprise d'un partiel sans accord en vigueur (M11) ;<br>- marquage « interrompue » à l'ouverture (M22) ;<br>- retrait de l'armement laissé par une session précédente (M24).<br>Aucun test ne couvre le retrait pendant une pause, le retrait avant l'arrêt, ni la taille d'un morceau (vide ou > 1 Mio). | Reprendre les essais E1, E2, E4, E7 (et E14 selon la correction de M3-M-5) dans `tests/integration/recordings.test.ts` ; ils détectent M2, M11, M3b et M9. Ajouter un test de la trace `interrupted` et de l'armement laissé par une session précédente. |
| M3-M-4 | réserve | **Horodatages faux dans la fiche.** Quatre horodatages sont postérieurs au commit qui les introduit ([V] `git log -S`) :<br>- M-6 « Posée … 2026-09-29T11:30Z » est introduit par `10313d8` (10:37:41Z) ; sa réponse REP-20260929-1050-M-6 est committée à 10:50:06Z (`9efd5d0`) ;<br>- l'entrée « 2026-09-29T11:45Z — pré-câblages P3-3 et P3-2 reçus » est introduite par `e1ca0d6` (10:49:03Z), alors que LIV-0850-M a été tirée à 08:45:51Z, LIV-1031-M à 10:31:28Z, et que la fusion `3bc2a84` date de 10:44:03Z ;<br>- M-7 « 2026-09-29T13:30Z » est introduite par `4b37c2e` (11:01:41Z) ;<br>- l'entrée « 2026-09-29T13:45Z — réponse M-6 » est introduite par `aef8c42` (11:42:19Z), alors que LIV-1135-M a été tirée à 11:34:13Z.<br>13:30Z et 13:45Z sont même postérieurs à l'heure de cette revue (12:12Z–12:33Z). | Corriger ces horodatages d'après les dates git et les preuves de `LIVRAISONS.md`. |
| M3-M-5 | mineur | **Cohérence des fins de capture.** [V] Trois écarts :<br>- (a) le contenu d'une capture n'est pas contrôlé : l'essai E9 montre qu'une capture « audio/webm » sans en-tête EBML devient un enregistrement, alors que l'import contrôle la signature (M2-M-7) ;<br>- (b) la reprise « conserver » d'une capture interrompue sans aucun morceau crée un enregistrement de **0 octet** (essai E14), alors que l'arrêt normal le refuse (« Aucun son », essai E8) ;<br>- (c) le chemin de repli de `stopCapture` (`service.ts:800-804`, accord retiré pendant la publication) passe la capture en `discarded` **sans événement d'historique**. | Contrôler la signature (EBML ou `OggS`) au morceau 0 ; refuser de conserver un partiel vide ; tracer le repli. |
| M3-M-6 | mineur | **Arrêt depuis la pause : alerte trompeuse et fin d'audio perdue.** [V] Essai e2e « arrêt depuis la pause » : capture en pause (40 564 octets, 3 morceaux), puis « Arrêter et conserver » → capture `finished` avec 40 564 octets, et une alerte « Cette capture n'est pas en cours : le morceau n'est pas écrit. » reste affichée. Les dernières données de l'enregistreur, captées avant la pause et livrées à l'arrêt, sont refusées et perdues (jusqu'à environ 1 s). | `recorder.requestData()` avant `pause()`, puis attendre la chaîne d'envoi ; ou ignorer silencieusement une livraison après la pause. |
| M3-M-7 | mineur | **Textes périmés ou inexacts.** [V] Quatre points :<br>- `RecordingsPage.tsx:432`, texte visible : « Pas de capture dans cette version » (devenu faux) ; en-tête du même fichier, ligne 5 : « Pas de capture du micro dans ce lot » ;<br>- les bornes de 500 Mo et de 4 h ne sont **pas affichées** par le panneau (`CaptureStarted.limits` n'est pas utilisé), contrairement au compte rendu (« affichées ») et au commentaire du contrat ;<br>- le commentaire du hachage de jeton (`service.ts:130-133`) est détaché de `tokenHash` (ligne 159) et placé au-dessus de `CAPTURE_ARM_MS`. | Corriger les textes ; afficher les bornes ou retirer « affichées ». |
| M3-M-8 | mineur | **Binaires versionnés dans le prototype de mesure.** [V] Deux fichiers `tests/fixtures/recordings/stt-eval/__pycache__/*.pyc` (21 ko) sont versionnés jusqu'à `aef8c42`. Ils contiennent un chemin absolu (`/home/user/project-os-desktop/…/run_model.py`) et contredisent le README et la fiche (« aucun … binaire n'est versionné »). `.gitignore` (fichier de la coordination) n'exclut pas `__pycache__`. [V] Le commit `8e32c3f` (postérieur à la tête revue) les retire et ajoute `stt-eval/.gitignore`, mais n'a pas été revu. | À vérifier à la revue de `8e32c3f`. Coordination : `__pycache__/` et `*.pyc` dans `.gitignore`. |
| M3-M-9 | mineur | **Nombre de combinaisons inexact.** Le compte rendu du point 5 annonce un test d'équivalence sur « 21 504 combinaisons ». Le test vérifie `n === 7*2*2*2*2*2*2*9*2*2`, soit **16 128** ([V] calcul par `node -e`). | Corriger le chiffre. |
| M3-M-10 | information | **M-7 est exacte.** [V] Seul échec e2e de l'assemblage des cinq branches : `meetings.spec.ts:53` (journal de la coordination). [V] Avec le texte proposé par M-7 (`r1.locator('[data-recording-panel]')` et « Aucun accord d'enregistrement en vigueur »), `meetings.spec.ts` réussit entièrement sur la fusion M (2 sur 2). Le fichier appartient à la coordination ; M ne l'a pas modifié. | Appliquer M-7 (1) à l'intégration. |
| M3-M-11 | information | **Méthodes neuves sous la règle d'accès par défaut de K.** Les méthodes neuves (`setAutoRetention`, captures) relèvent de la règle par défaut : permission explicite exigée, jamais permises par défaut en mode équipe. [V] Essai E15 : `setAutoRetention` est refusée (`FORBIDDEN`) à un compte ayant l'écriture sur l'espace sans administration ; aucun élargissement n'est donc possible en attendant K. Restent ouverts :<br>- les précisions M-6 (1) et M-7 (2), chez K ;<br>- le test réel du point 7 avec la décision de K, après le point 4 de K (A3L-9). | Suivi par la coordination (K). |
| M3-M-12 | information | **Point 7 conforme à P31-15 et D3-3.** [V] Code :<br>- simulation dans `runServiceOperation`, avec un point de reprise par ligne (`connectors/service.ts:1348-1378`) ;<br>- `FORBIDDEN` gardé (`:1276`) ;<br>- `configuredById` stocké et politique sans compte refusée (`:418`, `:462`) ;<br>- propositions de l'assistant au nom du compte qui le lance, refus limité à sa proposition (`providers/service.ts:774-799`) ;<br>- aucun `writeAuthorizer` ni `outsideOperation` dans le code de M.<br>[V] D-08 : aucune décision de proposition côté serveur (`proposals.accept` et `reject` seulement sur un clic dans l'interface).<br>[V] Essai E13 : la simulation ne laisse ni objet ni événement.<br>Mutations M15 à M21 détectées.<br>[H] Coût : depuis `aef8c42`, chaque analyse simule toutes les écritures (double écriture, puis annulation). | Aucune. |
| M3-M-13 | information | **Point 4 (conservation automatique) conforme.** [V] Désactivée par défaut ; activation refusée sans règle, sans aperçu ou avec une empreinte périmée (essai E12) ; appliquée et tracée (`applied_auto`) ; désactivée quand la règle change. Mutations M12, M13b et M14 détectées. M13 est une mutation équivalente (plantage rattrapé : rien n'est supprimé et `auto_failed` est tracé). | Aucune. |
| M3-M-14 | information | **Attribution et migrations.** [V] Les 30 fichiers sont tous dans les attributions de M ; aucun fichier de la coordination ou d'un autre chantier n'est modifié ; le contrôle des chevauchements ne signale rien.<br>[V] La migration `recordings.0001` est inchangée et `recordings.0002_captures` est nouvelle (`migrations-frozen.test.ts` réussi).<br>[V] N réutilise la constante commune D3-4 (réutilisation légitime) ; aucune seconde implémentation de la capture ni des panneaux de réunion n'a été trouvée dans K, L, N ou G. | Aucune. |

## Mutations

Tests lancés : `recordings.test.ts` (R) ; `connectors-access`, `connectors` (intégration) et `connectors-policy` (unitaire) (C) ; `providers-access`, `providers` et `recordings` (P).

| Mutation | Fichier | Résultat |
|---|---|---|
| M1 accord non relu à chaque morceau (`:699`) | `recordings/service.ts` | détectée (R) |
| M2 accord non relu à la reprise (`:730`) | `recordings/service.ts` | **non détectée** (détectée par l'essai E1) |
| M3 premier contrôle d'accord à l'arrêt retiré (`:782`) | `recordings/service.ts` | **non détectée** ; partiellement équivalente (le second contrôle refuse encore) |
| M3b les deux contrôles d'accord à l'arrêt retirés (`:782`, `:796`) | `recordings/service.ts` | **non détectée** (détectée par l'essai E4) |
| M4 micro non désarmé à la pause | `recordings/service.ts` | détectée (R) |
| M5 micro non désarmé à l'arrêt | `recordings/service.ts` | détectée (R) |
| M6 micro non désarmé au refus ou à l'abandon | `recordings/service.ts` | détectée (R) |
| M7 trou dans les morceaux accepté | `recordings/service.ts` | détectée (R) |
| M8 renvoi non ignoré | `recordings/service.ts` | détectée (R) |
| M9 durée maximale non appliquée | `recordings/service.ts` | **non détectée** (détectée par l'essai E7) |
| M10 partiel gardé à l'abandon ou au refus | `recordings/service.ts` | détectée (R) |
| M11 partiel conservé sans accord en vigueur (`:833`) | `recordings/service.ts` | **non détectée** (détectée par l'essai E2) |
| M12 activation automatique sans aperçu | `recordings/service.ts` | détectée (R) |
| M13 application automatique sans activation | `recordings/service.ts` | non détectée ; **mutation équivalente** (plantage rattrapé, rien supprimé) |
| M13b même mutation, sans plantage | `recordings/service.ts` | détectée (R) |
| M14 changer la règle ne désactive pas l'automatique | `recordings/service.ts` | détectée (R) |
| M22 captures non marquées « interrompues » à l'ouverture | `recordings/index.ts` | **non détectée** (ni par les essais) |
| M24 armement d'une session précédente non retiré | `recordings/service.ts` | **non détectée** |
| M15 simulation des écritures des connecteurs supprimée | `connectors/service.ts` | détectée (C) |
| M16 `FORBIDDEN` changé en `CONFLICT` | `connectors/service.ts` | détectée (C) |
| M17 compte actif au lieu du compte de la politique | `connectors/service.ts` | détectée (C) |
| M18 politique sans compte appliquée quand même | `connectors/service.ts` | détectée (C) |
| M19 application hors opération de service | `connectors/service.ts` | détectée (C) |
| M20 assistant hors opération de service | `providers/service.ts` | détectée (P) |
| M21 refus d'une proposition qui annule l'ensemble | `providers/service.ts` | détectée (P) |

**Total : 17 mutations détectées sur 25** (17 sur 24 sans la mutation équivalente M13). `git status` était propre après chaque mutation. Sur le point 7, les cinq mutations annoncées par M (M15, M16, M17, M19, M20) sont détectées. Les mutations annoncées pour le point 6 (repère « accordé », SHA-256 à la remise, message et empreinte des parties) n'ont pas été rejouées.

## Vérité du compte rendu

- **Exact [V]**
  - **Fichiers et migration** : fichiers annoncés conformes au diff ; migration neuve, 0001 figée.
  - **Capture** :
    - armement par capture (60 s renouvelées), désarmement à la pause, à l'arrêt, à l'abandon et au refus ; une seule capture armée (test et essai E10) ;
    - ordre des morceaux (renvoi ignoré, trou refusé) et publication sans remplacement ;
    - interruption, reprise et suppression ;
    - vérifications sur `MicrophoneGate.allows`.
  - **e2e et panneaux** :
    - e2e de capture réussi sur l'assemblage (`recordings.spec.ts:148`, journal de la coordination) ;
    - panneau des propositions déclaré par `providers` avec `ProposalCard` ;
    - seul échec e2e `meetings.spec.ts:53`, et texte M-7 exact (M3-M-10).
  - **Compte des parcours** : 68 parcours sur la fusion M, cohérent avec « 66 réussis, 1 échoué » plus un parcours ignoré ; aucun e2e n'a changé entre `1637dce` et `f18a215`.
  - **Point 7** : conforme (M3-M-12).
  - **`npm run licenses`** : code 0, sans dépendance ajoutée.
  - **Limites écrites** (constatées dans le code) : périphérique ouvert pendant la pause ; armement expirant à 60 s ; micro libéré en quittant l'écran ; panneau des propositions sans e2e ; micro réel, Windows et décision réelle de K non vérifiés.
- **Inexact [V]**
  - « Retiré → capture arrêtée, rien conservé » : faux tant que la capture reste en pause ou interrompue (M3-M-1).
  - Bornes « affichées » : elles ne le sont pas (M3-M-7).
  - « 21 504 combinaisons » : le test en compte 16 128 (M3-M-9).
  - « Aucun … binaire versionné » : deux `.pyc` versionnés jusqu'à `aef8c42` (M3-M-8).
  - Quatre horodatages de la fiche postérieurs à leurs commits (M3-M-4).
- **Non écrit comme limite** : défaut d'intégrité après un refus d'armement (M3-M-2) ; perte à l'arrêt depuis la pause (M3-M-6) ; contenu non contrôlé et partiel vide conservable (M3-M-5).
- **Non vérifié [H]**
  - Nombres de tests annoncés par M (1 491, 1 571 et 1 656), faute de `npm run verify` complet par le relecteur (consigne). Le journal de la coordination sur l'assemblage des cinq branches donne 1 751 tests réussis.
  - Mutations du point 6.
  - Commits postérieurs à `aef8c42` (trousse Windows R-34).

## Verdict : intégrable sous réserves

Aucun bloquant : aucune capture ne démarre sans accord en vigueur, un retrait pendant une capture active arrête tout sans rien garder (e2e et intégration), le point 7 et la conservation automatique sont conformes, et les tests ciblés, le typage, les frontières et les licences passent. L'intégration suppose que la coordination applique M-7 (1) à `tests/e2e/meetings.spec.ts:53`, ce qui a été vérifié. Les réserves M3-M-1 à M3-M-4 (purge des partiels après retrait, intégrité des morceaux, tests des gardes R-31 et bornes, horodatages) sont à corriger à la relance suivante.

## Suites données par la coordination (2026-09-29)

- **Intégration** : mission 3 de M jusqu'à `aef8c42` (tête revue) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette revue, avec K, L et G revus au même moment C, après `npm run verify` complet sur cet assemblage (sans
  N) : vitest 1 713 tests réussis, 7 ignorés ; e2e 68 réussis, 1 ignoré ; sortie 0. Les commits postérieurs
  (`ee2ab46`, `8e32c3f`, `e2e16f3` : trousse de mesure Windows R-34) ne sont **pas** intégrés : ils seront revus avec
  la demande M-8.
- **Demande M-7** : (1) **fait** par la coordination : `tests/e2e/meetings.spec.ts` vérifie le panneau
  « Enregistrement » sans accord (« Aucun accord d'enregistrement en vigueur », bouton « Démarrer l'enregistrement »
  inactif) ; commentaire du contrat `meetings` mis à jour (le module n'enregistre ni ne transcrit : module `recordings`) ;
  (2) précisions d'accès des méthodes de capture **transmises à K** avec M-6 (1) ; (3) rien à déclarer : un paramètre
  en octets (`chunk`) donne d'office la raison `binary` au dispatcher, paramètres jamais transmis.
- **M3-M-8** : `.gitignore` de la coordination complété (`__pycache__/`, `*.pyc`) ; le retrait des fichiers par
  `8e32c3f` sera vérifié à la revue de la trousse.
- **Relance de la mission 3** : M3-M-1 (réserve prioritaire, R-31 : un retrait ou un refus termine les captures ouvertes
  de la réunion, micro désarmé, partiel retiré, trace ; à l'ouverture, partiels des captures interrompues retirés si
  l'accord de départ n'est plus en vigueur ; « Conserver » non proposé), M3-M-2 (armer avant d'écrire), M3-M-3 (tests
  des gardes R-31 et des bornes), M3-M-4 (horodatages de la fiche d'après git et `LIVRAISONS.md`), M3-M-5 à M3-M-7,
  M3-M-9 (mineurs).
- **M3-M-11** : précisions d'accès chez K (M-6 (1), M-7 (2)) ; test réel du point 7 avec la décision de K : décision de
  K intégrée par cette même intégration (tranche 1 de K), test à faire par M dans sa relance.
