# 19. Kanban

[Retour au sommaire](README.md)

## Ordre des cartes et ajout rapide

**Placer une carte.** Dans le Kanban, glissez une carte et lâchez-la entre deux cartes, au-dessus de la première ou en
bas d’une colonne : un trait bleu terminé par deux carrés montre l’endroit. Lâchée dans sa propre colonne, la carte
change de place ; lâchée dans une autre, elle est **rangée dans cette colonne, à la place choisie, sans changer d’étape**.
Lâchée à sa place, elle ne bouge pas et rien n’est écrit. L’ordre est gardé quand vous fermez puis rouvrez l’application. Il est propre au Kanban : la
Liste, le Planning et le Calendrier gardent leur tri (par colonne choisie, par référence, par date). Une carte créée
arrive toujours **en bas**.

**Plusieurs tableaux.** « **Menu du tableau** », puis **Tableaux du projet…**, puis **Nouveau tableau**. Donnez-lui un nom et
choisissez ses cartes :

- **celles que j’y ajoute** : une étiquette au nom du tableau les réunit. Posez-la sur une carte existante pour l’y faire entrer ;
- **celles d’une étiquette** que vous avez déjà ;
- **toutes celles du projet**, rangées autrement.

Le tableau apparaît dans le menu, sous le Kanban, avec ses propres colonnes. Une carte présente dans deux tableaux est la même :
son statut et son responsable changent partout. **Retirer du menu** ne supprime rien, et **Remettre** le fait revenir. Un projet
garde dix tableaux ajoutés au plus.

**Annuler un déplacement.** Après chaque carte déplacée, un message propose **Annuler**. **Ctrl + Z** fait pareil, et remonte
jusqu’à dix déplacements du même tableau. La carte retrouve sa colonne, sa place, son statut et les valeurs changées par le
geste. Si la carte a changé entre-temps, rien n’est écrit et une phrase le dit. Un changement de statut ne s’annule que dans
les dix minutes, par la personne qui l’a fait. Pour un document ou une réunion, changez le statut depuis la fiche.

**Au clavier.** Placez-vous sur une carte avec Tab, puis **Alt + ↑** ou **Alt + ↓** pour la monter ou la descendre d’une
place, **Alt + ←** ou **Alt + →** pour la passer dans la colonne voisine, **en bas**. Le focus reste sur la carte ; une
phrase lue par les aides vocales dit le résultat (« A-2 est maintenant en position 2 sur 4 dans « En cours ». »), et
aussi quand la carte est déjà à la première ou à la dernière place. Entrée ouvre toujours la fiche. Deux touches très
rapprochées : la seconde est ignorée tant que la première n’est pas enregistrée.

**Ajouter une carte.** Au bas de chaque colonne, **+ Ajouter une carte** ouvre un champ « Titre de la carte » : tapez
le titre, Entrée crée la carte (en bas de la colonne) et le champ reste ouvert pour la suivante ; Échap le ferme.
« Fiche complète… » ouvre la fiche avec le titre déjà saisi. Un type de carte qui demande d’autres informations
obligatoires passe directement par la fiche complète. La carte est créée **à l’étape de départ de son type** (aucune
règle de la méthode n’est contournée), puis rangée dans la colonne où vous l’avez ajoutée.

**Le tableau ne refuse rien.** Ranger une carte ne passe par aucune règle de la méthode : ni passage à vérifier, ni
commentaire obligatoire, ni justification. Les règles de passage jouent quand vous **changez le statut** dans la fiche
(cadre « Statut ») : un passage que la méthode ne prévoit pas est refusé avec « Le passage de « … » à « … » n’est pas prévu par les statuts du type. » ; un passage bloqué par une condition garde ses explications (« Le champ
« Responsable » doit être renseigné. ») ; quand la méthode permet de passer outre, **Exception justifiée…** demande un motif,
tracée dans l’historique ; un passage qui demande un commentaire ouvre, dans le cadre « Statut », un champ « Commentaire pour « … » » à remplir puis à valider par **Confirmer**.

Un projet clôturé, archivé ou une copie reçue est en lecture seule (aucune carte glissable, aucun ajout).

## Les colonnes du tableau sont à vous

Le tableau Kanban est un **outil de rangement, facultatif**. Sur tous les projets, quelle que soit leur méthode, vous
**créez, renommez, déplacez et archivez** les colonnes comme vous voulez, pour ce projet seulement et pour toutes les
personnes qui y travaillent. Sur un tableau dont les cartes ont des statuts, **les colonnes qui portent le nom d’un statut
suivent ce statut** (paragraphe suivant) ; une colonne que vous ajoutez ne fait que ranger : une carte déposée dans une colonne
libre ne change ni son statut, ni l’avancement du projet. Sous les colonnes, une ligne « Vos colonnes : à votre idée. » le
rappelle, avec un bouton **Pourquoi ?**. Le **Menu du tableau** est au-dessus, avec les autres outils (voir « Menus du tableau et de la colonne »).

**Le statut suit la colonne, sauf si le chef de projet choisit « Non ».** Dès la création du projet, déposer une carte
dans la colonne « Terminée » la passe au statut « Terminé » : l’avancement, le tableau de bord et les rappels suivent.
Aucune question n’est posée. Sous les colonnes, une ligne dit le mode (« Déplacer une carte change son statut ») ; **Changer…**
permet de choisir **Non, le tableau reste un rangement** pour tout le projet, et la fenêtre dit quelles cartes
reviendraient dans la colonne où elles sont rangées.

Avec **Oui**, les **colonnes de départ** (celles qui portent le nom d’un statut de la méthode, créées avec le projet ou à la
mise à jour) suivent ce statut : une carte s’y affiche dans la colonne de son statut, et la **déposer** (ou **Alt + ←/→**) dans
la colonne d’un autre statut **change son statut**, exactement comme le cadre **Statut** de la fiche — mêmes
conditions, commentaire demandé si la méthode l’exige, **Exception justifiée…** avec un motif quand la méthode la permet. Un
passage que la méthode ne prévoit pas, ou refusé, laisse la carte à sa place et dit pourquoi. Le statut changé se voit
partout : fiche, liste, tableau de bord (dont la répartition des cartes par colonne), Planning regroupé par colonne, chiffres du
point d’avancement, rappels, historique. Une **règle automatique** « carte arrivée dans une colonne » part de la même façon,
que le dépôt change le statut ou ne fasse que ranger. Changer le statut dans la fiche
déplace aussi la carte dans la colonne de son statut. Une **colonne que vous avez ajoutée** ne fait que ranger : une carte
qui y est rangée y reste, quel que soit son statut. **Alt + ↑/↓** ne fait que réordonner. Les **gestes groupés** (« Déplacer
toutes les cartes », « Choisir des cartes », tri, copie de carte ou de colonne, règles et automatisations, restauration) ne
changent **jamais** un statut : une carte qui garde son statut reste affichée dans la colonne de son statut. En « Oui », on
ne crée pas de carte dans la colonne d’un statut autre que le statut de départ (une carte naît au statut de départ). Une
colonne-statut archivée ne reçoit plus de cartes par statut ; une carte **rangée** dans une colonne que l’on archive est masquée
avec elle, même si elle s’affichait dans la colonne de son statut (restaurez la colonne pour la retrouver). Le Kanban ne décide jamais d’une étape ni d’un jalon du projet,
et la case « Terminé » des cartes sans statuts reste un simple repère. Le choix n’est pas recopié quand on duplique un projet
(la question est reposée) ; il est gardé quand le projet est clôturé puis rouvert.

**Limites du choix.** Aucune colonne ne suit un statut quand les colonnes ont été créées par **Commencer avec les
statuts de la méthode**, quand le tableau avait déjà ses propres colonnes avant que les colonnes deviennent libres, ou
pour un statut ajouté par une nouvelle version de la méthode : le « Pourquoi ? » le dit, et aucune question n’est
posée. Un Espace de travail mis à jour ne se rouvre plus avec une version plus ancienne, et une version plus ancienne refuse tout
fichier de projet fabriqué par cette version, que le projet porte ce choix ou non.

**Changer le statut d’une carte.** Ouvrez la carte (clic ou Entrée), puis le cadre **Statut** de la fiche : un bouton par statut
permis, les raisons d’un refus, **Exception justifiée…** quand la méthode le permet. En « Non » ou sans réponse, la carte garde sa colonne et sa place (en « Oui », elle rejoint la colonne de son nouveau statut) ; son statut
est écrit en texte sur la carte (« Statut « En cours » »), pour que la colonne ne soit pas prise pour le statut.

**Régler les colonnes.** L’entrée **Colonnes…** du **Menu du tableau** ouvre une fenêtre : **Renommer**, **Monter**, **Descendre** (boutons, sans
glisser) et **Archiver la colonne** ; **+ Ajouter une colonne** est au bout du tableau. Un nom compte 60 signes au plus, sans saut de ligne
ni caractère de contrôle ; deux colonnes peuvent porter le même nom (un lecteur d’écran dit alors « 2 sur 5 »). Un tableau
compte 30 colonnes au plus, **colonnes archivées comprises**. La colonne qui reçoit les cartes nouvelles créées hors du tableau
(fiche, import, réunion, connecteur, proposition) est, sans réglage, la **première colonne** ; vous pouvez en choisir une autre
(voir « Archiver une colonne… ») ; elle ne s’archive pas, quelle que soit l’étape de la carte. Une action née d’une réserve apparaît dans la colonne de son statut, ou dans la colonne des cartes nouvelles si le projet a choisi « Non ». **Il n’y a plus de « Retirer »** :
« Archiver la colonne » range la colonne **avec ses cartes**, sans rien perdre — son nom, sa place et sa limite de cartes
restent — et on peut toujours la **restaurer** ; aucune suppression définitive.

**Projet neuf.** Un projet dont les cartes ont des étapes naît avec **une colonne par étape**, aux noms de la méthode
(« À faire », « En cours », « Terminée »…) : ce ne sont que des colonnes, à vous dès le premier jour. Un tableau sans
colonne (par exemple un fichier du projet reçu d’une version plus ancienne) affiche une colonne « Cartes » et propose
**Commencer avec les statuts de la méthode** (si les cartes ont des statuts, 10 au plus), **Commencer avec À faire, En cours,
Fait** ou **Ajouter une colonne**.

**Projet déjà commencé.** À la mise à jour, chaque tableau à étapes a reçu **une colonne par étape, avec le nom et la place
que vous aviez réglés** ; une colonne que vous aviez **masquée est devenue visible** ; une colonne que vous aviez
**regroupée** n’a pas de colonne à elle : ses cartes sont dans la colonne qui l’accueillait, comme à l’écran avant la
mise à jour ; les limites de cartes ont suivi. **Aucune carte n’est perdue, aucune ne change d’étape**, la méthode n’est pas
touchée. **Masquer, Regrouper et Revenir aux colonnes de la méthode n’existent plus** : archivez ou déplacez la colonne. Les
anciens réglages restent enregistrés, sans effet. **Personne n’est prévenu à l’ouverture** : ce paragraphe est le seul
avertissement. **Avant la mise à jour, l’application fait une sauvegarde automatique** (fichier « avant-migration-… »
dans le dossier `files/backup/auto/` de l’Espace de travail, dont les 3 plus récentes sont gardées) ; pour revenir en arrière, restaurez-la (voir « Restaurer » dans le
chapitre sur l’Espace de travail et la sauvegarde). Un Espace de travail mis à jour ne se rouvre plus avec une version plus ancienne.

Un projet clôturé ou archivé est en lecture seule : aucun réglage, aucune carte déplaçable.

**Limites.** La colonne d’une carte ne se voit que sur le tableau (ni la Liste, ni le Planning, ni le Calendrier, ni
la fiche). Créer une colonne ou ranger une carte après un changement de méthode empêche d’**annuler** ce changement de
méthode d’un clic.

## Menus du tableau et de la colonne

Le tableau a deux menus, atteignables au clavier (Tab jusqu’au bouton, Entrée ou ↓ pour l’ouvrir, ↑ ↓ Début Fin pour
circuler, Échap pour fermer, le focus revient au bouton) et à la souris. **« Filtrer » et « Exporter » ne sont pas
dans ces menus** : ils restent dans la barre du tableau et celle de la vue.

