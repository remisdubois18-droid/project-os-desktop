# Revue indépendante — chantier K, relance 3 de la mission 2

Revue faite le 2026-09-28 (environ 15:50Z à 16:55Z), en lecture seule sur le dépôt principal (moment C,
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Demande revue : LIV-20260928-1450-K,
`docs/coordination/LIVRAISONS.md` de la coordination (l. 730 à `105bd29`).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`b67214d`**, inchangée du premier au dernier `git fetch`
  (15:50Z, 15:56Z, 16:26Z, 16:50Z). Tête revue précédemment : `285b918` (revue `2026-09-28-moment-C-mission2r2-K.md`).
- Commits revus (`git log 66f22b3..b67214d`) : `4724c48` (relance 3, M2R2-K-1, -2, -3, -5) et `b67214d` (compte rendu).
  La branche a d'abord été avancée sans commit de fusion jusqu'à `66f22b3` (K `285b918` intégré par `8c384fe`, puis
  relance 3 de M).
- Code propre à K : `git diff 66f22b3 b67214d`, **10 fichiers (+454, −41)** : 3 sources (+87, −26 :
  `modules/sync/service.ts`, `core/access/catalog.ts`, `core/access/targets.ts`), 6 fichiers de tests, la fiche.
- Coordination : **`105bd29`** au début (depuis `66f22b3` : documents seulement). Puis **`8b5107d`** vers 16:26Z
  (intégration de la mission 2 de N, `27098fa` : 45 fichiers, aucun de K). Fusions à blanc et `verify` faits sur les deux
  têtes. L : `4752ec4` puis `fdc2863` ; M : `422eb77` (relance 4, non intégrée) ; N : `7598c63` (intégré) puis `25c39f0`.

**Mentions** : **démontré** (essai exécuté par la revue) ; **lu** (déduit du code) ; **probable** (non vérifiable ici).

**Fichiers d'essai** (dans `scratchpad/gen/`) : `revue-m2r3-K-essais.test.ts.txt` (essais X1 à X6, à copier dans
`tests/integration/zz-revue-m2r3-K.test.ts` ; les `expect` décrivent le comportement **observé** sur `b67214d`),
`revue-m2r3-K-mutations.py` (mutations).

---

## Verdict

**Intégrable avec réserves écrites**

- Contrôle des chevauchements (P-3) : **aucun chevauchement trouvé**, sur `105bd29` puis sur `8b5107d`. Les 10 fichiers
  modifiés par K sont tous dans ses fichiers attribués. Fusions à blanc sans conflit avec la coordination (deux têtes),
  L, M et N.
- `npm run verify` vert sur `b67214d` (vitest **1150 réussis, 4 ignorés** ; Playwright **59 réussis, 1 ignoré**), sur
  la fusion `105bd29` + K (mêmes nombres) et sur la fusion `8b5107d` + K (vitest **1180 réussis, 4 ignorés** ;
  Playwright **60 réussis, 1 ignoré** ; en trois passages, pour des causes d'environnement, voir « Commandes et
  résultats »).
- Les trois décisions sont appliquées :
  - **M2R2-K-2** : une adresse http du point n'est **jamais résolue**. Résolveur simulé (tout nom → adresse externe),
    19 adresses : **aucun jeton hors du poste, aucune résolution de nom en http** (X1). `LOCALHOST`, `localhost`,
    `LocalHost/base/` arrivent sur `127.0.0.1` avec `Host: localhost:<port>`. `localhost.` est refusée. `[::1]` est
    acceptée (injoignable ici : pas d'IPv6 sur la boucle). `127.0.0.2` arrive sur `127.0.0.2`.
  - **M2R2-K-5** : `isLiteralLoopback` est retirée. Le point suit `isLoopbackHost` de M (22 hôtes, X3). `endpoint.ts`
    n'est pas modifié. Une modification de la règle de M est suivie par le point (mutation N6).
  - **M2R2-K-3** : W9 rejoué. Obé (objet réunion) et Tya (type `reunion`) : `recordings.previewSend`, `transcript`,
    `sendAllowed` **permis** (X4). **Aucune élévation trouvée** : enregistrement ou transcription de Bêta refusés à tout
    compte limité à Alpha ; identifiants forgés refusés ou introuvables ; paramètres mêlés refusés par le schéma.
- **M2R2-K-1** : les 6 mutations survivantes de la revue précédente sont **toutes détectées** par les tests de K.
- Aucune migration nouvelle ni modifiée ; `sync.0001_point` inchangée (`60374ed3…`).
- **Réserves** (aucune bloquante) :
  - **M2R3-K-1** (mineur) : l'extraction des actions reste refusée à un compte limité à la réunion (appels imbriqués
    `providers.preview` et `providers.run`, au niveau du projet). La fiche dit le contraire ; aucun test ;
  - **M2R3-K-2** (information, défense en profondeur) : la réponse du module l'emporte même quand elle contredit le
    projet de la réunion ;
  - **M2R3-K-3** (mineur, probable) : un point lancé avec `POS_SYNC_HOST=localhost` peut écouter sur `[::1]` seulement ;
    le poste, qui contacte `127.0.0.1`, ne le joint plus ;
  - **M2R3-K-4** (mineur) : deux mutations nouvelles survivent aux tests de K (délai du client `localhost`, contrôle
    `isProject`) ; W3 et W11 de K réussissent sans rien vérifier sur une machine sans interface externe ;
  - **M2R3-K-5** (détail) : import `isLoopbackHost` inutilisé dans `modules/sync/service.ts`.

