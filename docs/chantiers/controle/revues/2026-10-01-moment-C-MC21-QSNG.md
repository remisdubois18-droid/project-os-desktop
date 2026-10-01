# Vérification ciblée de levée : chantiers Q, S, N et G, relance MC20 (LIV-20261001-1650-Q : passage 15, MC20-Q-1, Q-2, Q-4 ; -S : alignement du guide sur `STATUS.md` de `6ee17da` (MC20-S-1, S-2) ; -N et -G : accusés seuls)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 17:50Z à 18:02Z environ (`date -u`).

**Lecture seule.** Sur le dépôt principal, je n'ai fait ni commit, ni push, ni checkout, ni écriture. Seules opérations :
- lectures (`git log`, `git diff`, `git show`, `git merge-base`, `git ls-tree`, `git ls-remote` à 17:58:54Z) ;
- ajout puis retrait du worktree jetable `$SP/rv22-QSNG`, détaché sur l'assemblage d'essai **`9e75287`** (`mc23-essai`), `node_modules` partagé par lien ; retrait par `git worktree remove --force` puis `git worktree prune` (le `node_modules` partagé est intact). Le dépôt principal reste sur `6ee17da`, `git status` vide.

Aucun fichier d'essai n'a été créé dans le worktree. Le script des mutations et le contrôle hors ligne de l'expression régulière sont copiés dans `$SP/gen/mc23/essais-QSNG.test.ts.txt` (et `$SP/gen/mc23/QSNG/mut-q.py`). La source mutée a été remise (`git checkout -- src/`, `git status --short` vide) ; `dist/` et `test-results/` ont été supprimés. Journaux : `$SP/gen/mc23/QSNG/logs/`.

**Écritures et parcours Electron.**
- Avant tout build, parcours ou `npx` : `HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_CONFIG_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` (700) et `npm_config_cache` exportés vers `$SP/gen/mc23/QSNG/{home,cache,data,config,state,run,npm-cache}`.
- Parcours à deux postes : **lanceur de Q lui-même** (`sh tests/qualite/avec-trousseau.sh`), avec `PATH` et `LD_LIBRARY_PATH` vers les binaires du trousseau extraits par un relecteur précédent (`$SP/gen/mc18/kr/root`, aucune installation). Le lanceur redirige à son tour `HOME`, `XDG_*` et `npm_config_cache` vers son dossier `mktemp -d`, retiré à la fin.
- `TMPDIR` laissé par défaut (`/tmp`) pour les parcours Electron (chemins de socket trop longs sous `$SP`, constaté aux revues MC18 à MC20). Les dossiers `/tmp/tmp.*` du lanceur et `/tmp/pos-e2e-run-*` de `run-e2e.mjs` ont été retirés par les outils.
- Contrôles :
  - liste de `/tmp` avant et après mes parcours : **identique**, sauf un cache de Vite (`/tmp/PEdMfl_…/ssr`, créé à 17:57:56Z par mon Vitest lancé à 17:57:55Z), **que j'ai retiré**. Les autres dossiers apparus (`/tmp/XhtsvD0…` à 17:53:06Z, `/tmp/3gGbPX…` à 17:58:26Z) correspondent aux Vitest du relecteur de K (départs 17:53:06 et 17:58:25 dans `$SP/gen/mc23/rv22-K/`) ; `pos-test-*` venaient et sont partis avec d'autres relecteurs ;
  - `/root/.config/Electron` (16:42:21Z) et `/root/.cache/dconf/user` (16:42:57Z) : inchangés pendant ma session ;
  - mes dossiers de redirection : `data/keyrings` et `run/dbus-1` viennent de mon essai de diagnostic du trousseau (ci-dessous), `npm-cache/_logs` de `npx` ; rien d'autre ;
  - aucun processus `gnome-keyring`, `dbus-daemon`, `electron` ni `Xvfb` de mes parcours n'est resté actif.
- **Transparence** : après l'échec du premier lancement (MC21-Q-3), j'ai lancé un diagnostic du trousseau dans `$SP/gen/mc23/QSNG/kdbg` (retiré ensuite), puis `pkill -f gnome-keyring-daemon` pour arrêter son démon (17:53Z). Cette commande vise tout processus de ce nom : aucun autre n'était visible juste après (`ps`), et aucun autre relecteur de ce moment n'emploie le trousseau d'après `$SP/gen/mc23/` (le relecteur de K lançait Vitest à cette minute). Je le signale sans pouvoir l'exclure tout à fait.

**Têtes vérifiées** (`git ls-remote` à 17:58:54Z : inchangées ; assemblage `claude/cool-curie-c6snmd` = `6ee17da`)

