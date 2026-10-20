Verdict : refusée

# Relecture adverse 3 de la construction CF1a (reprise 2 : code, essais, sécurité), 2026-10-20

**Objet.** Branche locale `cf1a-build` à `a46a5b12`, dans l'arbre `…/scratchpad/wt-cf1a`. La reprise 2 ajoute deux commits à
`ec55d083`, approuvé par la relecture 2 :
- `3778c2ea` : code et essais ;
- `a46a5b12` : fiche.

**Ce que j'ai relu.**
- `git diff ec55d083 a46a5b12` en entier : 9 fichiers.
- `relecture-2.md`, `reprise-2.md`, `scripts/defauts-reprise-2.py` et `defauts-reprise-2/bilan.txt`.
- Les sorties de la session qui portent la trace de R-5 b, dont `defauts-reprise-2/anciens/R7c-connexion-maybe.txt`, et les fichiers
  de calibrage du pic (`calibrage-pic*.txt`, `pic-code-corrige.txt`).
- Dans la fiche : §2.3 (« Bornes mémoire »), §2.5, §3.2 (points 1, 3, 6, 7 et 9, lignes R-1, R-3, R-4 a, R-5 c, R-6 et R-11 b),
  « Terminé », et l'entrée « Livraisons à intégrer ».
- `tests/helpers/profil-essais.mts`, `echelle-delais.mts` et `.github/workflows/recette-windows.yml` (profil lent, recette Windows).

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-3/`.

**Motif du refus.** Un défaut majeur reste : l'essai R-5 b (pic mémoire) **échoue sans défaut**.
- Je l'ai vu rouge sur le code livré, sans aucun défaut injecté, sous la charge des 41 fichiers des connecteurs (défaut 1).
- Il est aussi rouge dans deux passages où le défaut injecté ne touche pas la mémoire, dont un passage de la session elle-même,
  passé inaperçu.
- Il n'est pas introduit par la reprise 2 : il date de la reprise 1, et la relecture 2 ne l'a pas vu.
- Mais il rend `npm run verify` rouge par intermittence. Or le critère « Terminé » exige ce verify vert sur l'assemblage.

**Ce qui est acquis.**
- Les sept mineurs de la relecture 2 sont corrigés.
- Chaque essai ajouté échoue avec le défaut visé : I1 à I6, la sonde S1 et le défaut 7 sont tous rejoués rouges par moi, pour la bonne
  raison.
- Aucune régression de sécurité.
- Aucun essai incapable d'échouer.

**Les autres défauts sont mineurs :**
- défaut 2 : un défaut nouveau, introduit par la reprise 2. L'avertissement de coupure entre dans l'empreinte d'application, si
  bien qu'une colonne **non reliée** fait refuser l'application ;
- défaut 3 : la fragilité de R-6 « épuisé entre deux pages ». Je propose une correction déterministe, vérifiée ;
- défaut 4 : le compte des coupures n'est essayé qu'à 1.

Statut des affirmations : [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## Les sept mineurs de la relecture 2 : corrections et essais

Rejeu dans la copie `…/cf1a/sonde-r3`, faite par `git worktree add` de `a46a5b12`, puis retirée.

Pour chaque passage :
- remplacement exact, une seule occurrence exigée ;
- contrôle de types (`tsc -p tsconfig.node.json`) : code 0 pour chacun ;
- fichier d'essai entier ;
- rétablissement, puis `git diff --quiet HEAD` : vrai après chacun.

Le script est `…/cf1a/relecture-3/scripts/sonder3.py`. Les sorties sont sous `…/cf1a/relecture-3/defauts/` (`<id>.txt` et
`resultats.jsonl`) ; le journal est `…/cf1a/relecture-3/defauts-journal.txt`.

| Mineur (relecture 2) | Correction : juste ? | Défaut rejoué contre les essais livrés | Résultat [V] |
|---|---|---|---|
| 1. `offset-total`, total `null`, `""`, `false` ou `[]` lu comme 0 | Oui. `totalOf` n'accepte qu'un nombre fini ≥ 0 ou une chaîne de chiffres ; tout le reste rend le motif (`paging.ts:62-66, 90-91`) | **Sonde S1** : la forme exacte d'`ec55d083` (`Number(...)` et `Number.isFinite`) | **rouge**, 6 cas : `null`, `""`, `false`, `[]`, `-1`, `"1e3"`. Message : « expected { kind: 'end' } to deeply equal { kind: 'problem', … } ». Les 4 exigés y sont |
| 2. Clé d'une source et colonnes hors du descripteur sans essai | Oui (le code n'a pas changé, l'essai est ajouté à R-1, en création comme en modification) | **I5** (clé non contrôlée) | **rouge** : « création, clé « Adresse » : expected undefined to be 'VALIDATION' » |
| | | **I6** (colonne hors du descripteur) | **rouge** : « création, colonne « Inconnue » : expected undefined to be 'VALIDATION' » |
| 3. `source.pages` hors de l'empreinte, sans essai | Oui (cas W1 repris dans R-3) | **I1** (pages dans l'empreinte) | **rouge** : `PosError … ont changé depuis l'analyse` (l. 296) |
| 4. Budget de temps et `rateDecision` | Oui (deux cas dans R-6) | **I2** (contrôle de `budget.deadline` retiré) | **rouge** : « promise resolved … instead of rejecting » (l. 489) |
| | | **I3** (`rateDecision(quota, +∞)`) | **rouge** sur « attente demandée au-delà… » : attente de 5 s, puis l'autre motif (l. 501). Voir le défaut 1 : R-5 b est aussi rouge dans ce passage, sans lien avec I3 |
| 5. `descriptor-source.ts` sans essai | Oui (nouveau fichier `connectors-descriptor-source.test.ts`, `vi.mock` du catalogue et des descripteurs fournis) | **I4** (identifiant seul) | **rouge** : « expected [ { descriptor: … } ] to deeply equal [] » (l. 58) |
| 6. Documentation | Oui. Le point (3) est réécrit (cas de service rouge depuis la reprise 1) ; les comptes sont corrigés (65 défauts, 115 essais) | lecture | [V, lecture] |
| 7. Cellule coupée jamais signalée | La coupure est bien comptée et signalée, mais l'avertissement entre dans l'empreinte : voir le défaut 2 | **D7** (forme d'`ec55d083` : ni comptée ni signalée) | **rouge** : « expected +0 to be 1 » (l. 449) |

**Témoins de la relecture 2 sur le code livré [V].** W1 à W6 et S1 sont verts : 12 cas sur 12.

**Sortie** : `…/cf1a/relecture-3/temoins-code-livre.txt`. Le même fichier porte aussi mes témoins W7 (rouge, défaut 2) et W8 (vert).

**Défauts inventés sur le code de la reprise 2 [V].** Six des sept sont rouges sur les essais livrés, pour la bonne raison :

| Défaut | Résultat |
|---|---|
| J2 : budget contrôlé **après** l'échange | rouge : « aucune requête : expected [ { method: 'GET' … } ] » |
| J3 : `rateDecision` reçoit le budget entier (300 s) | rouge |
| J4 : coupures de la dernière page seulement | rouge : « expected +0 to be 1 » |
| J5 : total négatif accepté | rouge |
| J6 : total booléen lu comme nombre | rouge |
| J7 : `entryOfDescriptor` lu dans le catalogue sans `availableDescriptors` | rouge : « expected 'essai-rest' to be null » |
| J1 : compte des coupures figé à 1 | **passe les 508 essais** (défaut 4) |

**Essai incapable d'échouer : aucun trouvé.** Chaque cas ajouté par la reprise 2 est rouge avec son défaut, et avec au moins une
variante que j'ai inventée.

---

## Défauts

### 1. Majeur (essai instable, préexistant depuis la reprise 1, hors du diff de la reprise 2) : R-5 b (pic) échoue sans défaut

**Constat [V].** Cas « R-5 b (pic, relecture 1, défaut 6) », `connectors-rest.test.ts:421-436` :
- 16 pages de 1 Mio ;
- pic du tas et des tampons mesuré pendant la lecture ;
- meilleure de trois mesures, sous 6 Mio exigés.

J'ai trois rouges sans défaut qui touche la mémoire :

| Passage | Défaut injecté | Pics (Mio) | Sortie |
|---|---|---|---|
| Code livré, 41 fichiers des connecteurs et des fuites d'accès, avec un autre Vitest en même temps | **aucun** | 7,95 ; 7,78 ; 8,03 → 507 sur 508 | `…/cf1a/relecture-3/stabilite/D-charge-1.txt` |
| Ma sonde I3 (seule) | `rateDecision(quota, +∞)` : chemin du quota seulement, que R-5 b n'emprunte pas | 7,94 ; 7,05 ; 8,01 | `…/cf1a/relecture-3/defauts/I3-attente-hors-budget.txt` |
| Passage de la **session**, reprise 2 | R7c (classement d'un port fermé) : sans effet sur une lecture réussie | 10,93 ; 10,03 ; 10,00 | `…/cf1a/defauts-reprise-2/anciens/R7c-connexion-maybe.txt` |

Dans la sortie de la session, ce rouge est compté comme « rouge sur le cas attendu R-7 c », ce qui est exact. Le rouge en trop de R-5 b,
lui, n'est relevé nulle part.

**Mesures [V]**, dans `…/cf1a/relecture-3/stabilite/` :

| Situation | Meilleure mesure | Mesure isolée | Sortie |
|---|---|---|---|
| Seul, 8 passages du cas | 2,07 à 2,10 Mio | jusqu'à 9,26 Mio | `F-*.txt`, `F-pic.txt` |
| Processeur saturé (12 boucles actives sur 4 cœurs), 8 passages | 5,05 à 5,11 Mio, pour un seuil de 6 | | `G-*.txt` |
| Fichier entier, 6 passages seuls | verts | | `A-*.txt` |
| Fichier entier sous charge, 3 passages | verts | jusqu'à 10,96 Mio | `D-*.txt` |

Le calibrage de la session montre déjà le bruit, code corrigé compris : des mesures isolées de 7,04, 7,99 et 8,07 Mio
(`…/cf1a/pic-code-corrige.txt`), et des tampons de 7 à 10 Mio, que la lecture compte 10 ou 30 pages (`…/cf1a/calibrage-pic-2.txt`).

Le seuil de 6 Mio est donc **dans** la bande du bruit. La meilleure de trois ne protège que si un des trois tours est calme. Sous
charge, les trois tours sont corrélés.

**Conséquences.**
- `npm run verify` (exigé par « Terminé ») et l'étape « Unit and integration tests » de la recette Windows (`recette-windows.yml:161`,
  Vitest entier) deviennent rouges par intermittence.
- Le profil lent ne majore que des délais, pas un seuil de mémoire.
- Fréquence observée : 1 passage sur 5 sous la charge des 41 fichiers ; environ 1 sur 25 seul.

C'est la situation du précédent EC-58 / MC58-COORD : une durée affirmée sur une seule mesure, rouge sous la charge du verify. La
coordination y avait retenu : même remède **dès que l'un d'eux échoue**. Celui-ci a échoué trois fois.

**Pourquoi préexistant [P].**
- Le cas et le chemin mesuré sont inchangés depuis `ec55d083`. Seul `cut += page.cut` s'y ajoute, un entier.
- Le bruit est celui que la session a mesuré à la reprise 1.

Je ne l'ai pas re-mesuré sur `ec55d083`.

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-3/proposition/r5b-pic-40-pages.diff`. Sorties :
`…/cf1a/relecture-3/stabilite/P2-*.txt` et `P2-journal.txt`.

Principe :
- 40 pages au lieu de 16, budget de 5 × 10 Mio, seuil de 20 Mio ;
- le bruit des tampons ne grandit pas avec le nombre de pages (calibrage de la session) ;
- le défaut, lui, grandit d'1 Mio par page gardée.

Résultats, contrôle de types à 0 :

| Passage | Pics (Mio) | Résultat |
|---|---|---|
| Code livré, seul (2 passages) | jusqu'à 11,09 en mesure isolée | vert |
| Code livré, processeur saturé (4 passages) | meilleure de 5,12 à 5,14 ; isolée jusqu'à 8,14 | vert |
| Défaut nommé « corps gardés » | 38,15 à 41,45 | **rouge** |
| Défaut nommé « octets gardés » | 39,14 à 41,46 | **rouge** |

La marge passe de 2 fois au moins sous le seuil à 2 fois au moins au-dessus.

Variante plus forte, non jouée [P] : une observation déterministe de la libération.
- Envelopper `recordsOfPage` et l'échange, puis tenir un `WeakRef` du corps lu et des octets reçus de chaque page.
- Avant l'échange k (k ≥ 3), appeler `gc()` et exiger que les corps des pages < k - 1 soient collectés.

Il faut aussi mettre à jour le §2.3 et la ligne R-5 b du §3.2 (« 16 pages », « 6 Mio »), puis rejouer les deux défauts nommés.

### 2. Mineur (défaut nouveau, introduit par la reprise 2) : l'avertissement de coupure entre dans l'empreinte d'application ; une colonne non reliée fait refuser l'application

**Constat [V, lecture].**
- `recordsOfPage` compte les coupures de **toutes** les colonnes du descripteur, reliées ou non (`descriptor.ts:302-306`).
- L'analyse ajoute « Source : N valeur(s) … coupée(s) … » aux avertissements (`service.ts:1156-1158`).
- L'empreinte d'application hache `shown`, qui contient `warnings` (`service.ts:1361-1363`).

Conséquence : si une cellule d'une colonne **non reliée** franchit 10 000 caractères entre l'analyse et l'application, N change,
l'empreinte change, et l'application est refusée (`CONFLICT`). Cela contredit la règle de R-3 (§2.3 ; table du §3.2) : « champ non
relié changé entre analyse et application → application acceptée ».

C'est une régression par rapport à `ec55d083`, où la coupure était muette et hors de l'empreinte. L'avertissement, lui, est sans objet
pour une colonne non reliée : « une modification au-delà de cette longueur n'est pas vue » vaut pour toute modification d'une colonne
non reliée, coupée ou non. L'essai R-5 c lui-même se sert d'une colonne non reliée (« Étiquettes »).

**Preuve [V].** Témoin W7 : `…/cf1a/relecture-3/temoins/sonde-relecture-r3.test.ts`.
- Scénario : 3 tickets ; « Étiquettes » à 9 000 caractères ; analyse sans avertissement ; puis 12 000 caractères ; application avec
  l'empreinte de l'analyse.
- Sur `a46a5b12` : **rouge**. `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse`
  (`…/cf1a/relecture-3/temoins-code-livre.txt`).
- Contrôle, avertissement retiré (forme d'`ec55d083`) : W7 **vert**. Le seul rouge du fichier est alors W8, qui attend cet
  avertissement : c'est voulu (`…/cf1a/relecture-3/defauts/W7-controle-avertissement-retire.txt`).
- Correctif candidat, avertissement « Source : » filtré de `shown.warnings` dans l'empreinte : W7 et les 53 cas de
  `connectors-rest.test.ts` verts (`…/cf1a/relecture-3/defauts/W7-correctif-empreinte.txt`).

**Gravité.** Mineur : le refus va dans le sens sûr (rien n'est écrit, il suffit de relancer l'analyse), et le cas est rare. Mais c'est
un écart à une règle écrite et essayée, introduit par la correction elle-même.

**Correction attendue.**
- Voie préférée : ne compter que les coupures de l'identifiant et des colonnes reliées (`ctx.linked`). Le compte ne change alors que
  si la forme canonique change, et l'avertissement ne parle que de ce qui est synchronisé. R-5 c doit alors couper une colonne reliée.
- Voie minimale : garder l'avertissement hors de l'empreinte.
- Dans les deux cas : ajouter W7 à R-3, puis nommer et jouer le défaut « avertissement de coupure dans l'empreinte ».

### 3. Mineur (essai fragile) : R-6 « épuisé entre deux pages » dépend de l'horloge réelle ; une correction déterministe est proposée et vérifiée

**Constat [V, lecture].** Le cas (`connectors-rest.test.ts:492-494`) exige que la page 1 revienne avant 450 ms. Le serveur attend
300 ms (`rest-server.ts:83`) : il reste **150 ms** pour l'échange, le serveur, l'analyse du JSON et la boucle d'événements. Le serveur
tourne dans le même processus que la lecture.

Le défaut est d'un seul côté :
- une page 1 lente donne `['1']` au lieu de `['1', '2']`, d'où un faux rouge ;
- une page trop rapide est impossible (600 ms > 450 ms).

Le profil lent de la recette Windows majore les délais d'essai, mais **aucune** marge d'assertion (`profil-essais.mts` : « seul le
plafond de temps grandit, aucune assertion ne change »).

**Mesures [V].** Témoin `…/cf1a/relecture-3/temoins/sonde-relecture-r3-marge.test.ts` : même scénario, durée réelle de chaque page,
et cas livré rejoué tel quel.

| Situation | Dépassement au-delà de 300 ms (médiane, max) | Cas livré |
|---|---|---|
| Seul | 3 ms, 27 ms | 20 conformes sur 20 |
| Avec les 41 fichiers en même temps | 2 ms, 35 ms | 40 sur 40 |
| Processeur saturé (12 boucles actives sur 4 cœurs) | 4 ms, 84 ms | 20 sur 20 |

Sorties : `…/cf1a/relecture-3/stabilite/B2.txt`, `C2.txt` et `E.txt`.

Je n'ai pas vu d'échec sous Linux. Mais la marge descend à 1,8 fois le pire observé, sans facteur pour le poste lent.

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-3/proposition/r6-horloge.diff`.
- L'enveloppe de l'échange, déjà posée par le fichier pour R-5 b, appelle `seen.afterExchange?.()`.
- Le cas remplace `Date.now` par une horloge d'essai (`vi.spyOn(Date, 'now')`), avancée de 300 ms par échange. Le budget est de
  450 ms, sans `delayMs` et sans délai réel.
- `exchange` lit `Date.now` pour son propre délai : il reste entier, car l'horloge est figée pendant l'échange.

Résultats :

| Passage | Résultat |
|---|---|
| Code livré | **vert**, 53 sur 53 ; le cas dure environ 100 ms au lieu d'environ 700 ms |
| Avec I2 | **rouge** (« promise resolved ») |
| Avec la variante de la reprise 2, « budget contrôlé seulement avant la première page » | **rouge** |
| Avec J2 | **rouge** (« aucune requête ») |

Sorties : `…/cf1a/relecture-3/defauts/P1-r6-horloge-*.txt`.

Autre constat [V, lecture] : le cas « `Retry-After: 5`, 2 s restantes » affirme une durée inférieure à 1 500 ms. Cette marge est
large, et l'affirmation est redondante : avec I3 ou J3, le motif diffère déjà. C'est une information, sans correction demandée.

### 4. Mineur (essai partiel) : le compte des coupures n'est essayé qu'à 1

**Constat [V].** R-5 c n'a qu'une cellule coupée.
- Défaut inventé J1, avertissement figé à « 1 valeur(s) » : les 41 fichiers des connecteurs et des fuites d'accès passent, **508 sur
  508** (`…/cf1a/relecture-3/defauts/J1-compte-coupures-fige.txt`).
- Témoin W8, deux cellules coupées, sur deux pages : rouge avec J1, vert sur le code livré.

**Correction attendue.** Au moins deux coupures dans R-5 c, sur deux pages, et « 2 valeur(s) » exigé. On peut la faire avec la
correction du défaut 2.

### 5. Information : documentation de la livraison

- La fiche (« Livraisons à intégrer », Limites) ne dit rien de la marge de R-6 : seul `reprise-2.md` la signale. Elle ne dit rien non
  plus de l'instabilité de R-5 b.
- Les « 132 verts, trois passages » sont exacts. Ils ne disent rien de la stabilité sous charge (défaut 1).
- À reprendre avec les défauts 1 et 3.

L'information 8 de la relecture 2 (doublon comparé sur l'objet `source` rangé) est bien inscrite aux limites, et renvoyée à CF1b.

