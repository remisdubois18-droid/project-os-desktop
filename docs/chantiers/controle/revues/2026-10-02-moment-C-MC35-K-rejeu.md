# Vérification ciblée de levée : chantier K, source du rejeu (LIV-20261002-1700-K)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-02**, environ 16:50Z à 17:10Z.

**Têtes vérifiées** :
- K `8cc77d0` (16:42:24Z ; précédente intégrée `f8b627d`). Commits relus ici : `2dc20dd` (16:30:49Z, source du rejeu et écart visible), `8cc77d0` (16:42:24Z, compte rendu), `1b66534` (16:26:28Z, accusé). L'épinglage (`3ef4352`, `f9ddfbe`, `cf23e37`, LIV-1530-K) n'est pas relu ici.
- Assemblage d'essai local `973a489` (= `13bfa7f` + K `8cc77d0` + M `791b5c0` + P + L + Q + S).
- Worktree jetable `$SP/rv35-rm` (détaché sur `973a489`, `node_modules` lié), retiré en fin de revue.

Marques : **[V]** vérifié (commande, essai ou ligne de code) ; **[H]** hypothèse ; **[P]** proposition du relecteur. Aucune décision du propriétaire ni de la coordination n'est prise ici. Identifiants **MC35-KR-n** (K, source du rejeu), pour ne pas se confondre avec la revue de l'épinglage de K.

## Commandes et résultats exacts

Environnement : `HOME`, `XDG_*` sous `$SP/gen/mc35/home-rm/`, `npm_config_cache=$SP/gen/mc35/npm-cache`, `TMPDIR=$SP/gen/mc35/tmp`. Vitest lancé avec `--no-cache`. `df -h /` : 7,8 à 8,3 Go libres. Aucun build, aucun e2e.

| Commande | Résultat |
|---|---|
| `git log --no-merges --format='%h %cI %s' f8b627d..8cc77d0` ; `git show` de `2dc20dd`, `8cc77d0`, `1b66534` | `2dc20dd` : 6 fichiers (+196/−7) : `authority.ts` (1 ligne), `sync/service.ts` (6 appels), `ReceivedDivergence.tsx` (nouveau), `SyncPage.tsx`, 2 tests nouveaux ; `8cc77d0` : fiche seule |
| `npx vitest run` : `integration/sync-source-rejeu`, `unit-web/sync-divergence-recue`, `unit/contrat-k14-rejeu`, `integration/recordings-shares`, `unit/recordings-shares-declaration`, `unit/contrat-k14`, `unit/migrations-frozen`, `integration/recordings-excerpts` | 8 fichiers réussis ; **115 réussis, 1 ignoré** (2, 1, 5, 16, 6, 20, 54+1 ignoré, 11) |
| `npx vitest run` sur les fichiers voisins `tests/integration/sync*`, `tests/unit/sync*`, `tests/unit-web/sync*`, `recordings*` (intégration et unitaires), `access-recordings`, `access-recording-shares` | **26 fichiers, 324 réussis**, 0 échec |
| `npm run typecheck` ; `npm run lint:boundaries` | code 0 ; « Frontières d'architecture : conformes » |
| Essais E12, E12b, E-M4, E-DIV, E-CROIS, E-FORGE, E-SINCE, E-SINCE2 (`tests/integration/zz-essais-rm.test.ts`, non versionné, retiré ensuite ; vrai point `PointAuthority` + `createSyncServer`, deux postes réels) | **8 réussis** (17:01:49Z) ; sorties dans `$SP/gen/mc35/essais-K-rejeu.txt` |
| Mutations K1 à K4 (`$SP/gen/mc35/rm/mut.py`) | **2 détectées sur 4** par les tests de K (K1, K2) ; K3 et K4 non détectées (MC35-KR-1, -2) |
| `git diff --stat 13bfa7f 973a489 -- src/backend/modules/recordings/` ; `migrations-frozen` | aucune migration touchée ; `recordings.0005` et `0006_shares` intactes (54 réussis) |
| `npm run verify` ; `check-overlaps` | non lancés (consigne) |

