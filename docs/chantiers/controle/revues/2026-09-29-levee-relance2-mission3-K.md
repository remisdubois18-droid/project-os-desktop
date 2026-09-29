# Vérification ciblée de levée : relance suivante de la mission 3 du chantier K (LK3-1 à LK3-10, retrait K-12, précisions N-8)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Vérification faite en lecture seule. Sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture de fichier. Seules opérations : `git fetch origin`, puis l'ajout et le retrait de deux worktrees jetables :
- `$SP/lev5-K` : `03da945` avec K fusionné ;
- `$SP/lev5-K-M` : second essai, `03da945` avec K puis M fusionnés.

Les deux sont retirés (`git worktree remove --force`, puis `git worktree prune`) ; `git worktree list` ne les montre plus.

**Têtes vérifiées**
- **Au début (22:2xZ)**
  - Branche `origin/claude/chantier-k-collaboration` : `414ed71`, base commune `09e08ea`.
  - Commits non intégrés :
    - `10d1d31` (16:27:47Z) : 16 fichiers, +881/−95 ;
    - `414ed71` (16:33:46Z) : fiche seule, +8.
  - Assemblage `origin/claude/cool-curie-c6snmd` : `03da945`.
  - Second essai : M à `bc3f627` (17:08:40Z).
- **À la fin (23:07Z, après un nouveau `git fetch`)**
  - K inchangé (`414ed71`), toujours non intégré.
  - M inchangé (`bc3f627`).
  - L'assemblage est passé à `421b544` (22:20:47Z, décisions R-35 à R-37). Ce commit ne touche que 9 fichiers de documentation : aucun fichier sous `src/` ni `tests/`, donc sans effet sur ce qui est vérifié ici.
