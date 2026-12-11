# Relance 1 de la tranche l3-6 (moment C, après D-293)

La coordination a fait une relecture indépendante en lecture seule de `395f400188d71fdcba88edc1fa6d535534c9b718`. Verdict :
« prête avec corrections ».

Points vérifiés et conformes :
- « Non » et sans réponse : mêmes chemins qu'à la base, aucune écriture de statut par les gestes groupés, règles, copies et ajout rapide ;
- « Oui » : `items.availableTransitions` relu avant `items.transition`, refus expliqués, commentaire, exception justifiée, version
  concurrente, Alt + ←/→, limite de colonne demandée avant l'écriture ;
- règle unique `effectivePlacement` employée par l'écran et par les trois contrôles de liste du service ;
- colonnes-statuts rendues par le service seul ; bandeau non bloquant, droit lu sans trace ;
- contrat additif, migration `boards.0009_status_choice` (empreinte recalculée, identique), droit, Journal, récupération ;
- D-66 gardé hors du dépôt ; garde UI-SOMBRE ; aucun chevauchement.

**Déjà fait par la coordination sur l'assemblage (ne le refais pas sur ta branche)** : tes passages 1 à 6 et 9 (empreinte figée,
`TABLES_FIGEES`, totaux et listes figés des droits, ligne de `docs/CONTRACTS.md` § 8). Les six essais d'inventaire restent donc rouges
sur ta branche seule : c'est attendu. La coordination a aussi posé une phrase de CH-RD dans le guide 04, à la fin du paragraphe
« Régler les colonnes » (« Une action née d'une réserve apparaît… ») : ne modifie pas ce paragraphe.

**Attribution étendue pour cette relance (CH-341)**, en plus de tes fichiers :
- `src/renderer/features/projects/views/board-columns-view.ts` (`assembleColumns` seulement) ;
- `src/renderer/features/projects/views/use-sort-state.ts` (`readColumn` seulement) ;
- `src/renderer/features/projects/status-texts.ts` (nouveau) et `src/renderer/features/projects/ItemEditor.tsx` (libellés du
  commentaire et de l'exception justifiée importés de ce module, sans autre changement) ;
- `tests/integration/t12-chemins-evenements.test.ts` (garde du dépôt qui change le statut seulement) ;
- `tests/unit-web/t8-repartition-ecrans.test.ts` et `tests/unit-web/t8-planning-ecrans.test.ts` (cas « Oui » ajoutés seulement).

Tu restes sur `claude/mandat-l3-6`, avec les mêmes règles (`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. En « Oui », le tableau de bord et le Planning rangent les cartes autrement que le Kanban.**

Où : `board-columns-view.ts`, environ l. 62 : `assembleColumns` appelle `buildColumns(...)` sans `status`, donc avec les rangements
bruts. Employé par la « Répartition des cartes du tableau » (`BoardSpreadSection.tsx`, environ l. 96-101 et 162) et par « regrouper
par colonne » du Planning (`TimelineView.tsx`, environ l. 104). L'en-tête du fichier promet « même résultat que le Kanban pour le même
compte ».

Scénario : projet en « Oui ». T-4, sans rangement, passe à « En cours » par la fiche. Le Kanban la montre dans « En cours » ; la
répartition et le Planning la comptent dans « À faire ». Le guide 04 dit pourtant : « Changer le statut dans la fiche déplace aussi la
carte dans la colonne de son statut ».

Correction : dans `assembleColumns`, passe `status: a.limited ? null : layoutFromBoard(a.board, a.archivedColumns)` à `buildColumns`
(ou l'équivalent exact de `use-board-state.ts`). Ajoute un cas « Oui » à `t8-repartition-ecrans` et à `t8-planning-ecrans`, et une
mutation.

Même famille, à corriger aussi : la fenêtre « Colonnes… » compte « · N cartes » sur les rangements bruts
(`KanbanColumnsPanel.tsx`, environ l. 63, 101, 183). Dans `KanbanView.tsx` (environ l. 1372), passe les rangements effectifs en « Oui »
(`effectivePlacements(items, visibleBoard.placements, statusLayout)`). Essai unit-web.

## Passages de ta note : lecture de la coordination

- **Passage 7 (une seule lecture de colonne, CH-12)** : à faire. `readColumn` (`use-sort-state.ts`) applique la règle d'affichage quand
  le projet suit les statuts ; `KanbanView` appelle `readColumn` ; `readColumnShown` disparaît. En « Non », une seule lecture de
  `board.get` et de `items.list`.
- **Passage 8 (règles « carte déplacée »)** : à faire, comme le demandait la consigne (§ 4.4, point 8). Un dépôt (ou Alt + ←/→) qui
  change le statut publie `publishStatusReached` **et** `publishCardMoved`, une seule fois chacun, après les écritures réussies. Une
  règle « carte arrivée dans la colonne X » part ainsi de la même façon, que le dépôt change le statut ou ne fasse que ranger. Étends la
  garde `t12-chemins-evenements` : un second point de publication, dans `use-status-follow.ts`, après `items.transition` réussi, et
  jamais deux publications pour un même dépôt. Dis-le dans le guide 04 et dans l'aide.
- **N5 (deux interfaces pour le commentaire et l'exception)** : les libellés communs à la fiche et au Kanban vont dans
  `status-texts.ts`, importés par `ItemEditor.tsx`, `KanbanTransitionDialog.tsx` et `kanban-status-messages.ts`. Les enchaînements
  restent deux (fiche et Kanban) : écris-le en limite.

## À corriger aussi (non bloquants)

1. **Annonce d'un geste groupé vers une colonne-statut en « Oui »** (« Déplacer toutes les cartes », « Choisir des cartes / Déplacer
   vers… ») : l'annonce dit aujourd'hui « 2 cartes déplacées » alors qu'elles restent affichées dans la colonne de leur statut. Dis-le :
   par exemple « 2 cartes rangées dans « Bloquée » ; elles gardent leur statut et restent dans la colonne de leur statut. » Essai.
2. **Rangement échoué après le changement de statut** : le message `statusNotPlaced` est aussitôt remplacé dans `kanban-live` par
   `statusMoved`. Garde une seule phrase qui dit les deux. Essai unit-web de ce chemin.
3. **« Plus tard »** : le guide dit que la question « revient à la prochaine ouverture du projet » ; elle ne revient qu'après le
   tableau d'un autre projet ou au prochain lancement. Aligne le texte du guide sur le comportement.
4. **Guide 04, fichier du projet** : une version plus ancienne refuse tout fichier de projet fabriqué par cette version (liste des
   migrations), avec ou sans choix. Corrige la phrase.
5. **Essais à renforcer** :
   - e2e (i) : une seule issue attendue pour le dépôt de la Contributrice ;
   - Alt + ↑ : sur une colonne de deux cartes au moins, l'ordre vérifié ;
   - aucun refus inscrit au Journal quand un compte d'équipe lit le choix (intégration) ;
   - focus rendu à la carte après un refus au clavier.
6. **`statusEligibility`** (`board-status.ts`) est essayée mais n'est appelée par aucun code du produit : emploie-la là où
   l'éligibilité se décide (service ou écran), sinon retire-la (CH-12 : une seule règle).
7. **Petits défauts d'écran** : le panneau de refus reste après un rangement réussi d'une autre carte (retire-le) ; « Fermer » rend le
   focus à la carte.

## Gardés tels quels (questions posées au propriétaire par la coordination)

- Archiver une colonne-statut où une carte est **rangée** la masque (règle T4b, dite dans le guide).
- En « Oui », pas de création dans une colonne-statut autre que celle du statut de départ.
- `statusChoice.setBy` et `setAt` rendus à tout lecteur du tableau (comme le Journal) : aucun changement.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne, plus `t8-*`, `t12-*` et les essais qui lisent `ItemEditor.tsx` ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e et les e2e voisins du Kanban, plus `t8-repartition-tableau-de-bord`, `t12-regles` et `phases`.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