- **Menu de la colonne** (bouton **Menu** dans l’en-tête de chaque colonne) : **Renommer la colonne** (vous pouvez aussi cliquer
  sur le nom : Entrée enregistre, Échap annule, quitter le champ enregistre si le nom est valide), **Ajouter une carte en haut**
  (même formulaire que l’ajout en bas : titre, type, fiche complète si un champ est obligatoire, confirmation si la colonne est
  à sa limite ; la carte est d’abord créée, puis mise en tête de la colonne — si la seconde étape échoue, elle reste en bas et
  l’écran le dit), **Trier…** (voir « Trier et copier une colonne »), **Ajouter une colonne à gauche…** et **à droite…**, **Déplacer à gauche** et **Déplacer à droite**, **Replier la colonne**
  (voir « Replier, insérer, déplacer et glisser une colonne »), **Copier la colonne…** (voir « Trier et copier une colonne »), **Limite de cartes…**, **Choisir toutes les cartes de cette colonne** (seulement quand le mode « Choisir des cartes » est ouvert),
  **Ajouter une carte depuis un modèle…** (voir « Coller des lignes, modèles de carte » ; seulement s'il existe un modèle de carte utilisable dans ce tableau),
  **Déplacer toutes les cartes…**, **Archiver toutes les cartes de cette colonne**, **Faire de
  cette colonne celle des cartes nouvelles** et **Archiver la colonne** (voir « Archiver une colonne, tout archiver, tout déplacer, la
  colonne des cartes nouvelles »). Une entrée n’est offerte que si elle a un sens : pas de « tout déplacer » ni de « tout archiver » dans
  une colonne vide, pas d’« Archiver la colonne » pour la colonne des cartes nouvelles ni pour la dernière colonne visible. La colonne
  provisoire « Cartes » n’a pas de menu.
- **Menu du tableau** (au-dessus des colonnes) : **Colonnes…**, **Tout replier sauf la première** et **Tout déplier** (voir « Replier, insérer, déplacer et glisser une colonne » ;
  ces deux entrées restent offertes même quand le projet est clos, archivé ou une copie reçue : elles n’écrivent rien), **Étiquettes…** (créer, renommer, recolorer et
  retirer les étiquettes du projet sans passer par une carte ; pour en poser une, ouvrez les étiquettes depuis une carte),
  **Choisir des cartes** (voir « Copier une carte, choisir plusieurs cartes » ; absent d’un projet clôturé ou archivé et d’une copie reçue), **Modèles de carte…** (voir « Coller des lignes, modèles de carte » ; absente d’un projet clôturé ou archivé
  et d’une copie reçue), **Automatisations…** (les boutons du tableau, voir « Boutons de carte et de tableau » ; offerte aussi en lecture seule, absente d’une copie reçue), **Règles automatiques…** (les règles « Quand… alors… », voir « Règles automatiques » ; la mention « (en pause) » s’ajoute quand les automatisations sont en pause ; offerte aussi en lecture seule, absente d’une copie reçue), **Éléments archivés (N)…** (le panneau des cartes archivées, voir « Archiver une carte » ; absent d’un projet clôturé ou archivé et d’une copie reçue), **Historique du projet** (ouvre la rubrique Historique), **Clôturer le projet…** ou **Rouvrir le projet…**.

**Clôturer et rouvrir depuis le tableau.** Ces deux entrées ouvrent **les mêmes fenêtres que la fiche du projet**, avec les
mêmes règles : le bilan de clôture est obligatoire, toutes les étapes doivent être passées, les prérequis de la méthode doivent
être remplis (sinon la fenêtre le dit et propose « Voir les contrôles »), et la réouverture demande un motif. Le libellé dit
« le projet » parce que clôturer ferme tout le projet, pas seulement le tableau. Déplacer, cocher ou ajouter une carte ne clôture
jamais rien, et aucun menu ne change l’étape, l’avancement, le tableau de bord ni les rappels. Un projet archivé n’offre ni l’une
ni l’autre, et l’écran le dit.

**Limites.** Il n’y a aucune entrée « bientôt » : une entrée absente n’existe pas, ou n’est pas permise dans ce projet
(clos, archivé, copie reçue). Le repli, l’insertion, le déplacement et le glisser des colonnes sont décrits dans la
section suivante, le tri et la copie d’une colonne dans « Trier et copier une colonne ». La **copie d’une carte** se fait
depuis sa fiche ou depuis « Choisir des cartes » (voir « Copier une carte, choisir plusieurs cartes »).

## Replier, insérer, déplacer et glisser une colonne

Quatre gestes sur les colonnes, sans rien changer à l’avancement du projet, au tableau de bord, aux rappels ni à la clôture : **le tableau
reste facultatif et ne fait jamais avancer le projet**.

**Replier une colonne.** **Replier la colonne** (menu de la colonne) la remplace par une **bande étroite** : un bouton qui écrit le nom de la colonne,
son nombre de cartes et l’état de sa limite en mots (« 3 cartes sur 5 », « limite atteinte »), jamais la couleur seule. Cliquer la bande, ou son
bouton **Déplier la colonne « … » (N cartes)**, la déplie. **Tout replier sauf la première** et **Tout déplier** sont dans le menu du tableau.
Ce qu’il faut savoir :

- **Replier n’est pas filtrer.** Aucun nombre ne change : ni le « 2 sur 5 » d’une colonne, ni la limite, ni le bandeau « N cartes masquées par le
  filtre » (il ne compte pas les cartes d’une colonne repliée), ni le nombre d’éléments du projet. Les cartes d’une colonne repliée existent, elles ne sont
  seulement pas dessinées. Une phrase le rappelle sous le tableau tant qu’une colonne est repliée : « Replier ne change rien aux nombres ni au projet. »
- **Rien n’est écrit, rien n’est partagé.** Le repli est gardé tant que vous restez sur ce tableau ; il est oublié dès que vous changez de projet ou de
  compte, ou que vous fermez l’application. Un collègue ne voit jamais vos colonnes repliées.
- **On ne replie pas la dernière colonne dépliée** : « Replier la colonne » disparaît du menu quand il n’en resterait aucune.
- Une colonne repliée **ne reçoit pas de carte** quand on en glisse une, et **Alt + flèches** d’une carte **saute** les colonnes repliées (la phrase annoncée le dit).
  Le repli est offert **même en lecture seule** (projet clos ou archivé, copie reçue).
- Les colonnes dépliées gardent leur largeur ; la bande est plus étroite qu’une colonne. Sans colonne repliée, la mise en page est exactement celle d’avant.

**Insérer une colonne.** **Ajouter une colonne à gauche…** ou **à droite…** (menu de la colonne) demande le nom, puis place la nouvelle colonne juste à côté de celle du menu,
et non plus seulement à la fin du tableau. Un tableau compte **30 colonnes au plus, archivées comprises**. Une colonne archivée garde sa place et compte dans le calcul : une colonne placée entre deux colonnes
visibles peut se retrouver d’un côté ou de l’autre d’une colonne archivée qui se trouve entre elles ; à la restauration, l’archivée réapparaît à sa place, à côté.

**Déplacer et glisser.** Une colonne se déplace de trois façons, toutes équivalentes : **glisser son en-tête** (le curseur devient une main ; un trait vertical montre
où elle ira), **Déplacer à gauche** / **Déplacer à droite** (menu de la colonne ; absents au bord du tableau),
ou **Alt + Maj + flèche gauche ou droite** quand l’en-tête a le focus (Tab y arrive ; la touche est ignorée dans un champ de saisie ou pendant un renommage ; Alt + flèches
seules restent aux cartes). Le focus reste sur l’en-tête déplacée et une phrase annonce sa place (« Colonne « En cours » : 2e sur 5 »). Les boutons **Monter** et **Descendre** de la
fenêtre « Colonnes… » calculent leur place de la même façon. Glisser une colonne n’est jamais lu comme le glisser d’une carte, et inversement.
**Ces gestes sont absents en lecture seule** : l’en-tête n’est pas une prise et aucune de ces entrées n’est proposée.

**La colonne des cartes nouvelles ne bouge pas sans que vous le sachiez.** Les cartes qui n’ont pas de colonne (créées
depuis une fiche, un import, une réunion) arrivent dans la **première colonne**, sauf si vous avez choisi une autre
colonne pour elles. Quand la première colonne **change** (vous en ajoutez une à sa gauche, vous glissez ou déplacez
une autre colonne en tête, ou vous déplacez la première ailleurs) et que vous n’avez encore rien choisi, l’application
**garde comme colonne des cartes nouvelles celle qui était première**, range ses cartes qui n’avaient pas de colonne,
et le dit en une phrase (« « À faire » reste la colonne des cartes nouvelles : aucune carte n’a changé de colonne. »).
Si vous aviez déjà choisi une colonne, rien n’est touché. Ce réglage s’écrit **avant** le déplacement, en plusieurs
écritures (deux appels au réglage, puis le déplacement) : si le déplacement échoue, la colonne gardée reste celle des
cartes nouvelles (un choix explicite, dit à l’écran) et aucune carte n’a bougé.

## Trier et copier une colonne

Deux gestes du menu de la colonne. Comme le reste du tableau, ils ne changent **ni l’étape d’une carte, ni l’avancement, ni le tableau de bord, ni les rappels, ni la clôture, ni un seul nombre du projet** :
le tableau reste facultatif et ne fait jamais avancer le projet.

**Trier…** ouvre une fenêtre à quatre choix : **Par titre**, **Par échéance** (la plus proche d’abord ; les cartes sans échéance restent à la fin), **Par date de création, la plus récente d’abord**
et **Par date de création, la plus ancienne d’abord**. À égalité, la carte dont le numéro de référence est le plus petit passe d’abord. L’échéance est la date « échéance » de la carte, sinon sa date ; le choix
est inactif, avec sa raison, quand aucune carte de la colonne n’en a. Les accents et les majuscules sont ignorés, et « Tâche 2 » vient avant « Tâche 10 ».

- **Trier range vraiment les cartes** : la colonne se met dans l’ordre choisi et y reste ; ce n’est pas un affichage. Vous pouvez ensuite **glisser une carte à la main** : elle reste où vous la mettez.
- **« Annuler »** est proposé juste après, dans un message (« Colonne « À faire » triée par titre. Annuler ») qui reste affiché jusqu’à ce que vous le fermiez ou changiez de projet, et qui s’atteint au clavier.
  Annuler rétablit **l’ordre relatif d’avant** pour les cartes qui sont encore dans la colonne ; les autres (archivées, supprimées ou déplacées depuis) **ne sont pas remises**, et la phrase le dit.
  Une carte qui n’avait pas de rang d’ordre en reçoit un à l’annulation : l’absence de rang ne se rétablit pas.
- **Le filtre est ignoré** : toutes les cartes de la colonne sont triées, même celles qu’il masque (la fenêtre le dit quand un filtre est actif). **Les cartes archivées ne sont pas déplacées.**
- Si la colonne est **déjà dans cet ordre**, rien n’est écrit et l’écran le dit.
- Le Journal du tableau garde une ligne qui ne cite jamais un titre ni un nombre de cartes (« Colonne « À faire » triée par titre »).
- Une colonne d’une seule carte n’a pas d’entrée « Trier… » ; on ne trie pas plus de 500 cartes à la fois. Une **colonne repliée** n’a pas de menu : dépliez-la d’abord.

**Copier la colonne…** demande le **nom** de la copie (« Copie de … » est proposé, 60 signes au plus) et offre deux choix :

- **Seulement la colonne** (proposé d’abord) : une colonne neuve se place **juste à droite** de l’originale, avec sa **limite de cartes**, sans aucune carte. Elle n’est ni archivée ni la colonne des cartes nouvelles.
- **La colonne avec ses cartes** : après la colonne, les cartes sont copiées **une par une**, dans l’ordre de la colonne, **exactement comme « Copier l’élément »** (voir « Copier une carte, choisir plusieurs cartes » : titre, champs saisis,
  étiquettes et cases décochées ; pas de commentaires, de pièces jointes ni de marque « Terminé »). Les mêmes bornes s’appliquent : **25 cartes au plus** (au-delà, le choix est inactif et la raison est dite). **Ce n’est pas tout ou rien** :
  si une copie échoue au milieu, les cartes déjà copiées restent et la phrase le dit ; **la copie des cartes ne s’annule pas d’un geste**. Les cartes archivées ne sont pas copiées, le filtre est ignoré.
- Une colonne archivée ne se copie pas (restaurez-la d’abord). Un tableau compte 30 colonnes au plus, archivées comprises : à 30, l’entrée n’est plus offerte. La copie demande le même droit que d’ajouter une colonne.
  Une colonne ne se copie pas vers un autre tableau ni un autre projet.
- Le Journal garde une ligne (« Colonne « À faire » copiée sous le nom « Copie de À faire » »), sans nombre de cartes ni titre.

## Étiquettes, filtres et limite de cartes

Trois aides du **tableau Kanban**, pensées pour une personne seule qui suit ses cartes : des étiquettes colorées, un filtre
pour ne voir qu’une partie des cartes, et une limite de cartes par colonne. Elles se règlent sans quitter le tableau.

**Lire une carte.** De haut en bas : un bandeau rouge si elle est bloquée, ses étiquettes, son titre, sa date (en jaune, le nombre
de jours de retard), puis des compteurs : cases cochées, commentaires, pièces jointes. À droite, les initiales du responsable :
un clic ouvre la liste des personnes et change le responsable, sans ouvrir la fiche. Un clic ailleurs sur la carte ouvre sa fiche.

**Voir les cartes d’une personne.** À côté de « Filtrer », les initiales montrent les personnes du projet. Un clic ne garde
que leurs cartes ; un second clic les remet toutes.

**Étiquettes.** Sur chaque carte, au survol ou au clavier, le bouton **Étiquettes** (une étiquette dessinée) ouvre la fenêtre « A-3 — Étiquettes » : on y **pose** ou on
**enlève** une étiquette du projet (case à cocher), on en **crée** une (un nom de 40 signes au plus, une couleur choisie parmi
huit : Bleu, Vert, Jaune, Orange, Rouge, Violet, Rose, Gris), on la **renomme**, on la **recolore**, on la **retire**. La
fenêtre dit sur combien de cartes une étiquette est posée avant de la retirer ; retirer une étiquette l’enlève de ces cartes
et ne modifie aucune carte. **Le nom est toujours écrit sur la pastille** : la couleur ne porte jamais le sens seule. Un projet
compte 30 étiquettes au plus, une carte 10 au plus ; deux étiquettes ne portent pas le même nom (majuscules et accents
ignorés). Les étiquettes sont **communes à tout le projet** (tous ses tableaux, toutes les personnes) et **ne se voient que
sur le tableau** : ni la Liste, ni le Planning, ni le Calendrier, ni la fiche de la carte ne les montrent.

**Filtrer.** Le bouton **Filtrer** ouvre « Filtrer les cartes » (« Filtrer les éléments » dans la Liste, le Calendrier et le
Planning). On y trouve :

- des **mots** (titre, référence ou description) : tous les mots écrits doivent se trouver dans la carte, dans n'importe quel
  ordre, sans tenir compte des majuscules ni des accents ; le texte est coupé à 200 signes et 20 mots, et ce que vous écrivez
  n'est jamais lu comme une expression de recherche ;
- des **étiquettes** (et « Sans étiquette ») et des **personnes** (et « Sans responsable ») ; « **Mes cartes** » ne garde que
  celles dont le responsable porte exactement votre nom (le nom de session de ce poste) ;
  la case n'est proposée que si ce nom est connu ;
- l'**échéance**, par plages : « Sans échéance », « En retard », « Aujourd’hui », « Dans les 7 jours » (aujourd'hui et les six jours
  suivants), « Cette semaine » (du lundi au dimanche) et « Ce mois-ci » (du premier au dernier jour du mois en cours) ;
- les cartes **terminées** : « Masquer les cartes terminées » ou « Seulement les terminées » (l'un exclut l'autre), proposés quand
  le tableau porte la case « Terminé » ; la Liste, le Calendrier et le Planning ne montrent pas cette case, et la fenêtre le dit.

