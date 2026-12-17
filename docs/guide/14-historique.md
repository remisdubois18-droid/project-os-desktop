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
liste est pleine ; il annonce combien d’événements ont été ajoutés. Depuis le tableau, l’entrée **Historique du projet** du Menu du tableau ouvre cet
onglet.

## Le journal de l’espace

Rubrique **Journal** (partie **Paramètres**) : tous les événements de l’espace, y compris les sauvegardes, restaurations, extensions, refus
d’accès. Filtres : **Projet**, type, **Auteur**, période, texte. **Détail** montre l’ancienne et la nouvelle valeur.

![Journal filtré](images/a-03-journal-filtre.webp)

- **Exporter en CSV…** enregistre la sélection affichée après un **mot de passe** (8 caractères minimum, confirmé) : le
  fichier est toujours chiffré. Sans filtre, il contient tout l’historique de l’espace : à ne remettre qu’à une personne de confiance, comme la sauvegarde et l’export JSON
  ([chapitre 2](02-espace-sauvegarde.md)).
- Le journal ne peut être que complété : un utilisateur ne peut ni modifier ni supprimer une entrée depuis
  l’application. Le contrôle d’intégrité est affiché (« Intégrité vérifiée »).

Le fichier CSV d’export du journal (colonne Action avec les libellés de l’écran, code interne en dernière colonne) reprend les mots de l’écran.

L’auteur affiché est **votre nom** (modifiable par « Modifier mon nom »).

> **Limite** : une personne qui accède directement au fichier de l’espace, hors de l’application, peut encore
> l’altérer. Le contrôle le détecte dans les cas prévus, mais ce n’est pas une preuve cryptographique.
