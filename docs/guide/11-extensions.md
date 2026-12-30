# 11. Extensions

[Retour au sommaire](README.md)

Une extension est un fichier `.posext` que vous ajoutez à votre Espace de travail. Elle n’est **jamais obligatoire** : toutes les
fonctions de Project OS marchent sans extension.

| Sorte d’extension | Ce qu’elle apporte | Où elle s’installe |
|---|---|---|
| Extension de contenu | Des méthodes, des modèles de documents, des éléments réutilisables | Windows, macOS et Linux |
| Extension à code | Un petit programme qui lit vos projets ou vous propose des changements | Linux seulement |

Ouvrez **Paramètres**, groupe **Avancé**, rubrique **Extensions**. La liste montre les extensions installées et leur état.
En équipe, les extensions ne s’échangent pas : chaque personne installe les siennes.

## Installer une extension de contenu

Vous ajoutez d’un coup les méthodes et les modèles préparés par quelqu’un d’autre.

1. Cliquez sur **Installer une extension…**, puis sur **Parcourir…**, et choisissez le fichier `.posext`.
2. Lisez le rapport d’inspection : nom, version, éditeur, signature et liste des ajouts. Rien n’est encore installé.
3. Cliquez sur **Installer l’extension**. Elle apparaît dans la liste avec l’état **Active**.

![Rapport d’inspection : éditeur vérifié, une méthode et deux modèles à ajouter](images/img-extension-installer.webp)

### Si le bouton « Installer l’extension » reste grisé

Un encadré « Bloquant » en donne la raison. Les plus courantes :

- L’extension n’est pas signée. Suivez « Autoriser une extension non signée », plus bas.
- Elle contient un script ou un modèle à macros. Tout le fichier est refusé : demandez une version corrigée.
- Elle demande une version plus récente de Project OS. Mettez d’abord l’application à jour.

Aucun encadré « Bloquant » ? Il reste une case à cocher : voir « Approuver un nouvel éditeur », plus bas.

### Se servir de ce qu’elle apporte

- **Une méthode** : dans l’assistant **Nouveau projet**, dépliez **Choisir une autre méthode**, puis choisissez-la. Elle porte la mention « issue de l’extension ».
- **Un modèle** : ouvrez **Studio**, **Modèles**, puis **Modèles de documents**. Pour l’utiliser dans vos projets, cliquez sur **Copier…** et
  choisissez une méthode. Reliez ensuite ses champs à ceux de la méthode, puis cliquez sur **Publier la version 1**. Voir [Documents et modèles](08-documents-modeles.md).
- **Un ensemble d’éléments réutilisables** : ouvrez **Studio**, rubrique **Méthodes**. En bas, dépliez **Autres gestes**, puis cliquez
  sur **Éléments réutilisables**. Voir [Méthodes et Studio](03-methodes-studio.md).

Le bouton **Détails** montre la fiche de l’extension et tout ce qu’elle a apporté.

![Liste des extensions et fiche de l’extension active, avec ses ajouts](images/img-extension.webp)

**À savoir :**

- Vos méthodes et vos modèles ne sont jamais remplacés. Un contenu déjà présent n’est pas ajouté en double.
- Une extension de contenu ne demande aucune permission.

## Signature et éditeur

L’éditeur est la personne ou la société qui publie l’extension. Il peut la signer avec sa clé, comme on pose un cachet. La signature
prouve que le fichier n’a pas été modifié depuis. Elle ne prouve pas le nom de l’éditeur : c’est à vous de vérifier à qui est la clé.

Regardez la ligne **Signature** du rapport d’inspection :

| Ce que dit l’écran | Ce que cela veut dire | Ce que vous faites |
|---|---|---|
| « Éditeur vérifié » | Vous avez déjà approuvé cette clé | Rien de plus |
| « éditeur non reconnu » | Vous n’avez jamais approuvé cette clé | Comparez son empreinte, puis approuvez-la |
| « Non signée — non vérifiée » | Rien ne garantit l’éditeur ni le contenu | Autorisez-la si vous savez d’où elle vient |
| « Signature invalide » | Le contrôle de la signature a échoué, l’extension est refusée | Demandez une nouvelle copie |

