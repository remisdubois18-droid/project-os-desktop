# Revue indépendante — chantier K, relance 5 de la mission 2

Revue faite le 2026-09-28, d'environ 18:57Z à 19:35Z. Moment C ciblé, procédure `docs/chantiers/controle/PROCEDURE.md`
(règles P-1 à P-10). Lecture seule sur le dépôt principal : aucun fichier, aucune branche, aucun commit, aucune poussée.
Demande revue : LIV-20260928-1845-K (texte exact : `scratchpad/gen/msg_K_m2r5.final.txt`, points 1 à 4).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`d79a0fc`**. Tête identique à chaque `git fetch origin`
  (18:57Z, 19:08Z, 19:19Z, 19:27Z).
- Commits revus (`git log 1d555e6..d79a0fc`) : `251f446` (code et tests) et `d79a0fc` (compte rendu). Parent de
  `251f446` : `1d555e6`, la tête de l'assemblage demandée. Base commune K / assemblage : `1d555e6`.
- Code propre à K : `git diff 1d555e6 d79a0fc`, **11 fichiers (+182, −15)** :
  - 5 sources : `sync-server/main.ts` (+5), `sync-server/server.ts` (+11, −2), `core/access/catalog.ts` (+8, −3),
    `core/access/decision.ts` (+4, −1), `core/access/targets.ts` (+3, −1) ;
  - 5 fichiers de tests : `tests/unit/sync-point.test.ts`, `tests/unit/access.test.ts`,
    `tests/integration/sync-review-m2r2.test.ts`, `tests/integration/access-recordings.test.ts`,
    `tests/integration/access-precisions-m.test.ts` ;
  - la fiche `docs/chantiers/K-collaboration.md` (+47, −2).
- Assemblage : l'assemblage a avancé pendant la revue.
  - `1d555e6` au début : la fusion à blanc est une avance rapide (`d79a0fc`) ; `npm run verify` complet fait.
  - `a821afa` à 19:08Z (N relance 3) : nouvelle fusion à blanc `b5e020a` et **`npm run verify` complet** (journal
    demandé, `revue-m2r5-K-verify-fusion.log`).
  - `2547e48` à 19:19Z (M relance 5, signalé par la coordination) : fusion `e4a72f9`, `git merge-tree`, contrôle des
    chevauchements, tests de K et essais de la revue. Pas de nouveau `verify`, comme la coordination l'a permis.
  - `a5ba245` à 19:27Z (documentation seulement : revue de L, registre ligne `TECH.xml`) : `git merge-tree` et
    contrôle des chevauchements.
  - Aucun de ces commits ne touche un fichier de K.
- Autres branches non intégrées (P-8), au dernier `fetch` : L `3b76bcc`, M `b7be10e`, N `662378d`.

**Référentiel lu** : `CLAUDE.md`, `PROCEDURE.md`, `REGISTRE_RESPONSABILITES.md` (lignes `UC36.comptes-droits`,
`UC42.point-synchronisation`, `TECH.transport-http`, `TECH.classification-adresses`), la demande de relance, la revue
précédente `revues/2026-09-28-moment-C-mission2r4-K.md` et ses essais (X1 à X6, Y1 à Y5, mutations M1 à M21), la fiche
K à `d79a0fc`, `docs/CONTRACTS.md` (ligne de la relance 4), `docs/coordination/LIVRAISONS.md` (LIV-20260928-1845-K).

**Mentions** :
- **démontré** : essai exécuté par la revue ;
- **lu** : déduit du code ;
- **hypothèse** : non vérifiable ici ;
- **proposition** : correction suggérée, à décider.

**Fichiers produits** (dans `scratchpad/gen/`) :
- `essais-2026-09-28-mission2r5-K.test.ts.txt` : 15 essais, à copier dans `tests/integration/zz-revue-m2r5-K.test.ts`.
  Les `expect` décrivent le comportement **observé** sur `d79a0fc`.
- `revue-m2r5-K-mutations.py` : mutations (43).
- Journaux : préfixe `revue-m2r5-K-`.

---

## Verdict

**Intégrable avec réserves écrites**

- **Contrôle des chevauchements (P-3) : aucun chevauchement trouvé** (fusions avec `1d555e6`, `a821afa`, `2547e48`,
  `a5ba245`). K ne modifie que des fichiers attribués. `src/core/extensions/addresses.ts`, `src/core/providers/**` et
  `src/main/main.ts` ne sont pas modifiés. Aucune migration ajoutée ni modifiée.
- **`npm run verify` vert** :
  - sur `a821afa` + K (`b5e020a`), sortie 0 : vitest **1205 réussis, 4 ignorés** (111 fichiers réussis, 1 ignoré) ;
    Playwright **61 réussis, 1 ignoré** ;
  - sur `1d555e6` + K (= `d79a0fc`), sortie 0 : vitest **1204 réussis, 4 ignorés** ; Playwright **60 réussis, 1 ignoré**.
  - Aucun échec, aucun rejeu nécessaire.
- **Points 1 à 4 de la relance : faits, prouvés par lecture et par exécution** (point 3 : rien à faire, décision
  respectée ; point 4, facultatif : fait). Aucune élévation ni régression trouvée sur la relance 4 (W9, cible prudente,
  `listenHost` pour `localhost`).
