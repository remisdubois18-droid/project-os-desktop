# Publications de démonstration dérivées d’Apache POI

Source : <https://github.com/apache/poi>, révision
`f3688f45b0de8934fb32736ba14efc5bbca4a580`, fichiers `test-data/publisher/Sample.pub`
et `test-data/publisher/Simple.pub`. Licence Apache-2.0 (`legal/LICENSE`, copie `LICENSE`) et
avis de redistribution (`legal/NOTICE`, copie `NOTICE`) conservés. Aucun moteur POI ajouté au produit.

Les documents contiennent des textes de démonstration : premier/deuxième encadré, deuxième page,
tableau et liens d’exemple pour Sample ; suites de chiffres pour Simple. Il ne s’agit pas de documents
d’un utilisateur. Les métadonnées d’auteur et chemins de poste ont néanmoins été expurgés.

## Modifications explicitement signalées

Les fichiers livrés sont **des dérivés**, nommés `demonstration.pub` et `texte-simple.pub`.
`transformations.json` fixe les empreintes avant/après, tailles et offsets de chaque remplacement.
Les remplacements ont exactement la même taille en octets : auteur vers « Demo User1 », nom de
compte des chemins vers « Demo », nom du poste vers « TEST-PC0 ». Aucun secteur, offset, flux,
longueur ni contenu de texte affiché n’est déplacé. Les originaux ne sont pas ajoutés au dépôt.
Les noms d’auteur d’origine sont conservés uniquement dans le journal technique de transformation,
pour rendre l’opération reproductible, indépendamment des avis légaux ci-dessus.

Contrôles : taille inchangée, empreintes exactes et absence des anciennes valeurs dans les dérivés ;
lecture du conteneur par `openCfb`, puis **conversion réelle LibreOfficeDev 26.8.0.0 sous Linux**
(`odg:draw8`) des originaux et des dérivés le 2026-10-12. Les tableaux de paragraphes obtenus par
le lecteur ODG de Project OS sont strictement identiques avant/après expurgation.
Preuve hors dépôt : `preuves/formats-pub-corpus-real.log`.

## Sorties de conversion enregistrées

`demonstration.odg` et `texte-simple.odg` sont les sorties réelles, non retouchées, de la conversion
des deux PUB dérivés par `convertFile` (copie isolée, profil de sécurité commun), puis `odg:draw8`.
Leurs tailles et empreintes sont fixées dans `conversions.json` ; les métadonnées ODF ne contiennent
pas les noms de compte ou chemins personnels retirés des fichiers sources.
Elles servent aux tests déterministes du pipeline quand LibreOffice est absent ; ces tests annoncent
un convertisseur simulé. Les tests de conversion réelle sont séparés et ignorés explicitement si
LibreOffice Draw manque. Les sorties ODG ne prouvent pas la présence d’un convertisseur sur un poste.

L’aperçu textuel est F1 : il lit le texte des pages, formes et cellules ; il ne promet pas la mise en page,
les images ni les objets incorporés. Réouverture dans Microsoft Publisher Windows non vérifiée.
