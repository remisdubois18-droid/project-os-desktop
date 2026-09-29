# Vérification ciblée de levée : relance de la mission 3 du chantier K

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Vérification faite en lecture seule. Sur le dépôt principal, aucun commit, aucun push et aucun checkout. Seules opérations qui y ont touché : `git fetch origin`, puis l'ajout et le retrait du worktree jetable `$SP/lev-K`. Ce worktree est retiré (`git worktree remove --force`, `git worktree prune`) et `git worktree list` ne le montre plus.

**Têtes vérifiées**
- Au début :
  - branche `origin/claude/chantier-k-collaboration` : `117e697` ;
  - base commune avec l'assemblage : `d1f6784` ;
  - commits non intégrés : `721729f` (13:17:41) et `117e697` (13:18:12) ;
  - assemblage `origin/claude/cool-curie-c6snmd` : `c3fd00d` ;
  - `git diff c3fd00d...origin/claude/chantier-k-collaboration` : 14 fichiers, +938 / −93.
- À la fin, après un nouveau `git fetch origin` : `117e697` et `c3fd00d`, toutes deux inchangées.

**Fusion à blanc**
- Worktree `$SP/lev-K` créé à `c3fd00d`, `node_modules` relié à `$SP/wt-ec25/node_modules`.
- `git merge --no-edit origin/claude/chantier-k-collaboration` : fusion sans conflit. Commit local `502ff45`, jamais poussé.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `node scripts/controle/check-overlaps.mjs --chantier K` | dépôt principal, assemblage `c3fd00d` | Sortie 0, **« aucun chevauchement trouvé »**. Bloquants nouveaux : 0 ; bloquants connus : 0 ; à examiner : 0 ; informations : 0. K : 2 commits non intégrés (`$SP/levK-overlaps.log`) |
| Contrôle des attributions (`git diff --name-only`) | branche K | **Les 14 fichiers sont tous dans « Fichiers attribués » de K** : `src/core/access/catalog.ts`, contrat `api/sync.ts`, `src/core/sync/**`, `src/backend/modules/access|sync/**`, `src/backend/sync-server/**`, `src/renderer/features/sync/**`, `tests/unit/access*`, `tests/integration/sync*`, fiche K. **Aucun fichier de la coordination ni de M** n'est modifié (ni `recordings`, ni `meetings`, ni `types.ts`, `session.ts`, `dispatcher.ts`, `STATUS.md` ou `ECARTS.md`) |
| `npm run typecheck` | worktree fusionné | Sortie 0 (`$SP/levK-typecheck.log`) |
| `npx vitest run` sur 25 fichiers : `tests/unit/access*`, `sync*`, `capture-declarations`, `migrations-frozen` ; `tests/integration/access*`, `sync*` (dont `sync-review-m3`), `capture-precablage`, `backup` | worktree fusionné | **25 fichiers réussis, 211 tests réussis, 1 ignoré** (20 s ; `$SP/levK-vitest-cible.log`). Migrations figées vertes : `sync.0003_references` nouvelle, `sync.0002_journal` inchangée |
| Essais du relecteur `tests/integration/zz-levee-K.test.ts` (fichier temporaire, jamais versionné) | worktree fusionné | **13 tests réussis**. Chaque `expect` fixe le comportement observé. Sorties dans `$SP/essais-lev-K.out` (E8 : `-e8.out` ; E25 : `-e25.out`). Fichier copié dans `$SP/essais-lev-K.test.ts.txt`, puis retiré |
| Mutations (`$SP/mutations-lev-K.py`, 21 fichiers de tests de K, 135 tests ; témoin sans mutation : 135 réussis) | worktree fusionné | **30 détectées sur 36**. `git status` propre après chaque mutation (`$SP/mutations-lev-K.json`, `.log`). Mutations non détectées rejouées contre les essais du relecteur (`$SP/mutations-lev-K-essais.json`) : L4, L5, L8 et L11 y sont détectées, K9 et L20 non |
| e2e | — | Non relancés ici. Aucun parcours e2e ne couvre le bouton « Renvoyer », la bannière des écarts ni l'état « illisible » : `tests/e2e/sync.spec.ts` n'est pas modifié par la relance |
| `npm run verify` sur l'assemblage des cinq branches (journal de la coordination, fini, non relancé ici) | `$SP/wt-mc3`, `e4680bc` | **`exit=0`** (`$SP/verify-mc3.log`). Frontières conformes ; aucun chevauchement. Vitest : **153 fichiers réussis, 1 ignoré ; 1806 tests réussis, 7 ignorés**. Playwright : **71 réussis, 1 ignoré**, dont `sync.spec.ts`, `access.spec.ts` et `access-consequences.spec.ts` |

