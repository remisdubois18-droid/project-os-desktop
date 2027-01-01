# 20. Planning et calendrier

[Retour au sommaire](README.md)

Ces deux vues montrent les dates de votre projet.

| Vue | Où la trouver, dans le menu du projet | À quoi elle sert |
|---|---|---|
| **Planning** | Volet **Planning**, rubrique **Planning** | Voir les durées, les retards et ce qui s’enchaîne |
| **Calendrier** | Volet **Tâches**, rubrique **Calendrier** | Voir ce qui tombe tel jour, ajouter un élément, changer une date |

Une date changée dans une vue change partout : dans l’autre vue, dans la liste et dans la fiche.

La méthode du projet choisit ce que chaque vue montre. Avec la **Méthode simple**, le Planning montre les actions et les mises en production.
Le Calendrier y ajoute les réunions. Si une de ces rubriques manque, la méthode ne la prévoit pas (voir le [chapitre 3](03-methodes-studio.md)).

Le Planning a quatre affichages. Vous passez de l’un à l’autre avec les boutons en haut à droite :

- **Frise** : une lecture rapide, sans risque de déplacer une barre. C’est l’affichage de départ.
- **Gantt** : les liens entre les tâches, et des barres que vous déplacez.
- **Réseau** : une case par tâche, reliée à celles qui l’attendent, sans échelle de temps.
- **Équipe** : une ligne par personne, avec ses tâches et ses absences.

Ce chapitre décrit la frise, puis le calendrier. Le Gantt, le réseau, l’affichage **Équipe**, le déroulé heure par heure et les sprints viennent plus bas.

## Lire la frise

La frise dessine une ligne par élément, sous un calendrier qui défile.
Elle s’ouvre sur aujourd’hui, ou sur la tâche la plus proche si rien n’est prévu à cette période.

![La frise par semaine : une ligne par tâche, un retard, aujourd’hui](images/img-frise.webp)

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| Une barre | Un élément, de son début à son échéance. S’il n’a qu’une date, la barre dure un jour. |
| Un losange | Un jalon, par exemple une mise en production |
| Le trait vertical | Aujourd’hui |
| Du jaune | Un retard, avec son nombre de jours. Un trait jaune va de l’échéance à aujourd’hui. |
| Du rouge et une main | Un élément bloqué, avec son statut. S’il est aussi en retard, seul le blocage est écrit. |
| Une barre verte | Un élément terminé |
| Une barre grise | Un élément annulé |

- Cliquez un titre ou une barre pour ouvrir la fiche.
- Passez la souris sur une barre pour lire ses dates.
- **Filtrer** ne garde que les éléments choisis, comme dans le Kanban (voir le [chapitre 19](19-kanban.md)).
- **Non planifiés**, sous la frise, liste les éléments sans date. Cliquez-en un pour lui donner une date.
- **+ Action**, en haut à droite, crée une action. Donnez-lui un début ou une échéance pour la voir ici.

**À savoir :**

- Selon la méthode, le bouton de création s’appelle autrement, par exemple **+ Tâche**.
- Les jalons de la rubrique **Étapes et jalons** ne sont ni dans la frise, ni dans le calendrier. Le Gantt les montre.
- Pour vos propres jalons, par exemple une livraison, ajoutez le type **Jalon** à votre méthode (voir le [chapitre 3](03-methodes-studio.md)).

### Changer l’échelle et regrouper

Le bouton **Affichage**, à côté de **Filtrer**, règle la frise. Il paraît dès qu’un élément a une date.

1. Cliquez **Affichage**.
2. Sous **Échelle du temps**, choisissez **Automatique**, **Par jour**, **Par semaine** ou **Par mois**.
3. Sous **Regrouper par**, choisissez **Aucun regroupement**, **Responsable**, **Étiquette** ou **Colonne**. Un champ **Plusieurs
   personnes** de la méthode y est aussi : l’élément paraît alors sous chaque personne.

Le bouton rappelle ensuite vos choix, par exemple « Affichage · Par semaine · Responsable ».

**À savoir :**

- **Automatique** montre des jours jusqu’à 120 jours, des semaines jusqu’à un an, puis des mois.
- Un choix impossible reste inactif et dit pourquoi : par exemple, une échelle trop fine pour un projet de plusieurs années.
- La date placée au bord gauche ne bouge pas quand vous changez d’échelle.
- Chaque groupe donne son nombre d’éléments : « Responsable : Camille Martin · 4 éléments ».
  Le dernier réunit le reste, par exemple **Sans responsable**.
- Un élément qui porte deux étiquettes paraît dans deux groupes. Un tableau exporté ne l’écrit qu’une fois.
- **Colonne** range les éléments comme dans le Kanban de la méthode. Il en faut un seul, qui contient tout ce que montre le Planning.
  C’est le cas avec le **Tableau libre**, pas avec la **Méthode simple**.
- La frise s’exporte en PDF, avec votre échelle, votre regroupement et votre filtre (voir le [chapitre 4](04-projets-vues.md)).

### Voir les jours non travaillés

Quand l’échelle est en jours, la frise montre les jours où l’on ne travaille pas :

- **En gris**, de haut en bas : les jours où l’équipe ne travaille pas.
  Sans réglage, ce sont le samedi, le dimanche et les jours fériés.
- **En hachures**, sur une barre : les jours où le responsable ne travaille pas. S’il n’a rien noté, ce sont ceux de l’équipe.

Une demi-journée est marquée sur la moitié de la case. Passez la souris sur une barre pour lire la liste de ces jours.

Un jalon posé un jour non travaillé porte la mention **Jour non travaillé** à côté de son titre, à toutes les échelles.
Sa date n’est pas déplacée.

**À savoir :**

- Ces jours se règlent dans **Mes jours de travail** (voir le [chapitre 13](13-jours-de-travail.md)).
- Le lien **Que montrent les jours grisés ?**, sous la frise, rappelle la règle.
- Si les jours de travail ne peuvent pas être lus, une phrase le dit et rien n’est grisé.

## Lire le calendrier

Le calendrier range chaque élément au jour de son échéance. Une réunion ou une mise en production est à sa date.

![Le calendrier du mois : tâches, réunions, un retard et une absence](images/img-calendrier.webp)

Trois boutons changent l’affichage :

- **Mois** : une case par jour.
- **Semaine** : du lundi au dimanche, avec plus de place dans chaque case.
- **Liste** : les échéances du mois, jour par jour.
  Chaque ligne donne la personne en charge, le début s’il y en a un, puis le statut, le blocage ou le retard.

Les boutons ‹ et › changent de mois ou de semaine. **Aujourd’hui** revient au jour courant.
Quand vous changez d’affichage, vous restez à la même période.

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| Une pastille | Un élément, au jour de son échéance. Le trait à gauche a la couleur de son type, donnée par la légende en haut. |
| Une barre sur plusieurs jours | Un élément, de son début à son échéance |
| Le mot **Jalon** | Un jalon, par exemple une mise en production |
| Du rouge et une main | Un élément bloqué, même s’il est aussi en retard |
| Du jaune | Un retard, avec son nombre de jours |
| Un titre barré ou une barre verte | Un élément terminé ou annulé |
| Une case grisée | Un jour que l’équipe ne travaille pas. Un jour férié porte son nom. Les jours d’un autre mois sont aussi un peu gris. |
| Des initiales entourées de pointillés | Un responsable absent ce jour-là. Passez la souris dessus pour lire son nom. |

- Cliquez une pastille, une barre ou une ligne pour ouvrir la fiche.
- **+3 autres** paraît quand la case est pleine. Cliquez dessus pour voir tous les éléments du jour. **Échap** referme la liste.
- **Filtrer** agit sur les trois affichages, et sur la liste du jour.

**À savoir :**