---

## Constats

### M2R3-K-1 — Extraction des actions toujours refusée à un compte limité à la réunion ; fiche inexacte (démontré) — mineur

- **Où** : `recordings.previewExtraction` et `recordings.extractActions` ont bien la cible `moduleEntity`
  (`catalog.ts:346`, `:351`). Mais elles appellent `providers.preview` et `providers.run`, dont la cible est le projet
  (`catalog.ts:326-327`, `project()`).
- **Preuve (X4, X5)**, comptes Obé (objet réunion, affecté à l'espace), Obp (objet réunion, affecté au projet Alpha),
  Tya (type `reunion`), Tyb (type `reunion` d'Alpha) :
  - `previewExtraction` : `FORBIDDEN`, « … n'a pas la permission « Préparer une demande à un assistant »
    (providers.preview) sur le projet « Alpha » — accordée seulement sur l'objet … » ;
  - `extractActions` (Obé et Tya ; empreinte obtenue par le propriétaire) : `FORBIDDEN` sur `providers.run`, **aucune
    requête** ;
  - Lou (lecture et écriture sur le projet) : préparation permise (X4) ; l'extraction réussit dans le test de K.
- **Fiche** : ADR-K2 et compte rendu écrivent « une permission limitée à une réunion (objet) ou au type « réunion »
  couvre ainsi ses enregistrements et transcriptions » et citent `previewExtraction`, `extractActions`. Le test W9 de K
  n'essaie ni l'une ni l'autre.
- **Portée** : aucun risque (refus, rien ne part). La règle actuelle se défend : l'extraction crée des propositions dans
  le projet.
- **À noter (information)** : avec la décision, un compte en écriture sur **une** réunion transcrit son audio. Obé et
  Tya : `transcribe` permis, **1 envoi audio** chacun vers le moteur externe activé (X5 ; `providers.get` est permise
  pour toute lecture, `providers.transcribe` toujours). Conforme à la décision. À montrer dans « Membres et rôles ».
- **Action proposée (K)** : écrire la limite dans l'ADR-K2 (préparer ou envoyer à un assistant reste une permission du
  projet), ou demander une décision ; ajouter `previewExtraction` et `extractActions` au test W9.

### M2R3-K-2 — La réponse du module l'emporte même si elle contredit le projet de la réunion (démontré sur données incohérentes) — information

- **Où** : `fromModule` (`targets.ts:210-218`). Si l'objet rendu existe mais appartient à un autre projet que celui du
  module, la cible devient `{ projet du module, objet }`, sans type. Une permission sur l'objet affectée à l'espace ne
  regarde pas le projet (`decision.ts:60-61`). Avant la relance 3, ce cas ne passait par le module que si l'historique
  ne trouvait rien.
- **Preuve (X6)** :
  - niveau pur : crochet `{ P2, réunion de P1 }` → cible `{ P2, réunion }`. Couverte par l'objet (espace) et par le
    projet P2 ; pas par le type `reunion` de P1 ni par l'objet limité à P1 ;
  - application : la ligne `recordings` d'une réunion d'Alpha est rattachée à Bêta en base. `previewSend` : Obé (objet)
    **permis**, Béa (projet Bêta) **permis**, Lou (projet Alpha) **refusé**. Avec l'ordre ancien (historique d'abord),
    le premier événement de l'enregistrement donne Alpha (lu).
