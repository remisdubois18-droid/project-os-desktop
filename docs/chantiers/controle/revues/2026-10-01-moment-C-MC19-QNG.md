# Vérification ciblée de levée : chantiers Q, N et G, relance MC18 (LIV-20261001-1330-Q : passage 13, QA-12 en deux attendus ; -N : MC18-N-2 ; -G : accusé seul)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 14:19Z à 14:32Z environ (`date -u`).

**Lecture seule.** Sur le dépôt principal, je n'ai fait ni commit, ni push, ni checkout, ni écriture. Seules opérations :
- lectures (`git log`, `git diff`, `git show`, `git ls-tree`, `git merge-base`, `git ls-remote`) ;
- ajout puis retrait du worktree jetable `$SP/rv20-QNG`, détaché sur **`b668adb`** (`mc21-essai` = `ecb9edb` + `77e2d19`, `b668adb` de la coordination), `node_modules` partagé par lien ; retrait par `git worktree remove --force` puis `git worktree prune`.

Aucun fichier d'essais n'a été créé dans le worktree. Le script des mutations est copié dans `$SP/gen/mc21/essais-QNG.test.ts.txt` (et `$SP/gen/mc21/qng/mut-q.py`). Les sources mutées ont été remises (`git checkout -- src/`, `git status --short` vide). `dist/` et `test-results/` ont été supprimés. Journaux : `$SP/gen/mc21/qng/logs/`.

**Écritures et parcours Electron.**
- Avant tout parcours : `HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_CONFIG_HOME` et `XDG_RUNTIME_DIR` exportés vers `$SP/gen/mc21/qng/{home,cache,data,config,run}`.
- Parcours à deux postes : **lanceur de Q lui-même** (`sh tests/qualite/avec-trousseau.sh`), avec `PATH` et `LD_LIBRARY_PATH` vers les binaires du trousseau extraits par un relecteur précédent (`$SP/gen/mc18/kr/root`, aucune installation). Le lanceur redirige à son tour `HOME` et `XDG_*` vers son dossier `mktemp -d`.
- `TMPDIR` laissé par défaut (`/tmp`) pour les trois parcours. Raison : sous `$SP` (91 caractères), le chemin du socket du trousseau (`…/tmp.XXXXXXXXXX/run/keyring/control`) et celui du socket d'Electron dépassent 108 caractères (échec déjà constaté à la revue MC18-NPG). Je n'ai pas refait cet essai. Les dossiers temporaires (`/tmp/tmp.*` du lanceur, `/tmp/pos-e2e-run-*` de `run-e2e.mjs`) ont été retirés par les outils eux-mêmes.
- Contrôles :
  - liste de `/tmp` avant et après chaque parcours (`tmp-avant.txt`, `tmp-apres1.txt`, `tmp-apres3.txt`) : **identique**, à deux dossiers près, `/tmp/ptaM2eEHOxf60Wvqy8c2m` (14:24:51Z) et `/tmp/326u1b2YM1cMATaXNTfmr` (14:25:10Z). Ce sont des caches SSR de Vite (`ssr/`). Ils sont créés environ 1 s après deux `npm exec vitest` d'un autre relecteur (`/root/.npm/_logs/2026-10-01T14_24_50_607Z…` et `…14_25_09_354Z…`, `cwd` `$SP/rv20-COORD`). Je n'ai lancé aucun Vitest : ils ne viennent pas de moi ;
  - `/root/.config/Electron` (13:18:52Z) et `/root/.cache/dconf/user` (14:18:45Z) : inchangés pendant ma revue ; `find /root -newermt …` (hors `.claude`) ne montre que les journaux npm de l'autre relecteur ;
  - aucun processus `gnome-keyring`, `dbus-daemon`, `electron` ni `Xvfb` resté actif.

**Têtes vérifiées** (`git ls-remote` à 14:28Z : inchangées)

