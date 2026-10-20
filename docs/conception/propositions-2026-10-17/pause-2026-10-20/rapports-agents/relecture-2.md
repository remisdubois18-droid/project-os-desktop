Verdict : approuvée

# Relecture adverse 2 de la construction CF1a (code, sécurité, essais), 2026-10-20

**Objet.** Branche locale `cf1a-build` à `ec55d083`, dans l'arbre `…/scratchpad/wt-cf1a`. Elle compte cinq commits sur
`claude/chantier-cf-connecteurs` (`4cd5738a`, qui est aussi la base de fusion) :
- `f1546f38`, `0ab7bf6e` et `fe28be54` : construction ;
- `f859ffa3` et `ec55d083` : reprise 1.

**Ce que j'ai relu.**
- Le diff entier depuis `4cd5738a` : 31 fichiers.
- `construction.md`, `reprise-1.md`, `relecture-1.md` et `defauts-injectes.md`.
- Les scripts `scripts/defauts.py`, `defauts-reprise-1.py` et `jouer.py`, ainsi que `defauts-reprise-1/resultats.jsonl`.
- Dans la fiche : §2.3 à §2.6, §2.18, le bloc CF1a du §3.2 (table et « Terminé »), la ligne 1 du §3.5, la liste « Fichiers des
  tranches prêtes », l'entrée « Livraisons à intégrer » et l'annexe « Relecture d'architecte de la v13, tour 3 (finition 2) ».

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-2/`.

**Motif de l'approbation.**
- Aucun défaut bloquant ni majeur.
- **Aucun essai incapable d'échouer** :
  - les six corrections du tour 3 sont faites, et chacun de leurs défauts nommés, rejoué par moi, est rouge sur son cas, pour la
    bonne raison ;
  - les 65 défauts nommés consignés par la session sont tous rouges, et le seul qu'elle n'avait pas rejoué (N2b) est rouge chez
    moi ;
  - j'ai rejoué 13 défauts nommés, choisis parmi les plus douteux, et 2 variantes : tous rouges.
- Huit défauts mineurs restent (ci-dessous) :
  - six défauts plausibles que j'ai inventés passent les 491 essais livrés : ce sont des comportements écrits dans la fiche ou le code,
    mais jamais essayés (défauts 2 à 5) ;
  - un écart du code à la fiche (défaut 1) ;
  - deux points de documentation (défauts 6 et 7).

  Aucun ne touche la sécurité en CF1a. Je recommande de les traiter avant CF1b, qui rendra une source activable. Les défauts 2 et 5 en
  premier : ils gardent l'identité des enregistrements et l'entrée activable.

Statut des affirmations : [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## Défauts

### 1. Mineur (écart du code à la fiche) : `offset-total`, un total `null`, `""`, `false` ou `[]` est lu comme 0 et termine la liste

**Constat [V].**
- `paging.ts:79` lit `Number(pointerGet(body, totalPointer))`. Or `Number(null)`, `Number("")`, `Number(false)` et `Number([])` valent 0,
  et 0 est fini. Le test `Number.isFinite` passe donc, la condition `offset < total` est fausse, et `nextPage` rend `end`.
- Ce que disent les textes :
  - l'en-tête de `paging.ts` et le §3.2, point 3 : « total illisible → motif » ;
  - le §2.5 : « Liste incomplète […] : rien n'est conclu, aucune disparition déduite. L'analyse est refusée avec le motif. »
- Conséquence [P] : avec un descripteur `offset-total` et un serveur qui rend `"total": null`, la lecture s'arrête après la page 1.
  - Les enregistrements reliés des pages suivantes sont signalés « disparus », mais jamais supprimés (seule décision : garder).
  - Les nouveaux enregistrements des pages suivantes ne sont pas créés.
- Aucun descripteur fourni n'emploie ce genre en CF1a : le défaut ne se voit pas dans la version.

**Preuve [V].**
- Sonde S1 : `…/cf1a/relecture-2/temoins/sonde-relecture-r2-pagination.test.ts`, jouée sur le code livré, dans la copie.
- Résultat : 4 rouges sur 6. Les totaux `null`, `""`, `false` et `[]` rendent `end`. `undefined` et `"abc"` rendent bien un motif.
- Sortie : `…/cf1a/relecture-2/sonde-S1-total-illisible.txt`.

**Correction attendue.**
- N'accepter comme total qu'un nombre fini, ou une chaîne de chiffres. Toute autre valeur rend le motif.
- Ajouter ces quatre cas à R-4 a (`connectors-paging.test.ts`).
- Nommer et jouer le défaut « total non numérique lu comme 0 ».

### 2. Mineur (essai manquant) : les contrôles de `validate` propres à une source n'ont aucun essai ; l'identifiant distant comme clé n'est gardé que par eux

**Constat [V, lecture].**
- `service.ts:755` refuse une colonne des identifiants autre que « Identifiant ».
- `service.ts:760` refuse une colonne reliée que le descripteur ne lit pas. Le §3.2, point 9, l'exige : « `idColumn` égal à
  `SOURCE_ID_COLUMN` et chaque colonne reliée parmi `descriptorHeaders` ».
- Pour une source, le moteur ne contrôle pas la clé. `spreadsheet.ts:308` n'impose `UID` qu'à l'agenda (`calendar-incoming`).
- Dans les essais, toute création passe par `sourceCreateRequest`, qui fixe la clé. Aucun essai n'appelle donc `connectors.create` ni
  `connectors.update` avec une autre clé ou une colonne inconnue.
- Le §2.3, « Identité : identifiant distant exact, jamais rapproché par titre », n'est ainsi gardé, au niveau de l'API, que par une
  ligne sans essai.
- CF1b rendra le chemin de modification du formulaire atteignable (chemin `existing`, relecture 1, informations). La clé y viendrait
  du formulaire.

**Preuve [V].** Défauts inventés, joués dans la copie `sonde-r2`, avec contrôle de types à 0 :

| Défaut | Essais livrés (40 fichiers des connecteurs et des fuites d'accès) | Témoin |
|---|---|---|
| I5 : contrôle de la clé neutralisé (`… && idColumn === ''`) | 491 verts sur 491 | W5 rouge : `connectors.create` avec `idColumn: 'Adresse'` est **accepté** (« expected undefined to be 'VALIDATION' ») |
| I6 : contrôle des colonnes reliées neutralisé | 491 verts sur 491 | W6 rouge : création avec une colonne « Inconnue » acceptée |

Sorties : `…/cf1a/relecture-2/defauts/I5-colonne-identifiants-libre.txt` et `…/I6-colonne-hors-descripteur.txt`. Le témoin est
`…/cf1a/relecture-2/temoins/sonde-relecture-r2.test.ts`, cas W5 et W6.

**Correction attendue.**
- Ajouter à R-1 (ou à R-9 b) les cas W5 et W6, en création comme en modification (`connectors.update` qui change la clé), avec leurs
  motifs exacts.
- Nommer et jouer les défauts « clé d'une source non contrôlée » et « colonne hors du descripteur acceptée ».

### 3. Mineur (essai manquant) : « `source.pages` hors de l'empreinte d'application » est écrit, mais aucun essai ne le voit

**Constat [V].**
- Le §2.3 et le §3.2, point 9, excluent de l'empreinte `source.quotaRemaining` **et** `source.pages`. La construction le présente
  comme un écart voulu (« le découpage des pages n'est pas une donnée »).
- Le cas « quota qui baisse » garde le défaut du quota. Mais aucun cas ne change le nombre de pages sans changer les enregistrements
  retenus.
- Le cas « pages rendues dans un autre ordre » garde 2 pages.
- Le cas réel visé par le §2.4 : GitHub, où des demandes de fusion, écartées par `skipIf`, s'ajoutent entre l'analyse et
  l'application.

**Preuve [V].**
- Défaut inventé I1 : `pages` remis dans l'empreinte, le quota restant exclu. C'est la première correction naturelle du défaut 1 du
  tour 3.
  - Essais livrés : 491 verts sur 491.
  - Témoin W1 : 3 tickets sur 2 pages, puis deux demandes de fusion ajoutées après l'analyse (3 pages, mêmes 3 enregistrements
    retenus). Il est rouge : `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse`.
- Avec le code livré, W1 est vert : l'application est acceptée.
- Sortie : `…/cf1a/relecture-2/defauts/I1-pages-dans-empreinte.txt`.

**Correction attendue.**
- Ajouter le cas W1 à R-3.
- Nommer et jouer le défaut « nombre de pages dans l'empreinte ».

### 4. Mineur (essai manquant) : le budget de temps de la lecture (5 min, §2.5) et son usage par `rateDecision` ne sont pas essayés dans le moteur

**Constat [V].**
- `rest.ts:67` arrête la lecture quand le budget de temps est épuisé.
- `rest.ts:72` passe le temps restant à `rateDecision`.
- R-6 n'essaie la règle « dans le budget » que sur la fonction pure (`connectors-rate-limit.test.ts`, « attente plus longue que le
  budget restant → arrêt »).
- Aucun essai du moteur ne donne un budget court.

**Preuve [V].** Défauts inventés :

| Défaut | Essais livrés | Témoin |
|---|---|---|
| I2 : contrôle `budget.deadline` retiré de `readRest` | 491 verts | W2 rouge : avec un budget déjà épuisé, la lecture réussit (« promise resolved … instead of rejecting ») |
| I3 : `rateDecision(quota, +∞)` dans `readRest` | 491 verts | W3 rouge : `Retry-After: 5` avec 2 s restantes. La lecture attend 5 s, puis s'arrête sur un autre motif (« temps de lecture épuisé ») au lieu de « il demande d'attendre 5 s » |

Sorties : `…/cf1a/relecture-2/defauts/I2-budget-temps-ignore.txt` et `…/I3-attente-hors-budget.txt`.

**Correction attendue.**
- Ajouter W2 et W3 à R-6, ou à R-5.
- Nommer et jouer les deux défauts.

### 5. Mineur (essai manquant) : `descriptor-source.ts` n'est appelé par aucun essai ; sa comparaison de version peut disparaître sans rien casser

**Constat [V].**
- Les essais du moteur injectent leur propre `UsageContext`. Le contexte par défaut du service, `usageContextFor` et
  `availableDescriptors` (§3.2, point 7 : « même identifiant et même version »), n'est donc jamais exécuté avec un descripteur.
- `PROVIDED_DESCRIPTORS` est vide en CF1a.
- R-11 b garde la même règle **côté écran** (`source-choice.ts`), pas côté service.
- Or c'est ce fichier qui décide, dans le produit, quel descripteur la règle d'usage et la lecture emploient. Il prépare l'entrée
  activable de CF1b.

**Preuve [V].**
- Défaut inventé I4 : `d.id === ref.id` seul, à `descriptor-source.ts:34`.
  - Essais livrés : 491 verts sur 491.
  - Témoin W4 : il remplace le catalogue et les descripteurs fournis par `vi.mock`, comme R-11 d. Il est rouge : avec une entrée en
    version 1 et un descripteur en version 2, le descripteur est rendu (« expected [ { descriptor: … } ] to deeply equal [] »).
- Sortie : `…/cf1a/relecture-2/defauts/I4-version-non-comparee-service.txt`.
- Témoin : `…/cf1a/relecture-2/temoins/sonde-relecture-r2-descripteurs.test.ts`.

**Correction attendue.**
- Ajouter W4 (fichier unitaire de CF1a).
- Nommer et jouer le défaut « version non comparée par le service ».
- CF1b pourra y ajouter l'essai déjà demandé par la relecture 1 : chaque descripteur fourni passe `parseDescriptor`.

### 6. Mineur (documentation) : l'entrée « Livraisons à intégrer » garde une phrase contredite par la reprise 1

**Constat [V, lecture].** La fiche, l. 4143-4144 (point (3) des « Défauts du tour 3 corrigés »), dit : « R-3 b unitaire sur
`canonicalSource` (rouge avec « forme canonique réduite à l'identifiant », le cas de service **restant vert avec ce défaut**, comme
annoncé) ». Or :
- la reprise 1 a rendu ce cas de service rouge (paragraphe « Reprise 1 », point (1)) ;
- je l'ai constaté (N3 ci-dessous).

La coordination lirait deux affirmations contraires dans le même paragraphe. Les comptes diffèrent aussi :
- l'entrée et `reprise-1.md` disent « 64 défauts distincts » ;
- `defauts-reprise-1/resultats.jsonl` porte 65 identifiants distincts, tous rouges ;
- `reprise-1.md` dit « 114 verts » pour les six fichiers de CF1a ; j'en compte 115, trois fois (`…/cf1a/relecture-2/cf1a-six-fichiers-passage-{1,2,3}.txt`).

**Correction attendue.**
- Réécrire le point (3) au présent de la reprise : cas de service rouge avec ce défaut, dans `canonicalSource` comme par le service.
- Corriger les deux comptes.

### 7. Mineur (code et documentation) : une cellule coupée à 10 000 caractères n'est jamais signalée, contrairement au commentaire de `SOURCE_CELL_MAX`

**Constat [V, lecture].**
- `descriptor.ts:24-25` dit : « au-delà, la valeur est coupée et la coupure signalée ».
- `recordsOfPage` compte bien les coupures (`cut`), mais `readRest` ne lit jamais `page.cut` (aucune occurrence dans `rest.ts`).
- La coupure est donc silencieuse. Une colonne reliée qui ne change qu'au-delà du 9 999e caractère ne change pas non plus la forme
  canonique [P].
- La fiche ne demande que des « cellules bornées » : c'est un écart au commentaire, pas à la fiche.

**Correction attendue.** Deux voies :
- signaler la coupure (avertissement de l'analyse, compte par lecture), avec un essai ;
- ou corriger le commentaire et écrire la limite dans la fiche (§2.3, « Bornes mémoire »).

### 8. Information (non exécutée) : le doublon compare l'objet `source` rangé, pas la ressource lue

[P, lecture de `service.ts:776`] La comparaison `jsonEqual(other.source, remote.source)` inclut `version` et la forme exacte de
`filters`. Exemple : `filters: { labels: '' }`, que le formulaire laisse quand on vide un filtre (`RestSourceForm.tsx:21`), et
l'absence de `filters` lisent la même ressource, mais ne sont pas des doublons. Il en va de même pour deux versions rangées
différentes.

Sans effet en CF1a. À trancher avec CF1b : comparer les valeurs effectives (filtres non vides), sans la version.

---

## Corrections du tour 3, point par point (consigne de la tranche)

| Point | État | Preuve rejouée par moi |
|---|---|---|
| (1) Majeur : quota (et pages) hors de l'empreinte, cas R-3 rouge avec « quota dans l'empreinte » | fait | N1 rouge : `CONFLICT` sur « quota restant qui baisse », seul rouge (1 sur 48). Les pages, elles, ne sont pas essayées : défaut 3 |
| (2) R-5 a rouge avec son défaut malgré `planSheetSync` | fait : la borne de la lecture agit après la page 6, avant celle du plan | N2 rouge : les motifs de `planSheetSync` (« Le fichier contient 10 000 lignes… », « Le fichier réécrit compterait… ») remplacent celui de la lecture. N2b (variante nommée, non rejouée par la reprise 1) rouge : 10 requêtes au lieu de 6 |
| (3) R-3, second cas, capable d'échouer avec « forme canonique réduite à l'identifiant » | fait | N3 : 2 rouges, R-3 b unitaire et le cas de service de l'empreinte publiée (« colonne reliée « Titre » changée: expected 'f778b45a…' not to be 'f778b45a…' »). N3b (`linked: []`) rouge. N3c (lecture réutilisée) rouge sur le cas `CONFLICT` |
| (4) R-8 secret et garde de `run` | fait | N4 rouge (« not to contain 'jeton-essai-4242' »). Variante N4b, le jeton seul dans le seul motif du test : rouge. N5 rouge : `reasons` = [périmètre changé, première synchronisation] au lieu de [`SOURCE_MANUAL`] |
| (5) R-5 b : appels observés = requêtes reçues | fait | N6 rouge : « appels observés = requêtes reçues: expected +0 to be 11 » |
| (6) « Terminé » : chaque défaut nommé de chaque essai joué | fait | 65 identifiants dans `…/cf1a/defauts-reprise-1/resultats.jsonl`, tous `rouge: true`, `manquants` vide (relu par script). J'ai confronté la table du §3.2 ligne par ligne : chaque défaut nommé y a sa sortie. Le seul joué par la seule relecture 1 (N2b) est rejoué ici, rouge |

## Défauts nommés rejoués par moi (13, et 2 variantes)

Ils sont joués dans une copie, `git worktree add` de `HEAD` sous `…/cf1a/sonde-r2`, retirée ensuite. Le script est
`…/cf1a/relecture-2/scripts/sonder.py`.

Pour chaque défaut :
- remplacement exact, une seule occurrence exigée ;
- contrôle de types (`tsc -p tsconfig.node.json`) : code 0 pour chacun ;
- fichier d'essai entier ;
- rétablissement, puis `git diff --quiet HEAD` : vrai après chacun.

| Défaut | Essai | Résultat |
|---|---|---|
| N1 quota dans l'empreinte | R-3 | rouge (1 sur 48) |
| N2 borne de 5 000 non appliquée dans la lecture | R-5 a | rouge (motif de `planSheetSync`) |
| N2b borne contrôlée seulement après la dernière page (variante nommée) | R-5 a | rouge (10 requêtes) |
| N3 forme canonique réduite à l'identifiant (`canonicalSource`) | R-3 b et R-3 (service) | rouge (2) |
| N3b colonnes reliées non transmises (`linked: []`) | R-3 (service) | rouge |
| N3c lecture de l'analyse réutilisée à l'application | R-3 (`CONFLICT`) | rouge (10 rouges dans le fichier) |
| N4 `authorization: Bearer <jeton>` dans le motif d'un 401 | R-8 | rouge |
| N4b variante : jeton seul dans le motif du test | R-8 | rouge |
| N5 garde `SOURCE_MANUAL` absente de `run` | R-8 | rouge |
| N6 lecture par `exchangeTyped` | R-5 b | rouge (+0 contre 11) |
| N7 corps des pages gardés | R-5 b (pic) | rouge : pics de 14,96, 14,05 et 15,02 Mio, seuil 6 Mio |
| N8 page écartée par `skipIf` lue comme vide | R-4 a (moteur) | rouge |
| N9 plusieurs attentes par lecture | R-6 | rouge |

Sorties : `…/cf1a/relecture-2/defauts/N*.txt`, `…/cf1a/relecture-2/defauts/resultats.jsonl` et
`…/cf1a/relecture-2/defauts-journal.txt`.

## Défauts inventés (non nommés) : six, tous passent les essais livrés

| Défaut | Essais livrés : 40 fichiers des connecteurs et des fuites d'accès | Témoin de la sonde (vert sur le code livré) |
|---|---|---|
| I1 pages dans l'empreinte | 491 verts | W1 rouge (défaut 3) |
| I2 budget de temps ignoré | 491 verts | W2 rouge (défaut 4) |
| I3 `rateDecision` sans le temps restant | 491 verts | W3 rouge (défaut 4) |
| I4 version non comparée par `availableDescriptors` | 491 verts | W4 rouge (défaut 5) |
| I5 clé d'une source non contrôlée | 491 verts | W5 rouge (défaut 2) |
| I6 colonne hors du descripteur acceptée | 491 verts | W6 rouge (défaut 2) |

Témoins :
- sur le code livré : 6 verts sur 6 (`…/cf1a/relecture-2/temoins-code-livre-1.txt`) ;
- sources : `…/cf1a/relecture-2/temoins/` ;
- journal : `…/cf1a/relecture-2/defauts-journal-inventes.txt`.

**Premier passage invalide.** La partie « essais livrés » du premier passage des défauts inventés ne valait rien : les motifs de
fichiers n'étaient pas développés (« No test files found »). Elle est gardée sous `…/cf1a/relecture-2/defauts/passage-1-livres-invalide/`
et n'est pas comptée. J'ai corrigé le script, puis rejoué les six défauts. La première forme de I5 (`false && …`) ne passait pas le
contrôle de types ; elle est remplacée par une forme qui le passe.

Essais incapables d'échouer : **aucun trouvé**. Les six défauts inventés touchent des comportements sans essai. Aucun ne rend vide
un essai existant.

## Sécurité [V, lecture et essais rejoués]

- **Requêtes `GET` seulement.**
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`.
  - Pour une source, `applyRemote` rend la main avant `remotePut` et exige un passage à blanc sans contenu (sinon `INTERNAL`).
  - `applyCore` refuserait encore tout contenu à écrire sans `expectContent` (`CONFLICT`).
  - R-1 et R-8 exigent `GET` seulement, R-9 b aucune requête pour une forme refusée ; ils sont rejoués verts.
