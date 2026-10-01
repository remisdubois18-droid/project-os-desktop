# 7. Portefeuille

Cas d’usage : UC-21. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `79f6d36`) |
|---|---|
| Indicateurs consolidés, remontée au projet source | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Dépendances entre projets, conflits, cycles refusés | Vérifié sous Linux (e2e `portfolio.spec.ts`) |
| Charge partagée et capacité appliquée | Vérifié sous Linux (e2e `portfolio.spec.ts`) |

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

## Charge partagée

Onglet **Charge partagée** : la charge de chaque ressource sur **tous les projets**, avec une **capacité partagée**
saisie ici et nommée comme capacité appliquée. Les capacités saisies dans les projets sont rappelées sans être
appliquées. Un même nom présent dans plusieurs projets est signalé (« homonymie possible ») : le détail permet de
vérifier.

![Charge partagée](images/f03-charge-partagee.webp)
