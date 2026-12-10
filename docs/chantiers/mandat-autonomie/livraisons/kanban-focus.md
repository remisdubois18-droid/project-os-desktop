# Livraison kanban-focus — déplacer une carte au clavier juste après en avoir rangé une autre (mandat D-288, vague 8, CH-363)

- Branche `claude/mandat-kanban-focus`, base `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`).
- Relance 1 (moment C) appliquée : consigne `consignes/kanban-focus-relance1.md` de `a072a5b719ee600987b57900993f09b3582b4dbd`,
  fusionnée dans la branche (`3fd62b633384e7db8eb4bb04c0a6b85c316d8912`, sans conflit, aucun de mes fichiers touché).
- Relance 2 (relecture de conformité, note seulement) : consigne `consignes/kanban-focus-relance2.md` de `c2b323dbd`, fusionnée dans
  la branche ; aucun changement de code.
- Consigne : `docs/chantiers/mandat-autonomie/consignes/kanban-focus.md` ; cadrage A6 de `cadrage/v8-inventaire-reste.md`.
- Données fictives (Claire, « Refonte du site »). Statut : **livré sur la branche, non intégré**. La tranche ne sera terminée qu'après
  intégration et vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Au clavier, Claire range une carte (Alt + flèche), passe tout de suite à une autre carte et change son statut (Alt + →). C'est la carte
qu'elle a choisie qui change de colonne, et le message vocal le dit. Le focus reste sur cette carte, même si le tableau se redessine
entre-temps : rechargement tardif, fiche modifiée ailleurs, retour lent de l'écriture précédente ou d'un archivage. Si elle presse
Alt + flèche pendant que le geste précédent se recharge encore, la touche est ignorée comme avant, mais ce n'est plus silencieux : le
message vocal dit « Déplacement en cours : réessayez dans un instant. »

## Cause établie (avant toute correction)

**Défaut du produit**, dans `KanbanView.tsx`. Après un geste au clavier, la vue garde pendant 2,5 s un « focus en attente »
(`pendingFocus`) sur la carte déplacée. L'effet qui le sert s'exécute **à chaque rendu**. Il ne l'abandonnait que si le focus sortait
**de toutes les cartes**. Conséquence : si Claire place le focus sur **une autre carte** dans ces 2,5 s, n'importe quel rendu rend le
focus à l'ancienne carte. La touche suivante part alors de l'ancienne carte, pas de celle que Claire a choisie.

Le défaut a trois voies :

1. **Rangement dans la colonne** (Alt + ↑/↓, puis focus sur une autre carte) : le focus en attente de T-4 survit au choix de T-2.
2. **Changement de colonne** (Alt + ←/→, ou rangement vers une colonne libre) : `place` et `useStatusDrop.onDone` reposent le focus en
   attente **après** leur écriture (`await`), donc après le choix d'une autre carte. Relevée par la relecture de la session.
3. **Archivage** (relance R3) : `archiveCard` pose le focus en attente sur la voisine **après** `await archive.archive(...)`. Si Claire
   a choisi une autre carte entre-temps, la voisine lui reprend le focus.

**Preuve.** Le parcours e2e `tests/e2e/mandat-kanban-focus.spec.ts` provoque le rendu au moment voulu, sur l'application construite :
- **Essai 2** : la fiche d'une autre carte est modifiée.
- **Essais 3 et 5** : l'écriture est retenue sur le canal du pont, côté processus principal, par l'aide `hold`. C'est le même procédé que
  `mandat-l3-5-point`.

Sur la base, la carte qui a le focus est **T-4 au lieu de T-2** :
- 20 rouges sur 20 pour l'essai 2 ;
- 20 rouges sur 20 pour l'essai 3.

Pour la voie 3, la mutation M4, qui revient à l'ancien code d'archivage, fait rougir l'essai 5 : « Received: "T-3" ».

**Hypothèse de l'inventaire, `keyLock`.** Elle est écartée pour le rouge observé :
- Le verrou est lié à l'identité de `ctx.items`.
- L'essai l3-6 attend l'ordre rechargé (`cardsIn`, l. 151), qui vient de ce même `ctx.items` rechargé.
- Le verrou est donc libéré avant Alt + →.

La touche ignorée en silence pendant le verrou est un autre défaut. Il est traité par R2 (ci-dessous).

