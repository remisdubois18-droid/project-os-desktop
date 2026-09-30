# Vérification ciblée de levée : relance LK4 du chantier K

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (09:41Z à 10:19Z, `date -u`). Vérification faite en lecture seule : sur le dépôt principal, aucun commit, aucun push, aucun checkout, aucune écriture (seuls `git fetch origin` et l'ajout puis le retrait du worktree jetable `$SP/lev6-K`). Le worktree est retiré (`git worktree remove --force`, puis `git worktree prune`) et `git worktree list` ne le montre plus. Hors périmètre, revus par un autre relecteur : l'ADR-K8 (R-35), la question K-13 et LK4-10.

**Têtes vérifiées**
- **Au début (09:41Z)** :
  - branche `origin/claude/chantier-k-collaboration` à `8e6e0d9`, base commune `95d065a` ;
  - commits non intégrés :
    - `24c210d` (2026-09-29T23:54:34Z) : 15 fichiers, +538/−45 ;
    - `8e6e0d9` (2026-09-30T00:01:27Z) : fiche seule, +4 ;
  - assemblage `origin/claude/cool-curie-c6snmd` à `9124e7f`.
- **À la fin (10:18Z, après un nouveau `git fetch`)** : K et l'assemblage n'ont pas bougé (`8e6e0d9` et `9124e7f`).
- **Fusion à blanc** : `origin/claude/chantier-k-collaboration` fusionné dans `$SP/lev6-K` (détaché à `9124e7f`). Aucun conflit ; commit local `f8ca634`, jamais poussé.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` | dépôt principal | Sortie 0, **« aucun chevauchement trouvé »** : bloquants nouveaux, bloquants connus, à examiner et informations à 0. K : `8e6e0d9`, base `95d065a`, 2 commits non intégrés (`$SP/lev6K-overlaps.log`) |
| Attribution (`git diff --stat 9124e7f...origin/claude/chantier-k-collaboration`) | dépôt principal | **Les 15 fichiers sont dans les « Fichiers attribués » de K** :<br>- fiche K ;<br>- `src/backend/modules/sync/{index,service,station}.ts` ;<br>- `src/backend/sync-server/{authority,server}.ts` ;<br>- `src/core/access/{catalog,targets}.ts` (`src/core/access/**`) ;<br>- `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts` ;<br>- `src/renderer/features/sync/SyncPage.tsx` ;<br>- `tests/integration/access-panels.test.ts` et 3 `tests/integration/sync*`.<br>Aucun fichier de la coordination ni d'un autre chantier. Une migration nouvelle, `sync.0004_origin_at` ; les 4 migrations de K déjà intégrées ne changent pas |
| `npx vitest run` sur 29 fichiers : `tests/unit/{access*,sync*,capture-declarations,migrations-frozen}` ; `tests/integration/{access*,sync*,capture-precablage,backup,backup-interruptions,extensions-panel}` | `lev6-K` | **29 fichiers réussis ; 255 tests réussis, 1 ignoré** (46 s ; `$SP/lev6K-vitest-cible.log`). `migrations-frozen` réussi |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev6-K` | Sortie 0 pour les deux ; « Frontières d'architecture : conformes. » |
| Essais du relecteur `tests/integration/zz-lev6-K.test.ts` (temporaire, jamais versionné ; copie `$SP/essais-mc6-K.test.ts.txt`) | `lev6-K` | **15 essais réussis** : E3a, E3b(i), E3b(ii), E3c, E4, E5a à E5e, E6 (2), E7, E8, E9 (`$SP/essais-lev6-K.jsonl`). Tous utilisent la **vraie déclaration de M** présente dans l'assemblage (`stationFileDirs: ['recordings']`). Chaque `expect` fixe ce qui a été observé |
| Mutations (`$SP/mutations-lev6-K.py`) sur 10 fichiers de tests de K : `sync-relance-lk3`, `sync-review-m3`, `sync` (intégration et unitaire), `sync-replication`, `sync-review-m2r2`, `sync-point`, `access-panels`, `access-precisions-mission3`, `access` unitaire | `lev6-K` | Témoin : **89/89**.<br>**25 mutations détectées sur 31** par les tests de K ; **29 sur 31** avec les essais du relecteur (`--essais`).<br>`git status` propre après chaque mutation (`$SP/mutations-lev6-K-k.json`, `$SP/mutations-lev6-K-essais.json`) |
| Charge, LK4-5 : E21 et L20 de K avec le délai de 5 s par défaut du serveur de test (ligne 120 s retirée le temps de l'essai), 3 exécutions en parallèle × 2, **avec** puis **sans** la reprise (`idempotent = false`) | `lev6-K` | **12 sur 12 réussies**, avec comme sans la reprise (charge 4,7 à 5,1 ; `$SP/charge-lk45.txt`). La course n'a pas été reproduite aujourd'hui : cet essai **ne conclut pas**. La reprise est prouvée par le relais (E5a à E5e). Fichiers restaurés, `git status` propre |
| `npx vitest run` des 4 fichiers en échec dans le `verify` de la coordination | `lev6-K` | 4 fichiers réussis ; **50/50** |
| `npm run verify` de la coordination (journal fini, non relancé ici) | `$SP/wt-mc6` à `50ac077` : `9124e7f`, plus K `8e6e0d9`, L, M, N et G | **`exit=1`** : Vitest 4 tests en échec, 1864 réussis, 7 ignorés (156 fichiers) ; Playwright non lancé.<br>Les 4 échecs sont des « Hook timed out in 10000ms », tous hors de K : `documents-export-vues`, `formats-classeurs`, `proposals-kinds`, `risks`.<br>Lancé à 09:39:23, en même temps que les relecteurs. [H] effet de la charge : les 4 fichiers passent sur K seul (ligne précédente). Aucun fichier de K en échec |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LK4-1 (réserve) | **levé** | [V] `restoreWithoutStationData` (`station.ts`) : restauration dans `.<nom>.preparation-pos` (dossier voisin), retrait, puis renommage. Appelée par `openPointWorkspace` et par `sync.join`.<br>**E3a**, arrêt entre restauration et retrait (préparation complète, audio compris, `espace` absent) : au redémarrage, la préparation est retirée, 0 ligne d'enregistrement, **aucun octet d'audio** ni sur le disque du point ni dans `/v1/snapshot`. Sans archive au redémarrage : `VALIDATION`, rien d'ouvert.<br>**E3b(i)**, `rmSync` en `EBUSY` sur `files/recordings` : le premier démarrage échoue (« EBUSY… ») ; ni `espace` ni préparation ; le redémarrage réussit, sans audio, `/v1/snapshot` sans audio.<br>**E3b(ii)**, verrou persistant sur toute la préparation : `espace` n'est jamais créé ; l'audio reste dans la préparation jusqu'au premier démarrage réussi, puis disparaît (LK5-5).<br>**E3c**, `sync.join` depuis un point **ancien** dont l'état contient l'audio, avec `EBUSY` : ni dossier ni préparation ; le nouvel essai réussit, 0 ligne, aucun octet d'audio (message : LK5-2).<br>**Mutations** :<br>- Q1, Q2, Q3 et M6 détectées par K ;<br>- Q4 (`sync.join` non atomique) détectée seulement par E3c ;<br>- Q6 et Q7 (reprises sur fichier verrouillé) non détectées. « `EBUSY` réel sous Windows non vérifié » est écrit |
| LK4-2 (réserve) | **levé** | [V] Règle `PANEL` (`optionalProject` + `workspaceWhen: placement = 'workspace'`) sur `extensions.panels` et `extensions.panelAction`. Le module fait de même : `projectId = p.placement === 'project' ? … : null` (`extensions/service.ts`, `panelAction`).<br>**E7**, vraie extension, compte en lecture et écriture sur Alpha seulement :<br>- accueil + `projectId` Alpha : **refusé** pour les panneaux et pour l'action (`runs = 0`) ;<br>- accueil + `projectId: null` : refusé ;<br>- projet Alpha : permis (1 panneau) ;<br>- propriétaire, accueil + Alpha : permis (`runs = 1`).<br>Tests de K : les deux combinaisons E7. **Mutations** Q22 à Q25 détectées |
| LK4-3 | **levé**, avec l'effet de bord LK5-1 | [V] `sync.join` appelle `register({ confirm: true })` ; test « rejoindre de nouveau le même espace ». **Mutation** Q8 détectée. E9 : voir LK5-1 |
| LK4-4 | **levé** | [V] `readdirSync(files)`, puis noms comparés sans la casse (les noms déclarés sont contrôlés comme noms de premier niveau). Test `files/Recordings/sous` retiré au point et sur B. **Mutation** Q5 détectée |
| LK4-5 | **levé** | [V] Une seule reprise, seulement pour `GET` et `POST /v1/ops`, sur `UND_ERR_SOCKET` et `ECONNRESET`. Essais avec un relais :<br>- **E5a** : envoi **traité par le point** puis coupé → 2 appels, `sent 3`, 3 lignes au journal du point, 3 objets au point et sur A. Aucune double application (doublons par identifiant) ;<br>- **E5b** : `/v1/register` coupé après traitement → **1 seul appel**, « Point injoignable ». Le nœud attribué pendant l'appel coupé reste orphelin : c'est inévitable, et il n'y a pas de second nœud ;<br>- **E5c** : `/v1/tokens` coupé → 1 seul appel ;<br>- **E5d** : lecture coupée deux fois → exactement 2 appels, puis « Point injoignable » ; la synchronisation suivante reçoit tout ;<br>- **E5e** : adresse `localhost` (`node:http`, `ECONNRESET`) → une reprise, 1 ligne au journal du point.<br>Serveur de test à 120 s dans 3 fichiers (LK5-4).<br>**Mutations** : Q9 et Q12 détectées par K ; Q10, Q11 et Q12b seulement par E5b à E5e (LK5-3) |
| LK4-6 | **levé** | [V] Bornes de 2000 réponses et 30 min ; message « Réception interrompue après N réponse(s) du point : à reprendre ».<br>**E6** (une opération par réponse, borne de 3) : 4 synchronisations reçoivent `[3, 3, 3, 1]` ; `lastSeq` passe à 3, 6, 9 puis 10 ; **10 objets, chacun une seule fois** ; `sync_received` : 10 appliquées.<br>Borne atteinte au moment où tout est reçu (5 réponses) : `ok`, sans interruption.<br>**Mutations** Q13 et Q14 détectées |
| LK4-7 | **levé** | [V] Migration `sync.0004_origin_at` et colonne `origin_at` ; les opérations appliquées qui en ont une restent au journal ; `originAt` est présentée par `SyncPage`.<br>**E4** : V1 et V1b saisies à +10 min, puis V2 à l'heure → au point, les trois heures sont égales à celle de V2 (ordre gardé). Deux entrées « appliquée » gardent leur `originAt` d'origine ; la note `CLOCK` est effacée, comme avant, mais l'heure reste.<br>**Mutations** Q15 à Q18 détectées |
| LK4-8 | **levé** | [V] Le poste envoie `expectedAccountId`. Le point refuse **avant** d'attribuer un nœud ; la vérification du poste après l'appel reste pour un ancien point. **E8** :<br>- `{foo:1}` → 400 « Requête invalide. » ;<br>- compte inconnu → 403 « … « inconnu du point » » ;<br>- autre compte → 403 ;<br>- **0 nœud ajouté** pour ces refus ;<br>- `{}` → 200 (un poste antérieur reste compatible).<br>**Mutations** Q19 à Q21 détectées |
| LK4-9 | **levé** | [V] M6, M11, M14, M16 et M23 sont **toutes détectées par les tests de K** (M11 par E10 et M14) |
| LK4-10 | hors périmètre | Rattaché à R-35 et à l'ADR-K8, revus par un autre relecteur |
| LK4-11 | **levé** | [V] Limites écrites dans la fiche, à la suite de l'ADR-K7 :<br>- déclaration de M nécessaire ;<br>- `actors` retirée ;<br>- point créé avant cette version (copie gardée, purge manuelle décrite) ;<br>- pas d'e2e de l'écran ;<br>- Windows non vérifié |
| Liste des fichiers dans le compte rendu (demandée par LIV-20260929-2345-K) | **non levé** | [V] Le compte rendu du 2026-09-30 ne nomme que 4 des 15 fichiers : `station.ts`, `protocol.ts`, `api/sync.ts`, `targets.ts` (LK5-4) |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LK5-1 | mineur (effet de LK4-3) | **Deux copies du même espace sur le même poste partagent le nœud du coffre.** La clé du coffre est `sync/node-<id de l'espace>` (`service.ts`, `nodeKey`), commune aux deux copies.<br>[V] **E9** :<br>- B est inscrite (nœud N1) et garde une opération « à envoyer » ;<br>- le poste rejoint B2 (nouveau nœud N2), puis rouvre B ;<br>- B lit **N2** ;<br>- l'opération de N1 reste `pending`, **non renvoyable** (`resendable: false`, sans motif) ; la synchronisation ne dit que « 1 en attente (autre compte ou ancien nœud) » ;<br>- les nouvelles opérations de B et de B2 partent **toutes deux sous N2** (`hlc` du même nœud au point).<br>Récupération possible, mais nulle part indiquée : réinscrire B avec confirmation passe l'opération en « ancien nœud ». Cela déplace alors le problème sur B2.<br>Aucun écran n'expose `sync.join` aujourd'hui | Clé du nœud propre à la copie (par exemple l'identifiant d'installation plus le dossier). Ou, à l'ouverture, passer « ancien nœud » (renvoyable) les opérations `pending` d'un autre nœud. Ou refuser ou avertir un `sync.join` d'un espace déjà présent sur ce poste. Tester E9. Écrire la limite |
| LK5-2 | mineur | **Messages d'échec du retrait non expliqués.**<br>[V] **E3c** : `sync.join` avec un fichier verrouillé rend « INTERNAL Erreur interne inattendue. L'opération n'a pas été enregistrée. ». Le poste reste **sans espace ouvert** (`open: null`), car la fermeture précède la restauration ; c'est déjà le cas avant cette relance.<br>Au point (E3b), le message est le texte brut de Node : « EBUSY: resource busy or locked, rm '…/.espace.preparation-pos/files/recordings' » | Dans `restoreWithoutStationData`, rendre une `PosError` explicite : « fichier verrouillé (antivirus ?) : rien n'a été créé, réessayez ». Dans `sync.join`, rouvrir l'espace précédent après un échec |
| LK5-3 | mineur (tests) | **Mutations non détectées par les tests de K** :<br>- Q4 : `sync.join` restauré directement puis retrait (non atomique) ; détectée par E3c seulement ;<br>- Q10 : reprise de tout `POST` (`/v1/register` rejoué → second nœud) ; détectée par E5b et E5c ;<br>- Q11 : plusieurs reprises ; détectée par E5d ;<br>- Q12b : `ECONNRESET` non repris (adresse `localhost`) ; détectée par E5e ;<br>- Q6 et Q7 : reprises de `rmSync` et du renommage ; détectées par personne | Reprendre E3c et E5b à E5e dans les tests de K. Simuler un verrou passager (échecs puis succès) pour Q6 et Q7, ou écrire que ces reprises ne sont pas testées |
| LK5-4 | mineur (restitution) | **Compte rendu incomplet sur un point demandé explicitement** (LIV-20260929-2345-K, `CLAUDE.md`) :<br>- 4 fichiers modifiés nommés sur 15. Manquent `index.ts`, `service.ts`, `authority.ts`, `server.ts`, `catalog.ts`, `SyncPage.tsx` et les 4 fichiers de tests ;<br>- « 14 mutations détectées sur 14 » : la liste n'est pas donnée, donc invérifiable ;<br>- « serveurs des tests de K à 120 s » : vrai pour 3 des 5 fichiers qui lancent un point (pas `sync-review-m2r2` ni `access-review-m2`) ;<br>- l'entrée est datée « 2026-09-30 », sans heure, pour un commit du 2026-09-29 à 23:54:34Z | Liste complète des fichiers et des mutations dans le prochain compte rendu ; heure exacte |
| LK5-5 | information | **Verrou persistant au premier démarrage du point** (E3b(ii)) : l'audio reste sur le disque du point, dans le dossier masqué `.espace.preparation-pos`, jusqu'au prochain démarrage réussi. Il n'est **jamais servi**. Tant que le verrou reste, le démarrage est refusé (« EBUSY »). C'est conforme au texte de la fiche (« au plus un dossier de préparation, retiré au prochain essai ») | Ajouter à la limite : « l'audio de l'archive peut rester dans ce dossier jusqu'au prochain démarrage réussi » |
| LK5-6 | information (coordination) | **Contrats modifiés, tous additifs** [V diff] :<br>- `api/sync.ts` : `SyncJournalEntry.originAt: string \| null`, champ de sortie ajouté (lecteurs inchangés ; seul K le produit) ;<br>- `protocol.ts` : `registerRequestSchema` nouveau (`expectedAccountId` facultatif). Le corps de `POST /v1/register`, ignoré jusqu'ici, est désormais **validé strictement** : un champ inconnu donne 400, `{}` reste admis (E8). La version du protocole reste `project-os-sync/1` ;<br>- `SyncAuthority.register(account, body?)` : paramètre facultatif ;<br>- `targets.ts` : `workspaceWhen?` facultatif.<br>Migration nouvelle `sync.0004_origin_at`, à figer par la coordination.<br>Le message de refus du point nomme le compte d'un `expectedAccountId` ; les comptes sont des données répliquées, ce n'est pas une divulgation nouvelle | Coordination : entrée dans `docs/CONTRACTS.md` et empreinte de `sync.0004_origin_at` dans `migrations-frozen` à l'intégration |
| LK5-7 | information | **Course réelle de LK4-5 non reproduite aujourd'hui** (charge 5 à 7). E21 et L20, avec le délai de 5 s par défaut, réussissent 12 fois sur 12, **avec comme sans** la reprise. L'effet de la reprise sur la course réelle n'est donc pas mesuré ici ; son comportement est prouvé par le relais (E5a à E5e) | Aucune |

## Mutations

Tests de K : 10 fichiers, 89 tests (témoin 89/89). La colonne « Essais » indique les mutations non détectées par K rejouées sur `zz-lev6-K.test.ts` (15 essais).

| Mutation | Fichier | Résultat |
|---|---|---|
| Q1 : préparation interrompue non nettoyée | `sync/station.ts` | détectée |
| Q2 : préparation non retirée après un échec | `sync/station.ts` | détectée |
| Q3 : retrait après le renommage (non atomique) | `sync/station.ts` | détectée |
| Q4 : `sync.join` restauré directement puis retrait | `sync/index.ts` | **non détectée par K** ; détectée par E3c |
| Q5 : casse des dossiers comparée | `sync/station.ts` | détectée |
| Q6 : `rmSync` sans reprises | `sync/station.ts` | **non détectée** (K et essais) |
| Q7 : renommage sans reprises | `sync/station.ts` | **non détectée** (K et essais) |
| Q8 : `sync.join` sans confirmation | `sync/index.ts` | détectée |
| Q9 : aucune reprise | `sync/service.ts` | détectée |
| Q10 : reprise de tout `POST` (inscription, jetons) | `sync/service.ts` | **non détectée par K** ; détectée par E5b et E5c |
| Q11 : plusieurs reprises | `sync/service.ts` | **non détectée par K** ; détectée par E5d |
| Q12 : aucun code repris | `sync/service.ts` | détectée |
| Q12b : `ECONNRESET` non repris (`localhost`) | `sync/service.ts` | **non détectée par K** ; détectée par E5e |
| Q13 : réception sans borne de réponses | `sync/service.ts` | détectée |
| Q14 : borne décalée d'une réponse | `sync/service.ts` | détectée |
| Q15 : heure d'origine non gardée | `sync/service.ts` | détectée |
| Q16 : heure ramenée à l'heure actuelle (et non à l'opération suivante) | `sync/service.ts` | détectée |
| Q17 : journal sans les opérations appliquées dont l'heure a été ramenée | `sync/service.ts` | détectée |
| Q18 : `originAt` jamais rendu | `sync/service.ts` | détectée |
| Q19 : point, compte attendu non vérifié | `sync-server/authority.ts` | détectée |
| Q20 : poste, compte attendu non envoyé | `sync/service.ts` | détectée |
| Q21 : serveur, corps de l'inscription ignoré | `sync-server/server.ts` | détectée |
| Q22 : `PANEL` sans `workspaceWhen` | `core/access/catalog.ts` | détectée |
| Q23 : `workspaceWhen` ignoré | `core/access/targets.ts` | détectée |
| Q24 : `extensions.panelAction` non corrigé | `core/access/catalog.ts` | détectée |
| Q25 : `extensions.panels` non corrigé | `core/access/catalog.ts` | détectée |
| M6 : contrôle des clés étrangères retiré | `sync/station.ts` | détectée (était non détectée) |
| M11 : ordre du lot non gardé au point | `sync-server/authority.ts` | détectée (était non détectée) |
| M14 : lots suivants envoyés après une opération gardée | `sync/service.ts` | détectée (était non détectée) |
| M16 : `INTERNAL` rendu 400 | `sync-server/server.ts` | détectée (était non détectée) |
| M23 : message « trop volumineuse » remplacé | `sync/service.ts` | détectée (était non détectée) |

**Bilan : 25 mutations détectées sur 31 par les tests de K ; 29 sur 31 avec les essais du relecteur.** Q6 et Q7 ne sont détectées par personne (reprises sur fichier verrouillé ; Windows non vérifié, limite écrite). Les 5 mutations de LK4-9 sont toutes détectées. `git status` propre après chaque mutation.

## Vérité du compte rendu

**Exact [V]**
- Horodatages : « LIV-20260929-2345-K reçu » à 23:42Z (déclencheur tiré à 23:42:17Z) ; commits à 23:54:34Z et 00:01:27Z.
- Fichiers : les 15 sont attribués à K.
- Contrats annoncés : `protocol.ts` (`registerRequestSchema`), `api/sync.ts` (`originAt`), `targets.ts` (`workspaceWhen`). Conformes au diff, tous additifs (LK5-6).
- Migration : `sync.0004_origin_at` est nouvelle ; les quatre migrations de K déjà intégrées (`access.0001`, `sync.0001` à `0003`) ne changent pas.
- Effets annoncés de LK4-1 à LK4-9 et LK4-11 : constatés par E3 à E9 et par les mutations. Chaque test annoncé est présent : 11 nouveaux `it` dans `sync-relance-lk3` et 2 `expect` dans `access-panels`.
- Limites : « `EBUSY` réel sous Windows : non vérifié » ; absence d'e2e de l'écran.

**Non revérifié [H]**
- « vitest **1851** réussis, 7 ignorés (156 fichiers) ; Playwright 72 », sur `24c210d` : cohérent avec 1840 + 11 nouveaux tests.
- `verify` de la coordination sur l'assemblage des cinq branches : `exit=1`, dû à 4 dépassements de délai hors de K (voir le tableau des commandes).

**Inexact ou incomplet**
- Liste des fichiers modifiés : 4 sur 15, alors qu'elle était demandée explicitement (LK5-4).
- « 14 mutations détectées sur 14 » : la liste n'est pas donnée (LK5-4).
- « serveurs des tests de K à 120 s » : 3 fichiers sur 5 (LK5-4).
- LK4-3 : l'effet de bord « deux copies sur le même poste, même nœud » n'est pas écrit (LK5-1).

## Verdict : levée

Les deux réserves sont levées, preuves à l'appui :
- **LK4-1** : aucun octet d'audio servi ni gardé dans `espace` après un arrêt ou un `EBUSY`, au point comme dans `sync.join`.
- **LK4-2** : l'accueil est toujours évalué sur l'espace, même avec un projet autorisé.

Les mineurs LK4-3 à LK4-9 et LK4-11 sont levés. Les cinq mutations de LK4-9 sont détectées. Une reprise ne renvoie jamais une requête non idempotente. La borne de réception ne perd aucune opération.

Côté contrôles : aucun chevauchement, aucun fichier hors attribution, contrats additifs.

Restent des mineurs pour la relance suivante :
- LK5-1 : deux copies d'un espace sur un même poste partagent le nœud ;
- LK5-2 : messages d'échec du retrait ;
- LK5-3 : tests des mutations Q4, Q10, Q11, Q12b ;
- LK5-4 : liste complète des fichiers au compte rendu.

LK5-5 à LK5-7 sont des informations.

Le `verify` de la coordination (`exit=1`) doit être relancé hors charge : ses 4 échecs sont hors de K et passent sur K seul.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance LK4 de K (`8e6e0d9`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec M (`e458761`), N (`cd85274`), L (`bc1472e`) et G (`72b3459`) ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50). Migration
  `sync.0004_origin_at` figée (commit `9514fcb`). Contrats additifs consignés au journal de `docs/CONTRACTS.md` (LK5-6).
- **Relance suivante (mineurs)** : LK5-1 (deux copies d'un même espace sur un poste : nœud propre à la copie, ou
  opérations d'un autre nœud passées « ancien nœud » renvoyables, ou `sync.join` refusé ou averti ; essai E9 ; limite),
  LK5-2 (messages d'échec du retrait ; espace précédent rouvert après un échec de `sync.join`), LK5-3 (essais E3c, E5b à
  E5e repris ; Q6 et Q7 ou limite écrite), LK5-4 (liste complète des fichiers et des mutations, heure exacte). LK5-5 à
  LK5-7 : information.
- **ADR-K8 (R-35)** : revue de conception publiée à part (`2026-09-30-revue-ADR-K8.md`) : **à reprendre avant tout
  code** (ADK8-1 à ADK8-4). K révise l'ADR avec la partie de M ; aucun code de partage d'ici là ; le retrait K-12 reste
  la valeur par défaut.
