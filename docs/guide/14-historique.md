# 14. Historique

[Retour au sommaire](README.md)

## L’historique d’un projet

Onglet **Historique** du projet : chaque création, modification, changement d’état, décision de jalon, exception justifiée,
ou import, avec son auteur et sa date. Un filtre isole les exceptions justifiées ; une case voisine, **Commentaires uniquement**, n’affiche que les
commentaires (cocher l’une décoche l’autre). Le bouton **Afficher plus** lit les événements plus anciens quand la
liste est pleine ; il annonce combien d’événements ont été ajoutés. Depuis le tableau, l’entrée **Historique du projet** du Menu du tableau ouvre cet
onglet.

## Le journal de l’Espace de travail

Rubrique **Journal** (partie **Paramètres**) : tous les événements de l’Espace de travail, y compris les sauvegardes, restaurations, extensions, refus
d’accès. Filtres : **Projet**, type, **Auteur**, période, texte. **Détail** montre l’ancienne et la nouvelle valeur.

![Journal filtré](images/a-03-journal-filtre.webp)

- **Exporter en CSV…** enregistre la sélection affichée après un **mot de passe** (12 caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés, confirmé) : le
  fichier (`.posexport`) est toujours chiffré, un tableur ne le lit donc pas tel quel. **Ouvrir un export chiffré…**, dans le même cadre, conduit à la carte qui le relit
  avec son mot de passe et en enregistre une copie en clair (`.csv`) ([chapitre 2](02-espace-sauvegarde.md#ouvrir-un-export-chiffré)). Sans filtre, il contient tout l’historique de l’Espace de travail : à ne remettre qu’à une personne de confiance, comme la sauvegarde et l’export JSON
  ([chapitre 2](02-espace-sauvegarde.md)).
- Le journal ne peut être que complété : un utilisateur ne peut ni modifier ni supprimer une entrée depuis
  l’application. Le contrôle d’intégrité est affiché (« Intégrité vérifiée ») : il vérifie la numérotation, les
  protections de la base et le contenu de chaque ligne, grâce à une chaîne d’empreintes (chaque ligne porte l’empreinte
  de la précédente). Une ligne réécrite ou ajoutée hors de l’application est signalée, avec son numéro. Une ligne
  effacée par une suppression définitive garde son empreinte d’origine et reste comptée comme conforme.
- L’**empreinte du Journal** affichée sous le contrôle, avec son numéro de ligne, résume tout le journal jusqu’à cette
  ligne : notez les deux ailleurs (avec une sauvegarde, par exemple). Plus tard, **Comparer à une empreinte notée…**
  dit si le journal jusqu’à cette ligne est resté le même.

Le fichier CSV d’export du journal (colonne Action avec les libellés de l’écran, code interne en dernière colonne) reprend les mots de l’écran.

L’auteur affiché est **votre nom** (modifiable par « Modifier mon nom »).

> **Limite** : une personne qui détient la clé de l’Espace de travail et un outil extérieur peut encore réécrire une ligne puis
> recalculer toute la chaîne d’empreintes. Le contrôle ne le voit pas seul ; seule la comparaison avec une empreinte notée avant
> le révèle.
