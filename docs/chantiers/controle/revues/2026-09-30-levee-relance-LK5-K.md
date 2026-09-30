# Vérification ciblée de levée : relance LK5 du chantier K (partie code ; LIV-20260930-1040-K point 4 et LIV-20260930-1300-K)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (14:08Z à 14:51Z, `date -u`). Vérification en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture. Seuls `git fetch origin` et l'ajout puis le retrait d'un worktree jetable ont été faits. Le worktree est retiré (`git worktree remove --force`, puis `git worktree prune`) et `git worktree list` ne le montre plus.

**Collision de noms, à connaître pour relire les journaux.** Un autre relecteur a utilisé en même temps le même chemin `$SP/lev7-K` : il a recréé le worktree à 14:10Z, avec la fusion `91d8164`, dont l'arbre `8be0918` est identique au mien. Il a aussi utilisé les mêmes noms de journaux :
- `lev7K-*.log`, `mutations-lev7-K.*`, `mut-lev7-K-k-*.json` ;
- `essais-lev7-K.jsonl`, `essais-mc7-K.test.ts.txt`.

Ces fichiers ne sont **pas** les miens et ne sont pas cités ici. J'ai donc repris tout le travail dans `$SP/lev7-K-code` (fusion locale `7c7f169`, même arbre `8be0918`), sous des noms propres : `lev7Kc-*`, `mut-lev7-Kcode*`, `essais-lev7-Kcode.jsonl` et `essais-mc7-K-code.test.ts.txt`. Ma première série de mutations, mélangée à la sienne dans un même journal, a été arrêtée proprement (SIGINT, fichier restauré, `git status` propre) et n'est pas utilisée.

Hors périmètre : la conception de l'ADR-K8 (révision 3) est relue par un autre relecteur. Ici, seule l'absence de code de partage est vérifiée.

**Têtes vérifiées**
- **Au début (14:08Z)** :
  - branche `origin/claude/chantier-k-collaboration` à `4d05a1a`, base commune `c35d348` ;
  - assemblage `origin/claude/cool-curie-c6snmd` à `d8ea387`.
- **Commits de K non intégrés** (`git diff --shortstat <c>^1 <c>`) :
  - `f9717ef` (2026-09-30T10:49:51Z) : relance LK5, 6 fichiers, +601/−79. **C'est le seul commit qui touche `src/` ou `tests/`** (`git log c35d348..origin/claude/chantier-k-collaboration -- src tests`) ;
  - `c3cd5c3` (10:57:32Z) : fiche, +4 ;
  - `8399501` (12:58:44Z) : fusion de l'assemblage `c35d348` ;
  - `f678c97` (13:00:13Z) : fiche seule, ADR-K8 révision 3, +142/−148 ;
  - `4d05a1a` (13:07:26Z) : fiche, +2.
- **À la fin (14:50Z, après un nouveau `git fetch`)** :
  - K n'a pas bougé (`4d05a1a`) ;
  - l'assemblage est passé à **`e9875fa`** (14:36:45Z, moment A de la vague 7 : chantiers O à S, pré-câblage P7-1). Aucun fichier de K n'est touché ;
  - `git merge-tree --write-tree` : K fusionne sans conflit sur `e9875fa` ;
  - `check-overlaps` relancé contre `e9875fa` : aucun chevauchement. [H] Les tests ciblés n'ont pas été rejoués sur `e9875fa`.