- **Q** : `ae7147c` (13:39:44Z), sur `claude/chantier-q-qualite`. Deux commits depuis l'assemblage :
  - `d269e02` (13:39:44Z ; parent `dc65187`), le passage 13 ;
  - `ae7147c`, la fusion de `3292034`. `dc65187..3292034` ne touche que `LIVRAISONS.md`.

  `git diff --stat 3292034 ae7147c` donne 7 fichiers, +147/−51, tous attribués à Q :
  - `docs/chantiers/Q-qualite.md`, `docs/qualite/ANOMALIES.md`, `docs/qualite/passage-2026-09-30.md` ;
  - `tests/qualite/avec-trousseau.sh`, `tests/qualite/playwright.config.ts`, `tests/qualite/import-mpx.spec.ts`, `tests/qualite/propositions-deux-postes.spec.ts`.

  Le diff hors de `tests/qualite`, `docs/qualite` et de la fiche est **vide**.
- **N** : `b749c4f` (13:37:49Z), un seul commit, parent `dc65187`. Fichiers : `docs/chantiers/N-extensions-code.md` (+17) et `tests/e2e/extensions-applied.spec.ts` (+5/−11). `git diff --stat dc65187 b749c4f -- src scripts` est **vide**.
- **G** : `d1fd73a` (13:37:15Z), un seul commit, parent `dc65187`. Fichier : `docs/chantiers/G-studio-2.md` (+1).
- **Assemblage d'essai `b668adb`** : il contient K `f171e12` (relance LK14, 13:45:16Z, soit **5 min 32 s après** le commit de Q). Les fichiers de Q, N et G y sont identiques à leurs têtes (`git diff --stat <tête> b668adb -- <fichiers>` vide pour les trois).

---

