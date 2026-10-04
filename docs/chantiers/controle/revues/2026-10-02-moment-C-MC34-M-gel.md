# Vérification ciblée de levée : chantier M, migrations avant le gel (LIV-20261002-1530-M)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-02**, environ 15:50Z à 16:10Z.

**Objet** : dire si `recordings.0005_old_excerpts` et `recordings.0006_shares` peuvent être **figées définitivement** à l'intégration de M (listes `INTEGRATED`, `INTEGRATED_READS`, `INTEGRATED_SOURCES` de `tests/unit/migrations-frozen.test.ts`). Les gestionnaires `recordingShares.*` ne sont relus ici que là où ils touchent le schéma.

**Têtes vérifiées** :
- M `50856e1` (15:45:09Z). Précédente relue : `5804da2`. Commits propres de M depuis : `419951e` et `81bbe0f` (gestionnaires, partie 3 de LIV-1430-M), la fusion `8d9562d` (15:32:27Z) de l'assemblage `1f3c2ca`, `b45f677` (15:38:08Z, 0006 et suites MC33), `50856e1` (gestionnaires, suites MC33). **Seul `b45f677` touche les migrations** ; `50856e1` n'y touche pas (`git show --stat`).
- Fusion `8d9562d` : arbre identique à la fusion automatique (`git merge-tree --write-tree 81bbe0f 1f3c2ca` = `9557a5c…` = arbre de `8d9562d`) : aucune résolution manuelle.
- Assemblage d'essai local `50aca0e` (= `b229df5` + M `50856e1` + O `207bfd0` + S `dd1cde2` + commit d'essai de la coordination). `git diff 50856e1 50aca0e` est vide sur `src/backend/modules/recordings/**`, `recordingShares.ts`, `recordings-shares-declaration.test.ts`, `tests/integration/recordings*.test.ts`, `migrations-frozen.test.ts` et `connectors-mail.spec.ts` : les fichiers de M y sont ceux de `50856e1`.
- Worktree jetable `$SP/rv34-mg`, retiré en fin de revue.

Marques : **[V]** vérifié (commande, essai ou ligne de code) ; **[H]** hypothèse ; **[P]** proposition du relecteur. Aucune décision du propriétaire n'est prise ici.

## Commandes et résultats exacts

Environnement : `HOME`, `XDG_*` sous `$SP/gen/mc34/home-mg/`, `npm_config_cache=$SP/gen/mc34/npm-cache`, `TMPDIR=$SP/gen/mc34/tmp`. Vitest 5.0.2, Node 22.22.2, `--no-cache`. Aucun build ni parcours e2e lancé.

