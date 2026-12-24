# 20. Planning et calendrier

[Retour au sommaire](README.md)

## Calendrier, Planning, Liste et tableau de bord : semaine, échelle du temps, regrouper, étiquettes, répartitions

Ces nouveautés ne changent que ce que vous voyez : rien n'est écrit dans le projet, l'avancement, les rappels, le fichier exporté et les nombres du projet restent exactement ce qu'ils étaient.

**Calendrier : mois, semaine ou liste.** Trois boutons, « Mois », « Semaine » et « Liste », choisissent l'affichage. La **liste** montre les jours du mois qui portent quelque chose, dans l'ordre, avec la personne en charge et ce qui est bloqué ou en retard. La semaine va du lundi au dimanche. Les boutons ‹ et › avancent ou reculent d'un mois ou d'une semaine selon l'affichage ; « Aujourd'hui » revient au jour courant. Quand vous passez du mois à la semaine et retour, le jour que vous regardiez est gardé. Quand un jour compte plus d'éléments que la grille n'en montre, « +N autres » est un bouton : il ouvre une petite fenêtre « Jeudi 5 novembre : 7 éléments » qui liste tous les éléments de ce jour que le filtre retient ; un clic sur l'un d'eux ouvre sa fiche, Échap ferme la fenêtre et vous revenez où vous étiez. Le filtre commun agit en mois, en semaine et dans la fenêtre. Changer de mois, de semaine ou ouvrir la fenêtre ne change pas ce que l'export « seulement ce qui est affiché » contient.

