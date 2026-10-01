# Vérification ciblée : correctif de la coordination 59e0cee (MC20-K-1, K-17)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-01 (vérification faite de 16:14 à 16:35 UTC environ).
- Tête vérifiée : `59e0cee` (branche locale `coord-k17`, commit du 2026-10-01T16:12:39Z), parent `0405748` (assemblage d'essai MC20). Comparaison à `0405748` pour le mode solo et les essais.
- Objet : constat **MC20-K-1** (revue de K : `rev-K.md`), demande **K-17** de K (option a). Le correctif :
  - `export-vsdx.ts` lit les dépendances par un appel imbriqué `ctx.app.call('portfolio.dependencies', …)` ;
  - `index.ts` est adapté (ligne de câblage ajoutée par la coordination, `1b3fa90`) ;
  - `dependency-graph.ts` réduit une extrémité masquée au seul libellé neutre ;
  - un test est ajouté : `tests/integration/portfolio-export-vsdx-droits.test.ts`.
- Responsables (registre, ligne `UC21.export-graphe`) : la coordination (COORD) pour `dependency-graph.ts`, `export-vsdx.ts` et `portfolio.exportDependenciesVsdx`. Le correctif ne touche aucun fichier de K. Il importe seulement les constantes de `core/access/masking.ts`.
- Légende : [V] vérifié (commande ou lecture de code), [H] hypothèse, [P] proposition.

## Commandes et résultats exacts

Environnement : `HOME`, `XDG_*` et `npm_config_cache` sont redirigés sous `$SP/gen/mc22/k17home` et `$SP/gen/mc22/npm-cache`. Vitest est lancé avec `--no-cache`.

| # | Commande | Où | Résultat |
|---|---|---|---|
| 1 | `git worktree add --detach $SP/rv21-k17 59e0cee` + lien `node_modules` ; `git diff 0405748 59e0cee` | dépôt (lecture) | 4 fichiers, +72 / −6 (diff conforme à la description) |
| 2 | `npx vitest run --no-cache tests/integration/portfolio-export-vsdx-droits.test.ts tests/integration/portfolio-export-vsdx.test.ts tests/integration/access-portfolio-export.test.ts tests/unit/portfolio-dependency-graph.test.ts tests/unit/formats-vsdx-writer.test.ts` | `rv21-k17` | **5 fichiers, 16 tests réussis** |
| 3 | Autres tests qui appellent l'export, le graphe ou le masquage (`grep -rln "exportDependenciesVsdx\|dependencyGraph\|maskDependenc\|MASKED_ITEM_LABEL"` dans `tests`) : seulement les 4 fichiers ci-dessus et `tests/e2e/portfolio-export-vsdx.spec.ts`. Lot élargi : `tests/integration/access*.test.ts`, `portfolio*.test.ts`, `tests/unit/portfolio*.test.ts`, `formats-vsdx-writer`, `formats-pieces` | `rv21-k17` | **24 fichiers réussis, 1 ignoré (bench) ; 120 tests réussis, 4 ignorés** |
| 4 | `npm run -s typecheck` | `rv21-k17` | code de sortie 0 |
| 5 | `npm run -s lint:boundaries` | `rv21-k17` | « Frontières d’architecture : conformes. », code 0 |
| 6 | `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/portfolio-export-vsdx.spec.ts` | `rv21-k17` (`df` : 17 Go libres) | build 0 ; **e2e 1/1 réussi** (2,3 s). `dist/` et `test-results/` supprimés ensuite |
| 7 | Essais du relecteur E1 à E6 (`$SP/gen/mc22/essais-COORD-K17.test.ts.txt`), `--silent=false --reporter=verbose` | `rv21-k17` | **6/6 réussis**. Journal : `rv21-k17-essais.log` |
| 8 | Mêmes essais sur le parent | worktree jetable `rv21-k17p` en `0405748` | **E1 et E2 en échec** : « XYZZY » (titre de Beta) dans le fichier. E5 : export réussi, fichier écrit avec les titres de Beta. Journal : `rv21-k17-essais-parent.log` |
| 9 | Mode solo, contenu des parties (`sha256` du texte de toutes les parties), parent et correctif | les deux worktrees | **identique** : `ba48320000809bef` (projet), `80f452c86f6ac363` (portefeuille, et `includeClosed`).<br>Le `sha256` des octets diffère d'une exécution à l'autre : l'heure de la ZIP vient de `new Date()` (`util/zip.ts:88`). Dans une même exécution, deux exports donnent le même `sha256` |
| 10 | 6 mutations (script `$SP/gen/mc22/rv21-k17-mut.py`), chacune suivie de `git checkout -- src` et de `git status --short` | `rv21-k17` | voir « Mutations » ; arbre propre après chacune |
| 11 | `git worktree remove --force` (×2), `git worktree prune` | dépôt | aucun worktree `rv21-k17*` restant ; dépôt principal sans modification |

## Points de la relance

### 1. Plus aucune fuite dans le fichier

**État : fait.** Preuves :

- **Fuite fermée.** [V] Avant le correctif, `0405748` écrivait les titres de Beta (E1 et E2 en échec). Après, plus rien :
  - essai **E1** : Lou lit seulement Alpha et exporte Alpha. Les paragraphes du fichier sont `["Page 1", "élément d’un projet non accessible", "A-1 — Action Alpha (Alpha)", "élément d’un projet non accessible", "A-2 — Seconde Alpha (Alpha)", "élément d’un projet non accessible", "1 conflit", "1 conflit"]`. Résultat : 5 nœuds, 3 liens ;
  - le texte de toutes les parties de l'archive ne contient pas les titres de Beta et Gamma, ni « BetaSecret » ou « GammaSecret », ni « supprimé », la date d'échéance, « clôturé » ou « archivé ». Il ne contient aucun identifiant d'objet ou de projet de Beta ou Gamma, ni l'identifiant ou le nom du propriétaire.
- **Type, statut, dates, auteur (`createdBy`), texte des conflits.** [V lecture] `dependency-graph.ts` n'écrit que `ref`, `title`, `projectName`, `deleted` et le **nombre** de conflits. Le type, le statut, les dates, `createdBy` et les messages de conflit ne sont jamais dans le fichier, avant comme après. L'écrivain (`vsdx-writer.ts`) remplace les identifiants des nœuds par des numéros de forme (`Element.1`…).
- **Amont masqué et aval masqué.** [V] E1 couvre les deux :
  - Alpha→Beta, lien possédé par Alpha ;
  - Beta→Alpha, lien entrant possédé par Beta.

  Les deux extrémités de Beta deviennent « élément d’un projet non accessible ».
- **Plusieurs éléments masqués distincts.** [V] E1 : trois objets de Beta donnent **trois nœuds distincts**, de même libellé. Les nœuds sont indexés par `itemId`, que le masquage garde (`dependency-graph.ts:28-29`). Aucune fusion n'a lieu, donc aucun lien n'est inventé.

  Deux nœuds de même libellé sont acceptables : le nombre d'objets distincts est déjà visible dans la réponse de l'onglet (identifiants gardés, MC20-K-2). Voir MC20-COORD-4.
- **Objet supprimé masqué.** [V] E1 : l'amont supprimé de Beta s'affiche sans « [supprimé] ». La branche masquée renvoie le libellé seul, avant le calcul de `tail`. La règle est donc plus stricte que l'onglet, où `deleted` reste (MC20-K-2).
- **Conflit sur un lien masqué.** [V] E1 : un amont en retard et un amont supprimé donnent seulement « 1 conflit » sur chaque lien. Aucun texte de conflit n'est écrit.
- **Portefeuille entier, compte qui lit tout l'espace sauf certains projets.** Le modèle n'a pas de restriction explicite (`decision.ts` : seulement des attributions). Le cas est donc approché par un compte « Max » : rôle `group: portfolio` sur l'espace et lecture sur Alpha seulement.

  [V] **E2** : export réussi (6 nœuds, 4 liens), page « Dépendances du portefeuille (flèches : amont → aval) ». Le lien Beta→Gamma apparaît entre **deux** nœuds masqués. Aucun secret ni identifiant dans le fichier.
- **Compte limité à un projet, export du portefeuille.** [V] E2 : Lou reçoit `FORBIDDEN` (capacité `portfolio.exportDependenciesVsdx`, `projectId: null`), et aucun fichier n'est écrit. Le test de K `access-portfolio-export` (message « accordée seulement sur le projet « Alpha » ») passe.
- **Nom de page quand `projectId` est donné.** [V] E1 : « Dépendances — Alpha (flèches : amont → aval) ». Le nom vient d'une extrémité du projet demandé (`export-vsdx.ts:35`). Ce projet passe le contrôle `optProject` et la même extrémité passe le masque, donc le nom est en clair seulement si le compte lit le projet.

  [V] **E6** : un compte a le groupe `portfolio` sur Alpha sans « Lire un projet ». La page s'appelle « Dépendances — projet non accessible » et tous les nœuds sont masqués, ceux d'Alpha compris. Aucune fuite ; c'est cohérent avec l'onglet (MC20-COORD-5).

### 2. Appel imbriqué : contrôles, filtre, effets de bord

**État : fait.** Preuves :

- **Contrôles et filtre.** [V lecture] `BackendApp.call` mène à `dispatcher.invoke` puis à `dispatch` (`backend-app.ts:192-193`) :
  - `dispatch` valide les paramètres avec le schéma de `portfolio.dependencies` ;
  - l'appel imbriqué a sa propre trame (`depth + 1`, même opération, `dispatcher.ts:150-153`) ;
  - `execute()` applique **tous les contrôles** (`guardApi` d'`access`, puis `check`) et **tous les filtres** (`filterResult` → `maskDependencies`) pour le compte courant (`ctx.app.profile()`, comme l'onglet) : `dispatcher.ts:208-238`.

  [V] La mutation M1 (lecture directe du service) est détectée.
- **Mode solo inchangé.** [V] Le contenu des parties est identique au parent pour le projet, le portefeuille et `includeClosed` (ligne 9). Hors du mode équipe, le contrôle et le filtre sont sans effet : `guardApi` sort si `!isTeam()`, `filterResult` aussi (`access/index.ts:78-89`, `service.ts:445`). L'e2e (mode solo) passe.
- **Journal, opération, `recordedAs`.** [V] E1 (équipe) et E3 (solo) : le nombre de lignes de **chaque table** de la base est identique avant et après l'export (`events` compris).

  [V lecture] Un appel imbriqué ne déclenche jamais la fin d'opération (`dispatcher.ts:176-181` : retour avant `operationEnd`). Le crochet de capture (`sync.journalCallEnd`) n'est appelé que si `op.transactions > 0`, ce qui n'arrive pas pour une lecture. Il n'y a pas de pile d'annulation dans le backend.

  `recordedAs` (K-15) n'est employé que par les écritures de décisions de propositions (`core/proposals.ts:484,512` ; `session.ts:51,289`), donc la lecture n'en crée aucun.

  `uncapturedReason` : l'export est déjà non capturable (`local-path`, `targetPath`). L'appel imbriqué ne change rien.
- **Trace de refus en double.** [V lecture] `catalog.ts:302-305` donne la même règle aux deux méthodes (`r(…, 'portfolio', optProject())`). Le second contrôle ne peut donc refuser que si le compte a la capacité d'export **sans** celle de lecture des dépendances. C'est le cas E5 : une seule trace, sous `portfolio.dependencies` (MC20-COORD-3).
- **`includeClosed` et `projectId` transmis à l'identique.** [V] Ils sont transmis seulement s'ils sont définis, et les schémas sont identiques (`contracts/api/portfolio.ts:302,309-315`). Les mutations M2 (sans `projectId`) et M3 (sans `includeClosed`) sont détectées par les tests du dépôt.
- **Frontières.** [V] `lint:boundaries` est conforme. Un module ne peut pas importer `access`. `core/portfolio` importe `core/access/masking` (logique pure).

### 3. Tests

**État : fait, avec une couverture partielle** (MC20-COORD-2). Preuves :

- [V] Les tests demandés, le lot élargi, le typage et l'e2e sont verts (lignes 2 à 6).
- [V] Le test nouveau ne couvre qu'un cas : un amont masqué, export d'un projet, un seul objet masqué. Il ne couvre pas l'aval masqué, l'objet supprimé masqué, le conflit, le portefeuille, ni plusieurs objets masqués. Mutations M5 et M6 non détectées (ci-dessous).

### 4. Libellé masqué reconnu par égalité de chaînes

**État : constat mineur** (MC20-COORD-1). Preuves :

- [V] **E4**, en mode solo. Un utilisateur crée le projet « projet non accessible » et deux objets titrés « élément d’un projet non accessible ». Les deux créations sont acceptées. L'export d'Alpha affiche alors ces deux objets **lisibles** comme masqués, sans référence ni projet, au lieu de « A-1 — élément d’un projet non accessible (projet non accessible) ». Au parent, la référence était affichée.
- Gravité réelle : **aucune perte de confidentialité**, puisque le mauvais classement ne fait que retirer de l'information. Les deux effets sont :
  - une perte de la référence et du statut « supprimé » pour l'objet usurpé, dans le fichier seulement ;
  - une tromperie possible : une personne qui écrit dans un tel projet peut faire croire, dans l'export d'un autre compte, à une dépendance vers un projet caché.

  Le cas inverse, un objet masqué non reconnu, est impossible : `maskEnd` pose les deux constantes, importées du même fichier.
- [P] Correction compatible avec les contrats existants : reconnaître le masque par la référence `end.ref === '—'`.
  - Cette référence est impossible pour un vrai objet. `items.ts:127-132` écrit toujours `${prefix}-${seq}`, et c'est le seul chemin d'insertion (`items.ts:162-168`). Les extrémités prennent `item.ref` (`core/portfolio/dependencies.ts:22`).
  - Le mieux est un prédicat pur `isMaskedEnd(end)` exporté par `core/access/masking.ts`. Ce fichier est à K : la coordination le demande à K, ou met le test de la référence dans sa propre condition en attendant.
  - À plus long terme, un champ `masked?: true` dans `DependencyEnd` (changement de contrat de la coordination) réglerait aussi MC20-K-2 dans l'onglet.
  - Ajouter un test avec un objet lisible titré comme le libellé.

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC20-COORD-1 | mineur | **Masque reconnu par égalité de chaînes, donc usurpable.**<br>[V] E4 : un objet lisible titré « élément d’un projet non accessible », dans un projet nommé « projet non accessible », est écrit comme masqué : sans référence ni projet, sans « [supprimé] ».<br>[V] Mutation M5 (condition sur le seul titre) non détectée.<br>Aucune fuite ; perte d'information et tromperie possible, dans le fichier seulement | [P] Reconnaître le masque par `end.ref === '—'` (impossible pour un vrai objet : `items.ts:127-132`). Idéalement par un prédicat `isMaskedEnd` de `masking.ts` (demande à K), ou par un champ `masked` au contrat (avec MC20-K-2). Test d'un objet lisible titré comme le libellé |
| MC20-COORD-2 | mineur | **Couverture du test nouveau partielle.**<br>Ne sont pas couverts : l'aval masqué, l'objet supprimé masqué, le conflit sur un lien masqué, l'export du portefeuille avec des extrémités masquées, plusieurs objets masqués distincts.<br>[V] Mutation M6 (« [supprimé] » ajouté au libellé masqué, fuite du statut supprimé) non détectée par les tests du dépôt, détectée par E1 et E2 | [P] Ajouter au test les cas E1 et E2 (assertions sur le texte de toutes les parties), dans `portfolio-export-vsdx-droits.test.ts` |
| MC20-COORD-3 | information (amélioration, effet de bord à écrire) | **Capacité « Exporter le graphe » seule.**<br>[V] Avant (`0405748`), un rôle qui accordait **seulement** `portfolio.exportDependenciesVsdx` sur l'espace laissait exporter tout le graphe en clair. E5 au parent : fichier écrit avec les titres. C'était une voie de fuite.<br>Après : `FORBIDDEN` par l'appel imbriqué. Message : « … n’a pas la permission « Lire les dépendances » (portfolio.dependencies) sur le projet « (projet non visible) » … ». Une trace est écrite (`events` +1), sous `portfolio.dependencies`.<br>L'explication d'un rôle (« Exporter… accordée ») ne dit pas que la lecture des dépendances est aussi exigée | [P] Écrire dans le commentaire du catalogue (`catalog.ts:303-305`) et dans l'aide des rôles que l'export exige aussi « Lire les dépendances ». Aucun changement de code nécessaire |
| MC20-COORD-4 | information | **Structure gardée dans le fichier.**<br>Le fichier garde le nombre d'objets cachés distincts, les liens entre **deux** objets cachés (E2 : lien Beta→Gamma dans l'export du portefeuille de Max) et le nombre de conflits de ces liens.<br>C'est conforme à MC19-K-8 (« rien n'est retiré »), et l'onglet en montre autant | [P] Décision de la coordination, réversible : retirer de l'onglet et du fichier les liens dont les deux extrémités sont masquées, puisqu'ils n'apprennent rien d'utile au compte. Sinon, garder et l'écrire comme limite |
| MC20-COORD-5 | information (préexistant, domaine de K) | [V] E6 : un compte qui a le groupe `portfolio` sur Alpha sans « Lire un projet » obtient une page « Dépendances — projet non accessible ». Tous ses nœuds sont masqués, ceux d'Alpha compris.<br>Le masque suit `projects.get` seul, sans `readsWithin`, alors que `projects.list` garde aussi les lectures plus étroites (`access/service.ts:459`). Aucune fuite | Aucune pour ce correctif ; à signaler à K (cohérence avec `projects.list`) |
| MC20-COORD-6 | information (documentation) | La fiche de K garde K-17 « en attente d'une réponse » (`K-collaboration.md:408`). Le commentaire de `maskDependencies` (`access/service.ts:484-485`, fichier de K) dit encore « à employer aussi par l'export ».<br>Le correctif retient l'option (a) **autrement que par l'appel proposé** : appel imbriqué au lieu de `accessService(session).maskDependencies(...)`, imposé par les frontières. Le résultat est équivalent et applique en plus le contrôle | [P] La coordination consigne sa réponse à K-17 (option a, appel imbriqué, raison : frontières) et la suite de MC20-K-1 ; K met son commentaire à jour au prochain lot |