**Le rouge isolé de l'assemblage `5219a2524`.** Le lien avec ce rouge est **probable, non prouvé**, et la coordination ne le clôt pas
comme établi.
- Sous charge, la course naturelle n'a pas été reproduite ici (voir les chiffres).
- Le mécanisme est le seul chemin trouvé qui fait partir la touche d'une autre carte, ce qui laisse T-2 « À faire ».
- Depuis R1, si l'échec revenait, l'attente unique de l'étape l3-6 le dirait dans son message, par exemple
  `['a_faire', 'en_cours']` si la touche est partie de T-4.

## Correction (KanbanView.tsx, clavier et focus seulement)

- **`onFocus` sur `.kanban-wrap`** : quand le focus arrive dans une carte **autre** que celle du focus en attente, celui-ci est abandonné.
- **`claimFocus(id, from = id)`** remplace les poses tardives : `place`, `useStatusDrop.onDone` et, pour R3, `archiveCard`, avec
  `from` égal à la carte archivée. Il ne repose le focus en attente que si l'élément actif n'est pas dans une carte autre que `id` et
  `from`. Il peut donc être sur le corps de la page, sur la carte du geste, sur la carte archivée, dans une fenêtre ou sur un contrôle
  hors carte.
- **`cardIdOf(el)`**, aide locale (R4) : identifiant de la carte qui contient un élément. Elle remplace les deux
  `closest('.kanban-card')` dupliqués.
- **R2.** La touche ignorée pendant le verrou est annoncée dans la zone d'état du tableau (`kanban-live`) : « Déplacement en cours :
  réessayez dans un instant. » Le verrou reste. Aucune feuille de style n'est ajoutée.
- **Inchangé :**
  - `keyLock` (aucune garde retirée) ;
  - la pose synchrone du geste (`onCardKey`) ;
  - « Annuler » de l'archivage ;
  - `focusCardSoon`, non touché ;
  - le glisser à la souris ;
  - l'archivage sans autre choix, où la voisine reçoit le focus (essai 6) ;
  - le mode « Non », où déplacer une carte ne change pas le statut : le chemin `place` est intact, seule la pose du focus est
    conditionnée.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| Geste A6 : Alt + ↑ sur T-4, puis Alt + → sur T-2 : T-2 passe, est annoncée et garde le focus ; T-4 ne bouge pas | e2e `mandat-kanban-focus` essai 1 ; `mandat-l3-6-kanban-statuts` l. 154 à 160 (une seule attente sur T-2 et T-4) |
| Cause, voie 1 (rendu pendant le focus en attente) | e2e `mandat-kanban-focus` essai 2 (rouge sur la base, vert sur la tête) |
| Cause, voie 2 (retour d'écriture après le choix d'une autre carte) | e2e `mandat-kanban-focus` essai 3 (rouge sur la base, vert sur la tête) |
| Panne : passage refusé par la méthode (« Bloquée » → « Terminée ») après un rangement et un rendu : refus nommant T-2, focus sur T-2, T-4 en place | e2e `mandat-kanban-focus` essai 2, seconde partie |
| R2 : touche pendant le verrou annoncée, carte non déplacée, touche non rejouée ; touche suivante servie | e2e `mandat-kanban-focus` essai 4 ; mutation M3 rouge |
| R3 : archivage retenu, focus mis sur T-4 : la voisine T-3 ne le reprend pas ; sans autre choix, la voisine reçoit le focus | e2e `mandat-kanban-focus` essais 5 et 6 ; mutation M4 rouge |
| Mode « Non » inchangé | e2e `mandat-l3-6-kanban-statuts` (f) et (g) ; `d1a-kanban-ordre` |

Ce qui n'est pas couvert :

- **Accès limité.** La tranche ne l'expose pas : aucun droit ni écran nouveau. L'espace d'équipe simulé de l3-6 (i) est rejoué vert
  parmi les voisins.
- **Aucun essai unit-web neuf.** Les règles vivent dans le composant et dépendent du DOM réel (focus, rendu). Les e2e les prouvent.

## Changements visibles

- **Texte nouveau (R2)**, lu par le lecteur d'écran dans la zone d'état du tableau : « Déplacement en cours : réessayez dans un
  instant. » Il est dit quand une touche Alt + flèche arrive pendant le rechargement du geste précédent (2 s au plus).
- **Comportement.** Le focus n'est plus repris à la carte que Claire vient de choisir. Avant, pendant 2,5 s au plus, il revenait sur la
  carte du geste précédent, ou sur la voisine d'une carte archivée.

## Contrat et migration

Aucun.

## Fichiers modifiés

