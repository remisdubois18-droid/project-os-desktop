# Vérification ciblée de levée : chantiers Q, S, N et G, relance MC19 (LIV-20261001-1500-Q : passage 14, QA-12 et QA-10 T3e closes ; -S : alignement du guide sur `STATUS.md` de `20825d9` ; -N et -G : accusés seuls)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 16:07Z à 16:20Z environ (`date -u`).

**Lecture seule.** Sur le dépôt principal, je n'ai fait ni commit, ni push, ni checkout, ni écriture. Seules opérations :
- lectures (`git log`, `git diff`, `git show`, `git merge-base`, `git ls-tree`, `git ls-remote` à 16:17:47Z) ;
- ajout puis retrait du worktree jetable `$SP/rv21-QSNG`, détaché sur l'assemblage d'essai **`0405748`** (`mc22-essai`), `node_modules` partagé par lien ; retrait par `git worktree remove --force` puis `git worktree prune`.

Aucun fichier d'essai n'a été créé dans le worktree. Le script des mutations est copié dans `$SP/gen/mc22/essais-QSNG.test.ts.txt` (et `$SP/gen/mc22/QSNG/mut-q.py`). Les sources mutées ont été remises (`git checkout -- src/`, `git status --short` vide), puis le build a été refait propre avant le parcours de S. `dist/` et `test-results/` ont été supprimés. Journaux : `$SP/gen/mc22/QSNG/logs/`.

**Écritures et parcours Electron.**
- Avant tout parcours, build ou `npx` : `HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` (700) et `npm_config_cache` exportés vers `$SP/gen/mc22/QSNG/{home,cache,data,config,state,run,npm-cache}`.
- Parcours à deux postes : **lanceur de Q lui-même** (`sh tests/qualite/avec-trousseau.sh`), avec `PATH` et `LD_LIBRARY_PATH` vers les binaires du trousseau extraits par un relecteur précédent (`$SP/gen/mc18/kr/root`, aucune installation). Le lanceur redirige à son tour `HOME`, `XDG_*` et `npm_config_cache` vers son dossier `mktemp -d`, retiré à la fin.
- `TMPDIR` laissé par défaut (`/tmp`) pour les trois parcours Electron : sous `$SP` (91 caractères), les chemins des sockets du trousseau et d'Electron dépassent 108 caractères (constaté aux revues MC18 et MC19). Les dossiers `/tmp/tmp.*` du lanceur et `/tmp/pos-e2e-run-*` de `run-e2e.mjs` ont été retirés par les outils.
- Le seul essai sans Electron (`--list`, ligne Q-4) a été fait avec `TMPDIR` sous `$SP` ; son dossier a été retiré ensuite.
- Contrôles :
  - mes dossiers de redirection sont restés **vides** après les parcours de Q : tout est allé dans le dossier du lanceur. Seul `cache/mesa_shader_cache` est apparu, au parcours de S (sans lanceur) : la redirection a donc joué ;
  - liste de `/tmp` avant et après : **identique** pour mes parcours. Six dossiers `ssr/` (caches de Vite) sont apparus entre 16:11Z et 16:15:47Z. Ils viennent des Vitest des autres relecteurs (processus `vitest` de `rv21-R` et `rv21-L` visibles), hors de mes builds et parcours. Je n'ai lancé aucun Vitest ;
  - `/root/.config/Electron` (14:53:54Z) et `/root/.cache/dconf/user` (14:54:31Z) : inchangés ;
  - aucun processus `gnome-keyring`, `dbus-daemon`, `electron` ni `Xvfb` de mes parcours n'est resté actif.

**Têtes vérifiées** (`git ls-remote` à 16:17:47Z : inchangées)

- **Q** : `2fb144d` (15:16:20Z), sur `claude/chantier-q-qualite`. Deux commits depuis l'assemblage :
  - `c32c254` (15:16:19Z ; parent `20825d9`), le passage 14 ;
  - `2fb144d`, la fusion de `1fbe638`. `20825d9..1fbe638` ne touche que `LIVRAISONS.md`.

  `git diff --stat 1fbe638 2fb144d` donne 7 fichiers, +53/−25, tous attribués à Q :
  - `docs/chantiers/Q-qualite.md`, `docs/qualite/ANOMALIES.md`, `docs/qualite/passage-2026-09-30.md` ;
  - `tests/qualite/avec-trousseau.sh`, `tests/qualite/import-mpx.spec.ts`, `tests/qualite/playwright.config.ts`, `tests/qualite/propositions-deux-postes.spec.ts`.

  Le diff `-- src scripts` est **vide**. Dans l'assemblage d'essai, `tests/qualite`, `docs/qualite` et la fiche sont identiques à `2fb144d`.
