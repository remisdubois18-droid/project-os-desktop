# Charte d'apparence de l'interface

- Ce que contient un écran, et dans quel ordre : [modèles d’écran](MODELES_ECRAN.md) (D-1419).
- Référence visuelle : l'apparence « claire et aérée » choisie par le propriétaire (D-374), relue écran par écran (D-375).
  La charte la décrit ; elle ne la remplace pas.
- Valeurs : `src/renderer/jetons.css`, seule feuille où une couleur, une taille ou une ombre s'écrit.
- Contrôle automatique : `tests/unit-web/charte-apparence.test.ts` (couches, tailles, graisses, jetons),
  `tests/unit-web/ui-sombre-couleurs.test.ts` et `tests/unit/ui-charte-contrastes.test.ts` (couleurs). Aucun outil ajouté.

## 1. Principes

1. Une page, une action principale : un seul bouton plein par zone d'écran.
2. Le fond est calme (gris très clair, cartes blanches) ; la couleur sert à dire un état ou à montrer où agir.
3. Une couleur n'est jamais seule à porter un sens : un mot ou une icône le dit aussi.
4. Tout existe en thème clair et en thème sombre.

## 2. Couleurs

Une règle emploie un jeton, jamais une valeur. Chaque couleur du thème clair est redéfinie dans le thème sombre.

| Rôle | Jetons | Emploi |
|---|---|---|
| Fonds | `--bg`, `--surface`, `--surface-2` | page, carte, zone secondaire |
| Texte | `--text`, `--text-2`, `--muted` | texte, texte secondaire, précision |
| Traits | `--border`, `--border-strong` | séparation, contour d'un champ |
| Bouton principal | `--action`, `--action-hover`, `--on-action` | encre en clair, blanc en sombre ; un seul par écran |
| Couleur principale | `--primary`, `--primary-hover`, `--primary-soft`, `--on-accent` | lien, sélection, avancement, barre d'une tâche |
| Repère d'action | `--accent` | égal à `--primary` : trait d'insertion, contour d'un choix |
| États | `--danger`, `--warning`, `--success`, `--info` et leurs `-soft`, `-border`, `-text` | blocage ou erreur, retard ou attention, réussite, information |
| Retard | `--late-bg`, `--late-text` | pastille « En retard », part en retard d'une barre |
| Frise | `--bar-planned`, `--bar-blocked-late` | part prévue d'une tâche en retard, retard d'une tâche bloquée |
| Barre de gauche | `--sidebar-…` | menu seulement |
| Étiquettes, graphiques, schémas | `--label-…`, `--chart-…`, `--diagram-…` | leur écran seulement |
| Page de document | `--paper`, `--paper-text` | reste claire dans les deux thèmes |

Un blocage passe avant un retard (D-513) : il est rouge, avec une main, et vient en premier ; un retard est jaune et s'écrit en jours.
Le rouge (`--danger`) dit « bloqué », « en erreur » ou « effacer », jamais « en retard » ni « important » : une priorité haute est une
pastille neutre en gras, un élément du chemin critique garde la couleur des barres, avec un contour épais et « ! ».

Un `var(--jeton, valeur)` de repli est refusé : le repli cache un jeton qui n'existe pas.

Contrastes : au moins 4,5 : 1 pour un texte, 3 : 1 pour un contour ou un repère. Repères mesurés (clair, sombre) : texte
secondaire sur carte 8,2 et 10,3 ; précision sur carte 5,9 et 6,8 ; blanc sur bouton principal 6,3, encre sur bouton
principal en sombre 6,9.

## 3. Espacements et formes

`--space-1` à `--space-6` : 4, 8, 12, 16, 24 et 32 px. Une règle neuve les emploie ; les anciennes valeurs en pixels sont
reprises quand on touche à l'écran. Arrondis : `--radius` (10 px), `--radius-lg` (14 px, cartes), `--radius-btn` (9 px, boutons).

## 4. Texte

Police : Inter (`--font-ui`). Cinq tailles, trois graisses, rien sous 12 px. Les jetons sont écrits en `rem` : le réglage
« Taille du texte » change la base (14 px) et toutes les tailles suivent.

| Jeton | Taille | Emploi |
|---|---|---|
| `--size-small` | 12 px | précision, pastille, en-tête de tableau, référence |
| `--size-body` | 14 px | texte, champ, bouton, menu, petit titre |
| `--size-lead` | 16 px | titre de carte ou de rubrique |
| `--size-title` | 20 px | titre d'un projet, d'une fenêtre, chiffre à retenir |
| `--size-page` | 24 px | titre de page, chiffre clé |

| Jeton | Graisse | Emploi |
|---|---|---|
| `--weight-normal` | 400 | texte |
| `--weight-medium` | 560 | bouton, libellé de champ, pastille |
| `--weight-strong` | 650 | titre, en-tête, valeur à retenir |

Exceptions : une feuille d'impression s'écrit en points (`print.css`) ; `font-size: 0` masque le texte d'un losange de jalon.

## 5. Composants et états