### Approuver un nouvel éditeur

L’empreinte est la suite de 64 caractères qui identifie la clé de l’éditeur. Le rapport la montre par groupes de quatre.

1. Demandez son empreinte à l’éditeur par un autre moyen que le fichier : courrier, site officiel ou téléphone.
2. Comparez-la à celle du rapport d’inspection.
3. Si les deux sont identiques, cochez « L’empreinte est identique à celle que l’éditeur m’a communiquée ».
4. Vérifiez **Nom sous lequel approuver cette clé** : mettez le nom de l’éditeur à qui vous avez demandé l’empreinte.
5. Cliquez sur **Installer l’extension**. Les extensions suivantes signées par cette clé seront reconnues.

### Autoriser une extension non signée

Une extension créée avec Project OS n’est pas signée. Au départ, votre Espace de travail la refuse. Pour installer celle d’un
collègue, changez ce réglage :

1. En bas de la rubrique **Extensions**, dépliez **Politique de signature de l’Espace de travail**.
2. Décochez **Exiger une signature valide pour toute extension installée dans cet Espace de travail**.
3. Recommencez l’installation.

Vous pouvez ensuite recocher la case : les méthodes et les modèles installés restent utilisables.

Pour une extension à code, décocher la case ne suffit pas toujours. Dès qu’un éditeur est approuvé, le code doit être signé par un
éditeur approuvé.

La même partie liste les **Éditeurs approuvés** :

- Pour approuver une clé à l’avance, remplissez **Empreinte de la clé** et **Nom de l’éditeur**. Cliquez ensuite sur
  **Approuver l’éditeur**.
- **Retirer** enlève une clé. Tant que la signature est exigée, les extensions à code de cet éditeur ne s’exécutent plus.

## Mettre à jour une extension

Installez le nouveau fichier comme la première fois. Le rapport affiche « Mise à jour » et la version déjà installée.

- Les nouvelles versions des méthodes s’ajoutent aux anciennes. Vos projets gardent leur version tant que vous ne la changez pas.
- Une version plus ancienne que celle installée est refusée.
- Si la version installée est signée, la nouvelle doit l’être par la même clé.
- Une extension désactivée doit être réactivée avant sa mise à jour.
- Si la liste indique « installation incomplète », réinstallez le même fichier.

## Désactiver ou désinstaller

Aucun des deux gestes n’efface de méthode, de modèle ni de donnée. Les projets existants continuent de fonctionner. Cliquez d’abord
sur **Détails**.

| Bouton | Effet | Pour revenir en arrière |
|---|---|---|
| **Désactiver…** | Ses méthodes ne sont plus proposées aux nouveaux projets, ses modèles sont archivés | **Réactiver** |
| **Désinstaller…** | L’extension est marquée **Désinstallée**, mais ses méthodes et ses modèles restent proposés | Réinstaller le fichier |

- La désactivation demande un **Motif**. Il est facultatif pour la désinstallation.
- Pour ne plus voir ses méthodes, désactivez l’extension avant de la désinstaller.
- Les éléments réutilisables restent dans le Studio, même après une désactivation.

Chaque opération est inscrite au **Journal** (**Paramètres**, groupe **Avancé**).

## Créer une extension à partager

Vous réunissez vos méthodes et vos modèles dans un seul fichier, à remettre à une autre personne.

1. En bas de la rubrique **Extensions**, dépliez **Autres gestes**, puis cliquez sur **Créer une extension…**.
2. Donnez un **Nom de l’extension**.
3. Donnez un **Identifiant**, en minuscules, sans espace ni accent. Par exemple : `partage.suivi_simple`.
4. Laissez la **Version** proposée. La licence, l’éditeur et la description sont facultatifs.
5. Cochez les **Méthodes publiées** et les **Modèles de documents** à partager.
6. Pour chaque modèle, dépliez « Relire le contenu visible ». Vérifiez les textes et la liste des images.
7. À **Fichier de destination**, cliquez sur **Choisir le fichier…**. Choisissez un dossier hors de l’Espace de travail.
8. Cliquez sur **Créer le fichier**.

