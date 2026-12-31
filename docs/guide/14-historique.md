# 14. Historique

[Retour au sommaire](README.md)

Project OS note chaque changement : qui l’a fait, quand, et ce qui a changé. Vous n’avez rien à activer. Personne ne peut modifier ni
supprimer une ligne depuis l’application. Seule une suppression définitive efface le contenu des lignes concernées.

| Vous cherchez | Ouvrez |
|---|---|
| Ce qui a changé sur un élément | Sa fiche, cadre **Historique** |
| Ce qui s’est passé dans un projet | Le projet, volet **Fiche projet**, rubrique **Historique**, au besoin sous **Voir … de plus** |
| Ce qui s’est passé partout : tous les projets, sauvegardes, méthodes, réglages | **Paramètres**, groupe **Avancé**, rubrique **Journal** |

## L’historique d’un projet

Il répond à « que s’est-il passé dans ce projet ? ». Depuis le Kanban, **Menu du tableau** puis **Historique du projet** l’ouvre aussi.

Le plus récent est en haut. Chaque ligne donne la date, l’auteur, l’élément, l’action et le détail, par exemple « À faire → En cours ».
Cliquez sur le nom d’un élément pour ouvrir sa fiche.

- **Exceptions justifiées uniquement** montre les changements de statut faits malgré une règle de la méthode, avec leur motif.
- **Commentaires uniquement** montre les commentaires. Cocher une case décoche l’autre.
- **Afficher plus**, en bas, montre les événements plus anciens. Le bouton n’est là que s’il peut en rester.

Deux lignes peuvent surprendre :

- **« 4 modifications, une par une »** : plusieurs changements proches, faits sur un élément par la même personne, tiennent sur une ligne.
  Cliquez pour les voir séparément.
- **Dépendance entrante** : un élément d’un autre projet dépend maintenant d’un élément de celui-ci, ou n’en dépend plus.

### Reprendre un ancien texte

Une description ou des notes de réunion effacées par erreur se retrouvent ici.

1. Dans l’**Historique** du projet ou de la fiche, repérez la ligne qui a changé le texte.
2. Cliquez sur **Reprendre ce texte…**.
3. Choisissez **Avant ce changement** ou **Après ce changement**, et relisez le texte.
4. Cliquez sur **Reprendre ce texte**.

Il remplace le texte d’aujourd’hui, qui reste lui aussi dans l’Historique : vous pouvez revenir en arrière. Le bouton est là pour les longs textes
d’une fiche, les notes générales d’une réunion, les notes d’un point et la page à lire avant. Il disparaît si vous ne pouvez pas modifier l’élément. Une saisie de ce champ pas encore enregistrée ? Terminez-la d’abord.

**À savoir :** la case des exceptions cherche dans les lignes déjà affichées. Cliquez sur **Afficher plus** pour remonter plus loin.

## Le Journal de l’Espace de travail

Le Journal réunit l’historique de tous les projets et ce qui se passe hors des projets : sauvegardes, restaurations, exports, méthodes,
extensions, jours de travail.

### Retrouver un événement

1. Choisissez un ou plusieurs filtres : **Projet**, **Type d’élément**, **Auteur**, dates **Du** et **Au**.
2. Dans **Rechercher**, vous pouvez aussi taper un titre, une référence ou une valeur.
3. Cliquez sur **Détail** au bout d’une ligne : chaque valeur est montrée avant et après le changement.

![Journal filtré : échéance, priorité et responsable, avant et après](images/img-journal.webp)

- Sous ce tableau, **Détails techniques** donne les données brutes de l’événement et ses identifiants, utiles à un contrôle informatique.
- La liste montre 25 lignes par page. **Précédent** et **Suivant** tournent les pages.
- **Tout montrer** retire les filtres. Dans une petite fenêtre, ils sont sous le bouton **Filtrer**.
- Dans **Projet**, le choix **Hors projet (Espace de travail, méthodes)** garde seulement ce qui ne touche aucun projet.

### Exporter le Journal

Cet export range une copie du Journal, ou une partie, dans un fichier chiffré.

1. Posez vos filtres : seules les lignes trouvées seront exportées.
2. Cliquez sur **Exporter en CSV…**, puis saisissez deux fois un mot de passe.
3. Cliquez sur **Exporter** et choisissez où ranger le fichier.

**À savoir :**

- Le mot de passe a au moins 12 caractères, et les mots de passe courants sont refusés. Notez-le : sans lui, le fichier est illisible.
- Un tableur n’ouvre pas ce fichier, car il est toujours chiffré. Pour le relire, prenez
  [Ouvrir un export chiffré](02-espace-sauvegarde.md#ouvrir-un-export-chiffré).
- Pour lire l’historique d’un projet dans un tableur, exportez l’archive de ce projet, en clair ([chapitre 2](02-espace-sauvegarde.md)).
- Sans filtre, le fichier contient tout l’historique de l’Espace de travail. Remettez-le seulement à une personne de confiance.

### Vérifier que rien n’a été réécrit

La pastille **Intégrité vérifiée** dit que toutes les lignes sont là et que leur contenu n’a pas changé. Sinon, elle devient
**Anomalie d’intégrité** et une phrase dit ce qui ne va pas. Si une ligne a été réécrite, la phrase donne son numéro.

Pour une preuve à garder, notez l’**empreinte** du Journal : une suite de 16 signes qui résume tout ce qu’il contient jusqu’à une ligne.

1. Cliquez sur **En savoir plus**, sous la pastille. Notez le numéro de ligne et l’empreinte, par exemple avec votre sauvegarde.
2. Plus tard, ouvrez **Comparer à une empreinte notée…**.
3. Remplissez **Ligne n°** et **Empreinte notée**, puis cliquez sur **Comparer**.
4. Regardez la pastille :

| La pastille | Ce que cela veut dire |
|---|---|
| Reste **Intégrité vérifiée** | Le Journal n’a pas changé jusqu’à cette ligne. **En savoir plus** le confirme. |
| Devient **Anomalie d’intégrité** | L’empreinte n’est pas la même, ou la ligne n’existe pas. La phrase à côté le précise. |

**À savoir :** une suppression définitive efface le contenu des lignes concernées. Les lignes restent, et le contrôle les accepte.

## Le nom affiché

L’auteur est votre nom, écrit en bas du menu de gauche. Pour le corriger, cliquez sur **Modifier mon nom**, à côté. Le nouveau nom vaut pour les
prochains changements : les lignes déjà écrites gardent l’ancien. Après un premier partage de projet par fichier, le nom ne se change qu’une
seule fois ([chapitre 16](16-partage-de-projet.md#mon-nom)).

## Quand vous travaillez en équipe

Dans un projet partagé avec l’équipe ([chapitre 17](17-equipe.md)), chaque ligne porte le nom de la personne qui a fait le changement. Vous
voyez donc aussi ce que vos collègues ont fait. Dans le Journal, le filtre **Auteur** garde les changements d’une seule personne.

**À savoir :**

- Les changements d’un collègue se placent en haut de la liste quand ils arrivent, avec leur vraie date.
- Ce qui se passe hors des projets partagés, comme une sauvegarde, reste dans le Journal de l’ordinateur où cela s’est passé.
- Les numéros de ligne et l’empreinte sont propres à chaque ordinateur. Comparez toujours sur le même.
