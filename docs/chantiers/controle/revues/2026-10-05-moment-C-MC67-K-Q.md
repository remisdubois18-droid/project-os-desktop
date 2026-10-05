# Vérification ciblée de levée : chantier K, relance LIV-20261005-0830-K (MC66-K-1 et suites) ; chantier Q (MC66-Q-1)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-05, de 08:47Z à 09:00Z environ.
- Relecteur : `k`. Constats MC67-K-n (chantier K) et MC67-Q-n (chantier Q).
- Têtes vérifiées :
  - K `b1ffdae` : `cbf87b3` (code, essais et accusé, 08:25:24Z) et `b1ffdae` (compte rendu, 08:36:47Z). Parent de `cbf87b3` : `6730ecd`. Comparaison faite avec `6730ecd`, qui est aussi la base commune avec l'assemblage `4543807`.
  - Q `b791469` : `e1097fd` (08:35:11Z, documentation seule), puis la fusion de `ec39a26`.
- Environnement : Linux (Node 22), en root ; rejeu sous le compte sans privilège uid 4321 (`unshare -m`, tmpfs sur `/mnt`, copie `git archive`, `setpriv --reuid=4321 --regid=4321 --clear-groups`, `--configLoader runner`). Worktree jetable `$SP/rv67-k` (tête `b1ffdae`), retiré à la fin. Le relecteur n'a rien écrit dans le dépôt principal. À 09:01Z, `git -C /home/user/project-os-desktop status --short` montre seulement deux fichiers non suivis qui ne viennent pas de lui : `docs/coordination/reponses/REP-20261005-0900-R-48-choix.md` et `…-R-50-choix.md`, créés à 09:00:35 et 09:00:50, après ses derniers essais (travail de la coordination, [H]).
- Essais et sorties : `$SP/gen/mc67/essais-k.txt`. Essais ad hoc (non versionnés) : `essais-k-zz-mc67-k-{regle,win,swap,bs}.test.ts.txt`. Script des mutations : `$SP/gen/mc67/mut-k67.py`.

## Commandes et résultats exacts