Pour remettre plus tard une version corrigée, gardez le même **Identifiant** et augmentez la **Version**.

**À savoir :**

- Le fichier ne contient aucune donnée de projet, ni votre nom de profil.
- L’auteur et la société inscrits dans un modèle sont retirés, sauf si vous décochez la case.
- Ce retrait **ne rend pas un modèle anonyme** : son texte, ses logos et ses images sont copiés tels quels.
- Ne se partagent pas : un brouillon, un modèle à macros, et quatre méthodes que chaque poste a déjà (**Méthode simple**, **Méthode par
  phases**, **Méthode vierge** et **Tableau libre**).
- Un ensemble d’éléments réutilisables s’exporte à part, depuis **Éléments réutilisables** dans le **Studio**.
- La personne qui reçoit le fichier doit avoir la même version de Project OS que vous, ou une plus récente. Elle suit d’abord
  « Autoriser une extension non signée ».

## Extensions qui exécutent du code

> **Sous Linux seulement.** Sous Windows et macOS, l’inspection refuse ces extensions et rien n’est installé : vous pouvez sauter
> cette partie. N’installez que des extensions dont vous connaissez l’auteur.

Le programme tourne à part du reste de l’ordinateur, dans un environnement isolé. Il n’obtient que les permissions que vous accordez.

Un Espace de travail venu d’un poste Linux peut déjà contenir une telle extension. Sous Windows ou macOS, elle affiche « Désactivée
sur ce poste ». Vous pouvez la désactiver ou la désinstaller, mais pas l’exécuter.

### Installer et accorder les permissions

1. Lancez l’installation comme pour une extension de contenu. Le rapport liste les permissions demandées.
2. Sous **Accord explicite**, cochez celles que vous accordez. Aucune n’est cochée d’avance.
3. Précisez chaque accord. Selon la permission, c’est une **Portée**, des adresses ou un intervalle. La portée se choisit dans une
   liste : un projet, un type d’élément, un élément ou tout l’Espace de travail.
4. Pour une extension non signée, cochez aussi « J’accepte d’installer cette extension non signée ». Elle restera marquée **Non vérifiée**.
5. Cliquez sur **Installer l’extension**. Le bouton reste grisé tant qu’un choix manque.

![Quatre permissions demandées, deux accordées avec leur portée ou leur intervalle](images/img-extension-accord.webp)

Vous pouvez changer d’avis dans **Détails** :

- Un bouton « Accorder » ajoute une permission qui manque.
- **Retirer** enlève une permission et arrête aussitôt une exécution en cours.
- Pour changer une portée ou un intervalle, retirez la permission, puis accordez-la de nouveau.
- Désinstaller l’extension retire toutes ses permissions.

### Les permissions possibles

| Permission | Nom court | Ce qu’elle permet à l’extension |
|---|---|---|
| **Lire des données** | `data.read` | Lire les projets et leurs éléments, dans la portée choisie |
| **Proposer des écritures** | `data.write` | Proposer de créer ou de modifier un élément, jamais de le supprimer |
| **Appliquer sans confirmation** | `data.apply` | Appliquer ses propositions sans attendre une personne |
| **Lire un fichier choisi** | `files.choose` | Lire un fichier que vous choisissez vous-même, à chaque fois |
| **Réseau : hôtes déclarés** | `network.hosts` | Joindre les seules adresses Internet que vous cochez |
| **Panneaux** | `ui.panel` | Afficher un panneau dans l’application |
| **Planification** | `schedule` | S’exécuter à intervalle régulier, de 15 minutes à 7 jours |

- **Proposer des écritures** : vous validez dans le projet, volet **Tableau de bord**, rubrique **Propositions**. Pour modifier un élément
  existant, l’extension doit aussi pouvoir le lire.