- Un élément sans échéance ni date n’est pas placé. S’il n’a qu’un début, vous le voyez dans le Planning.
- Le nombre d’éléments absents est écrit en haut : « 2 éléments sans date non affichés ».
- Les absences montrées sont celles des responsables des éléments de ce calendrier.
- Le jour de repos habituel d’un temps partiel n’est pas une absence. Il n’est pas montré ici.
- **Exporter…** prend tous les mois, pas seulement celui que vous voyez.

### Ajouter un élément

L’ajout se fait en **Mois** ou en **Semaine**.

1. Passez la souris sur un jour, puis cliquez le bouton « + » qui paraît.
2. Si une liste est proposée sous le titre, choisissez le type : action, réunion…
3. Cliquez dans la case du titre et tapez-le.
4. Appuyez sur **Entrée**.

L’élément est créé à cette date. **Annuler**, sous le calendrier, le met à la corbeille.
Avant **Entrée**, la touche **Échap** referme sans rien créer. Au clavier, **Tab** mène au bouton « + » du jour courant.

Pour un élément de plusieurs jours, glissez la souris sur des jours vides, du premier au dernier.
Le début et la fin sont remplis. Il reste à taper le titre.

Pour remplir toute la fiche dès le départ, utilisez plutôt les boutons en haut à droite, comme **+ Action** et **Autre élément…**.

## Glisser une date dans le calendrier

En **Mois** et en **Semaine**, vous changez une date sans ouvrir la fiche.

- **À la souris** : glissez l’élément sur un autre jour. Une barre se prend par n’importe quel jour, et ce jour suit la souris.
  Prise avant son dernier jour, une barre qui finissait un samedi ou un dimanche finit ensuite un jour de travail.
- **Au clavier** : placez-vous sur la pastille. **Alt + ←** ou **Alt + →** la déplace d’un jour.
  **Alt + ↑** ou **Alt + ↓** la déplace d’une semaine.

Pour changer la durée :

- **À la souris** : tirez le bord de début ou le bord de fin de la barre. **Échap** abandonne.
- **Au clavier**, sur la pastille : **Alt + Maj + →** ou **Alt + Maj + ←** déplace la fin d’un jour.
  **Alt + Maj + ↓** ou **Alt + Maj + ↑** la déplace d’une semaine.

Une barre coupée par la fin de la semaine se prend par chacun de ses morceaux.

Une phrase confirme la nouvelle date, sous le calendrier. **Annuler** remet l’ancienne. **Ctrl + Z** aussi, puis il défait les gestes d’avant, dix au plus.
Au clavier, si la pastille sort de la période affichée, la phrase le dit aussi.

### Ce qui bouge avec la date

- **La date choisie** est gardée telle quelle, même un jour non travaillé. Une phrase vous prévient.
- **Le début** suit : la durée reste la même, en jours de travail du responsable, sinon de l’équipe.
- **Les éléments qui en dépendent** ne bougent pas seuls. Si leur lien n’est plus respecté, une phrase donne leurs références.

Cliquez alors **Repousser les suivantes** :

- Chaque élément est repoussé juste assez, avec la même durée. Rien n’est avancé.
- Un élément commencé, terminé, annulé ou tenu par une date imposée ne bouge pas.
- Un seul **Annuler** remet toutes les dates.

**À savoir :**

- Une réunion et un jalon ne s’allongent pas. Un parent suit ses sous-éléments. Une phrase le dit.
- Au clavier, pour changer le début : allongez l’élément, puis déplacez-le.
- **Annuler** ne touche pas à une date que quelqu’un a changée entre-temps, et le dit.
- Chaque changement figure dans l’historique du projet.
- Dans un projet clôturé ou archivé, ou sans le droit de modifier, rien ne se glisse ni ne s’ajoute. Une phrase le dit sous le calendrier.

## Ce que l’application retient

- L’échelle et le regroupement de la frise, l’affichage et le jour du calendrier restent en place quand vous changez de rubrique.
  Ils reviennent au départ si vous changez de projet ou fermez l’application.
- Le choix entre **Frise**, **Gantt**, **Réseau** et **Équipe** est gardé pour chaque projet, jusqu’à la fermeture de l’application.
- Ces choix sont pour vous seul. Ils ne changent rien dans le projet.

## Le Gantt

Le Gantt montre ce qui s’enchaîne et ce qui décide de la date de fin. Vous y changez les dates, les durées et les liens.

Pour l’ouvrir, cliquez **Gantt**, en haut à droite du Planning. Il s’ouvre sur aujourd’hui. Si toutes les tâches sont
à venir, il commence à la première.
Un tableau donne une ligne par élément. À droite, des barres montrent les dates.

![Un Gantt : tâches liées, chemin critique, retard, marges et jalon](images/img-gantt.webp)

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| Une barre | Un élément, de son début à sa fin |
| Un losange | Un jalon. Ceux des étapes sont verts et se changent dans la rubrique **Étapes et jalons**. |
| Une flèche entre deux barres | Une dépendance : une tâche en attend une autre |
| Une barre rouge, et une main dans le tableau | Un élément bloqué |
| Un trait jaune après la barre | Un retard, de la fin prévue à aujourd’hui. Le tableau donne le nombre de jours. |
| Une barre verte | Un élément terminé |
| Une barre grisée, un titre barré | Un élément annulé |
| Un bord épais et un « ! » sur la barre | Un élément critique : il n’a aucune marge |
| Un trait sombre en bas de la barre | La part déjà faite |
| Un trait pointillé après la barre | La marge : le retard possible sans repousser la fin |
| Une flèche vers le bas | Une date limite, verte si elle est tenue, rouge si elle est dépassée |
| Un « ! » rouge dans le tableau | Une date limite dépassée, ou une contrainte de date qui n’est pas tenue |
| Une barre grise sous la barre | Les dates de la référence choisie |
| Des hachures | Un jour que l’équipe ne travaille pas. Elles paraissent quand l’échelle est en jours. |

Le tableau ne montre qu’une marque par ligne, la plus grave.

- **Aujourd’hui**, au-dessus du diagramme, ramène à la date du jour.
- **Filtrer** agit aussi sur le Gantt.
- **Comment lire le planning ?**, sous le diagramme, rappelle ces règles à l’écran.
- **Exporter…** enregistre un tableau. Pour un dessin à imprimer, voyez « Imprimer le Gantt », plus bas.
- **Non planifiés**, sous la liste, réunit les éléments sans date. **Planifier** place un élément à partir d’aujourd’hui.

### Choisir l’échelle

Une liste, en haut à gauche du tableau, règle la largeur d’un jour à l’écran.

- **Automatique** montre des jours jusqu’à 120 jours, des semaines jusqu’à un an, puis des mois.
- **Par jour**, **Par semaine** et **Par mois** gardent la même échelle.
- Une échelle marquée « trop fine pour cette durée » ne se choisit pas.

L’échelle reste en place jusqu’à ce que vous changiez de projet ou fermiez l’application.

### Changer une ligne dans le tableau

C’est la façon la plus rapide de corriger une date.

1. Cliquez la valeur à changer.
2. Tapez la nouvelle valeur.
3. Appuyez sur **Entrée**, ou cliquez ailleurs. La touche **Échap** garde l’ancienne valeur.

| Vous changez | Ce qui se passe |
|---|---|
| **Début** | La barre se déplace. Sa durée reste la même. Si l’élément n’a encore qu’une échéance, sa barre commence à la date écrite. |
| **Fin** | Le début ne bouge pas. La durée change. |
| **Durée** | Le début ne bouge pas. La fin se déplace, en jours, en demi-journées ou en heures. |
| **%** | L’avancement réel change (voir « Suivre l’avancement réel », plus bas). |
| Les initiales | Vous choisissez la personne en charge. |
| **Prédécesseurs** | Les tâches attendues changent (voir « Taper les prédécesseurs », plus bas). |