- `src/renderer/features/projects/views/KanbanView.tsx` (clavier, focus et verrou seulement) :
  - `KEY_BUSY` et `cardIdOf`, au niveau du module ;
  - `claimFocus` ;
  - `onFocus` du cadre ;
  - trois appels de `claimFocus` ;
  - l'annonce de la touche ignorée.
- `tests/e2e/mandat-kanban-focus.spec.ts` : neuf, six essais, aide `hold` ; l'en-tête décrit les six essais (R4).
- `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`, l. 154 à 160 :
  - focus vérifié sur T-2 avant Alt + → ;
  - une seule attente sur les deux cartes (R1) :
    `expect.poll(async () => [stateOf(T-2), stateOf(T-4)]).toEqual(['en_cours', 'a_faire'])`.

  Aucune attente fixe n'est ajoutée. Les `waitForTimeout` des l. 167 et 205 sont ceux de la base (l. 164 et 202 sur la base).
- `docs/chantiers/mandat-autonomie/livraisons/kanban-focus.md` (cette note).

## Commandes exécutées et résultats (Linux, 4 processeurs)

Préparations :
- `git fetch --unshallow origin` ;
- `git cat-file -e 990da057^{commit}` réussit ;
- `node scripts/build.mjs` réussi avant chaque passage, pour la révision indiquée.

**Charges utilisées :**
- **Charge A** : 2 boucles `node -e "for(;;){}"` qui occupent le processeur, `--workers 3`.
- **Charge B** : 4 boucles du même type, `--workers 4`.

**Comment les essais ont été joués sur la base**, où ils n'existent pas : le fichier `mandat-kanban-focus.spec.ts`, seul ajouté, a été
joué contre l'application construite à partir des sources de la base.
- **Essais 1 et 2** : arbre de travail = base `5e40bbc2` plus ce seul fichier d'essai, non commité. Le produit n'était pas modifié, et
  `node scripts/build.mjs` a été lancé sur cet arbre. Les essais 2 et 3 ont été retouchés ensuite, dans leur partie panne et dans
  leurs attentes ; leur rouge sur la base tombe à la première attente du focus, qui précède ces retouches.
- **Essai 3** : `KanbanView.tsx` de la base, remis dans l'arbre de `a6c3266a` (voir ci-dessous).

**Révisions mesurées** (R4) :
- **Base** : `5e40bbc290206923873307c606a75af15d54bc79`.
  - Pour l'essai 3, le `KanbanView.tsx` de la base a été remis dans l'arbre de `a6c3266a2800147ce5b4c9d5fb9969ed186cface`, puis
    construit : l'essai n'existe pas sur la base.
  - Les essais 2 et 3 sont rouges sur la base dès la première attente du focus, avant les parties retouchées depuis.
- **Premier correctif seul**, `42f44416e477efaf86382fedc4d16949b0972ae8` : seulement l'essai 2, 20 verts sur 20 (charge B). C'est sur
  ce correctif seul que l'essai 3, nouveau, a été trouvé rouge (« Received: "T-4" ») : cela a conduit à `claimFocus`. Aucune colonne
  du tableau ci-dessous n'a été mesurée sur lui seul.
- **Tête de la session 1** : `a6c3266a2800147ce5b4c9d5fb9969ed186cface`.
- **Tête après la relance**, mesurée : `e0de0cd4db556e05f22478f094a520a83ea83d36`. La note est commitée ensuite.
  - La recette de la colonne « Tête relance » (§ 5 sous charge, essais 4 à 6, voisins, unit-web, typecheck, lints) a été lancée
    **après** les commits de R2 et R3. Son script a relevé `git rev-parse HEAD` = `e0de0cd4…`, sur un arbre propre, puis construit
    l'application. Les mesures portent donc exactement sur ce hash, pas sur un arbre de travail non commité.
  - Les mutations M3 et M4 et le premier passage vert des essais 4 à 6 ont été joués **avant** ces commits, sur l'arbre de travail.
    Son contenu ne différait de `e0de0cd4` que par l'en-tête (commentaire) de l'essai.

