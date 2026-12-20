# 14. Historique

Cas d’usage : UC-37. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, copie du 2026-12-17) |
|---|---|
| Journal en ajout seul, filtres, détail avant/après, export CSV, contrôle d’intégrité | Vérifié sous Linux (e2e `resilience.spec.ts`) |
| Historique d’un projet | Vérifié sous Linux (e2e `tranche1.spec.ts` et suivants) |

## L’historique d’un projet

Onglet **Historique** du projet : chaque création, modification, changement d’état, décision de jalon, exception justifiée,
ou import, avec son auteur et sa date. Un filtre isole les exceptions justifiées ; une case voisine, **Commentaires uniquement**, n’affiche que les
commentaires (cocher l’une décoche l’autre). Le bouton **Afficher plus** lit les événements plus anciens quand la
liste est pleine ; il annonce combien d’événements ont été ajoutés. Depuis le tableau, l’entrée **Historique du projet** des Actions du tableau ouvre cet
onglet.

## Le journal de l’espace

Rubrique **Journal** (partie **Paramètres**) : tous les événements de l’espace, y compris les sauvegardes, restaurations, extensions, refus
d’accès. Filtres : **Projet**, type, **Auteur**, période, texte. **Détail** montre l’ancienne et la nouvelle valeur.

![Journal filtré](images/a-03-journal-filtre.webp)

- **Exporter pour Excel (CSV)…** enregistre la sélection affichée après un **mot de passe** (8 caractères minimum, confirmé) : le
  fichier est toujours chiffré. Sans filtre, il contient tout l’historique de l’espace : à ne remettre qu’à une personne de confiance, comme la sauvegarde et l’export JSON
  ([chapitre 2](02-espace-sauvegarde.md)).
- Le journal ne peut être que complété : un utilisateur ne peut ni modifier ni supprimer une entrée depuis
  l’application. Le contrôle d’intégrité est affiché (« Journal non modifié depuis sa création ») : il vérifie la numérotation, les
  protections de la base et le contenu de chaque ligne, grâce à une chaîne de codes de contrôle (chaque ligne porte le code de contrôle
  de la précédente). Une ligne réécrite ou ajoutée hors de l’application est signalée, avec son numéro. Une ligne
  effacée par une suppression définitive garde son code de contrôle d’origine et reste comptée comme conforme.
- Le **code de contrôle du Journal** affiché sous le contrôle, avec son numéro de ligne, résume tout le journal jusqu’à cette
  ligne : notez les deux ailleurs (avec une sauvegarde, par exemple). Plus tard, **Comparer au code de contrôle noté…**
  dit si le journal jusqu’à cette ligne est resté le même.

Le fichier CSV d’export du journal (colonne Action avec les libellés de l’écran, code interne en dernière colonne) reprend les mots de l’écran.

L’auteur affiché est **votre nom** (modifiable par « Modifier mon nom »).

> **Limite** : une personne qui détient la clé de l’espace et un outil extérieur peut encore réécrire une ligne puis
> recalculer toute la chaîne de codes de contrôle. Le contrôle ne le voit pas seul ; seule la comparaison avec un code de contrôle noté avant
> le révèle.
