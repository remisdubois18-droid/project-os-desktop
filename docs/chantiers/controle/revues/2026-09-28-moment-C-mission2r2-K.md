# Revue indépendante — chantier K, relance 2 de la mission 2 et son complément

Revue faite le 2026-09-28 (environ 14:05Z à 14:55Z), en lecture seule sur le dépôt principal (moment C,
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Demandes revues : LIV-20260928-1335-K (relance 2) et
LIV-20260928-1355-K (précisions d'accès des méthodes de M), `docs/coordination/LIVRAISONS.md` de la coordination
(l. 677 et 699 à `fe12dcf`).

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête **`285b918`**, inchangée du premier au dernier `git fetch`
  (14:05Z, 14:49Z). Tête revue précédemment : `2d1838c` (revue `2026-09-28-moment-C-mission2r1-K.md`).
- Commits revus (`git log be4694a..285b918`) :
  - `8ee46be` : relance 2 (M2R1-K-1 à M2R1-K-4) ; `0107a07` : compte rendu ;
  - `7906941` : fusion de la coordination `be4694a` (M intégré). Fusion propre : son arbre est celui de
    `git merge-tree 0107a07 be4694a` (`b258c96`), aucune adaptation dans la fusion ;
  - `b30d27f` : complément (17 précisions de M, essai E25 en mode équipe) ; `285b918` : compte rendu.
- Code propre à K : `git diff be4694a 285b918`, 12 fichiers (+397, −42) ; dont `git diff 7906941 285b918` (complément),
  5 fichiers (+178, −2).
- Coordination : `be4694a` au début, **`fe12dcf`** dès 14:11Z (revue de L, borne de `readSheet`, livraisons ; aucun
  fichier de K). Les fusions à blanc sont faites avec `fe12dcf`. L : `912ae94` puis `609ac13` ; M : `99d7be8` (relance 3,
  non intégrée) ; N : `c23897d` puis `7598c63`.

**Mentions** : **démontré** (essai exécuté par la revue) ; **lu** (déduit du code) ; **probable** (non vérifiable ici).

**Fichiers d'essai** (dans `scratchpad/gen/`) : `revue-m2r2-K-essais.test.ts.txt` (essais W1 à W12 ; à copier dans
`tests/integration/zz-revue-m2r2-K.test.ts` ; les `expect` décrivent le comportement **observé** sur `285b918`),
`revue-m2r2-K-mutations.py` et `revue-m2r2-K-mutations-essais.py` (mutations).

---

## Verdict

**Intégrable avec réserves écrites**

- Contrôle des chevauchements (P-3) : **aucun chevauchement trouvé**. Les 12 fichiers modifiés par K appartiennent tous
  à K. Fusions à blanc sans conflit avec la coordination (`fe12dcf`), L, M et N.
- `npm run verify` vert sur `285b918` (vitest **1134 réussis, 4 ignorés** ; Playwright **59 réussis, 1 ignoré**) et
  sur la fusion `fe12dcf` + K (vitest **1135 réussis, 4 ignorés** ; Playwright **59 réussis, 1 ignoré**).
- Les quatre constats de la revue précédente sont traités :
  - **M2R1-K-1** : la visibilité d'un projet dans un refus suit la règle de la liste. Matrice de 8 comptes et 58 refus :
    **aucune divergence** (W2). V5 (Noé) rejoué : Bêta ni nommé ni identifié.
  - **M2R1-K-2** : `*.localhost`, `localhost.`, `[::ffff:127.0.0.1]`, `0` et `127.0.0.1.nip.io` sont refusés ; V7 rejoué
    avec un résolveur simulé : rien ne part. `127.0.0.1.`, `0x7f.0.0.1`, `2130706433` et `127.1` sont normalisés en
    `127.0.0.1` par l'analyseur d'adresses, donc restent sur le poste.
  - **M2R1-K-3** : message propre au point, à l'écran (e2e) et dans l'essai de connexion.
  - **M2R1-K-4** : 4 mutations sur 5 détectées. La 5ᵉ (appel de la purge retiré) survit, comme K l'écrit.
- **Précisions de M** : les 17 méthodes sont conformes à la liste des décisions, `sources` compris. Recensement sur la
  fusion : **247 méthodes, 221 précisées, 26 toujours permises, 0 sous la règle par défaut**. E25 en mode équipe
  conforme. Aucune élévation trouvée pour un compte en lecture seule.
- `sync.0001_point` inchangée (empreinte `60374ed3…`) ; aucune migration nouvelle ni modifiée.
- **Réserves** (aucune bloquante) :
  - **M2R2-K-1** (mineur) : 4 mutations qui élargissent ou désalignent survivent aux tests de K (appel de la purge, appel
    de `checkBoundAddress` dans `main.ts`, motif `127` non ancré, visibilité sans lecture plus étroite). Les essais W2,
    W3, W10 et W11 de la revue les détectent ; ils peuvent être repris ;
  - **M2R2-K-2** (information, à décider) : `localhost` reste résolu par son nom ;
  - **M2R2-K-3** (mineur) : une permission limitée à une réunion ne couvre pas ses enregistrements ni ses
    transcriptions ; la fiche décrit un crochet qui n'est pas consulté dans ce cas ;
  - **M2R2-K-4** (information, signal pour M) : le jeton d'accord d'envoi est au porteur ;
  - **M2R2-K-5** (information, coordination) : deux cibles différentes pour « la » règle unique de boucle locale ;
  - **M2R2-K-6** (information) : conséquences visibles de la décision (a).

---

## Constats

### M2R2-K-1 — Quatre mutations qui élargissent ou désalignent survivent aux tests de K (démontré) — mineur

**Où et quoi** (campagne `revue-m2r2-K-mutations.log`, 16 fichiers de tests de K, témoin 95 réussis sur 95) :

| Mutation | Fichier | Effet | Tests de K | Essai de la revue |
|---|---|---|---|---|
| appel `pruneFailures(...)` retiré du serveur | `sync-server/server.ts:93` | limiteur jamais purgé : une adresse bloquée le reste | 95/95 (survit) | W10 échoue |
| appel `checkBoundAddress(...)` retiré | `sync-server/main.ts:31` | écoute en clair hors boucle locale acceptée | 95/95 (survit) | W11 échoue |
| motif `/^127\./` au lieu de `/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/` | `modules/sync/service.ts:61` | `http://127.evil.exemple` jugé « ce poste » : jeton en clair vers l'adresse résolue | 95/95 (survit) | W3 échoue (2 tests) |
| visibilité sans `readsWithin` | `modules/access/service.ts:290` | un lecteur limité à un type ou à un objet voit son projet dans la liste, mais « (projet non visible) » dans le refus | 95/95 (survit) | W2 échoue |

- Deux autres mutations survivent, mais elles restreignent (cible par un paramètre absent, donc « espace ») :
  `recordings.transcribe` et `recordings.previewSend`. Le test de K en mode équipe ne fait qu'une extraction. W6 et W8
  les détectent.
- K signale lui-même la première (fiche, « Limites »). Les trois autres ne sont pas signalées.
- **Portée** : aucun défaut de comportement aujourd'hui. Mais trois de ces règles protègent le jeton ou le point.
- **Action proposée (K)** : reprendre W10 (horloge injectée : `[403, 403, 429, 200]`), W11 (processus lancé avec
  un résolveur simulé : sortie 2), un cas `127.0.0.1.nip.io` ou `127.x.exemple` dans `sync-point.test.ts`, et un compte
  limité à un type dans le test V5.

### M2R2-K-2 — `localhost` est accepté par son nom et reste résolu par le système (démontré par simulation) — information, à décider

- **Où** : `modules/sync/service.ts:59-61`. `isLiteralLoopback` accepte le nom `localhost`, conformément à la décision
  (« littéraux `localhost`, `127.x.x.x`, `[::1]` »). La connexion passe ensuite par `dns.lookup('localhost')`.
- **Preuve (W3)** : le résolveur est simulé dans le processus (tout nom → `192.0.2.2`, adresse externe du conteneur).
  `http://LOCALHOST:<port>` est accepté, normalisé en `http://localhost:<port>`, et le serveur de `192.0.2.2` reçoit
  `Bearer <jeton>` en clair. C'est la seule fuite parmi 16 adresses essayées.
- **Portée** : faible. Dans le conteneur, `/etc/hosts` fixe `localhost` à `127.0.0.1` (`hosts: files dns`), et
  `dns.lookup('localhost')` rend `127.0.0.1`. Il faut un fichier des hôtes modifié ou un système sans cette ligne. Le
  point côté serveur a la parade (`checkBoundAddress`) ; le poste ne l'a pas.
- **Action proposée (coordination)** : accepter la limite et l'écrire, ou demander que `localhost` soit contacté par
  `127.0.0.1` (ou l'adresse résolue contrôlée avant l'envoi).

### M2R2-K-3 — Permission limitée à une réunion : enregistrements et transcriptions non couverts ; fiche inexacte (démontré) — mineur

- **Où** : cibles `entity('recordingId')` et `entity('transcriptId')` (`catalog.ts:342-349`). `resolveTarget`
  (`core/access/targets.ts:127-137`) trouve d'abord le projet dans l'historique (`projectOfEntity`) et rend
  `{ projectId, objectId: <enregistrement> }`. Le crochet `resolveRecordingsAccessTarget` de M, qui rendrait la
  réunion, n'est consulté que si cette résolution échoue.
- **Preuve (W9)**, comptes « Obé » (lecture et écriture limitées à l'objet réunion) et « Tya » (limitées au type
  `reunion`) :
  - permis : `recordings.meeting`, `recordings.list({ meetingId })` ;
  - refusés : `recordings.previewSend`, `recordings.transcript`, `recordings.sendAllowed`.
- **Portée** : aucun risque (refus). La décision ne demande que la « portée projet », respectée. Mais la fiche (compte
  rendu du complément) écrit « réunion, enregistrement ou transcription ; crochet `resolveAccessTarget` du module pour
  les identifiants secondaires », ce qui laisse croire qu'une permission sur la réunion couvre ses enregistrements.
- **Action proposée (K)** : écrire la limite dans l'ADR-K2, ou consulter le crochet du module avant l'historique pour
  les méthodes `recordings.*`.

### M2R2-K-4 — Le jeton d'accord d'envoi est au porteur : il n'est lié ni au compte ni à l'appel (démontré) — information, signal pour M

- **Où** : `recordings/service.ts:594-610` (M) : `redeemSendConsent` vérifie l'enregistrement, le moteur, l'empreinte
  du jeton, l'usage unique et l'expiration, pas le compte. `providers.transcribe` et `recordings.redeemSendConsent`
  sont « toujours permises » (décision de la coordination, précision de K).
- **Preuve** :
  - W7 : un lecteur (Rémi) et un compte sans aucun droit (Nul) appellent directement ces deux méthodes avec un jeton
    forgé : `VALIDATION`, « Aucun accord d'envoi tracé et valable… », **rien n'est envoyé** ;
  - W8 : la revue intercepte l'appel imbriqué `providers.transcribe` lancé par Lou (lecture et écriture) et garde le
    jeton non consommé. Rémi, puis Nul, l'utilisent : **l'audio part** (1 requête chacun) et la transcription leur est
    rendue (95 caractères). La trace de l'accord nomme Lou.
- **Portée** : pas d'élévation aujourd'hui. Le jeton (32 octets aléatoires) n'existe qu'en mémoire du processus, pendant
  l'appel ; seule son empreinte est en base ; il n'est jamais rendu à l'écran. La revue n'a trouvé aucun chemin qui
  l'expose. Même comportement sur la fusion avec la relance 3 de M (`99d7be8`).
- **Action proposée** : signal pour M (défense en profondeur) : lier le jeton au compte courant à l'émission, et le
  vérifier à la remise. Rien à changer chez K.

### M2R2-K-5 — Règle de boucle locale : trois textes, deux cibles (lu) — information, coordination

- `isLiteralLoopback` (K, `sync/service.ts:59`) et `isLoopbackHost` (M, `endpoint.ts:20`) deviennent identiques avec la
  relance 3 de M (`99d7be8`). LIV-20260928-1355-K prévoit de remplacer celle de K par « la règle commune de M ».
- Mais REP-20260928-1330-N-5 dit : « tout autre contrôle d'adresse (M, K) réutilise `addresses.ts` » (N, fichier unique
  au registre, ligne `TECH.classification-adresses`, livré sur branche). `checkBoundAddress` (K, `server.ts:66-70`)
  classe aussi une adresse résolue, ce qui est l'objet d'`addresses.ts`.