`git status --short` du worktree vide après chaque mutation et à la fin ; dépôt principal : `git status --short` vide.

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| **1a. Source posée au point** (`authority.ts`) | **fait** | [V] `authority.ts:255` : `port.replay({ …, at: op.at, source: 'point' })`, seul appel de rejeu du point.<br>[V] Test K (`sync-source-rejeu`, vrai point) : le point voit `replayed: true, source: 'point'`.<br>[V] Au point, les contrôles de M s'appliquent toujours : E12 (partage préparé sous l'autorisation A1, que B a remplacée) **refusé au point** (`sync_ops.state = 'refused'`, « Le responsable de l'espace n'a pas autorisé ce partage »), absent du point et de B ; test bout à bout de M (origine en retard) réussi |
| **1b. Source posée sur le poste qui reçoit** (`sync/service.ts`) | **fait** (valeur `'received'`, pas `station` : MC35-KR-4) | [V] `service.ts:1094` (rejeu principal d'une opération tirée de `GET /v1/ops`), `1241`, `1254`, `1264` (réalignements sur la révision locale), `1319` (acceptation reçue rejouée), `1432` (`realignAsPoint`, MC35-KR-3) : `source: 'received'`.<br>[V] Test K : poste qui reçoit → `source: 'received'` ; origine → `null`.<br>[V] Garde-fou statique de la coordination (`contrat-k14-rejeu`, 5 réussis) : aucune source ailleurs ni avec une autre valeur |
| **1c. « Le point fait foi » bout à bout (E12 de MC34)** | **fait** | [V] **E12** : sur B, Lou retire localement toute portée ; Camille partage sur A sous « à venir », accepté au point ; B envoie son réglage puis reçoit le partage → `receivedFailed: 0`, `sync_received.outcome = 'applied'`, **ligne `recording_shares` présente sur B** (`active`), réglage local de B gardé (`future.active = false`).<br>[V] **E12b** : réunion supprimée localement sur B ; `requestGrant` accepté au point puis reçu → demande présente sur B (`pending`).<br>[V] Mutation K2 (source retirée du rejeu reçu) : E12, E12b échouent ; c'est donc bien la source posée par K qui fait passer E12 |
| **1d. Refus au rejeu reçu rendu visible** (divergence) | **fait** | [V] Avant `2dc20dd`, l'échec était déjà consigné `failed`, compté (`receivedFailed`, « N reçue(s) non appliquée(s) ici ») et listé au journal (`SyncPage.tsx:281` à `2dc20dd^`) : exact, comme le dit la fiche.<br>[V] Ajout : avertissement `role="alert"` « Écart avec le point » en tête du journal (`ReceivedDivergence.tsx`), avec méthode, compte, numéro au point et motif.<br>[V] **E-DIV** (bout à bout ; condition simulée : ligne du partage retirée de B en SQL) : `stop` accepté au point, refusé sur B → `receivedFailed: 1`, `sync.journal().received.failed[0].error.message` = « Divergence : opération acceptée au point, refusée sur ce poste — Partage introuvable. » (message de M).<br>[V] Le test de composant ne couvre pas l'appel dans `SyncPage` (K4 non détectée : MC35-KR-1) |
| **2. Dépôt seulement pour un partage `active`** (§9.1 point 4) | **non fait** (sans objet aujourd'hui ; annoncé avec le code générique K-14) | [V] Aucun code de dépôt dans l'assemblage : `grep contentTable\|outboxTable\|'published'\|/v1/contents` dans `src/backend/modules/sync`, `src/backend/sync-server`, `src/core/sync` : seulement les commentaires et constantes du protocole.<br>[V] La fiche le dit (« Reste : règle 2 … et le code générique K-14 … en cours, par tranches »). La règle viendra avec le dépôt (chemin 4 du §9.3) : MC35-KR-5 |
| **Sécurité : la source ne se forge pas** | **tenue** | [V] Le poste n'envoie pas de source : `syncOperationSchema` est un `z.strictObject` sans `source` ; **E-FORGE** : un envoi qui porte `source: 'received'` est refusé (« Unrecognized key: "source" »).<br>[V] Le point ne lit jamais une source venue du poste : `'point'` écrit en dur (`authority.ts:255`).<br>[V] Le poste qui reçoit écrit `'received'` en dur, quel que soit le contenu de l'opération tirée du point.<br>[V] Le rejeu n'est donné qu'au module `sync` (`backend-app.ts:153`) ; l'IPC n'y mène pas ; source invalide → `VALIDATION` (`dispatcher.ts:143`).<br>[V] Mutation K1 (`'received'` au point) : détectée par les tests de K **et** par le test bout à bout de M (l'origine en retard serait acceptée au point) ; c'est le garde-fou de sécurité principal, et il est couvert.<br>Conclusion [V] : un poste ne peut faire accepter par un autre poste que ce que le point a accepté avec ses propres contrôles (`source: 'point'`) |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC35-KR-1 | mineur (K, tests) | **L'avertissement « Écart avec le point » n'est vérifié que comme composant isolé.** [V] Mutation K4 (`<ReceivedDivergence …/>` retiré de `SyncPage.tsx`) : **non détectée** (tests de K : 8 réussis). `grep -rl ReceivedDivergence tests` : seul `tests/unit-web/sync-divergence-recue.test.ts`. La règle 1 de la relance (« divergence visible ») tient donc à une ligne de `SyncPage` qu'aucun test ne garde. | [P] Test de rendu de la page (ou assertion dans un e2e de synchronisation existant) : journal avec un échec reçu → texte « Écart avec le point » visible |
| MC35-KR-2 | information (K, tests) | **Source des rejeux de réalignement non testée.** [V] Mutation K3 (source retirée du rejeu sur la révision locale, `service.ts:1264`) : non détectée. Sans effet aujourd'hui : ces chemins ne servent qu'à `items.*`, et aucun gestionnaire du noyau ne lit `replaySource` (`grep replaySource src` : `recordings` seulement). | [P] Étendre le module témoin de `sync-source-rejeu` à un réalignement (`items.update` reçu sur une révision dépassée), si un module lit un jour la source sur `items.*` |
| MC35-KR-3 | information (K, coordination) | **`realignAsPoint` pose `'received'` sur une écriture locale de réalignement**, pas sur une opération reçue du point : identifiant neuf (`newId()`), méthode et paramètres choisis par le poste (`service.ts:1432`). [V] Appelé seulement par `realignOnPoint` avec `items.update`, `items.transition`, `items.restore`, `items.delete` (`sync/index.ts:408-422`) ; jamais capté ni envoyé ; valeurs prises dans le conflit (celles du point). Admis par le garde-fou statique (fichier autorisé). Aucun effet aujourd'hui (MC35-KR-2). [H] Si une méthode non `items.*` passait un jour par ce chemin, elle serait appliquée sans les contrôles de l'état local, sur le seul choix du poste. | [P] Restreindre `realignAsPoint` aux méthodes `items.*` (refus sinon), ou écrire dans le §9.1 point 12 que `'received'` couvre aussi ce réalignement |
| MC35-KR-4 | information (coordination) | **Nom de la source** : la relance et le §9.4 point 5 de `CONTRACTS.md` disent `station` ; le type (`REPLAY_SOURCES = ['point', 'received']`, `types.ts:205`), la session et le §9.1 point 12 disent `'received'`. [V] K a posé `'received'`, seule valeur acceptée (toute autre : `VALIDATION`) : choix juste ; la fiche de K le dit ; M pose la même question (M-15). | Corriger le §9.4 point 5 (`received`) |
| MC35-KR-5 | information (K) | **Règle 2 (dépôt d'un partage `active` seulement) à vérifier avec le dépôt.** Aucun dépôt n'existe : rien ne peut encore être redéposé à tort. [V] M retire déjà hors rejeu la ligne `published` d'un partage devenu non actif (E-M4 : purge reçue → ligne retirée après la tâche différée, pas pendant la synchronisation). [H] Entre le rejeu reçu et la tâche différée (`setImmediate`), la ligne existe encore : un dépôt lancé dans le même cycle doit lire l'état du partage, pas la seule présence de la ligne. | Au dépôt : condition `recording_shares.state = 'active'` lue dans la même transaction ; test « purge reçue puis cycle de dépôt : aucun dépôt » |
| MC35-KR-6 | mineur (K, compte rendu) | **Heure du journal postérieure à son commit** : titre « 2026-10-02T16:43Z — Compte rendu … » dans `8cc77d0`, commit à **16:42:24Z**. Les heures des contrôles cités (mutations 16:31:01Z → 16:31:27Z, `check-overlaps` 16:31:29Z, `verify` 16:32:05Z → 16:42:04Z) sont antérieures au commit qui les consigne. | Heure du titre = heure réelle de rédaction, jamais après le commit |
| (renvoi) | réserve, voir la revue de M (MC35-M-1) | Avec la source posée, une opération reçue est appliquée sans contrôle de l'état de départ (règle du §9.4 point 5) : **E-CROIS**, un arrêt reçu ramène sur B à `stopped` un partage que B a purgé et que le point a purgé (aucun échec, aucun avertissement). Effet combiné de la règle et du fait que K ne rejoue pas les opérations propres du poste ; la correction relève du contrat et de M | Voir MC35-M-1 |

## Mutations

Fichiers mutés : `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/service.ts`, `src/renderer/features/sync/SyncPage.tsx`, restaurés par `git checkout --` après chaque mutation ; `git status --short --untracked-files=no` vide à chaque fois. Tests de K : `integration/sync-source-rejeu`, `unit-web/sync-divergence-recue`, `unit/contrat-k14-rejeu` (garde-fou de la coordination) ; pour K1 et K2, aussi `integration/recordings-shares` et les essais.

| N° | Mutation (garde-fou) | Résultat |
|---|---|---|
| K1 | point : `source: 'point'` → `'received'` (le point ne refait plus les contrôles de l'état) | **détectée** par les tests de K (2) ; aussi par le bout à bout de M (origine en retard acceptée) et E12 |
| K2 | poste : rejeu reçu principal sans source | **détectée** (2 tests de K) ; E12, E12b, E-DIV échouent aussi |
| K3 | poste : rejeu de réalignement sur la révision locale sans source | **non détectée** (sans effet aujourd'hui, MC35-KR-2) |
| K4 | `SyncPage` sans l'avertissement « Écart avec le point » | **non détectée** (MC35-KR-1) |

Résultat : 2 sur 4. Les mutations S1 à S5 de la fiche de K (16:31Z) ne sont pas rejouées à l'identique ; K1 et K2 recoupent S1 à S3.

## Vérité du compte rendu

| Affirmation de la fiche (`8cc77d0`) | Vérification |
|---|---|
| `authority.ts` : source `'point'` ; `service.ts` : rejeux reçus, réalignements et `realignAsPoint` de source `'received'` | [V] Exact (7 appels) ; `realignAsPoint` n'est pas une opération reçue (MC35-KR-3) |
| « le mot « station » de la livraison correspond à `'received'` du contrat » | [V] Exact (MC35-KR-4) |
| Refus reçu « déjà consigné `failed`, compté au bilan … et listé au journal » | [V] Exact (`SyncPage.tsx` à `2dc20dd^`, l. 240 et 281) |
| Tests nouveaux : 2 + 1 | [V] 2 et 1 réussis |
| `contrat-k14-rejeu` réussi | [V] 5 réussis |
| Mutations S1 à S5 : « 5/5 détectées » (16:31:01Z → 16:31:27Z) | Non rejouées à l'identique ; K1, K2 retrouvées détectées. Heures postérieures à `2dc20dd` (16:30:49Z), antérieures à `8cc77d0` : cohérent |
| `check-overlaps` 16:31:29Z ; `verify` 16:32:05Z → 16:42:04Z, exit 0, 2 576 réussis, 34 ignorés, 97 e2e | Heures antérieures au commit qui les consigne ; nombres non rejoués (consigne). Titre de l'entrée à 16:43Z, après le commit (MC35-KR-6) |
| « Reste : règle 2 … en cours, par tranches » | [V] Exact : aucun code de dépôt |

## Verdict : levée sous réserves

**Ce qui est fait.** La règle 1 de la relance est tenue et vérifiée bout à bout, avec un vrai point et deux postes :
- **source posée dans les deux appels** : `'point'` au point, `'received'` sur le poste qui reçoit (valeur du contrat codé) ;
- **E12 de MC34 passe** : un partage accepté au point est maintenant présent sur un poste qui a un réglage local divergent ; de même pour une demande dont la réunion a été supprimée localement ;
- **au point, les contrôles de M s'appliquent toujours** : une origine en retard reste refusée ;
- **refus au rejeu reçu visible** : consigné, compté et annoncé en tête du journal (« Écart avec le point »), avec le message « Divergence » de M ;
- **sécurité** : la source ne se forge pas (schéma strict de l'envoi, valeurs écrites en dur, rejeu réservé au module `sync`) ; la mutation la plus grave (K1) est détectée par les tests de K et de M ;
- aucune régression des tests voisins (324 réussis) ; migrations figées intactes.

**Pourquoi « sous réserves ».**
- **Point 2 non fait** : le dépôt n'existe pas encore. La règle « dépôt d'un partage `active` seulement » reste à tenir et à tester dans le code générique K-14 (MC35-KR-5).
- **MC35-KR-1** (mineur) : l'avertissement n'est gardé par aucun test de la page.
- Informations : MC35-KR-2 à -4. Mineur : MC35-KR-6 (heure du journal).
- **Renvoi MC35-M-1** (réserve, contrat et M) : avec la source posée, la règle « état de départ non recontrôlé » produit une divergence silencieuse quand une opération locale croise une opération reçue (E-CROIS).

Hors de `$SP`, rien n'a été écrit :
- dépôt principal : `git status --short` vide ;
- `node_modules` lié : non modifié par la revue ;
- worktree `rv35-rm` retiré, `prune` fait.

## Suites données par la coordination (2026-10-02)

- K (`2dc20dd`, `8cc77d0`) **intégré** au moment C MC35. **MC35-KR-4** : le contrat est aligné sur le code (`received`, et non `station`), §9.4 point 5 de `docs/CONTRACTS.md` ; réponse à la demande M-15 de M.
- Relance à K (LIV-20261002-1800-K) : MC35-KR-1 (avertissement « Écart avec le point » de `SyncPage` tenu par un test), MC35-KR-6 (heure du journal) ; MC35-KR-2, KR-3 : informations ; **MC35-KR-5** (dépôt d'un partage `active` seulement) avec le code générique K-14.