## État des constats de la revue précédente

| Constat | État | Preuve |
|---|---|---|
| M3-K-3 (compte désactivé) | **levé** | **Correction dans le code** : `server.ts` refuse avec 403 avant le routage ; `accountOfToken` lit `access_accounts.active` dans l'espace du point. **Essai E1 rejoué [V]** : après synchronisation de la désactivation, `GET /v1/ops`, `GET /v1/snapshot`, `POST /v1/register`, `POST /v1/ops` et `GET /v1/health` rendent tous **403** « Compte désactivé ». Huit essais de plus rendent 403, jamais 429. Sur B, `syncNow` présente ce message. Après réactivation, `pull` rend 200. **Mutations** : L1 et L2 détectées. **Limite écrite** : pas de révocation automatique. [V] Avant la synchronisation de la désactivation, le point sert encore Lou (`pull` 200) : c'est inhérent au mécanisme, mais pas dit explicitement |
| M3-K-4 (nom d'auteur) | **levé** | **E2 rejoué [V]** : un nom falsifié donne l'historique « Lou » au point, dans l'opération distribuée et sur A. **Mutation** : le témoin K26 inversé (nom du poste repris) est **détecté** |
| M3-K-1 (références concurrentes) | **levé** (code, présentation) ; documentation incomplète (LK3-6) | **E4 rejoué [V]**. Références : A `A-1/A-2`, point `A-1/A-2`, B `A-2/A-1`. B présente **2 écarts** (son objet et celui de A) ; A aucun. Les références ne sont jamais corrigées ; la limite exacte est écrite dans le compte rendu. **Mutations** : L7 et L9 détectées ; L8 (écarts à la réception) **non détectée par les tests de K** (LK3-5). **Documentation** : ADR-K4 et deux passages de la fiche gardent l'ancienne limite fausse (LK3-6) |
| M3-K-2 (atomicité rejeu / journal) | **levé** | Le journal du point est écrit par le crochet `onTransaction`, **avant la validation** (`session.ts:186-230`). **Test de panne de K** : vert. **Variante E8 [V]** : une panne de l'écriture du journal au premier essai laisse le point **sans objet et sans journal** ; aucune divergence silencieuse. Mais l'opération est ensuite journalisée « refusée INTERNAL » **définitivement** (LK3-8). **Mutations** : L10 détectée. L11 (réception du poste hors transaction) non détectée par K ; détectée par E4 |
| M3-K-5 (coffre illisible) | **levé** ; écran vérifié par lecture seulement | **E5 [V]** : `sync.status` → `token=unreadable`, `node=unreadable`, **sans rejet**. `sync.test` rend « Coffre du poste illisible : ressaisissez le jeton de ce poste. » **E12 [V]** : **Lou (membre) ressaisit le jeton et réinscrit le poste**. `sync.register` est toujours permise, motif écrit. **Écran** : la page n'est plus bloquée par le rejet ([V] lecture de `SyncPage.tsx` : saisie du jeton et « Inscrire ce poste » sous `s`). Aucun e2e. **Mutations** : L12 et L13 détectées. Voir LK3-9 |
| M3-K-6 (poste non inscrit) | **levé** ; effets de bord LK3-3, LK3-4 | **E6 [V]** : l'écriture faite pendant la panne est journalisée « locale, not-registered », renvoyable. Après renvoi, elle est sur A. **E19 [V]** : écritures du poste d'origine après l'archive, **avant et après** `sync.configure` : **inscription refusée**, et les 2 écritures sont nommées (`created, created`). **Mutations** : L14, L15 et L16 détectées |
| M3-K-7 (renvoi explicite) | **levé** | **E7 [V]** : ancien nœud et poste non inscrit renvoyables. `syncNow({ resend })` en envoie 2, que A reçoit. La synchronisation simple n'envoie rien (jamais en silence). Bouton « Renvoyer » présent (lecture). **Mutations** : K14 et L17 détectées |
| M3-K-8 (tests des gardes) | **levé** | **11 mutations sur 12 détectées** (K5, K8, K10, K12 à K16, K19, K20, K24). K9 n'est pas détectable : elle est masquée par la garde du serveur en amont (L1), donc équivalente par HTTP |
| M3-K-9 (écran, message, `join`) | **levé** | [V] Note « Limites de la synchronisation » : rejoindre, émettre et révoquer « par l'API et les tests ». Le message de `sync.register` ne renvoie plus à un bouton absent. Le dossier cible est vérifié **avant** `workspace.close` (lecture de `index.ts` ; test de K ; L18 détectée) |
| M3-K-10 (textes périmés) | **levé** | [V] Les trois textes sont mis à jour : `ACCESS_NOTICES` (écritures indirectes, cohérent avec `runServiceOperation` et `service-writes.ts`), `sync.test` et `LIMIT_NOTICE` |
| M3-K-11 (nœud, `hlc`, heure) | **levé** (code) ; tests partiels (LK3-5) ; effet de bord LK3-2 | **E3/E16 [V]**, refusés : nœud inventé, **nœud attribué à Camille utilisé avec le jeton de Lou**, `hlc` illisible, `hlc` d'un autre nœud, heure future (+6 min). Heure de 2001 : **admise** (limite écrite). **Mutations** : L3 et L6 détectées ; **L4 (nœud d'un autre compte) et L5 (`hlc` d'un autre nœud) non détectées par K**, détectées par E3 |
| M3-K-15 (restitution) | **levé** | [V] Les listes de fichiers du compte rendu sont identiques à `git show --stat` de `721729f` (14), `51d3031` (9) et `8c26e26` (19). LP36-4 : reçue par la coordination, rien à faire |
| M3-K-17 (lots) | **partiellement levé** | **Envoi** : lots de 4 Mio et 200 opérations ; l'opération trop grosse passe « locale `too-large` », présentée, et ne bloque pas la file ([V] test de K ; L19 détectée ; L20 non détectée). **Réception** : non bornée en octets. **E21 [V]** : réception **bloquée pour tous les postes** (LK3-1) |
| Précisions d'accès de M | **codées et testées** | [V] Catalogue : `setAutoRetention` en administration, portée espace. `startCapture` et `captures` : écriture et lecture, cible `item('meetingId')`. Les 6 autres méthodes de capture : écriture, `moduleEntity('captureId')`, résolue par `resolveRecordingsAccessTarget` vers le projet de la réunion. Test unitaire sur nature et cible (L21 à L23 détectées). **E23 [V], comportement réel** : voir ci-dessous. Aucun test de comportement chez K : E23 le montre |
| Plafond des méthodes toujours permises | respecté | **31** [V] (E23 : 31 sur 271 méthodes, aucune sous la règle par défaut). Relevé de 30 à 31 pour `sync.register`, avec un motif écrit (consigne de la livraison respectée). Commentaire du test périmé (« 26 au 2026-09-28 ») : sans effet |

Résultats de l'essai E23 :
- Zoé (lecture sur Alpha) : `startCapture`, `appendCapture` et `pauseCapture` refusées (FORBIDDEN) ; `captures` permise.
- Max (lecture et écriture sur Beta seulement) : tout est refusé.
- Lou (écriture sur Alpha) : le contrôle d'accès passe. Les refus qui suivent sont ceux de M (CONFLICT, VALIDATION).
- `setAutoRetention` : refusée à tout compte hors administration.

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LK3-1 | réserve | **Réception non bornée en octets : elle peut bloquer tous les postes pour toujours.**<br>Cause : le point rend jusqu'à 500 opérations par `GET /v1/ops`, sans limite de taille, alors que le poste refuse toute réponse de plus de 16 Mio (`service.ts:510`).<br>[V] **E21** : B crée 90 actions, chacune avec une description de 99 000 « é » (moins que `LONGTEXT_MAX`). B les envoie par lots (90 envoyées). La réponse du point fait **17 869 131 octets**. Résultat :<br>- les `syncNow` de A échouent à chaque essai (« Point injoignable : Réponse trop volumineuse (plus de 16 Mo). »), et A ne reçoit aucun objet ;<br>- le `syncNow` de B rend aussi `ok:false`, alors que ses 90 envois ont réussi.<br>Le blocage est durable (`after` n'avance jamais), le message est trompeur (« injoignable ») et aucune opération n'est désignée. Défaut antérieur à la relance : partie « réception » de M3-K-17 | Le point borne `pull` en octets (par exemple 8 Mio, au moins une opération), et le poste boucle tant que `last` avance. Test avec des opérations volumineuses |
| LK3-2 | réserve (introduit par la relance) | **Horloge du poste en avance de plus de 5 min : refus définitif.** La garde « heure non future » de M3-K-11 journalise un refus au point. Par idempotence, le refus est définitif, et `resendable` n'est vrai que pour `old-node` et `not-registered`.<br>[V] **E22** : l'opération de B est datée à +10 min. Elle est refusée (« dans le futur »). Après correction de l'heure, le renvoi est sans effet (0 envoyée) ; l'opération reste refusée et non renvoyable, et l'objet n'arrive jamais sur A.<br>Pour un poste qui garde son horloge en avance, toutes ses écritures récentes sont perdues pour l'équipe (présentées, mais irrécupérables). Conséquence non écrite dans les limites | Au choix :<br>- refuser sans journaliser au point (réponse transitoire, opération gardée « à envoyer », horloge présentée à l'écran avec `clockOffsetMs`) ;<br>- ou admettre l'opération en ramenant `at` à l'heure du point.<br>Test du cas « horloge corrigée puis renvoi » |
| LK3-3 | mineur | **Concordance (M3-K-6) : faux positifs sur des événements propres au poste.** `isStationEvent` ne connaît que des préfixes (`sync.`, `backup.`…) et trois actions `access.*`. Or des événements propres au poste existent sans ces préfixes : `data.exported` (`backup/index.ts:176`), `secret_set`, `secret_cleared` et `policy_set` (connecteurs), `auto_failed` (conservation). [V] **E24** : un simple **export des données** après l'archive fait refuser l'inscription du poste d'origine (« 1 écriture(s) … (data.exported) »). Contournement possible : nouvelle archive | Fonder la concordance sur les écritures répliquées (tables ou méthodes déclarées), ou compléter la liste par déclaration. Tester |
| LK3-4 | mineur | **Après la sortie conseillée (nouvelle archive, nouveau point), l'écriture reste « renvoyable ».** [V] **E19** : l'inscription au nouveau point réussit et les deux objets y sont déjà. Mais l'opération « locale, not-registered » garde `resendable: true`. Le renvoi est refusé `CONFLICT` « Cette valeur est déjà utilisée. », présenté comme un refus, alors que l'objet est au point | À l'inscription concordante, clore les opérations `not-registered` antérieures à l'état du point. Ou reconnaître au point un objet déjà présent comme doublon |
| LK3-5 | mineur (tests) | **Mutations non détectées par les tests de K** :<br>- L4 : nœud attribué à un autre compte ;<br>- L5 : `hlc` d'un autre nœud ;<br>- L8 : écarts de références à la réception ;<br>- L11 : réception du poste hors de la transaction du rejeu ;<br>- L20 : borne de 200 opérations par lot ;<br>- K9 : masquée par la garde du serveur.<br>Les essais E3 et E4 détectent L4, L5, L8 et L11 | Ajouter ces cas (E3, E4 et un envoi de plus de 200 opérations) |
| LK3-6 | mineur (documentation) | **Anciennes limites fausses restées dans la fiche**, contredites par E4 et par la limite exacte (l. 1729) :<br>- ADR-K4, « Collisions » (l. 677-682 : les contraintes UNIQUE « feraient échouer l'application d'une création distante ») ;<br>- ADR-K6, « Limite écrite (C3) » (l. 719 : « refusées par l'autorité, conservées, présentées ») ;<br>- compte rendu des points 1 à 3 (l. 1692) | Corriger ADR-K4 et ADR-K6 ; annoter l'ancien compte rendu |
| LK3-7 | mineur | **`prepareJoined` ne vide pas la nouvelle table propre au poste `sync_divergences`.** [V] **E25** : un point recréé depuis l'archive d'un poste qui avait 2 écarts transmet ces **2 écarts** au poste C qui le rejoint. Ils n'ont aucun sens sur C | Ajouter `sync_divergences` à la liste vidée par `prepareJoined`. Tester |
| LK3-8 | mineur | **Une erreur interne transitoire du rejeu devient un refus définitif.** [V] **Variante E8** : `refused INTERNAL` est journalisé au point. B présente « Erreur interne inattendue… », non renvoyable. Comportement antérieur pour toute erreur de rejeu ; l'atomicité, elle, est tenue | Ne pas journaliser les erreurs `INTERNAL`. Répondre 500 pour qu'un nouvel essai soit possible |
| LK3-9 | information | **`sync.register` toujours permise à tout compte local, pas seulement au « titulaire du jeton ».** [V] **E12b** : Zoé (lecture seule) réinscrit A avec le jeton de Camille gardé dans le coffre. Nouveau nœud ; l'opération en attente de Camille passe « ancien nœud » (renvoyable). Aucune perte. Le choix du compte local n'est de toute façon pas authentifié (`LIMIT_NOTICE`) | Refuser la réinscription d'un nœud inscrit et lisible sans confirmation explicite. Ou vérifier que le compte choisi est celui du jeton. Écrire le motif exact |
| LK3-10 | mineur | **ADR-K7 : deux inexactitudes.**<br>- Les transcriptions sont dans la base (`recording_transcripts.text`, avec `recording_extractions`), pas dans `files/recordings/…` (qui contient l'audio et les captures).<br>- Option (a) : « les réunions restent synchronisées sans leur audio » est inexact en C3. `meetings` et `recordings` ne déclarent pas leur réplication (seuls `core`, `access` et `sync` la déclarent) : après l'état initial, les réunions ne sont pas synchronisées. La note de l'écran le dit d'ailleurs.<br>Voir aussi « Vérité du compte rendu » pour la complétude | Corriger le constat et l'option (a) de l'ADR-K7 |

## Mutations

| Mutation | Fichier | Résultat |
|---|---|---|
| K5 : nœud de l'opération non comparé à l'envoi | `authority.ts` | détectée |
| K8 : jeton de compte admis à émettre des jetons | `server.ts` | détectée |
| K9 : inscription d'un compte désactivé (garde de `register`) | `authority.ts` | **non détectée**. Équivalente par HTTP : la garde du serveur (L1) refuse avant |
| K10 : jeton émis pour un compte désactivé | `authority.ts` | détectée |
| K12 : envoi des opérations d'un autre compte | `sync/service.ts` | détectée |
| K13 : inscription d'un espace décalé du point | `sync/service.ts` | détectée |
| K14 : ancien nœud gardé « à envoyer » | `sync/service.ts` | détectée |
| K15 : heure d'origine non transmise (poste) | `sync/service.ts` | détectée |
| K16 : heure d'origine non transmise (point) | `authority.ts` | détectée |
| K19 : refusées distribuées | `authority.ts` | détectée |
| K20 : refus journalisé « appliqué » | `authority.ts` | détectée |
| K24 : proposition, objet visé ignoré | `core/access/targets.ts` | détectée |
| K26 : témoin inversé (nom du poste repris, M3-K-4 annulée) | `authority.ts` | détectée |
| L1 : compte désactivé non refusé par le serveur | `server.ts` | détectée |
| L2 : état actif non lu | `authority.ts` | détectée |
| L3 : nœud non attribué accepté | `authority.ts` | détectée |
| L4 : nœud d'un autre compte accepté | `authority.ts` | **non détectée** (détectée par E3) |
| L5 : `hlc` d'un autre nœud accepté | `authority.ts` | **non détectée** (détectée par E3) |
| L6 : heure future acceptée | `authority.ts` | détectée |
| L7 : aucune référence rendue par le point | `authority.ts` | détectée |
| L8 : écarts non enregistrés à la réception | `sync/service.ts` | **non détectée** (détectée par E4) |
| L9 : écarts non enregistrés à l'envoi | `sync/service.ts` | détectée |
| L10 : journal du point hors transaction | `authority.ts` | détectée |
| L11 : réception du poste hors transaction | `sync/service.ts` | **non détectée** (détectée par E4) |
| L12 : `status` rejette un coffre illisible | `sync/service.ts` | détectée |
| L13 : `sync.register` réservée à l'administration | `catalog.ts` | détectée |
| L14 : écriture non inscrite non journalisée | `sync/service.ts` | détectée |
| L15 : concordance non vérifiée | `sync/service.ts` | détectée |
| L16 : écriture non inscrite laissée « à envoyer » | `sync/service.ts` | détectée |
| L17 : renvoi explicite ignoré | `sync/service.ts` | détectée |
| L18 : dossier de `join` non vérifié avant fermeture | `modules/sync/index.ts` | détectée |
| L19 : opération trop volumineuse envoyée | `sync/service.ts` | détectée |
| L20 : lot non borné en nombre d'opérations | `sync/service.ts` | **non détectée** (ni par les essais) |
| L21 : `startCapture` en portée espace | `catalog.ts` | détectée |
| L22 : `captures` en écriture | `catalog.ts` | détectée |
| L23 : `setAutoRetention` en écriture | `catalog.ts` | détectée |

**Bilan : 30 mutations détectées sur 36.**
- Mutations de la revue précédente : 11 sur 12, plus K26.
- Mutations sur les corrections de la relance : 18 sur 23.

## Vérité du compte rendu

**Exact [V]**
- Les 14 fichiers, et les listes de la tranche 1 et des points 1 à 3.
- Les fichiers sont tous dans l'attribution de K ; aucun contrat de la coordination ni fichier de M n'est touché.
- Migration `sync.0003_references` nouvelle ; `sync.0002_journal` inchangée.
- `sync-review-m3.test.ts` : 12 tests.
- 148 fichiers de tests : 147 à `d1f6784` (`$SP/verify-mc2.log`), plus un.
- 271 méthodes, aucune sous la règle par défaut ; plafond relevé à 31, avec un motif.
- Mutations annoncées détectées : K5, K8, K12 à K16, K19, K20, K24, K26 ; « journal hors transaction » (L10) ; « nœud non vérifié » (L3).
- Effets annoncés, tous constatés par les essais :
  - M3-K-3, M3-K-4, M3-K-5, M3-K-6, M3-K-7, M3-K-9 et M3-K-10 ;
  - limite « références détectées, jamais corrigées » ;
  - « copie complète » présentée à l'écran.
- Horodatages : réception à 12:57Z (déclencheur `fired_at` 12:56:58) ; `721729f` 13:17:41 ; `117e697` 13:18:12.
- Assemblage des cinq branches (coordination) : `exit=0`.

**Non revérifié [H]**
- « vitest 1728 réussis » sur la branche seule. Le calcul donne 1713 (`d1f6784`) + 13 nouveaux tests = 1726 (13 comptés avec `vitest list`) : écart de 2, non expliqué.
- « Playwright 68 ».

**Inexact ou incomplet**
- **Mutations.**
  - « K9/K10 » sont annoncées testées, mais K9 n'est pas détectable.
  - « K3 (M3-K-3) » : K3 désignait dans la revue le rejeu journalisé, pas M3-K-3.
- **M3-K-17.** « Sans bloquer la file » est vrai pour l'envoi. La réception peut bloquer tous les postes (LK3-1).
- **M3-K-11.** La conséquence du refus d'une heure future (refus définitif, LK3-2) n'est pas écrite.
- **`sync.register`.** Elle est permise à tout compte du poste, pas seulement au « titulaire d'un jeton » (LK3-9).
- **M3-K-1.** Des limites contradictoires restent dans la fiche (LK3-6).
- **ADR-K7 (EC-52).** Les trois options sont correctement décrites dans leur principe, et la limite (c) est bien présentée à l'écran. Mais :
  - il y a deux inexactitudes de fait (LK3-10) ;
  - les options ne sont pas complètes. À ajouter, sans en choisir une :
    - (d) état initial et `sync.join` **filtrés par les droits de lecture** du compte qui rejoint : réponse partielle à « qui voit l'audio » ;
    - (e) propager **seulement la conservation** (les suppressions), sans répliquer l'audio ;
    - (a′) exclure l'audio seul et garder les transcriptions, qui contiennent aussi la parole des participants.
  - l'option (a) ne dit pas qu'il faudrait purger les copies déjà faites (au point et sur les postes qui ont rejoint) ;
  - le filtre suppose une décision sur le format de sauvegarde ou sur l'ouverture du point : fichiers de la coordination (registre : `src/core/backup/format.ts` à COORD). La question K-12 est bien formée ; la décision reste à la coordination et au propriétaire.

## Verdict : levée sous réserves

Les réserves de sécurité M3-K-3 et M3-K-4 sont levées. M3-K-1, M3-K-2, M3-K-5, M3-K-6 et M3-K-8 sont levées, ainsi que les mineurs sauf M3-K-17, partiellement levé. Les précisions de M sont codées et vérifiées. Aucun chevauchement, aucun fichier hors attribution, et `verify` est vert sur l'assemblage (`exit=0`).

Deux réserves nouvelles sont à corriger à la prochaine relance :
- **LK3-1** : réception non bornée, qui bloque tous les postes ; défaut antérieur à la relance.
- **LK3-2** : refus définitif des écritures d'un poste dont l'horloge avance ; introduit par la relance.

Les mineurs LK3-3 à LK3-10 sont à traiter aussi.

## Suites données par la coordination (2026-09-29)

- **Intégration** : relance de K (`117e697`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  vérification, avec M, N, L et G ; `npm run verify` sur l'assemblage des cinq branches (K, M, N, L, G) : vitest 1 806 tests réussis, 7 ignorés ; e2e 71 réussis, 1 ignoré ; sortie 0. Migration `sync.0003_references` figée.
- **K-12 (EC-52)** : réponse `docs/coordination/reponses/REP-20260929-1545-K-12.md` : **option (a) retenue comme valeur
  prudente réversible** (audio et transcriptions propres au poste, jamais synchronisés), jusqu'à une décision du
  propriétaire sur le partage ; contrat complété par la coordination (`ReplicationDeclaration.stationFileDirs`,
  retrait générique des tables et dossiers propres au poste de tous les modules) ; LK3-10 (corrections de l'ADR-K7) et
  les options (a′), (d), (e) du relecteur transmises à K et consignées pour le propriétaire.
- **Relance suivante de K** : LK3-1 et LK3-2 (réserves), LK3-3 à LK3-9 (mineurs), LK3-10 ; retrait générique des
  données propres au poste (K-12) ; précisions N-8 (`extensions.panels`, `extensions.panelAction`) maintenant que N
  est intégré.
