# Vérification ciblée de levée : chantier K, relance LIV-20261004-0930-K (tests et noms : MC51-C-1, MC51-K-3, relecteur C)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-04, de 09:47Z à 10:05Z environ.
- Têtes vérifiées : K `f1d5e56` (compte rendu, 09:40:38Z), avec `1d149e2` (accusé, 09:26:31Z) et `21e6f7a` (corrections MC51, 09:28:40Z). La fusion d'essai est une simple avance (K contient `4f263b0`). Fichiers lus : `src/backend/content-store/store.ts` (diff `21e6f7a`, constructeur, `segmentsOf`, `has`, `pathOf`, `cleanTemporaries`, `requireTrustedAncestry`), `src/backend/modules/sync/station.ts` (`narrow`), `src/backend/workspace/layout.ts` (`resolvedFilesSegment`), les deux fichiers de test de K, la fiche `docs/chantiers/K-collaboration.md` (journal 09:26Z et 09:40Z, script `mut-mc51.py`), `src/backend/modules/types.ts` (`FilesPort.has`) et `docs/CONTRACTS.md` §9.
- Périmètre : tests et noms. La sécurité du magasin (MC51-K-1, K-2, K-4, K-6 à K-8 sur le fond) revient à l'autre relecteur.
- Méthode :
  - Worktree jetable `$SP/rv52-c`, détaché sur `f1d5e56`. `HOME` et `XDG_*` vers `$SP/gen/mc52/home-c2`, `TMPDIR=$SP/gen/mc52/tmp`, `npm_config_cache=$SP/gen/mc36/npm-cache`.
  - Essais lancés en uid 0. Pour le mode « non root » : `unshare --user --map-user=1000 --map-group=1000`, soit uid 1000 sans aucune capacité (`CapEff 0`), les fichiers de l'essai étant vus comme les siens.
  - « TMPDIR court » : `/proc/self/cwd/essais-tmp`, chemin absolu de 45 octets qui reste dans le worktree. Il sert seulement là où le chemin du socket de K-8 dépasse la limite (MC52-C-2).
  - Copie intégrale (sorties et sources) dans `$SP/gen/mc52/essais-c.txt`. Dépôt principal non modifié.

## Commandes et résultats exacts