Plusieurs critères se combinent par **ET** (« étiquette Urgent **et** personne Marie ») ; plusieurs cases d'un même
critère par **OU** (« Urgent **ou** Client », « Sans échéance **ou** Aujourd'hui »). **Le filtre ne change aucune de
vos données** : il cache seulement des cartes sur cet écran, il n'est ni écrit dans l'historique ni envoyé, et il
n'entre dans aucun nombre ni aucun rappel du projet. Tant qu'il est actif, un bandeau dit « 4 cartes masquées par le
filtre · Effacer » (« éléments » hors du Kanban), et l'en-tête d'une colonne écrit « 2 sur 5 » ; les colonnes vides
restent affichées.

**Un seul filtre pour les quatre vues.** Le Kanban, la Liste, le Calendrier et le Planning du projet partagent le même filtre :
ce que vous réglez dans l'un s'applique aux autres, et « En retard » y signifie la même chose. Il est **gardé en mémoire de
l'écran seulement, jamais sur le disque** : il survit à l'ouverture d'une fiche, au changement de vue et de tableau tant que
l'application reste ouverte et que vous restez dans ce projet, sous le même compte. Il est **oublié** à la fermeture de
l'application, à l'ouverture d'un autre projet et au changement de compte. « Cette semaine » est la semaine civile, du lundi
au dimanche, quelle que soit l'étape de la carte ; ce n'est **pas** le « Cette semaine » des réunions (aujourd'hui et les six
jours suivants). **À l'export** (« Exporter… »), les **quatre vues** (Kanban, Liste, Calendrier, Planning) vous laissent choisir entre tout et seulement ce qui est affiché (voir « Exporter une vue »).

**Touches f et x.** Quand un contrôle de la vue (ou le cadre de la vue) a le focus, la touche **f** (ou **F**) ouvre la fenêtre
« Filtrer » et la touche **x** (ou **X**) efface le filtre ; l'écran annonce « Filtre effacé… » ou, sans filtre actif, « Aucun
filtre à effacer. ». La touche ne fait rien quand vous écrivez dans un champ, dans un menu, quand une fenêtre est ouverte, avec
Ctrl, Alt ou Cmd (Alt + flèches continuent de déplacer une carte), en répétition ou pendant une dictée. Elles se règlent avec
la case **Touches f et x** de la fenêtre « Filtrer » : cochée au départ, propre à ce poste, gardée à la relance ; **décochez-la si
vous utilisez un lecteur d'écran ou une dictée vocale**. Tant que ce réglage n'a pas pu être lu, les touches restent coupées et
la case n'est pas affichée.

**Déposer une carte quand le filtre en cache.** La carte prend sa place **parmi les cartes affichées** : lâchée entre deux
cartes affichées, elle se met **juste après la première** (avant les cartes cachées qui suivent) ; lâchée avant la première
carte affichée, elle passe en tête de la colonne ; après la dernière, **en bas de la colonne entière** ; dans une colonne dont
toutes les cartes sont cachées, en bas. Une carte lâchée à sa place visible ne bouge pas et rien n’est écrit. Alt + ↑ ou ↓
enjambent les cartes cachées ; les phrases lues comptent les cartes affichées. Si le filtre cache la carte que vous venez de
créer, ou celle dont vous venez de changer les étiquettes, l’écran le dit.

**Limite de cartes** (« limite de travail en cours » dans les outils Kanban). L’entrée **Limite de cartes…** du **Menu** de la
colonne ouvre une petite fenêtre : un nombre de 1 à 999, ou rien pour ne pas limiter. **Une limite n’empêche rien** : elle vous
prévient. L’en-tête de la colonne écrit « 3 cartes sur 5 », puis « 5 cartes sur 5 : limite atteinte », puis « 6 cartes sur 5 :
limite dépassée », avec un contour, et le tableau l’annonce quand un geste fait atteindre ou dépasser la limite. La limite
compte les cartes réelles de la colonne, **filtre ignoré** (« 2 affichées · 5 cartes sur 5 »). **Avant d’ajouter une carte à une
colonne déjà à sa limite** (glisser, Alt + ←/→, ajout rapide), une fenêtre demande « Placer quand même A-7 ici ? » : Annuler
n’écrit rien. Changer l’ordre dans la colonne et
en sortir une carte ne demandent rien. **Rien ne demande confirmation hors du tableau** : le bouton d’étape de la fiche, un
import, une réunion ; l’en-tête dit alors l’état après coup. Deux chemins de l’ajout rapide
échappent aussi à la confirmation : un type de carte à champ obligatoire (fiche complète) et une colonne autre que la première (la
carte est d’abord créée dans la colonne qui reçoit les cartes nouvelles, qui peut dépasser sa propre limite le temps du geste). La limite se règle par
colonne ; renommer ou déplacer une colonne ne la change pas ; **archiver une colonne garde sa limite** (elle ne compte plus rien tant que la colonne est
archivée, et revient avec elle). Les cartes archivées ne comptent pas dans la limite. Les cartes cochées
« Terminé » ne comptent pas dans la limite. La limite est un réglage du **projet**, pas de la méthode : la méthode
« Kanban : flux continu » garde son champ « limite d’en-cours » tel quel, qui n’est pas lu.

Un projet clôturé ou archivé reste lisible (pastilles, limites) sans aucune commande ; une copie reçue n’a pas de vue
Kanban.

## Ranger le tableau en lignes et garder un affichage

Le bouton **Affichage**, au-dessus du tableau, change ce que vous voyez, jamais les cartes.

- **Lignes** : une ligne par responsable, priorité, échéance, étiquette, type, étape ou champ à choix de la méthode. Un clic
  sur le nom d’une ligne la referme.
- **Colonnes** : remplacer les colonnes du tableau par un autre regroupement, par exemple l’échéance.
- **Sur les cartes** : cochez ce que vous voulez lire. Le titre et le blocage restent toujours.

**Glisser une carte dans une autre ligne change sa valeur** : dans la ligne de Nadia, la carte est confiée à Nadia. Au
clavier, **Alt + Maj + flèche haut ou bas** fait la même chose. La ligne « En retard » n’accepte pas de carte : un retard se
constate, il ne se choisit pas.

**Garder un affichage.** Dans la même fenêtre, donnez-lui un nom et choisissez **Garder**. Il retient aussi le filtre en
cours, et paraît au-dessus du tableau. Vous pouvez en choisir un pour l’ouverture de l’application.

## Le menu d’une carte

Le bouton **…** de la carte, ou un **clic droit**, donne les gestes courants :

- **Modifier rapidement…** : le titre, le responsable, la priorité et l’échéance ;
- **Déplacer vers…** : la colonne, en haut ou en bas ;
- **Couverture…** : une couleur, ou une image déjà jointe à la carte (5 Mo au plus) ;
- **Étiquettes…**, **Copier la carte** et **Archiver**.

Un clic sur le nombre de cases ouvre la liste sur la carte, et vous cochez sans ouvrir la fiche. **Ctrl + clic** choisit
plusieurs cartes. Au clavier, sur une carte : **e** modifie, **d** déplace, **l** ouvre les étiquettes.

## Couleur, consigne et minimum d’une colonne

Dans le **Menu** d’une colonne, **Couleur, consigne et minimum…** règle trois choses : un trait de couleur, une phrase écrite
sous le nom, et un nombre minimum de cartes. En dessous du minimum, la colonne le signale. Rien n’est bloqué.

## Mesures du tableau

Dans le **Menu du tableau**, **Mesures du tableau…** montre les cartes terminées sur 30, 90 ou 180 jours et le temps qu’elles
ont pris. La fenêtre cite aussi les cartes qui n’ont pas changé de statut depuis sept jours. Les mesures portent sur les
cartes, jamais sur les personnes. Elles demandent des cartes à statuts.

## Commentaires et pièces jointes d’une carte

Dans la fiche d’une carte, deux blocs gardent ce qu’il faut savoir : des **commentaires** et des **pièces jointes**. Sur la carte
du tableau, une icône et un nombre disent combien il y en a (rien quand il n’y en a pas).

**Commentaires.** Écrivez dans « Votre commentaire », puis **Publier** (ou Ctrl + Entrée). Un commentaire est du
**texte simple** de 2 000 signes au plus, 500 par carte : les retours à la ligne sont gardés, aucune mise en forme
n’est lue, et une adresse écrite n’est pas cliquable (l’application n’ouvre aucun site). **Seul l’auteur** modifie ou
supprime son commentaire (« Modifier », « Supprimer ») ; il n’y a pas de modération. Supprimer demande une confirmation sur place : le commentaire disparaît de la carte et
laisse la ligne « Commentaire supprimé par … le … ». **Le texte d’avant et celui d’après se lisent à la page Journal**
(« Texte avant », « Texte après »). **Ce que la suppression n’efface pas** : le texte reste dans le Journal et dans les sauvegardes et exports faits avant. Écrire un commentaire ne change pas la
carte : sa date de dernière modification et sa version restent celles d’avant, et un commentaire publié ne fait pas
échouer l’enregistrement de la fiche ouverte. **Limite de l’Espace de travail d’une personne seule** : l’auteur est le
profil de cette installation ; après une réinstallation, sur un nouveau PC ou avec une sauvegarde restaurée ailleurs,
vous ne pouvez plus modifier ni supprimer vos anciens commentaires (ils restent lisibles). Un commentaire tapé mais
pas publié est perdu quand on ferme la fiche. L’ordre du fil suit l’horloge de l’ordinateur de chaque auteur, pas
l’ordre d’arrivée.

**Pièces jointes.** **Ajouter un fichier…** copie le fichier choisi dans le dossier de l’Espace de travail (l’original n’est pas touché) :
**128 Mo au plus** par fichier, **20 fichiers au plus** par carte. **Ouvrir** lance le fichier dans le programme de votre poste ;
**Retirer** (avec confirmation sur place) l’enlève de la carte, avec une trace dans l’historique, mais **ne
supprime pas l’octet** : le contenu reste dans le stockage de l’Espace de travail, **sans nettoyage automatique**. Une personne seule qui
retire un fichier sensible doit donc savoir que son contenu reste dans le dossier de l’Espace de travail de ce poste. **Un programme n’est jamais ajouté ni ouvert** (fichiers .exe, .bat, scripts,
raccourcis…). Mais un fichier **à macros** (.docm, .xlsm, .pptm) joint à une carte **s’ouvre sans l’avertissement** que
l’application donne pour une version de document : « jamais un programme ouvert » ne dit pas « pièce inoffensive ». Une réunion et
un document n’ont pas de pièces jointes de carte : la réunion garde les siennes dans l’onglet « Tenue », le document ses versions
dans la rubrique « Documents ». Un fichier modifié sur votre poste depuis son ajout le dit. Il n’y a pas de « Voir » dans l’application pour une pièce de carte (prévu plus tard) : seulement « Ouvrir ».

**Ce que ces deux blocs ne font pas.** Les compteurs ne se voient **que sur le tableau** (ni la Liste, ni le Planning, ni le
Calendrier, ni l’export des vues) ; le texte des commentaires n’est pas dans la recherche du tableau ; pas de réponse à un
commentaire, pas de « @nom », pas de rappel ni de notification. Les deux fonctions s’ajoutent par une **mise à jour des données à sens unique** : un Espace de travail mis à jour ne se rouvre pas avec une version plus ancienne.

**Mentionner une personne.** Dans « Votre commentaire » (et en modifiant un commentaire), tapez **@** : une liste propose les
personnes de l’écran (votre nom, complété par la liste des personnes). Elle se
resserre à mesure que vous tapez ; **flèches haut et bas** pour choisir, **Entrée** (ou Tab) pour écrire le nom, **Échap** pour fermer
la liste sans fermer la fiche ; Ctrl + Entrée publie toujours. Le choix écrit **« @Nom » en clair** dans le texte : le commentaire
reste du texte simple, rien d’autre n’est gardé, la limite de 2 000 signes ne change pas. À l’affichage, une mention reconnue est
**en gras et soulignée** (ce n’est ni un lien ni une mise en forme). Une mention ne compte que si le nom suit « @ » **exactement**
(même casse, mêmes accents) ou si c’est une autre écriture confirmée de la personne dans la liste des personnes ; « @ » au milieu
d’une adresse (« lucie@exemple.fr ») n’est pas une mention ; un nom inconnu, ou porté par deux personnes, n’est pas reconnu : rien
n’est deviné. La personne mentionnée la retrouve dans **« Pour vous »**, dans le panneau du bouton « Rappels » (voir « Pour vous »
plus bas). **Limites** : la mention n’est pas gardée à part, elle est relue dans le texte avec les noms d’aujourd’hui : une personne renommée perd ses mentions passées. La liste ne s’ouvre que dans les écrans des projets (pas dans le Studio).

## Listes à cocher d'une carte

Une **action** (une carte qui suit un type d'action) peut porter **plusieurs listes à cocher** : par exemple « Avant la réunion » et « Après la réunion ». Dans la fiche, le bloc **Liste à cocher** montre chaque liste avec son titre, son compteur (« 2/5 ») et ses cases ; en bas, un champ « Nom de la nouvelle liste » et le bouton **Créer la liste** (100 signes au plus). Une carte porte **20 listes** au plus et **200 cases en tout**.

- **Une liste** se renomme (bouton **Renommer**, Entrée enregistre, Échap annule), se monte, se descend et se retire. **Retirer une liste retire aussi ses cases** : une confirmation dit combien. Leur texte reste lisible dans le Journal.
- **Une case** se coche, se renomme, se monte, se descend et se retire, **dans sa liste** : il n'y a pas de glisser d'une liste à l'autre (retirez la case, puis recréez-la dans l'autre liste).
- **Les cartes qui avaient déjà des cases** les retrouvent dans une liste nommée « Liste à cocher », que vous pouvez renommer ou retirer. Une première case ajoutée à une carte sans liste crée cette liste.
- **Le tableau.** La carte du tableau affiche une case cochée et **2/5** (toutes les listes additionnées) quand elle a au moins
  une case, rien sinon. C'est un **repère** : cocher toutes les cases **ne termine pas la carte** et ne change ni son
  étape, ni la marque « Terminé », ni le cockpit, le tableau de bord, le portefeuille ou les rappels (le Kanban ne fait
  jamais avancer le projet).
- **Copier une carte** reprend **les listes avec leur titre et leurs cases, décochées**, dans le même ordre. Un **modèle de carte**, lui, garde les cases **à la suite, dans une seule liste « Liste à cocher »** : les titres de listes ne sont pas gardés.
- Une carte supprimée garde ses listes en lecture seule ; restaurée, elle les retrouve.
- **Ce qui change dans le Journal.** Chaque geste (case ajoutée, cochée, renommée, déplacée, retirée ; liste ajoutée, renommée, déplacée, retirée) a son libellé. **Le résumé ne cite plus le texte de la case ni le titre de la liste** : il dit « Case cochée sur A-4 » ; le texte avant et après est dans le détail de l'événement. Les événements écrits avant cette version gardent leur ancienne phrase (rien n'est jamais purgé).
- **Mise à jour.** L'ajout des listes est une **migration à sens unique**. **Les fichiers de projet déjà déposés ou
  donnés** avant la mise à jour sont refusés et doivent être refaits. Une sauvegarde d'avant la mise à jour se restaure puis migre.

## Responsable et échéance d'une case

Sous chaque case de la fiche, deux champs facultatifs : **Responsable** (un nom, comme pour une carte : la liste des personnes de l'équipe est proposée, une saisie libre reste permise) et **Pour le** (une date, **sans heure**). Ils s'enregistrent **quand vous quittez le champ** : il n'y a pas de bouton par case, et une erreur (date qui n'existe pas, nom trop long) est dite en français sous la liste. Dans un champ de date, Tab passe d'un morceau de la date au suivant : quittez le champ pour enregistrer.

- **« En retard ».** Une case **non cochée** dont la date est passée affiche **En retard**, écrit en mots (jamais la couleur seule). Une case cochée garde sa date, sans « En retard ». Le jour même n'est pas en retard. Le calcul se fait sur votre poste avec la date du jour : le serveur ne connaît pas « aujourd'hui ».
- **Sur le tableau.** La carte affiche **« 1 case en retard »** (« 2 cases en retard »…) à côté de ce compte, sauf si la carte est marquée « Terminé ». C'est un repère : **les rappels du projet, le cockpit et le tableau de bord ne changent pas**. Les échéances des cases n'entrent **pas** (encore) dans le centre de rappels du Kanban ; elles pourront y entrer plus tard.
- **Journal.** « Responsable de case changé sur A-4 », « Échéance de case changée sur A-4 » : le résumé **ne cite ni le nom ni la date** ; l'ancienne et la nouvelle valeur sont dans le détail de l'événement.
- **Mise à jour.** Ces champs s'ajoutent par une **migration à sens unique** (comme les listes) : les fichiers de projet déjà déposés sont à refaire.

## Créer une carte depuis une case

