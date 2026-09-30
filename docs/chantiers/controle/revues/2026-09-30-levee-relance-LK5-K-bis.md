# Vérification ciblée de levée : relance LK5 du chantier K (partie code)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (14:09Z à 14:50Z, `date -u`). Sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture ; seuls `git fetch origin`, `check-overlaps` et l'ajout puis le retrait du worktree jetable `$SP/lev7-K`. Le worktree laissé par une tentative interrompue (`lev7-K`, `cd78adc`) a d'abord été retiré. Le mien est retiré à la fin (`git worktree remove --force`, puis `git worktree prune`) : `git worktree list` ne le montre plus.

Hors périmètre : la conception de l'ADR-K8 (révision 3), relue par un autre relecteur. J'ai seulement vérifié qu'aucun code de partage n'a été écrit.

> **Emplacement de ce rapport** : écrit d'abord dans `$SP/gen/mc7/lev-K.md` à 14:51Z. Ce fichier a été réécrit à 14:52:34Z par le rapport d'un autre relecteur du même objet (worktree `lev7-K-code`) ; je ne l'ai pas écrasé en retour. Ce rapport-ci est dans `$SP/gen/mc7/lev-K-lev7Kb.md`.

> **Incident de relecture (information pour la coordination)** : un autre processus a travaillé en même temps sur le même objet, avec les mêmes noms de fichiers dans `$SP` :
> - worktree `$SP/lev7-K-code` ;
> - processus `python3 mutations-lev7-K.py` lancé à 14:14:44Z (PID 24296), qui écrivait dans `$SP/mutations-lev7-K.log`.
>
> Conséquences et mesures :
> - Mon fichier `$SP/mutations-lev7-K.py` a remplacé le sien vers 14:19Z. Son processus avait déjà chargé son script et n'a pas été touché. Le fichier est remplacé par un script qui s'arrête aussitôt et explique la collision.
> - Ma première campagne (14:20Z) est arrêtée et écartée. La mutation en cours (`Rb`, `index.ts`) a été restaurée ; `git status` était propre avant la relance.
> - Tous mes résultats portent désormais le préfixe `$SP/lev7Kb-*`.
> - Mes journaux antérieurs à 14:20Z (`lev7K-*.log`, horodatés 14:13 à 14:19) sont copiés sous ce préfixe.
>
> Mon worktree n'a jamais été utilisé par l'autre processus : ses tests tournaient dans `lev7-K-code`, et mon témoin est resté à 78/78.

**Têtes vérifiées**
- **Au début (14:10Z)** :
  - branche `origin/claude/chantier-k-collaboration` à `4d05a1a`, base commune `c35d348` ;
  - commits non intégrés :
    - `f9717ef` (2026-09-30T10:49:51Z) : 6 fichiers, +601/−79, **seul commit de code** ;
    - `c3cd5c3` (10:57:32Z) : fiche, +4 ;
    - `8399501` (12:58:44Z) : fusion de l'assemblage `c35d348` ;
    - `f678c97` (13:00:13Z) : fiche seule, ADR-K8 révision 3 ;
    - `4d05a1a` (13:07:26Z) : fiche, +2 ;
  - assemblage `origin/claude/cool-curie-c6snmd` à `d8ea387` (14:03:29Z).
