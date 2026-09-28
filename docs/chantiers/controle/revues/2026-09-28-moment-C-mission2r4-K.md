# Revue indépendante — chantier K, relance 4 de la mission 2

Revue faite le 2026-09-28 (environ 17:54Z à 18:30Z). Moment C, procédure `docs/chantiers/controle/PROCEDURE.md`
(règles P-1 à P-10). Lecture seule sur le dépôt principal : aucun fichier, aucune branche, aucun commit, aucune poussée.
Demande revue : LIV-20260928-1705-K (texte exact : `scratchpad/gen/msg_K_m2r4.txt`, points 1 à 6).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`5a3c5b2`**. Tête identique au premier `git fetch` (17:54Z)
  et au dernier (18:27Z).
- Commits revus (`git log 63a330c..5a3c5b2`) : `9cbe730` (code et tests) et `5a3c5b2` (compte rendu). Base commune avec
  l'assemblage : `63a330c` (fusion demandée faite par K).
- Code propre à K : `git diff 63a330c 5a3c5b2`, **8 fichiers (+284, −59)** :
  - 4 sources : `modules/sync/service.ts` (+1, −1), `sync-server/main.ts` (+2, −2), `sync-server/server.ts` (+11, −2),
    `core/access/targets.ts` (+7, −2) ;
  - 3 fichiers de tests : `tests/integration/access-recordings.test.ts`, `tests/integration/sync-review-m2r2.test.ts`,
    `tests/unit/access.test.ts` ;
  - la fiche `docs/chantiers/K-collaboration.md`.
- Assemblage : **`77a86ae`** au début. Fusion à blanc complète et `npm run verify` faits sur `77a86ae` + K. Vers 18:20Z,
  la coordination a signalé l'avance de l'assemblage à **`a04d6df`** (`scripts/run-e2e.mjs`, `ECARTS.md`,
  `LIVRAISONS.md` ; aucun fichier de K). Pour cette tête : `git merge-tree` et contrôle des chevauchements seulement (pas
  de nouveau `verify`), comme la coordination l'a demandé.
- Autres branches non intégrées (P-8) : L `3b76bcc`, M `feb1567`, N `3d22cf3`.

**Référentiel lu** : `CLAUDE.md`, `PROCEDURE.md`, `REGISTRE_RESPONSABILITES.md` (lignes `UC36.comptes-droits`,
`UC42.point-synchronisation`, `TECH.transport-http`, `TECH.classification-adresses`), la demande de relance, la revue
précédente `revues/2026-09-28-moment-C-mission2r3-K.md` et ses essais, la fiche K à `5a3c5b2`,
`docs/coordination/REGISTRE_DECISIONS.md` (R-21, R-31), `LIVRAISONS.md` (LIV-20260928-1705-K), `docs/CONTRACTS.md`.

**Mentions** :
- **démontré** : essai exécuté par la revue ;
- **lu** : déduit du code ;
- **hypothèse** : non vérifiable ici ;
- **proposition** : correction suggérée, à décider.

**Fichiers produits** (dans `scratchpad/gen/`) :
- `essais-2026-09-28-mission2r4-K.test.ts.txt` : essais X1 à X6 et Y1 à Y5, à copier dans
  `tests/integration/zz-revue-m2r4-K.test.ts`. Les `expect` décrivent le comportement **observé** sur `5a3c5b2`.
- `revue-m2r4-K-mutations.py` : mutations. `revue-m2r4-K-lo-up.py` : active `lo` dans un espace réseau sans interface
  externe.
- Journaux : préfixe `revue-m2r4-K-`.

---

## Verdict

**Intégrable avec réserves écrites**

- **Contrôle des chevauchements (P-3) : aucun chevauchement trouvé** (sur `77a86ae`, la fusion à blanc et `a04d6df`).
  K ne modifie que des fichiers attribués. `src/core/extensions/addresses.ts` et `src/core/providers/**` ne sont pas
  modifiés. Aucune migration ajoutée ni modifiée.
- **`npm run verify` vert sur la fusion à blanc** `77a86ae` + K (sortie 0) :
  - vitest : **1198 réussis, 4 ignorés** (111 fichiers réussis, 1 ignoré) ;
  - Playwright : **60 réussis, 1 ignoré** (`extensions-host.spec.ts:224`, utilisateur non root) ;
  - fusion avec `a04d6df` : textuelle, sans conflit.
- **Points 1 à 6 de la relance : tous faits, prouvés par lecture et par exécution.** Aucune élévation de droits trouvée.
- **Essais de la revue : 11 sur 11 réussis** sur la tête K et sur la fusion (6 rejoués, dont X4 étendu et X6 mis à jour ;
  5 nouveaux).
- **Mutations : 21 au total.**
  - 17 détectées par les tests de K ;
  - 4 survivent aux tests de K. Parmi elles, 3 sont détectées par les essais de la revue (Y2). La dernière (M2) est sans
    portée de sécurité.
