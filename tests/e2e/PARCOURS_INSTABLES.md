# Registre des parcours d'écran instables (EFC-02)

Un parcours **instable** échoue au hasard : sur un commit, il passe chez l'un et casse chez l'autre, sans changement du
code qu'il essaie. Il fait perdre confiance dans le flux « Parcours d'écran » et masque les vraies pannes. Ce registre
dit lesquels l'ont été, pourquoi, et ce qui a été fait.

## Règle

1. Un rouge au hasard (le même parcours repasse sans changement) s'inscrit ici, avec le passage GitHub qui le montre.
2. On cherche la cause : presque toujours une attente fixe (`waitForTimeout`) ou une action lancée avant que l'écran ait
   fini ce qu'il faisait. On corrige en **attendant un état** (élément visible ou caché, valeur affichée, valeur lue par
   l'API avec `expect.poll`) ; jamais en allongeant une attente fixe.
3. Pas de correction possible tout de suite : le parcours est mis en quarantaine par `test.fixme(...)` avec un renvoi
   vers sa ligne ici (« quarantaine »). Il en sort quand la cause est corrigée.
4. Objectif : aucun rouge au hasard sur 5 passages complets de suite du flux « Parcours d'écran ».
5. Une attente fixe qui reste doit dire pourquoi le temps doit vraiment passer : commentaire `// attente voulue : …`.
   L'essai `tests/unit/efc02-attentes-fixes.test.ts` refuse une nouvelle attente fixe sans ce commentaire.

## Relevé des 54 derniers passages (du 16/12 au 18/12/2026)

20 verts, 24 rouges, 10 annulés. Relevé fait le 21/12/2026 à partir des journaux GitHub (`gh api …/parcours-ecran.yml/runs`).
La plupart des rouges sont des pannes réelles de branches en cours, corrigées avant fusion (par exemple les 7 parcours
rouges ensemble sur six commits du 18/12 entre 00:23 et 01:20, réparés par 74bb2d7). Restent ceux qui ont échoué sur
des commits sans rapport entre eux :

| Parcours | Rouges (commits distincts) | Dernier rouge | Cause | État |
|---|---|---|---|---|
| `mandat-b3-notes.spec.ts:70` (diaporama d'un point) | 1 (main e1751fd) | 50353799076 | « Diffuser… » cliqué pendant que « Fermer » enregistrait encore les choix du diaporama : second enregistrement sur la même révision, refusé (`CONFLICT`), la fenêtre ne s'ouvrait pas | **Corrigé** (21/12, EFC-02) : on attend la fermeture du panneau |
| `tl3-filtres-complets.spec.ts:390` (touches f et x) | 1 (main e1751fd) | 50353799076 | Chaque vue relit au montage le réglage « touches f et x » ; un f tapé avant la fin de cette lecture ne fait rien | **Corrigé** (21/12, EFC-02) : f retapé jusqu'à l'ouverture de la fenêtre ; contrôle « focus hors de la vue » fait après |
| `extensions-host.spec.ts:307` (hôte isolé) | 8 (dont main 9024d56, 1db11d8 le 21/12) | 51071809064 (22/12) | La requête coupée était comptée par processus : partie avant que celui de la fenêtre isolée existe, elle n'était rattachée à aucune exécution (journal vide) | **Corrigé** (22/12, f1a4880) : l'application compte par fenêtre ; l'essai envoie aussi une requête dès la création de la fenêtre. À surveiller |
| `t5-collage.spec.ts:62` et `:87` | 1 (21/12, 1d1363d, après la vague 2 de l'audit) | demande 152 | Sur un tableau sans carte, les noms des colonnes étaient lus avant leur affichage (« Colonne undefined ») | **Corrigé** (21/12) : on attend les colonnes avant de les lire |
| `mandat-b1-console.spec.ts:111` | 1 (21/12, 1d1363d) | demande 152 | La première fenêtre née après « Projeter » était prise pour l'écran public ; une fenêtre passagère se fermait (« Target page … closed ») | **Corrigé** (21/12) : on attend la fenêtre de `public.html` elle-même |
| `mandat-seance-points.spec.ts:84` | 0 (vu en local, 1 fois sur 6 à 15) | relecture de la demande 224 (23/12) | Même cause que `mandat-b1-console` : la fenêtre cachée qui lit un PDF pour la recherche était prise pour l'écran public, puis se fermait. L'écran public, lui, restait ouvert (relevé des événements de la fenêtre) | **Corrigé** (23/12) : `helpers/ecran-public.ts`, employé par les onze parcours qui projettent |
| `bao8-budget-complet.spec.ts:62` | 1 (21/12, adcf04e) | demande 152, part 1/8 | « ongletProjet(« Budget ») » échoue après 15 s alors que « Budget » figure dans le menu relevé : rubrique pas atteinte à temps sur GitHub ; vert 3 fois sur 3 ici et au passage précédent | **À surveiller** (aide `tests/e2e/helpers/onglets-projet.ts`) ; hors du lot de fumée |
| `bao-6-graphiques.spec.ts:106` | 3 | 50191917042 | Changement de rubrique avant l'enregistrement de la fiche | Corrigé le 18/12 (6b26f18) ; à surveiller |
| `bao12-registre-carte.spec.ts:29` | 3 | 50197271049 | Gestes du projet chargés après l'ouverture de la fenêtre « Rechercher ou demander » | Corrigé le 18/12 (74bb2d7) ; à surveiller |
| `d422-ecrans-metier.spec.ts:31` | 3 | 50197872220 | Recalage sur la barre « Rechercher ou demander » | Corrigé le 18/12 (72e75c6) ; à surveiller |
| `mandat-kanban-focus.spec.ts:160` | 3 | 50162700532 | Recalage sur le lot D | Corrigé le 17/12 (2e78258) ; à surveiller |

Aucun parcours en quarantaine au 21/12/2026. Passages de la demande 152 : deux complets entièrement verts (cb62da9, 3400aaf) ; deux interrompus par une poussée suivante (9d8bfaa : 6 parts vertes ; cd1a0b8 : préparation refusée par Maven Central, corrigée) ; puis 1db11d8, dont le seul rouge est `extensions-host` ci-dessus, corrigé depuis.

## Défaut de l'application relevé en passant

`mandat-b3-notes` : un double geste rapide « Fermer » puis « Diffuser… » sur un point d'avancement peut afficher un refus
« modifié entre-temps » au lieu d'ouvrir la fenêtre (`ReportsTab.tsx`, `persistDeck` lancé deux fois sur la même
révision). Gêne réelle mais rare ; à corriger dans l'écran (hors de ce chantier, qui ne touche pas `src/`).
