# Revue du moment C : mission 3 du chantier K (points 1 à 3, tranche 1, point 5)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Revue faite en lecture seule sur le dépôt principal. Aucun commit, aucun push, aucun checkout n'y a été fait. Seules deux opérations y ont touché : `git fetch --all --prune`, puis l'ajout et le retrait du worktree jetable `$SP/rev-K`. Ce worktree est retiré (`git worktree remove --force`, `git worktree prune` ; `git worktree list` ne le montre plus).

**Têtes vérifiées**
- Au début :
  - branche `origin/claude/chantier-k-collaboration` : `1c1948c` ;
  - assemblage de référence : `f18a215`, base du worktree ;
  - base commune : `6d7cbc0` ;
  - `git log f18a215..origin/claude/chantier-k-collaboration` : 9 commits non intégrés ;
  - `git diff --stat f18a215...` : 32 fichiers, +2751 / −78.
- À la fin, après un nouveau `git fetch` :
  - branche K : toujours `1c1948c`, inchangée ;
  - assemblage `origin/claude/cool-curie-c6snmd` : `28b9a00`. Il n'a avancé que d'un commit de documentation depuis `f18a215` (une ligne dans `revue-2026-09-29-moment-A-missions3.md`).

**Fusions à blanc**
- Worktree à `f18a215`, puis `git merge --no-edit origin/claude/chantier-k-collaboration` : fusion sans conflit (commit local `5622246`, jamais poussé). `node_modules` est relié à `$SP/wt-ec25/node_modules`.
- Assemblage courant : `git merge-tree --write-tree origin/claude/cool-curie-c6snmd origin/claude/chantier-k-collaboration` sort avec le code 0, sans conflit (arbre `aa7e1f2`).
- Assemblage des cinq branches par la coordination (`$SP/wt-mc`, tête `af58459`, K fusionnée en dernier) : résultat dans le tableau suivant, à partir du journal `$SP/verify-mc-1215.log`.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` | dépôt principal, après `git fetch` (assemblage `28b9a00`) | Sortie 0 : **« aucun chevauchement trouvé »**. Bloquants nouveaux : 0 ; bloquants connus : 0 ; à examiner : 0 ; informations : 0. K : 9 commits non intégrés (`$SP/overlaps-mc2-K.log`) |
| Contrôle des attributions (lecture de `git diff --name-only`) | branche K | **Les 32 fichiers sont tous dans « Fichiers attribués » de la fiche K** (contrats `api/access.ts` et `api/sync.ts`, `src/core/access/**`, `src/core/sync/**`, `src/backend/modules/access/**` et `src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/renderer/features/access|sync/**`, `tests/*/access*` et `tests/*/sync*`, fiche). Aucun fichier de la coordination n'est modifié : `dispatcher.ts`, `src/backend/workspace/**`, `src/core/contracts/capture.ts`, `modules/types.ts`, `registry.ts` |
| `npm run typecheck` | worktree fusionné | Sortie 0 |
| `npm run lint:boundaries` | worktree fusionné | Sortie 0, « Frontières d'architecture : conformes » |
| `npx vitest run` sur 24 fichiers : `tests/unit/access*`, `sync*`, `capture-declarations`, `migrations-frozen` ; `tests/integration/access*`, `sync*`, `capture-precablage`, `backup` | worktree fusionné | **24 fichiers réussis, 196 tests réussis, 1 ignoré** (15 s ; `$SP/rev-K-vitest-cible.log`). Migrations figées : vert ; `sync.0001_point` inchangée, `sync.0002_journal` nouvelle |
| `npx vitest run tests/integration/zz-revue-mc2-K.test.ts` (essais du relecteur, fichier temporaire, jamais versionné) | worktree fusionné | **11 tests réussis**. Chaque `expect` fixe le comportement observé, pas le comportement souhaité. Sorties dans `$SP/essais-mc2-K.out` ; fichier copié dans `$SP/essais-mc2-K.test.ts.txt` puis retiré du worktree |
| Mutations (`$SP/mutations-mc2-K.py`, 20 fichiers de tests de K, 122 tests ; témoin sans mutation : 122 réussis) | worktree fusionné | **15 détectées sur 27**, plus 1 mutation témoin (K26) restée verte comme attendu. `git status` propre après chaque mutation (`$SP/mutations-mc2-K.json`, `-b.json`) |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/sync.spec.ts tests/e2e/access-consequences.spec.ts` | worktree fusionné | Build : sortie 0. **2 réussis** (`$SP/rev-K-e2e.log`) |
| `npm run verify` sur l'assemblage des cinq branches (journal de la coordination, non relancé ici) | `$SP/wt-mc`, `af58459` | **`exit=1`**. Vérifications et vitest verts : frontières conformes ; contrôle statique sans bloquant ; vitest **150 fichiers réussis, 1 ignoré ; 1751 tests réussis, 7 ignorés**. Playwright : **69 réussis, 1 échoué, 1 ignoré**. Échec : `tests/e2e/meetings.spec.ts:17` (« réunion manuelle… ») à la ligne 53 : le texte « aucun enregistrement audio ni transcription » est attendu, alors que le panneau d'enregistrement de M affiche « Aucun accord d'enregistrement en vigueur… ». [H] **Échec sans lien avec K** : K ne touche ni `meetings` ni `recordings` (32 fichiers relus) |

## Tableau des constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| M3-K-1 | réserve | **Références lisibles divergentes en silence lors de créations concurrentes.** [V] Essai E4 : A et B créent chacun une action hors ligne dans Alpha, puis synchronisent. Toutes les opérations sont appliquées : aucun refus, journal vide, aucun échec reçu. Références (objet de A / objet de B) : A = `A-1/A-2`, point = `A-1/A-2`, **B = `A-2/A-1`**. Cause : `nextRef()` (`core/items.ts:127`) prend le compteur local au rejeu ; aucune collision `UNIQUE (project_id, ref)` n'est possible. La limite écrite par K (« créations concurrentes (références, codes) : refusées par le rejeu (unicité), présentées ») est **fausse pour les références**. Le critère du moment A (§3, point 3 : « refusées, conservées, présentées ») et le garde-fou « divergence visible » ne sont pas tenus. La « numérotation définitive par l'autorité » (même point 3) n'est pas implémentée | Écrire la limite exacte dans la fiche. En C3, au minimum détecter et présenter : le point rend la référence qu'il attribue, le poste la compare et présente l'écart. ADR-K4 (plages réservées ou référence provisoire) en C4. Ajouter un test |
| M3-K-2 | réserve | **Rejeu et journal de l'autorité non atomiques.** `authority.ts:159-173` : `port.replay(...)` valide ses transactions, puis `INSERT INTO sync_authority_log` s'exécute à part. [V] Essai E8, panne simulée entre les deux : le point **a l'objet**. Le poste reçoit « Erreur du point. », puis au renvoi un refus `CONFLICT` (« Cette valeur est déjà utilisée. »), présenté comme « refusée par le point ». A ne reçoit jamais l'objet. Divergence durable, et l'idempotence annoncée (P31-10) est incomplète dans ce cas. Même fenêtre côté poste entre le rejeu et `sync_received` : [H], non essayée | Écrire la ligne du journal de l'autorité dans la transaction du rejeu (crochet `onTransaction` du point pour `replayed`). Ou bien, au renvoi, reconnaître une opération dont les identifiants créés existent déjà. Écrire la limite en attendant ; ajouter un test de panne |
| M3-K-3 | réserve (sécurité) | **Un compte désactivé garde la lecture au point.** [V] Essai E1 : Lou est désactivé et sa désactivation est synchronisée. Avec le jeton de Lou, non révoqué : `GET /v1/ops` rend 200 (opérations lisibles) et `GET /v1/snapshot` rend 200 (archive complète, 25 895 octets) ; seul `POST /v1/register` rend 403. `accountOfToken` ne regarde que la révocation, et `pull` et `snapshot` ne vérifient pas `active`. La désactivation ne révoque pas le jeton, et seul le jeton d'amorçage peut révoquer. Limite non écrite | Vérifier `access_accounts.active` (espace du point) sur toutes les routes de compte. Révoquer à la désactivation, ou écrire la limite. Tester |
| M3-K-4 | réserve | **Nom d'auteur non vérifié par le point.** [V] Essai E2 : Lou envoie avec son jeton une opération `accountId` = Lou, `accountName` = « Camille (administratrice) ». Elle est appliquée. L'historique affiche **`actorName` « Camille (administratrice) »** avec l'identifiant de Lou, sur le point et sur A après réception. `push` ne compare que `accountId` (`authority.ts:154`). Cela contredit « historique au nom de l'auteur » | Le point impose le nom du compte du jeton, lu dans `access_accounts`. Mutation témoin K26 (`accountName: account.accountName`) : les 122 tests restent verts. Ajouter un test |
| M3-K-5 | réserve | **Coffre illisible : réinscription guidée inaccessible depuis l'écran, et réservée à l'administration.** [V] Essai E5 : après changement du trousseau, `sync.status` est rejetée `INTERNAL`, parce que `status()` lit le jeton sans le protéger (`service.ts:185`). `SyncPage` n'affiche plus que la bannière d'erreur : tout est sous `{s && …}`, y compris la saisie du jeton et « Inscrire ce poste ». [V] par lecture du code, non exécuté en e2e. Le libellé `unreadable` est donc inaccessible à l'écran. Par l'API (ressaisie du jeton, puis `sync.register`), la réinscription fonctionne (E7). [V] Essai E12 : **`sync.register` par Lou est refusée `FORBIDDEN`** (précision « administration »), alors que `sync.join`, toujours permise, inscrit le poste en interne. Un membre ne peut donc pas se réinscrire (ADR-K6 (b)) | Rendre l'état « illisible » sans rejet dans `status()` (et `test()`). Aligner la précision de `sync.register` : permise au titulaire du jeton, motif écrit. Tester l'écran |
| M3-K-6 | réserve | **Des écritures en mode équipe ne sont ni synchronisées ni présentées quand le poste n'est pas inscrit.** [V] E6 : l'objet « Pendant la panne » (coffre illisible) n'est jamais journalisé, jamais sur le point, et absent du journal après la réinscription. [V] E19 : le poste d'origine écrit entre l'archive d'état initial et son inscription. L'inscription est acceptée (le point est à 0) mais l'objet n'atteint jamais le point ; la modification suivante est refusée `NOT_FOUND` (« Élément introuvable. »), sans que la création soit présentée. La fiche écrit « nouvelle écriture non journalisée », sans la conséquence. Cela contredit « jamais perdues, présentées » | En mode équipe avec un point configuré, journaliser « locale : poste non inscrit ». À l'inscription du poste d'origine, vérifier la concordance avec l'état du point (par exemple dernier événement ou empreinte), sinon refuser et présenter |
| M3-K-7 | mineur | **Opérations de l'ancien nœud : aucun renvoi explicite.** [V] E7 : après réinscription, l'opération en attente passe « locale, `old-node` », présentée, mais sans aucune action de renvoi. L'ADR-K6 disait « présentées pour renvoi explicite ». Chemin non testé par K : mutation K14 non détectée | Action de renvoi explicite, ou limite écrite. Ajouter un test |
| M3-K-8 | réserve | **Tests insuffisants sur les gardes du point et sur des comportements annoncés : 12 mutations sur 27 non détectées.** K5 (nœud), **K8 (jeton de compte admis à émettre des jetons)**, K9 et K10 (compte désactivé : inscription, émission), K12 (filtre du compte du jeton), K13 et K14 (inscription d'un espace décalé, ancien nœud), **K15 et K16 (heure d'origine au rejeu, pourtant annoncée)**, **K19 et K20 (opérations refusées distribuées ou journalisées « appliquées »)**, K24 (P36-2, évaluation sur l'objet visé). Le code est correct aujourd'hui (par lecture pour K8 à K10), mais sans protection de non-régression | Tests ciblés pour chacune ; au minimum K8, K19, K15 et K16 |
| M3-K-12 | réserve (R-31, limite non écrite) | **L'état initial et `sync.join` copient l'archive complète au point et sur chaque poste qui rejoint.** Elle comprend les fichiers gérés, dont `files/recordings/…` : seul le dossier des sauvegardes automatiques est exclu (`isExcludedFromBackup`, `core/backup/format.ts:122`). [V] par lecture du code. `recordings` et `meetings` ne sont pas déclarés. [H] Conséquence non exécutée : une conservation appliquée sur un poste (R-31) ne s'applique ni au point ni aux autres postes | Écrire la limite et la présenter. Question à la coordination : exclure l'audio et les transcriptions de l'état initial, ou propager la conservation. La décision reste à la coordination et au propriétaire |
| M3-K-9 | mineur | **Aucun écran pour rejoindre, émettre ou révoquer un jeton.** Aucun appel `sync.join`, `issueAccountToken` ou `revokeAccountToken` dans `src/renderer` ([V] grep) ; le compte rendu ne dit pas que ces fonctions ne sont accessibles que par l'API. Le message de `sync.register` renvoie à un bouton « Rejoindre » qui n'existe pas (`service.ts:501`). De plus, `sync.join` ferme l'espace ouvert avant `backup.restore`, qui peut échouer si le dossier existe ([V] lecture) | Écrire « par l'API et les tests seulement » ou ajouter l'écran ; corriger le message ; restaurer avant de fermer |
| M3-K-10 | mineur | **Textes périmés.** `ACCESS_NOTICES` affiche « les objets qu'elle écrit ne sont pas contrôlés un par un (… EC-44) », alors que la tranche 1 installe la décision objet par objet (les imports passent déjà par `runServiceOperation`). `sync.test` répond « Aucune donnée n'est synchronisée dans cette version » (`service.ts:294`). `LIMIT_NOTICE` dit « l'autorité viendra du point (lot C3) » | Mettre à jour ces trois textes |
| M3-K-11 | mineur | **Nœud non lié au compte ; `hlc` et `at` non contrôlés par le point.** [V] E3 : un envoi sous un nœud jamais attribué (`noeud-invente`) est appliqué. La liste `nodes` du fichier des jetons est écrite mais jamais lue. `hlc` n'est pas vérifié (valeur « illisible » acceptée). E16 : `at` = 2001 est accepté, l'événement est daté 2001 sur le point | Vérifier que `req.node` appartient aux nœuds du compte ; borner `at` (pas dans le futur). Sinon, écrire la limite |
| M3-K-15 | mineur (restitution) | **Comptes rendus incomplets et proposition hors protocole.** Les comptes rendus de la tranche 1 et des points 1 à 3 ne listent pas les fichiers modifiés (`CLAUDE.md`, « Restitution »). LP36-4 est proposée dans le compte rendu, pas dans une demande ou question formelle (P-10) | Ajouter la liste des fichiers ; porter LP36-4 dans « Demandes au coordinateur » |
| M3-K-17 | mineur [H] | **Lots de taille fixe.** 500 opérations et 8 Mio par envoi, 500 opérations et 16 Mio en réception, sans découpage adaptatif. Un envoi refusé en 413 bloquerait toute la file sans la présenter comme refusée. Non exécuté | Découper l'envoi et présenter l'opération trop grosse |
| M3-K-13 | information | Chaque poste reçoit tout l'espace (`pull` et `snapshot` non filtrés par les droits). C'est conforme à `COLLABORATION.md` §3 (« copie complète »), mais à rappeler dans les limites affichées | — |
| M3-K-14 | information | Méthodes toujours permises : **30**, égal au plafond du test (`tests/unit/access.test.ts:85`). Toute nouvelle méthode toujours permise fera échouer ce test. Les motifs des 4 nouvelles (`sync.node`, `join`, `syncNow`, `journal`) sont écrits. Ils sont recevables, sous réserve de M3-K-3 pour `syncNow` | — |
| M3-K-16 | information | Points vérifiés conformes. **Défense du point** (E10) : `access.disableTeam` (declared), `workspace.close` et `backup.restore` (station), `meetings.schedule` (undeclared) sont refusés, « non rejouable ». Opération d'un autre compte refusée (test de K, mutation K1 détectée). Révocation effective (K6 détectée). **Jetons** : fichier du point en mode 600, empreintes seules, aucun jeton en clair dans le dossier du point (E13), ni dans les bases (test de K). **Rejeu sous le compte auteur** : garde, trace et filtre décident pour le compte auteur ; auteur inconnu refusé (K11, K28 détectées). **Mode individuel** inchangé : aucun `sync_ops`, `sync.node` = `individual` (E17). **Retour au mode individuel sans point joignable** : possible après `sync.forget` (E18) ; aucune dépendance obligatoire à un serveur. **Modification concurrente** d'un même objet : refus présenté sur B et opération reçue non applicable présentée (E14 ; non testé par K). **Réentrance** de `syncNow` : aucun doublon (E20). **D-08** : aucune proposition d'IA appliquée par le rejeu (méthodes des assistants `external` ou non déclarées, donc non rejouables) | — |
| M3-K-18 | information | Échec e2e de la coordination (`meetings.spec.ts:17`) sans lien avec K ([H], voir le tableau des commandes). Au registre, `UC42.replication-c3` et `UC36.ecritures-services` sont encore à l'état « prévu », alors que le code existe sur la branche : état à mettre à jour à l'intégration | Suivi par la coordination |

## Mutations

| Mutation | Fichier | Résultat |
|---|---|---|
| K1 compte du jeton non vérifié (point) | `sync-server/authority.ts` | détectée |
| K2 doublon non détecté (point) | `sync-server/authority.ts` | détectée |
| K3 rejeu journalisé (poste) | `modules/sync/service.ts` | détectée |
| K4 plusieurs transactions envoyées (`transactions < 1`) | `core/sync/journal.ts` | détectée |
| K5 nœud de l'opération non comparé | `authority.ts` | **non détectée** |
| K6 jeton révoqué accepté | `authority.ts` | détectée |
| K7 jeton d'amorçage admis sur les routes de compte | `sync-server/server.ts` | détectée |
| K8 jeton de compte admis à émettre des jetons | `server.ts` | **non détectée** |
| K9 inscription d'un compte désactivé | `authority.ts` | **non détectée** |
| K10 jeton émis pour un compte désactivé | `authority.ts` | **non détectée** |
| K11 rejeu décidé pour le compte du poste | `modules/access/service.ts` | détectée |
| K12 envoi des opérations d'un autre compte (filtre `mine` retiré) | `sync/service.ts` | **non détectée** |
| K13 inscription d'un espace décalé du point | `sync/service.ts` | **non détectée** |
| K14 réinscription : file de l'ancien nœud gardée « à envoyer » | `sync/service.ts` | **non détectée** |
| K15 heure d'origine non transmise au rejeu (poste) | `sync/service.ts` | **non détectée** |
| K16 heure d'origine non transmise au rejeu (point) | `authority.ts` | **non détectée** |
| K17 journal avant l'inscription | `sync/service.ts` | détectée |
| K18 retour au mode individuel d'un poste inscrit | `modules/access/index.ts` | détectée |
| K19 opérations refusées distribuées par le point | `authority.ts` | **non détectée** |
| K20 opération refusée journalisée « appliquée » au point | `authority.ts` | **non détectée** |
| K21 coffre illisible vu comme inscrit | `sync/service.ts` | détectée |
| K22 opération restée ouverte non interrompue | `sync/service.ts` | détectée |
| K23 écriture de service sans compte permise | `core/access/service-writes.ts` | détectée |
| K24 proposition : objet visé ignoré (P36-2) | `core/access/targets.ts` | **non détectée** |
| K25 `sync.journal` non toujours permise | `core/access/catalog.ts` | détectée |
| K27 décision des écritures de service non installée | `modules/access/index.ts` | détectée |
| K28 compte auteur inconnu : repli sur le compte du poste | `modules/access/service.ts` | détectée |
| K26 (témoin, non compté) : nom d'auteur imposé par le point | `authority.ts` | vert, comme attendu : la correction de M3-K-4 ne casse aucun test |

**Bilan : 15 mutations détectées sur 27.**

## Vérité du compte rendu

**Exact [V]**
- **Tests annoncés.**
  - `sync-replication.test.ts` compte 4 tests et `access-service-writes.test.ts` en compte 3, comme annoncé.
  - « 144 fichiers » : 139 fichiers `.test.ts` à `6d7cbc0`, plus 5 ajoutés. « 143 fichiers » pour la tranche 1 : cohérent.
- **Mutations annoncées.** Les quatre des points 1 à 3 sont rejouées et détectées :
  - rejeu journalisé (K3) ;
  - doublon (K2) ;
  - compte du jeton (K1) ;
  - plusieurs transactions (K4).

  Pour la tranche 1, deux sont rejouées et détectées :
  - compte du poste au lieu du compte auteur (K11) ;
  - décision non installée (K27).

  « Ancienne cible de `proposals.accept` » n'a pas été rejouée à l'identique. Ma variante K24 n'est pas détectée.
- **Fichiers annoncés.** `authority.ts`, `protocol.ts`, `journal.ts` et la migration `sync.0002_journal` existent ; `sync.0001_point` est inchangée.
- **Aucune dépendance nouvelle** : `package.json` est absent du diff.
- **Méthodes toujours permises** : 30, plafond 30.
- **Horodatages** : ceux du journal de la fiche concordent avec les commits :
  - `d796b4f` 09:00:49 ;
  - fusion `95282f7` de `2f919e8` à 09:16:03 ;
  - `af7a929` 09:23:18 ;
  - fusion `5464be3` de `6d7cbc0` à 11:20:23 ;
  - `51d3031` 11:32:20 ;
  - `8c26e26` 11:56:20.

  « Fusion de `adc8c5c` » est une avance rapide (parent de `d796b4f`), sans commit de fusion : c'est exact.
- **e2e annoncés** : les parcours `sync.spec.ts` et `access-consequences.spec.ts` réussissent (rejoués).
- **Contrats de la coordination** : non modifiés.

**Non revérifié**
- Les totaux « vitest 1650 réussis / Playwright 67 » sur la branche seule : `verify` complet non lancé, par consigne. L'assemblage des cinq branches de la coordination donne vitest 1751 réussis et e2e 69 réussis, 1 échec étranger à K.

**Inexact ou incomplet**
- **Références (M3-K-1).** La limite « créations concurrentes (références, codes) : refusées par le rejeu (unicité), présentées » est fausse pour les références : elles divergent en silence (E4). Pour les codes de projet (`UNIQUE`), rien n'a été essayé.
- **Idempotence (M3-K-2).** Annoncée sans réserve, elle est incomplète en cas de panne entre le rejeu et le journal (E8).
- **Historique au nom de l'auteur (M3-K-4).** Le nom est falsifiable (E2).
- **Coffre illisible (M3-K-5).** « Réinscription = nouveau nœud » fonctionne par l'API, mais l'écran est inaccessible dans cet état et un membre est refusé.
- **Nouvelle écriture non journalisée (M3-K-6).** C'est écrit, mais pas sa conséquence : écriture jamais synchronisée ni présentée ; même cas pour le poste d'origine avant son inscription (E19).
- **Heure d'origine.** Transmise dans le code, mais non testée (K15, K16).
- **Écran.** L'absence d'écran pour rejoindre et pour les jetons n'est pas dite (M3-K-9).
- **Restitution.** La liste des fichiers modifiés manque (M3-K-15).
- **UC-42 « testé sur serveur simulé ».** Cet état est justifié par les tests d'intégration (serveur HTTP réel sur 127.0.0.1, point en processus séparé), et « vérifié » n'est jamais revendiqué : correct.

## Verdict : intégrable sous réserves

Rien n'empêche l'intégration :
- aucun chevauchement, sur le contrôle automatique comme sur les attributions ;
- fusion sans conflit ;
- typage, frontières, tests ciblés et deux parcours e2e verts ;
- aucun contrat de la coordination modifié ;
- mode individuel inchangé, et aucune dépendance obligatoire à un serveur ;
- le point refuse les méthodes non rejouables, les comptes différents du jeton et les jetons révoqués.

La réplication C3 n'est d'ailleurs pas accessible aux utilisateurs par l'écran (ni rejoindre ni émettre de jetons) et le point n'a pas d'entrée empaquetée.

Réserves à corriger dans la relance suivante : M3-K-1 à M3-K-6, M3-K-8 et M3-K-12. [P] À l'intégration, la coordination consigne dès maintenant la limite exacte de M3-K-1 (références divergentes, non refusées), pour que le statut d'UC-42 ne s'appuie pas sur une limite inexacte.

## Suites données par la coordination (2026-09-29)

- **Intégration** : mission 3 de K jusqu'à `1c1948c` fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie
  cette revue, avec L, M et G revus au même moment C, après `npm run verify` complet sur cet assemblage (sans N) :
  vitest 1 713 tests réussis, 7 ignorés ; e2e 68 réussis, 1 ignoré ; sortie 0. Migration `sync.0002_journal` figée.
- **M3-K-1** : limite exacte consignée dès maintenant par la coordination (`STATUS.md` UC-42, `ECARTS.md`) : des
  créations faites en parallèle hors ligne peuvent recevoir des **références lisibles différentes** sur deux postes,
  **sans refus ni présentation** ; correction à la relance.
- **M3-K-12 (R-31)** : point ouvert consigné (`ECARTS.md`, EC-52) : l'état initial du point et `sync.join` copient
  l'archive complète, audio et transcriptions compris ; la conservation appliquée sur un poste ne s'étend ni au point
  ni aux autres postes. La réplication C3 n'est accessible par aucun écran et le point n'a pas d'entrée empaquetée :
  aucun utilisateur n'est exposé aujourd'hui. Demande à K (avec M consulté) : ADR « audio, transcriptions et
  conservation en mode équipe » ; en attendant, limite écrite et présentée. Aucune décision prise à la place du
  propriétaire.
- **Relance de la mission 3** : M3-K-1 à M3-K-6 et M3-K-8 (réserves, dont M3-K-3 et M3-K-4 de sécurité : compte
  désactivé refusé sur toutes les routes du point ; nom d'auteur imposé par le point), M3-K-7, M3-K-9 à M3-K-11,
  M3-K-15, M3-K-17 (mineurs).
- **Précisions d'accès** : M est intégré : `recordings.setAutoRetention` (M-6 (1)) et méthodes de capture (M-7 (2))
  à coder ; `extensions.panels`, `extensions.panelAction` (N-8) après l'intégration de N.
- **LP36-4** (auteur des événements d'une écriture de service) : reçue ; traitée par la coordination dans une tranche
  ultérieure (contrat `runServiceOperation`), rien à faire par K.
- **M3-K-18** : registre mis à jour (`UC42.replication-c3`, `UC36.ecritures-services` : intégré).
