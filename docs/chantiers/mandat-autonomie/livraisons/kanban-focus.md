# Livraison kanban-focus — déplacer une carte au clavier juste après en avoir rangé une autre (mandat D-288, vague 8, CH-363)

- Branche `claude/mandat-kanban-focus`, base `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`).
- Consigne : `docs/chantiers/mandat-autonomie/consignes/kanban-focus.md` ; cadrage A6 de `cadrage/v8-inventaire-reste.md`.
- Données fictives (Claire, « Refonte du site »). Statut : **livré sur la branche, non intégré**. La tranche ne sera terminée qu'après
  intégration et vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Au clavier, Claire range une carte (Alt + flèche), passe tout de suite à une autre carte et change son statut (Alt + →). C'est la carte
qu'elle a choisie qui change de colonne, et le message vocal le dit. Le focus reste sur cette carte, même si le tableau se redessine
entre-temps (rechargement tardif, fiche modifiée ailleurs, retour lent de l'écriture précédente).

## Cause établie (avant toute correction)

**Défaut du produit**, dans `KanbanView.tsx`. Après un geste au clavier, la vue garde pendant 2,5 s un « focus en attente »
(`pendingFocus`) sur la carte déplacée. L'effet qui le sert s'exécute **à chaque rendu**. Il ne l'abandonnait que si le focus sortait
**de toutes les cartes**. Conséquence : si Claire place le focus sur **une autre carte** dans ces 2,5 s, n'importe quel rendu rend le focus
à l'ancienne carte. La touche suivante part alors de l'ancienne carte, pas de celle que Claire a choisie.

Le défaut a deux voies :

1. **Rangement dans la colonne** (Alt + ↑/↓, puis focus sur une autre carte) : le focus en attente de T-4 survit au choix de T-2.
2. **Changement de colonne** (Alt + ←/→, ou rangement vers une colonne libre) : `place` et `useStatusDrop.onDone` reposent le focus en
   attente **après** leur écriture (`await`). Si Claire a déjà choisi une autre carte, ce focus en attente est reposé sur l'ancienne
   carte, même si le premier correctif l'avait abandonné. Cette voie a été relevée par la relecture indépendante et vérifiée (ci-dessous).

**Preuve.** Le parcours e2e `tests/e2e/mandat-kanban-focus.spec.ts` (essais 2 et 3) provoque un rendu au moment voulu, sur l'application
construite. Pour l'essai 3, l'écriture `items.transition` est retenue sur le canal du pont, côté processus principal (même procédé que
`mandat-l3-5-point`). Sur la base, la carte qui a le focus est **T-4 au lieu de T-2** : 20 rouges sur 20 pour l'essai 2, 20 sur 20 pour
l'essai 3 (« Received: "T-4" »).

**Hypothèse de l'inventaire, `keyLock`.** Elle est écartée pour le rouge observé. Le verrou est lié à l'identité de `ctx.items`. Or
l'essai l3-6 attend l'ordre rechargé (`cardsIn` à la l. 151), qui vient de ce même `ctx.items` rechargé. Le verrou est donc libéré
avant Alt + →.

**Le rouge isolé de l'assemblage `5219a2524`.** Le lien avec ce rouge est **probable, non prouvé**. Sous charge, la course naturelle n'a pas
été reproduite ici (voir les chiffres). Le mécanisme est le seul chemin trouvé qui fait partir la touche d'une autre carte, ce qui laisse
T-2 « À faire ». Les attentes ajoutées à l'étape de l3-6 nommeraient la cause si l'échec revenait (voir plus bas).

## Correction (KanbanView.tsx, clavier et focus seulement)

- `onFocus` sur `.kanban-wrap` : quand le focus arrive dans une carte **autre** que celle du focus en attente, celui-ci est abandonné.
- `claimFocus(id)` remplace les deux poses tardives (`place`, `useStatusDrop.onDone`). Il ne repose le focus en attente que si l'élément
  actif n'est pas dans une autre carte (corps de page, carte du geste, fenêtre, contrôle hors carte : inchangés).
- Inchangé : `keyLock` (aucune garde retirée), la pose synchrone du geste (`onCardKey`), l'archivage et sa voisine, « Annuler »,
  `focusCardSoon`, le glisser à la souris, le mode « Non » (déplacer une carte ne change pas le statut : chemin `place` intact, seule la
  pose du focus est conditionnée).

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| Geste A6 : Alt + ↑ sur T-4, puis Alt + → sur T-2 : T-2 passe, est annoncée et garde le focus ; T-4 ne bouge pas | e2e `mandat-kanban-focus` essai 1 ; `mandat-l3-6-kanban-statuts` l. 146 à 161 |
| Cause, voie 1 (rendu pendant le focus en attente) | e2e `mandat-kanban-focus` essai 2 (rouge sur la base, vert après) |
| Cause, voie 2 (retour d'écriture après le choix d'une autre carte) | e2e `mandat-kanban-focus` essai 3 (rouge sur la base, vert après) |
| Panne : passage refusé par la méthode (« Bloquée » → « Terminée ») après un rangement et un rendu : refus nommant T-2, focus sur T-2, T-4 en place | e2e `mandat-kanban-focus` essai 2, seconde partie |
| Mode « Non » inchangé | e2e `mandat-l3-6-kanban-statuts` (f) et (g) ; `d1a-kanban-ordre` |

Ce qui n'est pas couvert :

- **Accès limité.** La tranche ne l'expose pas : aucun droit ni écran nouveau. L'espace d'équipe simulé de l3-6 (i) est rejoué vert parmi
  les voisins.
- **Aucun essai unit-web neuf.** La règle vit dans le composant et dépend du DOM réel (focus, rendu). Les e2e la prouvent.

## Changements visibles

Aucun texte nouveau. Un seul changement de comportement : le focus n'est plus repris à la carte que Claire vient de choisir (avant :
il revenait sur la carte du geste précédent, pendant 2,5 s au plus).