**Planning : échelle du temps et regroupement.** Le bouton **Affichage**, à côté du filtre, ouvre deux séries
de choix, et dit celles que vous avez faites (« Affichage · Par semaine »). « Échelle du temps » : «
Automatique » (le choix de départ, identique à ce que le Planning faisait déjà), « Par jour », « Par semaine », « Par
mois ». Quand la durée à montrer est très longue, les échelles trop fines sont inactives et le disent. La date qui se
trouve au bord gauche y reste quand vous changez d'échelle. « Regrouper par » : « Aucun regroupement », « Responsable
», « Étiquette », « Colonne ». Chaque groupe porte un titre avec son nombre d'éléments (« Responsable : Marie · 4
éléments ») ; « Sans responsable », « Sans étiquette » ou « Dans aucune colonne » viennent en dernier ; un groupe sans
élément n'existe pas. Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes ; l'export et le
nombre d'éléments de la vue le comptent une seule fois. « Colonne » n'est proposé que si le projet a un seul tableau
pour ces éléments ; sinon l'entrée est inactive et dit pourquoi. « Non planifiés » reste une liste unique en bas.
**Jours non travaillés.** À l'échelle « Par jour » (celle d'« Automatique » pour une durée courte), l'**en-tête** et
les **colonnes** grisent les jours non travaillés de l'**équipe**, tels que vous les avez réglés ; sans réglage, l'équipe compte lundi à vendredi hors fériés, jours de départ : le samedi et le dimanche sont donc grisés.
Les jours fériés et les fermetures de l'équipe sont grisés aussi ; une demi-journée est grisée sur une moitié de la
case. Sur chaque **barre**, les jours non travaillés de la **personne responsable** de l'élément sont **hachurés**,
pendant la période de l'élément seulement (en dehors, ce sont les colonnes de l'équipe) ; sans responsable, ou pour un
nom dont aucun jour n'est noté, ce sont ceux de l'équipe. Le titre et l'étiquette de la barre disent d'où viennent les
jours (« jours de Claire », « jours de l'équipe », « lundi à vendredi hors fériés, jours de départ ») et listent les
plages. Si les jours de travail ne se lisent pas depuis ce poste, rien
n'est grisé et la phrase le dit. À l'échelle « Par semaine » ou « Par mois », rien n'est grisé. **Jalon posé un jour
non travaillé.** Un jalon (losange) dont la date tombe un jour où l'on ne travaille pas — jours de la personne
responsable, sinon ceux de l'équipe : week-end, fermeture, férié — porte le mot « Jour non travaillé » devant son
titre, à toutes les échelles ; son infobulle le dit aussi (« jalon le 3 mars 2027, jour non travaillé »). C'est la
même règle que « Mon travail » (« tombe un jour non travaillé ») ; un jour où l'on travaille une demi-journée n'est
pas signalé. La date n'est jamais déplacée. Si les jours de travail ne se lisent pas depuis ce poste, ou si les jalons
s'étalent sur plus de 1 200 jours, rien n'est signalé.

**Liste : étiquettes.** Une colonne « Étiquettes » s'ajoute après les colonnes de la méthode, à l'écran seulement : on
ne peut pas trier dessus et le fichier exporté de la Liste n'a pas cette colonne. Elle n'apparaît que si un élément
affiché porte une étiquette.

**Tableau de bord : répartition des cartes du tableau.** Sous les encarts, une section (un bloc par tableau Kanban de
la méthode ; rien si la méthode n'en a pas) compte les cartes du tableau par colonne, par responsable et par
étiquette. Ces nombres sont propres au tableau : ils ne changent ni l'avancement, ni les rappels, ni les nombres du
projet, et aucun nombre des encarts n'est modifié. Les cartes archivées ne sont pas comptées. Le filtre commun des vues ne restreint pas cette section. Une carte
à plusieurs étiquettes compte dans chacune. La section est **repliée** quand vous ouvrez le tableau de bord, et ne lit
rien tant qu'elle l'est : le bouton « Afficher la répartition des cartes du tableau » la déplie, « Replier la
répartition des cartes » la replie.

**Ce que compte l'avancement.** Quand la méthode a des actions, des livrables, des jalons ou des documents, l'avancement ne compte qu'eux (terminés parmi les non annulés) : parties prenantes, marchés et pièces d'achat, décisions, réunions, cas de test… n'y entrent pas. L'encart « Avancement » donne un **Total**, le même que le Portefeuille et la carte du projet dans « Projets » ; le survol dit ce qui est compté.

**Tableau de bord : quatre mesures de l'encart « Avancement ».** Quand la méthode suit la charge, l'encart donne sous quatre libellés distincts les **éléments terminés (en nombre)**, la **part de la charge prévue portée par les actions terminées** (deux actions prévues à 1 j et 9 j, la première terminée : 50 % des actions, 10 % de la charge ; ce n'est pas la valeur acquise en euros du budget ; une action découpée compte pour ses sous-actions chargées, ou pour sa propre charge si aucune ne l'est), la **charge réalisée** (somme des temps saisis dans la rubrique « Temps », qui ne fait jamais avancer le projet) et le **reste à faire** ; un élément sans charge prévue, un reste inconnu, un temps d'une autre unité ou une méthode qui ne suit pas la charge sont dits par une phrase, jamais comptés comme un zéro ; une phrase dit aussi quand la part ne se compte pas sur le même prévu que la rubrique « Temps », d'où vient le reste à faire.

**Ce qui est gardé.** Le mode et le jour du Calendrier, l'échelle et le regroupement du Planning, le repli de la section sont gardés tant que l'application reste ouverte et que vous restez dans ce projet (changer de vue puis revenir les retrouve). Changer de projet ou de compte les remet à zéro ; ils ne sont jamais écrits sur le disque ni partagés.

**Calendrier : plusieurs jours, jours non travaillés, absences.** Un élément qui a un début est une **barre**, du début à l'échéance ; la pastille à glisser est au bout, le jour de l'échéance. Les jours non travaillés de l'équipe sont grisés et un jour férié porte son nom. Les initiales entourées de pointillés, en haut d'une case, sont les responsables du projet qui ne travaillent pas ce jour-là.

**Ajouter depuis le calendrier.** Passez sur un jour et cliquez sur **+** : tapez un titre, puis Entrée. L'élément est créé à cette date, avec un « Annuler ». Au clavier, le bouton + du jour courant s'atteint avec Tab.

## Glisser une date dans le calendrier

Dans la vue **Calendrier**, une pastille se change de jour **à la souris** ou **au clavier** ; la phrase sous la grille le rappelle.

- **À la souris** : glissez la pastille sur un autre jour (en mois comme en semaine). Un clic sur la pastille ouvre toujours sa fiche.
- **Au clavier** : placez-vous sur la pastille, puis **Alt + flèche gauche / droite** la déplace d'un jour, **Alt + flèche haut / bas** d'une semaine (le même geste que pour déplacer une carte du Kanban). Le curseur reste sur la pastille à sa nouvelle place ; si la nouvelle date sort du mois ou de la semaine affichés, il va sur « Annuler » et la phrase le dit.

**Quelle date change.** Celle que le calendrier montre : la date de l'élément (une réunion, une décision, un jalon), sinon son échéance. Elle prend **exactement** le jour choisi, même un jour qui n'est pas travaillé : la date n'est jamais déplacée par le logiciel, et la phrase le dit (« Le 13/03/2027 n’est pas un jour de travail (…) : la date est gardée telle quelle. »). Si l'élément a aussi une **date de début**, elle suit : sa **durée en jours de travail est gardée**, comptée sur les jours de la personne responsable de l'élément, sinon sur ceux de l'équipe (la phrase dit lesquels, comme dans le Gantt) ; si les jours de l'équipe ne se lisent pas depuis ce poste, la durée est gardée en jours du calendrier, et la phrase le dit.

**Chaque changement** est enregistré dans l'élément (il figure à l'historique du projet), annoncé par une phrase lue par les lecteurs d'écran, et suivi d'un bouton **« Annuler »**, atteignable au clavier. « Annuler » remet la date d'avant, sauf si quelqu'un l'a changée entre-temps : il le dit et ne touche à rien. La Liste, le Planning et la fiche montrent la nouvelle date sous la même référence.

**Les éléments qui suivent.** **Dans le calendrier, les suivantes ne bougent que par le bouton** (dans le Gantt, elles sont repoussées dans le même geste). Si l'élément déplacé a des éléments qui en dépendent et que leurs liens ne sont plus respectés, la phrase le dit (« 1 suivante ne respecte plus son lien : A-2. ») et un bouton **« Repousser les suivantes »** les repousse, avec les règles du Gantt (repoussées juste assez, jamais avancées, durée gardée, terminées et annulées jamais déplacées). Le geste et les suivantes repoussées forment alors **une seule action** : un seul « Annuler » remet tout. Sans ce bouton, aucune autre date ne change.

**Lecture seule.** Dans un projet qui n'est pas modifiable (clos, par exemple), les pastilles ne se glissent pas et Alt + flèches ne change rien : une phrase le dit sous la grille. Un élément masqué par le filtre commun n'est pas sur la grille et ne se glisse donc pas ; glisser ne change pas le filtre.

## Le Gantt

Chaque vue **Planning** propose trois affichages, au choix par les boutons « Frise », « Gantt » et « Équipe » à droite du bouton « Filtrer ». La **frise reste l'affichage de départ** et ne change pas. Le choix est gardé tant que l'application reste ouverte, pour ce projet et cette vue ; il n'est jamais écrit sur le disque.

**Ce que montre le Gantt.** Une barre par élément daté (sa période est la même que sur la frise : début, échéance, date) ; un **jalon** (losange) pour un élément qui n'a qu'une date ou dont le type est un jalon ; les **jalons d'étape** prévus, en lecture (leurs dates se changent dans la rubrique « Étapes et jalons ») ; une **flèche** pour chaque dépendance (« dépend de ») entre deux éléments du projet. Les jours non travaillés de l'**équipe** sont hachurés (une demi-journée plus légèrement). Les éléments sans date sont listés sous « Non planifiés ». Le filtre commun des vues s'applique aussi au Gantt.

**Échelle.** Par défaut (« Automatique »), le diagramme choisit son échelle selon la durée montrée, comme la frise : jours jusqu'à 120 jours, semaines (qui commencent le lundi) jusqu'à un an, mois au-delà. La liste **« Échelle »**, en haut du tableau, permet de choisir **Par jour**, **Par semaine** ou **Par mois** ; une échelle trop fine pour la durée (un projet de trois ans jour par jour, par exemple) est marquée « trop fine pour cette durée » et ne se choisit pas. Le choix est gardé tant que l'application reste ouverte, pour ce projet et cette vue ; il n'est jamais écrit sur le disque. Les gestes déplacent toujours les barres de jours entiers.

**Le tableau à gauche des barres.** Chaque ligne donne le titre, la personne, le début, la fin, la durée et l'avancement, à la hauteur de sa barre. Cliquez sur une valeur pour la changer, puis Entrée ; Échap abandonne. Une durée tapée déplace la fin, en jours de travail. Tirez le trait entre le tableau et les barres pour montrer plus ou moins de colonnes (au clavier : flèches gauche et droite). La dernière ligne ajoute une tâche : un titre, puis Entrée. « Planifier » donne des dates à une tâche qui n'en a pas. Une barre **rouge avec une main** est bloquée ; un **trait jaune** va de la fin prévue à aujourd'hui quand la tâche est en retard ; une **flèche** marque la date limite.

**Chemin critique et marges.** Sous le diagramme, une liste donne pour chaque ligne le début, la fin, la durée en
jours de travail, la **marge totale**, la **marge libre**, « critique » (oui ou non) et les prédécesseurs. Un élément
**critique** (marge nulle ou négative) a une barre à bord épais marquée « ! », pas seulement une couleur. Les marges
se comptent en **jours de travail de la personne en charge** de chaque élément (son responsable), au plus près de la
réalité : ses jours de la semaine, ses absences, ses demi-journées et ses changements de rythme datés. La colonne **«
Jours comptés »** dit d'où viennent les jours de chaque ligne (« jours de Paule », « jours de l'équipe », « jours du
projet » pour un projet prêté). Un élément sans responsable, ou dont le responsable n'a pas de jours renseignés,
compte sur les jours de l'équipe. Dans une chaîne, la marge de chaque élément se compte sur ses propres jours, et un
retard sur une dépendance se compte sur les jours de l'élément dont on dépend. Si les jours de l'équipe ne se lisent
pas depuis ce poste, aucune marge n'est affichée et une phrase le dit. Les hachures du diagramme restent celles de
l'équipe. Le calcul **ne déplace aucune date** : il compare les dates prévues. Une marge négative veut dire qu'un
élément commence avant la fin de celui dont il dépend : la section « Retards sur une dépendance » le dit. Règles
proposées, écrites aussi à l'écran : les éléments **annulés** sont hors du calcul ; les éléments **terminés** gardent
leurs dates et comptent ; une dépendance vers un autre projet, dans un sens comme dans l'autre (« dépend de » un
élément d'ailleurs, ou un élément d'ailleurs en dépend), est montrée comme une mention sous la liste et n'entre pas
dans le calcul ; des dépendances en boucle sont écartées et listées.