- **Essais de la revue : 15 sur 15 réussis** sur la tête K et sur la fusion avec `2547e48` (11 rejoués, dont 4 aux
  attentes changées par la relance : X6, Y1, Y2, Y3 ; 4 nouveaux : Y6 à Y9).
- **Mutations : 43 au total** (21 rejouées, 22 nouvelles) :
  - **41 détectées par les tests de K**. M7, M8 et M10, survivantes de la revue précédente, sont détectées par le
    nouveau test M2R4-K-1 ;
  - 2 survivent aux tests de K : M2 (sans portée de sécurité ; détectée par l'essai Y7 de la revue) et M29 (équivalente :
    clause redondante, M2R5-K-3).
- **Réserves (aucune bloquante)** :
  - **M2R5-K-1** (mineur) : les seuls tests de K qui exercent le gestionnaire `error` de `main.ts` dépendent de l'absence
    d'IPv6 sur le poste de test. Sur un poste qui a la boucle IPv6, retirer le gestionnaire ne serait détecté par aucun
    test de K ;
  - **M2R5-K-2** (information) : sous TLS, `POS_SYNC_HOST=[::1]` n'est pas ramené à `::1` : écoute impossible
    (`ENOTFOUND`), avec un message lisible et la sortie 2 ;
  - **M2R5-K-3** (information) : la clause `localhost` du nouveau refus de `checkServerOptions` est redondante (mutation
    M29 équivalente).

---

## Points demandés