## Contrat et migration

Aucun.

## Fichiers modifiés

- `src/renderer/features/projects/views/KanbanView.tsx` (clavier et focus : `claimFocus`, `onFocus` du cadre, deux appels).
- `tests/e2e/mandat-kanban-focus.spec.ts` (neuf, trois essais).
- `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`, l. 154 à 161 : focus vérifié sur T-2 avant Alt + →, et T-4 encore « À faire » après.
  Aucune attente fixe ajoutée. Les `waitForTimeout` des l. 167 et 205 sont ceux de la base (l. 164 et 202 sur la base), hors de ma plage.
- `docs/chantiers/mandat-autonomie/livraisons/kanban-focus.md` (cette note).

## Commandes exécutées et résultats (Linux, 4 processeurs)

Préparations : `git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` réussit ; `node scripts/build.mjs` réussi avant chaque
passage (base, puis correctif).

**Charges utilisées :**
- **Charge A** : 2 boucles `node -e "for(;;){}"` qui occupent le processeur, `--workers 3`.
- **Charge B** : 4 boucles du même type, `--workers 4`.

| Passage | Base (avant) | Après correctif |
|---|---|---|
| `mandat-l3-6-kanban-statuts` « Oui », `--repeat-each 20`, charge A | 20 verts, 0 rouge | 20 verts, 0 rouge |
| `mandat-kanban-focus` essai 1 (geste), `--repeat-each 40`, charge B | 40 verts, 0 rouge | 40 verts, 0 rouge |
| `mandat-kanban-focus` essai 2 (cause, voie 1), `--repeat-each 20`, charge B | **20 rouges sur 20** (focus sur T-4) | 20 verts |
| `mandat-kanban-focus` essai 3 (cause, voie 2), `--repeat-each 20`, charge B | **20 rouges sur 20** (focus sur T-4) | 20 verts |
| Trace du parcours l3-6 (essai de diagnostic temporaire, retiré, non versionné) : 2,6 s d'observation après le focus sur T-2, `--repeat-each 20`, charge B | 0 reprise du focus sur 20 | — |

Sur la base, la course naturelle n'a donc pas été reproduite : 0 rouge sur 80 passages sous charge. Le défaut l'a été de façon
déterministe : 40 rouges sur 40.