## 1. Chantier Q (`ae7147c`) : passage 13

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `node scripts/build.mjs` | `rv20-QNG` (`b668adb`) | sortie 0, « Build terminé : dist/ » (`build.log`) |
| 2 | **Parcours e2e 1**, mode normal (sans `QA_PREUVE`) : `sh tests/qualite/avec-trousseau.sh propositions-deux-postes import-mpx` (14:22:24Z–14:23:17Z) | `b668adb` | **11 réussis, 3 en échec (51,2 s), sortie 1**. Les trois échecs sont « **Expected to fail, but passed** » : le corps du test réussit, et la marque `anomalie()` (`test.fail`) le fait compter en échec :<br>- `propositions-deux-postes.spec.ts:253` **QA-10 T3e** (marque l. 255) ;<br>- `:373` **QA-12a** (marque l. 375) ;<br>- `:382` **QA-12b** (marque l. 384).<br>Le reste réussit : MPX, parcours de la proposition, QA-07, QA-08 (×4), QA-09, RJ2t, RJ2c, QA-11 garde.<br>Journaux relevés :<br>- `QA-12 état` (identique dans les deux tests) : `etatA` « a_faire », `etatB` « en_cours », **`propA` « pending », `propB` « pending »**, `ouvertsB` 0 ;<br>- arbitrage : « transition-invalid : theirs refusé (Le workflow ne permet pas de revenir ici au statut du point (« a_faire ») : prenez acte … ) ; acknowledge », **sans erreur levée** ;<br>- comptes rendus de B : (1) « … 1 refusée(s) par le point, 2 reçue(s) et appliquée(s), **1 proposition(s) acceptée(s) ici, refusée(s) par le point : remise(s) en attente sur ce poste.** » ; (2) et (3), après « prendre acte » : « 0 opération(s) … , **1 objet(s) au statut différent de celui du point (conflit pris en acte, statut non réalignable ici).** » ;<br>- T3e : `a` et `b` = le même objet (même identifiant), `faits` `reference:acknowledge`, `deleted-modified:theirs` ;<br>- MPX : « Colonne Durée : Durée 5d · 5d · 0d » ; dates importées identiques à MC18.<br>Journal : `e2e-1.log` |
| 3 | Mutations M1 à M3 (`mut-q.py`), `rm -rf dist`, build | `rv20-QNG` | build : sortie 0. M1 et M2 compilées (`RV20_JAMAIS` : 2 occurrences dans `dist/main/main.js`), M3 aussi (`Duree` dans `dist/main/main.js`) |
| 4 | **Parcours e2e 2** : `QA_PREUVE=1 sh tests/qualite/avec-trousseau.sh -g "QA-12\|planification MPX" propositions-deux-postes import-mpx` (14:24:51Z–14:25:10Z) | `b668adb` muté | **2 en échec, 1 réussi, sortie 1** :<br>- **QA-12a** échoue l. 378 (« Expected: true, Received: false »). Les comptes rendus (2) et (3) sont réduits aux nombres ; `etatB` reste ≠ `etatA` ;<br>- **QA-12b** échoue l. 387 (« Expected: "pending", Received: "accepted" ») ;<br>- **MPX** réussit : M3 n'est pas probante (voir « Mutations »).<br>Journal : `e2e-2-mut.log` |
| 5 | `git checkout -- src/`, puis `git status --short` | `rv20-QNG` | vide |
| 6 | `rm -rf dist test-results`, build (sortie 0, `RV20_JAMAIS` absent de `dist/main/main.js`) | `rv20-QNG` | build propre pour le parcours de N |
| 7 | Chemin sans trousseau : `TMPDIR=$SP/gen/mc21/qng/t POS_E2E_KEEP_TMP=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts --list` (aucune application lancée) | `rv20-QNG` | sortie 0, « Total: 31 tests in 11 files ». La configuration crée `pos-e2e-run-*/pos-q-home-*/` avec `.cache`, `.config`, `.local/share` et `.local/state`, **sans dossier d'exécution** (`XDG_RUNTIME_DIR` non redirigé). Dossier `t` retiré ensuite (`list-config.log`) |
| 8 | `npx tsc -p tsconfig.node.json --noEmit` (`tests/` compris) | `rv20-QNG` (`b668adb`) | sortie 0 (`tsc.log`) |
| 9 | `npm run verify`, `check-overlaps` | — | non lancés (consigne) ; 0 bloquant selon la coordination |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Commun 1 : fusion de `dc65187` ou plus récent | **fait** | [V] `d269e02` a pour parent `dc65187` ; `ae7147c` fusionne `3292034` |
| Commun 2 : `env.makeApp(...)` | **sans objet** | [V] Q n'ajoute aucun test Vitest |
| Commun 3 : `verify` et `check-overlaps` consignés avec l'heure | **fait** | [V] Fiche, ligne 13:39Z : 2 311 réussis, 30 ignorés ; 94 e2e. C'est égal au `verify` de la coordination sur `dc65187` (`LIVRAISONS.md:1325` : 2311 / 30 ; 94 réussis, 1 ignoré). `check-overlaps` : 0 bloquant, 42 « à examiner » |
| Commun 6 et passage 13 : `HOME` et `XDG_*` redirigés pour tout parcours Electron | **fait** (réserve mineure MC19-Q-4) | **Avec trousseau** : [V code] `avec-trousseau.sh:12-21` (`HOME`, `XDG_CONFIG/CACHE/DATA/STATE_HOME`, `XDG_RUNTIME_DIR` 700, retrait du dossier, code de sortie gardé).<br>[V e2e, lignes 2 et 4] Mes dossiers `$SP/gen/mc21/qng/{home,cache,config,data,run}` (exportés avant le lancement) sont restés **vides** : Electron, Chromium, npx et le trousseau ont écrit dans le dossier du lanceur. Ce dossier est retiré (liste de `/tmp` identique). Le code de sortie 1 est bien rendu.<br>**Sans trousseau** : [V code et ligne 7] `playwright.config.ts:15-23` redirige `HOME` et quatre `XDG_*` dans le dossier de `run-e2e.mjs`, mais **pas `XDG_RUNTIME_DIR`** (MC19-Q-4) |
| MC18-Q-2 : QA-12 arbitrée sans lever d'erreur ; deux attendus séparés ; marque gardée tant que K n'a pas livré | **fait** | [V diff] Fonction commune `transitionDevenueImpossible`. « theirs » passe par `apiRaw` (l. 344) ; un refus est journalisé, puis « acknowledge ». Deux tests, **QA-12a** (l. 373 : X converge, ou un conflit reste ouvert, ou le dernier compte rendu de B dit plus que les nombres) et **QA-12b** (l. 382 : `propB === propA`), chacun marqué.<br>[V e2e, ligne 2] L'arbitrage ne lève plus d'erreur.<br>[V e2e, ligne 4] **Chaque attendu se retourne seul** : M2 n'atteint que QA-12a, M1 que QA-12b.<br>Les marques étaient justes à l'heure de Q (`dc65187`, avant LK14) ; elles ne le sont plus sur l'assemblage (MC19-Q-1) |
| Rejouer QA-12 après la livraison de K | **fait par le relecteur** (Q a poussé avant K) | [V e2e, ligne 2] Sur `b668adb` (K `f171e12`), **QA-12a et QA-12b réussissent**. La proposition est « pending » sur A et sur B ; l'écart d'état de X est dit à chaque synchronisation après « prendre acte ». **QA-10 T3e réussit aussi** (même objet sur les deux postes) |
| MC18-Q-3 : accusé sans « Fait » anticipé | **fait** (forme ; voir MC19-Q-5) | [V] Ligne « 2026-10-01T13:27Z : **LIV-20261001-1330-Q reçu** (revue MC18-Q : levée). Assemblage `dc65187` fusionné. » : sans « Fait ». Le compte rendu est sur une ligne séparée (13:30Z) |
| MC18-Q-4 : § 14 (QA-01 à QA-03 closes) | **fait** | [V] Passage, § 15 (l. 190-191) : « … à l'intégration des correction de QA-04 (QA-01 à QA-03 closes le 2026-09-30, MC18-Q-4) ». Le fond est corrigé ; reste une coquille (MC19-Q-6) |
| MC18-Q-5 : lire la colonne « Durée » du jalon MPX | **fait en partie** (MC19-Q-3) | [V diff] `import-mpx.spec.ts:41-47` : la colonne « Durée » est proposée à la correspondance, avec la destination par défaut « Ne pas importer » (`toHaveValue('')`), et sa ligne contient « 5d ».<br>[V e2e, ligne 2] Ligne lue : « Durée 5d · 5d · 0d ».<br>Mais la valeur du **jalon** (« 0d ») n'est pas vérifiée : seul « 5d » l'est |
| Q-12 « répondue », réponse en vigueur | **fait** | [V] La fiche cite la décision MC18-Q-1 fidèlement (proposition : anomalie livrée à K ; écart d'objet : limite acceptée à condition de rester signalé) |
| Q ne modifie que ses fichiers | **vérifié** | [V] Diff hors des fichiers de Q vide |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC19-Q-1 | **réserve** (chronologie, non imputable à Q ; ne touche pas `npm run verify`, dont la suite Q est exclue) | **Sur l'assemblage qui contient LK14, les trois marques restées font échouer la suite Q en mode normal.** [V e2e, ligne 2] : « 3 failed … Expected to fail, but passed », **sortie 1**, pour QA-10 T3e (marque l. 255), QA-12a (l. 375) et QA-12b (l. 384). Chacun réussit réellement (journaux d'état ci-dessus).<br>C'est le fonctionnement voulu de la marque (« se retourne à la correction ») : K (`f171e12`, 13:45:16Z) a livré la remise « en attente » et le signalement de l'écart **après** le commit de Q (13:39:44Z).<br>QA-10 T3e est levée par effet de K-15 : l'acceptation de B, refusée par le point, repasse « en attente », puis l'acceptation de A est rejouée sur B (même objet). K dit pourtant encore « objet du point absent : dit, non recopié ». Le relecteur de K fait le même constat (MC19-K-7) | **Q**, au passage suivant, sur l'assemblage qui contient `f171e12` :<br>- rejouer et retirer les trois marques ;<br>- écrire une « Clôture » (assemblage, état obtenu) pour QA-12a, QA-12b et QA-10 T3e ;<br>- renommer les tests en « garde » ;<br>- passer QA-12 et QA-10 en « closes ».<br>**Coordination** : intégrer Q avec K en sachant que la suite Q (hors `verify`) reste rouge jusqu'à ce passage, ou demander ce passage avant d'intégrer |
| MC19-Q-2 | mineur (tests) | **QA-12a accepte n'importe quel ajout au compte rendu comme « écart signalé ».** [V code] l. 378 : `!COMPTE_RENDU_NU.test(dernier compte rendu)`. Un autre ajout de K suffirait à faire réussir le test sans que l'écart soit dit, par exemple :<br>- « N en attente (autre compte ou ancien nœud) » ;<br>- « N reçue(s) non appliquée(s) ici » ;<br>- « N objet(s) du point absent(s) ».<br>Q l'a noté « choix réversible, à revoir ». M2 est bien détectée dans ce scénario (ligne 4) | Le texte de K est livré (« objet(s) au statut différent de celui du point ») : exiger un compte rendu qui parle du statut (par exemple `/statut différent/`), ou au moins un compte rendu qui dit l'écart de X |
| MC19-Q-3 | mineur (tests) | **La valeur du jalon dans la colonne « Durée » n'est pas vérifiée.** [V code] `import-mpx.spec.ts:47` : `toContainText('5d')`. La ligne vaut « 5d · 5d · 0d » (ligne 2). Une perte de la valeur « 0d » du jalon (exemples « 5d · 5d ») ne serait pas détectée. MC18-Q-5 portait sur le jalon | `toContainText('5d · 5d · 0d')`, ou une assertion sur « 0d » |
| MC19-Q-4 | mineur (consigne 6) | **Le chemin sans trousseau ne redirige pas `XDG_RUNTIME_DIR`.** [V code, ligne 7] `playwright.config.ts:18-21` ne traite que quatre `XDG_*`. Ici la variable n'est pas définie (GLib se replie sur `XDG_CACHE_HOME`, redirigé) : sans effet dans ce conteneur. Sur un poste où elle est définie (`/run/user/<uid>`), dconf et Chromium y écrivent.<br>De plus, la redirection compte sur `run-e2e.mjs` pour retirer `pos-q-home-*`. Un `npx playwright test --config tests/qualite/…` lancé directement laisse ce dossier dans `/tmp` | Ajouter `XDG_RUNTIME_DIR` (`join(home, 'run')`, mode 700) ; écrire en tête du fichier « toujours par `run-e2e.mjs` » |
| MC19-Q-5 | mineur (forme, suite de MC18-Q-3) | [V] La ligne « 13:30Z : **passage 13** … Fait : … ; vérifié ; … rejouée … » vient **3 minutes** après l'accusé (13:27Z). Elle annonce pourtant tout le passage fait : deux passages Electron, QA-12 rejouée, 147 lignes. Le commit est à 13:39:44Z.<br>[H] La ligne est datée du début du passage et a été écrite à la fin, ou `verify` (indifférent aux fichiers de Q, hors de son périmètre) a tourné en parallèle du travail | Dater une ligne « Fait » à l'heure où elle est écrite |
| MC19-Q-6 | mineur (document) | [V] Passage l. 190-191 : « à l'intégration **des** correction de QA-04 » | « de la correction de QA-04 » |