## Mutations

Chaque mutation est faite par `rv21-k17-mut.py`, puis le code est restauré par `git checkout -- src` ; `git status --short` est vide (hors fichier d'essai non suivi) après chacune.

Tests du correctif rejoués : `portfolio-export-vsdx-droits`, `portfolio-export-vsdx`, `access-portfolio-export`, `unit/portfolio-dependency-graph`. Essais du relecteur rejoués à part.

| N° | Mutation | Tests du dépôt | Essais du relecteur |
|---|---|---|---|
| M1 | Lecture directe du service (`PortfolioService.dependencies`) au lieu de l'appel imbriqué | **détectée** (droits : 1 échec) | détectée (E1, E2) |
| M2 | `projectId` non transmis | **détectée** (3 échecs : droits, export projet, K-7) | détectée (E1) |
| M3 | `includeClosed` non transmis | **détectée** (projets clôturés, MC18-VSDX-4) | non (pas de projet clos dans les essais) |
| M4 | Branche « libellé masqué seul » retirée | **détectée** (droits) | détectée (E1, E2 : « [supprimé] ») |
| M5 | Condition réduite au titre (sans `projectName`) | **non détectée** | non détectée (E4 n'affirme rien) → MC20-COORD-1 |
| M6 | Libellé masqué suivi de « [supprimé] » si l'objet est supprimé | **non détectée** | détectée (E1, E2) → MC20-COORD-2 |

Bilan : 4 détectées sur 6 par les tests du dépôt. Les deux non détectées portent sur des cas que le test nouveau ne contient pas.

## Vérité du compte rendu

Il n'y a pas de fiche pour ce correctif. Le compte rendu est le message du commit `59e0cee` (16:12:39Z), comparé aux faits :

- « L'export lit désormais les dépendances par l'API (appel imbriqué de `portfolio.dependencies`) : contrôles et filtre des résultats de K appliqués, comme pour l'onglet » : **vrai**. [V] Lecture du dispatcher, M1, E1.
- « Un compte qui ne lit pas un projet n'en retrouve ni le titre, ni la référence, ni le nom dans le fichier ; le lien reste, vers « élément d'un projet non accessible » » : **vrai**. [V] E1, E2.
- « Le module ne peut pas importer celui des droits (frontières) » : **vrai**. [V] `documents/vsdx.ts:7` pose la même règle ; `lint:boundaries` est conforme.
- « Test en mode équipe : contenu de chaque partie de l'archive inspecté ; deux mutations détectées (lecture directe du service, libellé masqué brut) » : **vrai**. [V] M1 et M4 sont détectées par le test nouveau, qui lit toutes les parties (`everything()`). Le test ne couvre qu'un cas (MC20-COORD-2).
- Rien n'est annoncé comme « terminé » sur le produit assemblé. Le typage, les tests ciblés et l'e2e de l'export sont verts sur `59e0cee`. `npm run verify` n'a pas été lancé (consigne : la coordination le lance).

## Verdict : levée

MC20-K-1 est levée. Le fichier `.vsdx` exporté en mode équipe ne contient plus rien d'un projet que le compte ne lit pas : ni titre, ni référence, ni nom de projet, ni identifiant, ni statut « supprimé ». Les cas suivants sont vérifiés :

- export d'un projet ;
- export du portefeuille ;
- aval et amont masqués ;
- plusieurs objets masqués ;
- objet supprimé ;
- lien en conflit.

Le refus du portefeuille pour un compte limité à un projet est maintenu. Le mode solo est inchangé (contenu identique). L'appel imbriqué passe par les contrôles et le filtre sans effet en base. Le typage, les frontières, les tests ciblés et l'e2e sont verts.

Il n'y a ni bloquant ni réserve. Deux mineurs sont à traiter au prochain lot de la coordination :

- MC20-COORD-1 : masque reconnu par chaînes, donc usurpable, sans fuite ;
- MC20-COORD-2 : test nouveau trop étroit, mutation M6 non détectée.

S'ajoutent quatre informations (MC20-COORD-3 à 6), dont une voie de fuite par la capacité d'export seule, fermée par le correctif. Les résidus MC20-K-2 (`projectStatus`, `deleted`, identifiants) n'atteignent pas le fichier. Ils restent dans la réponse de l'onglet, qui relève de K.

## Suites données par la coordination (2026-10-01)

- **Intégré** (`59e0cee` relu, repris à l'identique sur l'assemblage réel en `d7191dc` : même `git patch-id` ; verdict « levée ») : MC20-K-1 levé dans le produit assemblé ; demande K-17 de K close (option (a), par appel imbriqué).
- **MC20-COORD-1 et -2 (mineurs) : corrigés par la coordination** (`a87f272`) : l'extrémité masquée est reconnue aussi à sa référence « — » (un homonyme lisible garde sa référence) ; tests de l'aval masqué et d'un objet supprimé masqué ajoutés ; deux mutations détectées. Un prédicat `isMaskedEnd` dans `masking.ts` (fichier de K) ou un champ `masked` au contrat reste possible avec MC20-K-2.
- **Informations** : MC20-COORD-3 (un rôle « exporter » seul est désormais refusé par la lecture des dépendances) : à écrire dans le catalogue des droits par K ; MC20-COORD-4 (liens entre deux objets cachés gardés dans l'export du portefeuille) : conforme au choix MC19-K-8, gardé ; MC20-COORD-5 (groupe portefeuille sans « Lire un projet » : tout masqué) et MC20-COORD-6 (fiche de K, commentaire de `maskDependencies`) : transmis à K.