- **Réserves (aucune bloquante)** :
  - **M2R4-K-1** (mineur) : les tests de `checkBoundAddress` n'emploient que des adresses de classe `forbidden`.
    Accepter une adresse du réseau local ou publique, ou rétablir une seconde règle, n'est détecté par aucun test de K ;
  - **M2R4-K-2** (mineur, démontré ; défaut antérieur à la relance) : les valeurs `POS_SYNC_HOST` admises par
    `isLoopbackHost` mais qui ne sont pas des adresses IP (`[::1]`, `127.0.0.08`, `127.300.0.1`) partent encore au
    résolveur. Avec un résolveur normal, le point s'arrête sur une erreur non gérée, pile d'appels affichée ;
  - **M2R4-K-3** (information) : `classifyAddress` classe « boucle locale » des adresses IPv6 qui portent `127.x`
    (compatibles IPv4, NAT64, 6to4). Pour une adresse d'écoute, ce sens n'est pas celui de « ce poste ». Chemin
    théorique : il n'existe qu'avec M2R4-K-2 ;
  - **M2R4-K-4** (information) : textes. Le refus sur une réponse contradictoire du module dit « élément introuvable » ;
    le texte de portée du catalogue ne cite pas la limite de l'extraction.

---

## Points demandés

| Point | Fait | Preuve par lecture | Preuve par exécution |
|---|---|---|---|
| **1. M2R3-K-1** (assistant = permission du projet ; ADR-K2 ; W9 étendu) | **oui** | Fiche l. 403-409 (ADR-K2 : « préparer ou envoyer à un assistant (`providers.preview`, `providers.run`…) reste une permission du projet … peut transcrire son audio … mais pas en extraire les actions ») ; corrections l. 976-979 et l. 1023-1025. Test W9 étendu : `access-recordings.test.ts:174-189`. `catalog.ts` inchangé : `providers.preview` et `providers.run` restent `project()` (l. 326-327) | X4 : 6 comptes × 21 appels ; X5 ; Y4 (appels directs). Voir « Essais ». Mutations M20 et M21 (assistant ciblé par la réunion source) détectées par le W9 étendu |
| **2. M2R3-K-3** (écoute sur `127.0.0.1` pour `localhost`) | **oui** | `listenHost` (`server.ts:77-79`) : sans TLS, `host.toLowerCase() === 'localhost'` → `127.0.0.1` ; appelé par `main.ts:29` ; test `sync-review-m2r2.test.ts:116-130` | Y1 (processus réel du point, résolveur hostile simulé) : `localhost`, `LOCALHOST`, `LocalHost` → écoute sur `127.0.0.1`, réponse 401 sur `127.0.0.1`, aucun nom résolu. `LOCALHOST.`, `localhost.` → refus (sortie 2) avant l'écoute. Mutations M1, M3 à M6 détectées |
| **3. M2R3-K-2** (réponse du module contradictoire → cible prudente) | **oui** | `fromModule` (`targets.ts:220`) : objet connu d'un autre projet que celui du module → `{ projectId: null, unresolved: objectId }` ; aucune règle `anyScope` ne l'accorde (`decision.ts:234`) | X6 : niveau pur et application ; Y3 : 9 variantes. Mutations M11 à M13 détectées |
| **4. `checkBoundAddress` sur `addresses.ts`** | **oui** | `server.ts:18` (import de `classifyAddress`) et `:67-71` (`classifyAddress(address) === 'loopback'`) ; `git diff 63a330c 5a3c5b2 -- src/core/extensions/addresses.ts src/core/providers/` vide | Y2 : équivalence sur 31 adresses. Réserve M2R4-K-1 (tests) ; information M2R4-K-3 |
| **5. M2R3-K-4** (tests X2, « module → projet inconnu », W3 et W11 visibles) | **oui** | X2 dans `sync-review-m2r2.test.ts:176-236` ; cas « projet inconnu » dans `tests/unit/access.test.ts:288-300` ; W3 `it.skipIf(!EXTERNAL_IP)` avec la raison dans le titre (l. 38) ; W11 réécrit sans interface externe (`listen` détourné vers `0.0.0.0`, l. 107-114) | Sans interface externe : W3 **ignoré et affiché**, W11 réussi (voir « Essais »). Mutations N4 (M17) et N14 (M14), survivantes de la revue précédente, **détectées** |
| **6. M2R3-K-5** (import inutilisé) | **oui** | `sync/service.ts:11` : `isLoopbackHost` retiré de l'import ; `isLoopbackHost` reste utilisée dans `server.ts:52` (`checkServerOptions`) | typage vert (`verify`) |

Détail des preuves :
- **Point 1, X4** : les comptes Obé, Obp, Tya, Tyb (réunion en objet ou en type) et Aut (autre réunion) reçoivent
  `FORBIDDEN` pour `previewExtraction` et `extractActions`. Aucune requête ne part vers l'assistant, aucune proposition
  n'est créée. Lou (projet) : les deux réussissent (1 requête, 2 propositions).
- **Point 1, X5** : refus de `extractActions` avec « … (providers.run) sur le projet « Alpha » — accordée seulement sur
  l'objet … ». Transcription permise : 1 envoi audio.
