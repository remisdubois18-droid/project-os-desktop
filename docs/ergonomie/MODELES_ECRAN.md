# Modèles d'écran

- À lire avant d'écrire ou de changer un écran : ce qu'il contient, dans quel ordre, avec quels composants. L'apparence est dans la
  [charte](CHARTE.md), les mots dans le [glossaire](GLOSSAIRE.md). Décision : [D-1419](../decisions/D-1419.md).
- Contrôle automatique : `tests/unit-web/d1419-modeles-ecran.test.ts` lit tous les écrans. Le nom de la règle qu'il vérifie est entre
  parenthèses ; une règle sans nom se regarde dans l'application.
- Une exception se justifie dans la liste de cet essai. Cette liste ne peut que baisser.

## 1. Page et barre d'outils

De haut en bas : le titre, une phrase au plus, les outils, le contenu.

- Au bout de la ligne du titre : le geste principal (`PageActions` dans un projet), puis « Exporter… » dans `PageExport`
  (`exporter-au-bout-du-titre`).
- Un bouton de création s'écrit « + X » pour ce qui s'ajoute dans un projet, « Nouveau X » pour ce qui est commun à tous les projets
  (projet, programme, rapport, demande, connexion). Au plus trois boutons et « Exporter… » : les autres façons de créer vont dans un
  menu ([D-1514](../decisions/D-1514.md)).
- Une seule ligne d'outils, dans cet ordre : recherche, filtres (`ListFilters`), nombre de lignes, affichage. Dans les vues d'un projet,
  « Filtrer » et « Couleurs » ouvrent la ligne : c'est leur barre commune (`KanbanFilterBar`). Les gestes rares vont derrière « … »
  (`MenuButton`) ou sous « Autres gestes » (`OtherActions`).
- La classe de la ligne finit par `-toolbar` ou `-filters` : la recherche générale y lit les boutons et les propose sur la page ouverte
  ([D-1416](../decisions/D-1416.md)). Une ligne au nom différent n'y est pas vue.
- Un bouton porte un mot, pas seulement un dessin. Sans place, le mot est dans `aria-label`.
- Un champ de recherche a un nom : libellé ou `aria-label` (`recherche-nommee`). Dans le champ : « Rechercher ».

## 2. Fenêtre

Toujours `Modal` (`fenetre-commune`), ou `askConfirm` pour une simple question.

- Titre : ce que la fenêtre fait, sans point ni deux-points à la fin (`titre-de-fenetre`). Création d'un élément : `createTitle`.
- Boutons dans `footer`, jamais dans le contenu. De gauche à droite : sortir, autres gestes, geste final.
- Le geste final est le dernier, à droite, plein ou rouge (`plein-en-dernier`), et un seul bouton plein se voit à la fois
  (`un-seul-plein`).
- « Annuler », « Fermer » et « Retour » ne sont ni pleins ni rouges (`sortie-jamais-pleine`).
- « Supprimer » et « Effacer » sont rouges (`effacer-en-rouge`). Le clavier part alors sur le bouton qui garde.
- « Annuler » ferme sans rien enregistrer. « Fermer » est pour une fenêtre qui n'a rien à enregistrer, ou qui a fini.

## 3. Liste

- Tableau `.table` dans `.table-wrap`, qui défile seul en largeur et garde ses titres visibles.
- Première colonne : ce que la personne cherche, en lien vers la fiche. Les nombres à droite, les dates comme dans la charte.
- Hauteur de ligne : jamais fixée par un écran. Le choix « Lignes serrées » ([D-1418](../decisions/D-1418.md)) vaut pour toutes les listes.
- Une zone à cliquer garde 24 px de haut, lignes serrées comprises.
- Une liste filtrée jusqu'à être vide le dit, avec « Tout montrer ». Ce n'est pas une page vide.

## 4. État vide

- `EmptyState` : un dessin, une phrase, au plus un geste (`etat-vide-commun`).
- La phrase dit ce qui viendra ici. Le geste est celui du haut de la page, avec les mêmes mots.
- Une lecture ratée n'est pas un état vide : elle montre l'erreur et « Réessayer ».

## 5. Une fonction nouvelle

- Elle a son geste dans `src/renderer/features/search/gestures.ts`, avec `since` : la version qui la montre pour la première fois.
  La recherche, la page « Toutes les fonctions » et le point dans les menus en viennent
  ([D-1415](../decisions/D-1415.md)).
- Elle ne se voit pas tant qu'on ne s'en sert pas : pas de bouton de plus en haut d'une page sans raison.