| Point | Fait | Preuve par lecture | Preuve par exécution |
|---|---|---|---|
| **1. M2R4-K-1** (tests de refus de `checkBoundAddress` ; équivalence avec `classifyAddress`, essai Y2) | **oui** | `tests/unit/sync-point.test.ts:64-74` : refus sans TLS de `10.0.0.1`, `192.168.1.10`, `8.8.8.8`, `fe80::1`, `fd00::1`, `169.254.169.254`, `100.64.0.1` ; équivalence `checkBoundAddress(x, false) === null` ⇔ `classifyAddress(x) === 'loopback'` sur 25 adresses (dont `0:0:0:0:0:0:0:1`, `::ffff:7f00:1`, `127.0.0.1%lo`) ; sous TLS, toujours acceptée | Test de K réussi. Mutations **M7, M8, M10 détectées** par ce test (survivantes de la revue précédente). Essai Y2 rejoué : équivalence sur 31 adresses |
| **2. M2R4-K-2** (`[::1]` → `::1` ; refus lisible avant l'écoute de tout hôte ni `localhost` ni IP littérale, sans résolveur ; gestionnaire `error`, sortie 2, sans pile) | **oui** | `listenHost` (`server.ts:84-88`) : sans TLS, `localhost` → `127.0.0.1`, `[x]` → `x`. `checkServerOptions` (`server.ts:56-60`) : sans TLS, refus si `isIP(listenHost(host, false)) === 0` (après le refus existant par `isLoopbackHost`). `main.ts:29-33` : `server.on('error', …)`, message « Écoute impossible sur « … » (code) … », `process.exit(2)`. `endpoint.ts` et `addresses.ts` non modifiés | Lancement réel du point (Y1, Y6, Y7, Y8), détail ci-dessous. Table pure de 47 hôtes (Y9). Mutations M22 à M34 : 12 détectées par les tests de K, M29 équivalente |
| **3. M2R4-K-3** (décision : rien à faire) | **oui** (rien fait, conforme) | Aucune seconde règle d'adresse chez K ; `addresses.ts` inchangé ; aucune demande à N | Y9 : sans TLS, les seuls hôtes admis sont `localhost` (3 casses), des littéraux `127.a.b.c` valides, `::1` et `[::1]` ; tous écoutés sur une adresse `loopback`. Les formes IPv6 qui portent `127.x` (`::7f00:1`, `2002:7f00:1::1`, `64:ff9b::7f00:1`) et `::ffff:127.0.0.1` sont refusées avant l'écoute. **Le chemin de M2R4-K-3 est fermé** |
| **4. M2R4-K-4** (facultatif : motif distinct ; texte de portée de l'extraction) | **oui** | `targets.ts:222` : cible `{ projectId: null, unresolved, incoherent: true }` ; `decision.ts:196-199` : « l’espace (données incohérentes : seule une permission sur tout l’espace s’applique) ». `catalog.ts:88`, `:350`, `:355`, `:440` : `note` ajoutée au texte de portée des deux méthodes | X6 : Obé, Tya, Lou, Béa refusés avec « données incohérentes », sans « introuvable » ni identifiant de la réunion ; Tous permis. Texte de portée imprimé (ci-dessous). Mutations M35 à M43 détectées |

Détail des preuves du point 2 (lancement réel de `main.ts` empaqueté, deux espions préchargés : `dns.lookup` et la
vraie demande au résolveur, `process.binding('cares_wrap').getaddrinfo`) :

| `POS_SYNC_HOST` | Sortie | Message (sortie d'erreur) | `dns.lookup` | Demandes au résolveur |
|---|---|---|---|---|
| `[::1]` | 2 | « Écoute impossible sur « [::1] » (EAFNOSUPPORT) : vérifiez l’adresse et le port du point. » | `::1` (littéral) | 0 |
| `::1` | 2 | « Écoute impossible sur « ::1 » (EAFNOSUPPORT) : … » | `::1` | 0 |
| `127.300.0.1` | 2 | « Écoute sur « 127.300.0.1 » refusée : sans HTTPS, indiquez localhost ou une adresse IP de ce poste écrite en chiffres (127.0.0.1 ou ::1). » | aucun | 0 |
| `127.0.0.08` | 2 | même message | aucun | 0 |
| `LOCALHOST` (et `localhost`, `LocalHost`) | écoute | `LISTENING <port>` ; réponse 401 sur `127.0.0.1` | `127.0.0.1` | 0 |
| `localhost.` (et `LOCALHOST.`) | 2 | « Écoute sur « localhost. » sans HTTPS refusée : hors de la boucle locale, fournissez un certificat et une clé (la liaison n’est jamais en clair). » | aucun | 0 |
| `serveur.exemple` (nom quelconque ; aussi `point.localhost`) | 2 | même forme (« sans HTTPS refusée ») | aucun | 0 |
| `0.0.0.0` (aussi `::`, `::ffff:127.0.0.1`, `127.1`, `192.0.2.2`) | 2 | même forme | aucun | 0 |
| `192.168.1.10` | 2 | même forme | aucun | 0 |
| `127.0.0.2` | écoute | 401 sur `127.0.0.2` | `127.0.0.2` | 0 |

- Résultats identiques avec un résolveur hostile simulé (tout nom → `192.0.2.2`, Y1) et avec le résolveur du système
  espionné (Y6).
- Aucune sortie ne contient de pile d'appels (`at …`, `Unhandled`, `node:internal`, `Error:`), ni le jeton.
- Ce conteneur n'a pas IPv6 (`/proc/sys/net/ipv6` absent) : `[::1]` et `::1` aboutissent à `EAFNOSUPPORT`, message
  lisible (demande « `::1` sans IPv6 → message lisible » vérifiée). L'écoute réelle sur `::1` n'est pas vérifiée.

Texte de portée (imprimé depuis `catalogEntries(ACCESS_RULES)`, tête `d79a0fc`) :
- `recordings.extractActions` et `recordings.previewExtraction` : « élément (transcriptId) : objet rattaché selon son
  module (réunion), sinon son projet ; demande aussi « Préparer une demande à un assistant » (préparation) ou « Envoyer
  une demande à un assistant » (extraction) sur le projet : une permission limitée à la réunion ne suffit pas » ;
- `recordings.transcribe` : inchangé (sans mention d'assistant).
- Conforme au code (lu) : `previewExtraction` appelle `providers.preview` (`recordings/service.ts:681`),
  `extractActions` appelle `providers.run` (`:700`).

Non-régression de la relance 4 (démontré) :
- **W9** : X4 (6 comptes × 21 appels), X5 et Y4 rejoués sans changement d'attente.
  - Comptes limités à la réunion (objet ou type) : `previewExtraction` et `extractActions` refusés, **0 requête, 0
    proposition** ; Lou (projet) : 1 requête, 2 propositions ;
  - appels directs `providers.preview` et `providers.run` : tous refusés, 0 envoi.
- **Cible prudente** : X6 et Y3, niveau pur et application ; seule une permission sur tout l'espace s'applique.
- **`listenHost` pour `localhost`** : Y1 et Y6 (écoute sur `127.0.0.1`, seul appel à `dns.lookup` sur le littéral) ;
  mutations M1, M3 à M6 détectées.

Autres consignes :
- **« LIV-20260928-1845-K reçu »** : inscrit au journal de la fiche (entrée 2026-09-28T18:45Z).
- **Fusion de `1d555e6`** : la branche part de `1d555e6` (parent de `251f446`).
- **Compte rendu de K** : exact.
  - vitest « 1204 réussis, 4 ignorés (112 fichiers) » et Playwright « 60 réussis, 1 ignoré » : retrouvés sur `d79a0fc` ;
  - « 25 adresses » : exact ;
  - « refus avant l'écoute retiré, gestionnaire `error` retiré : détectées (4 tests) » : retrouvé (M26 et M22, deux
    tests chacune) ;
  - limite écrite (écoute réelle sur `::1` non vérifiée) : exacte. Non dites : M2R5-K-1 à M2R5-K-3.

---

## Constats

### M2R5-K-1 — Tests du gestionnaire d'erreur d'écoute dépendants de l'absence d'IPv6 (lu, démontré ici ; hypothèse sur un poste IPv6) — mineur

- **Où** : `tests/integration/sync-review-m2r2.test.ts:159-183`, les deux seuls tests de K qui provoquent une erreur
  d'écoute :
  - `[::1]` (l. 159-171) : si le poste a la boucle IPv6, la branche vérifiée est l'écoute réussie (401) ; le message
    d'erreur n'est vérifié que sans IPv6 ;
  - `::1 sans IPv6` (l. 173-183) : si le poste a la boucle IPv6, le test **se termine sans assertion** (`return` après un
    `console.info`). Il apparaît alors « réussi », pas « ignoré ».
- **Preuve (démontré)** : les mutations M22 (gestionnaire retiré), M23 (sortie 1), M24 (pile d'appels écrite) et M25
  (pas de sortie) ne sont détectées **que** par ces deux tests (`revue-m2r5-K-mutations.log`).
- **Hypothèse (non vérifiable ici, pas d'IPv6 dans ce noyau)** : sur un poste qui a la boucle IPv6 (cas courant sous
  Windows, macOS et la plupart des Linux), M22 à M25 passeraient tous les tests de K.
- **Scénario** : une modification future retire le gestionnaire ; les tests passent sur un poste IPv6. Un administrateur
  qui lance le point sur un port déjà pris revoit une pile d'appels et la sortie 1, le défaut que M2R4-K-2 corrigeait.
- **Correction proposée (K, dans ses tests)** :
  - ajouter un test indépendant du poste : port déjà pris → « Écoute impossible sur « 127.0.0.1 » (EADDRINUSE) … »,
    sortie 2, sans pile. C'est l'essai Y8 de la revue ; il détecte M22 à M25
    (`revue-m2r5-K-mutations-essais-gestionnaire.log`) ;
  - rendre visible le cas `::1 sans IPv6` quand il ne s'applique pas (`it.skipIf`, avec la raison dans le titre, comme
    W3 après M2R3-K-4).

### M2R5-K-2 — Sous TLS, `POS_SYNC_HOST=[::1]` n'est pas ramené à `::1` (démontré, Y7) — information

- **Où** : `listenHost` (`server.ts:85`) rend l'hôte tel quel sous TLS ; `[::1]` part alors au résolveur comme un nom.
- **Preuve (Y7, certificat de test)** :
  - `[::1]` : une demande au résolveur pour « [::1] », puis `ENOTFOUND`, sortie 2, message lisible (« Écoute
    impossible sur « [::1] » (ENOTFOUND) … ») ;
  - `localhost` : résolu par le système (comportement voulu sous TLS, aucune règle ne s'y oppose), écoute ;
  - `127.0.0.1` : écoute sans demande au résolveur.
- **Portée** : aucune pour la sécurité (la liaison est chiffrée ; aucun jeton exposé). Seulement de la lisibilité :
  `[::1]` marche sans TLS et échoue avec TLS. Conforme à la demande, qui ne visait que le cas sans TLS.
- **Proposition (facultative)** : retirer les crochets aussi sous TLS (une forme `[…]` n'est jamais un nom), en
  adaptant l'assertion `listenHost('[::1]', true)` de `sync-point.test.ts:79` (mutation M32 : aujourd'hui détectée par
  cette assertion).

### M2R5-K-3 — Clause `localhost` redondante dans `checkServerOptions` (démontré, M29 et Y9) — information

- **Où** : `server.ts:58`, `host.toLowerCase() !== 'localhost' && isIP(listenHost(host, false)) === 0`.
- **Preuve** : `listenHost` ramène déjà `localhost` (toutes casses) à `127.0.0.1`, un littéral IP. Sans la clause, la
  décision est la même pour les 47 hôtes de Y9, et la mutation M29 (clause retirée) survit aux tests de K et aux essais.
- **Portée** : aucune ; la clause documente l'intention.
- **Proposition** : aucune correction nécessaire. Garder ou simplifier, au choix de K.

---

## Essais

Fichier : `essais-2026-09-28-mission2r5-K.test.ts.txt` (version finale, **15 essais**, code exact exécuté).

| Essai | Objet | Résultat observé (tête `d79a0fc`) |
|---|---|---|
| X1 (rejoué, 21 adresses) | Liaison en clair du poste vers le point, résolveur hostile simulé | 0 jeton hors du poste ; 0 nom résolu en http |
| X2 (rejoué) | Client `localhost` borné | délai, taille, redirection non suivie, port fermé : comme avant |
| X3 (rejoué, 25 hôtes) | Règle unique « ce poste » | la décision du point suit `isLoopbackHost` |
| X4 (rejoué) | W9 : 6 comptes × 21 appels | comptes limités à la réunion : extraction refusée, 0 requête, 0 proposition ; Lou : 1 requête, 2 propositions ; paramètres mêlés : `VALIDATION` ; identifiants forgés : jamais `OK` |
| X5 (rejoué) | Écritures d'un compte limité à la réunion | `transcribe` permis (1 envoi audio) ; `extractActions` : `FORBIDDEN` sur `providers.run`, 0 requête, 0 proposition |
| Y4 (rejoué) | Appels directs `providers.preview` et `providers.run` | tous `FORBIDDEN` ; 0 requête, 0 proposition |
| Y5 (rejoué) | `sendAllowed` avec l'identifiant de l'enregistrement comme repère (W9 de K) | `allowed: false`, « Repère de l’envoi introuvable pour cette réunion » (M relance 4 est dans la base de K) ; vrai repère : `allowed: true`. L'assertion de K (`not FORBIDDEN`) reste une preuve valable du droit d'accès |
| X6 (**attente changée**) | Réponse contradictoire du module | pur : `{ projectId: null, unresolved, incoherent: true }`, couverte seulement par tout l'espace ; application : Obé, Tya, Lou, Béa refusés avec « données incohérentes : seule une permission sur tout l’espace s’applique », sans « introuvable » ni identifiant de la réunion, 0 envoi audio ; Tous permis |
| Y1 (**attentes changées**, 18 valeurs de `POS_SYNC_HOST`, résolveur hostile) | Écoute du point | voir le tableau du point 2 ; 0 demande au résolveur ; `[::1]`, `127.0.0.08`, `127.300.0.1` ne passent plus par le résolveur (avant : résolus puis refusés après l'écoute) |
| **Y6** (nouveau) | Mêmes 18 valeurs, résolveur du système espionné | résultats identiques à Y1 ; 0 demande au résolveur |
| **Y7** (nouveau) | Point sous TLS (certificat `openssl` de test) | `localhost` : résolu par le système, écoute ; `127.0.0.1` : écoute, 0 demande ; `[::1]` : `ENOTFOUND`, sortie 2, message lisible (M2R5-K-2) ; `::1` : `EAFNOSUPPORT`, message lisible ; aucune pile |
| **Y8** (nouveau) | Port déjà pris | sortie 2 ; message exact « Écoute impossible sur « 127.0.0.1 » (EADDRINUSE) : vérifiez l’adresse et le port du point. » |
| **Y9** (nouveau, 47 hôtes) | `checkServerOptions` × `listenHost`, niveau pur, puis écoute réelle dans le processus | admis sans TLS ⇔ `isLoopbackHost(h)` et littéral IP après `listenHost` ; 10 admis (`localhost` ×3, `127.0.0.1`, `127.0.0.2`, `127.255.255.255`, `127.0.0.0`, `127.8.9.10`, `::1`, `[::1]`), tous classés `loopback` ; écoute réelle : 0 demande au résolveur, adresses liées `loopback` (`::1` : `EAFNOSUPPORT`) ; sous TLS, tout hôte admis ; clause `localhost` redondante (M2R5-K-3) |
| Y2 (**attente changée**, 31 adresses) | `checkBoundAddress` = `classifyAddress` ; `listenHost` | équivalence vérifiée ; 9 différences avec la règle d'avant la relance 4 (inchangé) ; `listenHost('[::1]', false)` → `::1` |
| Y3 (**attente changée**, 9 réponses du module) | Réponses du crochet, niveau pur | contradiction : `incoherent: true` en plus ; autres cas inchangés |

Exécutions :
- tête `d79a0fc` : **15 sur 15** (`revue-m2r5-K-essais.log`) ;
- fusion `2547e48` + K (`e4a72f9`) : essais + 17 fichiers de tests de K + `recordings.test.ts` : **19 fichiers, 163
  réussis** (`revue-m2r5-K-essais-fusion-2547e48.log`) ;
- tests « sync » de K sans interface externe (`unshare -n`, `lo` seule) : **24 réussis, 1 ignoré** (W3, affiché
  « ignoré sans interface IPv4 externe ») ; nouveaux tests M2R4-K-1 et M2R4-K-2 réussis (`revue-m2r5-K-sans-interface.log`).

---

## Mutations

Copie `rv-k-m2r5-mut` (`d79a0fc`). Chaque mutation est annulée après son essai. `git status` propre à la fin, hors le
fichier d'essais.

Tests de K (17 fichiers) :
- `tests/unit/access`, `sync`, `sync-point` ;
- `tests/integration/access*` (10 fichiers), `api-guard`, `meetings-access`, `sync`, `sync-review-m2r2`.

Méthode : d'abord le sous-ensemble du fichier muté (tests « sync » pour `sync-server/**` et `modules/sync`, tests
« accès » pour `core/access/**`). Si la mutation y survit, les 17 fichiers. Une mutation détectée par un sous-ensemble
l'est donc aussi par l'ensemble.

Témoin **114 réussis sur 114** (33 s). **43 mutations : 41 détectées, 2 survivantes.** Survivantes rejouées contre les
essais de la revue (témoin 15 sur 15) : M2 détectée (Y7), M29 survit (équivalente).

| Mutation | Tests de K | Essais de la revue |
|---|---|---|
| M1 `main.ts` : `listenHost` retiré | détectée (M2R3-K-3, `[::1]`) | — |
| M2 `main.ts` : `listenHost(host, false)` même sous TLS | **survit** | **détectée (Y7)** ; sans portée de sécurité |
| M3 `listenHost` : casse non ignorée | détectée | — |
| M4 `listenHost` : `localhost` remplacé aussi sous TLS | détectée | — |
| M5 `listenHost` : `::1` au lieu de `127.0.0.1` | détectée | — |
| M6 `listenHost` : `0.0.0.0` au lieu de `127.0.0.1` | détectée | — |
| M7 `checkBoundAddress` : tout sauf `forbidden` | **détectée** (M2R4-K-1 ; survivante de la revue précédente) | — |
| M8 `checkBoundAddress` : `LOCAL_CLASSES` acceptées | **détectée** (M2R4-K-1 ; survivante de la revue précédente) | — |
| M9 `checkBoundAddress` : contrôle aussi sous TLS | détectée | — |
| M10 `checkBoundAddress` : seconde règle d'avant rétablie | **détectée** (M2R4-K-1 ; survivante de la revue précédente) | — |
| M11 contradiction retirée | détectée (2 tests) | — |
| M12 contradiction → réponse du module | détectée (2 tests) | — |
| M13 contradiction → espace sans marque | détectée (2 tests) | — |
| M14 contrôle `isProject` retiré | détectée | — |
| M15 projet inconnu → espace | détectée | — |
| M16 projet nul → réponse ignorée | détectée | — |
| M17 `signal` non transmis | détectée (X2 de K) | — |
| M18 en-tête `Host` non conservé | détectée (2 tests) | — |
| M19 `main.ts` : `checkBoundAddress(…, true)` | détectée (W11) | — |
| M20 `providers.run` ciblée d'abord par `sourceItemId` | détectée (2 tests) | — |
| M21 `providers.preview` ciblée d'abord par `sourceItemId` | détectée (2 tests) | — |
| **M22** `main.ts` : gestionnaire `error` retiré | détectée (2 tests IPv6, M2R5-K-1) | détectée (Y1, Y6, Y7, Y8) |
| **M23** gestionnaire : sortie 1 au lieu de 2 | détectée (2 tests IPv6, M2R5-K-1) | détectée (Y1, Y6, Y7, Y8) |
| **M24** gestionnaire : pile d'appels écrite | détectée (2 tests IPv6, M2R5-K-1) | détectée (Y1, Y6, Y7, Y8) |
| **M25** gestionnaire : message sans sortie | détectée (2 tests IPv6, M2R5-K-1) | détectée (Y1, Y6, Y7, Y8) |
| **M26** refus des hôtes non IP retiré | détectée (2 tests) | — |
| **M27** refus des noms appliqué aussi sous TLS | détectée (unitaire) | — |
| **M28** `isIP` sur l'hôte brut (`[::1]` refusé) | détectée (2 tests) | — |
| **M29** clause `localhost` retirée | **survit** | **survit** (équivalente, M2R5-K-3) |
| **M30** IPv4 seulement (`::1` refusé) | détectée (3 tests) | — |
| **M31** `listenHost` : crochets non retirés | détectée (2 tests) | — |
| **M32** `listenHost` : crochets retirés aussi sous TLS | détectée (unitaire) | — |
| **M33** `listenHost` : seul le crochet ouvrant retiré | détectée (2 tests) | — |
| **M34** refus des noms par une erreur ordinaire (« Configuration illisible ») | détectée | — |
| **M35** motif « données incohérentes » retiré | détectée (X6 de K) | — |
| **M36** marque `incoherent` retirée | détectée (2 tests) | — |
| **M37** cible incohérente → « l’espace » sans motif | détectée (X6 de K) | — |
| **M38** `note` non ajoutée au texte de portée | détectée (catalogue) | — |
| **M39** `note` retirée de `extractActions` | détectée (catalogue) | — |
| **M40** `note` ajoutée aussi à `transcribe` | détectée (catalogue) | — |
| **M41** cible incohérente sans `unresolved` | détectée (unitaire) | — |
| **M42** « introuvable » testé avant « incohérent » | détectée (X6 de K) | — |
| **M43** `note` sans « sur le projet » | détectée (catalogue) | — |

Toutes les détections viennent d'une assertion du comportement visé (noms des tests en échec dans
`revue-m2r5-K-mutations.log`) ; aucune ne vient d'un délai dépassé.

---

## Chevauchements

- **Fichiers modifiés par K** (`git diff --name-only 1d555e6 d79a0fc`) : 11, tous dans les « Fichiers attribués » de K
  (fiche, section « Fichiers attribués ») :
  - `src/core/access/**` et `src/backend/sync-server/**` ;
  - `tests/unit/access*`, `tests/unit/sync*`, `tests/integration/access*` (dont `access-precisions-m.test.ts`, fichier
    de K malgré son nom) et `tests/integration/sync*` ;
  - la fiche.
- **Fichiers des autres, en lecture seule (P-6)** : `git diff 1d555e6 d79a0fc -- src/core/extensions/addresses.ts
  src/core/providers/ src/main/main.ts` est **vide** :
  - `addresses.ts` (N) : non modifié, importé seulement ;
  - `endpoint.ts` (M) : non modifié ; `isLoopbackHost` est lue seulement ;
  - `src/main/main.ts` : non modifié.
- **Assemblage** : aucun fichier de K modifié par `1d555e6..a5ba245` (N relance 3, M relance 5, documentation).
- **Branches non intégrées (P-8)**, au dernier `fetch` :
  - L `3b76bcc`, M `b7be10e`, N `662378d` : aucun fichier commun avec K ; aucune ne touche `addresses.ts`,
    `endpoint.ts`, `core/access`, `sync-server`, `modules/sync`, `src/main/main.ts` ;
  - `git merge-tree` de K avec chacune : sortie 0.
- **Contrôle automatique** :
  - `check-overlaps --chantier K` : sortie 0, « aucun chevauchement trouvé », 0 bloquant nouveau, 0 connu, 0 à
    examiner, 0 information. Fait sur `1d555e6` + K, `2547e48` + K et `a5ba245` + K ;
  - `check-overlaps --statique` : sortie 0, « aucun chevauchement trouvé ». 5 informations `FICHIER_PARTAGE`
    antérieures et sans lien avec K (CH-33, CH-08 : A, E, F, COORD).
- **P-4, règle unique** :
  - le nouveau refus s'appuie sur `isLoopbackHost` (M) et `net.isIP` : ce n'est pas une seconde classification ;
  - l'adresse liée reste contrôlée par `classifyAddress` (N) ;
  - `listenHost` ne fait que ramener `localhost` et `[x]` à un littéral.
- **Migrations** : `tests/unit/migrations-frozen.test.ts` avec `MIGRATIONS_FINGERPRINTS_OUT` :
  - 23 empreintes sur `1d555e6` et 23 sur `d79a0fc`, **identiques** ;
  - `sync.0001_point` = `60374ed3819fb6e5035fb51c9c4010cbdae02129e58f2257f1fd2aaa67376f4e` ;
  - 25 tests réussis ; aucune migration ajoutée ni modifiée ;
  - le test des migrations figées passe aussi dans les deux `verify`.
- **Dépendances** : aucune modification (`package.json`, `package-lock.json`) ; `node_modules` en lien depuis le dépôt
  principal.

**Verdict P-3 : aucun chevauchement trouvé.**

---

## Vérifications exécutées

Copies détachées, toutes supprimées à la fin par `git worktree remove --force` :
- `rv-k-m2r5-tete` et `rv-k-m2r5-mut` (`d79a0fc`) ;
- `rv-k-m2r5-fus` : `1d555e6` + `git merge --no-edit d79a0fc`, avance rapide sur `d79a0fc` (arbre `0311006`) ;
- `rv-k-m2r5-fus2` : `a821afa` + K = `b5e020a`, arbre `b9f679c`, identique à `git merge-tree --write-tree` ;
- `rv-k-m2r5-fus3` : `2547e48` + K = `e4a72f9`, arbre `6350050`, identique à `git merge-tree` ;
- `rv-k-m2r5-fin` : `a5ba245` + K = `26d3885` ;
- `rv-k-m2r5-assemb` : `1d555e6`.

Dossiers `pos-e2e-*`, `pos-host-*`, `playwright-artifacts-*` de plus de 20 min retirés de `/tmp` après chaque passage
e2e et à la fin (commande de la consigne, sortie 0).

| Commande | Résultat |
|---|---|
| `git fetch origin` (18:57Z ; 19:08Z ; 19:19Z ; 19:27Z) | K `d79a0fc` inchangée ; assemblage `1d555e6`, puis `a821afa`, `2547e48`, `a5ba245` |
| `npm run verify` sur `d79a0fc` (= `1d555e6` + K), 18:57:43Z à 19:08:04Z (`revue-m2r5-K-verify-fusion-1d555e6.log`) | **sortie 0**. Typage vert ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé ». Vitest **111 fichiers réussis, 1 ignoré ; 1204 réussis, 4 ignorés (1208)**. Playwright **60 réussis, 1 ignoré** (6,4 min ; ignoré : `extensions-host.spec.ts:224`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis |
| `npm run verify` sur `b5e020a` (`a821afa` + K), 19:09:26Z à 19:20:51Z (**`revue-m2r5-K-verify-fusion.log`**) | **sortie 0**. Typage vert ; frontières conformes ; aucun chevauchement. Vitest **111 fichiers réussis, 1 ignoré ; 1205 réussis, 4 ignorés (1209)**. Playwright **61 réussis, 1 ignoré** (6,8 min ; ignoré : `extensions-host.spec.ts:241`, utilisateur non root). Charge du poste 13 à 15 pour 4 cœurs, mutations en parallèle ; aucun échec, aucun rejeu |
| `git merge-tree --write-tree 2547e48 d79a0fc` ; `… a5ba245 d79a0fc` | sortie 0 et 0 ; aucun fichier commun |
| `node scripts/controle/check-overlaps.mjs --chantier K` (fusions `1d555e6`, `2547e48`, `a5ba245`) | sortie 0 ; « aucun chevauchement trouvé » ; 0/0/0/0 |
| `node scripts/controle/check-overlaps.mjs --statique` (mêmes fusions) | sortie 0 ; « aucun chevauchement trouvé » ; 5 informations antérieures sans K |
| empreintes des migrations (`1d555e6`, `d79a0fc`) | 23 = 23, identiques ; `migrations-frozen.test.ts` 25 réussis |
| essais de la revue (tête `d79a0fc`) | **15 sur 15** (`revue-m2r5-K-essais.log`) |
| essais + tests de K + `recordings.test.ts` (fusion `e4a72f9`) | **19 fichiers, 163 réussis** |
| tests « sync » de K sans interface externe (`unshare -n`) | 24 réussis, 1 ignoré (W3, affiché) |
| mutations (`revue-m2r5-K-mutations.py`) | témoin 114 sur 114 ; 43 mutations : 41 détectées, 2 survivantes |
| survivantes contre les essais (`--essais --seules M2,M29`) | témoin 15 sur 15 ; M2 détectée (Y7) ; M29 survit (équivalente) |
| gestionnaire d'erreur contre les essais (`--essais --seules M22,M23,M24,M25`) | 4 sur 4 détectées (Y1, Y6, Y7, Y8) |
| `git merge-tree` K + L `3b76bcc`, + M `b7be10e`, + N `662378d` | sortie 0 pour chacune |
| interfaces du conteneur | `lo` : `127.0.0.1` seule ; `eth0` : `192.0.2.2` ; pas d'IPv6 (`/proc/sys/net/ipv6` absent) |

---

## Non vérifié

- **IPv6** : l'écoute réelle sur `::1` (`[::1]` ou `::1` sans TLS) n'est pas vérifiée ; ce noyau n'a pas IPv6. Le
  comportement des tests de K sur un poste IPv6 (M2R5-K-1) est déduit du code.
- **Windows et macOS** : non essayés.
- **Résolveur réel hostile** : réponses simulées dans le processus (`dns.lookup` remplacé), pas de serveur DNS. Les
  demandes réelles au résolveur sont comptées par l'espion de `cares_wrap.getaddrinfo`.
- **`npm run verify` sur `2547e48` + K et `a5ba245` + K** : non refait (permis par la coordination). À la place :
  `git merge-tree`, contrôle des chevauchements, et, sur `2547e48` + K, tests de K, essais et `recordings.test.ts`.
- **Écran « Membres et rôles »** : l'affichage du nouveau texte de portée n'a pas été regardé (lu dans la revue
  précédente : `RoleEditor.tsx` n'affiche que le libellé).

---

## Demandes au coordinateur

1. **Intégrer K** (`d79a0fc`) : aucune partie bloquée ; rien à figer (aucune migration). La fusion avec `a5ba245` est
   sans conflit textuel. Proposition : un `npm run verify` sur la fusion réelle, comme d'habitude.
2. **Registre des responsabilités**, textes prêts à publier :
   - `UC42.point-synchronisation`, ajouter en fin de preuve : « ; relance 5 intégrée `<commit>` (revue
     `revues/2026-09-28-moment-C-mission2r5-K.md`) : sans TLS, le point n'écoute que `localhost` (sur `127.0.0.1`) ou une
     adresse IP littérale admise par `isLoopbackHost` (`[::1]` ramené à `::1`). Tout autre hôte est refusé avant
     l'écoute, sans résolution de nom ; une écoute impossible donne un message lisible et la sortie 2 (M2R4-K-2). Tests
     de `checkBoundAddress` sur des adresses privées, publiques, de lien local et partagées, et équivalence avec
     `classifyAddress` (M2R4-K-1). M2R4-K-1 et M2R4-K-2 levées ; chemin M2R4-K-3 fermé. Réserve mineure M2R5-K-1
     (tests du gestionnaire d'erreur dépendants de l'absence d'IPv6) »
   - `UC36.comptes-droits`, ajouter : « ; relance 5 intégrée `<commit>` : une réponse contradictoire d'un module est
     refusée avec le motif « données incohérentes » ; le texte de portée de `recordings.previewExtraction` et
     `recordings.extractActions` dit qu'elles demandent aussi une permission d'assistant sur le projet (M2R4-K-4
     levée) »
   - `TECH.classification-adresses` (facultatif), remplacer « chemin fermé par M2R4-K-2, décision de la coordination »
     par « chemin fermé par M2R4-K-2 (intégré `<commit>` ; vérifié : sans TLS, seuls `localhost` → `127.0.0.1` et des
     littéraux `127.a.b.c`, `::1` sont écoutés) »
3. **Contrats (`docs/CONTRACTS.md`)**, ligne proposée : « 2026-09-28 | Module `sync` (K) ; contrôle d'accès (K) |
   Intégration de la relance 5 de la mission 2 de K (`<commit>`, tête `d79a0fc`) : point de synchronisation sans TLS →
   `POS_SYNC_HOST` limité à `localhost` ou à une adresse IP littérale de la boucle locale (`[::1]` ramené à `::1`) ;
   tout autre hôte est refusé avant l'écoute (sortie 2, sans résolution de nom) ; une erreur d'écoute donne un message
   lisible et la sortie 2. Refus d'accès sur une réponse contradictoire d'un module : motif « données incohérentes ».
   Texte de portée du catalogue (`access.catalog`) de `recordings.previewExtraction` et `recordings.extractActions`
   complété (permission d'assistant sur le projet) | aucune méthode ni schéma modifié ; champ interne `note` des
   précisions, marque interne `incoherent` de la cible »
4. **Statut** (`STATUS.md`, UC-36 et UC-42) : relance 5 intégrée ; M2R4-K-1, M2R4-K-2 et M2R4-K-4 levées ; réserve
   mineure M2R5-K-1 ; informations M2R5-K-2 et M2R5-K-3.
5. **Prochaine relance de K** (si la coordination la juge utile ; aucune n'est bloquante) :
   - M2R5-K-1 : test du gestionnaire d'erreur indépendant du poste (port déjà pris → `EADDRINUSE`, message lisible,
     sortie 2, sans pile ; essai Y8) ; cas `::1 sans IPv6` rendu visible comme ignoré (`it.skipIf`) ;
   - M2R5-K-2 (facultatif) : crochets retirés aussi sous TLS.

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
