# Captures régénérées à relire — lot R-48 (MC112)

Les dix captures ci-dessous ont été régénérées au lot « captures R-48 » (commit `4fa04c64`, branche
`devin/s-captures-r48`, audit par double passage e2e croisé avec une distance en pixels). La suite e2e
est verte et `docs/guide/verifier-guide.mjs` passe ; `node scripts/check-captures.mjs` contrôle le
format, les dimensions et les citations. **Reste la relecture visuelle humaine** (annoncée dans
`docs/coordination/LIVRAISONS.md`, livraison LIV-20261009-1030-COORD : « Reste : revue visuelle
humaine des 10 images ») : ce fichier en est la fiche.

Pour chaque ligne : ouvrez l'image, puis cochez le résultat. Un FAIL est consigné à la coordination
avec le nom du fichier et le motif (une capture d'écran de l'écart suffit).

Points communs à vérifier sur toutes (non répétés dans le tableau) :

- texte lisible à la largeur affichée (900 px de large ; sources PNG 1264×801 dans
  `test-results/screens`) ;
- cadrage complet : rien d'essentiel n'est coupé en haut, en bas ou à droite ;
- données d'exemple neutres (pas d'organisation réelle, pas de secret réel — les jetons montrés sont
  ceux d'un passage d'essai local) ;
- cohérence avec le paragraphe qui l'introduit : la capture illustre ce que le texte décrit.

| # | Fichier | Section du guide qui la cite | Ce que la capture doit montrer | Point précis à vérifier | Résultat |
|---|---|---|---|---|---|
| 1 | `images/access-03-apercu.webp` | `13-comptes-equipe.md`, § « Refus et aperçu des permissions » | Le tableau **Permissions effectives** pour un compte et une portée choisis | Le tableau nomme chaque capacité accordée **et le rôle qui la donne** ; le dépliant « Règles et limites du contrôle des droits » est visible ; aucune colonne tronquée | ☐ PASS ☐ FAIL |
| 2 | `images/access-05-consequences.webp` | `13-comptes-equipe.md`, même § | La note « Conséquences pour ce compte » | La note est visible **et énonce un effet surprenant** du rôle (le texte donne l'exemple « droit d'écriture sans droit de lecture : aucun projet visible » — la capture doit montrer une conséquence de ce genre, pas un simple récapitulatif) | ☐ PASS ☐ FAIL |
| 3 | `images/hosting-01-jeton.webp` | `13-comptes-equipe.md`, § « Héberger le point sur ce poste » | Le **jeton d'amorçage** affiché une seule fois à la création du point | L'avertissement « affiché une seule fois » est lisible ; le bouton **J'ai noté le jeton** est présent ; le jeton montré est une valeur d'essai locale, pas un secret réel | ☐ PASS ☐ FAIL |
| 4 | `images/hosting-02-en-marche.webp` | `13-comptes-equipe.md`, même § | Le point **relancé** (« Point relancé à la même adresse », texte alternatif) | L'état « en marche » est affiché avec l'**adresse à configurer sur les postes** ; l'adresse est celle du premier démarrage (port retenu) ; les boutons « Arrêter le point » et « Sauvegarder » du paragraphe sont visibles ou cohérents avec le cadrage | ☐ PASS ☐ FAIL |
| 5 | `images/team-setup-04-rejoint-depuis-accueil.webp` | `13-comptes-equipe.md`, § « Mettre en place l'équipe », paragraphe « Rejoindre une équipe » | Jonction réussie **sous Windows** : espace ouvert, compte choisi, **poste inscrit** | Le compte « Bob » apparaît comme compte choisi ; la section « Point de synchronisation » affiche **« poste inscrit »** ; **aucune** notification « poste non inscrit » (c'est ce qui la distingue de `team-setup-05-rejoint-https-epingle.webp`, produite sous Linux sans coffre) | ☐ PASS ☐ FAIL |
| 6 | `images/h01-correspondances.webp` | `10-import.md`, § « Importer un tableau de suivi », étape 4 | L'écran **Correspondances** d'un import | L'**encodage et le séparateur détectés** sont affichés ; chaque colonne du fichier a une destination proposée **et modifiable** ; une valeur inconnue à rapprocher (le texte cite un statut « Suspendue ») est identifiable si elle figure dans le fichier d'exemple | ☐ PASS ☐ FAIL |
| 7 | `images/h02-apercu.webp` | `10-import.md`, même §, étape 5 | L'**aperçu** avant import | La mention « rien n'est encore enregistré » est visible ; chaque ligne porte son état (à créer, à mettre à jour, inchangée, en erreur) ; s'il y a une erreur, elle est expliquée **par ligne et par colonne** (le texte cite « 31/02/2026 : cette date n'existe pas ») | ☐ PASS ☐ FAIL |
| 8 | `images/h03-compte-rendu.webp` | `10-import.md`, même §, étape 6 | Le **compte rendu** après import | Le décompte écrit en une fois est affiché ; le bouton **Exporter le compte rendu…** du paragraphe est visible ; les états des lignes correspondent à ceux de l'aperçu (cohérence avec la capture 7) | ☐ PASS ☐ FAIL |
| 9 | `images/h09-decisions.webp` | `10-import.md`, § « Décisions déjà prises » | La **confirmation distincte** demandée pour les décisions importées « prises » | La confirmation est **distincte** de l'import (case à cocher ou dialogue à part, pas un simple récapitulatif) ; le statut « prise » et la trace « à votre nom » sont nommés ; le texte n'est pas confondu avec le compte rendu ordinaire | ☐ PASS ☐ FAIL |
| 10 | `images/h07-documents.webp` | `10-import.md`, § « Importer des documents existants » | Des documents importés **tracés à l'historique** | Les documents importés sont listés avec leur provenance « import » (le paragraphe le garantit) ; le cadrage montre bien l'onglet ou la liste visé, pas un autre écran ; cohérence avec « tracés à l'historique » du texte alternatif | ☐ PASS ☐ FAIL |

