# 7. Portefeuille

Cas d’usage : UC-21. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `afef7f9`) |
|---|---|
| Indicateurs consolidés, remontée au projet source | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Dépendances entre projets, conflits, cycles refusés | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Charge partagée et capacité appliquée | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Export du graphe des dépendances en `.vsdx` (onglet **Dépendances** d’un projet et Portefeuille) | `STATUS.md`, UC-21 : intégré ; fichier relu par le lecteur du produit (test d’intégration) ; e2e `portfolio-export-vsdx.spec.ts` ; ouverture dans Visio et LibreOffice Draw **non vérifiée** ; en mode équipe, un compte exporte les dépendances des projets qu’il lit (déclaré au catalogue des droits) ; depuis le moment C MC20, un élément d’un projet que le compte ne lit pas est masqué (« élément d’un projet non accessible », ni référence, ni titre, ni projet) dans l’onglet et dans le fichier `.vsdx` ; depuis le moment C MC25 (règle définitive), un élément n’est en clair que si le compte peut lire cet élément ou son projet, ou a « Lire les dépendances » attribué sans condition sur ce projet ; « Lire les dépendances » attribué sur tout l’espace ou sous condition ne lève jamais le masque (lire l’élément ou son projet, même par une permission sur tout l’espace, le met en clair) ; les mêmes éléments sont masqués dans le portefeuille et dans l’onglet d’un projet ; un élément masqué est transmis « sans statut de projet ni « supprimé » » ; depuis le moment C MC26, un élément masqué s’affiche dans l’onglet d’un projet et dans le portefeuille par son seul libellé neutre, sans bouton vers le projet illisible, « ni projet, statut, type, état, dates ou « supprimé » » ; Windows non vérifié |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |

## Indicateurs

Menu **Portefeuille**, onglet **Indicateurs** : une ligne par projet (méthode, phase, prochain jalon et date
dépassée, budget, dépendances…). Les projets peuvent suivre des méthodes différentes : un indicateur sans objet est
marqué « Non applicable », avec l’explication. Le tableau des projets vient en premier, puis les synthèses ; la règle
de calcul de chaque synthèse est repliée sous « Comment est-ce calculé ? ». Dans la liste des projets, la carte d’un
projet indique le nombre d’éléments en retard, si votre compte peut lire le portefeuille. **Chaque valeur ouvre le
projet source** sur le bon onglet.

![Portefeuille](images/f02-portefeuille.webp)

## Dépendances entre projets

Dans un projet, onglet **Dépendances** : choisissez l’**Élément du projet (aval)**, recherchez la cible dans un autre
projet, puis **Ajouter la dépendance**. Un conflit de dates est expliqué (« L’échéance de l’amont … dépasse le début
de l’aval … ») ; une dépendance circulaire est refusée. Le projet amont voit la dépendance sous « nécessaire à ».
Pour une méthode sans dates, l’onglet l’indique.

![Dépendance en conflit](images/f01-dependances-projet.webp)

### Exporter le graphe des dépendances

Le bouton **Exporter le graphe (.vsdx)…**, dans l’onglet **Dépendances** d’un projet et dans le **Portefeuille**,
enregistre un fichier `.vsdx` : une forme par élément, une flèche de l’amont vers l’aval, les conflits comptés. Le
fichier n’est jamais écrit dans le dossier de l’espace, et un fichier existant n’est remplacé qu’après confirmation.
Son ouverture dans Visio ou LibreOffice Draw n’est pas encore vérifiée.

![Export du graphe des dépendances](images/l13-export-vsdx-projet.webp)

## Charge partagée

Onglet **Charge partagée** : la charge de chaque ressource sur **tous les projets**, avec une **capacité partagée**
saisie ici et nommée comme capacité appliquée. Les capacités saisies dans les projets sont rappelées sans être
appliquées. Un même nom présent dans plusieurs projets est signalé (« homonymie possible ») : le détail permet de
vérifier.

![Charge partagée](images/f03-charge-partagee.webp)