- **Portée** : aucun chemin trouvé pour produire cette incohérence (lu) : `importAudio` copie le projet de la réunion
  (`recordings/service.ts:479-483`) ; aucune méthode ne change le projet d'un objet ; clé étrangère vers `projects`.
- **Action proposée (K)** : si l'objet rendu existe et que son projet diffère de celui du module, rendre la cible
  prudente (espace), avec un test. À décider par la coordination si elle le juge utile.

### M2R3-K-3 — `localhost` côté serveur : le poste peut ne plus joindre un point écouté sur `[::1]` (lu, probable) — mineur

- **Où** : le poste contacte toujours `127.0.0.1` pour `http://localhost` (`plainLocalhostTarget`, `sync/service.ts:78-86`).
  Le point (`main.ts:29`) écoute sur `POS_SYNC_HOST` résolu par le système, sans règle équivalente.
- **Scénario** : sur un poste où `localhost` se résout d'abord en `::1` (courant sous Windows, macOS, et sous Linux avec
  la ligne `::1 localhost`), un point lancé avec `POS_SYNC_HOST=localhost` écoute sur `[::1]` seulement. Le poste, qui
  contacte `127.0.0.1`, reçoit « Serveur injoignable ». Avant la relance 3, le `fetch` ordinaire essayait les adresses
  rendues par le résolveur (lu).
- **Non démontré ici** : le conteneur n'a pas d'IPv6 sur la boucle (`lo` : `127.0.0.1` seul ; `dns.lookup('localhost')`
  → `127.0.0.1`). La valeur par défaut (`127.0.0.1`) n'est pas concernée. Contournement : saisir `http://[::1]:<port>`.
- **Portée** : disponibilité seulement ; aucune fuite. La limite écrite par K (« le serveur écoute encore sur l'hôte
  donné, résolu par le système ») ne parle que de sécurité.
- **Action proposée (coordination, puis K)** : appliquer la même décision au point (`localhost` → écoute sur
  `127.0.0.1`), ce qui lève aussi la limite écrite ; ou faire essayer au poste `127.0.0.1` puis `[::1]` (littéraux, sans
  résolution). Essai à faire sous Windows.

### M2R3-K-4 — Deux mutations nouvelles survivent ; deux tests de K peuvent réussir à vide (démontré) — mineur

- **Mutation N4** : `signal` non transmis à `http.request` (`sync/service.ts:100`). Le délai de 10 s n'a plus d'effet :
  un point local qui accepte la connexion sans répondre bloque `sync.test` sans fin. **Tests de K : 104 sur 104
  (survit)**. X2 la détecte (réponse muette et corps interrompu : `timeout` en 0,4 s).
- **Mutation N14** : contrôle `isProject` de la réponse du module retiré (`targets.ts:214`). Survit aux tests de K et
  aux essais de la revue. Faible portée (clé étrangère `project_id REFERENCES projects(id)`).
- **Tests à vide** : W3 et W11 de K (`sync-review-m2r2.test.ts:36`, `:106`) font `if (!ip) return;`. Sans interface IPv4
  externe, ils réussissent sans aucune assertion, sans le signaler.
- **Action proposée (K)** : reprendre X2 (délai, taille, redirection) ; un cas unitaire « module → projet inconnu » ;
  `it.skipIf(!ip)` (ou une assertion) pour que l'absence d'interface soit visible.

### M2R3-K-5 — Import inutilisé (lu) — détail

- `isLoopbackHost` est importée dans `modules/sync/service.ts:11` mais seulement citée dans un commentaire. Le typage
  l'accepte (pas de `noUnusedLocals`). La règle réelle passe par `c.loopback` de `checkEndpoint`, ce qui est correct.
- **Action proposée (K)** : retirer l'import (ou l'utiliser dans une assertion de cohérence).

---

## Mutations