Sur une case, le bouton **Créer une carte** ouvre une fenêtre qui dit : **le titre** de la carte (le texte de la case, tel quel), **la colonne** où elle sera rangée (juste sous la carte d'origine, dans son tableau), l'**échéance** et le **responsable** repris quand le type de carte a ces champs (sinon la fenêtre le dit), et que **les trois gestes se suivent l'un après l'autre : s'il en échoue un, les précédents restent faits** et la phrase le dit. Il n'y a pas d'« Annuler » après coup.

- **Ce qui est repris.** Le texte de la case (titre), son responsable et son échéance. **Rien d'autre** : ni étiquette, ni commentaire, ni autre case.
- **La case** n'est ni retirée ni cochée : elle affiche **« Carte créée : A-12 »** et un bouton **Ouvrir**. Elle ne peut
  pas être convertie deux fois. Si la carte créée est supprimée, la case dit seulement « Carte créée », sans référence ni bouton ; restaurée, la référence revient.
- **Les nombres du projet.** La carte créée compte **comme toute carte neuve** : +1 carte. Si l'échéance reprise est passée et que le type a une échéance de tâche, c'est **+1 retard au cockpit** (la fenêtre le dit avant de créer) ; pour une carte de tableau sans échéance de tâche, elle entre dans « Cartes du tableau » des rappels. Aucun autre nombre ne bouge.
- **Limites.** Pas de case retirée à la conversion (refusée ici pour ne rien perdre), pas de glisser de la case sur le tableau.

## Description d'une carte

Dans la fiche d'une carte, la description s'écrit **mise en forme, comme dans un traitement de texte** : le gras se voit en gras pendant que vous écrivez. Ce qui est enregistré reste un **texte simple, avec des marques lisibles partout** (fichier du projet, exports, documents) : l'éditeur n'est qu'une façon de l'écrire.

| Pour obtenir | Bouton de la barre | Au clavier | Ce qui est enregistré |
|---|---|---|---|
| du **gras** | Gras | Ctrl+B | `**gras**` |
| de l'*italique* | Italique | Ctrl+I | `*italique*` |
| du souligné | Souligné | Ctrl+U | `++souligné++` |
| un titre | Titre | — | `## Titre` (en début de ligne) |
| une liste à puces | Liste à puces | — | `- une puce` (une par ligne) |
| une liste numérotée | Liste numérotée | — | `1. un numéro` (un par ligne) |
| un lien | Lien | Ctrl+K | `[texte du lien](https://adresse)` |

- **La barre.** Tab y entre et en sort en une fois ; les flèches gauche et droite passent d'un bouton à l'autre ; un bouton enfoncé dit que la mise en forme est en place sous le curseur. **Tab ne décale jamais le texte** : il sort de la zone. Ctrl+Z annule.
- **Une seule mise en forme par passage.** Un mot est gras, ou italique, ou souligné, ou un lien : poser l'une retire les autres. Les listes n'ont qu'un niveau ; un titre et un élément de liste tiennent sur une ligne.
- **Le souligné porte sur des mots entiers.** Souligner une partie d'un mot (« union » dans « réunion »), ou un passage collé à une lettre, un chiffre ou un signe `+`, ne souligne rien : l'éditeur retire aussitôt le souligné, car il ne se relirait pas. Les espaces au bord d'un passage souligné restent hors du souligné. Un lien écrit juste après un point d'exclamation en est séparé par une espace : collé au `!`, le texte entre crochets suivi de son adresse entre parenthèses s'écrirait comme une image, qui reste du texte.
- **Rien n'est enregistré tant que vous n'avez rien changé.** Ouvrir puis fermer une fiche n'écrit rien. À votre première modification, le texte est remis au propre : plusieurs lignes vides n'en font qu'une, une ligne vide sépare un titre ou une liste du texte qui suit, une liste numérotée repart de 1, l'adresse d'un lien est écrite sous sa forme complète.

**Coller un texte.** Seul le **texte** est repris : couleurs, tailles, tableaux, images et liens de la page d'origine ne sont **jamais** gardés, non plus qu'un texte glissé dans la zone ou une correction proposée par le correcteur. Si le texte collé porte les marques ci-dessus (`**gras**`, `- puce`…), elles sont reconnues. **Copier** depuis la zone donne le texte avec ses marques.

**Liens.** Choisissez un texte, puis **Lien** (ou Ctrl+K) : une petite fenêtre demande le texte et l'adresse.

- **Adresses permises** : `https://…`, `http://…` et `mailto:nom@domaine.fr`. Toute autre adresse est refusée, et la fenêtre le dit : « Seules les adresses https://, http:// et mailto: sont permises. » Une adresse avec un identifiant devant le nom du site (`https://banque.fr@autre.fr`) est refusée aussi.
- **Une adresse écrite seule reste du texte** (`https://exemple.fr`) : aucun lien n'est créé tout seul. Une image écrite à la façon d'un lien précédé d'un `!` reste du texte.
- **Dans la zone de saisie, cliquer un lien n'ouvre rien** : le clic place le curseur. Ctrl+K sur un lien permet de le changer, de le **retirer** (son texte reste) ou de l'**ouvrir** (« Ouvrir le lien actuel », avec la confirmation décrite ci-dessous).
- **Ouvrir un lien.** Là où la description est seulement affichée (carte supprimée, bouton « Voir la mise en forme »), un lien est un bouton. Un clic, ou Entrée, fait apparaître une **confirmation du poste**, « Ouvrir exemple.fr ? », qui montre le **nom réel du site** et, dessous, l'**adresse complète** : lisez-la, car le texte d'un lien peut dire autre chose que son adresse. **« Ne pas ouvrir » est le choix par défaut**, et celui de la touche Échap. Pour une adresse `http://`, la confirmation ajoute « Adresse non chiffrée ». Pour un `mailto:`, elle dit « Écrire à … ? » et ouvre votre messagerie. Rien ne s'ouvre sans « Ouvrir » ; une seule confirmation à la fois.

**Modifier avec les signes de mise en forme.** Ce bouton de la barre remplace l'éditeur par une zone de texte simple, où l'on voit et écrit les marques elles-mêmes, avec sa barre et le bouton **Voir la mise en forme**. Utile au clavier, avec un lecteur d'écran, ou pour coller un texte déjà préparé. Le même bouton ramène à l'éditeur. **Passer de l'un à l'autre ne change rien au texte.**

- **Rien d'exécutable.** Ni image, ni HTML : une balise écrite (`<b>x</b>`) s'affiche telle quelle.
- **Une marque non fermée reste du texte** (`**ouvert`, `++ouvert`). Les marques ne s'imbriquent pas. `C++` et `i++` restent du texte : `++` ne souligne que s'il entoure un passage, sans lettre ni chiffre collé devant ou derrière.
- **Pas d'échappement.** Un texte tapé comme `**a**`, `++a++` ou `- a` en début de ligne **redeviendra** du gras, du souligné ou une puce à la prochaine ouverture de la fiche. Deux passages mis en forme collés l'un à l'autre, sans espace, peuvent se relire autrement : séparez-les d'une espace. Le texte d'un lien ne peut pas contenir de crochet fermant `]`.
- **Les marques ne sont pas retirées** : elles restent visibles dans le fichier du projet, dans les exports de la Liste et dans les documents produits, où **un lien n'est pas cliquable** (on y lit le texte entre crochets, suivi de l'adresse entre parenthèses). Un texte importé s'affiche avec la même mise en forme.
- **Export.** Une description qui commence par `- ` ou par `++` reçoit une apostrophe en CSV (protection contre les formules des tableurs). En classeur et en PDF, une cellule est coupée à 32 767 signes alors que la description peut en compter 100 000.
- **Recherche.** La description d'une carte est cherchée **sans ses marques**, dans la recherche globale comme dans le filtre du tableau : l'extrait montre le texte sans `**` ni `++`, d'un lien seulement son texte ; un mot coupé par une marque (`**ré**union`, gras sur « ré ») se trouve sous « réunion » ; **l'adresse d'un lien ne se cherche pas** (cherchez son texte). Le nom, le code et la description d'un projet sont cherchés tels qu'ils sont écrits. *(FINITIONS-D280, demande EDITEUR-D4.)*
- **Export anonymisé.** Un nom entièrement souligné ou porté par un lien est remplacé comme ailleurs. **Limites connues** : un nom coupé par une marque (`++Jean++ Dupont`) n'est pas reconnu, et l'adresse de courriel d'un lien `mailto:` reste en clair. Relisez l'export avant de le transmettre.
- **Tous les types de carte** qui ont un champ « description » (méthodes fournies : tableau libre, hybride, flux, finance…) reçoivent l'éditeur. Un texte déjà écrit avec `- `, `*`, `#`, `++…++` ou `[…](https://…)` s'y affichera mis en forme.
- La carte du tableau affiche « Description » quand le champ n'est pas vide.

## La case « Terminé » d’une carte

Sur le **tableau Kanban**, une carte qui ne suit pas d’étapes (par exemple celles de la méthode « Tableau libre ») porte une case
**« Terminé »**. Elle sert à **vous repérer** : cochée, la carte reste dans sa colonne, à sa place, avec son titre **barré**, le
mot **« Terminée »** et la date (« Terminée le 12/10/2026 »). La couleur n’est jamais seule à le dire.

**Ce que la case n’est pas.** C’est un repère du tableau, rien de plus : elle **ne change ni l’étape, ni l’avancement, ni le
tableau de bord, ni les rappels du projet, ni les retards du projet** ; son seul effet est dans le Kanban : une carte cochée ne figure
plus dans « Cartes du tableau » (voir « Rappels des cartes du tableau »). Si l’échéance de la carte est une **échéance de tâche** (celle
d’une méthode qui compte les retards du projet), cocher la case ne l’en retire pas : la carte reste « en retard » au tableau de bord
et dans les rappels, et le filtre « En retard » du tableau la garde. L’échéance d’une carte du « Tableau libre » (version 1.2.0) est
d’une autre nature : elle n’est jamais un retard du projet, et la mention « Échéance dépassée » de la carte disparaît dès que vous
cochez la case (voir « Un tableau avec dates et responsable »). Le tableau est un outil facultatif : il ne fait pas avancer le projet.

- **Sur quelles cartes.** Seulement celles qui ne suivent pas d’étapes **et** dont le type figure dans un tableau Kanban de la
  méthode du projet. Une carte qui suit les étapes de la méthode se termine en **changeant d’étape** : elle n’a pas de case.
- **Cocher et décocher.** À la souris, ou au clavier : Tab jusqu’à la case, puis Espace. Le focus reste sur la case. La même case
  est dans la **fiche** de la carte (section « Terminé »), avant le statut. Après Alt + flèches lancé depuis la case, le focus
  revient au bouton d’ouverture de la carte.
- **Masquer les cartes terminées.** Dans « Filtrer », le critère « Masquer les cartes terminées » cache les cartes cochées ; il se
  combine avec les autres critères, ne s’écrit nulle part et se perd en quittant le tableau. Cocher une carte pendant qu’il est actif
  la fait disparaître : une phrase le dit et le focus revient au bouton « Filtrer ».
- **Décomptes.** L’en-tête d’une colonne indique « dont 2 terminées » ; près du bouton « Filtrer », le tableau dit « 2 cartes
  terminées sur 5 ».
- **Limite de cartes.** Les cartes terminées **ne comptent pas** dans la limite d’une colonne : « 3 cartes sur 5 (2 terminées non
  comptées) ». Cocher libère de la place ; décocher peut faire atteindre ou dépasser la limite, et l’annonce le dit. Une limite ne
  refuse jamais rien, et une carte terminée qu’on ajoute à une colonne pleine ne demande aucune confirmation.
- Un projet clôturé, archivé ou supprimé est en lecture seule : le mot « Terminée » reste, la case disparaît.
- **La trace.** Chaque geste est écrit au Journal avec la personne, l’heure, l’ancien et le nouvel état (« A-3 : case « Terminé »
  cochée (non → oui) »). La date affichée sur la carte est celle du geste ; le nom de la personne est au Journal.

**Ce que la case ne fait pas.** Ni la **Liste**, ni le **Planning**, ni le **Calendrier** ne la montrent : elle ne se
voit que sur le tableau et dans la fiche. Un **import** ou un **connecteur** ne coche jamais une carte. Une carte
supprimée puis restaurée garde sa case. Cette fonction s’ajoute par une **migration de données à sens unique** : un
Espace de travail migré ne se rouvre pas avec une version plus ancienne.

## Archiver une carte

**Archiver** range une carte **hors du tableau et des autres vues** (Liste, Calendrier, Planning), sans rien retirer du projet : la
carte reste dans le projet, et on peut toujours la **restaurer**. Il n’y a pas de suppression définitive. La phrase de l’écran : « Archiver une
carte la range hors du tableau et des autres vues ; elle reste dans le projet et ne change ni son avancement ni ses rappels. Pour la
retirer du projet, utilisez Supprimer. »

- **Où.** Un bouton **Archiver** (une boîte dessinée, au survol de la carte ou au clavier) en haut de chaque carte du tableau, après « Étiquettes » dans l’ordre de tabulation, et
  une section **Archiver** dans la fiche de la carte. Son nom lu par un lecteur d’écran cite la référence et le titre en entier.
- **Après l’archivage.** La carte quitte le tableau (« 2 sur 5 », la limite de cartes et les décomptes ne la comptent plus) et un message
  **« Carte archivée · Annuler »** s’affiche : c’est une région d’état annoncée aux lecteurs d’écran, qui reste jusqu’à ce que vous la fermiez
  (« Fermer ce message »), qu’une autre carte soit archivée ou que vous changiez de tableau. **Annuler** restaure la carte à sa place et
  lui rend le focus. Au clavier, le focus passe à la carte suivante de la colonne, sinon à la précédente, sinon au bouton « Menu » de la
  colonne ; depuis la fiche, la fiche se ferme et le focus va à un contrôle visible du tableau.
- **Ce qui ne change pas.** Archiver ne change ni l’étape de la carte, ni l’avancement du projet, ni le tableau de bord, ni le cockpit, ni
  les rappels **du projet**, ni la clôture, ni le portefeuille, ni les nombres de la liste des projets (l’en-tête de la page compte toujours la
  carte). Son **rang**, sa **colonne**, ses **étiquettes**, ses **commentaires**, ses **pièces jointes** et sa marque « Terminé » sont gardés tels
  quels pendant l’archive. Le Journal écrit une ligne par carte, « A-12 archivée du tableau », sans titre ; la « dernière activité » du
  portefeuille peut donc citer l’archivage (sans titre) : c’est la seule chose qui bouge.
- **La différence avec Supprimer.** **Supprimer** retire la carte **du projet** (elle quitte aussi les nombres) et la range dans « Éléments
  supprimés » du projet ; **Archiver** la range hors du tableau seulement, dans « Éléments archivés » du tableau. Rien ne se supprime depuis le
  panneau des archives (un seul geste : « Restaurer »). Une carte archivée puis supprimée n’est plus dans le panneau ; restaurée depuis les
  éléments supprimés, **elle revient archivée**.
- **Le panneau « Éléments archivés (N)… »** (menu du tableau). Chaque ligne donne la référence, le titre en entier, la colonne d’origine,
  la personne et l’heure de l’archivage (« Archivée par Marie le … ») et un bouton **Restaurer** (« Restaurer la carte A-12 — titre »). Vide :
  « Rien n’est archivé sur ce tableau. » ; la lecture en cours ou en échec est dite par une phrase ; dans un projet en lecture seule, le bouton est absent et la raison est écrite. Après une restauration, le focus passe à la ligne suivante, sinon au
  titre du panneau. Le panneau d’un tableau liste les cartes archivées dont le type est dans ce tableau.
- **Restaurer.** La carte retrouve sa colonne et sa place. Si son rangement pointe vers une colonne qui n’existe plus, elle revient dans la
  colonne qui reçoit les cartes nouvelles et l’écran le dit (« Sa colonne n’est plus là : la carte est revenue dans « … ». ») ; c’est aussi le cas si sa
  colonne est archivée. Si la colonne d’arrivée est à sa limite de cartes, la restauration a
  lieu et la limite est **signalée**, jamais refusée.