- Duplication acceptée pour l'instant par la coordination ; pas de chevauchement à résoudre. Mais les deux textes ne
  désignent pas la même règle unique (P-1, P-10).
- **Action proposée (coordination)** : dire quelle règle est l'unique (noms d'hôte dans une adresse saisie : M ;
  adresses résolues : N ?) et l'inscrire au registre, avec le remplacement prévu chez K.

### M2R2-K-6 — Conséquences visibles de la décision (a) (démontré) — information

- Un compte en **écriture seule** sur Alpha (Max) n'a aucun projet dans sa liste (`projects.list` refusé). Ses refus
  disent donc « le projet « (projet non visible) » », y compris pour Alpha, où il écrit (W2, W6).
- Un compte qui lit Bêta sous une règle « @moi » au niveau du projet (Moé) lit l'objet « Moé » de Bêta (W2), mais Bêta
  n'est ni dans sa liste ni nommé dans ses refus. C'est la règle de liste de R1-K-8 (lecture plus étroite = type ou
  objet seulement).
- Conforme à la décision. À garder en tête pour l'écran « Membres et rôles ».

---

## Mutations

Copie `revue-k-m2r2-essais` (`285b918`). Chaque mutation est annulée après son essai (`git status` propre à la fin).
Tests de K : `tests/unit/access`, `sync`, `sync-point` ; `tests/integration/access*` (11 fichiers), `api-guard`,
`meetings-access`, `sync` ; témoin **95 réussis sur 95**. **26 mutations : 20 détectées, 6 survivantes**.

