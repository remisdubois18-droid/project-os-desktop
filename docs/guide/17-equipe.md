# 17. Travailler en équipe

[Retour au sommaire](README.md)

Première fois ? Suivez le [Départ rapide](00-depart-rapide.md) : il vous mène pas à pas jusqu’au premier projet partagé.

## À quoi ça sert

Plusieurs personnes travaillent sur les mêmes projets, chacune avec Project OS sur son ordinateur. Chacun garde ses projets chez lui et
peut travailler sans réseau. Les ordinateurs s’échangent ensuite les modifications.

La page **Équipe** se trouve dans la partie **Portefeuille**, groupe **Projets**, après **Liste des personnes**.

**Rien n’est partagé d’office.** Vos projets restent à vous seul tant que vous ne les partagez pas, un par un.

### Ce qui est partagé et ce qui ne l’est pas

| Quoi | Qui le reçoit |
|---|---|
| Un projet que vous partagez : éléments, Kanban, planning, risques, budget, réunions | Les personnes à qui vous l’ouvrez |
| Ses documents, ses pièces jointes, ses commentaires et son Journal | Les mêmes personnes |
| Les temps, les affectations et les visas de ce projet | Les mêmes personnes |
| Le nom et la capacité des personnes citées dans ce projet | Les mêmes personnes |
| Le nom et la capacité de chaque membre | Toute l’équipe |
| Les méthodes et les modèles de documents publiés | Toute l’équipe |
| Les jours de travail de l’équipe et ceux de chaque personne | Toute l’équipe |
| Les critères du portefeuille | Toute l’équipe |
| Un projet que vous ne partagez pas | Personne |
| Les taux, et la note écrite sur un temps | Personne |
| Les sons, les transcriptions et les notes privées d’une réunion | Personne |
| Vos rappels personnels, **Ma journée**, vos recherches enregistrées et vos modèles de tableau | Personne |
| Vos connexions, vos messageries, vos extensions et vos réglages d’écran | Personne |
| Les demandes, les programmes, les objectifs et les arbitrages du portefeuille | Personne |

Une méthode ou un modèle encore en brouillon reste chez la personne qui l’écrit.

## Choisir comment échanger

Une équipe échange par un **dossier partagé** ou par un **petit serveur**. Pour passer un seul projet à quelqu’un, un fichier suffit.

| À comparer | Dossier partagé | Petit serveur | Échange par fichier |
|---|---|---|---|
| Convient à | Une équipe qui a déjà un dossier commun | Une équipe sans dossier commun | Un projet à prêter ou à donner |
| À installer | Rien | Un programme, sur une machine qui reste allumée | Rien |
| Travailler à plusieurs en même temps | Oui | Oui | Non, une personne à la fois |
| Mises à jour | Toutes seules | Toutes seules | À la main |
| Droits de chaque personne | Oui | Oui | Non |
| Documents et pièces jointes | Oui | Oui | Pas dans le fichier |
| Ce qui passe par là | Chiffré | Chiffré | Un fichier en clair |
| Mode d’emploi | Ce chapitre | Ce chapitre et [l’installation](SERVEUR-EQUIPE.md) | [Chapitre 16](16-partage-de-projet.md) |

Pour le petit serveur, le fichier à installer, `Project-OS-Serveur-equipe-…-windows.zip`, est remis avec l’installateur de Project OS.

Vous pouvez commencer par un dossier et passer au serveur plus tard, ou l’inverse.

## Créer une équipe

Une seule personne crée l’équipe. Les autres la rejoignent avec un code.

1. Ouvrez **Équipe** et cliquez sur **Créer une équipe…**.
2. Remplissez **Nom de l’équipe**. Vérifiez **Votre nom dans l’équipe** et **Nom de cet ordinateur**.
3. Sous **Où l’équipe échange**, choisissez **Un dossier partagé** ou **Un petit serveur**.
4. Pour un dossier, cliquez sur **Choisir le dossier…**. Prenez un dossier vide, que toute l’équipe peut ouvrir et modifier.
5. Pour un serveur, collez son adresse entière, avec son code, dans **Adresse du serveur**.
6. Cliquez sur **Créer l’équipe**. Vous en êtes l’administrateur.