- **Point 1, Y4** : appels directs `providers.preview` et `providers.run` refusés, y compris avec la réunion comme
  `sourceItemId`, avec `recordingGuard` pointant la transcription de la réunion, et avec l'identifiant de la réunion
  passé comme `projectId`. Rien n'est envoyé, aucune proposition n'est créée.
- **Point 2, Y1** : le seul appel à `dns.lookup` porte sur le littéral `127.0.0.1` ; aucun nom n'est demandé au
  résolveur.
- **Point 3, X6** : l'enregistrement est rattaché en base à Bêta. Obé, Tya, Lou et Béa sont refusés sur `previewSend`
  et `transcribe`, sans envoi audio. Tous (tout l'espace) est permis.
- **Point 4, Y2** : sans TLS, une adresse liée est acceptée si et seulement si `classifyAddress` rend `loopback` ; sous
  TLS, toujours acceptée.

Autres consignes :
- **Fusion de `63a330c`** : faite ; c'est la base commune de K et de l'assemblage.
- **« LIV-20260928-1705-K reçu »** : inscrit au journal de la fiche (entrée 2026-09-28T17:06Z).
- **Compte rendu de K** : exact.
  - « vitest 1184 réussis, 4 ignorés (112 fichiers) » : retrouvé sur `5a3c5b2`, après le rejeu d'un test de durée hors
    de K.
  - Les 3 mutations citées (`signal`, `listenHost` retiré, contradiction retirée) sont détectées ici aussi (M17, M1, M11).
  - Limites écrites : exactes. Non dites : M2R4-K-1 à M2R4-K-3.

---

## Constats

### M2R4-K-1 — Tests de `checkBoundAddress` limités aux adresses de classe `forbidden` (démontré) — mineur

- **Où** :
  - `tests/unit/sync-point.test.ts:55-60` : les adresses refusées essayées sont `192.0.2.2` (plage de documentation) et
    `0.0.0.0` ;
  - `tests/integration/sync-review-m2r2.test.ts:107-114` (W11) : écoute détournée vers `0.0.0.0`.
  - Toutes sont de classe `forbidden` pour `addresses.ts`.
- **Preuve** (`revue-m2r4-K-mutations.log`), trois mutations de `server.ts:70` **survivent** aux 108 tests de K :
  - M7 : accepter tout sauf `forbidden` ;
  - M8 : accepter `loopback`, `private`, `link_local` et `shared` ;
  - M10 : rétablir la seconde règle d'avant la relance (`::1` ou `127.` après retrait de `::ffff:`).
  - Toutes sont détectées par l'essai Y2 de la revue (`revue-m2r4-K-mutations-essais.log`).
- **Scénario** : une modification future qui accepterait `LOCAL_CLASSES` passerait les tests.
  - Un point lancé par un nom qu'un résolveur fait pointer vers l'adresse du réseau local du poste (`192.168.1.10`) écouterait
    alors en clair sur le réseau, sans refus.
  - C'est précisément le cas réel que le contrôle couvre : les interfaces d'un vrai poste sont `private` ou `public`,
    jamais `192.0.2.x`.
  - Pour M10, aucun test n'attache le point 4 (« règle unique ») : l'ancienne règle et la nouvelle ne diffèrent que sur des
    formes rares (`0:0:0:0:0:0:0:1`, `::ffff:7f00:1`, `127.0.0.1%lo`, formes IPv6 qui portent `127.x`).
- **Correction proposée (K)** : compléter `sync-point.test.ts` :
  - refus de `10.0.0.1`, `192.168.1.10`, `8.8.8.8`, `fe80::1`, `fd00::1`, `169.254.169.254`, `100.64.0.1` sans TLS ;
  - test d'équivalence `checkBoundAddress(x, false) === null` ⇔ `classifyAddress(x) === 'loopback'` sur une liste qui
    contient `0:0:0:0:0:0:0:1` et `::ffff:7f00:1` (reprendre Y2).

### M2R4-K-2 — Point lancé avec un hôte « ce poste » qui n'est pas une adresse IP : résolution de nom et arrêt non géré (démontré) — mineur, antérieur à la relance

- **Où** :
  - `checkServerOptions` (`server.ts:51-54`) accepte tout hôte admis par `isLoopbackHost` (M) : `localhost`, `[::1]`,
    `::1`, et tout texte `127.\d{1,3}.\d{1,3}.\d{1,3}`, y compris `127.300.0.1` ou `127.0.0.08` ;
  - `listenHost` (`server.ts:77-79`) ne traite que `localhost` ;
  - `main.ts:29` passe le reste tel quel à `server.listen`, qui l'envoie à `dns.lookup` ;
  - `main.ts` n'a aucun gestionnaire `error`.
- **Preuves (Y1, et lancement direct du point avec le résolveur du système)** :
  - `POS_SYNC_HOST=[::1]` : `Error: getaddrinfo ENOTFOUND [::1]`, « Unhandled 'error' event », sortie 1, pile d'appels
    affichée ;
  - `127.0.0.08` : même erreur (`ENOTFOUND 127.0.0.08`) ;
  - `::1` sur ce conteneur sans IPv6 : `listen EAFNOSUPPORT`, erreur non gérée, sortie 1 ;
  - avec un résolveur hostile simulé (tout nom → `192.0.2.2`), `[::1]`, `127.0.0.08` et `127.300.0.1` sont demandés au
    résolveur. Le point écoute sur `192.0.2.2`, puis `checkBoundAddress` le refuse après l'écoute (« Écoute sur l'adresse
    192.0.2.2 sans HTTPS refusée », sortie 2). Le filet de sécurité fonctionne.