| Commande | Résultat |
|---|---|
| `git diff 5804da2 50856e1 -- src/backend/modules/recordings/migrations.ts` | 2 blocs, **tous dans 0006** : commentaire d'en-tête réécrit ; `state TEXT NOT NULL CHECK (state IN (5 états))` → `state TEXT NOT NULL` (`recording_shares`) ; `state TEXT NOT NULL CHECK (state IN ('pending', 'accepted', 'refused'))` → `state TEXT NOT NULL` (`recording_share_grants`). **0001 à 0005 inchangées** |
| `git diff --numstat 1f4a4f0 50856e1 -- …/migrations.ts` ; `git diff -U0` | **123 ajouts, 0 suppression**, un seul bloc après la ligne 183 : 0001 à 0004 intactes depuis la précédente intégrée |
| `MIGRATIONS_FINGERPRINTS_OUT=$SP/gen/mc34/fp.json npx vitest run --no-cache tests/unit/migrations-frozen.test.ts` | **49 réussis** ; `fp.json`, `fp.json.lectures.json`, `fp.json.sources.json` écrits ; empreintes ci-dessous |
| même commande sans `--no-cache` (`fp-mg-2.json`) puis `cmp` des trois fichiers | **identiques** (empreintes stables d'un lancement à l'autre) |
| Recalcul indépendant de l'empreinte d'écriture de 0006 : gabarit SQL lu dans le fichier source, espaces normalisés, SHA-256 (essai non versionné) | `b021fecc…e5b6` : **égale** à `fp.json` |
| Essai non versionné : CHECK de toutes les tables `recording*` du schéma final, classe de chaque table (déclaration du module), index et clés étrangères des tables du partage | voir point 1 ; copie : `$SP/gen/mc34/essais-M-gel.txt` |
| `npx vitest run --no-cache tests/integration/recordings*.test.ts tests/unit/recordings-shares-declaration.test.ts tests/unit/contrat-k14.test.ts tests/unit/migrations-frozen.test.ts` | **6 fichiers réussis ; 162 réussis, 1 ignoré** (`recordings-excerpts` 11, `recordings-shares` 10, `recordings` 68, `recordings-shares-declaration` 5, `contrat-k14` 20, `migrations-frozen` 49 + 1 ignoré : écriture des empreintes sans variable) |
| `npm run typecheck` ; `npm run lint:boundaries` | code 0 ; « Frontières d'architecture : conformes » |
| **Gel simulé** (G0) : les six empreintes ajoutées aux trois listes de `migrations-frozen.test.ts`, mêmes 6 fichiers | **168 réussis**, 1 ignoré (162 + 6 nouveaux cas « n'est ni modifiée ni retirée » : écriture, lectures, texte, pour 0005 et 0006) |
| Mutations G1 à G8 (`$SP/gen/mc34/mg-mut.py`, journaux `$SP/gen/mc34/mut-mg/G*.log`) | 6 détectées sur 8 ; G2 et G3 non détectées (MC34-MG-1) |
| Assertion `LOGIN` de `connectors-mail.spec.ts` : motif essayé sur le journal IMAP réel de la revue MC33 (branche « coffre », copie lancée par `launchAvecCoffre`) et sur 4 journaux témoins produits avec le masquage de `mail-server.ts` | réussit sur le journal réel ; **échoue** sur mauvais mot de passe, mot de passe vide, mot de passe suivi d'un ajout, absence de `LOGIN` |
| `npm run verify` ; `check-overlaps` ; e2e | non lancés (consigne ; e2e : voir point 3) |

`git status --short` du worktree vide après chaque mutation (hors mon fichier d'essai, retiré ensuite) et à la fin ; dépôt principal : `git status --short` vide ; `node_modules/.vite-temp` : un seul fichier, du 2026-09-30.

### Empreintes à figer (calculées sur `50aca0e`, `migrations.ts` identique à `50856e1`)

| Migration | Écritures (`fp.json`, liste `INTEGRATED`) | Lectures comprises (`fp.json.lectures.json`, liste `INTEGRATED_READS`) | Texte de la migration (`fp.json.sources.json`, liste `INTEGRATED_SOURCES`) |
|---|---|---|---|
| `recordings.0005_old_excerpts` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (SQL vide sur la base factice) | `96e7fc9686bdd046a288cf524efb28a73d466a3b1c8897319ec0a017ca8c193b` (inchangée depuis MC33) | `5001f06c8e264554edec6737ecbc10134243f03a90eaaadb8b6340b84b670abc` |
| `recordings.0006_shares` | `b021fecc68f11c51e19a7bf4497dcd01e1371ba32c6439c0d0d3f8b74c65e5b6` | `b021fecc68f11c51e19a7bf4497dcd01e1371ba32c6439c0d0d3f8b74c65e5b6` (DDL seul : identique) | `9278e73d051ccefa55178ed67eb6ee2f9e48cc942f88149868d15901a2c8e15b` |

L'empreinte d'écriture de 0006 change par rapport à MC33 (`99d456dd…`), comme attendu après le retrait des deux `CHECK`. Celle d'écriture de 0005 est l'empreinte de la chaîne vide : seule, elle ne protège rien ; 0005 doit entrer **dans les trois listes** (les lectures voient le filtre `deleted_at`, le texte voit le corps de la boucle : G6).

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| **1. MC33-M-3** : les deux `CHECK` d'état retirés de 0006 | **fait** | [V] `migrations.ts:241` `state TEXT NOT NULL` (`recording_shares`), `:275` `state TEXT NOT NULL` (`recording_share_grants`). Commentaire d'en-tête de 0006 mis à jour (§9.1 point 1 ; MC31-M-7, MC32-M-4, MC33-M-3) |
| 1. Plus aucun `CHECK` à liste de valeurs dans une table **répliquée** | **tenu** | [V] Schéma final, toutes migrations jouées : `recording_shares` : `size > 0`, `retention_auto IN (0, 1)`, `version >= 1` ; `recording_share_authorizations` : `future_active IN (0, 1)`, `past_active IN (0, 1)` ; `recording_share_grants` : aucun. Restent des bornes et des booléens, qui n'auront jamais de troisième valeur (conforme à l'esprit de la règle : sorte, portée, état) |
| 1. Tables **propres au poste** qui gardent une liste | **justes**, une remarque | [V] `recording_consents` (`kind`, `decision`), `recording_retention_runs` (`kind`) : 0001 ; `recording_captures` (`status`) : 0002 — figées, valeurs écrites par M seul, aucune concordance entre postes : juste. `recording_share_contents` (`direction IN ('published', 'received')` : structurel, juste ; `state IN (SHARED_COPY_STATES)` : permis par la règle, mais liste du contrat commun écrite en partie par K : MC34-MG-2) |
| 1. Test adapté sans affaiblissement | **fait**, garde-fou fragile au format (mineur) | [V] Assertion retirée : la présence des 5 états dans le SQL (contraire à la règle, retrait obligé). Assertions gardées ou élargies : `CHECK (kind` et `CHECK (covering_scope` → `/CHECK \((kind\|covering_scope\|state)/` ; nouveau : aucune `CHECK (<col> IN ('` dans **chaque** table répliquée ; `CHECK (state` interdit sur les demandes ; `SHARED_CONTENT_STATES` figé ; états des copies gardés. `toContain('covering_scope')` retiré mais couvert par la liste fermée des colonnes (`REPLICATED_COLUMNS`). G1 (forme d'origine remise) : **détectée**. G2 (`CHECK(` sans espace) et G3 (minuscules) : **non détectées** (MC34-MG-1). Les états restent tenus par les types (`changeState(…, to: SharedContentState)`) et par les tests des gestionnaires (`active`, `stopped`, `purged`, `consent_withdrawn`, `retired`, `pending` vérifiés dans `recordings-shares.test.ts`) |
| 1. Relecture ligne à ligne de 0006 contre §9.1, §9.4, §9.5, R-46 | **aucun défaut** de schéma | Voir le tableau suivant |
| **2. 0001 à 0005 inchangées** ; 0005 sans les citations d'une transcription vidée | **tenu** | [V] `git diff 5804da2 50856e1` : rien hors de 0006 ; `git diff 1f4a4f0 50856e1` : ajouts seuls après la ligne 183 ; 0001 à 0004 dans `INTEGRATED` (réussis). [V] 0005 : `JOIN recording_transcripts t … WHERE t.deleted_at IS NULL` (l. 197), présent dans le texte de `up` vu par l'outil de test ; test « MC31-M-2 : 0005 ne copie pas la citation d'une transcription vidée » réussi ; empreinte « lectures » de 0005 identique à MC33 (`96e7fc…`) |
| **3. MC33-M-2** : liste fermée des chemins de paramètres captés, tout type | **fait** | [V] `CAPTURED_PATHS` (10 méthodes, chemins imbriqués compris : `retention.durationDays`, `.justification`, `.dueAt`, `.automatic`) comparée par `toEqual` à `allPaths(recordingSharesParams[m])` ; témoin `recordedAtMs`. G4 (`recordedAtMs: z.number().int().optional()` ajouté à `publish`, mutation demandée) : **détectée** ; G5 (`retention.fromMs` numérique, chemin imbriqué) : **détectée**. Limite : un changement de **type** d'un chemin existant n'est pas vu par cette liste (il l'est pour les chaînes par `freeStrings` de `contrat-k14` et par `datedPaths` ; un nombre reste un nombre) — conforme à la demande (chemins) |
| **3. MC33-M-6** : fiche | **fait** | [V] Compte rendu MC32 corrigé : « le chargeur Electron de Playwright impose `--password-store=basic` … `lib/server/electron/loader.js` …, même avec un trousseau ; le relecteur l'a exécutée par une copie lancée avec `launchAvecCoffre` … : réussie » |
| **3. MC33-M-6** : assertion de `connectors-mail.spec.ts` | **fait** | [V] `not.toContain(mail.password)` (ne pouvait pas échouer) remplacée par `imapLog.some((l) => /^\S+ LOGIN "[^"]+" "\*\*\*"$/.test(l))`. Le serveur simulé ne masque que le mot de passe **exact** (`l.replace(state.password, '***')`, `mail-server.ts:79`) : l'assertion prouve que ce mot de passe, et lui seul, a été envoyé. Motif essayé : réussit sur le journal réel MC33 (`A1 LOGIN "alice@exemple.test" "***"`), échoue sur 4 témoins. Branche « coffre » non exécutée ici (même raison ; aucun e2e relancé par moi) |
| **4. `contrat-k14.test.ts`** : seules les lignes autorisées, sans affaiblir | **tenu** | [V] `git diff 5804da2 50856e1 -- tests/unit/contrat-k14.test.ts` : **vide** (M n'y a rien changé depuis la revue MC33). Diff cumulé de M face à l'assemblage (`git diff b229df5 50856e1`) : fixture `publish` (`meetingDate`, `recordingCreatedAt` → `coveringScope`, `authorizationRef`) ; forme acceptée `coveringScope: 'grant'` ; cas refusés `date`, `heure` (désormais champs interdits), `portee`, `sansReference` ; `requestGrant` : forme avec `meetingId`, refus sans `meetingId`, refus de `meetingTitle` et `recordingCreatedAt` avec `meetingId` présent. Aucune assertion retirée ni affaiblie ; `freeStrings`, `TEXT_KEY` et le témoin inchangés (déjà relus aux moments MC32 et MC33) |
| 4. Commit d'essai `50aca0e` (coordination, information) | **juste** ; assez strict pour son objet, à élargir | [V] Remplace « méthodes non livrées » (devenu faux : gestionnaires présents) par : en mode individuel, `publish` et `retire` → `FORBIDDEN`, cause `individual_mode` ; `list` → `[]` ; historique **égal** (plus strict que l'ancien `>=`). G8 (`requireTeam` retiré de `publish`) : **détectée par ce seul test** (MC34-MG-4, -5). Limites : 2 méthodes sur 10, plus de partie « équipe » (couverte par `recordings-shares.test.ts`) ; en-tête du fichier et §9.1 point 11 de `CONTRACTS.md` parlent encore de méthodes « non livrées » / `UNSUPPORTED` « (vérifié) » |
| **5. Empreintes à figer** | **faites** | [V] Tableau ci-dessus ; recalcul indépendant de l'écriture de 0006 égal ; deux lancements identiques ; gel simulé G0 : 168 réussis |

### Relecture ligne à ligne de `recordings.0006_shares`

| Table (classe) | Colonnes, contraintes, index | Constat |
|---|---|---|
| `recording_shares` (répliquée, `sharesTable`) | `id` PK ; `project_id` → `projects(id)` ; `kind` ; `author_account_id` ; `sha256` ; `size > 0` ; `state` ; `state_at` ; `state_by_account_id` ; `retention_due_at` ; `retention_auto IN (0, 1)` ; `recording_id` (sans clé : enregistrement propre au poste) ; `version >= 1` ; `covering_scope` ; `authorization_ref` ; `retention_days` ; `retention_justification` (défaut `''`) ; `created_at`. Index `(project_id, state)`, `(recording_id)`, `(sha256, project_id)` | [V] Les 11 colonnes imposées par `SharedContentDeclaration` (`types.ts`) présentes ; `covering_scope` et `authorization_ref` présentes, `NOT NULL`. Seul texte libre : `retention_justification` (borné à 2 000 par le contrat). Dates : `created_at` et `state_at` (heure de l'opération, déjà dans `sync_ops`), `retention_due_at` (comptée depuis le partage, MC33-M-1). Ni titre, ni date de réunion, ni date d'enregistrement, ni `meeting_id` (inutile au partage). Index utiles : liste par projet et état (`list`), par enregistrement (aperçu, `coverings`), et couple (empreinte, projet) pour le `410` du point et le compte des références (§9.1 points 3 et 6) |
| `recording_share_authorizations` (répliquée) | `id` PK ; `future_active IN (0, 1)` ; `future_since` ; `past_active IN (0, 1)` ; `past_since` ; `set_at` ; `set_by_account_id` | [V] Portée espace (aucun projet), conforme au §9.5 (administration de l'espace). Dates d'effet et de réglage seulement. MC33-M-4 (a) et (b) traités par les gestionnaires sans colonne nouvelle (date d'effet comparée ; ordre par `set_at` croissant). Pas d'index sur `set_at` : table d'une ligne par réglage, négligeable |
| `recording_share_grants` (répliquée) | `id` PK ; `recording_id` ; `meeting_id` ; `project_id` → `projects(id)` ; `requested_by_account_id` ; `requested_at` ; `state` ; `decided_by_account_id` ; `decided_at`. Index `(recording_id, state)` | [V] `meeting_id NOT NULL`, identifiant seul (MC32-M-2), sans clé vers `items` (vérifié au rejeu par le gestionnaire, MC33-M-5). Index conforme à la requête « demande acceptée pour cet enregistrement » (`coverings`, `checkNamedScope`) |
| `recording_share_contents` (propre au poste, `contentTable`) | PK `(share_id, direction, account_id)` ; `direction IN (…)` ; `project_id`, `kind`, `sha256`, `size` ; `content BLOB` (nul tant que `pending`) ; `state IN (SHARED_COPY_STATES)` ; `received_at` ; `notice` | [V] Les 11 colonnes imposées présentes ; `kind` sans liste (audio additif). Voir MC34-MG-2 pour `state` |
| `recording_share_outbox` (propre au poste, `outboxTable`) | `id`, `method`, `params`, `created_at`, `account_id`, `account_name` | [V] Exactement les colonnes imposées (§9.1 point 5) ; dernier essai et refus tenus par K hors de la file : aucune colonne en trop |

Aucune clé étrangère d'une table répliquée vers une table propre au poste (test « colonnes imposées … » et `PRAGMA foreign_key_list` : seules `project_id → projects.id`). Ajouts futurs connus (`audio`, état nouveau d'un partage ou d'une demande, `publishProposals`, réglage d'application automatique) : tous possibles par une migration additive ou sans migration (MC34-MG-6).

## Nouveaux constats

Préfixe `MC34-MG-` (M, gel) pour ne pas se confondre avec la revue des gestionnaires de M.

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC34-MG-1 | mineur (M) ; **sans effet sur le gel** | **Le garde-fou « aucun `CHECK` à liste de valeurs dans une table répliquée » dépend de l'écriture du SQL.** Les motifs `/CHECK \(\w+ IN \('/` et `/CHECK \((kind\|covering_scope\|state)/` exigent `CHECK` en majuscules suivi d'une espace.<br>[V] G2 : `CHECK(state IN ('pending', 'accepted', 'refused'))` sur les demandes : **non détectée** (162 réussis). G3 : `check (state in (…))` sur les partages : **non détectée**.<br>Une fois 0006 figée, ses trois empreintes la protègent (G7 : tout changement du texte est vu). Le motif reste alors le seul garde-fou pour une migration future qui reconstruirait une table répliquée. | [P] Test de comportement sur le schéma final : insérer dans chaque table répliquée une ligne avec une valeur inconnue (`state`, `kind`, `covering_scope` = `'zz_nouvelle'`) et attendre la réussite ; ou au moins un motif sans casse et souple : `/\bCHECK\s*\([^)]*\bIN\s*\(\s*'/i`. Peut venir après le gel |
| MC34-MG-2 | information (coordination, **avant le gel** si elle veut l'éviter) | **Table propre au poste `recording_share_contents` : `state IN (SHARED_COPY_STATES)`.** Permis par la règle (elle vise les tables répliquées). Mais la liste appartient au contrat commun (`src/core/contracts/capture.ts`) et les lignes `received` seront écrites par **K** : un état de copie ajouté par K (par exemple pour « contenu absent du point ») attendrait une migration de M qui reconstruit cette table (contenus en BLOB). Le décalage serait vu au test (`for (const s of SHARED_COPY_STATES) expect(sql(…)).toContain(…)`), pas en service. | [P] La coordination dit si elle garde cette liste (défense en profondeur sur une table locale, choix conscient) ou si M la retire maintenant, dernier moment sans coût. Dans ce cas, les trois empreintes de 0006 ci-dessus changent |
| MC34-MG-3 | information (coordination) | **L'empreinte du texte compte les commentaires et dépend de l'outil de transformation.** [V] `up.toString()` sous Vitest 5.0.2 garde les commentaires `//` ; G7 (un mot changé dans un commentaire de 0006) : détecté par la seule empreinte du texte. Le texte rendu est transformé (`'proposals'` devient `"proposals"`, `;` ajouté après un `catch`), ce que le commentaire du test dit déjà. | Aucune pour M. Après le gel, même une correction de commentaire dans 0005 ou 0006 sera refusée : c'est voulu (« texte, commentaires compris ») |
| MC34-MG-4 | information (coordination, essai `50aca0e`) | **Le test « méthodes livrées » est juste mais étroit.** [V] Il détecte G8 (seul test à le faire) et son historique est comparé à l'égalité. Il ne couvre que `publish` et `retire`. L'en-tête de `contrat-k14.test.ts` (« méthodes « non livrées » sans exécution ») et le §9.1 point 11 de `CONTRACTS.md` (« Sans gestionnaire, le dispatcher répond `UNSUPPORTED` … (vérifié) ») renvoient à un test qui n'existe plus. | [P] Boucler sur les 10 méthodes captées (paramètres valides) ; vérifier `preview.refusal = 'individual_mode'` et des comptes à zéro dans les 3 tables répliquées et la file. Mettre à jour l'en-tête et le §9.1 point 11 |
| MC34-MG-5 | information (M, gestionnaires ; hors gel) | **Le test de M « toute opération refusée (`individual_mode`) » n'appelle que `setAuthorization`** (plus `preview`). [V] G8 (`publish` sans `requireTeam`) n'est pas détecté par les tests de M (`recordings-shares.test.ts`, l. 143-155), seulement par l'essai de la coordination. | [P] Même boucle sur les 10 méthodes captées dans le test de M |
| MC34-MG-6 | information (M et coordination ; additif, hors gel) | **Réglage du responsable pour l'application automatique de la conservation d'un partage : non stocké.** [V] `publish` refuse `retention.automatic = true` (« pas encore disponible », `shares.ts:470-471`, choix réversible écrit dans la fiche). La colonne imposée `retention_auto` existe. Si ce réglage doit être contrôlable au point, il faudra une donnée répliquée. | Migration **additive** le moment venu (table nouvelle ou `ALTER TABLE recording_share_authorizations ADD COLUMN …`) ; aucun changement de 0006 nécessaire |
| MC34-MG-7 | information (M, gestionnaires ; hors gel) | **Marge de l'échéance (MC33-M-1).** [V] `publish` admet `dueAt − durationDays` entre l'heure du partage moins une heure et plus cinq minutes. Si l'enregistrement a moins d'une heure, une échéance comptée depuis l'enregistrement passe, et `retention_due_at − retention_days` (répliquée) redonne son heure exacte. [H] Le gain d'information est faible : `created_at` du partage, répliquée, la situe déjà à moins d'une heure près. | [P] Revue des gestionnaires : réduire la marge avant (le temps de préparation est connu à l'origine) ou calculer l'échéance dans le gestionnaire à l'origine. Aucun effet sur le schéma |

## Mutations

Six fichiers lancés à chaque mutation (`tests/integration/recordings*.test.ts`, `recordings-shares-declaration`, `contrat-k14`, `migrations-frozen`). Restauration par `git checkout --` après chaque mutation, puis `git status --short` vide (hors mon fichier d'essai non versionné).

| N° | Mutation | Résultat |
|---|---|---|
| G0 | Gel simulé seul : les 6 empreintes ajoutées aux trois listes | **168 réussis** : les empreintes figées sont justes |
| G1 | 0006 : `CHECK (state IN (5 états))` remis dans `recording_shares` (forme d'origine) | **détectée** (`recordings-shares-declaration`, colonnes imposées) |
| G2 | 0006 : `CHECK(state IN ('pending', 'accepted', 'refused'))` remis dans `recording_share_grants`, sans espace | **non détectée** (MC34-MG-1) |
| G3 | 0006 : `check (state in (5 états))` en minuscules dans `recording_shares` | **non détectée** (MC34-MG-1) |
| G4 | Contrat : `recordedAtMs: z.number().int().optional()` ajouté à `publish` (mutation demandée par la relance) | **détectée** (liste fermée des chemins, MC33-M-2) |
| G5 | Contrat : `fromMs: z.number().int().optional()` dans la règle de conservation (chemin imbriqué) | **détectée** (liste fermée des chemins) |
| G6 | Gel simulé + 0005 : motif de la citation sans « » » final (corps de boucle) | **détectée** : test de 0005 et empreinte du **texte** de 0005 (écriture et lectures inchangées : MC33-M-7 corrigé) |
| G7 | Gel simulé + 0006 : un mot changé dans un commentaire de `up` | **détectée** par la seule empreinte du texte (MC34-MG-3) |
| G8 | `publish` : `requireTeam()` remplacé par `team()` (contrôle du mode individuel retiré) | **détectée** par le seul test d'essai `50aca0e` de la coordination (MC34-MG-4, -5) |

## Vérité du compte rendu

| Affirmation de la fiche (`b45f677`, `50856e1`) | Vérification |
|---|---|
| « 15:32Z — LIV-20261002-1530-M reçu ; fusion de `1f3c2ca` » | [V] Fusion `8d9562d` à 15:32:27Z, parents `81bbe0f` et `1f3c2ca`, sans résolution manuelle |
| `b45f677` : `verify` 15:33Z → 15:37Z, code 1, 1 échec (« méthodes non livrées », M-14), 2 561 réussis, 34 ignorés ; e2e ciblés 2 réussis (15:37Z) ; `check-overlaps` 15:37Z | [V] Heures antérieures au commit (15:38:08Z). Nombre cohérent : 2 550 réussis à `419951e` (2 551 tests − 1 échec), + la fusion, + 1 `it(` dans `b45f677` (compté). Non rejoué (consigne) |
| `50856e1` : `verify` 15:41Z → 15:44Z, 2 562 réussis, 1 échec ; `check-overlaps` 15:45Z | [V] Commit 15:45:09Z : même minute, pas postérieure. + 1 `it(` dans `50856e1` : cohérent. Non rejoué |
| MC33-M-3 : « plus aucune contrainte `CHECK` à liste de valeurs dans les trois tables répliquées » ; « `recording_share_contents` garde sa liste d'états » | [V] Exact (schéma final lu) |
| « Mutations : `CHECK` d'état remis sur les partages ; sur les demandes ; `recordedAtMs` : 3 sur 3 détectées » | [V] Pour la forme d'origine (G1) et `recordedAtMs` (G4) : retrouvé. Les variantes d'écriture G2 et G3 ne sont pas détectées : la fiche ne prétend pas les couvrir (MC34-MG-1) |
| MC33-M-6 : « motif vérifié sur la ligne du journal citée par la revue » ; branche « avec coffre » toujours non exécutable ici | [V] Exact (essai du motif ci-dessus) |
| « Les gestionnaires ne dépendent d'aucune des contraintes retirées » | [V] États écrits en littéraux ou par `to: SharedContentState` typé ; tests des gestionnaires réussis |
| `contrat-k14.test.ts` (M-13) : aucune ligne nouvelle depuis MC33 | [V] Diff `5804da2..50856e1` vide sur ce fichier |

## Verdict : levée — gel possible

`recordings.0005_old_excerpts` et `recordings.0006_shares` **peuvent être figées** à l'intégration de M, avec les six empreintes du tableau ci-dessus, chacune dans sa liste (`INTEGRATED`, `INTEGRATED_READS`, `INTEGRATED_SOURCES`). Le gel simulé passe (168 réussis).

- **Aucun bloquant** :
  - MC33-M-3 fait : les deux `CHECK` d'état sont retirés ;
  - aucune liste de valeurs dans une table répliquée ;
  - 0006 relue ligne à ligne : conforme aux §9.1, §9.4, §9.5 et à R-46 D (colonnes imposées, `authorization_ref`, `meeting_id`, `covering_scope` ; ni titre, ni date de réunion ou d'enregistrement ; seul texte libre : la justification ; index et clés utiles) ;
  - 0001 à 0005 inchangées ;
  - MC33-M-2 et MC33-M-6 faits ;
  - `contrat-k14.test.ts` : rien de nouveau de M ;
  - tests de M (162) et typecheck verts.
- **Aucune réserve** sur le schéma. Les ajouts futurs connus sont additifs.
- **Mineur** : MC34-MG-1, garde-fou des `CHECK` sensible à l'écriture. Il peut être corrigé après le gel.
- **Informations** :
  - MC34-MG-2 : liste d'états de copie dans une table propre au poste, à confirmer par la coordination avant le gel si elle veut l'éviter ;
  - MC34-MG-3 : empreinte du texte, commentaires compris ;
  - MC34-MG-4 : essai `50aca0e` juste mais étroit ; en-tête et §9.1 point 11 à mettre à jour ;
  - MC34-MG-5 et MC34-MG-7 : gestionnaires ;
  - MC34-MG-6 : réglage d'application automatique, additif.

Hors de `$SP`, rien n'a été créé : dépôt principal `git status --short` vide ; `node_modules/.vite-temp` inchangé (un fichier du 2026-09-30) ; aucun processus laissé ; worktree `$SP/rv34-mg` retiré (`git worktree remove --force`, `git worktree prune`) ; `node_modules` partagé intact.

## Suites données par la coordination (2026-10-02)

- M (`50856e1`) **intégré** au moment C MC34 avec O et S ; `recordings.0005_old_excerpts` et `recordings.0006_shares` **figées** dans les trois listes de `tests/unit/migrations-frozen.test.ts` (écriture, lectures, texte), empreintes recalculées par la coordination sur l'assemblage réel, identiques à celles du relecteur.
- **MC34-MG-2** : la liste d'états de `recording_share_contents.state` est **gardée** (choix réversible de la coordination, R-42) : la règle « aucun `CHECK` à liste de valeurs » (§9.1 point 1) ne vise que les tables répliquées ; une table propre au poste peut être reconstruite par une migration de M sans effet sur la concordance.
- **MC34-MG-4** : fait par la coordination (en-tête de `tests/unit/contrat-k14.test.ts`, §9.1 point 11 de `docs/CONTRACTS.md`).
- Relance à M (LIV-20261002-1700-M) : MC34-MG-1 (test de comportement : une valeur inconnue insérée dans une table répliquée est acceptée), MC34-MG-5 (test « toute opération refusée » sur plusieurs méthodes). MG-3 : information (commentaires compris dans l'empreinte du texte). MG-6 : migration additive le moment venu. MG-7 : voir MC34-M-6 (marge ramenée à 10 min / 5 min).