| Mutation | Tests de K | Essais de la revue |
|---|---|---|
| **M2R1-K-4 (1)** `objectId` toujours rendu | détectée (V5 de K) | — |
| **M2R1-K-4 (2)** `checkEndpoint(p.url, true)` dans `test` | détectée (`access-review-m2r1`) | — |
| **M2R1-K-4 (3)** contrôle du compteur local retiré de `receive` | détectée (`sync-point`) | — |
| **M2R1-K-4 (4)** appel de la purge retiré du serveur | **survit** (signalé par K) | W10 : détectée |
| **M2R1-K-4 (5)** `checkBoundAddress` rend toujours `null` | détectée (`sync-point`) | — |
| purge sans effet (fonction vidée) | détectée (`sync-point`) | — |
| appel de `checkBoundAddress` retiré de `main.ts` | **survit** | W11 : détectée |
| visibilité = ancienne règle (toute permission) | détectée (V5) | — |
| visibilité sans « Lire un projet » | détectée (`access.test`) | — |
| visibilité sans lecture plus étroite | **survit** | W2 : détectée |
| nom masqué mais `projectId` rendu | détectée (3 tests) | — |
| `*.localhost` accepté | détectée (2 tests) | — |
| motif `127` non ancré à droite | **survit** | W3 : détectée |
| décision par `c.loopback` (nom) | détectée (2 tests) | — |
| accord http dans `configure` | détectée (3 tests) | — |
| ancien message dans `configure` | détectée (2 tests) | — |
| `recordings.transcribe` en lecture | détectée (liste nommée) | — |
| `recordings.importAudio` sans `sources` | détectée (liste nommée) | — |
| `recordings.sendAllowed` sous la règle par défaut | détectée (2 tests) | — |
| `providers.transcribe` sous la règle par défaut | détectée (liste nommée) | — |
| `recordings.meeting` sur l'espace, toute portée | détectée (liste nommée) | — |
| `recordings.list` sur l'espace, toute portée | détectée (liste nommée) | — |
| `recordings.extractActions` ciblée par `recordingId` | détectée (`access-recordings`) | — |
| `recordings.transcribe` ciblée par `transcriptId` (restrictive) | **survit** | W5, W6, W8 : détectée |
| `recordings.previewSend` ciblée par `id` (restrictive) | **survit** | W5, W6, W8 : détectée |
| `recordings.setRetention` en écriture | détectée (liste nommée) | — |