- **Portée** :
  - aucune fuite : le poste n'envoie jamais le jeton vers ces formes. L'analyseur d'adresses refuse `127.300.0.1` ;
    `127.0.0.08` et les noms sont refusés par `checkPointEndpoint` ;
  - disponibilité et lisibilité seulement : l'administrateur voit une pile d'appels au lieu d'un message ;
  - `[::1]` est la forme que la fiche conseille pour le poste (« à saisir en littéral (`http://[::1]:<port>`) »). Un
    administrateur peut la reprendre pour `POS_SYNC_HOST` ;
  - défaut présent depuis la relance 2 : il n'est pas introduit par cette relance, mais il reste hors de la décision
    M2R3-K-3, qui ne vise que `localhost`.
- **Correction proposée (K, dans ses fichiers, sans toucher `endpoint.ts` ni `addresses.ts`)** :
  - dans `listenHost` sans TLS, ramener `[::1]` à `::1` ;
  - dans `checkServerOptions` sans TLS, refuser avant l'écoute (sortie 2, message lisible) tout hôte qui n'est ni
    `localhost` ni une adresse IP littérale (`net.isIP`) ;
  - ajouter `server.on('error', …)` dans `main.ts` : message lisible, sortie 2 ;
  - tests : `[::1]`, `127.300.0.1` (refus lisible sans appel au résolveur), `::1` sans IPv6 (message lisible).
  - Cela ferme aussi le seul chemin de M2R4-K-3.

### M2R4-K-3 — Pour une adresse d'écoute, `loopback` de `addresses.ts` a un sens plus large que « ce poste » (démontré au niveau pur) — information

- **Où** : `classifyAddress` (`addresses.ts:83-116`, N). Elle classe `loopback`, d'après l'adresse IPv4 portée, les
  formes compatibles IPv4 (`::7f00:1`, `::127.0.0.1`), IPv4 traduite (`::ffff:0:127.0.0.1`), NAT64 (`64:ff9b::7f00:1`,
  `64:ff9b:1::7f00:1`) et 6to4 (`2002:7f00:1::1`). C'est juste pour une **destination** (règle de N).
  `checkBoundAddress` (`server.ts:70`) l'applique à une **adresse de socket liée**.
- **Preuve (Y2)** : ces 6 formes sont maintenant acceptées sans TLS ; la règle d'avant les refusait.
  - En sens inverse, `127.0.0.1%lo` est maintenant refusée (plus prudent).
  - `0:0:0:0:0:0:0:1` et `::ffff:7f00:1` sont acceptées (juste).
- **Portée (lu, hypothèse)** : une socket liée à `2002:7f00:1::1` est joignable par le réseau si cette adresse est
  attribuée à une interface. Cela suppose trois conditions :
  - un hôte admis par `isLoopbackHost` qui soit envoyé au résolveur (M2R4-K-2) ;
  - un résolveur hostile ;
  - une telle adresse attribuée localement.
  - Non démontré : aucune adresse de ce type ici. Aucun jeton n'est exposé (le poste ne les contacte pas).
- **Proposition** : corriger M2R4-K-2 suffit (sans TLS, seuls `localhost` ramené à `127.0.0.1` et des littéraux
  `127.x` ou `::1` sont écoutés). Si la coordination veut une garde de plus, demander à N (responsable de `addresses.ts`)
  une fonction propre à une adresse de socket (`::1`, `127/8`, `::ffff:127/104`), plutôt qu'une seconde règle chez K.

### M2R4-K-4 — Textes : « élément introuvable » pour une réponse contradictoire ; portée du catalogue sans la limite de l'extraction (démontré, lu) — information

- **Refus (X6)** : « … sur l'espace (élément introuvable : seule une permission sur tout l'espace s'applique) ».
  - L'élément existe ; ce sont ses données qui se contredisent (`decision.ts:196`, via `unresolved`).
  - Le message ne fait apparaître aucun identifiant de la réunion (vérifié).
  - Portée nulle aujourd'hui : aucune méthode ne produit cette incohérence (lu, revue précédente).
- **Catalogue (lu)** :
  - `access.catalog` donne pour `recordings.previewExtraction` et `recordings.extractActions` : « élément (transcriptId) :
    objet rattaché selon son module (réunion), sinon son projet » (`targets.ts:241`, `catalog.ts:433`) ;
  - ce texte ne dit pas que la préparation et l'envoi à l'assistant demandent une permission du projet (ADR-K2) ;
  - l'écran « Membres et rôles » n'affiche pas ce texte aujourd'hui (`RoleEditor.tsx` n'utilise que le libellé).