- **Adresses.**
  - Toute adresse autre que `remote.url` passe par `allowedUrl` avant l'envoi : même origine (schéma compris), aucun identifiant dans
    l'adresse, chemin sous la racine terminée par « / ».
  - Les redirections ne sont jamais suivies.
  - R-4 b et R-7 d sont rejoués verts, et leurs défauts nommés étaient rouges chez la session et chez la relecture 1.
- **Secret.**
  - Les motifs de `statusProblem` et de `jsonOf` ne reprennent ni corps ni en-tête.
  - Le service masque les erreurs de lecture, de test et de trace (`scrub`).
  - N4 et N4b sont rouges.
- **Règle d'usage.**
  - `testRemote`, `setPolicy`, `analyseAny`, `run` et `applyAny` appellent `assertUsable` avant toute lecture.
  - La règle et la lecture lisent le même `this.usage`.
  - Dans le produit, `ConnectorService` est construit sans contexte (`connectors/index.ts:18`), donc avec `usageContextFor(session)`.
- **Aucune entrée activable hors essais.**
  - `PROVIDED_DESCRIPTORS = []`.
  - Aucune entrée du catalogue ne porte de `descriptor`.
  - `carddav`, `git`, `ldap` et `feed` ont `implemented: false`.
  - Le choix « Depuis un outil » est absent de l'application assemblée (e2e R-12 vert).
  - `git diff --stat 4cd5738a…HEAD` est vide pour `src/core/contracts`, `src/core/access`, le catalogue, `docs/CONTRACTS.md`,
    `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers`, `package.json` et toute migration.