**Déplacer et allonger.** À la souris : glissez une barre pour la déplacer, tirez son bord droit pour l'allonger ou la raccourcir ; la barre se pose sur un **jour de travail de la personne en charge** (lâchée sur un jour qu'elle ne travaille pas, elle va au jour de travail suivant dans le sens du geste). Au clavier : placez-vous sur un élément de la liste, puis **Alt + flèche droite / gauche** le déplace d'un jour de travail de la personne en charge, **Alt + Maj + flèche droite / gauche** l'allonge ou le raccourcit d'un jour de travail (mêmes touches que pour déplacer une carte du Kanban). Plusieurs appuis de suite s'enchaînent. Seules les dates réellement écrites changent : un élément qui n'a qu'une échéance garde un début vide. Un type d'élément sans date de début ne s'allonge pas, et l'écran le dit. Chaque changement est enregistré dans l'élément (il figure à l'historique du projet), annoncé par une phrase lue par les lecteurs d'écran, et suivi d'un bouton **« Annuler »**, atteignable au clavier. « Annuler » remet les dates d'avant, sauf si quelqu'un les a changées entre-temps : il le dit et ne touche à rien. Un geste refusé ou qui échoue laisse « Annuler » sur le changement précédent.

**Dépendances.** À la souris : tirez d'un rond au bout d'une barre vers un bout d'une autre barre ; le type du lien vient des bouts choisis : du bout droit vers le début (**fin → début**, « B dépend de A » : B commence après la fin de A), du début vers le début (**début → début**), du bout droit vers le bout droit (**fin → fin**), du début vers le bout droit (**début → fin**). Au clavier : le formulaire « Ajouter une dépendance » sous la liste (« Élément », « Dépend de », « Type », « Décalage (jours de travail) », « Ajouter le lien ») ; le bouton « Changer… » d'un prédécesseur ouvre les deux mêmes champs pour changer le type ou le décalage d'un lien existant ; le bouton « × » retire le lien. Une dépendance en boucle est refusée, quel que soit son type. « Annuler » retire le lien ajouté, remet le type et le décalage d'avant d'un lien changé, ou recrée le lien retiré avec son type et son décalage.

**Types de lien et décalage.** Quatre types : **fin → début** (B commence après la fin de A), **début → début** (B commence au plus tôt quand A commence), **fin → fin** (B finit au plus tôt quand A finit), **début → fin** (B ne finit pas avant que A commence ; B peut finir la veille du début de A). Le **décalage** se compte en jours de travail, de −365 à 365 : positif, c'est une attente (« fin → début, + 2 j » : B commence au plus tôt le deuxième jour de travail après la fin de A) ; négatif, un chevauchement permis (« fin → début, − 2 j » : B peut commencer deux jours de travail avant la fin de A). Les jours du décalage sont ceux de la **personne en charge de l'élément qui attend** (B), sinon ceux de l'équipe ; un lien « fin → début » sans décalage se compte comme avant, sur les jours de l'élément dont on dépend. Un jalon est à la fin de sa journée : un élément « début → début » après un jalon commence le jour de travail suivant. Dans la liste, chaque prédécesseur écrit son type et son décalage en toutes lettres, par exemple « R-12 (début → début, + 2 j) » ; un lien « fin → début, 0 jour » s'écrit seulement « R-12 », comme avant. Le diagramme dessine la flèche du bon type mais ne dessine pas le décalage : la liste le dit. Les marges, le chemin critique et les « Retards sur une dépendance » tiennent compte du type et du décalage. Les liens existants valent « fin → début, 0 jour ». Il n'y a qu'**un lien entre deux mêmes éléments** : pour en changer le type, employez « Changer… » (ajouter le même lien avec un autre type est refusé : « Ce lien existe déjà : changez son type par « Changer… » »).

**Successeurs repoussés.** Quand un geste du Gantt bouge un élément (souris, Alt + flèches), ou quand vous ajoutez ou
changez un lien dans le Gantt, les éléments qui en dépendent (directement ou en chaîne), **non terminés et non
annulés**, sont **repoussés juste assez** pour respecter leurs liens, et rien de plus. Ils ne sont **jamais avancés**
: si l'élément recule, ses successeurs gardent leurs dates (avancer reste un geste à faire vous-même). Chaque successeur garde sa durée en jours de travail : il est repoussé de jours de travail de **sa**
personne en charge, sinon de l'équipe, avec la mention de la colonne « Jours comptés » quand les jours de la personne
ne se lisent pas. Un successeur atteint par plusieurs liens prend le plus grand repoussement. Ne bougent jamais, et la
phrase le dit : un élément terminé ou annulé (ses propres successeurs suivent alors ses dates réelles ; un retard qui
reste est montré dans « Retards sur une dépendance »), un élément hors de cette vue, un élément d'un autre projet, un
élément sans dates. La phrase annoncée dit tout, par exemple : « R-12 déplacé : du … au …. 3 éléments repoussés : R-13
(+ 2 j), R-15 (+ 1 j), R-16 (+ 1 j). 1 élément non déplacé : R-14 est terminé. » Des dépendances en boucle entre les
successeurs, ou plus de 200 éléments à repousser, refusent le geste entier : rien n'est écrit, et la phrase le dit. Si
les jours de l'équipe ne se lisent pas, aucun successeur n'est repoussé (la phrase le dit). Le repoussement ne vient
que du Gantt : une date changée dans la fiche, la liste, le Kanban ou le calendrier ne repousse rien (le Gantt montre
alors le retard).

**Recalculer le planning.** Le bouton **« Recalculer le planning… »**, au-dessus du diagramme, place chaque tâche d'après ses dépendances (type et décalage de chaque lien), en gardant sa durée en jours de travail de la personne en charge, selon les règles de calcul de Microsoft Project (touche F9). Il montre d'abord ce qui changerait : pour chaque tâche, ses dates avant et après et l'écart, la fin du planning avant et après, les tâches non déplacées et pourquoi, et le nombre de liens ignorés. **Rien n'est écrit avant « Appliquer »** ; « Appliquer » écrit tout d'un coup (ou rien, en cas d'échec), et un seul « Annuler » remet toutes les dates. Deux façons de recalculer, au choix à chaque fois : **« Les laisser à leur date »** (par défaut : seules les tâches en retard sur leurs dépendances sont repoussées, aucune n'est avancée, comme les gestes du Gantt) ; **« Les avancer aussi »** (« dès que possible », comme Microsoft Project : une tâche qui a des prédécesseurs se place dès que ses liens le permettent, plus tôt s'il le faut, jamais avant la première date du planning). Une tâche sans prédécesseur reste à sa date. Une tâche écrite à partir d'un jour non travaillé commence au jour de travail suivant, avec le même nombre de jours de travail. Ne sont jamais déplacées, et la liste le dit : les tâches **terminées** ou **commencées** (leur début réel est acquis ; leurs successeurs partent de leurs dates), les tâches qui ont des **sous-éléments** (leur barre suit ses sous-éléments), les tâches dont les dates ne se changent pas ici, les jalons d'étape. Les tâches **annulées** sont hors du calcul. Si le planning a changé entre l'ouverture de la fenêtre et « Appliquer », rien n'est écrit : la proposition à jour est remontrée. Les liens vers un autre projet ou vers un élément hors de cette vue sont ignorés. Des dépendances en boucle empêchent le recalcul, et la phrase nomme les éléments de la boucle. Après « Appliquer », les marges et le chemin critique se recalculent sur les nouvelles dates.

