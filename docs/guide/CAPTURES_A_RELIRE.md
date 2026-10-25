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