- **Q** : `85ae6ec` (17:02:55Z), sur `claude/chantier-q-qualite`. Deux commits depuis l'assemblage :
  - `37acbb3` (17:02:55Z ; parent `d0d6e65`), le passage 15 ;
  - `85ae6ec`, la fusion de `6ee17da` (`d0d6e65..6ee17da` ne touche que `LIVRAISONS.md`).

  `git diff --stat 6ee17da 85ae6ec` : 4 fichiers, +15/−4, tous de Q (`docs/chantiers/Q-qualite.md`, `docs/qualite/ANOMALIES.md`, `docs/qualite/passage-2026-09-30.md`, `tests/qualite/propositions-deux-postes.spec.ts`). Le diff `-- src scripts` est **vide**. `2fb144d` (tête précédente) est ancêtre : aucun historique réécrit. Dans l'assemblage d'essai, `tests/qualite`, `docs/qualite` et la fiche sont identiques à `85ae6ec`.
- **S** : `030aea5` (17:00:48Z), un seul commit, parent `d0d6e65`. 76 fichiers : 14 chapitres, `README.md`, `etats.md`, la fiche, et 59 images modifiées (aucune ajoutée ni retirée). Rien hors de `docs/guide/` et de la fiche ; `verifier-guide.mjs` inchangé. `b91631e` est ancêtre. Dans l'assemblage d'essai, `docs/guide` et la fiche sont identiques à `030aea5`.
- **N** : `dc3a4ad` (17:00:44Z), parent `d0d6e65`. Un seul fichier, `docs/chantiers/N-extensions-code.md` (+3). `67ba0a8` est ancêtre.
- **G** : `78a02d6` (17:00:12Z), parent `d0d6e65`. Un seul fichier, `docs/chantiers/G-studio-2.md` (+1). `b47fb80` est ancêtre.
- **Assemblage d'essai `9e75287`** : `docs/STATUS.md` y est **identique** à celui de `6ee17da` (et de `d0d6e65`) (`diff -q`). Il contient les relances de ce tour de K (`cdccdef`), M (`d1b0b4d`), R (`3f9f10c`, avec `4964b6e`) et P (`1407805`), qui changent `src/` (voir MC21-S-1).

---