Les 6 survivantes, rejouées contre les essais de la revue (`revue-m2r2-K-mutations-essais.log`, témoin 12 sur 12) :
**6 sur 6 détectées**.

---

## Vérifié sans constat

### 1. M2R1-K-1 (décision (a)) : visibilité = règle de la liste

- **Code** (lu) : `access/service.ts:290`, `visible = decideFor('projects.get', { projectId }) || readsWithin(...)`.
  C'est l'expression de `filterResult` pour `projects.list` (`:379`), avec le même compte. `touchesProject` est retiré.
  Le nom (`shownName`), `details.projectId` et `details.objectId` (`:319-325`) en dépendent ; le refus d'un fichier source
  aussi (`:305`). La trace du refus garde le projet réel.
- **V5 (Noé) rejoué** (W2) : liste `["Alpha"]` ; `items.update` d'un objet de Bêta refusé, message sans « Bêta »,
  `projectId: null`, pas d'`objectId`.
- **Matrice W2** : 8 comptes, 11 appels chacun (objets, création, historique, `recordings.meeting`, `recordings.list`,
  `projects.get`), **58 refus, 0 divergence** entre la liste et les refus :

| Compte | Permissions (en plus de lecture et écriture sur Alpha, sauf mention) | Liste | Bêta dans les refus |
|---|---|---|---|
| Noé | « Lister les projets » sur l'espace | Alpha | jamais nommé |
| Zoé | créer un projet, lister les méthodes, créer un objet (espace) | Alpha | jamais nommé |
| Tia | lecture limitée au type « action » de Bêta | Bêta, Alpha | nommé, identifiants rendus |
| Oli | lecture limitée à un objet de Bêta | Bêta, Alpha | nommé, identifiants rendus |
| Moé | lecture de Bêta si titre = `@moi` | Alpha | jamais nommé |
| Max | écriture seule sur Alpha (sans le reste) | aucune | aucun projet nommé |
| Léa | écriture sur Bêta | Alpha | jamais nommé |
| Dés | compte désactivé | aucune | « compte désactivé », aucun projet |

