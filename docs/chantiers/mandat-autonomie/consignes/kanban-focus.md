# Consigne de la tranche kanban-focus (mandat D-288, déplacement d'une carte au clavier fiable, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-kanban-focus`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/kanban-focus.md`.
- Taille : S (un commit au moins, plus la note).
- Passage au registre : CH-363.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-reste.md` (A6) ; SUIVI, « Intégration du 2026-12-09
  (CH-355 à CH-361) » (échec observé) ; notes `livraisons/l3-6.md`. Cette consigne prévaut.

**Constat de la coordination.** Vérification complète de l'assemblage `5219a2524` : `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`
l. 155 rouge une fois (« Alt+Flèche droite » sur la carte T-2 : attendu « en_cours », reçu « a_faire », 10 s) ; rejoué seul quatre fois :
8 sur 8 verts. La cause n'est pas établie. Hypothèse de l'inventaire, non rejouée : `pendingFocus` ou `keyLock` de `KanbanView.tsx`
(focus rendu à la carte précédente, ou touche ignorée pendant un verrou).

**Tranches parallèles.** anon-v2 (CH-362), jalons-suites (CH-364), doc-i (CH-365), suites-libelles (CH-366), s21-options (CH-367),
seance-points (CH-368) : fichiers disjoints. Ne touche à aucun autre fichier de `src/renderer/features/projects/` que ceux du § 2.

## 1. Geste et critère

**Geste.** Au clavier, Claire change le statut d'une carte (Alt+Flèche) juste après en avoir rangé une autre : la carte visée change
de colonne, le message vocal le dit, le focus reste sur elle. **Critère** : la cause est **établie** (reproduction sous charge, ou trace
du parcours) avant toute correction ; « instabilité » n'est pas une cause.

## 2. Fichiers attribués

- `src/renderer/features/projects/views/KanbanView.tsx` : la gestion du clavier, du focus et du verrou seulement.
- `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts` : l. 140 à 160 environ (attentes de cette étape seulement).
- Essai unit-web neuf `tests/unit-web/mandat-kanban-focus.test.ts` (au besoin).
- Note `docs/chantiers/mandat-autonomie/livraisons/kanban-focus.md`.

## 3. Règles

- Reproduis d'abord : sous charge (plusieurs ouvriers, `--repeat-each`, processeur occupé), et dis combien de passages rouges sur
  combien. Si l'essai attend trop tôt (une attente d'état manquante, sans défaut du produit), corrige **l'essai** et dis-le ; si le
  produit perd la touche ou le focus, corrige **le produit** et garde un essai qui le prouve.
- Aucune attente fixe (`waitForTimeout`) ; aucune garde retirée ; aucun essai sauté.
- Le comportement en mode « Non » (déplacer une carte ne change pas le statut) est inchangé.

## 5. Recette

Avant / après : nombre de rouges sous la même charge (au moins 20 répétitions de l'étape). Voisins e2e : `mandat-l3-6-*`,
`d1a-kanban-ordre`, `kanban*`, `board*`, `mandat-ch-rd-*` ; unit-web du Kanban.

## 6. Contrat, migration, droit, taille

Aucun. **Taille : S.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (cause établie avec la preuve, fichiers, commandes et résultats chiffrés avant et après, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