### Mutations

Mutations faites dans un seul build (ligne 3), sur des scénarios ou des assertions distincts. Le code d'origine a été remis ensuite (`git checkout -- src/`, `git status --short` vide), puis le build a été refait propre (ligne 6). Script : `$SP/gen/mc21/qng/mut-q.py`.

| N° | Mutation | Défaut réintroduit | Résultat (tests de Q, `QA_PREUVE=1`) |
|---|---|---|---|
| M1 | `sync/service.ts:879` : `resetReplicatedDecision` n'est plus appelée pour une acceptation refusée par le point. Le compteur du message est gardé, ce qui rend le message faux mais n'a pas d'effet sur l'assertion | proposition « accepted » sur B, « pending » au point (anomalie MC18-Q-1, avant K-15) | **détectée** par **QA-12b** seul, l. 387 (« Expected "pending", Received "accepted" ») |
| M2 | `sync/service.ts:971` : l'écart de statut n'est plus ajouté au compte rendu | écart d'état de X non dit après « prendre acte » (avant LK14) | **détectée** par **QA-12a** seul, l. 378. Comptes rendus (2) et (3) réduits aux nombres, `etatB` ≠ `etatA`, 0 conflit ouvert |
| M3 | `core/imports/mpx.ts:26` : libellé du champ 40 « Durée » → « Duree » | colonne « Durée » non lue | **non probante (mutation mal ciblée)**. Le libellé de la colonne vient de l'enregistrement 60 du fichier (« 60;Nom;Début;Fin;Durée »), et non de `MPX_TASK_FIELDS`. Le test réussit, la colonne restant « Durée ». Pas de nouvel essai : le budget de trois parcours est atteint. [V code] Une colonne absente ferait échouer l. 44 (libellé introuvable) ; une perte de « 0d » ne le ferait pas (MC19-Q-3) |