- **Bouton** : `.btn-primary` (l'action de la page), `.btn-secondary`, `.btn-ghost` (dans une ligne d'outils), `.btn-danger`
  (effacer, retirer) ; `.btn-sm` dans une liste. Jamais deux boutons principaux côte à côte.
- **Place du geste principal** : à droite du titre de la page, sur tous les écrans (D-646). Dans une rubrique d'un projet, écrire les boutons
  dans `<PageActions>` (`components/page-actions.tsx`) : ils se posent dans l'en-tête. Les gestes rares vont derrière « … » (`MenuButton`).
- **Choix entre des vues** : `.view-choice` autour de boutons à `aria-pressed` ; le choix en cours est blanc, cerclé (D-646).
- **Bouton indisponible** : fond `--surface-2`, texte `--muted`, contour fin `--border`, sans transparence
  (`.btn-ghost` : texte `--muted` seulement). La raison est écrite à côté ou
  reliée par `aria-describedby`.
- **Champ** : libellé au-dessus, précision dessous (`.hint`), erreur sous le champ (`.field-error`).
- **Pastille** : `.badge` et ses variantes d'état ; le mot de l'état est toujours écrit.
- **Bandeau** : `.banner-info`, `.banner-warning`, `.banner-error`, pour ce qui concerne l'écran affiché.
- **État vide** : `.empty` (`EmptyState`), un petit dessin, une phrase et au plus une action, sans cadre (D-519). Une page vide ne se
  contente jamais d'une phrase grise ; le dessin se retire quand un formulaire est ouvert (D-646).
- **Retard** : « 12 jours de travail de retard » en toutes lettres ; « 12 j de retard » là où la place manque (carte, case du calendrier),
  avec la phrase entière au survol (D-647).
- **Fenêtre** : `.modal`, titre en 20 px sans trait dessous, un trait fin au-dessus des boutons, action principale à droite ;
  le fond est assombri, pas flouté (D-519).
- **Ligne d'un tableau** : le survol ne recouvre jamais la couleur d'une ligne en erreur ou choisie.
- **Focus** : contour de 2 px `--focus`, jamais retiré sans remplacement.
- **Mouvement** : position seulement, jamais une couleur, un fond ni une opacité ; rien quand le système demande moins
  d'animations.

## 6. Icônes

Une seule famille (`lucide-react`), déclarée dans `src/renderer/components/icons.tsx`.

1. Une icône par entrée principale du menu ; aucune sur les projets ni dans les lignes de tableau.
2. Dans une page : au plus une dans le titre ; ailleurs, seulement là où elle double un mot d'état. Exception, les cartes du
   Kanban (D-514) : la date, les compteurs et les gestes au survol ont une icône ; le mot entier est lu et paraît au survol.
3. Deux tailles (16 et 20 px), un trait, la couleur du texte.
4. Toujours cachée aux lecteurs d'écran : le texte porte le nom.
   Dessin : `components/frise-drawing.tsx` seulement (accueil et écrans vides), dans les couleurs du thème, sans mot, caché de
   même ; jamais de rouge ni de jaune, réservés au blocage et au retard.
5. Un caractère (▸, ▾, ✓, ⌕, ✕, ⛅) ne sert jamais d'icône : il change de dessin d'un poste à l'autre.

## 7. Dates

Une date s'écrit partout de la même façon, par `src/renderer/components/dates.ts` : `22/12/2026`, avec l'heure
`22/12/2026 14:05`. La forme longue (`mardi 22 décembre 2026`) sert au titre d'un jour ou d'une période et à ce qu'un lecteur d'écran prononce.
Exception : une suite de dates dans une phrase (« 2, 9 et 16 novembre »).
La saisie se fait dans le champ de date du navigateur intégré : il montre « jj/mm/aaaa » parce que l'application se déclare en
français (`src/main/main.ts`) ; sous Linux seulement, il suit la langue du système.

## 8. Notifications

Une à la fois, en bas à droite : à côté d'une fenêtre ouverte quand la place le permet, sinon au-dessus de son pied. Un succès
remplace le précédent, sauf si celui-ci propose encore un geste (« Annuler »). Deux annonces du même geste se
lisent dans la même notification. Une réussite se ferme seule
après 4 secondes, davantage si son texte est long ; une notification qui propose « Annuler » reste 10 secondes ; une erreur reste jusqu'à sa fermeture.

## 9. Couches

`src/renderer/couches.css`, première feuille chargée, fixe l'ordre ; la couche de droite l'emporte toujours :

`tiers` < `jetons` < `base` < `ecrans` < `apparence` < `accessibilite`

| Couche | Contenu |
|---|---|
| `tiers` | feuilles des composants externes, importées avec `layer(tiers)` |
| `jetons` | `jetons.css` |
| `base` | `styles.css` : éléments et composants communs |
| `ecrans` | feuille d'un écran, rangée à côté de lui, règles dans `@layer ecrans { … }` |
| `apparence` | `apparence.css` ; un écran y écrit seulement un état que l'apparence générale ne doit pas recouvrir |
| `accessibilite` | `accessibilite.css`, réservée aux corrections d'accessibilité |

Aucune règle hors couche (elle passerait devant toutes les autres), aucun préfixe pour gagner une priorité.
