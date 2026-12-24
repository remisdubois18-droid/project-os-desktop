# 21. Ma journée et rappels

[Retour au sommaire](README.md)

## Rappels et notifications

Le bouton **Rappels**, dans la barre de gauche (en haut à droite dans une petite fenêtre), affiche le nombre de rappels du jour. Il ouvre le panneau
« Rappels du jour », qui donne la date en toutes lettres puis les éléments à regarder, en cinq groupes (un groupe vide
n’est pas affiché) :

- **En retard** : les éléments ouverts dont l’échéance est passée, ceux qui sont bloqués en premier ;
- **Jalons** : les jalons de la méthode proches ou dépassés, et la sortie de l’étape courante quand sa date prévue est
  dépassée ou proche (sans date prévue, rien) ;
- **Réunions** : celles d’aujourd’hui et du prochain jour de travail, ni tenues ni annulées ;
- **Échéances proches** : aujourd’hui et les 3 jours de travail suivants ;
- **Décisions à prendre** : les décisions encore ouvertes.

Ces cinq groupes sont ceux **du projet** ; les cartes d’un tableau ont leur propre groupe, sous eux (voir « Rappels
des cartes du tableau »). Un élément n’apparaît qu’une fois, dans le premier groupe qui le concerne. Chaque ligne
donne la référence, le titre, le projet et l’échéance en toutes lettres (« en retard de 3 jours de travail », «
aujourd’hui », « demain », « dans 3 jours de travail ») ; un clic ouvre l’élément (ou la rubrique « Étapes et jalons
»). Échap ferme le panneau. Un élément supprimé n’est pas compté ; restauré, il l’est de nouveau.

**Les nombres de jours sont des jours de travail.** « Dans 3 jours de travail » compte les jours travaillés
d’aujourd’hui à l’échéance, les deux compris (échéance le lundi 10, aujourd’hui le jeudi 6 : jeudi, vendredi, lundi) ;
« en retard de N jours de travail » compte les jours travaillés après l’échéance jusqu’à aujourd’hui, sans aucun
nombre tant qu’aucun jour travaillé n’a suivi l’échéance. « En retard » ne change pas : c’est toujours une échéance
passée. Une échéance qui tombe un jour non travaillé le dit (« tombe un jour non travaillé ») et sa date n’est jamais
déplacée. Les jours comptés sont ceux de la personne écrite dans « Responsable », sinon ceux de l’équipe ; il en va de
même pour les cartes du tableau (« Me prévenir » compte aussi des jours de travail) et pour les retards des
communications (« 3 jours de travail de retard »). Si vos jours de travail ne peuvent pas être lus, le panneau le dit et les nombres restent en jours du
calendrier. La préparation de réunion et les durées d’étape restent en jours du calendrier.

Dans le même panneau, **Réglages des rappels** : la case **Notification de bureau** (l’interrupteur), deux choix,
**Une fois par jour à 9 h** (par défaut ; l’heure se règle dans la liste, de 0 h à 23 h : une notification par jour et
par Espace de travail, dès que l’heure est atteinte ; si l’application est lancée plus tard, aussitôt) et **Au lancement de
l’application** (une notification à chaque lancement), puis la case **Garder Project OS dans la zone de notification et le
lancer à l’ouverture de session Windows** (cochée par défaut). « Ce réglage vaut pour ce poste. » Hors de l’application de
bureau, ces réglages sont grisés.

À savoir :

- **Les rappels arrivent même fenêtre fermée.** Avec la case de la zone de notification cochée, la croix de la fenêtre la
  range dans la zone de notification (près de l’horloge) au lieu de quitter : rien n’est perdu, et un message le dit la
  première fois. Un clic sur l’icône rouvre la fenêtre ; clic droit, puis **Quitter Project OS**, ou **Fichier > Quitter**,
  ferme vraiment l’application. À l’ouverture de votre session Windows, Project OS démarre sans fenêtre et rouvre votre
  dernier Espace de travail : la notification du jour arrive à l’heure réglée. Décochez la case pour revenir à l’ancien comportement
  (la croix quitte, rien ne démarre avec Windows, rien n’est rappelé application fermée). Aucun service ni tâche planifiée
  n’est installé, et rien n’est envoyé hors de ce poste.
