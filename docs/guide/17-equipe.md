# 17. Travailler en équipe

[Retour au sommaire](README.md)

Première fois ? Suivez le [Départ rapide](00-depart-rapide.md) : il vous mène pas à pas jusqu’au premier projet partagé.

## À quoi ça sert

Plusieurs personnes travaillent sur les mêmes projets, chacune avec Project OS sur son ordinateur. Chacun garde ses projets chez lui et
peut travailler sans réseau. Les ordinateurs s’échangent ensuite les modifications.

La page **Équipe** se trouve dans la partie **Portefeuille**, groupe **Personnes et moyens**, après **Matériel et salles**.

**Rien n’est partagé d’office.** Vos projets restent à vous seul tant que vous ne les partagez pas, un par un.

### Ce qui est partagé et ce qui ne l’est pas

| Quoi | Qui le reçoit |
|---|---|
| Un projet que vous partagez, avec tout son contenu | Les personnes à qui vous l’ouvrez |
| Les méthodes, les modèles de documents publiés, les jours de travail, le matériel et les salles | Toute l’équipe |
| Les demandes, les arbitrages, les objectifs et les périodes interdites du portefeuille | Les administrateurs |
| Un projet que vous ne partagez pas, vos notes et vos réglages | Personne |

La liste complète est dans [Ce qui est commun, ce qui reste chez vous](#ce-qui-est-commun-ce-qui-reste-chez-vous).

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
4. Pour un dossier, cliquez sur **Choisir le dossier…**. Prenez un dossier vide, réservé à l’équipe, où chacun peut écrire.
5. Pour un serveur, collez son adresse entière, avec son code, dans **Adresse du serveur**.
6. Cliquez sur **Créer l’équipe**. Vous en êtes l’administrateur.

![La fenêtre « Créer une équipe » remplie, avec le dossier partagé choisi](images/eq-01-creer.webp)

Un dossier est essayé dès que vous le choisissez, un serveur quand vous créez l’équipe. S’il ne convient pas, l’écran dit pourquoi.
Si la création s’arrête en route, choisissez de nouveau le même dossier pour la reprendre.

**À savoir :**

- Faites sauvegarder ce dossier avec les autres fichiers de l’équipe. Il ne peut pas être dans un Espace de travail.
- En rejoignant une équipe, vous ne réglez plus seul les jours de travail et les méthodes publiées
  ([qui peut quoi](#ce-qui-est-réglé-pour-toute-léquipe)).
- Un Espace de travail n’a qu’une équipe. Pour une seconde équipe, créez un autre Espace de travail
  ([chapitre 2](02-espace-sauvegarde.md)).

### Ne restez pas seul administrateur

Si votre seul ordinateur se perd, plus personne ne pourra inviter ni retirer quelqu’un. Dès qu’une personne est entrée, la page **Équipe** le
rappelle en haut. Elle propose trois solutions :

- **Imprimer une feuille de secours…** ([mode d’emploi](#la-feuille-de-secours)) ;
- **Nommer un second administrateur…** ;
- **Ajouter un ordinateur…**, si vous en avez un autre.

À partir de trois personnes, nommez trois administrateurs ([pourquoi](#deux-administrateurs-se-retirent-lun-lautre)).

## Inviter et accueillir une personne

Un administrateur donne un code, la personne le saisit, puis vous comparez trois mots. Faites-le au téléphone : chacun devant son écran.

| Étape | Vous, administrateur | La personne invitée |
|---|---|---|
| 1 | Onglet **Membres**, cliquez sur **Inviter une personne…** | Installe Project OS et ouvre son Espace de travail |
| 2 | Choisissez la **Personne**, puis **Obtenir le code** | Ouvre **Équipe** et clique sur **J’ai reçu un code…** |
| 3 | Donnez le code, de vive voix ou par message | Saisit le code dans **Code reçu** et vérifie **Nom de cet ordinateur** |
| 4 | Dites quel dossier choisir, ou envoyez l’adresse du serveur | Indique ce même endroit, puis clique sur **Demander à entrer** |
| 5 | Attendez : la fenêtre se ferme seule quand la demande arrive | Attend : trois mots vont s’afficher |
| 6 | Lisez les trois mots sous « Nadia Leroy demande à entrer » | Lit les trois mots sur son écran |
| 7 | Mots identiques : **Faire entrer…**, puis **Oui, faire entrer** | Attend : la page de l’équipe s’ouvre |
| 8 | Si des projets sont déjà partagés : choisissez l’accès de chacun, puis **Enregistrer les accès** | Retrouve ces projets parmi les siens |

![Le code à donner, affiché une seule fois](images/eq-02-code.webp)

![La demande d’entrée, avec les trois mots à comparer](images/eq-04-mots.webp)

**Un mot diffère ?** Quelqu’un d’autre se sert du code. Cliquez sur **Refuser…**. La personne invitée clique sur **Renoncer…**, ou sur
**Recommencer** si elle voit déjà votre refus. Donnez-lui ensuite un nouveau code.

**À savoir :**

- Le code s’affiche une seule fois. Il sert une fois et vaut sept jours.
- Ne le mettez jamais dans le dossier partagé.
- **Copier le code** le garde quelques secondes seulement dans le presse-papiers : collez-le tout de suite.
- **Copier l’adresse** donne l’adresse du serveur sans son code : vous pouvez l’envoyer.
- La demande arrive seulement sur l’ordinateur qui a créé le code. Gardez-y Project OS ouvert. L’écran de la personne invitée nomme cet ordinateur.
- La fenêtre de l’étape 8 s’ouvre si au moins un projet est déjà partagé. Vous pouvez la fermer et le faire plus tard. Sinon, passez à
  [Partager un projet](#partager-un-projet).
- Si la personne renonce, ou si vous annulez l’invitation, l’autre écran le dit.
- La personne n’est pas dans la liste à l’étape 2 ? Choisissez **Ajouter une personne…** et écrivez son nom. C’est celui que l’équipe verra.
- Cochez **Administrateur de l’équipe** si elle doit pouvoir inviter, retirer une personne et changer les profils.
- Un code non utilisé reste sous **Invitations en attente**. **Annuler…** le rend inutile. Un nouveau code pour la même personne remplace l’ancien.

**La personne se servait déjà de Project OS ?** Elle garde ses projets. Les jours de travail de l’équipe remplacent ceux de son ordinateur :
**À vérifier** montre les anciens. Sa propre capacité ne change pas.

### Ajouter un second ordinateur

Votre second ordinateur reçoit les mêmes projets, avec les mêmes droits. Vous n’avez pas besoin d’un administrateur.

1. Sur le premier, ouvrez **Équipe**, onglet **Membres**. Dans le menu « … » de votre ligne, choisissez **Ajouter un ordinateur…**.
2. Cliquez sur **Obtenir le code**.
3. Sur le second, ouvrez **Équipe** et cliquez sur **J’ai reçu un code…**.
4. Saisissez le code, indiquez le même endroit et cliquez sur **Demander à entrer**.
5. Sur le premier, la demande dit « Votre autre ordinateur demande à entrer ». Comparez les trois mots entre vos deux écrans.
6. Mots identiques : cliquez sur **Faire entrer…**, puis sur **Oui, faire entrer**.

Un administrateur peut aussi le faire pour une autre personne.

### Changer un nom

| Nom à changer | Où cliquer | Qui peut le faire |
|---|---|---|
| Celui de l’équipe | **Renommer l’équipe…**, en haut de la page | Un administrateur |
| Celui d’une personne | Menu « … » de sa ligne, **Renommer…** | Un administrateur |
| Celui d’un ordinateur | Dépliez vos ordinateurs, puis **Renommer…** | La personne à qui il est |

Le nouveau nom d’une personne paraît aussi sur sa fiche et dans les projets partagés. Le nom d’un autre membre ne peut pas être repris, même
ancien.

Dans **Modifier mon nom**, en bas de la barre de gauche, un avertissement paraît si un autre membre porte déjà ce nom. Deux personnes ont
vraiment le même ? Cliquez sur **Garder ce nom quand même**.

## Partager un projet

Vous choisissez qui ouvre le projet, et ce que chaque personne peut y faire. Chaque membre peut partager ses projets.

1. Ouvrez le projet. Sous son nom, cliquez sur **Partager avec l’équipe…**.
2. Sous **Qui peut l’ouvrir ?**, choisissez un accès pour chaque personne. **Toute l’équipe** règle toutes les lignes d’un coup.
3. Cliquez sur **Partager ce projet**. Vous en devenez responsable.

![Le projet choisi et l’accès de chaque personne](images/eq-05-partager.webp)

Une fois le projet partagé, **Partagé** prend la place du bouton. Cliquez dessus pour voir qui a accès, et pour changer un accès.

Le même geste est dans **Équipe**, onglet **Projets partagés**, et dans la **Fiche projet**, carte **Partage avec l’équipe**.

| Accès | Ce que la personne peut faire |
|---|---|
| **Aucun accès** | Elle ne voit pas le projet |
| Un profil, par exemple **Modification** | Elle lit tout le projet, peut le commenter, et change ce que le profil permet |
| **Responsable (peut tout changer)** | Elle peut tout changer, et ouvrir le projet à d’autres |

**Un projet passé par fichier.** Un projet prêté ou donné par un fichier ne se partage pas tant que le prêt est ouvert. Terminez-le d’abord.

### Ouvrir plusieurs projets à une personne

1. Onglet **Membres**, menu « … » de la personne, choisissez **Ses projets…**.
2. Choisissez l’accès de chaque projet, ou le même pour tous ceux qu’elle n’a pas.
3. Cliquez sur **Enregistrer les accès**. Si un accès est refusé, aucun ne change.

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
- Un administrateur règle les accès de tous les projets partagés, même de ceux qu’on ne lui a pas ouverts. Il n’en reçoit pas le contenu, sauf
  s’il se donne un accès. Les autres le voient alors dans la liste.
- « Cet ordinateur n’a pas encore lu tout le projet » : laissez un échange se faire, puis recommencez.
- Après l’arrêt du partage, chacun garde sa copie et la modifie de son côté. Partagé de nouveau, le projet relie ces copies.

**Sous le nom d’un projet**, la liste dit ce qui demande votre attention :

| Ce qui est écrit | À faire |
|---|---|
| Ce projet n’a plus de responsable | Un administrateur en nomme un avec **Accès…** |
| Une autre copie de ce projet est déjà sur cet ordinateur | Voyez **Prendre la copie de l’équipe**, plus bas |
| Pas encore reçu sur cet ordinateur | Attendez les prochains échanges |
| Il ne vous est pas ouvert | Demandez un accès à un responsable |

### Quand on vous retire un accès

Le projet reste sur votre ordinateur, **en lecture seule**. Une phrase en haut du projet dit depuis quand. Vous ne recevez plus la suite.

**Retirer de cet ordinateur…** l’enlève de chez vous. La fenêtre dit d’abord si des modifications ne sont jamais parties : elles seraient perdues.
Rien ne change pour l’équipe. Si l’accès vous est rendu, le projet revient en entier.

### Prendre la copie de l’équipe

Vous aviez déjà ce projet, par exemple reçu par un fichier ? Votre copie et celle de l’équipe ne se mélangent pas. Pour recevoir celle de
l’équipe :

1. Fermez les documents de ce projet ouverts dans un autre logiciel.
2. Dans **Projets partagés**, cliquez sur **Accès…**, puis sur **Prendre celle de l’équipe…**. Le bouton est aussi dans la **Fiche projet**.
3. Attendez les échanges suivants : le projet de l’équipe arrive.

Votre copie reste à part, sous le nom « Refonte du site (ma copie) », avec tout son contenu. Rien de cette copie ne part vers l’équipe. Pour garder
une saisie, refaites-la dans le projet de l’équipe.

**Le geste est refusé ?** Terminez d’abord le prêt en cours, ou ramenez les documents du projet dans l’Espace de travail.

### Savoir qui a changé un accès

Ouvrez le **Journal** et choisissez le type **Équipe**. Il dit qui a partagé un projet, donné ou retiré un accès, fait entrer ou retiré une
personne, et quand. **Geste resté sans effet** veut dire que l’équipe l’a refusé après coup.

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

- Même en **Lecture**, vous pouvez commenter un élément. Un commentaire se modifie seulement par la personne qui l’a écrit.
  Vous pouvez aussi répondre, et marquer un commentaire comme réglé.
- Chaque membre donne lui-même son visa sur un document. Un responsable du projet peut inscrire le visa qu’il a reçu d’un membre.

## Les profils

Un profil évite de régler les droits personne par personne. Trois existent au départ.

| Profil | Ce qu’il permet |
|---|---|
| **Lecture** | Lire tout le projet et le commenter |
| **Modification** | Lire et modifier partout, sans supprimer |
| **Suppression** | Lire, modifier et supprimer partout |

Pour un réglage plus fin, un administrateur ouvre l’onglet **Profils** :

- **Nouveau profil…** règle un droit pour chaque partie d’un projet, par exemple **Projet et étapes**, **Tâches** ou **Budget**.
- **Ajouter un profil tout prêt** propose **Contributeur** (tâches et risques) et **Contrôleur de budget** (budget).
- **Modifier…** change aussi les accès déjà donnés avec ce profil.
- **Supprimer…** paraît seulement sur un profil qui ne sert à personne. L’onglet dit combien de fois chaque profil est donné.

**À savoir :** archiver, supprimer ou faire revenir un élément demande **Suppression**. Retirer un détail, comme une étiquette ou une case,
demande seulement **Modification**.

### Ce qui est réglé pour toute l’équipe

Dès votre entrée dans l’équipe, certains réglages deviennent communs. Ils ne dépendent plus de vous seul, même pour les projets que vous ne
partagez pas.

| Geste | Qui peut le faire |
|---|---|
| Changer les jours de travail de l’équipe | Un administrateur |
| Changer les critères du portefeuille | Un administrateur |
| Régler la charte des documents | Un administrateur |
| Publier une méthode, un modèle de document ou un modèle de message pour l’équipe | Un administrateur, ou une personne qui peut modifier un projet partagé |
| Archiver une méthode ou un modèle de l’équipe | Un administrateur |
| Ajouter, changer ou retirer une fiche de fournisseur | Un administrateur, ou une personne qui a le droit **Fournisseurs** |

Pour donner le droit **Fournisseurs**, un administrateur ouvre l’onglet **Membres**, puis le menu « … » de la personne, et clique sur
**Donner le droit « Fournisseurs »…**. Les autres lisent l’annuaire ([chapitre 7](07-portefeuille.md#fournisseurs)).

Si personne ne vous a encore ouvert de projet en modification, vous pouvez préparer un brouillon de méthode, mais pas le publier. L’écran répond
« Ce geste vaut pour toute l’équipe ». Demandez alors à un administrateur. Vos modèles de documents et de messages, eux, se créent et se
publient quand même : ils restent sur votre ordinateur et servent à vos propres projets. Vous notez toujours vos propres jours
([chapitre 13](13-jours-de-travail.md)).

Un modèle de message commence toujours chez vous, avec la mention « Sur cet ordinateur seulement ». Pour le donner aux autres, cliquez sur
**Proposer à l’équipe…**, dans son menu **…** de la page **Modèles**. Vos collègues le voient alors dans tous leurs projets.
Un modèle de projet, de tâche, de page, de schéma, de rapport ou de sondage suit la même règle.

### Ce qui est commun, ce qui reste chez vous

**Commun à toute l’équipe :**

- les méthodes et les modèles de documents publiés ;
- la charte des documents ;
- les modèles de message, de schéma, de projet, de tâche, de page, de rapport et de sondage proposés à l’équipe ;
- le modèle de document choisi pour chaque livrable d’une méthode ;
- les critères du portefeuille ;
- l’annuaire des fournisseurs ;
- le matériel, les salles et leurs réservations ;
- les jours de travail de l’équipe et ceux de chaque personne, avec les fermetures et les absences ;
- le nom et la capacité de chaque membre.

**Commun aux personnes qui ont accès au projet :**

- les éléments, les étapes, les commentaires et les pièces jointes ;
- les tableaux Kanban, leurs règles, leurs boutons et leurs modèles de carte ;
- les réunions et les comptes rendus ;
- les documents et leurs visas ;
- les risques, les décisions, le budget et les points d’avancement ;
- les sondages, les automatismes, les imports et le Journal du projet ;
- les temps et les affectations. Les taux et les notes de temps ont [moins de lecteurs](#qui-lit-les-taux-et-les-notes).

**Commun aux administrateurs seulement**, dans le portefeuille :

- les programmes, les demandes et leurs décisions ;
- les essais de choix et les arbitrages ;
- les objectifs, avec leurs mesures et leurs gains ;
- les périodes sans mise en production, et les types comptés comme une mise en production.

Quand une de ces lignes cite un projet que vous n’avez pas, l’écran dit qu’il est absent de cet ordinateur.

**Reste sur chaque ordinateur :**

- les modèles de tableau, les éléments réutilisables et les extensions ;
- les méthodes et les modèles encore en brouillon ;
- les modèles de message et de schéma que vous n’avez pas proposés à l’équipe ;
- votre liste de taux ;
- dans le portefeuille : les priorités, le classement des projets et les rapports ;
- les connexions, les messageries et l’assistant IA ;
- les enregistrements d’une réunion et leurs transcriptions ;
- vos notes privées, **Ma journée**, vos rappels et vos réglages d’écran ;
- le choix du dossier d’un projet, et les durées de conservation ;
- les bulletins d’un sondage anonyme.

**Pour donner quand même :** un ensemble d’éléments réutilisables se donne par un fichier ([chapitre 3](03-methodes-studio.md)). Une extension
s’installe sur chaque ordinateur ([chapitre 11](11-extensions.md)). Pour un modèle de tableau, partagez un projet qui a ce tableau : votre
collègue le garde comme modèle chez lui.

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
| **Heure d’un ordinateur à régler** | L’écart dépasse cinq minutes. Réglez l’heure de l’ordinateur nommé, dans Windows |
| Un collègue a une version plus récente | Mettez Project OS à jour sur votre ordinateur. Rien n’est perdu en attendant |
| Un projet nommé n’a plus de responsable | Vos changements y attendent. Un administrateur en nomme un |
| Un autre message | Lisez la phrase en dessous : elle dit quoi faire |

![La page Équipe : tout est à jour, et qui est là](images/eq-06-equipe.webp)

**Échanger maintenant** évite d’attendre. Une longue réception, par exemple à votre entrée dans l’équipe, dit où elle en est. Vous pouvez
travailler pendant ce temps, ou fermer Project OS : elle reprendra.

Ailleurs dans l’application, un bandeau paraît seulement si l’équipe a besoin de vous. **Ouvrir « Équipe »** vous y mène. Il annonce :

- une demande d’entrée ;
- une de vos saisies à vérifier ;
- deux ordinateurs à départager (voir **Un ordinateur perdu ou volé**) ;
- un changement fait par un collègue et qui vous concerne ;
- un ordinateur qui ne montre pas la même chose que le vôtre ([que faire](#deux-ordinateurs-ne-montrent-pas-la-même-chose)) ;
- un échange à régler. Un dossier ou un serveur injoignable n’est annoncé qu’après une journée.

### Deux ordinateurs ne montrent pas la même chose

Les ordinateurs de l’équipe se comparent tout seuls, toutes les dix minutes et à chaque **Échanger maintenant**. Deux ordinateurs qui ont reçu
les mêmes envois doivent montrer la même chose. Sinon, la page **Équipe** nomme l’autre ordinateur, le projet et ce qui diffère.

1. Cliquez sur **Relire les envois**. Votre ordinateur relit tout ce qu’il a reçu, puis compare de nouveau.
2. L’écran dit que la comparaison attend ? L’autre ordinateur n’a pas encore tout reçu. Elle se refera toute seule.
3. L’écart est toujours là ? Faites la même chose sur l’autre ordinateur.
4. Il reste encore ? Modifiez l’élément en cause sur l’un des deux : cette saisie vaudra pour tous.

**À savoir :**

- Rien n’est perdu : la relecture ne supprime aucun envoi. Sur un gros projet, elle prend quelques secondes.
- Seuls deux ordinateurs qui ont la même version de Project OS se comparent.
- Les ordinateurs n’échangent pour cela que des empreintes. Elles ne disent rien du contenu.

### Être prévenu de ce qui change pour vous

Un avis paraît en haut de l’écran quand un collègue :

- vous ouvre un projet, change votre accès ou le retire ;
- arrête un partage, ou supprime, restaure ou efface un projet partagé ;
- change votre profil ou votre rôle, ou vous retire de l’équipe.

Les avis se lisent un par un. Chacun reste jusqu’à **C’est vu**, sur chacun de vos ordinateurs. Aucun message n’est envoyé.

### Si l’application s’arrête ou si le réseau coupe

Vous n’avez rien à refaire.

- **Project OS s’est arrêté d’un coup** : rouvrez-le. L’échange reprend où il en était, sans perdre ni doubler une modification.
- **Le dossier ou le serveur ne répond plus** : continuez à travailler. Vos modifications partent dès qu’il revient, si Project OS est ouvert.
- **L’écran parle du coffre à mots de passe** : ouvrez la partie **Paramètres**, rubrique **Protection et mots de passe**, et déverrouillez-le.
  Les échanges reprennent ensuite.

**À savoir :** l’équipe ne remplace pas vos sauvegardes. Continuez à en faire ([chapitre 2](02-espace-sauvegarde.md)).

## Les fichiers et les documents

Les documents et les pièces jointes d’un projet partagé arrivent chez toutes les personnes qui y ont accès. Un gros fichier arrive après
le reste.

- **fichier en chemin** : le fichier arrive, attendez.
- **fichier jamais arrivé** : le partage s’est arrêté avant. Demandez le fichier à un collègue.

En haut de la page **Équipe**, une ligne compte les fichiers qui restent. Pour ceux **à envoyer** ou **à recevoir**, attendez. Un fichier **attendu
d’un autre ordinateur** tarde ? Demandez à la personne qui l’a ajouté d’ouvrir Project OS.

**À savoir :**

- Un document modifié dans Word part chez vos collègues quand vous l’enregistrez comme nouvelle version
  ([chapitre 8](08-documents-modeles.md)).
- Dans la liste, **Ouvert par** nomme la personne qui a le document ouvert dans Word, Excel ou LibreOffice. Attendez plutôt qu’elle ait fini.
- Une pièce jointe qui peut lancer un programme n’est pas copiée chez les autres. L’écran le dit.
- Word peut ouvrir en mode protégé un document modifié par un collègue. Autorisez alors la modification dans Word.

### Deux versions du même document

Deux personnes ont modifié le même document en même temps ? **Les deux versions sont gardées.** La plus récente devient la version en cours.
L’autre porte la mention **à part**. La page du document propose, par exemple pour les versions 4 et 5 :

- « Comparer et fusionner la version 4 », pour un document Word ;
- « Ouvrir la version 4 dans l’éditeur du poste », pour les autres fichiers ;
- « Garder la version 5 » : la question est réglée pour toute l’équipe. La version 4 reste dans la liste.

Ce dernier choix attend que les deux fichiers soient arrivés chez vous.

### Un seul dossier pour toute l’équipe

Un projet partagé peut avoir un dossier commun, sur un lecteur que chacun peut ouvrir. Tout se règle dans la **Fiche projet**, sous
**Autres réglages du projet**, carte **Dossier du projet**.

1. Une personne clique sur **Choisir le dossier de ce projet…**.
2. Les autres cliquent sur **Retrouver le dossier…** et montrent ce même dossier. Rien n’y est effacé.

Un seul ordinateur y garde la copie chiffrée du projet. S’il ne sert plus, un collègue clique sur **Prendre le relais…**. **Ramener dans
l’Espace de travail** ne retire rien du dossier commun.

## Quand deux personnes changent la même chose

Deux personnes changent deux champs différents ? Les deux changements sont gardés, vous n’avez rien à faire. Les notes d’une réunion se
réunissent aussi seules, ligne par ligne. Le reste attend dans l’onglet **À vérifier** de la page **Équipe**. Rien n’y est perdu et rien ne
s’y règle sans vous.

Le nombre de l’onglet compte ce que vous pouvez régler ou ranger. **Pour information** réunit ce qui est seulement à lire. Les choix qui attendent
une autre personne sont à part.

| Ce qui est arrivé | Ce que vous pouvez faire |
|---|---|
| Deux valeurs pour le même champ | **Garder** la plus récente, déjà affichée, ou **Prendre celle-ci** pour l’autre |
| Deux résultats pour un champ calculé | **Recalculer** : l’application refait le calcul |
| Un élément supprimé par l’un et modifié par l’autre | L’élément reste. **C’est vu**, ou **Supprimer quand même…** |
| Une de vos saisies n’a pas été retenue, par exemple car vos droits ont changé | Lisez la raison, puis **Proposer à nouveau** ou **Écarter…** |
| Un numéro ou un nom changé, car deux éléments avaient le même | Lisez l’ancien et le nouveau, puis **C’est vu**. Si deux personnes ont classé la même réponse de formulaire, l’avis le dit |
| Un lien mis de côté, car il ne va plus avec le reste | Lisez l’avis, puis **C’est vu** |
| Deux décisions sur le même jalon | Si l’étape est passée, la décision favorable s’applique. Pour en changer, prenez une nouvelle décision dans le projet |

![Une échéance changée des deux côtés, avec les deux valeurs](images/eq-07-a-verifier.webp)

Une fiche en désaccord le dit aussi, juste sous son statut. Enregistrez d’abord vos modifications, puis choisissez la valeur.

**À savoir :**

- Votre choix entre deux valeurs vaut pour toute l’équipe et s’inscrit dans le Journal du projet.
- **C’est vu** range l’avis sur cet ordinateur seulement. « J’ai lu ces 4 avis » range d’un coup ceux qui ne demandent aucun choix.
- Une saisie non retenue n’est visible que par vous. Elle se propose à nouveau depuis l’ordinateur où vous l’avez faite. **Écarter…** la retire pour
  de bon.
- Un effacement définitif ne laisse pas d’avis.
- Un désaccord sans bouton dit pourquoi : il vous manque un droit, ou le projet est clôturé.

## Se parler et se voir

### Mentionner et confier

- **Mentionner** : écrivez « @ » puis le nom dans un commentaire. La personne le retrouve dans **Rappels**, sous **Pour vous**.
- **Répondre** : l’auteur du commentaire retrouve votre réponse au même endroit.
- **Confier** : dans **Responsable**, choisissez le nom que la personne porte dans l’équipe. Elle voit l’élément dans **Mon travail**, sous
  **Confié par vos collègues**.
- **Être prévenu** : si vous êtes dans une autre fenêtre, une notification dit combien de nouveautés vous attendent
  ([chapitre 21](21-ma-journee-rappels.md)).

Si le projet n’est pas ouvert à la personne que vous mentionnez, l’écran vous prévient pendant que vous écrivez.

### Voir qui est là

- L’onglet **Membres** dit qui est « Là maintenant » et dans quel projet, ou depuis quand la personne n’a pas été vue.
- La carte **Partage avec l’équipe** d’un projet dit aussi qui est là.
- En haut d’une fiche ou d’une réunion, une ligne dit si un collègue l’a ouverte ou y écrit en ce moment. Vous pouvez quand même écrire.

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
- Deux personnes ont réparti le même élément en même temps ? Les deux parts sont gardées. L’écran dit « 20 % de trop : revoyez les parts ».
- Chaque membre a une seule fiche dans **Liste des personnes**, la même sur tous les ordinateurs.
- Pour une personne hors de l’équipe, la renommer ou la fusionner change votre liste seulement.
- Pour voir le travail de chacun dans le temps, ouvrez le **Planning** et cliquez sur **Équipe** ([chapitre 20](20-planning-calendrier.md)).

### Qui lit les taux et les notes

| Quoi | Qui peut le lire |
|---|---|
| Le taux d’une personne et les coûts calculés | Les responsables du projet |
| La note écrite sur un temps | La personne à qui sont les heures, et celle qui gère les temps |

Les autres membres voient une phrase à la place des coûts, jamais un faux total. Au partage, les taux des personnes de ce projet y sont repris.
Ils ne valent ensuite que pour ce projet. Le reste de votre liste de taux ne part pas.

### Quand une personne n’a plus accès au projet

Ses heures déjà reçues restent à son nom.

- **Son travail prévu** attend une reprise. Cliquez sur **Choisir qui reprend…**, dans **Ressources** ou sous **Partage avec l’équipe**.
  Choisissez la **Personne qui reprend**, puis **Donner ce travail**.
- **Des heures arrivées après la fin de son accès** ne comptent pas encore. La personne qui gère les temps les trouve dans **À vérifier** : elle
  choisit **Ajouter au projet** ou **Écarter**.

## Les sondages

- **Nominatif** : chacun répond depuis son ordinateur, s’il peut modifier au moins une partie du projet. Une personne en **Lecture** répond par
  un fichier ([chapitre 9](09-reunions-enregistrements.md)). Toute personne qui a accès au projet lit les réponses et les noms.
- **Anonyme** : tout le monde vote sur l’ordinateur qui a ouvert le sondage. Les bulletins ne le quittent jamais. Lui seul peut clore le vote. La
  synthèse arrive ensuite chez tous. Si cet ordinateur est perdu avant, les bulletins le sont aussi.

## Changer d’endroit

Ce geste sert quand le dossier a été déplacé, ou pour passer du dossier au serveur et l’inverse.

1. En bas de la page **Équipe**, dépliez **Dossier partagé de l’équipe** ou **Serveur de l’équipe**.
   Si le dossier n’est plus à sa place, le bouton est déjà en haut de la page.
2. Cliquez sur **Changer d’endroit…** et indiquez le nouvel endroit.
3. Cliquez sur **Échanger à cet endroit**. S’il y a beaucoup à reprendre, attendez quelques minutes.
4. Chaque personne refait ce choix sur chacun de ses ordinateurs. En attendant, les deux endroits ne se voient pas. L’écran dit
   qu’une personne est partie, en cinq minutes au plus, ou tout de suite avec **Échanger maintenant**.

| Votre cas | À faire d’abord |
|---|---|
| Le dossier a changé de place | Déplacez-le en entier, puis choisissez-le |
| Du dossier vers un serveur neuf | Un administrateur passe le premier, avec l’adresse et son code. Les autres collent l’adresse sans le code |
| Du serveur vers un dossier | La personne qui gère le serveur copie l’équipe dans ce dossier ([mode d’emploi](SERVEUR-EQUIPE.md)) |
| Le serveur a seulement changé d’adresse | Collez la nouvelle adresse |

Ce qui était à l’ancien endroit est repris. Si l’écran dit **Tout n’a pas suivi**, gardez l’ancien endroit tel quel et suivez son conseil.

**À savoir :**

- Ne changez jamais le contenu du dossier de l’équipe à la main, même ce qui paraît ancien.
- La **taille du dossier** s’affiche au même endroit. Au-delà de 1 Go, vérifiez qu’il reste assez de place sur le serveur. Rien n’est bloqué.
- Une ancienne version de document que chacun a reçue quitte le dossier après 30 jours. Elle reste sur vos ordinateurs, et revient dans le
  dossier si un collègue en a besoin.
- Si cet ordinateur ne sait pas où l’équipe échange, la page affiche **Indiquer l’endroit…** à la place. Le geste est le même.

### Surveiller l’état du dossier

Un administrateur déplie **État du dossier partagé**, en bas de la page **Équipe**. Cette partie s’ouvre seule s’il y a quelque chose à regarder.

| Ce qui est écrit | À faire |
|---|---|
| Un envoi est abîmé | Demandez à la personne nommée d’ouvrir Project OS sur cet ordinateur, ou d’y cliquer sur **Échanger maintenant** |
| Un ordinateur ne donne plus signe | S’il ne sert plus, retirez-le dans **Membres** |
| Des fichiers sont attendus | Demandez à la personne qui les a ajoutés d’ouvrir Project OS |
| « Bo doit mettre à jour Project OS » | Demandez-le-lui. D’ici là, certains de ses changements peuvent être refusés |
| Project OS est à mettre à jour ici | Installez la dernière version sur votre ordinateur |
| Un ordinateur ne montre pas la même chose qu’ici | Voyez [ce qu’il faut faire](#deux-ordinateurs-ne-montrent-pas-la-même-chose) |

La liste dit aussi la version de Project OS de chaque ordinateur, et la place qu’il prend. **Vérifier maintenant** relit tous les envois du dossier et refait le calcul. Sur un
gros dossier, cela peut durer plusieurs minutes : vous pouvez continuer à travailler.

Chaque ordinateur relit aussi ses propres envois au moins une fois par jour, quand Project OS est ouvert. Il remet tout seul ceux qui sont abîmés.
Celui d’un administrateur le fait aussi pour un ordinateur retiré de l’équipe.

### Si le dossier partagé est perdu ou vidé

Chacun garde tout sur son ordinateur et peut continuer à travailler. Vérifiez d’abord que le dossier est vraiment perdu : un lecteur débranché se
rebranche. Une sauvegarde du dossier existe ? Remettez-la à la même place, et tout reprend. Sinon :

1. **Un seul administrateur** prépare un dossier vide, où toute l’équipe peut écrire. Si l’ancien dossier est vidé mais toujours là, il garde celui-là.
2. Il clique sur **Changer d’endroit…**, choisit ce dossier, puis **Échanger à cet endroit**.
3. À la question posée, il répond **Faire repartir l’équipe ici**.
4. Les autres choisissent ce même dossier avec **Changer d’endroit…**. S’il n’a pas changé de place, ils n’ont rien à faire.

Chaque ordinateur y remet ce qu’il avait envoyé et reçu. Un ordinateur éteint rejoindra l’équipe plus tard. Un serveur perdu se remplace de la même
façon.

**À savoir :**

- Deux administrateurs qui choisissent deux dossiers coupent l’équipe en deux. L’un choisit alors le dossier de l’autre : rien n’est perdu.
- Si le dossier a changé de place, une demande d’entrée en cours est à refaire avec un nouveau code.

## Changer d’ordinateur

Une sauvegarde contient vos projets, mais pas ce qui relie un ordinateur à l’équipe. Un code le remplace.

1. Sur l’ancien ordinateur, attendez **Tout est à jour**, puis faites une sauvegarde.
2. Sur le nouveau, restaurez-la ([chapitre 2](02-espace-sauvegarde.md)) et ouvrez **Équipe**. La page dit **Cet ordinateur n’est pas relié à
   l’équipe**. Vous pouvez travailler : vos modifications attendent.
3. Demandez un code. Votre ancien ordinateur peut le donner, ou un administrateur : menu « … » de votre ligne, **Ajouter un ordinateur…**.
4. Cliquez sur **J’ai reçu un code…**, puis comparez les trois mots. Vos modifications partent.
5. Dépliez vos ordinateurs et retirez l’ancien avec **Retirer…**.

**À savoir :**

- La même page paraît si les mots de passe gardés par Windows ont été effacés. Les étapes 3 et 4 suffisent alors.
- Personne ne peut donner de code ? Prenez votre feuille de secours.
- Sans feuille, **Garder cette copie hors de l’équipe…** fait des projets partagés vos propres copies. Elles ne se mettront plus jamais à jour avec
  cette équipe.

## La feuille de secours

Votre ordinateur est perdu, volé ou en panne ? Une feuille imprimée fait entrer un ordinateur neuf à sa place, sans code. Chaque personne imprime la
sienne. Ce n’est pas la clé de secours de l’Espace de travail.

### L’imprimer et la garder

1. Onglet **Membres**, sous votre nom, cliquez sur **Imprimer une feuille de secours…**.
2. Donnez le **Mot de passe de l’Espace de travail**, puis cliquez sur **Montrer la feuille**.
3. Imprimez-la sur du papier, ou recopiez les mots à la main. Ils ne seront plus jamais montrés. Cliquez ensuite sur **J’ai ma feuille**.
4. Recopiez les trois mots demandés, puis cliquez sur **Garder cette feuille**. Elle servira après le prochain échange.
5. Gardez-la sous clé, loin de l’ordinateur. La personne qui la trouve peut prendre votre place dans l’équipe.

N’en faites pas de fichier PDF. Si l’équipe échange par un serveur, notez sur la feuille à qui demander son adresse.

### S’en servir

1. Sur l’ordinateur neuf, installez Project OS, ouvrez **Équipe** et cliquez sur **J’ai une feuille de secours…**.
2. Recopiez les mots dans l’ordre, nommez l’ordinateur, puis indiquez l’endroit où l’équipe échange.
3. Cochez les ordinateurs perdus : ils sortent de l’équipe.
4. Cliquez sur **Revenir dans l’équipe**. Si l’écran nomme un ordinateur attendu, laissez-le d’abord ouvrir Project OS.
5. Vos projets partagés arrivent dès qu’un collègue qui les a ouvre Project OS.
6. Détruisez la feuille : elle ne sert qu’une fois. Imprimez-en une autre.

Les administrateurs voient ce retour en haut de leur page. Ils vous appellent, puis cliquent sur **C’est bien cette personne**. Si vous n’y êtes pour
rien, ils retirent tout de suite cet ordinateur.

**Ce qu’elle ne rend pas :** ce que l’ordinateur perdu n’avait pas encore envoyé, et un projet que personne d’autre n’avait. Pour cela, il faut une
sauvegarde.

### L’annuler

Feuille égarée ? Sous votre nom, cliquez sur **Annuler cette feuille…**. En imprimer une autre annule aussi l’ancienne. Pour un collègue, un
administrateur ouvre le menu de sa ligne et choisit **Annuler sa feuille de secours…**.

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
- Un administrateur peut en retirer un autre, même la personne qui a créé l’équipe. Elle ne peut pas s’y opposer. Son écran dit qui l’a retirée.
- Le rôle d’administrateur se retire seulement à une personne nommée après vous.
- Une personne partie reste dans la liste, avec « Plus d’ordinateur dans l’équipe », jusqu’à ce qu’un administrateur la retire.

### Qui reprend les projets ?

La personne qui part est seule responsable d’un projet ? L’écran demande qui reprend, projet par projet. **Personne pour le moment** laisse un
administrateur choisir plus tard.

Elle est aussi la seule à avoir reçu le projet ? Nommez d’abord la personne qui reprend. Attendez ensuite que son ordinateur ait échangé une fois. Sans
cela, l’équipe n’aurait plus le contenu.

### Une fois sorti de l’équipe

Vos dernières modifications partent d’abord. La page **Équipe** dit ensuite ce que devient chaque projet sur votre ordinateur :

- **À vous seul** : vous en étiez responsable. Vous le modifiez librement, et rien ne part vers l’équipe.
- **Consultation seule** : le projet d’une autre personne. Vous le gardez, ou vous le retirez de cet ordinateur.

Si vous revenez, un projet que vous n’avez pas changé reprend ses échanges. Un projet changé pendant votre absence reste à part.

### Deux administrateurs se retirent l’un l’autre

Si deux administrateurs se retirent au même moment, rien ne dit qui a commencé. La page **Équipe** le montre à tout le monde. En attendant, leurs
décisions d’administrateur ne comptent pas.

- **Un troisième administrateur** leur parle, puis retire la personne qui doit partir. L’autre reste.
- **Sans troisième administrateur**, l’un des deux quitte l’équipe. Sinon, créez une nouvelle équipe.

C’est pourquoi trois administrateurs valent mieux que deux.

### Un ordinateur perdu ou volé

1. Retirez cet ordinateur tout de suite, depuis un autre de vos ordinateurs. Si vous n’en avez pas, demandez à un administrateur.
2. Regardez la page **Équipe**. Si vos deux ordinateurs se sont retirés l’un l’autre, aucun n’échange plus.
3. Dites alors à un administrateur lequel est perdu. Son écran demande « Quel ordinateur de Hugo Bernard est perdu ou volé ? ».
4. L’administrateur vous appelle, clique sur le nom de l’ordinateur **perdu**, puis sur **Oui, c’est lui**. L’autre revient, avec son travail.

**À savoir :**

- **Un ordinateur retiré trop tôt** a emporté le travail d’une personne ? Un administrateur ouvre le menu de sa ligne et choisit « Rendre le travail
  de… ». L’ordinateur, lui, ne revient pas.

### Fermer l’équipe

Quand votre ordinateur est le dernier de l’équipe, le menu de votre ligne propose **Fermer cette équipe…**. Vos projets restent chez vous et ne sont
plus partagés. Ce qui attend dans **À vérifier** disparaît. Vous pouvez ensuite supprimer le dossier partagé, puis créer une autre équipe dans un
autre dossier.

## Questions courantes

**Mon collègue ne voit pas le projet. Pourquoi ?** Vérifiez son accès dans **Projets partagés**. Sur les deux ordinateurs, la première ligne
de la page doit dire **Tout est à jour**.

**Il avait déjà ce projet, reçu par un fichier.** Il choisit [la copie de l’équipe](#prendre-la-copie-de-léquipe). La sienne reste à part.

**Je ne trouve pas mon projet dans la liste à partager.** Elle montre vos projets en cours. Un projet clôturé, archivé ou déjà partagé n’y est
pas. Un projet que vous avez rendu à un collègue ne se partage pas non plus.

**Personne ne répond à ma demande d’entrée.** Appelez la personne qui vous a invité. Project OS doit être ouvert chez elle, sur l’ordinateur où elle a
créé le code.

**Mon code est refusé.** Il a peut-être servi, ou dépassé sept jours. S’il vient d’être créé, Project OS le cherche
pendant vingt secondes. Au-delà, vérifiez l’endroit choisi, attendez une minute et réessayez.

**Faut-il que tout le monde soit connecté en même temps ?** Non. Chacun envoie ses modifications quand il peut, et reçoit celles des autres.

**J’ai restauré mon Espace de travail sur un autre ordinateur.** Il n’échange pas encore avec l’équipe. Demandez un code pour le relier
([marche à suivre](#changer-dordinateur)).

**J’ai restauré une sauvegarde sur le même ordinateur.** Les échanges reprennent tout seuls. Si cet ordinateur est alors deux fois dans votre
liste, retirez la ligne qui ne porte pas « (celui-ci) ».

**Qui lance les automatismes d’un projet partagé ?** Un seul ordinateur suit les échéances et les heures fixes, et l’écran dit lequel. Il doit être ouvert.
**Vérifier depuis cet ordinateur** prend le relais ([chapitre 4](04-projets-vues.md)).

**Qui change les jours de travail de l’équipe ?** Un administrateur. Chacun note ses propres jours ([chapitre 13](13-jours-de-travail.md)).

**La Fiche projet a deux boutons de partage.** « Partager avec l’équipe… », dans la carte **Partage avec l’équipe**, ouvre le projet à
l’équipe. « Partager ce projet… », dans la carte **Dossier du projet**, met un mot de passe sur la copie du projet ([chapitre 8](08-documents-modeles.md)).