**Lien posé sur une tâche qui a des sous-éléments (comme Microsoft Project).** Un lien « fin → début » ou « début → début » posé sur un parent vaut pour **chacun de ses sous-éléments**, à toute profondeur : au recalcul, ceux qui commencent trop tôt sont repoussés (le parent, lui, n'est jamais écrit : sa barre suit ses sous-éléments). Un parent placé **avant** un autre élément finit avec son dernier sous-élément : son successeur part de là, et la marge de chaque sous-élément en tient compte. Un lien « fin → fin » ou « début → fin » vers un parent ne contraint que sa barre ; s'il n'est pas tenu, la proposition le dit. Un lien entre un parent et l'un de ses propres sous-éléments est ignoré, de même qu'un lien posé sur un élément annulé. Un **jalon relié au début** d'une tâche (« début → début » ou « début → fin ») se place le jour où elle commence, et non plus la veille. Dans « Retards sur une dépendance », seul le lien écrit sur le parent est listé.

**Marges, chemin critique et référence dans le diagramme.** Au-dessus du diagramme, une phrase donne la **fin du planning** et le nombre d'éléments critiques. Un **trait pointillé** après une barre montre sa marge totale (jusqu'à sa fin au plus tard). La case **« Chemin critique seulement »** ne montre que les éléments critiques, dans le diagramme et dans la liste (un élément sous un parent replié reste caché : dépliez-le). **« Enregistrer une référence… »** garde l'état actuel du projet comme référence (planning de référence de Microsoft Project), sous le nom de votre choix ; elle n'est jamais modifiée et se retrouve dans la rubrique « Références » quand elle existe. Dès qu'une référence existe, **« Comparer à la référence »** (la plus récente par défaut, ou « aucune ») dessine une **barre grise** sous chaque barre aux dates de la référence, ajoute à la liste les colonnes **« Début réf. »**, **« Fin réf. »** et **« Écart de fin »** (en jours de travail : « 2 jours de retard », « à l'heure », « 1 jour d'avance » ; « ajouté depuis » pour un élément créé après la référence), et la phrase du haut dit la fin à la référence et l'écart. La barre grise d'un parent va de son premier à son dernier sous-élément à la référence. Un **jalon** a lui aussi son trait de marge et, sous le losange, un petit **repère gris** au jour du jalon à la référence ; la barre d'un parent montre sa barre grise et son trait comme une tâche.

