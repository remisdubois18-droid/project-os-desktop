# Livraison b3-notes — diaporama d'un point : notes de l'orateur, frise, graphique, photo, schéma (mandat D-288, vague 10, CH-384)

- **Statut : livré** (sous réserve de l'intégration par la coordination ; un passage demandé pour un e2e de deck-doc-g, voir plus bas).
- Base : `claude/mandat-autonomie-cp` à `d72e199c8efedb4f510ef0b6247fe6b9265a2842`. Branche : `claude/project-thread-c8grhg` (branche
  désignée par la session, COMMUN § 6).

## Ce que le chef de projet peut faire

Sur un point d'avancement, Claire ouvre « Notes et images du diaporama… », écrit ses notes de l'orateur diapositive par diapositive,
ajoute la frise des jalons du point, le graphique du budget, une photo ou un schéma du projet, puis exporte ou diffuse le diaporama.
L'édition diffusée garde ses notes, qu'elle corrige ensuite dans « Documents », « Modifier dans Project OS », sans PowerPoint.

## Lignes couvertes

| Ligne | Preuve | Couverture |
|---|---|---|
| L2bis-B10 (notes écrites par le chef de projet) | unitaire (clé par diapositive, provenance sur demande, notes relues et modifiables par l'éditeur Doc-G) ; intégration (python-pptx, `slideNotes`) ; e2e (écrire, diffuser, corriger la note en V2, V1 intacte à l'octet) | **couverte** |
| L2bis-B5 (frise des jalons) | unitaire (jalons du cliché, annulés exclus, sans date comptés, pagination, méthode sans type « Jalon ») ; intégration (jalon créé après le point absent, accès limité) ; e2e | **couverte** (formes natives, voir choix 1) |
| L2bis-B4 (graphique du tableau de bord) | e2e (graphique du budget dessiné dans la fenêtre, partie PNG, placé après « Avancement ») ; intégration (image PNG placée) | **couverte** pour le graphique du budget (seul graphique de l'encart du tableau de bord) |
| L2bis-B6 (photo) | e2e (PNG choisi sur le poste, texte de remplacement, légende ; fichier non image refusé nommé) ; intégration (JPEG) | **couverte** |
| L2bis-B8 (schéma) | unitaire et intégration (image placée, relations) ; code écran : `documents.listDiagrams`, `documents.readDiagram`, SVG du noyau | **partielle** : le geste écran « Ajouter le schéma » n'est pas joué en e2e |
| Titre en espace réservé « titre » (limite de deck-doc-g) | unitaire (un seul espace réservé par diapositive, masque et mise en page « Titre seul », reconnu par l'éditeur) ; intégration (python-pptx `shapes.title` = titre) ; e2e (« Titre de la diapositive N ») | **couverte** |
| Sans option : diaporama d'avant sauf le titre | unitaire : paquet **identique à l'octet** à celui de la base (relevé par un arbre jetable de `d72e199c`, `tests/fixtures/mandat-b3-notes-base-deck.json`) une fois la forme du titre, le masque et la mise en page mis à part ; intégration : 10 diapositives, aucune note, aucune image | couverte |
| Image refusée nommée (taille, format) | unitaire (octets qui ne sont pas une image, image de plus de 1 Mio) ; intégration (refus nommé, aucun fichier écrit) ; e2e (fichier texte refusé, texte de remplacement manquant dit avant tout export) | couverte |
| Accès limité | intégration : Bob, qui ne lit que les actions, n'obtient aucun jalon sur la frise | couverte (espace d'équipe simulé, D-291 Q25) |

## Changements visibles

1. **Tout diaporama de point** : le titre de chaque diapositive est un espace réservé « titre » (mêmes position, police, taille,
   graisse) ; le masque et la mise en page déclarent cet espace (mise en page « Titre seul » au lieu de « Vide »). PowerPoint, le mode
   plan et le vérificateur d'accessibilité voient un titre. Dans l'éditeur Doc-G, le titre devient « Titre de la diapositive N » et les
   paragraphes suivants sont renumérotés (voir le passage demandé). Aucun autre octet ne change sans option (essai d'égalité à la base).
2. Onglet « Points d'avancement » : bouton « Notes et images du diaporama… » sur chaque point, panneau des choix, et une phrase sous le
   point qui dit ce que portera le diaporama. « Exporter le diaporama » et le diaporama de « Diffuser… » emportent ces choix.
3. Diaporama avec choix : notes de l'orateur, diapositive « Frise des jalons » après « Prochaines échéances », diapositives image
   (titre, image, légende) après la diapositive choisie.

## Contrat et migration

- Ajout seul dans `src/core/contracts/api/reports.ts` : `REPORT_DECK_SLIDE_KEYS`, `ReportDeckSlideKey`, `REPORT_DECK_NOTE_MAX`,
  `REPORT_DECK_IMAGES_MAX`, `reportDeckOptionsSchema`, `ReportDeckOptions`, paramètre facultatif `deck` de `report.exportDeck`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « `report.exportDeck` : paramètre facultatif `deck` (tranche b3-notes, CH-384) — notes
  de l'orateur par diapositive (`notes`, clés `REPORT_DECK_SLIDE_KEYS`), provenance générée (`provenanceNotes`), frise des jalons du
  cliché du point (`milestones`), images PNG ou JPEG en base64 canonique (`images` : `after`, `title`, `alt`, `caption`, `data` ;
  20 au plus, 1 Mio chacune, 8 Mio de base64 ensemble) ; absent : le diaporama d'avant. »
- Aucune migration, aucun droit nouveau (même droit que l'export du diaporama).

## Fichiers modifiés

- `src/core/presentations/deck-build.ts` : espace réservé « titre » (diapositives, masque, mise en page), type `milestones`, pagination.
- `src/core/reports/deck.ts` : clés stables, notes du chef de projet, `pointMilestones`, diapositive de la frise, placement des images,
  `REPORT_DECK_SLIDE_LABELS`, `MILESTONE_FRISE_TITLE`.
- `src/backend/modules/reports/service.ts` : `packageBytes` (parties binaires), `exportDeck` (`deck`), `deckChoices`.
- `src/core/contracts/api/reports.ts` : ajout seul (ci-dessus).
- `src/renderer/features/reports/ReportsTab.tsx` : panneau « Notes et images du diaporama… », images faites dans la fenêtre.
- Essais neufs : `tests/unit/mandat-b3-notes.test.ts`, `tests/integration/mandat-b3-notes.test.ts`, `tests/e2e/mandat-b3-notes.spec.ts`,
  `tests/fixtures/mandat-b3-notes-base-deck.json`. Cette note.
- `drawingml.ts` n'a pas eu besoin d'être touché.

## Commandes exécutées (Linux, conteneur)

| Commande | Résultat |
|---|---|
| Préparation COMMUN § 6 | toutes réussies ; `prepare-access` refusé deux fois (HTTP 429 Jackcess), réussi au troisième essai ; `bubblewrap` après `apt-get update` ; `git cat-file -e 990da057^{commit}` réussi |
| Essais rouges sur la base (arbre jetable `d72e199c`, fichiers d'essai seuls) | unitaire 15 échecs sur 19, intégration 5 sur 5 |
| `npx vitest run tests/unit/mandat-b3-notes.test.ts tests/integration/mandat-b3-notes.test.ts` | **25 réussis** (20 + 5 ; python-pptx 1.0.2 et LibreOffice présents, aucun saut) |
| Voisins unitaires (`bao-7-*`, `mandat-deck-doc-g`, `mandat-doc-g-pptx/xlsx`, `mandat-l3-1/4/4b/5/5b/5c*`, `fmt-pptx*`, `pptx-notes*`, `equipe-droits-g1a-compilation`) | 21 fichiers, 224 réussis |
| Voisins intégration (`bao-7-*`, `mandat-b2-diaporama`, `mandat-l3-*`, `coord-d268-relance*-budget`, `equipe-droits-g1a-sens-inchange`, `fmt-pptx*`, `mandat-doc-g-*`) | 17 + 15 fichiers, 116 + 82 réussis, 1 ignoré |
| Voisins unit-web (`mandat-l3-*`, `bao-7-*`, `mandat-seance-points`, `mandat-doc-g-editeurs`) | 12 fichiers, 110 réussis |
| `npx vitest run tests/unit/` (avant la reprise de la relecture) | 11 820 réussis, 49 ignorés, **1 échec préexistant** : `onglets-projet-garde.test.ts` (accès direct à la barre du projet dans `tests/e2e/mandat-atelier-exigence.spec.ts:106`), **rouge aussi sur la base** `d72e199c` (vérifié dans l'arbre jetable) |
| Après la reprise : unitaire et intégration de la tranche + 8 fichiers voisins | 89 réussis |
| `npm run typecheck` | code 0 |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-b3-notes.spec.ts --trace off` | **1 réussi** |
| e2e voisins : `mandat-b2-diaporama`, `bao-7-diaporama`, `mandat-l3-4b-edition-diffusee`, `mandat-l3-5-point`, `mandat-l3-5b-porteur` | 8 réussis |
| e2e `mandat-deck-doc-g` | **1 échec attendu** : libellés de l'éditeur changés par l'espace réservé « titre » ; avec les trois libellés corrigés (copie jetable, non commitée) : **réussi**. Voir le passage demandé |

## Mutations (une à la fois, restauration vérifiée)

| | Mutation | Essais devenus rouges |
|---|---|---|
| M1 | titre écrit en zone de texte au lieu de l'espace réservé | unitaire : 2 |
| M2 | note du chef de projet ignorée | unitaire : 3 |
| M3 | frise : tout type compté comme jalon | unitaire : 1 |
| M4 | image placée avant la diapositive choisie (`<` au lieu de `<=`) | unitaire : 2 |
| M5 | service : frise jamais demandée | intégration : 3 |
| M6 | frise : annulés gardés | unitaire : 1 |
| M7 | contrôle d'image de l'écrivain retiré | unitaire : 2 |
| M8 | écran : choix jamais passés à l'export | e2e : rouge (« Partie absente : ppt/notesSlides/notesSlide2.xml ») |
| M9 | taille du titre changée (2 800 → 2 600) | unitaire : 1 (essai d'égalité à la base) |

## Reprise après relecture indépendante (agent en lecture seule)

Retenu :
- photo : le contrôle d'entrée unique du tableau blanc (`inspectWhiteboardImage`, stade `input` : type par les octets, 1 Mio,
  dimensions de l'en-tête avant décodage) s'applique à tout fichier ; plus aucune signature recopiée ni décodage d'un fichier non borné ;
- saisie gardée pendant l'encodage d'une image (mises à jour fonctionnelles de l'écran) ;
- image sans titre ou sans texte de remplacement dite et nommée avant tout export ou toute diffusion (le contrat la refuserait sans la
  nommer) ; e2e ajouté ;
- essai « sans option » qui peut rougir : égalité à l'octet avec le paquet de la base ;
- message de la borne totale exact (8 Mio de base64, environ 6 Mio d'images) ;
- prédicat de trait unique `hasItemTrait` pour les jalons ; noms de formes distincts sur la frise.

Non retenu : borne `REPORT_DECK_IMAGES_MAX` recopiée dans le contrat (le contrat n'importe pas l'écrivain ; l'essai d'égalité
existe). Écrits ci-dessous : méthode actuelle appliquée au cliché, notes répétées sur les suites, préparation de réunion sans les choix.

## Relance 1 (relecture de la coordination, moment C)

- En-tête de `deck-build.ts` : l'exception au « paquet d'avant » (forme du titre, masque, mise en page) et la mise en page « Titre seul »
  (`titleOnly`) sont écrites.
- `photoImage` (`ReportsTab.tsx`) : comme `prepareWhiteboardImage`, le résultat ré-encodé doit garder le type reçu et les dimensions
  dessinées, sinon il est refusé (« l’image n’a pas pu être lue par ce poste »).
- Vérifié : `npm run typecheck` code 0, `lint:boundaries` conforme, unitaire `mandat-b3-notes` et `bao-7-diaporama` 37 réussis, e2e
  `mandat-b3-notes` réussi sur le produit reconstruit.
- Le correctif de `tests/e2e/mandat-deck-doc-g.spec.ts` et la ligne de `CONTRACTS.md` § 8 sont posés par la coordination.

## Choix de la session, à confirmer

1. **Frise en formes natives** (ligne, losanges, textes) et non en image : modifiable dans PowerPoint et dans Project OS, lue comme du
   texte par un lecteur d'écran, aucune partie binaire. Jalons à intervalles égaux, dans l'ordre des dates (la date est écrite).
2. Frise tirée du **cliché du point** (jalons du jour du point, réduits au lecteur), avec la **méthode actuelle** du projet pour savoir
   quel type est un jalon.
3. Graphique : celui du budget de l'encart du tableau de bord, **du jour** de l'export (la légende le dit : « tableau de bord du jour,
   et non du point »).
4. Images faites dans la fenêtre, à 1 920 points de côté au plus ; photo de plus de 1 Mio refusée (règle du tableau blanc), comme un
   collage dans un tableau blanc.
5. Choix gardés **en mémoire de l'écran** tant que l'onglet est ouvert (aucun enregistrement, aucune migration). La préparation d'une
   réunion (`PreparationPanel`) joint le diaporama sans ces choix.
6. Une note écrite sur une diapositive paginée est répétée sur chaque « (suite) », comme la provenance générée.
7. Provenance générée seulement sur demande (case à cocher), après la note du chef de projet.

## Passages demandés à la coordination

- **`tests/e2e/mandat-deck-doc-g.spec.ts`** (deck-doc-g), lignes 115-117, 132, 137 : le titre est maintenant reconnu.
  `'Diapositive 1, paragraphe 1'` → `getByLabel('Titre de la diapositive 1', { exact: true })` ; `'Diapositive 2, paragraphe 3'` →
  `'Diapositive 2, paragraphe 2'` ; `'Diapositive 1, paragraphe 2'` → `'Diapositive 1, paragraphe 1'`. Joué sur une copie : vert.
  Le commentaire de tête de ce fichier (limite « notes non demandées par l'export ») peut aussi être retiré.
- Facultatif, pour une seule voie d'entrée des images : déplacer `prepareWhiteboardImage` / `drawDiagramPng` (`features/diagrams`) vers
  `renderer/components` ; l'isolement des modules d'interface interdit à `features/reports` de les importer, d'où le court ré-encodage
  écrit dans `ReportsTab.tsx` (les règles, elles, restent celles du noyau).

## Phrases du guide pour la coordination

La consigne cite les guides 07 et 08 ; le paragraphe des points d'avancement est dans `04-projets-vues.md`.

- Guide 04, paragraphe « Exporter en Word et Exporter le diaporama », à ajouter :
  > **Notes et images du diaporama…** prépare le diaporama de ce point : vos notes de l’orateur, diapositive par diapositive (et, si vous
  > le cochez, la provenance des données), la frise des jalons du point, le graphique du budget, une photo ou un schéma du projet. Chaque
  > image demande un texte de remplacement, lu par un lecteur d’écran. Ces choix servent à « Exporter le diaporama » et à « Diffuser… »
  > en diaporama tant que l’onglet reste ouvert. Une photo de plus de 1 Mio, ou un fichier qui n’est pas une image PNG ou JPEG, est refusé.
- Guide 08, paragraphe sur « Modifier dans Project OS » d'une présentation, à ajouter :
  > Les notes de l’orateur d’un diaporama diffusé depuis un point se corrigent ici, sous chaque diapositive ; le titre de chaque
  > diapositive apparaît comme « Titre de la diapositive ».

## Questions pour le propriétaire

- Faut-il **garder** les notes et images du diaporama d'un point d'une fois sur l'autre (aujourd'hui, elles sont perdues à la fermeture
  de l'onglet) ? Choix prudent retenu : non, rien n'est enregistré.
- La frise des jalons doit-elle montrer les jalons **du jour du point** (choix retenu) ou ceux du jour de l'export ?

## Limites

- Q12 : aucun poste Windows ni PowerPoint réel joué. Le fichier est relu par python-pptx, par les lecteurs du produit et converti par
  LibreOffice.
- Geste écran « Ajouter le schéma » non joué en e2e (le paquet avec image est prouvé en unitaire et en intégration).
- Éditeur complet du diaporama (réordonner, dupliquer, retirer : B1) et charte `.potx` (B2) hors de cette tranche (vague 11, Q12).

## Commits

Voir la tête de la branche `claude/project-thread-c8grhg` (le hash est donné dans le message de fin du fil).
