# AUD18-D5

Chantier D5 de l'audit du 18/12/2026 (constats GES-02, PAR-06, VIS-11 ; points ajoutés « fiche d'une réunion », « deux règles
d'enregistrement », « Quel jalon compte l'élément ? »). Numéro de décision à attribuer par la coordination à l'intégration (les
chantiers de l'audit avancent en parallèle).

## Décision

**[Décision de chantier, à confirmer par la coordination]** Fiche d'un élément : l'essentiel en haut, le reste replié, une seule façon
de valider ce qu'on vient de saisir. Lève les limites « la fiche reste longue » et « deux modes d'enregistrement mêlés » de D-392 et
D-395, sans revenir sur leurs règles (statut en tête, aides secondaires repliées, aucune sauvegarde automatique en quittant).

## Conséquence

**[Livré]**
- Colonne de droite : Statut (boutons sur une ligne, raisons d'un refus en dessous), Commentaires, Pièces jointes, Éléments reliés.
  Le reste sous « Plus d'options » (`src/renderer/features/projects/item-more-options.tsx`), replié à l'ouverture de l'application
  puis ouvert pour la session dès qu'on l'a ouvert une fois : liste à cocher, découpage, avancement réel, échéance qui se répète,
  boutons de carte, réutiliser, provenance, historique, terminé, archiver. Le texte du repli dit ce qu'il contient et le nombre de
  sous-éléments. Rien n'est retiré : mêmes données, mêmes gestes.
- Sections par type (`sideParts`) : une réunion n'a ni découpage, ni avancement réel, ni « Réutiliser » ; une réunion qui porte déjà un
  parent, des sous-éléments ou un avancement garde ces sections. L'aide de l'étape (renommée « À quoi sert l'étape ? ») n'est pas
  montrée pour une réunion.
- Pied : une fiche enregistrée n'affiche que « Fermer » à côté de « Toutes les modifications sont enregistrées » ; « Annuler » et le
  bouton bleu « Enregistrer » paraissent dès qu'un champ change (`footerSaves`). Le statut s'enregistre toujours au clic
  (« Un clic sur un statut l'enregistre aussitôt. ») ; une saisie en cours est enregistrée d'abord, comme avant (R2).
- « Publier » (commentaire) en gris (D-434) ; le seul bouton bleu de la fiche est « Enregistrer » ou « Créer ».
- Parent proposé (`parentTypeFits`, `src/core/domain/wbs-tree.ts`) : même type, ou deux types de travail. Est du travail tout type
  sans trait réunion, risque, décision, document ni coût : actions, livrables, et types sans trait (lot, histoire de SAFe, exigence et
  cas de test du cycle en V, types créés au Studio). Règle d'écran seulement : le service garde la règle du
  cycle et de la profondeur, un découpage importé n'est pas refusé, un parent déjà posé reste affiché.
- Liste : la pastille du statut ouvre un menu des passages du noyau (`src/renderer/features/projects/ListStateCell.tsx`) ; un passage
  refusé est grisé avec ses raisons, un commentaire obligatoire ouvre la fenêtre du Kanban, « Ouvrir la fiche » en bas du menu.
  Simple pastille pour un projet en lecture.
- Barre de mise en forme en petites icônes groupées (G, I, S, T, listes, lien, ¶), nom du geste lu par le lecteur d'écran et en
  bulle d'aide (`title`).

**[Résultat vérifié]** `tests/e2e/d5-fiche-element.spec.ts` à 1366×768 : statut « En cours » écrit depuis la liste sans fiche
ouverte ; fiche d'action enregistrée sans bouton bleu, hauteur à défiler 722 px (3,44 écrans dans l'audit), colonne de droite
690 px ; « Parent » d'une action sans risque, réunion ni décision ; fiche d'une réunion sans découpage, avancement ni copie.
`tests/unit-web/d5-fiche-element.test.ts`. Parcours voisins adaptés (repli à ouvrir, « Fermer » au lieu d'« Annuler » sur une fiche
enregistrée) et relancés verts. Suite complète du 20/12/2026 sur l'état final : vitest 24 370 essais réussis (l'unique échec du passage,
sur `d5-fiche-element.test.ts` modifié pendant ce passage, est vert relancé) ; Playwright 952 réussis, 10 sautés, 1 échec intermittent
sans lien avec la fiche (`mandat-l3-2-migration.spec.ts` : lecture de fond `backup.progress` vue par l'espion, vert relancé seul).

**[Point ouvert]** La copie d'une réunion depuis sa fiche (« Réutiliser ») n'est plus proposée, comme le demandent GES-02 et PAR-05 :
à confirmer par le propriétaire.

**[Limites]** La règle des parents est symétrique entre types de travail (un livrable peut être proposé sous une action) ; La barre de mise en forme reste visible hors saisie (la montrer seulement pendant la saisie est demandé aussi par
GES-08/PAR-12, chantier U1) ; l'arbre du découpage (Alt + Maj + flèches) n'applique pas la règle des types ; le libellé
« Modifier avec les signes de mise en forme » est inchangé (bulle d'aide du bouton ¶) ; la fiche d'une réunion ne montre pas encore
participants ni ordre du jour (chantier D4) ; les autres boutons bleus des sections repliées (« Ajouter » d'une case, « Créer » d'une
répétition, « Appuyer » d'un bouton de carte) relèvent du contrôle étendu aux fenêtres de GES-04 (chantier D1).