- **Fusion à blanc** : `origin/claude/chantier-k-collaboration` fusionné dans le worktree détaché à `d8ea387`, sans conflit, jamais poussé.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` (deux fois : assemblage `d8ea387`, puis `e9875fa`) | `lev7-K-code` | Sortie 0, **« aucun chevauchement trouvé »** ; les quatre rubriques sont à 0. K : `4d05a1a`, base `c35d348`, 5 commits non intégrés (`$SP/lev7Kc-overlaps.log`, `$SP/lev7Kc-overlaps2.log`) |
| Attribution (`git diff --stat d8ea387 HEAD`) | `lev7-K-code` | **6 fichiers, tous attribués à K** :<br>- `docs/chantiers/K-collaboration.md` ;<br>- `src/backend/modules/sync/{index,service,station}.ts` ;<br>- `tests/integration/sync-relance-lk3.test.ts` ;<br>- `tests/integration/sync-station-verrou.test.ts` (nouveau).<br>Aucun contrat (`src/core/contracts/**`), aucune migration, aucun fichier d'un autre responsable |
| Code de partage (ADR-K8) : `git diff d8ea387 HEAD -- src tests \| grep -iE "share\|partag\|recordingShares\|sharedContent"` | `lev7-K-code` | **Aucun code de partage.** Deux lignes seulement : un commentaire (« partagent la clé du nœud ») et `SharedArrayBuffer` (attente des reprises). `f678c97` et `4d05a1a` ne touchent que la fiche |
| `npx vitest run` sur 14 fichiers : les 8 fichiers `sync*` de K (dont `sync-station-verrou`), `access-panels`, `access-precisions-mission3`, `access` unitaire, `migrations-frozen`, `capture-declarations`, `capture-precablage` | `lev7-K-code` | **14 fichiers réussis ; 168 tests réussis, 1 ignoré** (24 s ; `$SP/lev7Kc-vitest-cible.log`) |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev7-K-code` | Sortie 0 pour les deux ; « Frontières d'architecture : conformes. » (`$SP/lev7Kc-typecheck.log`, `$SP/lev7Kc-bound.log`) |
| Essais du relecteur `tests/integration/zz-lev7-K.test.ts` (temporaire, jamais versionné ; copie `$SP/essais-mc7-K-code.test.ts.txt`) | `lev7-K-code` | **7 essais réussis** : E9b, E9d, E9e, E9f, E9g, E3d, E3e (`$SP/lev7Kc-essais.log`, observations `$SP/essais-lev7-Kcode.jsonl`). Chaque `expect` fixe ce qui a été observé |
| Mutations (`$SP/mut-lev7-Kcode.py`) sur les 8 fichiers `sync*` de K : `sync-relance-lk3`, `sync-station-verrou`, `sync-review-m3`, `sync` (intégration et unitaire), `sync-replication`, `sync-review-m2r2`, `sync-point` | `lev7-K-code` | Témoin : **78/78**.<br>**20 mutations détectées sur 23** par les tests de K ; **23 sur 23** avec les essais du relecteur (témoin des essais 7/7).<br>`git status` propre après chaque mutation (`$SP/mut-lev7-Kcode-k.json`, `$SP/mut-lev7-Kcode-essais.json`) |
| `npm run verify` de la coordination (journal fini, non relancé ici) | `$SP/wt-mc7` à `c08f9af` : `d8ea387`, plus N, L, G, K `4d05a1a` et M `538d1c2` | **`exit=0`** : Vitest 1886 réussis, 7 ignorés (156 fichiers réussis, 1 ignoré) ; Playwright **76 réussis**, 1 ignoré (`$SP/mc7-verify.log`) |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LK5-1 (mineur) | **levé**, avec les suites LK6-1 à LK6-3 | [V] Option choisie : « opérations d'un autre nœud passées « ancien nœud », renvoyables » (une des trois permises par LIV-20260930-1040-K). `retireOtherNodes` (`service.ts`) est appelée par `syncNow` et par `journal` (poste inscrit seulement). Test E9 de K ; limite écrite dans l'ADR-K7.<br>**E9b** (relecteur) :<br>- après réouverture de B, B lit N2 ;<br>- une synchronisation **sans** lecture préalable du journal passe l'opération de N1 à `local/old-node` ;<br>- `syncNow({resend})` l'envoie : `sent 1`, appliquée au point sous **N2** (`sync_authority_log.node`) ;<br>- les deux copies se reçoivent l'une l'autre (même nœud, identifiants distincts) : B reçoit l'opération de B2 ; B2 reçoit les deux opérations de B.<br>**E9d** : une opération « à envoyer » du nœud actuel n'est jamais retirée (`pending`, puis `sent 1`).<br>**E9e** : la lecture du journal n'ajoute aucun événement ni aucune ligne `sync.*`.<br>**Mutations** :<br>- N2 à N6 détectées par K ;<br>- N1 (retrait absent de `syncNow`) détectée seulement par E9b (LK6-2) |
| LK5-2 (mineur) | **levé**, avec la suite LK6-4 | [V] `lockedError` (`station.ts`) : `UNSUPPORTED` « … impossible : un fichier est verrouillé par un autre programme (antivirus ou indexation ?) (nom). Rien n'a été créé ; réessayez dans un moment. ». `sync.join` rouvre l'espace précédent après un échec (`index.ts`, bloc `catch`).<br>**Tests de K** : E3b et E3c. **E3d** (relecteur), verrou persistant sur `files/recordings` **et** sur la préparation :<br>- 1er essai : « Retrait des données propres au poste impossible … (recordings) … » ;<br>- 2e essai : « Nettoyage d'une préparation interrompue impossible … (.B.preparation-pos) … » ;<br>- l'espace précédent est rouvert les deux fois ;<br>- verrou levé : `sync.join` réussit, préparation retirée, aucun audio.<br>**E9g** : échec de `sync.join` d'une seconde copie (renommage verrouillé). B est rouvert **avec son compte (Lou) et son nœud N1** (le coffre n'a pas été touché) ; son opération part (`sent 1`).<br>**Mutations** : J1, J2, J4, S4 et S10 détectées par K ; S5 et S6 seulement par E3d (LK6-2) |
| LK5-3 (mineur, tests) | **levé** | [V] Essais repris dans les tests de K :<br>- E3b et E3c (`sync-station-verrou`) ;<br>- E5a à E5e (`sync-relance-lk3`) ;<br>- verrou passager : 3 `EBUSY` puis succès, sur la suppression et sur le renommage.<br>**Mutations** désormais **détectées par K** :<br>- Q4 (E3c), Q10 (E5b), Q11 (E5d), Q12b (E5e) ;<br>- Q6 (S1), Q7 (S2), borne de 3 essais (S9), `EBUSY` absent (S3).<br>« Windows réel non vérifié » est écrit (verrous simulés) |
| LK5-4 (mineur, restitution) | **levé** | [V] Les 15 fichiers de la relance LK4 sont listés, et cette liste est **exacte** (`git diff --stat 95d065a 24c210d`, 15 fichiers).<br>Les 6 fichiers de cette relance sont exacts.<br>Mutations nommées : les 14 de LK4 et les 9 de LK5.<br>Heures exactes :<br>- « 10:42Z reçu » : déclencheur tiré à 10:41:48Z ;<br>- « 10:49Z » : commit à 10:49:51Z ;<br>- « 12:58Z reçu » : déclencheur tiré à 12:58:07Z ;<br>- « 13:00Z » : commit à 13:00:13Z.<br>Serveurs à 120 s dans `sync-review-m3`, `sync-replication`, `sync-relance-lk3` et `sync-station-verrou` (compté par `grep`) ; `sync-review-m2r2` et `access-review-m2` lancent `createSyncServer` sans `PointAuthority` : l'énoncé est exact |
| LK5-5 (information) | **pris en compte** | [V] Limite écrite dans la fiche (ADR-K7). Elle est confirmée par E3d : l'audio du point ancien reste dans `.B.preparation-pos` jusqu'au nouvel essai réussi |
| LK5-6 (information, coordination) | **fait par la coordination** | [V] Entrée du 2026-09-30 dans `docs/CONTRACTS.md` (ligne 336) ; empreinte de `sync.0004_origin_at` dans `migrations-frozen` (ligne 99). Aucun contrat ni migration dans cette relance |
| LK5-7 (information) | sans objet | Aucune |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LK6-1 | mineur (suite de LK5-1) | **Le jeton aussi est partagé entre deux copies d'un même espace sur un poste.** La clé du coffre `sync/point-<id de l'espace>` (`service.ts`, `secretKey`) est commune aux deux copies, comme `sync/node-<id>`.<br>[V] **E9f** : B (Lou) est inscrite ; le poste rejoint B2 avec le jeton de **Camille**, puis rouvre B et y choisit Lou. Alors :<br>- B lit le nœud de Camille ;<br>- son opération part avec le jeton de Camille ;<br>- elle est **refusée définitivement** par le point : `FORBIDDEN` « Opération du compte « Lou » envoyée avec le jeton du compte « Camille » : refusée. » ;<br>- elle reste `refused`, « conservée ici, non synchronisée », `resendable: false`.<br>[V lecture du code] `forget()` dans une copie efface aussi le jeton et le nœud de l'autre.<br>La limite écrite ne nomme que le nœud. Aujourd'hui, aucun écran n'expose `sync.join`. Mais le chantier P (vague 7, `docs/chantiers/P-equipe.md` sur `e9875fa`) prévoit l'assistant « Rejoindre une équipe » | Clé du jeton et du nœud propre à la copie : identifiant de copie tiré au `sync.join` ou à la restauration, gardé dans `sync_state` (propre au poste).<br>À défaut :<br>- avant l'envoi, refuser avec un message clair quand le jeton du coffre n'appartient plus au compte `token_account` de cette copie ;<br>- ou avertir d'un `sync.join` d'un espace dont le coffre a déjà un nœud.<br>Tester E9f. Écrire la limite (jeton, `forget`).<br>**Coordination** : à régler avant l'intégration de l'assistant de P |
| LK6-2 | mineur (tests) | **Trois mutations ne sont détectées que par les essais du relecteur** :<br>- **N1** : retrait absent de `syncNow`. Le test E9 de K lit le journal avant de synchroniser, et c'est ce retrait-là qu'il vérifie ;<br>- **S5** : message brut au nettoyage d'une préparation interrompue ;<br>- **S6** : nettoyage après échec sans `try`.<br>Avec S5 ou S6, le cas réaliste d'un verrou qui tient aussi la préparation donne « `INTERNAL` Erreur interne inattendue » au lieu du message explicite (E3d) | Reprendre dans les tests de K :<br>- E9b (synchronisation sans lecture préalable du journal, puis renvoi et réception croisée) ;<br>- E3d (verrou sur `files/recordings` et sur la préparation : deux messages, espace précédent rouvert, audio gardé dans la préparation jusqu'au nouvel essai) |
| LK6-3 | information | **Opération fantôme « en cours » à la première lecture du journal après un retrait.** `retireOtherNodes` écrit pendant `sync.journal`. Or `session.tx` signale toute transaction qui a modifié des lignes, et le crochet ouvre alors une ligne `open` pour `sync.journal` ; elle n'est effacée qu'à la fin de l'appel (méthode du poste).<br>[V] **E9d** :<br>- 1re lecture : `counts.open = 1`, avec une entrée de méthode `sync.journal`, présentée « en cours » dans le tableau de `SyncPage` ;<br>- 2e lecture : 0.<br>[H] Un arrêt pendant cet appel la laisserait « interrompue » | Exclure l'opération de l'appel en cours (`callInfo().operationId`) ou les méthodes `sync.*` du journal présenté. Ou faire le retrait hors de l'opération de lecture (à l'ouverture de l'espace ou à l'inscription) |
| LK6-4 | information | **Échec de `sync.join` après la restauration** : la réouverture ne couvre que les échecs jusqu'à la restauration, ce qui était le cas demandé.<br>[V] **E3e**, `POST /v1/register` coupé :<br>- `sync.join` rend « Point injoignable : Serveur injoignable. » ;<br>- la **nouvelle copie reste ouverte**, non inscrite, sans le dire ;<br>- un nouveau `sync.join` vers le même dossier est refusé (« existe déjà et n'est pas vide ») ;<br>- la reprise passe par `sync.register` (confirmé), qui réussit.<br>La limite écrite (« après un échec de `sync.join`, l'espace ouvert auparavant est rouvert ») est plus large que le comportement.<br>[V lecture du code] Un échec de la réouverture elle-même est absorbé (`.catch(() => undefined)`) : la personne reste alors sans espace, sans le savoir | Compléter le message après la restauration : « l'espace rejoint a été créé et ouvert ; inscrivez ce poste ». Préciser la limite. Signaler l'échec éventuel de la réouverture |
| LK6-5 | information | **Précision des messages.**<br>[V] E9g : un renommage verrouillé donne « Retrait des données propres au poste impossible … (.B2.preparation-pos) ». L'étape en échec est le renommage, pas le retrait.<br>[V] E3d : « Rien n'a été créé » alors que la préparation masquée garde l'audio du point ancien (limite LK5-5 écrite à part) | Libellé par étape (« préparation de l'espace »). « Rien n'a été créé dans le dossier choisi » |

## Mutations

Tests de K : 8 fichiers `sync*`, 78 tests (témoin 78/78). La colonne « Résultat » indique d'abord la détection par les tests de K, puis, pour les mutations non détectées, le résultat sur `zz-lev7-K.test.ts` (7 essais, témoin 7/7).

| Mutation | Fichier | Résultat |
|---|---|---|
| J1 : espace précédent non rouvert (LK5-2a) | `sync/index.ts` | détectée (E3c de K ; aussi E9g et E3d) |
| J2 : erreur avalée après la réouverture (succès apparent) | `sync/index.ts` | détectée (E3c) |
| J4 : cible rouverte au lieu de l'espace précédent | `sync/index.ts` | détectée (E3c) |
| N1 : retrait absent de `syncNow` | `sync/service.ts` | **non détectée par K** ; détectée par E9b |
| N2 : retrait absent de la lecture du journal | `sync/service.ts` | détectée (E9 de K ; aussi E9d) |
| N3 : retrait des opérations du nœud actuel (condition inversée) | `sync/service.ts` | détectée (24 échecs, dont E21) |
| N4 : motif « poste non inscrit » au lieu de « ancien nœud » | `sync/service.ts` | détectée (E9) |
| N5 : état gardé « à envoyer », motif seul | `sync/service.ts` | détectée (E9) |
| N6 : journal sans la garde « inscrit » | `sync/service.ts` | détectée (« poste traité comme non inscrit ; file conservée, non envoyée ») |
| S1 (Q6) : suppression sans reprise | `sync/station.ts` | détectée (verrou passager) |
| S2 (Q7) : renommage sans reprise | `sync/station.ts` | détectée (verrou passager) |
| S3 : `EBUSY` absent des codes de verrou | `sync/station.ts` | détectée (4 échecs) |
| S4 (LK5-2b) : message brut du retrait | `sync/station.ts` | détectée (E3b) |
| S5 : message brut au nettoyage d'une préparation interrompue | `sync/station.ts` | **non détectée par K** ; détectée par E3d |
| S6 : nettoyage après échec non protégé | `sync/station.ts` | **non détectée par K** ; détectée par E3d |
| S7 (Q2) : préparation non retirée après un échec | `sync/station.ts` | détectée |
| S8 (Q1) : préparation interrompue non nettoyée | `sync/station.ts` | détectée |
| S9 : 3 essais au lieu de 8 | `sync/station.ts` | détectée |
| S10 : message sans « Rien n'a été créé ; réessayez » | `sync/station.ts` | détectée (E3b) |
| Q4 : `sync.join` restauré directement puis retrait | `sync/index.ts` | détectée (E3c ; était non détectée par K) |
| Q10 : reprise de tout `POST` | `sync/service.ts` | détectée (E5b ; était non détectée par K) |
| Q11 : plusieurs reprises | `sync/service.ts` | détectée (E5d ; était non détectée par K) |
| Q12b : `ECONNRESET` non repris (`localhost`) | `sync/service.ts` | détectée (E5e ; était non détectée par K) |

**Bilan : 20 mutations détectées sur 23 par les tests de K ; 23 sur 23 avec les essais du relecteur.**
- Les 3 non détectées par K (N1, S5, S6) : LK6-2.
- Les mutations non détectées de la revue précédente (Q4, Q6, Q7, Q10, Q11, Q12b) sont toutes détectées par K.
- `git status` propre après chaque mutation.

## Vérité du compte rendu

**Exact [V]**
- **Fichiers modifiés** : les 6 de cette relance ; « Aucun contrat modifié ; aucune migration » ; les 15 de la relance LK4 (complément LK5-4).
- **Tests annoncés, tous présents** :
  - `sync-relance-lk3` : 6 nouveaux `it` (E5a à E5e, E9) ;
  - `sync-station-verrou` : 4 `it` (Q6, Q7, E3b, E3c).
- **9 mutations annoncées** : rejouées sous forme équivalente, toutes détectées par K :
  - Q4, Q6 = S1, Q7 = S2, Q10, Q11, Q12b ;
  - LK5-1 = N2 ;
  - LK5-2a = J1 ;
  - LK5-2b = S4.
- **Horodatages** : conformes aux commits et aux déclencheurs (voir LK5-4).
- **Limites écrites** :
  - « Windows réel non vérifié » ;
  - LK5-5 ;
  - LK5-1 (nœud partagé ; « Aucun écran n'expose `sync.join` », vrai aujourd'hui : aucun appel dans `src/renderer`).
- **« Aucun code de partage »** (ADR-K8, révisions 2 et 3) : vérifié sur le diff.

**Non revérifié [H]**
- « `npm run verify` vert (`f9717ef`) : vitest 1879 réussis, 7 ignorés (157 fichiers) ; Playwright 74 », et la même chose sur `f678c97`. C'est cohérent avec 1869 + 10 nouveaux tests et un fichier nouveau.
- Le `verify` de la coordination sur l'assemblage des cinq branches est vert (voir le tableau des commandes).

**Incomplet**
- La limite LK5-1 ne dit pas que le **jeton** est lui aussi partagé, ni ses effets : refus définitif avec un autre compte, `forget` commun (LK6-1).
- La limite LK5-2 (« l'espace ouvert auparavant est rouvert ») ne vaut que pour un échec jusqu'à la restauration (LK6-4).
- La mutation « LK5-1 » annoncée ne couvre pas le retrait fait par `syncNow` seul (N1, LK6-2).

## Verdict : levée

LK5-1 à LK5-4 sont levés, preuves à l'appui :
- les opérations d'un autre nœud deviennent « ancien nœud », renvoyables ; leur renvoi et la réception croisée entre copies fonctionnent ;
- les messages d'échec sont explicites, et l'espace précédent est rouvert avec son compte et son nœud ;
- les essais E3c et E5b à E5e sont repris, et Q4, Q6, Q7, Q10, Q11 et Q12b sont détectées par K ;
- le compte rendu donne la liste complète des fichiers et des mutations, avec l'heure exacte.

Aucun fichier hors attribution, aucun chevauchement, aucun contrat ni migration, **aucun code de partage**.

Restent des mineurs et des informations pour la relance suivante :
- **LK6-1** : jeton partagé entre deux copies. **À régler avant que l'assistant « Rejoindre une équipe » du chantier P expose `sync.join`** ;
- LK6-2 : trois mutations détectées seulement par les essais ;
- LK6-3 à LK6-5 : informations.

## Suites données par la coordination (2026-09-30)

- **Deux relectures indépendantes** ont vérifié la même relance, en parallèle (collision de fichiers dans le dossier de
  travail, signalée par les deux ; aucun effet sur les résultats). Les deux concluent **« levée »** et sont publiées :
  ce rapport (relecteur `lev7-K-code`, constats LK6-1 à LK6-5) et `2026-09-30-levee-relance-LK5-K-bis.md` (relecteur
  `lev7-K`, constats renumérotés par la coordination **LK6-b1 à LK6-b6** pour éviter la collision d'identifiants).
- **Intégration** : relance LK5 de K (`f9717ef` à `4d05a1a`, dont l'ADR-K8 révision 3, conception seulement)
  fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette vérification, avec N, L et G ; `npm run verify` sur l’assemblage (N, L, G, K, règle d’automatisation `36cdf33`) : vitest 1 886 tests réussis, 7 ignorés (156 fichiers, 1 ignoré) ; e2e 76 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0.
- **LK6-1 (jeton partagé entre deux copies d'un espace sur un poste)** : **à régler par K avant l'intégration de
  l'assistant « Rejoindre une équipe » du chantier P** ; la coordination le reporte dans la fiche et la livraison de P
  (condition d'intégration).
- **Relance suivante de K** (avec la priorité R-40 : conflits d'abord) : LK6-1 (prioritaire), LK6-2 et LK6-b1 à LK6-b3 (réouverture après un
  échec de l'ouverture, message et libellé « ancien nœud », mutations), LK6-3 à LK6-5 et LK6-b4, LK6-b5 selon le temps ;
  LK6-b6 (découpage d'UC-36, UC-37, UC-42 au registre) : coordination ; puis la mission de la vague 7 (§4 du moment A : contrat seul, C4).