- **Les autres vues.** La Liste, le Calendrier et le Planning ne montrent pas une carte archivée et le disent : « N éléments archivés
  masqués. Ils se restaurent depuis « Éléments archivés » du tableau Kanban. » (un texte simple, sans lien). Le nombre d’éléments de la Liste, les
  « sans date » du Calendrier et les « non planifiés » du Planning comptent les éléments gardés. **« Effacer » ne rend pas ces cartes** : ce n’est pas un
  filtre. **L’export de la vue contient toutes les cartes**, archivées comprises, **sauf si vous choisissez « Seulement ce qui est affiché »** dans la fenêtre d’export ; la mention le dit. Un projet **sans vue Kanban** ne
  masque rien (rien ne s’y archive : aucun chemin de restauration n’existerait).
- **Les rappels des cartes du tableau.** Une carte archivée ne rappelle plus ; restaurée, elle rappelle de nouveau.
- Une copie reçue, un projet clôturé, archivé ou supprimé est en lecture seule.
- L’archive s’ajoute par une migration de l’Espace de travail (comme pour les colonnes libres) : elle est à sens unique, un Espace de travail
  migré ne se rouvre plus avec une version plus ancienne.
- Archiver une carte déjà archivée, ou restaurer une carte non archivée, ne fait rien.

**Limites.** Le reclassement d’une carte archivée par l’API (`items.reorder`) n’est pas refusé : l’écran ne l’offre pas. Les tableaux d’un projet partagent
l’archive d’une carte (toutes les vues Kanban du projet la masquent).

## Archiver une colonne, tout archiver, tout déplacer, la colonne des cartes nouvelles

Quatre gestes du **menu de la colonne** (bouton **Menu**), tous au clavier comme à la souris. Ils rangent ; **aucun ne change une
étape, l’avancement du projet, le tableau de bord, les rappels du projet ni la clôture**, et ils n’écrivent rien dans les cartes
(ni révision, ni date de modification). Une colonne archivée, comme une carte archivée, **reste dans le projet** : ses cartes comptent encore
dans « N éléments », le cockpit et le portefeuille. Les mots sont toujours accompagnés de l’objet : « Archiver la colonne », « Archiver toutes
les cartes de cette colonne » ; **Supprimer** reste la corbeille des cartes.

- **Archiver la colonne.** « Archiver cette colonne la range avec ses cartes ; vous pourrez la restaurer. » La colonne et ses cartes quittent le
  tableau, la Liste, le Calendrier et le Planning (la mention « N éléments archivés masqués » les compte) et ne rappellent plus ; son **nom, sa
  place, sa limite de cartes et les rangements** sont conservés. Le focus passe au menu de la colonne voisine. Le même bouton existe dans la
  fenêtre **Colonnes…** (qui a remplacé **Retirer** : il n’y a plus de suppression définitive d’une colonne). La colonne qui reçoit les cartes
  nouvelles et la dernière colonne visible ne s’archivent pas : le bouton est inactif et dit pourquoi (« Cette colonne reçoit les cartes
  nouvelles : choisissez d’abord une autre colonne pour cela. » ; « Gardez au moins une colonne visible. »). Une colonne archivée ne se renomme
  pas, ne reçoit pas de carte et n’a pas de limite à régler tant qu’elle n’est pas restaurée.
- **Restaurer une colonne.** Le panneau **Éléments archivés (N)…** du menu du tableau liste d’abord les **colonnes archivées** (nom, nombre de
  cartes, « Archivée par Marie le … ») puis les cartes archivées une à une, chaque ligne avec son bouton **Restaurer** (« Restaurer la
  colonne « … » »). La colonne revient **à sa place, avec ses cartes**, sauf celles que vous aviez archivées une à une avant, qui restent
  archivées. Une colonne archivée compte dans les 30 colonnes du tableau : restaurer ne dépasse jamais ce plafond, et le refus de créer une
  31e colonne le dit (« Les colonnes archivées comptent. »).
- **Archiver toutes les cartes de cette colonne.** Une fenêtre dit le nombre (« Archiver les 12 cartes de « À faire » ? Vous pourrez les
  restaurer une à une. »). Une seule opération, mais **une ligne du Journal par carte** (« A-12 archivée du tableau », sans titre ni nombre, aucune
  ligne récapitulative). Un message **« 12 cartes archivées · Annuler »** (région d’état annoncée aux lecteurs d’écran) permet de tout restaurer à
  la place d’avant. Au plus 500 cartes à la fois : au-delà, la fenêtre dit d’en archiver d’abord une partie. Les cartes de la colonne cachées par un
  filtre sont archivées aussi (la fenêtre compte toutes les cartes de la colonne).
- **Déplacer toutes les cartes…** Une fenêtre choisit la **colonne d’arrivée** (le focus y entre ; jamais la colonne de départ, jamais une
  colonne archivée). Les cartes arrivent **à la fin** de la colonne d’arrivée, **dans l’ordre d’avant**, et **gardent leur étape**. Si la
  colonne d’arrivée atteint ou dépasse sa limite de cartes, la fenêtre le dit avant d’écrire (« … dépassera sa limite : 5 cartes sur 3. Les
  cartes seront déplacées quand même. ») : une limite signale, elle ne bloque jamais. Au plus 500 cartes à la fois. Une ligne du Journal par carte
  (« A-12 déplacée dans « Fait » »). À la fermeture, le focus revient au menu de la colonne. Les cartes archivées à part ne sont pas déplacées.
- **Faire de cette colonne celle des cartes nouvelles.** « Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne. »
  Sans réglage, c’est la première colonne non archivée, comme avant. Le réglage **ne fait bouger aucune carte à l’écran** : les cartes qui n’avaient
  aucune colonne sont rangées, par la même opération, dans l’ancienne colonne d’accueil. Ensuite, une carte créée par la fiche, l’import, une
  réunion, un connecteur, une proposition ou l’ajout rapide arrive dans la colonne choisie. L’entrée est inactive, avec sa raison, sur la colonne qui
  reçoit déjà ; la fenêtre **Colonnes…** nomme la colonne qui reçoit. Cette colonne ne s’archive pas, mais l’ancienne peut l’être. Au plus 500
  cartes sans colonne à ranger ; au-delà, l’écran dit de ranger d’abord une partie des cartes.
- Une copie reçue, un projet clôturé, archivé ou supprimé n’ont aucune de ces entrées. Ces gestes s’ajoutent par deux
  migrations de l’Espace de travail, à sens unique : un Espace de travail migré ne se rouvre plus avec une version plus ancienne.

**Limites.** Une carte rangée dans une colonne archivée est masquée dans la Liste, le Calendrier et le Planning dès
qu’**un** tableau Kanban du projet a archivé cette colonne.

## Copier une carte, choisir plusieurs cartes

**Copier l’élément** (dans la fiche) crée un **élément neuf** à partir d’une carte du tableau ; **Choisir des cartes** permet d’agir sur plusieurs cartes d’un coup. Ni l’un ni
l’autre ne change l’étape d’une carte, l’avancement, le tableau de bord ni la clôture : le tableau ne fait jamais avancer le projet.

**Copier l’élément depuis sa fiche.** La section **Réutiliser cet élément** de la fiche (sous **Plus d’options**, dans la colonne de droite ; un élément supprimé, une copie reçue, un projet clôturé ou archivé n’ont pas cette section ; un élément archivé y lit « restaurez-le d’abord pour le copier »). La phrase de
l’écran : « Copier l’élément reprend le titre, tous les champs saisis, les étiquettes et les listes à cocher avec leur titre (cases décochées, sans responsable ni échéance). Elle ne reprend ni les
commentaires, ni les pièces jointes, ni la marque « Terminé ». L’élément d’origine ne change pas. Les dates sont reprises : changez-les si
besoin. » Pour un type à étapes, elle ajoute : « Le nouvel élément commence au statut de départ. »

- **Ce qui est repris.** Le titre **tel quel** (sans « Copie de »), les champs saisis (pas les champs calculés), les étiquettes et les listes à
  cocher (titres compris, cases décochées). **Ce qui ne l’est pas** : commentaires, pièces jointes, marque « Terminé », archive, historique. La carte nouvelle **ne garde aucun lien**
  avec l’original ; son numéro de référence est le suivant du projet.
- **Où elle arrive.** Juste **sous son original**, dans le premier tableau du projet qui contient le type de la carte
  (la fiche ne sait pas de quel tableau elle a été ouverte : avec deux tableaux pour le même type, c’est le premier). Si
  la colonne est à sa limite de cartes, **une fenêtre le dit avant d’écrire** : copier quand même, ou annuler ; jamais
  un refus.
- **Le résultat.** Un message annoncé aux lecteurs d’écran, qui reste jusqu’à ce que vous le fermiez : **« Élément copié : A-14 »** avec le bouton
  **Ouvrir la copie** (la fiche de la nouvelle carte remplace celle-ci, le focus va au titre). Le bouton « Copier l’élément » est inactif tant qu’une
  saisie de la fiche n’est pas enregistrée (« Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré. »).
- **Elle n’est pas atomique.** La copie crée la carte, la range, pose les étiquettes puis ajoute les cases, une opération après l’autre ; si l’une échoue,
  la carte existe et la phrase dit ce qui manque (« Les étiquettes n’ont pas pu être posées… », « Les listes à cocher ne sont pas complètes… »). Dans un projet donné ou prêté,
  la confirmation de prêt peut expirer en route : la phrase le dit.
- **Les nombres du projet.** Une carte copiée **compte comme toute carte nouvelle** : +1 carte, et, si le type a des étapes, +1 aux cartes ouvertes de son type.
  **Les dates sont reprises** : copier une carte dont l’échéance est passée crée une carte ouverte en retard, donc **+1 retard au cockpit** pour un type qui
  a une échéance de tâche, ou **+1 dans « Cartes du tableau » des rappels** pour une carte de tableau sans échéance de tâche ; copier une carte terminée
  et datée dans le passé crée une carte non terminée en retard. Changez les dates si vous ne voulez pas de retard. Aucun autre nombre ne bouge, et
  la carte d’origine reste identique.

**Choisir des cartes.** Menu du tableau, **Choisir des cartes**. Chaque carte reçoit une **case** (« Choisir C-12 : titre ») ; Tab l’atteint juste après le
bouton d’ouverture de la carte, **Espace** la coche, la souris la clique. Une **barre** s’affiche au-dessus du tableau : « 3 cartes choisies » (annoncé), et les
actions **Déplacer vers…**, **Étiqueter…**, **Archiver**, **Copier**, **Tout désélectionner** et **Terminer**. **Échap** (ou Terminer) quitte le mode et le focus
revient à « Menu du tableau ». Pendant le mode, le glisser à la souris est désactivé (Alt + flèches reste disponible). L’entrée **Choisir toutes les cartes de cette colonne**
du menu de la colonne (dans le mode seulement) coche les cartes **affichées** de la colonne. Pas de choix « du premier au dernier » avec Maj.

- **Choisir des cartes, puis une action.** « Déplacer, Étiqueter et Archiver s’appliquent à toutes les cartes choisies ou à aucune. Copier crée les cartes une par une. »
  À zéro carte, les actions restent là mais sont inactives et la barre dit « Choisissez au moins une carte. »
- **Le choix suit l’affichage.** Une carte que le filtre masque, ou qui est archivée ou supprimée entre-temps, sort du choix et une phrase le dit
  (« 2 cartes ne sont plus affichées : elles ne sont plus choisies. ») : une action ne s’applique jamais à une carte que vous ne voyez pas.
- **Déplacer vers…** Une colonne d’arrivée (jamais une colonne archivée) ; les cartes arrivent **à la fin**, dans l’ordre du tableau, et gardent leur étape. La limite de la colonne
  d’arrivée est dite dans la fenêtre, jamais un refus. **Étiqueter…** : **une** étiquette du projet, **Poser** ou **Enlever** sur toutes les cartes choisies ; au plus 10 étiquettes
  par carte (sinon rien n’est posé, et c’est dit). **Archiver** : comme pour une carte, les cartes se retrouvent dans « Éléments archivés ».
- **Tout ou rien, et Annuler.** Ces trois actions sont une seule opération. Un message **« … · Annuler »** reste affiché (même après « Terminer ») : Annuler remet les cartes à leur place
  d’avant, ôte ou repose l’étiquette **seulement sur les cartes qui ont réellement changé**, ou restaure les cartes
  archivées. L’annulation d’un déplacement est refusée en entier si, entre-temps, une colonne d’origine a été archivée.
- **Copier** crée les cartes **une par une** (25 au plus à la fois), chacune sous son original, avec **une seule fenêtre** de confirmation si une ou plusieurs colonnes dépasseraient leur limite.
  Le résultat est dit (« 12 cartes copiées sur 12. » ou « 7 cartes copiées sur 12 : la carte A-8 n’a pas pu être copiée (…) ; les suivantes ne sont pas faites. ») et il n’y a **pas d’Annuler** :
  pour retirer des copies, choisissez-les puis Archiver. Une copie masquée par le filtre actif est dite. Après une action, le choix est vidé, le mode reste ouvert et le focus va à **Terminer**.
- Les lignes du Journal (« A-12 déplacée dans « Fini » », « A-12 posée… ») sont rattachées à la carte et ne citent
  jamais un titre.
- Une copie reçue, un projet clôturé, archivé ou supprimé n’ont pas le mode. Ces actions ne
  demandent aucune migration de l’Espace de travail (les modèles de carte, eux, en demandent une : voir la section suivante).

**Limites.** La copie ne reprend pas les commentaires ni les pièces jointes et ne garde aucun lien avec l’original ;
elle n’offre ni destination, ni titre modifiable, ni choix de ce qui est repris. Une seule étiquette à la fois. Pas de choix par plage ni de « Supprimer »,
« Terminé » ou changement d’étape groupés.

## Coller des lignes, modèles de carte

**Coller plusieurs lignes en plusieurs cartes.** Dans **+ Ajouter une carte** (au bas d’une colonne), collez un texte de plusieurs lignes : un **aperçu** s’ouvre,
« Créer 12 cartes dans « À faire » ? », avec les dix premiers titres puis « et 2 autres », et deux boutons, **Créer** et **Annuler** (Échap annule et le focus
revient au champ). La phrase de l’écran : « Collez plusieurs lignes : chaque ligne devient une carte. Les lignes vides sont ignorées et la puce du début de ligne
n’est pas gardée. Jusqu’à 50 cartes à la fois. »

- **Les bornes, exactes.** 50 cartes au plus, 500 signes au plus par ligne, 20 000 signes au plus pour le texte collé. Au-delà, **rien n’est créé et rien n’est coupé** :
  une phrase dit le nombre de lignes ou le numéro de la ligne trop longue, et vous raccourcissez le texte vous-même.
- **Ce que devient une ligne.** Les lignes vides sont ignorées ; **une seule** puce de début de ligne (`-`, `*`, `•` ou `–` suivie d’un espace) est retirée (« - - a » donne « - a ») ;
  la tabulation devient une espace ; les caractères de contrôle, de sens d’écriture inversé et de largeur nulle sont supprimés (un titre ne s’affiche pas à l’envers) ; les blancs
  des deux bouts sont retirés. **Rien n’est interprété** : « =2+2 » ou « <img… > » est un texte, affiché tel quel. Un collage d’une **seule** ligne garde le comportement
  habituel du champ.