---

## Sécurité [V, lecture et essais]

- **Requêtes `GET` seulement.**
  - Le diff ne touche aucun appel d'échange.
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`.
  - R-1 et R-8 (« `GET` seulement ») sont verts dans tous mes passages du code livré.
- **Adresses.**
  - `allowedUrl`, la pagination et les redirections ne sont pas touchés.
  - `totalOf` ne change que la lecture du total, pas l'adresse suivante.
- **Secret.**
  - Le nouvel avertissement ne porte qu'un compte et la constante 10 000.
  - `statusProblem`, `jsonOf` et `scrub` sont inchangés.
- **Règle d'usage.** `assertUsable` et `usageContextFor` sont inchangés. Le nouvel essai l'exécute pour la première fois avec un
  descripteur, et J7 montre qu'il voit un contournement par le catalogue.
- **Aucune entrée activable hors essais.**
  - `PROVIDED_DESCRIPTORS = []`.
  - Aucune entrée de `catalog.ts` ne porte de `descriptor`.
  - Le `vi.mock` du catalogue reste dans son fichier d'essai (`pool: 'forks'`).
  - `git diff --stat 4cd5738a a46a5b12` est vide pour `src/core/contracts`, `src/core/access`, `src/core/connectors/catalog.ts`,
    `src/backend/db`, `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers` et `package.json`.
- **Zone.**
  - Les fichiers modifiés sont ceux de la ligne 1 du §3.5, et un essai `connectors-*` nouveau.
  - `lint:overlaps` : aucun chevauchement.

## Vérifications exécutées

Elles tournent dans la copie `…/cf1a/sonde-r3`, avec `TMPDIR=…/cf1a/tmp`.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/relecture-3/typecheck.txt` |
| `npm run lint:boundaries` | « conformes », code 0 | `…/cf1a/relecture-3/boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-3/overlaps.txt` |
| Les sept fichiers de CF1a (`--reporter=verbose`) | 132 verts sur 132 | `…/cf1a/relecture-3/cf1a-sept-fichiers-passage-1.txt` |
| 41 fichiers des connecteurs et des fuites d'accès, 5 passages sous charge | 4 fois 508 sur 508 ; **1 fois 507 sur 508** (R-5 b) | `…/cf1a/relecture-3/stabilite/C-charge.txt`, `C2-charge.txt`, `D-charge-{1,2,3}.txt` |
| `connectors-rest.test.ts` : 6 passages seuls, puis 3 sous charge | 9 fois 53 sur 53 | `…/cf1a/relecture-3/stabilite/A-*.txt`, `D-*.txt` |
| 21 passages de défauts, contrôles et propositions | voir plus haut | `…/cf1a/relecture-3/defauts/` |