## 1. Chantier Q (`85ae6ec`) : passage 15

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `node scripts/build.mjs` (17:52:44Z) | `rv22-QSNG` (`9e75287`) | sortie 0, « Build terminé : dist/ » (`build1.log`) |
| 2 | Premier lancement : `sh tests/qualite/avec-trousseau.sh` (17:52:52Z) | `9e75287` | **sortie 1, aucun test lancé** : « secret-tool: The name org.freedesktop.secrets was not provided by any .service files » (`e2e-1a-echec-lancement.log`). Voir MC21-Q-3 |
| 3 | **Parcours e2e 1, mode normal, suite Q complète** (sans `QA_PREUVE`, à deux instances avec trousseau) : `sh tests/qualite/avec-trousseau.sh` (17:53:36Z–17:56:05Z) | `9e75287` | **« 31 passed (2.4m) », sortie 0** ; 30 « ✓ » et 1 « ✘ » = QA-04, échec attendu (`test.fail()`), compté parmi les « passed » ; **aucun « Expected to fail, but passed »**, aucun « failed ».<br>`propositions-deux-postes.spec.ts` : **13 sur 13** (parcours de la proposition ; QA-07 ; QA-08 ×4 ; QA-09 ; QA-10 RJ2t, RJ2c, T3e ; QA-11 ; QA-12a ; QA-12b).<br>Journaux relevés :<br>- `QA-12 état` : `etatA` « a_faire », `etatB` « en_cours », `propA` et `propB` « pending », `ouvertsB` 0 ; messages (2) et (3) : « … 1 objet(s) au statut différent de celui du point (conflit pris en acte, statut non réalignable ici). » ;<br>- T3e : `a` et `b` = le même objet (`01a0f89b-…`), `faits` `reference:acknowledge`, `deleted-modified:theirs` ;<br>- MPX : « Colonne Durée : Durée 5d · 5d · 0d ».<br>Journal : `e2e-1-normal.log` |
| 4 | Mutations QM1 à QM3 (`mut-q.py`, choisies à l'exécution par `QSNG_MUT`), `rm -rf dist`, build | `rv22-QSNG` | build : sortie 0 ; `QSNG_MUT` présent dans `dist/main/main.js` et `dist/point/point.js` (`build-mut.log`) |
| 5 | **Parcours e2e 2** : QA-12a seul, trois lancements : `QSNG_MUT=<m> sh tests/qualite/avec-trousseau.sh -g "QA-12a" propositions-deux-postes`, m = 1, 2, 3 (17:56:55Z–17:57:16Z) | `9e75287` muté | QM1 : **1 failed** ; QM2 : **1 failed** ; QM3 : **1 passed** (voir « Mutations ») ; `e2e-2-mut-QM{1,2,3}.log` |
| 6 | `git checkout -- src/`, puis `git status --short` | `rv22-QSNG` | vide ; `dist`, `test-results` supprimés |
| 7 | Contrôle hors ligne de l'expression régulière de QA-12a (`node -e`, messages construits comme `sync/service.ts:963-981`) | — | phrase seule : acceptée ; « **11** objet(s) … ici). » : **acceptée** ; phrase suivie de « , 1 objet(s) du point absent(s) … » : **refusée** ; avec `\b1 objet` : « 11 » refusé, « 1 » accepté (`regex-hors-ligne.log`) |
| 8 | `grep -c "anomalie(" tests/qualite/*.spec.ts` ; `grep -n anomalie propositions-deux-postes.spec.ts` | worktree | seule marque restante : `parcours3-reunion-assistee.spec.ts` (QA-04) ; dans `propositions-deux-postes.spec.ts`, « anomalie » n'apparaît plus que dans un commentaire (l. 367) |
| 9 | `npm run verify`, `check-overlaps` | — | non lancés (consigne) ; 0 bloquant selon la coordination |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Commun 1 : fusion de `d0d6e65` ou plus récent | **fait** | [V] `37acbb3` a pour parent `d0d6e65` ; `85ae6ec` fusionne `6ee17da` |
| Commun 2 : `env.makeApp(...)` | **sans objet** | [V] Q n'ajoute aucun test Vitest |
| Commun 3 : `verify` et `check-overlaps` consignés avec l'heure | **fait** (déclaratif) | [V] Fiche, ligne 17:02Z : 2 349 réussis, 30 ignorés ; 95 e2e. C'est égal au `verify` de la coordination sur `d0d6e65` (`LIVRAISONS.md` : 2349 / 30 ; 95 réussis, 1 ignoré). `check-overlaps` : 0 bloquant, 42 « à examiner » |
| Commun 5 : accusé réduit | **fait** | [V] « 2026-10-01T16:50Z : **LIV-20261001-1650-Q reçu** (revue MC20-QSNG : levée). Assemblage `d0d6e65` fusionné. » Heure cohérente avec les déclencheurs (16:48Z–16:51Z, `LIVRAISONS.md`) |
| Commun 7 : pas de réécriture | **fait** | [V] `2fb144d` est ancêtre de `85ae6ec`. L'ancienne ligne « 31 réussis, 1 échec attendu » (fiche, l. 348) est gardée et rectifiée par une ligne nouvelle |
| **MC20-Q-1** : QA-12a sur la phrase entière, ou registre précisé | **fait** (nuance : MC21-Q-1) | [V diff] l. 374 : `toMatch(/1 objet\(s\) au statut différent de celui du point \(conflit pris en acte, statut non réalignable ici\)\./)`, conforme au texte produit (`sync/service.ts:978`, phrase finale `.` l. 981). `ANOMALIES.md` : « Le test exige cette phrase entière, parenthèse comprise (MC19-Q-2 ; expression régulière élargie à toute la phrase le 2026-10-01, MC20-Q-1) ».<br>[V mutation QM1, ligne 5] Une parenthèse raccourcie (« (conflit pris en acte) »), que l'ancienne expression acceptait, fait échouer QA-12a.<br>Seul le début de la phrase reste ouvert : « 11 objet(s) … » passe (QM3, MC21-Q-1) |
| **MC20-Q-2** : « 31 tests, échec attendu compris » | **fait** | [V diff] `passage-2026-09-30.md` § 15 : « **31 tests conformes, dont 1 échec attendu** (QA-04 …) ; Playwright affiche « 31 passed » ». Fiche 16:54Z : « 31 tests conformes dont 1 échec attendu (QA-04) ».<br>[V ligne 3] Sur l'assemblage d'essai : « 31 passed », dont 30 « ✓ » et QA-04 « ✘ » attendu. Le décompte est exact |
| MC20-Q-3 (noté) : durée de la suite | **fait** | [V] Fiche 16:54Z : « durée 135 s (MC20-Q-3) ». Ma suite complète : 2,4 min (≈ 144 s) sur `9e75287` : cohérent |
| **MC20-Q-4** : import inutilisé | **fait** | [V diff] l. 12 : `import { api, apiRaw, equipeDeuxPostes, nav, type EquipeDeuxPostes } from './aides';` ; aucun appel `anomalie(` restant dans le fichier (ligne 8) ; le fichier est chargé et ses 13 tests passent (ligne 3) |
| Rejouer `propositions-deux-postes.spec.ts` à deux instances avec trousseau, mode normal, sur l'assemblage d'essai | **13 réussis sur 13** | [V ligne 3] Suite complète : 31 passed, sortie 0, **aucun « Expected to fail, but passed »** |
| Q ne modifie que ses fichiers | **vérifié** | [V] 4 fichiers de Q ; diff `-- src scripts` vide |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC21-Q-1 | mineur (test) | **Début de phrase non borné.** [V mutation QM3, ligne 5] Un compte rendu qui dit « **11** objet(s) au statut différent de celui du point (conflit pris en acte, statut non réalignable ici). » alors qu'un seul objet diffère **satisfait QA-12a** (1 passed) : l'expression commence par `1 objet`, que « 11 objet » contient. [V ligne 7] `\b1 objet…` refuse « 11 » et accepte « 1 ». La phrase du registre (« Le test exige cette phrase entière ») dit donc un peu plus que le test : le nombre n'est pas tenu | `/\b1 objet\(s\) au statut …/` (ou `/, 1 objet\(s\) …/`) |
| MC21-Q-2 | information (test) | **Le point final lie la phrase à la fin du message.** [V ligne 7] Les parties du compte rendu sont jointes par « , » et seule la dernière est suivie de « . » (`sync/service.ts:963-981`). Si un objet du point manquait aussi sur B, la partie « … objet(s) du point absent(s) de ce poste … » suivrait l'écart de statut (l. 980), et QA-12a échouerait alors que l'écart est bien dit. Sans effet dans le scénario actuel (aucun objet manquant) | Terminer l'expression par `[.,]` au lieu de `\.` |
| MC21-Q-3 | information (outil de test) | **Lanceur du trousseau : premier lancement en échec.** [V ligne 2] À 17:52:52Z, `avec-trousseau.sh` sort en 1 sans lancer de test (« The name org.freedesktop.secrets was not provided by any .service files ») ; les quatre lancements suivants (ligne 3 et ligne 5) réussissent. [H] Course entre le démarrage de `gnome-keyring-daemon` et le `secret-tool store` qui le suit immédiatement : mon diagnostic, avec une attente d'une seconde, réussit ; la copie du relecteur (`$SP/gen/mc18/kr/trousseau.sh`) a une boucle de 10 essais pour cette raison | Boucle d'essais sur `secret-tool store` (10 × 1 s), comme la copie du relecteur |

### Mutations

Un seul build pour les trois mutations, choisies à l'exécution par la variable `QSNG_MUT` (transmise par `run-e2e.mjs` et `equipeDeuxPostes` à Electron). Chaque mutation a son propre lancement de QA-12a (ligne 5). Code d'origine remis ensuite (`git checkout -- src/`, `git status --short` vide). Script : `$SP/gen/mc23/essais-QSNG.test.ts.txt`.

| N° | Mutation (`sync/service.ts:978`) | Défaut réintroduit | Résultat (garde de Q, mode normal) |
|---|---|---|---|
| QM1 | parenthèse finale raccourcie : « (conflit pris en acte) » | phrase incomplète, que l'ancienne expression (MC20) acceptait | **détectée** par QA-12a, l. 374 : « Expected pattern: /… \(conflit pris en acte, statut non réalignable ici\)\./ ; Received string: "… 1 objet(s) au statut différent de celui du point (conflit pris en acte)." » |
| QM2 | écart dit **une seule fois** par processus | l'écart n'est plus dit « à chaque synchronisation » | **détectée** par QA-12a : messages (2) avec l'écart, (3) sans ; « Received string: "0 opération(s) envoyée(s), 0 refusée(s) par le point, 0 reçue(s) et appliquée(s)." » |
| QM3 | nombre faux : `statusGaps + 10` (« 11 objet(s) ») | compte des objets en écart faux | **non détectée** : 1 passed ; messages (2) et (3) : « 11 objet(s) au statut différent … ». Voir MC21-Q-1 |

**Résultat** : 2 mutations sur 3 détectées. La phrase est désormais exigée jusqu'à sa parenthèse et à son point (MC20-Q-1 levé), à chaque synchronisation. Le nombre « 1 » n'est pas borné à gauche (mineur MC21-Q-1).

### Vérité du compte rendu

**Conforme [V]**
- **Fichiers** : seulement ceux de Q ; diff `src`, `scripts` vide.
- **Nombres du `verify`** : 2 349 / 30 / 95, égaux à la coordination sur `d0d6e65`.
- **Décompte de la suite** : « 31 tests conformes dont 1 échec attendu (QA-04) » : exact (ligne 3). « durée 135 s » : cohérent avec mes 2,4 min. « aucun dossier temporaire laissé » : c'est aussi ce que je constate avec le lanceur.
- **Heures** : accusé 16:50Z (déclencheurs 16:48Z–16:51Z), passage 16:54Z, « avant poussée » 17:02Z, commit 17:02:55Z : dans l'ordre, aucune heure postérieure au commit.

**À nuancer** :
- « Le test exige cette phrase entière » : sauf le début du nombre (MC21-Q-1).
- [H] Entre l'accusé (16:50Z) et la ligne « Vérifié » (16:54Z), il y a 4 min pour la fusion, quatre petites modifications, un build et la suite complète de 135 s. C'est serré mais plausible, vu la taille des modifications. Le `verify` (9 min chez la coordination) va ensuite de 16:54Z à 17:02Z environ : cohérent.
- Information : d'anciennes lignes du journal gardent la même forme ambiguë (« 6 tests réussis dont 3 échecs attendus », l. 227 ; « 12 réussis, 2 échecs attendus », l. 272). C'est l'historique ; MC20-Q-2 ne visait que le passage 14.

### Verdict : levée

Tous les points de la relance sont faits et vérifiés :
- **MC20-Q-1** : l'expression porte sur la phrase, parenthèse et point compris ; une parenthèse altérée est détectée (QM1), un écart dit une seule fois aussi (QM2).
- **MC20-Q-2** : décomptes rectifiés, exacts sur l'assemblage d'essai (31 passed, dont l'échec attendu de QA-04).
- **MC20-Q-4** : import retiré.

Sur l'assemblage d'essai `9e75287`, `propositions-deux-postes.spec.ts` est **entièrement vert en mode normal, à deux instances avec trousseau (13 sur 13)**, et la suite Q complète donne 31 passed, sans aucun « Expected to fail, but passed ». Restent un mineur de test (MC21-Q-1 : « 11 objet(s) » accepté) et deux informations (MC21-Q-2, Q-3).

---

## 2. Chantier S (`030aea5`) : alignement du guide sur `STATUS.md` de `6ee17da`

### Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `node docs/guide/verifier-guide.mjs` (vers 17:59Z, sans `test-results/`) | `rv22-QSNG` (`9e75287`) | « Guide : liens et images valides (**103 images citées, 2.72 Mo** ; **42 états identiques à STATUS.md**). » ; **code 0** (`verifier-guide.log`) |
| 2 | `git ls-tree -r -l HEAD docs/guide/images` (somme) | worktree | **103 images, 2 853 682 octets = 2,72 Mio** |
| 3 | `git diff d0d6e65 030aea5` (textes) ; `git diff --name-status … -- docs/guide/images` | dépôt (lecture) | 17 fichiers de texte (+35/−24) ; 59 images « M », aucune « A » ni « D ». Les en-têtes des 14 chapitres, du sommaire et de `etats.md` citent `d0d6e65` (son `STATUS.md` est identique à celui de `6ee17da` et de `9e75287`) |
| 4 | `git show 6ee17da:docs/STATUS.md`, lignes UC-06, UC-21, UC-39, UC-42 ; `diff -q` avec `STATUS.md` de `9e75287` | dépôt, worktree | identiques ; textes cités dans « Points » |
| 5 | Lecture du produit à `6ee17da` et à `9e75287` : `main/secret-clipboard.ts:5, 28, 51-87` ; `PromoteWizard.tsx:433, 437-438` ; `core/access/masking.ts:9-10` ; `portfolio/export-vsdx.ts:3, 29` ; `connectors/files.ts:96-98, 205, 214, 268` ; `imports/service.ts:314-315` (9e75287) | dépôt, worktree | voir « Points » et MC21-S-1, S-2 |
| 6 | `npx vitest run --no-cache tests/unit/secret-clipboard.test.ts tests/integration/portfolio-export-vsdx-droits.test.ts tests/integration/access-portfolio-export.test.ts tests/unit/connectors-guards.test.ts` (17:57:55Z) | `9e75287` | **4 fichiers, 24 tests réussis**, sortie 0 (`vitest-S.log`), dont « copie, puis efface au bout du délai si le secret est encore là », « n'efface jamais un texte copié ensuite par la personne », « Lou (Alpha seulement) : rien de Beta dans le fichier » |
| 7 | Images lues avec l'outil Read : `j02-analyse-conflit.webp` (avant `d0d6e65`, après `030aea5`) et `team-setup-02-jeton.webp` (après) | `$SP/gen/mc23/QSNG/img/` | j02 : même écran, défilement un peu différent ; heure affichée « 01/10/2026 15:08 » avant, « **16:55** » après. team-setup-02 : fenêtre « Jeton du compte Bob », bouton **Copier le jeton**, note « Le jeton peut aussi être sélectionné en un clic et copié au clavier (Ctrl+C) ; l'application ne l'efface alors pas. Une fois copié, il passe par le presse-papiers du système … », mot pour mot comme `PromoteWizard.tsx:437-438` |
| 8 | `grep` dans `docs/guide/*.md` : « MC19-K-8 », « MC19-M-5 », « apparaît encore », « vidé à la fermeture », « MC19-R-1 », « conflit », « en attente », « droit retiré », « celle du point », « `.vsd` » | worktree | anciennes limites absentes ; « MC19-R-1 » seulement à `10-import.md:13` ; aucun texte du guide sur les conflits de synchronisation ; aucun « `.vsd` » |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| **MC20-S-1, UC-21** : objet d'un projet non lisible masqué dans l'onglet **et** le `.vsdx` | **fait** | [V] `07-portefeuille.md:10` : « depuis le moment C MC20, un élément d'un projet que le compte ne lit pas est masqué (« élément d'un projet non accessible », ni référence, ni titre, ni projet) dans l'onglet et dans le fichier `.vsdx` ; **limite** (MC20-K-2) : l'onglet montre encore le statut du projet illisible et un bouton qui mène au refus ». Conforme à `STATUS.md` de `6ee17da` (UC-21, « moment C MC20 … dans l'onglet … **et dans le fichier `.vsdx`** … **limites** : l'onglet montre encore le statut du projet illisible et un bouton qui mène au refus (MC20-K-2) ») et au produit : `MASKED_ITEM_LABEL` (`masking.ts:9`), export par l'appel imbriqué de `portfolio.dependencies` (`export-vsdx.ts:29`), test `portfolio-export-vsdx-droits` vert (ligne 6). L'ancienne limite MC19-K-8 est retirée (ligne 8) |
| **MC20-S-1, UC-39** : classeur à fin vide lu, écriture refusée | **fait** | [V] `12-connecteurs-assistants.md:44-47` : « Depuis le moment C MC20, un classeur dont la fin n'est faite que de lignes vides est lu comme complet. **Limite** (`STATUS.md`, UC-39, MC20-M-1) : toute écriture dans un tel classeur est refusée, même s'il est petit (lu, mais il ne se synchronise pas), et ce refus est présenté comme une erreur, sans plan ni historique (MC20-M-2) ». Conforme à `STATUS.md` (UC-39, « moment C MC20 … classeur à fin vide lu comme complet … **limite** (MC20-M-1) : toute écriture dans un tel classeur est refusée, même petit … refus présenté comme une erreur, sans plan ni historique (MC20-M-2) ») et au produit de `6ee17da` (`files.ts:96-98`, `:205` : coupe acceptée seulement si `blankTail` ; `:268` : écriture refusée). L'ancienne limite MC19-M-5 est retirée (ligne 8) |
| **UC-06** : la limite MC19-R-1 **reste** | **fait** | [V] `10-import.md:13`, inchangé sauf l'en-tête : « **limite** (MC19-R-1) : un classeur de moins de 5 000 lignes de données, mais mis en forme jusqu'à plus de 10 000 lignes, est encore refusé ». Conforme à `STATUS.md` de `6ee17da` (UC-06 : « **limite** (MC19-R-1) … ; **moment C MC20** : la relance de R qui le lève (`4964b6e`) **n'est pas intégrée** ») |
| **UC-42** : réserves MC19-K-1, K-2 levées | **fait** (rien à changer) | [V ligne 8] Aucun texte du guide ne décrit les conflits de synchronisation ni la remise « en attente » ; la fiche de S le dit (« aucun texte du guide n'en dépendait ») : exact. L'état UC-42 recopié (`etats.md:50`) est identique à `STATUS.md` (ligne 1) |
| **MC20-S-2** : jeton copié effacé après 60 s, s'il est encore dans le presse-papiers | **fait** | [V] `13-comptes-equipe.md:85-86` : « bouton **Copier le jeton** : le jeton est effacé du presse-papiers après 60 s, à la fermeture du panneau ou de l'application, s'il s'y trouve encore ». Conforme au produit : `SECRET_CLEAR_AFTER_SECONDS = 60` (`secret-clipboard.ts:28`) ; effacement seulement si le contenu a encore l'empreinte du secret (`:79`) ; fermeture de l'application (`:100-123`) ; texte de l'écran (`PromoteWizard.tsx:433`) ; tests unitaires verts (ligne 6). Le guide en dit plus que `STATUS.md` (« vidés à la fermeture du panneau ») : c'est ce que demandait la coordination, et c'est vrai du produit |
| Contrôle d'alignement (42 états identiques), images | **fait** | [V lignes 1, 2] code 0 sur l'assemblage d'essai ; 103 images, 2,72 Mio |
| Aucune fonction absente décrite | **conforme** | [V lignes 5, 6] Chaque phrase changée correspond à du code présent à `6ee17da` : masque de l'onglet et de l'export, lecture d'un classeur à fin vide et refus d'écriture, délai de 60 s. UC-23 : rien d'annoncé sur les `.vsd` non intégrés (ligne 8) |
| Images régénérées cohérentes | **conforme** | [V ligne 7] Les images lues montrent l'écran du produit ; l'heure affichée (16:55) tombe entre l'accusé (16:51Z) et la ligne « Vérifié » (17:00Z) : captures refaites sur `d0d6e65` [H : par les e2e du `verify`]. Le texte de la note du jeton à l'image est celui du produit |
| Commun 1, 3, 5, 6, 7 | **fait** (`verify` déclaratif) | [V] Parent `d0d6e65` ; `b91631e` ancêtre. Fiche : accusé « 16:51Z » (déclencheurs 16:48Z–16:51Z) ; « Vérifié (17:00Z) : `npm run verify` code 0 (2349 tests, 30 ignorés ; 95 e2e, 1 ignoré ; `HOME`, `XDG_*`, `npm_config_cache` redirigés) » : égal à la coordination. `check-overlaps --chantier S` : 0 bloquant |

### Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC21-S-1 | information | **Trois limites du guide sont déjà levées ou changées dans le produit de l'assemblage d'essai** (même nature que MC20-S-1). Le guide est conforme à `STATUS.md` de `6ee17da`, identique dans `9e75287`, comme demandé. Mais les relances de ce tour changent le produit :<br>(a) **UC-06, MC19-R-1** : R lit comme complète une feuille coupée suivie seulement de lignes sans valeur (`imports/service.ts:314-315`, `blankTail`) ;<br>(b) **UC-39, MC20-M-1, M-2** : M lit en entier et synchronise une petite feuille, et présente le refus de réécriture dans le plan, inscrit à l'historique (`d1b0b4d`, `connectors/files.ts`, `connectors/service.ts`) ;<br>(c) **UC-21, MC20-K-2** : K remplace le statut du projet illisible par une valeur neutre (« actif ») (`cdccdef`, `core/access/masking.ts`). Il ajoute aussi `isMaskedEnd`, « à employer par l'onglet et l'export », mais [V `git grep isMaskedEnd 9e75287 -- src`] aucun fichier ne l'emploie encore : la partie « bouton qui mène au refus » de la limite peut rester (relève du relecteur de K) | Coordination : citer ces trois passages (`10-import.md:13`, `12-connecteurs-assistants.md:44-47`, `07-portefeuille.md:10`) dans la prochaine relance de S, après la mise à jour de `STATUS.md` |
| MC21-S-2 | information | **UC-42 : copie au clavier non dite.** [V ligne 7] L'écran (et l'image du guide) dit : « Le jeton peut aussi être sélectionné en un clic et copié au clavier (Ctrl+C) ; l'application ne l'efface alors pas ». Le guide ne le dit pas. Sa phrase n'est pas fausse : elle porte sur le bouton | Ajouter : « copié au clavier (Ctrl+C), il n'est pas effacé par l'application » |

### Mutations

Aucune : S n'ajoute ni ne modifie de garde-fou ; `verifier-guide.mjs` est inchangé (8 mutations à MC17). Le contrôle d'alignement a été rejoué sur l'assemblage d'essai (ligne 1). Les phrases ont été comparées au code du produit et à ses tests (lignes 5, 6), et des images à l'écran du produit (ligne 7).

### Vérité du compte rendu

Entrée « 2026-10-01T16:51Z » de `docs/chantiers/S-guide.md`.

**Conforme [V] :**
- « Assemblage `d0d6e65` fusionné ; aucun état UC changé » : parent `d0d6e65` ; 42 états identiques.
- MC20-S-1 (UC-21 et limite MC20-K-2 ; UC-39, MC20-M-1, M-2 ; UC-06, MC19-R-1 gardée ; UC-42, K-1 et K-2 sans texte dépendant ; UC-23 rien d'annoncé) et MC20-S-2 : exacts (voir « Points »).
- « images refaites (103, 2,72 Mio) » et « `verifier-guide.mjs` OK (42 états identiques) » : exacts (lignes 1 et 2). Le commit change 59 des 103 images ; les autres sont identiques à l'octet.
- Nombres du `verify` : égaux à la coordination sur `d0d6e65`.
- Heures : accusé 16:51Z, « Vérifié (17:00Z) », commit 17:00:48Z. Aucune heure n'est postérieure au commit.

**Non vérifié [H] :**
- `verify` et `check-overlaps` de 17:00Z, non rejoués (consigne).
- Chronologie : un commit environ 10 min après l'accusé (16:51Z → 17:00:48Z), qui contient le `verify` (9 min chez la coordination). Les textes ont donc été écrits pendant le `verify`, dont les e2e ont produit les captures (heure 16:55 à l'écran). C'est serré mais plausible (même constat qu'à MC19 et MC20).

### Verdict : levée

Tous les points de la relance sont faits :
- UC-21 : masquage dans l'onglet et le `.vsdx`, limite MC20-K-2 ;
- UC-39 : classeur à fin vide lu, écriture refusée (MC20-M-1, M-2) ;
- UC-06 : limite MC19-R-1 gardée, comme le dit `STATUS.md` de `6ee17da` ;
- UC-42 : K-1, K-2 sans texte dépendant ; effacement après 60 s, seulement si le jeton est encore là (MC20-S-2).

Le contrôle d'alignement est vert (42 états identiques, 103 images, 2,72 Mio). Chaque phrase changée est conforme à `STATUS.md` de `6ee17da` et au produit, et aucune fonction absente n'est décrite. Restent deux informations : MC21-S-1 (trois limites déjà levées dans l'assemblage d'essai, à reprendre après la mise à jour de `STATUS.md`) et MC21-S-2 (copie au clavier non dite).

---

## 3. Chantier N (`dc3a4ad`) : accusé seul

### Commandes et résultats exacts

| # | Commande | Résultat |
|---|---|---|
| 1 | `git diff d0d6e65 dc3a4ad` | `docs/chantiers/N-extensions-code.md` seul (+3) ; rien dans `src`, `tests` ou `scripts` |
| 2 | `git diff --quiet dc3a4ad 9e75287 -- docs/chantiers/N-extensions-code.md` | identique dans l'assemblage d'essai |
| 3 | `git log --format='%h %p %cI' -1 dc3a4ad` ; `git merge-base --is-ancestor 67ba0a8 dc3a4ad` | parent `d0d6e65`, 17:00:44Z ; tête précédente ancêtre |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Aucune relance : fusion de l'assemblage, accusé réduit, disponible | **fait** | [V] Parent unique `d0d6e65`. Fiche : « ### 2026-10-01T16:51Z — LIV-20261001-1650-N reçu (`d0d6e65` fusionnée ; MC20 levée, aucune relance) » |
| Commun 3 : `verify` et `check-overlaps` avec l'heure | **fait** (déclaratif) | [V] « `npm run verify` fini à 16:59:46Z, sortie 0 (2349 réussis, 30 ignorés ; 95 e2e réussis, 1 ignoré) » : égal à la coordination sur `d0d6e65`. « `check-overlaps --chantier N` (17:00:38Z) : 0 bloquant, 1 « à examiner » (UC-38) » |
| Commun 6 | **déclaré** | [H] « `HOME`, `XDG_*`, `npm_config_cache` redirigés » ; « aucun `/tmp/pos-host-*` » : invérifiable dans le conteneur de N |

### Nouveaux constats

Aucun.

### Mutations

Sans objet (fiche seule).

### Vérité du compte rendu

- [V] Nombres : identiques au `verify` de la coordination (`LIVRAISONS.md` : 2349 / 30 ; 95 / 1).
- [V] Heures, dans l'ordre : accusé 16:51Z (déclencheurs 16:48Z–16:51Z), `verify` fini à 16:59:46Z, parcours non root à 17:00:31Z, `check-overlaps` à 17:00:38Z, commit à 17:00:44Z.
- [H] Avec environ 9 min de `verify`, celui-ci a commencé vers 16:51Z, à la minute de l'accusé : cohérent pour un accusé sans travail.

### Verdict : levée

L'accusé est exact, une seule fiche est modifiée, aucun fichier du produit, et les nombres sont égaux à ceux de la coordination.

---

## 4. Chantier G (`78a02d6`) : accusé seul

### Commandes et résultats exacts

| # | Commande | Résultat |
|---|---|---|
| 1 | `git diff d0d6e65 78a02d6` | `docs/chantiers/G-studio-2.md` seul (+1) ; rien dans `src`, `tests` ou `scripts` |
| 2 | `git ls-tree -r --name-only d0d6e65 -- tests \| grep '\.test\.ts$'`, par dossier (motifs de `vitest.config.mts` : `tests/unit`, `tests/unit-web`, `tests/integration`) | 99 + 2 + 112 = **213** fichiers |
| 3 | `git diff --quiet 78a02d6 9e75287 -- docs/chantiers/G-studio-2.md` ; `git merge-base --is-ancestor b47fb80 78a02d6` | identique dans l'assemblage d'essai ; tête précédente ancêtre |

### Points de la relance

| Point | État | Preuve |
|---|---|---|
| Aucune relance : fusion de l'assemblage, accusé, disponible | **fait** | [V] Parent unique `d0d6e65` (17:00:12Z). Fiche : « 2026-10-01 16:51 — G : LIV-20261001-1650-G reçu (MC20 levée, aucun constat ; revue lue, suites comprises) ; fusion de `d0d6e65` ; disponible » |
| Commun 3 : `verify` et `check-overlaps` avec l'heure | **fait** (déclaratif) | [V] « Vérifié à 17:00 UTC … Vitest 212 fichiers réussis et 1 ignoré sur 213, 2349 tests réussis et 30 ignorés ; e2e 95 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement ». Les 213 fichiers sont exacts (ligne 2) ; les nombres sont égaux à la coordination |
| Commun 6 | **déclaré** | [H] « HOME, XDG_CONFIG/CACHE/DATA/STATE_HOME, XDG_RUNTIME_DIR en 700 et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite » : invérifiable ici |

### Nouveaux constats

Aucun.

### Mutations

Sans objet (fiche seule).

### Vérité du compte rendu

- [V] Nombres et total des fichiers Vitest (213) : exacts.
- [V] Heures : accusé 16:51 (déclencheurs 16:48Z–16:51Z), « vérifié à 17:00 UTC », commit à 17:00:12Z ; l'ordre est cohérent.
- [H] Le fichier Vitest ignoré n'est pas vérifiable sans `verify`.

### Verdict : levée

L'accusé est exact, une seule fiche est modifiée et aucun fichier du produit.

---

## Suites données par la coordination (2026-10-01)

- **Q intégré** (`85ae6ec`, « levée ») : parcours à deux postes 13/13, suite complète 31 (échec attendu de QA-04 compris), aucun « Expected to fail, but passed » ; MC20-Q-1, Q-2, Q-4 faits. **Demande à Q** (mineur) : MC21-Q-1 (borner le nombre : `\b1 objet`). MC21-Q-2, Q-3 : notés (Q-3 : attendre que le démon du trousseau réponde avant `secret-tool`, facultatif).
- **S intégré** (`030aea5`, « levée ») : guide vérifié (42 états, 103 images) ; textes conformes à `STATUS.md` de `6ee17da`. **Demande à S** : MC21-S-1 : reprendre les limites que ce moment C change dans `STATUS.md` (lignes UC-06, UC-21, UC-39 selon les relances intégrées de R, K, M) ; MC21-S-2 : dire qu'un jeton copié au clavier (Ctrl+C) n'est pas effacé par Project OS.
- **N et G intégrés** (`dc3a4ad`, `78a02d6`, « levée ») : accusés seuls, nombres exacts.
- Note de la coordination : le relecteur a arrêté par `pkill -f gnome-keyring-daemon` le démon de son diagnostic ; consigne ajoutée aux relecteurs suivants : n'arrêter que le processus qu'on a lancé (par son numéro).