- **Fusions à blanc** : toutes sans conflit, commits locaux jamais poussés.
  - `lev5-K` : `ff9f9c2`.
  - `lev5-K-M` : `0be3c61`, puis `5a0dc2a` (fusion de M).

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` | dépôt principal | Sortie 0, **« aucun chevauchement trouvé »**. Bloquants nouveaux, bloquants connus, à examiner, informations : 0 chacun. K : `414ed71`, base `09e08ea`, 2 commits non intégrés (`$SP/lev5K-overlaps.log`) |
| Attribution (`git diff --name-only 03da945..414ed71`) | dépôt principal | **Les 16 fichiers sont tous dans « Fichiers attribués » de K** : fiche K, `src/backend/modules/sync/**` (dont les nouveaux `station.ts` et `concordance.ts`), `src/backend/sync-server/**`, `src/core/access/catalog.ts`, `src/core/contracts/api/sync.ts`, `src/core/sync/**`, `src/renderer/features/sync/**`, `tests/integration/access*`, `tests/integration/sync*`, `tests/unit/access*`. Aucun fichier de la coordination (`types.ts`, `format.ts`), ni de M, ni de N. Aucune migration nouvelle ; migrations intégrées inchangées |
| `npx vitest run` sur 28 fichiers : `tests/unit/access*`, `sync*`, `capture-declarations`, `migrations-frozen` ; `tests/integration/access*`, `sync*`, `capture-precablage`, `backup`, `extensions-panel` | `lev5-K` | **28 fichiers réussis ; 238 tests réussis, 1 ignoré** (62,8 s ; `$SP/lev5K-vitest-cible.log`) |
| `npx vitest run` sur 8 fichiers : `sync-relance-lk3`, `sync-review-m3`, `sync`, `sync-replication`, `capture-declarations`, `capture-precablage`, `recordings`, `migrations-frozen` | `lev5-K-M` (K avec la vraie déclaration de M) | 7 fichiers réussis, 1 en échec ; **160 tests réussis, 1 en échec, 1 ignoré** (`$SP/lev5KM-vitest.log`). Le test en échec est E21 de K (`ok:false`, `sent:0`). Relancé seul : réussi. Voir LK4-5 |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev5-K-M` | Sortie 0 pour les deux ; « Frontières d'architecture : conformes » |
| Essais du relecteur `tests/integration/zz-lev5-K.test.ts` (fichier temporaire, jamais versionné, copié dans `$SP/essais-mc5-K.test.ts.txt`, puis retiré) | `lev5-K-M` et `lev5-K` | 17 essais, E1 à E10 :<br>- 16 réussis sur `lev5-K-M` (`$SP/essais-lev5-K-M.jsonl`) ;<br>- E1 et E6 rejoués sur `lev5-K`, sans M (`$SP/essais-lev5-K.jsonl`) ;<br>- E10 (ajouté ensuite) et « messages » réussis sur `lev5-K`.<br>Chaque `expect` fixe le comportement observé |
| Reproduction sous charge de E21 et L20 (tests de K) | `lev5-K`, `lev5-K-M` | **En échec dans 6 exécutions sous charge sur 7** (charge moyenne de la machine : 12 à 14).<br>Diagnostic : code de cause ajouté temporairement au message, puis restauré. Résultat : `Point injoignable : Serveur injoignable. [code=UND_ERR_SOCKET]`.<br>Avec le serveur des tests gardant ses connexions 120 s (réglage du relecteur, `$SP/essais-mc5-K-stabilisation-setup.ts.txt`) : témoin 60/60 à deux reprises sous la même charge. Voir LK4-5 |
| Mutations (`$SP/mutations-lev5-K.py`, `-lk35.py`) : 9 fichiers de tests de K, 60 tests | `lev5-K` | Témoin : 60/60 réussis (avec le réglage ci-dessus).<br>**28 mutations détectées sur 33.** Sur les 5 non détectées, 2 le sont par les essais du relecteur (M11 par E10, M23 par E4).<br>`git status` propre après chaque mutation (`$SP/mutations-lev5-K.json`, `-lk35.json`) |
| `npm run verify` de la coordination (journal fini, non relancé ici) | `$SP/wt-mc5` à `0261250` : `03da945`, plus K `414ed71`, L, M `bc3f627`, N et G | **`exit=0`** (`$SP/mc5-verify.log`) :<br>- frontières conformes ; aucun chevauchement ;<br>- Vitest : **155 fichiers réussis, 1 ignoré ; 1840 tests réussis, 7 ignorés** ;<br>- Playwright : **72 réussis, 1 ignoré** |

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| K-12 (retrait générique des données propres au poste) | **levé**, avec la réserve LK4-1 et le mineur LK4-4 | [V] `station.ts` lit `stationTables` et `stationFileDirs` de **tous** les modules (`stationDataOf`), sans liste codée en dur. Le retrait est appelé dans `openPointWorkspace` et dans `sync.join` ; `prepareJoined` ne vide plus rien lui-même.<br>**E1 avec la vraie déclaration de M (`bc3f627`)** :<br>- point et B : 0 ligne dans les 7 tables d'enregistrement, pas de `files/recordings`, et **aucun octet de l'audio** dans les fichiers (base comprise) ;<br>- A garde tout ;<br>- le texte de la transcription n'apparaît que dans `proposals` (LK4-10).<br>**E1 sans M** (`lev5-K`, déclaration `null`) : audio et transcription copiés au point et sur B. Cette limite est écrite par K ; l'assemblage de la coordination contient M `bc3f627`.<br>**Mutations** : M1 à M5 détectées |
| LK3-7 (`sync_divergences`) | **levé** | [V] Test de K ; E1 : 0 écart au point et sur B ; mutation M3 (déclaration de `sync` ignorée) détectée |
| LK3-1 (réception bornée) | **levé** | [V] Le point borne la réponse à 8 Mio avec au moins une opération. Le poste redemande tant que son numéro avance ; il admet 48 Mio par réponse.<br>- E21 (copie avec message) : 90 envoyées puis 90 reçues ;<br>- E4, borne d'un octet : 30 opérations reçues, une par réponse, et la boucle termine ;<br>- messages exacts (E4) : « injoignable », « pas répondu à temps », « trop volumineuse pour ce poste », jeton masqué.<br>**Mutations** : M7, M8 et M9 détectées ; M23 (message) détectée seulement par E4.<br>Restent LK4-5 (tests instables sous charge) et LK4-6 (aucune borne face à un point défectueux) |
| LK3-2 (heure en avance) | **levé** | [V] **E5** :<br>- une opération à l'heure passe ;<br>- une opération à +10 min est gardée, **sans trace au point** (1 ligne au journal du point, celle de l'opération à l'heure) ; le message donne « en avance de 10 min » ;<br>- horloge corrigée, puis nouvelle modification : **2 envoyées dans l'ordre**, titre final « V2 » sur A.<br>Horloge restée à +7 min : 3 synchronisations, toujours `waiting: 1`, jamais refusée ni perdue.<br>E10 : un lot direct « +10 min puis à l'heure » donne `retry` pour les deux opérations, et rien au point.<br>**Mutations** : M10, M12, M13, M22 et M27 détectées ; M11 détectée seulement par E10 ; M14 non détectée.<br>Reste LK4-7 |
| LK3-3 (concordance) | **levé** | [V] Empreintes SHA-256 des tables `replicatedTables`. E24 de K (export) : réussi. E8 (A ferme et rouvre son espace après l'archive, puis s'inscrit) : `registered`. **Mutations** : M20 et M21 détectées |
| LK3-4 (écritures closes) | **levé** | [V] Test E19 de K : `in-point-state`, non renvoyable. **Mutation** : M19 détectée |
| LK3-5 (tests manquants) | **levé** | [V] **Les 6 mutations de la revue précédente sont détectées par les tests de K** : L4, L5, L8, L11, L20 et K9 |
| LK3-6 (ADR-K4, ADR-K6) | **levé** | [V] Lecture du diff :<br>- ADR-K4 (collisions) et limite C3 de l'ADR-K6 corrigées ;<br>- ancien compte rendu annoté ;<br>- texte conforme à E4 de la revue précédente |
| LK3-8 (`INTERNAL`) | **levé** | [V] **E9** : panne au rejeu de la 2e opération d'un lot de 3.<br>- Premier envoi : réponse 500, `ok:false`, « nouvel essai possible ». Au point, seule la 1re opération est journalisée « appliquée » ; B garde 3 opérations « à envoyer ».<br>- Après la panne : 3 envoyées (la 1re comme doublon appliqué), 3 reçues par A, aucun écart.<br>**Mutations** : M15 détectée ; M16 (500 changé en 400) non détectée, sans effet visible pour le poste |
| LK3-9 (réinscription) | **levé** ; effets de bord LK4-3 et LK4-8 | [V] Tests de K : confirmation exigée, compte du jeton vérifié. **Mutations** : M17 et M18 détectées |
| LK3-10 (ADR-K7) | **levé** | [V] Les transcriptions sont situées dans la base ; il est écrit que les réunions ne sont pas synchronisées en C3 ; les options (a′), (d) et (e) sont ajoutées sans en choisir une. Silence sur les copies faites avant cette version (LK4-11) |
| N-8 (`extensions.panels`, `extensions.panelAction`) | **levé en partie** | [V] Nature et groupe codés et testés (`access-panels.test.ts`) ; mutations M24 à M26 détectées. **Mais la cible ne suit pas l'emplacement : contournement pour l'accueil (LK4-2)** |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LK4-1 | réserve | **Le retrait n'est pas atomique avec la restauration : après un échec ou un arrêt entre les deux, le point sert l'audio.**<br>Mécanisme [V] : `openPointWorkspace` ne retire les données propres au poste que si `espace` n'existe pas. Or le retrait a lieu **après** le renommage de la restauration.<br>**E3a** (arrêt simulé après `backup.restore`) : au redémarrage, le point ouvre l'espace **avec** 1 enregistrement, 1 transcription et `files/recordings`.<br>**E3b** (`rmSync` en échec, `EBUSY` simulé comme un fichier verrouillé sous Windows) :<br>- le premier démarrage échoue ; les lignes sont retirées, mais le fichier audio reste ;<br>- au redémarrage, le point garde l'audio sur son disque ;<br>- **son état (`/v1/snapshot`) contient le fichier audio.**<br>`sync.join` a la même fenêtre (restauration dans `p.directory`, puis retrait).<br>Fréquence d'`EBUSY` sous Windows (antivirus) : [H] | Restaurer dans un dossier de préparation, retirer, puis renommer (le retrait fait partie de la restauration). Ou tenir une marque « retrait à faire », rejouée à chaque démarrage tant qu'elle existe. `rmSync` avec `maxRetries`. Tester un échec entre les deux étapes |
| LK4-2 | réserve | **N-8 : la cible d'accès est le paramètre `projectId`, même pour l'emplacement « accueil ».** Le module, lui, ignore `projectId` quand `placement = 'workspace'` (`service.ts:1674`), et `canReadProject(null)` rend `true`.<br>[V] **E7**, avec un compte en lecture et écriture sur Alpha seulement :<br>- `extensions.panels {workspace}` : refusé ;<br>- `extensions.panels {workspace, projectId: Alpha}` : **permis, 1 panneau de l'accueil** ;<br>- `extensions.run` : refusé ;<br>- `extensions.panelAction {workspace}` : refusé ;<br>- `extensions.panelAction {workspace, projectId: Alpha}` : **permis, exécution de l'extension lancée** (`runs = 1`).<br>C'est contraire à la livraison : « écriture comme `extensions.run` », « lecture de l'espace » pour l'accueil. Les lectures de données faites par l'extension restent contrôlées sous le compte (lecture de `broker.ts`) | Règle de cible qui rend l'espace quand `placement = 'workspace'`, par exemple une règle conditionnelle dans `src/core/access/targets.ts` et le catalogue (fichiers de K). Tester les deux combinaisons ci-dessus |
| LK4-3 | mineur (introduit par la relance) | **Rejoindre une seconde fois le même espace échoue après avoir fermé l'espace ouvert.** `sync.join` appelle `register()` sans confirmation ; le nœud du coffre (clé par identifiant d'espace) est lisible.<br>[V] **E6** : `VALIDATION` « déjà inscrit … Confirmez la réinscription ». L'espace B2 reste pourtant ouvert, sans compte choisi (`sync.status` refusé) ; `syncNow` fonctionne ensuite avec l'ancien nœud. `sync.join` n'a pas de paramètre `confirm`. Aucun écran n'expose `sync.join` aujourd'hui | Dans `sync.join`, inscrire avec `confirm: true` (rejoindre est l'acte explicite). Ou vérifier avant la fermeture de l'espace. Tester |
| LK4-4 | mineur | **Dossiers propres au poste comparés avec la casse.** [V] **E2**, sous Linux : `files/Recordings/…` (casse différente) reste au point et sur B ; `files/recordings/sous/dossier/…` est bien retiré. Un lien symbolique dans `files/` est refusé par la sauvegarde (message « lien ou fichier spécial ») : il ne peut pas atteindre le point par l'archive. Origine réaliste d'un tel dossier : dossier renommé sur un poste Windows ou macOS [H] | Comparer les noms de premier niveau de `files/` sans la casse, comme le fait déjà la sauvegarde pour ses collisions |
| LK4-5 | mineur (tests ; robustesse) | **Les tests E21 et L20 de K sont instables sous charge.** Échec dans 6 exécutions sous charge sur 7, avec « Point injoignable : Serveur injoignable. » ; cause mesurée : `UND_ERR_SOCKET`.<br>Le `fetch` du poste réutilise une connexion que le serveur du point (délai de 5 s) ferme au même moment ; les deux tournent dans le même processus pendant les tests.<br>Avec un délai de 120 s côté serveur : 2 témoins sur 2 réussis sous la même charge, et aucun échec parasite dans les 33 mutations.<br>Aucune perte : les opérations restent « à envoyer ». Mais la synchronisation échoue et `verify` peut échouer sous charge (il est vert chez la coordination) | Renvoyer une fois une requête idempotente (envoi dédoublonné par identifiant, `GET`) sur `UND_ERR_SOCKET` ou `ECONNRESET`. Dans les tests, `keepAliveTimeout` du serveur plus long |
| LK4-6 | mineur | **La boucle de réception n'a plus aucune borne d'itérations** : l'ancienne garde de 1000 a été retirée (`for (;;)`). Elle termine avec un point conforme (E4 : 30 réponses).<br>[V] **E4, point défectueux** (une opération de plus à chaque réponse, `last` toujours devant) : 1501 requêtes et 31 s. La boucle ne s'arrête que parce que le faux point cesse ; 1499 réceptions « non appliquées » sont journalisées | Garde en nombre ou en durée, puis message « réception interrompue, à reprendre » |
| LK4-7 | mineur (traçabilité) | **Opération dont l'heure a été ramenée après correction de l'horloge :**<br>- **« motif gardé au journal » est inexact** : la note « Heure d'origine … » est effacée à l'application (`error = NULL`). E5 : `notes: []` une fois appliquée ; l'heure d'origine est perdue ;<br>- au point, V1 (heure ramenée à l'envoi) est datée **après** V2, saisie ensuite (E5 : `pointAts` 17.355 puis 17.347) | Garder l'heure d'origine (colonne ou journal). Pour ramener l'heure, prendre au plus celle de l'opération locale suivante. Écrire la limite |
| LK4-8 | mineur | **Refus « compte du jeton » après l'appel au point** : la vérification suit `POST /v1/register`, si bien que chaque essai refusé ajoute un nœud orphelin au point. [V] **E6** : 2 nœuds, puis 3, et `FORBIDDEN` | Vérifier avant l'appel (compte du jeton connu par `token_account`), ou faire vérifier le compte par le point avant d'attribuer un nœud |
| LK4-9 | mineur (tests) | **Mutations non détectées par les tests de K** :<br>- M6 : contrôle des clés étrangères du retrait ;<br>- M11 : ordre du lot au point ; détectée par E10 ;<br>- M14 : lots suivants envoyés après une opération gardée ;<br>- M16 : `INTERNAL` rendu 400 ;<br>- M23 : message « trop volumineuse » ; détectée par E4 | Ajouter E10, un test de `transportMessage`, un test du refus pour clé étrangère et un envoi de plus de 200 opérations avec une opération gardée dans le premier lot |
| LK4-10 | information (propriétaire et coordination, R-35) | **Du texte issu de la voix sort par d'autres tables que celles déclarées.** [V] **E1** :<br>- `proposals.source_excerpt` contient la citation de la transcription faite par l'assistant (« — « … » », `providers/service.ts:781`) : présente au point et sur B ;<br>- les 6 événements d'historique des enregistrements (titres, noms de fichiers, auteur de l'accord, destination de l'envoi) sont copiés au point et sur B.<br>C'est conforme à REP-K-12 (« les actions extraites … sont synchronisées normalement »), mais contraire au commentaire de M (« aucune donnée … de texte issu de la voix ne quitte le poste »). Hors du périmètre de K | Décision du propriétaire et de la coordination (suite R-35) : extrait à retirer ou non de la proposition synchronisée |
| LK4-11 | information | - **Le retrait de l'audio n'est effectif qu'avec la déclaration de M** (E1 sans M : tout est copié). La note de l'écran annonce déjà « l'audio … reste sur le poste » : intégrer K et M ensemble, comme dans l'assemblage `0261250` de la coordination.<br>- `actors`, déclarée propre au poste par `core`, est désormais retirée elle aussi (E1 : 1 acteur local seulement).<br>- Un point créé avant cette version garde sa copie : l'ADR-K7 ne dit rien d'une purge.<br>- Le bouton « Réinscrire ce poste… » et le bandeau d'horloge n'ont pas d'e2e (lecture de `SyncPage.tsx` seulement) | Écrire ces trois limites dans la fiche |

## Mutations

Tests de K : 9 fichiers (`sync-relance-lk3`, `sync-review-m3`, `sync` unitaire et d'intégration, `sync-replication`, `sync-review-m2r2`, `sync-point`, `access-panels`, `access-precisions-mission3`), soit 60 tests. Serveur de test réglé à 120 s de délai de connexion (LK4-5) ; témoin 60/60.

| Mutation | Fichier | Résultat |
|---|---|---|
| M1 : tables propres au poste non vidées | `sync/station.ts` | détectée |
| M2 : dossiers propres au poste non retirés | `sync/station.ts` | détectée |
| M3 : déclaration de `sync` ignorée (LK3-7) | `sync/station.ts` | détectée |
| M4 : retrait absent au point | `sync-server/authority.ts` | détectée |
| M5 : retrait absent à `sync.join` | `sync/index.ts` | détectée |
| M6 : contrôle des clés étrangères retiré | `sync/station.ts` | **non détectée** |
| M7 : `pull` non borné en octets | `authority.ts` | détectée |
| M8 : opération plus grande que la borne jamais rendue | `authority.ts` | détectée |
| M9 : une seule réponse de `pull` au poste | `sync/service.ts` | détectée |
| M10 : heure en avance appliquée (pas de `retry`) | `authority.ts` | détectée |
| M11 : ordre du lot non gardé au point | `authority.ts` | **non détectée** par K ; détectée par E10 |
| M12 : heure non ramenée après correction de l'horloge | `sync/service.ts` | détectée |
| M13 : `retry` traité comme un refus au poste | `sync/service.ts` | détectée |
| M14 : lots suivants envoyés après une opération gardée | `sync/service.ts` | **non détectée** |
| M15 : `INTERNAL` journalisé comme refus | `authority.ts` | détectée |
| M16 : `INTERNAL` rendu 400 | `sync-server/server.ts` | **non détectée** (sans effet visible pour le poste) |
| M17 : réinscription sans confirmation | `sync/service.ts` | détectée |
| M18 : compte du jeton non vérifié | `sync/service.ts` | détectée |
| M19 : écritures « non inscrit » non closes | `sync/service.ts` | détectée |
| M20 : concordance toujours admise | `sync/service.ts` | détectée |
| M21 : concordance étendue à `events` | `sync/concordance.ts` | détectée |
| M22 : décalage d'horloge jamais présenté | `sync/service.ts` | détectée |
| M23 : message « trop volumineuse » remplacé par « injoignable » | `sync/service.ts` | **non détectée** par K ; détectée par E4 |
| M24 : `extensions.panels` en écriture | `core/access/catalog.ts` | détectée |
| M25 : `extensions.panelAction` en portée espace | `catalog.ts` | détectée |
| M26 : `extensions.panels` en portée espace | `catalog.ts` | détectée |
| M27 : heure du point fausse | `authority.ts` | détectée |
| L4 : nœud d'un autre compte accepté | `authority.ts` | détectée |
| L5 : `hlc` d'un autre nœud accepté | `authority.ts` | détectée |
| L8 : écarts non enregistrés à la réception | `sync/service.ts` | détectée |
| L11 : réception hors de la transaction du rejeu | `sync/service.ts` | détectée |
| L20 : lot non borné en nombre | `sync/service.ts` | détectée |
| K9 : inscription d'un compte désactivé | `authority.ts` | détectée |

**Bilan : 28 mutations détectées sur 33 par les tests de K** ; 30 sur 33 en ajoutant les essais du relecteur. Les 8 mutations « à la main » annoncées par K (M4, M5, M7, M9, M15, M18, M19, M20) sont toutes détectées.

## Vérité du compte rendu

**Exact [V]**
- Fichiers : 16 fichiers dans `10d1d31` et 1 dans `414ed71`, tous attribués à K.
- Contrats modifiés : seulement ceux de K (`protocol.ts`, `api/sync.ts`, `journal.ts`) ; aucune migration.
- Horodatages : livraison tirée à 16:10:58Z ; fiche « 16:11Z reçu » ; commits à 16:27:47Z et 16:33:46Z.
- Tests annoncés présents : 12 dans `sync-relance-lk3`, 1 dans `access-panels`, L4 et L5 dans `sync-review-m3`. L4, L5, L8, L11, L20 et K9 sont détectés.
- Mutations « à la main » annoncées : les 8 sont détectées.
- Effets annoncés : LK3-1 à LK3-4, LK3-7 et LK3-8 constatés par E1, E4, E5, E8 et E9.
- « Essai d'intégration avec les vraies déclarations de M » : confirmé par E1 (M `bc3f627`).
- Limites écrites : déclaration de M nécessaire ; erreur interne persistante bloquante ; Windows non vérifié.

**Non revérifié [H]**
- « vitest 1821 réussis, 7 ignorés (156 fichiers) ; Playwright 71 », sur la branche seule.
  - 156 fichiers : cohérent (154 + 2).
  - Tests : le compte des `it(` donne 1806 + 13 = 1819 ; écart de 2 non expliqué, peut-être des tests paramétrés.
- L'assemblage de la coordination est vert : 1840 tests, 72 e2e.

**Inexact ou incomplet**
- « Heure ramenée, **motif gardé au journal** » : la note est effacée à l'application (LK4-7).
- N-8, « portée du projet du panneau ou de l'espace » : non tenu pour l'accueil quand `projectId` est fourni (LK4-2).
- K-12, « rien au point, rien sur le poste qui rejoint » : vrai sur le chemin normal, faux après un échec ou un arrêt entre la restauration et le retrait (LK4-1).
- LK3-9 : deux effets de bord non écrits, le nœud orphelin (LK4-8) et l'échec d'un second `sync.join` (LK4-3).
- Liste des fichiers modifiés : non donnée en entier. `server.ts`, `catalog.ts`, `SyncPage.tsx`, `sync-review-m3.test.ts` et `access-precisions-mission3.test.ts` ne sont pas nommés (consigne de restitution de `CLAUDE.md`).
- Tests « réussis » E21 et L20 : instables sous charge (LK4-5).

## Verdict : levée sous réserves

LK3-1 à LK3-10 sont levés. Le retrait générique K-12 fonctionne avec la vraie déclaration de M : aucune ligne ni aucun octet d'audio au point ni sur le poste qui rejoint. Aucun chevauchement, aucun fichier hors attribution, et `verify` de l'assemblage `exit=0`.

Deux réserves nouvelles sont à corriger à la prochaine relance :
- **LK4-1** : retrait non atomique avec la restauration ; après un échec ou un arrêt, le point sert l'audio.
- **LK4-2** : cible d'accès N-8 contournable pour l'accueil.

LK4-3 à LK4-9 sont des mineurs ; LK4-10 et LK4-11 sont des informations. Pour que le retrait de l'audio soit effectif, intégrer K avec M.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance de K (`414ed71`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec M (`bc3f627`), N (`de386b2`), L (`f070d49`) et G (`5119883`) : K et M intégrés **ensemble**
  (LK4-11 : le retrait de l'audio n'est effectif qu'avec la déclaration de M) ; `npm run verify` sur l’assemblage final (cinq branches, libellés du journal, version 0.7.0) : vitest 1 840 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 72 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Aucune migration nouvelle.
- **Réserves pour la relance suivante** : **LK4-1** (retrait des données propres au poste atomique avec la
  restauration, au point et dans `sync.join` : restauration dans un dossier de préparation puis renommage, ou marque
  « retrait à faire » rejouée ; `rmSync` avec reprises ; test d'un échec entre les deux) ; **LK4-2** (cible d'accès de
  `extensions.panels` et `extensions.panelAction` : l'espace quand `placement = 'workspace'`, quel que soit
  `projectId` ; tests des deux combinaisons du relecteur). Mineurs : LK4-3 (`sync.join` inscrit avec confirmation),
  LK4-4 (dossiers comparés sans la casse), LK4-5 (reprise unique d'une requête idempotente sur `UND_ERR_SOCKET` ou
  `ECONNRESET` ; délai du serveur de test), LK4-6 (borne de la boucle de réception), LK4-7 (heure d'origine gardée),
  LK4-8 (compte du jeton vérifié avant l'appel au point), LK4-9 (tests des mutations M6, M11, M14, M16, M23) ; LK4-11
  (limites écrites dans la fiche).
- **Décision R-35 du propriétaire** (REP-20260929-2215-R-35, après cette vérification) : le partage de l'audio et des
  transcriptions entre postes est **un choix de l'utilisateur**, **non partagé par défaut** (le retrait K-12 devient la
  valeur par défaut). Fonction `UC42.partage-enregistrements` (K responsable, M consulté) : **ADR commune d'abord**,
  aucun code avant sa revue. **LK4-10** y est rattaché : l'extrait de transcription cité dans `proposals.source_excerpt`
  et les événements d'historique des enregistrements sortent aujourd'hui du poste ; l'ADR dit ce qu'ils deviennent
  quand rien n'est partagé (proposition de la coordination à examiner : extrait non synchronisé ou remplacé par une
  mention, événements d'enregistrement propres au poste). Sans effet pour un utilisateur aujourd'hui : aucun écran ne
  permet de rejoindre un espace et le point n'a pas d'entrée empaquetée.