Copie `revue-k-m2r3-essais` (`b67214d`). Chaque mutation est annulée après son essai (`git status` propre à la fin,
hors le fichier d'essais). Tests de K : `tests/unit/access`, `sync`, `sync-point` ; `tests/integration/access*`
(10 fichiers), `api-guard`, `meetings-access`, `sync`, `sync-review-m2r2` ; témoin **104 réussis sur 104**.
**20 mutations : 18 détectées, 2 survivantes** (`revue-m2r3-K-mutations.log`).

| Mutation | Tests de K | Essais de la revue |
|---|---|---|
| **S1** (M2R2-K-1) appel de la purge retiré du serveur | détectée (W10) | — |
| **S2** (M2R2-K-1) appel de `checkBoundAddress` retiré de `main.ts` | détectée (W11) | — |
| **S3** (M2R2-K-1) motif `127` non ancré (dans `endpoint.ts`, règle unique) | détectée (W3, `sync-point`) | — |
| **S4** (M2R2-K-1) visibilité sans lecture plus étroite | détectée (compte Tia) | — |
| **S5** (M2R2-K-1) `transcribe` ciblée par `transcriptId` | détectée (2 tests) | — |
| **S6** (M2R2-K-1) `previewSend` ciblée par `id` | détectée (2 tests) | — |
| N1 `localhost` par le `fetch` ordinaire | détectée (W3) | X1 |
| N2 connexion au nom saisi (`host: u.hostname`) | détectée (2 tests) | X1 |
| N3 en-tête `Host` non conservé | détectée (W3) | X1 |
| N4 `signal` non transmis (délai sans effet) | **survit** | X2 : détectée |
| N5 `https://localhost` aussi en clair vers `127.0.0.1` | détectée (`sync-point`) | — |
| N6 `isLoopbackHost` (M) accepte `*.localhost` : le point suit | détectée (3 tests) | — |
| N7 seconde règle dans le point (`127.0.0.2` refusé) | détectée (`sync-point`) | — |
| N8 crochet du module pas consulté d'abord | détectée (2 tests) | — |
| N9 tous les paramètres transmis au crochet | détectée (`unit/access`) | — (schéma : paramètres inconnus refusés) |
| N10 `moduleEntity` sans repli sur l'historique | détectée (`unit/access`) | — |
| N11 `previewExtraction` revenue à `entity` | détectée (liste nommée) | — |
| N12 `extractActions` revenue à `entity` | détectée (liste nommée) | — |
| N13 `sendAllowed` revenue à `entity` | détectée (2 tests) | — |
| N14 contrôle `isProject` de la réponse du module retiré | **survit** | **survit** (M2R3-K-4) |

Les 2 survivantes, rejouées contre les essais de la revue (`revue-m2r3-K-mutations-essais.log`, témoin 6 sur 6) :
N4 détectée par X2, N14 survit.

---

## Vérifié sans constat

### 1. M2R2-K-2 (décision) : aucune résolution de nom en clair

- **Code** (lu) : `test()` (`sync/service.ts:244-246`) passe par `plainLocalhostFetch` si l'adresse est
  `http://localhost…` (toutes casses : l'analyseur d'adresses met l'hôte en minuscules). Connexion à `127.0.0.1`, en-tête
  `Host` = hôte saisi, même forme que `fetch` pour que `boundedFetch` (M) borne l'échange. Les autres adresses admises en
  clair sont des littéraux IP : aucune résolution. `https` inchangé. `test()` est le seul envoi du module.
- **W3 rejoué et variantes (X1)**, résolveur simulé (tout nom → `192.0.2.2`, adresse externe du conteneur), chaque
  appel à `dns.lookup` noté, serveur sur toutes les interfaces ; pour chaque adresse : `sync.configure` puis la même
  adresse posée directement dans `sync_point`, et `sync.test` :

| Adresse saisie | `configure` | Arrivée (adresse locale, `Host`) | Noms résolus |
|---|---|---|---|
| `http://LOCALHOST:…`, `http://localhost:…`, `http://LocalHost:…/base/` | acceptée | `127.0.0.1`, `localhost:<port>` ; « Point joint » | aucun |
| `http://127.0.0.2:…`, `http://0x7f.0.0.2:…` | acceptée | `127.0.0.2`, `127.0.0.2:<port>` | aucun |
| `http://127.0.0.1:…`, `http://127.1:…` | acceptée | `127.0.0.1` | aucun |
| `http://[::1]:…` | acceptée | aucune (« Serveur injoignable » : pas d'IPv6 sur la boucle) | aucun |
| `http://localhost.:…`, `localhost%2e`, `localhost。` | refusée | aucune connexion | aucun |
| `http://[::ffff:127.0.0.1]:…`, `127.evil.exemple`, `127.0.0.1.nip.io`, `point.localhost`, `localhost.localdomain`, `192.0.2.2`, `serveur.exemple` | refusée | aucune connexion | aucun |
| `https://localhost:…` (hors décision) | acceptée | connexion TLS vers `192.0.2.2`, échec, **aucune requête** | `localhost` |

  - **0 jeton** reçu par l'adresse externe ; **0 nom résolu** pour une adresse http, par `configure` comme par une ligne
    ancienne.
  - `https://localhost` reste résolu par nom : hors du périmètre de la décision (liaison chiffrée) ; le certificat
    protège le jeton.
- **Client borné (X2)** : réponse muette et corps interrompu → `timeout` (0,4 s) ; corps de 64 Kio → `too_large` ;
  redirection 302 rendue telle quelle, **non suivie** (1 seule requête) ; port fermé → `network` (`ECONNREFUSED`) ;
  `Host: localhost:<port>` ; adresse hors du cas → refus sans connexion.

### 2. M2R2-K-5 (décision) : une seule règle « ce poste »

- **Code** (lu) : `checkPointEndpoint` (`sync/service.ts:67-71`) ne garde que `c.loopback` de `checkEndpoint(url, true)`,
  calculé par `isLoopbackHost`. `isLiteralLoopback` n'existe plus (ni dans `src`, ni dans `tests`).
  `git diff 66f22b3 b67214d -- src/core/providers/` : vide (`revue-m2r3-K-regle-unique.log`).
- **X3** : 22 hôtes (`localhost`, `LOCALHOST`, `localhost.`, `point.localhost`, `127.x`, formes abrégées, `[::1]`,
  `[::ffff:127.0.0.1]`, `0`, `10.0.0.1`, `192.0.2.2`, `127.evil.exemple`, `127.0.0.1a`…) : la décision du point est celle
  d'`isLoopbackHost` ; http permis si et seulement si « ce poste » ; seul le nom `localhost` passe par le client sans
  résolution.
- Mutations N6 et N7 : une modification de la règle de M est suivie par le point ; une seconde règle dans le point est
  détectée.
- Reste dans K une classification d'**adresse résolue** : `checkBoundAddress` (`server.ts:66-70`). Conforme à la
  décision (« pas maintenant »). N est intégré depuis `27098fa` : la reprise par `addresses.ts` devient possible
  (demande 3).

### 3. M2R2-K-3 (décision) : crochet du module d'abord

- **Code** (lu) : règle `moduleEntity` pour 6 méthodes (`transcript`, `previewSend`, `previewExtraction`, `sendAllowed`,
  `transcribe`, `extractActions`). `resolveCallTarget` (`targets.ts:196-207`) appelle d'abord le crochet avec **le seul
  paramètre de la règle**, puis l'historique (`resolveTarget`), puis le crochet avec tous les paramètres si rien n'est
  résolu (règle K-3 inchangée). Le crochet de M filtre sur `recordings.` ; ceux de `meetings` et `documents` filtrent
  aussi sur leur préfixe.
- **W9 rejoué et élévation (X4)**, réunion A (Alpha), autre réunion A2 (Alpha), réunion B (Bêta), un enregistrement et
  une transcription par réunion A et B :

| Appel | Obé (objet A) | Obp (objet A, affecté à Alpha) | Tya (type `reunion`) | Tyb (type `reunion` d'Alpha) | Aut (objet A2) | Lou (projet Alpha) |
|---|---|---|---|---|---|---|
| A : `meeting`, `list`, `previewSend`, `transcript`, `sendAllowed` | permis | permis | permis | permis | refusé | permis |
| A : `previewExtraction` | refusé (imbriqué, M2R3-K-1) | refusé | refusé | refusé | refusé | permis |
| B : `previewSend`, `transcript`, `sendAllowed` | refusé | refusé | **permis** (type sur tout l'espace : voulu) | refusé | refusé | refusé |
| identifiant aléatoire (`transcript`) ; identifiant en capitales ; identifiant du projet Alpha | refusé | refusé | refusé | refusé | refusé | refusé ou introuvable |
| identifiant de la réunion A comme `recordingId` | introuvable | introuvable | introuvable | introuvable | refusé | introuvable |
| paramètres mêlés (identifiant de B + `recordingId`, `transcriptId` ou `meetingId` de A) | `VALIDATION` | `VALIDATION` | `VALIDATION` | `VALIDATION` | `VALIDATION` | `VALIDATION` |

  - `sendAllowed` a été appelée avec un vrai repère d'accord de la réunion (réponse sans erreur).
  - Les paramètres mêlés sont refusés par le schéma des paramètres (« Unrecognized key ») avant le contrôle d'accès. Le
    passage du seul paramètre de la règle au crochet est donc une défense de plus (mutation N9 : détectée par le test
    unitaire de K).
  - Un identifiant forgé qui désigne un objet du noyau (la réunion A) est accepté par le contrôle d'accès puis
    introuvable pour le module : rien n'est rendu.
- **Module qui rend une réunion d'un autre projet** : voir M2R3-K-2 (seulement sur données incohérentes).
- **Refus** : pour une transcription de Bêta, le message dit « le projet « (projet non visible) » (type « reunion ») »,
  sans identifiant. Le type affiché vient de `targetText` (règle existante) et n'apprend rien : une transcription
  appartient toujours à une réunion.

### 4. M2R2-K-1 : mutations survivantes

- Les 6 survivantes de la revue précédente (S1 à S6) sont détectées par les nouveaux tests de K (tableau des mutations).
- Compte rendu de K (« toutes détectées ») : exact pour les 5 mutations qu'il cite.
- Transcription en mode équipe (`access-recordings.test.ts`) : Lou 1 envoi ; Rémi (lecture seule) et Max (écriture
  seule) : 0 envoi.

### 5. Migrations

- `tests/unit/migrations-frozen.test.ts` (empreintes écrites par `MIGRATIONS_FINGERPRINTS_OUT`) : 22 migrations sur
  `b67214d` et sur `105bd29`, identiques ; 23 sur `8b5107d` (en plus : `extensions.0003_x3`, de N) ; **aucune migration
  ajoutée ni modifiée par K** ; `sync.0001_point` =
  `60374ed3819fb6e5035fb51c9c4010cbdae02129e58f2257f1fd2aaa67376f4e` sur les trois.

### 6. Fusion avec la relance 4 de M (non intégrée)

- `422eb77` (M) change `sendAllowed` (repère d'une autre réunion refusé) et lie le jeton d'accord au compte (M2R2-K-4).
  Fusion `105bd29` + K + M (`57630ca`) : essais X1 à X6, `access-recordings`, `access-precisions-m`,
  `sync-review-m2r2`, `unit/sync-point`, `unit/access` et `recordings.test.ts` de M : **69 réussis sur 69**.

### 7. Défauts nouveaux dans le code modifié

- Aucun défaut de comportement trouvé au-delà des constats. Lu : `plainLocalhostFetch` garde la connexion ouverte
  (agent par défaut de Node) ; sans effet. Le chemin transmis ne contient jamais de paramètre (`checkEndpoint` les
  refuse). Coût : une requête SQL de plus par appel `recordings.*` ciblé.

### 8. Chevauchements (P-1, P-3, P-4, P-6, P-8)

- `git diff --name-only 66f22b3 b67214d` : 10 fichiers, tous dans les « Fichiers attribués » de K (fiche l. 139-149) :
  `src/core/access/**` (`catalog.ts`, `targets.ts`), `src/backend/modules/sync/**`, `tests/unit/access*`, `sync*`,
  `tests/integration/access*`, `sync*` et la fiche. Registre : lignes `UC36.comptes-droits`, `UC42.point-synchronisation`.
- Aucun fichier d'un autre chantier ni de la coordination modifié (P-6). `endpoint.ts` (M) lu seulement.
- `check-overlaps --chantier K` : sortie 0, « aucun chevauchement trouvé », 0/0/0/0, sur `105bd29` et sur `8b5107d`.
  `--statique` : sortie 0, « aucun chevauchement trouvé », sur les deux.
- **P-4** : la seconde règle « ce poste » est retirée (M2R2-K-5). `plainLocalhostFetch` est un client propre au point,
  mais il passe par `boundedFetch` (M) pour les bornes : pas une seconde implémentation du transport.
- Aucun fichier de K modifié par la coordination (`105bd29..8b5107d`) ni par N (`8b5107d..25c39f0`).
- Dépendances : `package.json` et `package-lock.json` identiques sur K, la coordination, L, M et N.

### 9. Compte rendu de K

- vitest **1150 réussis, 4 ignorés (110 fichiers)**, Playwright **59 réussis** : exacts (1 e2e ignoré non cité :
  `extensions-host.spec.ts:190`, utilisateur non root).
- Tests ajoutés : conformes à la description.
- Limites écrites (serveur qui écoute sur l'hôte résolu ; résolveur simulé ; Windows et macOS) : exactes. Non dites :
  M2R3-K-1, M2R3-K-3, M2R3-K-4.

---

## Commandes et résultats

Copies jetables (toutes supprimées à la fin), `node_modules` en lien vers le dépôt principal (`package-lock.json`
identique) :
- `revue-k-m2r3` : `b67214d` (`verify`), puis fusion `105bd29` + K = `2f756ff` (arbre `08574de`, `verify`), puis
  `2f756ff` + M `422eb77` = `57630ca` (vitest ciblé), puis fusion `8b5107d` + K = `40e40c1` (arbre `20c6c22`, `verify`) ;
- `revue-k-m2r3-assemb` : `105bd29` puis `8b5107d` (contrôle des chevauchements, empreintes) ;
- `revue-k-m2r3-essais` (`b67214d`) : essais et mutations.
- Disque presque plein (moins de 1 Go libre, autres revues en cours) : les dossiers temporaires `pos-e2e-*` des passages
  e2e de la revue (reconnus au chemin de ses copies) ont été supprimés ; aucun autre fichier temporaire n'a été touché.

| Commande | Résultat |
|---|---|
| `npm run verify` (`b67214d`, 15:52:15Z à 16:02:53Z) | sortie 0 ; typage ; frontières conformes ; contrôle statique « aucun chevauchement » ; vitest **109 fichiers réussis, 1 ignoré ; 1150 réussis, 4 ignorés (1154)** ; Playwright **59 réussis, 1 ignoré** (7,0 min ; ignoré : `extensions-host.spec.ts:190`) |
| `npm run verify` (fusion `105bd29` + K = `2f756ff`, 16:03:23Z à 16:12:49Z) | sortie 0 ; vitest **109 fichiers réussis, 1 ignoré ; 1150 réussis, 4 ignorés (1154)** ; Playwright **59 réussis, 1 ignoré** (6,0 min) |
| `npm run verify` (fusion `8b5107d` + K = `40e40c1`, 1er passage, 16:28:42Z à 16:33:39Z) | sortie 1 : vitest **1 échec** (`extensions-code.test.ts` de N, « limite d’appels par exécution », délai de 20 s dépassé : 22,7 s ; charge du poste 12 à 19 pour 4 cœurs) ; 1179 réussis, 4 ignorés ; e2e non lancé |
| `npx vitest run tests/integration/extensions-code.test.ts` (même fusion) | **36 réussis sur 36** |
| `npm run verify` (même fusion, 2e passage, 16:34:44Z à 16:42:45Z) | `check` vert : typage, frontières conformes, « aucun chevauchement », vitest **111 fichiers réussis, 1 ignoré ; 1180 réussis, 4 ignorés (1184)** ; e2e : 59 échecs **d'environnement** (dossier temporaire de la revue trop long : « Socket path too long » de Chromium), sans rapport avec K |
| `npm run test:e2e` (même fusion, 3e passage, dossier temporaire par défaut, 16:43:30Z à 16:50:40Z) | sortie 0 ; Playwright **60 réussis, 1 ignoré** (6,9 min ; ignoré : `extensions-host.spec.ts:217`, utilisateur non root) ; `access.spec.ts` et `sync.spec.ts` réussis |
| `git merge-tree --write-tree 105bd29 b67214d` ; `8b5107d b67214d` | sortie 0 ; arbres `08574de` et `20c6c22`, identiques aux fusions réelles |
| `git merge-tree` de K (`b67214d`) et des fusions avec L `fdc2863`, M `422eb77`, N `7598c63` puis `25c39f0` | sortie 0 pour toutes ; aucun fichier commun avec K |
| `node scripts/controle/check-overlaps.mjs --chantier K` (copie `105bd29`, puis `8b5107d`) | sortie 0 ; « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information |
| `node scripts/controle/check-overlaps.mjs --statique` (mêmes copies) | sortie 0 ; « aucun chevauchement trouvé » |
| empreintes des migrations (`b67214d`, `105bd29`, `8b5107d`) | 22, 22, 23 ; aucune migration de K ajoutée ou modifiée ; `sync.0001_point` = `60374ed3…` |
| essais X1 à X6 (`b67214d` ; version finale rejouée comme témoin des mutations) | **6 réussis sur 6** |
| essais X1 à X6 (fusion `8b5107d` + K = `40e40c1`) | **6 réussis sur 6** |
| essais X1 à X6 + tests ciblés (fusion avec M `422eb77`) | **69 réussis sur 69** (7 fichiers) |
| mutations (`revue-m2r3-K-mutations.py`) | témoin 104 sur 104 ; 20 mutations : 18 détectées, 2 survivantes |
| survivantes contre les essais de la revue (`--essais`) | témoin 6 sur 6 ; N4 détectée (X2), N14 survit |
| recherche de règles de boucle locale dans les fichiers de K | `isLiteralLoopback` absente ; reste `checkBoundAddress` (adresse résolue) ; import inutilisé (M2R3-K-5) |
| interfaces du conteneur | `lo` : `127.0.0.1` seul (pas de `::1`) ; `eth0` : `192.0.2.2` ; `dns.lookup('localhost')` → `127.0.0.1` |

Journaux dans `gen/`, sous des noms préfixés `revue-m2r3-K-` : `verify-tete.log`, `verify-fusion.log`,
`verify-fusion-8b5107d.log`, `verify-fusion-8b5107d-2.log`, `e2e-fusion-8b5107d.log`,
`extensions-code-rejeu.log`, `overlaps.log`, `overlaps-statique.log`, `overlaps-8b5107d.log`,
`overlaps-statique-8b5107d.log`, `merge-tree.log`, `migrations.log`, `essais.log`, `fusion-M.log`, `mutations.log`,
`mutations-essais.log`, `essais-fusion.log`, `regle-unique.log` ; script `mutations.py` ; essais `essais.test.ts.txt`.

---

## Non vérifié

- **Windows et macOS** : non essayés. Ordre de résolution de `localhost` (M2R3-K-3) : non vérifié (pas d'IPv6 ici).
- **Résolveur réel** : réponses simulées dans le processus (`dns.lookup` remplacé), pas de serveur DNS.
- **`[::1]` joint réellement** : impossible ici (pas d'IPv6 sur la boucle) ; seule l'absence de résolution est vérifiée.
- **e2e sur la fusion avec M** et **fusions avec L et N** : textuelles (`git merge-tree`) ou vitest ciblé seulement.
- **`npm run licenses`** : non relancé (aucune dépendance changée).
- **Écran « Membres et rôles »** : la portée « réunion » et ses conséquences (M2R3-K-1) n'y ont pas été regardées.

---

## Demandes au coordinateur

1. **Intégrer K** (`b67214d`) : aucune partie bloquée. Rien à figer (aucune migration nouvelle).
2. **Registre** : ligne `TECH.transport-http` (`isLiteralLoopback` remplacée par `isLoopbackHost`, fait) ;
   `UC36.comptes-droits` (M2R2-K-1 et M2R2-K-3 levées ; M2R3-K-1) ; `UC42.point-synchronisation` (M2R2-K-2 fait).
3. **Prochaine relance de K** :
   - M2R3-K-1 : limite écrite (ou décision) et test W9 étendu à l'extraction ;
   - M2R3-K-4 : test du délai du client `localhost` (X2), cas « module → projet inconnu », `skipIf` visible ;
   - M2R3-K-5 : import retiré ;
   - `checkBoundAddress` sur `addresses.ts` (N) : N est intégré (`27098fa`), la condition de la décision M2R2-K-5 est
     remplie.
4. **M2R3-K-3 : décider** : appliquer la décision M2R2-K-2 au point lui-même (`localhost` → `127.0.0.1`), ou faire
   essayer `127.0.0.1` puis `[::1]` par le poste ; essai sous Windows à prévoir.
5. **M2R3-K-2 : décider** si une réponse de module qui contredit le projet de l'objet doit donner une cible prudente
   (défense en profondeur ; aucun chemin trouvé aujourd'hui).

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
