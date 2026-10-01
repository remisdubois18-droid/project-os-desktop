# 7. Portefeuille

Cas d’usage : UC-21. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `c194e8b`) |
|---|---|
| Indicateurs consolidés, remontée au projet source | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Dépendances entre projets, conflits, cycles refusés | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Charge partagée et capacité appliquée | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Export du graphe des dépendances en `.vsdx` (onglet « Dépendances » d’un projet et Portefeuille) | `STATUS.md`, UC-21 : intégré ; fichier relu par le lecteur du produit (test d’intégration) ; e2e `portfolio-export-vsdx.spec.ts` ; ouverture dans Visio et LibreOffice Draw **non vérifiée** ; en mode équipe, un compte exporte les dépendances des projets qu’il lit (déclaré au catalogue des droits) ; depuis le moment C MC20, un élément d’un projet que le compte ne lit pas est masqué (« élément d’un projet non accessible », ni référence, ni titre, ni projet) dans l’onglet et dans le fichier `.vsdx` ; **limite** (MC20-K-2) : l’onglet montre encore le statut du projet illisible et un bouton qui mène au refus ; Windows non vérifié |

## Indicateurs

Menu **Portefeuille**, onglet **Indicateurs** : une ligne par projet (méthode, phase, prochain jalon et date
dépassée, budget, dépendances…). Les projets peuvent suivre des méthodes différentes : un indicateur sans objet est
marqué « Non applicable », avec l’explication. Chaque synthèse affiche sa règle de calcul. **Chaque valeur ouvre le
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