![La fenêtre « Créer une équipe » remplie, avec le dossier partagé choisi](images/eq-01-creer.webp)

Un dossier est essayé dès que vous le choisissez, un serveur quand vous créez l’équipe. S’il ne convient pas, l’écran dit pourquoi.
Si la création s’arrête en route, choisissez de nouveau le même dossier pour la reprendre.

**À savoir :**

- Le dossier partagé ne peut pas être dans un Espace de travail.
- En rejoignant une équipe, vous ne réglez plus seul les jours de travail et les méthodes publiées
  ([qui peut quoi](#ce-qui-est-réglé-pour-toute-léquipe)).
- Un Espace de travail n’a qu’une équipe. Pour une seconde équipe, créez un autre Espace de travail
  ([chapitre 2](02-espace-sauvegarde.md)).

## Inviter et accueillir une personne

Un administrateur donne un code, la personne le saisit, puis vous comparez trois mots. Faites-le au téléphone : chacun devant son écran.

| Étape | Vous, administrateur | La personne invitée |
|---|---|---|
| 1 | Onglet **Membres**, cliquez sur **Inviter une personne…** | Installe Project OS et ouvre son Espace de travail |
| 2 | Choisissez la **Personne**, puis **Obtenir le code** | Ouvre **Équipe** et clique sur **J’ai reçu un code…** |
| 3 | Donnez le code, de vive voix ou par message | Saisit le code dans **Code reçu** et vérifie **Nom de cet ordinateur** |
| 4 | Dites quel dossier choisir, ou envoyez l’adresse du serveur | Indique ce même endroit, puis clique sur **Demander à entrer** |
| 5 | Cliquez sur **J’ai donné le code** et attendez la demande | Attend : trois mots vont s’afficher |
| 6 | Lisez les trois mots sous « Nadia Leroy demande à entrer » | Lit les trois mots sur son écran |
| 7 | Mots identiques : **Faire entrer…**, puis **Oui, faire entrer** | Attend : la page de l’équipe s’ouvre |
| 8 | Ouvrez-lui un projet (voir **Partager un projet**) | Retrouve le projet parmi les siens |

![Le code à donner, affiché une seule fois](images/eq-02-code.webp)

![La demande d’entrée, avec les trois mots à comparer](images/eq-04-mots.webp)

**Un mot diffère ?** Quelqu’un d’autre se sert du code. Cliquez sur **Refuser…**. La personne invitée clique sur **Renoncer…**, ou sur
**Recommencer** si elle voit déjà votre refus. Donnez-lui ensuite un nouveau code.

**À savoir :**

- Le code s’affiche une seule fois. Il sert une fois et vaut sept jours.
- Ne le mettez jamais dans le dossier partagé.
- **Copier le code** le garde quelques secondes seulement dans le presse-papiers : collez-le tout de suite.
- **Copier l’adresse** donne l’adresse du serveur sans son code : vous pouvez l’envoyer.
- La demande arrive seulement sur l’ordinateur qui a créé le code. Gardez-y Project OS ouvert.
- La personne n’est pas dans la liste à l’étape 2 ? Choisissez **Ajouter une personne…** et écrivez son nom. C’est celui que l’équipe verra.
- Cochez **Administrateur de l’équipe** si elle doit pouvoir inviter, retirer une personne et changer les profils.
- Un code non utilisé reste sous **Invitations en attente**. **Annuler…** le rend inutile.

### Ajouter un second ordinateur

Votre second ordinateur reçoit les mêmes projets, avec les mêmes droits. Vous n’avez pas besoin d’un administrateur.

1. Sur le premier, ouvrez **Équipe**, onglet **Membres**. Dans le menu « … » de votre ligne, choisissez **Ajouter un ordinateur…**.
2. Cliquez sur **Obtenir le code**.
3. Sur le second, ouvrez **Équipe** et cliquez sur **J’ai reçu un code…**.
4. Saisissez le code, indiquez le même endroit et cliquez sur **Demander à entrer**.
5. Sur le premier, la demande dit « Camille Martin ajoute un ordinateur ». Comparez les trois mots entre vos deux écrans.
6. Mots identiques : cliquez sur **Faire entrer…**, puis sur **Oui, faire entrer**.

Un administrateur peut aussi le faire pour une autre personne.

## Partager un projet

Vous choisissez qui ouvre le projet, et ce que chaque personne peut y faire. Chaque membre peut partager ses projets.

1. Dans **Équipe**, onglet **Projets partagés**, cliquez sur **Partager un projet…**.
2. Choisissez le **Projet**.
3. Sous **Qui peut l’ouvrir ?**, choisissez un accès pour chaque personne.
4. Cliquez sur **Partager ce projet**. Vous en devenez responsable.

![Le projet choisi et l’accès de chaque personne](images/eq-05-partager.webp)

Le même geste est dans la **Fiche projet**, carte **Partage avec l’équipe**.

| Accès | Ce que la personne peut faire |
|---|---|
| **Aucun accès** | Elle ne voit pas le projet |
| Un profil, par exemple **Modification** | Elle lit tout le projet et change ce que le profil permet |
| **Responsable (tous les droits)** | Elle peut tout changer, et ouvrir le projet à d’autres |

### Changer un accès ou arrêter le partage

Dans **Projets partagés**, cliquez sur **Accès…** sur la ligne du projet. Un accès choisi vaut tout de suite. L’écran demande de confirmer
avant d’ouvrir le projet à une personne, de nommer un responsable ou de retirer un accès.

| Geste | Qui peut le faire |
|---|---|
| Donner, changer ou retirer un accès | Un responsable du projet ou un administrateur |
| Nommer ou retirer un responsable | La personne qui a partagé le projet ou un administrateur |
| **Arrêter le partage…** | La personne qui a partagé le projet ou un administrateur |
| Clôturer, archiver ou supprimer le projet, changer sa méthode | Un responsable du projet |

**À savoir :**

- Un projet partagé garde toujours au moins un responsable.
- Vous ne changez pas votre propre accès, sauf si vous êtes administrateur.
- Un administrateur voit la liste de tous les projets partagés. Il reçoit seulement ceux qu’on lui a ouverts.
- « pas encore reçu sur cet ordinateur » : le projet n’est pas encore arrivé, ou il ne vous est pas ouvert.
- Un accès retiré arrête les envois. La personne garde ce qu’elle a déjà reçu.
- Après l’arrêt du partage, chacun garde sa copie et la modifie de son côté.

### Supprimer un projet partagé

Supprimer un projet partagé le retire **chez tout le monde**. Seul un responsable du projet peut le faire. La fenêtre nomme les personnes
concernées avant votre accord :

| Geste | Ce qui se passe chez chacun |
|---|---|
| **Supprimer le projet** | Il passe dans les projets supprimés. Restauré, il revient partout |
| **Effacer définitivement** | Le projet et le travail de chacun sont effacés. Il ne reste que les sauvegardes déjà faites |

**Pour que chacun garde sa copie,** cliquez d’abord sur **Arrêter le partage**, dans cette même fenêtre. La suite ne touche alors que votre
ordinateur. Ce bouton est réservé aux administrateurs et à la personne qui a partagé le projet.

Les [durées de conservation](02-espace-sauvegarde.md#durées-de-conservation-des-projets-clos) n’effacent jamais un projet partagé.

### Quand un geste vous est refusé

Vos droits dépendent de l’accès qu’on vous a donné. L’écran dit ce qui manque.

- Un bouton grisé dit pourquoi, quand vous passez la souris dessus.
- En haut d’une rubrique ou d’une fiche, **Consultation seule.** indique le droit qui manque. Demandez-le à un responsable du projet.
- Dans la carte **Partage avec l’équipe**, la ligne **Ce que vous pouvez faire :** donne vos droits. Elle est absente si vous gérez les accès.

**À savoir :**

- Un commentaire se modifie seulement par la personne qui l’a écrit.
- Chaque membre donne lui-même son visa sur un document. Un responsable du projet peut inscrire le visa qu’il a reçu d’un membre.

## Les profils

Un profil évite de régler les droits personne par personne. Trois existent au départ.

| Profil | Ce qu’il permet |
|---|---|
| **Lecture** | Lire tout le projet |
| **Modification** | Lire et modifier partout, sans supprimer |
| **Suppression** | Lire, modifier et supprimer partout |

Pour un réglage plus fin, un administrateur ouvre l’onglet **Profils** :

- **Nouveau profil…** règle un droit pour chaque partie d’un projet, par exemple **Projet et étapes**, **Tâches** ou **Budget**.
- **Ajouter un profil tout prêt** propose **Contributeur** (tâches et risques) et **Contrôleur de budget** (budget).
- **Modifier…** change aussi les accès déjà donnés avec ce profil.
- **Supprimer…** paraît seulement sur un profil qui ne sert à personne.

**À savoir :** archiver, supprimer ou faire revenir un élément demande **Suppression**. Retirer un détail, comme une étiquette ou une case,
demande seulement **Modification**.

### Ce qui est réglé pour toute l’équipe

Dès votre entrée dans l’équipe, certains réglages deviennent communs. Ils ne dépendent plus de vous seul, même pour les projets que vous ne
partagez pas.

| Geste | Qui peut le faire |
|---|---|
| Changer les jours de travail de l’équipe | Un administrateur |
| Changer les critères du portefeuille | Un administrateur |
| Publier une méthode ou un modèle de document | Un administrateur, ou une personne qui peut modifier un projet partagé |
| Archiver une méthode ou un modèle publié | Un administrateur |

Si personne ne vous a encore ouvert de projet en modification, vous pouvez préparer un brouillon de méthode, mais pas le publier. L’écran répond
« Ce geste est réservé aux administrateurs de l’équipe. » Demandez alors à l’un d’eux. Vous notez toujours vos propres jours
([chapitre 13](13-jours-de-travail.md)).

## Est-ce que tout est à jour ?

Quand Project OS est ouvert, vos modifications partent seules, quelques secondes après chaque geste. Celles des autres arrivent aussi seules.
La première ligne de la page **Équipe** dit où en sont les échanges.

| Ce qui est écrit | Ce que cela veut dire |
|---|---|
| **Tout est à jour** | Tout est parti et tout est arrivé |
| **Échange en cours…** ou **Premier échange à venir** | Attendez un instant : tout se fait seul |
| « 3 modifications à envoyer » | Elles ne sont encore que sur votre ordinateur |
| « 3 modifications en attente » | Il manque l’envoi d’un autre ordinateur |
| **Dossier de l’équipe injoignable** ou **Serveur de l’équipe injoignable** | Continuez à travailler : tout partira à son retour |
| Un autre message | Lisez la phrase en dessous : elle dit quoi faire |

![La page Équipe : tout est à jour, et qui est là](images/eq-06-equipe.webp)

**Échanger maintenant** évite d’attendre.

Ailleurs dans l’application, un bandeau paraît seulement si l’équipe a besoin de vous. **Ouvrir « Équipe »** vous y mène. Il annonce :

- une demande d’entrée ;
- une de vos saisies à vérifier ;
- deux ordinateurs à départager (voir **Un ordinateur perdu ou volé**) ;
- un échange à régler. Un dossier ou un serveur injoignable n’est annoncé qu’après une journée.

### Si l’application s’arrête ou si le réseau coupe

Vous n’avez rien à refaire.

- **Project OS s’est arrêté d’un coup** : rouvrez-le. L’échange reprend où il en était, sans perdre ni doubler une modification.
- **Le dossier ou le serveur ne répond plus** : continuez à travailler. Vos modifications partent dès qu’il revient, si Project OS est ouvert.
- **L’écran parle du coffre à mots de passe** : ouvrez la partie **Paramètres**, rubrique **Coffre à mots de passe**, et déverrouillez-le.
  Les échanges reprennent ensuite.

**À savoir :** l’équipe ne remplace pas vos sauvegardes. Continuez à en faire ([chapitre 2](02-espace-sauvegarde.md)).

## Les fichiers et les documents

Les documents et les pièces jointes d’un projet partagé arrivent chez toutes les personnes qui y ont accès. Un gros fichier arrive après
le reste.

- **fichier en chemin** : le fichier arrive, attendez.
- **fichier jamais arrivé** : le partage s’est arrêté avant. Demandez le fichier à un collègue.

**À savoir :**

- Un document modifié dans Word part chez vos collègues quand vous l’enregistrez comme nouvelle version
  ([chapitre 8](08-documents-modeles.md)).
- Word peut ouvrir en mode protégé un document modifié par un collègue. Autorisez alors la modification dans Word.

### Deux versions du même document

Deux personnes ont modifié le même document en même temps ? **Les deux versions sont gardées.** La plus récente devient la version en cours.
L’autre porte la mention **à part**. La page du document propose, par exemple pour les versions 4 et 5 :

- « Comparer et fusionner la version 4 », pour un document Word ;
- « Consulter la version 4 », pour les autres fichiers ;
- « Garder la version 5 » : la question est réglée pour toute l’équipe. La version 4 reste dans la liste.

## Quand deux personnes changent la même chose

Deux personnes changent deux champs différents ? Les deux changements sont gardés, vous n’avez rien à faire. Le reste attend dans l’onglet
**À vérifier** de la page **Équipe**, avec son nombre. Rien n’y est perdu et rien ne s’y règle sans vous.

| Ce qui est arrivé | Ce que vous pouvez faire |
|---|---|
| Deux valeurs pour le même champ | **Garder** la plus récente, déjà affichée, ou **Prendre celle-ci** pour l’autre |
| Deux résultats pour un champ calculé | **Recalculer** : l’application refait le calcul |
| Un élément supprimé par l’un et modifié par l’autre | L’élément reste. **C’est vu**, ou **Supprimer quand même…** |
| Une de vos saisies n’a pas été retenue, par exemple car vos droits ont changé | Lisez la raison, puis **Proposer à nouveau** ou **C’est vu** |
| Un numéro ou un nom changé, car deux éléments avaient le même | Lisez l’ancien et le nouveau, puis **C’est vu** |
| Un lien mis de côté, car il ne va plus avec le reste | Lisez l’avis, puis **C’est vu** |
| Deux décisions sur le même jalon | La dernière compte : **C’est vu**. Pour en changer, prenez une nouvelle décision dans le projet |

![Une échéance changée des deux côtés, avec les deux valeurs](images/eq-07-a-verifier.webp)

Une fiche en désaccord le dit aussi, juste sous son statut. Enregistrez d’abord vos modifications, puis choisissez la valeur.

**À savoir :**

- Votre choix entre deux valeurs vaut pour toute l’équipe et s’inscrit dans le Journal du projet.
- **C’est vu** range l’avis sur cet ordinateur seulement. « J’ai lu les 4 avis » range d’un coup ceux qui ne demandent aucun choix.
- Une saisie non retenue n’est visible que par vous. Elle se propose à nouveau depuis l’ordinateur où vous l’avez faite.
- Un désaccord sans bouton dit pourquoi : il vous manque un droit, ou le projet est clôturé.

## Se parler et se voir

### Mentionner et confier

- **Mentionner** : écrivez « @ » puis le nom dans un commentaire. La personne le retrouve dans **Rappels**, sous **Pour vous**.
- **Confier** : dans **Responsable**, choisissez le nom que la personne porte dans l’équipe. Elle voit l’élément dans **Mon travail**, sous
  **Confié par vos collègues**.
- **Être prévenu** : si vous êtes dans une autre fenêtre, une notification dit combien de nouveautés vous attendent
  ([chapitre 21](21-ma-journee-rappels.md)).

Si le projet n’est pas ouvert à la personne que vous mentionnez, l’écran vous prévient pendant que vous écrivez.

### Voir qui est là

- L’onglet **Membres** dit qui est « Là maintenant » et dans quel projet, ou depuis quand la personne n’a pas été vue.
- La carte **Partage avec l’équipe** d’un projet dit aussi qui est là.
- En haut d’une fiche, une ligne dit si un collègue l’a ouverte ou la modifie en ce moment. Vous pouvez quand même écrire.

Pour ne pas être vu, décochez **Montrer à l’équipe quand je suis là et la fiche que j’ai ouverte**, sous la liste des membres. Vous ne voyez
alors plus les autres non plus. Ce choix vaut pour cet ordinateur.

**À savoir :**

- Le projet ou la fiche ouverts par un collègue se voient seulement si vous avez accès à ce projet.
- L’arrivée d’un collègue s’affiche en moins d’une minute. Elle s’efface après deux minutes sans nouvelles. Aucun historique n’est gardé.
- Une personne qui ne touche à rien pendant dix minutes n’est plus montrée.
- Ne voir personne ne veut pas dire que la fiche est libre : un collègue a pu masquer sa présence ou travailler hors réseau.

## Temps, affectations et charge

Dans un projet partagé, chacun voit les temps passés, le reste à faire, les affectations et les visas.

| Geste | Qui peut le faire |
|---|---|
| Saisir ses propres temps | Toute personne qui peut modifier quelque chose dans le projet |
| Saisir pour une autre personne, répartir le travail, viser les temps | Toute personne qui a le droit **Modification** sur **Temps** |
| Changer sa capacité | La personne elle-même ou un administrateur |
| Changer le nom d’un membre | Un administrateur |

**À savoir :**

- Une autre personne vise vos temps, sauf si vous êtes responsable du projet.
- Un coût calculé avec les taux peut différer ou manquer chez un collègue : les taux ne partent jamais.
- Deux personnes ont réparti le même élément en même temps ? Les deux parts sont gardées. L’écran dit « 20 % de trop : revoyez les parts ».
- Chaque membre a une seule fiche dans **Liste des personnes**, la même sur tous les ordinateurs.
- Pour une personne hors de l’équipe, la renommer ou la fusionner change votre liste seulement.
- Pour voir le travail de chacun dans le temps, ouvrez le **Planning** et cliquez sur **Équipe** ([chapitre 20](20-planning-calendrier.md)).

### Quand une personne n’a plus accès au projet

Ses heures déjà reçues restent à son nom.

- **Son travail prévu** attend une reprise. Cliquez sur **Choisir qui reprend…**, dans **Ressources** ou sous **Partage avec l’équipe**.
  Choisissez la **Personne qui reprend**, puis **Donner ce travail**.
- **Des heures arrivées après la fin de son accès** ne comptent pas encore. La personne qui gère les temps les trouve dans **À vérifier** : elle
  choisit **Ajouter au projet** ou **Écarter**.

## Changer d’endroit

Ce geste sert quand le dossier a été déplacé, ou pour passer du dossier au serveur et l’inverse.

1. En bas de la page **Équipe**, dépliez **Dossier partagé de l’équipe** ou **Serveur de l’équipe**.
2. Cliquez sur **Changer d’endroit…** et indiquez le nouvel endroit.
3. Cliquez sur **Échanger à cet endroit**. S’il y a beaucoup à reprendre, attendez quelques minutes.
4. Chaque personne refait ce choix sur chacun de ses ordinateurs. En attendant, les deux endroits ne se voient pas.

| Votre cas | À faire d’abord |
|---|---|
| Le dossier a changé de place | Déplacez-le en entier, puis choisissez-le |
| Du dossier vers un serveur neuf | Un administrateur passe le premier, avec l’adresse et son code. Les autres collent l’adresse sans le code |
| Du serveur vers un dossier | La personne qui gère le serveur copie l’équipe dans ce dossier ([mode d’emploi](SERVEUR-EQUIPE.md)) |
| Le serveur a seulement changé d’adresse | Collez la nouvelle adresse |

Ce qui était à l’ancien endroit est repris. Si l’écran dit **Tout n’a pas suivi**, gardez l’ancien endroit tel quel et suivez son conseil.

**À savoir :**

- Ne changez jamais le contenu du dossier de l’équipe à la main.
- Si cet ordinateur ne sait pas où l’équipe échange, la page affiche **Indiquer l’endroit…** à la place. Le geste est le même.

## Quitter, retirer, ordinateur perdu

Ces gestes sont dans l’onglet **Membres**. Un ordinateur qui sort de l’équipe garde ce qu’il a reçu. Plus rien ne lui est envoyé.

| Vous voulez | À faire |
|---|---|
| Quitter l’équipe | Menu de votre ligne, **Quitter l’équipe…**. Tous vos ordinateurs en sortent |
| Retirer une personne | Menu de sa ligne, **Retirer de l’équipe…** |
| Retirer un seul ordinateur | Dépliez « 2 ordinateurs » sur la ligne de la personne, puis **Retirer…** |
| Nommer un autre administrateur | Menu de sa ligne, **Nommer administrateur…** |
| Lui retirer ce rôle | Menu de sa ligne, **Retirer le rôle d’administrateur…** |
| Faire revenir une personne encore dans la liste | Menu de sa ligne, **Ajouter un ordinateur…** |
| Faire revenir une personne retirée | **Inviter une personne…**, comme la première fois |

**À savoir :**

- Retirer une personne demande d’être administrateur. Chacun peut retirer un de ses propres ordinateurs.
- Le dernier administrateur en nomme un autre avant de partir.
- La personne qui a créé l’équipe ne peut pas la quitter : elle y garde au moins un ordinateur.
- Un administrateur ne peut agir que sur les administrateurs nommés après lui.
- Une personne partie reste dans la liste, avec « Plus d’ordinateur dans l’équipe », jusqu’à ce qu’un administrateur la retire.

### Un ordinateur perdu ou volé

1. Retirez cet ordinateur tout de suite, depuis un autre de vos ordinateurs. Si vous n’en avez pas, demandez à un administrateur.
2. Regardez la page **Équipe**. Si vos deux ordinateurs se sont retirés l’un l’autre, aucun n’échange plus.
3. Dites alors à un administrateur lequel est perdu. Son écran demande « Quel ordinateur de Hugo Bernard est perdu ou volé ? ».
4. L’administrateur vous appelle, clique sur le nom de l’ordinateur **perdu**, puis sur **Oui, c’est lui**. L’autre revient, avec son travail.

## Questions courantes

**Mon collègue ne voit pas le projet. Pourquoi ?** Vérifiez son accès dans **Projets partagés**. Sur les deux ordinateurs, la première ligne
de la page doit dire **Tout est à jour**.

**Il avait déjà ce projet, reçu par un fichier.** Sa copie reste en place et le projet de l’équipe n’arrive pas. S’il n’a plus besoin de sa
copie, il supprime le projet. Dans **Projets**, il ouvre ensuite **Supprimés**, clique sur **Effacer définitivement…** et écrit le nom du
projet. Ce geste ne s’annule pas. Le projet de l’équipe arrive à l’échange suivant.

**Je ne trouve pas mon projet dans la liste à partager.** Elle montre vos projets en cours. Un projet clôturé, archivé ou déjà partagé n’y est
pas. Un projet que vous avez rendu à un collègue ne se partage pas non plus.

**Personne ne répond à ma demande d’entrée.** Appelez la personne qui vous a invité. Project OS doit être ouvert chez elle, sur l’ordinateur où elle a
créé le code.

**Mon code est refusé.** Il a peut-être servi, ou dépassé sept jours. S’il vient d’être créé, attendez une minute et réessayez.

**Faut-il que tout le monde soit connecté en même temps ?** Non. Chacun envoie ses modifications quand il peut, et reçoit celles des autres.

**J’ai restauré mon Espace de travail sur un autre ordinateur.** Il n’échange pas avec l’équipe. Créez un nouvel Espace de travail sur cet
ordinateur, puis entrez avec un code ([marche à suivre](02-espace-sauvegarde.md#restaurer-quand-vous-êtes-dans-une-équipe)).

**J’ai restauré une sauvegarde sur le même ordinateur.** Les échanges reprennent tout seuls. Si cet ordinateur est alors deux fois dans votre
liste, retirez la ligne qui ne porte pas « (celui-ci) ».

**Qui lance les automatismes d’un projet partagé ?** Un seul ordinateur vérifie les échéances, et l’écran dit lequel. Il doit être ouvert.
**Vérifier depuis cet ordinateur** prend le relais ([chapitre 4](04-projets-vues.md)).

**Qui change les jours de travail de l’équipe ?** Un administrateur. Chacun note ses propres jours ([chapitre 13](13-jours-de-travail.md)).

**La Fiche projet a deux boutons « Partager ce projet… ».** Celui de la carte **Partage avec l’équipe** ouvre le projet à l’équipe. Celui de la carte
**Dossier du projet** met un mot de passe sur la copie du projet ([chapitre 8](08-documents-modeles.md)).