| Passage | Base | Tête session 1 `a6c3266a` | Tête relance `e0de0cd4` |
|---|---|---|---|
| `mandat-l3-6-kanban-statuts` « Oui », `--repeat-each 20`, charge A | 20 verts | 20 verts | 20 verts |
| `mandat-kanban-focus` essai 1 (geste), `--repeat-each 40`, charge B | 40 verts | 40 verts | 40 verts |
| Essai 2 (voie 1 et panne), `--repeat-each 20`, charge B | **20 rouges sur 20** (focus sur T-4) | 20 verts | 20 verts |
| Essai 3 (voie 2), `--repeat-each 20`, charge B | **20 rouges sur 20** (focus sur T-4) | 20 verts | 20 verts |
| Essai 4 (touche pendant le verrou, R2), `--repeat-each 20`, charge B | — (essai neuf ; M3 le fait rougir) | — | 20 verts |
| Essais 5 et 6 (archivage, R3), `--repeat-each 20`, charge B | — (essais neufs ; M4 fait rougir l'essai 5) | — | 40 verts |
| Trace du parcours l3-6 (essai de diagnostic temporaire, retiré, non versionné) : 2,6 s d'observation après le focus sur T-2, `--repeat-each 20`, charge B | 0 reprise du focus sur 20 | — | — |

Sur la base, la course naturelle n'a donc pas été reproduite : 0 rouge sur 80 passages sous charge. Le défaut l'a été de façon
déterministe : 40 rouges sur 40.

**Non-régression sur la tête `e0de0cd4` :**
- **Voisins e2e**, joués ensemble : **57 réussis, 0 échec, 0 sauté**.
  - Voisins de la consigne : `mandat-l3-6-kanban-statuts`, `d1a-kanban-ordre`, `kanban-scroll`, `mandat-ch-rd-m-methodes`,
    `mandat-ch-rd-reserves`, `mandat-kanban-focus`.
  - Voisins de la relance : `t4-archiver-cartes`, `t4-archiver-toutes`, `t5-choisir-cartes`, `d3-kanban-terminee`,
    `d1b-kanban-colonnes`, `klibre-kanban-colonnes`, `corr-audit-47-kanban`.
  - Il n'existe aucun fichier `board*` ni d'autre fichier `mandat-l3-6-*`.
- **Unit-web**, `npx vitest run`, **11 fichiers, 158 réussis** :
  - les fichiers `tests/unit-web/*kanban*` et `*l3-6*` ;
  - `tl3-touches`, `equipe-droits-1b-suite-ecrans` et `f3d-ecrans`.
- `npm run typecheck` : **0**.
- `npm run lint:boundaries` : **conformes**.
- `npm run lint:overlaps` (mode statique) : **aucun chevauchement**.

Session 1, sur `a6c3266a` : voisins de la consigne 19 réussis ; unit-web du Kanban 8 fichiers, 121 réussis.

## Mutations (une à la fois, reconstruction, puis restauration)

1. **M1 — abandon par `onFocus` neutralisé** : les essais 2 et 3 rougissent (« Received: "T-4" ») ; l'essai 1 reste vert.
2. **M2 — `claimFocus` qui repose toujours le focus en attente** :
   - session 1, sur `a6c3266a` : l'essai 3 rougit (« Received: "T-4" ») ; les essais 1 et 2 restent verts ;
   - rejouée sur la tête `e0de0cd4` pour la relance 2 : **les essais 3 et 5 rougissent** (« Received: "T-4" », « Received: "T-3" »).
     C'est attendu, puisque l'archivage passe aussi par `claimFocus` depuis R3. Les essais 1, 2, 4 et 6 restent verts.
3. **M3 — annonce de la touche ignorée retirée** (R2) : l'essai 4 rougit ; les essais 1 à 3, 5 et 6 restent verts.
4. **M4 — focus de la voisine reposé sans condition** (R3, ancien code) : l'essai 5 rougit (« Received: "T-3" ») ; les autres restent
   verts.

Après chaque mutation, le fichier a été restauré et le produit reconstruit ; tous les essais sont verts.

## Commits

- `42f44416e477efaf86382fedc4d16949b0972ae8` : le focus choisi sur une autre carte abandonne le focus en attente.
- `6157fe0e45961c15d8d76f5d244d1cd093934ba2` : attentes de l'étape clavier de l3-6 ; ordre corrigé dans l'essai de la panne.
- `a6c3266a2800147ce5b4c9d5fb9969ed186cface` : au retour d'une écriture, le focus en attente ne reprend pas une autre carte choisie.
- `61bb337903c8e37a62619b8352f564b1862dcea1` : note de livraison et typage de l'essai sans DOM.
- `3fd62b633384e7db8eb4bb04c0a6b85c316d8912` : fusion de `origin/claude/mandat-autonomie-cp` (relance 1).
- `0b2d7717630ca948164314d0f067028eff42ddef` : R1, une seule attente sur T-2 et T-4.
- `4f7797db6ef5984ba89285422629d9bad0f56409` : R2, annonce de la touche ignorée ; aide `cardIdOf` ; en-tête de l'essai.
- `e0de0cd4db556e05f22478f094a520a83ea83d36` : R3, archivage.
- Le commit de cette note suit ; son hash est donné dans le compte rendu de la session.

## Relecture indépendante (session 1 : agent en lecture seule, code et consigne sans mes conclusions)

**Retenu et corrigé :**
- **Voie 2** (constat 1 : `place` et `onDone` reposent le focus en attente après l'écriture). Prouvée par l'essai 3, rouge avec le
  premier correctif seul, puis corrigée par `claimFocus`.
- **Attente manquante** avant le second Alt + → de l'essai 2 (constat 5 : verrou possible). L'essai attend maintenant que T-2 soit dans
  « En cours », puis dans « Bloquée ».
- **Ordre faux** dans une version intermédiaire de l'essai (constat 4), corrigé avant la recette.

**Non retenu :**
- *« La preuve rouge de l'essai 2 dépend du temps »*. Mesuré sous charge B : 20 rouges sur 20 sur la base.
- *« La lecture du focus pourrait précéder l'effet »*. La touche qui suit tranche : l'essai vérifie ensuite l'état de T-2 et de T-4.

La relecture de la coordination (relance 1) a été appliquée point par point : R1 à R4.

## Choix de la session, à confirmer

- **Tout focus dans une autre carte.** Le focus en attente cède à **tout** focus posé dans une autre carte : bouton d'ouverture, case du
  mode « Choisir des cartes », boutons internes d'une carte. Choix réversible : il suffit de limiter l'abandon au bouton d'ouverture.
- **Annonce répétée.** Si la même annonce de R2 revient deux fois de suite, la zone d'état garde le même texte ; un lecteur d'écran peut
  ne pas la redire. Le texte retenu est celui de l'exemple de la coordination.

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

Aucune : le geste est celui que le guide décrit déjà. L'annonce de R2 n'est lue que par le lecteur d'écran.

## Questions pour le propriétaire

Aucune.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; Linux et Electron sous Xvfb seulement.
- **Rouge isolé de `5219a2524`.** Il n'a pas été reproduit naturellement sous charge (0 sur 80). Son lien avec le défaut corrigé est
  probable, non prouvé.
- **R2 : la touche ignorée n'est pas rejouée.** Claire doit presser de nouveau Alt + flèche une fois le rechargement fait (essai 4).
  Le verrou reste de 2 s au plus.
- **Archivage de la dernière carte d'une colonne.** Le cas sans voisine (`menus.closeTop`) n'est pas touché. Le focus reste confié au
  menu de la colonne, comme sur la base.
- **Limites de temps des essais.**
  - **Faux vert possible (essais 2, 3 et 5).** Ils ne prouvent le défaut que si le rendu provoqué arrive dans les 2,5 s du focus en
    attente. Sous une charge extrême, le rendu peut arriver plus tard, le focus en attente a alors expiré, et l'essai peut passer au vert
    même sur l'ancien code. Ce n'est jamais un faux rouge du nouveau code. Mesuré : 20 rouges sur 20 sur la base, sous charge B.
  - **Faux rouge possible (essai 4), sans défaut du produit.** Si Alt + → arrive plus de 2 s après Alt + ↑, le verrou est levé : la
    touche est servie au lieu d'être annoncée. L'annonce attendue manque, et T-2 peut passer à « En cours ».
  - **Si l'essai 4 rougit sous charge, vérifier d'abord** :
    1. le message d'échec : l'attente de l'annonce, ou l'état de T-2 lu `en_cours` (touche servie après le verrou), signe d'une lenteur
       de l'essai ;
    2. la durée entre Alt + ↑ et Alt + → (trace Playwright de l'essai rejoué seul avec `--trace on`) : au-delà de 2 s, c'est la limite
       de temps ;
    3. seulement ensuite, rejouer l'essai 4 seul et sans charge : s'il rougit encore, chercher un défaut du produit, en commençant par
       l'annonce du verrou dans `onCardKey`, celle que retire la mutation M3.
- **Détail interne d'Electron.** Les essais 3 à 5 retiennent l'écriture par `ipcMain._invokeHandlers`, comme `mandat-l3-5-point`. Une
  montée de version d'Electron pourrait les obliger à changer.