**Résultat** : les deux mutations probantes sur deux sont détectées, chacune par l'attendu qui la porte. La séparation demandée par MC18-Q-2 est effective : chaque attendu se retourne seul.

### Vérité du compte rendu

**Conforme [V]**
- **Nombres** : 2 311 / 30 / 94 sont égaux au `verify` de la coordination sur `dc65187`. Q n'ajoute rien à `verify` (« 1 ignoré » e2e omis : détail).
- **Fichiers** : seulement ceux de Q.
- **Redirection** : « `~/.config/Electron` inchangé, aucun dossier temporaire laissé » ; je constate la même chose avec le lanceur de Q (lignes 2 et 4).
- **QA-12, rejeu sur `dc65187`** : « LK13 lève une partie, les deux attendus restent en échec ». C'est cohérent avec l'état relevé à la revue MC18 sur `0f67837` (LK13) : comptes rendus muets, `accepted`/`pending`. M1 + M2 redonnent exactement cet état (ligne 4).
- **MPX** : « Durée … exemples « 5d · 5d · 0d », proposée, non importée » : exact (ligne 2).
- **Passage § 14** : l'origine probable des écritures `/root/…` de son propre conteneur est présentée comme une hypothèse (« probablement ») : invérifiable ici.

**Devenu inexact sur l'assemblage (chronologie, non imputable)** : « les deux attendus restent en échec, marqués » (fiche, `ANOMALIES.md`, passage § 14). Sur `b668adb`, les deux réussissent, et QA-10 T3e aussi (MC19-Q-1).