**Suivre le réel (comme Microsoft Project).** Dans la liste sous le diagramme, les colonnes **« % achevé »**, **« Début réel »** et **« Fin réelle »** donnent l'avancement de chaque élément. Le bouton **« Avancement »** de la colonne « % achevé » ouvre la saisie : pourcentage achevé (0 à 100), début réel, fin réelle (AAAA-MM-JJ). Dès que vous tapez un pourcentage, les dates exigées sont **proposées**, comme Microsoft Project : au-dessus de 0 %, le début réel au début prévu ; à 100 %, la fin réelle à la fin prévue (jamais après aujourd'hui) ; changez-les si la réalité est autre (une date que vous tapez n'est jamais remplacée). Règles, dites au bon champ : une fin réelle exige un début réel, le même jour ou avant, et vaut 100 % ; 100 % exige une fin réelle ; un pourcentage au-dessus de 0 exige un début réel ; aucune date réelle après aujourd'hui ni hors de 2000 à 2999. « Annuler » remet l'avancement d'avant (si personne ne l'a changé entre-temps). Dans le diagramme, un **trait sombre en bas de la barre** montre la part achevée. L'avancement d'une tâche qui a des **sous-éléments** n'est pas saisi : il est **calculé** (pondéré par la durée en jours de travail de chacun, annulés exclus), avec le début réel le plus tôt et la fin réelle quand tous sont finis. Avec une référence, **« Écart de fin »** compare la référence à la **fin réelle** quand elle est saisie (sinon à la fin prévue). **« Recalculer le planning… »** respecte le réel, quel que soit le mode : une tâche qui a un début réel est placée à ses dates réelles (« aligné sur le réel » dans la proposition, même vers le passé) — avec sa fin réelle si elle est finie, sinon avec sa durée en jours de travail depuis son début réel — et ses successeurs partent de là ; un lien qui voudrait la repousser ne la déplace pas, la proposition le dit. L'avancement saisi n'est jamais changé par le recalcul ni par les gestes du Gantt. Limites : le reste d'une tâche en retard n'est pas reporté après aujourd'hui (comme Microsoft Project par défaut) ; la saisie se fait dans la liste du Gantt, pas dans la fiche de l'élément ; l'avancement d'un fichier MS Project importé n'est pas repris ; la valeur acquise de la rubrique Budget ne lit pas encore le pourcentage achevé ; glisser une barre au Gantt peut encore repousser une tâche commencée qui n'est pas « terminée » (le recalcul la remet sur son réel) ; la phrase « Référence n° … : fin le … » compare la fin prévue du planning.

**Un seul « Annuler ».** Un geste et ses successeurs repoussés (ou un lien ajouté ou changé et ses successeurs repoussés) forment **une seule action** : un seul « Annuler » remet toutes les dates, en commençant par le dernier élément écrit, puis le lien. Un élément que quelqu'un a changé entre-temps n'est pas touché, et la phrase le dit (« 3 remis, 1 gardé : R-15 changé à la main depuis. »). Les éléments s'écrivent un par un ; si une écriture échoue en cours de route (élément changé entre-temps, droit), l'écriture s'arrête, la phrase dit ce qui n'a pas été écrit et pourquoi, et « Annuler » remet ce qui a été écrit.

**Limites des liens typés.** Un type ou un décalage ne se donne qu'à une dépendance entre deux éléments du **même
projet** : une dépendance vers un autre projet reste « fin → début, 0 jour ». La rubrique « Dépendances » et le
portefeuille ne comparent pas les dates d'un lien typé (« dates contrôlées dans le Gantt du projet ») ; ils signalent
toujours un amont supprimé, annulé ou en retard. La fiche d'un élément ne montre pas le type d'un lien. Les « types »
et « décalages » des liens d'un fichier MS Project importé restent des colonnes de texte : ils ne deviennent pas des
liens typés. Deux liens de types différents entre les deux mêmes éléments sont impossibles. Un fichier du projet fait
par une version plus ancienne du logiciel est refusé (« version plus ancienne ») : demandez à son auteur de mettre son
logiciel à jour et de refaire le fichier.

**Sous-éléments (Gantt en arbre).** Quand des éléments du Planning ont des sous-éléments (voir « Sous-éléments et découpage du projet »), le Gantt les montre en arbre : chaque parent est suivi de ses sous-éléments, **en retrait** dans la liste sous le diagramme, et une phrase le rappelle au-dessus du diagramme. Entre frères, l'ordre reste celui du Gantt (numéro de la référence). La **barre d'un parent est calculée** à partir de ses sous-éléments : début le plus tôt, fin la plus tardive, sous-éléments annulés exclus (même règle que la colonne « Dates cumulées » de la vue Arbre). Elle est dessinée à part (barre sombre aux bouts en crochet) et, dans la liste, la colonne « Fin » dit « dates calculées des sous-éléments » avec les **dates propres** du parent (celles de sa fiche, ou « sans dates propres »). Quand ces dates propres ne couvrent pas les sous-éléments, la barre et la liste portent la mention **« dates propres plus courtes »**. Ces dates calculées ne sont **jamais écrites** dans le parent. La barre d'un parent **ne se déplace pas et ne s'allonge pas** : à la souris comme au clavier (Alt + flèches, Alt + Maj + flèches), le geste est refusé, rien n'est écrit, et une phrase dit de changer les dates des sous-éléments, ou les dates propres du parent dans sa fiche. Un parent sans aucune date (ni propre, ni sous-élément daté) est listé sous « Non planifiés ».

Un bouton en forme de chevron devant chaque parent plie ou déplie ses sous-éléments (atteignable au clavier : Tab, puis Entrée ou Espace ; il dit « Replier R-12 » ou « Déplier R-12 » et s'il est ouvert). Le pli ne vaut que pour l'écran ouvert : il n'est enregistré nulle part. La barre d'un parent plié reste celle de tous ses sous-éléments. Aucun raccourci nouveau : abaisser ou remonter un élément se fait dans la vue Arbre de la Liste, pas dans le Gantt. Avec le filtre, un élément retenu garde ses parents visibles, marqués « hors filtre » ; la barre d'un parent reste celle de tous ses sous-éléments, filtrés ou non.

Les liens ne changent pas : un lien vers ou depuis un parent reste une flèche, comme avant. Le **chemin critique et les marges** se calculent toujours sur les **dates propres** de chaque élément, parent compris : la durée, les marges et « critique » de la ligne d'un parent sont celles de ses dates propres, pas de sa barre calculée. Un parent **successeur** d'un lien voit ses **dates propres repoussées** comme tout successeur ; sa **barre affichée reste celle de ses sous-éléments**, qui, eux, ne sont pas repoussés par ce lien. Un projet sans sous-élément s'affiche exactement comme avant.

Les dates d'un parent sont calculées et montrées, jamais écrites : elles ne se modifient pas toutes seules quand les sous-éléments bougent.

**Lecture seule.** Dans un projet qui n'est pas modifiable (clos, par exemple), le Gantt se lit sans rien changer et une phrase le dit.

Le Gantt fonctionne sans réseau : il n'appelle aucun serveur et n'emploie que les polices du logiciel. Il suit le thème clair ou sombre.

## Dates imposées et date limite

Dans la fiche d'un élément du planning, le cadre **« Dates imposées »** règle deux choses, comme dans Microsoft Project.

- **La contrainte** dit ce que le recalcul a le droit de faire : dès que possible (aucune contrainte), le plus tard possible, ne pas commencer ou ne pas finir **avant** une date, commencer ou finir **au plus tard** à une date, commencer ou finir **exactement** à une date.
- **La date limite** est un repère. Elle ne bloque rien, mais elle réduit la marge, et son dépassement est signalé.

Régler une contrainte ne déplace rien : les dates changent au prochain **« Recalculer le planning… »**, qui montre d'abord le résultat. Si une dépendance demande plus tard qu'une date imposée, la date imposée est tenue et le conflit est dit. Une tâche qui a des sous-éléments accepte une date limite, pas une contrainte.

**« Pourquoi cette date ? »**, dans le même cadre, dit ce qui retient la tâche : la tâche dont elle dépend, sa contrainte, ou un choix fait à la main.

## Le plan de l'équipe

Le bouton **« Équipe »** du Planning montre **une ligne par personne**, avec ses tâches dans le temps. Sous chaque nom : les jours pris sur les jours travaillés, les tâches bloquées, les tâches en retard. « Sans responsable » vient en premier. Rien n'est à régler dans la méthode.

- **Donner une tâche à quelqu'un d'autre** : glissez-la sur sa ligne, au jour voulu. La personne et la date changent ensemble, et un seul « Annuler » remet les deux. Au clavier, sur une tâche : **Alt + flèche gauche / droite** change le jour, **Alt + flèche haut / bas** change la personne.
- **Une absence** est hachurée ; un jour que l'équipe ne travaille pas est grisé.
- **Un chiffre au-dessus des barres** compte les tâches de la personne ce jour-là, quand il y en a plusieurs. Ce n'est pas forcément trop : une tâche peut ne demander qu'une heure.
- **« Autres projets »** ajoute les tâches de ces personnes dans les autres projets en cours, en pointillés. Elles se changent dans leur projet.
- **« Personnes sans tâche »** ajoute le reste de la liste des personnes.

Limite : le plan compte des jours, pas des heures. Pour une charge en jours ou en heures par personne, la méthode doit la prévoir (rubrique « Charge »).

## Les sprints

La rubrique **« Suivi des sprints »** (volet « Tâches » du menu du projet) apparaît seulement si la méthode du projet déclare son **suivi agile**. Aucune méthode n'est agile « par défaut » : c'est la méthode qui dit quel type d'élément est le sprint, quel type porte des points, par quel champ, et quel champ range un élément dans un sprint. Les méthodes fournies ne le déclarent pas d'office : pour l'ajouter, créez un brouillon de la méthode dans **Méthodes**, ouvrez l'onglet « Types d'éléments », dépliez **« Suivi agile (sprints et points) »**, choisissez le type du sprint (il doit avoir une date de début, une date de fin et des statuts), le type qui porte les points, son champ de points (un nombre) et son champ « Sprint » (une référence vers le type du sprint). L'unité affichée (« points », « jours »…) et le nombre de sprints terminés pris dans la vélocité moyenne sont des **valeurs d'exemple, modifiables**. « Écrire le suivi agile dans le brouillon » ne fait que modifier le brouillon : rien n'est enregistré avant « Enregistrer le brouillon », et une méthode dont le suivi agile est incohérent ne se publie pas (« Vérifier » dit pourquoi). Si une méthode reçue d'ailleurs porte un suivi agile incohérent, la rubrique reste masquée, sans erreur.

**Totaux.** Pour chaque sprint : ses dates, son avancement, les points **engagés** (éléments rangés dans le sprint), **faits** (statut de catégorie « terminé ») et **restants**, et le nombre d'éléments sans points. Un élément **annulé** sort des totaux, et une phrase le dit. Sous le tableau, la liste des éléments de chaque sprint ; un clic sur un sprint ou un élément ouvre sa fiche. Pour ranger un élément dans un sprint, remplissez son champ « Sprint » dans sa fiche : la rubrique ne modifie rien. **Carnet hors sprint** : les points des éléments ni faits ni annulés qui ne sont rangés dans aucun sprint.

**Vélocité.** Points faits des sprints **terminés** (statut de catégorie « terminé »), en tableau et en barres « engagé / fait » (avec le tableau équivalent sous « Voir les données du graphique »), et la moyenne des derniers sprints terminés (leur nombre vient de la méthode). La vélocité se calcule d'après l'appartenance **actuelle** des éléments aux sprints.

**Burndown.** Choisissez un sprint (par défaut, celui en cours) : la courbe donne les points restants à la fin de chaque **jour de travail de l'équipe**, du début à la fin du sprint, et la **ligne idéale** (en pointillé, nommée dans la légende) descend du total à zéro. L'état de chaque jour est relu dans l'historique du projet : une transition, une migration de méthode, un retour arrière, une suppression ou une restauration comptent le jour où elles ont eu lieu (jour de votre poste). Les jours à venir ne sont pas dessinés (« À venir » dans le tableau). Une phrase sous le graphique résume le sprint et rappelle que le calcul porte sur les éléments et les points **actuels** du sprint. Si les jours de l'équipe ne se lisent pas, les jours calendaires sont pris et la phrase le dit. Un statut que la méthode actuelle ne connaît plus est compté comme restant, et la phrase le dit.

La rubrique fonctionne sans réseau et suit le thème clair ou sombre ; à l'impression, les tableaux des graphiques sont ouverts.