- Quand l’Espace de travail demande son mot de passe, Project OS montre sa fenêtre à l’ouverture de session pour que vous le saisissiez ;
  il reste ensuite ouvert dans la zone de notification, jusqu’à ce qu’il se verrouille (voir « Verrouillage automatique », page
  Espace de travail et sauvegarde). Si le mot de passe n’est pas saisi à l’heure du rappel, une seule
  notification vous y invite, sans aucun nombre : « Ouvrez Project OS et saisissez le mot de passe de l’Espace de travail pour voir vos
  rappels du jour. »
- La notification de bureau ne contient que des nombres (par exemple « 1 élément en retard, 1 échéance proche »), jamais
  un titre : les titres ne se lisent que dans l’application. Elle ne compte jamais les cartes d’un tableau, qui ont la leur.
- Les rappels **du jour** ne se reportent pas : leur liste est recalculée à chaque lecture. Les rappels que **vous** posez se
  reportent (voir « Me le rappeler »). Aucun courriel n’est envoyé.
- Le réglage vaut pour ce poste.

### Me le rappeler

Vous choisissez vous-même quand un élément doit revenir devant vous.

- **Depuis une fiche.** Cliquez sur **Me le rappeler**, puis choisissez : dans 1 heure, demain, lundi, la veille ou le jour de
  l’échéance, ou une date et une heure. Vous pouvez ajouter une note.
- **Sans élément.** Dans le panneau **Rappels**, cliquez sur **Nouveau rappel** et écrivez ce qu’il faut vous rappeler.

À l’heure choisie, Project OS vous prévient, et le rappel passe en tête du panneau. Cliquez sur **Fait** quand c’est réglé, ou sur
**Plus tard** pour le reporter. Un clic sur le titre ouvre l’élément.

À savoir :

- Un rappel posé par rapport à l’échéance la suit : si la date change, le rappel change aussi. Il attend si
  l’échéance est retirée, si l’élément est terminé ou si le projet n’est plus en cours.
- La notification donne un nombre, jamais un titre ni votre note. Elle dépend de la case **Notification de bureau**.
- Si l’Espace de travail est verrouillé à l’heure choisie, une notification vous invite à l’ouvrir. Si Project OS est fermé, le
  rappel vous attend à l’ouverture suivante.
- Vos rappels sont personnels : ils n’apparaissent ni dans l’historique d’un projet, ni dans le fichier d’un projet.

### Pour vous

Dans le panneau du bouton **Rappels**, après les rappels du jour, la section **Pour vous** liste ce qui vous concerne directement :

- les **commentaires qui vous mentionnent** (« Paul vous a mentionné ») ;
- les **actions qu’une autre personne vous a assignées** : à la création, ou quand un champ « personne » d’une action (par exemple
  « Responsable ») prend exactement votre nom (« Paul vous a désigné ») ; si le champ passe ensuite à un autre nom, la ligne
  disparaît ;
- les **commentaires d’une autre personne sur une action qui vous désigne** (« Paul a commenté un élément qui vous désigne »).

Vos propres gestes n’y figurent jamais. Un commentaire supprimé, ou une mention retirée en modifiant le commentaire, ne vous
concerne plus. Chaque ligne ouvre l’élément. Les lignes que vous n’avez pas encore vues sont marquées **« Nouveau »** et comptées à
côté du bouton (« Pour vous 2 ») ; **Tout marquer comme vu** les marque vues. Ce compteur est **à part** : le nombre du bouton
« Rappels » ne change pas. Dans une [équipe](17-equipe.md), une notification de l’ordinateur dit combien de nouveautés arrivent quand vous
êtes dans une autre fenêtre.

À savoir :

- **Tout est calculé à partir de l’historique** (les 14 derniers jours, et au plus les 200 derniers changements de chaque
  projet actif) ; rien n’est envoyé hors du poste. Seule la marque « vu » est gardée, **sur ce poste** : elle n’entre pas
  dans le fichier d’un projet.
- **Sur un poste seul, « Pour vous » est normalement vide** : tous les gestes y sont les vôtres (sauf un projet reçu d’une
  autre personne).
- Si la liste des personnes ne peut pas être lue, les mentions ne sont pas comptées, et le panneau le dit.
- Une action dont la création est plus ancienne que la période lue n’est reconnue comme vous désignant que si un changement de
  son champ « personne » a été lu dans la période : rien n’est deviné.