**À nuancer** : l'heure de la ligne « Fait » (MC19-Q-5).

### Verdict : levée sous réserves

Les cinq demandes du passage 13 sont faites et vérifiées :
- **redirection** de `HOME` et `XDG_*` effective avec le trousseau (preuve par mes dossiers restés vides) ;
- **QA-12** arbitrée sans erreur, avec deux attendus qui se retournent chacun seul (M1, M2) ;
- **MC18-Q-3** et **MC18-Q-4** faites ;
- colonne « Durée » lue.

Q ne modifie que ses fichiers.

**Réserve MC19-Q-1** (non imputable à Q) : sur l'assemblage qui contient LK14, QA-12a, QA-12b et QA-10 T3e réussissent réellement. Leurs marques font donc échouer la suite Q en mode normal (3 échecs « Expected to fail, but passed », sortie 1). Ce n'est pas bloquant pour `npm run verify`, qui exclut la suite Q. Q doit retirer ces marques et écrire les clôtures au passage suivant.

Restent des mineurs : MC19-Q-2 (critère de QA-12a trop large), MC19-Q-3 (« 0d » du jalon non vérifié), MC19-Q-4 (`XDG_RUNTIME_DIR` sans trousseau), MC19-Q-5 (heure de la ligne « Fait ») et MC19-Q-6 (coquille).

---