| Heure (UTC) | Commande | Résultat |
|---|---|---|
| 08:47 | `git log --format='%h %cI %s' 4543807..b1ffdae` ; `git log -1 --format=%P` | `cbf87b3` à 08:25:24, `b1ffdae` à 08:36:47. Parent de `cbf87b3` : `6730ecd`. `9e9fa8d` est un ancêtre de `6730ecd` : l'« avance rapide » annoncée est exacte. |
| 08:47 | `git diff --stat 6730ecd b1ffdae` | `store.ts` +29 ; `sync-historique-poste.test.ts` +22 ; `sync-magasin-espace.test.ts` +74 ; fiche K +203. Aucun autre fichier. |
| 08:48 | `git grep componentTooLong\|COMPONENT_TOO_LONG\|requireComponentLengths` sur `b1ffdae`, puis `componentTooLong` sous `src` sur toutes les branches `origin/*` | Seul appelant du produit : `requireComponentLengths` (`store.ts` l. 389), qui appelle `componentTooLong(c)` **sans plateforme**. Elle est appelée trois fois, l. 430 (`cleanTemporaries`), 513 (`stage`) et 574 (`located`). Seul autre appelant : l'essai MC66-K-1. Aucune autre occurrence, sur aucune branche. |
| 08:48 | Décompte de `it(`, `skipIf`, `expect(` et `win32') return` sur `6730ecd` et `b1ffdae` | `sync-magasin-espace` : 40 → 42 essais ; 17 → 17 `skipIf` ; 3 → 3 `return` win32 ; `expect(` 278 → 292. `sync-historique-poste` : 8 → 8 essais ; 0 saut ; 40 → 40 attentes. `git diff -w … -- tests` : aucune ligne `expect(` retirée. |
| 08:50:32 | `npx vitest run --no-cache` sur `sync-magasin-espace` et `sync-historique-poste` (root) | **49 réussis, 1 sauté (50)** |
| 08:50:44 | `npx vitest run --no-cache` sur `contrat-c5`, `sync-contents` et `sync-point-magasin` (root) | **26 réussis (26)** |
| 08:51:55 | Les deux premiers fichiers sous uid 4321, tête `b1ffdae` | **44 réussis, 6 sautés (50)** |
| 08:52:07 | Les trois autres fichiers sous uid 4321 | **26 réussis (26)** |
| 08:52:25 | Les deux premiers fichiers sous uid 4321, base `6730ecd` | 42 réussis, 6 sautés (48) |
| 08:53 | Rapport JSON de vitest en root, base `6730ecd` (copie `git archive`) et tête : comparaison nom par nom | Les 48 essais communs ont le même statut. Seuls nouveaux essais : MC66-K-1 et MC66-K-3, tous deux réussis. Seul essai sauté, des deux côtés : « MC53-L-3, MC54-L-3 (hors root) ». |
| 08:53:53 | Essai ad hoc `zz-mc67-k-regle` : `componentTooLong` pour `linux`, `darwin` et `win32`, puis découpage `path.win32.resolve(…).split(/[\\/]+/)` | 2/2 réussis. Voir les points 1 et 2 ci-dessous. |
| 08:54 | Essai ad hoc `zz-mc67-k-win` : `process.platform` forcé à `win32`, magasin derrière un dossier absent | 200 « é », 200 « ’ », 255 « é » et 127 emojis + « a » : `has` rend `false`, `cleanTemporaries` rend `0`. 256 « é », 128 emojis, 256 « x » et 300 « x » : `VALIDATION` avec le message de la règle, pour les deux opérations. |
| 08:55:35 → 08:56:32 | `mut-k67.py` (8 mutations) | 7 détectées, 1 non détectée (M8, voir « Mutations ») ; worktree propre ensuite |
| 08:57 | Essai ad hoc `zz-mc67-k-swap` : le texte réel de `trySwap`, extrait du fichier d'essai et transpilé par esbuild, est exécuté avec win32 forcé, puis sous Linux | Voir le point KW-6/K-7. |
| 08:58 | Essai ad hoc `zz-mc67-k-bs` : composant Linux contenant une contre-oblique | Voir MC67-K-1. |
| 08:58:54 | `npx tsc -p tsconfig.node.json --noEmit` (inclut `tests`) | Sortie 0 |
| 08:59 | Q : `git diff --stat ec39a26 b791469` ; `git diff --stat 6730ecd e1097fd` ; `git grep 'test.fail(\|anomalie(' b791469 -- tests/qualite` ; `merge-base --is-ancestor` | Q : 2 fichiers (`Q-qualite.md` +8, `passage-2026-09-30.md` +4), **aucune ligne retirée**. `73095d4` est un ancêtre de `b791469` (avance rapide, sans réécriture). Aucune occurrence dans les `*.spec.ts` ; le mécanisme reste dans `aides.ts` l. 66-71 et dans un commentaire de `playwright.config.ts`. |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| **MC66-K-1** : borne selon le système | **Fait** [V] | `componentTooLong(c, p)` : `p === 'win32' ? c.length > 255 : Buffer.byteLength(c, 'utf8') > 255` (l. 379-381). La plateforme est lue à chaque appel (paramètre par défaut). **Bornes** [V `zz-regle`] : 255 « a » admis et 256 refusé, sur les trois plateformes. Sous `linux` et `darwin` : 127 « é » (254 octets) admis, 128 « é » (256 octets) refusé ; 85 « ’ » (255 octets) admis, 86 refusé. Sous `win32` : 255 « é », 255 « ’ » et 200 « 中 » admis ; 256 refusé. **Paires de substitution** : `'😀'.length === 2`. Sous `win32` : 127 emojis + « a » (255 unités) admis ; 127 emojis + « aa » et 128 emojis (256 unités) refusés. C'est la règle de NTFS (unités UTF-16). Une demi-paire isolée compte 1 unité ; « é » décomposé (NFD) compte 2 unités. **Composants vides et préfixes** (`path.win32.resolve` puis le découpage de K) : `C:\…`, `\\?\C:\…`, `\\serveur\partage\…`, `\\?\UNC\serveur\partage\…`, `\\.\C:\…` et `C:/…` donnent des composants courts (`""`, `"?"`, `"."`, `"C:"`, `"UNC"`). Seul le composant long est jugé : 200 « é » est admis sous `win32` dans les six formes ; 256 « x » est refusé derrière `\\?\C:\` et comme nom de partage UNC. Un composant vide n'est jamais refusé. |
| Nom admis par Windows non refusé avec `platform = 'win32'` | **Fait** [V] | Fonction pure : 200 « é » et 200 « ’ » rendent `false` sous `win32` (et `true` sous `linux`). **Magasin entier** avec `process.platform` forcé à `win32` (`zz-win`) : 200 « é », 200 « ’ » et 255 « é » derrière un dossier absent donnent `has` = `false` et `cleanTemporaries` = `0`. C'est le comportement de Windows : le magasin ne lève plus. |
| Le cas de 300 caractères de la recette reste refusé partout | **Fait** [V] | 300 « x » : refusé par la fonction sur les trois plateformes. Le magasin le refuse sous Linux, avec un parent absent ou présent (`zz-regle`), et avec win32 forcé (`zz-win`) : `VALIDATION` et le message de la règle. MC53-K-4 est inchangé et réussit. |
| Essai qui épingle la borne sous Linux (MC66-K-3) | **Fait** [V] | Essai « MC66-K-3 : composant trop long derrière un dossier absent … » (`sync-magasin-espace.test.ts` l. 1232-1252). Il vérifie le code et le message exacts pour les cinq opérations, et la limite 255/256. Hors Windows, 128 « é » est refusé ; sous Windows, `has` doit rendre faux. Il **échoue si la borne est retirée** : M1 (borne éteinte), M3 (`win32` forcé dans l'appel), M4 (marque absente) et M6 (borne retirée de `stage` seulement) sont détectées par cet essai. L'essai de la règle pure (MC66-K-1) détecte M2. |
| Message exact et compréhensible | **Fait** [V], deux remarques | Message rendu : « Lecture du magasin des contenus : un nom de dossier du chemin de l’espace dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom. » Il est construit par `fsError`, sur la marque `Symbol` posée par `requireComponentLengths` seulement. Un `ENAMETOOLONG` venu du système garde le message générique, épinglé par MC48-K-8 (M5 détectée). Il nomme la règle et le remède. Remarques : le texte n'est épinglé par aucun essai (MC67-K-2), et « 255 caractères » est une approximation des unités UTF-16 (MC67-K-3). |
| Le paramètre `platform` ne permet pas de contourner la borne | **Fait** [V] | `requireComponentLengths` n'est pas exportée et appelle `componentTooLong(c)` sans plateforme. `WorkspaceContentStore` n'a aucune option de plateforme. `componentTooLong` est exportée, mais elle ne fait que rendre un booléen : l'appeler avec `'win32'` ne change pas la borne du magasin. Aucun appelant dans `src`, sur aucune branche, ne passe ce paramètre ; seul l'essai le fait. La mutation M3 (le produit passe `'win32'`) est détectée. |
| MC66-K-2, K-3, K-4 (fiche) | **Fait** [V] | Entrée 07:13Z corrigée en place. K-4 : « Assemblage `f76fbd9` fusionné (`8658813`) », exact (`8658813` a pour parents `deca623` et `f76fbd9`). K-2 : ancien texte barré, et règle exacte « plus de 255 octets UTF-8 et au plus 255 unités UTF-16 », dès 86 caractères de 3 octets et 64 emojis : conforme à MC66-K-2. K-3 : barré et renvoyé à l'essai. Voir MC67-K-5 sur la forme des corrections. |
| KW-1 (point final) | **Fait** [V] | Commentaires de `createEntries` (l. 43-46) et de `expectNarrowRemoval` (l. 102-105) : « peut être gardé ou retiré … les deux issues sont admises ». Le tableau win32 de l'entrée 07:13Z dit « gardé à part ou fondu selon ce que fait Windows (non affirmé, MC66-KW-1) ». Plus aucune affirmation « Windows retire » dans le fichier d'essai ni dans la fiche (`grep`). |
| KW-2 (`bigint` pour l'identité) | **Fait** [V] | `createEntries` : `statSync(path, { bigint: true })`, comparaison de `ino` **et** `dev` (l. 59-65). C'est la seule comparaison d'`ino` dans les deux fichiers d'essai (`grep '\.ino\b'` sur `tests/`). Le produit compare déjà en `bigint` (`store.ts` l. 168, 197, 252, 264). Branche jamais exécutée sous Linux (aucune fusion de noms) : non mutable utilement ici. |
| KW-6 / K-7 (diagnostic de `trySwap` par étape) | **Fait** [V] | `trySwap(pending, de, vers, ensuite)` : `step = 'renommage'`, puis `'après le renommage'`. Texte réel exécuté (`zz-swap`) avec win32 forcé : un refus du renommage en `EPERM`, `EBUSY` ou `EACCES` rend `refused-by-system`. En `ENOENT`, l'erreur est relancée, « étape « renommage » ». Un refus de l'étape suivante en `EPERM`, `EBUSY`, `EACCES` ou `ENOENT` est relancé avec « Échange du dossier, étape « après le renommage » : … », avec `code` et `cause` gardés, **après** que la copie en cours a été attendue (`pendingSettled: true`). Sous Linux, toute erreur est relancée avec son étape. Le renommage et l'étape suivante restent synchrones dans le même tour que la détection du temporaire : la course est inchangée. M7 (étape suivante jamais appelée) est détectée. |
| KW-7 (indentation) | **Fait** [V] | `sync-historique-poste.test.ts` l. 271 : 4 espaces (diff). |
| MC66-K-5 (information) | **Dit dans la fiche** [V] | Le compte rendu 08:36Z donne le texte proposé pour le contrat `FilesPort` (fichier de la coordination, non touché par K). |
| Aucune régression POSIX | **Vérifié** [V] | Mêmes statuts pour les 48 essais communs (JSON). Aucun `skipIf` ni `return` ajouté, aucune attente retirée. Les nombres concordent avec la fiche en root (75 réussis, 1 sauté) et sous uid 4321 (44 réussis, 6 sautés ; 42/6 sur la base). |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC67-K-1 | Mineur | **Contre-oblique dans un composant sous Linux : la borne ne voit pas le composant.** `requireComponentLengths` découpe par `/[\\/]+/` sur tous les systèmes. Or sous POSIX, `\` est un caractère ordinaire du nom. Essai `zz-bs` avec le composant `'a'×200 + '\' + 'a'×100` (301 octets) : `mkdirSync` lève `ENAMETOOLONG`, donc le système refuse. Mais le magasin découpe ce nom en deux morceaux de 200 et 100 octets et ne le borne pas. Avec un parent absent, `has` rend `false` et `cleanTemporaries` rend `0` : c'est exactement le symptôme de MC66-K-3. Avec le parent présent, le message est le message générique « nom ou chemin trop long pour le système » et non celui de la règle. Cela contredit, dans un cas très rare, « exactement quand le système refuserait … y compris quand un dossier du chemin est absent » (commentaire l. 384-386 et fiche). Le découpage date de `8b257a4` (antérieur). Aucun consommateur de `ctx.files` aujourd'hui. Windows n'est pas concerné, car `\` y est un séparateur. | [P] Découper selon le système : `/[\\/]+/` sous `win32`, `/\/+/` ailleurs (ou `split(sep)` après `resolve`). Ajouter ce composant à l'essai MC66-K-3. |
| MC67-K-2 | Mineur | **Texte du message non épinglé.** Les essais comparent le message à la constante importée `COMPONENT_TOO_LONG_MESSAGE`. Toute modification du texte passe donc, même une inversion des règles (« 255 octets sous Windows, 255 caractères ailleurs ») : M8 n'est **pas détectée**. La mutation 6 de K (message générique à la place de la règle) est bien détectée, mais elle ne porte pas sur le contenu du texte. | [P] Une attente littérale, une seule fois : `expect(COMPONENT_TOO_LONG_MESSAGE).toBe('un nom de dossier … ; raccourcissez ce nom.')`. |
| MC67-K-3 | Information | **« 255 caractères sous Windows »** est une approximation : la règle compte des unités UTF-16. Un emoji (hors du plan de base) ou un « é » décomposé compte pour 2. Un nom de 128 emojis, soit 128 caractères visibles, est donc refusé avec un message qui annonce 255 caractères [V `zz-regle`]. Le cas est rare et le remède (« raccourcissez ce nom ») reste juste. Le message ne nomme pas le composant fautif, ce que la relance n'exigeait pas. | Aucune action obligatoire. [P] Si on y revient : « (255 caractères sous Windows, un emoji comptant pour deux ; 255 octets ailleurs) ». |
| MC67-K-4 | Information [H] | L'essai épingle `darwin` sur la règle en octets. macOS n'est pas une cible de construction (`electron-builder.yml` : `win` nsis, `linux` dir). [H] APFS et HFS+ admettent probablement des noms de plus de 255 octets UTF-8, comme le dit la limite écrite de la fiche (« Linux ou macOS … HFS+ »). Le commentaire de `store.ts` (l. 376-377) ne cite que les volumes montés sous Linux. Non vérifiable ici. | Aucune action tant que macOS n'est pas une cible. |
| MC67-K-5 | Information | **Forme des corrections dans l'entrée 07:13Z de la fiche.** K-2 : le texte barré est tronqué (« …128 à 255 caractères… ») ; la fin de la phrase d'origine (« (plus de 255 octets UTF-8), admis par NTFS, est refusé comme espace ») n'est plus dans la fiche. K-3 : le barré emporte l'en-tête « Non observable sous Linux (dit, non compté) », alors que l'élément suivant (`trySwap`) reste non observable : la phrase se lit mal. KW-1 : la cellule win32 et la phrase « sauf le point final… » sont réécrites sans barré, mais elles renvoient à MC66-KW-1. Le texte d'origine reste dans `git` (`6730ecd`), et chaque correction cite la revue : la traçabilité est assurée. | Aucune action obligatoire. [P] Au prochain passage, garder la phrase entière sous le barré. |
| MC67-K-6 | Information | **Effet de M7.** Sans l'étape suivante (lien ou dossier recréé), seul MC54-L-1 échoue. MC51-K-6 et MC52-K-4 réussissent encore : le produit refuse le magasin déplacé avec le même message, que le lien soit posé ou non. Sous Linux, leurs attentes ne distinguent donc pas la pose du lien. [H fort] C'était déjà le cas avant cette relance (même attente dans la branche `swapped`) ; ce n'est pas lié aux changements de K. | Aucune action dans cette relance. [P] Plus tard : vérifier dans ces deux essais que le lien existe (`lstatSync(dir).isSymbolicLink()`) avant d'attendre le refus. |
| MC67-Q-1 | Information | L'annotation du § 16 dit « plus aucun `test.fail()` dans `tests/qualite` ». Aucun essai `*.spec.ts` n'en porte [V `git grep`]. Le mécanisme reste toutefois défini dans `tests/qualite/aides.ts` (`anomalie()`, l. 66-71, `test.fail(true, …)`), ce qui est voulu. La fiche Q est plus précise (« `tests/qualite/*.spec.ts` : aucune occurrence »). Le fond est exact. | Aucune action. |

Aucun constat bloquant, aucune réserve.

## Mutations

Huit mutations sur la tête `b1ffdae`, essais `sync-magasin-espace` et `sync-historique-poste`, en root, dans le worktree jetable. Chaque fichier est restauré par `git checkout --` après sa mutation. `git status` du worktree ne montre ensuite que les essais non versionnés du relecteur.

| N° | Mutation | Résultat | Lecture |
|---|---|---|---|
| M1 | `requireComponentLengths` sans effet (`.some(() => false)`) | **Détectée** (MC66-K-3) | La borne est épinglée sous Linux (MC66-K-3 levé). |
| M2 | `componentTooLong` ignore son paramètre (`process.platform === 'win32'`) | **Détectée** (MC66-K-1) | La règle win32 est vérifiée depuis Linux. |
| M3 | Contournement : `requireComponentLengths` passe `'win32'` | **Détectée** (MC66-K-3, 128 « é » hors Windows) | Un appel du produit qui passerait la mauvaise plateforme serait vu. |
| M4 | Marque `COMPONENT_TOO_LONG` absente (message générique) | **Détectée** (MC66-K-3) | — |
| M5 | `fsError` : tout `ENAMETOOLONG` reçoit le message de la règle | **Détectée** (MC48-K-8) | Le message générique du système reste distinct. |
| M6 | Borne retirée de `stage` seulement | **Détectée** (MC66-K-3) | Les cinq opérations sont couvertes une à une. |
| M7 | Aide `trySwap` : étape suivante jamais appelée | **Détectée** (MC54-L-1 seulement ; voir MC67-K-6) | — |
| M8 | Texte du message : règles inversées | **Non détectée** | MC67-K-2. |

Mutations de K relues sans les rejouer, par la table de l'essai de la règle pure [V par lecture] : `>=` hors Windows (255 « a » sous `linux` attendu `false`), unités au lieu d'octets hors Windows (128 « é » sous `linux` attendu `true`), octets au lieu d'unités sous Windows (128 « é » sous `win32` attendu `false`) et `>=` sous Windows (255 « a » sous `win32` attendu `false`). Chacune contredit au moins une ligne de la table : les 6/6 annoncés sont cohérents.

Non mutable utilement sous Linux, comme K le dit : la condition « étape = renommage » de `trySwap` (l'échange ne lève pas sous Linux ; vérifiée à la place par l'exécution du texte réel avec win32 forcé) et la branche `bigint` de `createEntries` (aucune fusion de noms sous Linux).

## Vérité du compte rendu

| Élément de la fiche K | Vérification | Verdict |
|---|---|---|
| Entrée « 08:22Z — LIV reçu (lu à 08:23Z) » | LIV consignée dans `ec39a26` à 08:22:54. Accusé commité avec le code dans `cbf87b3` (08:25:24), sans commit d'accusé séparé. | Exact |
| « Assemblage `6730ecd` fusionné (avance rapide) » ; code et essais `cbf87b3` | Parent de `cbf87b3` = `6730ecd` ; `9e9fa8d` est un ancêtre de `6730ecd` | Exact |
| Essais : 75 réussis, 1 sauté (root, 08:25:09Z) ; 44 réussis, 6 sautés (uid 4321, 08:25:18Z) | Rejoués : 49/1 + 26 = 75/1 ; 44/6. Les heures précèdent le commit de 15 s et 6 s, sur l'arbre de travail. | **Exact**. Délai serré mais cohérent : la revue MC66 était publiée dans `6730ecd` dès 08:21:48. |
| Mutations 6/6 (08:25:38Z → 08:26:19Z) | 41 s pour 6 passes d'environ 7 s : durée cohérente avec celle mesurée ici. Les 6 sont détectables d'après la table de l'essai. La « borne éteinte » et une variante du « message générique » sont rejouées ici : détectées. | Cohérent |
| Description des deux essais (cas, opérations, limite 255/256, 128 « é » selon le système, « rien n'est créé ») | Lecture du code de l'essai | Exact |
| KW-1, KW-2, KW-6/K-7, KW-7, K-5 | Voir « Points de la relance » | Exact |
| « Même `VALIDATION` partout, exactement quand le système refuserait » | Vrai sous Linux pour les composants sans `\` ; vrai avec win32 forcé | Exact, sauf le cas de MC67-K-1 |
| `check-overlaps --chantier K` (08:26:23Z) : 0 bloquant | `overlaps-K.log` de la coordination (assemblage `4543807`) : 0 bloquant | Concorde |
| `npm run verify` vert (08:26:27Z → 08:36:37Z) : 255 fichiers réussis et 1 sauté ; 2762 et 36 ; e2e 97 et 1 | Non rejoué (interdit). 256 fichiers d'essai versionnés sur `b1ffdae`, ce qui concorde avec 255 + 1. 2762 = 2760 (verify de la coordination sur `6dc8f4a`) + 2 nouveaux essais. Commit 10 s après la fin. | Plausible, non vérifié |
| Corrections MC66-K-2 à K-4 dans l'entrée 07:13Z | Voir « Points » ; forme : MC67-K-5 | Exact |
| Fichiers listés | `git diff --stat 6730ecd b1ffdae` | Exact |

| Élément de Q (`e1097fd`) | Vérification | Verdict |
|---|---|---|
| § 16 « Reste à faire » annoté, sans réécriture | `passage-2026-09-30.md` : 4 lignes **ajoutées** après le texte d'origine du § 16 (dernière section du fichier), aucune ligne retirée. `73095d4` est un ancêtre de `b791469` (avance rapide). | Exact |
| « QA-04 clôturée, essai « QA-04 garde parcours 3 » sans marque d'échec attendu (`73095d4`, correction de M `cae13ed`) » | L'essai existe (`parcours3-reunion-assistee.spec.ts` l. 94). `73095d4` retire `anomalie('QA-04', …)` et l'import. `cae13ed` est bien « Chantier M : QA-04, réunion source… ». | Exact |
| « plus aucun `test.fail()` dans `tests/qualite` » | Aucun dans les `*.spec.ts` ; le mécanisme reste dans `aides.ts` | Exact sur le fond (MC67-Q-1, information) |
| Fiche Q : « 08:22Z LIV reçu », « 08:35Z passage 36 », « assemblage `6730ecd7` fusionné », verify 08:23Z à 08:35Z (2760/36 ; 97/1), puis `ec39a26f` fusionnée sans nouveau verify (seul `LIVRAISONS.md` en plus) | `ec39a26` à 08:22:54 ; `e1097fd` à 08:35:11, parent `6730ecd` ; `git diff --stat 6730ecd ec39a26` = `LIVRAISONS.md` seul ; `b791469` fusionne `ec39a26`. Les nombres du verify concordent avec celui de la coordination. | Exact (verify non rejoué) |
| Q ne touche que ses fichiers | `docs/chantiers/Q-qualite.md` (fiche de Q au registre) et `docs/qualite/passage-2026-09-30.md` (seuls des commits de Q dans son historique) ; la fusion n'apporte que `LIVRAISONS.md`, de la coordination, déjà dans l'assemblage | Exact |

## Verdict : levée

**K : levée.**
- MC66-K-1 est corrigé comme le choix R-42 le demandait : unités UTF-16 sous `win32`, octets UTF-8 ailleurs. Vérification aux bornes 255/256 dans les deux unités, avec les paires de substitution et les préfixes Windows.
- Un nom admis par NTFS (200 « é » ou « ’ ») n'est plus refusé, ni par la fonction ni par le magasin quand win32 est forcé. Le cas de 300 caractères reste refusé partout, avec un message qui nomme la règle et le remède.
- La borne est épinglée sous Linux : MC66-K-3 échoue si on la retire, et 7 mutations sur 8 sont détectées.
- Le paramètre `platform` ne sert qu'aux essais et ne permet aucun contournement.
- KW-1, KW-2, KW-6/K-7 et KW-7 sont faits. La fiche est corrigée et ses nombres sont exacts.
- Aucune régression POSIX : statuts identiques, aucun saut ni affaiblissement, en root comme sous uid 4321.
- Restent deux mineurs, non bloquants et sans consommateur de `ctx.files` aujourd'hui : un composant Linux contenant `\` échappe à la borne (MC67-K-1, antérieur) et le texte du message n'est pas épinglé (MC67-K-2).
- Rien n'est vérifié sous Windows : la prochaine recette le fera.

**Q : levée.** L'annotation et la fiche sont exactes. Q n'a fait que des ajouts, sans réécriture, et seulement dans ses fichiers.

## Suites données par la coordination (2026-10-05)

- Verdict retenu : **K levé, Q levé**, aucun bloquant ni réserve ; intégrés. K `b1ffdae` (fusion `1ac7153`), Q `b791469` (fusion `00bb010`). `npm run verify` de 09:01Z à 09:11Z sur `00bb010` : 2762 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0. Un agent de cartographie en lecture seule (moment A de l'ergonomie, sans essai) tournait en même temps. Rien n'a été vérifié sous Windows : la règle win32 sera revérifiée à la prochaine recette (`docs/RECETTE_WINDOWS_AGENT.md` §0.4, RW2-K-4).
- **MC66-K-1** : levée. La borne de K est désormais selon le système.
- **MC67-K-1 (mineur)** : choix R-42 de la coordination, celui proposé par le relecteur : découper le chemin selon le système (`\` n'est un séparateur que sous Windows). Livré à K, sans urgence.
- **MC67-K-2 (mineur)** : épingler le texte du message dans un essai. Livré à K.
- **MC67-K-3 à K-6, MC67-Q-1** : information, sans suite.