- **Fusion à blanc** : K fusionné dans `$SP/lev7-K` (détaché à `d8ea387`). Aucun conflit ; commit local `91d8164`, jamais poussé.
- **À la fin (14:48Z, après un nouveau `git fetch`)** :
  - K n'a pas bougé (`4d05a1a`) ;
  - l'assemblage est passé à **`e9875fa`** (14:36:45Z, « Moment A de la vague 7 » : chantiers O à S, pré-câblage P7-1 `hosting` et `team-setup`). Ses 23 fichiers ne comprennent aucun fichier de K ;
  - second essai de fusion : `git merge-tree` sans conflit, puis fusion dans le worktree (`1881622`) et tests ciblés (voir le tableau).

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` (début) | dépôt principal, assemblage `d8ea387` | Sortie 0, **« aucun chevauchement trouvé »** : bloquants, à examiner et informations à 0. K : `4d05a1a`, base `c35d348`, 5 commits non intégrés (`$SP/lev7Kb-overlaps.log`) |
| Attribution (`git diff --stat d8ea387 HEAD` après la fusion) | `lev7-K` | **6 fichiers, tous dans les « Fichiers attribués » de K** :<br>- fiche K ;<br>- `src/backend/modules/sync/{index,service,station}.ts` ;<br>- `tests/integration/sync-relance-lk3.test.ts` ;<br>- `tests/integration/sync-station-verrou.test.ts` (nouveau).<br>Aucun contrat, aucune migration ; `docs/CONTRACTS.md` non touché |
| Code de partage (ADR-K8) : `git diff d8ea387 origin/claude/chantier-k-collaboration -- src tests \| grep -i "share\|partag\|sharedContent\|recordingShares"` | dépôt principal | Deux lignes seulement : un commentaire (« partagent la clé du nœud ») et `SharedArrayBuffer`. **Aucun code de partage des enregistrements** : ni le module `recordings`, ni un contrat, ni `ReplicationDeclaration` ne sont touchés. `f678c97` et `4d05a1a` ne changent que la fiche |
| `npx vitest run` sur 30 fichiers : `tests/unit/{access*,capture-declarations,migrations-frozen,sync,sync-point}` et `tests/integration/{access*,backup,backup-interruptions,capture-precablage,extensions-panel,sync*}` | `lev7-K` | **30 fichiers réussis ; 266 tests réussis, 1 ignoré** (63 s ; `$SP/lev7Kb-vitest-cible.log`). `migrations-frozen` réussi |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev7-K` | Sortie 0 pour les deux ; « Frontières d'architecture : conformes. » (`$SP/lev7Kb-typecheck.log`, `$SP/lev7Kb-bound.log`) |
| Essais du relecteur `tests/integration/zz-lev7-K.test.ts` (temporaire, jamais versionné ; copies `$SP/essais-mc7-K.test.ts.txt` et `$SP/lev7Kb-essais.test.ts.txt`, identiques à 14:49Z) | `lev7-K` | **15 essais réussis** : F1 à F4, R1 à R6, V1, V2, V3a, V3b, V4. Observations dans `$SP/lev7Kb-essais.jsonl`, rejoué à 14:48Z sur l'arbre propre. Chaque `expect` fixe ce qui a été observé ; verrous simulés comme dans les tests de K (`vi.mock` de `node:fs` et `node:fs/promises`) |
| Mutations (`$SP/lev7Kb-mutations.py`) sur les 8 fichiers de tests `sync` de K : intégration `sync-relance-lk3`, `sync-station-verrou`, `sync-review-m3`, `sync`, `sync-replication`, `sync-review-m2r2` ; unitaires `sync`, `sync-point` | `lev7-K` | Témoin : **78/78**.<br>**18 mutations détectées sur 23** par les tests de K ; **22 sur 23** avec les essais du relecteur (`--essais`, 5 rejouées).<br>`git status` propre après chaque mutation (`$SP/lev7Kb-mutations-k.json`, `$SP/lev7Kb-mutations-essais.json`) |
| Sonde Electron : `Atomics.wait` dans le processus principal (`xvfb-run electron --no-sandbox atomics-lev7k.js`) | `$SP/eprobe` | Electron 44.4.5 : `Atomics.wait` est permis dans le processus principal ; rend `timed-out` après 51 ms (bloquant). Voir LK6-b5 |
| Après l'avancée de l'assemblage :<br>- `git merge origin/claude/cool-curie-c6snmd` (`e9875fa`) dans le worktree ;<br>- `npx vitest run` sur 12 fichiers (`capture-declarations`, `migrations-frozen`, `sync*` unitaires et d'intégration, `capture-precablage`, essais) ;<br>- `npm run typecheck` | `lev7-K` (`1881622`) | Fusion sans conflit. **12 fichiers ; 162 tests réussis, 1 ignoré.** Typecheck : sortie 0 (`$SP/lev7Kb-vitest-e9875fa.log`) |
| `node scripts/controle/check-overlaps.mjs --chantier K` (fin) | dépôt principal, assemblage `e9875fa` | Sortie 0, **« aucun chevauchement trouvé »**, 0 bloquant. **3 « à examiner » `UC_PARTAGE`** : UC-36, UC-37 et UC-42 figurent dans la fiche de K et dans celles des nouveaux chantiers O, P, Q, S, sans découpage au registre. Ils viennent du commit `e9875fa` de la coordination, pas de la relance de K (LK6-b6 ; `$SP/lev7Kb-overlaps-fin.log`) |
| `npm run verify` de la coordination (journal fini, non relancé ici) | `$SP/wt-mc7` à `c08f9af` : `d8ea387`, plus N `e1a6b21`, L `05c914c`, G `b17f472`, **K `4d05a1a`**, M `538d1c2` | **`exit=0`** : typecheck, frontières et chevauchements (statique) conformes ; Vitest : 156 fichiers réussis, 1 ignoré, **1886 tests réussis, 7 ignorés** ; Playwright : **76 réussis, 1 ignoré** (`$SP/mc7-verify.log`) |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LK5-1 (mineur) | **levé** | [V] Option choisie : les opérations `pending` d'un autre nœud que celui du coffre passent **« ancien nœud »**, renvoyables. `retireOtherNodes` (`service.ts`) est appelé au début de `syncNow` et dans `journal()` : `UPDATE sync_ops SET state = 'local', reason = 'old-node' … WHERE state = 'pending' AND node IS NOT ?`.<br>Test E9 de K (`sync-relance-lk3`).<br>**Essais du relecteur** :<br>- **F1**, synchronisation sans lecture préalable du journal : l'opération de N1 passe `local`/`old-node` ; `sent 0` ; plus de « en attente » ;<br>- **F2**, renvoi explicite : `sent 1` ; l'opération arrive au point **sous N2** (`sync_authority_log.node`) ;<br>- **F3**, B et B2 envoient toutes deux sous N2, et **chacune reçoit l'opération de l'autre** (`received 1` des deux côtés) : le nœud commun ne fait rien perdre, la réception se fait par identifiant ;<br>- **F4**, réinscription confirmée de B (N3) : B2 lit N3 et son opération en attente passe « ancien nœud », renvoyable.<br>Limite écrite à la suite de l'ADR-K7 : « deux copies … partagent la clé du nœud … la dernière inscription l'emporte … les deux copies envoient ensuite sous le même nœud ».<br>**Mutations** :<br>- Na, Nc, Nd et Ne détectées par K ;<br>- Nb (aucun retrait à la synchronisation) détectée **seulement par F1** (LK6-b3).<br>Présentation : LK6-b2 |
| LK5-2 (mineur), messages | **levé** | [V] `lockedError` (`station.ts`) rend une `PosError` `UNSUPPORTED` : « … impossible : un fichier est verrouillé par un autre programme (antivirus ou indexation ?) (nom). Rien n'a été créé ; réessayez dans un moment. » Elle s'applique aux codes `EBUSY`, `EPERM`, `EACCES` et `ENOTEMPTY`, en dehors des `PosError`.<br>- E3b de K (au point) et E3c (`sync.join`) : le code et le texte sont vérifiés ;<br>- R2 (renommage verrouillé) et R3 (« Nettoyage d'une préparation interrompue impossible… ») : message explicite.<br>**Mutations** : Ma et Mc détectées par K ; Mb (message brut au nettoyage) détectée seulement par R3 et V2 |
| LK5-2 (mineur), espace précédent rouvert | **levé en partie** | [V] Dans `sync.join` (`index.ts`), `previous` est lu avant la fermeture. En cas d'échec entre la fermeture et la fin de `restoreWithoutStationData`, l'espace précédent est rouvert (`.catch(() => undefined)`), puis l'erreur est relancée.<br>Cas vérifiés :<br>- E3c de K ;<br>- **R2** (renommage verrouillé) ;<br>- **R3** (préparation interrompue verrouillée) ;<br>- **R4** (archive du point illisible, `WORKSPACE_INVALID`) : espace précédent rouvert, ni cible ni préparation ;<br>- **R6** (aucun espace ouvert avant) : aucune erreur de réouverture.<br>**Non couvert : un échec après la restauration.** **R1** simule l'ouverture de l'espace rejoint en échec : `currentSession = null`, l'espace précédent n'est pas rouvert et le dossier restauré reste sur le disque (LK6-b1).<br>**Mutations** :<br>- Ra, Rb et Rc détectées par K ;<br>- Rd (échec de la réouverture non absorbé) détectée par personne |
| LK5-3 (mineur, tests) | **levé** | [V] Essais repris dans les tests de K :<br>- **E3c** (`sync-station-verrou`, point ancien dont l'état contient l'audio) ;<br>- **E5a à E5e** (`sync-relance-lk3`, relais) ;<br>- verrou passager, 3 échecs puis succès, sur la suppression et sur le renommage (Q6, Q7).<br>Reprises désormais écrites en boucles explicites (`rmWithRetry`, `renameWithRetry`, 8 essais).<br>**Mutations** : Q4, Q6, Q6b, Q7, Q10, Q11 et Q12b toutes **détectées par K** (elles ne l'étaient pas en LK4 : Q4, Q10, Q11 et Q12b seulement par le relecteur, Q6 et Q7 par personne).<br>Restent non détectées par K : la borne des reprises (Q7b) et `EPERM` (Q7c) ; voir LK6-b3 |
| LK5-4 (mineur, restitution) | **levé** | [V] Compte rendu du 2026-09-30T10:49Z :<br>- **fichiers de la relance : les 6**, conformes à `git show --stat f9717ef` ;<br>- **fichiers de la relance LK4 : les 15**, conformes à `git show --stat 24c210d`, avec le commit et l'heure (23:54Z) ;<br>- **mutations nommées** : 9 pour cette relance, 14 rappelées pour LK4 ;<br>- **heures exactes** : 10:42Z (déclencheur tiré à 10:41:48Z) ; 10:49Z (commit à 10:49:51Z) ; 12:58Z (déclencheur à 12:58:07Z, fusion à 12:58:44Z) ; 13:00Z (commit à 13:00:13Z) ;<br>- **serveurs de test à 120 s** : les 4 fichiers nommés, vérifiés par `grep keepAliveTimeout`. `sync-review-m2r2` et `access-review-m2` créent bien des serveurs sans autorité de point (`createSyncServer` sans `authority`) |
| LK5-5 (information) | limite écrite | [V] Texte ajouté à la suite de l'ADR-K7 (« l'audio de l'archive peut rester dans le dossier masqué de préparation jusqu'au prochain essai réussi ; il n'est jamais servi »).<br>**V2** : après 8 échecs de nettoyage d'une préparation interrompue, la préparation reste et le démarrage est refusé avec le message « Nettoyage … » |
| LK5-6, LK5-7 (information) | sans objet | Aucun contrat ni migration dans cette relance ; charge non mesurée de nouveau |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LK6-b1 | mineur | **Espace précédent rouvert seulement si l'échec survient pendant la restauration.** [V] Dans `sync.join` (`index.ts`), le `try … catch` qui rouvre l'espace précédent s'arrête après `restoreWithoutStationData`. `workspace.open(p.directory)`, `prepareJoined`, `configure`, `setToken` et `register` sont hors de cette zone.<br>**R1** : ouverture de l'espace rejoint en échec (simulée en interceptant `app.call`) :<br>- `sync.join` rejette ;<br>- `currentSession` vaut `null` ;<br>- l'espace précédent n'est pas rouvert ;<br>- le dossier restauré reste dans le dossier choisi.<br>[H] Cause réaliste : un verrou d'antivirus sur la base juste renommée, soit le cas même de LK5-2.<br>Un échec de `register` après l'ouverture laisse l'espace rejoint ouvert et non inscrit : la personne n'est pas sans espace.<br>La fiche et le compte rendu écrivent sans restriction « après un échec de `sync.join`, l'espace ouvert auparavant est rouvert » | Étendre la zone protégée à `workspace.open(p.directory)` : en cas d'échec, rouvrir l'espace précédent et dire où se trouve l'espace rejoint. Ou écrire la limite exacte. Tester R1 |
| LK6-b2 | mineur | **Présentation de LK5-1.**<br>- [V] **F1** : la synchronisation qui passe l'opération en « ancien nœud » n'en dit rien (« 0 opération(s) envoyée(s), 0 refusée(s) par le point, 0 reçue(s) et appliquée(s). »). Avant la relance, le message disait « 1 en attente (autre compte ou ancien nœud) ».<br>- [V] **F2** : le motif affiché est « saisie sous un ancien nœud (**poste réinscrit**) : jamais renvoyée en silence » (`src/core/sync/journal.ts`, `JOURNAL_REASON_LABELS['old-node']`). Or cette copie n'a pas été réinscrite : c'est une autre copie du même espace qui l'a été.<br>- L'opération reste visible au journal et renvoyable (bouton « Renvoyer » de `SyncPage`) | Compter les opérations passées « ancien nœud » par `retireOtherNodes` et le dire dans le message de synchronisation. Libellé : « saisie sous un autre nœud (poste réinscrit, ou autre copie de cet espace inscrite sur ce poste) » |
| LK6-b3 | mineur (tests) | **Mutations non détectées par les tests de K** (5 sur 23) :<br>- **Nb** : aucun retrait à la synchronisation. Le compte rendu annonce « à la synchronisation et à la lecture du journal », mais E9 lit le journal avant de synchroniser. Détectée par F1 ;<br>- **Mb** : message brut au nettoyage d'une préparation interrompue. Détectée par R3 et V2 ;<br>- **Q7b** : 4 essais au lieu de 8. K teste 3 échecs seulement. Détectée par V1 et V3a (7 échecs puis succès) ;<br>- **Q7c** : `EPERM` non repris, alors que c'est le code usuel d'un renommage bloqué sous Windows. K ne simule que `EBUSY`. Détectée par V4 ;<br>- **Rd** : échec de la réouverture non absorbé. Détectée par personne ; difficile à provoquer | Reprendre F1, R3 ou V2, V1 ou V3a et V4 dans les tests de K. Pour Rd : un essai où le dossier précédent devient illisible, ou écrire que ce cas n'est pas testé |
| LK6-b4 | information | **Détails du retrait sur verrou.**<br>- [V] **R5** : quand le dossier choisi existe et est vide, `rmdirSync(target)` précède le renommage. Si le renommage échoue ensuite (verrou persistant), le dossier vide choisi par la personne **a disparu**, alors que le message dit « Rien n'a été créé ». Le `rmdirSync` date de LK4.<br>- [V] **R2** : l'échec du renommage est annoncé « Retrait des données propres au poste impossible », alors que l'étape en échec est le renommage | Recréer le dossier vide dans le `catch`, ou le dire. Nommer l'étape (« Renommage de l'espace préparé impossible ») |
| LK6-b5 | information | **Attente bloquante.** `sleepSync` (`Atomics.wait`) bloque le fil qui l'appelle, jusqu'à 1,4 s par chemin verrouillé (50 ms × (1+…+7)).<br>[V] `sync.join` s'exécute dans le processus principal d'Electron (`src/main/main.ts:158`, `new BackendApp`), et la sonde montre qu'`Atomics.wait` y est permis et bloquant (Electron 44.4.5).<br>[H] Aucune régression : `rmSync(…, { maxRetries: 8, retryDelay: 100 })`, utilisé avant, attendait aussi de façon synchrone, jusqu'à environ 3,6 s | Aucune ; éventuellement une attente asynchrone pour `rmWithRetry`, comme pour `renameWithRetry` |
| LK6-b6 | information (coordination) | **Contrôle à l'assemblage `e9875fa`.** [V] `check-overlaps --chantier K` : 0 bloquant ; 3 « à examiner » `UC_PARTAGE` (UC-36, UC-37, UC-42 : fiches de K et de O, P, Q, S, sans découpage au registre), introduits par le moment A de la vague 7. K se fusionne sans conflit sur `e9875fa` ; tests `sync` et typecheck verts | Coordination : découper UC-36, UC-37 et UC-42 au registre (une ligne par responsable) |

## Mutations

Tests de K : 8 fichiers `sync`, témoin 78/78. La colonne « Résultat » indique d'abord le résultat avec les tests de K. Les 5 mutations non détectées par K sont rejouées sur `zz-lev7-K.test.ts` (15 essais).

| Mutation | Fichier | Résultat |
|---|---|---|
| Ra : espace précédent non rouvert (« LK5-2a » de K) | `sync/index.ts` | détectée (E3c) |
| Rb : cible rouverte au lieu de l'espace précédent | `sync/index.ts` | détectée (E3c) |
| Rc : réouverture seulement hors `PosError` | `sync/index.ts` | détectée (E3c) |
| Rd : échec de la réouverture non absorbé (`.catch` retiré) | `sync/index.ts` | **non détectée** (K et essais) |
| Ma : message brut à l'échec du retrait (« LK5-2b » de K) | `sync/station.ts` | détectée (E3b) |
| Mb : message brut au nettoyage d'une préparation interrompue | `sync/station.ts` | **non détectée par K** ; détectée par R3 et V2 |
| Mc : message sans « Rien n'a été créé ; réessayez » | `sync/station.ts` | détectée (E3b) |
| Q6 : suppression sans reprise (`rmWithRetry`) | `sync/station.ts` | détectée (verrou passager) |
| Q6b : retrait des dossiers par `rmSync` direct | `sync/station.ts` | détectée |
| Q7 : renommage sans reprise | `sync/station.ts` | détectée (verrou passager) |
| Q7b : 4 essais au lieu de 8 | `sync/station.ts` | **non détectée par K** ; détectée par V1 et V3a |
| Q7c : `EPERM` non repris | `sync/station.ts` | **non détectée par K** ; détectée par V4 |
| Q1b : préparation interrompue non nettoyée | `sync/station.ts` | détectée |
| Q2b : préparation non retirée après un échec | `sync/station.ts` | détectée |
| Q4 : `sync.join` restauré directement puis retrait | `sync/index.ts` | détectée (E3c ; en LK4, seulement par le relecteur) |
| Na : retrait des autres nœuds sans effet (« LK5-1 » de K) | `sync/service.ts` | détectée (E9) |
| Nb : pas de retrait à la synchronisation | `sync/service.ts` | **non détectée par K** ; détectée par F1 |
| Nc : pas de retrait à la lecture du journal | `sync/service.ts` | détectée (E9) |
| Nd : motif non renvoyable (`too-large`) | `sync/service.ts` | détectée (E9) |
| Ne : toutes les opérations en attente retirées | `sync/service.ts` | détectée (23 tests en échec) |
| Q10 : reprise de tout `POST` | `sync/service.ts` | détectée (E5b ; en LK4, seulement par le relecteur) |
| Q11 : plusieurs reprises | `sync/service.ts` | détectée (E5d ; en LK4, seulement par le relecteur) |
| Q12b : `ECONNRESET` non repris (`localhost`) | `sync/service.ts` | détectée (E5e ; en LK4, seulement par le relecteur) |

**Bilan : 18 mutations détectées sur 23 par les tests de K ; 22 sur 23 avec les essais du relecteur.**
- Rd n'est détectée par personne.
- Les 9 mutations annoncées par K (Q4, Q6, Q7, Q10, Q11, Q12b, « LK5-1 », « LK5-2a », « LK5-2b ») sont toutes détectées par ses tests : Q4, Q6, Q7, Q10, Q11, Q12b, Na, Ra, Ma.
- `git status` propre après chaque mutation.

## Vérité du compte rendu

**Exact [V]**
- Fichiers modifiés : la relance nomme ses 6 fichiers ; la liste complémentaire de LK4 en nomme 15, conformes au diff.
- « Aucun contrat modifié ; aucune migration » (10:49Z), puis « Aucun code, contrat ni migration » (13:00Z) : exact, et aucun code de partage.
- Heures du journal : 10:42Z, 10:49Z, 12:58Z, 13:00Z, cohérentes avec les déclencheurs et les commits.
- Tests annoncés présents :
  - E3b et E3c, verrou passager (Q6, Q7) : `sync-station-verrou`, 4 `it` ;
  - E5a à E5e et E9 : `sync-relance-lk3`, 6 `it`.
- Les 9 mutations annoncées sont détectées (voir le bilan).
- Serveurs à 120 s : 4 fichiers, comme écrit.
- Limites écrites :
  - LK5-1 (deux copies, dernière inscription, même nœud) ;
  - LK5-5 ;
  - « Windows réel non vérifié » ;
  - « Aucun écran n'expose `sync.join` ».
- R-31, D-08, absence de serveur obligatoire : sans objet ; la relance n'ajoute aucun envoi ni aucune donnée enregistrée.

**Non revérifié [H]**
- Sur `f9717ef` (base `561a63e`) et `f678c97` (base `c35d348`) : « vitest 1879 réussis, 7 ignorés ; Playwright 74 ». C'est cohérent avec 1869 + 10 tests nouveaux.
- Le `verify` de la coordination sur l'assemblage des cinq branches (K `4d05a1a` compris) est à **`exit=0`** : 1886 et 76.

**Inexact ou incomplet**
- LK5-1 est dit « renvoyables (à la synchronisation et à la lecture du journal) ». C'est vrai dans le code, mais le chemin « synchronisation » n'est pas testé par K (mutation Nb, LK6-b3).
- LK5-2 : « après un échec de `sync.join`, l'espace ouvert auparavant est rouvert ». Ce n'est vrai que pour un échec pendant la restauration (R1, LK6-b1).
- « Rien n'a été créé » : exact, mais un dossier vide choisi peut avoir été retiré (R5, LK6-b4).

## Verdict : levée

Les quatre mineurs demandés sont traités, preuves à l'appui :
- **LK5-1 levé** :
  - les opérations d'un autre nœud passent « ancien nœud », renvoyables ;
  - le renvoi part sous le nœud du coffre ;
  - les deux copies ne perdent rien (F1 à F4) ;
  - la limite est écrite.
- **LK5-2** :
  - messages **levés** ;
  - réouverture **levée en partie** : elle vaut pour tout échec pendant la restauration (E3c, R2 à R4), pas après (LK6-b1).
- **LK5-3 levé** : E3c, E5b à E5e et les verrous passagers sont dans les tests de K. Q4, Q6, Q7, Q10, Q11 et Q12b sont désormais détectées par K.
- **LK5-4 levé** : fichiers, mutations et heures sont exacts.

Aucun code de partage des enregistrements n'a été écrit. Côté contrôles :
- aucun chevauchement, aucun fichier hors attribution, aucun contrat ni migration ;
- tests ciblés verts sur `d8ea387` et sur `e9875fa` ;
- `verify` de la coordination à `exit=0`.

Restent des mineurs pour une relance suivante :
- LK6-b1 : réouverture après un échec de l'ouverture de l'espace rejoint ;
- LK6-b2 : message et libellé « ancien nœud » ;
- LK6-b3 : 5 mutations non détectées par K.

LK6-b4 à LK6-b6 sont des informations. L'incident de collision de fichiers dans `$SP` est signalé en tête.


## Suites données par la coordination (2026-09-30)

- Identifiants des nouveaux constats renumérotés **LK6-b1 à LK6-b6** par la coordination (collision avec l'autre relecture du même objet, publiée dans `2026-09-30-levee-relance-LK5-K.md`) ; texte sans autre modification. Suites : voir ce rapport.