## 2. Chantier N (`b749c4f`) : MC18-N-2

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `git diff dc65187 b749c4f -- tests/e2e/extensions-applied.spec.ts` | lecture | `new BackendApp({ … appName, appVersion, platform, desktop: false, … })` est remplacé par `testEnv().makeApp({ settingsDir: join(s.root, 'preparation'), defaultWorkspacesDir: s.workspaces, defaultUserName: 'Préparation' })`. `backend.dispose()` devient `env.cleanup()`. L'import de `BackendApp` est retiré |
| 2 | Lecture de `tests/helpers/backend.ts` | `b668adb` | `makeApp` applique les mêmes valeurs par défaut que l'ancien appel : `appName` « Project OS », `appVersion` « 0.0.0-test », `platform`, `desktop: false`. Les trois options propres au parcours sont surchargées. `cleanup()` libère l'application et retire le dossier `pos-test-*` (resté vide ici) |
| 3 | `grep -rn "new BackendApp" tests/e2e tests/qualite` | `b668adb` | **aucune occurrence** |
| 4 | **Parcours e2e 3** : `node scripts/run-e2e.mjs tests/e2e/extensions-applied.spec.ts`, avec `HOME` et `XDG_*` sous `$SP/gen/mc21/qng` et `TMPDIR` par défaut (14:25:50Z–14:26:04Z) | `b668adb`, build propre | **3 réussis (11,4 s), sortie 0** : le parcours réel de l'activité (1,4 s) et les deux tests du harnais d'interface. Electron a écrit dans `$SP/gen/mc21/qng/config/Electron` (redirection effective) ; `/tmp` est inchangé (`e2e-3-N.log`) |
| 5 | `git ls-tree` de `dc65187` et `b668adb` | lecture | Aucun autre fichier de N n'est touché ; `src` et `scripts` sont inchangés |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| MC18-N-2 : préparation de l'e2e par `env.makeApp(...)` si le parcours le permet | **fait** | [V] Lignes 1 à 4 : préparation par `testEnv().makeApp`, sans aucun `new BackendApp` dans `tests/e2e`, et parcours réussi sur l'assemblage. C'est exactement la correction proposée à la revue MC18 (`testEnv().makeApp({ settingsDir, defaultWorkspacesDir })`) |
| MC18-N-1 : pour S | **sans objet pour N** | [V] Fiche : « pour S (image et légende du guide) » |
| Commun 1 : fusion de `dc65187` | **fait** | [V] Parent unique `dc65187` |
| Commun 3 : `verify` et `check-overlaps` avec l'heure | **fait** (verify déclaratif) | [V] Fiche : `verify` fini à 13:36:52Z, 2311 / 30 ; 94 réussis, 1 ignoré. C'est **égal** à la coordination sur `dc65187` (N n'ajoute aucun test). `check-overlaps` à 13:37:43Z : 0 bloquant |
| Commun 5 : accusé réduit | **fait** | [V] « ### 2026-10-01T13:28Z — LIV-20261001-1330-N reçu (`dc65187` fusionnée ; MC18 levée ; MC18-N-2) », sans « Fait » |
| Commun 6 : redirection pour les parcours Electron | **déclaré** ; invérifiable dans le conteneur de N | [H] La fiche cite `HOME` et quatre `XDG_*`, mais pas `XDG_RUNTIME_DIR`. Pour mon parcours, la redirection est faite (ligne 4) |

### Nouveaux constats

Aucun. Seule information : comme avant la relance, `env.cleanup()` n'est pas dans un `finally`. Un échec de la préparation laisse donc le dossier `pos-test-*` dans le dossier temporaire du passage, que `run-e2e.mjs` retire de toute façon. Le comportement est inchangé et sans conséquence.

### Mutations

Sans objet : MC18-N-2 change la préparation d'un test, sans garde-fou nouveau. La garde de cadrage de la capture a déjà été éprouvée par mutation à MC18 (N1). Le budget de trois parcours e2e est atteint.

### Vérité du compte rendu

- [V] « Plus aucun `new BackendApp` dans `tests/e2e` » : exact (ligne 3).
- [V] « `env.cleanup()` remplace `backend.dispose()` (et retire le dossier `pos-test-` du helper) » : exact (lignes 1 et 2).
- [V] Nombres du `verify` : égaux à la coordination.
- [V] Ordre des heures cohérent : accusé 13:28Z, `verify` fini à 13:36:52Z, parcours non root à 13:37:36Z, `check-overlaps` à 13:37:43Z, commit à 13:37:49Z. [H] Le travail (5 lignes de test) a dû être fait dans la minute de l'accusé si `verify` dure environ 9 minutes comme chez la coordination : c'est serré mais plausible.

### Verdict : levée

MC18-N-2 est fait comme proposé, et le parcours réussit sur l'assemblage d'essai. Aucun code du produit n'est modifié ; la fiche est exacte.

---

## 3. Chantier G (`d1fd73a`) : accusé seul

### Commandes et résultats exacts

| # | Commande | Résultat |
|---|---|---|
| 1 | `git diff --stat dc65187 d1fd73a` | `docs/chantiers/G-studio-2.md` seul (+1) ; rien dans `src`, `tests` ou `scripts` |
| 2 | `git ls-tree -r --name-only dc65187 -- tests/unit tests/unit-web tests/integration \| grep '\.test\.ts$' \| wc -l` (motifs de `vitest.config.mts`) | **208** fichiers |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Aucune relance : fusion de l'assemblage, accusé, disponible | **fait** | [V] Parent unique `dc65187`. Fiche l. 360 : « 13:28 — G : LIV-20261001-1330-G reçu (MC18 levée, aucune relance ; revue lue ; MC18-G-1 : les comptes de fichiers citent désormais les ignorés) ; fusion de `dc65187` ; disponible » |
| MC18-G-1 (noté) | **pris en compte** | [V] « Vitest 207 fichiers réussis et 1 ignoré sur 208 » : 208 fichiers inclus (ligne 2). [H] Le fichier ignoré n'est pas vérifiable sans `verify` (même hypothèse qu'à MC18) |