## Après la relecture

- Toutes PASS : le consigner (date, relecteur) dans une réponse à la coordination ; les captures sont
  réputées relues.
- Un FAIL : ne pas corriger l'image soi-même — le régénérer relève du chantier S (captures produites
  par `npm run test:e2e` puis `node docs/guide/reduire-captures.mjs`). Décrire l'écart constaté.

## Écrans à recapturer — lot séance et compte rendu (SCR-G, 2026-10-25)

Aucune capture n'a été prise pour ce lot (parcours non rejoué à l'écran). À produire par le chantier S :

| Écran | Chapitre | À montrer |
|---|---|---|
| Console de séance | `09-reunions-enregistrements.md`, § « Le point courant et le minuteur » | Bandeau « Point n sur N », « Suivant : … », minuteur, Précédent / Suivant |
| Saisie d'un objet en séance | idem, § « Saisir un objet en séance » | Dialogue « Saisir un objet depuis … » |
| Bandeau de clôture | idem, § « Avant de tenir la réunion » | « À faire avant de tenir la réunion » avec les noms ; dialogue de dérogation |
| Brouillon à données modifiées | idem, § « Rédiger et publier » | Avertissement « Données modifiées depuis la génération » et Publier inactif |
| Export d'une version | idem, § « Exporter un compte rendu publié » | Choix du format, **Ranger dans la réunion**, **Enregistrer sous…** |
| Conditions sur les objets liés | `03-methodes-studio.md` | Bloc **Objets liés** d'une transition |
| Section « Liste d'objets d'un type » | `03-methodes-studio.md`, § « Sections de compte rendu qui listent des objets » | Type, états, champs affichés, genre de lien |

---

# Captures qui montrent encore « Phase », « Phases et jalons » ou « Jalon » — à refaire par une personne (SM-34, D-211, D-208 D3)

**Pourquoi.** Au lot SM-27, l’écran a changé de mots : « Phase » devient **Étape** (rubrique **Étapes et jalons**, **Étape en cours**, colonne **Étape**), et les états d’une carte disent **Statut**. Le texte du guide a suivi ; **les images n’ont pas été refaites** (elles sont produites par les parcours e2e et réduites en WebP). Ce lot ne les refait pas : une capture refaite sans relecture humaine ne prouverait rien de plus.

**Ce qui est constaté (lu à l’image) et ce qui reste à relire.**