## Vérifications exécutées

Les commandes tournent avec `TMPDIR=…/cf1a/tmp`, sauf l'e2e.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` (wt-cf1a) | code 0 | `…/cf1a/relecture-2/typecheck.txt` |
| `npm run lint:boundaries` (wt-cf1a) | « conformes », code 0 | `…/cf1a/relecture-2/boundaries.txt` |
| `npm run lint:overlaps` (wt-cf1a) | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-2/overlaps.txt` |
| `npx vitest run tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts tests/integration/acces-fuites-*.test.ts` (sonde) | 40 fichiers, 491 verts, code 0 | `…/cf1a/relecture-2/rejeu-connecteurs-acces.txt` |
| Les six fichiers de CF1a, trois fois (stabilité du pic et des délais) | 115 verts sur 115, trois fois | `…/cf1a/relecture-2/cf1a-six-fichiers-passage-{1,2,3}.txt` |
| `node scripts/build.mjs` (sonde) | code 0 | `…/cf1a/relecture-2/e2e-build.txt` |
| `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` | **6 sur 6 verts**, code 0 | `…/cf1a/relecture-2/e2e.txt` |

Pour l'e2e :
- `TMPDIR=/tmp/cf1ar2`, retiré ensuite. Le `TMPDIR` long imposé fait échouer Chromium (« Socket path too long »), comme l'ont constaté
  la construction et la relecture 1.
- `ELECTRON_OVERRIDE_DIST_PATH=…/cf1a/electron-dist`.
- Vérification d'Electron 44.7.0 (`…/cf1a/relecture-2/electron-somme.txt`) :
  - SHA-256 de l'archive : `3ae7d5bd…555a`, identique à `node_modules/electron/checksums.json` ;
  - binaire désarchivé : `10a14d05…6564`, identique à celui de l'archive ;
  - 72 fichiers dans l'archive comme dans le dossier.

## Nettoyage

- La sonde `…/cf1a/sonde-r2` est retirée, `git worktree prune` passé. Son `node_modules` était un dossier de liens. Le cache de
  Vitest (`.vite`) a été écrit dans la sonde, puis supprimé.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`.
- `wt-cf1a` est propre, à `ec55d083`. Je n'y ai fait aucune modification ni aucun commit.
- `/home/user/project-os-desktop` : `git status` est vide et la date de `node_modules/.vite` est inchangée (12:28:16). Seule la
  métadonnée de l'arbre de sonde a été ajoutée puis retirée, comme la consigne le prévoit.

## Points que je n'ai pas vérifiés [O]

- `npm run verify` (suite e2e entière) et `npm run check` complet : je ne les ai pas rejoués. La construction et la reprise ont joué
  `npm run check` : 8 rouges d'environnement, identiques à la base. Le critère « Terminé » exige `npm run verify` sur l'assemblage :
  la livraison ne l'annonce pas.
- Les autres défauts nommés (52 sur 65) : j'ai relu leurs sorties et leurs remplacements (`scripts/defauts.py`), sans les rejouer.
- Conséquences du défaut 2 à l'analyse (clé « Adresse » ou colonne inconnue après création) : [P], non exécutées.
- Passage du §2.18 et du §3.2 en [V] dans la fiche : il revient à la session, après traitement ou acceptation des mineurs ci-dessus.