### Nouveaux constats

Aucun.

### Mutations

Sans objet (fiche seule).

### Vérité du compte rendu

- [V] Nombres : 2311 tests réussis et 30 ignorés ; 94 e2e réussis, 1 ignoré. C'est identique au `verify` de la coordination sur `dc65187`. Le total de 208 fichiers est exact.
- [V] Heures : accusé 13:28 ; `verify` « vérifié à 13:37 UTC » ; commit à 13:37:15Z. Ordre cohérent.
- [H] « HOME et XDG_* redirigés vers un dossier temporaire, retiré ensuite » : invérifiable ici.

### Verdict : levée

L'accusé est exact et aucun fichier du produit n'est modifié. MC18-G-1 est pris en compte.

---

## Suites données par la coordination (2026-10-01)

- **Q** (`ae7147c`, verdict « levée sous réserves ») : intégré. QA-12 en deux attendus, chacun gardé seul ; lanceur de Q qui redirige HOME et XDG ; MC18-Q-3, Q-4 faits. **MC19-Q-1** (réserve, non imputable à Q : K a poussé après lui) : avec la relance de K intégrée, QA-12a, QA-12b et QA-10 T3e **réussissent** et leurs marqueurs `anomalie()` les comptent en échec ; `npm run verify` n'exécute pas la suite qualité, l'intégration n'est donc pas bloquée. **Demande à Q** (passage 14) : retirer les trois marqueurs, écrire les clôtures de QA-12 et QA-10 T3e avec la preuve ; MC19-Q-2 (QA-12a : vérifier le texte exact de l'écart signalé), MC19-Q-3 (« 0d » du jalon), MC19-Q-4 (XDG_RUNTIME_DIR sans trousseau), MC19-Q-5, Q-6.
- **N** (`b749c4f`, levée) et **G** (`d1fd73a`, levée) : intégrés ; aucun constat.
- **Écritures hors du dossier de travail** : parcours e2e dans le dossier temporaire par défaut, chemins de socket sous `$SP` trop longs (déjà noté) ; dossiers retirés par les outils, `/root/.config/Electron` et `/root/.cache/dconf` inchangés.
