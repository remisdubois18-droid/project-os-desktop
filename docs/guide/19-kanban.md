# 19. Kanban

[Retour au sommaire](README.md)

Le Kanban montre les tâches d’un projet sous forme de cartes, rangées en colonnes. Vous voyez d’un coup d’œil ce qui reste
à faire, ce qui avance et ce qui est terminé. Pour faire avancer une tâche, glissez sa carte dans la colonne suivante.

## Ouvrir le Kanban

1. Ouvrez votre projet.
2. Dans le menu du projet, ouvrez le volet **Tâches**, puis cliquez sur **Kanban**.

Selon la méthode du projet, la rubrique porte un autre nom, par exemple « Tableau des tâches ».
Certaines méthodes ont plusieurs Kanban.

Une seule ligne d’outils se trouve au-dessus des colonnes : **Filtrer**, **Couleurs…**, les initiales des responsables,
**Affichage** et **Menu du tableau**. Les initiales paraissent dès que deux personnes ont des cartes.
Avec un affichage très agrandi, ces deux derniers outils sont réunis sous **Outils**. **Exporter…** est en haut à droite.

Un autre Kanban, **Toutes les tâches**, réunit les cartes de tous vos projets actifs (voir le [chapitre 7](07-portefeuille.md)).

Vous venez d’un autre outil ? Reprenez vos cartes depuis un fichier (voir le [chapitre 10](10-import.md))
ou depuis Trello, Asana ou Jira (voir le [chapitre 12](12-connecteurs-assistants.md)).

### Les gestes de tous les jours

| Pour… | Faites ceci |
|---|---|
| Ajouter une carte | Cliquez sur **+ Ajouter une carte**, en bas de la colonne « À faire » |
| Ouvrir une carte | Cliquez dessus |
| Faire avancer une carte | Glissez-la dans une autre colonne : son statut change |
| Changer l’ordre des cartes | Glissez la carte plus haut ou plus bas dans sa colonne |
| Annuler un déplacement | Appuyez sur **Ctrl + Z** |
| Changer le responsable | Cliquez sur le rond en bas à droite de la carte |
| Voir les autres gestes d’une carte | Passez la souris dessus et cliquez sur **…**, ou faites un clic droit |
| Voir les cartes d’une seule personne | Cliquez sur ses initiales, au-dessus des colonnes |
| Régler une colonne | Cliquez sur le bouton **…** en haut de la colonne |
| Régler le tableau | Cliquez sur **Menu du tableau** |

![Le Kanban d’un projet : huit cartes dans trois colonnes](images/img-kanban.webp)

## Déplacer et ajouter des cartes

### Déplacer une carte

Glissez la carte et lâchez-la à l’endroit voulu. Un trait bleu montre où elle ira.

- **Dans la même colonne**, elle change seulement de place.
- **Dans une autre colonne**, elle change aussi de statut (voir « Le statut suit la colonne »).
- Le tableau défile seul quand vous approchez la carte d’un bord.

**À savoir :** l’ordre des cartes est gardé quand vous fermez l’application. L’arbre et le Gantt ont leur propre ordre,
commun aux deux. La liste, le planning et le calendrier gardent leur propre tri.

### Annuler un déplacement

Quand une carte change de colonne, un message en bas à droite le dit, par exemple « A-1 → En cours ».

1. Cliquez sur **Annuler** dans ce message. Il reste affiché une dizaine de secondes.
2. Le message est parti, ou la carte a seulement changé de place ? Appuyez sur **Ctrl + Z**.

La carte retrouve sa colonne, sa place et son statut. Si le déplacement avait changé son responsable ou une étiquette, elle les
retrouve aussi. Chaque nouvel appui sur **Ctrl + Z** remonte d’un déplacement, dix au plus.

**À savoir :**

- **Ctrl + Z** annule seulement les déplacements et les tris, sur le tableau ouvert. Ils sont oubliés quand vous quittez ce tableau.
- Un changement de statut s’annule dans les dix minutes, par la personne qui l’a fait.
- Si la carte a changé entre-temps, rien n’est annulé et l’écran le dit.
- Ce qu’une règle automatique a fait ensuite n’est pas annulé.
- Le statut d’un document ou d’une réunion ne s’annule pas ainsi : changez-le dans la fiche.

### Au clavier

Appuyez sur **Tab** jusqu’à une carte, puis utilisez ces touches :

| Touches | Effet |
|---|---|
| **Flèches** | Passer d’une carte à l’autre |
| **Entrée** | Ouvrir la fiche |
| **Alt + ↑** ou **Alt + ↓** | Monter ou descendre la carte d’une place |
| **Alt + ←** ou **Alt + →** | Mettre la carte en bas de la colonne ouverte voisine |
| **e**, **d**, **l** | Modifier la carte, la déplacer, ouvrir ses étiquettes |

Les aides vocales lisent le résultat de chaque déplacement.

### Ajouter une carte

1. En bas de la colonne, cliquez sur **+ Ajouter une carte**.
2. Tapez le titre, puis **Entrée**. La carte se place en bas de la colonne.
3. Tapez le titre suivant, ou appuyez sur **Échap** pour finir.

Si le tableau accepte plusieurs types de cartes, choisissez d’abord le type. Pour créer plusieurs cartes d’un coup, collez une liste
(voir « Coller plusieurs lignes », plus bas).

Pour remplir tous les champs, cliquez sur **Fiche complète…**. Elle s’ouvre seule quand d’autres informations sont obligatoires.
Pour placer la carte en tête, choisissez **Ajouter une carte en haut** dans le menu de la colonne.

**À savoir :** une carte commence toujours au statut de départ. Quand le statut suit la colonne, le bouton existe donc
dans la colonne de ce statut et dans les colonnes que vous avez ajoutées.

### Coller plusieurs lignes

Collez une liste : chaque ligne devient une carte.

1. En bas de la colonne, cliquez sur **+ Ajouter une carte**.
2. Si le tableau a plusieurs types de carte, choisissez le type.
3. Collez votre texte dans le champ **Titre de la carte**. Un aperçu montre les dix premiers titres et compte les autres.
4. Cliquez sur **Créer**. **Annuler** ferme l’aperçu sans rien créer.

Les cartes arrivent en bas de la colonne, dans l’ordre du texte. Un message dit combien ont été créées.

**À savoir :**

- Collez au plus 50 lignes, 500 signes par ligne et 20 000 signes en tout. Au-delà, rien n’est créé et une phrase dit quoi raccourcir.
- Les lignes vides sont ignorées. Une puce en début de ligne (`-`, `*`, `•` ou `–`) est retirée. Le reste est repris tel quel.
- **Arrêter** garde les cartes déjà créées et ne crée pas les suivantes.
- Si une carte est refusée, la création s’arrête là. Le message dit pourquoi, et les cartes déjà créées restent.
- L’aperçu prévient si la colonne va dépasser sa limite de cartes. Vous pouvez créer les cartes quand même.
- Si le filtre cache des cartes créées, le message le dit.
- Il n’y a pas d’annulation après coup. Pour retirer les cartes, prenez **Choisir des cartes** dans le menu du tableau, puis **Archiver**.

Dans trois cas, vous ne pouvez pas coller plusieurs lignes :

- avec **Ajouter une carte en haut** : collez plutôt en bas de la colonne ;
- dans un tableau rangé en lignes, par exemple par responsable : ajoutez les cartes une par une ;
- pour un type de carte qui a des champs obligatoires : cliquez sur **Fiche complète…** pour chaque carte.

## Le statut suit la colonne

Un nouveau projet a une colonne par statut prévu par sa méthode, par exemple « À faire », « En cours » et « Terminée ».
Glissez une carte dans l’une d’elles : la carte prend ce statut. L’avancement, le tableau de bord et les rappels suivent.
De même, une carte change de colonne quand vous changez son statut dans sa fiche.

Les règles de la méthode s’appliquent comme dans la fiche :

- Un passage peut demander un commentaire ou une information. Remplissez la fenêtre, puis cliquez sur **Confirmer**.
- Un passage peut être refusé. La carte reste à sa place et l’écran dit pourquoi.
- Si la méthode le permet, **Exception justifiée…** laisse passer la carte. Vous devez écrire un motif.

**À savoir :**

- Une colonne que vous ajoutez sert seulement à ranger. Une carte qui s’y trouve garde son statut : lisez-le dans sa fiche.
- Une colonne ajoutée ne suit aucun statut, même si elle en porte le nom. Renommer une colonne de statut ne change pas son lien.
- Un geste sur plusieurs cartes à la fois ne change pas leur statut.
  Envoyées vers la colonne d’un autre statut, elles restent dans la leur.
- Un tri ou une règle automatique du tableau ne change jamais un statut. Un automatisme du projet peut le faire
  (voir le [chapitre 4](04-projets-vues.md)).
- Aucune carte déplacée ne change l’étape du projet ni ne le clôture.
- Les cartes sans statut ont une case « Terminé », décrite plus bas dans ce chapitre.

### Garder le statut à part

Vous pouvez préférer un tableau qui range les cartes sans toucher à leur statut.

1. Sous les colonnes, à côté de « Déplacer une carte change son statut », cliquez sur **Changer…**.
2. Choisissez **Non, le tableau reste un rangement**. La fenêtre montre les cartes qui changeraient de colonne.
3. Cliquez sur **Enregistrer**.

Le choix vaut pour tous les tableaux du projet. Le statut se change alors dans la fiche.
Un projet dupliqué repart avec le statut qui suit la colonne.

## Régler les colonnes

Ajoutez, renommez et déplacez les colonnes à votre idée. Les colonnes sont les mêmes pour toutes les personnes du projet.

| Pour… | Faites ceci |
|---|---|
| Ajouter une colonne au bout | Cliquez sur **+ Ajouter une colonne**, à droite du tableau |
| Ajouter une colonne à un endroit précis | Dans le menu d’une colonne, **Ajouter une colonne à gauche…** ou **à droite…** |
| Renommer | Cliquez sur le nom, tapez le nouveau, puis **Entrée** |
| Déplacer | Glissez le haut de la colonne, ou choisissez **Déplacer à gauche** ou **Déplacer à droite** |
| Déplacer au clavier | Sur le haut de la colonne, **Alt + Maj + ←** ou **Alt + Maj + →** |
| Ranger une colonne inutile | Dans son menu, **Archiver la colonne** |

Pour tout régler au même endroit, ouvrez **Menu du tableau**, puis **Colonnes…**.
Vous y trouvez **Renommer**, **Monter**, **Descendre** et **Archiver la colonne**.

Sous les colonnes, **Pourquoi ?** rappelle ce que fait un déplacement dans ce projet.

**À savoir :**

- Archiver ne supprime rien : vous pouvez restaurer la colonne et les cartes rangées dedans (voir « Archiver une colonne », plus bas).
- Un tableau compte 30 colonnes au plus, archivées comprises. Un nom compte 60 signes au plus.
- En équipe, régler les colonnes et les tableaux demande le droit de modifier **Projet et étapes** (voir le [chapitre 17](17-equipe.md)).

### Commencer un tableau vide

Un tableau sans colonne montre toutes ses cartes dans une colonne « Cartes ». C’est le cas d’un nouveau projet « Tableau libre », une méthode
sans statuts (voir « Un tableau avec dates et responsable », plus bas).
Choisissez l’un de ces départs :

- **Commencer avec les statuts de la méthode**, si les cartes ont dix statuts au plus. Ces colonnes servent seulement à ranger.
- **Commencer avec À faire, En cours, Fait**.
- **Ajouter une colonne**, pour partir de zéro.