- **La création.** Les cartes sont créées **une à une, dans l’ordre**, à l’étape de départ de leur type, en bas de la colonne (comme l’ajout rapide). Un bouton **Arrêter** s’affiche :
  la carte en cours se termine, les suivantes ne sont pas créées, **les cartes déjà créées restent**. Si une ligne est refusée (par exemple parce que le projet vient d’être clôturé), les
  suivantes ne sont pas faites et la phrase dit laquelle. À la fin ou à l’arrêt, le focus va au message de résultat (« 12 cartes créées sur 40. »), puis, avec **Fermer**, revient au champ.
- **La limite de la colonne** est dite dans l’aperçu (jamais un refus) ; les cartes créées que le **filtre** actif masque sont dites dans le résultat.
- **Pas d’Annuler après coup.** Pour retirer des cartes collées, choisissez-les (« Choisir des cartes ») puis **Archiver**.
- **Ce qui n’est pas proposé.** Le formulaire d’ajout **en haut** de la colonne ne prend pas en charge le collage de plusieurs lignes : une phrase renvoie au formulaire du bas. Un type de carte qui
  a des champs obligatoires n’a pas de collage : la phrase renvoie à « Fiche complète… ».
- **Les nombres du projet.** Chaque carte collée compte comme toute carte neuve (+1 carte) ; elle n’a aucune date, donc aucun retard. Aucune étape ne change.

**Modèles de carte.** Un modèle de carte garde le titre, les champs saisis, les étiquettes (par leur **nom**) et les cases de la liste à cocher d’une carte, **à la suite dans une seule liste « Liste à cocher »** (les titres des listes ne sont pas gardés). « Un modèle de carte garde le titre, les champs saisis, les
étiquettes (par leur nom) et les cases de la liste à cocher d’une carte, à la suite dans une seule liste « Liste à cocher » (les titres des listes ne sont pas gardés). Il appartient à ce projet et suit le fichier du projet. Une étiquette renommée ou retirée n’est pas posée. »

- **Enregistrer.** Dans la fiche d’une carte, section **Réutiliser cet élément**, **Garder comme modèle de carte** : une
  petite fenêtre demande **le nom du modèle** (le titre de la future carte, prérempli avec le titre de la carte). Le
  modèle reprend l’état **enregistré** de la carte (le bouton est inactif tant que la fiche a des modifications non
  enregistrées). Les champs calculés ne sont pas repris ; les commentaires, pièces jointes et la marque « Terminé » non
  plus.
- **Créer une carte depuis un modèle.** Menu de la colonne, **Ajouter une carte depuis un modèle…** (offerte seulement s’il existe un modèle utilisable dont le type est dans ce tableau, et à qui peut créer et ranger une carte) :
  un choix du modèle (type, nombre de cases, étiquettes) et un **titre prérempli et modifiable**. La carte arrive **en bas de la colonne**, à l’étape de départ de son type ; **les champs du modèle sont repris, dates comprises**
  (une carte créée avec une échéance passée compte donc comme en retard, comme pour une copie : changez la date dans la fiche si besoin). Les cases arrivent dans l’ordre, décochées. Chaque étiquette est retrouvée par son **nom exact** :
  une étiquette renommée ou retirée depuis n’est **pas posée** et la phrase la nomme (« Cette étiquette n’existe plus et n’a pas été posée : « Urgent ». »). La limite de la colonne est dite dans la fenêtre, jamais un refus.
- **La liste.** Menu du tableau, **Modèles de carte…** : les modèles du projet, **Archiver**, puis la section **Modèles archivés** avec **Restaurer**. Un modèle **ne se modifie pas** : « Un modèle de carte ne se modifie pas : enregistrez-en un nouveau,
  puis archivez l’ancien. » Il n’existe **aucune suppression définitive**. Un modèle archivé n’est plus proposé pour créer une carte. Un modèle illisible est signalé et ne peut pas servir.
- **Les bornes.** 50 modèles actifs par projet, un titre de 500 signes, 200 cases de 500 signes, 10 étiquettes de 40 signes ; un dépassement refuse l’enregistrement en entier et le dit.
- **Le Journal.** Une ligne par modèle enregistré, archivé ou restauré (« Modèle de carte enregistré »), **sans nom, sans titre, sans nombre**.
- **Le fichier du projet, la sauvegarde.** Les modèles font partie des informations du projet : ils sont dans le **fichier du projet** (signé) donné ou rendu, dans la sauvegarde et dans le projet supprimé puis restauré. Un fichier fabriqué
  **avant** cette fonction n’est plus applicable (l’application le refuse avec la phrase habituelle) ; un fichier dont une ligne de modèle désigne un modèle absent ou un autre projet est refusé **en entier**. Les textes d’un fichier
  fabriqué à la main ne sont pas tous contrôlés à l’entrée : l’application les nettoie et les borne à la lecture (un modèle dont les champs sont illisibles ou trop gros est marqué « illisible » et ne sert pas).
- **Ce qui ne change pas.** Ni l’étape, ni l’avancement, ni le tableau de bord, ni les rappels, ni la clôture : enregistrer, archiver et restaurer un modèle ne change **aucun nombre** du projet ; créer une carte depuis un modèle ajoute **une carte**, comme l’ajout rapide.

**Limites.** Un modèle n’est pas partagé entre projets ni modifiable sur place ; la création d’une carte depuis un modèle n’est pas atomique (la carte existe même si une étiquette ou une case échoue, et la phrase le dit) .

## Copier un tableau et garder des modèles de tableau

Le menu du tableau (« Menu du tableau ») offre, pour un **tableau libre** (un projet de la méthode « Tableau libre »), deux entrées :
« Copier le tableau… » et « Garder comme modèle de tableau… ». Un projet clos ou archivé se copie aussi (c’est une lecture : le projet d’origine n’est pas modifié). Un projet qui suit
une méthode (avec des étapes, des risques, un budget…) ne se copie pas de cette façon.

**Copier le tableau.** La fenêtre propose un nom (« Copie de … », 200 signes au plus) et deux choix, « Seulement la structure » (proposé
d’abord : les colonnes dans leur ordre, les limites de cartes, les étiquettes et les modèles de carte) ou « Le tableau avec ses cartes »
(jusqu’à 200 cartes ; au-delà, rien n’est créé et la fenêtre le dit). Une carte copiée garde son titre, ses champs saisis, ses étiquettes
et ses listes à cocher (cases décochées) ; elle ne garde ni commentaires, ni pièces jointes, ni marque « Terminé », ni historique.
**Les dates sont reprises** : copier des cartes dont l’échéance est passée ajoute des retards au nouveau projet, comme toute carte neuve.
Les cartes et les colonnes archivées, les cartes supprimées, les boutons et les répétitions ne sont pas copiés. Aucun droit, aucun
membre, aucun document, aucune réunion et aucun code de projet n’est copié : la copie est un projet nouveau, **à vous seul**. Le tableau
d’origine n’est pas modifié et le Journal du projet d’origine n’a aucune ligne de plus ; le seul texte de l’origine que la copie garde
est le nom que vous avez saisi. La copie compte comme un projet de plus (portefeuille) ; les nombres des projets existants ne changent pas.

Une barre d’avancement (« Copie en cours : 37 cartes sur 120 ») et un bouton « Arrêter » suivent la copie. **La copie n’est pas atomique** :
si elle est arrêtée ou si une étape échoue, le projet « Copie de … » existe, partiel ; la fenêtre dit combien de cartes sont faites, et vous
pouvez ouvrir ce projet pour le compléter ou le supprimer (corbeille des projets). La copie ne passe pas par le fichier du projet.

**Garder comme modèle de tableau.** Le modèle garde les colonnes et leurs limites, les étiquettes, les modèles de
carte et, si vous le demandez, jusqu’à 50 cartes d’exemple. Il ne part pas avec le fichier du projet. Il est dans la
sauvegarde de l’Espace de travail et revient avec sa restauration. Garder un modèle n’écrit rien dans le projet ni dans son Journal.

**Créer à partir d’un modèle ou d’un tableau.** Sur la page « Projets », sous « Autres façons de créer », « Créer à partir d’un modèle ou d’un tableau… » ouvre une
fenêtre : « Mes modèles » (les vôtres, avec « Archiver » ; « Archivés » replié, avec « Restaurer » — un modèle ne se supprime jamais),
trois **modèles fournis** volontairement neutres (« Suivi simple » : À faire, En cours, Fait ; « Idées à trier » : Idées, À étudier,
Retenues ; « Cinq jours » : Lundi à Vendredi), qu’on ne modifie pas et qu’on peut garder comme les siens, et le choix d’un tableau
existant à copier. Le tableau créé suit la même suite que la copie : mêmes limites, même arrêt possible.

## Boutons de carte et de tableau

Un **bouton** enchaîne quelques gestes que vous feriez à la main, en un seul appui. Il agit **seulement quand vous l’appuyez, sur ce poste, application ouverte** : rien ne se fait application fermée, et aucun bouton ne tourne seul. Les gestes portent votre nom dans le Journal (« Bouton utilisé » avant, « Bilan du bouton » après).

- **Les gestes (liste fermée, choisis dans un menu, jamais un script).** Déplacer la carte dans une colonne ; cocher « Terminé » ou décocher ; poser ou retirer une étiquette (par son nom exact) ; mettre l’échéance à « dans N jours de travail » (N de 0 à 365 ; aujourd’hui n’est pas compté, 0 donne aujourd’hui tel quel ; les jours sont ceux de la personne nommée responsable de la carte, sinon ceux de l’équipe ; l’aperçu et le message qui suit disent d’où viennent les jours, et « tombe un jour non travaillé » quand la date n’en est pas un, sans jamais la déplacer ; si les jours de cette personne ne se lisent pas, l’échéance n’est pas posée, le reste du bouton se fait et la phrase le dit ; au contraire des rappels, l’équipe ne sert pas de repli) ou la retirer ; mettre le responsable (moi, personne, ou une personne nommée) ; archiver la carte ; ajouter un commentaire de texte fixe (2 000 signes au plus, refusé et jamais coupé). Un bouton fait **10 gestes au plus** ; un tableau porte **30 boutons actifs au plus**.
- **Ce qu’un bouton ne fait jamais.** Changer le statut d’une carte, clôturer ou rouvrir le projet, supprimer, toucher un autre projet, changer un nombre du projet (avancement, retards, tableau de bord, portefeuille, rappels du projet). **Il ne s’applique jamais à une carte qui suit les étapes de la méthode** : l’aperçu la range dans « pas touchées » avec la raison. Le Kanban ne fait jamais avancer le projet.
- **Un bouton de carte** se trouve dans la **fiche de la carte**, section « Boutons » : « Appuyer » l’applique tout de suite, puis un message reste affiché avec « Annuler ». Un bouton qui **archive** passe par l’aperçu (« Appliquer » vaut confirmation). Rien de nouveau sur la carte du tableau (les colonnes gardent leurs 154 px).
- **Un bouton de tableau** agit sur « les cartes d’une colonne », « les cartes terminées d’une colonne », ou crée une carte neuve depuis un modèle de carte dans une colonne. Il se trouve dans la fenêtre **Automatisations…** (menu du tableau, une entrée de plus, après Modèles de carte…). « Appuyer » montre d’abord l’**aperçu** (« 7 cartes seront modifiées : … ; 2 cartes ne seront pas touchées : … ») et attend **Appliquer** ou **Ne rien faire**. **20 cartes au plus** sont touchées d’un seul appui ; les autres sont dites et restent pour un second appui.
- **Annuler.** Juste après l’appui, le message propose « Annuler » ; la fenêtre garde « Annuler cette exécution » pour les exécutions récentes. L’annulation remet les valeurs d’avant, carte par carte, **seulement si la carte est encore dans l’état que le bouton a laissé** : une carte déplacée à la main depuis n’est pas touchée et la phrase le dit. Une carte créée par un bouton s’annule en l’**archivant** (rien n’est supprimé). **Un commentaire ajouté ne s’annule pas tout seul** : il se retire à la main, par son auteur.
- **Pause.** L’interrupteur « Mettre les automatisations en pause » du projet arrête les exécutions automatiques (échéance qui se répète, cartes qui se répètent) ; **un bouton reste utilisable**, puisque c’est vous qui l’appuyez. Chaque bouton a aussi sa « Mise en pause » (le bouton « Mettre en pause »). Un bouton retiré est **mis de côté**, jamais supprimé.
- **Plantage.** Une exécution est d’abord notée « démarrée », puis les gestes, puis le bilan. Si l’application plante entre les deux, la ligne reste **« Interrompue »** : « Reprendre » ou « Laisser ». Jamais une exécution relancée en silence. Un échec au milieu laisse une exécution notée « en partie » et la phrase le dit.
- **Projet prêté, clos, archivé.** Les boutons se lisent ; rien ne s’appuie. Sur un projet prêté depuis ce poste, l’appui suit la confirmation de prêt habituelle, et s’arrête au premier refus au lieu de le répéter.
- **Limites.** Le Journal montre les gestes d’un bouton comme vos gestes, entre « Bouton utilisé » et « Bilan du bouton » (pas d’étiquette « par le bouton » sur chaque ligne). Un bouton n’est pas repris par une copie de tableau ou de projet. Pas de condition ni de calcul dans un bouton.

## L'échéance qui se répète