- Aucun autre chemin de refus ne nomme un projet sans passer par `shownName` (lu : `decide`, `grantsFor`, `scopeText`,
  `targetText`). Un refus imbriqué (E25, Max) dit aussi « (projet non visible) ».
- Changement de comportement noté (lu) : l'ancienne règle comptait une permission limitée à une entité hors objets du
  noyau (`projectOfEntity`) ; `readsWithin` ne regarde que les objets. La liste ne les comptait pas non plus : cohérent.

### 2. M2R1-K-2 : http seulement vers les littéraux de boucle locale

- **Code** (lu) : `checkPointEndpoint` (`sync/service.ts:70-81`) applique d'abord les règles communes de
  `checkEndpoint(url, true)` (M, lecture seule), puis refuse http si l'hôte n'est pas un littéral. Même contrôle dans
  `configure` (`:141`) et `test` (`:201`). `endpoint.ts` de M n'est pas modifié.
- **V7 rejoué et variantes (W3)**, résolveur simulé (tout nom → `192.0.2.2`), serveur sur toutes les interfaces ; pour
  chaque adresse : `sync.configure`, puis la même adresse posée directement dans `sync_point` (adresse ancienne) et
  `sync.test` :

| Adresse saisie | Hôte normalisé | `configure` | Ligne ancienne + `test` | Requête avec jeton |
|---|---|---|---|---|
| `http://point-equipe.localhost:…` | `point-equipe.localhost` | refusée | refusée | aucune |
| `http://127.0.0.1.:…` | `127.0.0.1` | acceptée | acceptée | sur `127.0.0.1` |
| `http://0x7f.0.0.1:…`, `http://2130706433:…`, `http://127.1:…`, `http://０x7f.0.0.1:…` | `127.0.0.1` | acceptée | acceptée | sur `127.0.0.1` |
| `http://[::ffff:127.0.0.1]:…` | `[::ffff:7f00:1]` | refusée | refusée | aucune |
| `http://[0:0:0:0:0:0:0:1]:…` | `[::1]` | acceptée | acceptée (« injoignable » : serveur IPv4) | aucune |
| `http://LOCALHOST:…` | `localhost` | acceptée | acceptée | **sur `192.0.2.2`** (M2R2-K-2) |
| `http://localhost.:…`, `http://localhost%2e:…`, `http://localhost。:…` | `localhost.` | refusée | refusée | aucune |
| `http://127.0.0.1.nip.io:…`, `http://0:…` | inchangé, `0.0.0.0` | refusée | refusée | aucune |
| `http://192.0.2.2:…`, `http://serveur.exemple:…` | inchangé | refusée | refusée | aucune |

- **Adresse enregistrée avant la correction** : refusée à l'essai, rien n'est envoyé (W3, et le test de K).

### 3. M2R1-K-3 : message propre au point