### Choisir où arrivent les cartes nouvelles

Une carte peut naître hors du tableau : dans une fiche, un import ou une réunion. Elle rejoint alors la colonne de son statut.
Elle va dans la première colonne si aucune colonne ne suit son statut, ou si vous gardez le statut à part.

Pour en désigner une autre, ouvrez son menu et choisissez **Faire de cette colonne celle des cartes nouvelles**.
Cette colonne ne s’archive pas. Si vous placez une autre colonne en tête, celle des cartes nouvelles reste la même.

### Replier une colonne

Repliez une colonne pour gagner de la place. Elle devient une bande étroite avec son nom et son nombre de cartes.

- **Replier** : dans le menu de la colonne, choisissez **Replier la colonne**.
- **Déplier** : cliquez sur la bande.
- **Tout d’un coup** : dans le **Menu du tableau**, choisissez **Tout replier sauf la première** ou **Tout déplier**.

**À savoir :** le repli ne vaut que pour vous et s’oublie quand vous quittez le tableau. Il ne change aucun nombre.
Vous ne pouvez pas glisser de carte dans une colonne repliée, et une colonne au moins reste ouverte.

### Trier une colonne

1. Dans le menu de la colonne, choisissez **Trier…**.
2. Choisissez l’ordre : par titre, par échéance, ou par date de création, la plus récente ou la plus ancienne d’abord.
3. Cliquez sur **Trier**. Le message qui s’affiche propose **Annuler**.

**À savoir :**

- Le tri range vraiment les cartes, même celles que le filtre cache. Vous pouvez ensuite en glisser une à la main.
- Les cartes sans échéance vont à la fin.
- **Annuler** ne remet en place que les cartes encore dans la colonne.
- Un tri porte sur 500 cartes au plus.

### Copier une colonne

1. Dans le menu de la colonne, choisissez **Copier la colonne…**.
2. Gardez le nom proposé, ou tapez le vôtre.
3. Choisissez **Seulement la colonne** ou **La colonne avec ses cartes**, puis cliquez sur **Copier**.

La copie se place juste à droite. Elle garde la limite, la couleur, la consigne et le minimum de cartes de la colonne.

**À savoir :**

- 25 cartes au plus sont copiées. Au-delà, copiez seulement la colonne.
- Si une carte est refusée, rien n’est créé.
- Les cartes copiées gardent leurs champs, leurs étiquettes et leurs listes, cases décochées. Elles repartent au statut de départ.
- Les commentaires, les pièces jointes et les cartes archivées ne sont pas copiés.
- La copie reste dans le même tableau et ne s’annule pas d’un geste.

### Limiter le nombre de cartes d’une colonne

Une limite vous aide à ne pas commencer trop de tâches à la fois. Elle prévient, mais n’empêche rien.

1. Dans le menu d’une colonne (bouton **…**), choisissez **Limite de cartes…**.
2. Tapez un nombre, de 1 à 999.
3. Cliquez sur **Enregistrer**. Pour revenir en arrière, cliquez sur **Retirer la limite**.

Le haut de la colonne écrit alors « 3 cartes sur 5 », puis « limite atteinte » ou « limite dépassée ».
Si la colonne est déjà pleine, une fenêtre demande avant d’ajouter une carte. Choisissez **Placer quand même** ou **Annuler**.

**À savoir :**

- La limite compte aussi les cartes cachées par le filtre. Elle ne compte ni les cartes cochées « Terminé », ni les cartes archivées.
- Rien n’est demandé quand la carte arrive depuis une fiche, un import ou une réunion. Le haut de la colonne montre le résultat.
- La limite reste en place si vous renommez, déplacez ou archivez la colonne.

### Avec la méthode « Kanban : flux continu »

- La **Limite de travail en cours (cartes)** de la fiche du projet est celle de la colonne **En cours**. Une limite écrite sur la colonne la remplace.
- Une carte garde le jour où elle commence, dans **Commencée le**, et celui où elle se termine, dans **Fin**. La **Durée de traversée (jours)** se calcule
  entre les deux. Corrigez ces dates dans la fiche si le travail a commencé ou fini un autre jour.
- Une carte rouverte perd sa **Fin** et garde son départ.