- **S** : `b91631e` (15:13:52Z), un seul commit, parent direct `20825d9`. 78 fichiers : 14 chapitres, `README.md`, `etats.md`, la fiche, et 61 images modifiées (aucune ajoutée ni retirée). Rien hors de `docs/guide/` et de la fiche ; `verifier-guide.mjs` et `reduire-captures.mjs` inchangés. Dans l'assemblage d'essai, `docs/guide` et la fiche sont identiques à `b91631e`.
- **N** : `67ba0a8` (15:13:42Z), parent `20825d9`. Un seul fichier, `docs/chantiers/N-extensions-code.md` (+3).
- **G** : `b47fb80` (15:13:15Z), parent `20825d9`. Un seul fichier, `docs/chantiers/G-studio-2.md` (+1).
- **Assemblage d'essai `0405748`** : contient K `cfd3ae8` (relance LK15), R `4964b6e`, M `fbc4489` et P `4fcc377`. `docs/STATUS.md` n'y diffère de `20825d9` que par une mention de la ligne UC-23 : « R-44 répondue », venue de `03fab63` (`git diff --word-diff`). Les lignes UC-06, UC-21, UC-39 et UC-42 sont identiques.

---

## 1. Chantier Q (`2fb144d`) : passage 14

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `node scripts/build.mjs` | `rv21-QSNG` (`0405748`) | sortie 0, « Build terminé : dist/ » (`build1.log`) |
| 2 | **Parcours e2e 1, mode normal** (sans `QA_PREUVE`, à deux instances avec trousseau) : `sh tests/qualite/avec-trousseau.sh propositions-deux-postes import-mpx` (16:08:59Z–16:10:15Z) | `0405748` | **14 réussis sur 14 (1,2 min), sortie 0**, aucun « Expected to fail, but passed » :<br>- MPX ; parcours de la proposition ; QA-07 ; QA-08 (×4) ; QA-09 ; QA-10 RJ2t, RJ2c, **T3e** ; QA-11 ; **QA-12a** ; **QA-12b**.<br>Journaux relevés :<br>- `QA-12 état` (identique dans les deux tests) : `etatA` « a_faire », `etatB` « en_cours », **`propA` « pending », `propB` « pending »**, `ouvertsB` 0. Message (1) : « … 1 proposition(s) acceptée(s) ici, refusée(s) par le point : remise(s) en attente sur ce poste. ». Messages (2) et (3) : « … **1 objet(s) au statut différent de celui du point (conflit pris en acte, statut non réalignable ici).** » ;<br>- T3e : `a` et `b` = le même objet (`01a0f83a-…`), `faits` `reference:acknowledge`, `deleted-modified:theirs`. Premier compte rendu de B : « … 1 proposition(s) acceptée(s) ici, refusée(s) par le point : remise(s) en attente sur ce poste. » ;<br>- MPX : « Colonne Durée : Durée 5d · 5d · 0d ».<br>Journal : `e2e-1-normal.log` |
| 3 | Mutations QM1 à QM3 (`mut-q.py`), `rm -rf dist`, build | `rv21-QSNG` | build : sortie 0. `QSNG-QM1` et `raw === '0d'` présents dans `dist/main/main.js` |
| 4 | **Parcours e2e 2** : `sh tests/qualite/avec-trousseau.sh -g "QA-12\|T3e\|planification MPX" propositions-deux-postes import-mpx` (16:14:27Z–16:14:55Z) | `0405748` muté | **4 en échec sur 4, sortie 1** (voir « Mutations ») ; journal `e2e-2-mut.log` |
| 5 | `git checkout -- src/`, puis `git status --short` | `rv21-QSNG` | vide |
| 6 | Chemin sans trousseau : `TMPDIR=$SP/gen/mc22/QSNG/t POS_E2E_KEEP_TMP=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts --list` (aucune application lancée) | `rv21-QSNG` | sortie 0, « **Total: 31 tests in 11 files** ». La configuration crée `pos-e2e-run-*/pos-q-home-*/` avec `.cache`, `.config`, `.local` et **`run`**, tous en mode `drwx------` (700). Dossier `t` retiré ensuite (`list-config.log`) |
| 7 | `grep -c "anomalie(" tests/qualite/*.spec.ts` | `rv21-QSNG` | une seule marque restante : `parcours3-reunion-assistee.spec.ts:84` (QA-04). `propositions-deux-postes.spec.ts` n'en a plus aucune ; `anomalie` y reste importé (l. 12) sans être employé |
| 8 | `npx tsc -p tsconfig.node.json --noEmit` (`tests/` compris) | `rv21-QSNG` | sortie 0 (`tsc.log`) ; `noUnusedLocals` n'est pas activé |
| 9 | `npm run verify`, `check-overlaps` | — | non lancés (consigne) ; 0 bloquant selon la coordination |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Commun 1 : fusion de `20825d9` ou plus récent | **fait** | [V] `c32c254` a pour parent `20825d9` ; `2fb144d` fusionne `1fbe638` |
| Commun 2 : `env.makeApp(...)` | **sans objet** | [V] Q n'ajoute aucun test Vitest |
| Commun 3 : `verify` et `check-overlaps` consignés avec l'heure | **fait** (déclaratif) | [V] Fiche, ligne 15:16Z : 2 331 réussis, 30 ignorés ; 95 e2e. C'est égal au `verify` de la coordination sur `20825d9` (`LIVRAISONS.md` : 2331 / 30 ; 95 réussis, 1 ignoré). `check-overlaps` : 0 bloquant, 42 « à examiner » |
| Commun 5 : accusé réduit | **fait** | [V] « 2026-10-01T15:03Z : **LIV-20261001-1500-Q reçu** (revue MC19-QNG : levée sous réserves). Assemblage `20825d9` fusionné. », sans « Fait ». Heure cohérente avec les déclencheurs (14:59Z–15:04Z, `LIVRAISONS.md`) |
| **MC19-Q-1** : retirer les trois marques ; clôtures de QA-12 et QA-10 T3e avec la preuve ; tests renommés « garde » | **fait** | [V diff] Les trois appels `anomalie()` sont retirés (anciennes l. 255, 375, 384). Les tests sont renommés « QA-10 garde T3e … », « QA-12a garde : … », « QA-12b garde : … ». L'en-tête du fichier dit « QA-07 à QA-12 (corrigées par K, LK10 à LK14) : gardes de non-régression ».<br>[V] `ANOMALIES.md` : « T3e clos (2026-10-01, assemblage `20825d9`, K-15 de K) … **QA-10 close** » et « Clôture (… LK14 de K) … **QA-12 close.** ». Fiche : Q-10 et Q-12 « traitées ».<br>[V e2e, ligne 2] Sur l'assemblage d'essai, qui contient la relance LK15 de K (`cfd3ae8`), **les 14 tests sont verts en mode normal** (sortie 0). La suite Q ne compte plus d'échec « Expected to fail, but passed » |
| **MC19-Q-2** : QA-12a vérifie le texte exact de l'écart | **fait** (une nuance de forme : MC20-Q-1) | [V code] l. 374 : `if (etat.etatB !== etat.etatA) for (const m of etat.messages.slice(1)) expect(m).toMatch(/1 objet\(s\) au statut différent de celui du point/)`. Les deux comptes rendus qui suivent l'arbitrage sont donc exigés, et non plus seulement le dernier « non nu ». Le critère trop large (`COMPTE_RENDU_NU`) est retiré.<br>[V mutation QM1, ligne 4] L'écart dit par un **autre** ajout du compte rendu (« 1 objet(s) du point absent(s) de ce poste ») fait échouer QA-12a. L'ancien critère l'aurait accepté : le dernier message n'était pas « nu » |
| **MC19-Q-3** : valeur « 0d » du jalon MPX | **fait** | [V diff] `import-mpx.spec.ts:47` : `toContainText('5d · 5d · 0d')`.<br>[V e2e, ligne 2] Ligne lue : « Durée 5d · 5d · 0d ».<br>[V mutation QM3, ligne 4] La perte du « 0d » est détectée : « Received string: "Durée5d · 5d…" » |
| **MC19-Q-4** : `XDG_RUNTIME_DIR` sans trousseau ; « toujours par `run-e2e.mjs` » | **fait** | [V diff] `playwright.config.ts:21` : cinquième entrée `['XDG_RUNTIME_DIR', 'run']`, `mkdirSync(…, { recursive: true, mode: 0o700 })`. L'en-tête (l. 3-6) dit « Lancement **toujours par `scripts/run-e2e.mjs`** … Lancé directement par `npx playwright test`, le dossier `pos-q-home-*` resterait dans le dossier temporaire du système ».<br>[V ligne 6] Le dossier `run` est créé en 700 |
| Consigne 6 : `npm_config_cache` | **fait** (lanceur) | [V diff] `avec-trousseau.sh:13-15` : `npm_config_cache="$POS_QA_HOME/.npm"`.<br>[V lignes 2 et 4] Mon dossier `npm-cache` est resté vide : `npx` a écrit dans le dossier du lanceur, retiré ensuite. Sans le lanceur, la configuration ne peut pas rediriger le cache d'un `npx` déjà lancé : c'est à l'appelant de le faire (en-tête du fichier) |
| **MC19-Q-5** : ligne « Fait » datée à l'heure où elle est écrite | **fait** (forme) | [V] « 2026-10-01T15:07Z : passage 14 (**compte rendu écrit à cette heure**) … ». Sur la chronologie, voir MC20-Q-3 [H] |
| **MC19-Q-6** : coquille | **fait** | [V] `passage-2026-09-30.md:199` : « à l'intégration **de la** correction de QA-04 » |
| Rejouer `propositions-deux-postes.spec.ts` à deux instances avec trousseau, sur l'assemblage qui contient `cfd3ae8` : tout vert en mode normal ? | **oui** | [V e2e, ligne 2] 13 sur 13 dans ce fichier (14 avec MPX), sortie 0, sans `QA_PREUVE` |
| Q ne modifie que ses fichiers | **vérifié** | [V] Les 7 fichiers sont tous de Q ; le diff `-- src scripts` est vide |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC20-Q-1 | mineur (document) | **« Texte exact » plus large que ce que le test exige.** [V] `ANOMALIES.md` (clôture de QA-12a) : « chaque compte rendu suivant de B le dit : « 1 objet(s) au statut différent de celui du point (conflit pris en acte, statut non réalignable ici). ». Le test exige désormais ce texte exact ». Le test n'exige que le début : `/1 objet\(s\) au statut différent de celui du point/` (l. 374). La parenthèse finale pourrait changer sans que le test le voie. C'est suffisant pour MC19-Q-2 (l'écart de statut est nommé), mais la phrase du registre dit plus | Écrire « le test exige « 1 objet(s) au statut différent de celui du point » », ou faire porter l'expression régulière sur la phrase entière |
| MC20-Q-2 | mineur (compte rendu) | **« 31 réussis, 1 échec attendu »** (fiche 15:07Z, passage § 15) laisse croire à 32 tests. [V ligne 6] La suite Q compte **31 tests en tout**. Playwright compte l'échec attendu de QA-04 (`test.fail()`) parmi les « passed ». Il y a donc 30 tests qui réussissent et 1 échec attendu, soit un affichage « 31 passed ». [H] Je n'ai pas rejoué la suite complète (budget de parcours) | « 31 sur 31 conformes, dont 1 échec attendu (QA-04) » |
| MC20-Q-3 | information (chronologie) | [V] Accusé à 15:03Z ; ligne « passage 14 … Vérifié : suite Q complète avec trousseau, 31 … » à 15:07Z ; `verify` puis commit à 15:16:19Z. En **4 minutes**, il a fallu faire les modifications (7 fichiers), le build et la suite complète à deux instances. Mes 14 tests prennent à eux seuls 1,2 min.<br>[H] C'est serré, mais plausible si la suite complète a duré environ 2 à 3 minutes. Le `verify` (environ 10 min chez la coordination) va ensuite de 15:07Z à 15:16Z, ce qui est cohérent | Aucune ; noter la durée de la suite dans la ligne « Vérifié » |
| MC20-Q-4 | information (code de test) | [V ligne 7] `anomalie` reste importé dans `propositions-deux-postes.spec.ts:12` sans être employé. Sans effet : `tsc` vert, pas de `noUnusedLocals` ni de lint | Retirer l'import au passage suivant |

### Mutations

Les trois mutations sont faites dans un seul build (ligne 3), chacune sur un scénario ou une assertion distincts. Le code d'origine a été remis ensuite (`git checkout -- src/`, `git status --short` vide), et le build refait propre (sans `QSNG-QM1` dans `dist`). Script : `$SP/gen/mc22/essais-QSNG.test.ts.txt`.

| N° | Mutation | Défaut réintroduit | Résultat (gardes de Q, mode normal) |
|---|---|---|---|
| QM1 | `sync/service.ts:975` : le compte rendu dit l'écart par le texte d'une **autre** alerte (« 1 objet(s) du point absent(s) de ce poste (QSNG-QM1) ») | écart de statut non nommé, mais compte rendu « non nu » (cas exact de MC19-Q-2) | **détectée** par **QA-12a**, l. 374 : « Expected pattern: /1 objet\(s\) au statut différent de celui du point/ ; Received string: "… 1 objet(s) du point absent(s) de ce poste (QSNG-QM1)." ». L'ancien critère l'aurait laissé passer |
| QM2 | `sync/service.ts:877` : `if (false && …)` ; une acceptation hors ligne refusée par le point n'est plus remise « en attente » (avant K-15) | proposition « accepted » sur B ; objet de A non rejoué sur B | **détectée** par **QA-12b**, l. 382 (« Expected: "pending", Received: "accepted" »), et par **QA-10 garde T3e**, l. 269 : `b` vide, `a` = 1 objet. C'est exactement l'anomalie T3e d'origine (« B n'en a aucun ») |
| QM3 | `core/imports/mpx.ts:322` : la valeur « 0d » est lue comme vide | « 0d » du jalon perdu | **détectée** par **MPX**, l. 47 (« Expected substring: "5d · 5d · 0d" ; Received: "Durée5d · 5d…" »). L'ancienne assertion (`'5d'`) l'aurait laissé passer |

**Résultat** : 3 mutations sur 3 détectées, chacune par la garde qui la porte. QA-12a ne peut plus être satisfait par un autre ajout du compte rendu (MC19-Q-2 levé). La garde T3e dépend bien de la remise « en attente » (K-15).

### Vérité du compte rendu

**Conforme [V]**
- **Fichiers** : seulement ceux de Q.
- **Nombres du `verify`** : 2 331 / 30 / 95, égaux à la coordination sur `20825d9`.
- **Clôtures** :
  - « T3e : l'acceptation de B, refusée par le point, repasse « en attente », puis celle de A est rejouée sur B : le même objet ; arbitrages faits (`reference` : prendre acte ; `deleted-modified` : theirs) » : exact (ligne 2 : comptes rendus et `faits`) ;
  - QA-12a et QA-12b : textes cités exacts, mot pour mot, avec la proposition « pending » sur A et sur B (ligne 2).
- **Redirections** : « `XDG_RUNTIME_DIR` (mode 700) » vérifié (ligne 6) ; « `npm_config_cache` redirigé par `avec-trousseau.sh` » vérifié (lignes 2 et 4) ; « aucun dossier temporaire laissé » : c'est aussi ce que je constate avec le lanceur de Q.
- **Heures** : 15:03Z, 15:07Z et 15:16Z se suivent et précèdent le commit (15:16:19Z).

**À nuancer** : « texte exact » (MC20-Q-1) ; « 31 réussis, 1 échec attendu » (MC20-Q-2) ; durée entre l'accusé et la ligne « Vérifié » (MC20-Q-3, [H]).

### Verdict : levée

Tous les points de la relance sont faits et vérifiés :
- **MC19-Q-1** : marques retirées, clôtures écrites. Sur l'assemblage d'essai qui contient LK15 (`cfd3ae8`), `propositions-deux-postes.spec.ts` est **entièrement vert en mode normal, à deux instances avec trousseau** (13 sur 13, et MPX).
- **MC19-Q-2** : le texte de l'écart de statut est exigé à chaque synchronisation suivante.
- **MC19-Q-3** : le « 0d » du jalon est vérifié.
- **MC19-Q-4** : `XDG_RUNTIME_DIR` est redirigé sans trousseau (700).
- **MC19-Q-5** et **MC19-Q-6** sont faits.

Les trois mutations sont détectées par la garde attendue. Q ne modifie que ses fichiers. Restent deux mineurs de forme (MC20-Q-1, Q-2) et deux informations.

---

## 2. Chantier S (`b91631e`) : alignement du guide sur `STATUS.md` de `20825d9`

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `node docs/guide/verifier-guide.mjs` (16:13Z, sans `test-results/`) | `rv21-QSNG` (`0405748`) | « Guide : liens et images valides (**103 images citées, 2.72 Mo** ; **42 états identiques à STATUS.md**). » ; **code 0** (`verifier-guide.log`) |
| 2 | `git ls-tree -r -l HEAD docs/guide/images` (somme) | worktree | **103 images, 2 850 944 octets = 2,72 Mio** |
| 3 | `git diff 20825d9 b91631e` (textes) ; `git show 0405748:docs/STATUS.md`, lignes UC-06, UC-21, UC-39, UC-42 ; `git diff 20825d9 0405748 -- docs/STATUS.md` | dépôt (lecture) | Voir « Points ». `STATUS.md` : seule la mention R-44 de la ligne UC-23 diffère entre `20825d9` et l'assemblage d'essai |
| 4 | Lecture du produit de l'assemblage d'essai : `PromoteWizard.tsx:406-440` ; `main/secret-clipboard.ts:28` ; `core/access/catalog.ts:305` ; `connectors/files.ts:88-109, 205` ; `core/connectors/spreadsheet.ts:301` ; `imports/service.ts:222-223, 335` ; `access/service.ts:447, 487` ; `core/access/masking.ts:9` | worktree | Voir « Points » et MC20-S-1, S-2 |
| 5 | Build propre, puis **parcours e2e 3** : `node scripts/run-e2e.mjs tests/e2e/team-setup.spec.ts` (16:16:49Z–16:16:59Z ; `HOME`, `XDG_*` et `npm_config_cache` redirigés ; `TMPDIR` par défaut) | `0405748` | **1 réussi (7,8 s), sortie 0** ; captures `team-setup-0{1..4}` produites (`e2e-3-S.log`) |
| 6 | Images lues avec l'outil Read : `docs/guide/images/team-setup-02-jeton.webp` et la capture `test-results/screens/team-setup-02-jeton.png` du parcours 5 | worktree | **Même contenu** : fenêtre « Jeton du compte Bob », bouton **Copier le jeton**, note sur le presse-papiers. Seuls le jeton et le port changent. `test-results` retiré ensuite |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| **UC-06** : classeur XLSX lu de façon bornée ; limite MC19-R-1 | **fait** | [V] `10-import.md:13` : « depuis le moment C MC19, le classeur XLSX est lu de façon bornée (1,1 million de lignes refusé en 0,6 s) ; **limite** (MC19-R-1) : un classeur de moins de 5 000 lignes de données, mais mis en forme jusqu'à plus de 10 000 lignes, est encore refusé ». C'est conforme à `STATUS.md` (UC-06, « moment C MC19 … XLSX de 1,1 million de lignes refusé en 0,6 s … **limite** (MC19-R-1) … »). L'ancienne limite « lu en entier » est retirée [V `grep`]. Dans l'assemblage d'essai, R lève cette limite (MC20-S-1) |
| **UC-21** : export déclaré au catalogue (la limite du mode équipe tombe) ; objet d'un projet non lisible encore visible | **fait** | [V] `07-portefeuille.md:10` : « en mode équipe, un compte exporte les dépendances des projets qu'il lit (déclaré au catalogue des droits) ; **limite** : un élément d'un projet que le compte ne lit pas apparaît encore par sa référence et son titre (MC19-K-8) ». C'est conforme à `STATUS.md` (UC-21 : « un compte exporte les dépendances des projets qu'il lit … **limites** : un objet d'un projet que le compte ne lit pas apparaît encore … (MC19-K-8 : masquage demandé à K) ») et au produit (`catalog.ts:305`, `'portfolio.exportDependenciesVsdx': r(…, 'portfolio', optProject())`). « toutes les capacités » n'apparaît plus dans le guide [V `grep`]. Dans l'assemblage d'essai, K masque ces objets (MC20-S-1) |
| **MC19-S-2** : limite provisoire du mode équipe | **fait** | [V] La limite est remplacée par l'état actuel (ligne ci-dessus) |
| **MC19-S-3** : relecture du `.vsdx` attribuée au test d'intégration | **fait** | [V] `07-portefeuille.md:10` : « fichier relu par le lecteur du produit (test d'intégration) ; e2e `portfolio-export-vsdx.spec.ts` » |
| **UC-39** : tableur d'échange de 5 000 lignes de données (10 002 lues) ; classeur coupé ; limite MC19-M-5 | **fait** | [V] `12-connecteurs-assistants.md:42-45` : « de plus de 500 colonnes, ou de plus de 5 000 lignes de données (10 002 lignes lues), est refusé avec un message ; un classeur est coupé avant l'analyse. **Limite** (`STATUS.md`, UC-39, MC19-M-5) : un classeur mis en forme au-delà de 10 002 lignes est refusé même s'il contient peu de données ». C'est conforme à `STATUS.md` (UC-39, moment C MC19) et au produit :<br>- `EXCHANGE_MAX_RECORDS = 2 * (CONNECTOR_MAX_ROWS + 1)` (`files.ts:101`) ;<br>- plus de 5 000 lignes refusées (`spreadsheet.ts:301`) ;<br>- `TABLE_MAX_COLUMNS` 500.<br>« 100 000 lignes » n'apparaît plus [V `grep`]. Dans l'assemblage d'essai, M change cette limite (MC20-S-1) |
| **UC-42** : bouton « Copier le jeton » (chapitre 13, image `team-setup-02-jeton`) ; QA-12 levée | **fait** (nuance : MC20-S-2) | [V] `13-comptes-equipe.md:85-88` : bouton **Copier le jeton**, « le presse-papiers étant vidé à la fermeture du panneau », et l'avertissement de l'écran sur l'historique et la synchronisation du presse-papiers. Conforme à `STATUS.md` (UC-42 : « bouton « Copier le jeton » branché par P … presse-papiers et sélection vidés à la fermeture du panneau ») et au produit : bouton (`PromoteWizard.tsx:426`) et texte de la note (`:436-438`), mot pour mot.<br>[V Read, lignes 5-6] L'image du guide montre le bouton ; elle est identique à la capture rejouée sur l'assemblage d'essai, qui contient la relance de P.<br>QA-12 : le guide n'en dit rien, et aucune phrase du guide ne la contredit [V `grep` « en attente », « QA-12 »] |
| Contrôle d'alignement (42 états identiques) | **fait** | [V ligne 1] code 0 sur l'assemblage d'essai |
| Aucune fonction absente décrite | **conforme** | [V ligne 4] Chaque fonction ajoutée au guide existe dans le produit de l'assemblage d'essai : lecture bornée du classeur, entrée de catalogue, bornes du tableur d'échange, bouton et note. Aucune phrase ne dit « vérifié » au-delà de `STATUS.md` |
| Commun 1, 3, 5, 6 | **fait** (`verify` déclaratif) | [V] Parent direct `20825d9`. Fiche : accusé « 15:04Z » (déclencheurs 14:59Z–15:04Z) ; « Vérifié (15:13Z) : `npm run verify` code 0 (2331 tests, 30 ignorés ; 95 e2e, 1 ignoré) » : égal à la coordination. `check-overlaps --chantier S` : 0 bloquant. Parcours avec `HOME`, `XDG_*` et `npm_config_cache` redirigés [H, conteneur de S] |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC20-S-1 | information | **Trois limites recopiées de `STATUS.md` sont déjà levées dans le produit de l'assemblage d'essai** (même nature que MC19-S-1). Le guide est conforme à `STATUS.md` (identique dans l'assemblage d'essai pour ces lignes). Mais les relances de ce tour changent le produit :<br>(a) **UC-06, MC19-R-1** : R lit comme complet un fichier coupé dont seules des lignes vides suivent (`imports/service.ts:222-223`, `:335`, `blankTail`). La limite de `10-import.md:13` tombera ;<br>(b) **UC-39, MC19-M-5** : M lit comme complet un classeur `blankTail`, **mais refuse sa réécriture** (`connectors/files.ts:96-98`, `:205`). La limite de `12-connecteurs-assistants.md:43-45` deviendra « lu, réécriture refusée » ;<br>(c) **UC-21, MC19-K-8** : K masque les objets d'un projet non lisible : « élément d'un projet non accessible » (`access/service.ts:447`, `:487` ; `core/access/masking.ts:9`). La limite de `07-portefeuille.md:10` tombera | Coordination : citer ces trois passages dans la prochaine relance de S, après la mise à jour de `STATUS.md` |
| MC20-S-2 | information | **UC-42 : effacement du presse-papiers décrit en partie.** [V] Guide : « le presse-papiers étant vidé à la fermeture du panneau ». Le produit l'efface aussi **après 60 s** et à la fermeture de l'application, et **seulement s'il contient encore le jeton**. Preuves : `SECRET_CLEAR_AFTER_SECONDS = 60`, `secret-clipboard.ts:28` ; message de l'écran « il sera effacé du presse-papiers dans 60 s, à la fermeture de cette fenêtre ou de l'application, s'il s'y trouve encore ». La phrase du guide n'est pas fausse : elle reprend le texte de `STATUS.md` | « … effacé du presse-papiers après 60 s, à la fermeture du panneau ou de l'application, s'il s'y trouve encore » |

### Mutations

Aucune : S n'ajoute ni ne modifie de garde-fou. `verifier-guide.mjs` est inchangé ; il a déjà été soumis à 8 mutations à MC17. Le contrôle d'alignement a été rejoué sur l'assemblage d'essai (ligne 1). L'image demandée a été comparée à une capture rejouée (lignes 5 et 6), et les phrases au code du produit (ligne 4).

### Vérité du compte rendu

Entrée « 2026-10-01T15:04Z » de `docs/chantiers/S-guide.md`.

**Conforme [V] :**
- « Assemblage `20825d9` fusionné ; aucun état UC changé » : avance rapide ; 42 états identiques.
- MC19-S-1 (UC-06, UC-21, UC-39, UC-42), MC19-S-2 et MC19-S-3 : exacts (voir « Points »).
- « capture `team-setup-02-jeton` refaite, bouton visible » : exact (lignes 5 et 6).
- « images refaites (103, 2,72 Mio) » et « `verifier-guide.mjs` OK (42 états identiques) » : exacts (lignes 1 et 2). Le commit change 61 des 103 images ; les 42 autres sont identiques à l'octet après réduction.
- Nombres du `verify` : égaux à la coordination sur `20825d9`. S n'ajoute aucun test (210 fichiers Vitest à `20825d9`).
- Heures : accusé 15:04Z, « Vérifié (15:13Z) », commit 15:13:52Z. Aucune heure n'est postérieure au commit.

**Non vérifié [H] :**
- `verify` et `check-overlaps` de 15:13Z, non rejoués (consigne).
- Chronologie : un seul commit 9 min 52 s après l'accusé, qui contient le `verify` (environ 10 min chez la coordination), la réduction des images et le contrôle. Les textes ont donc été écrits avant ou pendant le `verify`, et les captures viennent probablement de ses e2e. C'est serré mais plausible (même constat qu'à MC19).

### Verdict : levée

Tous les points de la relance sont faits :
- UC-06 : lecture bornée, limite MC19-R-1 ;
- UC-21 : catalogue, MC19-K-8, MC19-S-2, MC19-S-3 ;
- UC-39 : 5 000 lignes de données, 10 002 lues, classeur coupé, MC19-M-5 ;
- UC-42 : « Copier le jeton », image `team-setup-02-jeton` avec le bouton, identique à la capture rejouée.

Le contrôle d'alignement est vert (42 états identiques, 103 images, 2,72 Mio). Chaque phrase changée est conforme à `STATUS.md` et au produit, et aucune fonction absente n'est décrite.

Restent deux informations :
- MC20-S-1 : trois limites déjà levées dans l'assemblage d'essai, à reprendre après la mise à jour de `STATUS.md` ;
- MC20-S-2 : délai d'effacement du presse-papiers non dit.

---

## 3. Chantier N (`67ba0a8`) : accusé seul

### Commandes et résultats exacts

| # | Commande | Résultat |
|---|---|---|
| 1 | `git diff 20825d9 67ba0a8` | `docs/chantiers/N-extensions-code.md` seul (+3) ; rien dans `src`, `tests` ou `scripts` |
| 2 | `git diff --quiet 67ba0a8 0405748 -- docs/chantiers/N-extensions-code.md` | identique dans l'assemblage d'essai |
| 3 | `git log --format='%h %p %cI' -1 67ba0a8` | parent `20825d9`, 15:13:42Z |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Aucune relance : fusion de l'assemblage, accusé réduit, disponible | **fait** | [V] Parent unique `20825d9`. Fiche : « ### 2026-10-01T15:04Z — LIV-20261001-1500-N reçu (`20825d9` fusionnée ; MC19 levée, aucune relance ; parcours Electron avec `HOME`, `XDG_*` dont `XDG_RUNTIME_DIR` et `npm_config_cache` redirigés) » |
| Commun 3 : `verify` et `check-overlaps` avec l'heure | **fait** (déclaratif) | [V] « `npm run verify` fini à 15:12:44Z, sortie 0 (2331 réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré) » : égal à la coordination sur `20825d9`. « `check-overlaps --chantier N` (15:13:36Z) : 0 bloquant, 1 « à examiner » (UC-38) » |
| Commun 6 | **déclaré** | [H] La fiche cite désormais `XDG_RUNTIME_DIR` et `npm_config_cache` : c'est la remarque de la revue MC19, prise en compte. Invérifiable dans le conteneur de N |

### Nouveaux constats

Aucun.

### Mutations

Sans objet (fiche seule).

### Vérité du compte rendu

- [V] Nombres : identiques au `verify` de la coordination.
- [V] Heures, dans l'ordre : accusé 15:04Z (déclencheurs 14:59Z–15:04Z), `verify` fini à 15:12:44Z, parcours non root à 15:13:29Z, `check-overlaps` à 15:13:36Z, commit à 15:13:42Z.
- [H] Avec environ 10 min de `verify`, celui-ci a commencé vers 15:03Z, à la minute de l'accusé : c'est cohérent pour un accusé sans travail.
- [H] « aucun `/tmp/pos-host-*` » et « parcours non root : 2 réussis » : invérifiables ici.

### Verdict : levée

L'accusé est exact, aucun fichier du produit n'est modifié, et les nombres sont égaux à ceux de la coordination.

---

## 4. Chantier G (`b47fb80`) : accusé seul

### Commandes et résultats exacts

| # | Commande | Résultat |
|---|---|---|
| 1 | `git diff 20825d9 b47fb80` | `docs/chantiers/G-studio-2.md` seul (+1) ; rien dans `src`, `tests` ou `scripts` |
| 2 | `git ls-tree -r --name-only 20825d9 -- tests/unit tests/unit-web tests/integration \| grep -c '\.test\.ts$'` (motifs de `vitest.config.mts`) | **210** fichiers |
| 3 | `git diff --quiet b47fb80 0405748 -- docs/chantiers/G-studio-2.md` | identique dans l'assemblage d'essai |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Aucune relance : fusion de l'assemblage, accusé, disponible | **fait** | [V] Parent unique `20825d9`. Fiche : « 2026-10-01 15:04 — G : LIV-20261001-1500-G reçu (MC19 levée, aucun constat ; revue lue, suites comprises) ; fusion de `20825d9` ; disponible » |
| Commun 3 : `verify` et `check-overlaps` avec l'heure | **fait** (déclaratif) | [V] « Vérifié à 15:13 UTC … Vitest 209 fichiers réussis et 1 ignoré sur 210, 2331 tests réussis et 30 ignorés ; e2e 95 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement ». Les 210 fichiers sont exacts (ligne 2) ; les nombres sont égaux à la coordination |
| Commun 6 | **déclaré** | [H] « HOME, XDG_CONFIG/CACHE/DATA/STATE_HOME, XDG_RUNTIME_DIR en 700 et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite » : invérifiable ici |

### Nouveaux constats

Aucun.

### Mutations

Sans objet (fiche seule).

### Vérité du compte rendu

- [V] Nombres et total des fichiers Vitest : exacts.
- [V] Heures : accusé 15:04, « vérifié à 15:13 UTC », commit à 15:13:15Z ; l'ordre est cohérent.
- [H] Le fichier Vitest ignoré n'est pas vérifiable sans `verify`.

### Verdict : levée

L'accusé est exact et aucun fichier du produit n'est modifié.

---

## Suites données par la coordination (2026-10-01)

- **Q intégré** (`2fb144d`, « levée ») : rejeu à deux instances 14/14 ; QA-12 tenu ; 3 mutations détectées sur 3. **Demande à Q** (mineur) : MC20-Q-1 (registre : « début de la phrase », pas « texte exact »), MC20-Q-2 (31 tests, échec attendu compris). MC20-Q-3, Q-4 : notés.
- **S intégré** (`b91631e`, « levée ») : guide vérifié (42 états, 103 images). **Demande à S** : MC20-S-1 : reprendre après la mise à jour de `STATUS.md` par ce moment C les limites levées (MC19-M-5 : lu, réécriture refusée ; MC19-K-8 : masquage dans l'onglet **et** l'export `.vsdx`) ; **MC19-R-1 reste une limite** (R non intégré à ce moment C) ; MC20-S-2 : dire que le jeton copié est effacé après 60 s, s'il est encore dans le presse-papiers.
- **N et G intégrés** (`67ba0a8`, `b47fb80`, « levée ») : accusés seuls, nombres exacts.