Les scripts sont `…/cf1a/relecture-3/scripts/sonder3.py`, `stabilite.sh` et `pic-proposition.py`. Le journal de stabilité est
`…/cf1a/relecture-3/stabilite-journal.txt`.

## Nettoyage

- La copie `…/cf1a/sonde-r3` est retirée :
  - son `node_modules` était un dossier de liens vers `/home/user/project-os-desktop/node_modules` ; les liens et son cache `.vite` ont
    été supprimés avant le retrait ;
  - `git worktree remove --force`, puis `git worktree prune`.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`.
- `wt-cf1a` est propre, à `a46a5b12`. Je n'y ai fait aucune modification ni aucun commit.
- `/home/user/project-os-desktop` : `git status` est vide, et la date de `node_modules/.vite` est inchangée (12:28:16).
- Les boucles actives des mesures sont arrêtées : aucun processus restant.

## Points que je n'ai pas vérifiés [O]

- `npm run verify` et `npm run check` complets : non rejoués. Le défaut 1 laisse prévoir un rouge intermittent sur R-5 b.
- Les e2e : non rejoués. La reprise 2 ne touche ni l'interface ni les specs ; la session les a rejoués, 6 sur 6.
- Le comportement de R-5 b et de la marge de R-6 sous Windows : non mesuré, mesures sous Linux seulement, 4 cœurs.
- R-5 b sur `ec55d083` : non re-mesuré (préexistant [P], voir le défaut 1).
- Les 79 défauts nommés de la session : je n'en ai rejoué que ceux de la relecture 2 (I1 à I6, S1 et le défaut 7). Les autres sont
  relus dans `bilan.txt`, pas rejoués.

## Ce qu'il faut pour approuver

1. R-5 b rendu stable :
   - proposition `r5b-pic-40-pages.diff`, ou observation déterministe de la libération ;
   - les deux défauts nommés « corps gardés » et « octets gardés » rejoués rouges ;
   - plusieurs passages sous la charge des 41 fichiers, verts.
2. Défaut 2 corrigé, avec W7 dans R-3 et son défaut nommé joué.
3. Recommandé, sans en faire une condition : défaut 3 (`r6-horloge.diff`), défaut 4 et la mise à jour des limites de la livraison.