- **Appliquer sans confirmation** exige aussi **Proposer des écritures**. Un passage à un statut de fin attend toujours une personne.
- **Réseau** : le réseau local demande une case de plus.
- **Panneaux** : la portée est un projet ou tout l’Espace de travail.
- **Planification** : tapez l’intervalle en minutes. Rien ne s’exécute quand l’application est fermée, et rien n’est rattrapé.
- Une planification ne tourne que sous le profil qui l’a accordée.
- Un accord ne vaut que sur le poste où il a été donné. Sur un autre poste, il est marqué **À redonner** et n’ouvre rien. Dans
  **Détails**, cliquez sur **Redonner sur ce poste**.

### Extension qui lit vos données et joint Internet

L’inspection vous prévient et nomme les adresses jointes. Ce que l’extension envoie n’est ni masqué ni montré avant le départ.
N’accordez la lecture que si vous faites confiance à ces adresses.

- Cette extension ne lit qu’**un seul projet à la fois**, jamais tout l’Espace de travail.
- Pour en changer, ouvrez **Détails** et cliquez sur **Choisir le projet à lire…**. Le nouvel accord remplace le précédent.
- Une extension qui demande à la fois le réseau et **Appliquer sans confirmation** est refusée à l’inspection.

### Exécuter une extension et suivre son activité

1. Dans **Détails**, allez à **Exécuter** et choisissez le **Projet transmis au code**, ou laissez « Aucun ».
2. Cliquez sur **Exécuter**. Si l’extension a besoin d’un fichier, une fenêtre s’ouvre pour le choisir.
3. Lisez le résultat, affiché en dessous. Pendant l’exécution, **Arrêter** interrompt le programme.

Le tableau **Activité** montre les vingt dernières exécutions. Si des changements ont été appliqués sans confirmation, il
liste les éléments touchés. Le bouton **Voir l’historique du projet** mène au détail.

**À savoir :**

- Une exécution dure dix secondes au plus, sans compter le choix d’un fichier. Au-delà, elle est « Arrêtée à une limite ».
- « Aucun environnement isolé vérifié sur ce poste » : l’extension ne s’exécute pas, et l’écran dit pourquoi. Par exemple,
  l’application a été lancée en administrateur : rouvrez-la avec votre compte habituel.

### Utiliser un panneau

Un panneau montre des textes, des listes, des tableaux et des liens fournis par l’extension, dont il porte toujours le nom. Il peut
aussi avoir des champs et des boutons : ce que vous y tapez est remis à l’extension.

- Accordé pour tout l’Espace de travail, il apparaît dans **Mon travail**, dans **Projets** et dans le **Tableau de bord** de chaque projet.
- Accordé pour un projet, il n’apparaît que dans le **Tableau de bord** de ce projet.
- Cliquez sur **Afficher**, puis sur **Actualiser** pour le remettre à jour. Le panneau ne se remplit jamais tout seul.
- Un texte qui contient des caractères invisibles est refusé, dans le panneau comme dans vos champs. Dans ce cas, retapez le vôtre.

### Fixer un plafond aux permissions

Le plafond limite ce que l’on peut accorder à toutes les extensions de l’Espace de travail.

1. Dépliez **Politique de signature de l’Espace de travail** et allez à **Plafond des accords**.
2. Cliquez sur **Fixer un plafond (vide : aucune permission)**. À ce stade, plus aucune permission n’a d’effet.
3. Choisissez une permission admise et sa portée, puis cliquez sur **Ajouter au plafond**. Recommencez pour les autres.

Un accord déjà donné qui dépasse le plafond n’a plus d’effet. **Retirer le plafond** supprime la limite.

### Permissions après une mise à jour

- Si les deux versions sont signées par la même clé, vos accords sont gardés. Sinon, cochez **Reconduire** devant chaque accord à garder.
- Une permission demandée en plus n’est jamais accordée d’office.
- **Appliquer sans confirmation** est retiré si la nouvelle version transmet les réponses d’un assistant IA.
- Un accord de lecture sur plusieurs projets est retiré si la nouvelle version joint Internet.