Une carte dont l'échéance **revient** (une réunion mensuelle, un rapport hebdomadaire) se règle dans sa **fiche**, section « Échéance qui se répète » : cochez **« Répéter l'échéance »** après avoir choisi la cadence : choisissez « tous les N jours, jours de travail, semaines, mois ou ans ». Vous pouvez aussi choisir **certains jours de la semaine** (le lundi et le jeudi) ou **un jour dans le mois** (le 2e mardi, le dernier vendredi). La fiche dit tout de suite l'échéance suivante, sauf en jours de travail. La carte doit être sans étapes, dans un tableau, et avoir une échéance : la répétition part de cette date. Pour les mois, le **jour du mois** de l'échéance est gardé (le 31 janvier + 1 mois donne le 28 ou le 29 février, puis le 31 mars). **La façon de compter se choisit à la création** : « tous les N jours, semaines ou mois » compte en jours du calendrier ; « **tous les N jours de travail** » compte les jours de travail de la personne responsable de la carte suivante (celle de la carte, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe, et pour un projet emprunté les jours portés par le prêt : la date suivante vient N jours de travail après l'échéance précédente ; le début de la carte garde son écart en jours du calendrier avec l'échéance, et peut donc tomber un jour non travaillé. Une répétition réglée avant cette mise à jour garde sa façon de compter. **« Changer la façon de compter… »** (bouton de la section) la change à partir d'aujourd'hui : l'échéance de la carte ne bouge pas, et la prochaine avance (« Terminé ») compte avec la nouvelle façon depuis elle. Le Journal note chaque changement, sans date.

- **Ce qui se passe quand vous cochez « Terminé »** (depuis le tableau, sur ce poste, application ouverte). L'**occurrence du mois est rangée telle quelle** (ses commentaires, ses cases cochées, ses informations : elle reste consultable et restaurable, comme une carte archivée ; **rien n'est supprimé**). **Une seule carte propre** la remplace sur le tableau : même titre, mêmes étiquettes et mêmes champs, **l'échéance suivante** (et le début, avec le même écart), **aucun commentaire**, **cases décochées**. Elle se range juste sous l'occurrence, dans la même colonne. Un message reste affiché : « Occurrence rangée telle quelle. Échéance avancée au 10/12/2026. » avec **« Annuler »**.
- **Le calcul part de l'ancienne échéance**, pas du jour où vous cochez. Si la carte était en retard de plusieurs périodes, l'échéance saute jusqu'à la première date qui n'est pas passée, et le message le dit (« 3 périodes passées ont été sautées »).
- **Quand la date suivante tombe un jour non travaillé** (de la personne responsable de la carte créée, sinon de l'équipe), le message le dit (« Cette date tombe un jour non travaillé (jours de Claire) : elle n'est pas déplacée. ») ; la date n'est jamais déplacée, et rien n'est dit si elle tombe un jour travaillé ou si ces jours ne se lisent pas.
- **« Mois précédents »** (« Occurrences précédentes » pour les jours et les semaines), dans la fiche de la carte propre, ouvre les occurrences rangées **en lecture** : échéance, commentaires, cases. Pour en reprendre une sur le tableau, restaurez-la depuis les cartes archivées du tableau (ou « Annuler » juste après l'avance).
- **« Annuler »** remet l'occurrence rangée sur le tableau, range la carte propre à son tour (archivée, jamais supprimée) et remet la répétition sur l'occurrence. « Annuler » défait l'**avance**, pas votre geste : la carte reste cochée « Terminé ». Une occurrence plus ancienne ne s'annule pas tant qu'une plus récente existe (la phrase le dit, rien n'est écrit).
- **Cocher deux fois la même échéance n'avance qu'une fois.** Une exécution est d'abord notée, puis la carte propre est créée, puis l'occurrence est rangée, puis le bilan est écrit. Si l'application plante entre les deux, la ligne reste « Interrompue » dans la fenêtre « Automatisations… » : jamais une seconde carte créée en silence. Si la carte propre n'a pas pu être entièrement recopiée (étiquettes, cases), **l'occurrence reste sur le tableau** et le message vous dit de la ranger à la main.
- **Ce qui n'avance rien** (la carte reste cochée « Terminé » comme d'habitude, le message dit pourquoi) : le projet ou la répétition est en **pause** ; la répétition est mise de côté ; la carte n'a plus d'échéance valide ; le projet est prêté sans confirmation, clos ou archivé, ou reçu en lecture seule.
- **Limites.** L'avance se fait quand on coche « Terminé » **depuis le tableau** (pas depuis la Liste, le Calendrier ou le Planning) ; rien ne se fait application fermée ; pas de « tous les lundis et jeudis », pas d'heure. Un type de carte qui a une échéance de tâche (rôle « échéance ») reste lu par les rappels du projet : l'occurrence rangée y compte comme avant, la carte propre est une carte de plus. L'avance ne change jamais l'étape d'une carte ni l'avancement du projet. Les répétitions ne sont pas reprises par une copie de tableau ou de projet.

## L'échéance qui se répète sur une action à statuts

La section précédente dit que la carte doit être sans étapes ; **une action qui suit des statuts** (« À faire », « Fait »…) a désormais, elle aussi, une section « Échéance qui se répète » dans sa **fiche**, à condition que son type soit dans un tableau et ait au moins un statut **terminé**. Le réglage est le même que pour une carte : « Répéter l'échéance », tous les N jours, jours de travail, semaines, mois ou ans, jours de la semaine choisis, jour dans le mois, pause, « Changer la façon de compter… ». Un type sans statut terminé est refusé : « Ce type n'a pas de statut terminé : son échéance ne se répète pas. »