Un projet créé avant la version 2.7.0 de cette méthode prend ces règles quand vous le [passez à la nouvelle version](03-methodes-studio.md#passer-un-projet-à-une-nouvelle-version).

### Couleur, consigne et minimum d’une colonne

Dites en un coup d’œil à quoi sert une colonne. Dans son menu, choisissez **Couleur, consigne et minimum…**, puis réglez :

- **la couleur** : un trait en haut de la colonne ;
- **la consigne** : une phrase écrite sous le nom, par exemple « Deux cartes par personne », de 300 signes au plus ;
- **le nombre minimum de cartes** : en dessous, la colonne écrit « Il manque 2 cartes ».

Cliquez ensuite sur **Enregistrer**. Pour revenir en arrière, choisissez la couleur **Aucune** ou videz le champ.

**À savoir :** le minimum prévient, sans rien bloquer. Il ne dépasse pas la limite de la colonne.
Il ne compte pas les cartes cochées « Terminé ».

### Archiver une colonne

Archivez une colonne qui ne sert plus. Elle quitte le tableau avec les cartes que vous y avez rangées.

1. Cliquez sur **…** en haut de la colonne.
2. Choisissez **Archiver la colonne**.

Pour la remettre, ouvrez **Menu du tableau**, puis **Éléments archivés**, et cliquez sur **Restaurer**.
Elle revient à sa place, avec son nom, sa limite et ses cartes.

**À savoir :**

- Pour ranger aussi toutes les cartes affichées, choisissez d’abord **Archiver toutes les cartes de cette colonne**.
- Les cartes archivées avant la colonne restent archivées quand elle revient. Restaurez-les une par une.
- Si la colonne suivait un statut, les cartes de ce statut s’affichent dans une autre colonne. C’est souvent celle des cartes nouvelles.
- La colonne des cartes nouvelles ne s’archive pas. Donnez d’abord ce rôle à une autre (voir « Choisir où arrivent les cartes nouvelles », plus haut).
- La dernière colonne visible ne s’archive pas non plus.
- **Colonnes…**, dans le **Menu du tableau**, permet aussi d’archiver. Utilisez-le quand le tableau est rangé en lignes.
- En équipe, ce geste demande le droit **Suppression** sur **Projet et étapes** (voir le [chapitre 17](17-equipe.md)).

### Déplacer ou archiver toutes les cartes d’une colonne

Ces deux gestes vident une colonne d’un coup. Ils prennent aussi les cartes que le filtre cache.

Pour déplacer toutes les cartes :

1. Dans le menu **…** de la colonne, choisissez **Déplacer toutes les cartes…**.
2. Choisissez la **Colonne d’arrivée**. La fenêtre prévient si la colonne va dépasser sa limite.
3. Cliquez sur **Déplacer les 12 cartes**. Le bouton donne le nombre de cartes de votre colonne.

Les cartes se placent en bas de la colonne d’arrivée, dans le même ordre.

Pour archiver toutes les cartes :

1. Dans le menu **…** de la colonne, choisissez **Archiver toutes les cartes de cette colonne**.
2. Cliquez sur **Archiver les 12 cartes**. Le message qui s’affiche propose **Annuler**.

Plus tard, vous pourrez encore les restaurer une par une.

**À savoir :**

- Les cartes déplacées gardent leur statut. Envoyées vers la colonne d’un autre statut, elles s’affichent dans la colonne du leur.
- Pour changer leur statut d’un coup, cochez-les dans la Liste (voir le [chapitre 4](04-projets-vues.md)).
- Après le déplacement de toute une colonne, **Annuler** remet les cartes à leur place.
- Chaque geste porte sur 500 cartes au plus.

## Plusieurs tableaux dans un projet

Ajoutez un tableau pour suivre à part un sujet, une équipe ou une période. Chaque tableau a ses propres colonnes.

1. Ouvrez **Menu du tableau**, puis **Tableaux du projet…**.
2. Cliquez sur **Nouveau tableau** et donnez-lui un nom, de 40 signes au plus.
3. Sous **Cartes de ce tableau**, faites votre choix. Il est expliqué après ces étapes.
4. Si **Éléments à y ranger** s’affiche, choisissez le type de cartes du tableau, par exemple les actions.
5. Gardez cochée la case **Commencer avec une colonne par statut**, ou décochez-la pour partir sans colonne.
6. Cliquez sur **Créer le tableau**. Il apparaît dans le volet **Tâches**, sous le Kanban.

| Cartes de ce tableau | Ce qu’il montre |
|---|---|
| **Celles que j’y ajoute** | Les cartes créées dans ce tableau, et celles qui portent l’étiquette à son nom |
| **Celles d’une étiquette** | Les cartes qui portent une étiquette que vous avez déjà |
| **Toutes celles du projet** | Toutes les cartes du type choisi, rangées autrement |

Avec **Celles que j’y ajoute**, posez l’étiquette du tableau sur une carte existante pour l’y faire entrer.

Dans la même fenêtre, **Modifier** change le nom ou les cartes d’un tableau. **Retirer du menu** le cache sans rien supprimer,
et **Remettre** le fait revenir.

**À savoir :**

- Une carte présente dans deux tableaux est la même : son statut et son responsable changent partout.
- Un projet garde dix tableaux ajoutés au plus dans son menu.
- Changer le nom d’un tableau ne change pas celui de son étiquette.
- L’étiquette d’un tableau ne se supprime pas tant que ce tableau est dans le menu.

## Un tableau avec dates et responsable

Un tableau sert à suivre des cartes librement, sans étapes ni statuts. Chaque carte peut avoir un responsable, un début et une échéance.

### Créer un tableau

1. Ouvrez **Portefeuille**, puis **Projets**.
2. Cliquez sur **Autres façons de créer**, puis sur **Nouveau tableau**.
3. Remplissez **Nom du tableau**, puis cliquez sur **Créer le tableau**. La touche **Entrée** fait pareil.
4. Le tableau s’ouvre, vide. Cliquez sur **Commencer avec À faire, En cours, Fait**, ou ajoutez vos propres colonnes.

Ce tableau est un projet à part entière, qui suit la méthode « Tableau libre ». Vous le retrouvez dans **Projets**, avec les autres.

**À savoir :**

- Le nom est obligatoire. Il compte 200 signes au plus.
- Pour partir d’un tableau déjà fait, choisissez au même endroit **Créer à partir d’un modèle ou d’un tableau…**.
- Pour ajouter un tableau dans un projet que vous avez déjà, voir « Plusieurs tableaux dans un projet », plus haut.

### Donner des dates et un responsable à une carte

Cliquez sur la carte pour ouvrir sa fiche. Les trois champs sont facultatifs et s’enregistrent quand vous les quittez :

- **Responsable** : une personne de la liste. Si elle n’y est pas, choisissez **Ajouter une personne…**.
- **Début** et **Échéance** : des dates, sans heure.

**À savoir :**

- Une carte a un seul responsable.
- Un début placé après l’échéance est refusé, avec un message. Un tableau resté sur une ancienne version de la méthode l’accepte encore.

### Où voir ces dates

Dans le projet :

| Rubrique | Ce qu’elle montre |
|---|---|
| **Kanban** | L’échéance et les initiales du responsable. Pour voir aussi le début : **Affichage**, **Autres champs**, puis **Début** |
| **Liste** | Les colonnes **Responsable**, **Début** et **Échéance** |
| **Calendrier** | La carte, du début à l’échéance. Une carte sans échéance n’y figure pas |
| **Planning** | Une barre du début à l’échéance. Avec une seule date, elle tient sur un jour |
| **Dépendances** | Un conflit, si une carte commence avant la fin de celle qu’elle attend, ou si l’échéance de celle-ci est passée |
| **Tableau de bord** | L’encart **Cartes** : les dix premières cartes, rangées par date, avec leur responsable |

Dans **Portefeuille** :

| Rubrique | Ce qu’elle montre |
|---|---|
| **Toutes les tâches** | La carte, son échéance et son responsable, avec les tâches de vos autres projets |
| **Vue d’ensemble**, puis **Autres vues** et **Feuille de route** | La barre du projet, de la première à la dernière date de ses cartes |

Dans le Kanban, la Liste, le Calendrier et le Planning, **Filtrer** garde seulement certaines cartes. Choisissez par exemple une personne,
**En retard** ou **Cette semaine**.

### Quand l’échéance est passée

Dans le Kanban, la carte affiche **Échéance dépassée**. La mention disparaît dès que vous cochez **Terminé** sur la carte. Le filtre
**En retard** suit la même règle.

Cette mention est un repère pour vous, pas un retard du projet :

- Les retards et l’avancement du projet ne changent pas.
- **Mon travail**, la page **Projets** et la **Vue d’ensemble** n’annoncent aucun retard.
- L’agenda publié ne contient pas l’échéance de la carte (voir le [chapitre 12](12-connecteurs-assistants.md)).

Deux endroits vous signalent quand même la carte, tant qu’elle n’est pas terminée :

- **Toutes les tâches** écrit son retard, par exemple « 4 j de retard ».
- **Rappels** la montre dans un groupe à part, décrit juste après.

## La case « Terminé » d’une carte

Les cartes de certaines méthodes, comme « Tableau libre », n’ont pas de statut. Une case **Terminé** y montre ce qui est fait.

Cochez la case en haut de la carte, ou dans la colonne de droite de sa fiche. La carte reste à sa place.
Son titre est barré et la date s’affiche : « Terminée le 12/10/2026 ». Décochez la case si vous vous êtes trompé.

Une carte cochée change aussi ceci :

- Le haut de la colonne écrit « dont 2 terminées ». À côté du bouton **Filtrer**, vous lisez « 2 cartes terminées sur 5 ».
- Elle ne compte plus dans la limite de cartes de sa colonne.
- Elle n’affiche plus « Échéance dépassée ».
- Elle quitte les rappels « Cartes du tableau » (voir « Rappels des cartes du tableau », plus bas).
- Elle peut lancer une règle automatique, ou reporter une échéance qui se répète (voir plus bas).

Pour ne plus voir ces cartes, cliquez sur **Filtrer**, puis cochez **Masquer les cartes terminées**.
**Seulement les terminées** fait l’inverse.

**À savoir :**

- Une carte qui a un statut n’a pas cette case. Pour la terminer, changez son statut.
- La case ne change pas l’avancement du projet.
- La Liste, le Calendrier et le Planning ne montrent pas la case.
- L’historique, dans la fiche de la carte, dit qui a coché ou décoché la case, et quand.

## Les menus du tableau et des colonnes

Chaque menu montre seulement ce qui est possible à ce moment. Au clavier, ouvrez-le avec **Entrée** et fermez-le avec **Échap**.

| Dans **Menu du tableau** | Pour |
|---|---|
| **Colonnes…**, **Tableaux du projet…** | Régler les colonnes, ajouter un tableau |
| **Mesures du tableau…** | Voir les cartes terminées, leurs délais et celles qui n’avancent plus |
| **Étiquettes…** | Créer, renommer ou retirer les étiquettes du projet |
| **Choisir des cartes** | Agir sur plusieurs cartes à la fois |
| **Modèles de carte…** | Préparer des cartes toutes prêtes |
| **Boutons et cartes qui se répètent…** | Créer des boutons et des cartes qui se répètent |
| **Règles des cartes sans statut…** | Créer des règles « Quand… alors… » pour les cartes sans statut |
| **Éléments archivés** | Retrouver et restaurer une carte ou une colonne |
| **Copier le tableau…**, **Garder comme modèle de tableau…** | Réutiliser un projet fait avec la méthode « Tableau libre » |
| **Imprimer en colonnes…** | Obtenir le tableau en PDF |
| **Exporter le projet…** | Faire un fichier de tout le projet (voir le [chapitre 16](16-partage-de-projet.md)) |
| **Historique du projet** | Voir qui a changé quoi (voir le [chapitre 14](14-historique.md)) |
| **Clôturer le projet…** ou **Rouvrir le projet…** | Fermer ou rouvrir tout le projet (voir le [chapitre 5](05-phases-jalons.md)) |

Le menu d’une colonne reprend les gestes vus plus haut : ajouter en haut, renommer, déplacer, trier, copier, replier, archiver.
Il propose aussi :

| Dans le menu d’une colonne | Pour |
|---|---|
| **Ajouter une carte depuis un modèle…** | Partir d’une carte toute prête |
| **Limite de cartes…** | Fixer un nombre de cartes à ne pas dépasser |
| **Couleur, consigne et minimum…** | Distinguer la colonne et dire à quoi elle sert |
| **Déplacer toutes les cartes…** | Ranger toutes ses cartes dans une autre colonne |
| **Archiver toutes les cartes de cette colonne** | Ranger les cartes et garder la colonne |

La suite de ce chapitre décrit ces gestes un par un.

**À savoir :**

- Quand le tableau est rangé en lignes (voir plus bas), le menu d’une colonne est plus court. **Colonnes…** reste disponible.
- Un projet clôturé ou archivé se lit sans se modifier. Vous pouvez encore filtrer, replier et imprimer.

## Lire une carte

Une carte montre l’essentiel, sans ouvrir sa fiche. Vous y lisez, de haut en bas :

- un bandeau rouge si la tâche est bloquée, avec le nombre de jours ;
- les étiquettes, puis le titre ;
- la date. Une date dépassée devient jaune et dit « 3 j de retard ». Une carte sans statut porte la mention « Échéance dépassée » ;
- la priorité, sauf « Normale » et « Basse », qui ne s’affichent pas ;
- des icônes pour la description, les cases cochées (« 2/5 »), les commentaires et les pièces jointes ;
- en bas à droite, les initiales du responsable.

Trois gestes se font sur la carte elle-même :

- **Changer le responsable** : cliquez sur ses initiales, ou sur la silhouette si personne n’est choisi. Prenez une personne ou **Sans responsable**.
- **Cocher une case** : cliquez sur le nombre de cases. La liste s’ouvre sur la carte.
- **Ouvrir la fiche** : cliquez ailleurs sur la carte.

Pour montrer plus ou moins d’informations, lisez « Choisir ce que montrent les cartes », plus bas.

## Le menu d’une carte

Passez la souris sur la carte et cliquez sur le bouton **…**. Un clic droit sur la carte ouvre le même menu.

- **Modifier rapidement…** change le titre, le responsable, la priorité et l’échéance, sans ouvrir la fiche.
- **Déplacer vers…** met la carte en haut ou en bas de la colonne choisie.
- **Couverture…** met une couleur ou une image en haut de la carte.
- **Ouvrir**, **Étiquettes…**, **Copier la carte** et **Archiver** complètent la liste.

Les touches du clavier sont dans « Au clavier », plus haut. Pour agir sur plusieurs cartes, voir « Choisir plusieurs cartes », plus bas.

### Mettre une couverture

1. Dans le menu de la carte, choisissez **Couverture…**.
2. Choisissez une couleur, ou une image déjà jointe à la carte.
3. Cliquez sur **Enregistrer**.

**À savoir :** l’image est un fichier PNG, JPEG, GIF ou WebP de 5 Mo au plus. Ajoutez-la d’abord aux pièces jointes de la carte.
Si vous retirez cette pièce jointe, la carte perd son image. Une carte copiée ne reprend pas la couverture.

## Étiquettes

Une étiquette est une pastille de couleur avec un nom, par exemple « Urgent ». Elle sert à repérer et à filtrer des cartes.

1. Passez la souris sur la carte et cliquez sur l’étiquette dessinée. Au clavier, appuyez sur **l**.
2. Cochez une étiquette pour la poser, décochez-la pour l’enlever.
3. Il en manque une ? Sous **Nouvelle étiquette**, tapez un nom, choisissez une couleur, puis cliquez sur **Créer et poser sur A-3**.

Vous pouvez aussi poser une étiquette depuis la fiche de la carte : dans « Étiquettes », cliquez sur **Ajouter** ou **Modifier**.

Pour gérer toutes les étiquettes du projet, ouvrez **Menu du tableau**, puis **Étiquettes…** :

- **Créer l’étiquette** en prépare une, sans la poser sur une carte.
- **Modifier** change le nom ou la couleur.
- **Retirer l’étiquette…** l’enlève de toutes les cartes. L’écran dit d’abord combien de cartes la portent.

**À savoir :**

- Les étiquettes sont les mêmes pour tous les tableaux et toutes les personnes du projet.
- Elles se voient sur les cartes, dans la Liste et dans la fiche, mais pas dans le Planning ni dans le Calendrier.
- Un projet compte 30 étiquettes au plus, une carte 10 au plus. Un nom compte 40 signes au plus.
- Deux étiquettes ne peuvent pas porter le même nom, même avec d’autres majuscules ou accents.
- En équipe, modifier une étiquette demande le droit de modifier **Projet et étapes**. La retirer du projet demande le droit **Suppression**
  (voir le [chapitre 17](17-equipe.md)).

## Filtrer les cartes

Le filtre cache les cartes qui ne vous intéressent pas. Il ne change aucune donnée.

1. Au-dessus du tableau, cliquez sur **Filtrer**, ou appuyez sur **f**.
2. Cochez ce que vous voulez voir. Le tableau change aussitôt.
3. Pour tout revoir, cliquez sur **Effacer** au-dessus du tableau, ou appuyez sur **x**.

Pour voir les cartes d’une seule personne, cliquez sur ses initiales, à côté de **Filtrer**. Un second clic remet toutes les cartes.

| Critère | Ce que vous pouvez choisir |
|---|---|
| Mots | Des mots du titre, de la référence ou de la description, dans n’importe quel ordre |
| Étiquettes | Une ou plusieurs étiquettes, ou **Sans étiquette** |
| Personne | **À mon nom**, une ou plusieurs personnes, ou **Sans responsable** |
| Échéance | **Sans échéance**, **En retard**, **Aujourd’hui**, **Dans les 7 jours**, **Cette semaine**, **Ce mois-ci** |
| Cartes terminées | **Masquer les cartes terminées** ou **Seulement les terminées**, si les cartes ont une case « Terminé » |

Deux critères différents se cumulent : « Urgent » et « Nadia Leroy » montre les cartes urgentes de Nadia.
Deux choix d’un même critère s’ajoutent : « Urgent » et « Client » montre les cartes qui ont l’une ou l’autre étiquette.

Tant qu’un filtre est actif, l’écran le rappelle : « 4 cartes masquées par le filtre ». Le haut d’une colonne écrit « 2 sur 5 ».

![Un Kanban filtré : quatre cartes masquées, deux vues enregistrées au-dessus](images/img-kanban-filtre.webp)

**À savoir :**

- Le même filtre vaut pour le Kanban, la Liste, le Calendrier et le Planning du projet.
- Il s’oublie quand vous fermez l’application, changez de projet ou changez de compte. Pour le retrouver, enregistrez une
  vue : ici (voir plus bas), ou dans la Liste.
- **Dans les 7 jours** compte aujourd’hui et les six jours suivants. **Cette semaine** va du lundi au dimanche.
- **À mon nom** apparaît quand l’application connaît votre nom.
- À l’export, vous choisissez entre tout et seulement ce qui est affiché.
- La méthode peut limiter elle-même une vue. L’écran dit alors « Cette vue montre seulement : … ».
- **Tout montrer** enlève cette limite jusqu’à la fermeture de l’application. **Appliquer la condition de la vue** la remet.

### Filtrer sur les autres informations

Dans la fenêtre du filtre, **Ajouter une condition** porte sur n’importe quelle information : priorité, coût, date de début, étape…

1. Choisissez l’information, puis la comparaison, puis la valeur. Par exemple : « Priorité est Haute ».
2. Ajoutez une autre condition si besoin.
3. Dans **Garder ce qui remplit**, choisissez **toutes ces conditions** ou **au moins une de ces conditions**.

![Deux conditions, dont une seule suffit : le titre contient « page », ou la priorité est haute](images/img-conditions.webp)

**Ajouter un groupe de conditions** mêle les deux. Par exemple : priorité haute et sans responsable, ou bien coût de plus de 1 000 €.

- Une condition incomplète ne cache rien.
- Une information peut manquer dans une autre vue du projet. La condition n’y joue pas, et l’écran le dit.

### Déplacer une carte quand un filtre est actif

- Lâchée entre deux cartes, la carte se place juste après celle du dessus.
- Lâchée avant la première carte affichée, elle va en haut de la colonne.
- Lâchée après la dernière, elle va tout en bas de la colonne, après les cartes cachées.

Si le filtre cache la carte que vous venez de créer ou de modifier, l’écran le dit.

### Couper les touches du tableau

Les touches **f** et **x** peuvent gêner un lecteur d’écran ou une dictée vocale.
Dans la fenêtre du filtre, décochez **Touches f, x, e, d et l**. Ce réglage vaut pour ce poste.
Ces touches agissent quand vous êtes dans le tableau, jamais quand vous écrivez dans un champ.

## Ranger le tableau en lignes

Les lignes répondent à une question précise : qui fait quoi, ou qu’est-ce qui est urgent ?

1. Au-dessus du tableau, cliquez sur **Affichage**.
2. Dans **Lignes**, choisissez par exemple **Responsable**. Chaque personne a sa ligne.
3. Cliquez sur **Fermer**.

Vous pouvez ranger par responsable, priorité, échéance, étiquette, type ou étape.
Les champs de votre méthode servent aussi : listes de choix, personnes, oui ou non, éléments reliés.
Par exemple, un tableau rangé par sprint ou par lot a une ligne pour chacun.

![Un Kanban rangé par responsable : une ligne pour chaque personne](images/img-kanban-lignes.webp)

- **Refermer une ligne** : cliquez sur son nom.
- **Remplacer les colonnes** : dans **Colonnes**, choisissez par exemple l’échéance. Déplacer une carte change alors sa date, pas son statut.
- **Cacher les lignes ou les colonnes vides** : cochez **Cacher les groupes sans carte**.
- **Tout remettre** : cliquez sur **Revenir à l’affichage de départ**.

### Déplacer une carte d’une ligne à l’autre

Glissez la carte dans une autre ligne : elle en prend la valeur. Dans la ligne de Nadia Leroy, la carte est confiée à Nadia Leroy.
Au clavier, utilisez **Alt + Maj + ↑** ou **Alt + Maj + ↓**. Une carte ajoutée dans une ligne prend aussi sa valeur.

| Lignes par… | Ce que fait le déplacement |
|---|---|
| Échéance | « Aujourd’hui » et « Demain » donnent ce jour. « Cette semaine » et « Semaine prochaine » donnent en général le vendredi |
| Étiquette | L’étiquette de la nouvelle ligne remplace celle de la ligne quittée |
| Champ à plusieurs personnes | La nouvelle personne remplace celle de la ligne quittée. Les autres personnes restent |
| Champ qui relie un élément | La carte désigne l’élément de la nouvelle ligne. Si le champ en relie plusieurs, les autres restent |

**À savoir :**

- Une carte qui cite plusieurs personnes dans un même champ apparaît dans la ligne de chacune. Il en va de même pour ses étiquettes et ses éléments reliés.
- Un champ qui peut désigner plus de 30 éléments ne montre que les lignes qui ont une carte.
- « En retard », « Date passée » et « Plus tard » ne reçoivent pas de carte : changez plutôt la date dans la fiche.
- Une carte à plusieurs étiquettes ne va pas dans « Sans étiquette » : retirez-les d’abord avec **Étiquettes…**.
- Le type d’une carte ne se change pas en la déplaçant. Quand un déplacement est refusé, l’écran dit pourquoi.

### Choisir ce que montrent les cartes

Dans la fenêtre **Affichage**, sous « Sur les cartes », cochez ce que vous voulez lire. Le titre et le blocage restent toujours visibles.

- **Référence**, **Type** et **Jours dans le statut actuel** sont cachés au départ.
- **Autres champs** ajoute jusqu’à quatre champs de votre méthode.
- **Cartes serrées** fait tenir plus de cartes à l’écran.
- **Total en tête de colonne** additionne un champ chiffré, si votre méthode en a un.

### Enregistrer une vue

Enregistrez une vue pour la retrouver en un clic. Elle retient les lignes, les colonnes, le contenu des cartes et le filtre.

1. Réglez le tableau, puis cliquez sur **Affichage**.
2. Sous « Vues enregistrées », donnez un nom, par exemple « Retards par personne ».
3. Cliquez sur **Enregistrer la vue**. Le nom apparaît au-dessus du tableau : cliquez dessus pour retrouver cette vue.

Dans la même fenêtre, **Remplacer**, **Renommer** et **Supprimer** changent une vue enregistrée.
**À l’ouverture de l’application, afficher** choisit celle qui s’ouvre en premier.

**À savoir :**

- Les vues enregistrées, et celle qui s’ouvre en premier, sont les mêmes pour toutes les personnes du projet.
- L’affichage en cours ne vaut que sur votre poste.
- Un tableau garde 20 vues au plus. En équipe, en enregistrer une demande le droit de modifier **Projet et étapes**.
- Sur un projet clôturé, vous pouvez encore filtrer et changer l’affichage, mais pas l’enregistrer.

## Description d’une carte

La description explique ce qu’il y a à faire. Vous pouvez y mettre du gras, des listes et des liens.

1. Ouvrez la fiche de la carte et cliquez dans **Description**.
2. Écrivez votre texte. Une barre de boutons apparaît en dessous.
3. Sélectionnez un passage, puis cliquez sur un bouton de la barre. Un second clic enlève la mise en forme.

Le texte s’enregistre seul, après trois secondes de pause ou quand vous quittez le champ.
Sur le tableau, une icône signale les cartes qui ont une description.

| Pour obtenir | Bouton | Au clavier | Signes à taper |
|---|---|---|---|
| Du gras | **Gras** | **Ctrl + B** | `**gras**` |
| De l’italique | **Italique** | **Ctrl + I** | `*italique*` |
| Du souligné | **Souligné** | **Ctrl + U** | `++souligné++` |
| Un titre | **Titre** | | `## Titre` |
| Une liste à puces | **Liste à puces** | | `- une puce` |
| Une liste numérotée | **Liste numérotée** | | `1. un numéro` |
| Un lien | **Lien** | **Ctrl + K** | `[texte](https://adresse)` |

La dernière colonne sert seulement si vous préférez taper les signes vous-même (voir « Écrire avec les signes »).

**À savoir :**

- Un même passage a une seule mise en forme : gras, italique, souligné ou lien.
- Le souligné porte sur des mots entiers. Un titre ou une puce tient sur une ligne, et une liste n’a qu’un niveau.
- Un texte collé perd ses couleurs, ses images et ses tableaux. Les signes ci-dessus y sont reconnus.
- La touche **Tab** sort du texte. **Maj + Tab** mène à la barre, puis les flèches passent d’un bouton à l’autre.
- La recherche et le filtre lisent la description sans les signes. D’un lien, ils lisent le texte, pas l’adresse.
- Les signes restent visibles dans un export, dans un document produit et quand vous copiez ce texte ailleurs.
- Une description compte 100 000 signes au plus.

### Ajouter un lien

1. Sélectionnez le texte, puis cliquez sur **Lien**.
2. Dans **Adresse**, écrivez l’adresse complète, par exemple `https://exemple.fr`.
3. Cliquez sur **Poser le lien**.

Pour changer un lien, placez le curseur dessus et appuyez sur **Ctrl + K**. **Retirer le lien** l’enlève et garde le texte.
La même fenêtre permet aussi de l’ouvrir.

Avant d’ouvrir un lien, une fenêtre montre le nom du site et l’adresse complète. Lisez-la, puis cliquez sur **Ouvrir** ou **Ne pas ouvrir**.

**À savoir :**

- L’adresse d’un site commence par `https://` ou `http://`. Pour un courriel, écrivez `mailto:camille@exemple.fr`.
- Les autres adresses sont refusées et la fenêtre le dit.
- Une adresse tapée seule reste du texte : utilisez le bouton **Lien**.
- Pendant que vous écrivez, un clic sur un lien place le curseur. Il n’ouvre rien.

### Écrire avec les signes

Vous pouvez écrire les signes de mise en forme vous-même. C’est pratique avec un lecteur d’écran, ou pour coller un texte déjà préparé.

1. Dans la barre, cliquez sur **Modifier avec les signes de mise en forme**.
2. Écrivez le texte avec ses signes. **Voir la mise en forme** montre le résultat.
3. Cliquez de nouveau sur **Modifier avec les signes de mise en forme** pour revenir à l’affichage habituel.

Passer de l’un à l’autre ne change pas votre texte.

## Listes à cocher d’une carte

Une liste à cocher découpe une tâche en petites étapes. Une carte peut en porter plusieurs, par exemple
« Avant la réunion » et « Après la réunion ».

1. Ouvrez la fiche de l’action et allez à « Liste à cocher ».
2. Tapez une étape dans « Nouvelle case… », puis cliquez sur **Ajouter**.
3. Pour une deuxième liste, tapez son nom en bas, puis cliquez sur **Créer la liste**.

Cochez une case quand l’étape est faite : le nom de la personne qui l’a cochée s’affiche.
Vous pouvez aussi **Renommer**, monter, descendre ou **Retirer** une case ou une liste entière.

Si votre méthode prévoit des listes pour ce type de carte, cliquez sur **Ajouter les listes de la méthode**.
Dans ce cas, d’autres types que les actions peuvent aussi avoir des listes.

**À savoir :**

- Cocher toutes les cases ne termine pas la carte. Le nombre « 2/5 » est un simple repère.
- Une carte porte 20 listes et 200 cases au plus.
- Une case ne passe pas d’une liste à l’autre : retirez-la, puis recréez-la.
- Retirer une liste retire ses cases. L’écran dit d’abord combien, et leur texte reste dans le Journal.
- Copier une carte reprend ses listes. Les cases y sont décochées, sans responsable ni date.
- Un modèle de carte réunit toutes les cases dans une seule liste.

### Responsable et échéance d’une case

Confiez une étape à une personne, avec une date. Sous la case, dans la fiche :

- **Responsable** : choisissez une personne dans la liste, ou **Ajouter une personne…**. Votre choix s’enregistre aussitôt.
- **Pour le** : tapez une date. Elle s’enregistre quand vous quittez le champ.

Une case non cochée dont la date est passée affiche **En retard**. Le jour même, elle n’est pas encore en retard.
La carte du tableau écrit alors « 1 case en retard », et la carte apparaît dans **Rappels**, sous « Cartes du tableau ».

**À savoir :** le retard d’une case ne change pas les nombres du projet, comme son avancement ou ses retards.
Une carte cochée « Terminé » n’affiche plus ses cases en retard.

### Créer une carte depuis une case

Une étape devient trop grosse ? Faites-en une carte.

1. Dans la fiche, à côté de la case, cliquez sur **Créer une carte**.
2. Vérifiez dans la fenêtre le titre de la carte et, s’il y en a une, son échéance.
3. Cliquez sur **Créer la carte**.

La nouvelle carte est du même type que la carte d’origine et commence au statut de départ, par exemple « À faire ».
Si la carte d’origine est dans la même colonne, la nouvelle se range juste en dessous.

Elle reprend le texte de la case, son responsable et son échéance, rien d’autre.
La case reste en place, non cochée. Elle écrit « Carte créée : A-12 », avec un bouton **Ouvrir**.

**À savoir :**

- Si le type de la carte n’a pas de responsable ou pas de date, ces informations ne sont pas reprises. La fenêtre le dit.
- Une case ne donne qu’une seule carte, et ce geste ne s’annule pas.
- La nouvelle carte compte dans le projet comme toutes les autres. Si sa date est déjà passée, elle est en retard dès sa création.

## Commentaires d’une carte

Les commentaires gardent les échanges au même endroit que la tâche.

1. Ouvrez la fiche de la carte.
2. Écrivez dans « Votre commentaire ».
3. Cliquez sur **Publier**, ou appuyez sur **Ctrl + Entrée**.

Vous pouvez modifier ou supprimer vos propres commentaires, pas ceux des autres.

**À savoir :**

- Un commentaire est du texte simple, de 2 000 signes au plus. Une carte en garde 500 au plus, réponses comprises.
- Si l’application s’arrête pendant que vous écrivez, un bandeau vous le dit au retour. Ouvrez la fiche, puis **Reprendre ce commentaire**. Rien n’est
  publié sans vous.
- Un commentaire supprimé laisse une ligne « Commentaire supprimé par… ». Son texte reste dans le Journal et dans les sauvegardes déjà faites.
- Si vous fermez la fiche avant de publier, l’application vous demande **Continuer la saisie** ou **Quitter sans enregistrer**. Votre texte n’est perdu que dans le second cas.
- Si vous travaillez seul et réinstallez l’application, vos anciens commentaires se lisent mais ne se modifient plus.

### Répondre et marquer comme réglé

- **Répondre** range votre texte sous le commentaire. Une réponse à une réponse va au même endroit.
- **Réglé** replie le commentaire et ses réponses en une seule ligne. Un clic sur cette ligne montre tout, avec qui l’a réglé et quand.
- **Rouvrir** remet le commentaire comme avant. Pour répondre à un commentaire réglé, rouvrez-le d’abord.
- Une réponse que la personne n’avait pas lue en le réglant le rouvre toute seule. Rien ne reste caché.

**À savoir :**

- Toute personne qui peut commenter peut marquer comme réglé et rouvrir. Rien n’est supprimé.
- **« Ce commentaire a changé entre-temps » ?** Une réponse vient d’arriver. Lisez-la, puis recommencez si besoin.
- Le nombre affiché sur la carte compte tous les commentaires, avec les réponses et ceux qui sont réglés. Seuls les supprimés n’y sont pas.
- Si un commentaire est supprimé, ses réponses restent, sous la ligne « Commentaire supprimé par… ».

### Ouvrir une adresse écrite dans un commentaire

1. Écrivez l’adresse en entier, avec « https:// ».
2. Une fois le commentaire publié, cliquez dessus. L’application montre l’adresse réelle et demande avant d’ouvrir votre navigateur.

Le lien d’une fiche, pris avec **Copier le lien**, devient **Ouvrir la fiche** : elle s’ouvre dans l’application.

### Citer une personne

1. Dans le commentaire, tapez **@**. La liste des personnes s’ouvre.
2. Continuez à taper, ou descendez avec les flèches.
3. Appuyez sur **Entrée** pour écrire le nom, ou sur **Échap** pour fermer la liste.

Le nom apparaît en gras souligné. En équipe, la personne retrouve le commentaire dans **Rappels**, sous **Pour vous**
(voir le [chapitre 21](21-ma-journee-rappels.md)).

**À savoir :**

- Prenez le nom dans la liste : un nom mal écrit, ou porté par deux personnes, n’est pas reconnu.
- En équipe, l’écran prévient si la personne citée n’a pas accès au projet et ne recevra pas d’avis.

## Pièces jointes d’une carte

Joignez à la carte les fichiers utiles à la tâche.

1. Ouvrez la fiche de la carte.
2. Dans « Pièces jointes », cliquez sur **Ajouter un fichier…** et choisissez le fichier.
3. Pour le lire, cliquez sur **Ouvrir**. Il s’ouvre dans le programme habituel de votre poste.

L’application garde une copie : votre fichier d’origine n’est ni déplacé ni modifié.
**Retirer** enlève le fichier de la carte, après confirmation.

**À savoir :**

- Un fichier fait 128 Mo au plus. Une carte en garde 20 au plus.
- Une photo est jointe sans le lieu de la prise de vue, que les téléphones y écrivent. Un message vous le dit. Pour le garder, voyez
  [Photos jointes](02-espace-sauvegarde.md#photos-jointes).
- Les programmes, les scripts et les raccourcis sont refusés.
- Un document qui contient des macros demande une confirmation avant de s’ouvrir. Un type de fichier peu courant est montré dans son dossier.
- Si le fichier a été modifié sur votre poste depuis son ajout, la fiche le dit.
- Un fichier retiré va dans **Éléments supprimés**, sous le menu du projet, sur l’ordinateur où vous l’avez retiré. Vous l’y restaurez, ou l’effacez
  pour de bon. Les sauvegardes déjà faites en gardent une copie.
- Une réunion garde ses fichiers dans l’onglet **Tenue**. Un document garde ses versions dans la rubrique **Documents**.
- Les nombres de commentaires et de pièces jointes se voient sur la carte du tableau et dans sa fiche, pas dans les autres vues.

## Archiver une carte

Archiver range une carte hors du tableau, sans la supprimer. Vous pouvez la remettre quand vous voulez.

- **Sur la carte** : passez la souris dessus, puis cliquez sur l’icône en forme de boîte, en haut à droite.
- **Dans son menu** : cliquez sur **…**, ou faites un clic droit, puis choisissez **Archiver**.
- **Dans sa fiche** : cliquez sur **Archiver**, dans la colonne de droite. La fiche se ferme.

Depuis le tableau, le message « Carte archivée » propose **Annuler**.

| Ce qui se passe | **Archiver** | **Supprimer** |
|---|---|---|
| La carte quitte le tableau et les autres vues | Oui | Oui |
| Elle compte encore dans l’avancement, le tableau de bord et les rappels du projet | Oui | Non |
| Où la retrouver | **Menu du tableau**, puis **Éléments archivés** | **Éléments supprimés**, sous le menu du projet |

### Remettre une carte archivée

1. Ouvrez **Menu du tableau**, puis **Éléments archivés**. Le nombre d’éléments est écrit à côté.
2. Trouvez la carte. La liste donne sa colonne, la personne qui l’a archivée et la date.
3. Cliquez sur **Restaurer**.

La carte revient à sa place. Si sa colonne n’est plus là, l’écran dit où la carte est revenue.
Si la colonne dépasse alors sa limite, l’écran le signale sans bloquer.

Vous pouvez aussi passer par la recherche. Cochez **Chercher aussi dans les éléments archivés et les projets clôturés** et ouvrez la carte.
Puis cliquez sur **Restaurer** dans sa fiche.

**À savoir :**

- Une carte archivée garde son statut, ses étiquettes, ses commentaires et ses pièces jointes.
- Elle quitte aussi la Liste, le Calendrier, le Planning et **Toutes les tâches**.
- La Liste, le Calendrier et le Planning disent combien d’éléments archivés sont masqués.
- L’export d’une vue la contient, sauf si vous choisissez « seulement ce qui est affiché ».
- Les rappels « Cartes du tableau » s’arrêtent pour elle, puis reprennent quand vous la restaurez.
- En équipe, archiver ou restaurer une carte demande le droit **Suppression** (voir le [chapitre 17](17-equipe.md)).

## Copier une carte

Copiez une carte pour en refaire une semblable sans tout ressaisir.

- **Depuis le tableau** : cliquez sur **…** sur la carte, puis sur **Copier la carte**.
- **Depuis la fiche** : dans la colonne de droite, dépliez **Plus d’options**, puis cliquez sur **Copier l’élément**.

L’écran donne la référence de la copie, par exemple « Élément copié : A-14 ». Depuis la fiche, **Ouvrir la copie** l’affiche.

| La copie reprend | Elle ne reprend pas |
|---|---|
| Le titre et les champs saisis, dont le responsable et les dates | Les commentaires et les pièces jointes |
| Les étiquettes | La case « Terminé » et la couverture |
| Les listes à cocher, cases décochées | Le responsable et l’échéance de chaque case |

**À savoir :**

- La copie est indépendante. Vous pouvez la modifier sans toucher à la carte d’origine.
- Elle se place juste sous la carte d’origine.
- Si la carte a un statut, la copie repart au statut de départ. Cherchez-la alors dans la colonne de ce statut.
- Elle prend l’étape en cours du projet. Elle n’a ni lien ni élément parent.
- Une échéance déjà passée met la copie en retard. Changez-la dans la fiche.
- Si la colonne va dépasser sa limite, une fenêtre vous demande de confirmer.
- Une carte archivée se restaure avant d’être copiée.
- Dans la fiche, le bouton est grisé tant que votre saisie n’est pas enregistrée.

Pour une carte qui revient souvent, gardez plutôt un modèle (voir « Modèles de carte », plus bas).

## Choisir plusieurs cartes

Choisissez plusieurs cartes pour les déplacer, les étiqueter, les archiver ou les copier ensemble.

1. Ouvrez **Menu du tableau**, puis **Choisir des cartes**. Ou faites **Ctrl + clic** sur une première carte.
2. Cliquez sur chaque carte voulue, en dehors de son titre. Au clavier, cochez sa case avec **Espace**.
3. Au-dessus du tableau, cliquez sur une action. Les cartes sont ensuite décochées : vous pouvez en choisir d’autres.
4. Pour finir, cliquez sur **Terminer** ou appuyez sur **Échap**.

Pour prendre toutes les cartes affichées d’une colonne, ouvrez alors son menu, puis **Choisir toutes les cartes de cette colonne**.

| Action | Ce qu’elle fait | **Annuler** proposé |
|---|---|---|
| **Déplacer vers…** | Met les cartes en bas de la colonne choisie | Oui |
| **Étiqueter…** | Pose ou enlève une étiquette à la fois, sur toutes les cartes | Oui |
| **Archiver** | Range les cartes hors du tableau, sans demander de confirmation | Oui |
| **Copier** | Copie chaque carte, 25 au plus à la fois | Non |
| **Tout désélectionner** | Décoche toutes les cartes | Non |

**À savoir :**

- Le message qui propose **Annuler** reste affiché jusqu’à ce que vous le fermiez.
- Les cartes déplacées gardent leur statut, comme pour toute une colonne (voir plus haut).
- Une carte que le filtre cache n’est plus choisie. Le nombre de cartes choisies baisse.
- Une action s’applique à toutes les cartes choisies ou à aucune. Si une carte a déjà 10 étiquettes, aucune ne reçoit la nouvelle.
- Pendant ce temps, vous ne pouvez pas glisser les cartes. Un clic sur un titre ouvre toujours la fiche.
- Pour supprimer plusieurs cartes ou changer leur statut d’un coup, cochez-les dans la Liste (voir le [chapitre 4](04-projets-vues.md)).
- Dans un projet clôturé ou archivé, **Choisir des cartes** n’apparaît pas.

## Modèles de carte

Un modèle de carte sert à refaire vite une carte qui revient souvent.

| Le modèle garde | Il ne garde pas |
|---|---|
| Le titre et les champs saisis, dates comprises | Les champs calculés et la case « Terminé » |
| Les étiquettes, par leur nom | Les commentaires et les pièces jointes |
| Les cases à cocher, réunies dans une seule liste | Les titres des listes à cocher |

### Garder une carte comme modèle

1. Ouvrez la carte, puis dépliez **Plus d’options**.
2. Sous **Réutiliser cet élément**, cliquez sur **Garder comme modèle de carte**.
3. Gardez le nom proposé ou changez-le. Ce sera le titre des futures cartes.
4. Cliquez sur **Enregistrer**.

Ce modèle sert dans ce projet. Pour tous vos projets, sous-tâches comprises, cliquez plutôt sur **Garder pour tous les projets…**
([chapitre 8](08-documents-modeles.md#modèles-de-page-de-rapport-de-sondage-et-de-tâche)).

Le bouton est grisé tant qu’une saisie de la fiche n’est pas enregistrée. Une carte archivée se restaure d’abord.

### Créer une carte depuis un modèle

1. Ouvrez le menu de la colonne, puis **Ajouter une carte depuis un modèle…**.
2. Choisissez le modèle. Changez le titre si besoin.
3. Cliquez sur **Créer la carte**.

La carte arrive en bas de la colonne, avec ses cases décochées. Une carte à statuts commence au statut de départ.

**À savoir :**

- L’entrée du menu apparaît si un modèle convient à ce tableau, dans les colonnes où vous pouvez ajouter une carte.
- Les dates du modèle sont reprises. Une échéance déjà passée compte comme un retard : changez-la dans la fiche.
- Une étiquette renommée ou retirée depuis n’est pas posée. La fenêtre donne son nom.
- La fenêtre prévient si la colonne va dépasser sa limite de cartes, sans vous bloquer.

Un modèle sert aussi aux boutons et aux cartes qui se répètent, décrits plus bas.

### Ranger les modèles de carte

Ouvrez **Menu du tableau**, puis **Modèles de carte…**. **Archiver** retire un modèle de la liste.
**Restaurer**, sous **Modèles archivés**, le remet.

**À savoir :**

- Un modèle ne se modifie pas et ne se supprime pas. Gardez-en un nouveau, puis archivez l’ancien.
- Un modèle sert dans son projet seulement. Il part avec le fichier du projet et il est dans la sauvegarde.
- Un projet a 50 modèles en service au plus. Un modèle garde 200 cases et 10 étiquettes au plus.

## Copier un tableau

Repartez d’un tableau qui vous convient, sans le modifier. La copie est un nouveau projet, à vous seul.

1. Ouvrez **Menu du tableau**, puis **Copier le tableau…**.
2. Vérifiez le nom proposé, « Copie de … ». Il compte 200 signes au plus.
3. Choisissez ce que vous copiez, dans le tableau ci-dessous.
4. Cliquez sur **Copier**, puis sur **Ouvrir la copie**.

| Choix | Ce qui est repris |
|---|---|
| **Seulement la structure** | Les colonnes et leurs limites, les étiquettes, les modèles de carte et la description du projet |
| **Le tableau avec ses cartes** | La même chose, plus les cartes : titre, champs saisis, dates, étiquettes et listes à cocher |

Le second choix va jusqu’à 200 cartes. Les cases arrivent décochées.

La copie laisse toujours de côté :

- les colonnes et les cartes archivées ;
- la couleur, la consigne et le minimum d’une colonne ;
- les boutons, les règles, les répétitions et les vues enregistrées ;
- les commentaires, les pièces jointes, les couvertures et la case « Terminé » ;
- les membres, les documents, les réunions et le code du projet.

**À savoir :**

- Seul un projet « Tableau libre » se copie ainsi. Pour en créer un, voir « Un tableau avec dates et responsable », plus haut.
- Pour un projet qui suit une autre méthode, prenez **Dupliquer un projet…** (voir le [chapitre 4](04-projets-vues.md)).
- Un tableau ajouté avec **Tableaux du projet…** ne se copie pas.
- Un projet clôturé ou archivé se copie aussi.
- Les dates sont reprises. Une échéance déjà passée compte comme un retard dans le nouveau projet.
- **Arrêter** annule toute la copie : rien n’est créé. C’est pareil si une erreur survient.

## Modèles de tableau

Un modèle de tableau garde vos colonnes avec leurs limites, vos étiquettes et vos modèles de carte, prêts à resservir.

### Garder un tableau comme modèle

1. Dans un tableau libre, ouvrez **Menu du tableau**, puis **Garder comme modèle de tableau…**.
2. Donnez un nom, de 60 signes au plus.
3. Choisissez **Seulement la structure** ou **Avec jusqu’à 50 cartes d’exemple**. Au-delà de 50 cartes, le second choix est grisé.
4. Cliquez sur **Garder le modèle**.

Le tableau ne change pas.

### Créer un tableau depuis un modèle

1. Ouvrez **Portefeuille**, puis **Projets**. Dépliez **Autres façons de créer**.
2. Cliquez sur **Créer à partir d’un modèle ou d’un tableau…**.
3. Choisissez le point de départ dans une des trois listes ci-dessous. Le nom se remplit tout seul.
4. Changez ce nom si besoin, puis cliquez sur **Créer le tableau**.
5. Cliquez sur **Ouvrir la copie**.

| Liste | Ce que vous y trouvez |
|---|---|
| **Mes modèles** | Les modèles que vous avez gardés |
| **Modèles fournis** | « Suivi simple », « Idées à trier » et « Cinq jours » : trois jeux de colonnes simples |
| **Copier un tableau existant** | Vos tableaux libres, avec ou sans leurs cartes |

**À savoir :**

- **Garder comme mon modèle** ajoute un modèle fourni à vos modèles. Un modèle fourni ne se modifie pas.
- **Archiver** retire un modèle de la liste. **Restaurer**, sous **Archivés**, le remet. Un modèle ne se supprime pas.
- **Arrêter**, pendant la création, annule tout : rien n’est créé.
- Vos modèles restent sur cet ordinateur. Ils sont dans la sauvegarde de l’Espace de travail, pas dans le fichier d’un projet.

## Choisir la bonne automatisation

Plusieurs outils font un geste à votre place. Choisissez d’après ce que vous voulez :

| Vous voulez… | Prenez | Pour les cartes |
|---|---|---|
| Faire plusieurs gestes en un clic | Un bouton | Sans statut |
| Préparer la suivante quand une carte est terminée | **Échéance qui se répète** | Avec ou sans statut |
| Créer une carte à date fixe | **Cartes qui se répètent** | Avec ou sans statut |
| Réagir à un geste ou à une échéance | **Règles des cartes sans statut…** | Sans statut |
| Réagir à un changement de statut ou de champ | **Automatismes**, dans la **Fiche projet** (voir le [chapitre 4](04-projets-vues.md)) | Avec statut |

## Boutons de carte et de tableau

Un bouton fait en un clic plusieurs gestes que vous feriez à la main. Il n’agit que si vous cliquez sur **Appuyer**.

Les boutons servent aux cartes sans statut, comme celles d’un « Tableau libre ». Ils ne changent jamais une carte à statuts :
pour elle, utilisez les **Automatismes** du projet (voir le [chapitre 4](04-projets-vues.md)).

| | Bouton de carte | Bouton de tableau |
|---|---|---|
| Il agit sur | La carte ouverte | Les cartes d’une colonne, ses cartes terminées, ou une carte neuve faite d’un modèle |
| Vous le trouvez dans | La fiche de la carte : **Plus d’options**, puis **Boutons** | **Menu du tableau**, puis **Boutons et cartes qui se répètent…** |
| Quand vous appuyez | Il agit tout de suite. S’il archive, il montre d’abord un aperçu | Il montre toujours un aperçu |

### Créer un bouton

1. Ouvrez **Menu du tableau**, puis **Boutons et cartes qui se répètent…**.
2. Cliquez sur **Nouveau bouton de tableau** ou sur **Nouveau bouton de carte**. Le second est aussi dans la fiche d’une carte.
3. Donnez un nom, de 60 signes au plus.
4. Pour un bouton de tableau, réglez **Ce que vise le bouton** et la **Colonne**.
5. Choisissez un geste dans la liste, puis cliquez sur **Ajouter un geste**. Recommencez pour chaque geste.
6. Cliquez sur **Enregistrer**.

Les gestes se font dans l’ordre où vous les ajoutez. Pour changer un bouton plus tard, cliquez sur **Modifier** dans la même fenêtre.

| Geste | Ce que vous réglez |
|---|---|
| **Déplacer dans une colonne** | La colonne d’arrivée |
| **Cocher « Terminé » ou décocher** | L’un ou l’autre |
| **Poser ou retirer une étiquette** | **Poser** ou **Retirer**, et l’étiquette |
| **Mettre l’échéance à « dans N jours de travail »** | Le nombre de jours, de 0 à 365, ou **Retirer l’échéance** |
| **Mettre le responsable** | Vous, personne, ou une personne de la liste |
| **Archiver la carte** | Rien : la carte reste restaurable |
| **Ajouter un commentaire fixe** | Le texte, de 2 000 signes au plus |

Pour l’échéance, les jours se comptent à partir du lendemain de l’appui. Le nombre 0 donne la date du jour, même un jour non travaillé.
L’application compte les jours de travail du responsable de la carte, sinon ceux de l’équipe. L’écran dit lesquels.
Ces jours se règlent au [chapitre 13](13-jours-de-travail.md).

Le choix **Une carte neuve faite d’un modèle de carte** demande d’avoir un modèle de carte dans le projet.
Ce bouton ne peut ni déplacer ni archiver la carte qu’il crée.

### Appuyer sur un bouton

1. Cliquez sur **Appuyer**.
2. Si un aperçu s’ouvre, lisez les cartes qui vont changer et celles qui ne seront pas touchées, avec la raison.
3. Cliquez sur **Appliquer**, ou sur **Ne rien faire** pour renoncer.

**À savoir :**

- Un appui change 20 cartes au plus. L’aperçu compte celles qui restent pour un second appui.
- Un bouton de tableau vise toute la colonne, même les cartes que le filtre cache.
- Un geste impossible est sauté et les autres se font. C’est le cas d’une étiquette renommée ou d’une colonne archivée.
- Si les jours de travail ne peuvent pas être lus, l’échéance n’est pas posée. Un message le dit.

### Annuler un bouton

Juste après l’appui, cliquez sur **Annuler** dans le message.
Plus tard, ouvrez **Boutons et cartes qui se répètent…**. Sous **Exécutions récentes**, cliquez sur **Annuler cette exécution**.

- Ce que vous avez changé à la main depuis reste comme vous l’avez mis. Le message le dit.
- Une carte créée par le bouton est archivée, pas supprimée.
- Un commentaire ajouté par le bouton reste. Son auteur le retire à la main.

**Exécutions récentes** dit aussi comment chaque appui s’est passé :

- « faite en partie » : un geste a été refusé. Le message affiché après l’appui dit pourquoi.
- « interrompue » : le bouton n’a pas fini, par exemple si l’application s’est fermée. Vérifiez les cartes et complétez-les.

Si la ligne propose **Reprendre** et **Laisser**, le premier finit les gestes. Le second garde les cartes comme elles sont.

### Mettre un bouton en pause ou de côté

Ces réglages sont dans la fenêtre **Boutons et cartes qui se répètent**.

| Réglage | Effet |
|---|---|
| **Mettre en pause** | Le bouton reste dans la liste, mais **Appuyer** est grisé. **Reprendre le bouton** le remet en marche |
| **Mettre de côté** | Le bouton passe sous **Boutons mis de côté**. **Remettre en service** le ramène |

Pour arrêter d’un coup les répétitions, les règles et les Automatismes, voir « Tout mettre en pause », plus bas.

**À savoir :**

- Un tableau a 30 boutons en service au plus, et un bouton 10 gestes au plus. Un bouton ne se supprime pas.
- Dans un projet clôturé ou archivé, les boutons se lisent mais ne s’appuient pas.
- En équipe, régler un bouton demande le droit de modifier **Projet et étapes** (voir le [chapitre 17](17-equipe.md)).
- Si vous avez prêté le projet, l’application vous demande confirmation avant de le modifier (voir le [chapitre 16](16-partage-de-projet.md)).
- L’historique du projet note le bouton utilisé, puis chaque geste à votre nom, puis le « Bilan du bouton ».

## Échéance qui se répète

Une carte dont l’échéance revient se règle une seule fois : une réunion mensuelle, un rapport hebdomadaire.
Quand vous la terminez, la suivante est prête.

La suite dépend de la carte. Une carte sans statut a une case **Terminé**.
Une action à statuts passe, par exemple, de « À faire » à « Fait ».

Pour créer une carte à date fixe, même si la précédente n’est pas terminée, voir « Cartes qui se répètent », plus bas.

### Régler la répétition

1. Ouvrez la fiche de la carte et donnez-lui une échéance : la répétition part de cette date.
2. Trouvez le cadre **Échéance qui se répète**. Pour une carte sans statut, il se trouve sous **Plus d’options**.
3. Choisissez la cadence : **Tous les**, un nombre, puis une période.
4. Cochez **Répéter l’échéance**.

| Période | Ce que cela donne |
|---|---|
| **jours**, **semaines**, **mois**, **ans** | Le même écart à chaque fois. Pour les mois, le jour du mois est gardé |
| **jours de travail** | Les jours non travaillés ne comptent pas |
| **semaines, jours choisis** | Par exemple le lundi et le jeudi |
| **mois, un jour de la semaine** | Par exemple le 2e mardi, ou le dernier vendredi |

La fiche affiche tout de suite l’échéance suivante, sauf en jours de travail.

**À savoir :**

- Le cadre apparaît si le type de la carte est dans un Kanban. Une action à statuts doit aussi avoir au moins un statut terminé.
- Le calcul part de l’ancienne échéance, pas du jour où vous terminez la carte.
- Si vous avez plusieurs périodes de retard, l’échéance va à la première date qui n’est pas passée. Le message le dit.
- Un mois trop court ne décale rien : après le 31 janvier vient le 28 ou le 29 février, puis le 31 mars.
- Si la carte a une date de début, elle avance aussi. Elle garde le même écart avec l’échéance, en jours du calendrier.
- Une date qui tombe un jour non travaillé n’est pas déplacée. Pour une carte sans statut, le message vous prévient.

### Quand vous terminez une carte sans statut

Cochez **Terminé** sur la carte, dans le Kanban, ou dans sa fiche ouverte depuis le Kanban.

- La carte terminée est archivée telle quelle, avec ses commentaires et ses cases cochées.
- Une carte propre la remplace juste en dessous, avec l’échéance suivante. Elle garde le titre, les champs et les étiquettes.
- Ses cases sont décochées. Elle n’a ni commentaire ni pièce jointe.

Un message l’annonce : « Occurrence rangée telle quelle. Échéance avancée au 10/12/2026. »

**Annuler**, dans ce message, remet la carte terminée sur le tableau et archive la carte propre. La carte terminée reste cochée **Terminé**.

Pour relire les cartes passées :

1. Ouvrez la fiche de la carte propre.
2. Cliquez sur **Mois précédents**, ou sur **Occurrences précédentes** pour les autres périodes.
3. Cliquez sur **Lire** pour voir l’échéance, les commentaires et les cases.

Pour en reprendre une, restaurez-la depuis les cartes archivées du tableau.

**À savoir :**

- Si vous ouvrez la fiche depuis une autre vue, comme la Liste, cocher **Terminé** n’avance pas l’échéance.
- Si la carte propre n’a pas pu être copiée en entier, la carte terminée reste sur le tableau. Le message vous dit de la ranger.

### Quand vous terminez une action à statuts

Passez l’action à un statut terminé. Vous pouvez le faire dans sa fiche, dans la Liste, dans le Kanban,
dans [Ma journée](21-ma-journee-rappels.md) ou dans [Toutes les tâches](07-portefeuille.md). L’action suivante est créée.

| L’action suivante reprend | Elle ne reprend pas |
|---|---|
| Le titre, les informations et les étiquettes | Les commentaires |
| La liste à cocher, avec ses cases décochées | Les pièces jointes |
| L’élément parent | Les dépendances |
| La place dans le Kanban, juste sous l’action terminée | L’étape : elle prend l’étape courante du projet |

Elle commence au statut de départ, avec l’échéance suivante. Elle compte comme toute action du projet.
L’action terminée reste telle quelle et compte comme terminée.

Pour revenir en arrière, le bouton dépend de l’endroit où vous avez terminé l’action :

| Vous étiez dans | Cliquez sur | L’action terminée |
|---|---|---|
| La fiche | **Annuler**, dans le cadre **Échéance qui se répète** | Elle reste terminée |
| Le Kanban, la Liste, Ma journée ou Toutes les tâches | **Annuler**, dans le message | Elle reprend son statut d’avant |

Dans tous les cas, l’action suivante part à la corbeille du projet.

**À savoir :**

- L’annulation est refusée si vous avez déjà changé le titre, les informations ou le statut de l’action suivante.
- Si l’élément parent a été supprimé, l’action suivante est créée sans parent. Le message le dit.
- Une action terminée pendant une réunion, par une proposition acceptée ou par un import ne crée rien.
  Ouvrez sa fiche, puis cliquez sur **Créer l’action suivante**.

### Arrêter la répétition ou la changer

| Vous voulez | Dans le cadre « Échéance qui se répète » |
|---|---|
| Changer la cadence | Modifiez-la, puis cliquez sur **Enregistrer** |
| L’arrêter un moment | **Mettre cette répétition en pause**, puis **Reprendre cette répétition** |
| L’arrêter pour de bon | Décochez **Répéter l’échéance** |
| Passer des jours du calendrier aux jours de travail, ou l’inverse | **Changer la façon de compter…** |

La nouvelle façon de compter vaut à partir d’aujourd’hui. L’échéance de la carte ne bouge pas : seule la suivante est comptée autrement.

**À savoir :**

- La même échéance n’avance qu’une fois. Si vous annulez, elle peut avancer de nouveau.
- Rien n’avance si les automatismes du projet sont en pause, ou si le projet est clos, archivé ou prêté sans votre confirmation.
  Le message dit pourquoi.
- Les jours de travail sont ceux de la personne responsable de la carte, sinon ceux de l’équipe. Voir [Jours de travail](13-jours-de-travail.md).

## Cartes qui se répètent

Une carte qui se répète est créée toute seule quand sa date est venue : un point hebdomadaire, un rapport du mois.
Elle ne dépend pas d’une carte précédente à terminer.

### Préparer une carte qui se répète

Il faut d’abord un modèle. Ouvrez une carte, dépliez **Plus d’options**, puis cliquez sur **Garder comme modèle de carte**.

1. Ouvrez **Menu du tableau**, puis **Boutons et cartes qui se répètent…**.
2. Sous **Cartes qui se répètent**, cliquez sur **Nouvelle carte qui se répète**.
3. Choisissez le **Modèle de carte** et la **Colonne**.
4. Réglez **Tous les** : un nombre, puis jours, jours de travail, semaines, mois ou ans.
5. Donnez la première date dans **À partir du**.
6. Choisissez l’**Échéance de la carte créée** : aucune, le jour même, ou quelques jours de travail après.
7. Cliquez sur **Enregistrer**.

La carte créée reprend le titre, les champs, les étiquettes et les cases du modèle.

### Quand la carte est créée

La carte est créée quand vous affichez le Kanban pour la première fois après avoir lancé l’application.
Rien n’est créé tant que l’application est fermée.

Un bandeau annonce les cartes créées. **Annuler** les archive, et la même date ne revient pas.

Après une absence, une seule carte est créée, pour la date la plus récente. Le bandeau cite les autres dates.
Cliquez sur **Créer aussi les cartes manquées** pour les rattraper, dix au plus. Ce bouton n’est proposé qu’à cette ouverture.

### Modifier ou arrêter

Chaque ligne de la fenêtre **Boutons et cartes qui se répètent…** a ses boutons :

- **Modifier** change le modèle, la colonne, la cadence ou les dates.
- **Mettre en pause** et **Reprendre la répétition** l’arrêtent et la relancent.
- **Mettre de côté** la sort de la liste. **Remettre en service** la fait revenir.
- **Changer la façon de compter…** passe des jours du calendrier aux jours de travail, ou l’inverse.

Le changement de façon de compter ne s’annule pas.
Avant de confirmer, la fenêtre montre les prochaines dates, et les anciennes dates qui ne seront plus proposées.

**À savoir :**

- Une répétition créée ou reprise aujourd’hui peut attendre le prochain lancement de l’application pour donner sa carte.
- Dix cartes au plus sont créées à chaque ouverture. Les autres attendent la suivante.
- Un tableau accepte 30 cartes qui se répètent, sans compter celles mises de côté.
- La première date est gardée, même si c’est un jour non travaillé. Le bandeau vous prévient.
- En jours de travail, chaque date se compte depuis la dernière carte créée. Une demi-journée compte pour un jour.
- Une absence saisie après coup ne déplace aucune carte déjà créée.
- Rien n’est créé si les automatismes sont en pause, ou si le projet est prêté, clos ou archivé. Le bandeau dit pourquoi.
- Si les jours de travail de la personne ne peuvent pas être lus, la carte n’est pas créée. Le bandeau le dit.
- Si le modèle ou la colonne n’est plus disponible, le bandeau dit « Pas applicable ». Aucune carte n’est créée.

### Relire ou annuler une exécution

En bas de la fenêtre **Boutons et cartes qui se répètent…**, **Exécutions récentes** liste ce qui a été fait.
**Annuler cette exécution** revient en arrière, même après la fermeture du message.

Une ligne « interrompue » signale un arrêt en cours de route. Rien n’est refait tout seul : vérifiez la carte sur le tableau.

## Règles des cartes sans statut

Une règle automatique fait un petit geste à votre place. Par exemple : quand une carte arrive dans « Fait », la cocher **Terminé**.

Ces règles valent pour les cartes sans statut d’un Kanban.
Pour des actions à statuts, utilisez les **Automatismes** du projet, décrits au [chapitre 4](04-projets-vues.md).

### Créer une règle

1. Ouvrez **Menu du tableau**, puis **Règles des cartes sans statut…**.
2. Cliquez sur **Ajouter une règle**. Donnez-lui un nom si vous le souhaitez.
3. Réglez les trois parties ci-dessous.
4. Cliquez sur **Enregistrer**.

| Partie | Vos choix |
|---|---|
| **Quand…** | Une carte arrive dans une colonne, reçoit une étiquette ou est cochée « Terminé ». Son échéance approche, tombe aujourd’hui ou est dépassée |
| **Seulement si…** | Facultatif. Deux conditions au plus, sur la colonne, une étiquette, ou « n’est pas terminée » |
| **Alors…** | Une à trois actions : ranger la carte, poser ou enlever une étiquette, cocher ou décocher « Terminé », commenter, archiver |

Une règle ne change jamais l’échéance ni le responsable d’une carte.

### Ce qui déclenche une règle

Une règle agit sur votre ordinateur, au moment de votre geste, quand le Kanban est affiché.

| Déclenche une règle | Ne déclenche rien |
|---|---|
| Déplacer une carte, à la souris, au clavier ou par son menu | Déplacer ou étiqueter plusieurs cartes à la fois |
| Ajouter une carte par l’ajout rapide | Copier une carte ou coller des lignes |
| Poser une étiquette | Restaurer une carte, trier une colonne |
| Cocher **Terminé** | Un bouton, ou une autre règle |

### Règles sur l’échéance

Ces règles agissent une fois par jour, au premier affichage du Kanban. Elles agissent aussi si le jour change pendant qu’il est affiché.
Une règle créée plus tard dans la journée agit au prochain lancement de l’application, ou le lendemain.

Chaque règle agit une seule fois par carte et par échéance. Si l’échéance change, elle peut agir de nouveau.

- **Dans N jours de travail ou moins** : de 1 à 30 jours, aujourd’hui et le jour de l’échéance compris.
  Pour une échéance un lundi, « dans 3 jours » agit le jeudi d’avant.
- **Est aujourd’hui** : la règle manque une journée où vous n’affichez pas le Kanban.
- **Est dépassée** : la règle rattrape les cartes devenues en retard pendant votre absence.

Après une absence, « dans N jours » agit aussi à votre retour, même si l’échéance est passée.

Les jours de travail sont ceux de la personne responsable de la carte, sinon ceux de l’équipe. Une carte sans échéance est ignorée.

Ces règles n’agissent pas si les automatismes sont en pause, ou si le projet est prêté, clos ou archivé. Une phrase vous le dit.

### Suivre et arrêter les règles

Dans la fenêtre **Règles des cartes sans statut…**, chaque règle a son état et ses boutons :

- **Désactiver** l’arrête, **Activer** la relance.
- **Archiver** la range sous **Règles archivées**, **Remettre en service** la fait revenir.
- « À corriger » signale une colonne ou une étiquette disparue. La règle attend : cliquez sur **Modifier**.

**Règles sautées** dit pourquoi une règle n’a pas agi. Votre geste, lui, reste fait.
**Dernières exécutions** montre ce qui a été fait, et l’[historique](14-historique.md) en garde la trace.

**À savoir :**

- Une règle ne s’annule pas d’un clic. Remettez la carte à sa place à la main.
- Les règles agissent au plus 100 fois par heure dans un projet. Changez ce nombre, de 10 à 500, avec **Régler le plafond**.
- Au-delà du plafond, vos gestes continuent mais les règles s’arrêtent.
  Les cartes sautées ne sont pas reprises, sauf par une règle d’échéance.
- Un tableau accepte 30 règles, sans compter les règles archivées.
- Dans un [projet partagé](17-equipe.md), les règles et les cartes qui se répètent demandent le droit de modifier **Projet et étapes**.
  Pour les archiver, il faut le droit **Suppression** sur **Projet et étapes**.
- Copier un tableau ou un projet ne copie ni les règles ni les répétitions. Le fichier du projet et le prêt les gardent.
- Un projet emprunté compte avec les jours de travail portés par le prêt. Voir [Partage de projet](16-partage-de-projet.md).

### Tout mettre en pause

Dans la fenêtre **Règles des cartes sans statut…**, **Mettre les automatismes en pause** arrête d’un coup, pour tout le projet :

- les règles des cartes sans statut ;
- les cartes et les échéances qui se répètent ;
- les Automatismes du projet.

**Reprendre les automatismes** relance tout. Les règles sur l’échéance agissent aussitôt, si elles n’ont pas déjà agi ce jour-là.
Les cartes qui se répètent attendent le prochain lancement de l’application.

La fenêtre **Boutons et cartes qui se répètent…** a la même pause.
Les boutons de carte et de tableau restent utilisables pendant cette pause.

## Rappels des cartes du tableau

L’application vous signale les cartes en retard ou bientôt à échéance. Ces rappels sont à part de ceux du projet.

### Voir les cartes à regarder

Cliquez sur **Rappels**, dans la barre de gauche. Le panneau montre un groupe **Cartes du tableau**, sous les rappels du projet. Il
contient jusqu’à trois listes :

- **En retard** : les cartes dont l’échéance est passée.
- **Échéance proche** : les cartes à échéance aujourd’hui ou dans les jours qui viennent. Vous réglez combien de jours à l’avance.
- **Cases en retard** : les cartes dont une case à cocher a dépassé sa date. La ligne donne le nombre de cases et la date la plus ancienne.

Chaque ligne donne la référence, le titre et le projet de la carte, avec la date dépassée ou à venir. Un clic ouvre sa fiche.

Le bouton **Rappels** affiche alors un second nombre, par exemple « Cartes 2 ». Il additionne ces trois listes. Il ne s’ajoute jamais
au premier nombre, qui compte les rappels du projet.

### Quelles cartes sont signalées

Les listes **En retard** et **Échéance proche** contiennent les cartes sans statut qui ont une échéance. Ce sont les cartes des tableaux
« Tableau libre ». Une méthode faite dans le Studio peut aussi en avoir.

Ne sont jamais signalées :

- une carte cochée **Terminé** ;
- une carte archivée, ou rangée dans une colonne archivée ;
- une carte supprimée ;
- une carte d’un projet clôturé ou archivé.

Une tâche qui a un statut est rappelée avec le projet (voir le [chapitre 21](21-ma-journee-rappels.md)). Ici, vous ne verrez que ses
cases en retard.

### Régler ces rappels

Les deux réglages sont en bas du panneau **Rappels du jour**, dans le cadre **Cartes du tableau** :

- **Notification des cartes du tableau** : cochée au départ. Tant que vous n’y touchez pas, elle suit la case **Notification de bureau**.
- **Me prévenir** : **le jour même**, **1 jour avant**, **3 jours avant** (au départ) ou **7 jours avant**.

**À savoir :**

- Ces jours sont des jours de travail : ceux du responsable de la carte, sinon ceux de l’équipe (voir le
  [chapitre 13](13-jours-de-travail.md)).
- Si l’échéance tombe un jour non travaillé, la carte est signalée au plus tard le dernier jour de travail qui précède.
- Ces réglages valent pour cet ordinateur et pour tous vos tableaux.
- Ces rappels ne se reportent pas. Pour choisir la date et l’heure d’un rappel, cliquez sur **Me le rappeler** dans la fiche de la carte.

### La notification

La notification « Project OS · Cartes du tableau » donne seulement des nombres, par exemple « 2 cartes en retard, 1 carte à échéance
proche ». Elle ne montre jamais le titre d’une carte.

- Elle s’affiche une fois par jour et par Espace de travail, s’il y a quelque chose à signaler.
- Elle arrive quand vous ouvrez votre Espace de travail, ou au passage de minuit s’il reste ouvert.
- Elle ne compte pas les cases en retard.
- Elle est séparée de celle du projet : vous pouvez recevoir les deux le même jour.

**À savoir :** la notification peut arriver même fenêtre fermée. Pour cela, l’Espace de travail doit être ouvert, et non verrouillé.
Gardez aussi cochée, dans le même panneau, la case **Garder Project OS dans la zone de notification et le lancer à l’ouverture de session
Windows**. Si vous quittez l’application, rien ne s’affiche.

## Mesures du tableau

Les mesures montrent si le travail avance et où il s’arrête. Dans **Menu du tableau**, choisissez **Mesures du tableau…**.
Choisissez ensuite une période : 30, 90 ou 180 jours.

| Mesure | Ce qu’elle dit |
|---|---|
| **Cartes terminées** | Combien de cartes ont été terminées, au total puis par semaine |
| **De la création à la fin** | Le temps mis par une carte sur deux, puis par huit cartes sur dix |
| **Du début du travail à la fin** | Le même temps, sans l’attente avant de commencer |
| **Cartes qui n’avancent plus** | Dix cartes au plus, à faire ou en cours, au même statut depuis sept jours ou plus. Un clic ouvre la carte |
| **Cartes créées et terminées par mois** | Ce qui entre et ce qui sort, sur douze mois au plus, quelle que soit la période choisie |
| **Cartes à faire, en cours et terminées, au fil des jours** | La courbe du travail restant et du travail fait |
| **Temps moyen passé dans chaque statut** | Le statut où les cartes attendent le plus |

**À savoir :**

- Les mesures portent sur les cartes, jamais sur les personnes.
- Elles demandent des cartes à statuts. Sans statut, ce choix n’apparaît pas dans le menu.
- Une carte annulée ne compte pas comme terminée. Si une carte est rouverte, seule sa dernière fin compte.

## Imprimer un tableau en colonnes

Vous obtenez un fichier PDF, en A4 paysage, où chaque colonne du tableau est une colonne de la page.

1. Dans le Kanban, ouvrez **Menu du tableau**, puis **Imprimer en colonnes…**.
2. Lisez ce qui sera imprimé, par exemple « Seront imprimées : 12 cartes dans 4 colonnes. »
3. Cliquez sur **Choisir l’emplacement et imprimer**.
4. Choisissez le dossier et le nom du fichier. La fenêtre dit ensuite où est le PDF.

Chaque carte porte son numéro, son titre et son échéance. Au-delà de cinq colonnes, la suite s’imprime dessous, sous un titre comme
« Colonnes 6 à 10 ».

| Dans le tableau | Dans le PDF |
|---|---|
| Carte masquée par le filtre | Non imprimée. La fenêtre donne le nombre de cartes masquées |
| Carte archivée | Non imprimée |
| Carte terminée | Imprimée comme les autres |
| Colonne repliée | Imprimée |
| Cartes regroupées autrement avec **Affichage** | Imprimées dans les colonnes du tableau |

**À savoir :**

- Une impression contient au plus 30 colonnes, 500 cartes par colonne et 2 000 cartes en tout. S’il y a trop de cartes, filtrez le tableau.
- Enregistrez le PDF en dehors du dossier de votre Espace de travail. L’application refuse de l’écrire dedans.
- Un fichier du même nom n’est remplacé que si vous le confirmez.
- L’impression ne change rien au tableau. Elle marche aussi dans un projet clôturé ou archivé, mais pas dans une copie reçue.