Une colonne manque, par exemple **Durée** ou **%** ? Cochez-la dans **Colonnes…**, au-dessus du tableau. Si vous n’avez encore choisi aucune
colonne, vous pouvez aussi tirer vers la droite le trait entre le tableau et les barres. Au clavier, placez-vous sur ce trait, puis utilisez **←** et **→**.

Cliquez le titre d’une ligne pour ouvrir la fiche.

**Choisir ses colonnes** : cliquez **Colonnes…**, au-dessus du tableau, puis cochez ce que vous voulez voir : marges, prédécesseurs,
date limite, dates de la référence, ou un champ de votre méthode. Votre choix est gardé pour ce projet, pour vous seulement.
**Revenir aux colonnes de départ** l’efface. Les colonnes ajoutées se lisent, sauf **Prédécesseurs**, qui se tape.

**Ajouter une tâche** : sous le tableau, écrivez un titre sur la ligne qui commence par « + », puis appuyez sur **Entrée**.
La tâche est placée aujourd’hui, ou au jour de travail suivant.

### Prévoir une demi-journée ou quelques heures

Le planning se compte en demi-journées. Dans la colonne **Durée**, tapez par exemple :

| Vous tapez | La tâche dure |
|---|---|
| `0,5` ou `4 h` | une demi-journée |
| `1,5` ou `12 h` | un jour et demi |
| `5 h` | un jour : une demi-journée vaut 4 heures, le reste est arrondi au-dessus |