| État | Fichier (`docs/guide/images/…`) | Cité par | Ce qu’il faut voir / refaire |
|---|---|---|---|
| **Constaté, à refaire** | `12-phases.webp` | `05-phases-jalons.md` | Montre l’onglet « Phases et jalons », « Phase en cours : Réalisation », la colonne « Phase » du « Planning des jalons ». À refaire avec les mots Étape. |
| À relire (écran de projet : la barre d’onglets montre « Phases et jalons ») | `03-liste.webp`, `04-kanban.webp`, `05-planning.webp`, `06-calendrier.webp`, `07-transition-bloquee.webp`, `08-historique-apres-redemarrage.webp`, `09-cockpit.webp`, `10-derogation.webp`, `13-cloture.webp`, `14-references.webp`, `ec13-02-projet.webp`, `ui-d-02-six-familles.webp` | chapitres 03, 04, 05 | Refaire toute capture où la barre d’onglets du projet est visible : l’onglet s’appelle maintenant « Étapes et jalons ». |
| À relire (dialogue ou fiche de projet ; la barre d’onglets n’est pas toujours visible) | `11-migration-impact.webp` (le dialogue ne montre pas le mot ; le fond peut le montrer) | chapitre 03 | Refaire seulement si « Phase » ou « Jalon » y figure. |
| À relire (Studio : éditeur, frise, points) | `ec10-01-studio.webp`, `ec10-02-fiche.webp`, `ec13-01-studio.webp`, `studio-01-catalogue.webp`, `studio-02-champ.webp`, `studio-03-transition.webp`, `studio-04-depreciation.webp`, `studio-04-simulation.webp`, `studio-07-versions.webp`, `studio-08-apercu-import.webp`, `studio-09-formule.webp`, `studio2-01-sections.webp`, `studio2-03-risques.webp`, `studio2-04-impact.webp`, `16-formulaire-sections.webp` | chapitre 03 | Refaire celles qui montrent un onglet « Phases », « Phase », « Jalon » ou un état d’une carte nommé « Étapes ». |
| À relire (autres chapitres) | toute capture d’un écran de projet dans les chapitres 06, 07, 08, 09, 14, 16 | — | Même règle : barre d’onglets du projet visible → refaire. |

**Non constaté** : je n’ai relu à l’image que `12-phases.webp` et `11-migration-impact.webp` ; la liste « À relire » est faite d’après la section qui cite l’image et la présence de l’écran de projet, **sans** l’avoir ouverte chaque fois. Une personne tranche capture par capture.

**Comment refaire** (sous Linux ou Windows, à partir d’une copie propre du dépôt) :

```bash
npm ci
node scripts/build.mjs
node scripts/run-e2e.mjs tests/e2e/guide-captures.spec.ts      # captures « s-* » ; les autres viennent des parcours qui les citent (grep du nom dans tests/e2e)
node docs/guide/reduire-captures.mjs                           # test-results/screens → docs/guide/images (WebP)
node scripts/check-captures.mjs                                # format, dimensions, citations
node docs/guide/verifier-guide.mjs                             # liens, images, états
```

Pour chaque image refaite : l’ouvrir, cocher « PASS » ci-dessous (mots Étape / Étapes et jalons, rien de coupé, données d’exemple neutres), consigner un FAIL au propriétaire avec le nom du fichier.

☐ `12-phases.webp` ☐ `03-liste.webp` ☐ `04-kanban.webp` ☐ `05-planning.webp` ☐ `06-calendrier.webp` ☐ `07-transition-bloquee.webp` ☐ `08-historique-apres-redemarrage.webp` ☐ `09-cockpit.webp` ☐ `10-derogation.webp` ☐ `13-cloture.webp` ☐ `14-references.webp` ☐ `ec13-02-projet.webp` ☐ `ui-d-02-six-familles.webp` ☐ les huit à quinze captures du Studio ci-dessus.

## Captures à ajouter pour `docs/guide/studio/` (SM-34)

Les huit pages courtes n’ont pas toutes leur image (aucune capture existante ne montre l’écran concerné avec les mots d’aujourd’hui) : **01** fenêtre « Créer ma méthode », page « Nom de la méthode » ; **02** frise des étapes et panneau d’une étape ; **03** panneau d’étape avec « Ajouter un document » et liste « Documents à fournir » ; **04** onglet « Règles de la méthode » avec la ligne « En clair » ; **05** fenêtre « Essayer ma méthode » avec deux scénarios. Les pages 01, 05, 06 et 07 emploient encore des captures de l’ancien écran (légende « ancien écran » : `studio-01-catalogue`, `studio-04-simulation`, `studio2-04-impact`, `studio-07-versions`, qui montrent « phases » ou « Retour au catalogue ») : à refaire avec celles de la liste ci-dessus.

## Capture à refaire après l'étape 3b d'EQUIPE-DROITS (D-274)

☐ `docs/guide/images/access-02-refus.webp` : montre l'ancien texte du refus (nom de méthode entre parenthèses) ; le refus dit maintenant l'opération par son nom en français.