| N° | Commande | Résultat |
|---|---|---|
| T1 | `npx vitest run --no-cache tests/integration/sync*.test.ts tests/unit/contrat-c5.test.ts tests/unit/archive-paths.test.ts` (TMPDIR imposé, 09:50:35Z) | **19 fichiers (18 réussis, 1 en échec), 265 tests : 264 réussis, 1 en échec**. Le test en échec est `sync-magasin-espace` « MC51-K-6, K-8, C-1 » : `stage(socket)` rend `NOT_FOUND « Fichier introuvable : "prise" »` au lieu de `VALIDATION` (MC52-C-2) |
| T1-seul | Même fichier seul, TMPDIR imposé (10:01:48Z) | Même échec (16/17), reproductible. Chemin du socket : **133 octets**, au-delà de la limite de `sun_path` (107) |
| T1c | `sync-magasin-espace` seul, TMPDIR court (09:53:17Z) | **17/17 réussis** |
| Sonde | `net.Server.listen` sur un chemin de 133 octets (node v22.22.2) | `listen` réussit, mais rien n'existe au chemin complet (chemin tronqué par le système) ; `open` : `ENOENT` |
| T3 | `sync-magasin-espace` et `sync-historique-poste`, **non root**, TMPDIR court (09:55:43Z) | **2 fichiers, 25/25 réussis** (17 + 8) |
| M | `python3 essais-c-mut.py` : 8 mutations du relecteur, chacune lancée en root puis en non root (09:56:18Z → 09:57:55Z) | **7 détectées sur 8** dans les deux modes (voir « Mutations ») ; `git status` des fichiers suivis vide après restauration |
| M-K1 | Mutation « MC51-K-1 lien d'un autre compte admis » du script de K, en root puis en non root (09:59:28Z → 09:59:41Z) | root : **détectée** ; non root : **NON détectée** (17/17 réussis) |
| MK | `python3 essais-c-kmut.py` : les 11 mutations du script de K, motifs extraits de la fiche, en root (10:00:37Z → 10:01:36Z) | **11/11 détectées** ; `git status` vide après |
| E1 | Essai : `files/.contents` est un lien vers un magasin extérieur qui contient le contenu | Sans mutation : `has`, `pathOf`, `materialize`, `stage` et `cleanTemporaries` refusent (`VALIDATION « … est un lien »`). **Sous la mutation K-M3** : `has` rend **`true`**, les quatre autres refusent |
| E2 | Essai : déclaration `ENREGISTRE` + U+0301 + `S`, `materialize` face au retrait étroit | Les 5 formes `enregistrés`, `Enregistrés` et `ENREGISTRÉS`, en NFC comme en NFD, sont **refusées par le magasin et retirées**. `ｅｎｒｅｇｉｓｔｒéｓ` est refusé et gardé. `enregistrés` + U+FE0F et `enregistrés.` sont refusés (non portables) et gardés. `enregistrements` est accepté et gardé. Aucun nom n'est à la fois accepté et retiré |
| E5 | Parcours réel : `recordings.importAudio` (le module écrit `files/recordings/<réunion>/`), 12 dossiers de l'utilisateur, `backup.create`, `openPointWorkspace`, puis `sync.register` et `sync.join` d'un second poste | État initial du point : les **8 dossiers gardés** attendus (`ｒｅｃｏｒｄｉｎｇｓ`, `ℝecordings`, `rec` U+00AD `ordings`, `recordings` U+FE0F, ` recordings`, `RECORDİNGS`, `recordings-2024`, `Enregistrements`). Absents : `recordings` (dossier du module), `Recordings`, `RECORDINGS`, `recordingſ`, `recordıngs`. Le poste qui rejoint a les mêmes dossiers, contenus lisibles. L'origine est intacte |
| E6 | `isSafeFileRefName(displayName(n))` sur 100 000 noms aléatoires (graine 20261052, alphabet de MC51-C étendu à `ſ`, `ı`, U+212A et aux ligatures U+FB00 à U+FB06) | Non sûrs : **0** ; longueur hors de 1 à 255 : 0 ; refusés par `fileRefSchema` : 0 ; non idempotents : 0 |
| E2E | `node scripts/build.mjs` (exit 0), puis `env -u TMPDIR node scripts/run-e2e.mjs tests/e2e/sync-move-leave.spec.ts`. Le dossier temporaire par défaut est gardé parce que le chemin du socket est trop long sous `$SP`, comme en MC50 et MC51 | **1 réussi** (15,4 s), exit 0 |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| 1. MC51-C-1 : déclaration en majuscules et NFD dans les tests de `station.ts` et du magasin | **fait** | [V] `sync-historique-poste.test.ts:216` : `temoin(['ENREGISTRÉS'])` ; `ENREGISTRÉS`, `Enregistrés` et `Enregistrés` sont retirés ; `enregistrés.` et la forme pleine chasse sont gardés.<br>[V] `sync-magasin-espace.test.ts:710-715` : magasin déclaré `ENREGISTRÉS`, et `materialize('files/enregistrés/x.txt')` est refusé (« dossier propre au poste »).<br>[V] Les mutations sont détectées en root comme en non root : C-M1 (magasin, `d.toLowerCase()`), C-M2 (`station.ts`, `d.toLowerCase()`) et C-M2b (`station.ts`, sans `normalize('NFC')`).<br>[V] C-M2c (déclaration sans repli par les majuscules) n'est pas détectée. Elle est équivalente pour toute déclaration sans `ſ`, `ı`, U+212A ni ligature (MC52-C-4).<br>[V] E2 : les formes refusées par le magasin et celles retirées coïncident ; rien n'est accepté et retiré à la fois.<br>Nuance : l'assertion du magasin vient après l'étape du socket dans le même `it`. Elle n'est donc pas exercée quand cette étape échoue (MC52-C-2) |
| 2. MC51-K-3 : un test qui échoue sous les mutations M1, M2, M3 et M6 de la revue MC51-K | **en partie (3 sur 4)** | [V] K-M1 (chaîne du chemin donné retirée) : détectée, 2 tests en échec. K-M2 (chaîne du chemin réel retirée) et K-M6 (nettoyage sans contrôle des dossiers sûrs) : détectées. Ces trois résultats valent en root comme en non root. Le code a été réécrit, donc les motifs de MC51-K ont été adaptés, à l'identique de ceux de K.<br>[V] **K-M3 n'est pas détectée** (17/17, root et non root). Cette mutation est celle de MC51-K à la lettre : dans `has`, `requireRoot(false)` devient `requireRealDir(files)`, si bien que seul `files/` est contrôlé contre les liens. E1 montre qu'elle fait rendre `true` à `has` pour un `files/.contents` lien vers un magasin extérieur, ce que le contrat refuse (`types.ts:390-393`, `CONTRACTS.md` §9 : « `stage`, `materialize`, `has` et `pathOf` le refusent »).<br>Le « M3 » de K est une autre mutation : retrait du contrôle des dossiers sûrs ajouté à `has` pour K-2. Elle est bien détectée, mais ce n'est pas le garde-fou signalé. MC52-C-1 |
| 3. Tests nouveaux hors root | **réussis ; un cas couvert seulement en root** | [V] En non root (T3) : 25/25 réussis.<br>[V] Les cas « autre propriétaire » sont sautés **sans le dire** (aucun `skip` au rapport ; le test réussit avec moins d'assertions) :<br>- `sync-magasin-espace.test.ts:344` (`files/` d'un autre compte, MC49-K-2) ;<br>- `:455` (sous-dossier d'un autre compte, MC50-K-2) ;<br>- `:656` (**K-1** : lien de l'uid 4321 dans un dossier collant, puis rendu à root).<br>[V] M-K1 : la mutation de K-1 est détectée en root, **non détectée en non root**. Aucun autre test ne couvre ce cas (recherche `getuid` et `lchown` dans `tests/`).<br>[V] Les autres garde-fous MC51 tournent et détectent leurs mutations hors root : M1, M2, M6, K-2, K-4 (777, sans changement de propriétaire), C-1.<br>La vérification de la coordination tourne en root ici : le cas K-1 y est couvert. La fiche écrit la limite (« essais … en root »). MC52-C-3 |
| 4. Régression des noms | **aucune** | [V] E5 : dossiers de l'utilisateur gardés, `recordings` du module et ses variantes de casse retirés, jusqu'au poste qui rejoint ; résultat identique à MC51-C E2.<br>[V] E6 : 100 000 noms, 0 nom affiché non sûr.<br>[V] `21e6f7a` ne touche ni `displayName`, ni `segmentsOf`, ni les déclarations (`store.ts:262` inchangé), ni `station.ts` |
| 5. Tests ciblés et e2e | **réussis, sauf un test qui dépend de la longueur de TMPDIR** | [V] T1 : 264/265 avec le TMPDIR imposé ; le seul échec est le socket (MC52-C-2). [V] T1c : 17/17 avec un TMPDIR court. [V] E2E `sync-move-leave` : 1/1 |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC52-C-1 | mineur (test) | MC51-K-3 n'est fait qu'en partie. Le garde-fou « `has` refuse un `files/.contents` lien » (MC50-BR-1, écrit au contrat) n'a toujours aucun test. [V] K-M3 n'est pas détectée (17/17 en root et en non root) ; sous mutation, E1 donne `has` = `true` pour un contenu rangé hors de l'espace. [V] Seuls `stage` (`:267`) et `cleanTemporaries` (`:433`) sont essayés sur un magasin lien. Le « M3 » du compte rendu de K vise le contrôle des dossiers sûrs de `has` (K-2), pas ce garde-fou. Le code est conforme (E1 sans mutation : refus) | Dans `sync-magasin-espace.test.ts:267` (ou `:433`), ajouter `expect(() => store.has(ref)).toThrow(/lien/)` et la même ligne pour `pathOf` sur l'espace dont `files/.contents` est un lien |
| MC52-C-2 | mineur (test fragile selon l'environnement) | Le test K-8 (socket) échoue quand le chemin du dossier temporaire est long. [V] Sous `TMPDIR=$SP/gen/mc52/tmp`, imposé aux relecteurs, le chemin du socket fait 133 octets (limite de `sun_path` : 107). `listen` réussit sur un chemin tronqué, puis `stage` reçoit `ENOENT` et rend `NOT_FOUND` : T1 donne 264/265, reproductible seul. Avec un TMPDIR court : 17/17. L'assertion C-1 du magasin, placée après dans le même `it`, n'est alors pas exercée. [V] La vérification de la coordination (`coord-checks.sh`, TMPDIR par défaut) réussit. [H] Un `npm run verify` lancé avec un TMPDIR redirigé aussi long échouerait sur ce test. Rien n'indique un défaut du produit | Créer le socket dans un dossier court, ou échouer avec un message clair (`existsSync(sock)` après `listen`) ou sauter visiblement quand `Buffer.byteLength(sock) > 103` (limite de macOS : 104). Mettre C-1 et K-6 dans des `it` séparés |
| MC52-C-3 | information (test, reprise de MC51-K-9) | Les cas « autre compte » ne s'exécutent qu'en root et passent **sans le dire** hors root (`:344`, `:455`, `:656`). [V] La mutation de K-1 n'est pas détectée en non root ; aucun autre test ne la couvre. Elle reste couverte dans l'environnement de vérification actuel (root) | [P] `it.skipIf(process.getuid?.() !== 0)` sur un test distinct, pour que l'absence se voie dans les rapports d'un lancement non root |
| MC52-C-4 | information | [V] C-M2c n'est pas détectée : une déclaration repliée par `normalize('NFC').toLowerCase()` sans passer par les majuscules ne diffère de `narrow` que si elle contient `ſ`, `ı`, U+212A ou une ligature. La seule déclaration réelle, `recordings`, et celle du test ne sont pas concernées | Aucune ; à reprendre seulement si une déclaration non ASCII réelle apparaît |

## Mutations

Script `essais-c-mut.py` (source dans `essais-c.txt`). Une mutation n'est appliquée que si son motif est trouvé exactement une fois. Elle compte comme détectée si au moins un test échoue (rapport JSON de vitest). Restauration par `git checkout -- <fichier>`. Chaque mutation est lancée en root puis en non root, avec le TMPDIR court : avec le TMPDIR imposé, l'échec du socket ferait compter à tort toute mutation du magasin comme détectée.

| N° | Mutation | Tests lancés | root | non root |
|---|---|---|---|---|
| C-M1 | `store.ts:262` : déclarations repliées par `d.toLowerCase()` au lieu de `resolvedFilesSegment` (M1 de MC51-C) | `sync-magasin-espace` | **détectée** (`materialize` accepté) | **détectée** |
| C-M2 | `station.ts:141` : `wanted` par `d.toLowerCase()` (M2 de MC51-C) | `sync-historique-poste` | **détectée** (`[]` retirés) | **détectée** |
| C-M2b | `station.ts:141` : `wanted` sans `normalize('NFC')` | `sync-historique-poste` | **détectée** | **détectée** |
| C-M2c | `station.ts:141` : `wanted` sans repli par les majuscules | `sync-historique-poste` | NON détectée (équivalente, MC52-C-4) | NON détectée |
| K-M1 | `requireTrustedAncestry` : chaîne du chemin donné non contrôlée (M1 de MC51-K) | `sync-magasin-espace` | **détectée** (2 tests) | **détectée** |
| K-M2 | `requireTrustedAncestry` : chaîne du chemin réel non contrôlée (M2 de MC51-K) | `sync-magasin-espace` | **détectée** | **détectée** |
| K-M3 | `has` : `requireRoot(false)` remplacé par `requireRealDir(files)` (M3 de MC51-K, à la lettre) | `sync-magasin-espace` | **NON détectée** (17/17 ; E1 : `has` = `true`) | **NON détectée** |
| K-M6 | `cleanTemporaries` sans `requireTrustedAncestry` (M6 de MC51-K) | `sync-magasin-espace` | **détectée** | **détectée** |

Bilan : **7/8** (seule non détectée hors équivalence : K-M3). Les 11 mutations du script de K, rejouées dans ce worktree en root : **11/11 détectées**. La mutation K-1 de K, rejouée hors root : non détectée (MC52-C-3).

## Vérité du compte rendu

- [V] Heures : l'accusé est titré 09:26Z, commit `1d149e2` à 09:26:31Z ; le compte rendu est titré 09:40Z, commit `f1d5e56` à 09:40:38Z. Tests annoncés à 09:28Z, commit `21e6f7a` à 09:28:40Z. Les autres heures annoncées tombent après `21e6f7a` et avant le compte rendu :
  - mutations : 09:28:40Z → 09:29:47Z ;
  - `check-overlaps` : 09:29:53Z ;
  - `verify` : 09:30:04Z → 09:40:26Z.

  Cohérent.
- [V] « `sync-magasin-espace` (17 tests) et `sync-historique-poste` (8 tests) » : **exact**.
- [V] `verify` : non relancé (consigne). Les 2711 tests annoncés sont cohérents avec 2709 (`633000b`) plus les 2 tests ajoutés au magasin.
- [V] « Mutations 11/11 détectées » : **exact** (rejouées : 11/11).
- **Inexact** : la mention « dont M1, M2, M3, M6 du relecteur ». Le « M3 » de K n'est pas le M3 du relecteur, qui n'est toujours pas détecté (MC52-C-1). La fiche décrit M3 comme « lectures sur un magasin non sûr → refus », alors que la relance visait « `has` qui ne contrôle que `files/` ».
- [V] MC51-C-1 : les faits annoncés sont exacts (déclaration `ENREGISTRE` + U+0301 + `S` dans les deux tests).
- [V] Limites écrites : root, cas « autre compte » par `chown` et `lchown`. Exactes, mais le compte rendu ne dit pas que ces cas passent sans assertion hors root (MC52-C-3).

## Verdict : levée sous réserves

MC51-C-1 est **levé**. La déclaration en majuscules et NFD est testée côté `station.ts` et côté magasin. Les mutations M1 et M2 de MC51-C sont maintenant détectées, en root comme en non root.

Il n'y a aucune régression des noms :

- parcours réel jusqu'au poste qui rejoint : dossiers de l'utilisateur gardés, `recordings` retiré ;
- 100 000 noms affichés sûrs.

MC51-K-3 n'est fait qu'**en partie** : M1, M2 et M6 sont détectées, mais pas M3 prise à la lettre (`has` sur un `files/.contents` lien, garde-fou écrit au contrat). Le code est conforme, il manque un test (MC52-C-1, mineur).

Réserves de test :

- MC52-C-2 : le test du socket échoue quand TMPDIR est long, ce qui masque aussi l'assertion C-1 du magasin.
- MC52-C-3 : le cas K-1 n'est couvert qu'en root, sans le signaler hors root.

Aucun constat bloquant dans ce périmètre. La décision d'intégrer revient à la coordination.

## Suites données par la coordination (2026-10-04)

- Intégré dans l'assemblage `5f38ec5` : K `f1d5e56` (fusion `e8ed5a2`), puis la branche de la coordination `coord-mc52` (`a66ff11` et `2231516`, qui retire la partie MC51-C-5 après la revue MC52-CO ; fusion `5f38ec5`) ; `npm run verify` de 10:09Z à 10:19Z sur `5f38ec5` : 2717 tests réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0.
- Levés : MC51-C-1 (déclaration en majuscules et NFD, M1 et M2 détectées en root et hors root), K-3 pour trois garde-fous sur quatre ; noms sans régression (parcours réel, 100 000 noms).
- Relancés à K (LIV-20261004-1020-K) : MC52-C-1 (test de `has` et `pathOf` face à un `.contents` lien), MC52-C-2 (= MC52-K-2, socket), MC52-C-3 (cas « autre compte » marqués sautés hors root, au lieu de réussir sans rien vérifier).