- `configure` et `test` rendent « HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers
  localhost, 127.x.x.x ou [::1]). » (W4, W3). Plus aucun « cochez » dans `src/renderer/features/sync/`,
  `modules/sync/`, `contracts/api/sync.ts`, ni dans les tests `sync*` (hors l'assertion négative de K).
- Écran : `sync.spec.ts:35` attend ce message dans l'alerte (réussi dans les deux `verify`). Indication du champ :
  « http seulement vers ce poste lui-même ».
- Adresse avec identifiant et en http : premier message = identifiant ; les deux figurent dans les détails (W4).

### 4. M2R1-K-4 : les 5 corrections

Voir « Mutations » : (1), (2), (3), (5) détectées par les nouveaux tests de K ; (4) survit (limite écrite par K).
`pruneFailures` extraite sans changement de comportement (lu).

### 5. Précisions des 17 méthodes de M (LIV-20260928-1355-K)

- **Liste exacte** (W5, lecture de `ACCESS_RULES`) :

| Méthodes | Nature, statut | Cible |
|---|---|---|
| `recordings.setRetention`, `applyRetention`, `setNotice` | administration | espace |
| `recordings.settings`, `previewRetention` | lecture | espace |
| `recordings.list` | lecture | `firstOf` : réunion (`meetingId`), sinon projet facultatif (`projectId`), sinon espace |
| `recordings.meeting` | lecture | objet `meetingId` |
| `recordings.transcript` | lecture | entité `id` |
| `recordings.previewSend` | lecture | entité `recordingId` |
| `recordings.previewExtraction`, `sendAllowed` | lecture | entité `transcriptId` |
| `recordings.recordConsent` | écriture | objet `meetingId` |
| `recordings.importAudio` | écriture, `sources: ['sourcePath']` | objet `meetingId` |
| `recordings.transcribe` | écriture | entité `recordingId` |
| `recordings.extractActions` | écriture | entité `transcriptId` |
| `providers.transcribe`, `recordings.redeemSendConsent` | toujours permises (motif écrit) | — |

  - Aucune n'a `anyScope`. Groupe propre « Enregistrements et transcriptions ». Le contrat compte 16 `recordings.*` :
    toutes présentes, aucune en trop.
  - `recordings.list` : la décision dit « portée projet facultative (résultat filtré, comme `providers.runs`) ». K ajoute
    la réunion avant le projet. Sans fuite (lu) : le service filtre par `project_id` **et** `meeting_id`. Un appel
    « réunion d'Alpha, projet Bêta » ne rend rien.
- **Recensement** : 247 méthodes, 221 précisées, 26 toujours permises, **0 sous la règle par défaut**, sur `285b918`,
  sur la fusion `fe12dcf` + K et sur la fusion `fe12dcf` + K + M `99d7be8` (M n'ajoute aucune méthode ; il ajoute
  `consentId` aux paramètres de `sendAllowed`, sans effet sur la cible).
  - Le test de recensement de K ne fait qu'afficher les méthodes sous la règle par défaut (choix de M2-K-3). La liste
    nommée protège les 17.
- **E25 en mode équipe** :
  - test de K `access-recordings.test.ts` : Lou (lecture et écriture sur le projet) extrait (`proposed`) ; Max (écriture
    seule) : préparation refusée, extraction `failed` au contrôle imbriqué de `sendAllowed`, **aucune requête**.
  - W6 (revue) : Lou extrait et transcrit (1 requête chacun). **Rémi (lecture seule)** : préparations permises, sans
    rien envoyer ; `extractActions` et `transcribe` refusés (`FORBIDDEN`), 0 requête. Max : extraction `failed`,
    transcription refusée à l'appel imbriqué `providers.get`, 0 requête.
  - Essai E25 d'origine (revue de M), rejoué sur la fusion : sans la capacité nommée `sendAllowed`, l'extraction réussit
    désormais (`proposed`, 2 propositions) : la nature « lecture » couvre `sendAllowed`, maintenant précisée. Sa dernière
    assertion échoue pour une autre raison : la seconde extraction exige `confirmRepeat` (garde de M).
- **Élévation cherchée** : lecture seule → envoi externe : non (W6, W7). Jeton d'un autre compte : utilisable s'il est
  obtenu, mais la revue n'a trouvé aucun moyen de l'obtenir (M2R2-K-4).
- **Fichier source de `importAudio`** (W12) : l'audio d'une réunion de Bêta, copié dans une réunion d'Alpha par un compte
  d'Alpha : `FORBIDDEN`, « … (le projet « (projet non visible) ») … » ; un audio hors de l'espace est permis.

### 6. Migrations

- `tests/unit/migrations-frozen.test.ts` (empreintes écrites par `MIGRATIONS_FINGERPRINTS_OUT`) : 22 migrations sur
  `285b918` et sur `fe12dcf` ; **aucune ajoutée, retirée ni modifiée** ; `sync.0001_point` =
  `60374ed3819fb6e5035fb51c9c4010cbdae02129e58f2257f1fd2aaa67376f4e`, valeur figée.

### 7. Défauts nouveaux dans le code modifié

- Aucun défaut de comportement trouvé au-delà des constats. Lu : `visible` refait une décision « Lire un projet »
  (et, si besoin, `readsWithin` sur les 247 règles) pour chaque projet nommé ; coût négligeable pour les rôles courants.
- `unit/access.test.ts` : plafond des méthodes toujours permises porté de 25 à 30 (26 aujourd'hui) ; motif écrit.

### 8. Chevauchements (P-1, P-3, P-4, P-6, P-8)

- `git diff --name-only origin/claude/cool-curie-c6snmd...285b918` : 12 fichiers, tous dans les « Fichiers attribués »
  de K (fiche l. 139-149) : `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts`,
  `src/backend/modules/sync/service.ts`, `src/backend/sync-server/server.ts`, `tests/unit/access*`, `sync*`,
  `tests/integration/access*`, `sync*`, `tests/e2e/sync*` et la fiche. Registre : lignes `UC36.comptes-droits`,
  `UC42.point-synchronisation` (K).
- Aucun fichier d'un autre chantier ni de la coordination modifié (P-6). Les précisions de M sont dans le catalogue, tenu
  par K.
- `check-overlaps --chantier K` (copie de `fe12dcf`) : sortie 0, « aucun chevauchement trouvé », 0/0/0/0.
  `--statique` : sortie 0, « aucun chevauchement trouvé ».
- **P-4** : `checkPointEndpoint` réutilise `checkEndpoint` de M ; `isLiteralLoopback` est une duplication connue et
  acceptée provisoirement (M2R2-K-5). Aucune autre seconde implémentation.
- Dépendances : `package.json` et `package-lock.json` identiques sur K, la coordination, L, M et N ; `npm run licenses`
  non relancé.

### 9. Compte rendu de K

- Relance 2 : vitest **1094 réussis, 4 ignorés** à `0107a07` : exact (revue : 104 fichiers réussis, 1 ignoré).
  Playwright 58 : non relancé à `0107a07`.
- Complément : vitest **1134**, Playwright **59**, « 247 méthodes : 221 précisées, 26 toujours permises » : exacts.
- Limites écrites (purge non testée dans le serveur ; `*.localhost` chez M ; remplacement futur par la règle de M) :
  exactes. Non dites : M2R2-K-1 (trois autres survivantes), M2R2-K-3.

---

## Commandes et résultats

Copies jetables (toutes supprimées à la fin), `node_modules` en lien vers le dépôt principal (`package-lock.json`
identique) :
- `revue-k-m2r2` (`285b918`) : `verify` ;
- `revue-k-m2r2-essais` (`285b918`) : essais et mutations ;
- `revue-k-m2r2-assemb` (`fe12dcf`) : contrôle des chevauchements, empreintes ;
- `revue-k-m2r2-fusion` : `fe12dcf` + `285b918` = `a8f5291` (arbre `6e9d8a2`) ;
- `revue-k-m2r2-fusionM` : `a8f5291` + M `99d7be8` = `05b54e5` (arbre `88bf171`) ;
- `revue-k-m2r2-r2` (`0107a07`) : vitest seul.

| Commande | Résultat |
|---|---|
| `npm run verify` (`285b918`, 14:13:20Z à 14:19:21Z) | sortie 0 ; typage ; frontières conformes ; contrôle statique « aucun chevauchement » ; vitest **107 fichiers réussis, 1 ignoré ; 1134 réussis, 4 ignorés (1138)** ; Playwright **59 réussis, 1 ignoré** (4,7 min ; ignoré : `extensions-host.spec.ts:190`, utilisateur non root) |
| `npm run verify` (fusion `fe12dcf` + K = `a8f5291`, 14:19:35Z à 14:26:44Z) | sortie 0 ; vitest **107 fichiers réussis, 1 ignoré ; 1135 réussis, 4 ignorés (1139)** ; Playwright **59 réussis, 1 ignoré** (5,5 min) |
| `git merge-tree --write-tree fe12dcf 285b918` | sortie 0 ; arbre `6e9d8a2`, identique à la fusion réelle `a8f5291` |
| `git merge-tree` de K (`285b918`) avec L `609ac13`, M `99d7be8`, N `7598c63` | sortie 0 pour les trois ; mêmes résultats avec `a8f5291` (et avec L `912ae94`, N `7598c63` plus tôt) |
| `npm run check` (fusion `a8f5291` + M `99d7be8` = `05b54e5`, 14:41:11Z à 14:44:56Z) | sortie 0 ; vitest **108 fichiers réussis, 1 ignoré ; 1141 réussis, 4 ignorés (1145)** |
| `node scripts/controle/check-overlaps.mjs --chantier K` (copie `fe12dcf`) | sortie 0 ; « aucun chevauchement trouvé » ; 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information |
| `node scripts/controle/check-overlaps.mjs --statique` | sortie 0 ; « aucun chevauchement trouvé » |
| empreintes des migrations (`285b918`, `fe12dcf`) | 22 et 22 ; 0 ajoutée, 0 retirée, 0 modifiée ; `sync.0001_point` = `60374ed3…` |
| essais W1 à W12 (`285b918`) | **12 réussis sur 12** |
| essais W1 à W12 + E25 d'origine (fusion `a8f5291`) | 12 réussis ; E25 d'origine : 1 échec attendu (voir 5) |
| essais W1 à W12 (fusion `05b54e5`, avec M) | **12 réussis sur 12** (W9 : `sendAllowed` rend `VALIDATION`, `consentId` exigé par M) |
| mutations (`revue-m2r2-K-mutations.py`) | témoin 95 sur 95 ; 26 mutations : 20 détectées, 6 survivantes |
| survivantes contre les essais de la revue | témoin 12 sur 12 ; 6 sur 6 détectées |
| `npx vitest run` (`0107a07`) | **104 fichiers réussis, 1 ignoré ; 1094 réussis, 4 ignorés** |
| `dns.lookup('localhost')` dans le conteneur | `127.0.0.1` (`/etc/hosts`, `hosts: files dns`) ; `abc.localhost` : `ENOTFOUND` |

Journaux dans `gen/`, sous des noms préfixés `revue-m2r2-K-` : `verify-tete.log`, `verify-fusion.log`,
`fusion-M-check.log`, `overlaps.log`, `overlaps-statique.log`, `merge-tree.log`, `migrations.log`, `essais.log`,
`essais-fusion.log`, `essais-fusion-M.log`, `mutations.log`, `mutations-essais.log`, `vitest-0107a07.log` ; scripts
`mutations.py`, `mutations-essais.py` ; essais `essais.test.ts.txt`.

---

## Non vérifié

- **Windows et macOS** : non essayés. Résolution de `localhost` sous Windows (client DNS) : non vérifiée.
- **Résolveur réel** : réponses simulées dans le processus (`dns.lookup` remplacé), pas de serveur DNS.
- **e2e à `0107a07`** et **e2e sur la fusion avec M** : seul vitest (et `check` pour M) y a été lancé.
- **Fusions avec L et N** : textuelles seulement (`git merge-tree`), aucun test lancé.
- **`npm run licenses`** : non relancé (aucune dépendance changée).
- **Exposition du jeton d'accord** : la revue n'a trouvé aucun chemin qui le sort du processus (lu : émission, appel
  imbriqué, empreinte en base, messages nettoyés). Les extensions (N) et un futur accès distant n'ont pas été examinés
  sous cet angle.

---

## Demandes au coordinateur

1. **Intégrer K** (`285b918`) : aucune partie bloquée. Rien à figer (aucune migration nouvelle).
2. **Réserves pour la prochaine relance de K** :
   - M2R2-K-1 : tests des survivantes (W10, W11, `127.x.exemple`, compte limité à un type dans V5 ; transcription en mode
     équipe) ;
   - M2R2-K-3 : limite écrite dans l'ADR-K2, ou crochet du module consulté d'abord pour `recordings.*`.
3. **M2R2-K-2 : décider** : accepter que `localhost` reste résolu par son nom (limite écrite), ou exiger une connexion à
   `127.0.0.1` (ou un contrôle de l'adresse résolue) pour le point.
4. **M2R2-K-4 : signal pour M** (`recordings/service.ts`, `redeemSendConsent`) : lier le jeton au compte qui l'a émis.
   À transmettre (P-9).
5. **M2R2-K-5 : clarifier la règle unique** de boucle locale (REP-20260928-1330-N-5 contre LIV-20260928-1355-K) et
   l'inscrire au registre, avec le remplacement prévu d'`isLiteralLoopback`.

---

Rapport de l'agent de revue indépendant (lecture seule sur le dépôt principal), 2026-09-28.