- Si la marque « vu » ne peut pas être lue, toutes les lignes sont montrées comme nouvelles, et le panneau le dit.
- **Visas d’un document** : « Pour vous » montre aussi une ligne quand une autre personne vous **demande votre visa** (vous
  êtes relecteur nommé, le circuit est ouvert et vous n’avez pas encore visé) et quand un relecteur **pose ou change son
  visa** sur un circuit que vous avez ouvert. La ligne ouvre la fiche du document. Un circuit clos ou retiré ne demande plus rien ; un circuit dont l’ouverture est
  plus ancienne que la période lue ne fait pas de ligne. Voir « Visas d’un document » (guide des documents).

## Mon travail : « À faire cette semaine »

L’écran d’arrivée **Mon travail** montre, avec les retards, les éléments de la semaine : ceux du jour sous **À faire aujourd’hui**, les
autres sous **Plus tard cette semaine**. Cette famille compte les éléments **non terminés** dont l’**échéance** tombe **aujourd’hui ou dans les six jours
suivants** (jours du calendrier, la même fenêtre que « Réunions de la semaine »). Un élément déjà **en retard** n’y figure pas :
il vient en tête, avec son nombre de jours de retard. Un élément **bloqué** n’y figure pas non plus : il est montré au-dessus,
avec les blocages. Un élément sans échéance, terminé ou annulé n’y figure pas non plus ; une date de réunion
n’est pas une échéance.

Le bouton **Ce qui me concerne** n’y garde que les éléments qui vous sont attribués ; **Tous mes projets** montre ceux de tous vos
projets actifs. Chaque ligne donne la référence, le titre, le projet, la personne et l’échéance ; un clic ouvre la fiche.
Au-delà de douze lignes, **Voir les N éléments** ouvre la liste complète. L’encart se masque, se déplace ou se remet en place
par **Personnaliser** comme les autres ; une disposition enregistrée avant son arrivée le reçoit en dernière position.

Sous la liste, **À venir (30 jours)**, replié à l’ouverture, montre les échéances qui suivent la semaine, jusqu’à trente jours ;
**Tous mes éléments ouverts** (« Tous les éléments ouverts » en « Tous mes projets ») ouvre la liste de tous les éléments à
échéance non terminés : en retard, à venir, plus lointains ou sans date. Le panneau **Rappels** dit de quoi est fait son nombre
(« 3 en retard, 1 jalon… ») : il compte tous vos projets actifs, pas seulement ce qui vous concerne.

Dans **Décisions à prendre**, chaque décision dit son **décideur** et sa **date attendue** ; un projet à étapes y ajoute une ligne
**fin d’étape à décider** (jalon de l’étape en cours, décideur attendu, date prévue), qui ouvre « Étapes et jalons ». « Ce qui me
concerne » y montre aussi les décisions dont vous êtes le décideur : c’est un affichage, il ne change aucun droit.

L’encart **Jalons à surveiller**, placé juste après « Décisions à prendre », dit quel jalon risque de glisser : jalon
**dépassé**, jalon **proche** (mêmes jours que le centre « Rappels »), fin d’étape dépassée ou proche, et jalon
**menacé par un prédécesseur en retard** (même conflit que la rubrique « Dépendances ») ; chaque ligne donne le projet
et le responsable, et le prédécesseur s’ouvre depuis la ligne. Chaque ligne dit aussi l’échéance en toutes lettres,
comme le centre « Rappels » : « dans 3 jours de travail », « demain », « au prochain jour de travail », « en retard de 2
jours de travail »… Ce sont les jours de travail de la personne responsable du jalon, sinon ceux de l’équipe ; s’ils ne
se lisent pas, l’échéance est comptée en jours du calendrier, et l’encart le dit.

Une fiche ouverte depuis « Mon travail » (une ligne d’un encart, la liste complète ou un panneau) vous y ramène quand vous la fermez ; si
des modifications ne sont pas enregistrées, « Quitter sans enregistrer ? » est posée une seule fois. Si vous passez de cette fiche à une
autre, ou si vous ouvrez une fiche depuis le projet, vous restez sur le projet. Une fin d’étape ouvre « Étapes et jalons » du projet, sans
retour.