- **Proposition (K, facultatif)** :
  - pour une contradiction, un motif distinct (« données incohérentes : seule une permission sur tout l'espace
    s'applique ») ;
  - pour les deux méthodes d'extraction, préciser dans le texte de portée qu'elles demandent aussi « Préparer » ou
    « Envoyer une demande à un assistant » sur le projet.

---

## Essais

Fichier : `essais-2026-09-28-mission2r4-K.test.ts.txt` (version finale, **11 essais**).

| Essai | Objet | Résultat observé (tête `5a3c5b2`) |
|---|---|---|
| X1 (rejoué, 21 adresses) | Liaison en clair du poste vers le point, résolveur hostile simulé | 0 jeton hors du poste ; 0 nom résolu en http ; `LOCALHOST`, `localhost`, `LocalHost/base/` arrivent sur `127.0.0.1` avec `Host: localhost:<port>` ; `LOCALHOST.`, `localhost.`, `0.0.0.0`, `[::ffff:127.0.0.1]` : refusées, aucune connexion |
| X2 (rejoué) | Client `localhost` borné | Réponse muette et corps interrompu : `timeout` (0,40 s) ; 64 Kio : `too_large` ; 302 non suivie (1 requête) ; port fermé : `network` |
| X3 (rejoué, 25 hôtes) | Règle unique « ce poste » | La décision du point suit `isLoopbackHost` pour chaque hôte |
| X4 (rejoué, étendu) | W9 : 6 comptes × 21 appels, dont `extractActions` A et B, identifiants forgés, paramètres mêlés | Comptes limités à la réunion : lecture, `previewSend`, `transcript`, `sendAllowed` permis ; `previewExtraction` et `extractActions` refusés ; **0 requête et 0 proposition** (Obé, Obp, Tya, Tyb, Aut) ; Lou : 1 requête, 2 propositions ; Bêta refusée à tout compte limité à Alpha ; paramètres mêlés : `VALIDATION` ; identifiants forgés : jamais `OK` |
| X5 (rejoué) | Écritures d'un compte limité à la réunion | `transcribe` permis (1 envoi audio, conforme à la décision) ; `extractActions` : `FORBIDDEN` sur `providers.run`, 0 requête, 0 proposition |
| X6 (attente changée) | Réponse contradictoire du module | Niveau pur : `{ projectId: null, unresolved: <réunion> }`, couverte seulement par tout l'espace. Application : Obé, Tya, Lou, Béa refusés (`previewSend`, `transcribe`, 0 envoi audio) ; Tous permis |
| **Y1** (nouveau, 16 valeurs de `POS_SYNC_HOST`, processus réel) | Écoute du point | `localhost` (3 casses) : `127.0.0.1`, 401, seul appel à `dns.lookup` sur le littéral `127.0.0.1` ; `127.0.0.2` : écoute ; `LOCALHOST.`, `localhost.`, `0.0.0.0`, `::`, `::ffff:127.0.0.1`, `127.1`, `point.localhost`, `192.0.2.2` : sortie 2 avant l'écoute, aucun appel au résolveur ; `[::1]`, `127.0.0.08`, `127.300.0.1` : résolus par nom puis refusés après l'écoute (M2R4-K-2) ; `::1` : `EAFNOSUPPORT` non géré (pas d'IPv6 ici) ; jamais le jeton dans la sortie |
| **Y2** (nouveau, 31 adresses) | `checkBoundAddress` = `classifyAddress` | Équivalence vérifiée ; sous TLS, toujours acceptée ; 9 différences avec la règle d'avant (M2R4-K-3) ; `listenHost` : seul `localhost` (toutes casses, sans TLS) est remplacé ; `localhost.`, ` localhost` et `[::1]` rendus tels quels |
| **Y3** (nouveau, 9 réponses du module) | Réponses du crochet, niveau pur | Contradiction : prudente ; accord : objet ; projet inconnu : ignoré (historique) ; projet nul pour un objet de P1 : `{ projectId: null }` (espace, sans marque ; équivalent à prudent pour les méthodes actuelles, aucune règle `moduleEntity` n'est `anyScope`, lu) ; objet absent de la table des objets : réponse du module non comparée (information : les crochets actuels rendent toujours un objet du noyau, lu) |
| **Y4** (nouveau) | Appels directs `providers.preview` et `providers.run` par Obé, Obp, Tya, Tyb | Tous `FORBIDDEN` (réunion source, garde de transcription, `projectId` = identifiant de la réunion) ; 0 requête, 0 proposition |
| **Y5** (nouveau) | `sendAllowed` appelée par le W9 de K avec l'identifiant de l'enregistrement comme repère | Tête K : `allowed: true`. Fusion (M relance 4) : `allowed: false`, « Repère … introuvable ». L'assertion de K (`not FORBIDDEN`) reste une preuve valable du droit d'accès : le contrôle d'accès passe avant le module. Pas de constat |

**Sans interface externe** (`unshare -n`, `lo` seule) : essais de K et de la revue dans leur version d'alors (sans Y5),
`revue-m2r4-K-sans-interface.log`.
- W3 de K est **affiché comme ignoré** (« ↓ … (ignoré sans interface IPv4 externe) ») ;
- W11 et le test M2R3-K-3 de K réussissent ;
- X1 de la revue échoue visiblement (« interface externe nécessaire ») ;
- Y1 échoue pour `[::1]` (`192.0.2.2` ne peut pas être liée : sortie 1 au lieu de 2), ce qui est attendu dans cet
  environnement.

---

## Mutations

Copie `rv-k-m2r4-tete` (`5a3c5b2`). Chaque mutation est annulée après son essai. `git status` est propre à la fin, hors
le fichier d'essais.

Tests de K (17 fichiers) :
- `tests/unit/access`, `sync`, `sync-point` ;
- `tests/integration/access*` (10 fichiers), `api-guard`, `meetings-access`, `sync`, `sync-review-m2r2`.

Témoin **108 réussis sur 108**. **21 mutations : 17 détectées, 4 survivantes.** Survivantes rejouées contre les essais
de la revue (témoin 11 sur 11) : 3 détectées, 1 survit.

| Mutation | Tests de K | Essais de la revue |
|---|---|---|
| M1 `main.ts` : `listenHost` retiré | détectée (M2R3-K-3) | — |
| M2 `main.ts` : `listenHost(host, false)` (même avec TLS) | **survit** | **survit** (sans portée de sécurité : écoute locale dans les deux cas ; aucun essai du point sous TLS) |
| M3 `listenHost` : casse non ignorée | détectée | — |
| M4 `listenHost` : remplacement aussi sous TLS | détectée | — |
| M5 `listenHost` : `::1` au lieu de `127.0.0.1` | détectée | — |
| M6 `listenHost` : `0.0.0.0` au lieu de `127.0.0.1` | détectée | — |
| M7 `checkBoundAddress` : tout sauf `forbidden` | **survit** | détectée (Y2) |
| M8 `checkBoundAddress` : `LOCAL_CLASSES` acceptées | **survit** | détectée (Y2) |
| M9 `checkBoundAddress` : contrôle aussi sous TLS | détectée (`sync-point`) | — |
| M10 `checkBoundAddress` : seconde règle d'avant rétablie | **survit** | détectée (Y2) |
| M11 contradiction retirée (le projet de l'objet l'emporte) | détectée (2 tests) | — |
| M12 contradiction → réponse du module (comportement d'avant) | détectée (2 tests) | — |
| M13 contradiction → espace sans marque | détectée (unitaire) | — |
| M14 contrôle `isProject` retiré (N14 de la revue précédente) | détectée (unitaire) | — |
| M15 projet inconnu → espace | détectée (unitaire) | — |
| M16 projet nul → réponse ignorée | détectée (unitaire) | — |
| M17 `signal` non transmis (N4 de la revue précédente) | détectée (X2 de K) | — |
| M18 en-tête `Host` non conservé | détectée (2 tests) | — |
| M19 `main.ts` : `checkBoundAddress(…, true)` | détectée (W11) | — |
| M20 `providers.run` ciblée d'abord par `sourceItemId` (réunion) | détectée (W9 étendu, précisions de M) | — |
| M21 `providers.preview` ciblée d'abord par `sourceItemId` | détectée (W9 étendu, précisions de M) | — |

Toutes les détections viennent d'une assertion du comportement visé (noms des tests en échec dans
`revue-m2r4-K-mutations.log`) ; aucune ne vient d'un délai dépassé.

---

## Chevauchements

- **Fichiers modifiés par K** (`git diff --name-only 63a330c 5a3c5b2`) : 8, tous dans les « Fichiers attribués » de K
  (fiche l. 139-149) :
  - `src/core/access/**`, `src/backend/sync-server/**`, `src/backend/modules/sync/**` ;
  - `tests/unit/access*` ; `tests/integration/access*` et `sync*` ;
  - la fiche.
- **Fichiers des autres, en lecture seule (P-6)** :
  - `src/core/extensions/addresses.ts` (N, `TECH.classification-adresses`) : **non modifié**, importé seulement ;
  - `src/core/providers/endpoint.ts` (M) : non modifié.
- **Assemblage** : aucun fichier de K modifié depuis `63a330c` (`77a86ae`, puis `a04d6df`).
- **Branches non intégrées (P-8)** :
  - L `3b76bcc` et N `3d22cf3` : aucun fichier commun ; aucune ne touche `addresses.ts`, `endpoint.ts`, `core/access`,
    `sync-server`, `modules/sync` ;
  - M `feb1567` : modifie `recordings/service.ts` (cause exacte après suppression de l'audio), sans lien avec la cible
    d'accès ;
  - `git merge-tree` de K avec chacune : sortie 0.
- **Contrôle automatique** : `check-overlaps --chantier K` et `--statique` rendent « aucun chevauchement trouvé »
  (0/0/0/0) sur `77a86ae`, sur la fusion et sur `a04d6df`.
- **P-4, règle unique** :
  - la classification propre de `checkBoundAddress` est retirée au profit de `classifyAddress` (N) : c'est une
    réutilisation, pas une seconde implémentation ;
  - `listenHost` n'est pas une règle « ce poste » : il ne fait que ramener le nom `localhost` au littéral ;
  - `checkServerOptions` s'appuie toujours sur `isLoopbackHost` (M).
- **Migrations** : `tests/unit/migrations-frozen.test.ts` avec `MIGRATIONS_FINGERPRINTS_OUT` donne 23 empreintes sur
  `77a86ae` et 23 sur la fusion, **identiques**. `sync.0001_point` =
  `60374ed3819fb6e5035fb51c9c4010cbdae02129e58f2257f1fd2aaa67376f4e`. Aucune migration ajoutée ni modifiée ; 25 tests
  réussis.
- **Dépendances** : aucune modification (`package.json`, `package-lock.json`) ; `node_modules` en lien depuis le dépôt
  principal.

**Verdict P-3 : aucun chevauchement trouvé.**

---

## Vérifications exécutées

Copies détachées (toutes supprimées à la fin par `git worktree remove --force`) :
- `rv-k-m2r4-tete` (`5a3c5b2`) ;
- `rv-k-m2r4-fus` (`77a86ae` + `git merge --no-edit 5a3c5b2` = `8482858`, arbre `608ddb9`, identique à
  `git merge-tree --write-tree 77a86ae 5a3c5b2`) ;
- `rv-k-m2r4-assemb` (`77a86ae`, puis `a04d6df`).

Dossiers `pos-e2e-*`, `pos-host-*`, `playwright-artifacts-*` de plus de 20 min retirés de `/tmp` après le passage e2e et
à la fin (commande de la consigne).

| Commande | Résultat |
|---|---|
| `git fetch origin` (17:54Z ; 18:2xZ ; 18:27Z) | K `5a3c5b2` inchangée ; assemblage `77a86ae` puis `a04d6df` |
| `npm run verify` sur la fusion `8482858` (17:55:02Z à 18:07:38Z ; journal `revue-m2r4-K-verify-fusion.log`) | **sortie 0**. Typage vert ; « Frontières d'architecture : conformes » ; « aucun chevauchement trouvé ». Vitest **111 fichiers réussis, 1 ignoré ; 1198 réussis, 4 ignorés (1202)**. Playwright **60 réussis, 1 ignoré** (7,6 min ; ignoré : `extensions-host.spec.ts:224`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis. Charge du poste 18 à 24 pour 4 cœurs ; aucun échec |
| `git merge-tree --write-tree a04d6df 5a3c5b2` | sortie 0, arbre `7de1b4c` ; aucun fichier commun avec `77a86ae..a04d6df` |
| `node scripts/controle/check-overlaps.mjs --chantier K` (fusion ; `77a86ae` ; `a04d6df`) | sortie 0 ; « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information |
| `node scripts/controle/check-overlaps.mjs --statique` (fusion ; `77a86ae` ; `a04d6df`) | sortie 0 ; « aucun chevauchement trouvé » |
| empreintes des migrations (`77a86ae`, fusion) | 23 = 23, identiques ; `sync.0001_point` inchangée ; `migrations-frozen.test.ts` 25 réussis |
| essais de la revue, version finale (tête `5a3c5b2`) | **11 réussis sur 11** (`revue-m2r4-K-essais.log`) |
| essais de la revue, version finale (fusion `8482858`) | **11 réussis sur 11** (`revue-m2r4-K-essais-fusion.log`) |
| essais de K et de la revue sans interface externe (`unshare -n`, version sans Y5) | W3 de K ignoré et affiché ; W11 et M2R3-K-3 réussis ; X1 et Y1 (`[::1]`) de la revue en échec visible (attendu) |
| mutations (`revue-m2r4-K-mutations.py`) | témoin 108 sur 108 ; 21 mutations : 17 détectées, 4 survivantes |
| survivantes contre les essais (`--essais --seules M2,M7,M8,M10`) | témoin 11 sur 11 ; M7, M8, M10 détectées (Y2) ; M2 survit |
| `npx vitest run` complet sur la tête `5a3c5b2` (18:21:54Z à 18:26:50Z) | 1 échec : `tests/unit/imports.test.ts:166`, borne de durée, 2049 ms > 2000 ms, charge 17 pour 4 cœurs, fichier hors de K ; 1183 réussis, 4 ignorés |
| `npx vitest run tests/unit/imports.test.ts` (rejeu seul) | 25 réussis sur 25. Total sur la tête : **1184 réussis, 4 ignorés (112 fichiers)**, conforme au compte rendu de K |
| lancement direct de `main.ts` empaqueté, résolveur du système | `[::1]` : `ENOTFOUND`, sortie 1 ; `::1` : `EAFNOSUPPORT`, sortie 1 ; `127.0.0.08` : `ENOTFOUND`, sortie 1 (M2R4-K-2) |
| interfaces du conteneur | `lo` : `127.0.0.1` seule (pas d'IPv6) ; `eth0` : `192.0.2.2` ; `getent hosts localhost` : `127.0.0.1` |

---

## Non vérifié

- **Windows et macOS** : non essayés. L'écoute `localhost` → `127.0.0.1` est vérifiée sous Linux seulement.
- **IPv6** : `[::1]` et `::1` ne peuvent être ni joints ni écoutés ici (pas d'IPv6 sur la boucle).
- **Résolveur réel hostile** : réponses simulées dans le processus (`dns.lookup` remplacé), pas de serveur DNS.
- **Point sous TLS** : `main.ts` avec certificat et clé n'est pas lancé (d'où la survivante M2).
- **Adresse IPv6 exotique attribuée localement** (M2R4-K-3) : non démontré ; hypothèse seulement.
- **`npm run verify` sur `a04d6df` + K** : non refait. Fusion textuelle seulement (`git merge-tree`) et contrôle des
  chevauchements ; les changements de `a04d6df` ne touchent que `scripts/run-e2e.mjs` et la documentation de la
  coordination.
- **e2e sur la tête K seule** : non rejoué (vitest complet seulement).
- **Écran « Membres et rôles »** : la conséquence de la décision M2R3-K-1 (un compte limité à une réunion transcrit mais
  n'extrait pas) n'y a pas été regardée.

---

## Demandes au coordinateur

1. **Intégrer K** (`5a3c5b2`) : aucune partie bloquée ; rien à figer (aucune migration nouvelle). La fusion avec
   `a04d6df` est sans conflit textuel. Proposition : un `npm run verify` sur la fusion réelle, comme d'habitude.
2. **Registre des responsabilités**, textes prêts à publier :
   - `UC36.comptes-droits`, ajouter en fin de preuve : « ; relance 4 intégrée `<commit>` (revue
     `revues/2026-09-28-moment-C-mission2r4-K.md`) : limite M2R3-K-1 écrite dans l'ADR-K2 (préparer ou envoyer à un
     assistant reste une permission du projet), W9 étendu à `previewExtraction` et `extractActions` ; réponse
     contradictoire d'un module → cible prudente (M2R3-K-2) ; M2R3-K-4 levée ; réserve mineure M2R4-K-4 (textes) »
   - `UC42.point-synchronisation`, ajouter : « ; relance 4 intégrée `<commit>` : le point écoute sur `127.0.0.1` pour
     `localhost` sans TLS (`listenHost`, M2R3-K-3) ; adresse liée classée par `addresses.ts` (N) ; réserves mineures
     M2R4-K-1 (tests de `checkBoundAddress`), M2R4-K-2 (hôte « ce poste » non IP résolu par nom, arrêt non géré) »
   - `TECH.classification-adresses`, remplacer « `checkBoundAddress` (K, point de synchronisation) la réutilisera après
     l'intégration de la mission 2 de N (revue M2R2-K-5) » par « `checkBoundAddress` (K, point de synchronisation) la
     réutilise (intégré `<commit>`) ; pour une adresse de socket liée, `loopback` inclut les formes IPv6 qui portent
     `127.x` (M2R4-K-3, information) »
3. **Contrats (`docs/CONTRACTS.md`)**, ligne proposée : « 2026-09-28 | Module `sync` (K) ; contrôle d'accès (K) |
   Intégration de la relance 4 de la mission 2 de K (`<commit>`, tête `5a3c5b2`) : point de synchronisation lancé avec
   `POS_SYNC_HOST=localhost` sans TLS → écoute sur `127.0.0.1` (`listenHost`) ; adresse liée contrôlée par
   `classifyAddress` (`addresses.ts`, N) ; cible d'accès prudente (tout l'espace) si le crochet `resolveAccessTarget`
   d'un module rend un objet d'un autre projet que le sien ; préparer ou envoyer à un assistant reste une permission du
   projet (un compte limité à une réunion transcrit, n'extrait pas) ; aucune méthode ni schéma modifié »
4. **Statut** (`STATUS.md`, UC-36 et UC-42) : relance 4 intégrée ; réserves M2R4-K-1 à M2R4-K-4 (mineures ou
   information).
5. **Prochaine relance de K** (si la coordination la juge utile ; aucune n'est bloquante) :
   - M2R4-K-1 : tests de refus de `checkBoundAddress` pour les adresses privées, publiques et de lien local, et test
     d'équivalence avec `classifyAddress` (reprendre Y2) ;
   - M2R4-K-2 : sans TLS, `[::1]` ramené à `::1`, refus lisible avant l'écoute de tout hôte qui n'est ni `localhost` ni
     une adresse IP littérale, gestionnaire `error` dans `main.ts` (sortie 2, message lisible), avec tests ;
   - M2R4-K-4 : motif propre à une réponse contradictoire ; texte de portée des deux méthodes d'extraction.
6. **M2R4-K-3, décider** : laisser tel quel (le chemin disparaît avec M2R4-K-2, proposition de la revue), ou demander à N
   une fonction « adresse de socket locale » dans `addresses.ts`. Pas de seconde règle chez K.

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