- **Ce qui se passe quand vous passez l'action à un statut terminé** depuis sa fiche (cadre « Statut », sur ce poste, application ouverte) : **l'action suivante est créée** par votre écran. Elle a le même titre, les mêmes informations, les mêmes étiquettes et la même liste à cocher (cases décochées), **l'échéance suivante** (calculée comme pour une carte, à partir de l'ancienne échéance), **aucun commentaire**, et le **statut de départ** de la méthode. Elle se range juste sous l'action terminée dans le tableau. Un message dit « Action suivante créée : A-5, échéance le 10/04/2026, au statut de départ. L’action terminée reste telle quelle. » avec **« Annuler »**.
- **Une sous-tâche garde son élément parent** : l'action suivante a le même parent que l'action terminée (vue Arbre). Si ce parent a été supprimé entre-temps, l'action suivante est créée sans parent, à la racine, et le message le dit.
- **Ce que l'action suivante ne reprend pas** : l'**étape** (elle prend l'étape courante du projet, comme toute action créée), les **pièces jointes**, les **dépendances** et les **commentaires**. Ajoutez-les à la main si vous en avez besoin.
- **L'action terminée reste telle quelle** : son statut, ses commentaires, ses cases cochées, son historique. Elle n'est **ni archivée ni changée**, et compte comme terminée dans l'avancement. **L'action suivante compte comme une action du projet** : avancement, retards, rappels, tableau de bord, portefeuille. Le logiciel ne change le statut d'aucune action.
- **Une action terminée ailleurs que dans la fiche (tableau de réunion, proposition acceptée…)**, ou par un import, ne crée rien toute seule : à l'ouverture de sa fiche, la section propose **« Créer l'action suivante »**, tant que cette échéance n'a pas avancé ni été réclamée par une création interrompue (voir « Automatisations… »).
- **« Annuler »** juste après la création remet la répétition sur l'action terminée et met l'action suivante **à la corbeille du projet** (restaurable), **seulement si elle n'a pas été modifiée depuis sa création** (titre, informations ou statut ; un commentaire, une étiquette, une case cochée ou un déplacement sur le tableau ne comptent pas comme une modification) ; sinon elle reste en place et le message le dit. Après une annulation, la même échéance n'avance plus : changez l'échéance de l'action terminée pour en créer une autre.
- **La même échéance n'avance qu'une fois**. Ce qui ne crée rien, et le message le dit : pause du projet ou de la répétition, répétition mise de côté, échéance vide, projet prêté sans confirmation, clos, archivé, copie reçue (la section se lit seulement).
- **Limites.** Rien ne se fait application fermée ni en arrière-plan. Un changement de statut fait ailleurs que dans la fiche (tableau de réunion, proposition acceptée…) ne crée rien tout de suite : ouvrez la fiche. « Annuler » se trouve aussi dans « Automatisations… » (exécutions récentes) : pour une action à statuts, il fait la même chose que dans la fiche (corbeille, jamais les archives). Un type à statuts absent de tout tableau ne se répète pas. Les répétitions ne sont pas reprises par une copie de tableau ou de projet.

## Cartes qui se répètent

Une **carte qui se répète** est une carte faite d'un **modèle de carte** (voir « Coller des lignes, modèles de carte »), créée **à l'ouverture du tableau** quand sa date est venue : un point hebdomadaire, un rapport du mois. Elle se règle dans la fenêtre **Automatisations…** (menu du tableau), section « Cartes qui se répètent » : le **modèle**, la **colonne** (par défaut celle des cartes nouvelles), « tous les N jours, jours de travail, semaines ou mois », la **première date**, et l'**échéance de la carte créée** (aucune, le jour même, ou N **jours de travail** après sa date, avec les jours de la personne responsable de la carte créée (celle du modèle, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe ; le bandeau d'ouverture dit d'où viennent les jours, et la carte est créée sans échéance, avec la raison, si les jours de cette personne ne se lisent pas). **La façon de compter se choisit à la création.** « Tous les N jours, semaines ou mois » compte en jours du calendrier ; « **tous les N jours de travail** » compte les jours de travail de la personne responsable de la carte créée (celle du modèle, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe, et pour un projet emprunté les jours portés par le prêt : chaque date vient N jours de travail après la précédente (la dernière carte faite, ou la première date). La première date choisie est gardée telle quelle, même un jour non travaillé, et le bandeau le dit (« tombe un jour non travaillé »). Une carte déjà créée n'est jamais recalculée : une fermeture ou une absence saisie après coup ne déplace aucune carte déjà faite, et la série continue depuis la dernière carte faite. Une demi-journée compte 1 jour.

- **Tous les N jours de travail.** Le bandeau d'ouverture dit la date comptée et d'où viennent les jours (« La date de « Point » (10/08/2026) est comptée en jours de travail (jours de l'équipe). »). Si les jours de la personne du modèle ne se lisent pas, la carte **n'est pas créée**, aucune date n'est listée et le bandeau le dit.
- **Changer la façon de compter.** Sur la ligne de chaque répétition, « Changer la façon de compter… » fait compter les prochaines dates autrement, à partir d'aujourd'hui, et rien de ce qui est fait ne bouge : la prochaine carte est la première date de la nouvelle façon comptée depuis la **dernière carte faite** (ou depuis la première date, si elle a été reportée après), et devient la date « À partir du ». Les dates de l'ancienne façon qui n'ont pas donné de carte ne sont plus proposées après le changement : la fenêtre les liste avant, et dit qu'elles se créent à une ouverture du tableau si l'on annule ; celles que le bandeau propose encore se créent d'abord par « Créer aussi les cartes manquées ». En semaines et en mois, le jour de la semaine ou du mois devient celui de la prochaine date (après un février raccourci, le 28) ; le geste ne s'annule pas, et « Modifier » règle un autre jour par la date « À partir du ». Le Journal note chaque changement, sans date.

- **Quand la carte est créée.** Seulement quand vous **affichez le tableau** du projet (la première fois dans cette session de l'application), **sur ce poste**. **Rien ne se crée tant que l'application est fermée**, ni pour un projet que vous n'affichez pas. Il n'y a ni minuterie ni service de fond.
- **Après une absence.** Si plusieurs dates sont venues pendant que l'application était fermée, **une seule carte est créée** (la plus récente) et le bandeau dit les autres dates : « 3 dates passées n'ont pas donné de carte : 2, 9 et 16 novembre. » avec **« Créer aussi les cartes manquées »** (dix au plus ; les dates plus anciennes sont comptées, pas proposées). Ces dates ne sont proposées qu'à cette ouverture.
- **Annuler.** Le bandeau (« 2 cartes ont été créées à l'ouverture : Point hebdo, Rapport du mois. ») propose **« Annuler »** : les cartes créées sont **rangées** (archivées, restaurables, jamais supprimées) et la date reste faite (elle n'est pas recréée à la prochaine ouverture).
- **Une répétition n'archive jamais** et ne supprime jamais rien : seule l'annulation, que vous décidez, range la carte créée.
- **Jamais deux cartes pour une date.** Chaque création est d'abord notée (répétition + date) : rouvrir le tableau ne crée pas de seconde carte. Si l'application plante entre la note et la fin, la ligne reste « Interrompue » dans la fenêtre « Automatisations… » : jamais une carte recréée en silence.
- **Ce qui ne crée rien** (le bandeau dit ce qui n'a pas été fait et pourquoi, sans ouvrir aucune fenêtre de confirmation) : le projet ou la répétition est en **pause** ; le projet est **donné ou prêté depuis ce poste** (« Projet prêté : 1 carte devait être créée, elle ne l'a pas été. ») ; le projet est **clos, archivé** ou reçu en lecture seule. Un modèle de carte mis de côté ou une colonne archivée rendent la répétition « Pas applicable » : rien n'est écrit pour elle.
- **Plafonds.** **10 cartes** au plus à une ouverture, toutes répétitions confondues (le reste attend l'ouverture suivante) ; **30** répétitions actives au plus par tableau. Aucun quota mensuel.
- Une répétition retirée est **mise de côté**, jamais supprimée.
- **Limites.** La carte créée est faite du modèle (titre, champs, étiquettes retrouvées par leur nom exact, cases) : pas de commentaires ni de pièces jointes, comme les modèles de carte. Une colonne pleine n'empêche pas la création (signalée par les limites habituelles, jamais un refus). Les répétitions ne sont pas reprises par une copie de tableau ou de projet. Une date passée dans la fenêtre d'une absence très longue est comptée mais pas proposée au-delà de dix. L'heure n'existe pas : seul le jour compte.

## Règles automatiques

Une **règle automatique** fait toute seule, à votre place, un petit geste que vous répétez : « **Quand** une carte arrive dans « Fait », **alors** la cocher « Terminé » ». Elle se règle dans la fenêtre **Règles automatiques…** (menu du tableau, une entrée de plus, après Automatisations…). Une règle compte :

- **Un « Quand… »** : une carte arrive dans une colonne (créée par l'ajout rapide, ou rangée là), une étiquette est posée sur une carte, une carte est cochée « Terminé », ou — règles d'échéance, voir plus bas — l'échéance d'une carte est dans N jours ou moins (N de 1 à 30), est aujourd'hui, ou est dépassée.
- **Jusqu'à deux « Seulement si… »** (facultatif) : la carte est (ou n'est pas) dans une colonne, a (ou n'a pas) une étiquette, n'est pas terminée.
- **De une à trois actions « Alors… »** : ranger la carte dans une colonne (en bas de la colonne), poser ou enlever une étiquette, la cocher ou la décocher « Terminé », ajouter un commentaire (toujours le même texte), l'archiver.

**Ce qu'une règle ne fait jamais.** Elle ne change **ni l'échéance, ni le responsable, ni l'étape** d'une carte, et elle ne touche **jamais une carte à étapes** (la ligne « n'a pas pu agir : la carte a des étapes » le dit au Journal). Elle ne change donc rien à l'avancement, aux rappels, au tableau de bord ni au portefeuille : seule la place, les étiquettes, la case « Terminé », les commentaires et l'archive de la carte bougent.

**Ce que fait une règle ne réveille pas une autre règle.** Seul **votre geste** réveille les règles d'événement (les règles d'échéance, elles, agissent à l'ouverture de l'application) : ranger une carte (glisser-déposer, Alt+flèches, y compris quand le chef de projet a choisi que le statut suit la colonne et que le dépôt change le statut : une seule fois par dépôt), en ajouter une par l'ajout rapide, poser une étiquette (depuis la fiche ou la fenêtre des étiquettes), cocher « Terminé ». Une règle qui range une carte dans une colonne n'en réveille donc aucune autre, et une règle qui pose l'étiquette qui la réveille n'agit qu'une fois.

**Ce qui ne réveille aucune règle** : choisir plusieurs cartes et les déplacer ou les étiqueter d'un coup, copier une carte ou une colonne, coller des lignes, restaurer une carte archivée ou supprimée, trier une colonne et annuler le tri, appuyer sur un bouton. Une règle n'agit que **sur ce poste, au moment où vous faites le geste** (ou, pour une règle d'échéance, quand vous ouvrez l'application) : rien ne tourne quand l'application est fermée, et rien ne part de l'ordinateur.

**Une règle refusée ne défait pas votre geste.** Si l'application refuse ce que la règle voulait faire, la règle est
sautée (le Journal le dit : « n'a pas pu agir : la modification a été refusée »), et votre geste, lui, reste fait. Une règle sautée ou faite en partie dit pourquoi dans la fenêtre
(« Règles sautées »), avec une raison parmi : la modification a été refusée, la carte n'existe plus, la colonne
n'existe plus, l'étiquette n'existe plus, la carte a des étapes, le plafond est atteint, le projet est prêté
(confirmez d'abord). Une règle dont la colonne ou l'étiquette a disparu passe en **« À corriger »** : elle n'agit pas
tant qu'on ne l'a pas modifiée.

**Pause et plafond.** Le bouton **Mettre en pause les automatisations** (en tête de la fenêtre, un clic) arrête toutes les règles ; c'est **la même pause** que dans la fenêtre « Automatisations… » : elle arrête aussi les cartes qui se répètent, et les boutons restent utilisables. La pause voyage avec le projet. Le menu dit « Règles automatiques (en pause)… » tant qu'elle est posée. Les règles font **100 actions par heure et par projet au plus** (une heure glissante, comptée sur ce que ce poste voit). Ce plafond se règle dans la fenêtre, de **10 à 500** ; il voyage avec le projet. Au-delà, les règles n'agissent plus jusqu'à ce que l'heure ait glissé : la fenêtre le dit (« Plafond atteint… »), **une seule ligne** le dit au Journal, vos gestes continuent, et les cartes sautées ne sont **pas retentées** plus tard (une règle d'échéance, elle, n'a pas marqué les cartes qu'elle n'a pas traitées : elles le seront à la prochaine ouverture). Les nombres de la fenêtre (« 12 sur 100 actions depuis une heure ») ne sont qu'un texte d'information : ils ne sont écrits nulle part.

**Règles d'échéance.** Une règle dont le « Quand… » est « l'échéance d'une carte est dans N jours de travail ou moins
», « est aujourd'hui » ou « est dépassée » agit **quand vous ouvrez l'application sur le projet**, puis si le jour
change pendant qu'elle reste ouverte : **un seul tour par projet et par jour**, jamais en tâche de fond. Elle agit
**une seule fois par carte et par échéance** : une marque (l'échéance de la carte et le seuil de la règle) est posée,
et la règle ne refait rien tant que l'échéance de la carte et le seuil de la règle ne changent pas ; si l'échéance de
la carte change, ou si le nombre de jours de la règle change, elle peut agir de nouveau. Une carte sans échéance, une
carte à étapes, archivée ou supprimée est ignorée. Une règle d'échéance **ne change jamais l'échéance elle-même** et
**ne réveille aucune règle d'événement**. Elle n'agit pas — et la phrase « Règles d'échéance non appliquées sur N
cartes » le dit à l'écran, sans rien écrire au Journal — quand les automatisations sont en pause, quand le projet est
clos, archivé ou reçu en lecture seule, ou quand le projet est **prêté depuis ce poste** : une règle d'échéance ne
confirme **jamais** à votre place un projet prêté, et ne vous ouvre aucune fenêtre ; elle reprend dès que le projet
est revenu, à la prochaine ouverture de son tableau. Quand vous levez la pause, les règles d'échéance font leur tour
tout de suite. Les actions d'une règle d'échéance comptent dans les 100 actions par heure ; si le plafond coupe le
tour, les cartes restantes seront traitées à la prochaine ouverture. Application fermée, rien ne se passe : à
l'ouverture suivante, une règle « est dépassée » traite une seule fois les cartes devenues en retard entre-temps,
alors qu'une règle « est aujourd'hui » ne voit que les cartes dont l'échéance tombe ce jour-là (une journée où
l'application n'a pas été ouverte est donc manquée).

**Règles d'échéance : « dans N jours de travail ».** Cette règle compte les **jours de travail** qui restent, du jour de la carte au jour d'échéance, **les deux compris**, selon les jours de la **personne nommée responsable de la carte** (rubrique « Mes jours de travail »), sinon ceux de l'équipe. Exemple : semaine du lundi au vendredi, échéance un lundi : « dans 3 jours » agit le **jeudi**. La règle agit dès que ce nombre vaut N **ou moins**, y compris 0 (échéance un jour non travaillé) : une règle n'est donc jamais manquée un jour où l'application est fermée. « Dans 1 jour » n'agit ainsi que le jour d'échéance, s'il est travaillé, comme « aujourd'hui ». La règle agit aussi **après l'échéance**, une seule fois, si elle existait déjà avant l'échéance (une règle créée après n'agit pas sur les cartes déjà en retard) : elle peut donc agir au même tour qu'une règle « est dépassée ». « Est aujourd'hui » et « est dépassée » restent des comparaisons de dates. C'est le **serveur** qui refait le compte, avec les jours qu'il lit lui-même : un calendrier venu de l'écran n'est jamais cru. Si les jours de travail ne se lisent pas depuis ce poste, la règle « dans N jours » n'agit pas et la phrase « Les règles « dans N jours » n'ont pas agi » le dit. **Limites actuelles** : chaque jour compté prend le rythme en vigueur ce jour-là (celui d'une personne comme celui de l'équipe, tous deux datés) ; les rappels, les messages, les boutons d’échéance, l'échéance d'un prêt (jamais avec les jours d'une personne : voir le chapitre 16), la charge, le planning et les écarts des références comptent aussi ces jours ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier. **Projet emprunté** : un projet que l'on vous a prêté compte avec les jours de travail portés par le prêt (ceux de l'équipe qui prête et des personnes nommées dans le projet), et avec eux seuls : aucun jour noté sur votre poste n'y sert, pas même les vôtres (un prêt fait avant cette mise à jour n'en porte aucun : voir le chapitre 16). Cela vaut pour les règles d'échéance, les rappels, les messages, les boutons, l'échéance qui se répète, l'échéance des cartes qui se répètent, la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références ; la charge partagée du portefeuille compte un projet emprunté avec les jours portés par le prêt, comme sa rubrique « Charge » (la capacité de chaque personne et les jours dits sous chaque nom restent ceux de votre Espace de travail ; voir le [chapitre 16](16-partage-de-projet.md), « Jours de travail portés par un prêt »).

**Au Journal.** Chaque exécution laisse deux lignes : sur la carte, « Une règle automatique a agi sur cette carte » (sans nom ni nombre) ; sur la règle, « Une règle automatique a été appliquée » avec **le nom de la règle**. Les écritures ordinaires que la règle fait (déplacer, étiqueter, cocher) restent vos écritures. Écrire, changer, désactiver, mettre de côté ou remettre une règle laisse aussi une ligne.

**Mettre de côté, jamais supprimer.** Une règle mise de côté sort de la liste et se **remet en service** ; une règle désactivée reste écrite. Rien n'est supprimé. **Copier un tableau ou un projet ne copie pas les règles** (une copie qui agirait toute seule dès son ouverture surprendrait) ; elles voyagent avec le **fichier du projet** et le prêt, puisque c'est le même projet. Une exécution **ne s'annule pas d'un clic** : si une règle a rangé une carte à tort, remettez-la à la main (ou désactivez la règle).

## Un tableau avec dates et responsable

**Où.** Sur la page « Projets », le bouton **« Nouveau tableau »** (sous **Autres façons de créer**, juste sous « Nouveau projet ») ouvre un champ : tapez un nom, puis
Entrée. Un tableau **est** un projet de la méthode « Tableau libre » (dernière version, 1.2.0) : il apparaît dans « Projets » avec les
autres, et il est créé **vide** (« Commencer avec À faire, En cours, Fait » est proposé sur le tableau). Un nom vide est refusé, un nom de
plus de 200 signes aussi (il n'est jamais coupé). Échap ou « Annuler » ferme le champ.

**Les trois champs.** Dans la fiche de la carte : **Responsable** (un seul nom libre), **Début** et **Échéance**, tous facultatifs. Ils
se voient sur la carte, dans la fiche, dans la **Liste**, le **Calendrier** (la carte est placée à son échéance ; une carte qui n'a
qu'un début n'y figure pas), le **Planning** (une barre du début à l'échéance) et dans les filtres du tableau (« Cette semaine », par
personne).

**Ce que l'échéance ne fait pas.** Elle est une information de la carte, rien de plus : elle **ne change ni l'avancement, ni aucun
nombre, retard ou alerte du tableau de bord, ni les rappels et la notification du projet, ni la liste des projets, ni le
portefeuille, ni l'agenda exporté**. Le tableau reste un outil facultatif : ses cartes ont **leurs propres rappels**, à part, décrits
dans « Rappels des cartes du tableau » (le groupe « Cartes du tableau » du bouton « Rappels » et une notification par jour).
**Ce qui montre ces dates sans les compter :** l'encart « Cartes » du tableau de bord (il écrit la date et le responsable de chaque
carte et les range par date), l'encart « Prochaine action » (il écrit le responsable) et, sur votre geste et après votre accord,
l'envoi du contexte à un assistant IA, qui peut citer ces dates. **Dépendances** et **Références de planning** lisent aussi ces dates,
mais seulement si vous employez ces fonctions.

**« Échéance dépassée ».** Quand l'échéance d'une carte est passée, la carte l'écrit en toutes lettres. C'est une
**indication du tableau**, pas le retard du projet : elle disparaît dès que vous cochez la case « Terminé » de la
carte, et le filtre « En retard » retient ces cartes tant qu'elles ne sont pas cochées. Elle n'est pas montrée dans le
Calendrier ni dans le Planning. **Cela va avec ce que dit la section précédente** : une carte cochée reste « en retard
» seulement quand son échéance est une échéance de tâche ; sur ce tableau, rien n'est « en retard » pour le projet.

**Le responsable.** Le responsable est un nom libre.

**Un tableau déjà créé.** Il reste en version 1.0.0 (sans ces champs) tant que vous n’acceptez pas le changement de version : « Fiche projet »,
**Version de la méthode**. L'examen annonce « aucune valeur retirée » ; le retour à la 1.0.0 est possible, mais une fois des dates saisies
il retirerait ces valeurs et le dit avant d'agir.

**Limites.** Pas d'heure d'échéance, un seul responsable par carte, un début après l'échéance est accepté.

## Rappels des cartes du tableau

Les cartes d’un tableau (Kanban) ont **leurs propres rappels**, à part de ceux du projet : le Kanban est un outil facultatif, il ne
fait jamais avancer le projet.

**Quelles cartes.** Celles d’un type qui **ne suit pas d’étapes** et qui figure dans une vue Kanban, avec une
**échéance en « date »** (c’est le cas d’un « Tableau libre »), **y compris dans un projet à étapes dont la méthode
contient un tel type**. Elles sont rappelées quand l’échéance est **passée** (« En retard ») ou **proche** (« Échéance
proche », de aujourd’hui jusqu’à l’avance choisie). Le début d’une carte et son responsable ne comptent pas :
toutes les cartes sont rappelées. Une carte reste « en retard » tant qu’elle n’est pas cochée «
Terminé », archivée ou supprimée.

**Où.** Dans le panneau « Rappels du jour », un groupe **« Cartes du tableau (N) »** est placé **sous** les groupes du projet, avec
deux listes, « En retard » et « Échéance proche » (une liste vide n’est pas affichée). Chaque ligne donne la référence, le titre, le
projet et l’échéance en toutes lettres ; un clic ouvre la fiche de la carte. Le nombre du bouton **« Rappels » ne change pas** : il
compte les rappels du projet. Quand au moins une carte est à regarder, un **second nombre « Cartes N »** apparaît à côté ; il n’est
jamais additionné au premier, et le nom du bouton lit les deux (« Rappels du jour : 2 ; cartes du tableau : 2 »). La phrase « Rien à
signaler aujourd’hui. » ne s’affiche que s’il n’y a ni rappel du projet, ni carte, ni lecture sautée.

**Les deux réglages** (dans le même panneau, zone « Cartes du tableau », valables pour **ce poste**) :

- **Notification des cartes du tableau** : une case, **cochée au départ**, sauf si vous aviez déjà coupé la « Notification de bureau » des
  rappels (la nouvelle suit alors votre choix tant que vous n’avez pas coché ou décoché la vôtre) ;
- **Me prévenir** : « le jour même », « 1 jour avant », « 3 jours avant » (au départ, comme les échéances proches du projet),
  « 7 jours avant ». C’est une liste déroulante : Tab pour l’atteindre, les flèches pour changer.

Il n’y a pas de réglage par tableau, par carte ni par heure. Le panneau le dit : « Cette notification s’affiche une fois par jour, au
lancement de l’application ou au passage de minuit si elle reste ouverte. Elle ne dit que des nombres, jamais le titre d’une carte. » et
« Elle est indépendante de la notification de bureau des rappels : le même jour, vous pouvez recevoir les deux. »

**La notification.** « Project OS · Cartes du tableau » : par exemple « 2 cartes en retard, 1 carte à échéance proche ». Elle part **une
fois par jour et par Espace de travail**, au premier moment de la journée où l’application est ouverte (au lancement, ou au passage de minuit si
elle reste ouverte), **seulement s’il y a quelque chose à signaler**. Elle ne contient que des nombres. **Rien n’est envoyé application
fermée** : aucun service, aucun démarrage automatique. Elle est **séparée** de la notification des rappels du projet : le même jour, vous
pouvez recevoir les deux. Si le poste ne sait pas afficher de notification, une phrase le dit à l’écran.

**Ce que ces rappels ne font pas.** Ils **ne changent aucun nombre, retard ni alerte** du tableau de bord, de « Mon
travail », de la liste des projets, du portefeuille ni de l’agenda exporté, ni les rappels du projet. **Ne rappellent
rien** : une carte cochée « Terminé », une carte archivée (voir « Archiver une carte »), une carte supprimée, une
carte d’un projet clos ou archivé. Les tâches des types qui **suivent des étapes**, ou dont la
méthode range l’échéance comme une **échéance de tâche** (cochées « Terminé » comprises), **restent dans les rappels
du projet** : une carte n’est jamais comptée deux fois. **L’encart « Cartes » du tableau de bord, les références de
planning et les dépendances montrent la date d’une carte** (sans la compter), comme le dit la section « Un tableau
avec dates et responsable ».

**Limites.** Pas d’heure, pas de report ni d’acquittement, ni courriel ; un seul délai pour tout le poste.

## Imprimer un tableau en colonnes

Dans le menu du tableau, **« Imprimer en colonnes… »** écrit un fichier PDF en paysage où chaque colonne du tableau est une colonne de la page. Les colonnes sont imprimées **cinq par cinq** : un tableau titré « Colonnes 1 à 5 », puis, dessous, « Colonnes 6 à 10 », et ainsi de suite (« Colonne 6 » quand il ne reste qu'une colonne). Chaque carte porte son **numéro**, son **titre** et son **échéance** écrite en date lisible (« 15 octobre 2031 ») ; une colonne plus courte laisse des cases vides. Aucun saut de page n'est forcé entre deux tableaux : ils s'enchaînent tant que cela tient sur la page.

**Ce que le PDF contient : ce que l'écran montre.** La fenêtre le dit avant le clic : « Seront imprimées : 12 cartes dans 4 colonnes. »
- les cartes **masquées par le filtre** ne sont pas imprimées (la fenêtre donne leur nombre quand un filtre est actif) ;
- les cartes **archivées** ne sont pas imprimées ;
- les colonnes **repliées** sont imprimées (replier n'est pas filtrer).

On imprime 30 colonnes, 500 cartes par colonne et 2 000 cartes au plus à la fois ; au-delà, la fenêtre le dit et propose de filtrer. S'il n'y a aucune carte à imprimer, elle le dit aussi.

**Où est le fichier.** Vous choisissez l'emplacement dans la fenêtre d'enregistrement du système. L'impression ne remplace un fichier existant que si vous l'avez confirmé dans cette fenêtre ; elle n'écrit jamais dans le dossier de l'Espace de travail.

**Ce qui ne change pas.** L'impression est une lecture : aucune carte, aucun nombre, aucun événement du Journal ne
change. Elle est offerte aussi sur un projet clos ou archivé, pas sur une copie reçue en lecture seule.