Une tâche qui attend une matinée de travail peut alors commencer l’après-midi du même jour, au lieu du lendemain. Pour l’avancer, cliquez sur
**Recalculer le planning…**, puis choisissez **Les avancer aussi** ([plus bas](#recalculer-le-planning)).

- Sur le diagramme, la barre est à moitié vide du côté libre. Dans le tableau, passez la souris sur une date : **Commence l’après-midi** ou **Finit à midi** s’affiche.
- Pour choisir vous-même, ouvrez la fiche, puis **Imposer une date…** : cochez **Commence l’après-midi** ou **Finit à midi**.
- Un jalon est au soir de sa date. Cochez **À midi, et non le soir** pour que la suite commence l’après-midi.
- Déplacer une barre la déplace de jours entiers : elle garde sa demi-journée.
- Décochez ces cases pour revenir à des jours entiers.
- Le décalage d’un lien reste en jours entiers.
- La charge compte la demi-journée. Le budget, la frise et les références restent en jours.

### Interrompre une tâche, puis la reprendre

Une tâche s’arrête parfois quelques jours : une livraison qui manque, une équipe appelée ailleurs. Vous n’avez pas à la couper en deux.

1. Sous le diagramme, sur la ligne de la tâche, choisissez **Avancement**, puis **Interrompre la tâche…**.
   Dans la fiche, le même bouton est sous **Dates imposées**.
2. Donnez le jour de l’arrêt (**Arrêt le**) et le jour de la reprise (**Reprise le**). Le premier n’est plus travaillé, le second l’est de nouveau.
3. Lisez la nouvelle fin, écrite sous les dates, puis choisissez **Interrompre**.

La quantité de travail reste la même : la fin recule d’autant de jours de travail. Les tâches qui suivent sont repoussées si elles ne tiennent plus.
**Annuler** remet tout comme avant.

- Sur le diagramme, la barre est interrompue pendant l’arrêt. Sous le diagramme, les dates de l’arrêt sont écrites à côté de la fin.
- La charge ne compte rien pendant l’arrêt : le travail se répartit sur les autres jours.
- L’interruption garde ses dates. Si vous déplacez la tâche au-delà, elle n’a plus d’effet. Si vous revenez, elle compte de nouveau.
- Pour changer les dates ou retirer l’interruption, choisissez **Interruption…** au même endroit. Retirée, la fin revient.
- Une interruption se compte en journées entières. Une tâche en accepte dix au plus.
- Vous ne savez pas encore quand la tâche reprendra ? Donnez une date probable, puis changez-la.
- Une tâche qui a des sous-tâches ne s’interrompt pas : interrompez la sous-tâche concernée.
- La frise, le calendrier et le plan de l’équipe montrent aussi l’arrêt, par un pointillé. Passez la souris sur la barre pour lire ses dates.
  Le calendrier et le planning de tous les projets font de même.
- Le Gantt imprimé dessine le même pointillé. La frise imprimée écrit les dates de l’arrêt après le titre et met un tiret à la place de la barre.

### Déplacer une barre

- **À la souris** : glissez la barre pour la déplacer. Tirez son bord droit pour l’allonger ou la raccourcir.
- **Au clavier**, sur un élément de la liste sous le diagramme : **Alt + →** ou **Alt + ←** le déplace d’un jour de travail.
  **Alt + Maj + →** ou **Alt + Maj + ←** l’allonge ou le raccourcit d’un jour. **Alt + ↑** ou **Alt + ↓** monte ou descend sa ligne.

La barre se pose toujours sur un jour de travail de la personne en charge, sinon de l’équipe.
Une phrase confirme les nouvelles dates. **Annuler**, en bas du diagramme, remet les anciennes. **Rétablir** refait ce que vous venez d’annuler.
Au clavier : **Ctrl + Z** et **Ctrl + Y**.

**À savoir :**

- Un élément qui n’a pas de date de début ne s’allonge pas. L’écran le dit.
- Un seul **Annuler** remet tout ce que le geste a changé. Vous pouvez revenir sur vingt gestes, tant que le planning reste ouvert.
- **Annuler** ne touche pas à un élément changé entre-temps. Une phrase le dit.
- Dans un projet clôturé, ou sans le droit de modifier, le Gantt se lit sans rien changer.

### Déplacer plusieurs barres

1. Choisissez les tâches : cochez la case devant leur nom, ou faites **Ctrl** + clic sur leurs barres. **Maj** + clic en prend toute une suite.
2. Glissez l’une d’elles : les autres suivent. Vous pouvez aussi écrire un nombre de jours, puis cliquer **Décaler**. « -3 » avance de trois jours.
3. **Tout décocher** termine.

Chaque tâche garde sa durée. Une tâche commencée, terminée ou annulée ne bouge pas, et une phrase la nomme.

### Ranger les lignes

Les lignes du tableau se rangent comme vous voulez. L’ordre est le même pour tout le projet, aussi dans l’affichage **Arbre** d’une liste. Il ne dépend pas du Kanban.

1. Tirez le nom d’une tâche avec la souris.
2. Déposez-le entre deux lignes, là où un trait apparaît. Déposé sur une ligne, il en devient un sous-élément.

Sans la souris, utilisez **Alt + ↑** et **Alt + ↓** dans la liste sous le diagramme. Ou cochez la case devant le nom : quatre boutons montent la ligne, la descendent, la mettent sous celle du dessus ou la remontent d’un
niveau. Un parent emmène ses sous-éléments. **Annuler** remet tout en place.

### Relier deux tâches

Un lien dit qu’une tâche en attend une autre.

- **À la souris** : tirez le rond au bout d’une barre jusqu’à un bout d’une autre barre.
- **Au clavier** : allez à **Ajouter une dépendance**, sous la liste. Choisissez **Élément**, **Dépend de** et **Type**,
  puis cliquez **Ajouter le lien**.

Le bout de départ et le bout d’arrivée décident du type. Voici ce que chaque type veut dire, si B dépend de A :

| Type | Règle |
|---|---|
| **fin → début** | B commence après la fin de A. C’est le lien le plus courant. |
| **début → début** | B ne commence pas avant le début de A. |
| **fin → fin** | B ne finit pas avant la fin de A. |
| **début → fin** | B ne finit pas avant que A commence. Elle peut finir la veille. |

Le **Décalage (jours de travail)** ajuste le lien, de −365 à 365 :

- **+ 2** ajoute une attente : B commence deux jours de travail plus tard.
- **− 2** permet un chevauchement : B peut commencer deux jours de travail plus tôt.

La colonne **Prédécesseurs** de la liste donne les tâches attendues. Pour changer un lien :

1. Cliquez **Changer…** à côté du lien.
2. Choisissez le type et le décalage.
3. Cliquez **Enregistrer le lien**.

Le bouton « × » retire le lien.

### Taper les prédécesseurs

Le tableau du Gantt peut montrer une colonne **Prédécesseurs**. Cochez-la dans **Colonnes…**. Vous y tapez les liens comme dans Microsoft Project.

| Vous tapez | Ce que cela veut dire |
|---|---|
| **14** | La tâche attend la fin de la tâche 14. |
| **14FD+3** | Elle attend la fin de la 14, puis trois jours de travail. |
| **12;15DD** | Elle attend la fin de la 12, et le début de la 15. |
| **18FF-1** | Elle ne finit pas plus d’un jour avant la fin de la 18. |

- Les types sont **FD** (fin → début), **DD** (début → début), **FF** (fin → fin) et **DF** (début → fin).
  Les sigles anglais **FS**, **SS**, **FF** et **SF** sont compris aussi.
- Le nombre est celui de la **référence**, écrite à côté du titre : 14 pour A-14. Ce n’est pas un numéro de ligne, qui change quand on trie ou replie.
- Si deux tâches portent ce nombre, écrivez la référence entière : **A-14FD+3**.
- Videz la case pour retirer les liens.

**Entrée** enregistre toute la case, et un seul **Annuler** remet tout. En cas d’erreur, rien n’est écrit : une phrase dit ce qui ne va pas.
Votre saisie reste dans la case. Corrigez-la, ou appuyez de nouveau sur **Entrée** pour la renvoyer.
Un lien vers une tâche qui n’est pas affichée se lit en gris. Il reste en place, même si vous videz la case.

### À savoir sur les liens

- Le décalage se compte sur les jours de la personne qui attend, sinon de l’équipe. Il est écrit dans la liste, pas sur la flèche.
- Deux éléments n’ont qu’un lien entre eux. Pour en changer le type, utilisez **Changer…** ou la colonne **Prédécesseurs**.
- Des dépendances en boucle sont refusées.
- La colonne **Prédécesseurs** refuse aussi qu’une tâche attende son parent ou un de ses sous-éléments : ce lien ne changerait aucune date.
- Le type et le décalage ne se règlent qu’entre deux éléments du même projet.
- La rubrique **Dépendances** ne compare pas les dates d’un lien réglé ainsi : elle renvoie au Gantt.
  Elle signale toujours un élément attendu qui est supprimé, annulé ou en retard.

### Ce qui est repoussé avec une tâche

Quand vous changez une date ou un lien dans le Gantt, les tâches qui suivent sont repoussées si leur lien l’exige.

- Elles sont repoussées juste assez, et gardent leur durée.
- Elles ne sont jamais avancées. Si vous avancez une tâche, les suivantes gardent leurs dates.
- Une phrase donne la liste : « 2 éléments repoussés : R-13 (+ 2 j), R-15 (+ 1 j). »

Certains éléments ne bougent pas, et la phrase dit pourquoi :

- un élément commencé, terminé, annulé ou sans dates ;
- un élément d’un autre projet, ou qui n’est pas dans cette vue ;
- un élément tenu par une date imposée.

**À savoir :**

- Un déplacement n’est pas enregistré si les liens forment une boucle.
- Si un geste change les dates de plus de 200 tâches, Project OS dit combien et vous demande avant. **Annuler** remet toutes les dates.
- Une date changée dans la fiche, la liste, le Kanban ou « Mon travail » ne repousse rien toute seule.
  Si un lien n’est plus respecté, un message nomme les tâches concernées et propose **Repousser les suivantes**.
- Le calendrier et l’affichage **Équipe** proposent le bouton **Repousser les suivantes**.

### Les tâches et leurs sous-éléments

Une tâche découpée est suivie de ses sous-éléments, en retrait. Le [chapitre 4](04-projets-vues.md) explique ce découpage.

- Sa barre est sombre, avec des bouts en crochet. Elle va du premier début à la dernière fin de ses sous-éléments.
- Cette barre ne se déplace pas. Changez les dates des sous-éléments.
- Le chevron devant le titre replie ou déplie les sous-éléments.

**À savoir :**

- Les sous-éléments annulés ne comptent pas dans la barre.
- La fiche garde les dates propres de la tâche découpée.
  « dates propres plus courtes » veut dire qu’elles ne couvrent pas tous les sous-éléments.
- Avec un filtre, la tâche découpée reste visible, marquée « hors filtre ».
- Un lien « fin → début » ou « début → début » posé sur elle vaut pour chaque sous-élément au recalcul.
  Les deux autres types ne concernent que sa barre.
- Un geste du Gantt qui repousse une tâche découpée repousse ses sous-éléments, puis ce qui la suit.

## Chemin critique et marges

Le chemin critique réunit les tâches qui décident de la date de fin. Si l’une d’elles prend du retard, la fin est repoussée.
Au-dessus du diagramme, une phrase donne la fin du planning et le nombre d’éléments critiques.

- Cochez **Chemin critique** pour ne voir que ces éléments.
- Sous le diagramme, la liste **Éléments du Gantt** donne les marges, ligne par ligne.

| Colonne | Ce qu’elle dit |
|---|---|
| **Marge totale** | Le retard possible sans repousser la fin du planning ni dépasser une date limite ou une date imposée |
| **Marge libre** | Le retard possible sans gêner la tâche suivante |
| **Critique** | « oui » quand la marge est nulle ou négative |
| **Jours comptés** | Les jours utilisés : ceux de la personne en charge, sinon ceux de l’équipe |

Une marge négative veut dire qu’un lien, une date limite ou une date imposée n’est pas tenu.
Les liens non tenus sont listés plus bas, sous **Retards sur une dépendance**.

**À savoir :**

- Ce calcul ne déplace aucune date.
- Il tient compte des absences et des demi-journées de chacun (voir le [chapitre 13](13-jours-de-travail.md)).
- Les éléments annulés ne comptent pas. Les éléments terminés gardent leurs dates et comptent.
- Un lien vers un autre projet est montré sous la liste, mais n’entre pas dans les marges.
- Des liens en boucle sont écartés et listés sous **Hors du calcul des marges**.
- Si les jours de l’équipe ne peuvent pas être lus, aucune marge n’est affichée. Une phrase le dit.

## Dates imposées et date limite

Une contrainte dit au recalcul quelle date respecter. Une date limite vous prévient en cas de dépassement.

1. Ouvrez la fiche d’un élément qui a des dates.
2. Dans le cadre **Dates imposées**, à droite, cliquez **Imposer une date…**.
3. Choisissez une **Contrainte** et la **Date de la contrainte**, ou seulement une **Date limite**.
4. Cliquez **Enregistrer**.

| Contrainte | Ce que fait le recalcul |
|---|---|
| **Dès que possible (aucune contrainte)** | Il suit seulement les liens. |
| **Le plus tard possible** | Il place la tâche aussi tard que possible, sans repousser les suivantes ni la fin du planning. |
| **Ne pas commencer avant le…** | Il ne la fait pas commencer avant cette date. |
| **Ne pas finir avant le…** | Il ne la fait pas finir avant cette date. |
| **Commencer au plus tard le…** | Il ne la fait pas commencer après cette date. |
| **Finir au plus tard le…** | Il ne la fait pas finir après cette date. |
| **Commencer exactement le…** | Il la fait commencer ce jour-là. |
| **Finir exactement le…** | Il la fait finir ce jour-là. |

Enregistrer une contrainte ne déplace rien. Cliquez ensuite **Recalculer le planning…** dans le Gantt.

**À savoir :**

- La **Date limite** ne bloque rien. Elle réduit la marge et se voit sur le diagramme.
- Une contrainte « au plus tard » ou « exactement » réduit aussi la marge, jusqu’à la fin de la tâche.
- Une contrainte « au plus tard » ou « exactement » l’emporte sur un lien qui demande une date plus tardive.
  L’écran signale le conflit.
- Avec les autres contraintes, la tâche suit le lien.
- Un geste qui ne respecte plus une contrainte est accepté, avec une phrase « Attention ».
- Une tâche qui a des sous-éléments accepte une date limite, pas une contrainte.
  Si elle en avait une avant d’être découpée, cliquez **Retirer la contrainte**.
- Une contrainte n’agit plus sur une tâche commencée ou terminée.

### Pourquoi cette date ?

Dans le même cadre, **Pourquoi cette date ?** dit ce qui retient la tâche :

- la tâche attendue qui décide de la date ;
- les autres tâches attendues, avec les jours de marge que chacune laisse ;
- ce qui n’est pas tenu : un lien, une contrainte ou une date limite ;
- ou rien : « cette date a été choisie ».

## Recalculer le planning

Le recalcul replace les tâches d’après leurs liens et leurs dates imposées. Chaque tâche garde sa durée en jours de travail.

1. Dans le Gantt, cliquez **Recalculer le planning…**.
2. Choisissez quoi faire des tâches qui pourraient commencer plus tôt.
3. Relisez les dates avant et après, tâche par tâche, et la nouvelle fin du planning.
4. Cliquez **Appliquer**. Rien n’est enregistré avant.

| Choix | Effet |
|---|---|
| **Les laisser à leur date** | Seules les tâches en retard sur leurs liens sont repoussées. C’est le choix de départ. |
| **Les avancer aussi** | Les tâches sont placées dès que possible, jamais avant la première date du planning. |
| **Reporter après aujourd’hui le travail en retard** | Case en plus. Le travail qui reste reprend au premier jour de travail après aujourd’hui. |

Après **Appliquer**, un seul **Annuler** remet toutes les dates.

Ces éléments ne sont pas déplacés, et la fenêtre le dit :

- les tâches terminées ou commencées, sauf pour les placer sur leurs dates réelles ou reporter leur reste ;
- les tâches qui ont des sous-éléments : ce sont les sous-éléments qui bougent ;
- les jalons d’étape.

**À savoir :**

- Les tâches annulées ne comptent pas.
- Les liens vers un autre projet, ou vers un élément absent de cette vue, sont ignorés. Leur nombre est affiché.
- Des liens en boucle empêchent le recalcul. La phrase nomme les éléments à corriger.
- Si le planning a changé pendant votre lecture, rien n’est enregistré. La fenêtre montre la proposition à jour.
- **Appliquer** reste grisé si vous ne pouvez pas modifier l’une des tâches. Passez la souris dessus pour lire la raison.

## Suivre l’avancement réel

L’avancement réel dit ce qui est fait, et à quelles dates. Vous le saisissez à l’un de ces endroits :

- la colonne **%** du tableau ;
- le bouton **Avancement**, dans la liste sous le diagramme ;
- la fiche, cadre **Avancement réel**, bouton **Saisir l’avancement…**.

Dans la liste et dans la fiche :

1. Tapez le **% achevé**, de 0 à 100.
2. Vérifiez **Début réel** et **Fin réelle**. Les dates prévues y sont proposées, jamais après aujourd’hui.
3. Cliquez **Enregistrer**.

Pour changer une date réelle, tapez-la, par exemple 15/01/2027, 15/1/27 ou 2027-01-15. Vous pouvez aussi la choisir dans le calendrier.
La colonne **%** du tableau, elle, remplit ces dates toute seule.

| Avancement | Dates demandées |
|---|---|
| 0 % | Aucune |
| De 1 à 99 % | **Début réel** |
| 100 % | **Début réel** et **Fin réelle** |

**À savoir :**

- Une date réelle ne peut pas être après aujourd’hui. La fin réelle ne peut pas précéder le début réel.
- L’avancement d’une tâche découpée est calculé d’après la durée et l’avancement de ses sous-éléments.
- **Recalculer le planning…** place une tâche commencée sur ses dates réelles. Les suivantes partent de là.
- Le recalcul et les gestes du Gantt ne changent jamais l’avancement saisi.
- La valeur acquise du budget suit une autre règle (voir le [chapitre 6](06-risques-budget.md)).

## Comparer à une référence

Une référence garde les dates d’un jour donné. Vous voyez ensuite ce qui a glissé.

1. Dans le Gantt, ouvrez **…**, puis cliquez **Enregistrer une référence…**.
2. Gardez le nom proposé ou tapez le vôtre.
3. Cliquez **Enregistrer**.

Une barre grise paraît sous chaque barre, aux dates de la référence. Pour un jalon, c’est un petit repère.

- **Comparer à la référence** choisit la référence montrée. La plus récente est prise au départ ; « aucune » retire la comparaison.
- La phrase du haut donne la fin prévue par la référence, et l’écart avec la fin actuelle.
- La liste ajoute **Début réf.**, **Fin réf.** et **Écart de fin** : « 2 jours de retard », « à l’heure » ou « 1 jour d’avance ».

**À savoir :**

- **Écart de fin** utilise la fin réelle quand elle est saisie, sinon la fin prévue.
- « ajouté depuis » marque un élément créé après la référence.
- Une référence enregistrée ne change plus. Les autres usages sont au [chapitre 5](05-phases-jalons.md).
- Dans un projet partagé, il faut le droit de modifier **Projet et étapes** pour en enregistrer une.

### Voir les jalons qui glissent

Ouvrez **Analyser**, puis cliquez **Jalons qui glissent…**. La fenêtre suit chaque jalon et la fin du planning, d’une référence à l’autre, puis aujourd’hui.
Une courbe qui monte est un jalon qui recule. Le tableau donne toutes les dates.

![Deux jalons qui ont reculé, un jalon tenu](images/d1053-jalons.webp)

- Sans référence, la fenêtre relit l’historique du projet. Elle donne la première date prévue, le glissement, le nombre de reports et le jour du premier changement.
- Une date changée puis remise le même jour ne compte pas. Dans un projet copié ou importé, l’historique d’un jalon commence à la copie ou à l’import.
- Enregistrez une référence à chaque point d’étape pour suivre aussi la fin du planning. Les références passent alors devant : l’historique ne sert plus que pour un jalon qu’aucune ne contient, et c’est écrit.
- Les douze références les plus récentes sont lues. La courbe montre la fin du planning et les quatre jalons qui ont le plus bougé.

## Essayer une variante du planning

Une variante est une copie du planning où vous essayez d’autres dates et d’autres dépendances. Le projet ne change pas.

1. Dans le Gantt, ouvrez **Variantes**, puis cliquez **Nouvelle variante…** et donnez-lui un nom.
2. Déplacez les barres et changez les dépendances comme d’habitude. Un bandeau rappelle que vous êtes dans une variante.
3. Cliquez **Comparer et reprendre…** : la fenêtre donne la fin du planning des deux côtés et la liste des changements.
4. Cochez ce que vous voulez garder, puis cliquez **Reprendre … changements dans le projet**. Un seul **Annuler** défait tout.

Si vous décochez une tâche dont une autre a besoin, la fenêtre nomme les dépendances qui ne seraient plus tenues et les jours qui manquent.

![La variante comparée au projet, changement par changement](images/img-variante.webp)

**À savoir :**

- La variante est gardée avec le projet, et ceux qui voient le projet la voient. Un projet en garde vingt au plus.
- Une date changée dans le projet depuis l’essai est signalée avant d’être remplacée.
- On ne crée ni ne supprime de tâche dans une variante.

## Chance de tenir la date

Ouvrez **Analyser**, puis cliquez **Chance de tenir la date…**. L’application rejoue le planning jusqu’à 2 000 fois, avec des tâches un peu plus courtes ou plus
longues et des risques qui arrivent ou non. Elle répond : « 62 % de chances de finir au plus tard le 14/11 ».

- **Date à tenir** est la fin prévue au départ. Choisissez-en une autre pour savoir ce qu’elle vaut.
- **Incertitude des tâches** règle l’écart possible pour toutes. Dans la liste, chaque tâche peut avoir le sien.
- Un risque ouvert compte avec sa probabilité et son délai. Sans tâche liée, il repousse la fin. Décochez la case pour l’ignorer.
- Une opportunité compte de même : elle raccourcit ses tâches, ou avance la fin si elle n’est liée à aucune.
- La liste montre les tâches qui pèsent le plus sur la fin : ce sont elles qu’il faut suivre.

![La chance de finir à la date, jour par jour](images/img-chance.webp)

La réponse est un ordre de grandeur : les tâches sont supposées indépendantes, et les dépendances vers un autre projet ne comptent pas.

## Voir la charge sous le Gantt

Ouvrez **Analyser**, puis cliquez **Montrer la charge**. Chaque personne a une ligne sous le diagramme, à la même échelle. Une surcharge est rouge et porte
un « ! ». Dans une variante, la charge suit les dates essayées. Ce sont les chiffres de l’onglet **Charge** ([chapitre 6](06-risques-budget.md)),
pour ce projet seulement.

![La charge de chaque personne sous le Gantt, une surcharge en rouge](images/img-charge-gantt.webp)

## Vérifier le planning

Ouvrez **Analyser**, puis cliquez **Vérifier le planning…**. Ce menu est le même dans la frise, le Gantt, le réseau et l’équipe. La fenêtre range ce qui fragilise le planning :

- **à corriger** : dépendances en boucle ou non tenues, dates limites et contraintes dépassées, marges négatives, avancement qui n’est pas à jour ;
- **à regarder** : tâches sans date, reliées à rien, que rien n’attend, dates imposées, durées ou marges de plus de 44 jours de travail.

Chaque point s’explique. Cliquez une tâche pour ouvrir sa fiche. La vérification ne change rien.
Elle porte sur tout le planning, même ce que le filtre cache, mais pas sur les tâches terminées ou annulées.

![Les points à regarder dans un planning, rangés par sujet](images/img-verifier-planning.webp)

## Imprimer le Gantt

1. Filtrez le planning et repliez ce que vous ne voulez pas montrer : le PDF reprend les lignes de l’écran.
2. Ouvrez **…**, puis cliquez **Imprimer le Gantt…**.
3. Choisissez la mise en page : toute la période sur la largeur d’une page, ou l’échelle de l’écran sur plusieurs pages.
4. Gardez ou retirez les dépendances, le chemin critique et la référence, puis choisissez où enregistrer le PDF.

Le chemin critique est rouge et hachuré : il se lit aussi en noir et blanc. Les éléments sans date ne sont pas dessinés.

## Échanger avec Microsoft Project

Vous pouvez envoyer le planning à une personne qui utilise Microsoft Project, puis reprendre son fichier.

**Pour envoyer :**

1. Dans le Gantt, choisissez la référence à joindre, si vous en avez une.
2. Ouvrez **…**, cliquez **Exporter vers MS Project…**, puis choisissez où enregistrer le fichier.
3. Dans Microsoft Project, ouvrez-le par « Fichier > Ouvrir », avec le type « Format XML ».

**Pour reprendre un fichier**, ouvrez **…**, puis cliquez **Importer depuis MS Project…**. La page **Imports** s’ouvre : suivez le
[chapitre 10](10-import.md).

| Sont dans le fichier | N’y sont pas |
|---|---|
| Les tâches qui ont des dates et leurs sous-éléments | Les éléments sans date |
| Les liens, avec leur type et leur décalage | Les liens vers un autre projet |
| La personne en charge et, si la charge est partagée, les autres avec leur part | Les absences de chacun |
| Les tâches qui commencent l’après-midi ou finissent à midi | Les heures exactes |
| Les interruptions posées dans Project OS | Une tâche fractionnée dans Microsoft Project : elle revient d’un seul tenant |
| Les jours fériés, les fermetures et les jours de travail de l’équipe | Les jours travaillés à moitié : comptés entiers |
| L’avancement réel, les contraintes et les dates limites | Les coûts |
| Les dates de la référence choisie | Les autres références |

## Le réseau des tâches

Le réseau montre l’ordre du travail : ce qui vient avant, ce qui vient après, ce qui avance en même temps.
La place d’une case ne dit rien de ses dates : elles sont écrites dessus.

Dans le Planning, cliquez **Réseau**. Lisez de gauche à droite.

![Le réseau : des cases reliées, un chemin critique et un retard](images/img-reseau.webp)

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| Une case | Un élément, avec ses dates, sa durée et les initiales du responsable |
| Une flèche | La tâche de droite attend celle de gauche |
| Un texte sur la flèche, par exemple « + 2 j » | Un décalage, ou un autre type de lien que « fin → début » |
| Un bord épais et un « ! » | Un élément critique : il n’a aucune marge |
| Un losange bleu | Un jalon |
| Un trait bleu en bas de la case | La part déjà faite |
| Une case grise | Un élément terminé |
| « Attend aussi R-4 » | Une tâche attendue qui n’a pas de case ici : autre projet, ou cachée par le filtre |
| **Sans enchaînement** | Les éléments qui n’attendent rien et que rien n’attend |

- Cliquez une case pour ouvrir la fiche.
- Passez la souris sur une case : tout ce qui la précède et la suit ressort.
- La molette déplace le dessin. **Ctrl** et la molette l’agrandissent. Le bouton **Tout afficher** montre le réseau entier.
- **Filtrer**, **Chemin critique** et **Recalculer le planning…** agissent comme dans le Gantt.

### Enchaîner deux tâches

1. Tirez le point bleu, à droite d’une case, jusqu’à la case qui doit la suivre.
2. Lisez la phrase en bas du dessin. Si la suivante commençait trop tôt, elle est repoussée.
3. **Annuler** remet le lien et les dates comme avant.

Pour retirer une flèche, cliquez-la, puis cliquez **Retirer cet enchaînement**.

### Garder le réseau comme schéma

Ouvrez **…**, puis cliquez **Garder comme schéma**. Le schéma s’ouvre dans la rubrique **Schémas**.
Vous y déplacez les cases, puis vous l’exportez en PDF, en image ou pour Visio.

**À savoir :**

- Les éléments sans date ont aussi leur case. Le Gantt ne les dessine pas.
- Une tâche découpée laisse la place à ses sous-éléments, sauf si un lien est posé sur elle. Passez la souris sur un sous-élément pour lire où il est rangé.
- Les cases se rangent seules. Pour les placer à la main, gardez le réseau comme schéma.
- Le schéma gardé ne reçoit pas les liens ajoutés ensuite.
- Le type et le décalage d’un lien se règlent dans la liste sous le dessin, avec **Changer…**.
- Au-delà de 200 lignes, la suite de la liste s’écrit quand vous descendez, ou avec **Afficher plus de lignes**.
- Au clavier, tout se fait dans cette liste. Les éléments sans date sont dessous, dans **Non planifiés**, avec leurs liens.

## Le plan de l’équipe

L’affichage **Équipe** montre qui fait quoi, et quand. Il aide à répartir le travail et à voir les absences.

Dans le Planning, cliquez **Équipe**. Chaque personne a une ligne. **Sans responsable** vient en premier.
Cliquez une tâche pour ouvrir sa fiche. Aucun réglage n’est nécessaire.

![Le plan de l’équipe : Nadia a trois tâches le même jour](images/img-planning-equipe.webp)

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| « 3 j pris sur 20 » | Les jours où la personne a une tâche à faire, sur ses jours de travail |
| « Libre » | Aucune tâche à faire sur la période |
| Une barre rouge, jaune ou verte | Une tâche bloquée (rouge), en retard (jaune), terminée ou annulée (verte) |
| « 1 tâche bloquée », « 2 tâches en retard » | Ce qui demande votre attention, même hors de la période affichée |
| Un chiffre au-dessus des barres, « 6 j à plusieurs tâches » | Plusieurs tâches à faire le même jour. Ce n’est pas forcément trop : une tâche peut durer une heure. |
| Des hachures | Un jour où cette personne ne travaille pas, alors que l’équipe travaille |
| Une colonne grise | Un jour que l’équipe ne travaille pas |
| Une barre en pointillés | Une tâche d’un autre projet |
| « Profil à pourvoir » et **Confier…** | Du travail prévu avant de savoir qui le fera. **Confier…** le donne à une personne ([chapitre 6](06-risques-budget.md)). |

Les réglages sont au-dessus des lignes :

- Les boutons ‹ et › reculent ou avancent d’une semaine. **Aujourd’hui** revient au jour courant.
- Si rien n’est prévu sur la période, l’écran donne la date de la tâche la plus proche, avec un bouton pour y aller.
- La durée affichée est de 2, 4 ou 8 semaines.
- **Autres projets** ajoute les tâches de ces personnes dans les autres projets en cours. Elles se changent dans leur projet.
- **Personnes sans tâche** ajoute les autres personnes de votre liste.

### Donner une tâche à quelqu’un d’autre

- **À la souris** : glissez la tâche sur la ligne de la personne, au jour voulu.
- **Au clavier**, sur la tâche : **Alt + ↑** ou **Alt + ↓** change la personne. **Alt + ←** ou **Alt + →** change le jour.

La personne et la date changent ensemble. Un seul **Annuler**, ou **Ctrl + Z**, remet les deux.

**À savoir :**

- La durée reste la même, en jours de travail de la nouvelle personne.
- Une tâche posée un jour sans travail garde cette date, et l’écran le dit. Le Gantt, lui, prend un jour de travail.
- Les tâches qui en dépendent ne bougent pas seules. Cliquez **Repousser les suivantes** si l’écran le propose.
- Une tâche découpée n’est pas montrée : ce sont ses sous-éléments qui le sont.
- Le nombre d’éléments sans date est écrit en haut. Le filtre agit aussi sur ce plan.
- Ce plan compte des jours, pas des heures. Pour une charge en heures, voyez la rubrique **Charge** au [chapitre 6](06-risques-budget.md).

## Le déroulé heure par heure

Un déroulé prépare une opération minutée : une bascule informatique, une coupure, un évènement.
Le jour venu, il montre l’étape en cours, la suivante et l’heure de fin attendue.

### Préparer un déroulé

1. Ouvrez la fiche d’une mise en production, puis cliquez **Préparer un déroulé**.
2. Choisissez le jour et l’heure du début, puis cliquez **Créer le déroulé**.
3. Cliquez **Ajouter une étape** pour chaque étape : son nom, son heure, sa durée et son responsable.
4. Pour un moment où il faut trancher, cochez **Point de décision**.
5. Cliquez **Ajouter une étape de retour** pour écrire ce qu’il faudra faire si l’on revient en arrière.

La fiche d’une vague de déploiement a le même bouton. Laissez cochée **Une étape par ligne de la vague** : chaque ligne à faire devient une étape de 30 minutes, que vous ajustez.

La mise en production, le jalon ou la vague change de date ? Le déroulé se décale d’autant de jours, à la même heure, et un message vous le dit.
Un déroulé déjà lancé ne bouge pas. Une répétition prévue avant l’opération non plus.

L’opération est annulée ou mise à la corbeille ? Son déroulé reste, avec la mention **Élément annulé** ou **Élément à la corbeille**, et ses étapes ne sont plus rappelées.
Reprenez l’opération : les rappels reviennent.

Les étapes du jour sont dans **Mon travail**. Celles dont vous êtes responsable, aujourd’hui et demain, sont aussi dans **Rappels**.
Dix minutes avant votre étape, un message et une notification vous préviennent.

Le projet a maintenant une rubrique **Déroulés**, dans le volet **Planning**. **+ Déroulé** en crée un autre.
Les méthodes **Déploiement sur plusieurs sites** et **Événement** l’ont d’office. Pour une autre, ouvrez la méthode dans le Studio. Cochez **Rubrique « Déroulés » dans les projets de cette méthode**.

### Suivre l’opération

1. Cliquez **Lancer le déroulé…**.
2. Cliquez **Commencer l’étape**, puis **Terminer l’étape**. L’heure réelle s’écrit seule.
3. Au point de décision, cliquez **On continue** ou **On revient en arrière…**.
4. À la fin, cliquez **Terminer le déroulé**.

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| **Prévu** | L’heure préparée. Elle ne change pas quand l’opération prend du retard. |
| **Réel** | L’heure du geste. « vers 21:40 » est une heure attendue, pas encore faite. |
| **Fin attendue** | L’heure de fin, si la suite dure comme prévu |
| « + 20 min », dans le retour en arrière | L’étape commence 20 minutes après la décision de revenir |

**À savoir :**

- Deux étapes peuvent avancer en même temps. Commencez la seconde depuis son menu **…**.
- Le menu **…** d’une étape permet de la modifier, de la passer ou de décaler la suite. Il corrige aussi une heure oubliée.
- **Autres gestes**, puis **Copier le déroulé…**, prépare une répétition : les étapes sont reprises, sans les heures réelles.
- **Exporter…** donne le déroulé en PDF ou en Excel, par exemple pour l’afficher dans la salle.
- Un déroulé ne change jamais la mise en production elle-même. Son statut reste à votre main.
- Les étapes ne sont pas dans le Planning.
- Supprimer un déroulé est définitif. Le Journal en garde la trace.

## Les sprints

Un sprint est une courte période de travail avec un objectif. La rubrique **Suivi des sprints** compte ce qui est fait.

Elle paraît dans le volet **Tâches** quand le suivi est réglé dans la méthode du projet. C’est déjà fait dans trois méthodes fournies :
**Scrum : itérations courtes** (depuis la version 2.5.0), **Agile itératif** et **Hybride : jalons et itérations** (depuis la version 1.5.0).
Pour une version plus ancienne, changez de version dans la **Fiche projet**. Pour une autre méthode, voyez « Préparer la méthode », plus bas.

### Préparer un sprint

Le travail à faire est à gauche, le sprint à droite. Chaque élément porte des points : un nombre qui estime l’effort.

1. Cliquez **Préparer un sprint**. S’il n’y en a pas encore, créez-le avec son début et sa fin.
2. Cliquez **Ajouter** sur un élément, ou glissez-le dans le sprint. Pour en ranger plusieurs, cochez-les puis cliquez **Ajouter au sprint**.
3. Cliquez les points d’un élément pour les écrire ou les corriger.
4. Lisez le total : il est comparé à ce que vos derniers sprints ont fini. L’écran prévient quand il y en a plus que d’habitude.
5. Cliquez **Démarrer ce sprint** quand il est prêt. L’écran prévient si deux sprints sont en cours ou si leurs dates se croisent, sans l’interdire.

**À savoir :**

- **Retirer** remet l’élément au carnet, c’est-à-dire hors sprint. **Annuler** défait chaque geste.
- La liste de gauche se trie par ordre des cartes, priorité ou points. Elle montre aussi ce qu’un autre sprint n’a pas fini.
- Le repère vient des sprints passés. Il ne connaît pas les absences prévues : tenez-en compte vous-même.
- Le champ du sprint se change aussi dans une liste, et sur plusieurs lignes à la fois.

### Savoir quand une version sera finie

Le tableau **Versions** compare la **Date visée** à la **Fin prévue**. La fin prévue paraît dès qu’un sprint daté est terminé avec des points faits.

- Elle suit la vitesse de vos derniers sprints : les points faits par personne et par jour de travail.
- Les absences notées et les jours fermés comptent. Une absence à venir repousse la date.
- Les versions se font l’une après l’autre, par date visée.
- « Entre le… et le… » donne la date à la vitesse du meilleur sprint, puis du moins bon.

![La fin prévue d’une version, sous les totaux des sprints](images/d1065-versions.webp)

L’écran dit aussi ce qui a été ajouté ou retiré en cours de route, dans le sprint en cours et dans chaque version. **Comment c’est calculé** donne le détail.

### Voir si une version avance assez vite

Sous le tableau **Versions**, dépliez **Travail fait et prévu, au fil des jours**. Choisissez la version s’il y en a plusieurs.

- **Prévu**, en pointillé, monte quand du travail est ajouté à la version. Il descend quand on en retire ou qu’on en annule.
- **Fait** monte quand un élément est terminé. La version est finie quand les deux courbes se rejoignent.
- Si **Prévu** monte aussi vite que **Fait**, la fin ne se rapproche pas : retirez du travail ou changez la date.

![La courbe du travail fait et du travail prévu d’une version](images/d1550-courbe.webp)

La courbe part de la création de la version. Elle compte les points d’aujourd’hui et laisse de côté les éléments sans points. Elle paraît le lendemain de la création.

### Clore un sprint

1. Dans **Totaux par sprint**, cliquez **Clore…** sur la ligne du sprint.
2. Choisissez où vont les éléments non finis : un sprint déjà prévu, un nouveau sprint ou le carnet.
   Pour un nouveau sprint, le nom et les dates sont proposés. Corrigez-les si besoin.
3. Remplissez ce que la méthode demande, par exemple le bilan de la revue.
4. Cliquez **Clore le sprint**.

**À savoir :**

- Tout se fait ensemble, ou rien. **Annuler** rouvre le sprint et remet les éléments.
- Le statut des éléments reportés ne change pas.
- Le sprint ne peut pas encore être terminé ? L’écran dit pourquoi, et **Reporter sans clore** reste possible.
- Un sprint terminé depuis sa fiche garde ses restes. **Reporter les restes…** les range ensuite.

### Lire les totaux

Le tableau **Totaux par sprint** donne une ligne par sprint, avec ses dates et son avancement.
Cliquez un sprint pour ouvrir sa fiche. Sous le tableau, dépliez **Éléments de…** pour voir ce qu’il contient.

| Colonne | Ce qu’elle compte |
|---|---|
| **Engagé** | Les points de tous les éléments du sprint, avec ce qu’un sprint terminé n’avait pas fini |
| **Fait** | Les points des éléments terminés |
| **Restant** | Les points encore à faire |
| **Sans points** | Le nombre d’éléments sans points |

**Carnet hors sprint** compte le travail à faire qui n’est dans aucun sprint. Les éléments annulés ne comptent nulle part.

### Suivre les anomalies

Une anomalie est un écart entre ce que le produit fait et ce qu’il devrait faire. Les trois méthodes ci-dessus les suivent depuis
ces versions : **Scrum** 2.6.0, **Agile itératif** 1.6.0 et **Hybride** 1.6.0.

1. Dans le volet **Tâches**, ouvrez **Anomalies**, puis cliquez **+ Anomalie**.
2. Écrivez ce qui ne va pas, comment le reproduire, et la gravité : bloquante, majeure ou mineure.
3. Choisissez la version où elle sera corrigée. Donnez-lui des points si vous voulez la compter dans un sprint.
4. Dans **Préparer un sprint**, rangez-la avec les autres éléments.

**À savoir :**

- Une anomalie corrigée reste à vérifier. Elle est finie quand quelqu’un l’a déclarée **Vérifiée**.
- **Tableau des anomalies** les montre en colonnes. Le tableau de bord en garde la liste.
- À la clôture du projet, une anomalie encore ouverte est signalée. Le passage par exception reste possible.
- Un projet en cours garde sa méthode. Pour avoir les anomalies, changez de version dans la **Fiche projet** : rien ne se perd.

### Suivre les versions

Une version réunit ce qui sera livré en même temps. Dans **Suivi des sprints**, le tableau **Versions** dit où en est chacune.

1. Créez une version avec sa date visée.
2. Dans chaque élément du carnet, choisissez sa **Version prévue**.
3. Lisez le tableau : points prévus, faits et restants. **Encore à finir** compte les éléments et les anomalies qui restent.

Dépliez **Éléments de…** pour voir le détail. Livrer une version reste votre geste, dans sa fiche : l’écran compte, il ne décide pas.

### Vélocité et burndown

- **Burndown** : le travail qui reste, jour après jour. La **Ligne idéale**, en pointillé, descend régulièrement jusqu’à zéro.
  Si la courbe reste au-dessus, le sprint prend du retard.
- **Vélocité** : les points faits dans chaque sprint terminé, et la moyenne des derniers. Elle aide à prévoir le sprint suivant.

- **Créés et terminés par mois**, à déplier tout en bas : ce qui entre et ce qui sort, sur douze mois au plus.
  **Éléments comptés** permet de ne regarder que les anomalies, par exemple. S’il s’en crée plus qu’il ne s’en termine, le retard grandit.

Le sprint en cours est choisi au départ. **Sprint du burndown** permet d’en prendre un autre.

**À savoir :**

- Le burndown compte les jours de travail de l’équipe. Il demande un début et une fin au sprint.
- Un sprint compte dans la vélocité dès que son statut est terminé.
- Ces calculs partent des éléments et des points actuels du sprint. Une phrase sous le graphique le rappelle.
- Un élément reporté reste compté dans le sprint terminé qui ne l’a pas fini, même s’il est fini plus tard.
- Sous chaque graphique, **Voir les données du graphique** ouvre un tableau des mêmes chiffres.

### Préparer la méthode

Pour vos propres méthodes, ce réglage se fait une fois, dans le Studio (voir le [chapitre 3](03-methodes-studio.md)).

1. Ouvrez un brouillon de la méthode, puis **Réglages avancés**.
2. Dans l’onglet **Types d’éléments**, dépliez en bas **Ajouts prêts à l’emploi et réglages des modules**, puis **Suivi agile (sprints et points)**.
3. Choisissez le type qui représente le sprint. Il lui faut un début, une fin et des statuts.
4. Choisissez le type qui porte les points, son champ de points et le champ qui le relie au sprint.
5. Vérifiez l’unité et le nombre de sprints de la moyenne. Les valeurs proposées sont des exemples.
6. Pour suivre des versions, choisissez aussi leur type et le champ qui y relie un élément. C’est facultatif,
   et chaque type qui porte des points a son propre champ.
7. Cliquez **Écrire le suivi agile dans le brouillon**, puis **Enregistrer le brouillon**.
8. Publiez la méthode, puis faites passer le projet à cette version.

**À savoir :**

- Un réglage incomplet empêche la publication. Le bouton **Vérifier la méthode** mène à ce qui manque.
- **Retirer le suivi agile du brouillon** enlève la rubrique. Vos éléments ne changent pas.