**Non-régression, après correctif :**
- **Voisins e2e**, joués ensemble : `mandat-l3-6-kanban-statuts`, `d1a-kanban-ordre`, `kanban-scroll`, `mandat-ch-rd-m-methodes`,
  `mandat-ch-rd-reserves` et `mandat-kanban-focus`. Résultat : **19 réussis, 0 échec, 0 sauté**. Il n'existe aucun fichier `board*`
  ni d'autre fichier `mandat-l3-6-*`.
- **Unit-web du Kanban** : `npx vitest run tests/unit-web/*kanban* tests/unit-web/*l3-6*`, **8 fichiers, 121 réussis**.
- `npm run typecheck` : **0**, après correction d'un typage de mon essai (les e2e n'ont pas les types du DOM).
- `npm run lint:boundaries` : **conformes**.
- `npm run lint:overlaps` (mode statique) : **aucun chevauchement**.

## Mutations (une à la fois, reconstruction, puis restauration par `git checkout`)

1. **Abandon par `onFocus` neutralisé** : l'essai 2 rougit, et l'essai 3 aussi (« Received: "T-4" ») ; l'essai 1 reste vert.
2. **`claimFocus` qui repose toujours le focus en attente** : l'essai 3 rougit (« Received: "T-4" ») ; les essais 1 et 2 restent verts.

Après chaque mutation, le fichier a été restauré et le produit reconstruit ; les trois essais sont verts.

## Commits

- `42f44416e477efaf86382fedc4d16949b0972ae8` : le focus choisi sur une autre carte abandonne le focus en attente.
- `6157fe0e45961c15d8d76f5d244d1cd093934ba2` : attentes de l'étape clavier de l3-6 ; ordre corrigé dans l'essai de la panne.
- `a6c3266a2800147ce5b4c9d5fb9969ed186cface` : au retour d'une écriture, le focus en attente ne reprend pas une autre carte choisie.
- Le commit de cette note et du typage de l'essai suit ; son hash est donné dans le compte rendu de la session.

## Relecture indépendante (agent en lecture seule, code et consigne sans mes conclusions)

**Retenu et corrigé :**
- La voie 2 (constat 1 : `place` et `onDone` reposent le focus en attente après l'écriture). Elle est prouvée par l'essai 3, rouge avec
  le premier correctif seul, puis corrigée par `claimFocus`.
- L'attente manquante avant le second Alt + → de l'essai 2 (constat 5 : verrou possible). L'essai attend maintenant que T-2 soit dans
  « En cours », puis dans « Bloquée ».
- L'ordre faux dans une version intermédiaire de l'essai (constat 4), corrigé avant la recette.

**Non retenu :**
- *« La preuve rouge de l'essai 2 dépend du temps (le rendu doit arriver dans les 2,5 s) »*. Mesuré sous charge B : 20 rouges sur 20 sur
  la base. Une base verte par lenteur extrême ne donnerait qu'un faux vert de l'ancien code, jamais un faux rouge du nouveau.
- *« La lecture du focus pourrait précéder l'effet »*. La touche qui suit tranche de toute façon : l'essai vérifie ensuite l'état de T-2
  et de T-4.
- *« Le commentaire dit "la personne" alors que le code peut aussi poser le focus »*. Aucun cas où l'abandon serait à tort, et la relecture
  n'en a pas trouvé non plus. Si le code focalise une autre carte, c'est une intention plus récente.

## Choix de la session, à confirmer

- Le focus en attente cède à **tout** focus posé dans une autre carte : bouton d'ouverture, case du mode « Choisir des cartes », boutons
  internes d'une carte. Avant, une case cochée dans une autre carte pouvait perdre son focus pendant 2,5 s. Choix réversible : il suffit
  de limiter l'abandon au bouton d'ouverture.

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

Aucune : le geste est celui que le guide décrit déjà.

## Questions pour le propriétaire

Aucune.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; Linux et Electron sous Xvfb seulement.
- Le rouge isolé de l'assemblage `5219a2524` n'a pas été reproduit naturellement sous charge (0 sur 80). Son lien avec le défaut corrigé
  est probable, non prouvé.
- L'essai 3 retient l'écriture en passant par un détail interne d'Electron (`ipcMain._invokeHandlers`), déjà employé par
  `mandat-l3-5-point`. Une montée de version d'Electron pourrait l'obliger à changer.
